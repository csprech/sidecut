// Getting up after a fall. With both feet strapped in, a snowboarder gets up with the board across the hill: from sitting, on the heel edge, a hand pushing off behind him, or from the knees, on the toe edge, both hands in the snow in front.
// Then the nose drops into the fall line. The physics have the rider pointing down the hill from the first moment. So for about seven tenths of a second the body is shown a rider whose board is still across, and at once the real one when the player wants something.
import { Vector3 as V3, Quaternion as Q } from 'three';
import { lerp, smooth } from './util.js'; import { facing, LEGS, TH, SH } from './skeleton.js';
const a = new V3(), b = new V3(), q0 = new Q(), q1 = new Q(), q2 = new Q(), i0 = new Q(), i1 = new Q(), b0 = new Q(), b1 = new Q(), b2 = new Q(), REACH = LEGS * .993;
const TREE = [['waist', 'pelvis'], ['neck', 'waist'], ['crown', 'neck'], ['shL', 'neck'], ['shR', 'neck'], ['hiL', 'pelvis'], ['hiR', 'pelvis'], ['elL', 'shL'], ['elR', 'shR'], ['wrL', 'elL'], ['wrR', 'elR'], ['tipL', 'wrL'], ['tipR', 'wrR']], WAYS = ['hipsF', 'chestF', 'chestU', 'headF', 'elHL', 'elHR', 'knHL', 'knHR'], FEET = ['anL', 'anR', 'toL', 'toR'];
const swing = (n, o, w) => { const l = lerp(n.length(), o.length(), w), d = n.dot(o) / (n.length() * o.length() || 1); n.setLength(1 - w).addScaledVector(o, w / (o.length() || 1)); if (d < -.95) n.z += .2; return n.setLength(l); }; // from one direction to another without getting shorter on the way
export class Rise {
  constructor() { this.f = new V3(); this.r = new V3(); this.no = new V3(); this.at = new V3(); this.reset(); }
  reset() { this.k = 0; this.way = 1; this.t = this.c = 0; this.from = null; } // way: 1 on the heel edge, -1 on the toe edge. k: 0-1, how far across the board still is
  start(P, front) { this.reset(); this.k = 1; this.way = front ? -1 : 1; this.fresh = true; this.from = {}; for (const k in P) this.from[k] = P[k].clone(); }
  seen(R, dt) {
    if (!(this.k > 0)) return R; const asked = R.mode !== 'ground' || R.popT > 0 || R.prevRt > .2 || Math.abs(R.twist) > .3 || Math.abs(R.edge) > .3 || Math.abs(R.press) > .3; this.t += dt * (asked ? 3 : 1); const k = this.k = smooth(.80, .20, this.t) * smooth(.04, .20, Math.hypot(R.n.x, R.n.z)); if (k < 1e-3) { this.k = 0; return R; }
    const nl = R.setup.goofy ? -1 : 1, q = Object.create(R); q.f = this.f.copy(R.f).applyAxisAngle(R.n, this.way * nl * 1.26 * k); q.r = this.r.copy(R.r).applyAxisAngle(R.n, this.way * nl * 1.26 * k); q.edge = lerp(R.edge, -this.way * nl * .34, k); q.slip = R.slip * (1 - k); q.speed = R.speed * (1 - k); q.co = this.no; q.kappa = R.kappa * (1 - k); q.latG = (R.latG || 0) * (1 - k); return q;
  }
  // The first third of a second: from the way he lay into the crouch. The trunk turns as one piece, every limb swings with it, the boots stay on the board. B: the body, whose pose is changed
  carry(B, R, dt, ik) {
    const F = this.from, P = B.P; if (!F) return; if (this.fresh) { this.fresh = false; this.at.copy(R.p); if (F.pelvis.distanceTo(R.p) > 1.7) { this.from = null; return; } } this.c += dt; const w = smooth(.36, 0, this.c); if (w <= 0) { this.from = null; return; } const gone = b.copy(R.p).sub(this.at).clone();
    facing(a.copy(F.neck).sub(F.pelvis), F.chestF, q0); facing(a.copy(P.neck).sub(P.pelvis), P.chestF, q1); q2.slerpQuaternions(q1, q0, w); i0.copy(q0).invert(); i1.copy(q1).invert(); facing(F.boardU, F.boardF, b0); facing(P.boardU, P.boardF, b1); b2.slerpQuaternions(b1, b0, w);
    const N = {}, turn = (n, o) => swing(n.applyQuaternion(i1), a.copy(o).applyQuaternion(i0), w).applyQuaternion(q2); for (const [k, p] of TREE) N[k] = turn(P[k].clone().sub(P[p]), b.copy(F[k]).sub(F[p])); for (const k of WAYS) turn(P[k], F[k]).normalize();
    const feet = {}, back = b1.clone().invert(); for (const k of FEET) feet[k] = P[k].clone().sub(P.board).applyQuaternion(back); P.board.lerp(b.copy(F.board).add(gone), w); P.boardF.set(0, 0, 1).applyQuaternion(b2); P.boardU.set(0, 1, 0).applyQuaternion(b2); P.footU.copy(P.boardU); for (const k of FEET) P[k].copy(feet[k]).applyQuaternion(b2).add(P.board);
    P.pelvis.lerp(b.copy(F.pelvis).add(gone), w); { const y = R.ter.height(P.pelvis.x, P.pelvis.z) + .13; if (P.pelvis.y < y) P.pelvis.y = y; } for (let n = 0; n < 3; n++) for (const s of ['L', 'R']) { b.copy(P['an' + s]).sub(P.pelvis).sub(N['hi' + s]); const l = b.length(); if (l > REACH) P.pelvis.addScaledVector(b, (l - REACH) / l); }
    for (const [k, p] of TREE) P[k].copy(P[p]).add(N[k]); for (const s of ['L', 'R']) ik(P['hi' + s], P['an' + s].clone(), P['knH' + s], TH, SH, P['kn' + s], new V3());
  }
}
