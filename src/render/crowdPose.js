// How the people beside the run stand, sit and move. Every way of standing is a list of numbers for a moment of its loop: where the weight is, how the trunk leans, where the hands go.
// The rider's own skeleton turns that into bones, and all moments together become one small picture that the graphics card reads (people.js).
import * as THREE from 'three';
import { J, H } from '../pose.js'; import { Rig, BONES, ANKLE, LEGS, HIPW } from '../skeleton.js'; import { trunk, head, arm, leg } from '../figure.js'; import { lerp, clamp, smooth } from '../util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), F = V(0, 0, -1), L = V(-1, 0, 0), TAU = Math.PI * 2, S = Math.sin;
export const POSE = { pockets: 0, easy: 1, crossed: 2, clap: 3, cheer: 4, wave: 5, phone: 6, photo: 7, sit: 8, board: 9 }, CHAIR = 10;
export const LOOP = 60, SECS = 12, STEPS = 7, BEAT = 16, TEX = BONES.length * 3 + 3, SITS = [7, 8]; // moments in a loop, how long it lasts, moments between standing and cheering, moments of one clap or cheer
const go = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t)), settle = x => Math.tanh(2.6 * x) / Math.tanh(2.6); // people stand on one leg for a while and then change over, they do not sway
// h: height of the hips when they are not above the feet, w: weight from the right leg (-1) to the left (1), fw: hips forward, lean, fold, side, tw: the trunk, ly lp: where they look (radians, left and up are positive)
// a, b: left and right foot: out to the side, forward, turned out, heel up. A, B: left and right wrist in the frame of the chest: left, up, forward. pa, pb: which way the elbow points. ca, cb: how the wrist bends. p: a thing they carry: left, up, forward, and its turns
const stand = t => ({ h: 0, w: settle(S(TAU * t)) * .95, fw: 0, lean: .02 * S(TAU * 2 * t + 1), fold: .05 + .02 * S(TAU * t + 2), side: 0, tw: .10 * S(TAU * t + 2.2), ly: .34 * settle(S(TAU * t + .7)) + .14 * S(TAU * 3 * t), lp: -.07 + .06 * S(TAU * 2 * t + 2), a: [.125, .03, .30, 0], b: [.125, -.03, .24, 0], A: [.285, -.575, .06], B: [-.285, -.580, .04], pa: [.45, 0, -1], pb: [-.45, 0, -1], ca: [-.2, -.6, .4], cb: [.2, -.6, .4], g: [.35, .35], p: [0, -2, 0, 0, 0, 0] });
const breathe = (t, n = 3) => S(TAU * n * t) * .006;
const IDLE = [
  t => ({ ...stand(t), A: [.215, -.50 + breathe(t), .135], B: [-.215, -.50 + breathe(t), .135], pa: [.9, .1, -1], pb: [-.9, .1, -1], ca: [-1.5, -.5, .1], cb: [1.5, -.5, .1], g: [.3, .3] }),
  t => { const q = stand(t), k = go(t, .52, .57, .66, .71), r = go(t, .10, .14, .20, .25); q.B = [lerp(-.285, -.09, k), lerp(-.58, .10, k), lerp(.05, .20, k)]; q.pb = [-.8, -.2 - k * .8, -1 + k]; q.cb = [.3 * k + .2, k * .7 - .6 + k * .6, .1]; q.A = [lerp(.285, .16, r), lerp(-.575, -.33, r), lerp(.06, .27, r)]; q.lp -= .10 * r; return q; }, // one hand goes up to the goggles now and then, the other pulls at a glove
  t => ({ ...stand(t), A: [-.075, -.315 + breathe(t), .235], B: [.070, -.360 + breathe(t), .275], pa: [.8, -.7, -.2], pb: [-.8, -.7, -.2], ca: [-1, .15, -.8], cb: [1, .1, -.8], fold: .02, g: [.7, .7] }),
  t => { const q = stand(t), c = .5 + .5 * S(TAU * 30 * t), on = go((t * 2) % 1, .05, .10, .55, .62), s = lerp(.035, .035 + .10 * c, on); return { ...q, A: [s, -.27, .33], B: [-s, -.29, .33], pa: [.8, -.8, -.4], pb: [-.8, -.8, -.4], ca: [-.35, .5, .5], cb: [.35, .5, .5], g: [.15, .15] }; },
  t => ({ ...stand(t), A: [.18, -.42, .20], B: [-.18, -.40, .22], pa: [.8, -.5, -.6], pb: [-.8, -.5, -.6], g: [.8, .8] }),
  t => ({ ...stand(t), A: [.24, -.53, .10], pb: [-.8, -.4, -.5], B: [-.20, -.42, .20] }),
  t => ({ ...stand(t), w: .3 * S(TAU * t), ly: .02 * S(TAU * t), lp: -.02, tw: 0, A: [.085, -.03 + breathe(t), .33], B: [-.085, -.03 + breathe(t), .33], pa: [.7, -1, -.2], pb: [-.7, -1, -.2], ca: [-.5, .6, .4], cb: [.5, .6, .4], g: [.8, .8], p: [0, .045 + breathe(t), .455, 0, 0, 0] }),
  t => ({ ...stand(t), h: .475, w: 0, fw: -.02, lean: .16, fold: .12, tw: .10 * S(TAU * t), ly: 0, lp: 0, a: [.13, .30, .16, 0], b: [.12, -.42, .05, 1], A: [.035, -.01, .34], B: [-.105, .025, .20], pa: [.4, -1, .1], pb: [-1, -.8, -.1], ca: [-.4, .8, .3], cb: [.6, .8, .3], g: [.9, .8], p: [0, .095, .215, 0, 0, 0] }),
  t => { const k = go(t, .18, .28, .60, .70), n = k * S(TAU * 9 * t) * .02; return { ...stand(t), h: .175, w: .1 * S(TAU * 2 * t), fw: 0, lean: lerp(-.34, .30, k), fold: lerp(.10, .36, k), side: .05 * S(TAU * t), tw: .10 * S(TAU * t), ly: .35 * S(TAU * t + 1) * (1 - k), lp: lerp(.02, -.42, k), a: [.27, .60, .26, .10], b: [.27, .60, .10, .10], A: [lerp(.29, .19, k) + n, lerp(-.47, -.42, k), lerp(-.17, .30, k)], B: [lerp(-.29, -.06, k), lerp(-.47, -.40, k), lerp(-.17, .33, k) + n], pa: [.4, .2 - k, -1 + k], pb: [-.4, .2 - k, -1 + k], ca: [.2, -.4, lerp(-.8, .8, k)], cb: [-.2, -.4, lerp(-.8, .8, k)], g: [.25, .25], p: [0, 0, 0, 1, 0, 0] }; }, // back on both hands, then forward to the bindings
  t => ({ ...stand(t), w: .55 + .35 * S(TAU * t), A: [.215, -.50, .135], pa: [.9, .1, -1], ca: [-1.5, -.5, .1], B: [-.345, -.275, .15], pb: [-.6, -.7, -.7], cb: [-.5, .3, .5], g: [.35, .8], p: [0, 0, 0, 2, 0, 0] }),
  t => ({ ...stand(t), h: 0, chair: 1 })];
