// Vilyuchinsky, 2,173 m, Kamchatka (52.70 N, 158.28 E): the north-east side of the cone, from the summit to 950 m. Heights from ArcticDEM at 2 m. Straight ahead lie Avacha Bay and, 72 km away, the volcanoes Koryaksky and Avachinsky; behind the summit Mutnovsky and Gorely, 30 and 25 km.
export default place => ({
  name: 'Vilyuchinsky', region: 'Kamchatka, Russia', elev: [2171, 950], level: 3, lat: 52.70, lon: 158.28, blurb: 'A volcano on the Pacific coast, asleep for ten thousand years. Ribs and gullies run straight down from the summit for more than a thousand metres. Its neighbours across the bay still smoke.',
  profile: [2171, 2149, 2111, 2070, 2042, 2015, 1996, 1979, 1951, 1920, 1882, 1841, 1809, 1781, 1749, 1708, 1676, 1649, 1622, 1596, 1570, 1544, 1517, 1490, 1466, 1442, 1418, 1393, 1369, 1345, 1319, 1293, 1270, 1247, 1226, 1204, 1185, 1165, 1142, 1119, 1097, 1077, 1057, 1038, 1020, 999, 979, 957],
  drops: [
    { id: 'west', name: 'The west shoulder', x: -216, z: 700, yaw: -20, note: 'Under the rocks, over the widest slope' },
    { id: 'saddle', name: 'The saddle', x: 11, z: 663, yaw: -20, note: 'A step in the middle of the face' },
    { id: 'east', name: 'The east ridge', x: 320, z: 661, yaw: 0, note: 'A flat knob with cliffs on three sides' },
    { id: 'summit', name: 'The summit', x: 1, z: 922, yaw: 0, note: 'The highest point, 2,171 m' }],
  card: [-350, -1500, 160, 8, 300],
  runs: [
    { name: 'West slope', sub: '850 m of open snow, nothing steeper than 37 degrees', hits: 4, w: 150, pts: [[-216, 698], [-209, 658], [-226, 615], [-258, 581], [-283, 540], [-303, 498], [-313, 452], [-319, 406], [-339, 362], [-347, 316], [-357, 271], [-377, 227], [-399, 185], [-420, 142], [-430, 96], [-437, 50], [-438, 2], [-438, -94], [-446, -188], [-442, -331], [-442, -523], [-442, -715], [-442, -948]] },
    { name: 'Middle valley', sub: 'Down the hollow between two ribs, 30 degrees on average', hits: 5, w: 130, pts: [[12, 662], [41, 643], [74, 611], [109, 581], [120, 537], [102, 494], [74, 457], [46, 419], [22, 378], [0, 335], [-21, 292], [-28, 246], [-26, 199], [-26, 151], [-30, 104], [-40, 58], [-42, 11], [-43, -85], [-61, -129], [-83, -172], [-104, -215], [-110, -261], [-114, -309], [-114, -500], [-114, -692], [-115, -788], [-122, -947]] },
    { name: 'Long gully', sub: 'One gully from the saddle to the bottom, 1,050 m down', hits: 5, w: 130, pts: [[12, 662], [33, 641], [66, 610], [107, 588], [133, 549], [154, 506], [166, 460], [171, 414], [171, 367], [136, 342], [105, 308], [98, 262], [98, 166], [92, 120], [90, 72], [90, -120], [90, -312], [90, -504], [90, -696], [90, -948]] },
    { name: 'Round the summit rocks', sub: '1,170 m. Along the ridge, 45 degrees for the first pitch, then open snow', hits: 6, w: 130, pts: [[1, 922], [-27, 946], [-74, 948], [-115, 930], [-133, 888], [-144, 843], [-166, 804], [-163, 757], [-180, 714], [-201, 674], [-209, 628], [-226, 584], [-238, 539], [-243, 492], [-263, 449], [-283, 406], [-290, 359], [-302, 314], [-323, 271], [-338, 227], [-338, 179], [-342, 132], [-345, 84], [-364, 41], [-374, -53], [-389, -97], [-390, -289], [-386, -384], [-386, -528], [-379, -574], [-363, -619], [-362, -947]] },
    { name: 'East ribs', sub: 'Off the knob and over the cliff under it, 40 m down, then the outer gully', hits: 7, w: 130, pts: [[320, 659], [302, 615], [298, 592], [312, 572], [328, 552], [342, 536], [358, 503], [384, 464], [394, 420], [394, 228], [391, 180], [386, 133], [366, 90], [354, 45], [354, -51], [367, -96], [358, -188], [358, -476], [354, -523], [354, -948]] },
    { name: 'Straight down', sub: 'From the summit over the rocks and the face, 1,200 m down', hits: 8, w: 130, pts: [[1, 922], [-1, 877], [0, 833], [6, 786], [6, 738], [10, 691], [22, 646], [23, 599], [26, 551], [40, 506], [42, 459], [53, 414], [47, 369], [46, 322], [46, 274], [46, 82], [46, -110], [46, -302], [46, -542], [46, -782], [46, -947]] }],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .9, ice: .04, trees: { density: 0, line: 0, size: .7 }, spawn: { x: -216, z: 700 }, water: { level: 0, kind: 'sea' },
    env: { hour: 7.6, dec: 11, cloud: .12, haze: .5, wind: 3, snow: 0, seed: .37, temp: -10 }, layout: place([]),
    steam: [{ x: 1412, z: -70634, y: 2690, w: 320, h: 1250, l: 3800, k: 1 }, { x: -9900, z: -73300, y: 3150, w: 150, h: 480, l: 1700, k: .6 }, { x: 9262, z: 28477, y: 1880, w: 330, h: 1300, l: 3600, k: 1 }, { x: -6731, z: 23571, y: 1760, w: 170, h: 480, l: 1800, k: .6 }], // Avachinsky, Koryaksky, Mutnovsky, Gorely
  },
});
