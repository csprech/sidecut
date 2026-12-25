// Palisades Tahoe, California: KT-22 from the summit crest down to Olympic Valley. The ground is the 1 m USGS lidar survey, trees stand where the NAIP aerial photograph shows crowns, and lifts and trails follow OpenStreetMap.
// Iconic lines: The Fingers cliffs right under KT-22 Express, McConkey's off the summit, Chute 75 and Moseley's Run on the West Face, The Nose, and the 1960 Olympic Women's Downhill.
import { pads, fill } from './pads.js';
const BASE = [[175, -420], [202, -506], [244, -600], [274, -680], [276, -740], [264, -776]]; // lower Home Run into the KT-22 Express base plaza
const HOME = [[-294, 81], [-220, 4], [-146, -100], [-82, -166], [-10, -216], [68, -260], [116, -308], [150, -370], ...BASE];
const SCHIM = [[298, -88], [256, -92], [240, -110], [226, -148], [218, -216], [220, -280], [210, -352], [206, -430], [234, -540], [274, -670], [276, -740], [264, -776]]; // Schimmelpfennig Bowl to the base
export default place => ({
  name: 'Palisades Tahoe', region: 'Sierra Nevada, California', elev: [2459, 1903], level: 3, lat: 39.189, lon: -120.242,
  blurb: 'KT-22: granite cliffs, deep Sierra snow, and every turn in full view of the chair. Huck The Fingers under the towers, drop McConkey’s off the summit crest, or thread Chute 75 and Moseley’s Run all the way down to Olympic Valley.',
  drops: [
    { id: 'kt22', name: 'KT-22 Express', x: 174, z: 652, yaw: -16, foot: 1, note: 'Top of the chair, 2,436 m' },
    { id: 'summit', name: 'KT-22 Summit', x: 246, z: 660, yaw: 6, foot: 1, note: 'Above McConkey’s and Eagle’s Nest' },
    { id: 'saddle', name: 'Top of Chute 75', x: 75, z: 567, yaw: -38, foot: 1, note: 'Off the Saddle into the West Face' },
    { id: 'fingers', name: 'Above The Fingers', x: 136, z: 64, yaw: 14, foot: 1, note: 'The cliff band under the chair' },
    { id: 'womens', name: 'Women’s Downhill', x: 374, z: 656, yaw: 4, foot: 1, note: 'The 1960 Olympic start' },
  ],
  runs: [
    { name: 'The Fingers', sub: 'Granite cliffs right under KT-22 Express, ten to fifteen metres onto steep snow', pts: [[136, 64], [150, 20], [160, -16], [166, -50], [168, -80], [164, -140], [150, -210], [140, -276], [152, -350], ...BASE], way: [[136, 64], [176, 48], [186, -6], [202, -64], [204, -126], [190, -186], [178, -252], [178, -330], ...BASE], hits: 4, w: 70 },
    { name: 'Chute 75', sub: 'Through the rock notch off the Saddle, steep into the West Face and Home Run', pts: [[75, 567], [46, 520], [-20, 488], [-76, 456], [-128, 398], [-196, 326], [-274, 240], [-320, 168], [-338, 120], ...HOME], hits: 4, w: 70 },
    { name: 'Moseley’s Run', sub: 'Wide open fall-line turns down the West Face to Olympic Valley', pts: [[110, 521], [72, 466], [8, 404], [-68, 344], [-146, 272], [-224, 192], [-280, 124], ...HOME], hits: 4, w: 70 },
    { name: 'The Nose', sub: 'Down the front prow beside the towers, then into Schimmelpfennig Bowl', pts: [[174, 652], [138, 594], [112, 540], [104, 460], [100, 372], [100, 290], [98, 220], [124, 152], [156, 114], [216, 76], [268, 30], [292, -30], ...SCHIM], hits: 4, w: 70 },
    { name: 'McConkey’s', sub: 'Off the summit crest above GS Bowl: sixty degrees of granite wall into the apron', pts: [[246, 660], [254, 648], [260, 604], [264, 546], [278, 466], [296, 386], [308, 304], [306, 210], [296, 110], [302, 24], [322, -46], ...SCHIM], way: [[246, 660], [220, 656], [198, 636], [198, 586], [220, 536], [252, 486], [284, 430], [308, 350], [308, 260], [300, 160], [296, 80], [308, 0], [322, -52], ...SCHIM], hits: 5, w: 70 },
    { name: 'Women’s Downhill', sub: 'The 1960 Olympic course: fast fall-line skiing down the east shoulder to Exhibition', pts: [[374, 656], [388, 600], [386, 520], [376, 448], [352, 366], [332, 268], [308, 178], [296, 98], [296, 20], [296, -52], [290, -86], ...SCHIM.slice(1)], hits: 4, w: 70 },
  ],
  card: [225, -370, 184, 13, 76],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: .95, powder: .74, ice: .04, trees: { density: .72, line: 2380, size: 1.15, load: .52 },
    rock: { kind: 'granite', col: [.365, .340, .310], col2: [.205, .198, .192], joint: 2.4, beds: .12 },
    spawn: { x: 174, z: 652, h: -.28 },
    pistes: [{ w: 34, pts: [[-340, 120], [-294, 81], [-220, 4], [-146, -100], [-82, -166], [-10, -216], [68, -260], [116, -308], [150, -370], [175, -420], [202, -506], [244, -600], [274, -680], [276, -740], [264, -790]] }],
    lifts: [
      { name: 'KT-22 Express', top: [187.5, 660.9], foot: [226.8, -763.6], z: [643, 636, 560, 412, 329, 184, 46, 32, 14, -153, -171, -280, -397, -507, -612, -696], H: 11.5, col: [.28, .30, .32], house: [12, 20], side: -1 },
      { name: 'Exhibition', top: [325.2, -105.3], foot: [319.3, -832.0], z: [-132, -139, -156, -203, -280, -361, -389, -455, -528, -553, -613, -690, -738, -783], H: 10.5, col: [.28, .30, .32], house: [10, 16], side: 1 },
    ],
    blow: [-.60, .80],
    env: { hour: 14.8, dec: -6, cloud: .08, haze: .42, wind: 2, snow: 0, seed: .22, temp: -4 },
    layout: T => { pads(T, [[174, 652, 3.2], [246, 660, 2.8], [75, 567, 2.8], [110, 521, 2.6], [136, 64, 2.8], [374, 656, 2.8]]); fill(T, 5, .7); return []; },
  },
});
