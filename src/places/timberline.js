// Mt. Hood, Timberline, Oregon: the south side above Timberline Lodge, from the lower Palmer snowfield down the Magic Mile.
// Lift, lodge, hut and runs stand where they really stand (OpenStreetMap, projected into the field); the ground is the 1 m survey. The park is laid out the way the summer camps build theirs: a jump line, a rail garden and a 22 foot pipe side by side on the smooth ridge between two gullies.
import { lines, laid, style, pipe, PIPE } from '../venues.js';
const park = [
  style({ x: -62, z: 872, deg: 0, w: 42, top: [[14, 19], [92, 13.1]], out: [52, 13], runs: [{ name: 'Jump line', sub: 'Two rail sections, then five tables that grow on the way down, 14 to 21 m', end: 600, hits: 7 }],
    jumps: [{ len: 90, deg: 13.6, h: 2, ang: 25, gap: 14, u: -8, w: 7, ln: 25, ld: 27, pre: 14, side: [{ h: .9, ang: 15, gap: 11, u: 9, w: 6 }] }, { len: 92, deg: 13.2, h: 2.3, ang: 26, gap: 17.5, u: -8, w: 7, ln: 26, ld: 27, pre: 14, side: [{ h: 1, ang: 16, gap: 14, u: 9, w: 6 }] }, { len: 96, deg: 12.2, h: 2.6, ang: 27, gap: 18.5, u: -8, w: 7, ln: 27, ld: 28, pre: 14, side: [{ h: 1.2, ang: 17, gap: 15, u: 9, w: 6 }] }, { len: 100, deg: 13, h: 2.9, ang: 28, gap: 19.5, u: -8, w: 7, ln: 28, ld: 28, pre: 14, side: [{ h: 1.4, ang: 18, gap: 16, u: 9, w: 6 }] }, { len: 106, deg: 14.8, h: 3.3, ang: 30, gap: 21, w: 9, ln: 30, ld: 29, pre: 14 }],
    items: [['box', 34, -12, { len: 7, w: .6, h0: .35, h1: .35 }], ['rail', 34, 0, { len: 8, h0: .45, h1: .45 }], ['rainbow', 34, 12, { len: 7, h0: .35, rise: .9, w: .3 }], ['kink', 74, -12, { len: 12, h0: 1.3, h1: .45, w: .1 }], ['cannon', 76, 0, { len: 7, h0: .35, h1: 1.8 }], ['box', 75, 12, { len: 9, w: .45, h0: .5, h1: .5 }]] }),
  { x: 4, z: 796, deg: 0, w: 38, r: 9, slope: [[70, 10.4], [90, 12], [60, 13.2], [50, 15], [130, 12.6], [36, 9]], runs: [{ name: 'Rail garden', sub: 'Nine rows of rails and boxes, small to large', end: 398, hits: 9 }], // rows of three or four, as at camp: pick one in each row and link them
    items: [['box', 24, -12, { len: 5, w: .8, h0: .3, h1: .3 }], ['box', 24, -3, { len: 6, w: .5, h0: .35, h1: .35 }], ['rail', 24, 5, { len: 6, h0: .4, h1: .4 }], ['log', 24, 13, { len: 8, h0: .35, h1: .5 }],
      ['rail', 66, -13, { len: 9, h0: .5, h1: .5 }], ['rainbow', 66, -4, { len: 8, h0: .35, rise: 1, w: .3 }], ['box', 66, 5, { len: 8, w: .45, h0: .45, h1: .45 }], ['table', 68, 13, { h0: .75, len: 2.4 }],
      ['kink', 110, -13, { len: 11, h0: 1.2, h1: .45, w: .4 }], ['rail', 110, -3, { len: 10, h0: .7, h1: .5 }], ['curve', 110, 6, { len: 11, bend: 22, h0: .5, w: .3 }], ['cannon', 112, 14, { len: 6, h0: .3, h1: 1.6 }],
      ['box', 154, -12, { len: 10, w: .4, h0: .55, h1: .55 }], ['kink', 154, -2, { len: 13, h0: 1.5, h1: .5, w: .1 }], ['wallride', 152, 12, { h: 2.6, ang: 60, len: 8 }],
      ['rail', 198, -13, { len: 12, h0: .9, h1: .6 }], ['curve', 198, -4, { len: 13, bend: -20, h0: .6, w: .1 }], ['rainbow', 198, 5, { len: 10, h0: .4, rise: 1.3, w: .1 }], ['box', 198, 14, { len: 7, w: .6, h0: .8, h1: .4 }],
      ['kink', 242, -12, { len: 14, h0: 1.7, h1: .5, w: .1 }], ['cannon', 244, -2, { len: 8, h0: .35, h1: 2.1 }], ['log', 242, 10, { len: 12, h0: .5, h1: .9 }],
      ['roof', 288, -11, { len: 9, h0: 1.8, w: .5 }], ['rail', 286, 0, { len: 14, h0: 1.1, h1: .6 }], ['box', 286, 11, { len: 11, w: .35, h0: .7, h1: .7 }],
      ['wallride', 326, -14, { h: 2.8, ang: 62, len: 8 }], ['rail', 330, -2, { len: 16, h0: 1.3, h1: .7 }], ['curve', 330, 10, { len: 14, bend: 24, h0: .7, w: .1 }],
      ['rainbow', 374, -10, { len: 11, h0: .4, rise: 1.5, w: .1 }], ['kink', 372, 1, { len: 16, h0: 1.9, h1: .5, w: .1 }], ['cannon', 376, 11, { len: 9, h0: .4, h1: 2.3 }]] },
  { ...PIPE, x: -139, z: 1006, deg: -5, slope: [[26, 24], [172, 15.6], [44, 5]], runs: [{ name: 'Superpipe', sub: '170 m long, 6.7 m walls, in the gully beside the Palmer', end: 206, hits: 6 }], items: pipe(26, 170, 6.7, 20).slice(1) },
  style({ x: -50, z: 60, deg: 4, w: 30, top: [[54, 14.4]], out: [44, 10.4], runs: [{ name: 'Small park', sub: 'Low boxes and four mellow tables, the place to learn', end: 340, hits: 7 }],
    jumps: [{ len: 68, deg: 9.6, h: .7, ang: 13, gap: 8, u: -5, w: 6, land: 7, ln: 17, ld: 21, pre: 8 }, { len: 70, deg: 8.9, h: .8, ang: 14, gap: 9, u: -5, w: 6, ln: 18, ld: 21, pre: 8 }, { len: 72, deg: 10.7, h: .9, ang: 15, gap: 10, u: -5, w: 6, ln: 19, ld: 22, pre: 8 }, { len: 74, deg: 10.4, h: 1.1, ang: 16, gap: 11, u: -5, w: 6, ln: 20, ld: 22, pre: 8 }],
    items: [['box', 24, -7, { len: 5, w: 1, h0: .25, h1: .25 }], ['box', 24, 5, { len: 6, w: .7, h0: .3, h1: .3 }], ['box', 95, 8, { len: 6, w: .6, h0: .35, h1: .35 }], ['rail', 166, 8, { len: 6, h0: .4, h1: .4 }], ['rainbow', 238, 8, { len: 6, h0: .3, rise: .7, w: .4 }], ['log', 312, 8, { len: 8, h0: .35, h1: .5 }]] }),
];
export default place => { const L = lines(park); return {
  name: 'Mt. Hood, Timberline', region: 'Oregon, USA', elev: [2227, 1814], level: 1, lat: 45.33, lon: -121.71, lines: L,
  blurb: 'Where snowboarding spends its summers. Wide salted lanes on the Palmer, a park between two gullies, natural halfpipes all the way down, and the old lodge at the bottom.',
  drops: [{ id: 'mile', name: 'Magic Mile', x: 226, z: 590, yaw: -4, note: 'Top of the lift' }, { id: 'palmer', name: 'Palmer', x: -28, z: 982, yaw: 0, note: 'By snow cat, above the park' }, { id: 'silcox', name: 'Silcox Hut', x: 92, z: 560, yaw: 0, note: 'Straight into the canyon' }],
  runs: [
    { name: 'Magic Mile', sub: 'The groomed run beside the lift, down to the lodge', pts: [[226, 590], [214, 400], [186, 180], [160, -20], [138, -200], [146, -420], [160, -600], [146, -760], [112, -890]], hits: 3, w: 80 },
    { name: 'Mile Canyon', sub: 'A natural halfpipe: ride the floor, use the walls', pts: [[128, 640], [106, 483], [94, 366], [97, 248], [98, 170], [79, 72], [57, -12], [56, -104], [60, -223], [85, -338], [73, -457], [67, -576], [24, -686], [-49, -779], [-104, -890]], hits: 6, w: 90 },
    { name: 'Salmon River', sub: 'The deep gully in the east. Forty metres of wind-loaded wall on both sides', pts: [[-138, 700], [-150, 580], [-168, 500], [-180, 407], [-203, 292], [-229, 230], [-224, 110], [-236, 0], [-272, -90], [-306, -190], [-329, -290], [-311, -393], [-285, -499], [-264, -590], [-300, -705], [-326, -815], [-352, -890]], hits: 6, w: 100 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: .8, powder: .55, ice: .07, trees: { density: .5, line: 1850, size: .8 }, spawn: { x: 226, z: 590 }, path: [[-20, 1000], [-30, 800], [-30, 240], [-40, 60], [-34, -140], [-18, -340], [4, -560], [40, -740], [70, -900], [80, -1010]],
    pistes: [{ w: 54, pts: [[232, 640], [214, 400], [186, 180], [160, -20], [138, -200], [146, -420], [160, -600], [146, -760], [112, -920]] }, { w: 60, pts: [[-28, 1000], [-30, 800], [-30, 240], [-10, 120], [10, -60], [14, -260], [18, -420], [16, -560], [40, -740], [80, -930]] }, { w: 40, pts: [[268, 630], [322, 480], [345, 180], [296, -100], [250, -330], [246, -500], [230, -660], [180, -800], [130, -920]] }],
    dress: 'timberline', lifts: [{ name: 'Magic Mile', foot: [189, -1004], top: [256, 607], z: [566, 466, 366, 259, 154, 44, -67, -250, -357, -414, -606, -687, -731, -800, -857, -917, -954], H: 10.5, col: [.22, .13, .085], house: [14, 24], side: 1 }, { name: 'Palmer', foot: [214, 545], top: [137, 985], z: [979, 933, 838, 765, 643], H: 13, look: 'portal', col: [.36, .37, .37], house: [15, 22], chairs: false }],
    env: { hour: 15.2, cloud: .12, haze: .8, wind: 2, snow: 0, seed: .31 }, layout: laid(L),
  },
}; };
