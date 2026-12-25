// Room for a grabbing arm. The hand is on the board and so are the boots, so an arm and a leg that are in each other's way can only turn: the elbow about the line from shoulder to hand, the knee about
// the line from hip to ankle. While the hand is on its way down the knee makes up its mind on which side of the arm it goes, so the arm never has to pass through it. After that each feels a little to both
// sides every frame and goes where there is more room, within what a hip, an ankle and a back allow. Distance between two limbs: Ericson, Real-Time Collision Detection, 5.1.9.
import { Vector3 as V3 } from 'three';
import { clamp, smooth, wrap } from './util.js'; import { TH, SH, UA, FA } from './skeleton.js';
const d1 = new V3(), d2 = new V3(), r = new V3(), ax = new V3(), n0 = new V3(), m0 = new V3(), k0 = new V3(), up = new V3(), pu = new V3(), h1 = new V3(), ROOM = .14, over = (x, m) => x > m ? (x - m) * (x - m) : 0;
const THROUGH = { 'Roast Beef': 1, Suitcase: 1, Taipan: 1 }; // the arm goes down between the knees, so they open for it
export function apart(p1, q1, p2, q2) {
  d1.subVectors(q1, p1); d2.subVectors(q2, p2); r.subVectors(p1, p2); const a = d1.lengthSq(), e = d2.lengthSq(), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), n = a * e - b * b; let s = n > 1e-9 ? clamp((b * f - c * e) / n) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); } return r.addScaledVector(d1, s).addScaledVector(d2, -t).length();
}
export class Clear {
  constructor() { this.arm = {}; for (const s of ['L', 'R']) this.arm[s] = { s: new V3(), e: new V3(), w: new V3(), u: new V3() }; this.reset(); }
  reset() { this.bad = { anL: 0, anR: 0 }; this.hit = this.wall = 0; }
  turn(a, b, l1, l2, pole, was, dt, cost, leg, open) { // where the joint between a and b points: starts from where it pointed a moment ago (was). leg: it may change to the other side of the arm, at once while the hand is still coming (open)
    const L = ax.subVectors(b, a).length(), x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)); ax.divideScalar(L); n0.copy(was).addScaledVector(ax, -was.dot(ax)); pole.addScaledVector(ax, -pole.dot(ax)); if (n0.length() < .1) n0.copy(pole); if (n0.lengthSq() < 1e-6) return pole; n0.normalize(); m0.crossVectors(ax, n0);
    const p = Math.atan2(pole.dot(m0), pole.dot(n0)), like = .16 * smooth(.05, .45, pole.length()), at = q => { const d = wrap(q - p); k0.copy(a).addScaledVector(ax, x).addScaledVector(n0, y * Math.cos(q)).addScaledVector(m0, y * Math.sin(q)); return like * d * d + cost(k0); }, st = 3.5 * dt; let q = 0;
    if (leg) { const now = at(0), w0 = Math.max(2.5, this.wall); let best = now, to = 0; if (this.hit > .12) for (const d of [1, -1]) for (let i = 1; i <= 12; i++) { const c = at(d * i * .2618); if (this.wall > w0) break; if (c < best) { best = c; to = d * i * .2618; } } this.bad[leg] = now - best > .25 ? this.bad[leg] + dt : 0; if (now - best > .25 && (open || this.bad[leg] > .12)) { q = to; this.bad[leg] = 0; } } // stuck on the wrong side of the arm: once over to the other, without crossing a hip or boot limit
    for (let i = 0; i < 6; i++) { const c0 = at(q), c1 = at(q - st), c2 = at(q + st), k = c1 - 2 * c0 + c2, dq = k > 1e-9 ? clamp(st / 2 * (c1 - c2) / k, -st, st) : c1 < c2 ? -st : st; q += dq; if (Math.abs(dq) < st * .8) break; } return pole.copy(n0).multiplyScalar(Math.cos(q)).addScaledVector(m0, Math.sin(q));
  }
  arms(P, by, grip) { for (const [s, h] of by) { const A = this.arm[s], t = smooth(.75, 1, grip[s]); A.s.copy(P['sh' + s]); A.w.copy(h).lerp(P['wr' + s], t); const L = ax.subVectors(A.w, A.s).length(), x = (UA * UA - FA * FA + L * L) / (2 * L); ax.divideScalar(L); n0.copy(P['elH' + s]).negate(); n0.addScaledVector(ax, -n0.dot(ax)).normalize(); A.e.copy(A.s).addScaledVector(ax, x).addScaledVector(n0, Math.sqrt(Math.max(0, UA * UA - x * x))).lerp(P['el' + s], t); A.u.copy(A.s).lerp(A.e, .4); } } // where the arm is going to be
  knee(P, s, pole, was, by, pull, grip, dt, name) {
    const h = P['hi' + s], a = P['an' + s], oth = P['kn' + (s === 'L' ? 'R' : 'L')], wide = THROUGH[name] ? .5 : .13, drop = name === 'Japan' && by[0][0] === s, need = ROOM * smooth(0, .4, pull); pu.subVectors(P.waist, P.pelvis).normalize(); // wide: how far apart the knees want to be. drop: a knee that is let down behind the arm
    return this.turn(h, a, TH, SH, pole, was, dt, kn => { r.subVectors(kn, a); let hit = 0, c = over(.55 - r.dot(P.boardU) / SH, 0) * 3; r.subVectors(kn, h); const f = Math.abs(wrap(Math.atan2(r.dot(P.hipsF), -r.dot(pu)) - .92)); c += over(f, 1.0) * 4 + over(f, 1.35) * 20 + over(f, 1.60) * 60 + over(.17 - apart(kn, h1.copy(h).lerp(kn, .6), P.waist, P.neck), 0) * 30 + over(wide - kn.distanceTo(oth), 0) * 24; if (drop) c += over(r.dot(P.boardU), .05) * 6; // the shin stands over the boot, the hip folds so far, the knee is not inside the chest or the other knee
      h1.copy(h).lerp(kn, .25); for (const [w] of by) { const A = this.arm[w]; for (const e of [h1, a]) hit += (over(need - apart(A.e, A.w, kn, e), 0) + over(need * .9 - apart(A.u, A.e, kn, e), 0)) * 60; } this.hit = hit; this.wall = c; return c + hit; }, 'an' + s, Math.max(...by.map(q => grip[q[0]])) < .7);
  }
  elbow(P, s, w, pole, was, grip, dt) { const a = P['sh' + s], need = ROOM * clamp(grip[s]);
    return this.turn(a, w, UA, FA, pole, was, dt, el => { let c = over(.21 - apart(el, w, P.pelvis, P.neck), 0) * 40; up.copy(a).lerp(el, .4); for (const q of ['L', 'R']) { const kn = P['kn' + q]; h1.copy(P['hi' + q]).lerp(kn, .25); for (const e of [h1, P['an' + q]]) c += (over(need - apart(el, w, kn, e), 0) + over(need * .9 - apart(up, el, kn, e), 0)) * 60; } return c; }); }
}
