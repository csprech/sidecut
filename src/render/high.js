// Landmarks of the high places: the yellow hotel of Portillo, the refuges under Toubkal and the iron pyramid on its summit, a stone shelter with prayer flags under Tharpu Chuli.
// Footprints and places from OpenStreetMap, shapes after photographs. No signs and no emblems: the sun on the tower of the hotel is left out. The shelter is made up, huts like it stand on many ways in the Annapurna range.
import * as THREE from 'three';
import { K } from './build.js';
import { face, wall, gabled, chimney, icicles } from './house.js';
import { noise } from '../util.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), WHITE = [.9, .9, .9], ROOF = [.27, .285, .31], TIMBER = [.17, .080, .040], BASE = [.20, .185, .17];

// a house on its footprint: corners in metres of the place, one after the other round the house. Windows every `step` metres on the floors named by the heights of their sills; strip: boards under the roof; snow: what lies on it; bare: a roof of sheet metal the wind keeps clear
function block(S, P, y0, h, col, { k = K.plain, base = 0, step = 4.2, floors = [], win = [1.5, 1.25], strip = 0, snow = .55, lit = .5, roof = true, only = null, bare = false } = {}) {
  const [X, Z] = P[0], F = S.at(X, Z, 0, y0), q = P.map(([x, z]) => [x - X, Z - z]); let A = 0; q.forEach(([u, v], i) => { const [a, b] = q[(i + 1) % q.length]; A += u * b - a * v; }); if (A < 0) q.reverse();
  q.forEach((a, i) => { const b = q[(i + 1) % q.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor((L - 1.2) / step), W = only && !only(L) ? [] : Array.from({ length: Math.max(0, n) }, (_, j) => L / 2 + (j - (n - 1) / 2) * step);
    wall(F, a, b, -7, base, K.stone, BASE); wall(F, a, b, base, h - strip, k, col, W.flatMap(s => floors.map(y => [s, y, ...win, 2, 1])), { cap: false, lit, proud: .04 }); if (strip) wall(F, a, b, h - strip, h, K.batten, TIMBER); if (roof) wall(F, a, b, h, h + snow, bare ? K.plain : K.snow, bare ? ROOF : WHITE); });
  if (roof) face(F, q.map(([u, v]) => [u, h + snow, v]), bare ? K.plain : K.snow, bare ? ROOF : WHITE, [bare ? .6 : .9, 0]); return { F, q };
}

// ---------------------------------------------------------------- Portillo: six floors of yellow in a long bend beside the lake, a strip of timber under the roof, a blue tower at one end
function portillo(S) {
  const O = [[-1599.6, -612.8], [-1611, -621.8], [-1622.5, -631], [-1633.5, -639.8], [-1644.1, -648.3], [-1653.2, -658.8], [-1658.6, -673.7], [-1660, -690], [-1658.8, -706.5]], I = [[-1587.8, -627.6], [-1598.6, -636.4], [-1609.5, -645.3], [-1620.5, -654.2], [-1629.6, -662.6], [-1636.4, -671.4], [-1640.2, -681.5], [-1641, -693], [-1639.6, -706.6]], y0 = 2874.5, h = 20.2, yellow = [.70, .44, .022], blue = [.022, .155, .34], F = S.at(-1614, -639, 0, y0), at = ([x, z], y) => [x + 1614, y, -639 - z];
  const floors = [3.9, 6.9, 9.9, 12.9, 15.7]; for (const [L, s] of [[O, 1], [I, -1]]) for (let i = 0; i < L.length - 1; i++) { const p = s > 0 ? L[i + 1] : L[i], q = s > 0 ? L[i] : L[i + 1], a = at(p, 0), b = at(q, 0), A = [a[0], a[2]], B = [b[0], b[2]], l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.round(l / 3.7), W = Array.from({ length: n }, (_, j) => (j + .5) * l / n); wall(F, A, B, -9, 3, K.stone, BASE); wall(F, A, B, 3, 18, K.plain, yellow, W.flatMap(v => floors.map(y => [v, y, 1.45, 1.15, 2, 1])), { cap: false, lit: .5, proud: .05 }); wall(F, A, B, 18, h, K.batten, TIMBER); wall(F, A, B, h, h + .6, K.plain, ROOF); }
  for (let i = 0; i < O.length - 1; i++) face(F, [at(I[i], h + .6), at(O[i], h + .6), at(O[i + 1], h + .6), at(I[i + 1], h + .6)].reverse(), K.plain, ROOF, [.6, 0]); { const a = at(O[0], 0), b = at(I[0], 0), A = [a[0], a[2]], B = [b[0], b[2]]; wall(F, A, B, -9, 3, K.stone, BASE); wall(F, A, B, 3, 18, K.plain, yellow, floors.map(y => [9, y, 1.4, 1.15, 2, 1]), { cap: false, lit: .5, proud: .05 }); wall(F, A, B, 18, h, K.batten, TIMBER); wall(F, A, B, h, h + .6, K.plain, ROOF); }
  block(S, [[-1659.6, -704.4], [-1660.6, -718.2], [-1638.4, -719.2], [-1637.6, -705.4]], y0, 25.5, blue, { base: 3, floors: [4, 7, 10], step: 6, win: [1.3, 1.2], only: L => L > 18, bare: true }); // the tower with the lifts and the stairs
  block(S, [[-1598.6, -650.4], [-1605.1, -641.9], [-1631.6, -663], [-1622.8, -676.2]], y0, 5.6, TIMBER, { k: K.board, base: 1.6, floors: [2.3], step: 3, win: [2.1, 1.6] }); // the hall in front of it
  // the houses round about: roofs under snow, most of them of wood
  const wood = [.215, .115, .06], pale = [.52, .47, .38], H = [[[-1513.8, -817.6], [-1503.7, -804.6], [-1551.4, -781.6], [-1558, -797.5], 9, yellow], [[-1621.5, -783.1], [-1628.3, -772.2], [-1709.4, -814.9], [-1698.1, -827.8], 8, yellow], [[-1667.5, -719.9], [-1667.9, -770], [-1652, -770.1], [-1651.6, -720], 6, pale], [[-1329, -744.3], [-1322.5, -752.9], [-1315.4, -747.5], [-1321.9, -738.9], 5, wood], [[-1581.5, -890.9], [-1588.9, -897.6], [-1567.4, -921.1], [-1560.1, -914.4], 6, wood], [[-1566.7, -881.9], [-1573.8, -888.5], [-1551.8, -912.3], [-1544.7, -905.8], 6, wood], [[-1549.5, -873.8], [-1557.8, -881.5], [-1534.4, -906.8], [-1526.1, -899.1], 6, wood], [[-1478.1, -952.8], [-1440.6, -963.4], [-1438.4, -955.6], [-1475.9, -945], 6, pale], [[-1482.1, -966.7], [-1445.6, -978.8], [-1443.1, -971.5], [-1479.6, -959.4], 6, pale], [[-1363.7, -692.1], [-1372.4, -703.6], [-1349.3, -721.1], [-1340.6, -709.6], 6, wood], [[-1642.9, -831.5], [-1650.2, -819.2], [-1674.1, -833.5], [-1666.7, -845.8], 7, wood], [[-1608.3, -695.2], [-1581, -723.8], [-1573.1, -716.2], [-1600.4, -687.7], 5, wood], [[-1474.8, -920.5], [-1447.8, -928.4], [-1445.1, -919.5], [-1472.1, -911.6], 6, wood]];
  for (const [a, b, c, d, e, col] of H) { const y = Math.min(...[a, b, c, d].map(p => S.T.ground(...p))) + .5; block(S, [a, b, c, d], y, e, col, { k: col === yellow ? K.plain : K.board, base: 1.2, floors: e > 7 ? [2, 4.8] : [2.1], step: 4, win: [1.3, 1.1], bare: col !== wood }); }
  block(S, Array.from({ length: 8 }, (_, i) => { const a = (i + .5) * Math.PI / 4; return [-1539.6 + 10.3 * Math.cos(a), -665.8 + 10.3 * Math.sin(a)]; }), S.T.ground(-1539.6, -665.8), 9.5, wood, { k: K.board, base: 1.5, floors: [2.3, 5.4], step: 3.4 }); // eight corners
}

// ---------------------------------------------------------------- Toubkal
const RUST = [.155, .070, .035];
function toubkal(S, spec) {
  { // the pyramid of iron on the summit: four legs, two rings, sheet metal round the top
    const F = S.at(9, 927, .5), g = F.g, y = Math.min(F.snow(1.3, 1.3), F.snow(-1.3, 1.3), F.snow(1.3, -1.3), F.snow(-1.3, -1.3)), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], P = (i, t) => { const r = 1.35 * (1 - t) + .03; return [C[i & 3][0] * r, y - .2 + 3.3 * t, C[i & 3][1] * r]; }; g.pen(K.frame);
    for (let i = 0; i < 4; i++) { F.bar(P(i, -.1), P(i, 1), .045, RUST, [.75, .35], 6); for (const t of [.30, .58]) F.bar(P(i, t), P(i + 1, t), .032, RUST, [.75, .35], 5); F.bar(P(i, .30), P(i + 1, .58), .018, RUST, [.75, .35], 4); face(F, [P(i, .58), P(i + 1, .58), P(i + 1, .99), P(i, .99)], K.frame, [.20, .095, .050], [.8, .3]); } g.pen();
  }
  // the two refuges at 3,200 m, walls of the red stone that lies about there, and the old hut above them
  const red = [.27, .165, .115], y = (P, d = 1) => Math.min(...P.map(p => S.T.ground(...p))) + d, A = [[-312.7, -1206.8], [-294.5, -1207.5], [-296.3, -1243.1], [-314.1, -1242.4]], B = [[-350.5, -1235.3], [-366, -1233.7], [-364.4, -1217.4], [-345.8, -1217.8]], C = [[-337.8, -1273.4], [-346.8, -1272.6], [-345.2, -1255.8], [-336.2, -1256.7]], D = [[-378.9, -1271.2], [-389.5, -1271.5], [-389.7, -1262.4], [-379.1, -1262.1]], o = { k: K.stone, step: 2.9, win: [.95, 1.25], lit: .7 };
  block(S, A, y(A), 9.6, red, { ...o, floors: [1.4, 4.4, 7.2] }); block(S, [[-288.7, -1223.5], [-295.4, -1223.2], [-296, -1235.5], [-289.2, -1235.7]], y(A), 6.6, red, { ...o, floors: [1.4, 4.4] }); block(S, B, y(B), 8.2, red, { ...o, floors: [1.4, 4.6] }); block(S, [[-349.7, -1227.4], [-346, -1217.8], [-338.9, -1222.5], [-339.5, -1228.4]], y(B), 5, red, { ...o, floors: [1.6] }); block(S, C, y(C), 5.2, red, { ...o, floors: [1.8] }); block(S, D, y(D), 5.4, red, { ...o, floors: [1.8] });
  for (const [x, z] of spec.cairns || []) cairn(S, x, z);
}
// stones piled up beside the way
function cairn(S, x, z, h = 1.1) { const F = S.at(x, z, noise(x, z) * 3), y = F.snow(0, 0), r = S.r; F.g.pen(K.stone); for (let i = 0, b = y - .15; b < y + h; i++) { const s = .62 * (1 - (b - y) / (h * 1.5)), t = .13 + r() * .1; F.box((r() - .5) * .08, b + t / 2, (r() - .5) * .08, s * (.9 + r() * .3), t * 1.05, s * (.8 + r() * .3), [.19 + r() * .05, .15, .12], [.9, 0], r() * 3, (r() - .5) * .12); b += t; } F.g.pen(); S.heap(x, z, .9, .18); }

