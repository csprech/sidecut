// Body poses away from the board: walking and shovelling, and sitting on the snowmobile. Same point set as the riding pose.
import { gait } from './gait.js';
import { Vector3 as V3, Quaternion as Q } from 'three';
import { clamp, lerp, damp, smooth, wrap } from './util.js'; import { ik } from './pose.js'; import { shovelFrame } from './foot.js'; import { UA, FA, TH, SH, HAND, stack, shrug, setHead, setToe } from './skeleton.js';
const V = (x = 0, y = 0, z = 0) => new V3(x, y, z), UP = V(0, 1, 0), q = new Q(), rot = (v, ax, a) => v.applyQuaternion(q.setFromAxisAngle(ax, a));

function trunk(P, up, hf, cf0, fold, side = 0) { // pelvis is set; stacks spine, shoulders and head
  const cl0 = up.clone().cross(cf0).normalize(), cu = rot(rot(up.clone(), cl0, fold * 1.15), cf0, side), { cl, hl } = stack(P, rot(up.clone(), cl0, fold * .7), hf, cu, cf0); return { cu: P.chestU.clone(), cf: P.chestF.clone(), cl, hl };
}
const head = (P, up, cu, cf, look) => setHead(P, look, cu.clone().multiplyScalar(.4).addScaledVector(up, .75));
function arm(P, s, target, pole, curl) { shrug(P, s, target); ik(P['sh' + s], target, pole, UA, FA, P['el' + s], P['wr' + s]); const h = P['wr' + s].clone().sub(P['el' + s]).normalize().addScaledVector(curl, .3).normalize(); P['tip' + s].copy(P['wr' + s]).addScaledVector(h, HAND); P['elH' + s].copy(pole).negate().normalize(); }
function leg(P, s, ankle, pole, toe, sole) { P['an' + s].copy(ankle); ik(P['hi' + s], ankle.clone(), pole, TH, SH, P['kn' + s], V()); P['knH' + s].copy(pole).normalize(); setToe(P, s, toe, sole); }

export function walkPose(B, W, T, dt, t) { // returns feet that touched down this frame
  // A stick reversal can turn the desired heading almost instantly.
  // Let the head lead while the loaded torso takes time to come around.
  const last = W.motion?.yaw ?? W.yaw, yaw = last + clamp(wrap(W.yaw - last), -8 * dt, 8 * dt);
  const P = B.P, f = V(Math.sin(yaw), 0, -Math.cos(yaw)), l = UP.clone().cross(f), c = W.crouch;
  const { pelvis, hf, feet, g, run, grade, swing, transfer, turn, drive, down } = gait(W, T, f, l, yaw, dt);
  P.pelvis.copy(pelvis);
  const dig = W.act >= 0 ? Math.sin(clamp((W.act - .52) / .36) * Math.PI) : 0;
  const cf0 = rot(f.clone(), UP, swing * (.105 + .047 * run) + dig * .45 - W.toolK * .12 - .038 * turn);
  const fold = .077 + g * (.044 + .13 * run + clamp(grade, -.16, .75) * .32 + W.powder * .08) + c * .95 + W.toolK * .12 + drive * .105 + Math.sin(t * 1.6) * .008;
  const { cu, cf, cl } = trunk(P, UP, hf, cf0, fold, .031 * transfer + turn * (.014 + .035 * run));
  const look = rot(f.clone(), UP, -.105 * turn); look.y = W.tool ? lerp(-.22, -.62, clamp(c * 2)) : -.095 + clamp(grade, -.6, .6) * .52;
  head(P, UP, cu, cf, look); const out = V(), tip = V(), R = l.clone().negate(), body = v => V(W.p.x, W.hy - .905 + .40 * c, W.p.z).addScaledVector(R, v.x).addScaledVector(UP, v.y).addScaledVector(f, v.z); shovelFrame(W, t, out, tip); const grip = body(out), end = body(tip); if (W.act >= 0 || W.pat > .05) end.y += clamp(T.height(end.x, end.z) - W.p.y, -.5, .5); { const o = grip.clone().sub(P.neck), y = o.dot(cu), x = Math.abs(o.dot(cl)), g = .25 * smooth(.22, .06, y) * smooth(-.62, -.40, y) * smooth(.36, .24, x) - o.dot(cf) - .02; if (g > 0) { grip.addScaledVector(cf, g * W.toolK); end.addScaledVector(cf, g * .5 * W.toolK); } } /* the chest comes forward over the shaft: the grip stays in front of the jacket */ const shaft = end.sub(grip).normalize(), K = W.toolK;
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    // The opposite arm comes forward with the leading foot. Swing the arm
    // about the shoulder, flexing the elbow as the hand comes up.
    const pump = -k * (swing + .12 * transfer), upper = -.19 - .27 * run + pump * (.32 + .31 * run);
    const lower = upper + .52 + .93 * run + pump * (.10 + .16 * run);
    const rest = P['sh' + s].clone().addScaledVector(cl, k * (.085 - .025 * pump))
      .addScaledVector(UP, -UA * Math.cos(upper) - FA * Math.cos(lower))
      .addScaledVector(f, UA * Math.sin(upper) + FA * Math.sin(lower));
    if (W.air) rest.addScaledVector(cu, .2).addScaledVector(cl, k * .12);
    const held = grip.clone().addScaledVector(shaft, s === 'R' ? .02 : .44).addScaledVector(cf, -.05).addScaledVector(cu, .03), pole = cl.clone().multiplyScalar(k * (.21 + .59 * K)).addScaledVector(cu, -.35).addScaledVector(cf, -.8); arm(P, s, rest.lerp(held, K), pole, cf); const F = feet[s]; leg(P, s, F.a, f.clone().addScaledVector(l, k * (.12 + .2 * c)).addScaledVector(UP, .15), F.toe, F.sole);
  }
  P.footU.copy(feet.L.sole).add(feet.R.sole).normalize(); // board rides on the back, bindings outward
  P.boardF.copy(cu).addScaledVector(cl, .16).normalize(); P.boardU.copy(cf).negate(); P.boardU.addScaledVector(P.boardF, -P.boardU.dot(P.boardF)).normalize(); P.board.copy(P.neck).addScaledVector(cu, -.20).addScaledVector(cf, W.size?.pack ? -.296 : -.162);
  if (W.tool && !W.spot && W.speed < .3) W.spot = { x: W.p.x + l.x * 1.15 - f.x * .5, z: W.p.z + l.z * 1.15 - f.z * .5, f: f.clone().addScaledVector(l, -.5).normalize() }; const s = W.spot, far = s && Math.hypot(W.p.x - s.x, W.p.z - s.z) > 7; W.stuck = damp(W.stuck || 0, s && W.tool && !far ? 1 : 0, 7, dt); if (s && (far || !W.tool) && W.stuck < .02) W.spot = null; // stood up in the snow beside you while you dig
  if (s && W.stuck > .001) { const k = smooth(0, 1, W.stuck), bf = V(s.f.x * .10, 1, s.f.z * .10).normalize(), bu = s.f.clone().addScaledVector(bf, -s.f.dot(bf)).normalize(); P.board.lerp(V(s.x, T.height(s.x, s.z) + .56, s.z), k); P.board.y += Math.sin(k * Math.PI) * .35; P.boardF.lerp(bf, k).normalize(); P.boardU.lerp(bu, k); P.boardU.addScaledVector(P.boardF, -P.boardU.dot(P.boardF)).normalize(); } for (const s of ['L', 'R']) B.keep.hold(P, s, K, dt, W.size?.jw, W.size?.pw, true); B.flex = [0, 0, 0]; B.grip.L = B.grip.R = lerp(.16 + run * .24, .9, K); return down;
}

