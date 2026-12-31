// The houses that the map knows (built.js): from its footprint, its height, its name and the part of the world it stands in, every one gets the shape it would have there. Chalets with balconies in the Alps, painted boards in the north, lodges with porches in America, plain tall houses in Japan; hotels, barns and churches everywhere.
// Each is drawn twice: `house` for when you are near, and `farHouse`, fourteen triangles with the windows painted on by the material (K.home), at the same places and in the same colours.
import * as THREE from 'three';
import { K } from './build.js'; import { gabled, wall, face, drape, chimney, pane, PAINT, ROCKS, SHAKES, CEDAR, TRIM } from './house.js'; import { hash } from '../field.js'; import { clamp } from '../util.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), STOREY = 2.9, PLASTER = [.63, .61, .55], CREAM = [.58, .50, .37], OAK = [.115, .072, .045], DARK = [.05, .052, .056], CONCRETE = [.36, .355, .34], SNOW = [.9, .9, .9];
const WOODS = { alps: [CEDAR, [.20, .125, .072], [.115, .073, .048], [.27, .18, .105]], north: [[.27, .042, .028], [.40, .25, .075], [.60, .60, .56], [.22, .035, .025], [.13, .16, .17]], west: [CEDAR, [.20, .185, .16], [.115, .12, .105], [.27, .243, .215], PAINT, [.16, .085, .06], [.20, .055, .038]], japan: [[.50, .47, .40], [.40, .41, .40], [.27, .22, .17], [.56, .55, .51], [.20, .21, .22]] };
const SHUT = [[.05, .11, .06], [.20, .03, .022], [.10, .06, .036], [.045, .075, .10]];
export const where = region => /Switz|France|Austria|Italy/.test(region) ? 'alps' : /Norway|Iceland|Greenland/.test(region) ? 'north' : /Japan/.test(region) ? 'japan' : 'west';
const CHURCH = /\b(kirche|pfarrkirche|kapelle|church|chapel|chapelle|[ée]glise|chiesa|cappella|santuario|kirke|iglesia|capilla|temple)\b/i;

// what kind of house it is, and its measures. Along v it is l long, across it w wide, and the ridge runs along v
export function kind(o, land) {
  const r = q => hash(Math.round(o.x), Math.round(o.z), q), area = o.w * o.d, narrow = Math.min(o.w, o.d), church = CHURCH.test(o.name || '') && narrow > 4 && area < 2000, flat = !church && (narrow > 24 || area > 1300), turn = o.d < o.w * .92 && !flat, w = Math.min(turn ? o.d : o.w, church ? 17 : 1e9), l = turn ? o.w : o.d, h = Math.max(o.h, 3.2, church ? w * .85 : 0), big = area > 260, shed = !church && area < 46;
  const rise = flat ? 0 : Math.min(w * ({ alps: .22, north: .36, japan: .27 }[land] || .32), h * (church ? .5 : .55)), eave = h - rise, floors = Math.max(1, Math.round(eave / STOREY)), woods = WOODS[land], stucco = land === 'alps' && !shed && r(1) > (big ? .45 : .72);
  const body = church ? (land === 'north' ? [.62, .62, .58] : PLASTER) : stucco ? (r(8) > .5 ? PLASTER : CREAM) : flat && land !== 'alps' ? [CREAM, [.33, .30, .26], [.42, .40, .36], CEDAR][r(2) * 4 | 0] : woods[r(2) * woods.length | 0];
  // the ground floor of a chalet is plastered or built of stone, that of a lodge has a foot of boulders
  const low = church || shed || land === 'north' ? 0 : land === 'alps' ? (floors > 1 ? 1 : .32) : land === 'japan' ? .2 : big || r(9) > .6 ? (floors > 1 && big ? 1 : .34) : .2, stone = land === 'alps' ? r(4) > .74 : land === 'west' && low > .2;
  return { land, flat, church, shed, big, stucco, w, l, yaw: o.yaw + (turn ? Math.PI / 2 : 0), h, rise, eave, floors, tall: eave / floors, body, low, stone, foot: stone ? ROCKS : land === 'alps' ? PLASTER : CONCRETE, trim: land === 'alps' ? OAK : TRIM, wide: flat || big ? 3.4 : 2.9, r };
}
// how far the roof stands out over the long walls and over the gables. The plain white roof of the far picture lies inside the snow of the near one, so that neither shows through the other
const eaves = q => { const alps = q.land === 'alps', over = Math.min(alps ? 1.15 : q.land === 'japan' ? .45 : .7, q.w * .12); return q.church ? [.5, .3] : [over, alps ? Math.min(1.6, q.w * .16) : over * .9]; };
const bays = (q, len) => Math.max(1, Math.floor((len - .8) / q.wide));

