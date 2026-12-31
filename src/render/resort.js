// An ordinary day at a resort: the patrol's hut, a map, ropes and poles along the run, snow guns, a groomer, and people standing about.
import * as THREE from 'three';
import { K, SIGN } from './build.js';
import { gabled, CEDAR, TRIM, chimney, icicles } from './house.js';
import { POSE } from './crowd.js';
import { GALV, DARK, WOOD, STEELY, TAKEOFFS } from './site.js';
import { clamp, rng } from '../util.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), M4 = () => new THREE.Matrix4(), { pockets, easy, crossed, clap, phone, photo, sit, board } = POSE;

// a solid with the same outline all the way across: outline in (v, y), convex, from u0 to u1
function prism(F, P, u0, u1, col, rm = [.5, .1]) {
  const g = F.g, n = P.length, c = P.reduce((a, q) => [a[0] + q[0] / n, a[1] + q[1] / n], [0, 0]); for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], N = V(0, a[0] - b[0], a[1] - b[1]).normalize(), m = [(a[0] + b[0]) / 2 - c[0], (a[1] + b[1]) / 2 - c[1]]; if (N.y * m[1] - N.z * m[0] < 0) N.negate(); g.quad(F.p(u0, a[1], a[0]), F.p(u1, a[1], a[0]), F.p(u1, b[1], b[0]), F.p(u0, b[1], b[0]), col, rm, N.transformDirection(F.m)); for (const u of [u0, u1]) { const q = F.p(u, c[1], c[0]); g.quad(q, F.p(u, a[1], a[0]), F.p(u, b[1], b[0]), q, col, rm, V(Math.sign(2 * u - u0 - u1), 0, 0).transformDirection(F.m)); } }
}
// icicles under an eave, their own dice for each hut: drawn from the site's, everybody who stands on the hill would move
const ice = (F, A, B, dens, long) => { const p = F.p(...A); F.g.pen(); icicles(F, A, B, rng((Math.round(p.x * 40) * 7919 ^ Math.round(p.z * 40)) >>> 0), dens, long); F.g.pen(); };
// a small cabin with windows all round and a roof that sticks out
export function cabin(S, F, w, d, h) {
  const g = F.g, y = Math.max(...[[-1, -1], [1, 1], [1, -1], [-1, 1]].map(([a, b]) => F.snow(a * w / 2, b * d / 2))) + .12, wall = [.10, .105, .115], rm = [.6, .1]; g.pen(); F.box(0, y - .8, 0, w + .2, 1.6, d + .2, [.34, .33, .31], [.9, 0]); F.box(0, y + .5, 0, w, 1.0, d, wall, rm); F.box(0, y + h - .15, 0, w, .3, d, wall, rm); g.pen(K.glass); F.box(0, y + h / 2 + .35, 0, w - .06, h - 1.2, d - .06, DARK, [.05, 0]); g.pen(); for (const a of [-1, 1]) for (const b of [-1, 1]) F.box(a * (w / 2 - .05), y + h / 2, b * (d / 2 - .05), .1, h, .1, wall, rm);
  // Sliding sash, sill and roof fascia around the operator's booth.
  for (const k of [-1, 1]) {
    F.box(0, y + h / 2 + .35, k * d / 2, .052, h - 1.2, .075, GALV, STEELY);
    F.box(k * w / 2, y + h / 2 + .35, 0, .075, h - 1.2, .052, GALV, STEELY);
    F.box(0, y + .97, k * d / 2, w + .12, .066, .2, GALV, STEELY);
    F.box(k * w / 2, y + .97, 0, .2, .066, d - .2, GALV, STEELY);
  }
  F.box(0, y + h - .15, 0, w + .12, .11, d + .12, [.56, .065, .012], rm);
  F.box(0, y + h + .05, 0, w + .5, .12, d + .5, wall, rm); S.cap(F, 0, y + h + .1, 0, w + .5, d + .5, .26); for (const k of [-1, 1]) { ice(F, [k * (w / 2 + .24), y + h, -d / 2 - .2], [k * (w / 2 + .24), y + h, d / 2 + .2], 1.5, .42); ice(F, [-w / 2 - .2, y + h, k * (d / 2 + .24)], [w / 2 + .2, y + h, k * (d / 2 + .24)], 1.3, .34); } const q = F.p(0, 0, 0); S.heap(q.x, q.z, w * .95, .3);
}
// The front of the hut faces uphill. Put the entrance at the higher end of
// the wall and carry the threshold out to steps cut into that day's snow.
function entrance(S, F, u, y) {
  const g = F.g, rm = [.8, 0], red = [.48, .025, .018];
  g.pen(K.timber);
  F.box(u, y + 1.03, -.03, 1, 2.06, .06, red, rm);
  for (const k of [-1, 1]) F.box(u + k * .55, y + 1.02, -.06, .11, 2.1, .12, TRIM, rm);
  F.box(u, y + 2.1, -.065, 1.24, .12, .13, TRIM, rm);
  g.pen();
  F.box(u, y + 1.49, -.065, .46, .15, .012, TRIM, rm);
  F.box(u, y + 1.49, -.066, .15, .46, .012, TRIM, rm);
  F.box(u - .39, y + .96, -.11, .16, .04, .09, GALV, STEELY);
  const edge = -1.05, foot = edge - .27 * clamp(Math.ceil((y - F.snow(u, edge)) / .19), 1, 8);
  g.pen(K.timber);
  for (let i = 0; i < 6; i++) F.box(u, y - .05, edge + (i + .5) * .175, 1.52, .1, .168, WOOD, rm);
  for (const k of [-1, 1]) {
    const x = u + k * .66, base = Math.min(y - .15, F.snow(x, edge) - .35);
    F.box(x, (base + y) / 2, edge + .08, .13, y - base, .13, CEDAR, rm);
    F.box(x, y - .16, edge / 2, .14, .17, -edge, CEDAR, rm);
  }
  const drop = y - F.snow(u, foot);
  if (drop > .32) {
    S.stairs(F, u, foot, edge, y);
    for (const k of [-.42, .42]) F.bar([u + k, y, edge], [u + k, y + 1, edge], .02);
  } else if (drop > .08) {
    F.box(u, y - .23, edge - .14, 1.26, .21, .31, WOOD, rm);
  }
  g.pen();
}

