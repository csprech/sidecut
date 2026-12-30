// Kicking Horse, Golden, British Columbia: the CPR and Terminator ridges with the bowl between them, seen from the top of the Golden Eagle gondola. The freeride world tour has stopped on this mountain since 2018.
// Runs follow OpenStreetMap, projected into the field; the ground is the 1 m survey of Natural Resources Canada. Which face the tour rode in which year we could not pin down, so none is marked. The lines off Terminator Ridge and their names are ours; the names of the runs are the mountain's.
import { lips } from './lips.js';
const OUT = [[-135, 132], [-171, 60], [-180, -80], [-183, -223], [-160, -310], [-126, -428], [-96, -587], [-115, -764], [-127, -982]];
const BOWL = [[-129, 505], [-134, 446], [-120, 394], [-126, 336], [-120, 277], [-126, 217]];
const hits = [[-30, 720, -20, 1.3, 9, 10], [-60, 590, -40, 1.2, 9, 9], [-160, 290, 10, 1.2, 9, 9], [-182, -190, 0, 1.1, 8, 9], [-108, -500, 5, 1.1, 8, 9], [30, 60, 5, 1.3, 9, 9], [219, -120, 0, 1.2, 9, 9], [237, -480, 0, 1.1, 8, 9], [-225, 250, 0, 1.2, 8, 9]];
export default place => ({
  name: 'Kicking Horse', region: 'Golden, British Columbia', elev: [2406, 1530], level: 4, lat: 51.2802, lon: -117.0646, tz: 'America/Vancouver', climate: 'transitional', kind: 'big',
  blurb: 'Two sharp ridges with a bowl between them, limestone bands, and chutes down both sides of every one. A regular stop of the freeride world tour. Below the bowl nearly a kilometre of steep forest runs down to the valley.',
  drops: [{ id: 't1', name: 'Terminator Peak', x: 290, z: 815, yaw: -90, note: '2,406 m, only from the air' }, { id: 'gondola', name: 'Golden Eagle Express', x: -236, z: 1000, yaw: 20, foot: 1, note: 'The top of the lift' }, { id: 'ridge', name: 'Terminator Ridge', x: 206, z: 565, yaw: -90, foot: 1, note: 'Above the bowl' }],
  card: [214, 640, -60, -14, 14],
  runs: [
    { name: 'Terminator Ridge', sub: 'Off the ridge at forty degrees into the bowl', pts: [[205, 560], [148, 550], [90, 543], [30, 549], [-30, 558], [-83, 541], ...BOWL, ...OUT.slice(0, 7)], hits: 5, w: 90 },
    { name: 'The bands', sub: 'Through the limestone, two cliffs of twenty metres and more', pts: [[214, 640], [160, 639], [101, 648], [43, 661], [-3, 633], [-45, 591], [-80, 544], ...BOWL, ...OUT.slice(0, 5)], hits: 5, w: 90 },
    { name: 'Glory', sub: 'From the peak along the shoulder, then the long bowl', pts: [[285, 830], [243, 889], [201, 914], [165, 916], [126, 905], [73, 866], [38, 830], [-40, 757], [-70, 690], [-94, 627], ...BOWL, ...OUT.slice(0, 7)], hits: 5, w: 90 },
    { name: 'Flying Dutchman', sub: 'Off the back of the gondola into the bowl', pts: [[-232, 990], [-180, 966], [-123, 952], [-70, 929], [-44, 876], [-47, 818], [-62, 761], [-72, 702], [-94, 627], ...BOWL, ...OUT.slice(0, 7)], hits: 5, w: 90 },
    { name: 'Sluiceway', sub: 'The easiest way off the top, and that is not easy', pts: [[-40, 801], [-50, 757], [-125, 648], [-134, 574], [-162, 515], [-168, 448], [-228, 340], [-217, 105], [-203, 75], [-260, 44], [-251, -225], [-197, -581], [-184, -747]], hits: 4, w: 90 },
    { name: 'Terminator', sub: 'Below the ridge, steep moguls through the trees', pts: [[177, 146], [219, -33], [220, -333], [250, -685], [291, -742], [334, -845], [348, -925]], hits: 4, w: 80 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .8, ice: .05, trees: { density: 1, line: 2140, size: .95, load: .7 }, rock: { kind: 'limestone' }, spawn: { x: -232, z: 990 },
    path: [[-232, 990], [-123, 952], [-44, 876], [-62, 761], [-94, 627], ...BOWL, ...OUT],
    trails: [{ g: 1, pts: [[-44, 850, 34], [-62, 761, 34], [-94, 627, 36], [-129, 505, 38], [-134, 446, 38], [-120, 394, 38], [-126, 336, 38], [-120, 277, 38], [-126, 217, 38], [-135, 132, 38], [-171, 60, 36], [-203, 75, 26], [-337, -3, 26]] },
      { pts: [[-171, 60, 36], [-183, -223, 36], [-126, -428, 36], [-96, -587, 36], [-115, -764, 36], [-127, -982, 36]] },
      { g: 1, pts: [[-50, 757, 30], [-125, 648, 32], [-134, 574, 32], [-162, 515, 32], [-168, 448, 32], [-228, 340, 32], [-217, 105, 32], [-203, 75, 32]] },
      { pts: [[-240, 62, 30], [-260, 44, 34], [-251, -225, 34], [-197, -581, 34], [-184, -747, 34]] },
      { pts: [[177, 146, 36], [219, -33, 36], [220, -333, 36], [250, -685, 36], [291, -742, 36], [334, -845, 38], [348, -925, 38]] },
      { g: 1, pts: [[-337, -3, 32], [-376, -388, 32], [-382, -554, 32], [-440, -772, 32]] }, { g: 1, pts: [[-461, -49, 20], [-375, 11, 20], [-343, 16, 20], [-337, -3, 20], [-433, -80, 20], [-498, -111, 20]] }, { g: 1, pts: [[-496, -495, 20], [-315, -581, 20], [-133, -582, 20], [-1, -605, 20], [104, -635, 20], [125, -652, 20], [127, -670, 20], [108, -684, 20], [-196, -795, 20], [-271, -964, 20]] }, { pts: [[108, -684, 34], [137, -812, 34], [145, -935, 34]] }],
    env: { hour: 11.4, dec: -12, cloud: .16, haze: .45, wind: 2.4, snow: 0, seed: .52, temp: -11 }, layout: T => { lips(T, hits); return []; }, hits,
  },
});