export function farHouse(S, o, y, land) {
  const q = kind(o, land), F = S.at(o.x, o.z, q.yaw, y), g = F.g, a = q.w / 2 * .97, b = q.l / 2 * .97, e = q.eave - .1, t = q.h - .12, W = [.86, .87, .9], P = (u, h, v) => F.p(u, h, v), rm = [q.low, q.stone ? .9 : land === 'alps' ? .1 : .5], blind = q.shed || q.church;
  const side = (A, B, len) => { const n = bays(q, len), v0 = -5 / q.tall, v1 = e / q.tall; g.pen(blind ? (q.church ? K.plaster : K.batten) : K.home); g.quad(P(A[0], -5, A[1]), P(B[0], -5, B[1]), P(B[0], e, B[1]), P(A[0], e, A[1]), q.body, blind ? [.85, 0] : rm, null, blind ? null : [[0, v0], [n, v0], [n, v1], [0, v1]]); };
  side([a, -b], [a, b], q.l); side([-a, b], [-a, -b], q.l); side([-a, -b], [a, -b], q.w); side([a, b], [-a, b], q.w); g.pen();
  if (q.flat) { g.quad(P(a, e + .3, -b), P(a, e + .3, b), P(-a, e + .3, b), P(-a, e + .3, -b), W, [.9, 0], V(0, 1, 0)); return; }
  const [o1, o2] = eaves(q), over = Math.max(.1, o1 - .35), c = q.w / 2 + over, d = q.l / 2 + Math.max(.1, o2 - .35), n = q.rise / (q.w / 2), up = q.h + .15, k = up - n * c; for (const s of [-1, 1]) g.quad(P(s * c, k, -s * d), P(s * c, k, s * d), P(0, up, s * d), P(0, up, -s * d), W, [.9, 0]);
  g.pen(q.church ? K.plaster : K.batten); for (const s of [-1, 1]) { const A = P(-s * a, e, s * b), B = P(s * a, e, s * b), C = P(0, t, s * b); g.quad(B, A, C, C, q.stucco ? q.body.map((v, i) => v * .4 + CEDAR[i] * .6) : q.body, [.85, 0], V(0, 0, -s).transformDirection(F.m)); } g.pen();
  if (q.church) { const T = tower(q); for (let i = 0; i < 4; i++) { const [p, n] = [T.C[i], T.C[(i + 1) % 4]]; g.quad(P(p[0], -5, p[1] - b), P(n[0], -5, n[1] - b), P(n[0], T.h, n[1] - b), P(p[0], T.h, p[1] - b), q.body, [.85, 0]); const top = P(0, T.top, T.v - b); g.quad(P(p[0] * 1.1, T.h, p[1] - b), P(n[0] * 1.1, T.h, n[1] - b), top, top, SPIRE, [.6, .1]); } }
}
const SPIRE = [.085, .075, .07], tower = q => { const s = clamp(q.w * .42, 2.6, 5.4) / 2, v = -s * .5, h = q.h * 1.25 + 2; return { s, v, h, top: h + s * 4.2, C: [[-s, v - s], [s, v - s], [s, v + s], [-s, v + s]] }; };

