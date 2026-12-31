// How each kind of tree grows. A tree is a list of small patches, three points across and four (near) or two (further off) along, so
// every tree of one level of detail has the same layout in memory and a whole mixed wood is one draw call.
// All lengths are parts of the tree's height. Per point: place (3), light that gets in; normal (3), kind; place on the branch (2), distance from the trunk, phase.
import { rng, lerp, clamp, smooth } from '../util.js';
export const ROWS = [4, 2], PATCHES = [206, 156], POINT = 12;
export const BARK = { dark: 8, red: 9, pale: 10, grey: 11 }; // kinds from 8 up are bark, below that the tiles of boughs.js
const { sin, cos, PI } = Math;

// How far the twigs of each picture in boughs.js reach to the side, at every row of points from the stem to the tip. A patch cut to that leaves out the empty corners, which cost as much to look up as twigs do
const RIM = [[[.48, .82, .76, .44], [.84, .62]], [[.36, .76, .88, .30], [.78, .86]], [[.36, .94, .78, .38], [1, .64]], [[.36, .78, .80, .78], [.68, .86]], [[.46, .75, .83, .50], [.70, .87]], [[.76, 1, .94, .36], [1, .84]], [[.44, .65, .50, .22], [.74, .38]], [[1, 1, 1, 1], [1, 1]]];

class Shape {
  constructor(lod) { this.lod = lod; this.rows = ROWS[lod]; this.max = PATCHES[lod]; this.d = new Float32Array(this.max * this.rows * 3 * POINT); this.n = 0; this.wide = 0; }
  patch(f) { if (this.n >= this.max) return; let k = this.n++ * this.rows * 3 * POINT; for (let j = 0; j < this.rows; j++) for (let i = -1; i < 2; i++) { const v = f(i, j / (this.rows - 1)); const l = Math.hypot(v[4], v[5], v[6]) || 1; v[4] /= l; v[5] /= l; v[6] /= l; this.d.set(v, k); k += POINT; this.wide = Math.max(this.wide, Math.hypot(v[0], v[2])); } }
  // a branch with its twigs. The middle line leaves the stem at elevation e0, sags under its own weight and lifts its tip again; the sides hang down like a roof. lit: how much light gets to a point that far from the stem and that high
  bough(o) { const { base: b, a, len, w, e0, sag = 0, lift = 0, roof = .6, tile, lit, mir = 1 } = o, dx = cos(a), dz = sin(a), sx = -dz, sz = dx, el = t => e0 - sag * smooth(0, .60, t) + lift * smooth(.50, 1, t); const line = t => { let h = 0, y = 0; const n = 8; for (let q = 0; q < n; q++) { const e = el((q + .5) / n * t); h += cos(e) * t / n; y += sin(e) * t / n; } return [h * len, y * len, el(t)]; };
    const W = w * len * 1.12, E = RIM[tile][this.lod], m = this.rows - 1; this.patch((q, t) => { const i = q * E[Math.round(t * m)], [h, y, e] = line(t), rf = roof * (1 - .35 * t), cs = cos(rf), dn = Math.abs(i) * W * sin(rf); const nx = -sin(e), ny = cos(e), k = i * sin(rf);
      return [b[0] + dx * h + sx * i * W * cs, b[1] + y - dn, b[2] + dz * h + sz * i * W * cs, lit(h, b[1] + y - dn, Math.abs(i)), dx * (nx + .55) + sx * k, ny + .15, dz * (nx + .55) + sz * k, tile, .5 + i * mir * .5, t, h, a]; }); }
  // a flat spray of twigs that lies in the plane of its own direction, for trees that have lost their leaves
  spray(p, d, u, len, w, tile, lit, ph) { const s = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]; const E = RIM[tile][this.lod], m = this.rows - 1; this.patch((q, t) => { const i = q * E[Math.round(t * m)], x = p[0] + d[0] * len * t + s[0] * i * w * len, y = p[1] + d[1] * len * t + s[1] * i * w * len, z = p[2] + d[2] * len * t + s[2] * i * w * len; return [x, y, z, lit * lerp(.7, 1, t), x * 2 + u[0] * .3, .55 + u[1] * .3, z * 2 + u[2] * .3, tile, .5 + i * .5, t, Math.hypot(x, z), ph]; }); }
  // part of a round stem along points c(t) with radius r(t)
  stem(c, r, kind, a0, a1, lit = 1, reach = 0) { this.patch((i, t) => { const a = lerp(a0, a1, (i + 1) / 2), q = c(t), R = r(t); return [q[0] + cos(a) * R, q[1], q[2] + sin(a) * R, (lit.call ? lit(q[1]) : lit) * .85, cos(a), .12, sin(a), kind, (i + 1) / 2 * (a1 - a0) / 6.28, q[1], reach * t, 0]; }); }
  limb(p, q, r0, r1, kind, bow = 0) { const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d) || 1, s = Math.abs(d[1]) / l > .9 ? [1, 0, 0] : [-d[2] / Math.hypot(d[0], d[2]), 0, d[0] / Math.hypot(d[0], d[2])], u = [(s[1] * d[2] - s[2] * d[1]) / l, (s[2] * d[0] - s[0] * d[2]) / l, (s[0] * d[1] - s[1] * d[0]) / l]; this.patch((i, t) => { const a = (i + 1) * 2.094 + .5, R = lerp(r0, r1, t) * 1.12, ca = cos(a) * R, sa = sin(a) * R, up = bow * l * 4 * t * (1 - t); return [p[0] + d[0] * t + s[0] * ca + u[0] * sa, p[1] + d[1] * t + s[1] * ca + u[1] * sa - up, p[2] + d[2] * t + s[2] * ca + u[2] * sa, .85, s[0] * ca + u[0] * sa, s[1] * ca + u[1] * sa, s[2] * ca + u[2] * sa, kind, (i + 1) * .33, t * l, Math.hypot(p[0] + d[0] * t, p[2] + d[2] * t), 1]; }); }
  trunk(o, bend) { const n = this.lod ? 2 : 3, top = o.top ?? .97, R = o.r ?? .0100, r = t => { const y = lerp(-.04, top, t); return R * (Math.pow(Math.max(0, 1 - y / (top + .02)), .8) + .55 * Math.exp(-Math.max(y, 0) * 42)) + (o.blunt ?? .0008); }; for (let k = 0; k < n; k++) this.stem(t => { const s = Math.pow(t, 1.4), y = lerp(-.04, top, s), b = bend(y); return [b[0], y, b[1]]; }, t => r(Math.pow(t, 1.4)), o.bark, k / n * 6.2832, (k + 1) / n * 6.2832, o.stemLit); }
}

