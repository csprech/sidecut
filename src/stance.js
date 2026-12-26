// How a rider stands: the numbers behind the riding pose that come from measurements, kept apart from the pose code itself.
// Knees: 50 to 90 degrees bent all through a carve, about as much in front as behind (Klous, Mueller, Schwameder, ISBS 2007). Landings: the back knee and ankle are bent further
// than the front ones, the back ankle to about 29 degrees and the front one to 12 (McAlpine and others, ISBS 2012, 152 jumps). Arms out to the side are a fault, not a style (PSIA visual cues)
import { Vector3 as V3 } from 'three';
import { clamp, lerp, smooth, damp, noise, rng, DEG } from './util.js'; import { TH, SH } from './skeleton.js';
const a = new V3(), b = new V3(), c = new V3();
// ---------------------------------------------------------------- the snow under the feet
// A slope that is drawn smooth still has ruts, ridges and chop on it, millimetres to a few centimetres high. This is their height at a place, so they are fixed to the mountain: they come as fast as
// the rider goes and stop when he stops. Long waves are higher than short ones, the way measured road and track surfaces are (ISO 8608). firm, loose: how much there is of the short and of the long ones
const relief = (x, z, firm, loose) => noise(x * 1.9, z * 1.9) * .0075 * firm + noise(x * .64 + 40, z * .64) * .017 * firm + noise(x * .21, z * .21 + 90) * .038 * loose;
// The board follows it and shakes, the legs take it up, and the body is a pole balanced on top: pushed over by every change under the feet, brought back by the ankles and hips a tenth of a second
// later, as people do. So nobody ever stands dead still, and nothing repeats
export class Footing {
  constructor() { this.rnd = rng(1); this.reset(); }
  reset() { this.heave = this.pitch = this.roll = 0; this.x = this.v = this.y = this.w = this.xd = this.vd = this.yd = this.wd = 0; this.puff = this.worn = this.lung = 0; this.breath = 1; this.air = [0, 0, 0, 0]; }
  // f, toe, n: the length of the board, toward the toes, up from the snow. on: standing on snow. Gives heave (m), pitch and roll (radians, nose up, toes up) and the lean x (toward the toes), y (toward the nose)
  step(R, toe, dt, on, still) {
    const sf = R.sf || {}, p = R.p, f = R.f, pw = sf.powder || 0, sp = R.speed, go = on ? smooth(.6, 5, sp) * smooth(0, .25, R.landT ?? 1) : 0, skid = Math.min(1, (R.skid || 0) * 1.4) * (1 - pw); let h = 0, pi = 0, ro = 0;
    if (go > .01) { const firm = (.75 + .5 * (1 - (sf.groom ?? 1)) + .4 * (sf.ice || 0)) * (1 - .85 * pw) + 1.1 * skid, loose = .65 + .55 * (1 - (sf.groom ?? 1)), at = (u, v) => relief(p.x + f.x * u + toe.x * v, p.z + f.z * u + toe.z * v, firm, loose), n1 = at(.5, 0), n2 = at(-.5, 0), s1 = at(0, .12), s2 = at(0, -.12); h = (n1 + n2) / 2; pi = (n1 - n2) * 1.1; ro = (s1 - s2) / .24 * .45; }
    const k = 1 - Math.exp(-42 * dt); this.heave += (h * go - this.heave) * k; this.pitch += (pi * go - this.pitch) * k; this.roll += (ro * go - this.roll) * k; // a board has weight and a flex of its own, so the sharpest edges are rounded off
    const m = Math.max(1, Math.round(dt * 120)), e = dt / m, q = still * .6, load = clamp(R.gl ?? 1, .3, 2.4); if (!on) { for (const c of ['x', 'v', 'y', 'w', 'xd', 'vd', 'yd', 'wd']) this[c] *= Math.exp(-5 * dt); }
    { const a = this.air, d = Math.sqrt(dt) * 4.2; for (let i = 0; i < 4; i += 2) { a[i + 1] += (-a[i] * 14 - a[i + 1] * 4.5) * dt + (this.rnd() - .5) * d * 2.2; a[i] += a[i + 1] * dt; } } /* hands are never quite still in the air: they feel for the balance, each time a little differently */
    if (on) for (let i = 0; i < m; i++) { const g = () => (this.rnd() - .5) * q / Math.sqrt(e) * .55; this.v += (10.9 * (this.x - this.roll * 2.2) * load - 34 * this.xd - 8.5 * this.vd + g()) * e; this.w += (10.9 * (this.y - this.pitch * 1.6) * load - 34 * this.yd - 8.5 * this.wd + g()) * e; this.x += this.v * e; this.y += this.w * e; const d = 1 - Math.exp(-e / .09); this.xd += (this.x - this.xd) * d; this.vd += (this.v - this.vd) * d; this.yd += (this.y - this.yd) * d; this.wd += (this.w - this.wd) * d; }
    this.puff = damp(this.puff, clamp((R.gl || 1) * .25 + (R.carveG || 0) * .45 + (on ? 0 : .35) - .2 + .15 * this.worn) * smooth(.5, 3, sp), .12, dt); this.breath += dt * (on ? 1.6 + 2.6 * this.puff : .5); // hard riding makes for hard breathing, 15 to 40 breaths a minute. In the air it is held
    this.worn = clamp(this.worn + dt * (sp > 2 ? (this.puff - .20) / 55 : -.035)); this.lung = Math.sin(this.breath + .35 * Math.sin(this.breath)) * (.004 + .017 * this.puff); return this; // worn: 0-1, how tired the legs are: two minutes of hard riding fill it, half a minute of standing empties it. lung: how far the breath lifts the shoulders, m
  }
}
// ---------------------------------------------------------------- the stance
// Three ways to stand, all inside what was measured. Relaxed, as surfers ride: arms long and loose, the back hand trailing behind the hip, everything a moment late, slow to stand up again after a landing. Aggressive, as in a
// boardercross: low and wide, chest down and turned to the nose, elbows bent, both hands up in front, quick, tucked up tight in the air. Technical, as on a carving course: tall and quiet, back upright, shoulders in line with the
// board, one hand over the nose and one over the tail. low: hips lower, m. fold: back further over, rad. open: shoulders toward the nose, rad. raise, bend: arms, degrees. knees: pushed apart. firm: how tightly the body is held
// front, back: how far those arms are ahead of the chest, rad. quick: how fast the hands follow. slow: how long it takes to stand up after a landing. tuck: how compact in the air. free: how high the free arm goes in a grab, degrees
export const STYLES = [{ low: 0, fold: -.02, open: .08, raise: -3, bend: -12, knees: 0, firm: .92, front: .05, back: -.40, quick: .84, slow: 1.3, tuck: -.25, free: -14 }, { low: .06, fold: .13, open: .17, raise: 14, bend: 17, knees: .13, firm: 1.2, front: .12, back: .34, quick: 1.25, slow: .85, tuck: .5, free: 12 }, { low: -.045, fold: -.15, open: -.24, raise: 9, bend: -20, knees: -.06, firm: 1.4, front: -.62, back: -.50, quick: 1, slow: 1, tuck: 0, free: 2 }];
// How far the hips are below the body's centre of mass, m: a hand's breadth when upright, little when folded over. The physics say where the mass is; the hips follow from that
export const hipDrop = cr => lerp(.09, .05, smooth(.2, 1, cr));
// How far the shin leans over the toes against the board, radians, for a hip that is `w` away from the ankle. fd, fu: which way the boot points and which way is up for it
export function dorsi(w, fd, fu) {
  const L = clamp(w.length(), Math.abs(TH - SH) + .02, (TH + SH) * .998), k = clamp((SH * SH + L * L - TH * TH) / (2 * SH * L), -1, 1); a.copy(w).normalize(); b.copy(fd).addScaledVector(a, -fd.dot(a)).normalize(); c.copy(a).multiplyScalar(k).addScaledVector(b, Math.sqrt(1 - k * k)); return Math.atan2(c.dot(fd), c.dot(fu));
}
// A boot and its highback let the shin lean forward, hardly back. On the heel edge the calf rests on the highback, on the toe edge the boot is bent as far as it goes
export const boot = (d, heel, toes) => { const lo = lerp(3, 9, toes) * DEG, hi = lerp(29, 24, heel) * DEG; return d < lo ? lo + (d - lo) * .12 : d > hi ? hi + (d - hi) * lerp(.3, .45, heel) : d; };