export function sledBoard(P, S) { P.boardF.copy(S.f).addScaledVector(S.u, -.0515).normalize().negate(); P.boardU.copy(S.r); S.world(.262, .205, .93, P.board); /* in the rack on the tunnel, base towards the seat, nose to the back */ }
export function sitPose(B, S, dt, t) {
  const P = B.P, { r, u, f } = S, lean = S.lean, st = B.sst = damp(B.sst || 0, S.airT > .12 ? 1 : clamp(S.speed / 26 * .35 + (S.sf.powder || 0) * clamp(S.speed / 6) * .55 + Math.abs(lean) * .25), 7, dt), up = u.clone().multiplyScalar(.75).addScaledVector(UP, .35).addScaledVector(r, lean * .30).normalize(), ft = f.clone().multiplyScalar(.993).addScaledVector(u, -.118), fu = u.clone().multiplyScalar(.993).addScaledVector(f, .118); S.world(lean * .13, .47 + st * .13, .24 - st * .05, P.pelvis);
  const hf = f.clone().addScaledVector(up, -f.dot(up)).normalize(), cf0 = rot(hf.clone(), up, -S.steer * .35), { cu, cf } = trunk(P, up, hf, cf0, .42 + st * .22 + S.thr * .06 + Math.sin(t * 40) * .004 * S.rpm); const look = rot(f.clone(), UP, -S.steer * .8); look.y -= .10; head(P, up, cu, cf, look);
  for (const [s, k] of [['L', -1], ['R', 1]]) { const h = S.grip(k).addScaledVector(f, -.065).addScaledVector(u, .035); arm(P, s, h, r.clone().multiplyScalar(k * .8).addScaledVector(u, -.45).addScaledVector(f, -.35), f); leg(P, s, S.world(k * .31, -.072, -.10), f.clone().addScaledVector(u, .75).addScaledVector(r, k * .32), ft, fu); }
  P.footU.copy(fu); sledBoard(P, S); B.flex = [0, 0, 0]; B.grip.L = B.grip.R = .95;
}
export { trunk, head, arm, leg };
