// Which squares of the mountain are drawn, and how fine each one is. This runs for the picture and again for every shadow map, some 2500 squares a frame,
// so it makes no objects at all: height bounds lie in flat arrays, four children side by side, worked out the first time a square is looked at.
// Squares that lie wholly inside a side of the view are not tested against that side again further down, and the nearest child comes first,
// so that near ground is drawn before what it hides.
const CAP = 65536;
export class Quads {
  constructor(root, max, edge = root) { this.root = root; this.max = max; this.edge = edge; this.lo = new Float32Array(CAP); this.hi = new Float32Array(CAP); this.kid = new Int32Array(CAP); this.pl = new Float64Array(24); this.clear(); }
  clear() { this.n = 2; this.kid[1] = 0; this.lo[1] = this.hi[1] = NaN; }
  // lowest and highest ground in a square, with room for what the grid of samples misses
  bound(b, x, z, s) { const T = this.T, st = s > 2048 ? 12 : 4, E = this.edge, x0 = x > -E ? x : -E, z0 = z > -E ? z : -E, dx = ((x + s < E ? x + s : E) - x0) / st, dz = ((z + s < E ? z + s : E) - z0) / st; let lo = 1e9, hi = -1e9; for (let i = 0; i <= st; i++) for (let j = 0; j <= st; j++) { const h = T.wide(x0 + dx * i, z0 + dz * j); if (h < lo) lo = h; if (h > hi) hi = h; } const p = Math.min(s * .3, 260) + this.pad; this.lo[b] = lo - p; this.hi[b] = hi + p; }
  // writes x, z, size and distance of the squares into `out` and returns how many there are. hy: height of the ground under the camera, foc: where the rider is, frustum: what is in view
  pick(out, T, eye, hy, foc, frustum, K, leaf, near, maxDist, pad) {
    if (this.n > CAP - 16384) this.clear(); this.T = T; this.pad = pad; this.out = out; this.c = 0; this.ex = eye.x; this.ez = eye.z; this.ey2 = (eye.y - hy) * (eye.y - hy); this.fx = foc.x; this.fz = foc.z; this.K = K; this.leaf = leaf; this.near = near; this.far2 = maxDist * maxDist;
    let m = 0; if (frustum) { const p = this.pl; for (let i = 0; i < 6; i++) { const q = frustum.planes[i], n = q.normal; p[i * 4] = n.x; p[i * 4 + 1] = n.y; p[i * 4 + 2] = n.z; p[i * 4 + 3] = q.constant; } m = 63; }
    this.walk(-this.root / 2, -this.root / 2, this.root, 1, m); return this.c;
  }
  walk(x, z, s, b, m) {
    const X = x + s, Z = z + s, E = this.edge; if (x >= E || z >= E || X <= -E || Z <= -E) return;
    if (this.lo[b] !== this.lo[b]) this.bound(b, x, z, s);
    if (m) { const lo = this.lo[b], hi = this.hi[b], p = this.pl; for (let i = 0, o = 0; i < 6; i++, o += 4) { if (!(m & 1 << i)) continue; const a = p[o], c = p[o + 1], d = p[o + 2], w = p[o + 3]; if (a * (a > 0 ? X : x) + c * (c > 0 ? hi : lo) + d * (d > 0 ? Z : z) + w < 0) return; if (a * (a > 0 ? x : X) + c * (c > 0 ? lo : hi) + d * (d > 0 ? z : Z) + w >= 0) m &= ~(1 << i); } }
    const ex = this.ex, ez = this.ez, fx = this.fx, fz = this.fz, dx = x > ex ? x - ex : ex > X ? ex - X : 0, dz = z > ez ? z - ez : ez > Z ? ez - Z : 0, gx = x > fx ? x - fx : fx > X ? fx - X : 0, gz = z > fz ? z - fz : fz > Z ? fz - Z : 0, e2 = dx * dx + dz * dz + this.ey2, f2 = gx * gx + gz * gz, d2 = e2 < f2 ? e2 : f2; if (d2 > this.far2) return;
    const r = s * this.K; if (s > E || (s > this.leaf || s > this.near && d2 < 1156) && d2 < r * r * .25) {
      const h = s / 2, cx = x + h, cz = z + h, q = (ex > cx ? 1 : 0) | (ez > cz ? 2 : 0); let k = b, one = 0; if (h >= 16 && (this.kid[b] || this.n < CAP - 4)) { k = this.kid[b]; if (!k) { k = this.kid[b] = this.n; this.n += 4; for (let i = k; i < k + 4; i++) { this.kid[i] = 0; this.lo[i] = NaN; } } one = 1; } // squares under 16 m share the bounds of the one above
      for (let i = 0; i < 4; i++) { const c = i ^ q; this.walk(c & 1 ? cx : x, c & 2 ? cz : z, h, k + c * one, m); } return;
    }
    if (this.c < this.max) { const o = this.c++ * 4, a = this.out; a[o] = x; a[o + 1] = z; a[o + 2] = s; a[o + 3] = r; }
  }
}