// A conifer grows one storey a year: a ring of long branches round the stem, and shorter ones between two rings. Seen from the side that gives shelves of snow with dark gaps between them.
// Further off the short ones, which hide inside the crown, are left out
function conifer(lod, seed, o) {
  const r = rng(seed), S = new Shape(lod), ba = r() * 6.28, bk = (r() - .3) * (o.bend ?? .02), bend = y => [cos(ba) * bk * y * y, sin(ba) * bk * y * y]; S.trunk({ ...o, stemLit: y => lerp(1, o.dark ?? .42, smooth(o.y0 - .02, o.y0 + .10, y)) }, bend); // little light gets to the stem inside the crown
  const top = .97, up = u => lerp(o.y0, top, 1 - Math.pow(1 - clamp(u), o.pack ?? 1.25)), at = y => clamp((y - o.y0) / (1 - o.y0)), side = r() * 6.28, flag = o.flag ?? .12, off = r() * 6.28, T = bend(.9); if (!o.flat) for (const k of [0, 1.57]) S.spray([T[0], .885, T[1]], [0, 1, 0], [cos(off + k), 0, sin(off + k)], .115 * (o.tip ?? 1), .25, 6, 1, 0);
  const lit = (h, y, i) => { const u = at(y), d = clamp(h / Math.max(.02, o.reach(u))); return lerp(o.dark ?? .30, 1, Math.pow(d, 1.15)) * lerp(.80, 1, u) * (1 - .14 * i); };
  const put = (y, a, k, short) => { const u = at(y), len = Math.max(.024, o.reach(u) * k * (1 + flag * cos(a - side))), b = bend(y), jw = r(), je = r(), jr = r(), js = r(), jt = r(), mir = r() < .5 ? -1 : 1, low = smooth(.02, .13, y); if (short && lod) return;
    S.bough({ base: [b[0], y, b[1]], a, len, w: o.w * (.86 + .32 * jw) * (1 + .22 * u) * (lod ? 1.06 : 1) * (short ? 1.15 : 1), e0: o.rise(u) + (je - .5) * .22, sag: o.sag(u) * (.75 + .5 * js) * low, lift: (o.lift ?? .3) * low, roof: lerp(o.roof ?? .7, .40, u) * (.75 + .5 * jr), tile: o.tiles[(jt * o.tiles.length) | 0], lit, mir }); };
  if (o.rings) for (let i = 0; i < o.rings; i++) { // rings
    const u = (i + .5) / o.rings, gap = up(u + .5 / o.rings) - up(u - .5 / o.rings), y = up(u) + (r() - .5) * .45 * gap, n = Math.round(lerp(o.many, 5.4, Math.pow(u, .9))), turn = r() * 6.28, year = .84 + .30 * r();
    for (let j = 0; j < n; j++) { const a = turn + (j + (r() - .5) * .6) / n * 6.2832, k = year * (.80 + .36 * r()), dy = (r() - .5) * .30 * gap, lost = r() < (o.gap ?? 0) * (1 - u * .6); if (!lost) put(y + dy, a, k, false); }
    for (let j = 0; j < o.fill; j++) { const a = turn + r() * 6.28, k = .50 + .24 * r(), dy = (.25 + .5 * r()) * gap; put(y + dy, a, k, true); }
  } else for (let i = 0; i < o.n; i++) { const t = (i + .5) / o.n, y = up(t) + (r() - .5) * .012, ja = r(), jl = r(), lost = r() < (o.gap ?? 0) * (1 - at(y) * .5); if (!lost) put(y, off + i * 2.39996 + (ja - .5) * .7, .70 + .52 * jl, i % 4 === 3); }
  return S;
}

