// The west side of the Aiguille du Midi above Chamonix, France, from the needle with the cable car station down to the Glacier des Bossons. Heights from the French laser survey, crevasses bridged as they are in March.
// Seen from below: the station on the left, under it the gully between the two needles, then the hanging Glacier Rond with its ice cliffs, the open wall in the middle, and the Couloir des Cosmiques on the right, just below the hut.
import { pads, cone, fill } from './pads.js';
const OUT = [[-20, -150], [40, -182]], EXIT = [[106, 432], [101, 414], [92, 395], [76, 376], [60, 354], [42, 322], [30, 280], [16, 232], [-6, 190], [-26, 160], [-42, 122], [-52, 92], [-72, 58], [-81, 30], [-85, 6], [-89, -12], [-93, -30], [-97, -52], [-100, -78], [-78, -116], ...OUT]; // the couloir everything on the left side drains into
export default place => ({
  name: 'Chamonix', region: 'Aiguille du Midi, France', elev: [3680, 2750], level: 3, lat: 45.875, lon: 6.876, blurb: 'The cable car ends on a needle of rock at 3,842 metres. From there you walk out along the ridge with your board on your back. Below hangs a glacier with no way out but a couloir: nine hundred metres at forty-five degrees, down to the Bossons.',
  card: [-330, 560, 132, 4, 170], stand: { x: -220, z: -260 },
  runs: [
    { name: 'Glacier Rond', sub: 'Onto the hanging ice, left before the edge, out through the couloir', pts: [[-60, 697], [-60, 684], [-60, 670], [-55, 656], [-40, 642], [-8, 622], [28, 596], [56, 566], [74, 538], [82, 510], [83, 478], [84, 454], [94, 438], ...EXIT], hits: 2 },
    { name: 'Couloir des Cosmiques', sub: 'Eight hundred metres between two walls, straight below the hut', pts: [[-214, 744], [-232, 736], [-241, 724], [-243, 704], [-238, 680], [-228, 650], [-222, 618], [-224, 580], [-227, 546], [-222, 516], [-218, 500], [-226, 474], [-235, 450], [-238, 420], [-243, 400], [-240, 372], [-243, 340], [-256, 314], [-264, 284], [-274, 254], [-284, 222], [-290, 192], [-296, 160], [-296, 128], [-284, 98], [-262, 68], [-256, 20], [-252, -20], [-252, -64], [-224, -94], [-140, -136], ...OUT], hits: 2 },
    { name: 'Middle wall', sub: 'Half way down the couloir, then out to the right onto the open wall', pts: [[-128, 706], [-146, 694], [-172, 692], [-186, 672], [-200, 650], [-220, 616], [-224, 580], [-227, 546], [-222, 516], [-220, 494], [-226, 470], [-235, 448], [-238, 420], [-242, 398], [-240, 372], [-244, 340], [-250, 312], [-242, 286], [-232, 264], [-214, 248], [-190, 238], [-170, 222], [-160, 198], [-156, 174], [-156, 128], [-142, 106], [-132, 84], [-112, 64], [-94, 48], [-85, 22], [-86, 2], [-89, -12], [-93, -30], [-97, -52], [-100, -78], [-78, -116], ...OUT], hits: 3 },
    { name: 'Under the bridge', sub: 'The gully between the two needles, fifty degrees from the first turn', pts: [[334, 899], [333, 884], [333, 872], [320, 862], [311, 848], [302, 838], [292, 824], [280, 804], [270, 784], [262, 756], [250, 728], [238, 706], [230, 676], [220, 650], [204, 628], [186, 608], [168, 586], [152, 572], [136, 556], [124, 536], [114, 510], [110, 486], [112, 466], [107, 448], ...EXIT], hits: 4 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .9, ice: .05, trees: { density: 0, line: 2000 }, spawn: { x: -60, z: 697 }, glacier: { amount: .2, dir: .6 }, dress: 'midi', rock: { col: [.285, .232, .186], col2: [.152, .134, .120] },
    env: { hour: 17.3, cloud: .14, haze: .6, wind: 3, snow: 0, seed: .44, dec: -3, temp: -11 },
    layout: T => { pads(T, [[-60, 697, 2.4], [-214, 744, 2.4], [-128, 706, 2.2], [334, 899, 2.2]]); cone(T, [-91, -18], [-104, -96]); fill(T); return []; },
  },
});
