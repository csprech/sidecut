// One wind for everything, in metres per second. The weather says how hard it blows ten metres above open ground. Here is what becomes of that at any place and time:
// faster over ridges and through notches, calm or turning back behind them, held up by the forest, weaker near the snow, and in gusts with a front and a tail that travel
// across the mountain, so that they reach one tree after the other, then the flags, then your jacket. The processor (Wind.at) and the shaders (windAt in WIND) read the same
// two pictures and the same four numbers: a map of the land, worked out once per mountain, and a pattern of gusts that never changes but slides downwind.
// Terrain after Liston and Elder 2006 (MicroMet; the turn round a hill is Ryan 1977), shelter after Winstral, Elder and Davis 2002, the gain over a ridge after Jackson and Hunt 1975.
// Sliding a pattern by an offset instead of drawing it anew is the idea of the paged wind field on blueprintbin.com.
import * as THREE from 'three';
import { G, AT } from './render/shaders.js';
import { all, clamp, lerp, smooth, noise, rng } from './util.js';
import { WIND_FIT } from './windData.js';

export const MW = 192, MH = 320, CELL = 8, TILE = 640, TN = 128; // the map: 8 m cells round the field. The gusts: 128 x 128 over 640 m
const DX = .8, DZ = .6, FINE = 3.7, RUN = 1.5, PAD = 72; // the usual wind, which the weather turns by 20 degrees at most. Gusts are born higher up and travel faster than the wind down here (over a wood about 1.8 times, Finnigan 2000)
const X0 = MW * CELL / 2, Z0 = MH * CELL / 2, frac = x => x - Math.floor(x), LN = 1 / Math.log(2000);

// needs uWind declared before it
export const WIND = AT + /* glsl */`uniform sampler2D uWindM, uGustT; uniform vec4 uGust; // the land, the gust pattern, and how far the two layers of gusts have come
vec4 windMap(vec2 p){ return textureLod(uWindM, (p - uAt)/vec2(${2 * X0}., ${2 * Z0}.) + .5, 0.)*vec4(2.4, 1., 1., 1.) - vec4(.2, .5, 0., 0.); } // share along the wind, share across it, strength of the gusts, forest
vec2 gusts(vec2 p){ vec2 q = vec2(dot(p, vec2(${DX}, ${DZ})), dot(p, vec2(-${DZ}, ${DX})))/${TILE}.; return vec2(textureLod(uGustT, q - uGust.xy, 0.).r, textureLod(uGustT, q*${FINE} - uGust.zw, 0.).r); }
float tall(float h, float wood){ return log(max(h, .05)*200.)*${LN.toFixed(5)}*(1. - .82*wood*(1. - smoothstep(4., 14., h))); }
vec2 windAt(vec2 p, float h){ vec4 m = windMap(p); vec2 g = gusts(p); float u = smoothstep(15., 90., h), a = mix(m.x, 1., u) + m.z*(g.x + .35*g.y)*(1. - .5*u), b = m.y*(1. - u) + m.z*.5*g.y; return (uWind*a + vec2(-uWind.y, uWind.x)*b)*tall(h, m.w); }
`;