// with the arms up: clapping, waving, both fists in the air and off the ground
const JOY = [
  t => { const s = .035 + .105 * (.5 + .5 * S(TAU * t)); return { ...stand(.1), fold: .02, ly: 0, lp: .06, w: .4, A: [s, -.13, .34], B: [-s, -.15, .34], pa: [.9, -.8, -.3], pb: [-.9, -.8, -.3], ca: [-.35, .7, .5], cb: [.35, .7, .5], g: [.1, .1] }; },
  t => ({ ...stand(.1), fold: -.04, side: .05, ly: 0, lp: .10, w: .5, A: [.24, -.53, .10], B: [-.29 - .10 * S(TAU * t), .37, .09], pb: [-1, -.2, -.3], pa: [.7, 0, -1], cb: [-.7 * S(TAU * t + .6), 1, .1], g: [.3, .05] }),
  t => { const s = S(TAU * t); return { ...stand(.1), fold: -.07, lean: -.04, ly: 0, lp: .16, w: 0, A: [.30 + .03 * s, .33 + .05 * s, .07], B: [-.28 + .02 * s, .38 + .04 * S(TAU * t + .5), .05], pa: [1, 0, -.5], pb: [-1, 0, -.5], ca: [0, 1, .1], cb: [0, 1, .1], g: [.95, .95], up: Math.max(0, S(TAU * t)) * .075, dip: Math.max(0, -S(TAU * t)) * .055 }; }];