// ---------------------------------------------------------------- prayer flags: blue, white, red, green, yellow, always in this order. A rope from a to b, both [x, z, height over the snow]
const FIVE = [[.022, .085, .34], [.78, .78, .74], [.42, .026, .022], [.022, .19, .065], [.68, .42, .022]];
function flags(S, [ax, az, ah], [bx, bz, bh], n0 = 0) {
  const T = S.T, base = (x, z) => T.height(x, z), L = Math.hypot(bx - ax, bz - az), sag = L * .055, ya = base(ax, az) + ah, yb = base(bx, bz) + bh, Q = t => V(ax + (bx - ax) * t, ya + (yb - ya) * t - sag * 4 * t * (1 - t), az + (bz - az) * t), nx = -(bz - az) / L, nz = (bx - ax) / L, n = Math.floor(L / .40), m = Math.max(4, Math.ceil(L / 3));
  for (let i = 0; i < m; i++) { const a = Q(i / m), b = Q((i + 1) / m), g = S.geo((a.x + b.x) / 2, (a.z + b.z) / 2); g.pen(K.pole, base); g.tube([a, b], .006, [.55, .50, .42], [.8, 0], 4, false); }
  for (let i = 0; i < n; i++) { const t = (i + .5) / n, a = Q(t - .16 / L), b = Q(t + .16 / L), c = FIVE[(i + n0) % 5], g = S.geo(a.x, a.z), w = .45 + .5 * noise(i * .37 + ax, n0 + 3), s = .12 + .30 * w, d = (k, e) => V(k.x + nx * s * e, k.y - .36 * Math.sqrt(1 - s * s), k.z + nz * s * e), fade = .8 + .4 * noise(i * 2.7, ax); g.pen(K.pole, base); g.quad(d(a, 1), d(b, .8 + .4 * w), b, a, c.map(v => v * fade), [.9, 0]); g.pen(); }
}
function pole(S, x, z, h) { const T = S.T, y = T.height(x, z), g = S.geo(x, z); g.pen(K.timber, (a, b) => T.height(a, b)); g.tube([V(x, y - .5, z), V(x + .05, y + h, z)], .035, [.33, .26, .19], [.85, 0], 6); g.pen(); S.heap(x, z, .7, .16); }

