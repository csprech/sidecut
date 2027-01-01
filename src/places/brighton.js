// Brighton, Big Cottonwood Canyon, Utah: the home hill of half the snowboard films ever made. The bowl between the Majestic and the Crest lifts, down to the Alpine Rose.
// Lifts and runs follow OpenStreetMap, projected into the field; the ground is the 1 m survey. The park lies where the hill has its own; what stands in it is our reading.
import { lines, laid, style } from '../venues.js';
import { lips } from './lips.js';
const park = [
  style({ x: 196, z: -150, deg: -28, w: 38, top: [[12, 17], [84, 11.28]], out: [40, 10], runs: [{ name: 'My-O-My', sub: 'Barrels, stairs and wallrides, then a volcano, a table and a gap jump', end: 380, hits: 5 }],
    jumps: [{ len: 34, deg: 7.5, also: [['volcano', 20, 2, { h: 1.3, ang: 24, top: 3 }]] }, { len: 28, deg: 25.63, also: [['quarter', 16, -10, { h: 2.6, ang: 70, w: 8 }, -40], ['quarter', 16, 11, { h: 2.6, ang: 70, w: 8 }, 40]] }, { len: 26, deg: 6.6, also: [] },
      { len: 92, deg: 12.75, h: 2, ang: 24, gap: 16.5, u: 8, w: 7, ln: 27, ld: 26, pre: 12, also: [['deck', -12, -5.5, { h: 1.4, w: 5, len: 8 }]] },
      { len: 98, deg: 12, type: 'gapjump', h: 1.9, ang: 21, gap: 12, w: 9, ln: 34, ld: 27, pre: 12 }],
    items: [['barrier', 32, -13, { len: 6, h0: .6 }], ['bonk', 35, -5, { look: 0, h0: .7 }], ['table', 33, 3, { h0: .7, len: 2.4 }], ['bonk', 35, 11, { look: 2, h0: .9 }], ['wallride', 80, -12, { h: 2.6, ang: 60, len: 8 }, 180], ['stairset', 74, 3.5, { len: 9, w: 5, rise: .8, h0: .35 }], ['wallride', 72, 13, { h: 2.6, ang: 60, len: 8 }]] }),
];
const HOLLOW = [[81, 445], [-9, 380], [-90, 306], [-169, 234], [-180, 192], [-143, 95], [-89, 67], [-59, 37]], MAJ = [[-136, -236], [-129, -482], [-89, -680], [-107, -749]];
const hits = [[-120, 285, -40, 1.2, 9, 9], [-165, 130, 25, 1.1, 8, 8], [154, -80, 0, 1.2, 9, 9], [118, -227, -25, 1.1, 8, 8], [60, -320, -25, 1.2, 9, 9], [238, -190, 0, 1.1, 8, 8], [140, -372, -30, 1.1, 8, 9]];
export default place => { const L = lines(park); return {
  name: 'Brighton', region: 'Utah, USA', elev: [3033, 2680], level: 2, lat: 40.5905, lon: -111.5815, tz: 'America/Denver', climate: 'transitional', kind: 'park', lines: L,
  blurb: 'Every crew with a camera has been here. Dry Wasatch snow, trees with takeoffs between them, a park that never closes, and the gates to the backcountry open from the top of the lifts.',
  drops: [{ id: 'crest', name: 'Below Crest Express', x: 489, z: 735, yaw: -45, foot: 1, note: 'Just under the top of the lift' }, { id: 'majestic', name: 'Majestic', x: 262, z: -30, yaw: -20, foot: 1, note: 'For laps in the park' }, { id: 'hollow', name: 'Wren Hollow', x: 81, z: 445, yaw: -50, foot: 1, note: 'Straight into the trees' }],
  card: [120, 40, 200, 6, 40],
  runs: [
    { name: 'Wren Hollow', sub: 'Steep trees with something to jump off everywhere', pts: [...HOLLOW, [-58, -16], [-82, -58], ...MAJ], hits: 5, w: 90 },
    { name: 'Face', sub: 'Under the lift, with everybody watching', pts: [[260, -36], [189, 58], [154, -30], [154, -128], [140, -177], [118, -227], [-12, -429], [-35, -554], [-89, -680], [-107, -749]].slice(1), hits: 4, w: 80 },
    { name: 'Mary Back', sub: 'The easy way round by the lake, and home on Lower Majestic', pts: [[274, -19], [168, 79], [99, 193], [62, 198], [-60, 117], [-58, -16], [-82, -58], ...MAJ], hits: 3, w: 80 },
    { name: 'Powder Alley', sub: 'The gully behind the park', pts: [[257, -132], [247, -232], [221, -291], [147, -367], [33, -536], [-20, -651], [-50, -690], [-107, -749]], hits: 4, w: 80 },
    { name: 'Crest and Pioneer', sub: 'From the top of the ridge to the village, 400 m down', pts: [[489, 735], [430, 709], [363, 632], [230, 562], [165, 489], [81, 445], [77, 422], [101, 367], [137, 344], [189, 320], [210, 298], [211, 244], [183, 145], [-26, -315], [-134, -527], [-188, -595], [-265, -767]], hits: 5, w: 90 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: .9, powder: .75, ice: .03, trees: { density: .9, line: 3120, size: 1.05, load: .7 }, rock: { kind: 'granite' }, spawn: { x: 262, z: -30 },
    path: [[489, 735], [363, 632], [230, 562], [137, 344], [211, 244], [183, 145], [-26, -315], [-134, -527], [-188, -595], [-265, -767], [-290, -1000]],
    trails: [{ g: 1, pts: [[274, -19, 26], [168, 79, 28], [99, 193, 26], [62, 198, 24], [-60, 117, 26], [-58, -16, 26], [-82, -58, 28], [-136, -236, 32], [-129, -482, 36], [-89, -680, 40], [-107, -749, 44]] }, { g: 1, pts: [[499, 790, 26], [489, 730, 26], [430, 709, 26], [363, 632, 28], [230, 562, 28], [165, 489, 28], [81, 445, 26], [77, 422, 26], [101, 367, 26], [137, 344, 28], [189, 320, 28], [210, 298, 28], [211, 244, 28], [183, 145, 28], [-26, -315, 32], [-134, -527, 32], [-188, -595, 34], [-265, -767, 36]] }],
    env: { hour: 10.8, dec: -10, cloud: .18, haze: .6, wind: 1.2, snow: .05, valley: .2, seed: .71, temp: -9 }, layout: T => { lips(T, hits); return laid(L)(T); }, hits,
  },
}; };
