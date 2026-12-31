// Hakuba, Nagano, Japan: the north side of Happo-One, from the ridge above the last chair eleven hundred metres down to the river. This is the ground the Japanese films and the freeride contests of the valley come for; which face a contest used in which year we could not pin down, so none is marked.
// Ground: the laser survey of the Geospatial Information Authority of Japan. The chair and the run beside it follow OpenStreetMap. The lines on the north side and their names are ours.
import { lips } from './lips.js';
const EAST = [[294, 646], [303, 588], [311, 469], [304, 410], [299, 350], [298, 290], [285, 172], [284, 52], [283, -66], [280, -184], [294, -299], [330, -410], [382, -516], [400, -629], [428, -744]], WEST = [[-198, 550], [-170, 498], [-137, 449], [-107, 400], [-93, 343], [-78, 287], [-48, 236], [0, 201], [40, 164], [53, 108], [79, 54], [103, -1], [131, -52], [171, -97], [215, -134], [244, -186], [272, -238], [293, -294], [330, -410], [380, -512], [398, -625], [428, -744]];
const hits = [[232, 735, 30, 1.6, 10, 10], [309, 505, 0, 1.5, 9, 10], [292, 240, -5, 1.5, 9, 10], [283, 0, 0, 1.4, 9, 10], [-194, 610, -5, 1.6, 9, 10], [-120, 420, 25, 1.4, 9, 9], [-62, 262, 25, 1.4, 9, 9], [92, 28, 25, 1.4, 9, 9], [312, -350, 10, 1.3, 9, 10], [390, -560, 5, 1.3, 9, 10]];
export default place => ({
  name: 'Hakuba', region: 'Northern Alps, Japan', elev: [1936, 1010], level: 3, lat: 36.7056, lon: 137.7981, tz: 'Asia/Tokyo', climate: 'maritime', kind: 'big',
  blurb: 'Happo-One above the last chair, where the wind from the Sea of Japan drops its snow for months. Ridges, spines and long gullies fall a thousand metres to the river, in birch and beech at the bottom.',
  drops: [{ id: 'chair', name: 'Grat Quad', x: 104, z: 962, yaw: 10, foot: 1, note: 'The last lift, 1,830 m' }, { id: 'ridge', name: 'Happo Ridge', x: -440, z: 1000, yaw: 30, foot: 1, note: 'Half an hour on foot above the lift' }, { id: 'nose', name: 'The nose', x: 170, z: 880, yaw: 0, foot: 1, note: 'Straight into the north side' }],
  card: [120, 700, -8, -12, 16],
  runs: [
    { name: 'East gully', sub: 'One long pipe of snow, straight as a ruler', pts: [[170, 900], [183, 842], [200, 785], [225, 731], [271, 700], ...EAST], hits: 6, w: 90 },
    { name: 'The north ridge', sub: 'Down the spine between the gullies', pts: [[148, 885], [129, 804], [112, 720], [110, 640], [122, 550], [120, 460], [150, 410], [185, 350], [240, 285], [283, 225], ...EAST.slice(6)], hits: 6, w: 90 },
    { name: 'Birch bowl', sub: 'Open snow, then a small cliff into the gully', pts: [[40, 880], [58, 800], [64, 681], [77, 622], [65, 565], [58, 505], [26, 456], [8, 400], [-8, 344], [-28, 291], [-8, 236], ...WEST.slice(7)], hits: 6, w: 90 },
    { name: 'West gully', sub: 'From the high ridge, a thousand metres down', pts: [[-390, 1000], [-338, 977], [-292, 940], [-262, 888], [-238, 834], [-214, 779], [-191, 724], [-190, 665], [-202, 606], ...WEST], hits: 6, w: 90 },
    { name: 'Riesen Grat', sub: 'The run under the chair', pts: [[95, 948], [157, 917], [247, 892], [480, 877]], hits: 2, w: 60 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: .9, powder: 1.1, ice: .03, trees: { density: 1, line: 1560, size: .9, load: .8 }, rock: { kind: 'andesite' }, spawn: { x: 104, z: 962 },
    path: [[104, 962], [170, 900], [183, 842], [200, 785], [225, 731], [271, 700], ...EAST, [452, -798], [490, -870]], trails: [{ g: 1, pts: [[60, 960, 30], [95, 948, 30], [157, 917, 30], [247, 892, 30], [480, 877, 32]] }],
    env: { hour: 10.2, dec: -14, cloud: .3, haze: .55, wind: 2.2, snow: 0, seed: .44, temp: -8 }, layout: T => { lips(T, hits); return []; }, hits,
  },
});
