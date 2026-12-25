// Where a sound comes from. One mono sound goes in, two ears come out: later and duller at the far ear, coloured by the outer ear, thinned by the air on the way, muffled by what stands between.
// Head: a ball of 8.75 cm. The way around it makes the delay (Woodworth, 1938), its shadow is one pole and one zero (Brown and Duda, A structural model for binaural sound synthesis, 1998). Seen from straight ahead it changes nothing, so what lies in front keeps its colour.
// Outer ear: in front it cuts a dent into the spectrum that climbs from 6 to 10 kHz as the sound rises, overhead there is a hump near 8 kHz, from behind everything above 3 kHz is weaker (Hebrank and Wright, 1974; Raykar, Duda and Yegnanarayana, 2005).
// Loudspeakers do all that by themselves in the room, so for them it is two microphones turned 55 degrees out and 17 cm apart.
const BL = 32, HEAD = .0875, TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, amp = d => Math.exp(d * .11512925464970229), side = az => (.65 + .35 * Math.cos(az)) / .851;
// angle around the line through both ears: -90 below, 0 ahead, 90 above, 180 behind; then the dent or hump: Hz and dB; then dB over 3 kHz
const PINNA = [[-90, 5500, -5, -3.5], [-45, 6200, -6, -.8], [0, 7800, -6, 0], [30, 9300, -5.5, 0], [50, 10000, -2.5, 0], [70, 8800, 2, -.5], [90, 8000, 5, -1], [115, 8000, 3, -3], [145, 9000, -3, -5.5], [180, 8600, -5.5, -7], [225, 6500, -6.5, -6], [270, 5500, -5, -3.5]]; // in front less deep than measured: the rider is always there, and snow is all highs
const FLAT = 1.05 + .95 * Math.cos(Math.PI * 90 / 150);
export const shade = th => (1.05 + .95 * Math.cos(th * 180 / 150)) / FLAT; // how much of the highs an ear gets, by the angle between the sound and the ear, radians
export const wait = (cos, c) => (HEAD / c) * (cos > 0 ? 1 - cos : 1 + Math.asin(-cos)); // seconds, counted from when it would reach the near side of the head
// Air swallows the highs: dB per metre at 8 kHz (ISO 9613-1). T degrees C, rh relative humidity 0-1, p how thin the air is, 1 at sea level
export function air(T, rh, p = 1, f = 8000) {
  const K = T + 273.15, q = K / 293.15, ps = Math.pow(10, -6.8346 * Math.pow(273.16 / K, 1.261) + 4.6151), h = rh * 100 * ps / p, O = p * (24 + 4.04e4 * h * (.02 + h) / (.391 + h)), N = p / Math.sqrt(q) * (9 + 280 * h * Math.exp(-4.17 * (Math.pow(q, -1 / 3) - 1)));
  return 8.686 * f * f * (1.84e-11 / p * Math.sqrt(q) + Math.pow(q, -2.5) * (.01275 * Math.exp(-2239.1 / K) / (O + f * f / O) + .1068 * Math.exp(-3352 / K) / (N + f * f / N)));
}
// Behind an edge: d metres is how much longer the way around it is than the straight one, below zero there is a clear view. dB at frequency f (Maekawa, 1968, in the form of ISO 9613-2)
export const edge = (d, f, c = 328) => { const N = 2 * d * f / c; return N <= -.12 ? 0 : N < 0 ? 4.8 * (1 + N / .12) : Math.min(25, 10 * Math.log10(3 + 20 * N)); };

