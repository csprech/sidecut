// Loose cloth. The draped shapes in the rider file say how cloth hangs in a pose; this says what it does in between: how far it is from there because of the
// wind, the rider's own jerks, and gravity pulling another way than it did when the shape was made. A coarse net of 16 points round every limb is worked out here
// and handed to the graphics card, which bends the fine mesh with it. Air: pressure 1/2 rho v^2 on the side that faces the wind, suction behind, and folds that travel
// down the cloth (flutter). A point can never go further in than there is room to the body, nor further out than its slack, so nothing tears and nothing goes through.
import { clamp } from '../util.js';
export const AROUND = 16, AREAS = { torso: [0, 6], armL: [6, 8], armR: [14, 8], legL: [22, 8], legR: [30, 8], hood: [38, 4] }, ROWS = 42; // [first row, rows]
const TAU = Math.PI * 2, along = (area, t) => { const [r, n] = AREAS[area]; return (r + .5 + clamp(t) * (n - 1)) / ROWS; }, turn = (x, z) => (Math.atan2(x, z) / TAU + 1) % 1;
// where a point of the flat pattern sits on the net: [round, along]
export function spot(area, x, y, z) {
  if (area === 'torso') return [turn(x, z - .004), along(area, (1.45 - y) / .72)]; if (area === 'hood') return [turn(x, z + .03), along(area, (y - 1.50) / .38)];
  if (area[0] === 'l') return [turn(x - (area === 'legL' ? .105 : -.105), z), along(area, (.92 - y) / .80)];
  const a = Math.abs(x) - .21, b = 1.428 - y; return [turn(a * .711 - b * .703, z + .012), along(area, (a * .703 + b * .711) / .60)];
}
const N = AROUND * ROWS, RHO = 1.02, MASS = .46; // air at 2000 m; kg of cloth and lining per m2
export class Cloth {
  constructor() {
    this.p = new Float32Array(N * 3); this.n = new Float32Array(N * 3); this.gap = new Float32Array(N); this.wi = new Uint8Array(N * 4); this.ww = new Float32Array(N * 4); this.down = new Float32Array(N * 12); this.leg = new Int8Array(N); this.live = new Uint8Array(N);
    this.b = new Float32Array(N * 3); this.bv = new Float32Array(N * 3); this.x = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.f = new Float32Array(N * 3); this.nw = new Float32Array(N * 3); this.data = new Float32Array(N * 4); this.fresh = 3; this.time = 0;
    this.prev = new Int16Array(N); this.next = new Int16Array(N); for (const [r, n] of Object.values(AREAS)) for (let j = 0; j < n; j++) for (let i = 0; i < AROUND; i++) { const k = (r + j) * AROUND + i; this.prev[k] = j ? k - AROUND : k; this.next[k] = j < n - 1 ? k + AROUND : k; }
  }
  // points: { at(i) -> [round, along, weight] pairs }, collected from the fine mesh that is on the rider now. down(bones, weights, pose): which way gravity pointed there, seen from the cloth, in each draped pose
  dress(list, poses) {
    const S = new Float32Array(N), B = new Float32Array(N * 30); this.p.fill(0); this.n.fill(0); this.gap.fill(0); this.leg.fill(0);
    for (const { P, NN, gap, cl, mix, wi, ww, from, to } of list) for (let i = from; i < to; i++) for (let c = 0; c < 2; c++) {
      const m = c ? mix[i] : 1 - mix[i]; if (m < .02) continue; const u = cl[i * 4 + c * 2] * AROUND - .5, y = cl[i * 4 + c * 2 + 1] * ROWS - .5, i0 = Math.floor(u), j0 = Math.floor(y), fu = u - i0, fv = y - j0;
      for (let e = 0; e < 4; e++) { const a = (i0 + (e & 1) + AROUND) % AROUND, j = Math.min(ROWS - 1, j0 + (e >> 1)), w = m * ((e & 1) ? fu : 1 - fu) * ((e >> 1) ? fv : 1 - fv); if (w < .01) continue; const k = j * AROUND + a; S[k] += w; for (let d = 0; d < 3; d++) { this.p[k * 3 + d] += P[i * 3 + d] * w; this.n[k * 3 + d] += NN[i * 3 + d] * w; } this.gap[k] += gap[i] * w; for (let q = 0; q < 4; q++) B[k * 30 + wi[i * 4 + q]] += ww[i * 4 + q] * w; }
    }
    for (let k = 0; k < N; k++) {
      this.live[k] = S[k] > .5 ? 1 : 0; if (!this.live[k]) { this.gap[k] = 0; continue; } const s = 1 / S[k]; for (let d = 0; d < 3; d++) this.p[k * 3 + d] *= s; this.gap[k] *= s; const l = Math.hypot(this.n[k * 3], this.n[k * 3 + 1], this.n[k * 3 + 2]) || 1; for (let d = 0; d < 3; d++) this.n[k * 3 + d] /= l;
      const b = B.subarray(k * 30, k * 30 + 30); let t = 0; for (let q = 0; q < 4; q++) { let m = 0; for (let i = 1; i < 30; i++) if (b[i] > b[m]) m = i; this.wi[k * 4 + q] = m; this.ww[k * 4 + q] = b[m]; t += b[m]; b[m] = -1; } for (let q = 0; q < 4; q++) this.ww[k * 4 + q] = Math.max(0, this.ww[k * 4 + q] / t);
      const row = Math.floor(k / AROUND); this.leg[k] = row >= 30 && row < 38 ? 1 : row >= 22 && row < 30 ? 0 : row >= 14 && row < 22 ? 3 : row >= 6 && row < 14 ? 2 : 4;
      poses.forEach((M, o) => { let x = 0, y = 0, z = 0; for (let q = 0; q < 4; q++) { const w = this.ww[k * 4 + q], m = this.wi[k * 4 + q] * 12; x -= w * M[m + 4]; y -= w * M[m + 5]; z -= w * M[m + 6]; } const l = Math.hypot(x, y, z) || 1; this.down[k * 12 + o * 3] = x / l; this.down[k * 12 + o * 3 + 1] = y / l; this.down[k * 12 + o * 3 + 2] = z / l; });
    }
    this.fresh = 3;
  }
  rest() { this.fresh = 3; this.x.fill(0); this.v.fill(0); this.data.fill(0); }
  // M: a matrix per bone. mixes: for each limb (left leg, right leg, left arm, right arm, trunk) how much of the four draped poses it has. air: the wind over the ground
  step(dt, M, mixes, air) {
    if (!(dt > 0)) return; if (dt > .1) { this.rest(); return; } const { p, n, gap, wi, ww, b, bv, x, v, f, nw, down, live, prev, next, data } = this, E = M.map(m => m.elements || m), old = this.fresh, h1 = 1 / dt; let far = 0;
    for (let k = 0; k < N; k++) {
      if (!live[k]) continue; const i = k * 3; let a = 0, c = 0, d = 0, nx = 0, ny = 0, nz = 0, gx = 0, gy = 0, gz = 0; const L = mixes[this.leg[k]]; for (let o = 0; o < 4; o++) { const w = L[o]; if (w) { gx += w * down[k * 12 + o * 3]; gy += w * down[k * 12 + o * 3 + 1]; gz += w * down[k * 12 + o * 3 + 2]; } }
      const px = p[i], py = p[i + 1], pz = p[i + 2], qx = n[i], qy = n[i + 1], qz = n[i + 2]; let hx = 0, hy = 0, hz = 0;
      for (let q = 0; q < 4; q++) { const w = ww[k * 4 + q]; if (w < .004) continue; const e = E[wi[k * 4 + q]]; a += w * (e[0] * px + e[4] * py + e[8] * pz + e[12]); c += w * (e[1] * px + e[5] * py + e[9] * pz + e[13]); d += w * (e[2] * px + e[6] * py + e[10] * pz + e[14]); nx += w * (e[0] * qx + e[4] * qy + e[8] * qz); ny += w * (e[1] * qx + e[5] * qy + e[9] * qz); nz += w * (e[2] * qx + e[6] * qy + e[10] * qz); hx += w * (e[0] * gx + e[4] * gy + e[8] * gz); hy += w * (e[1] * gx + e[5] * gy + e[9] * gz); hz += w * (e[2] * gx + e[6] * gy + e[10] * gz); }
      const l = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l; nw[i] = nx; nw[i + 1] = ny; nw[i + 2] = nz; const vx = (a - b[i]) * h1, vy = (c - b[i + 1]) * h1, vz = (d - b[i + 2]) * h1; if (old < 3) far = Math.max(far, Math.abs(a - b[i]), Math.abs(c - b[i + 1]), Math.abs(d - b[i + 2])); b[i] = a; b[i + 1] = c; b[i + 2] = d;
      let jx = 0, jy = 0, jz = 0; if (old === 0) { jx = (bv[i] - vx) * h1; jy = (bv[i + 1] - vy) * h1; jz = (bv[i + 2] - vz) * h1; const j = Math.hypot(jx, jy, jz); if (j > 70) { jx *= 70 / j; jy *= 70 / j; jz *= 70 / j; } } bv[i] = vx; bv[i + 1] = vy; bv[i + 2] = vz;
      let fx = jx - hx * 9.81, fy = jy - 9.81 - hy * 9.81, fz = jz - hz * 9.81; const wx = air[0] - vx, wy = air[1] - vy, wz = air[2] - vz, U = Math.min(45, Math.hypot(wx, wy, wz)); // the jerk, and gravity less what the draped shape already has of it
      if (U > .3) {
        const q = .5 * RHO * U * U / MASS, ux = wx / U, uy = wy / U, uz = wz / U, dn = nx * ux + ny * uy + nz * uz, lee = clamp(dn * 1.6 + .55), s = a * ux + c * uy + d * uz, T = this.time, w = U * .5 / .30, hz1 = Math.min(13, 3 + w * .32), amp = q * .30 * lee * clamp((U - 3) / 9), push = dn < 0 ? dn * -dn * q : q * .16 * dn;
        const wave = Math.sin(TAU * (hz1 * T - s / .31) + k * 1.7 + ny * 2) * .62 + Math.sin(TAU * (hz1 * 1.61 * T - s / .19) + k * .9) * .38, out = push * (dn < 0 ? 1 : 1) + amp * wave; fx += nx * out + ux * q * .03; fy += ny * out + uy * q * .03; fz += nz * out + uz * q * .03;
      }
      f[i] = fx; f[i + 1] = fy; f[i + 2] = fz;
    }
    if (far > 2.5) { this.rest(); return; } this.time += dt; if (old) { this.fresh--; if (old > 1) return; }
    const m = Math.max(1, Math.ceil(dt * 150)), h = dt / m, K = 260, C = Math.exp(-7.5 * h), G = 620;
    for (let t = 0; t < m; t++) for (let k = 0; k < N; k++) {
      if (!live[k]) continue; const i = k * 3, r = k % AROUND, a = (r ? k - 1 : k + AROUND - 1) * 3, c = (r < AROUND - 1 ? k + 1 : k - AROUND + 1) * 3, d = prev[k] * 3, e = next[k] * 3;
      for (let o = 0; o < 3; o++) v[i + o] = (v[i + o] + h * (f[i + o] - K * x[i + o] + G * ((x[a + o] + x[c + o] + x[d + o] + x[e + o]) * .25 - x[i + o]))) * C;
      let X = x[i] + v[i] * h, Y = x[i + 1] + v[i + 1] * h, Z = x[i + 2] + v[i + 2] * h; const nx = nw[i], ny = nw[i + 1], nz = nw[i + 2], g = gap[k], q = X * nx + Y * ny + Z * nz, i1 = -Math.min(g * .8, .012 + g * .42), o1 = g * .36 + .004, q1 = q < i1 ? i1 : q > o1 ? o1 : q; let tx = X - q * nx, ty = Y - q * ny, tz = Z - q * nz; const l = Math.hypot(tx, ty, tz), lim = g * .28 + .003, s = l > lim ? lim / l : 1; tx *= s; ty *= s; tz *= s;
      X = tx + q1 * nx; Y = ty + q1 * ny; Z = tz + q1 * nz; if (q1 !== q || s < 1) { v[i] = (X - x[i]) / h * .5; v[i + 1] = (Y - x[i + 1]) / h * .5; v[i + 2] = (Z - x[i + 2]) / h * .5; } x[i] = X; x[i + 1] = Y; x[i + 2] = Z;
    }
    for (let k = 0; k < N; k++) { data[k * 4] = x[k * 3]; data[k * 4 + 1] = x[k * 3 + 1]; data[k * 4 + 2] = x[k * 3 + 2]; data[k * 4 + 3] = gap[k]; }
  }
}
