// Body poses away from the board: walking and shovelling, and sitting on the snowmobile. Same point set as the riding pose.
import { gait } from './gait.js';
import { Vector3 as V3, Quaternion as Q } from 'three';
import { clamp, lerp, damp, smooth, wrap } from './util.js'; import { ik } from './pose.js'; import { shovelFrame } from './foot.js'; import { UA, FA, TH, SH, LEGS, HAND, stack, shrug, setHead, setToe } from './skeleton.js';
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
  const P = B.P, f = V(Math.sin(yaw), 0, -Math.cos(yaw)), l = UP.clone().cross(f), c = W.crouch, K = W.toolK;
  const { pelvis, hf, list, feet, g, run, grade, swing, transfer, turn, lean, drive, speed, dip, down } = gait(W, T, f, l, yaw, dt);
  P.pelvis.copy(pelvis);
  const dig = W.act >= 0 ? Math.sin(clamp((W.act - .52) / .36) * Math.PI) : 0, pace = clamp(speed / 1.7) * g, rough = clamp(W.powder * .8 + Math.abs(grade) * .9) * g;
  // The shoulders turn against the hips and the trunk leans where the weight has to go: forward to run, climb and get going, back to stop and on the way down.
  const cf = rot(f.clone(), UP, swing * lerp(.10 * pace, .19, run) + dig * .45 - K * .12 - .05 * turn * g), nod = Math.cos(4 * Math.PI * (W.phase - lerp(.06, .17, run))) * g;
  const fold = .05 + g * (.025 + .135 * run + clamp(grade, -.30, .75) * .34 + W.powder * .07) + nod * lerp(.014, .028, run) + c * .95 + K * .12 + dip * 1.3 + drive * .34 + Math.sin(t * 1.6) * .008;
  const tip = (v, n, x) => rot(rot(v, n, x), f, lean * .62), hl = UP.clone().cross(hf).normalize(), cl0 = UP.clone().cross(cf).normalize();
  const pu = rot(tip(UP.clone(), hl, fold * .62), hf, -list), up = rot(tip(UP.clone(), cl0, fold * 1.1), cf, list * .55 - transfer * .02), { cl } = stack(P, pu, hf, up, cf), cu = P.chestU.clone(); cf.copy(P.chestF);
  const look = rot(f.clone(), UP, -clamp(wrap(W.yaw - yaw) * .7 + .12 * turn, -.9, .9)); look.y = W.tool ? lerp(-.22, -.62, clamp(c * 2)) : -.10 - .05 * rough + clamp(grade, -.6, .6) * .5;
  setHead(P, look, cu.clone().multiplyScalar(.28).addScaledVector(UP, .85)); const out = V(), end0 = V(), R = l.clone().negate(), body = v => V(W.p.x, W.hy - .905 + .40 * c, W.p.z).addScaledVector(R, v.x).addScaledVector(UP, v.y).addScaledVector(f, v.z); shovelFrame(W, t, out, end0); const grip = body(out), end = body(end0); if (W.act >= 0 || W.pat > .05) end.y += clamp(T.height(end.x, end.z) - W.p.y, -.5, .5); { const o = grip.clone().sub(P.neck), y = o.dot(cu), x = Math.abs(o.dot(cl)), g = .25 * smooth(.22, .06, y) * smooth(-.62, -.40, y) * smooth(.36, .24, x) - o.dot(cf) - .02; if (g > 0) { grip.addScaledVector(cf, g * W.toolK); end.addScaledVector(cf, g * .5 * W.toolK); } } /* the chest comes forward over the shaft: the grip stays in front of the jacket */ const shaft = end.sub(grip).normalize();
  for (const [s, k, o] of [['L', 1, 0], ['R', -1, .5]]) {
    // An arm is a pendulum that goes against the leg of its own side, and the forearm follows a little late. Running, the elbow stays bent and drives back.
    const w = 2 * Math.PI * (W.phase + o), sw = -Math.cos(w - .18) * g, late = -Math.cos(w - .55) * g, open = .10 + .05 * g + .07 * run + .20 * rough + (W.air ? .55 : 0) + Math.abs(lean) * .3;
    const S = lerp(.02 + .24 * pace * sw - .02 * g, -.44 + .50 * sw, run) - clamp(drive, -.3, .3) * .25 + (W.air ? .25 : 0), E = lerp(.30 + .10 * g + .15 * pace * (1 + late), 1.50 + .22 * late, run) + .35 * rough * (1 - run) + (W.air ? .35 : 0), A = S + E;
    const dir = (q, y) => V().addScaledVector(UP, -Math.cos(q) * Math.cos(y)).addScaledVector(cf, Math.sin(q) * Math.cos(y)).addScaledVector(cl, k * Math.sin(y)).normalize(), ua = dir(S, open), fa = dir(A, lerp(open * .35 - .05, -.30 - .16 * sw, run));
    const sh = P['sh' + s], el = sh.clone().addScaledVector(ua, UA), rest = el.clone().addScaledVector(fa, FA), bend = el.clone().sub(sh.clone().add(rest).multiplyScalar(.5)).normalize();
    const held = grip.clone().addScaledVector(shaft, s === 'R' ? .02 : .44).addScaledVector(cf, -.05).addScaledVector(cu, .03), pole = bend.lerp(cl.clone().multiplyScalar(k * .8).addScaledVector(cu, -.35).addScaledVector(cf, -.8), K); arm(P, s, rest.lerp(held, K), pole, cf);
    const F = feet[s], far = F.a.clone().sub(P['hi' + s]), d = far.length(); if (d > LEGS * .9985) F.a.sub(far.multiplyScalar(1 - LEGS * .9985 / d)); /* no boot is further away than the leg is long */ const kn = rot(hf.clone(), UP, -clamp(wrap(F.yaw - Math.atan2(hf.x, -hf.z)) * .5, -.6, .6)).multiplyScalar(2).addScaledVector(l, k * (.05 + .2 * c)).addScaledVector(UP, .15); leg(P, s, F.a, kn, F.toe, F.sole);
  }
  P.footU.copy(feet.L.sole).add(feet.R.sole).normalize(); // board rides on the back, bindings outward
  P.boardF.copy(cu).addScaledVector(cl, .16).normalize(); P.boardU.copy(cf).negate(); P.boardU.addScaledVector(P.boardF, -P.boardU.dot(P.boardF)).normalize(); P.board.copy(P.neck).addScaledVector(cu, -.20).addScaledVector(cf, W.size?.pack ? -.296 : -.162);
  if (W.tool && !W.spot && W.speed < .3) W.spot = { x: W.p.x + l.x * 1.15 - f.x * .5, z: W.p.z + l.z * 1.15 - f.z * .5, f: f.clone().addScaledVector(l, -.5).normalize() }; const s = W.spot, far = s && Math.hypot(W.p.x - s.x, W.p.z - s.z) > 7; W.stuck = damp(W.stuck || 0, s && W.tool && !far ? 1 : 0, 7, dt); if (s && (far || !W.tool) && W.stuck < .02) W.spot = null; // stood up in the snow beside you while you dig
  if (s && W.stuck > .001) { const k = smooth(0, 1, W.stuck), bf = V(s.f.x * .10, 1, s.f.z * .10).normalize(), bu = s.f.clone().addScaledVector(bf, -s.f.dot(bf)).normalize(); P.board.lerp(V(s.x, T.height(s.x, s.z) + .56, s.z), k); P.board.y += Math.sin(k * Math.PI) * .35; P.boardF.lerp(bf, k).normalize(); P.boardU.lerp(bu, k); P.boardU.addScaledVector(P.boardF, -P.boardU.dot(P.boardF)).normalize(); } for (const s of ['L', 'R']) B.keep.hold(P, s, K, dt, W.size?.jw, W.size?.pw, true); B.flex = [0, 0, 0]; B.grip.L = B.grip.R = lerp(.20 + run * .34, .9, K); return down;
}

