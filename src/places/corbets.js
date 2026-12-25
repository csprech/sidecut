// Corbet's Couloir and the east side of Rendezvous Mountain, Jackson Hole, Wyoming: from the top of the tram down to the Thunder chair. The ground is the 1 m survey of the USGS, the trees stand where the aerial photograph shows them,
// runs, lifts and houses where OpenStreetMap has them. The couloir as published: a jump of 10 to 20 feet off the cornice, rock on three sides, 15 m from wall to wall, 40 degrees below, 600 feet down to the floor of Tensleep Bowl.
const CHAIR = [[-98, -416], [-80, -476], [-74, -536], [-68, -596], [-51, -654], [-33, -712], [-11, -767], [31, -812], [83, -841], [112, -878]]; // down the Amphitheater to the Thunder chair
const BOWL = [[-10, 671], [-27, 645], [-41, 612], [-58, 578], [-78, 543], [-101, 508], [-126, 472]], CORNER = [[22, 782], [23, 764], [25, 752], [26, 745], [28, 736], [30, 722], [24, 710], [15, 700], [5, 687], ...BOWL]; // the goat path: past the end of the cornice, along the rider's left wall, one gets in with a hop
const CHUTES = [[-170, 467], [-216, 453], [-240, 428], [-244, 405], [-228, 375], [-205, 345], [-187, 312], [-190, 260], [-196, 200], [-200, 146]];
export default place => ({
  name: 'Corbet’s Couloir', region: 'Wyoming, USA', elev: [3177, 2414], level: 3, lat: 43.6, lon: -110.87,
  blurb: 'The best-known way into a run there is: over the cornice, between two walls of limestone, onto snow at forty degrees. Below lie Tensleep Bowl, a band of cliffs and seven hundred metres of mountain down to the chair. The tram goes past while you make up your mind.',
  drops: [{ id: 'tram', name: 'The tram', x: -58, z: 884, yaw: 12, foot: 1, note: 'Top dock, 3,176 m' }, { id: 'lip', name: 'The notch', x: 22, z: 782, yaw: 16, foot: 1, note: 'Forty metres above the cornice' }, { id: 'sublette', name: 'Sublette', x: 167, z: 562, yaw: -22, foot: 1, note: 'Top of the chair' }, { id: 'thunder', name: 'Thunder', x: 62, z: 90, yaw: 0, foot: 1, note: 'Top of the chair' }],
  runs: [
    { name: 'Corbet’s Couloir', sub: 'Off the cornice, right between the walls, out into the bowl', pts: [[22, 782], [28, 764], [32, 752], [33, 743], [30, 728], [25, 712], [16, 700], [5, 687], ...BOWL], way: CORNER, hits: 2 },
    { name: 'Tensleep', sub: 'The easy way: off the East Ridge into the open bowl, round the end of the cliffs, down the Cirque', pts: [[92, 588], [66, 562], [36, 532], [4, 502], [-30, 478], [-62, 463], [-122, 460], [-182, 463], [-242, 458], [-302, 444], [-346, 404], [-361, 347], [-402, 302], [-436, 254], [-446, 194], [-440, 150], [-430, 110], [-414, 74], [-393, 20], [-351, -25], [-310, -70], [-294, -126], [-290, -186], [-255, -236], [-213, -279], [-170, -322], [-131, -368], ...CHAIR], hits: 4 },
    { name: 'Paint Brush', sub: 'Over the shoulder and down beside the rocks', pts: [[62, 90], [54, 58], [28, 34], [-4, 20], [-34, 8], [-64, -14], [-100, -38], [-114, -62], [-104, -92], [-72, -124], [-56, -154], [-58, -198], [-72, -240], [-84, -290], [-88, -340], [-94, -380], ...CHAIR], hits: 4 },
    { name: 'Tower Three Chute', sub: 'Along the top of the rocks, then the slot between them and the trees', pts: [[62, 90], [90, 36], [102, -24], [110, -84], [88, -134], [60, -160], [38, -184], [16, -204], [-8, -212], [-30, -224], [-48, -250], [-60, -290], [-68, -330], [-82, -376], ...CHAIR], hits: 4 },
    { name: 'S&S Couloir', sub: 'The door beside it, and farther to fall. Then through the Expert Chutes', pts: [[50, 726], [48, 706], [47, 692], [45, 683], [39, 675], [20, 659], [-15, 628], [-38, 590], [-63, 553], [-95, 521], [-130, 487], ...CHUTES], way: [[50, 726], [47, 735], [41, 742], [35, 738], [30, 728], ...CORNER.slice(5), ...CHUTES], hits: 6 },
  ],
  card: [-60, 560, 165, 14, 60],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .85, ice: .03, trees: { density: .4, line: 3010, size: .95 }, spawn: { x: 22, z: 782, h: .28 },
    lifts: [{ name: 'Thunder', foot: [146, -914], top: [74, 107], z: [66, 36, -23, -225, -328, -429, -548, -589, -689, -774, -812, -898], H: 11 }, { name: 'Sublette', foot: [663, -419], top: [174, 588], z: [560, 403, 345, 236, 204, 28, -90, -200, -300, -386], H: 11, side: -1 }],
    dress: 'corbets', tram: { top: [-92, 908, 10.6], towers: [[-57.5, 751, 15], [33, 335, 28], [121, -67, 34], [243, -614, 38]], foot: [678, -2597, 1940] }, blow: [.64, .77], // where OpenStreetMap has them
    houses: [{ x: -92.9, z: 911.9, yaw: .2147, w: 19.2, d: 26, h: 13, low: 9, drift: .5 }, { x: -66, z: 935, yaw: -.416, w: 10.5, d: 22, h: 6, drift: .9 }, { x: -14, z: 843, yaw: -.62, w: 7, d: 9, h: 3.4, drift: .8 }, ...[[-57.5, 751, 15], [33, 335, 28], [121, -67, 34], [243, -614, 38]].map(([x, z, h]) => ({ x, z, yaw: .2147, w: 3.4 + h * .11, d: 3.4 + h * .11, h: h - 9 }))],
    env: { hour: 9.6, dec: -8, cloud: .1, haze: .6, wind: 2, snow: 0, seed: .31, temp: -9 }, layout: place([]),
  },
});
