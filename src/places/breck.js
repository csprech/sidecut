// Breckenridge, Colorado: Peak 8 from the top of the Colorado chair down to the base, with the Freeway park and its pipe, where the Dew Tour was held for years.
// Lifts and runs follow OpenStreetMap, projected into the field; the ground is the 1 m survey. The pipe stands between the earth walls that the survey shows there, 42 m from crest to crest and sixteen degrees steep. The jump line beside it is our reading.
import { lines, laid, style, pipe, PIPE } from '../venues.js';
import { lips } from './lips.js';
const park = [
  style({ x: 322, z: 150, deg: -3, w: 34, top: [[14, 12], [90, 9]], out: [50, 11], runs: [{ name: 'Freeway', sub: 'Long rails, then a step-up, two low tables, a gap jump and a table of 18 m', end: 515, hits: 6 }],
    jumps: [{ len: 90, deg: 13.3, type: 'stepup', h: 1.8, ang: 34, gap: 8, top: 2.8, u: -7, w: 7, ln: 26, ld: 26, pre: 12, side: [{ h: .8, ang: 14, gap: 10, u: 10, w: 5 }] },
      { len: 46, deg: 10.8, h: 1.2, ang: 16, gap: 12, u: -2, w: 9, ln: 15, ld: 23, pre: 5 }, { len: 46, deg: 11.3, h: 1.1, ang: 15, gap: 14, u: -2, w: 9, ln: 17, ld: 23, pre: 5 },
      { len: 98, deg: 12.3, type: 'gapjump', h: 1.8, ang: 20, gap: 11, top: 1.2, u: -4, w: 8, ln: 36, ld: 27, pre: 12, also: [['fin', -17, 11, { h: 1.5, ang: 46, len: 15 }]] },
      { len: 104, deg: 14, h: 2.8, ang: 28, gap: 17.5, w: 9, ln: 28, ld: 29, pre: 14 }],
    items: [['kink', 34, -11, { kinks: 2, len: 14, h0: 1.3, h1: .45, w: .3 }], ['updown', 34, 0, { len: 12, h0: .45, rise: .9, flat: 4, w: .1 }], ['twin', 34, 11, { len: 12, h0: .6, h1: .6 }], ['gaprail', 74, -11, { len: 14, gap: 2.25, h0: .8, h1: .5, w: .1 }], ['wave', 74, 0, { len: 14, h0: .4, rise: .5, n: 2, w: .1 }], ['cannon', 76, 11, { len: 7, h0: .35, h1: 1.9 }]] }),
  { ...PIPE, x: 397, z: -160, deg: -13.7, slope: [[36, 19], [134, 16.2], [30, 9]], runs: [{ name: 'Superpipe', sub: '130 m between walls of 6.7 m', end: 178, hits: 6 }], items: pipe(36, 132, 6.7, 20) },
];
const SPRING = [[77, 962], [50, 842], [103, 599], [114, 572], [206, 463], [277, 295], [264, 250], [145, 116], [73, -20], [52, -384], [3, -641], [-7, -855]];
const hits = [[60, 700, 5, 1, 8, 8], [-58, 387, 0, 1.2, 9, 9], [-25, 560, 0, 1.1, 8, 9], [-128, 30, 0, 1.2, 9, 9], [-92, 176, 10, 1.1, 8, 8], [-150, -60, 20, 1, 8, 8], [60, -200, 0, 1, 7, 9]];
export default place => { const L = lines(park); return {
  name: 'Breckenridge', region: 'Colorado, USA', elev: [3438, 3050], level: 1, lat: 39.4762, lon: -106.0755, tz: 'America/Denver', climate: 'continental', kind: 'park', lines: L,
  blurb: 'Peak 8, one of the first hills in the Rockies that let snowboards on the lift, and long the home of the Dew Tour. Dry snow at 3,400 m, wide cord down the middle, a jump line and a pipe under the chair.',
  drops: [{ id: 'colorado', name: 'Colorado SuperChair', x: 10, z: 1000, yaw: 0, foot: 1, note: 'The top, 3,430 m' }, { id: 'five', name: '5-Chair', x: 300, z: 172, yaw: 0, foot: 1, note: 'For laps in the park' }, { id: 'gate', name: 'Above Boreas', x: -202, z: 391, yaw: 10, foot: 1, note: 'Into the trees' }],
  card: [396, -140, -12, -12, 12],
  runs: [
    { name: 'Springmeier', sub: 'The groomed way from the very top to the base', pts: SPRING, hits: 3, w: 90 },
    { name: 'Spruce', sub: 'Straight down between the trees', pts: [[4, 891], [-25, 810], [-58, 387], [-55, 147], [-32, 65], [-53, -17], [-75, -113], [-64, -222], [-30, -349], [-44, -478]], hits: 4, w: 80 },
    { name: 'Boreas', sub: 'Glades with cold snow in them for days', pts: [[-202, 391], [-173, 327], [-128, 30], [-75, -113], [-64, -222], [-30, -349], [-44, -478], [-46, -674]], hits: 4, w: 80 },
    { name: 'Rounder’s', sub: 'The long steep edge on the north side', pts: [[-227, 760], [-190, 515], [-217, 304], [-219, 169], [-194, 71], [-213, -77]], hits: 3, w: 80 },
    { name: 'Tiger', sub: 'Off the ridge into the steep east side', pts: [[178, 961], [309, 729], [355, 624], [376, 602]], hits: 2, w: 80 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: .7, powder: .5, ice: .06, trees: { density: 1, line: 3480, size: .85, load: .5 }, rock: { kind: 'gneiss' }, spawn: { x: 10, z: 1000 },
    path: [[10, 1000], [50, 842], [103, 599], [206, 463], [264, 250], [145, 116], [73, -20], [52, -384], [3, -641], [-7, -1000]],
    trails: [{ g: 1, pts: [[10, 1000, 34], ...SPRING.map(([x, z]) => [x, z, 38]), [-10, -960, 44]] }, { g: 1, pts: [[114, 572, 32], [133, 369, 32], [124, 316, 32], [30, 184, 32], [-9, 114, 32], [-53, -17, 34], [-75, -113, 34], [-64, -222, 34], [-30, -349, 36], [-44, -478, 38], [-46, -674, 38], [2, -763, 40]] },
      { pts: [[4, 891, 30], [-25, 810, 32], [-58, 387, 32], [-55, 147, 32], [-32, 65, 32]] }, { pts: [[-227, 760, 30], [-190, 515, 32], [-217, 304, 32], [-219, 169, 32], [-194, 71, 32], [-213, -77, 32]] }, { pts: [[178, 961, 34], [309, 729, 36], [355, 624, 36], [376, 602, 36]] }],
    env: { hour: 10.2, dec: -18, cloud: .08, haze: .4, wind: 2, snow: 0, seed: .15, temp: -12 }, layout: T => { lips(T, hits); return laid(L)(T); }, hits,
  },
}; };