function broadleaf(lod, seed, o) { // trunk that carries on to the top, limbs that rise from it, sprays of twigs all along them
  const r = rng(seed), S = new Shape(lod), ba = r() * 6.28, bk = (r() - .3) * .09, wb = r() * 6.28, bend = y => [cos(ba) * bk * y * y + .012 * sin(y * 9 + wb) * y, sin(ba) * bk * y * y + .012 * cos(y * 7 + wb) * y]; S.trunk({ bark: o.bark, r: o.r ?? .0115, top: .93 }, bend); const off = r() * 6.28, sprays = [];
  for (let i = 0; i < o.limbs; i++) {
    const u = (i + .5) / o.limbs, y = lerp(o.y0, .90, Math.pow(u, .9)), a = off + i * 2.39996 + (r() - .5) * .8, el = lerp(o.el0, 1.15, u) + (r() - .5) * .3, len = o.reach(u) * (.75 + .5 * r()), b = bend(y), d = [cos(a) * cos(el), sin(el), sin(a) * cos(el)], p = [b[0], y, b[1]], m = [p[0] + d[0] * len * .55, p[1] + d[1] * len * .55, p[2] + d[2] * len * .55], e2 = el + .28, d2 = [cos(a) * cos(e2), sin(e2), sin(a) * cos(e2)], q = [m[0] + d2[0] * len * .45, m[1] + d2[1] * len * .45, m[2] + d2[2] * len * .45], R = (o.r ?? .0115) * .48 * (1 - u * .72);
    S.limb(p, m, R, R * .6, o.bark); S.limb(m, q, R * .6, R * .2, o.bark);
    for (let k = 0; k < o.sprays; k++) { const t = lerp(.20, 1, (k + r() * .8) / o.sprays), s = t < .55 ? t / .55 : (t - .55) / .45, A = t < .55 ? p : m, B = t < .55 ? m : q, z = a + (r() - .5) * 2.0, ez = el + (r() - .35) * .9, dd = [cos(z) * cos(ez), sin(ez), sin(z) * cos(ez)], L = o.tw * (.7 + .6 * r()) * (1 - u * .25); sprays.push([[lerp(A[0], B[0], s), lerp(A[1], B[1], s), lerp(A[2], B[2], s)], dd, L, r() * 6.28]); }
  }
  sprays.forEach(([p, d, L, ph], i) => { if (lod && i % 3 === 2) return; const x = Math.abs(d[1]) > .95 ? [1, 0, 0] : [0, 1, 0], a = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]], l = Math.hypot(...a), c = cos(ph), s = sin(ph), n = a.map(v => v / l), m = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]]; S.spray(p, d, n.map((v, k) => v * c + m[k] * s), L, lod ? .56 : .48, 5, 1, ph); });
  const T = bend(.86); for (const k of [0, 1.57]) S.spray([T[0], .80, T[1]], [0, 1, 0], [cos(off + k), 0, sin(off + k)], .2, .36, 5, 1, 0);
  for (let i = (lod ? 2 : 3) * S.rows * 3 * POINT + 1, n = S.n * S.rows * 3 * POINT; i < n; i += POINT) if (S.d[i] > .88) S.d[i] = .88 + .145 * Math.tanh((S.d[i] - .88) / .145); // no twig above the height the tree is said to have: the picture on a card ends there, and would cut the crown off flat
  return S;
}