// a shelter of dry stone under slabs, with a wall that keeps the wind off its door
function annapurna(S, spec) {
  const { lines = [] } = spec.camp || {}, hut = spec.houses?.[0]; if (hut) { const { yaw = 0, w, d: l } = hut, x = hut.x - Math.sin(yaw) * l / 2, z = hut.z + Math.cos(yaw) * l / 2, y = S.T.ground(hut.x, hut.z) - .5, F = S.at(x, z, yaw, y), stone = [.30, .262, .205], W = (s, y, w = .7, h = .75) => [s, y, w, h, 2, 2]; gabled(S, F, { w, l, y0: -3, eave: 2.5, ridge: 3.7, k: K.stone, col: stone, over: .35, snow: .45, ice: 1.2, win: [[W(2.4, 1.3), W(5.2, 1.3)], []], front: [], back: [], step: .9 }); F.g.pen(); F.box(.6, 1.35, -.03, .95, 1.85, .07, [.16, .075, .035], [.8, 0]); F.g.pen(K.timber); for (const s of [-1, 1]) F.box(.6 + s * .55, 1.4, -.05, .12, 2.0, .12, [.26, .17, .10], [.85, 0]); F.box(.6, 2.42, -.05, 1.3, .14, .14, [.26, .17, .10], [.85, 0]); F.g.pen(); chimney(S, F, 1.2, 5.8, .5, .5, 2.4, 4.4, { snow: .1 });
    wall(F, [-3.6, -2.4], [-1.2, -3.4], -3, 1.5, K.stone, stone); wall(F, [-1.2, -3.0], [-3.6, -2.0], -3, 1.5, K.stone, stone); face(F, [[-3.6, 1.62, -2.4], [-1.2, 1.62, -3.4], [-1.2, 1.62, -3.0], [-3.6, 1.62, -2.0]], K.snow, WHITE, [.9, 0]); }
  lines.forEach(([a, b], i) => { for (const [x, z, h, own = 1] of [a, b]) if (own) pole(S, x, z, h + .1); flags(S, a, b, i * 2); }); for (const [x, z] of spec.cairns || []) cairn(S, x, z);
}
export const HIGH = { portillo, toubkal, annapurna };
