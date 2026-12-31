// The trail of a board. The game knows where the board is once a picture, and at 15 m/s and 25 pictures a second that is 60 cm further on each time: one print a picture made a row of dots.
// So the way between two pictures is filled in, with prints so close together that their ends make one smooth edge. How many it takes depends on the metres ridden and on how far the board stands across its way, never on the speed of the computer.
import { clamp, lerp } from './util.js';
const FAR = 8, TEETH = .012, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export class Trail {
  on = false; way = 0; x = 0; z = 0; h = 0; v = 0; m = 1; s = []; c = [];
  lift() { this.on = false; } // the board has left the snow: the next print stands alone
  // one print. h: where the nose points, v: where the board goes, m: how long the board is seen from above
  // s: e and o, how far the print lies toward the nose and to the right of the middle, then half length, half width, depth, rim, tilt, berm, loose chunks, packed, skid
  print(ground, x, z, h, v, m, s, way) {
    const f = Math.cos(h) * m, g = Math.sin(h) * m, X = f * s[0] - g * s[1], Z = g * s[0] + f * s[1], a = Math.cos(v), b = Math.sin(v);
    // the last two: how far along the whole way and how far to its side the print lies. The scratches of the edge follow these, so they run on from print to print
    ground.addStamp(x + X, z + Z, f, g, s[2], s[3], s[4], s[5], s[6], s[7], s[8], s[9], a, b, s[10], way + X * a + Z * b, Z * a - X * b);
  }
  // to where the board is now. f: where the nose points and d: where it goes, both as seen from above
  to(ground, x, z, fx, fz, dx, dz, s) {
    const h = Math.atan2(fz, fx), v = Math.atan2(dz, dx), m = Math.hypot(fx, fz), X = x - this.x, Z = z - this.z, L = Math.hypot(X, Z), ax = Math.cos(this.v), az = Math.sin(this.v), bx = Math.cos(v), bz = Math.sin(v), P = this.s, c = this.c;
    // too far for one picture, or not the way the board was going: it was put somewhere else
    if (this.on && (L > FAR || L > .3 && (X * ax + Z * az < 0 || X * bx + Z * bz < 0))) this.on = false;
    if (this.on) {
      // a print that lies along the way covers its own ends. One that lies across it leaves a tooth at each end, so those come every hand's width, and so do short ones. On a wall all of it is closer together, seen from above
      const T = wrap(h - this.h), V = wrap(v - this.v), across = Math.max(Math.abs(Math.sin(h - v)), Math.abs(Math.sin(this.h - this.v))), gap = Math.min(s[2], P[2]) < .4 ? .05 : clamp(TEETH / across, .05, .32) * Math.max(m, .2); if (L < gap * .4) return;
      const n = Math.ceil(Math.max(L / gap, Math.abs(T) * 20));
      for (let i = 1; i < n; i++) { const k = i / n, q = k * k, r = q * k, b = 3 * q - 2 * r, p = (r - 2 * q + k) * L, e = (r - q) * L; for (let j = 0; j < s.length; j++) c[j] = lerp(P[j], s[j], k); this.print(ground, this.x + X * b + ax * p + bx * e, this.z + Z * b + az * p + bz * e, this.h + T * k, this.v + V * k, lerp(this.m, m, k), c, this.way + L * k); } // round the bend, not from corner to corner
      this.way += L;
    }
    this.print(ground, x, z, h, v, m, s, this.way); for (let j = 0; j < s.length; j++) P[j] = s[j]; this.x = x; this.z = z; this.h = h; this.v = v; this.m = m; this.on = true;
  }
}
