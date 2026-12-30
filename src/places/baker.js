// Mt. Baker Ski Area, Washington: the Natural Halfpipe under Chair 5, where the Legendary Banked Slalom has been held since 1985, and the White Salmon side below it.
// Lifts and runs follow OpenStreetMap, projected into the field; the ground is the 1 m survey. The banks of the slalom stand in the gully the way the digging crew builds them: our reading, not a plan of theirs.
import { lips } from './lips.js';
const PIPE = [[-22, 723], [10, 690], [43, 649], [54, 596], [50, 535], [42, 470], [38, 402], [52, 360], [76, 313]], LOW = [[74, 270], [72, 235], [93, 130], [149, 71], [174, 22], [168, -40], [160, -82], [175, -147], [190, -148]];
const OUT = [[126, -304], [45, -437], [19, -535], [6, -569], [20, -672], [8, -720]];
// where the course goes: a bank in every bend, left and right in turn, each a little lower on the way out
const banks = T => { const P = [...PIPE, ...LOW.slice(0, 7)], L = [0], out = []; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); let k = 1; for (let s = 46; s < L.at(-1) - 20; s += 34) { let i = 1; while (L[i] < s) i++; const t = (s - L[i - 1]) / (L[i] - L[i - 1]), a = P[i - 1], b = P[i], x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, h = Math.atan2(b[0] - a[0], -(b[1] - a[1])), u = k * 8.5; k = -k; out.push({ t: 'bank', x: +(x + u * Math.cos(h)).toFixed(1), z: +(z + u * Math.sin(h)).toFixed(1), r: +(h + (u < 0 ? Math.PI : 0)).toFixed(3), p: { h: 2.1, ang: 48, len: 17 } }); } return out; };
const hits = [[-60, 560, 10, 1.1, 8, 8], [-95, 470, 5, 1.2, 9, 9], [120, 520, -10, 1.1, 8, 8], [105, 190, 25, 1.1, 8, 8], [178, -20, 0, 1.2, 9, 9], [260, 160, -10, 1.1, 8, 9]];
export default place => ({
  name: 'Mt. Baker', kind: 'contest', tz: 'America/Los_Angeles', climate: 'maritime', region: 'Washington, USA', elev: [1540, 1090], level: 2, lat: 48.856, lon: -121.659,
  blurb: 'Home of the Legendary Banked Slalom since 1985, and of more snow in one winter than anywhere else ever measured. Ride the gully bank to bank, then follow the White Salmon to the bottom.',
  drops: [{ id: 'five', name: 'Chair 5', x: -30, z: 742, yaw: 10, foot: 1, note: 'The start of the Banked Slalom' }, { id: 'eight', name: 'Chair 8', x: -30, z: 968, yaw: 0, foot: 1, note: 'Under the Shuksan Arm, above everything' }, { id: 'hemi', name: 'Big Hemi', x: 351, z: 606, yaw: -8, foot: 1, note: 'The east side, facing Mount Shuksan' }],
  card: [44, 600, 8, -14, 16],
  runs: [
    { name: 'Banked Slalom', sub: 'The Natural Halfpipe: a snow bank in every bend, from Chair 5 to the White Salmon', pts: [...PIPE, ...LOW.slice(0, 7)], hits: 3, w: 70 },
    { name: 'White Salmon', sub: 'The wide way round, all the way down to the lodge', pts: [[88, 745], [148, 703], [206, 611], [195, 569], [107, 464], [102, 407], [117, 352], [200, 306], [280, 262], [286, 236], [234, 65], [236, -59], [190, -148], [187, -207], ...OUT], hits: 4, w: 90 },
    { name: 'Gabl’s', sub: 'Down the fall line under Chair 5, steep and full of bumps', pts: [[-31, 716], [-48, 611], [-81, 555], [-108, 415], [-111, 332], [-140, 180], [-171, 28], [-180, -127]], hits: 3, w: 70 },
    { name: 'Oh Zone', sub: 'From the top of the area under the Shuksan Arm', pts: [[-41, 970], [-40, 914], [-12, 901], [31, 906], [71, 883], [82, 843], [67, 764], [88, 745], [59, 695], [95, 618], [100, 558], [73, 476], [64, 406], [77, 351], ...LOW], hits: 4, w: 80 },
    { name: 'Big Hemi', sub: 'A round bowl with Shuksan in front of you', pts: [[351, 606], [318, 531], [314, 492], [379, 374], [420, 320], [386, 168], [359, 104], [304, 58], [236, -59], [190, -148]], hits: 4, w: 90 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .8, ice: .02, trees: { density: .9, line: 1650, size: 1.25, load: 1 }, rock: { kind: 'andesite', beds: .1 }, spawn: { x: -30, z: 742 },
    path: [...PIPE, ...LOW.slice(0, 8), ...OUT, [0, -1000]],
    trails: [{ g: 1, pts: [[88, 745, 26], [148, 703, 28], [206, 611, 30], [195, 569, 30], [107, 464, 28], [102, 407, 28], [117, 352, 30], [280, 262, 34], [286, 236, 34], [234, 65, 34], [236, -59, 32], [190, -148, 32], [187, -207, 30], [126, -304, 30], [45, -437, 30], [19, -535, 28], [6, -569, 28], [20, -672, 30], [8, -720, 34]] }, { pts: [[-31, 716, 24], [-48, 611, 26], [-81, 555, 26], [-108, 415, 26], [-111, 332, 28], [-140, 180, 28], [-171, 28, 30], [-180, -127, 30]] }, { pts: [[351, 606, 30], [318, 531, 30], [314, 492, 30], [379, 374, 30], [420, 320, 30], [386, 168, 30], [359, 104, 30], [304, 58, 30], [236, -59, 30]] }, { g: 1, pts: [[-47, 725, 24], [40, 742, 24], [88, 745, 26]] }],
    env: { hour: 11.2, dec: -12, cloud: .45, haze: 1.1, wind: 1.4, snow: .25, valley: .3, seed: .52, temp: -3 },
    layout: T => { lips(T, hits); return [...banks(T), { t: 'gate', x: -26, z: 731, r: .5, p: { w: 6 } }]; }, hits,
  },
});
