// Arms that hang free stay out of the rider's own body. The pose says where a hand would like to be, and springs and knocks carry it on from there; none of them knows that there is a leg in the way. Here the
// hand keeps a place of its own, which follows the wish but slides round trunk, thighs, shins and head instead of going through them: the "god object" of Zilles and Salisbury (1995), as used for touching things in VR.
// The parts are capsules as thick as the clothes on them. Works on any finished set of points, so riding and falling share it.
import { Vector3 as V3, Quaternion as Q } from 'three';
import { clamp, lerp, smooth } from './util.js'; import { UA, FA, HAND } from './skeleton.js';
const d1 = new V3(), d2 = new V3(), r = new V3(), n = new V3(), ax = new V3(), y = new V3(), e = new V3(), t = new V3(), w = new V3(), pl = new V3(), a = new V3(), ax0 = new V3(), n1 = new V3(), up = new V3(), cl = new V3(), goal = new V3(), fa0 = new V3(), tn = new V3(), mid = new V3(), hd = new V3(), qi = new Q(), qt = new Q();
let S1 = 0; // how far along the arm the nearest place was
function gap(p1, q1, p2, q2) { // nearest points of two rods: Ericson, Real-Time Collision Detection, 5.1.9. n: from the second to the first
  d1.subVectors(q1, p1); d2.subVectors(q2, p2); r.subVectors(p1, p2); const A = d1.lengthSq() || 1e-9, E = d2.lengthSq() || 1e-9, f = d2.dot(r), c = d1.dot(r), B = d1.dot(d2), m = A * E - B * B; let s = m > 1e-9 ? clamp((B * f - c * E) / m) : .5, u = (B * s + f) / E;
  if (u < 0) { u = 0; s = clamp(-c / A); } else if (u > 1) { u = 1; s = clamp((B - c) / A); } S1 = s; return n.copy(r).addScaledVector(d1, s).addScaledVector(d2, -u).length();
}
export class Keep {
  constructor() { this.at = { L: { on: false, w: new V3(), c: new V3(), v: new V3(), p: 0, o: 0, u: 0, h: 0 }, R: { on: false, w: new V3(), c: new V3(), v: new V3(), p: 0, o: 0, u: 0, h: 0 } }; this.rods = Array.from({ length: 7 }, () => [new V3(), new V3(), 0]); this.moved = { L: 0, R: 0 }; }
  reset() { this.at.L.on = this.at.R.on = false; this.at.L.h = this.at.R.h = 0; }
  body(P, s, jw, pw, face) { // what is in the way: two rods for the trunk, which is wider than it is deep, the thighs, the shins, and the head
    const R = this.rods, sg = s === 'L' ? 1 : -1; up.subVectors(P.neck, P.pelvis).normalize(); cl.crossVectors(P.chestU, P.chestF); const wide = lerp(.125, .150, jw), leg = lerp(.082, .108, pw); let i = 0;
    for (const k of [1, -1]) { const q = R[i++]; q[0].copy(P.pelvis).addScaledVector(up, -.05).addScaledVector(cl, k * .060); q[1].copy(P.neck).addScaledVector(up, -.16).addScaledVector(cl, k * .055); q[2] = k === sg ? wide : wide * .9; }
    for (const k of ['L', 'R']) { let q = R[i++]; q[0].copy(P['hi' + k]).lerp(P['kn' + k], .12); q[1].copy(P['kn' + k]); q[2] = leg; q = R[i++]; q[0].copy(P['kn' + k]); q[1].copy(P['an' + k]); q[2] = leg * .95; }
    const h = R[i]; h[0].copy(P.neck).lerp(P.crown, .30); h[1].copy(P.neck).lerp(P.crown, .72); h[2] = face ? -1 : .125; // a hand that has work to do at the goggles may touch them
  }
  limb(sh, turn) { // elbow and fingertips for the wrist w. The elbow stays where the pose had it, seen from the line between shoulder and hand, but for a turn about that line
    r.subVectors(w, sh); let L = r.length(); const M = (UA + FA) * .998; if (L > M) { r.multiplyScalar(M / L); L = M; } else if (L < .12) { r.multiplyScalar(.12 / (L || 1)); L = .12; } w.copy(sh).add(r); ax.copy(r).divideScalar(L); const x = (UA * UA - FA * FA + L * L) / (2 * L);
    y.copy(pl).applyQuaternion(qt.setFromUnitVectors(ax0, ax)).addScaledVector(ax, -y.dot(ax)).normalize().applyAxisAngle(ax, turn); e.copy(sh).addScaledVector(ax, x).addScaledVector(y, Math.sqrt(Math.max(0, UA * UA - x * x))); qt.setFromUnitVectors(fa0, r.subVectors(w, e).normalize()); t.copy(hd).applyQuaternion(qt).add(w);
  }
  // The same for a hand that holds something and stays where it is: only the elbow can get out of the way, round the line from the shoulder to the hand. on: how firmly it holds. legs: also round thighs and shins
  hold(P, s, on, dt, jw = .74, pw = .86, legs = false) {
    const A = this.at[s]; if (on < .02) { A.h = 0; return; } const sh = P['sh' + s], sg = s === 'L' ? 1 : -1, R = this.rods, sleeve = lerp(.046, .060, jw); goal.copy(P['wr' + s]); ax0.subVectors(goal, sh).normalize(); pl.subVectors(P['el' + s], sh); pl.addScaledVector(ax0, -pl.dot(ax0)); if (pl.lengthSq() < 4e-4) { A.h *= Math.exp(-7 * dt); return; } const rad = pl.length(); pl.normalize(); fa0.subVectors(goal, P['el' + s]).normalize(); hd.subVectors(P['tip' + s], P['wr' + s]); this.body(P, s, jw, pw, true); let b = A.h * Math.exp(-3 * dt);
    for (let i = 0; i < 5; i++) { w.copy(goal); this.limb(sh, b); let db = 0; tn.crossVectors(ax, y); for (let k = 0; k < 6; k += k === 1 && !legs ? 5 : 1) for (let m = 0; m < 2; m++) { const [u, v, r0] = R[k]; if (m) mid.copy(sh).lerp(e, .55); const d = m ? gap(mid, e, u, v) : gap(e, w, u, v), need = r0 * .94 + sleeve, S = S1; if (d >= need || d < 1e-4) continue; n.divideScalar(d); const arm = m ? .55 + .45 * S : 1 - S; if (arm < .15) continue; let g = n.dot(tn); if (Math.abs(g) < .25) g = .25 * Math.sign(cl.dot(tn) * sg || 1); db += clamp((need - d) * g / (rad * arm), -.35, .35); } if (Math.abs(db) < .01) break; b = clamp(b + db * .6, -1.7, 1.7); }
    A.h += clamp(b - A.h, -8 * dt, 8 * dt); if (Math.abs(A.h) < 1e-3) return; w.copy(goal); this.limb(sh, A.h * on); P['el' + s].copy(e); P['elH' + s].copy(y).negate();
  }
  // firm: how quickly the arm gives way, 1/s: softly when riding along, at once when everything moves fast
  // s: which arm. free: 1 when the hand has nothing to hold, 0 when it has. q: how the body is turned
  arm(P, s, free, q, dt, jw = .74, pw = .86, face = false, firm = 90) {
    const A = this.at[s], sh = P['sh' + s], sg = s === 'L' ? 1 : -1; this.moved[s] = 0; if (free < .02) { A.on = false; return; } qi.copy(q).invert(); goal.copy(P['wr' + s]); ax0.subVectors(goal, sh).normalize(); pl.subVectors(P['el' + s], sh); pl.addScaledVector(ax0, -pl.dot(ax0)); if (pl.lengthSq() < 1e-6) { pl.copy(P['elH' + s]).negate(); pl.addScaledVector(ax0, -pl.dot(ax0)); } pl.normalize();
    fa0.subVectors(P['wr' + s], P['el' + s]).normalize(); hd.subVectors(P['tip' + s], P['wr' + s]); this.body(P, s, jw, pw, face); if (!A.on) { A.on = true; A.w.copy(goal).sub(sh).applyQuaternion(qi); A.c.set(0, 0, 0); A.v.set(0, 0, 0); A.p = A.o = A.u = 0; }
    w.copy(A.w).applyQuaternion(q).add(sh); let b = A.p * Math.exp(-7 * dt), hit = 0; const sleeve = lerp(.046, .060, jw), N = 4;
    for (let i = 0; i < N; i++) {
      a.subVectors(goal, w); const l = a.length(), most = l * .5 + dt * 1.6; w.addScaledVector(a, Math.min(1 / (N - i), most / (l || 1))); this.limb(sh, b);
      for (let k = 0; k < 3; k++) { let all = 0; n1.set(0, 0, 0); for (let j = 0; j < 8; j++) { const [u, v, rad] = this.rods[Math.min(j, 6)]; let d; if (j < 7) d = gap(e, t, u, v); else { if (rad < 0) break; d = gap(mid.copy(sh).lerp(e, .5), e, u, v); S1 = 0; } /* the head also from the upper arm */ const need = rad + lerp(sleeve * 1.15, .040, S1); if (d > need) continue; hit = 1; if (d < .03) n.addScaledVector(cl, sg * .03).addScaledVector(P.chestF, .03); n.normalize(); if (all && n.dot(n1) < -.1) n.addScaledVector(n1, -n.dot(n1)).addScaledVector(cl, sg * .8).addScaledVector(P.chestF, .5).normalize(); /* wedged between chest and thigh, say: the way out is to the side */ all = 1; n1.copy(n); const g = need - d, f = clamp(S1 * (FA + HAND) / FA); w.addScaledVector(n, g * (.35 + .65 * f)); if (f < .9) b += clamp(r.crossVectors(ax, y).dot(n) * g * (1 - f) / .14, -.5, .5); this.limb(sh, b);
      } if (!all) break; }
    }
    b = clamp(b, -1.5, 1.5); A.w.copy(w).sub(sh).applyQuaternion(qi); A.p = b; // how far that is from the wish follows softly: a sleeve on a trouser leg gives before it stops, and nothing knocks
    w.sub(goal).applyQuaternion(qi); { const K = firm, m = Math.max(1, Math.ceil(K * dt / .5)), h = dt / m; for (let i = 0; i < m; i++) { A.v.addScaledVector(r.subVectors(w, A.c), K * K * h).multiplyScalar(1 / (1 + 2 * K * h + K * K * h * h)); A.c.addScaledVector(A.v, h); A.u = (A.u + (b - A.o) * K * K * h) / (1 + 2 * K * h + K * K * h * h); A.o += A.u * h; } } if (!hit && A.c.lengthSq() < 1e-7 && Math.abs(A.o) < 1e-3) return;
    this.moved[s] = A.c.length() * free; w.copy(A.c).multiplyScalar(free).applyQuaternion(q).add(goal); this.limb(sh, A.o * free); P['wr' + s].copy(w); P['el' + s].copy(e); P['tip' + s].copy(t); P['elH' + s].copy(y).negate();
  }
}
