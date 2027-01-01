// Cardrona, Wanaka, New Zealand: the parks under McDougall's, where half the world's riders spend July to September and the Winter Games are held.
// Lifts, runs, the pipe and the big air follow OpenStreetMap, projected into the field; the ground is the 1 m survey of LINZ. The pipe lies in the cut that the hill has for it, at the slope it has there. Sizes of the jumps are our reading.
import { lines, laid, style, pipe, PIPE } from '../venues.js';
import { lips } from './lips.js';
const park = [
  style({ x: -125, z: 440, deg: -2.7, w: 38, top: [[14, 13], [90, 11.4]], out: [50, 13], runs: [{ name: 'Slopestyle', sub: 'An S-rail, a battleship and a pyramid, then a gap jump and tables of 18 to 26 m', end: 530, hits: 6 }],
    jumps: [{ len: 92, deg: 14.5, type: 'gapjump', h: 2.2, ang: 27, gap: 9.5, u: -8, w: 7, ln: 25, ld: 27, pre: 14, side: [{ h: .9, ang: 15, gap: 12, u: 9, w: 6 }] },
      { len: 94, deg: 14.2, h: 2.4, ang: 27, gap: 17.5, u: -8, w: 7, ln: 26, ld: 27, pre: 14, also: [['fin', -14, 11, { h: 1.6, ang: 48, len: 15 }]] },
      { len: 98, deg: 16.7, h: 2.8, ang: 28, gap: 22.5, w: 8, ln: 27, ld: 28, pre: 14, also: [['quarter', 26, -12, { h: 3, ang: 72, w: 8 }, -30]] },
      { len: 104, deg: 14.3, h: 3.2, ang: 29, gap: 25.5, w: 9, ln: 29, ld: 29, pre: 14 }],
    items: [['snake', 33, -13, { len: 16, bend: 2.25, h0: .5, w: .1 }], ['battle', 34, -2, { len: 13, w: .5, h0: .4, rise: .7 }], ['rail', 34, 14.5, { len: 15, h0: 1.1, h1: .6 }], ['twin', 76, -13, { len: 14, h0: .8, h1: .6 }], ['pyramid', 70, 0, { h: 1.1, ang: 20, top: 5 }], ['updown', 76, 14, { len: 12, h0: .45, rise: .9, flat: 3, w: .1 }]] }),
  { ...PIPE, x: 190, z: 41, deg: -28.4, slope: [[26, 17.5], [172, 17.2], [46, 14.5]], runs: [{ name: 'Olympic Pipe', sub: '170 m long, walls of 6.7 m, seventeen degrees all the way', end: 206, hits: 6 }], items: pipe(26, 170, 6.7, 20) },
];
const hits = [[-160, 95, -10, 1.1, 8, 8], [-62, 361, 10, 1.1, 8, 9], [-20, 285, -8, 1.2, 9, 9], [-300, 330, -60, 1.3, 9, 9], [-216, -240, -20, 1.1, 8, 8], [-280, -400, 0, 1.2, 9, 9], [44, 100, -5, 1, 7, 8]];
export default place => { const L = lines(park); return {
  name: 'Cardrona', region: 'Otago, New Zealand', elev: [1824, 1450], level: 1, lat: -44.869, lon: 168.947, tz: 'Pacific/Auckland', climate: 'transitional', kind: 'park', lines: L,
  blurb: 'Winter when the north has summer. Wide open tussock hills under snow, one of the best pipes on earth, and the jump line where new tricks are learned before anybody else sees them.',
  drops: [{ id: 'mcdougall', name: 'McDougall’s Chondola', x: -45, z: 500, yaw: 0, foot: 1, note: 'The top of the park' }, { id: 'arcadia', name: 'Arcadia', x: -172, z: 419, yaw: -75, foot: 1, note: 'Over the edge into the chutes' }, { id: 'pipe', name: 'Top of the pipe', x: 214, z: 78, yaw: -28, foot: 1, note: 'For laps' }],
  card: [-125, 465, -3, -12, 12],
  runs: [
    { name: 'Gravity X', sub: 'The old boardercross line, then down past the pipe', pts: [[-72, 447], [-63, 391], [-62, 361], [-36, 326], [-16, 298], [-21, 275], [-34, 244], [-35, 195], [-32, 178], [31, 57], [-17, -138], [-60, -260], [-102, -342], [-108, -428], [-150, -457]], hits: 4, w: 80 },
    { name: 'Arcadia Chutes', sub: 'The steep side: thirty degrees and more into the valley', pts: [[-145, 422], [-197, 415], [-351, 334], [-450, 203], [-470, 175]], hits: 3, w: 80 },
    { name: 'Antlers Alley', sub: 'Off the back of the park into the gully', pts: [[-114, -93], [-134, -122], [-146, -162], [-194, -220], [-216, -240], [-249, -301], [-289, -361], [-276, -435], [-263, -475], [-246, -514], [-232, -549]], hits: 3, w: 80 },
    { name: 'Skyline', sub: 'The wide way round, for the first day', pts: [[-8, 513], [40, 396], [144, 290], [169, 233], [251, 132], [258, 106], [260, -83], [239, -288], [214, -395], [215, -425], [239, -474], [240, -507], [223, -537], [242, -622], [287, -717], [362, -824]], hits: 3, w: 90 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: .6, powder: .4, ice: .1, trees: { density: 0, line: 0, size: 1 }, rock: { kind: 'schist' }, spawn: { x: -45, z: 500 },
    path: [[-45, 500], [-72, 447], [-62, 361], [-16, 298], [-34, 244], [31, 57], [-17, -138], [-102, -342], [-150, -457], [-200, -560], [-300, -800], [-350, -1000]],
    trails: [{ g: 1, pts: [[-28, 500, 30], [40, 396, 32], [144, 290, 32], [169, 233, 32], [251, 132, 34], [258, 106, 34], [260, -83, 36], [239, -288, 36], [214, -395, 36], [215, -425, 36], [239, -474, 36], [240, -507, 36], [223, -537, 36], [242, -622, 34], [287, -717, 34], [362, -824, 34], [452, -892, 34]] }, { g: 1, pts: [[-32, 178, 26], [31, 57, 30], [-17, -138, 32], [-60, -260, 32], [-102, -342, 34], [-108, -428, 34], [-150, -457, 36], [-247, -561, 36], [-340, -628, 36], [-369, -697, 36], [-374, -780, 36]] }],
    env: { hour: 11.5, dec: 14, cloud: .15, haze: .35, wind: 2.2, snow: 0, seed: .23, temp: -4 }, layout: T => { lips(T, hits); return laid(L)(T); }, hits,
  },
}; };
