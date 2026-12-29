// The whole mountain round a place, written by tools/dem/land.py. The one metre field the game rides on is a window of 1024 x 2048 m; with a file of the land that window can lie anywhere on it.
// Squares of 1024 m hold the winter in cells of 2 m, packed as wavelets, and are fetched when somebody comes near. From them, and from the wide land in cells of 8 m, `window` puts together what loadBase() in world.js gives for the field of the place itself: the ground, the belt round it, the hills out to 98 km, the snow and the trees.
// No page and no three.js in here: a worker does this beside the game (landWork.js), and the tests do it in node.
import { clamp, smooth, bspline } from './util.js'; import { unpng } from './dem.js';
export const KM = 1024, STEP = 16; const PW = 1024, PH = 2048, BW = 896, BH = 1408, MN = 1024, FN = 512, FC = 128;
const A = [-1.586134342059924, -.052980118572961, .882911075530934, .443506852043971], K = 1.230174104914001;
// one step of the inverse 9/7 wavelet along rows of n values, mirrored at both ends: `lo` and `hi`, each w x h, become 2w x h
function rows(lo, hi, w, h) {
  const W = 2 * w, o = new Float32Array(W * h); for (let j = 0; j < h; j++) { const s = j * w, d = j * W, e = d + W - 1; for (let i = 0; i < w; i++) { o[d + 2 * i] = lo[s + i] / K; o[d + 2 * i + 1] = hi[s + i] * K; }
    const even = k => { o[d] -= k * 2 * o[d + 1]; for (let i = d + 2; i < e; i += 2) o[i] -= k * (o[i - 1] + o[i + 1]); }, odd = k => { for (let i = d + 1; i < e; i += 2) o[i] -= k * (o[i - 1] + o[i + 1]); o[e] -= k * 2 * o[e - 1]; }; even(A[3]); odd(A[2]); even(A[1]); odd(A[0]); } return o;
}
function join(ll, lh, hl, hh, w, h) {
  const W = 2 * w, H = 2 * h, L = rows(ll, lh, w, h), D = rows(hl, hh, w, h), o = new Float32Array(W * H); for (let j = 0; j < h; j++) for (let i = 0, a = 2 * j * W, b = j * W; i < W; i++) { o[a + i] = L[b + i] / K; o[a + W + i] = D[b + i] * K; }
  const go = (first, k) => { for (let j = first; j < H; j += 2) { const d = j * W, a = (j ? j - 1 : 1) * W, b = (j + 1 < H ? j + 1 : j - 1) * W; for (let i = 0; i < W; i++) o[d + i] -= k * (o[a + i] + o[b + i]); } }; go(0, A[3]); go(1, A[2]); go(0, A[1]); go(1, A[0]); return o;
}
// b: bytes as land.py packs them. Gives the heights and where in the bytes the rest begins
export function unpackHeights(b) {
  const d = new DataView(b.buffer, b.byteOffset), u = o => d.getUint32(o, true), H = u(0), W = u(4), LV = u(8), nb = u(12), Q = d.getFloat32(16, true), m = d.getFloat32(20, true); let big = 24, o = 24 + nb * 4;
  const take = (n, q) => { const v = new Float32Array(n); for (let i = 0; i < n; i++) { let z = b[o++]; if (z === 255) { z = u(big); big += 4; } v[i] = (z & 1 ? -(z + 1) / 2 : z / 2) * q; } return v; }; let w = W >> LV, h = H >> LV, a = take(w * h, Q * .25);
  for (let l = LV - 1; l >= 0; l--) { const q = Math.max(.5 ** l, .25) * Q, n = w * h, lh = take(n, q), hl = take(n, q), hh = take(n, q * 1.4); a = join(a, lh, hl, hh, w, h); w *= 2; h *= 2; }
  for (let i = 0; i < a.length; i++) a[i] += m; return { h: a, W, H, end: o };
}
// how deep the snow lies, as bake.py's `fall` leaves it: each step as its difference to the plane through three neighbours. In centimetres
const CM = Float32Array.from({ length: 256 }, (_, i) => 15 * Math.expm1(i * 5 / 16));
const upBytes = (b, o, W, H) => { const v = new Int16Array(W * H), s = new Float32Array(W * H); for (let j = 0, k = 0; j < H; j++) { let c = 0; for (let i = 0; i < W; i++, k++) { const r = b[o + k]; c += r >> 1 ^ -(r & 1); v[k] = j ? v[k - W] + c : c; s[k] = CM[v[k] & 255]; } } return s; };
export function readTile(p, cell) { const q = unpackHeights(p), n = KM / cell; return { n, h: q.h, snow: upBytes(p, q.end, n, n), wood: p.subarray(q.end + n * n, q.end + n * n + 65536) }; }
const bytesOf = async url => { const f = await fetch(url); if (!f.ok) throw Error(url + ' ' + f.status); return (await unpng(new Uint8Array(await f.arrayBuffer()))).a; };

