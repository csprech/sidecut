// The rider's skeleton, taken from the scanned body in assets/rider (metres; standing pose: up is +Y, facing +Z, the left side is +X).
// The poses are built from points; this file knows how those points hang together and turns them into one matrix per bone for the skin.
import { Vector3 as V3, Quaternion as Q, Matrix4 } from 'three';
import { clamp, lerp, smooth } from './util.js';
const L = { clav: [.07282, 1.45943, -.02361], up: [.21037, 1.42811, -.02539], fore: [.41615, 1.22987, -.01921], foreT: [.5019, 1.13772, .03084], hand: [.58765, 1.04557, .08089], fing: [.64644, .97653, .11122], tips: [.66017, .94246, .121], thumb: [.58859, 1.02673, .11861], thigh: [.08837, .89518, 0], calf: [.10948, .49704, .0163], foot: [.11697, .10162, -.01453], toe: [.15113, .00244, .11925] };
export const JOINT = { pelvis: [0, .89518, 0], spine: [0, 1.01544, -.00163], spine1: [0, 1.16846, -.00857], spine2: [0, 1.32123, -.01969], neck: [0, 1.52084, -.01218], head: [0, 1.58706, .00814] };
for (const [s, m] of [['L', 1], ['R', -1]]) for (const k in L) JOINT[k + s] = [L[k][0] * m, L[k][1], L[k][2]];
export const BONES = Object.keys(JOINT), BI = Object.fromEntries(BONES.map((k, i) => [k, i]));
const v = k => new V3(...JOINT[k]), dist = (a, b) => v(a).distanceTo(v(b)), sub = (a, b) => v(a).sub(v(b));
export const UA = dist('upL', 'foreL'), FA = dist('foreL', 'handL'), TH = dist('thighL', 'calfL'), SH = dist('calfL', 'footL'), HIPW = L.thigh[0], HAND = .17, ANKLE = .1236, SOLE = .032, HEEL = .062; // ANKLE: ankle above the snow under a boot. SOLE: the boot's sole above the board's base. HEEL: how far the ankle sits behind the middle of the boot
export const LEGS = TH + SH;
const D = { spine: sub('spine', 'pelvis'), spine1: sub('spine1', 'spine'), spine2: sub('spine2', 'spine1'), neck: sub('neck', 'spine2'), head: sub('head', 'neck'), sh: sub('upL', 'neck'), clav: sub('clavL', 'neck'), toe: sub('toeL', 'footL') }, BEND = [.34, .70]; // how much of a bend of the back has happened at each joint
const _x = new V3(), _y = new V3(), _z = new V3(), _m = new Matrix4(), a1 = new V3(), a2 = new V3(), qp = new Q(), qc = new Q(), qi = new Q(), qh = new Q(), qn = new Q();
export function facing(up, fwd, q = new Q()) { _y.copy(up).normalize(); _z.copy(fwd).addScaledVector(_y, -fwd.dot(_y)); if (_z.lengthSq() < 1e-8) _z.set(_y.y, -_y.x, .01).addScaledVector(_y, -(_y.y * _y.x - _y.x * _y.y + .01 * _y.z)); _z.normalize(); _x.crossVectors(_y, _z); return q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); }
const facing2 = (fwd, up, q) => { _z.copy(fwd).normalize(); _y.copy(up).addScaledVector(_z, -up.dot(_z)).normalize(); _x.crossVectors(_y, _z); return q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };

// Stacks the trunk on a pelvis that is already in place. pu, hf: which way the pelvis points up and forward; cu, cf: the chest. The back bends evenly between them
export function stack(P, pu, hf, cu, cf) {
  facing(pu, hf, qp); facing(cu, cf, qc); P.hipsF.set(0, 0, 1).applyQuaternion(qp); P.chestF.set(0, 0, 1).applyQuaternion(qc); P.chestU.set(0, 1, 0).applyQuaternion(qc); const p = P.neck.copy(P.pelvis);
  P.waist.copy(P.pelvis).add(a1.copy(D.spine).applyQuaternion(qp)); p.copy(P.waist).add(a1.copy(D.spine1).applyQuaternion(qi.slerpQuaternions(qp, qc, BEND[0]))).add(a1.copy(D.spine2).applyQuaternion(qi.slerpQuaternions(qp, qc, BEND[1]))).add(a1.copy(D.neck).applyQuaternion(qc));
  for (const [s, k] of [['L', 1], ['R', -1]]) { P['sh' + s].set(D.sh.x * k, D.sh.y, D.sh.z).applyQuaternion(qc).add(p); P['hi' + s].set(HIPW * k, 0, 0).applyQuaternion(qp).add(P.pelvis); }
  return { hl: new V3(1, 0, 0).applyQuaternion(qp), cl: new V3(1, 0, 0).applyQuaternion(qc) };
}
// A shoulder is not fixed to the ribs: it rises as the arm goes up and comes forward when the hand reaches
export function shrug(P, s, target) {
  const k = s === 'L' ? 1 : -1, cl = a1.crossVectors(P.chestU, P.chestF), sh = P['sh' + s]; _x.copy(target).sub(sh); const l = _x.length() || 1, up = _x.dot(P.chestU) / l, fw = _x.dot(P.chestF) / l, far = smooth(.25, .5, l), lift = lerp(-.04, .46, smooth(-.45, .95, up)) * far, reach = clamp(fw * .30, -.16, .30) * far;
  const c = a2.set(D.clav.x * k, D.clav.y, D.clav.z), o = _y.set(D.sh.x * k, D.sh.y, D.sh.z).sub(c), x = o.x * Math.cos(lift) - o.y * k * Math.sin(lift), y = o.x * k * Math.sin(lift) + o.y * Math.cos(lift), X = x * Math.cos(reach) + o.z * k * Math.sin(reach) * 0, Z = o.z + Math.abs(x) * Math.sin(reach);
  sh.copy(P.neck).addScaledVector(cl, c.x + X).addScaledVector(P.chestU, c.y + y).addScaledVector(P.chestF, c.z + Z);
}
export function setHead(P, hd, hu) { facing2(hd, hu, qh); facing(P.chestU, P.chestF, qc); P.headF.set(0, 0, 1).applyQuaternion(qh); P.crown.copy(P.neck).add(a1.copy(D.head).applyQuaternion(qn.slerpQuaternions(qc, qh, .45))).add(a1.set(0, .205, 0).applyQuaternion(qh)); }
export const setToe = (P, s, fd, up) => P['to' + s].copy(P['an' + s]).addScaledVector(fd, Math.hypot(D.toe.x, D.toe.z)).addScaledVector(up, D.toe.y);

