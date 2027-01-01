// Contest venues. Built courses are "lines": graded strips of snow laid over the real terrain, described the way a course
// builder would: a start point, a direction and a list of slopes. Backcountry venues keep the natural ground.
// Terrain, line, length and drop follow the survey and published figures where they exist; feature positions are our reading.
import { clamp, rng } from './util.js';
const D = Math.PI / 180;
export const J = (h, ang, gap, land, w = 6, skew = 0) => ({ h, ang, gap, land, w, ...(skew ? { skew } : {}) });

// slope: [[metres along the ground, degrees], ...]. Items: [type, metres from the start, offset to the right, params, turn in degrees]
export class Line {
  constructor(o) {
    Object.assign(this, { w: 40, r: 5, items: [], runs: [] }, o); const h = this.h = (o.deg || 0) * D; this.sx = Math.sin(h); this.sz = -Math.cos(h); this.L = o.slope.reduce((a, q) => a + q[0], 0);
    const n = Math.ceil(this.L) + 1, S = new Float64Array(n); let i = 0, end = o.slope[0][0]; for (let s = 0; s < n; s++) { while (s >= end && i < o.slope.length - 1) end += o.slope[++i][0]; S[s] = Math.tan(o.slope[i][1] * D); }
    for (let p = 0; p < 2; p++) { const c = S.slice(), r = this.r; for (let s = 0; s < n; s++) { let t = 0; for (let k = -r; k <= r; k++) t += c[clamp(s + k, 0, n - 1)]; S[s] = t / (2 * r + 1); } } this.P = new Float64Array(n); for (let s = 1; s < n; s++) this.P[s] = this.P[s - 1] - S[s - 1]; this.drop = -this.P[n - 1]; this.y0 = o.y0 ?? null;
  }
  at(s, u = 0) { return [this.x + this.sx * s - this.sz * u, this.z + this.sz * s + this.sx * u]; }
  local(x, z) { const a = x - this.x, b = z - this.z; return [a * this.sx + b * this.sz, -a * this.sz + b * this.sx]; }
  y(s) { const q = clamp(s, 0, this.P.length - 1.001), i = q | 0; return this.y0 + this.P[i] + (this.P[i + 1] - this.P[i]) * (q - i); }
  edge(s, u) { return Math.max(Math.abs(u) - this.w / 2, -s, s - this.L); } // under zero inside
  build() { return this.items.map(([t, s, u, p = {}, turn = 0]) => { const [x, z] = this.at(s, u); return { t, x: +x.toFixed(2), z: +z.toFixed(2), r: +(this.h + turn * D).toFixed(4), p }; }); }
}
const lines = L => L.map(o => new Line(o)), laid = L => () => L.flatMap(l => l.build());
const flagsAt = (from, to, u, step = 60) => { const o = []; for (let s = from; s <= to; s += step) o.push(['flags', s, 0, { w: u }]); return o; };
const venue = (L, spec) => { const l = lines(L); return { lines: l, spec: { groom: { width: 0, smooth: 40, x0: 0 }, ...spec, spawn: spawnOf(l[0], l[0].runs[0]), layout: laid(l) } }; };
const spawnOf = (l, r) => { const [x, z] = l.at(r.from ?? 9, r.u || 0); return { x, z, h: l.h }; };
const pipe = (from, len, h, w, ang = 83, flat = 5) => [['gate', 1, 0, { w: 6 }], ['pipe', from, 0, { h, w, len, ang, flat }]];
const PIPE = { w: 58, r: 4 };

