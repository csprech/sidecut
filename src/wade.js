// Riding into water. A board that is fast enough planes over the top of it like a water ski: the water it pushes down holds it up. When it gets too slow it sinks, the legs go in after it, and the water stops them within a few metres.
// Lift and drag of a planing plate: D. Savitsky, Hydrodynamic Design of Planing Hulls (1964). Works on numbers alone, so tests and the stand-in rider of safeSpot() can use it.
import { clamp, lerp, smooth, damp, DEG } from './util.js';
const G = 9.81, RHO = 1000, M = 76, WIDE = .26, LONG = 1.5;

// share of the push of the water that a plate gets as lift. tau: how far the front points up, degrees. lam: how much of its length is in the water, in widths. cv2: speed squared over g times the width. dry: how much of that length has no water on top yet, for only that part floats
export const lift = (tau, lam, cv2, dry = lam) => tau <= 0 || lam <= 0 ? 0 : Math.pow(tau, 1.1) * (.0120 * Math.sqrt(lam) + .0055 * Math.pow(dry, 2.5) / cv2);
// The water falls in over the edges from both sides. What the board has left behind by then was dry, in widths
export const dry = (V, s, lam) => Math.min(lam, V * .5 / Math.sqrt(2 * G * Math.max(.01, s * .7)));
// litres of a rider under water, standing in it up to d metres above the sole: boots and board, legs, trunk with a jacket full of air, head
export const litres = d => d <= 0 ? 0 : 6 * clamp(d / .1) + 30 * Math.min(d, .85) + 92 * clamp(d - .85, 0, .6) + 26 * clamp(d - 1.45, 0, .25);

// The same mountain for those who stand on the floor instead of on top of the water
export function under(T) {
  if (T.frozen || T.water === null || T.water === undefined) return T; if (T.below && T.below.of === T.spec) return T.below; const U = Object.create(T); U.of = T.spec; U.sink = 1e9;
  U.height = (x, z) => { const h = T.height(x, z); return h === T.water ? Math.max(T.bed(x, z), h - U.sink) : h; }; return T.below = U;
}
export const wet = (T, x, z) => T.frozen || T.water === null || T.water === undefined ? 0 : T.deep(x, z, T.bed(x, z));