// a balcony on the wall from a to b, from s0 to s1 along it: joists, a floor, a balustrade of boards (or glass), a rail with snow on it
function balcony(F, a, b, s0, s1, y, d, { col = OAK, glass = false, legs = true } = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), e = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], N = [e[1], -e[0]], ry = Math.atan2(-e[1], e[0]), g = F.g, w = s1 - s0, m = (s0 + s1) / 2, P = (q, o) => [a[0] + e[0] * q + N[0] * o, a[1] + e[1] * q + N[1] * o], bx = (q, h, o, sx, sy, sz, c) => { const p = P(q, o); F.box(p[0], h, p[1], sx, sy, sz, c, [.8, 0], ry); }, rail = (p, q, n) => g.quad(F.p(p[0], y - .16, p[1]), F.p(q[0], y - .16, q[1]), F.p(q[0], y + .92, q[1]), F.p(p[0], y + .92, p[1]), glass ? DARK : col, glass ? [.05, 0] : [.8, 0], null, [[0, 0], [n, 0], [n, 1.08], [0, 1.08]]);
  g.pen(glass ? K.plain : K.timber); bx(m, y - .08, d / 2, w, .15, d, glass ? CONCRETE : col); if (legs) { const n = Math.max(2, Math.round(w / 2.6)); for (let i = 0; i < n; i++) bx(s0 + .2 + (w - .4) * i / (n - 1), y - .27, d * .42, .13, .24, d * .84, col); }
  g.pen(glass ? K.glass : K.batten); rail(P(s0, d), P(s1, d), w); rail(P(s0, 0), P(s0, d), d); rail(P(s1, d), P(s1, 0), d); g.pen(glass ? K.frame : K.timber); bx(m, y + .96, d, w + .08, .08, .13, glass ? [.5, .51, .52] : col); g.pen(K.snow); bx(m, y + 1.03, d, w, .07, .12, SNOW); g.pen();
}
// a door with its frame, a step, and a small roof on brackets with snow on it
function door(S, F, a, b, s, w, col) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), e = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], N = [e[1], -e[0]], ry = Math.atan2(-e[1], e[0]), bx = (q, h, o, sx, sy, sz, c, rm = [.7, 0]) => F.box(a[0] + e[0] * q + N[0] * o, h, a[1] + e[1] * q + N[1] * o, sx, sy, sz, c, rm, ry), g = F.g;
  g.pen(K.timber); bx(s, 1.12, .05, w + .24, 2.3, .08, col); bx(s, 1.08, .08, w, 2.12, .08, [.09, .06, .045]); g.pen(K.glass); bx(s, 1.65, .125, w * .55, .62, .02, DARK, [.05, 0]); g.pen(K.plain); bx(s, .02, .6, w + .9, .22, 1.2, CONCRETE); g.pen(K.timber); bx(s, 2.52, .62, w + 1.1, .11, 1.3, SHAKES); for (const k of [-1, 1]) bx(s + k * (w / 2 + .35), 2.3, .45, .1, .34, .85, col); g.pen(K.snow); bx(s, 2.66, .64, w + 1.0, .2, 1.2, SNOW, [.9, 0]); g.pen();
}
const cycle = (L, i) => L[(i % L.length + L.length) % L.length];

export function house(S, o, y, land) {
  const q = kind(o, land), F = S.at(o.x - Math.sin(q.yaw) * q.l / 2, o.z + Math.cos(q.yaw) * q.l / 2, q.yaw, y + .1); (q.flat ? block : q.church ? church : home)(S, F, q);
}
// the windows of a wall `len` long: where kind() and the far picture have them too. `from`: the first floor that gets any
function rows(q, len, { from = 0, skip = 0, wide = 1.15, high = 1.3, opt, free } = {}) { const L = [], n = bays(q, len); for (let f = from; f < q.floors; f++) for (let i = 0; i < n; i++) { if (q.r(i * 7 + f * 31 + len) < skip || free?.(f, i, n)) continue; L.push([(i + .5) * len / n, f * q.tall + q.tall * .33, wide, Math.min(high, q.tall * .48), wide > 1.4 ? 3 : 2, 2, opt]); } return L; }

