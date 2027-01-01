// Corvatsch, Silvaplana, Engadin: from the middle station at Murtèl down to the Mandra side, where the slopestyle of the 2025 world championships ran.
// Lifts and runs follow OpenStreetMap, projected into the field; the ground is the survey of swisstopo. The course goes where the organisers' map has it, from the middle station to the foot of the Mandras chair, 160 m down. Where exactly the pipe stood we could not find out: ours lies on the straight sixteen degrees below the station. The sizes of the jumps are our reading.
import { lines, laid, style, pipe, PIPE } from '../venues.js';
import { lips } from './lips.js';
const park = [
  style({ x: -157, z: 815, deg: 46, w: 38, top: [[16, 10], [96, 15.14]], out: [50, 10], runs: [{ name: 'Slopestyle', sub: 'Two rail sections, then four jumps of 22 to 29 m, 140 m down', end: 535, hits: 6 }],
    jumps: [{ len: 92, deg: 18.13, h: 2.1, ang: 25, gap: 23, u: -7, w: 7, ln: 26, ld: 29, pre: 14, side: [{ h: 1, ang: 16, gap: 17.5, u: 9, w: 6 }] }, { len: 98, deg: 15.8, h: 2.5, ang: 26, gap: 28.5, u: -7, w: 7, ln: 28, ld: 28, pre: 14, side: [{ h: 1.1, ang: 17, gap: 21, u: 9, w: 6 }] }, { len: 102, deg: 12.55, h: 2.9, ang: 28, gap: 25.5, u: -7, w: 7, ln: 28, ld: 29, pre: 14, side: [{ h: 1.2, ang: 17, gap: 20.5, u: 9, w: 6 }] }, { len: 108, deg: 10, h: 3.2, ang: 29, gap: 22, w: 9, ln: 29, ld: 29, pre: 14 }],
    items: [['box', 36, -11, { len: 7, w: .6, h0: .35, h1: .35 }], ['rail', 36, 0, { len: 9, h0: .5, h1: .5 }], ['rainbow', 36, 11, { len: 8, h0: .35, rise: .9, w: .3 }], ['kink', 78, -11, { len: 13, h0: 1.4, h1: .45, w: .1 }], ['cannon', 80, 0, { len: 7, h0: .35, h1: 1.9 }], ['curve', 78, 11, { len: 12, bend: -20, h0: .6, w: .1 }]] }),
  { ...PIPE, x: -238, z: 782, deg: -12.2, slope: [[32, 17.5], [172, 16.6], [40, 15]], runs: [{ name: 'Halfpipe', sub: '170 m long between walls of 7 m', end: 214, hits: 6 }], items: pipe(32, 170, 7, 20) },
];
const hits = [[-318, 330, -10, 1.2, 8, 8], [-352, 60, 0, 1.3, 9, 9], [-120, 320, 20, 1.1, 8, 9], [468, 790, 10, 1.1, 8, 9], [360, 545, 10, 1.1, 8, 8], [144, 700, 0, 1.3, 9, 9], [180, 262, -50, 1, 8, 8]];
export default place => { const L = lines(park); return {
  name: 'Corvatsch', region: 'Engadin, Switzerland', elev: [2800, 2420], level: 2, lat: 46.4384, lon: 9.8304, tz: 'Europe/Zurich', climate: 'continental', kind: 'contest', lines: L,
  blurb: 'High above the lakes of the Engadin. The slopestyle of the 2025 world championships started at the middle station and finished at the Mandras chair. Off the runs it is granite, old glacier ground and cold dry snow.',
  drops: [{ id: 'murtel', name: 'Murtèl, middle station', x: -200, z: 890, yaw: 0, foot: 1, note: 'Top of the course, 2,700 m' }, { id: 'rock', name: 'Below the rock glacier', x: -10, z: 985, yaw: 25, foot: 1, note: 'Steep ground beside the runs' }, { id: 'east', name: 'Dürrenast', x: 431, z: 984, yaw: 10, foot: 1, note: 'The quiet side' }],
  card: [-190, 862, 44, -11, 13],
  runs: [
    { name: 'Lejins', sub: 'Black from the middle station down', pts: [[-200, 890], [-206, 777], [-243, 562], [-292, 523], [-312, 415], [-330, 388], [-336, 306], [-375, 113], [-346, -22], [-368, -76], [-368, -132], [-338, -230], [-401, -388]], hits: 4, w: 80 },
    { name: 'Arlas', sub: 'The long red one round the hollow', pts: [[-243, 562], [-151, 376], [-150, 264], [-94, 197], [-83, 76], [-106, 37], [-223, -31], [-240, -187], [-253, -216], [-288, -230], [-338, -230], [-401, -388]], hits: 3, w: 80 },
    { name: 'Dürrenast', sub: 'Down the east side to the Mandras chair', pts: [[431, 984], [458, 922], [465, 822], [383, 616], [334, 388], [316, 360], [256, 297], [140, 238], [70, 168], [-53, 95], [-87, 58]], hits: 3, w: 80 },
    { name: 'Below the rocks', sub: 'No run here: forty degrees off the wall, then open snow', pts: [[-10, 1000], [20, 950], [56, 902], [91, 854], [122, 803], [145, 748], [144, 689], [173, 649], [177, 599], [162, 542], [181, 485], [218, 439], [257, 396], [300, 357]], hits: 4, w: 90 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: .7, powder: .6, ice: .08, trees: { density: 0, line: 0, size: 1 }, rock: { kind: 'gneiss' }, spawn: { x: -200, z: 890 },
    path: [[-200, 890], [-206, 777], [-243, 562], [-292, 523], [-312, 415], [-336, 306], [-375, 113], [-346, -22], [-368, -132], [-338, -230], [-401, -388], [-470, -456], [-439, -468], [-399, -566], [-438, -727], [-429, -918], [-438, -1000]],
    trails: [{ g: 1, pts: [[-215, 900, 30], [-208, 819, 28], [-206, 777, 28], [-243, 562, 30], [-151, 376, 32], [-150, 264, 32], [-94, 197, 32], [-83, 76, 32], [-106, 37, 32], [-223, -31, 32], [-240, -187, 32], [-253, -216, 32], [-288, -230, 32], [-338, -230, 34], [-401, -388, 34], [-437, -435, 34], [-492, -457, 34]] }, { g: 1, pts: [[-243, 562, 28], [-292, 523, 28], [-312, 415, 30], [-330, 388, 30], [-336, 306, 30], [-375, 113, 32], [-346, -22, 32], [-368, -76, 32], [-368, -132, 32], [-338, -230, 32]] },
      { g: 1, pts: [[431, 984, 30], [458, 922, 30], [465, 822, 32], [383, 616, 32], [334, 388, 32], [316, 360, 32], [256, 297, 30], [140, 238, 30], [70, 168, 30], [-53, 95, 30], [-87, 58, 30]] }, { g: 1, pts: [[-406, -527, 34], [-399, -566, 34], [-438, -727, 34], [-429, -918, 34], [-438, -993, 34]] }],
    env: { hour: 11, dec: 2, cloud: .1, haze: .35, wind: 2, snow: 0, seed: .37, temp: -9 }, layout: T => { lips(T, hits); return laid(L)(T); }, hits,
  },
}; };