export class Land {
  // J: land.json. root: where its files lie. home: what loadBase() gave for the place. read: gives the bytes of a file
  constructor(J, root, home, read = bytesOf) { this.J = J; this.root = root; this.home = home; this.read = read; this.tiles = new Map(); [this.x0, this.z0, this.x1, this.z1] = J.box; this.c = J.cell; this.nx = (this.x1 - this.x0) / KM; this.wx = this.x0 - J.wide; this.wz = this.z0 - J.wide; }
  async open() { const b = await this.read(`${this.root}/mid.png`), q = unpackHeights(b); this.mid = q.h; this.W = q.W; this.H = q.H; this.cov = b.subarray(q.end, q.end + q.W * q.H / 4); return this; }
  midAt(x, z) { return bspline(this.mid, this.W, this.H, (x - this.wx) / 8, (z - this.wz) / 8); }
  tile(i, j) {
    const nz = (this.z1 - this.z0) / KM; if (i < 0 || j < 0 || i >= this.nx || j >= nz) return Promise.resolve(null); const k = j * this.nx + i; let t = this.tiles.get(k); if (t) { this.tiles.delete(k); this.tiles.set(k, t); return t; }
    t = this.read(`${this.root}/${i}_${j}.png`).then(p => readTile(p, this.c)); this.tiles.set(k, t); t.catch(() => this.tiles.delete(k)); if (this.tiles.size > 24) this.tiles.delete(this.tiles.keys().next().value); return t;
  }
  // the field with its middle at cx, cz of the place's own field, both multiples of 16 m
  async window(cx, cz) {
    const c = this.c, X0 = cx - BW, Z0 = cz - BH, i0 = Math.floor((X0 - 8 - this.x0) / KM), i1 = Math.floor((cx + BW + 8 - this.x0) / KM), j0 = Math.floor((Z0 - 8 - this.z0) / KM), j1 = Math.floor((cz + BH + 8 - this.z0) / KM), T = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) T.push(this.tile(i, j)); const L = await Promise.all(T), n = KM / c;
    // one sheet of all of them, a few cells wider than the belt; where the land ends the wide one goes on
    const P = 4, sw = 2 * BW / c + 2 * P, sh = 2 * BH / c + 2 * P, S = new Float32Array(sw * sh), D = new Float32Array(sw * sh).fill(-1), mid = this.cut(cx, cz);
    const M = (x, z) => bspline(mid, MN, MN, x / 8 + MN / 2, z / 8 + MN / 2);
    for (let j = 0; j < sh; j++) { const z = Z0 + (j - P + .5) * c, b = Math.floor((z - this.z0) / KM), v = Math.floor((z - this.z0 - b * KM) / c); for (let i = 0; i < sw;) { const x = X0 + (i - P + .5) * c, a = Math.floor((x - this.x0) / KM), u = Math.floor((x - this.x0 - a * KM) / c), run = Math.min(n - u, sw - i), t = L[(b - j0) * (i1 - i0 + 1) + a - i0], k = j * sw + i;
      if (t) { S.set(t.h.subarray(v * n + u, v * n + u + run), k); D.set(t.snow.subarray(v * n + u, v * n + u + run), k); } else for (let q = 0; q < run; q++) S[k + q] = M(x + q * c - cx, z - cz); i += run; } }
    for (let k = 0; k < D.length; k++) if (D[k] < 0) { const j = k / sw | 0, i = k - j * sw, a = S[k - (i ? 1 : 0)], b = S[k + (i < sw - 1 ? 1 : 0)], d = S[k - (j ? sw : 0)], e = S[k + (j < sh - 1 ? sw : 0)]; D[k] = 160 * (1 - smooth(.75, 1.3, Math.hypot(b - a, e - d) / (2 * c))); }
    const own = this.fine(S, D, sw, P, cx, cz), skirt = this.belt(S, D, sw, P, mid), wood = this.woods(L, i0, j0, i1, cx, cz), far = this.farOf(cx, cz), ring = this.ringOf(cx, cz); return { own, skirt, mid, far, ring, wood };
  }
  cut(cx, cz) { const o = new Float32Array(MN * MN), a = (cx - this.wx) / 8 - MN / 2, b = (cz - this.wz) / 8 - MN / 2; for (let j = 0; j < MN; j++) { const s = clamp(j + b, 0, this.H - 1) * this.W; if (a >= 0 && a + MN <= this.W) o.set(this.mid.subarray(s + a, s + a + MN), j * MN); else for (let i = 0; i < MN; i++) o[j * MN + i] = this.mid[s + clamp(i + a, 0, this.W - 1)]; } return o; }
  // one metre out of two (or four), through the points. Inside the field of the place its own survey counts, from its rim inward
  fine(S, D, sw, P, cx, cz) {
    const c = this.c, h = new Float32Array(PW * PH), snow = new Uint8Array(PW * PH), H = this.home?.own, at = (n, off) => { const I = new Int32Array(n), W = new Float32Array(n * 4), F = new Float32Array(n); for (let k = 0; k < n; k++) { const u = (k + .5 + off) / c + P - .5, i = Math.floor(u), t = u - i, t2 = t * t, t3 = t2 * t; I[k] = i; F[k] = t; W[k * 4] = -.5 * t + t2 - .5 * t3; W[k * 4 + 1] = 1 - 2.5 * t2 + 1.5 * t3; W[k * 4 + 2] = .5 * t + 2 * t2 - 1.5 * t3; W[k * 4 + 3] = -.5 * t2 + .5 * t3; } return [I, W, F]; };
    const [IX, WX, FX] = at(PW, BW - PW / 2), [IZ, WZ, FZ] = at(PH, BH - PH / 2), R = new Map(), row = j => { let r = R.get(j); if (r) return r; r = new Float32Array(PW); for (let i = 0, s = j * sw; i < PW; i++) { const k = s + IX[i], q = i * 4; r[i] = S[k - 1] * WX[q] + S[k] * WX[q + 1] + S[k + 1] * WX[q + 2] + S[k + 2] * WX[q + 3]; } R.set(j, r); if (R.size > 5) R.delete(R.keys().next().value); return r; };
    for (let j = 0; j < PH; j++) {
      const q = j * 4, y = IZ[j], a = row(y - 1), b = row(y), d = row(y + 1), e = row(y + 2), w0 = WZ[q], w1 = WZ[q + 1], w2 = WZ[q + 2], w3 = WZ[q + 3], fz = FZ[j], Z = j + cz, inZ = H ? Math.min(Z, PH - 1 - Z) : -1;
      for (let i = 0; i < PW; i++) { const k = j * PW + i, s = y * sw + IX[i], f = FX[i]; let v = a[i] * w0 + b[i] * w1 + d[i] * w2 + e[i] * w3, m = D[s] + (D[s + 1] - D[s]) * f; m = (m + (D[s + sw] + (D[s + sw + 1] - D[s + sw]) * f - m) * fz) / 2;
        if (inZ > 2) { const X = i + cx, g = Math.min(inZ, X, PW - 1 - X); if (g > 2) { const t = smooth(2, 40, g), o = Z * PW + X; v += (H.h[o] - v) * t; m += (H.snow[o] - m) * t; } } h[k] = v; snow[k] = m > 255 ? 255 : m + .5; }
    } return { h, snow };
  }
  // the belt of 384 m: what two metre cells know more than the wide land does. It goes on under the field, so that a window may be left anywhere without a step
  belt(S, D, sw, P, mid) {
    const h = new Float32Array(BW * BH), snow = new Uint8Array(BW * BH), k = 2 / this.c, W = new Float32Array(4 * 4); for (let q = 0; q < 4; q++) { const y = (q + .5) / 4 + .5, f = y - Math.floor(y), a = f * f, b = a * f; W.set([(1 - 3 * f + 3 * a - b) / 6, (4 - 6 * a + 3 * b) / 6, (1 + 3 * f + 3 * a - 3 * b) / 6, b / 6], q * 4); } const lo = q => (q >> 2) + ((q & 3) < 2 ? -1 : 0), row = new Float32Array(BW), ox = MN / 2 - BW / 8, oz = MN / 2 - BH / 8;
    for (let j = 0; j < BH; j++) { const wz = (j & 3) * 4, jz = lo(j) + oz; for (let i = 0; i < BW; i++) { const wx = (i & 3) * 4, ix = lo(i) + ox; let v = 0; for (let b = 0; b < 4; b++) { const s = (jz - 1 + b) * MN + ix; v += W[wz + b] * (mid[s - 1] * W[wx] + mid[s] * W[wx + 1] + mid[s + 1] * W[wx + 2] + mid[s + 2] * W[wx + 3]); } row[i] = v; }
      const ez = Math.min(j, BH - 1 - j) * 2, sj = Math.floor(j * k) + P; for (let i = 0; i < BW; i++) { const s = sj * sw + Math.floor(i * k) + P, e = Math.min(ez, Math.min(i, BW - 1 - i) * 2), q = j * BW + i; h[q] = clamp(S[s] - row[i], -60, 60) * smooth(4, 90, e); snow[q] = Math.min(255, D[s] / 2 + .5); } }
    return { h, snow };
  }
  // crowns in cells of 4 m, 1024 x 1536 m to every side: how likely a tree is (255 is all crowns), and how tall they stand, in steps of 3 m
  woods(L, i0, j0, i1, cx, cz) {
    const w = 480, h = 752, a = new Uint8Array(w * h), tall = new Uint8Array(w * h), H = this.home?.wood; for (let j = 0; j < h; j++) { const z = cz + (j + .5 - h / 2) * 4, b = Math.floor((z - this.z0) / KM), v = Math.floor((z - this.z0 - b * KM) / 4); for (let i = 0; i < w; i++) { const x = cx + (i + .5 - w / 2) * 4, q = Math.floor((x - this.x0) / KM), t = b - j0 < 0 || q - i0 < 0 || q > i1 ? null : L[(b - j0) * (i1 - i0 + 1) + q - i0], k = j * w + i; let g; if (t) { g = t.wood[v * 256 + Math.floor((x - this.x0 - q * KM) / 4)]; a[k] = (g & 15) * 17; tall[k] = g >> 4; } else a[k] = this.coverAt(x, z)[0]; } } return { w, h, ch: 1, a, tall, ox: cx, oz: cz };
  }
  coverAt(x, z) { const w = this.W / 2, i = clamp(Math.floor((x - this.wx) / 16), 0, w - 1), j = clamp(Math.floor((z - this.wz) / 16), 0, this.H / 2 - 1), v = this.cov[j * w + i], t = v & 3, k = v >> 2, c = this.c4 ||= [0, 0, 0, 0]; c[0] = t * 85; c[1] = c[2] = c[3] = 0; if (k > 0 && k < 4 && t < 3) c[k] = 255; return c; }
  // inside the wide land? 0 at its rim, 1 well inside
  within(x, z, a = 150, b = 900) { return smooth(a, b, Math.min(x - this.wx, this.wx + this.W * 8 - x, z - this.wz, this.wz + this.H * 8 - z)); }
  farOf(cx, cz) { const F = this.home.far, o = new Float32Array(FN * FN); for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { const x = (i + .5 - FN / 2) * FC + cx, z = (j + .5 - FN / 2) * FC + cz, u = clamp(x / FC + FN / 2 - .5, 0, FN - 1.001), v = clamp(z / FC + FN / 2 - .5, 0, FN - 1.001), a = Math.floor(u), b = Math.floor(v), k = b * FN + a, p = F[k] + (F[k + 1] - F[k]) * (u - a), q = F[k + FN] + (F[k + FN + 1] - F[k + FN]) * (u - a), t = this.within(x, z); let h = p + (q - p) * (v - b); if (t > 0) { let s = 0; for (let d = -1; d < 2; d++) for (let e = -1; e < 2; e++) s += this.midAt(x + e * 42, z + d * 42); h += (s / 9 - h) * t; } o[j * FN + i] = h; } return o; }
  // the net of ring.js round another middle: what lies near comes from the wide land, the rest from the net of the place
  ringOf(cx, cz) {
    const R = this.home.ring; if (!R) return null; const { NU, NV, C0, C1 } = R, h = new Float32Array(NU * NV), cover = new Uint8Array(NU * NV * 4), lg = Math.log(C1 / C0) / NV; for (let j = 0; j < NV; j++) { const c = C0 * Math.exp((j + .5) * lg); for (let i = 0; i < NU; i++) { const u = (i + .5) / NU * 4, s = Math.floor(u), t = ((u - s) * 2 - 1) * c, x = cx + (s === 0 ? t : s === 1 ? c : s === 2 ? -t : -c), z = cz + (s === 0 ? c : s === 1 ? -t : s === 2 ? -c : t), k = j * NU + i, w = this.within(x, z); let v = 0;
      if (w < 1) { const m = Math.max(Math.abs(x), Math.abs(z)), e = z >= m ? 0 : x >= m ? 1 : z <= -m ? 2 : 3, a = (e === 0 ? x : e === 1 ? -z : e === 2 ? -x : z) / m, p = (e + a * .5 + .5) / 4 * NU - .5, q = clamp(Math.log(m / C0) / lg - .5, 0, NV - 1.001), I = Math.floor(p), J = Math.floor(q), g = p - I, f = q - J, A0 = J * NU + (I + NU) % NU, B0 = J * NU + (I + 1) % NU; v = (R.h[A0] * (1 - g) + R.h[B0] * g) * (1 - f) + (R.h[A0 + NU] * (1 - g) + R.h[B0 + NU] * g) * f; const o = (Math.round(q) * NU + (Math.round(p) + NU) % NU) * 4; cover.set(R.cover.subarray(o, o + 4), k * 4); }
      if (w > 0) { v += (this.midAt(x, z) - v) * w; if (w > .5) cover.set(this.coverAt(x, z), k * 4); } h[k] = v; } }
    const mid = new Uint8Array(512 * 512 * 4); for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) mid.set(this.coverAt(cx + (i - 255.5) * 16, cz + (j - 255.5) * 16), (j * 512 + i) * 4); return { NU, NV, C0, C1, h, cover, mid, at: R.at };
  }
}