// Two rescue toboggans stowed nose up. The runners and the retaining strap
// follow the same lean as the hulls, whose tails rest in the snow.
function toboggans(F, u) {
  const red = [.56, .028, .018], rm = [.38, .04], g = F.g;
  g.pen();
  for (const k of [-1, 1]) {
    const x = u + k * .365, y = F.snow(x, -.55) - .10, h = 2.22 + k * .045;
    const profile = [[-.42, y], [-.66, y + .18], [-.36, y + h - .32], [-.29, y + h - .14], [-.16, y + h], [-.04, y + h], [-.19, y + .2]];
    prism(F, profile, x - .32, x + .32, red, rm);
    for (const [a, b] of [[2, 3], [3, 4]]) {
      const p = (dx, i) => F.p(x + dx, profile[i][1], profile[i][0] - .006);
      g.quad(p(-.31, a), p(.31, a), p(.31, b), p(-.31, b), TRIM, rm);
    }
    for (const d of [-.2, .2]) F.box(x + d, y + .98, -.54, .047, 1.42, .035, GALV, STEELY, 0, -.17);
    F.box(x, y + 1.2, -.523, .67, .065, .055, DARK, [.85, 0]);
    F.box(x, y + 1.2, -.555, .09, .085, .02, GALV, STEELY);
    for (const d of [-.32, .32]) F.bar([x + d, y + 1.2, -.52], [x + d, y + 1.2, 0], .023, DARK);
  }
}

