// Geitgaljen, 1,085 m, on Austvagoya in Lofoten, Norway: the south-west side, from the notches between its towers down to the shore of Austpollen, an arm of the Austnesfjord. Heights from the national laser survey at 1 m, the sea at 0.
// Seen from the fjord: the west tower with its snowfield on the left, a wide gully beside it, the double tower of the summit in the middle, the couloir right of it, and the south tower on the right with the steep side that only the last line takes.
import { pads, cone, sluff, fill } from './pads.js';
const SHORE = [[-70, -380], [-94, -452], [-118, -524], [-140, -596]];
const CABINS = [[-66, -664, .10, 5.6, 8.6], [-83, -665, -.06, 5.8, 9], [-99, -664, .05, 5.4, 8.4], [-139, -667, -.12, 5.8, 9], [-155, -660, .08, 5.6, 8.6], [-171, -656, -.05, 5.4, 9.4], [-208, -661, .12, 5.8, 9], [-223, -664, -.10, 5.6, 8.6], [-268, -665, .06, 5.6, 9], [-119, -661, .02, 8.6, 14.5]]; // the red cabins on the shore, the last one is the quay house (src/render/alps.js draws them): land end, heading, width, length
const FLOOR = [[-228, 376, 0], [-229, 360, .8], [-224, 344, 1.2], [-216, 332, 1.6], [-213, 314, 1.6], [-207, 298, 1.6], [-200, 280, 2], [-194, 262, 2], [-189, 248, 2], [-182, 236, 2], [-175, 226, 2], [-168, 212, 2.5], [-160, 201, 3.5], [-152, 187, 4.5], [-145, 176, 5], [-140, 164, 5], [-138, 150, 5], [-138, 141, 4.5], [-138, 128, 4], [-138, 110, 3.5], [-139, 96, 3], [-139, 82, 2.5], [-136, 70, 2.5], [-134, 58, 2.5], [-135, 44, 2.5], [-138, 32, 2.5], [-140, 20, 2.5], [-142, 8, 2.5], [-148, -2, 2.5], [-152, -14, 2.5], [-152, -28, 2], [-151, -42, 1.5], [-152, -60, 1], [-156, -80, 0]];
const UPPER = [[-262, 842, 0], [-256, 824, .8], [-246, 806, 1.2], [-243, 790, 1.4], [-245, 770, 1.6], [-250, 740, 1.4], [-252, 700, 1.2], [-246, 660, 1.2], [-240, 620, 1.2], [-233, 566, 1.2], [-232, 520, 1.4], [-232, 456, 1.2], [-241, 438, 1.2], [-245, 429, 1], [-240, 418, 1], [-234, 409, .9], [-225, 397, .8], [-223, 388, .5], [-224, 376, 0]];
const NECK = [[266, 860, 0], [257, 842, .6], [251, 826, 1.2], [250, 812, 1.5], [252, 798, 1.5], [254, 782, 1], [252, 760, .5], [250, 740, 0]];
export default place => ({
  name: 'Lofoten', region: 'Geitgaljen, Norway', elev: [910, 0], level: 3, lat: 68.34, lon: 14.80, blurb: 'Granite towers that stand in the sea, two hundred kilometres north of the Arctic Circle. You walk up from the shore with the board on your back, and one couloir takes you nine hundred metres down to the red cabins by the fjord.',
  card: [-155, -825, 179, 15, 20], stand: { x: -140, z: -610 },
  drops: [
    { id: 'couloir', name: 'Summit notch', x: -179, z: 854, yaw: 0, foot: 1, note: 'Three hours on skins from the fjord' },
    { id: 'west', name: 'West gully', x: 226, z: 903, yaw: 0, foot: 1, note: 'The classic skin track up from Austpollen' },
    { id: 'tower', name: 'West tower', x: 290, z: 958, yaw: 0, foot: 1, note: 'Bootpack to the crest above the snowfield' },
    { id: 'south', name: 'South tower', x: -262, z: 847, yaw: 0, foot: 1, note: 'On foot onto the narrow south chute' },
  ],
  runs: [
    { name: 'West gully', sub: 'The way up is the way down. Wide, even, thirty-five degrees', hits: 2, pts: [[226, 903], [222, 880], [218, 846], [218, 814], [208, 785], [196, 756], [192, 702], [188, 654], [172, 606], [150, 540], [130, 470], [118, 418], [114, 360], [112, 294], [88, 222], [64, 150], [40, 78], [30, 8], [20, -66], [0, -142], [-20, -216], [-45, -300], ...SHORE] },
    { name: 'The couloir', sub: 'From the notch beside the summit, between two walls, down to the sea', hits: 2, pts: [[-179, 854], [-176, 842], [-160, 804], [-142, 756], [-122, 747], [-104, 742], [-62, 690], [-40, 655], [-20, 620], [10, 592], [44, 562], [60, 520], [70, 468], [78, 418], [78, 346], [74, 272], [50, 200], [26, 128], [2, 56], [-8, -14], [-8, -90], [-26, -162], [-50, -234], [-62, -308], ...SHORE] },
    { name: 'The step', sub: 'The west gully again, then straight at the band of rock in the middle of the bowl. Two small drops, one after the other', hits: 3, pts: [[226, 903], [222, 880], [218, 846], [218, 814], [210, 785], [212, 756], [222, 700], [228, 620], [232, 540], [232, 460], [230, 390], [224, 340], [212, 312], [200, 286], [199, 262], [202, 244], [203, 220], [190, 160], [160, 80], [120, 0], [84, -80], [50, -160], [20, -236], [-10, -300], [-40, -350], ...SHORE] },
    { name: 'West tower', sub: 'From the crest through a slot into the snowfield under the tower, and out by the neck at its right corner', hits: 3, pts: [[290, 958], [289, 949], [288, 938], [288, 924], [286, 905], [280, 886], [273, 870], [265, 857], [257, 842], [251, 826], [250, 812], [252, 798], [254, 782], [252, 760], [250, 740], [246, 694], [236, 640], [222, 590], [214, 540], [204, 470], [186, 400], [162, 340], [144, 290], [130, 230], [108, 150], [86, 70], [64, -10], [40, -90], [16, -170], [-10, -250], [-40, -330], ...SHORE] },
    { name: 'South gully', sub: 'Off the south tower into a runnel eight metres wide, five hundred metres long and never flatter than forty', hits: 4, pts: [[-262, 847], ...UPPER.slice(1, -1).map(p => [p[0], p[1]]), ...FLOOR.map(p => [p[0], p[1]]), [-176, -120], [-190, -160], [-188, -230], [-160, -310], [-136, -400], [-132, -480], [-138, -550], [-140, -596]] },
  ],
  spec: {
    dress: 'rorbu', houses: CABINS.map(([x, z, yaw, w, d]) => ({ x: x + Math.sin(yaw) * d / 2, z: z - Math.cos(yaw) * d / 2, yaw, w, d, h: 13, low: 3 })),
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .85, rock: { col: [.148, .150, .158], col2: [.084, .086, .093] }, ice: .06, trees: { density: 0, line: 0, size: 1 }, spawn: { x: -179, z: 854 }, water: { level: 0, kind: 'fjord' },
    env: { hour: 15.5, cloud: .22, haze: .7, wind: 3, snow: 0, seed: .37, dec: -8, temp: -4 },
    layout: T => { pads(T, [[-179, 854, 2, .03, .8], [226, 903, 2.4], [290, 958, 2.4], [-262, 847, 2.2]]); sluff(T, UPPER, 6.5, 12); sluff(T, FLOOR, 6.5, 30); sluff(T, NECK, 5, 20); sluff(T, [[290, 952, 0], [288, 944, .6], [288, 934, 1], [288, 922, .8], [286, 908, 0]], 4, 12); cone(T, [199, 242], [198, 196], 6, 16); fill(T); return []; },
  },
});