// A slopestyle line: a start ramp and rail sections, then jumps. Each jump gets a flatter deck and a long steep landing, and the
// ground between them takes up whatever slope is left, so the length and drop of the course stay as published.
// How that drop is shared out between the rails and the jumps is a shaper's speed check: on snow that drags like the real thing every table has to be cleared standing up with a pop, and not overshot by much by someone who stays low. The run-in of a Big Air is a tower built on the slope (`y0` is its top), with a gentle platform to start from and the steep ramp below it: on more than 28 degrees a rider is put down across the hill (`wayOff` in cliff.js).
// A jump is a tabletop unless its `type` says otherwise, and so is whatever stands beside it (`side`). One without a height is a stretch of plain slope: what stands on it (`also`) is measured from its top end, and beside a jump from the edge of the deck.
const reach = (h, a) => h * Math.sin(a * D) / (1 - Math.cos(a * D));
const hill = (k, land) => ({ h: k.h, ang: k.ang, gap: k.gap, top: k.top ?? +(k.h * .72).toFixed(1), land, w: k.w });
const TAKEOFF = { kicker: (k, land) => J(k.h, k.ang, k.gap, land, k.w, k.skew || 0), gapjump: hill, stepup: hill, lip: k => ({ h: k.h, ang: k.ang, w: k.w }), hip: k => ({ h: k.h, ang: k.ang, w: k.w, len: k.gap, land: 27 }) }; // a `lip` has nothing behind it but the edge of the deck: a step-down. A `hip` fills the deck: straight over it is a tabletop, to either side its flank is the landing
function style({ top, jumps, out, items, ...o }) {
  const slope = [...top], it = [...items]; let s = top.reduce((a, q) => a + q[0], 0);
  for (const c of jumps) {
    if (!c.h) { slope.push([c.len, c.deg]); for (const [t0, d, ...q] of c.also) it.push([t0, s + d, ...q]); s += c.len; continue; }
    const { type, len, deg, h, ang, gap, u = 0, w = 9, skew = 0, land = 9, ln = 29, ld = 29, pre = 20, side = [], also = [] } = c, deck = reach(h, ang) + gap, t = q => Math.tan(q * D), rest = len - deck - ln, a = Math.atan((len * t(deg) - deck * t(4) - ln * t(ld)) / rest) / D, knuckle = s + pre + deck;
    slope.push([pre, a], [deck, 4], [ln, ld], [rest - pre, a]);
    for (const k of [{ type, h, ang, gap, top: c.top, u, w, skew }, ...side]) { const K = k.type || 'kicker'; it.push([K, +(knuckle - k.gap - reach(k.h, k.ang)).toFixed(1), k.u, TAKEOFF[K](k, k.land ?? land)]); } for (const [t0, d, ...q] of also) it.push([t0, knuckle + d, ...q]); s += len;
  }
  return { ...o, gate: top.reduce((a, q) => a + q[0], 0), slope: [...slope, out], items: it };
}

export { lines, laid, flagsAt, pipe, PIPE, style }; // a place in src/places can have a park as well

// scattered natural and hand-built features down a fall line; the same every time
function scatter(seed, zones) {
  const r = rng(seed), o = [], R = (a, b) => a + (b - a) * r(), f = (v, d = 1) => +v.toFixed(d);
  for (const [z0, z1, step, mix, spread] of zones) { let side = 1; for (let z = z0; z > z1; z -= step * R(.8, 1.2)) { const n = r() < .55 ? 2 : 1; for (let k = 0; k < n; k++) { side = -side; const t = mix[r() * mix.length | 0], u = k || t === 'rock' ? side * R(7, spread) : side * R(0, 6), q = z - k * R(2, 7);
    const p = t === 'deck' ? { h: f(R(1.4, 3.2)), w: f(R(3, 5.5)), len: f(R(6, 10)) } : t === 'log' ? { len: f(R(8, 16)), h0: f(R(.4, .6), 2), h1: f(R(.7, 1.3), 2), w: .45 } : t === 'lip' ? { h: f(R(1, 1.9)), ang: Math.round(R(19, 26)), w: f(R(5, 8)) } : t === 'rock' ? { s: f(R(3, 5.5)), flat: .75, seed: 1 + (r() * 19 | 0) } : t === 'spine' ? { h: f(R(1.8, 2.8)), ang: 50, len: Math.round(R(18, 32)) } : { h: f(R(2, 3)), ang: 48, len: Math.round(R(16, 26)) };
    if (t === 'pillow') { const c = 2 + (r() * 3 | 0); for (let i = 0; i < c; i++) o.push([t, +(q - i * R(4.5, 6.5)).toFixed(1), f(u + R(-3.6, 3.6)), { h: f(R(1.3, 2.9)), w: f(R(4, 8)), len: f(R(4, 7.5)) }, Math.round(R(-25, 25))]); continue; }
    o.push([t, Math.round(q), f(t === 'bank' ? Math.min(Math.abs(u), 12) + 4 : u), p, t === 'rock' ? 0 : Math.round(R(-8, 8))]); } } }
  // Stagger adjacent log rides so the second ramp doesn't sit beside the
  // first log's exit. Leave space for the board to turn after dropping off.
  const logs = [];
  for (const item of o) if (item[0] === 'log') {
    const [, z, u] = item;
    for (const [, start, x, p] of logs) {
      if (start - z < p.len + 4 && Math.abs(u - x) < 5) item[2] = x + (u >= x ? 7 : -7);
    }
    logs.push(item);
  }
  return o;
}
const P = 'pillow', K = 'deck', G = 'log', C = 'lip', R = 'rock', B = 'bank', S = 'spine';

