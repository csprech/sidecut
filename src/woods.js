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

// Where trees really stand in the playable field, for places that carry a map of it (tools/dem/stand.py): 128 x 256 cells of 8 m, two bits each, how many thirds are wooded.
// Between the middles of the cells it blends, a little noise frays the edge, and a few small ones stand about outside
export const standOf = s => { const b = atob(s), a = new Uint8Array(32768); for (let i = 0; i < a.length; i++) a[i] = (b.charCodeAt(i >> 2) >> (i & 3) * 2 & 3) * 85; return a; };
export const standAt = (a, x, z) => { const u = clamp(x / 8 + 63.5, 0, 126.999), v = clamp(z / 8 + 127.5, 0, 254.999), i = Math.floor(u), j = Math.floor(v), k = j * 128 + i, q = lerp(lerp(a[k], a[k + 1], u - i), lerp(a[k + 128], a[k + 129], u - i), v - j) / 255; return q > 0 ? Math.max(smooth(.28, .72, q + .22 * noise(x * .13 + 5, z * .13)), .06 * smooth(.02, .2, q)) : 0; };
// Where the single trees stand, for places somebody has looked at from the air (tools/dem/trees.py): how likely a tree is at a spot, or -1 where the picture ends or there is none. p: 4 m cells around the middle of the field, 255 is all crowns
export const crowns = (p, x, z) => { if (!p) return -1; const i = Math.floor((x - (p.ox || 0)) / 4 + p.w / 2), j = Math.floor((z - (p.oz || 0)) / 4 + p.h / 2); return i < 0 || j < 0 || i >= p.w || j >= p.h ? -1 : Math.min(1, p.a[(j * p.w + i) * p.ch] / 140); };
export class Woods {
  constructor(T, spec) { const t = spec.trees || {}; this.T = T; this.o = { line: t.line ?? 1e9, den: t.density ?? 0, wet: T.water == null ? null : (x, z, h) => T.deep(x, z, h) }; this.none = !(this.o.den > .02); const [h, n] = [T.mid, Math.round(Math.sqrt(T.mid.length))], near = (x, z) => { const i = clamp(Math.round(x / 8 + n / 2 - .5), 0, n - 1), j = clamp(Math.round(z / 8 + n / 2 - .5), 0, n - 1); return h[j * n + i]; }; if (spec.base?.type === 'real' && T.ring) return this.real(T.ring, h, n); this.mid = this.none ? new Uint8Array(WN * WN) : map(this.o, WMID, near, false); }
  // where satellites saw the forest (ring.js). The tree line is the height that 97 of 100 wooded spots stay below
  real(R, h, n) { const a = this.mid = new Uint8Array(WN * WN), H = new Uint32Array(900), k = clamp(.5 + this.o.den * .6, .55, 1), y = i => h[(i / WN | 0) * 2 * n + i % WN * 2]; let all = 0; for (let i = 0; i < a.length; i++) if (R.mid[i * 4] > 160) { H[clamp(y(i) / 10 | 0, 0, 899)]++; all++; } this.none = all < 60; if (this.none) return; let q = 0, s = 0; while (s < all * .97) s += H[q++]; const line = this.o.line = q * 10 + 40; for (let i = 0; i < a.length; i++) a[i] = R.mid[i * 4] * k * (1 - .45 * smooth(line - 160, line + 20, y(i))); }
  get far() { if (!this._far) { const h = this.T.far; this._far = this.none ? new Uint8Array(WN * WN) : map(this.o, WFAR, (x, z) => h[clamp(Math.round(z / WFAR + WN / 2 - .5), 0, WN - 1) * WN + clamp(Math.round(x / WFAR + WN / 2 - .5), 0, WN - 1)], true); } return this._far; }
  at(x, z) { const T = this.T, u = clamp((x - T.ox) / WMID + WN / 2 - .5, 0, WN - 1.001), v = clamp((z - T.oz) / WMID + WN / 2 - .5, 0, WN - 1.001), i = Math.floor(u), j = Math.floor(v), a = this.mid, k = j * WN + i; return lerp(lerp(a[k], a[k + 1], u - i), lerp(a[k + WN], a[k + WN + 1], u - i), v - j) / 255; }
}
