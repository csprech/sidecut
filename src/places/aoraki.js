// The Armchair, 2,068 m, in the Liebig Range: heli ski ground above the Tasman Lake, straight across the glacier from Aoraki / Mount Cook. Heights from the 1 m laser survey of New Zealand.
import { pads } from './pads.js';
export default place => ({
  name: 'Aoraki', region: 'Liebig Range, New Zealand', elev: [2005, 828], level: 3, lat: -43.677, lon: 170.215, blurb: 'Heli country above the Tasman Lake. Eleven hundred metres of couloirs and long flutes, with the highest peak of New Zealand across the glacier.',
  drops: [{ id: 'seat', name: 'The seat', x: -170, z: 880, yaw: 0, note: 'Helicopter, on the wide snowfield under the summit' }, { id: 'summit', name: 'Under the summit', x: 106, z: 884, yaw: -20, note: 'Helicopter, on a flat place at 2,000 m. The hard lines start here' }, { id: 'arm', name: 'The west arm', x: -444, z: 378, yaw: 0, note: 'Helicopter. The easiest way down starts here' }],
  runs: [
    { name: 'West arm', sub: 'Round the side', pts: [[-443, 378], [-440, 326], [-405, 307], [-377, 248], [-379, 220], [-407, 180], [-397, 143], [-403, 118], [-385, 96], [-343, 77], [-330, 64], [-334, 36], [-352, 23], [-351, 13], [-330, -22], [-288, -55], [-267, -107], [-257, -188], [-137, -429], [-136, -502], [-127, -529], [-127, -633], [-198, -777]], hits: 3 },
    { name: 'The notch', sub: 'Couloir off the saddle', pts: [[-144, 664], [-154, 553], [-141, 522], [-148, 457], [-107, 407], [-83, 364], [-81, 268], [-90, 240], [-60, 166], [-65, 128], [-116, 40], [-117, -709], [-148, -777]], hits: 4 },
    { name: 'Diagonal', sub: 'From the summit, under the castle', pts: [[120, 894], [86, 888], [52, 895], [14, 868], [-26, 803], [-92, 744], [-113, 706], [-136, 688], [-144, 620], [-139, 598], [-112, 559], [-106, 529], [-86, 525], [-46, 489], [-21, 481], [3, 496], [23, 497], [75, 466], [128, 449], [152, 406], [192, 362], [223, 298], [231, 213], [226, 158], [251, 69], [234, 9], [239, -25], [239, -170]], hits: 4 },
    { name: 'The steps', sub: 'Four cliffs and a way round each', pts: [[-262, 481], [-318, 442], [-333, 407], [-347, 400], [-345, 264], [-368, 250], [-374, 233], [-364, 206], [-339, 195], [-321, 174], [-330, 152], [-329, 128], [-308, 98], [-286, 92], [-273, 53], [-272, -49], [-249, -103], [-248, -439], [-219, -508], [-218, -635], [-199, -680], [-199, -777]], hits: 5 },
    { name: 'The castle', sub: 'Through the black walls', pts: [[114, 896], [129, 863], [133, 824], [124, 812], [129, 781], [161, 743], [178, 753], [199, 738], [218, 705], [236, 641], [235, 624], [208, 602], [206, 583], [189, 563], [149, 539], [143, 528], [114, 519], [138, 504], [139, 491], [160, 468], [159, 449], [151, 440], [155, 413], [188, 374], [223, 303], [224, 184], [251, 70], [236, 14], [236, -54], [255, -108], [255, -171], [245, -222], [198, -344], [197, -695]], hits: 5 },
  ],
  card: [-60, 600, 16, -10, 30],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .9, ice: .05, trees: { density: 0, line: 0, size: 1 }, spawn: { x: -168, z: 880 }, water: { level: 704, kind: 'lake', ice: .3, tint: [.070, .190, .195] }, far: { bare: 850, land: [.150, .135, .115], hold: .3 },
    env: { hour: 11, dec: 11, cloud: .12, haze: .35, wind: 3, snow: 0, seed: .41 }, layout: T => { pads(T, [[-170, 880, 5], [106, 884, 4.5], [-444, 378, 5]]); return []; },
  },
});