export const VENUES = place => ({
  baldface: {
    name: 'Baldface, Red Bull Supernatural', own: true, set: 'wild', region: 'Selkirk Mountains, British Columbia', elev: [2168, 1656], level: 3, lat: 49.6,
    blurb: 'Travis Rice’s 2012 course: pillows at the top, wooden platforms and log rides hidden in the trees, big kickers in the middle.',
    runs: [{ name: 'Top to bottom', sub: 'Pillow faces, platforms, four big kickers, then logs to the creek', z: 798, end: -185, hits: 6 }],
    spec: { groom: { width: 0, smooth: 40, x0: 0 }, rough: 1.6, powder: .97, ice: 0, trees: { density: .7, line: 2420, size: 1.15 }, spawn: { z: 798 }, env: { hour: 10, cloud: .4, haze: 1.1, wind: 1.2, snow: .12, valley: .3, seed: .42 },
      layout: place([...scatter(14, [[768, 550, 10, [P, P, P, P, K, R], 28], [545, 420, 14, [K, K, P, G], 26], [90, -170, 9, [K, G, C, G, B], 24]]),
        [C, 385, -4, { h: 1.8, ang: 22, w: 9 }], [C, 300, 5, { h: 1.9, ang: 22, w: 9 }], [K, 298, -9, { h: 2.6, w: 5, len: 9 }], [C, 212, -5, { h: 2.2, ang: 24, w: 10 }], [C, 128, 3, { h: 2, ang: 23, w: 10 }], [B, 170, 14, { h: 3, ang: 50, len: 26 }]]) },
  },
  selector: {
    name: 'Jackson Hole, Natural Selection', own: true, set: 'wild', region: 'Wyoming, USA', elev: [2734, 2068], level: 3, lat: 43.6,
    blurb: 'The glades under the Teton lift, with hand-built takeoffs, logs and pillows between the trunks. Pick a line and link it.',
    runs: [{ name: 'Top to bottom', sub: 'Over sixty takeoffs, logs and pillows between the trees', z: 892, end: -640, hits: 6 }],
    spec: { groom: { width: 0, smooth: 40, x0: 0 }, rough: 1.5, powder: .93, ice: .02, trees: { density: .62, line: 3150, size: 1.1 }, spawn: { z: 892 }, env: { hour: 15, cloud: .16, haze: .8, wind: 1.6, snow: 0, valley: .25, seed: .3 },
      layout: place(scatter(36, [[862, 520, 22, [C, G, P, K, B], 30], [500, 60, 21, [C, K, P, P, G, B], 30], [40, -620, 26, [C, C, G, K, S, B], 26]])) },
  },
  montana: {
    name: 'Revelstoke, Natural Selection', own: true, set: 'wild', region: 'British Columbia, Canada', elev: [2290, 1761], level: 3, lat: 50.95,
    blurb: 'Montana Bowl, above the resort in the Selkirks. Almost nothing is built here: spines, rocks, wind lips and very deep snow.',
    runs: [{ name: 'Ridge to valley', sub: 'Natural terrain with a few shaped takeoffs', z: 880, end: -900, hits: 6 }],
    spec: { groom: { width: 0, smooth: 40, x0: -75 }, rough: 2.1, powder: .95, ice: 0, trees: { density: .34, line: 2090, size: 1.05 }, spawn: { z: 880 }, env: { hour: 14.3, cloud: .24, haze: .7, wind: 2.4, snow: 0, valley: .3, seed: .68 },
      layout: place(scatter(47, [[838, 480, 31, [S, R, C, P, R], 58], [440, 0, 30, [P, S, C, B, R], 44], [-40, -860, 40, [P, C, B, G, S], 26]])) },
  },
  aspen: {
    name: 'Buttermilk, X Games Aspen', own: true, set: 'x', region: 'Colorado, USA', elev: [2527, 2403], level: 2, lat: 39.2,
    blurb: 'Home of the winter X Games since 2002. A 173 m SuperPipe with 6.7 m walls, the slopestyle line, Big Air and Knuckle Huck.',
    ...venue([
      style({ x: 25, z: 420, deg: 0, w: 40, top: [[18, 23], [150, 12.66]], out: [72, 5], jumps: [{ len: 88, deg: 14.6, h: 3, ang: 31, gap: 16, u: -8, w: 8, side: [{ h: 2.2, ang: 27, gap: 12, u: 9, w: 6 }] }, { len: 90, deg: 16.1, h: 3.4, ang: 32, gap: 18, u: -8, w: 8, side: [{ h: 2.6, ang: 29, gap: 16, u: 9, w: 6 }] }, { len: 92, deg: 15.15, h: 3.7, ang: 32, gap: 20 }], runs: [{ name: 'Slopestyle', sub: '518 m. Three rail sections, then three jumps', end: 478, hits: 6 }],
        items: [['gate', 1, 0, { w: 6 }], ['kink', 44, -12, { len: 14, h0: 1.4, h1: .5, w: .1 }], ['box', 46, 0, { len: 9, w: .5, h0: .5, h1: .5 }], ['rail', 45, 11, { len: 12, h0: .9, h1: .6 }], ['cannon', 88, -11, { len: 8, h0: .4, h1: 2.1 }], ['rainbow', 90, 1, { len: 10, rise: 1.3, h0: .4, w: .1 }], ['curve', 88, 11, { len: 13, bend: -19, h0: .7, w: .1 }], ['wallride', 130, -13, { h: 3.2, ang: 62, len: 9 }, -90 + 90], ['rail', 130, -1, { len: 14, h0: 1.2, h1: .7 }], ['kink', 131, 11, { len: 15, h0: 1.8, h1: .5, w: .1 }], ...flagsAt(60, 180, 37)] }),
      { ...PIPE, x: -153, z: 205, deg: 24.1, slope: [[32, 23], [174, 15.8], [44, 4.5]], runs: [{ name: 'SuperPipe', sub: '173 m long, 20 m wide, 6.7 m walls', end: 206, hits: 6 }], items: pipe(32, 175, 6.7, 20) },
      { x: 170, z: 330, deg: 0, w: 46, r: 3, y0: 2504.1, slope: [[14, 24], [30, 33.5], [38, 3.5], [44, 31], [52, 2.5]], runs: [{ name: 'Big Air', sub: 'One jump, 23 m from lip to landing', u: -10, end: 134, hits: 1 }, { name: 'Knuckle Huck', sub: 'Skip the jump and flip off the roll below it', u: 11, end: 134, hits: 1 }],
        items: [['gate', 1, -10, { w: 6 }], ['kicker', 47, -10, J(4, 32, 21, 9, 8)], ['flags', 78, 11, { w: 14 }], ['flags', 60, 11, { w: 14 }]] },
    ], { rough: .7, powder: .4, ice: .16, trees: { density: .42, line: 3300, size: .95 }, env: { hour: 14.6, cloud: .2, haze: .8, wind: 1, snow: 0, seed: .11 } }),
  },
  livigno: {
    name: 'Livigno, Milano Cortina 2026', own: true, set: 'oly', region: 'Lombardy, Italy', elev: [1980, 1815], level: 2, lat: 46.54,
    blurb: 'The snow park on the Mottolino side of the valley. Slopestyle, halfpipe and big air at their official sizes, all finishing side by side.',
    ...venue([
      style({ x: 0, z: 445, deg: 0, w: 44, y0: 1980, top: [[16, 24], [200, 15.59]], out: [73, 6], jumps: [{ len: 108, deg: 16.07, h: 3.6, ang: 32, gap: 20, u: -9, w: 8, side: [{ h: 2.9, ang: 29, gap: 17, u: 10, w: 7 }] }, { len: 114, deg: 14.4, h: 4, ang: 33, gap: 21, u: -9, w: 8, side: [{ h: 3.3, ang: 30, gap: 19.5, u: 10, w: 7 }] }, { len: 118, deg: 15.95, h: 4.4, ang: 33, gap: 23, w: 10 }], runs: [{ name: 'Slopestyle', sub: '650 m, 165 m drop. Three rail sections, then three jumps', end: 596, hits: 6 }],
        items: [['gate', 1, 0, { w: 6 }], ['kink', 42, -13, { len: 16, h0: 1.7, h1: .5, w: .1 }], ['box', 46, -2, { len: 12, w: .6, h0: .6, h1: .6 }], ['rail', 44, 11, { len: 15, h0: 1, h1: .7 }], ['rainbow', 100, -12, { len: 12, rise: 1.6, h0: .4, w: .1 }], ['cannon', 104, 0, { len: 9, h0: .4, h1: 2.4 }], ['curve', 100, 11, { len: 16, bend: -22, h0: .7, w: .1 }], ['roof', 158, -9, { len: 10, h0: 1.9, w: .5 }], ['rail', 160, 3, { len: 18, h0: 1.4, h1: .7 }], ['kink', 160, 13, { len: 16, h0: 1.9, h1: .5, w: .1 }], ...flagsAt(70, 210, 40, 70)] }),
      { ...PIPE, w: 62, x: -150, z: 330, deg: 0, slope: [[40, 23], [221, 17], [40, 5]], runs: [{ name: 'Halfpipe', sub: '220 m long, 22 m wide, 7.2 m walls', end: 262, hits: 6 }], items: pipe(39, 220, 7.2, 22) },
      { x: -268, z: 445, deg: 0, w: 38, r: 3, y0: 2044.4, slope: [[14, 24], [32, 37], [42, 3], [46, 32], [82, 2]], runs: [{ name: 'Big air', sub: '225 m course with a single jump', end: 146, hits: 1 }], items: [['gate', 1, 0, { w: 6 }], ['kicker', 48, 0, J(4.5, 32, 24, 9, 9)], ['flags', 80, 0, { w: 14 }]] },
    ], { rough: .7, powder: .4, ice: .14, trees: { density: .22, line: 2150, size: .9 }, env: { hour: 8.8, cloud: .14, haze: .8, wind: 1, snow: 0, seed: .27 } }),
  },
  genting: {
    name: 'Genting Snow Park, Beijing 2022', own: true, set: 'oly', region: 'Zhangjiakou, China', elev: [2054, 1874], level: 3, lat: 40.96,
    blurb: 'The course with its own Great Wall. A watchtower to slide in the second section, two angled kickers, then a five metre final jump.',
    ...venue([
      style({ x: 0, z: 425, deg: 0, w: 48, y0: 2054, top: [[16, 24], [95, 20], [135, 15.38]], out: [70, 5], jumps: [{ len: 112, deg: 16.1, h: 3.4, ang: 32, gap: 18.5, u: -10, w: 7, skew: 12, side: [{ h: 3.4, ang: 32, gap: 18.5, u: 10, w: 7, skew: -12 }] }, { len: 116, deg: 15.8, h: 3.8, ang: 32, gap: 21.5, w: 8, also: [['quarter', -24, -18, { h: 4.2, ang: 72, w: 9 }, -28], ['quarter', -24, 18, { h: 4.2, ang: 72, w: 9 }, 28]] }, { len: 120, deg: 12.9, h: 5, ang: 35, gap: 20, w: 10 }], runs: [{ name: 'Slopestyle', sub: 'Three rail sections behind the wall, then three jumps', end: 632, hits: 6 }],
        items: [['gate', 1, 0, { w: 6 }], ['wall', 14, -29, { len: 60, h: 3.2 }], ['wall', 76, -29, { len: 60, h: 3.2 }], ['wall', 138, -29, { len: 60, h: 3.2 }], ['wall', 200, -29, { len: 60, h: 3.2 }],
          ['rail', 46, -15, { len: 10, h0: .7, h1: .7 }], ['kink', 45, -7.5, { len: 15, h0: 1.6, h1: .5, w: .1 }], ['box', 48, 0, { len: 10, w: .6, h0: .5, h1: .5 }], ['rainbow', 47, 7.5, { len: 10, rise: 1.3, h0: .4, w: .1 }], ['rail', 46, 15, { len: 14, h0: 1.1, h1: .6 }],
          ['kink', 120, -16, { len: 16, h0: 1.8, h1: .5, w: .1 }], ['roof', 124, -6, { len: 12, h0: 2.3, w: .5 }], ['rail', 122, 3, { len: 16, h0: 1.2, h1: .7 }], ['cannon', 122, 10, { len: 9, h0: .4, h1: 2.3 }], ['curve', 120, 17, { len: 15, bend: -20, h0: .7, w: .1 }],
          ['wallride', 196, -17, { h: 3.4, ang: 62, len: 10 }], ['rail', 194, -5, { len: 18, h0: 1.5, h1: .7 }], ['box', 194, 5, { len: 12, w: .45, h0: .8, h1: .8 }], ['kink', 194, 15, { len: 17, h0: 2, h1: .5, w: .1 }]] }),
      { ...PIPE, x: 160, z: 300, deg: 0, slope: [[38, 23], [200, 16.8], [38, 5]], runs: [{ name: 'Halfpipe', sub: '200 m long, 6.7 m walls', end: 240, hits: 6 }], items: pipe(37, 200, 6.7, 20) },
    ], { rough: .8, powder: .22, ice: .26, trees: { density: .3, line: 2400, size: .75 }, env: { hour: 8.9, cloud: .06, haze: .9, wind: 3.4, snow: 0, seed: .83 } }),
  },
  phoenix: {
    name: 'Phoenix Park, PyeongChang 2018', own: true, set: 'oly', region: 'Gangwon, South Korea', elev: [856, 693], level: 2, lat: 37.58,
    blurb: 'Sections with a choice at every turn, and jumps with side takeoffs that throw you across the fall line. Cold, dry, firm snow.',
    ...venue([
      style({ x: 200, z: 385, deg: 0, w: 46, y0: 856, top: [[16, 24], [200, 12.51]], out: [84, 6], jumps: [{ len: 120, deg: 17.2, h: 3.5, ang: 32, gap: 18, u: 9, w: 8, side: [{ h: 3.3, ang: 31, gap: 16.5, u: -11, w: 7, skew: 10 }] }, { len: 124, deg: 15, h: 3.9, ang: 33, gap: 20.5, u: -9, w: 8, side: [{ h: 3.4, ang: 31, gap: 19, u: 11, w: 7, skew: -10 }] }, { len: 126, deg: 14.7, h: 4.6, ang: 34, gap: 20.5, w: 10 }], runs: [{ name: 'Slopestyle', sub: '690 m, 163 m drop. Three rail sections, then three jumps', end: 640, hits: 6 }],
        items: [['gate', 1, 0, { w: 6 }], ['kink', 44, -15, { len: 15, h0: 1.6, h1: .5, w: .1 }], ['rail', 46, -5, { len: 12, h0: .9, h1: .6 }], ['box', 46, 5, { len: 9, w: .6, h0: .5, h1: .5 }], ['rainbow', 46, 14, { len: 10, rise: 1.3, h0: .4, w: .1 }], ['quarter', 100, -18, { h: 3.2, ang: 68, w: 9 }, -30], ['cannon', 104, -5, { len: 9, h0: .4, h1: 2.2 }], ['rail', 104, 5, { len: 15, h0: 1.2, h1: .7 }], ['curve', 104, 14, { len: 15, bend: -20, h0: .7, w: .1 }], ['kink', 164, -14, { len: 17, h0: 1.9, h1: .5, w: .1 }], ['roof', 164, -3, { len: 11, h0: 2, w: .5 }], ['wallride', 168, 15, { h: 3, ang: 60, len: 9 }]] }),
      { ...PIPE, x: -332, z: -132, deg: 22.5, slope: [[34, 23], [191, 16.4], [36, 5]], runs: [{ name: 'Halfpipe', sub: '190 m long, 6.7 m walls', end: 227, hits: 6 }], items: pipe(33, 190, 6.7, 20) },
    ], { rough: .8, powder: .28, ice: .24, trees: { density: .5, line: 1500, size: .8 }, env: { hour: 8.7, cloud: .1, haze: 1.1, wind: 2.6, snow: 0, seed: .57 } }),
  },
  rosa: {
    name: 'Rosa Khutor, Sochi 2014', own: true, set: 'oly', region: 'Krasnodar Krai, Russia', elev: [1190, 1043], level: 2, lat: 43.65,
    blurb: 'Where slopestyle made its Olympic debut. Three rail sections and three kickers that grow on the way down, in soft Caucasus snow.',
    ...venue([
      style({ x: -90, z: 325, deg: -12.7, w: 44, y0: 1190, top: [[16, 24], [180, 10.4]], out: [74, 5.5], jumps: [{ len: 112, deg: 17.85, h: 3.2, ang: 31, gap: 17 }, { len: 116, deg: 15.07, h: 3.9, ang: 33, gap: 21 }, { len: 120, deg: 15.05, h: 4.6, ang: 34, gap: 22.5, w: 10 }], runs: [{ name: 'Slopestyle', sub: '635 m, 147 m drop. Three rail sections, then three jumps', end: 588, hits: 6 }],
        items: [['gate', 1, 0, { w: 6 }], ['rail', 44, -12, { len: 12, h0: .8, h1: .6 }], ['box', 46, 0, { len: 10, w: .6, h0: .5, h1: .5 }], ['kink', 44, 12, { len: 15, h0: 1.6, h1: .5, w: .1 }], ['rainbow', 98, -11, { len: 11, rise: 1.4, h0: .4, w: .1 }], ['rail', 98, 0, { len: 16, h0: 1.3, h1: .7 }], ['cannon', 100, 11, { len: 8, h0: .4, h1: 2 }], ['wallride', 152, -14, { h: 3, ang: 60, len: 9 }], ['kink', 152, -3.5, { len: 16, h0: 1.8, h1: .5, w: .1 }], ['roof', 152, 12, { len: 10, h0: 1.8, w: .5 }]] }),
      { ...PIPE, x: 274, z: 49, deg: -56.8, slope: [[32, 23], [191, 16.2], [36, 5]], runs: [{ name: 'Halfpipe', sub: '190 m long, 6.7 m walls', end: 225, hits: 6 }], items: pipe(31, 190, 6.7, 20) },
    ], { rough: 1, powder: .5, ice: .1, trees: { density: .5, line: 1900, size: 1.1 }, env: { hour: 10, cloud: .3, haze: 1.2, wind: 1, snow: 0, valley: .25, seed: .91 } }),
  },
});
export const SETS = [[undefined, 'Mountains', 'Our own parks and wild lines on real mountains.'], ['wild', 'Backcountry contests', 'Where Red Bull Supernatural and the Natural Selection Tour were held.'], ['big', 'Big mountains', 'Real faces around the world, from survey data down to one metre.'], ['x', 'X Games', null], ['oly', 'Olympic courses', 'Snowboard venues of the last four Winter Games.']];

