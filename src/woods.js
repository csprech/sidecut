// How thick the forest stands anywhere on the map, from the shape of the land: it stops at the tree line, thins out on cliffs and in the gullies
// that avalanches keep clean, holds on to the ribs between them, and leaves meadows on the flat valley floor. 0 is open snow, 1 a closed wood.
// The planting outside the slopes, the far cards and the colour of distant hillsides all read this one map.
import { clamp, lerp, smooth, noise, fbm } from './util.js';
export const WN = 512, WMID = 16, WFAR = 128; // two square maps: 16 m cells out to 4 km, 128 m cells out to 33 km

const cover = (o, x, z, h, slope, curve, far) => { // curve: how hollow the ground is here, positive in gullies
  const n = noise(x * .0041 + 3.1, z * .0041) * .6 + noise(x * .013, z * .013 + 8) * .4, top = 1 - smooth(o.line - 170, o.line + 60, h + n * 120); if (top <= 0) return 0;
  const steep = 1 - smooth(.82, 1.12, slope + n * .12), slide = smooth(.0010, .0055, curve) * smooth(.34, .58, slope), rib = smooth(.0006, .004, -curve) * .22, field = smooth(.02, .11, slope + n * .03);
  const patch = smooth(-.30, .10, fbm(x * .0013 + 9.3, z * .0013 + 1.7, far ? 2 : 3) + (o.den - .42) * .45 + rib + .16 - (1 - field) * .42);
  return top * steep * (1 - .85 * slide) * patch * clamp(.40 + o.den * .85);
};
function map(o, cell, at, far) { const N = WN, p = far ? 1 : 3, w = N + 2 * p, H = new Float32Array(w * w), D = new Uint8Array(N * N), e = cell * p; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) H[j * w + i] = at((i - p + .5 - N / 2) * cell, (j - p + .5 - N / 2) * cell);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = (j + p) * w + i + p, h = H[k]; if (h > o.line + 190 || o.wet && o.wet((i + .5 - N / 2) * cell, (j + .5 - N / 2) * cell, h - 1) > 0) continue; const gx = (H[k + 1] - H[k - 1]) / (2 * cell), gz = (H[k + w] - H[k - w]) / (2 * cell), q = (H[k + p] + H[k - p] + H[k + w * p] + H[k - w * p] - 4 * h) / (e * e) * (far ? .8 : 1); D[j * N + i] = 255 * cover(o, (i + .5 - N / 2) * cell, (j + .5 - N / 2) * cell, h, Math.hypot(gx, gz) * (far ? 1.4 : 1), q, far); } return D; }

export class Woods {
  constructor(T, spec) { const t = spec.trees || {}; this.T = T; this.o = { line: t.line ?? 1e9, den: t.density ?? 0, wet: T.water == null ? null : (x, z, h) => T.deep(x, z, h) }; this.none = !(this.o.den > .02); const [h, n] = [T.mid, Math.round(Math.sqrt(T.mid.length))], near = (x, z) => { const i = clamp(Math.round(x / 8 + n / 2 - .5), 0, n - 1), j = clamp(Math.round(z / 8 + n / 2 - .5), 0, n - 1); return h[j * n + i]; }; this.mid = this.none ? new Uint8Array(WN * WN) : map(this.o, WMID, near, false); }
  get far() { if (!this._far) { const h = this.T.far; this._far = this.none ? new Uint8Array(WN * WN) : map(this.o, WFAR, (x, z) => h[clamp(Math.round(z / WFAR + WN / 2 - .5), 0, WN - 1) * WN + clamp(Math.round(x / WFAR + WN / 2 - .5), 0, WN - 1)], true); } return this._far; }
  at(x, z) { const u = clamp(x / WMID + WN / 2 - .5, 0, WN - 1.001), v = clamp(z / WMID + WN / 2 - .5, 0, WN - 1.001), i = Math.floor(u), j = Math.floor(v), a = this.mid, k = j * WN + i; return lerp(lerp(a[k], a[k + 1], u - i), lerp(a[k + WN], a[k + WN + 1], u - i), v - j) / 255; }
}