// The short version, for wide soft sounds at half the rate (the wind in the trees): only the delay and the shadow of the head
export class Side {
  constructor(sr) { this.sr = sr; this.x = new Float64Array(BL / 2); this.B = new Float64Array(64); this.w = 0; this.t = new Float64Array(6); this.c = new Float64Array(6); this.xl = this.xr = this.el = this.er = 0; this.speed(328); this.aim(0); this.c.set(this.t); }
  speed(c) { this.cs = c; this.k = this.sr * HEAD / c; this.pa = (this.k - 1) / (this.k + 1); }
  aim(x, two = false) { const t = this.t, k = this.k, q = 1 / (1 + k); x = clamp(x, -1, 1); if (two) { const l = 1 - .45 * x, r = 1 + .45 * x; t[0] = 6 + 6 * x; t[1] = 6 - 6 * x; t[2] = l; t[3] = -this.pa * l; t[4] = r; t[5] = -this.pa * r; return; } const a = shade(Math.acos(-x)) * k, b = shade(Math.acos(x)) * k; t[0] = wait(-x, this.cs) * this.sr; t[1] = wait(x, this.cs) * this.sr; t[2] = (1 + a) * q; t[3] = (1 - a) * q; t[4] = (1 + b) * q; t[5] = (1 - b) * q; }
  run(L, R) {
    const { x, B, c, t, pa } = this, H = BL / 2, w = this.w + 64; for (let i = 0; i < 6; i++) c[i] += (t[i] - c[i]) * .03; const [dl, dr, bl, cl, br, cr] = c; let { xl, xr, el, er } = this;
    for (let j = 0; j < H; j++) { B[w + j & 63] = x[j]; let q = w + j - dl, i = q | 0, a = B[i & 63]; if (i < w + j) a += (B[i + 1 & 63] - a) * (q - i); q = w + j - dr; i = q | 0; let b = B[i & 63]; if (i < w + j) b += (B[i + 1 & 63] - b) * (q - i); el = bl * a + cl * xl + pa * el; xl = a; er = br * b + cr * xr + pa * er; xr = b; L[j] += el; R[j] += er; x[j] = 0; }
    this.w = w + H & 63; this.xl = xl; this.xr = xr; this.el = el; this.er = er;
  }
}
export class Place {
  constructor(sr, bits = 8) { const n = 1 << bits; this.sr = sr; this.n = n; this.B = new Float32Array(n); this.w = 0; this.x = new Float64Array(BL); this.c = new Float64Array(16); this.t = new Float64Array(16); this.new = true; this.e = this.quiet = 0; this.D = this.to = this.old = 0; this.mix = 1; this.cut = 0; this.clear(); this.speed(328); this.aim(0, 0, 1, 4); this.new = true; }
  clear() { this.l1 = this.l2 = this.s1 = this.s2 = this.sh = this.xl = this.xr = this.el = this.er = 0; this.B.fill(0); this.e = 0; }
  speed(c) { this.cs = c; const k = this.sr * HEAD / c; this.k = k; this.pa = (k - 1) / (k + 1); this.base = Math.ceil(k) - k + 1; } // base: so that from straight ahead the delay is a whole number of samples and nothing is lost in between
  // x right, y up, z ahead of the head, metres. d is how far (left out: from x, y and z). o: how much further it is around what stands between, metres (below zero: nothing does). a8: dB per metre the air takes at 8 kHz. g loudness. lead: metres that pass without delay
  aim(x, y, z, d = Math.hypot(x, y, z), { o = -9, a8 = .12, g = 1, lead = 9, cut = 0, two = false } = {}) {
    const m = Math.hypot(x, y, z) || 1, t = this.t, c = this.cs, sr = this.sr, k = this.k; x /= m; y /= m; z /= m; let gl = g, gr = g;
    if (two) { const az = z < 0 ? Math.PI - Math.asin(x) : Math.asin(x), i = .00026 * x * sr; gl *= side(az + .96); gr *= side(az - .96); t[2] = 13 + i; t[3] = 13 - i; t[4] = t[6] = 1; t[5] = t[7] = -this.pa; t[8] = 1; t[9] = t[10] = t[11] = t[12] = 0; t[13] = 1 - .3 * clamp(-z); }
    else {
      const cr = clamp(x, -1, 1), al = shade(Math.acos(-cr)), ar = shade(Math.acos(cr)), q = 1 / (1 + k); t[2] = wait(-cr, c) * sr + this.base; t[3] = wait(cr, c) * sr + this.base; t[4] = (1 + al * k) * q; t[5] = (1 - al * k) * q; t[6] = (1 + ar * k) * q; t[7] = (1 - ar * k) * q;
      let e = Math.atan2(y, z) * 57.29578; if (e < -90) e += 360; let i = 0; while (i < PINNA.length - 2 && PINNA[i + 1][0] < e) i++; const A = PINNA[i], B = PINNA[i + 1], u = clamp((e - A[0]) / (B[0] - A[0])), r = Math.sqrt(Math.max(0, 1 - x * x)), db = (A[2] + (B[2] - A[2]) * u) * (.3 + .7 * r), w = TAU * Math.min(sr * .45, A[1] + (B[1] - A[1]) * u) / sr, G = Math.exp(db * .05756462732), s = Math.sin(w) / 8.4, a0 = 1 / (1 + s / G);
      t[8] = (1 + s * G) * a0; t[9] = t[11] = -2 * Math.cos(w) * a0; t[10] = (1 - s * G) * a0; t[12] = (1 - s / G) * a0; t[13] = amp((A[3] + (B[3] - A[3]) * u) * r);
    }
    // two gentle low passes, each 3 dB down where the air takes 6 dB. What bends around an edge loses its highs first: a step between 300 Hz and 8 kHz, within 2 dB of the book
    const f = 8000 * Math.pow(6 / Math.max(.01, a8 * d), .625); let fs = 3000; if (o > -.5) { const a = edge(o, 300, c), h = amp(a - edge(o, 8000, c)); gl *= amp(-a); gr *= amp(-a); t[13] *= h; fs -= 2400 * Math.min(1, 3 - 3 * h); } t[15] = 1 - Math.exp(-TAU * fs / sr); t[14] = f > sr * .42 ? 1 : 1 - Math.exp(-TAU * f / sr); t[0] = gl; t[1] = gr;
    const D = clamp((d - lead) / c * sr, 0, this.n - 200); if (this.new) { this.new = false; this.c.set(t); this.D = this.to = D; this.cut = cut; } else if (cut !== this.cut || Math.abs(D - this.to) > 1600) { this.cut = cut; if (Math.abs(D - this.D) > 2) { this.old = this.D; this.D = D; this.mix = 0; } } this.to = D; // sound needs a second for 328 m, so a far shot lags and a rider coming at you is pitched up
  }
  // adds 32 samples of x to both ears and empties x. Costs nothing while there is nothing to hear
  run(L, R, dt) {
    const { x, B, c, t } = this; let e = 0; for (let j = 0; j < BL; j++) e += x[j] * x[j]; if (e > 1e-14) this.quiet = this.D + 4000; else if (this.quiet <= 0) return; else this.quiet -= BL; for (let i = 2; i < 16; i++) c[i] += (t[i] - c[i]) * .06;
    let gl = c[0], gr = c[1]; c[0] += (t[0] - gl) * .03; c[1] += (t[1] - gr) * .03; const kl = (c[0] - gl) / BL, kr = (c[1] - gr) / BL, n = this.n, I = n - 1, dl = c[2], dr = c[3], bl = c[4], cl = c[5], br = c[6], cr = c[7], n0 = c[8], n1 = c[9], n2 = c[10], m1 = c[11], m2 = c[12], rg = c[13], cc = c[14], pa = this.pa, sk = c[15], d = this.mix >= 1 ? (this.to - this.D) * (1 - Math.exp(-dt / .05)) / BL : 0, w = this.w + n, O = this.old;
    let { l1, l2, s1, s2, sh, xl, xr, el, er, D, mix } = this;
    for (let j = 0; j < BL; j++) {
      l1 += (x[j] - l1) * cc; l2 += (l1 - l2) * cc; const o = n0 * l2 + s1; s1 = n1 * l2 - m1 * o + s2; s2 = n2 * l2 - m2 * o; sh += (o - sh) * sk; B[w + j & I] = sh + (o - sh) * rg; D += d;
      let q = w + j - D - dl, i = q | 0, a = B[i & I]; a += (B[i + 1 & I] - a) * (q - i); q = w + j - D - dr; i = q | 0; let b = B[i & I]; b += (B[i + 1 & I] - b) * (q - i);
      if (mix < 1) { q = w + j - O - dl; i = q | 0; let v = B[i & I]; v += (B[i + 1 & I] - v) * (q - i); a = v + (a - v) * mix; q = w + j - O - dr; i = q | 0; v = B[i & I]; v += (B[i + 1 & I] - v) * (q - i); b = v + (b - v) * mix; mix += .0009; }
      el = bl * a + cl * xl + pa * el; xl = a; er = br * b + cr * xr + pa * er; xr = b; gl += kl; gr += kr; L[j] += el * gl; R[j] += er * gr;
    }
    this.w = w + BL & I; this.l1 = l1; this.l2 = l2; this.s1 = s1; this.s2 = s2; this.sh = sh; this.xl = xl; this.xr = xr; this.el = el; this.er = er; this.D = D; this.mix = mix; x.fill(0);
  }
}
