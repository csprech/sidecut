// The west side of the Aiguille du Midi above Chamonix, France, from the needle with the cable car station down to the Glacier des Bossons. Heights from the French laser survey, crevasses bridged as they are in March.
// Seen from below: the station on the left, under it the gully between the two needles, then the hanging Glacier Rond with its ice cliffs, the open wall in the middle, and the Couloir des Cosmiques on the right, just below the hut.
import { pads, cone } from './pads.js';
const OUT = [[-20, -150], [40, -182]], EXIT = [[98, 402], [78, 380], [56, 346], [42, 322], [30, 280], [16, 232], [-6, 190], [-26, 160], [-42, 122], [-52, 92], [-72, 58], [-81, 30], [-85, 6], [-89, -12], [-93, -30], [-97, -52], [-100, -78], [-78, -116], ...OUT]; // the couloir everything on the left side drains into
export default place => ({
  name: 'Chamonix', region: 'Aiguille du Midi, France', elev: [3680, 2750], level: 3, lat: 45.875, lon: 6.876, blurb: 'The cable car ends on a needle of rock at 3,842 metres. Below it hangs a glacier with no way out but a couloir. Nine hundred metres at forty-five degrees, down to the Bossons.',
  drops: [{ id: 'ridge', name: 'Cosmiques ridge', x: -60, z: 697, yaw: 0, foot: 1, note: 'On foot from the station, forty minutes' }, { id: 'hut', name: 'Refuge des Cosmiques', x: -214, z: 744, yaw: 0, foot: 1, note: 'The hut on the ridge' }, { id: 'bridge', name: 'Footbridge', x: 334, z: 899, yaw: 0, foot: 1, note: 'Down a rope from the station' }],
  runs: [
    { name: 'Glacier Rond', sub: 'Onto the hanging ice, left before the edge, out through the couloir', pts: [[-60, 697], [-60, 684], [-60, 670], [-55, 656], [-40, 642], [-8, 622], [28, 596], [56, 566], [78, 532], [98, 502], [118, 472], [120, 452], [110, 428], ...EXIT], hits: 2 },
    { name: 'Couloir des Cosmiques', sub: 'Eight hundred metres between two walls, straight below the hut', pts: [[-214, 744], [-232, 736], [-241, 724], [-243, 704], [-238, 680], [-228, 650], [-222, 618], [-224, 580], [-227, 546], [-222, 516], [-218, 500], [-226, 474], [-235, 450], [-238, 420], [-243, 400], [-240, 372], [-243, 340], [-256, 314], [-264, 284], [-274, 254], [-284, 222], [-287, 192], [-288, 160], [-280, 132], [-264, 108], [-257, 70], [-253, 20], [-252, -20], [-246, -56], [-210, -96], [-140, -136], ...OUT], hits: 2 },
    { name: 'Middle wall', sub: 'Between the two couloirs, where the wall opens up', pts: [[-128, 706], [-146, 694], [-172, 692], [-186, 672], [-200, 650], [-220, 616], [-224, 580], [-227, 546], [-222, 512], [-204, 474], [-199, 440], [-196, 404], [-189, 378], [-191, 352], [-192, 332], [-198, 306], [-198, 288], [-190, 262], [-166, 224], [-158, 198], [-156, 174], [-156, 128], [-142, 106], [-132, 84], [-112, 64], [-94, 48], [-85, 22], [-86, 2], [-89, -12], [-93, -30], [-97, -52], [-100, -78], [-78, -116], ...OUT], hits: 3 },
    { name: 'Under the bridge', sub: 'The gully between the two needles, fifty degrees from the first turn', pts: [[334, 899], [333, 884], [333, 872], [320, 862], [311, 848], [302, 838], [292, 824], [280, 804], [270, 784], [262, 756], [250, 728], [238, 706], [230, 676], [220, 650], [204, 628], [186, 605], [166, 577], [147, 547], [134, 516], [125, 486], [120, 458], [110, 428], ...EXIT], hits: 4 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .9, ice: .05, trees: { density: 0, line: 2000 }, spawn: { x: -60, z: 697 }, glacier: { amount: .35, dir: .6 },
    env: { hour: 15.6, cloud: .14, haze: .6, wind: 3, snow: 0, seed: .44, dec: -3, temp: -11 },
    layout: T => { pads(T, [[-60, 697, 2.4], [-214, 744, 2.4], [-128, 706, 2.2], [334, 899, 2.2]]); cone(T, [-91, -18], [-104, -96]); return []; },
  },
});
