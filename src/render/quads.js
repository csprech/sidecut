// Which squares of the mountain are drawn, and how fine each one is. This runs for the picture and again for every shadow map, some 2500 squares a frame,
// so it makes no objects at all: height bounds lie in flat arrays, four children side by side, worked out the first time a square is looked at.
// Inside the 1 m play field, exact min/max bounds are kept in a 16 m pyramid so sculpted canyons, walls and jumps are never culled.
// Squares that lie wholly inside a side of the view are not tested against that side again further down, and the nearest child comes first,
// so that near ground is drawn before what it hides.
// For the picture the squares that show snow and nothing else come in a list of their own: no stone within sixteen metres, not near the edge of the field, above all water. On a glacier also no crevasse, and nothing so steep that the ice comes through.
// Of the others, those that may still show snow are in a third list as well (ground.js draws them twice).
// The squares are counted from the middle of the field; what comes in and goes out is in places on the mountain.
import { PW, PH } from '../terrain.js';
const STEEP = (2 * .72) ** 2, CAP = 65536, OFF = [0, 8192, 10240, 10752, 10880, 10912], LW = [64, 32, 16, 8, 4, 2], PTOT = 10920;
export class Quads {
  constructor(root, max, edge = root) { this.root = root; this.max = max; this.edge = edge; this.lo = new Float32Array(CAP); this.hi = new Float32Array(CAP); this.kid = new Int32Array(CAP); this.pl = new Float64Array(24); this.plo = new Float32Array(PTOT); this.phi = new Float32Array(PTOT); this.rock = new Uint8Array(8192); this.mix = new Uint8Array(PTOT); this.sea = -1e9; this.ice = false; this.not = 1; this.c2 = this.c3 = 0; this.known = new Map(); /* what hidden.js knows of each square */ this.clear(); }
  resetNodes() { this.n = 2; this.kid[1] = 0; this.lo[1] = this.hi[1] = NaN; }
  clear() { this.resetNodes(); this.pT = null; }
  bake(T) { if (!T?.play) { this.pT = null; return; } this.pT = T; this.updateCells(T.play, 0, 0, 63, 127); this.stones(T, 0, 0, 63, 127); }
  update(T, rect) {
    if (!T?.play) { this.clear(); return; }
    if (!rect || this.pT !== T) { this.clear(); return; }
    const cx0 = rect[0] > 2 ? rect[0] - 2 >> 4 : 0, cz0 = rect[1] > 2 ? rect[1] - 2 >> 4 : 0;
    const cx1 = rect[2] + 2 < PW ? rect[2] + 2 >> 4 : 63, cz1 = rect[3] + 2 < PH ? rect[3] + 2 >> 4 : 127;
    this.updateCells(T.play, cx0, cz0, cx1, cz1); this.stones(T, Math.max(0, cx0 - 1), Math.max(0, cz0 - 1), Math.min(63, cx1 + 1), Math.min(127, cz1 + 1)); this.resetNodes();
  }
  // where stone can show (1), and on a glacier bare ice (2, see icefield.js): in squares of sixteen metres, each one counted with all round it, and the bigger ones put together from these. A field that knows nothing of its stone is taken for stone all over.
  // Ice shows in crevasses, which have their depth in the fourth byte of the surface, and on faces of more than 39 degrees. STEEP is below that, and below where flutings begin to change how steep it is (flutes.js)
  stones(T, x0, z0, x1, z1) {
    const R = T.rock, K = this.rock, M = this.mix, S = T.surf, P = T.play, ice = this.ice = !!(S && (T.spec?.glacier ?? T.spec?.water?.glacier ?? T.crevasses?.length)); if (!R) { M.fill(3); return; }
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { let m = 0; for (let j = z * 16; j < z * 16 + 16 && !m; j++) for (let k = j * PW + x * 16, e = k + 16; k < e; k++) if (R[k] > 1) { m = 1; break; } if (ice) for (let j = Math.max(1, z * 16), b = Math.min(PH - 1, z * 16 + 16); j < b && m < 2; j++) for (let k = j * PW + Math.max(1, x * 16), e = j * PW + Math.min(PW - 1, x * 16 + 16); k < e; k++) { const u = P[k + 1] - P[k - 1], v = P[k + PW] - P[k - PW]; if (S[k * 4 + 3] || u * u + v * v > STEEP) { m |= 2; break; } } K[z * 64 + x] = m; }
    for (let z = 0; z < 128; z++) for (let x = 0; x < 64; x++) { let m = x < 4 || x > 59 || z < 4 || z > 123 ? 3 : 0; if (!m) for (let j = z - 1; j < z + 2; j++) for (let i = x - 1; i < x + 2; i++) m |= K[j * 64 + i]; M[z * 64 + x] = m; }
    for (let l = 1; l < 6; l++) { const w = LW[l], h = 128 >> l, a = OFF[l - 1], o = OFF[l]; for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) { const k = a + z * 4 * w + x * 2; M[o + z * w + x] = M[k] | M[k + 1] | M[k + 2 * w] | M[k + 2 * w + 1]; } }
  }
  pure(x, z, s) { if (s > 512 || x < -512 || z < -1024 || x + s > 512 || z + s > 1024) return false; const l = s < 16 ? 0 : 27 - Math.clz32(s), k = OFF[l] + ((z + 1024) >> (l + 4)) * LW[l] + ((x + 512) >> (l + 4)); return !(this.mix[k] & this.not) && this.plo[k] > this.sea; }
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
  pick(out, T, eye, hy, foc, frustum, K, leaf, near, maxDist, pad, out2 = null, veil = null, out3 = null) {
    this.out2 = T.play ? out2 : null; this.out3 = T.play ? out3 : null; this.c2 = this.c3 = 0; this.veil = veil?.on ? veil : null; if (this.known.size > 20000 || this.kT !== T) { this.known.clear(); this.kT = T; }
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
    if (this.veil && s >= 16) { const k = ((x + 32768) * 65536 + z + 32768) * 32 + 31 - Math.clz32(s), less = this.pad - 3; let q = this.known.get(k); if (!q) this.known.set(k, q = { hn: 0, ha: -1 }); if (this.veil.behind(q, x + this.ox, this.lo[b] + less, z + this.oz, X + this.ox, this.hi[b] - less, Z + this.oz)) return; }
    if (this.out2 && this.c2 < this.max && this.pure(x, z, s)) { const o = this.c2++ * 4, a = this.out2; a[o] = x + this.ox; a[o + 1] = z + this.oz; a[o + 2] = s; a[o + 3] = r; return; }
    if (this.c < this.max) { const o = this.c++ * 4, a = this.out; a[o] = x + this.ox; a[o + 1] = z + this.oz; a[o + 2] = s; a[o + 3] = r; if (this.out3 && X > -486 && x < 486 && Z > -998 && z < 998) { const o = this.c3++ * 4, a = this.out3; a[o] = x + this.ox; a[o + 1] = z + this.oz; a[o + 2] = s; a[o + 3] = r; } }
  }
}