export function patrol(S, frame) {
  const w = 6.4, d = 4.4, q = frame.p(0, 0, -d / 2), F = S.at(q.x, q.z, frame.yaw, q.y), g = F.g;
  const corners = [-w / 2, w / 2].flatMap(x => [F.snow(x, 0), F.snow(x, d)]);
  const side = corners[0] > corners[2] ? -1 : 1, door = 1.62 * side;
  const y = Math.max(F.snow(door, -1.05) + .18, F.snow(door, 0) + .32), lo = Math.min(...corners, y) - .55;
  const eave = y + 2.64, ridge = y + 4.22, win = [[2.2, y + 1, 1.5, .94, 3, 2]];
  gabled(S, F, { w, l: d, y0: lo, base: y - lo + .5, eave, ridge, col: CEDAR, ice: 0, snow: .52,
    front: [[w / 2 - side * .91, y + 1.05, 1.63, .94, 3, 2]], win: [win, win], back: win });
  { const e = w / 2 + .55, ye = eave - .55 * (ridge - eave) / (w / 2) - .06; for (const k of [-1, 1]) ice(F, [k * (e + .12), ye, -.35], [k * (e + .12), ye, d + .35], 1.5, .6); }
  chimney(S, F, -side * 1.66, 2.8, .6, .55, eave, ridge + .58);
  entrance(S, F, door, y);
  toboggans(F, -side * 2.48);
  g.pen(K.timber);
  F.box(0, y + 2.9, -.065, 2.35, .78, .13, TRIM, [.75, 0]);
  F.sign([-1.13, y + 2.55, -.14], [1.13, y + 2.55, -.14], [1.13, y + 3.25, -.14], [-1.13, y + 3.25, -.14], SIGN.patrol, .65);
  // Ski rack beside the entrance, tips curving away from the crossbar.
  const rack = i => side * (3.34 + i), from = F.snow(rack(0), -.55) + 1, to = F.snow(rack(1.89), -.55) + 1;
  for (const [x, top] of [[rack(0), from], [rack(1.89), to]]) F.box(x, top - .56, -.55, .1, 1.34, .1, CEDAR);
  F.bar([rack(0), from, -.55], [rack(1.89), to, -.55], .05, WOOD, [.8, 0]);
  g.pen();
  for (let i = 0; i < 8; i++) {
    const x = rack(.24 + Math.floor(i / 2) * .4 + i % 2 * .12), base = F.snow(x, -.78), h = 1.69 + (i >> 1) * .069;
    const col = [DARK, [.45, .04, .025], [.035, .105, .2], TRIM][i >> 1];
    F.box(x, base + (h - .2) / 2, -.67, .098, h, .025, col, [.42, .04], 0, -.145);
    F.box(x, base + h - .1, -.57, .097, .22, .024, col, [.42, .04], 0, .28);
    for (const a of [.48, .8]) F.box(x, base + a, -.85 + a * .145, .085, .138, .11, DARK, [.5, .15]);
  }
  S.heap(frame.x, frame.z, 4.3, .42);
  for (const [u, v, a, pose] of [[-.25, -1.6, .4, crossed], [3, -1.6, -.5, easy]]) {
    const p = F.p(side * u, 0, v); S.stand(p.x, p.z, F.yaw + a + Math.PI, pose, .1);
  }
}
// a panorama map on two posts under a little roof
export function trailMap(S, F) { const g = F.g, y = Math.max(F.snow(-1.35, 0), F.snow(1.35, 0)); g.pen(K.timber); for (const u of [-1.35, 1.35]) { const a = F.snow(u, 0) - .3; F.box(u, (a + y + 3) / 2, 0, .14, y + 3 - a, .14, WOOD, [.85, 0]); const q = F.p(u, 0, 0); S.heap(q.x, q.z, .5, .16); } F.box(0, y + 3.04, 0, 3.3, .08, .8, WOOD, [.85, 0]); F.box(0, y + 1.95, .03, 2.62, 1.74, .05, WOOD, [.85, 0]); S.cap(F, 0, y + 3.07, 0, 3.3, .8, .22); g.pen(); F.sign([-1.23, y + 1.13, -.01], [1.23, y + 1.13, -.01], [1.23, y + 2.77, -.01], [-1.23, y + 2.77, -.01], SIGN.map, .5); for (const u of [-.8, .5]) { const q = F.p(u, 0, -1.7); S.stand(q.x, q.z, F.yaw + u * .2, u < 0 ? easy : pockets, .1); } }
// cloth between two poles, the same on both sides; it lies down when somebody rides into it
export function banner(S, F, cell, w) { const g = F.g, b = (x, z) => S.T.height(x, z), a = w / 2, h = w / 3.2 * .9, y = Math.max(F.snow(-a, 0), F.snow(a, 0)) + .55; for (const k of [-1, 1]) { const s = F.snow(k * a, 0); g.pen(K.pole, b); g.tube([F.p(k * a, s - .3, 0), F.p(k * a, y + h + .1, 0)], .025, [.45, .33, .18], [.7, 0], 6); } g.pen(K.print, b); for (const e of [-1, 1]) F.sign([e * a, y, e * .01], [-e * a, y, e * .01], [-e * a, y + h, e * .01], [e * a, y + h, e * .01], cell, .85); g.pen(); }
// a pole at the edge of the run: orange above on the right as you go down
export function pole(S, x, z, right) { const T = S.T, y = T.height(x, z), g = S.geo(x, z); g.pen(K.pole, (a, b) => T.height(a, b)); g.tube([V(x, y - .3, z), V(x, y + 1.45, z)], .016, [.10, .10, .11], [.45, 0], 6); g.tube([V(x, y + 1.45, z), V(x, y + 1.95, z)], .021, right ? [.85, .19, .01] : [.10, .10, .11], [.45, 0], 7); g.pen(); }
// a snow groomer: tracks, cab, blade in front and the tiller behind
export function groomer(S, F) {
  const g = F.g, y = (F.snow(-1.4, 1.8) + F.snow(1.4, 1.8) + F.snow(-1.4, -1.8) + F.snow(1.4, -1.8)) / 4, tilt = Math.atan2(F.snow(0, 1.8) - F.snow(0, -1.8), 3.6); F.m.multiply(M4().makeTranslation(0, y, 0).multiply(M4().makeRotationX(tilt))); const red = [.42, .028, .022], blk = [.028, .03, .033], rub = [.05, .05, .052], hull = [.28, .05]; g.pen();
  for (const k of [-1, 1]) { const T0 = [[-2.15, .10], [1.95, .10], [2.5, .42], [2.55, .72], [2.3, .92], [-2.2, .92], [-2.6, .70], [-2.55, .36]], a = k * 1.05, b = k * 2.02; prism(F, T0, a, b, rub, [.9, 0]); for (let i = 0; i < 26; i++) { const v = -2.15 + i * .172; F.box((a + b) / 2, .955, v, 1.02, .07, .05, GALV, STEELY); F.box((a + b) / 2, .075, v * .93, 1.02, .07, .05, GALV, STEELY); } for (const [v, h] of [[2.55, .62], [2.5, .40], [2.45, .84], [-2.62, .55], [-2.42, .24], [-2.45, .82]]) F.box((a + b) / 2, h, v, 1.02, .06, .08, GALV, STEELY); for (let i = 0; i < 5; i++) { const c = o => F.p(b + k * o, .50, -1.65 + i * .82); g.tube([c(-.05), c(.015)], .36, blk, [.7, .1], 18); g.tube([c(.01), c(.03)], .19, [.17, .17, .175], [.55, .4], 16); g.tube([c(.02), c(.05)], .06, GALV, [.45, .6], 10); } }
  prism(F, [[-2.5, .55], [2.2, .55], [2.35, .95], [2.2, 1.28], [-2.5, 1.28]], -1.05, 1.05, blk, [.6, .1]); prism(F, [[-2.55, 1.28], [-.55, 1.28], [-.55, 2.05], [-.8, 2.22], [-2.45, 2.12], [-2.6, 1.9]], -1.55, 1.55, red, hull); for (let i = 0; i < 7; i++) F.box(0, 1.98 - i * .085, -2.6, 2.2, .035, .04, blk, [.6, .1]); for (const k of [-1, 1]) F.sign([k * 1.562, 1.46, -1.55 - k * .78], [k * 1.562, 1.46, -1.55 + k * .78], [k * 1.562, 1.70, -1.55 + k * .78], [k * 1.562, 1.70, -1.55 - k * .78], SIGN.black, .4);
  prism(F, [[-.5, 1.28], [1.75, 1.28], [1.95, 1.62], [1.8, 1.78], [-.5, 1.78]], -1.2, 1.2, red, hull); g.pen(K.glass); prism(F, [[-.42, 1.75], [1.82, 1.75], [1.22, 2.82], [-.36, 2.82]], -1.14, 1.14, DARK, [.05, 0]); g.pen(); prism(F, [[-.55, 2.80], [1.35, 2.80], [1.25, 2.98], [-.5, 2.98]], -1.2, 1.2, red, hull);
  for (const k of [-1, 1]) { F.bar([k * 1.15, 1.75, 1.83], [k * 1.15, 2.84, 1.22], .045, blk, [.5, .1]); F.bar([k * 1.15, 1.75, .55], [k * 1.15, 2.84, .55], .04, blk, [.5, .1]); F.bar([k * 1.15, 1.75, -.44], [k * 1.15, 2.84, -.38], .045, blk, [.5, .1]); for (const v of [1.38, -.55]) F.box(k * .8, 3.06, v, .22, .13, .10, [.75, .75, .72], [.2, .2]); F.bar([k * 1.2, 2.5, 1.45], [k * 1.75, 2.45, 1.75], .02, blk); F.box(k * 1.78, 2.35, 1.75, .20, .36, .06, blk, [.4, .2]); }
  g.tube([F.p(0, 2.98, .2), F.p(0, 3.16, .2)], .075, [.80, .32, .01], [.2, 0], 10); S.cap(F, 0, 2.97, .4, 2.3, 1.75, .13); S.cap(F, 0, 2.12, -1.6, 2.9, 1.5, .12); g.pen(K.frame); const bl = [[3.05, .06], [2.93, .30], [2.92, .62], [3.02, .92], [3.16, 1.12]]; for (let i = 0; i < 4; i++) { const a = bl[i], b = bl[i + 1]; g.quad(F.p(-2.3, a[1], a[0]), F.p(2.3, a[1], a[0]), F.p(2.3, b[1], b[0]), F.p(-2.3, b[1], b[0]), blk, [.45, .3]); for (const k of [-1, 1]) g.quad(F.p(k * 2.3, a[1], a[0]), F.p(k * 2.85, a[1], a[0] + .42), F.p(k * 2.85, b[1] * .96, b[0] + .42), F.p(k * 2.3, b[1], b[0]), blk, [.45, .3]); }
  for (const k of [-1, 1]) { F.bar([k * .75, .7, 2.2], [k * .9, .55, 2.95], .07, blk); F.bar([k * .4, 1.1, 2.2], [k * .5, .95, 3.0], .045, GALV); F.bar([k * .7, .8, -2.5], [k * .7, .55, -3.2], .06, blk); } F.box(0, .42, -3.35, 4.3, .34, .62, blk, [.5, .2]); g.pen(); g.quad(F.p(-2.2, .34, -3.6), F.p(2.2, .34, -3.6), F.p(2.25, .03, -4.25), F.p(-2.25, .03, -4.25), rub, [.85, 0]);
}

