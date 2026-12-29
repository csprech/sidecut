// Which squares of the mountain are drawn, and how fine each one is. This runs for the picture and again for every shadow map, some 2500 squares a frame,
// so it makes no objects at all: height bounds lie in flat arrays, four children side by side, worked out the first time a square is looked at.
// Inside the 1 m play field, exact min/max bounds are kept in a 16 m pyramid so sculpted canyons, walls and jumps are never culled.
// Squares that lie wholly inside a side of the view are not tested against that side again further down, and the nearest child comes first,
// so that near ground is drawn before what it hides.
// The squares are counted from the middle of the field; what comes in and goes out is in places on the mountain.
import { PW, PH } from '../terrain.js';
const CAP = 65536, OFF = [0, 8192, 10240, 10752, 10880, 10912], LW = [64, 32, 16, 8, 4, 2], PTOT = 10920;
export class Quads {
  constructor(root, max, edge = root) { this.root = root; this.max = max; this.edge = edge; this.lo = new Float32Array(CAP); this.hi = new Float32Array(CAP); this.kid = new Int32Array(CAP); this.pl = new Float64Array(24); this.plo = new Float32Array(PTOT); this.phi = new Float32Array(PTOT); this.clear(); }
  resetNodes() { this.n = 2; this.kid[1] = 0; this.lo[1] = this.hi[1] = NaN; }
  clear() { this.resetNodes(); this.pT = null; }
  bake(T) { if (!T?.play) { this.pT = null; return; } this.pT = T; this.updateCells(T.play, 0, 0, 63, 127); }
  update(T, rect) {
    if (!T?.play) { this.clear(); return; }
    if (!rect || this.pT !== T) { this.clear(); return; }
    const cx0 = rect[0] > 2 ? rect[0] - 2 >> 4 : 0, cz0 = rect[1] > 2 ? rect[1] - 2 >> 4 : 0;
    const cx1 = rect[2] + 2 < PW ? rect[2] + 2 >> 4 : 63, cz1 = rect[3] + 2 < PH ? rect[3] + 2 >> 4 : 127;
    this.updateCells(T.play, cx0, cz0, cx1, cz1); this.resetNodes();
  }
  updateCells(P, cx0, cz0, cx1, cz1) {
    const plo = this.plo, phi = this.phi;
    for (let cz = cz0; cz <= cz1; cz++) {
      const j0 = cz * 16 > 2 ? cz * 16 - 2 : 0, j1 = cz * 16 + 17 < PH ? cz * 16 + 17 : PH - 1;
      for (let cx = cx0; cx <= cx1; cx++) {
        const i0 = cx * 16 > 2 ? cx * 16 - 2 : 0, i1 = cx * 16 + 17 < PW ? cx * 16 + 17 : PW - 1;
        let lo = 1e9, hi = -1e9;
        for (let j = j0; j <= j1; j++) { const r = j * PW; for (let i = i0; i <= i1; i++) { const h = P[r + i]; if (h < lo) lo = h; if (h > hi) hi = h; } }
        const k = cz * 64 + cx; plo[k] = lo; phi[k] = hi;
      }
    }
    let a0 = cx0, b0 = cz0, a1 = cx1, b1 = cz1;
    for (let l = 1; l < 6; l++) {
      a0 >>= 1; b0 >>= 1; a1 >>= 1; b1 >>= 1;
      const pw = LW[l - 1], w = LW[l], po = OFF[l - 1], o = OFF[l];
      for (let z = b0; z <= b1; z++) {
        const r0 = po + z * 2 * pw, r1 = r0 + pw, dst = o + z * w;
        for (let x = a0; x <= a1; x++) {
          const c = x * 2, l0 = plo[r0 + c], l1 = plo[r0 + c + 1], l2 = plo[r1 + c], l3 = plo[r1 + c + 1], h0 = phi[r0 + c], h1 = phi[r0 + c + 1], h2 = phi[r1 + c], h3 = phi[r1 + c + 1];
          const la = l0 < l1 ? l0 : l1, lb = l2 < l3 ? l2 : l3, ha = h0 > h1 ? h0 : h1, hb = h2 > h3 ? h2 : h3;
          plo[dst + x] = la < lb ? la : lb; phi[dst + x] = ha > hb ? ha : hb;
        }
      }
    }
  }
  // lowest and highest ground in a square, with room for what the grid of samples misses
  bound(b, x, z, s) {
    const T = this.T, X = x + s, Z = z + s, E = this.edge, pad = this.pad;
    const inPlay = this.pT === T && x < 512 && X > -512 && z < 1024 && Z > -1024;
    const purePlay = inPlay && x >= -486 && X <= 486 && z >= -998 && Z <= 998;
    let lo = 1e9, hi = -1e9;
    if (!purePlay) {
      const st = s > 2048 ? 12 : 4, x0 = x > -E ? x : -E, z0 = z > -E ? z : -E, dx = ((X < E ? X : E) - x0) / st, dz = ((Z < E ? Z : E) - z0) / st;
      for (let i = 0; i <= st; i++) for (let j = 0; j <= st; j++) { const h = T.wide(x0 + dx * i + T.ox, z0 + dz * j + T.oz); if (h < lo) lo = h; if (h > hi) hi = h; }
      const p = Math.min(s * .3, 260) + pad; lo -= p; hi += p;
    }
    if (inPlay) {
      let plo = 1e9, phi = -1e9;
      if (s <= 512) {
        const l = 27 - Math.clz32(s), k = OFF[l] + ((z + 1024) >> (l + 4)) * LW[l] + ((x + 512) >> (l + 4));
        plo = this.plo[k]; phi = this.phi[k];
      } else {
        const o = OFF[5], i0 = x > -512 ? (x + 512) >> 9 : 0, i1 = X < 512 ? ((X + 512) >> 9) - 1 : 1, j0 = z > -1024 ? (z + 1024) >> 9 : 0, j1 = Z < 1024 ? ((Z + 1024) >> 9) - 1 : 3;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = o + j * 2 + i; if (this.plo[k] < plo) plo = this.plo[k]; if (this.phi[k] > phi) phi = this.phi[k]; }
      }
      if (plo - pad < lo) lo = plo - pad;
      if (phi + pad > hi) hi = phi + pad;
    }
    this.lo[b] = lo; this.hi[b] = hi;
  }
  // writes x, z, size and distance of the squares into `out` and returns how many there are. hy: height of the ground under the camera, foc: where the rider is, frustum: what is in view
  pick(out, T, eye, hy, foc, frustum, K, leaf, near, maxDist, pad) {
    if (this.n > CAP - 16384) this.resetNodes(); if (T.play && this.pT !== T) this.bake(T); this.T = T; this.pad = pad; this.out = out; this.c = 0; const ox = this.ox = T.ox || 0, oz = this.oz = T.oz || 0; this.ex = eye.x - ox; this.ez = eye.z - oz; this.ey2 = (eye.y - hy) * (eye.y - hy); this.fx = foc.x - ox; this.fz = foc.z - oz; this.K = K; this.leaf = leaf; this.near = near; this.far2 = maxDist * maxDist;
    let m = 0; if (frustum) { const p = this.pl; for (let i = 0; i < 6; i++) { const q = frustum.planes[i], n = q.normal; p[i * 4] = n.x; p[i * 4 + 1] = n.y; p[i * 4 + 2] = n.z; p[i * 4 + 3] = q.constant + n.x * ox + n.z * oz; } m = 63; }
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
    if (this.c < this.max) { const o = this.c++ * 4, a = this.out; a[o] = x + this.ox; a[o + 1] = z + this.oz; a[o + 2] = s; a[o + 3] = r; }
  }
}