const mix = (a, b, k) => { const o = {}; for (const i in a) o[i] = Array.isArray(a[i]) ? a[i].map((x, j) => lerp(x, b[i][j], k)) : lerp(a[i] || 0, b[i] || 0, k); return o; };

const P = {}; for (const k of [...J, ...H]) P[k] = V(); const rig = new Rig(), put = (v, q, f = F, l = L, u = UP) => V().addScaledVector(l, q[0]).addScaledVector(u, q[1]).addScaledVector(f, q[2]).add(v), turned = (d, a) => d.clone().applyAxisAngle(UP, a);
// one moment: puts the body together and returns its bones and the matrix of what it carries. Facing -z, feet on y 0
export function figure(q) {
  const seat = q.h > 0, w = q.w || 0, feet = [q.a, q.b].map((c, i) => { const k = i ? -1 : 1, hip = .5 + w * k * .5; return { k, free: 1 - hip, at: V().addScaledVector(L, k * (c[0] + (seat ? 0 : (1 - hip) * .025))).addScaledVector(F, c[1] + (seat ? 0 : (1 - hip) * .07)), d: turned(F, k * c[2]), heel: c[3] }; });
  if (q.chair) { // on a chairlift: sitting back, feet hanging, a hand on the bar
    P.pelvis.set(0, 0, 0); const { cu, cf, cl } = trunk(P, V(0, 1, .20).normalize(), F, F, .16, 0); head(P, UP, cu, cf, turned(F, q.ly || 0).addScaledVector(UP, -.14).normalize()); for (const [s, k] of [['L', 1], ['R', -1]]) { const an = V(k * -.13 + (q.kick || 0) * k * .02, -.43, -.52 + (q.kick || 0) * k * .03); leg(P, s, an, V(0, .8, -1), turned(F, k * (q.out ?? .2)).addScaledVector(UP, -.10).normalize(), UP); arm(P, s, put(P.neck, [k * (q.wide ?? .17), -.42, .36], cf, cl, cu), V(k * -.8, -.8, .3), V(0, -.5, -.3)); }
    P.footU.copy(UP); rig.curl.L = rig.curl.R = .9; return [rig.solve(P), new THREE.Matrix4()];
  }
  const loaded = w >= 0 ? feet[0] : feet[1], side = seat ? 0 : w * .058, base = V().addScaledVector(L, side).addScaledVector(F, (q.fw || 0) + (seat ? 0 : .02)), dx = Math.hypot(base.x - loaded.at.x + loaded.k * HIPW, base.z - loaded.at.z), y = seat ? q.h : ANKLE + Math.sqrt((LEGS * .994) ** 2 - dx * dx) - Math.abs(w) * .004 - (1 - Math.abs(w)) * .012 - (q.dip || 0) + (q.up || 0);
  P.pelvis.copy(base).setY(y); const up = V().copy(UP).addScaledVector(L, seat ? 0 : -w * .055).addScaledVector(F, q.lean || 0).normalize(), { cu, cf, cl } = trunk(P, up, turned(F, (q.tw || 0) * .4), turned(F, q.tw || 0), q.fold || 0, (q.side || 0) + (seat ? 0 : -w * .075)); { const l = clamp(q.ly || 0, -1.2, 1.2), d = turned(F, l).multiplyScalar(Math.cos(q.lp || 0)).addScaledVector(UP, S(q.lp || 0)); head(P, UP, seat ? cu.clone().multiplyScalar(2.6).addScaledVector(cf, -.35) : cu, cf, d.normalize()); }
  for (const [s, f] of [['L', feet[0]], ['R', feet[1]]]) {
    const knee = q.b[3] > .5 && s === 'R'; if (knee) { leg(P, s, f.at.clone().setY(.105), V(0, -.9, -1), V(0, -.94, .34).normalize(), V(0, .2, 1).normalize()); continue; } // kneeling: toes under, sole to the back
    const flex = f.heel, sole = V(0, 1, 0).addScaledVector(F, -flex * 2.2).normalize(), a = f.at.clone(); a.y = ANKLE + (q.up || 0) + (seat && flex ? .075 : 0); const d = f.d.clone().addScaledVector(sole, -f.d.dot(sole)).normalize(); leg(P, s, a, f.d.clone().addScaledVector(UP, seat ? 1.6 : .4).addScaledVector(L, f.k * (.10 + .12 * f.free)), d, sole);
  }
  P.footU.copy(UP); const at = v => put(P.neck, v, cf, cl, cu), dir = v => put(V(), v, cf, cl, cu); arm(P, 'L', at(q.A), dir(q.pa), dir(q.ca).normalize()); arm(P, 'R', at(q.B), dir(q.pb), dir(q.cb).normalize()); rig.curl.L = q.g[0]; rig.curl.R = q.g[1];
  const T = new THREE.Matrix4(), kind = Math.round(q.p[3]); if (kind === 1) T.makeRotationY(Math.PI / 2).premultiply(new THREE.Matrix4().makeRotationX(.42)).setPosition(0, .115, -.655); else if (kind === 2) { const o = P.wrR.clone().add(V(.045, 0, -.07)); T.makeBasis(V(0, 0, 1), V(-.98, .17, 0), V(.17, .98, 0).negate()).setPosition(o.x + .03, .78, o.z + .02); } else if (q.p[1] > -1) { const h = P.headF; T.setPosition(put(P.neck, [0, 0, 0]).add(V(0, .165 + (q.p[1] - .045), 0)).addScaledVector(h, q.p[2] - .02)); T.lookAt(V(), h.clone(), UP); T.setPosition(P.crown.clone().addScaledVector(UP, -.115).addScaledVector(h, q.p[2] > .3 ? .40 : .165)); }
  return [rig.solve(P), T];
}
export const chairPose = (o = {}) => figure({ ...IDLE[CHAIR](0), ...o });
export const ROWS = { idle: p => p * LOOP, turn: (p, j) => 10 * LOOP + (p * 3 + j) * STEPS, joy: j => 10 * LOOP + 30 * STEPS + j * BEAT, all: 10 * LOOP + 30 * STEPS + 3 * BEAT };
// All of it as one picture, a row for each moment, three points for each bone. It is worked out in small pieces while the game loads
export function crowdRows() {
  const D = new Float32Array(TEX * ROWS.all * 4), row = (r, q) => { const [M, T] = figure(q); let o = r * TEX * 4; for (const m of [...M, T]) { const e = m.elements; for (let c = 0; c < 3; c++) { D[o++] = e[c]; D[o++] = e[4 + c]; D[o++] = e[8 + c]; D[o++] = e[12 + c]; } } }, jobs = [];
  for (let p = 0; p < 10; p++) { for (let i = 0; i < LOOP; i++) jobs.push([ROWS.idle(p) + i, () => IDLE[p](i / LOOP)]); if (SITS.includes(p) || p === 6) continue; for (let j = 0; j < 3; j++) for (let i = 0; i < STEPS; i++) jobs.push([ROWS.turn(p, j) + i, () => mix({ ...IDLE[p](0), p: [0, -2, 0, 0, 0, 0] }, { ...JOY[j](0), p: [0, -2, 0, 0, 0, 0] }, smooth(0, 1, i / (STEPS - 1)))]); }
  for (let j = 0; j < 3; j++) for (let i = 0; i < BEAT; i++) jobs.push([ROWS.joy(j) + i, () => JOY[j](i / BEAT)]);
  let k = 0; return { D, more(ms) { const t = performance.now(); while (k < jobs.length && performance.now() - t < ms) { row(jobs[k][0], jobs[k][1]()); k++; } return k === jobs.length; } };
}