function home(S, F, q) {
  const { w, l, land, trim, r } = q, h = w / 2, alps = land === 'alps', a = [-h, 0], b = [h, 0], A = [h, l], B = [-h, l], wide = q.big ? 1.45 : 1.15, shut = alps && r(11) > .35 && !q.shed ? cycle(SHUT, r(12) * 4 | 0) : null, opt = { trim: land === 'north' ? [.68, .68, .64] : trim, shut }, [over, out] = eaves(q), up = (alps ? q.floors > 1 : land === 'west' && q.big && q.floors > 1), two = r(13) > .45, glazed = land === 'west' && q.big && w > 11, garage = !alps && !q.big && l > 9 && r(15) > .5;
  if (q.shed) { gabled(S, F, { w, l, y0: -5, eave: q.eave, ridge: q.h, base: 5.2, basek: q.stone ? K.stone : K.plaster, basecol: q.stone ? ROCKS : CONCRETE, k: alps ? K.board : K.batten, col: q.body, over, out, trim, win: [[], []], front: [], back: [[w / 2, 1.1, .7, .7, 2, 2, { trim }]], snow: .55, ice: .5, step: 2.4 }); F.g.pen(K.timber); F.box(0, 1, -.05, Math.min(1.5, w * .4), 2, .09, q.body.map(v => v * .55), [.8, 0]); F.g.pen(); return; }
  const at = w * .5 + (q.floors > 1 ? 0 : w * .2), n = bays(q, w), mine = Math.floor(at / w * n), front = glazed ? rows(q, w, { wide, opt, free: (f, i) => Math.abs((i + .5) / n - .5) < .5 - 1 / n || !f && i === mine }) : rows(q, w, { wide, opt, free: (f, i) => !f && i === mine }), few = q.floors > 3 ? 0 : 1, back = rows(q, w, { wide, opt, skip: .12 * few });
  if (glazed) for (let f = 1; f < q.floors; f++) for (const k of [-1, 0, 1]) front.push([h + k * Math.min(2.3, w * .19), f * q.tall + .25, Math.min(2.1, w * .175), q.tall - .55, 2, 2, { trim }]); // the great room looks out through a wall of glass
  if (q.rise > 2.1) for (const L of [front, back]) L.push([h, q.eave + .12, glazed && L === front ? 2.6 : 1.1, Math.min(glazed ? 1.7 : 1.15, q.rise * .5), glazed && L === front ? 4 : 2, 2, { trim: opt.trim, shut: q.rise > 2.6 ? shut : null }]);
  gabled(S, F, { w, l, y0: -5, eave: q.eave, ridge: q.h, base: 5 + q.low * q.tall, basek: q.stone ? K.stone : K.plaster, basecol: q.foot, k: q.stucco ? K.plaster : alps || r(3) > .45 ? K.board : K.batten, col: q.body, gable: q.stucco ? [K.board, CEDAR] : null, over, out, trim, win: [rows(q, l, { wide, opt, skip: .15 * few }), rows(q, l, { wide, opt, skip: .1 * few, free: (f, i, n) => garage && !f && Math.abs((i + .5) * l / n - l * .25) < 2.3 })], front, back, snow: .7, ice: q.big ? .35 : .6, step: q.big ? 3.2 : 2.2 });
  const g = F.g, slope = q.rise / h, col = q.stucco ? CEDAR : trim === TRIM ? [.22, .15, .1] : OAK;
  if (alps) { g.pen(K.timber); for (const v of [-out * .5, l + out * .5]) for (const u of [-h - over * .4, -h * .5, 0, h * .5, h + over * .4]) F.box(u, q.h - Math.abs(u) * slope - .36, v, .17, .24, out, OAK, [.8, 0]); g.pen(); } // the purlins that carry the wide roof
  if (up) for (let f = 1; f < q.floors; f++) { const y = f * q.tall + .04, d = Math.min(1.25, out + .1); if (alps) { balcony(F, a, b, .25, w - .25, y, d, { col }); if (two) balcony(F, A, B, .25, w - .25, y, d, { col }); } else if (f === 1) balcony(F, a, b, w * .14, w * .86, y, 1.9, { col }); }
  door(S, F, a, b, at, q.big ? 1.7 : 1, col);
  if (land === 'west' && !q.big && r(14) > .4 && w > 5.5) { // a porch along the front: a deck, posts, and a roof of its own
    const d = 2.1, e = Math.min(2.75, q.eave - .15), n = Math.max(3, Math.round(w / 2.6) + 1); g.pen(K.timber); F.box(0, -.1, -d / 2, w, .24, d, [.20, .16, .125], [.85, 0]); for (let i = 0; i < n; i++) F.box(-h + .15 + (w - .3) * i / (n - 1), e / 2, -d + .12, .17, e, .17, col, [.8, 0]); F.box(0, e - .02, -d + .12, w + .2, .22, .19, col, [.8, 0]); face(F, [[-h - .3, e, -d - .25], [h + .3, e, -d - .25], [h + .3, e + .62, 0], [-h - .3, e + .62, 0]], K.shake, SHAKES); drape(F, [-h - .3, e + .02, -d - .25], [h + .3, e + .02, -d - .25], [h + .3, e + .64, 0], [-h - .3, e + .64, 0], { t: .42, free: [1, 1, 0, 1], over: .12, step: 2.4 }); g.pen();
  }
  if (garage) { g.pen(K.timber); F.box(h + .03, 1.18, l * .25, .08, 2.4, 2.9, opt.trim, [.8, 0]); g.pen(K.board); const p = (v, y) => F.p(h + .08, y, l * .25 + v); g.quad(p(-1.3, .02), p(1.3, .02), p(1.3, 2.2), p(-1.3, 2.2), [.42, .41, .38], [.6, 0]); g.pen(); } // a garage
  if (!q.big || r(5) > .4) chimney(S, F, w * .16, l * (.25 + .5 * r(6)), q.big ? 1.3 : .95, q.big ? 1.1 : .85, q.eave, q.h + .8, alps && !q.stone ? { col: [.40, .385, .35] } : {}); if (land === 'japan' && r(16) > .4) { g.pen(K.frame); F.bar([-h - .28, .8, l * .7], [-h - .28, q.eave + .9, l * .7], .085, [.55, .56, .57]); g.pen(); }
}

