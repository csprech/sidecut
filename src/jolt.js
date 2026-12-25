// Knocks to whoever holds the camera. Nothing shakes at random: a knock has a place where it happened, a way it pushes, and a time it needs to get there, and it is weaker from further off.
// The body that holds the camera gives and swings back like a weight on a spring: down, up, down, and it is still. What goes on for longer, an avalanche or a helicopter close by, comes through the ground as a tremble.
// The idea of signals with an origin, a direction and a travelling time instead of a shaking amount is the one of camera impulse systems in film and game tools; the swing is a plain damped oscillator, solved exactly, so that it is the same at any frame rate.
import { clamp, damp, smooth, noise } from './util.js';
const ring = (x, v, w, z, dt) => { const d = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), c = Math.cos(d * dt), s = Math.sin(d * dt); return [e * (x * c + (v + z * w * x) / d * s), e * (v * c - (w * w * x + z * w * v) / d * s)]; };
// As the camera sees it, x: to the right, y: up, z: forward, p: nod, w: turn of the head, r: tilt. How fast each swings in 1/s, and how fast it dies down: at .3 a third is left after every half swing, so one and a half swings can be seen
const WAY = { x: [11, .38], y: [13, .30], z: [9, .45], p: [14, .32], w: [13, .38], r: [12, .34] }, KEYS = Object.keys(WAY), SNOW = 110, MOST = { x: .22, y: .26, z: .24, p: .055, w: .045, r: .045 };
export class Jolt {
  constructor() { this.reset(); }
  reset() { this.L = []; this.t = 0; this.quake = this.fine = this.way = 0; this.o = { x: 0, y: 0, z: 0, p: 0, w: 0, r: 0 }; this.v = { x: 0, y: 0, z: 0, p: 0, w: 0, r: 0 }; this.out = { x: 0, y: 0, z: 0, p: 0, w: 0, r: 0 }; this.look = 0; this.want = 0; }
  // at: where it happened, cam: where the camera is, push: the speeds it gives the camera (m/s; p, w, r in rad/s), half: from how far off half of it is left, speed: how fast it travels
  hit(at, cam, push, half = 14, speed = SNOW) { const d = at && cam ? Math.hypot(at.x - cam.x, (at.y ?? cam.y) - cam.y, at.z - cam.z) : 0; this.L.push({ t: this.t + d / speed, k: 1 / (1 + (d / half) ** 2), push }); if (this.L.length > 24) this.L.shift(); }
  move(dt) { for (const k of KEYS) [this.o[k], this.v[k]] = ring(this.o[k], this.v[k], WAY[k][0], WAY[k][1], dt); }
  // near: what trembles close by, 0 to 1. grain: how rough the snow is that goes by underneath, 0 to 1, at this speed
  step(dt, near, grain, speed) {
    const end = this.t + dt; this.L.sort((a, b) => a.t - b.t); while (this.L.length && this.L[0].t <= end) { const q = this.L.shift(), d = Math.max(0, q.t - this.t); this.move(d); this.t += d; for (const k in q.push) this.v[k] += q.push[k] * q.k; } this.move(end - this.t); this.t = end;
    const o = this.o, out = this.out, t = this.t; for (const k of KEYS) out[k] = clamp(o[k], -MOST[k], MOST[k]); this.quake = damp(this.quake, near, near > this.quake ? 3 : 1.4, dt); this.fine = damp(this.fine, grain, 5, dt); this.way += speed * dt;
    const q = this.quake; if (q > .004) { out.y += noise(t * 8.5, 3.3) * .040 * q; out.x += noise(t * 5.2, 8.1) * .026 * q; out.p += noise(t * 9.3, 15.7) * .013 * q; out.r += noise(t * 6.4, 25.1) * .010 * q; }
    const g = this.fine; if (g > .01) { const s = Math.min(this.way * .62, 1e7); out.p += noise(s, 41.3) * .0017 * g; out.w += noise(s * .83, 77.7) * .0009 * g; out.r += noise(s * .57, 91.9) * .0011 * g; } // the snow goes by: its bumps come as they lie there, quicker the faster you ride
    return out;
  }
  // How much the ground trembles at p: an avalanche by how much moves how fast and how far off, a helicopter by how close it hangs
  sense(T, p, heli, dt) {
    this.look -= dt; if (this.look > 0) return this.want; this.look = .1; let k = 0; const A = T.slides; if (A?.n) for (let q = 0; q < A.n; q++) { const s = A.live[q], v = A.vm[s]; if (v < 2) continue; const x = A.bx[s] * 16 - 504 - p.x, z = A.bz[s] * 16 - 1016 - p.z; k += Math.min(1, A.hm[s] * v * v / 90) / (1 + (x * x + z * z) / 900); }
    if (heli) { const d = Math.hypot(heli.x - p.x, (heli.y - p.y) * .8, heli.z - p.z); k += .75 * smooth(55, 6, d) ** 2; } return this.want = clamp(k / 1.2);
  }
}