// One step of a rider in water. Returns false on dry land. S.wet: t: seconds in the water, s: how deep the tail of the board is, w: how fast it goes down, tau: how far the front points up, up: share of the weight the water carries
export function wade(S, I, dt) {
  const T = S.ter, L = T.water, D = S.sf.water; let W = S.wet; if (!(D > .02)) { if (W) ashore(S, W); return !!W && S.mode === 'bail'; }
  const { v, f, r, p, n } = S, V = Math.hypot(v.x, v.z), sim = S.assist.lvl < .5;
  if (!W) { const down = Math.max(0, -v.y, S.landT < .03 ? S.landImpact * 9 * .7 : 0); W = S.wet = { t: 0, s: .03, w: Math.min(down, 9), tau: 9, up: 0, rest: 0, done: false, off: 0, drag: 0 }; S.popT = 0; S.emit('splash', { v: Math.hypot(down, V * .45), way: V }); }
  W.t += dt; const along = V > .3 ? (v.x * f.x + v.z * f.z) / V : S.sw, vl = v.x * r.x + v.z * r.z, slip = Math.atan2(vl, Math.abs(v.x * f.x + v.z * f.z)); if (Math.abs(along) > .35) S.sw = along > 0 ? 1 : -1;
  // The rider keeps the front up as far as it takes to stay on top, and a little further back or forward on the stick. Legs and back are good for some seventeen degrees
  const cv2 = Math.max(.05, V * V / (G * WIDE)), q = .5 * RHO * V * V * WIDE * WIDE, hold = Math.pow(M * G / Math.max(1, q * lift(1, 3.2, cv2)), 1 / 1.1); W.tau = damp(W.tau, clamp(hold - I.ly * 7, .4, 17), 7, dt);
  const tan = Math.tan(W.tau * DEG), sin = Math.sin(W.tau * DEG), lam = clamp(W.s / (WIDE * sin), 0, LONG / WIDE), a2 = along * along, up = q * lift(W.tau, lam, cv2, dry(V, W.s, lam)) * lerp(.4, 1, a2), legs = Math.max(0, W.s - .75 * sin * (1 - .5 * smooth(4, 2, V)) - .04);
  // down: weight against lift, against the water the flat board has to push aside, and against what floats. That water moves along with the board, so it feels nearly twice as heavy
  const buoy = litres(legs) * G, push = 234 * W.w * Math.abs(W.w), held = up + buoy + push; W.w += (M * G - held) / (M + 60 * clamp(lam / 4)) * dt; W.s += W.w * dt; if (W.s < 0) { W.s = 0; W.w = Math.max(0, W.w); } let foot = 0; if (W.s >= D) { foot = Math.max(0, M * G - up - buoy); W.s = D; W.w = Math.min(0, W.w); }
  // along: the lift leans back by the angle of the board, the base rubs, and from the shins on everything is in the way
  const body = .15 * Math.min(legs, .85) + .30 * Math.max(0, legs - .85), drag = up * tan + .5 * RHO * V * V * (.004 * lam * WIDE * WIDE + 1.1 * body + .09 * (1 - a2) * Math.min(W.s, .2)) + .4 * foot; W.drag = Math.min(drag / M, V / dt); if (V > .01) { v.x -= v.x / V * W.drag * dt; v.z -= v.z / V * W.drag * dt; }
  S.edgeV += ((I.lx * S.sw * .22 * smooth(1, 4, V) - S.edge) * 155 - S.edgeV * 21.5) * dt; S.edge = clamp(S.edge + S.edgeV * dt, -1.15, 1.15); const side = clamp(up / M * Math.tan(S.edge) * 1.3 - vl * 1.4, -7, 7); v.x += r.x * side * dt; v.z += r.z * side * dt; v.y = -W.w;
  S.yawRate = damp(S.yawRate, (-slip * 2.2 - I.lx * .5 * smooth(1, 4, V)) * S.sw, 5, dt); n.set(0, 1, 0); f.applyAxisAngle(n, S.yawRate * dt); S.turned += S.yawRate * dt; f.y = 0; S.press = damp(S.press, 0, 6, dt); S.sup = damp(S.sup, 0, 6, dt); S.over = 0; S.co.multiplyScalar(Math.exp(-7 * dt)); S.sway(dt); S.lfv += clamp(W.drag, 0, 12) * .28 * S.sw * dt;
  S.pit = damp(S.pit, W.tau * DEG * S.sw * smooth(1.2, 3.5, V), 14, dt); S.pitV = 0; S.basis(); p.x += v.x * dt; p.z += v.z * dt; p.y = L - W.s + .75 * sin * smooth(1.2, 3.5, V);
  W.up = held / (M * G); S.gl = clamp((held + foot) / (M * G), 0, 4); S.hit = S.gl * G * dt; S.sink = 0; S.skid = 0; S.slip = vl; S.carveG = 0; S.thru = S.chat = 0; S.latG = damp(S.latG, side / G, 14, dt); S.sideA = damp(S.sideA, side, 26, dt); S.lean = damp(S.lean, 0, 8, dt); S.kappa = 0; S.push = false; S.com(); if (V > 1.2) { const k = 1 - Math.exp(-6 * dt); S.camF.x += (v.x / V - S.camF.x) * k; S.camF.z += (v.z / V - S.camF.z) * k; S.camF.normalize(); }
  // the front goes under, or an edge of a board that lies across: the water takes hold of it
  W.off = Math.max(0, W.off + dt * (V > 4.5 && (W.tau < 1.5 || Math.abs(slip) > 1.0 && W.t > .12) ? 1 : -2)); if (W.off > (sim ? .10 : .22)) { S.bail(W.tau < 1.5 ? 'Went over the nose' : 'Caught an edge'); return true; }
  W.rest = V < 1 || W.t > 4 && V < 1.8 ? W.rest + dt : 0; if (W.rest > .3 && !W.done) { W.done = true; S.emit('wet', { deep: D }); } return true;
}
// out on the other side: up on the snow, or against the bank if the board was already too deep
function ashore(S, W) { const V = S.v.length(); S.wet = null; S.soaked = S.t; S.v.y = 0; if (W.s > .22 && V > 4.5) { S.bail('Hit the bank'); return; } S.v.multiplyScalar(1 - Math.min(.5, W.s * 1.6)); if (W.t > .25) S.emit('skim', { t: W.t }); }

