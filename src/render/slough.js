// Small slides of loose snow. On a steep powder face a turn lets go of a tongue of snow that runs down beside the rider, spreads, piles up and stops.
// It is made of the same clods as the spray and leaves its runnel in the snow through the ordinary marks.
import { clamp, lerp } from '../util.js';
const Rn = Math.random, MAX = 5, HOLDS = .45; // HOLDS: slope (rise over run) below which loose snow comes to rest

export class Sloughs {
  constructor(fx) { this.fx = fx; this.L = []; this.wait = 1; this.g = [0, 0]; }
  slope(T, x, z) { const e = .8, g = this.g; g[0] = (T.height(x + e, z) - T.height(x - e, z)) / (2 * e); g[1] = (T.height(x, z + e) - T.height(x, z - e)) / (2 * e); return Math.hypot(g[0], g[1]); }
  // called while the rider is on the snow
  start(T, R, dt) {
    const pw = R.sf.powder || 0; if ((this.wait -= dt) > 0 || pw < .5 || R.speed < 4 || this.L.length >= MAX || R.sf.wall || R.sf.rock) return; const s = this.slope(T, R.p.x, R.p.z); T.height(R.p.x, R.p.z); this.wait = .15; if (s < .68 || T.hit) return;
    const push = clamp(Math.abs(R.edge) * .6 + Math.abs(R.slip) * .12 + (R.landT < .3 ? R.landImpact * 2 : 0)); if (Rn() > (s - .6) * 1.5 * push) return;
    this.wait = .7 + Rn() * 1.4; const side = R.slip ? Math.sign(R.slip) : Rn() < .5 ? -1 : 1, o = side * (.3 + Rn() * .5), b = (Rn() - .4) * 1.8; this.L.push({ x: R.p.x + R.r.x * o + R.f.x * b, z: R.p.z + R.r.z * o + R.f.z * b, vx: R.v.x * .6, vz: R.v.z * .6, w: .14 + Rn() * .16, big: .5 + .5 * Rn() * clamp(pw * 1.3), t: 0, d: 0, acc: 0, seed: Rn() * 9 });
  }
  update(T, dt) {
    const fx = this.fx; for (let i = this.L.length - 1; i >= 0; i--) {
      const q = this.L[i], s = this.slope(T, q.x, q.z), g = this.g, v = Math.hypot(q.vx, q.vz), k = 1 / (1 + s * s); q.t += dt;
      // gravity down the slope, friction against the way it moves, and a speed that levels off because it keeps picking up more snow
      q.vx -= 9.81 * g[0] * k * dt; q.vz -= 9.81 * g[1] * k * dt; const f = (9.81 * HOLDS * k + v * v * .05) * dt, m = v > f ? (v - f) / v : 0; q.vx *= m; q.vz *= m; const sp = v * m; q.x += q.vx * dt; q.z += q.vz * dt; q.d += sp * dt; q.w = Math.min(.55, q.w + sp * dt * .018);
      if (q.t > .4 && sp < .35 || q.t > 9 || q.d > 46 || Math.abs(q.x) > 505 || Math.abs(q.z) > 1015) { this.L.splice(i, 1); continue; }
      const dx = sp > .1 ? q.vx / sp : 0, dz = sp > .1 ? q.vz / sp : 1, live = clamp(q.t * 3) * clamp(sp / 2.5);
      if ((q.acc += sp * dt) > .16) { q.acc = 0; const a = Math.sin(q.d * .9 + q.seed) * q.w * .35; fx.mark?.(q.x - dz * a, q.z + dx * a, dx, dz, .22, q.w * (.8 + .4 * Rn()), .016 + .030 * q.big, .014 + .022 * q.big, 0, 0, .85 + .15 * Rn(), .2, dx, dz, .08); }
      for (let n = fx.rate('slough' + i, 120 * live * q.big * (.5 + q.w * 1.6), dt); n > 0; n--) { const o = (Rn() * 2 - 1) * q.w, u = -Rn() * .9, x = q.x - dz * o + dx * u, z = q.z + dx * o + dz * u, clod = Rn() < .8, j = .7 + Rn() * .5; fx.add(x, T.height(x, z) + .02, z, q.vx * j - dz * o * .6, -s * sp * k * .6 + Rn() * .5, q.vz * j + dx * o * .6, clod ? .8 + Rn() * 1.2 : .5 + Rn() * .7, clod ? .005 + Rn() ** 3 * .030 : .10 + Rn() * .16, clod ? .95 : .10 + .08 * q.big, clod ? 4 : 0); }
    }
  }
}