const cone = (a, p) => u => a * Math.pow(Math.max(0, 1 - u), p) * Math.min(1, .80 + u * 2.4) + .010; // how far the branches reach at each height of the crown
const up = (lo, hi) => u => lerp(lo, hi, smooth(.45, 1, u)), hang = (lo, hi) => u => lerp(lo, hi, smooth(.55, 1, u)); // elevation where a branch leaves the stem, and how far it sags: old ones low down hang, the young ones at the top stand up
export const KINDS = { // real crowns: spruce and fir in cold places are four to seven metres across at 25 m, pines carry a rounder crown on a bare stem
  spruce1: l => conifer(l, 11, { bark: BARK.dark, tiles: [0, 1], y0: .045, reach: cone(.212, .80), rise: up(.04, .42), sag: hang(.72, .38), lift: .42, w: .46, roof: .78, rings: 20, many: 9.8, fill: 2, pack: 1.22 }),
  spruce2: l => conifer(l, 23, { bark: BARK.dark, tiles: [0, 1], y0: .065, reach: cone(.158, .70), rise: up(-.02, .36), sag: hang(.88, .42), lift: .50, w: .54, roof: .90, rings: 21, many: 9.2, fill: 2, pack: 1.18, gap: .05 }),
  spruce3: l => conifer(l, 37, { bark: BARK.dark, tiles: [1, 0], y0: .14, reach: cone(.184, .74), rise: up(-.02, .36), sag: hang(.80, .40), lift: .46, w: .50, roof: .84, rings: 21, many: 10.4, fill: 1.8, pack: 1.2, gap: .15, bend: .06, flag: .26 }),
  fir1: l => conifer(l, 51, { bark: BARK.dark, tiles: [2], y0: .035, reach: cone(.176, .74), rise: up(-.02, .28), sag: hang(.55, .28), lift: .16, w: .50, roof: .72, rings: 21, many: 9.2, fill: 2, pack: 1.15 }),
  fir2: l => conifer(l, 67, { bark: BARK.dark, tiles: [2, 2, 1], y0: .05, reach: cone(.130, .62), rise: up(-.08, .22), sag: hang(.62, .30), lift: .14, w: .60, roof: .82, rings: 22, many: 8.6, fill: 2, pack: 1.1, gap: .04 }),
  fir3: l => conifer(l, 71, { bark: BARK.dark, tiles: [2, 1], y0: .11, reach: cone(.188, .76), rise: up(.02, .32), sag: hang(.62, .32), lift: .22, w: .48, roof: .74, rings: 21, many: 10, fill: 1.8, pack: 1.2, gap: .12, bend: .05, flag: .22 }),
  pine1: l => conifer(l, 83, { bark: BARK.red, tiles: [3], y0: .34, reach: u => .135 * Math.pow(Math.max(0, 1 - u), .42) * Math.min(1, .5 + u * 2.2) + .014, rise: u => lerp(-.02, .80, u), sag: () => .10, lift: .50, w: .50, roof: .4, n: 150, pack: 1.0, r: .0105, tip: .6, gap: .08 }),
  pine2: l => conifer(l, 97, { bark: BARK.red, tiles: [3], y0: .15, reach: u => .160 * Math.pow(Math.max(0, 1 - u), .50) * Math.min(1, .6 + u * 1.6) + .014, rise: u => lerp(-.06, .85, u), sag: () => .12, lift: .55, w: .50, roof: .4, n: 170, pack: 1.0, r: .0115, tip: .6, gap: .16, bend: .10, flag: .24 }),
  larch1: l => conifer(l, 103, { bark: BARK.dark, tiles: [4], y0: .10, reach: cone(.165, .74), rise: up(.05, .70), sag: hang(.38, .1), lift: .55, w: .50, roof: .40, rings: 21, many: 9.4, fill: 1.8, pack: 1.2, tip: .01, gap: .05, bend: .05, dark: .45 }),
  larch2: l => conifer(l, 113, { bark: BARK.dark, tiles: [4], y0: .18, reach: cone(.190, .66), rise: up(.0, .60), sag: hang(.42, .1), lift: .60, w: .50, roof: .40, rings: 21, many: 9.8, fill: 2.4, pack: 1.15, tip: .01, gap: .14, bend: .09, flag: .25, dark: .45 }),
  birch1: l => broadleaf(l, 127, { bark: BARK.pale, y0: .28, limbs: 20, el0: .58, reach: u => .27 * (1 - u * .60), sprays: 6, tw: .150 }),
  birch2: l => broadleaf(l, 131, { bark: BARK.pale, y0: .20, limbs: 20, el0: .42, reach: u => .32 * (1 - u * .58), sprays: 6, tw: .165, r: .013 }),
  aspen1: l => broadleaf(l, 139, { bark: BARK.pale, y0: .42, limbs: 22, el0: .40, reach: u => .15 * (1 - u * .45), sprays: 6, tw: .118, r: .0100 }),
  aspen2: l => broadleaf(l, 149, { bark: BARK.pale, y0: .34, limbs: 22, el0: .52, reach: u => .17 * (1 - u * .5), sprays: 6, tw: .122, r: .0095 }),
  beech1: l => broadleaf(l, 151, { bark: BARK.grey, y0: .26, limbs: 20, el0: .52, reach: u => .30 * (1 - u * .52), sprays: 6, tw: .168, r: .0135 }),
  snag1: l => conifer(l, 163, { bark: BARK.grey, tiles: [7], y0: .10, reach: u => .140 * Math.pow(Math.max(0, 1 - u), .45) + .012, rise: u => lerp(-.25, .3, u), sag: () => .2, lift: 0, w: .46, roof: .15, n: 70, pack: 1, flat: 1, top: .92, blunt: .0014, bend: .05, r: .0105, dark: .5 }),
  young1: l => conifer(l, 173, { bark: BARK.dark, tiles: [2, 0], y0: .02, reach: cone(.255, .92), rise: up(.10, .70), sag: hang(.55, .2), lift: .25, w: .50, roof: .74, rings: 14, many: 9.8, fill: 2.6, r: .010, tip: 1.3 }),
};
// Which trees stand where: kind, share, and whether it gathers in groves of its own (above or below zero on a slow noise)
export const WOODS = {
  mammoth: [['pine1', .30, 0], ['pine2', .24, .5], ['fir1', .22, -.7], ['fir3', .14, -.7], ['snag1', .05, 0], ['young1', .05, -.4]],
  laax: [['spruce1', .32, 0], ['spruce2', .24, 0], ['spruce3', .14, 0], ['larch1', .14, .9], ['larch2', .06, .9], ['snag1', .02, 0], ['young1', .08, 0]],
  whistler: [['fir1', .28, 0], ['fir2', .26, -.3], ['fir3', .14, 0], ['spruce1', .13, .4], ['spruce3', .09, .4], ['snag1', .03, 0], ['young1', .07, 0]],
  niseko: [['birch1', .34, .8], ['birch2', .30, .8], ['fir1', .15, -.9], ['spruce2', .10, -.9], ['snag1', .02, 0], ['young1', .09, -.6]],
  jackson: [['fir2', .28, 0], ['fir1', .20, 0], ['spruce2', .16, -.3], ['pine2', .20, .8], ['snag1', .08, .3], ['young1', .08, 0]],
  selector: [['fir2', .28, 0], ['fir1', .20, 0], ['spruce2', .16, -.3], ['pine2', .20, .8], ['snag1', .08, .3], ['young1', .08, 0]],
  baldface: [['fir2', .30, 0], ['fir1', .28, 0], ['spruce2', .20, .3], ['spruce3', .10, .3], ['snag1', .05, 0], ['young1', .07, 0]],
  montana: [['fir1', .28, 0], ['fir2', .24, 0], ['spruce1', .16, .3], ['spruce3', .12, .3], ['snag1', .10, 0], ['young1', .10, 0]],
  aspen: [['aspen1', .30, 1.2], ['aspen2', .22, 1.2], ['spruce2', .18, -.8], ['fir2', .14, -.8], ['spruce1', .10, -.8], ['young1', .06, -.3]],
  livigno: [['larch1', .32, .5], ['larch2', .24, .5], ['pine2', .14, -.3], ['spruce2', .16, -.8], ['spruce1', .08, -.8], ['young1', .06, 0]],
  genting: [['birch1', .34, .8], ['birch2', .16, .8], ['larch1', .22, -.3], ['spruce1', .12, -.9], ['spruce2', .10, -.9], ['young1', .06, 0]],
  timberline: [['fir1', .24, 0], ['fir3', .20, 0], ['spruce3', .20, .4], ['pine2', .08, -.6], ['snag1', .10, 0], ['young1', .18, 0]], // mountain hemlock with its hanging top, silver and subalpine fir, some whitebark pine, and many that died standing
  meadows: [['fir1', .28, 0], ['fir3', .22, 0], ['spruce3', .22, .4], ['fir2', .10, -.3], ['snag1', .03, 0], ['young1', .15, 0]],
  phoenix: [['larch1', .24, .2], ['beech1', .30, .6], ['pine1', .22, -.8], ['pine2', .16, -.8], ['young1', .08, 0]],
  rosa: [['fir1', .30, -.4], ['fir3', .20, -.4], ['beech1', .26, .9], ['spruce1', .16, -.2], ['young1', .08, 0]],
  kamchatka: [['birch1', .38, .6], ['birch2', .46, .6], ['snag1', .05, 0], ['young1', .11, -.5]], // stone birch, bare in winter, and creeping pine
  rishiri: [['birch1', .30, .7], ['birch2', .24, .7], ['fir1', .20, -.8], ['spruce2', .16, -.8], ['young1', .10, 0]],
  baker: [['fir1', .28, 0], ['fir3', .22, 0], ['spruce3', .24, .4], ['fir2', .10, -.3], ['snag1', .04, 0], ['young1', .12, 0]], // mountain hemlock, silver fir and yellow cedar
  brighton: [['fir2', .28, -.4], ['fir1', .20, -.4], ['spruce2', .22, -.3], ['aspen1', .10, 1.2], ['aspen2', .06, 1.2], ['snag1', .05, 0], ['young1', .09, 0]],
  breck: [['pine1', .22, .6], ['pine2', .16, .6], ['spruce2', .26, -.4], ['fir2', .22, -.4], ['snag1', .05, 0], ['young1', .09, 0]], // lodgepole pine below, Engelmann spruce and subalpine fir above
  corvatsch: [['larch1', .34, .5], ['larch2', .26, .5], ['pine2', .24, -.4], ['spruce2', .08, -.8], ['young1', .08, 0]], // larch and Swiss stone pine
  kickinghorse: [['spruce2', .28, 0], ['fir2', .28, 0], ['fir1', .14, 0], ['larch1', .10, .8], ['snag1', .10, .2], ['young1', .10, 0]],
  fieberbrunn: [['spruce1', .36, 0], ['spruce2', .28, 0], ['spruce3', .14, 0], ['larch1', .08, .9], ['snag1', .04, 0], ['young1', .10, 0]],
  hakuba: [['birch1', .34, .7], ['birch2', .24, .7], ['beech1', .16, .7], ['fir1', .12, -.8], ['spruce2', .06, -.8], ['young1', .08, 0]],
  zermatt: [['larch1', .34, .5], ['larch2', .26, .5], ['pine2', .26, -.4], ['spruce2', .06, -.8], ['young1', .08, 0]], // larch and Swiss stone pine up to the highest tree line of the Alps
  valdisere: [['spruce1', .24, -.3], ['spruce2', .20, -.3], ['larch1', .24, .7], ['larch2', .12, .7], ['pine2', .12, .2], ['young1', .08, 0]],
  stanton: [['spruce1', .36, 0], ['spruce2', .28, 0], ['spruce3', .16, 0], ['larch1', .06, .9], ['pine2', .04, .5], ['snag1', .02, 0], ['young1', .08, 0]],
  gardena: [['spruce1', .30, -.2], ['spruce2', .26, -.2], ['spruce3', .16, -.2], ['larch1', .06, .6], ['pine2', .14, .6], ['young1', .08, 0]],
  hemsedal: [['birch1', .26, .8], ['birch2', .22, .8], ['spruce2', .22, -.7], ['spruce1', .14, -.7], ['pine1', .08, -.3], ['young1', .08, 0]], // mountain birch above, spruce and pine below
  vail: [['spruce2', .24, -.5], ['fir2', .18, -.5], ['pine1', .18, -.1], ['aspen1', .16, 1.2], ['aspen2', .12, 1.2], ['snag1', .04, 0], ['young1', .08, 0]],
  bigsky: [['pine1', .22, .5], ['pine2', .20, .5], ['fir2', .22, -.4], ['spruce2', .18, -.4], ['snag1', .09, .2], ['young1', .09, 0]], // lodgepole and whitebark pine, subalpine fir, Engelmann spruce
  stowe: [['birch1', .22, .7], ['birch2', .10, .7], ['beech1', .24, .7], ['fir1', .18, -.7], ['fir2', .10, -.7], ['spruce2', .08, -.7], ['young1', .08, 0]], // northern hardwoods below, balsam fir and red spruce above
  catedral: [['beech1', .74, .1], ['birch2', .10, .6], ['snag1', .08, .2], ['young1', .08, -.5]], // lenga, a southern beech that stands bare in winter
  treble: [['beech1', .50, .4], ['pine1', .20, -.6], ['pine2', .20, -.6], ['young1', .10, 0]],
  gulmarg: [['fir2', .30, -.2], ['fir1', .26, -.2], ['pine1', .10, .5], ['spruce2', .10, -.3], ['birch1', .10, 1.2], ['snag1', .05, 0], ['young1', .09, 0]], // West Himalayan fir and blue pine, birch at the tree line
  solden: [['spruce1', .24, -.4], ['spruce2', .20, -.4], ['larch1', .18, .6], ['larch2', .10, .6], ['pine2', .20, .5], ['young1', .08, 0]], // spruce below, larch and Swiss stone pine above
  lesarcs: [['spruce1', .32, -.2], ['spruce2', .26, -.2], ['spruce3', .12, -.2], ['larch1', .16, .8], ['pine2', .06, .5], ['young1', .08, 0]],
  snowbird: [['fir2', .28, -.3], ['fir1', .20, -.3], ['spruce2', .24, -.2], ['pine1', .06, .5], ['aspen1', .08, 1.2], ['snag1', .05, 0], ['young1', .09, 0]],
  sunshine: [['fir2', .32, -.2], ['spruce2', .28, -.2], ['larch1', .14, .9], ['pine1', .10, .3], ['snag1', .07, 0], ['young1', .09, 0]], // subalpine fir and Engelmann spruce, Lyall's larch at the tree line
  nozawa: [['beech1', .50, -.2], ['birch1', .20, .7], ['birch2', .14, .7], ['fir1', .08, .5], ['young1', .08, 0]], // beech, and Maries' fir with birch near the top
  other: [['spruce1', .30, 0], ['spruce2', .22, 0], ['fir1', .20, -.3], ['fir2', .12, -.3], ['spruce3', .08, .3], ['young1', .08, 0]],
};
const mem = new Map();
export function shapeOf(name, lod) { const k = name + lod; if (!mem.has(k)) mem.set(k, KINDS[name](lod)); return mem.get(k); }