// The pattern of the gusts, tileable: x is downwind. A steep, bowed and ragged front, some 10 m deep, and behind it a tail that dies away over 20 to 130 m. Mean 0, deviation 1
let tile = null; export function gustTile() {
  if (tile) return tile; const N = TN, m = TILE / N, g = tile = new Float32Array(N * N), r = rng(4711);
  for (let k = 0; k < 36; k++) {
    const x0 = r() * N, y0 = r() * N, tail = (20 + 110 * r() * r()) / m, wide = (20 + 60 * r()) / m, front = (7 + 6 * r()) / m, amp = .55 + 1.5 * r() * r(), bow = wide * (.25 + .4 * r()), p1 = r() * 6.3, p2 = r() * 6.3, a = Math.ceil(wide * 2.2);
    for (let j = -a; j <= a; j++) { const e = j / wide, side = Math.exp(-e * e) * amp, at = x0 - bow * e * e + Math.sin(e * 3.1 + p1) * 1.1 + Math.sin(e * 7.3 + p2) * .5, lo = Math.floor(at - tail * 3.5), hi = Math.ceil(at + front * 2.4), row = (((Math.round(y0) + j) % N + N) % N) * N; for (let i = lo; i <= hi; i++) { const x = i - at; g[row + (i % N + N) % N] += side * (x > 0 ? Math.exp(-x * x / (front * front)) : Math.exp(x / tail)); } }
  }
  const wave = (x, y, p) => { const u = x / N * p, v = y / N * p, a = u / p, b = v / p; return lerp(lerp(noise(u + 7, v), noise(u + 7 - p, v), a), lerp(noise(u + 7, v - p), noise(u + 7 - p, v - p), a), b); }; let s = 0, q = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) s += g[j * N + i] += .38 * wave(i, j, 8) + .20 * wave(i + 31, j, 20);
  s /= N * N; for (let i = 0; i < g.length; i++) q += (g[i] -= s) ** 2; q = Math.sqrt(q / g.length); for (let i = 0; i < g.length; i++) g[i] /= q; return g;
}
export function gustTex() { const t = new THREE.DataTexture(Uint16Array.from(gustTile(), THREE.DataUtils.toHalfFloat), TN, TN, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }

export class Wind {
  constructor() { this.g = gustTile(); this.m = new Float32Array(MW * MH * 4); this.off = [0, 0, 0, 0]; this.o = { x: 0, y: 0, z: 0 }; this.blow = 0; for (let i = 0; i < this.m.length; i += 4) { this.m[i] = 1; this.m[i + 2] = .24; } this.ox = this.oz = 0; this.restart(); }
  // the same gusts at the same time after every start, so that the same try stays the same
  restart() { this.off = [.13, .41, .27, .66]; }
  // what the land does to a wind from the usual side
  load(T, made = all(this.make(T))) {
    this.ox = T.ox || 0; this.oz = T.oz || 0; G.uAt.value.set(this.ox, this.oz); const { S, W, M } = made; this.m = M; const d = this.tex?.image.data || new Uint8Array(MW * MH * 4); for (let i = 0; i < d.length; i += 4) { d[i] = clamp((M[i] + .2) / 2.4) * 255 + .5; d[i + 1] = clamp(M[i + 1] + .5) * 255 + .5; d[i + 2] = clamp(M[i + 2]) * 255 + .5; d[i + 3] = clamp(M[i + 3]) * 255 + .5; }
    if (!this.tex) { const t = this.tex = new THREE.DataTexture(d, MW, MH, THREE.RGBAFormat, THREE.UnsignedByteType); t.minFilter = t.magFilter = THREE.LinearFilter; } this.tex.needsUpdate = true; G.uWindM.value = this.tex; this.S = S; this.sw = W; return this;
  }
  // the sums for it, a few rows at a time
  *make(T) {
    const ox = T.ox || 0, oz = T.oz || 0;
    const W = MW + 2 * PAD, H = MH + 2 * PAD, S = new Float32Array(W * H), C = new Float32Array(W * H), n = Math.round(Math.sqrt(T.mid.length)), o = n / 2 - W / 2, p = n / 2 - H / 2; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) S[j * W + i] = T.mid[(j + p) * n + i + o];
    if (T.play) for (let b = 0; b < 256; b++) for (let a = 0; a < 128; a++) { let s = 0; for (let y = 1; y < 8; y += 2) for (let x = 1; x < 8; x += 2) s += T.play[(b * 8 + y) * 1024 + a * 8 + x]; S[(b + H / 2 - 128) * W + a + W / 2 - 64] = s / 16; }
    for (const t of T.trees || []) { const i = Math.floor((t.x - ox) / CELL + W / 2), j = Math.floor((t.z - oz) / CELL + H / 2); if (i > 0 && j > 0 && i < W - 1 && j < H - 1) for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) C[(j + v) * W + i + u] += t.s / 72; } for (let i = 0; i < C.length; i++) C[i] = 1 - Math.exp(-C[i]);
    const J = [], K = [], tap = (x, z) => { x /= CELL; z /= CELL; const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j; J.push(j * W + i); K.push((1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v); }, near = [48, 128, 320], far = [16, 32, 56, 88, 128, 184, 256, 352, 512]; // the four neighbours and their weights at a fixed distance from any cell
    for (const l of near) { tap(-l * DX, -l * DZ); tap(l * DX, l * DZ); tap(-l * DZ, l * DX); tap(l * DZ, -l * DX); } for (const l of far) tap(-l * DX, -l * DZ); const Q = Int32Array.from(J), B = Float64Array.from(K), get = (A, k, q) => { k += Q[q]; q *= 4; return A[k] * B[q] + A[k + 1] * B[q + 1] + A[k + W] * B[q + 2] + A[k + W + 1] * B[q + 3]; }, raw = new Float32Array(MW * MH * 4), die = far.map(l => Math.exp(-l / 45));
    yield; for (let j = 0; j < MH; j++) { if (j && j % 16 === 0) yield; for (let i = 0; i < MW; i++) {
      const k = (j + PAD) * W + i + PAD, h = S[k]; let hill = 0, dip = 0, gap = 0, al = 0, ac = 0, t = 0, wood = C[k];
      for (let n = 0; n < 3; n++) { const l = near[n], ha = get(S, k, n * 4), hb = get(S, k, n * 4 + 1), hc = get(S, k, n * 4 + 2), hd = get(S, k, n * 4 + 3), r = (h - (ha + hb) / 2) / l, w = Math.min(hc, hd) - h; if (r > hill) hill = r; if (-r > dip) dip = -r; if (w > 0) gap = Math.max(gap, Math.min(.35, w / l) * smooth(-.12, .02, r)); if (!n) { al = (hb - ha) / 96; ac = (hc - hd) / 96; } }
      for (let n = 0; n < 9; n++) { const v = (get(S, k, 12 + n) - h - 1) / far[n]; if (v > t) t = v; if (n < 4) { const c = get(C, k, 12 + n) * die[n]; if (c > wood) wood = c; } }
      const lee = smooth(.14, .46, t), femHill = 4 * clamp(WIND_FIT.ridgeSlope / .95, .85, 1.15), femNotch = 1.3 * clamp(.85 + .5 * WIND_FIT.notchGain, .9, 1.15), femDefl = .35 * clamp(WIND_FIT.deflectGain / .24, .85, 1.15), gain = 1 + 1.1 * Math.tanh(femHill * hill / 1.1) - .55 * Math.tanh(3 * dip / .55) + .25 * clamp(al, -.6, .6) + femNotch * gap, r = gain * (1 - .92 * lee) - .16 * smooth(.6, 1, lee), g = Math.hypot(al, ac), f = smooth(0, 100, Math.min(i, j, MW - 1 - i, MH - 1 - j) * CELL), q = (j * MW + i) * 4;
      raw[q] = lerp(1, clamp(r, -.2, 2.2), f); raw[q + 1] = -femDefl * Math.min(1, g * 1.6) * 2 * al * ac / (g * g + 1e-4) * f * (1 - lee); raw[q + 2] = lerp(.24, Math.min(.95, (.24 * lerp(1, Math.max(0, r), .5) + .08 * lee) * (1 + .7 * wood)), f); raw[q + 3] = wood * f;
    } }
    const M = new Float32Array(raw.length), R = MW * 4; M.set(raw); for (let j = 1; j < MH - 1; j++) for (let q = j * R + 4, e = q + R - 8; q < e; q++) M[q] = (raw[q] * 4 + (raw[q - 4] + raw[q + 4] + raw[q - R] + raw[q + R]) * 2 + raw[q - R - 4] + raw[q - R + 4] + raw[q + R - 4] + raw[q + R + 4]) / 16;
    return { S, W, M };
  }
  // wx, wz: the wind of the weather. Everything here lives in the frame of the usual wind
  step(dt, wx, wz) { const O = this.off, a = (wx * DX + wz * DZ) * RUN * dt / TILE, b = (wz * DX - wx * DZ) * RUN * dt / TILE; O[0] = frac(O[0] + a); O[1] = frac(O[1] + b); O[2] = frac(O[2] + a * FINE * .8); O[3] = frac(O[3] + b * FINE * .8); this.wx = wx; this.wz = wz; }
  gust(x, z, layer = 0) { const N = TN, g = this.g, O = this.off, f = layer ? FINE : 1; let u = frac((x * DX + z * DZ) / TILE * f - O[layer * 2]) * N - .5, v = frac((z * DX - x * DZ) / TILE * f - O[layer * 2 + 1]) * N - .5; const i = Math.floor(u), j = Math.floor(v), i0 = (i + N) % N, i1 = (i + 1) % N, j0 = (j + N) % N * N, j1 = (j + 1) % N * N; u -= i; v -= j; return lerp(lerp(g[j0 + i0], g[j0 + i1], u), lerp(g[j1 + i0], g[j1 + i1], u), v); }
  land(x, z, c) { const u = clamp((x - this.ox + X0) / CELL - .5, 0, MW - 1.001), v = clamp((z - this.oz + Z0) / CELL - .5, 0, MH - 1.001), i = Math.floor(u), j = Math.floor(v), k = (j * MW + i) * 4 + c, M = this.m; return lerp(lerp(M[k], M[k + 4], u - i), lerp(M[k + MW * 4], M[k + MW * 4 + 4], u - i), v - j); } // c: 0 along, 1 across, 2 gusts, 3 forest
  // how much the ground rises downwind, for snow that has to follow it
  rise(x, z, dx, dz) { const S = this.S, W = this.sw; if (!S) return 0; const i = clamp(Math.floor((x - this.ox) / CELL + W / 2), 1, W - 2), j = clamp(Math.floor((z - this.oz) / CELL + S.length / W / 2), 1, S.length / W - 2), k = j * W + i; return ((S[k + 1] - S[k - 1]) * dx + (S[k + W] - S[k - W]) * dz) / (2 * CELL); }
  // the wind at a place, h metres above the snow
  at(x, z, h = 2, o = this.o) {
    const w = this.land(x, z, 3), s = this.land(x, z, 2), g = this.gust(x, z), f = this.gust(x, z, 1), u = smooth(15, 90, h), a = lerp(this.land(x, z, 0), 1, u) + s * (g + .35 * f) * (1 - .5 * u), b = this.land(x, z, 1) * (1 - u) + s * .5 * f, k = Math.log(Math.max(h, .05) * 200) * LN * (1 - .82 * w * (1 - smooth(4, 14, h))), X = this.wx || 0, Z = this.wz || 0;
    o.x = (X * a - Z * b) * k; o.z = (Z * a + X * b) * k; o.y = this.rise(x, z, o.x, o.z) * Math.exp(-h / 40); return o;
  }
  // once a frame, before anything is moved or drawn by it: what reaches the rider, and what is heard at the camera
  frame(g, dt) {
    const U = G.uWind.value, O = G.uWindO.value, T = g.T, p = g.focus, c = g.e.cam.position, o = this.o; this.step(dt, U.x, U.y); O.x += U.x * dt; O.y += U.y * dt; G.uGust.value.fromArray(this.off);
    this.at(p.x, p.z, clamp(p.y - T.ground(p.x, p.z), 1, 60), o); g.fx.wind.set(o.x, 0, o.z); const v = Math.hypot(o.x, o.z), lvl = g.rider?.assist?.lvl ?? 1, k = lvl > 1 ? 0 : lvl > .5 && v > 7 ? (7 + 4 * (1 - Math.exp((7 - v) / 4))) / v : 1, A = T.air ||= { x: 0, z: 0 }; A.x = o.x * k; A.z = o.z * k; // the push on the rider: on Simulation as it blows. On Standard honest up to 25 km/h, then held back a little, and none on Chill
    this.at(c.x, c.z, 9, o); g.gale = Math.hypot(o.x, o.z); this.at(c.x, c.z, 4, o); this.blow = (this.blow + (2.4 + 1.15 * Math.hypot(o.x, o.z)) * dt) % (200 * Math.PI); G.uBlow.value = this.blow; // cloth flaps faster in a gust. Counted up here, because time times a speed that changes would run away
  }
}