// hotels, garages, halls: a flat roof with a rim, a ground floor of glass, and on the long sides a balcony for every room
function block(S, F, q) {
  const { w, l, land, r } = q, h = w / 2, e = q.h, g = F.g, C = [[h, 0], [h, l], [-h, l], [-h, 0]], alps = land === 'alps', hall = q.floors < 2 || r(21) > .8, boards = !q.stucco && (alps || r(22) > .5), k = boards ? (q.big ? K.board : K.batten) : K.plaster, trim = [.10, .10, .105], base = q.low * q.tall, col = alps ? OAK : [.24, .235, .22], glass = !alps && r(23) > .5, long = l >= w ? 0 : 1;
  for (let i = 0; i < 4; i++) {
    const a = C[i], b = C[(i + 1) % 4], len = i % 2 ? w : l, n = bays(q, len), rooms = !hall && i % 2 === long, front = i === 3; wall(F, a, b, -5, base, q.stone ? K.stone : K.plaster, q.foot); wall(F, a, b, base, e, k, q.body);
    for (const p of rows(q, len, { from: hall ? 0 : 1, wide: rooms ? 1.9 : 1.5, high: rooms ? 1.75 : 1.35, skip: hall ? .3 : .04 })) pane(F, a, b, p[0], rooms ? p[1] - q.tall * .13 : p[1], p[2], p[3], rooms ? 2 : 3, rooms ? 1 : 2, { trim, cap: !rooms });
    if (!hall) for (let j = 0; j < n; j++) pane(F, a, b, (j + .5) * len / n, .35, len / n * (front || rooms ? .82 : .5), Math.min(2.1, q.tall - .7), 3, 2, { trim, cap: false }); // the ground floor: restaurant, ski shop, lobby
    if (rooms) for (let f = 1; f < q.floors; f++) { balcony(F, a, b, .5, len - .5, f * q.tall + .03, 1.35, { col, glass, legs: false }); g.pen(glass ? K.plain : K.batten); const L = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], N = [L[1], -L[0]]; for (let j = 1; j < n; j += 1) { const s = j * len / n, u = a[0] + L[0] * s, v = a[1] + L[1] * s, y0 = f * q.tall, y1 = y0 + q.tall * .72; g.quad(F.p(u, y0, v), F.p(u + N[0] * 1.3, y0, v + N[1] * 1.3), F.p(u + N[0] * 1.3, y1, v + N[1] * 1.3), F.p(u, y1, v), glass ? CONCRETE : q.body, [.8, 0]); } g.pen(); }
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ry = i % 2 ? 0 : Math.PI / 2; g.pen(alps ? K.timber : K.plain); F.box(m[0], e + .12, m[1], len + .7, .62, .7, alps ? OAK : trim, [.7, .1], ry); g.pen();
  }
  drape(F, [h - .1, e + .3, .1], [h - .1, e + .3, l - .1], [-h + .1, e + .3, l - .1], [-h + .1, e + .3, .1], { t: .5, free: [1, 1, 1, 1], over: .02, step: 5 }); const u = (r(24) - .5) * w * .4, v = l * (.35 + .3 * r(25)); g.pen(K.plain); F.box(u, e + 1.2, v, 3.4, 2.2, 4.2, CONCRETE, [.85, 0]); S.cap(F, u, e + 2.3, v, 3.5, 4.3, .4); g.pen(K.frame); for (const s of [-1, 1]) F.bar([-u * .6 + s, e, v * .6], [-u * .6 + s, e + 1.5, v * .6], .22, [.5, .51, .52]); g.pen();
  if (!hall) { g.pen(K.plain); F.box(0, 2.95, -2, Math.min(9, w * .4), .28, 4, trim, [.6, .1]); S.cap(F, 0, 3.08, -2, Math.min(9, w * .4), 4, .3); g.pen(K.frame); for (const s of [-1, 1]) F.bar([s * Math.min(4, w * .18), -1, -3.6], [s * Math.min(4, w * .18), 2.9, -3.6], .11, trim, [.5, .4], 8); g.pen(); } else { g.pen(K.board); for (const s of [-1, 1]) if (w > 14) { const p = (a, y) => F.p(s * w * .22 + a, y, -.04); g.quad(p(-1.9, 0), p(1.9, 0), p(1.9, 3), p(-1.9, 3), [.40, .40, .38], [.6, 0]); } g.pen(); }
}