// Arms, legs, trunk and board of a falling rider in water. A jacket full of air holds the chest up. X, V, W: places, speeds and turning of the parts. Returns how hard the water was hit in this step
const FLOAT = [1.10, 1.42, 1.02, 1.12, 1.06, 1.12, 1.06, 1.05, .99, 1.05, .99, 1.12], SIZE = [.15, .16, .12, .06, .06, .06, .06, .09, .07, .09, .07, .04], DRAG = [2.2, 2.0, 2.6, 5, 5, 5, 5, 3.4, 4.6, 3.4, 4.6, 7];
export function float(T, X, V, W, nb, h, Q) {
  if (T.frozen || T.water === null || T.water === undefined || X[1] > T.water + 2.5) return 0; const L = T.water; if (!(T.deep(X[0], X[2], T.bed(X[0], X[2])) > 0)) return 0; let hard = 0;
  for (let i = 0; i < nb; i++) { const k = i * 3, in1 = clamp((L - X[k + 1]) / (2 * SIZE[i]) + .5); if (in1 <= 0) continue; const s = Math.hypot(V[k], V[k + 1], V[k + 2]), d = 1 / (1 + (DRAG[i] * s + .9) * in1 * h), a = 1 / (1 + (1.6 * Math.hypot(W[k], W[k + 1], W[k + 2]) + 1.5) * in1 * h); if (in1 < .9 && V[k + 1] < -1.5) hard = Math.max(hard, -V[k + 1]); V[k + 1] += G * FLOAT[i] * in1 * h; V[k] *= d; V[k + 1] *= d; V[k + 2] *= d; W[k] *= a; W[k + 1] *= a; W[k + 2] *= a;
    if (i < 2) { /* nobody lies in the water on his face: he turns on his back, chest and head up */ const q = i * 4, x = Q[q], y = Q[q + 1], z = Q[q + 2], w = Q[q + 3], fx = 2 * (x * z + w * y), fy = 2 * (y * z - w * x), fz = 1 - 2 * (x * x + y * y), ux = 2 * (x * y - w * z), uy = 1 - 2 * (x * x + z * z), uz = 2 * (y * z + w * x), t = (i ? 26 : 13) * in1 * h; W[k] += (-fz - uz * .8) * t; W[k + 2] += (fx + ux * .8) * t; if (fy < -.5) W[k + 1] += .6 * t; } } return hard;
}

// Somebody on foot: water slows the legs, and nobody goes in deeper than the belt. Returns the ground they stand on
export function onFoot(W, T, dt) {
  if (T.frozen || T.water === null || T.water === undefined) return T; const d = W.deep = wet(T, W.p.x, W.p.z); if (d > 1.0 && W.dry) { W.p.x = W.dry[0]; W.p.z = W.dry[1]; W.v.multiplyScalar(0); } else if (d < .95) { (W.dry ||= [0, 0])[0] = W.p.x; W.dry[1] = W.p.z; } if (d > 0) W.v.multiplyScalar(Math.exp(-22 * d * dt)); return under(T);
}
// A snowmobile runs over water for as long as it is fast. Below about 45 km/h the track goes under, the engine drowns and the rider is off
export function drown(S, T, dt) {
  if (T.frozen || T.water === null || T.water === undefined) return T; const d = wet(T, S.p.x, S.p.z); if (d <= 0) { S.under = 0; return S.under0 ? under(T) : T; } const v = S.v.length(), s = S.under = clamp((S.under || 0) + (v > 12.5 ? -.6 : lerp(1.5, .2, clamp(v / 12.5))) * dt, 0, 1.6), U = under(T); U.sink = s; S.v.multiplyScalar(Math.exp(-(.10 + .0035 * v + 2.6 * s) * dt)); if (s > .55 && d > .5) S.crash = 'The snowmobile drowned'; return U;
}