// ---------------------------------------------------------------- points to bones
const between = (a, b, h, q) => facing(a1.subVectors(b, a), h, q), HINT = {}, INV = {};
for (const s of ['L', 'R']) { // the same measurements on the standing pose, so that every bone starts from zero
  const a = v('up' + s), e = v('fore' + s), w = v('hand' + s), c = w.clone().sub(a).normalize(), o = e.clone().sub(a); o.addScaledVector(c, -o.dot(c)).normalize().negate(); HINT[s] = o; const tip = w.clone().add(new V3(.655 * (s === 'L' ? 1 : -1), .893, .114).sub(w).setLength(HAND)), F = new V3(0, 0, 1), U = new V3(0, 1, 0);
  for (const [k, p, q, h] of [['clav', v('clav' + s), a, U], ['up', a, e, o], ['fore', e, w, o], ['hand', w, tip, o], ['thigh', v('thigh' + s), v('calf' + s), F], ['calf', v('calf' + s), v('foot' + s), F], ['foot', v('foot' + s), v('toe' + s), U]]) INV[k + s] = between(p, q, h, new Q()).invert();
}
INV.pelvis = facing(D.spine, new V3(0, 0, 1)).invert();
const KNUCKLE = (() => { const d = sub('tipsL', 'handL').normalize(), a = new V3(0, 0, -1); return a.addScaledVector(d, -a.dot(d)).normalize(); })(), deg = Math.PI / 180, ang = (a, b) => Math.acos(clamp(a.dot(b) / (a.length() * b.length() || 1), -1, 1)) / deg;
export class Rig {
  constructor() { this.M = BONES.map(() => new Matrix4()); this.p = BONES.map(() => new V3()); this.q = BONES.map(() => new Q()); this.curl = { L: 0, R: 0 }; this.leg = [0, 0, 0, 0]; this.skirt = [new Matrix4(), new Matrix4()]; this.fold = 0; this.arm = [0, 0]; }
  put(k, q, pos) { const i = BI[k]; this.q[i].copy(q); this.p[i].copy(pos); }
  child(k, par, q) { const i = BI[k], j = BI[par]; this.q[i].copy(q || this.q[j]); this.p[i].copy(v2.fromArray(JOINT[k]).sub(v3.fromArray(JOINT[par]))).applyQuaternion(this.q[j]).add(this.p[j]); }
  solve(P) { // P: named points and directions of a pose
    const A = between(P.pelvis, P.waist, P.hipsF, new Q()).multiply(INV.pelvis), C = facing(P.chestU, P.chestF, new Q()), q = new Q(); this.put('pelvis', A, P.pelvis); this.child('spine', 'pelvis', q.slerpQuaternions(A, C, BEND[0])); this.child('spine1', 'spine', q.slerpQuaternions(A, C, BEND[1])); this.child('spine2', 'spine1', C); this.child('neck', 'spine2');
    const e = a2.copy(P.neck).sub(this.p[BI.neck]).clone(); [['spine', .2], ['spine1', .5], ['spine2', .8], ['neck', 1]].forEach(([k, w]) => this.p[BI[k]].addScaledVector(e, w)); const H = facing2(P.headF, a1.copy(P.crown).sub(P.neck).clone(), new Q()); this.q[BI.neck].slerpQuaternions(C, H, .45); this.child('head', 'neck', H); let tk = 0, th = 0; const walks = smooth(.35, .75, v2.copy(P.anL).add(P.anR).multiplyScalar(.5).distanceTo(P.board)), X = v3.set(1, 0, 0).applyQuaternion(A).clone(), Y = v3.set(0, 1, 0).applyQuaternion(A).clone(), Z = v3.crossVectors(X, Y).clone(); // is he off the board?
    for (const [s, k, i] of [['L', 1, 0], ['R', -1, 1]]) {
      const B = (n, a, b, h) => { between(a, b, h, q).multiply(INV[n + s]); this.put(n + s, q, a); }; this.child('clav' + s, 'spine2'); B('clav', this.p[BI['clav' + s]].clone(), P['sh' + s], P.chestU); const ua = v2.subVectors(P['el' + s], P['sh' + s]).normalize().clone(), fa = v2.subVectors(P['wr' + s], P['el' + s]).normalize().clone(), h = ua.clone().negate().addScaledVector(P['elH' + s], .12); B('up', P['sh' + s], P['el' + s], fa.clone().addScaledVector(P['elH' + s], .12)); B('fore', P['el' + s], P['wr' + s], h); B('hand', P['wr' + s], P['tip' + s], h); // the hinge says which side is the front: a hint alone turns over once the limb swings past it
      { const f = this.q[BI['fore' + s]], r = q.copy(f).invert().multiply(this.q[BI['hand' + s]]), ax = v2.subVectors(v3.fromArray(JOINT['hand' + s]), v4.fromArray(JOINT['fore' + s])).normalize(), t = 2 * Math.atan2(r.x * ax.x + r.y * ax.y + r.z * ax.z, r.w); this.child('foreT' + s, 'fore' + s, qn.copy(f).multiply(qi.setFromAxisAngle(ax, Math.atan2(Math.sin(t), Math.cos(t)) * .5))); }
      const c = this.curl[s], ax = v4.copy(KNUCKLE).setZ(KNUCKLE.z * k).clone(); ax.x *= 1; if (k < 0) ax.y *= -1; const hq = this.q[BI['hand' + s]]; this.child('fing' + s, 'hand' + s, qn.copy(hq).multiply(qi.setFromAxisAngle(ax, c * 1.25))); this.child('tips' + s, 'fing' + s, qn.copy(this.q[BI['fing' + s]]).multiply(qi.setFromAxisAngle(ax, c * 1.45))); this.child('thumb' + s, 'hand' + s, qn.copy(hq).multiply(qi.setFromAxisAngle(ax, c * .45)));
      const td = v2.subVectors(P['kn' + s], P['hi' + s]).normalize().clone(), sd = v2.subVectors(P['an' + s], P['kn' + s]).normalize().clone(); B('thigh', P['hi' + s], P['kn' + s], sd.negate().addScaledVector(P['knH' + s], .12)); B('calf', P['kn' + s], P['an' + s], td.addScaledVector(P['knH' + s], .12)); B('foot', P['an' + s], P['to' + s], P.footU); this.child('toe' + s, 'foot' + s);
      // how far this limb is from the pose the clothes were draped in
      const t = v2.subVectors(P['kn' + s], P['hi' + s]), knee = ang(t, v3.subVectors(P['an' + s], P['kn' + s])), ahead = Math.asin(clamp(t.dot(Z) / (t.length() || 1), -1, 1)) / deg, hip = 180 - ang(t, Y) + 2 * walks * Math.min(0, ahead) /* a leg that is behind him is stretched, not bent */, deep = clamp((knee - 46) / 78 * .5 + (hip - 34) / 82 * .5, -1, 1.08); this.leg[i] = Math.max(0, deep); this.leg[i + 2] = clamp(((46 - knee) / 38 + (34 - hip) / 28) * .5, 0, 1.1); th += hip;
      // The hem of a jacket hangs from the waist. A thigh coming forward lifts it, more the higher it comes, but one going back leaves it hanging. On the board both thighs carry it all the time
      { const j = BI['thigh' + s], w = lerp(1, lerp(.16, .46, smooth(-12, 14, ahead)) + .54 * smooth(18, 66, ahead), walks); qn.slerpQuaternions(A, this.q[j], w); this.skirt[i].makeRotationFromQuaternion(qn).setPosition(v4.fromArray(JOINT['thigh' + s]).applyQuaternion(qn).negate().add(this.p[j])); }
      const up = 180 - ang(v2.subVectors(P['el' + s], P['sh' + s]), P.chestU); this.arm[i] = clamp((up - 26) / 66, 0, 1.25);
    }
    { const low = Math.min(this.leg[0], this.leg[1]); for (let i = 0; i < 2; i++) this.leg[i] = lerp(this.leg[i], low, .8 * walks); } // the seat of the trousers only hangs as in a crouch when both legs are bent
    tk = ang(P.chestU, v3.set(0, 1, 0).applyQuaternion(A)); this.fold = clamp((tk * Math.sign(-v3.dot(P.chestF)) - 14) / 30, 0, 1.08);
    BONES.forEach((k, i) => this.M[i].makeRotationFromQuaternion(this.q[i]).setPosition(v2.fromArray(JOINT[k]).applyQuaternion(this.q[i]).negate().add(this.p[i]))); return this.M;
  }
}
const v2 = new V3(), v3 = new V3(), v4 = new V3();