// the events held at a place, with a start and a finish
export function runsOf(L, pathX) {
  const free = L?.runs?.[0]?.pts, laned = !L?.lines ? [] : L.lines.flatMap(l => l.runs.map(r => ({ ...r, line: l, start: spawnOf(l, r), done: (x, z) => { const [s, u] = l.local(x, z); return s > r.end && s < l.L + 60 && Math.abs(u) < l.w / 2 + 20; }, along: k => l.at(k * l.L), k: (x, z) => clamp(l.local(x, z)[0] / l.L) }))); if (L?.lines && !free) return laned; // a place with free lines and graded ones shows the free ones first
  if (free) return [...L.runs, ...L.set === 'big' ? [{ name: 'Freeride', sub: 'Any line you like, judged from below', free: true, w: 999, hits: 1, ...(L.gate || { pts: L.runs[0].pts }) }] : []].map(r => { // lines down a face: { name, sub, pts: [[x, z], ...] from the top to the finish, h: heading at the start, w: width of the finish, hits }
    const P = r.pts, n = P.length, A = [0]; for (let i = 1; i < n; i++) A.push(A[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const len = A[n - 1], end = P[n - 1], w = r.w || 120;
    const near = (x, z) => { let b = 1e9, s = 0; for (let i = 1; i < n; i++) { const [ax, az] = P[i - 1], dx = P[i][0] - ax, dz = P[i][1] - az, l = A[i] - A[i - 1], t = clamp(((x - ax) * dx + (z - az) * dz) / (l * l)), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d < b) { b = d; s = A[i - 1] + l * t; } } return s; };
    return { ...r, len, start: { x: P[0][0], z: P[0][1], h: r.h ?? Math.atan2(P[1][0] - P[0][0], P[0][1] - P[1][1]) }, done: (x, z) => z < end[1] && Math.abs(x - end[0]) < w, along: k => { const s = clamp(k) * len; let i = 1; while (i < n - 1 && A[i] < s) i++; const t = clamp((s - A[i - 1]) / (A[i] - A[i - 1])); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t]; }, k: (x, z) => near(x, z) / len }; }).concat(laned);
  if (L?.runs) return L.runs.map(r => { const X = z => !pathX ? 0 : pathX[clamp(z + 1024 | 0, 0, 2047)], a = r.z + 20, b = r.end - 30; return { ...r, start: { x: X(r.z), z: r.z }, done: (x, z) => z < r.end, along: k => { const z = a + (b - a) * k; return [X(z), z]; }, k: (x, z) => clamp((a - z) / (a - b)) }; });
  return [];
}
