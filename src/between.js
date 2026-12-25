// What a rider does between the tricks: pushing off on the flat with both feet strapped in, bending down to the bindings, getting up after a fall, leaning on the knees to catch some breath, and now and then
// a fist in the air after something big. Standing somewhere, he looks at the line below him, pushes the goggles straight, pulls a glove up, claps the snow off his hands or goes down to a strap. None of it holds the player up. The physics never wait for it, and it lets go the moment the rider is asked for something else
import { Vector3 as V3 } from 'three';
import { clamp, lerp, smooth, rng } from './util.js';
const go = (s, t, k, z, dt) => { const n = Math.ceil(dt / .008), h = dt / n; for (let i = 0; i < n; i++) { s[1] += ((t - s[0]) * k * k - s[1] * 2 * z * k) * h; s[0] += s[1] * h; } return s[0]; };
const LAST = { strap: 1.75, rise: 1.05, cheer: 1.5, goggles: 1.75, gloves: 2.5, clap: 1.2, peek: 3.2, check: 1.9 }, SMALL = ['goggles', 'gloves', 'clap', 'check'], IDLE = [...SMALL, 'peek'], hu = new V3(), hl = new V3(), q = new V3();
export class Between {
  constructor() { this.since = 99; this.kind = 0; this.rnd = rng(5); this.last = ''; this.reset(); }
  reset() {
    this.act = null; this.t = 0; this.ph = 0; this.air = null; this.still = 0; this.k = [0, 0]; this.s = { low: [0, 0], fold: [0, 0], rock: [0, 0], pitch: [0, 0], swing: [0, 0], arms: [0, 0], hand: [0, 0], rest: [0, 0], look: [0, 0], stand: [0, 0], F: [0, 0], B: [0, 0], fid: [0, 0], peek: [0, 0] }; this.fid = this.peek = 0; this.small = ''; this.wait = 1.2 + this.rnd() * 1.3; this.n = 0; this.own = true;
    // fid: 0-1, a hand is busy with the small thing named in small, ph: seconds into it. own: it is the front hand. peek: 0-1, leaning out to look down the line
    // low: how far the hips go down, 0 to 1. fold: how much more the back bends, rad. rock, pitch: weight and board toward the end that leads, rad. arms, swing: how much the arms are thrown along the board, and how far (rad)
    // stand: 1 when standing about. hand, side: both hands down at a boot, 0 the front one and 1 the back one. rest: hands on the knees. down: the back hand pushes off the snow. up: an arm raised to celebrate, front and back
    this.low = this.fold = this.rock = this.pitch = this.arms = this.swing = this.hand = this.side = this.rest = this.down = this.look = this.stand = 0; this.up = { F: 0, B: 0, raise: 0, bend: 0, pump: false, pull: 0 };
  }
  start(act) { this.reset(); this.act = act; if (act === 'rise') { this.s.low[0] = this.low = .98; this.s.fold[0] = this.fold = 0; this.down = 1; } }
  step(R, dt, snow, puff, worn = 0) {
    const s = this.s, sp = R.speed, asked = !snow || R.popT > 0 || R.prevRt > .2 || Math.abs(R.twist) > .3 || Math.abs(R.edge) > (sp < 1.1 ? .62 : .38) || Math.abs(R.press) > .3; /* standing on a slope, the edge only holds him */ this.since += dt; let low = 0, fold = 0, rock = 0, pitch = 0, arms = 0, hand = 0, rest = 0, look = 0, F = 0, B = 0, quick = 9, fid = 0, peek = 0;
    // the last jump is remembered until it has been landed and the legs are back up
    if (R.mode === 'air') this.air = { t: R.airT, w: (Math.abs(R.spin || 0) + 1.5 * Math.hypot(R.flipA || 0, R.rollA || 0)) / 6.283, up: 0 };
    else if (snow && this.air) { const A = this.air; A.up += dt; if (R.sketch > .1 || R.landImpact > 1.15 || A.up > 2.2) this.air = null; else if (A.up > .7 && !asked && Math.abs(R.edge) < .22) { this.air = null; if (A.t / 1.6 + A.w / 3 > 1.8 && this.since > 14 && Math.random() < .4) { this.since = 0; this.act = 'cheer'; this.t = 0; this.kind = (this.kind + 1 + Math.floor(Math.random() * 2)) % 3; } } } else if (!snow) this.air = null;
    if (this.act) {
      const t = this.t += dt, a = this.act; if (t > LAST[a] || asked && a !== 'rise') this.act = null;
      else if (a === 'strap') { const k = smooth(2.4, .9, sp), d = smooth(0, .3, t) * smooth(1.6, 1.25, t) * k; low = .92 * d; fold = .55 * d; hand = smooth(.12, .4, t) * smooth(1.5, 1.28, t) * k; this.side = smooth(.70, .92, t); look = d; }
      else if (a === 'check') { const d = smooth(0, .4, t) * smooth(1.8, 1.35, t); low = .80 * d; fold = .55 * d; hand = smooth(.2, .55, t) * smooth(1.55, 1.3, t); this.side = 0; look = d; } // a pull at the strap in front
      else if (a === 'peek') { peek = smooth(0, .5, t) * smooth(3.1, 2.6, t); const down = clamp((R.r.x * R.n.x + R.r.z * R.n.z) * (R.setup.goofy ? -3 : 3)); fold = .30 * peek * down; low = .12 * peek; }
      else if (SMALL.includes(a)) { fid = smooth(0, .3, t) * smooth(LAST[a], LAST[a] - .35, t); this.small = a; this.ph = t; }
      else if (a === 'rise') { if (asked) this.t += dt * 1.2; low = .98 * smooth(.85, .22, t); fold = .45 * smooth(1, .55, t) * smooth(.05, .35, t); this.down = smooth(.50, .14, t); quick = 14; }
      else { const n = smooth(0, .22, t) * smooth(1.45, 1.1, t), U = this.up; U.pump = this.kind === 0; if (U.pump) { F = n; U.pull = smooth(.34, .48, t) * smooth(.72, .56, t) + smooth(.74, .86, t); } else if (this.kind === 1) { B = n; U.raise = 158; U.bend = 24; } else { F = B = n * .9; U.raise = 58; U.bend = 34; } quick = 13; }
    }
    if (this.act !== 'rise') this.down = Math.max(0, this.down - dt * 5);
    // Pushing off with both feet strapped in: sink back over the tail with the arms behind, then throw arms and hips forward and let the board slide out from under. Shorter and lighter as it gets going
    if (snow && R.push && sp < 4.6) { const w = lerp(1, .45, clamp(sp / 4.6)); this.ph = (this.ph + dt * lerp(1.15, 1.45, clamp(sp / 4))) % 1; const p = this.ph, back = p < .46, out = p >= .46 && p < .74; low = Math.max(low, (back ? .52 : out ? .02 : .20) * w); fold = Math.max(fold, (back ? .22 : out ? -.06 : .06) * w); rock = (back ? -.19 : out ? .25 : .06) * w; pitch = (out ? .075 : 0) * w; arms = w; this.aim = back ? -.75 : out ? .95 : .25; quick = 12; } else { this.ph = 0; this.aim = 0; }
    // out of breath after a hard run, standing: hands on the knees until it comes back
    const idle = !this.act || IDLE.includes(this.act); this.still = snow && sp < 1.1 && !asked && !R.push && idle ? this.still + dt : 0; this.tired = this.still > 1.3 && (this.tired ? puff > .17 : puff > .32 - .10 * worn); if (this.tired) { low = .30; fold = .62; rest = 1; quick = 4.5; }
    // nothing to do: after a moment one of the small things, never the same twice in a row. On a slope the line below comes first
    if (this.still > .4 && !this.tired && !this.act && (this.wait -= dt) < 0) { const steep = Math.hypot(R.n.x, R.n.z) > .2; let a = steep && this.n % 3 === 0 ? 'peek' : SMALL[Math.floor(this.rnd() * SMALL.length)]; if (a === this.last) a = SMALL[(SMALL.indexOf(a) + 1) % SMALL.length]; this.last = this.act = a; this.t = 0; this.n++; this.own = this.rnd() < .5; this.wait = 2.2 + this.rnd() * 4.5; }
    { const up = this.tired ? 0 : smooth(.25, 1.1, this.still); this.stand = go(s.stand, up, up < this.stand ? 8 : 3.4, 1, dt); } this.fid = clamp(go(s.fid, fid, 11, 1, dt)); this.peek = clamp(go(s.peek, peek, peek < this.peek ? 9 : 4, 1, dt)); /* with nothing to do the legs straighten and the back comes up */ this.low = go(s.low, low, quick, 1, dt); this.fold = go(s.fold, fold, quick, 1, dt); this.rock = go(s.rock, rock, 9, .75, dt); this.pitch = go(s.pitch, pitch, 13, .8, dt); this.arms = clamp(go(s.arms, arms, 9, 1, dt)); this.swing = go(s.swing, this.aim, 8.5, .6, dt);
    this.hand = clamp(go(s.hand, hand, 13, 1, dt)); this.rest = clamp(go(s.rest, rest, 5, 1, dt)); this.look = clamp(go(s.look, look, 7, 1, dt)); this.up.F = clamp(go(s.F, F, 12, 1, dt)); this.up.B = clamp(go(s.B, B, 12, 1, dt)); return this;
  }  // Where the wrist goes for a small thing. P: the pose so far. front: is it the front hand. sg: +1 left, -1 right. cl, cu, cf: left, up and front of the chest. w: where the wrist would be otherwise
  hands(P, front, sg, cl, cu, cf, w) {
    const k = this.fid, t = this.ph, own = front === this.own; q.copy(P.neck);
    if (this.small === 'goggles') { if (!own) return; hu.copy(P.crown).sub(P.neck).normalize(); hl.crossVectors(hu, P.headF); q.copy(P.crown).addScaledVector(hu, -.135 + .014 * Math.sin(t * 13) * smooth(.4, .6, t) * smooth(1.3, 1.1, t)).addScaledVector(P.headF, .105).addScaledVector(hl, sg * .15).addScaledVector(cu, -.085); }
    else if (this.small === 'gloves') { const h = smooth(1.12, 1.34, t), hold = own ? h : 1 - h, pull = Math.max(0, Math.sin((t < 1.23 ? t - .45 : t - 1.45) * 9.5)) * (t < 1.23 ? smooth(.4, .5, t) * smooth(1.12, 1.0, t) : smooth(1.4, 1.5, t) * smooth(2.2, 2.1, t)); q.addScaledVector(cu, -.30 - .035 * hold).addScaledVector(cf, .30 - .02 * hold - .05 * pull * hold).addScaledVector(cl, sg * lerp(.02, .15 - .06 * pull, hold)); } // one hand has hold of the other's cuff and pulls it up the arm, then the other way round
    else { const gap = 1 - Math.max(0, Math.cos((t - .42) * 21)) ** 2 * smooth(.3, .4, t) * smooth(1.0, .9, t); q.addScaledVector(cu, -.27).addScaledVector(cf, .33).addScaledVector(cl, sg * (.052 + .12 * gap)); }
    w.lerp(q, k);
  }
  // elbows: out to the side for work in front of the belly, in front and below when the hand is at the face
  elbow(front, sg, cl, cu, cf, pole) { if (this.small === 'goggles') { if (front === this.own) pole.addScaledVector(cf, 1.25 * this.fid).addScaledVector(cu, -.35 * this.fid); } else pole.addScaledVector(cl, sg * .35 * this.fid); }
  // and the eyes: down the line below, along it and back, or at the hands
  gaze(R, P, cu, cf, look) {
    if (this.peek > .01) { const s = Math.hypot(R.n.x, R.n.z) || 1, a = .34 * Math.sin(this.t * 2.1 - .6), x = R.n.x / s, z = R.n.z / s, dx = x * Math.cos(a) - z * Math.sin(a), dz = z * Math.cos(a) + x * Math.sin(a), L = 10 + 26 * smooth(.5, 2.2, this.t), X = R.p.x + dx * L, Z = R.p.z + dz * L; q.set(X, R.ter.height(X, Z), Z).sub(P.neck).normalize(); look.lerp(q, this.peek).normalize(); }
    if (this.fid > .01) { const k = this.fid * (this.small === 'goggles' ? .35 : .8 * smooth(1.6, 1.1, this.ph)); q.copy(cf).multiplyScalar(this.small === 'goggles' ? .9 : .62).addScaledVector(cu, this.small === 'goggles' ? -.35 : -.60).normalize(); look.lerp(q, k).normalize(); }
  }
}