// a village church: a steep nave with tall windows, a tower with a belfry and a pointed roof
function church(S, F, q) {
  const { w, l } = q, h = w / 2, g = F.g, T = tower(q), n = Math.max(2, Math.round(l / 4.2)), tall = Math.min(3.4, q.eave * .6), win = Array.from({ length: n }, (_, i) => [(i + .5) * l / n, q.eave * .28, .85, tall, 2, 5, { cap: false, trim: [.3, .3, .28] }]), wood = q.land === 'north' || q.land === 'west', k = wood ? K.board : K.plaster; gabled(S, F, { w, l, y0: -5, eave: q.eave, ridge: q.h, base: 5.4, k, basek: K.stone, col: q.body, over: .5, out: .3, trim: wood ? TRIM : OAK, win: [win, win], front: [], back: [[h, q.eave * .5, 1.1, 1.1, 2, 2, { trim: OAK }]], snow: .6, ice: .4, step: 2.6 });
  for (let i = 0; i < 4; i++) { const a = T.C[i], b = T.C[(i + 1) % 4], s = T.s; wall(F, a, b, -5, T.h, k, q.body); if (i !== 2) pane(F, a, b, s, T.h * .45, .7, 1.3, 2, 3, { cap: false, trim: OAK }); pane(F, a, b, s, T.h - 2.5, s * .75, 1.7, 1, 7, { cap: false, lit: 0, trim: [.12, .10, .085] }); // louvres in front of the bells
    const o = 1.14, P = c => [c[0] * o, T.h - .1, T.v + (c[1] - T.v) * o]; face(F, [P(a), P(b), [0, T.top, T.v]], K.shake, SPIRE); } g.pen(K.timber); F.box(0, T.h - .1, T.v, T.s * 2.3, .22, T.s * 2.3, wood ? TRIM : OAK, [.8, 0]); g.pen(K.frame); F.bar([0, T.top - .3, T.v], [0, T.top + 1.5, T.v], .05, [.45, .30, .08], [.35, .8]); F.box(0, T.top + 1.0, T.v, .75, .09, .09, [.45, .30, .08], [.35, .8]); g.pen(); door(S, F, T.C[0], T.C[1], T.s, 1.3, OAK);
}
