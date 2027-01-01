// Loose cloth. The draped shapes in the rider file say how cloth hangs in a pose; this says what it does in between: how far it is from there because of the
// wind, the rider's own jerks, and gravity pulling another way than it did when the shape was made. A coarse net of 16 points round every limb is worked out here
// and handed to the graphics card, which bends the fine mesh with it. Air: pressure 1/2 rho v^2 on the side that faces the wind, suction behind, and folds that travel
// down the cloth (flutter). A point can never go further in than there is room to the body, nor further out than its slack, so nothing tears and nothing goes through.
import { clamp } from '../util.js'; import { BI } from '../skeleton.js';
const THIGHS = [BI.thighL, BI.thighR];
export const AROUND = 16, AREAS = { torso: [0, 6], armL: [6, 8], armR: [14, 8], legL: [22, 8], legR: [30, 8], hood: [38, 4] }, ROWS = 42, THIGH = 5, TALL = ROWS + THIGH * 2; // [first row, rows]. Below the net stand the hulls of the two thighs
const TAU = Math.PI * 2, along = (area, t) => { const [r, n] = AREAS[area]; return (r + .5 + clamp(t) * (n - 1)) / TALL; }, turn = (x, z) => (Math.atan2(x, z) / TAU + 1) % 1;
// where a point of the flat pattern sits on the net: [round, along]
export function spot(area, x, y, z) {
  if (area === 'torso') return [turn(x, z - .004), along(area, (1.45 - y) / .72)]; if (area === 'hood') return [turn(x, z + .03), along(area, (y - 1.50) / .38)];
  if (area[0] === 'l') return [turn(x - (area === 'legL' ? .105 : -.105), z), along(area, (.92 - y) / .80)];
  const a = Math.abs(x) - .21, b = 1.428 - y; return [turn(a * .711 - b * .703, z + .012), along(area, (a * .703 + b * .711) / .60)];
}
const wave = t => { t = (t - Math.floor(t)) * 2 - 1; return 4 * t * (Math.abs(t) - 1); }; // close to sin(2 pi t), and a good deal quicker
const N = AROUND * ROWS, RHO = 1.02; // air at 2000 m
// Ripstop, laminated shell, fleece and denim. Effective mass with lining (kg/m²)
// and damping (1/s). Heavier, softer cloth loses the small ripples first.
const FABRICS = [[.46, 7.5], [.52, 8.4], [.62, 12], [.74, 13]].map(([mass, damping]) => ({ pressure: .5 * RHO / mass, damping }));
export class Cloth {
  constructor() {
    this.p = new Float32Array(N * 3); this.n = new Float32Array(N * 3); this.gap = new Float32Array(N); this.wi = new Uint8Array(N * 4); this.ww = new Float32Array(N * 4); this.down = new Float32Array(N * 12); this.leg = new Int8Array(N); this.live = new Uint8Array(N);
    // We differentiate these world positions twice. Rounding to float here
    // would shake a stationary rider several kilometres from the origin.
    this.b = new Float64Array(N * 3); this.bv = new Float32Array(N * 3); this.x = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.f = new Float32Array(N * 3); this.nw = new Float32Array(N * 3); this.data = new Float32Array(AROUND * TALL * 4); this.hull = new Float32Array(AROUND * THIGH * 8); this.room = new Float32Array(N); this.free = new Float32Array(N); this.span = new Float32Array(N); this.fresh = 3; this.lastDt = 0; this.e = new Float64Array(512);
    this.phase = new Float32Array(N); this.fabric(0, 0);
    this.prev = new Int16Array(N); this.next = new Int16Array(N); for (const [r, n] of Object.values(AREAS)) for (let j = 0; j < n; j++) for (let i = 0; i < AROUND; i++) { const k = (r + j) * AROUND + i; this.prev[k] = j ? k - AROUND : k; this.next[k] = j < n - 1 ? k + AROUND : k; }
    for (const [r, n, w] of [[AREAS.torso[0], 6, [0, 0, .08, .3, .65, 1]], [AREAS.hood[0], 4, [0, .1, .3, .5]]]) for (let j = 0; j < n; j++) this.free.fill(w[j], (r + j) * AROUND, (r + j + 1) * AROUND); // an open edge lifts: the hem of a jacket, a hood
  }
  fabric(shell, trousers) { this.shell = FABRICS[shell] || FABRICS[0]; this.trousers = FABRICS[trousers] || FABRICS[0]; }
  // points: { at(i) -> [round, along, weight] pairs }, collected from the fine mesh that is on the rider now. down(bones, weights, pose): which way gravity pointed there, seen from the cloth, in each draped pose
  // half: works out every other column and puts the rest between them (Low)
  dress(list, poses, half = false) {
    const S = new Float32Array(N), B = new Float32Array(N * 30); this.p.fill(0); this.n.fill(0); this.gap.fill(0); this.leg.fill(0);
    for (const { P, NN, gap, cl, mix, wi, ww, from, to } of list) for (let i = from; i < to; i++) for (let c = 0; c < 2; c++) {
      const m = c ? mix[i] : 1 - mix[i]; if (m < .02) continue; const u = cl[i * 4 + c * 2] * AROUND - .5, y = cl[i * 4 + c * 2 + 1] * TALL - .5, i0 = Math.floor(u), j0 = Math.floor(y), fu = u - i0, fv = y - j0;
      for (let e = 0; e < 4; e++) { const a = (i0 + (e & 1) + AROUND) % AROUND, j = Math.min(ROWS - 1, j0 + (e >> 1)), w = m * ((e & 1) ? fu : 1 - fu) * ((e >> 1) ? fv : 1 - fv); if (w < .01) continue; const k = j * AROUND + a; S[k] += w; for (let d = 0; d < 3; d++) { this.p[k * 3 + d] += P[i * 3 + d] * w; this.n[k * 3 + d] += NN[i * 3 + d] * w; } this.gap[k] += gap[i] * w; for (let q = 0; q < 4; q++) B[k * 30 + wi[i * 4 + q]] += ww[i * 4 + q] * w; }
    }
    for (let k = 0; k < N; k++) {
      this.live[k] = S[k] > .5 ? 1 : 0; if (!this.live[k]) { this.gap[k] = 0; continue; } const s = 1 / S[k]; for (let d = 0; d < 3; d++) this.p[k * 3 + d] *= s; this.gap[k] *= s; const l = Math.hypot(this.n[k * 3], this.n[k * 3 + 1], this.n[k * 3 + 2]) || 1; for (let d = 0; d < 3; d++) this.n[k * 3 + d] /= l;
      const b = B.subarray(k * 30, k * 30 + 30); let t = 0; for (let q = 0; q < 4; q++) { let m = 0; for (let i = 1; i < 30; i++) if (b[i] > b[m]) m = i; this.wi[k * 4 + q] = m; this.ww[k * 4 + q] = b[m]; t += b[m]; b[m] = -1; } let u = 0; for (let q = 0; q < 4; q++) { const w = this.ww[k * 4 + q] / t; u += this.ww[k * 4 + q] = w < .05 ? 0 : w; } for (let q = 0; q < 4; q++) this.ww[k * 4 + q] /= u;
      const row = Math.floor(k / AROUND); this.leg[k] = row >= 30 && row < 38 ? 1 : row >= 22 && row < 30 ? 0 : row >= 14 && row < 22 ? 3 : row >= 6 && row < 14 ? 2 : 4;
      // The fourth drape can be different for each limb: arms raised, legs straight.
      const extra = this.leg[k] < 2 ? 5 : this.leg[k] < 4 ? 4 : 3;
      for (let o = 0; o < 4; o++) { const M = o === 3 ? poses[extra] || poses[3] : poses[o]; let x = 0, y = 0, z = 0; for (let q = 0; q < 4; q++) { const w = this.ww[k * 4 + q], m = this.wi[k * 4 + q] * 12; x -= w * M[m + 4]; y -= w * M[m + 5]; z -= w * M[m + 6]; } const l = Math.hypot(x, y, z) || 1; this.down[k * 12 + o * 3] = x / l; this.down[k * 12 + o * 3 + 1] = y / l; this.down[k * 12 + o * 3 + 2] = z / l; }
      if (this.leg[k] === 4) for (let q = 0; q < 4; q++) { const h = THIGHS.indexOf(this.wi[k * 4 + q]); if (h >= 0) this.wi[k * 4 + q] = 30 + h; } // the jacket hangs from bones of its own there, see skeleton.js
    }
    for (let k = 0; k < N; k++) { const o = (k % AROUND < AROUND - 1 ? k + 1 : k - AROUND + 1), p = this.p; this.span[k] = this.live[k] && this.live[o] ? Math.hypot(p[k * 3] - p[o * 3], p[k * 3 + 1] - p[o * 3 + 1], p[k * 3 + 2] - p[o * 3 + 2]) * .45 : 1; } // a fold is never sharper than cloth can be
    this.half = half; if (half) for (let k = 1; k < N; k += 2) if (this.live[k]) this.live[k] = 2; this.rest();
  }
  // What the jacket has to stay out of: the trousers round each thigh, as a distance from the bone in 16 directions at 5 heights, for each draped pose. The idea of a hull per bone that cloth
  // is pushed out of, through the nearest side, is from the Blueprint Bin page "Bone hull cloth collision"; a table of distances takes the place of the planes there, since a trouser leg is no convex thing.
  // list: { leg, pose, at: points as the leg's bone sees them in the standing pose, w: how much each belongs to that bone }
  hulls(list) {
    const H = this.hull.fill(0), S = new Float32Array(H.length); for (const { leg, pose, at, w } of list) for (let i = 0; i < w.length; i++) {
      if (w[i] < .3) continue; const x = at[i * 3] - (leg ? -.105 : .105), z = at[i * 3 + 2], u = turn(x, z) * AROUND - .5, y = (.92 - at[i * 3 + 1]) / .80 * 7, i0 = Math.floor(u), j0 = Math.floor(y), r = Math.hypot(x, z); if (y < -.5 || y > THIGH) continue;
      for (let e = 0; e < 4; e++) { const a = (i0 + (e & 1) + AROUND) % AROUND, j = j0 + (e >> 1), m = w[i] * ((e & 1) ? u - i0 : 1 - u + i0) * ((e >> 1) ? y - j0 : 1 - y + j0); if (j < 0 || j >= THIGH || m < .01) continue; const k = ((leg * THIGH + j) * AROUND + a) * 4 + pose; S[k] += m; H[k] += r * m; }
    }
    for (let k = 0; k < H.length; k++) H[k] = S[k] > .4 ? H[k] / S[k] : 0;
  }
  rest() { this.fresh = 3; this.phase.fill(0); this.x.fill(0); this.v.fill(0); this.nw.fill(0); this.data.fill(0); }
  // M: a matrix per bone. mixes: for each limb (left leg, right leg, left arm, right arm, trunk) how much of the four draped poses it has. air: the wind over the ground
  step(dt, M, mixes, air, skirt) {
    if (!(dt > 0)) return; if (dt > .1) { this.rest(); return; } const { p, n, gap, wi, ww, b, bv, x, v, f, nw, down, live, prev, next, data, room, free, span, phase, leg, shell, trousers } = this, E = this.e, old = this.fresh, h1 = 1 / dt, sq = Math.sqrt, A0 = air[0], A1 = air[1], A2 = air[2]; let far = 0; for (let i = 0; i < 32; i++) { const m = i < 30 ? M[i] : skirt?.[i - 30] || M[THIGHS[i - 30]], e = m.elements || m; for (let c = 0; c < 16; c++) E[i * 16 + c] = e[c]; }
    const accel = 2 / (this.lastDt + dt); this.lastDt = dt; // velocities belong to the midpoints of successive frames
    for (let k = 0; k < N; k++) {
      if (live[k] !== 1) continue; const i = k * 3; let gx = 0, gy = 0, gz = 0; const L = mixes[this.leg[k]]; for (let o = 0; o < 4; o++) { const w = L[o]; if (w) { const j = k * 12 + o * 3; gx += w * down[j]; gy += w * down[j + 1]; gz += w * down[j + 2]; } }
      let m0 = 0, m1 = 0, m2 = 0, m4 = 0, m5 = 0, m6 = 0, m8 = 0, m9 = 0, m10 = 0, m12 = 0, m13 = 0, m14 = 0; for (let q = 0; q < 4; q++) { const w = ww[k * 4 + q]; if (w === 0) break; const e = wi[k * 4 + q] * 16; m0 += w * E[e]; m1 += w * E[e + 1]; m2 += w * E[e + 2]; m4 += w * E[e + 4]; m5 += w * E[e + 5]; m6 += w * E[e + 6]; m8 += w * E[e + 8]; m9 += w * E[e + 9]; m10 += w * E[e + 10]; m12 += w * E[e + 12]; m13 += w * E[e + 13]; m14 += w * E[e + 14]; }
      const px = p[i], py = p[i + 1], pz = p[i + 2], qx = n[i], qy = n[i + 1], qz = n[i + 2], a = m0 * px + m4 * py + m8 * pz + m12, c = m1 * px + m5 * py + m9 * pz + m13, d = m2 * px + m6 * py + m10 * pz + m14, hx = m0 * gx + m4 * gy + m8 * gz, hy = m1 * gx + m5 * gy + m9 * gz, hz = m2 * gx + m6 * gy + m10 * gz; let nx = m0 * qx + m4 * qy + m8 * qz, ny = m1 * qx + m5 * qy + m9 * qz, nz = m2 * qx + m6 * qy + m10 * qz;
      let loose = 0; const l = 1 / (sq(nx * nx + ny * ny + nz * nz) || 1); nx *= l; ny *= l; nz *= l; nw[i] = nx; nw[i + 1] = ny; nw[i + 2] = nz; const ex = a - b[i], ey = c - b[i + 1], ez = d - b[i + 2], vx = ex * h1, vy = ey * h1, vz = ez * h1; if (old < 3) far = Math.max(far, ex * ex + ey * ey + ez * ez); b[i] = a; b[i + 1] = c; b[i + 2] = d;
      let jx = 0, jy = 0, jz = 0; if (old === 0) { jx = (bv[i] - vx) * accel; jy = (bv[i + 1] - vy) * accel; jz = (bv[i + 2] - vz) * accel; const j = jx * jx + jy * jy + jz * jz; if (j > 4900) { const r = 70 / sq(j); jx *= r; jy *= r; jz *= r; } } bv[i] = vx; bv[i + 1] = vy; bv[i + 2] = vz;
      // Subtract the gravity already in the drape. A crouch and raised arms
      // can both have full weight, but their combined direction is still 1 g.
      const gravity = 9.81 / Math.max(.001, sq(hx * hx + hy * hy + hz * hz));
      let fx = jx - hx * gravity, fy = jy - 9.81 - hy * gravity, fz = jz - hz * gravity;
      const wx = A0 - vx, wy = A1 - vy, wz = A2 - vz, speed = sq(wx * wx + wy * wy + wz * wz), U = Math.min(45, speed);
      if (U > .3) {
        const q = (leg[k] < 2 ? trousers : shell).pressure * U * U, r = 1 / speed, ux = wx * r, uy = wy * r, uz = wz * r, dn = nx * ux + ny * uy + nz * uz, lee = clamp(dn * 1.6 + .55); let out = dn < 0 ? -dn * dn * q : q * .16 * dn;
        // Let the folds travel with the wind relative to the rider. Integrate
        // frequency so a gust changes their speed without jumping ahead.
        if (U > 3 && old < 3) {
          const cycles = Math.min(11, 2.8 + U * .45) * dt, end = phase[k] + cycles, t = end - cycles * .5;
          phase[k] = end >= 5 ? end - 5 : end;
          if (lee > 0) {
            const s = (a - E[12] - E[4]) * ux + (c - E[13] - E[5]) * uy + (d - E[14] - E[6]) * uz;
            // Fade waves too fast to sample, especially on Low. Both trains
            // meet across the seam at column 16 and repeat after five cycles.
            const u = (k % AROUND) / AROUND, slow = wave(t - s * 3.23 + 2 * u + ny * .32), fast = wave(t * 1.6 - s * 5.27 - 3 * u);
            out += q * .26 * lee * Math.min(1, (U - 3) / 9) * (slow * .62 * clamp(2 - 4 * cycles) + fast * .38 * clamp(2 - 6.4 * cycles));
          }
        }
        if (U > 3.5 && dn > -.3) loose = Math.min(1, (U - 3.5) / 11) * clamp(dn * 1.2 + .36); /* pressed flat on one side, the tube of cloth stands off by as much on the other */ fx += nx * out + ux * q * .03; fy += ny * out + uy * q * .03; fz += nz * out + uz * q * .03;
      }
      f[i] = fx; f[i + 1] = fy; f[i + 2] = fz; room[k] = gap[k] * (.36 + .7 * loose) + .004 + loose * free[k] * .05;
    }
    if (far > Math.max(6, (65 * dt) ** 2)) { this.rest(); return; } if (old) { this.fresh--; if (old > 1) return; }
    const m = Math.max(1, Math.ceil(dt * 62)), h = dt / m, K = 260, coat = Math.exp(-shell.damping * h), pants = Math.exp(-trousers.damping * h), G = 620, S = 2600, back = .5 / h;
    for (let t = 0; t < m; t++) for (let k = 0; k < N; k++) {
      if (live[k] !== 1) continue; const i = k * 3, r = k % AROUND, a = (r ? k - 1 : k + AROUND - 1) * 3, c = (r < AROUND - 1 ? k + 1 : k - AROUND + 1) * 3, d = prev[k] * 3, e = next[k] * 3, x0 = x[i], y0 = x[i + 1], z0 = x[i + 2], nx = nw[i], ny = nw[i + 1], nz = nw[i + 2], o1 = room[k], tight = S * Math.max(0, x0 * nx + y0 * ny + z0 * nz - o1 * .5); // it gets taut before it ends, so that it goes on flapping
      const C = leg[k] < 2 ? pants : coat;
      const vx = (v[i] + h * (f[i] - nx * tight - (K + G) * x0 + G * .25 * (x[a] + x[c] + x[d] + x[e]))) * C, vy = (v[i + 1] + h * (f[i + 1] - ny * tight - (K + G) * y0 + G * .25 * (x[a + 1] + x[c + 1] + x[d + 1] + x[e + 1]))) * C, vz = (v[i + 2] + h * (f[i + 2] - nz * tight - (K + G) * z0 + G * .25 * (x[a + 2] + x[c + 2] + x[d + 2] + x[e + 2]))) * C;
      let X = x0 + vx * h, Y = y0 + vy * h, Z = z0 + vz * h; const mx = (x[a] + x[c]) * .5, my = (x[a + 1] + x[c + 1]) * .5, mz = (x[a + 2] + x[c + 2]) * .5, w = sq((X - mx) * (X - mx) + (Y - my) * (Y - my) + (Z - mz) * (Z - mz)), kink = w > span[k]; if (kink) { const s = span[k] / w; X = mx + (X - mx) * s; Y = my + (Y - my) * s; Z = mz + (Z - mz) * s; } const g = gap[k], q = X * nx + Y * ny + Z * nz, i1 = -Math.min(g * .8, .012 + g * .42), q1 = q < i1 ? i1 : q > o1 ? o1 : q; let tx = X - q * nx, ty = Y - q * ny, tz = Z - q * nz; const l = tx * tx + ty * ty + tz * tz, lim = g * .1 + o1 * .5 + .001;
      if (kink || q1 !== q || l > lim * lim) { const s = l > lim * lim ? lim / sq(l) : 1; X = tx * s + q1 * nx; Y = ty * s + q1 * ny; Z = tz * s + q1 * nz; v[i] = (X - x0) * back; v[i + 1] = (Y - y0) * back; v[i + 2] = (Z - z0) * back; } else { v[i] = vx; v[i + 1] = vy; v[i + 2] = vz; } x[i] = X; x[i + 1] = Y; x[i + 2] = Z;
    }
    if (this.half) for (let k = 1; k < N; k += 2) if (live[k]) {
      const a = k - 1, c = k % AROUND < AROUND - 1 ? k + 1 : k - AROUND + 1, s = .5 * Math.min(1, gap[k] / Math.max(.5 * (gap[a] + gap[c]), 1e-4));
      for (let d = 0; d < 3; d++) {
        x[k * 3 + d] = (x[a * 3 + d] + x[c * 3 + d]) * s;
        // The thigh hull needs a normal even between simulated columns.
        nw[k * 3 + d] = (nw[a * 3 + d] + nw[c * 3 + d]) * .5;
      }
    }
    for (let k = 0; k < N; k++) { data[k * 4] = x[k * 3]; data[k * 4 + 1] = x[k * 3 + 1]; data[k * 4 + 2] = x[k * 3 + 2]; data[k * 4 + 3] = gap[k]; }
    for (let l = 0, o = N * 4, q = 0; l < 2; l++) { const L = mixes[l], s = AREAS[l ? 'legR' : 'legL'][0] * AROUND, H = this.hull; for (let k = s; k < s + THIGH * AROUND; k++, o += 4, q += 4) { const i = k * 3, r = H[q] * L[0] + H[q + 1] * L[1] + H[q + 2] * L[2] + H[q + 3] * L[3]; data[o] = r > .02 ? r + Math.max(0, x[i] * nw[i] + x[i + 1] * nw[i + 1] + x[i + 2] * nw[i + 2]) : 0; } }
  }
}