// the run's middle line: which way it heads at z, and the point u metres to the right of it
const line = T => { const X = z => T.pathX[clamp(Math.floor(z + 1024), 0, 2047)], dir = z => Math.atan2(X(z - 9) - X(z + 9), 18); return { X, dir, at: (z, u) => { const a = dir(z); return [X(z) + u * Math.cos(a), z + u * Math.sin(a)]; } }; };
export function poles(S, spec) { const { at } = line(S.T), W = (spec.groom?.width || 40) / 2; for (let z = Math.min(1004, spec.spawn?.z ?? 990) - 12; z > -985; z -= 25) for (const k of [-1, 1]) { const [x, w] = at(z, k * (W + 1.4)); if (S.clear(x, w, .5)) pole(S, x, w, k > 0); } }

export function resort(S, spec) {
  const T = S.T, r = S.r, pick = a => a[r() * a.length | 0], { X, dir, at } = line(T), W = (spec.groom?.width || 40) / 2, side = Math.sign(spec.lift.x) || 1, z0 = Math.min(1004, spec.spawn?.z ?? 990), free = (x, z, a, w, l) => [[0, 0], [w, l], [-w, l], [w, -l], [-w, -l]].every(([u, v]) => S.clear(x + u * Math.cos(a) + v * Math.sin(a), z + u * Math.sin(a) - v * Math.cos(a), .9));
  // the top: the patrol's hut, a map, people strapping in
  for (const [u, dz] of [[13, -8], [16, -8], [13, -18], [19, -14], [13, -28], [11, 2]]) { const [x, z] = at(z0 + dz, side * (W * .55 + u)), a = dir(z0) + side * .9; if (!free(x, z, a, 3.4, 2.6)) continue; patrol(S, S.at(x, z, a)); break; }
  { const [mx, mz] = at(z0 - 3, -side * 11); if (S.clear(mx, mz, 1.4)) trailMap(S, S.at(mx, mz, dir(z0) - side * .55)); for (let i = 0; i < 13; i++) { const k = i % 3 ? side : -side, [a, b] = at(z0 - 9 + r() * 12, k * (6.5 + r() * 11)); S.stand(a, b, dir(z0) - k * (.2 + r() * .9), pick([sit, sit, board, pockets, easy, crossed]), .35); } }
  // somebody is always watching the jumps, and somebody films
  const lane = o => (o.x - X(o.z)) / Math.cos(dir(o.z)), free4 = (o, u) => !T.features.some(q => q !== o && (q.rails.length || q.d.lip) && Math.abs(q.z - o.z) < 110 && Math.abs(lane(q) - u) < 5); // nobody sits where somebody else comes down
  for (const o of T.features) { if (!(TAKEOFFS.has(o.f.t) || o.f.t === 'quarter') || !o.d.lip) continue; const l = o.d.lip(o.p), w = (o.d.geo?.(o.p).W2 || (o.p.w || 6) / 2) + (o.f.t === 'hip' ? 8 : 3.2), out = o.f.x > X(o.z) ? 1 : -1, k = [out, -out].find(k => free4(o, lane(o) + k * (w + 1.5))) || 0; if (!k) continue; const n = 2 + (r() * 4 | 0), [cx, cz] = o.world(0, l.v); for (let i = 0; i < n; i++) { const [x, z] = o.world(k * (w + r() * 3), l.v + 1 + r() * 7); S.stand(x, z, Math.atan2(cx - x, -(cz - z)), i ? pick([sit, sit, easy, pockets, clap, phone]) : pick([phone, photo]), .3 + .6 * r()); } { const [x, z] = o.world(-k * ((o.p.w || 6) / 2 + 2.6), l.v * .4); if (S.clear(x, z, .4)) S.feather(x, z, r() < .5 ? SIGN.vwhite : SIGN.vblack, 3.5); }
    const gone = (x, z) => S.clear(x, z, 1) && Math.abs(x - X(z)) > 6 && T.features.every(q => { if (q === o) return true; const L = q.p.len || 8, [a, b] = q.world(0, L / 2); return Math.hypot(a - x, b - z) > L / 2 + (q.p.w || 2) / 2 + 3; }); // out of the way of everything else that can be ridden
    { const p = o.world(-k * ((o.p.w || 6) / 2 + 3.3), l.v * .4 - 3.2); if (gone(...p)) S.tools(...p, 3, o.f.r || 0); const B = [.5, 3.1, 5.7].map(v => o.world(k * (w - 1.1), l.v + v)); if (B.every(q => gone(...q))) S.boards(B, .8); } }
  // snow guns beside the run, the groomer where it was left this morning, ropes and nets at the edges
  let q = 0; for (let z = z0 - 95; z > -900; z -= 185) { const k = q++ & 1 ? side : -side; for (let d = 0; d < 60; d += 7) { const [x, w] = at(z - d, k * (W + 6)), a = dir(z) - k * 1.2; if (!S.clear(x, w, 1.6)) continue; S.gun(x, w, V(Math.sin(a), .5, -Math.cos(a)).normalize(), S.geo(x, w), S.heaps, 0); break; } }
  for (const [z, k] of [[z0 - 62, -side], [-300, side]]) for (let i = 0; i < 24; i++) { const z1 = z - (i >> 1) * 8, [x, w] = at(z1, k * (W + (i & 1 ? 3 : 7))), a = dir(z1) + k * .22; if (!free(x, w, a, 2.8, 4)) continue; groomer(S, S.at(x, w, a)); break; }
  for (const [z, len] of [[z0 - 20, 26], [200, 40], [-420, 40]]) for (const k of [-1, 1]) { const pts = [0, .33, .66, 1].map(t => at(z - len * t, k * (W + 2.6))); if (pts.every(([x, w]) => S.clear(x, w, .3))) k === side ? S.rope(pts) : S.net(pts, 1.6); }
  // the bottom: slow down, and cloth in front of the way to the lift
  const zb = -925; for (const k of [-1, 1]) { const [x, w] = at(zb, k * W * .45); if (S.clear(x, w, .5)) banner(S, S.at(x, w, dir(zb)), SIGN.slow, 3.2); } S.boards([at(zb - 34, -W), at(zb - 38, -W * .3)]); S.boards([at(zb - 38, W * .3), at(zb - 34, W)]); for (let i = 0; i < 22; i++) { const [x, w] = at(zb - 40 - r() * 14, (r() - .5) * W * 2.6); S.stand(x, w, r() * 6.28, pick([easy, pockets, board, phone, crossed, sit]), .2); }
}
