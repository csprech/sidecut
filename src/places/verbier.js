// The north face of the Bec des Rosses above Verbier, Switzerland, where the last contest of the freeride winter is held every March.
// Seen from below: the east face and its bowl on the left, three ribs of rock with snow between them, the Petit Bec on the right. Cliffs along the foot, then the flat with the finish.
import { pads, fill } from './pads.js';
const OUT = [[-24, 396], [-100, 240]], TOP = [50, 922];
export default place => ({
  name: 'Bec des Rosses', region: 'Verbier, Switzerland', elev: [3222, 2650], level: 3, lat: 46.07, lon: 7.3, blurb: 'The last contest of the freeride winter is held here. Six hundred metres at fifty degrees, rock everywhere, and the judges watching from across the valley.',
  drops: [{ id: 'summit', name: 'Summit', x: 50, z: 922, yaw: 0, note: 'The contest start' }],
  runs: [
    { name: 'East Face', sub: 'The easiest way off the top, and still forty-five degrees', pts: [[136, 937], [146, 916], [170, 890], [216, 857], [294, 852], [340, 832], [364, 800], [374, 760], [368, 710], [350, 665], [320, 630], [272, 600], [210, 562], [150, 536], [92, 505], ...OUT], hits: 2 },
    { name: 'Dog Leg', sub: 'A narrow gully, a bend, then the chute', pts: [[118, 921], [119, 908], [118, 895], [120, 876], [130, 860], [147, 846], [163, 830], [176, 808], [178, 795], [170, 772], [156, 744], [148, 720], [152, 688], [146, 650], [118, 612], [112, 570], [92, 520], ...OUT], hits: 2 },
    { name: 'Petit Bec', sub: 'From the lower start on the west shoulder', pts: [[-130, 824], [-130, 810], [-124, 796], [-120, 740], [-126, 690], [-130, 650], [-134, 610], [-137, 575], [-134, 530], [-116, 440], [-100, 340], [-100, 240]], hits: 2 },
    { name: 'West Side', sub: 'From the shoulder of the ridge, between the ribs, out through the gap', pts: [[-37, 889], [-37, 876], [-34, 862], [-27, 840], [-31, 815], [-32, 790], [-78, 658], [-72, 626], [-60, 596], [-62, 566], [-68, 536], [-80, 330], [-100, 240]], hits: 3 },
    { name: 'Central Couloir', sub: 'Straight from the summit. Sixty degrees at the entrance', pts: [TOP, [58, 908], [57, 893], [56, 880], [54, 866], [54, 838], [46, 822], [42, 790], [58, 756], [70, 742], [62, 722], [44, 706], [16, 676], [32, 648], [26, 620], [10, 588], [14, 560], [26, 538], [-8, 446], [-100, 240]], hits: 3 },
    { name: 'Straight Down', sub: 'Over the band in the middle of the face and over the one at the foot', pts: [TOP, [58, 908], [57, 893], [56, 880], [54, 866], [54, 838], [46, 822], [42, 790], [44, 768], [50, 744], [46, 722], [24, 694], [8, 668], [4, 640], [2, 612], [-2, 590], [-10, 566], [-28, 540], [-40, 460], [-100, 240]], hits: 5 },
  ],
  card: [399, -391, 196.5, 3, 5], stand: { x: 402, z: -353 },
  spec: {
    dress: 'bec', groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .85, ice: .05, trees: { density: 0, line: 2000 }, spawn: { x: 50, z: 922 },
    env: { hour: 10.5, cloud: .12, haze: .6, wind: 2, snow: 0, valley: .76, valleyAlt: 2320, seed: .31, dec: 0 },
    layout: T => { pads(T, [[50, 922, 2.4], [136, 937, 2], [118, 921, 2.2], [-37, 889, 2.2], [-130, 824, 2.2]]); fill(T); return []; },
  },
});