export function sledBoard(P, S) { P.boardF.copy(S.f).addScaledVector(S.u, -.0515).normalize().negate(); P.boardU.copy(S.r); S.world(.262, .205, .93, P.board); /* in the rack on the tunnel, base towards the seat, nose to the back */ }
export function sitPose(B, S, dt, t) {
  const P = B.P, { r, u, f } = S, lean = S.lean, st = B.sst = damp(B.sst || 0, S.airT > .12 ? 1 : clamp(S.speed / 26 * .35 + (S.sf.powder || 0) * clamp(S.speed / 6) * .55 + Math.abs(lean) * .25), 7, dt), up = u.clone().multiplyScalar(.75).addScaledVector(UP, .35).addScaledVector(r, lean * .30).normalize(), ft = f.clone().multiplyScalar(.993).addScaledVector(u, -.118), fu = u.clone().multiplyScalar(.993).addScaledVector(f, .118); S.world(lean * .13, .47 + st * .13, .24 - st * .05, P.pelvis);
  const hf = f.clone().addScaledVector(up, -f.dot(up)).normalize(), cf0 = rot(hf.clone(), up, -S.steer * .35), { cu, cf } = trunk(P, up, hf, cf0, .42 + st * .22 + S.thr * .06 + Math.sin(t * 40) * .004 * S.rpm); const look = rot(f.clone(), UP, -S.steer * .8); look.y -= .10; head(P, up, cu, cf, look);
  for (const [s, k] of [['L', -1], ['R', 1]]) { const h = S.grip(k).addScaledVector(f, -.065).addScaledVector(u, .035); arm(P, s, h, r.clone().multiplyScalar(k * .8).addScaledVector(u, -.45).addScaledVector(f, -.35), f); leg(P, s, S.world(k * .31, -.072, -.10), f.clone().addScaledVector(u, .75).addScaledVector(r, k * .32), ft, fu); }
  P.footU.copy(fu); sledBoard(P, S); B.flex = [0, 0, 0]; B.grip.L = B.grip.R = .95;
}
export { trunk, head, arm, leg };
