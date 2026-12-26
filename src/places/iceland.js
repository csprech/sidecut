// Eilifur, 948 m, on Latrastrond facing Eyjafjordur and the Trollaskagi peninsula in northern Iceland (66.11 N, 18.29 W). Heights from ArcticDEM at 2 m, the Greenland Sea at 0.
// Seen from the fjord: an open snow flank on the left, two parallel chutes cut through dark basalt bands in the middle, a ribbed volcanic face beside them, and a broad moraine cirque under black cliffs on the right.
import { pads, fill } from './pads.js';
export default place => ({
  name: 'Trollaskagi', region: 'Eyjafjordur, Iceland', elev: [885, 25], level: 3, lat: 66.11, lon: -18.29, blurb: 'Volcanic basalt ridges rising straight out of the North Atlantic, just south of the Arctic Circle. The helicopter sets you down on the wind-scoured crest for nine hundred metres of ocean-view turns all the way to the sea cliffs.',
  card: [160, 650, -28, -16, 22], stand: { x: -40, z: -870 },
  drops: [
    { id: 'crest', name: 'High crest', x: 44, z: 1007, yaw: -15, note: 'Helicopter, on the 884 m summit ridge above the basalt ribs' },
    { id: 'summit', name: 'Summit ridge', x: -120, z: 975, yaw: 0, note: 'Helicopter, broad snow above the twin chutes' },
    { id: 'north', name: 'North shoulder', x: -355, z: 870, yaw: 10, note: 'Helicopter, open north flank overlooking Eyjafjordur' },
    { id: 'cirque', name: 'South shoulder', x: 330, z: 712, yaw: 0, note: 'Helicopter, on the lip of the basalt cirque' },
  ],
  runs: [
    { name: 'North flank', sub: 'Wide-open Arctic heli snow from the north shoulder straight toward the fjord', hits: 3, w: 120, pts: [[-355, 870], [-370, 810], [-380, 740], [-392, 660], [-418, 570], [-442, 480], [-458, 390], [-465, 300], [-472, 210], [-476, 120], [-476, 30], [-476, -60], [-476, -150], [-472, -240], [-472, -330], [-468, -420], [-456, -510], [-442, -600], [-428, -690], [-400, -740]] },
    { name: 'West chute', sub: 'From the summit ridge into the main basalt couloir, then open snow to the sea bench', hits: 4, w: 110, pts: [[-120, 975], [-115, 910], [-112, 840], [-114, 770], [-120, 700], [-126, 620], [-132, 540], [-152, 460], [-164, 380], [-174, 300], [-182, 220], [-196, 140], [-212, 60], [-232, -20], [-244, -100], [-252, -180], [-258, -260], [-262, -340], [-268, -420], [-282, -500], [-300, -580], [-318, -660], [-320, -740], [-280, -810]] },
    { name: 'Twin gully', sub: 'Off the high crest into the inner chute between the basalt bands, down to the shore', hits: 4, w: 110, pts: [[36, 995], [10, 940], [-22, 870], [-48, 800], [-68, 720], [-82, 640], [-74, 560], [-56, 480], [-20, 400], [-18, 340], [-32, 280], [-56, 220], [-86, 160], [-112, 100], [-126, 30], [-132, -50], [-130, -130], [-122, -210], [-114, -290], [-108, -370], [-106, -450], [-104, -530], [-102, -610], [-96, -690], [-84, -770], [-60, -850]] },
    { name: 'Basalt ribs', sub: 'Steep volcanic ribs under the high crest, dropping over the crescent moraine to the bay', hits: 5, w: 110, pts: [[36, 995], [32, 920], [34, 840], [42, 760], [54, 680], [72, 600], [92, 520], [116, 440], [136, 360], [146, 280], [148, 200], [142, 120], [126, 40], [104, -40], [82, -120], [64, -200], [52, -280], [48, -360], [48, -440], [56, -520], [68, -600], [82, -680], [94, -760], [104, -840], [110, -910]] },
    { name: 'South cirque', sub: 'Beneath the black basalt cliffs and through the glacial moraine bowl to the beach', hits: 4, w: 120, pts: [[330, 712], [362, 650], [382, 580], [394, 500], [408, 420], [418, 340], [422, 260], [424, 180], [422, 100], [404, 20], [366, -40], [336, -110], [322, -190], [314, -270], [296, -350], [276, -430], [286, -510], [302, -590], [286, -670], [254, -750], [228, -830]] },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .88, rock: { col: [.072, .075, .082], col2: [.040, .042, .048] }, ice: .08, trees: { density: 0, line: 0, size: 1 }, spawn: { x: -120, z: 975 }, water: { level: 0, kind: 'fjord' },
    env: { hour: 15.4, cloud: .18, haze: .42, wind: 4, snow: 0, seed: .52, dec: -4, temp: -3 },
    layout: T => { pads(T, [[36, 995, 2.4], [-120, 975, 2.4], [-355, 870, 2.4], [330, 712, 2.4]]); fill(T); return []; },
  },
});
