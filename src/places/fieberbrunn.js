// Fieberbrunn, Tyrol: the north face of the Wildseeloder, where the freeride world tour comes almost every winter.
// Ground: the state's laser survey of Austria (BEV, 1 m). The peak, the lake under it and the bowl below are where they are; the lines on the face and their names are ours.
import { lips } from './lips.js';
const LOW = [[-125, 440], [-147, 384], [-156, 326], [-167, 267], [-186, 212], [-205, 160], [-236, 108], [-256, 52], [-268, -7]];
const hits = [[-104, 625, 0, 1.5, 9, 10], [-60, 575, -30, 1.4, 9, 9], [-120, 470, -10, 1.6, 10, 10], [-155, 335, -5, 1.5, 9, 10], [-185, 205, -15, 1.3, 9, 9], [-236, 100, -10, 1.4, 9, 10], [200, 760, 45, 1.3, 9, 9], [372, 640, 0, 1.3, 9, 9], [-300, 787, -85, 1.3, 9, 9]];
export default place => ({
  name: 'Fieberbrunn', region: 'Kitzbühel Alps, Austria', elev: [2118, 1576], level: 3, lat: 47.4355, lon: 12.5406, tz: 'Europe/Vienna', climate: 'transitional', kind: 'big',
  blurb: 'The Wildseeloder: five hundred metres of rock bands, spines and open snow from a pointed summit down into the bowl. The freeride world tour rides this face, and half of it is about finding the way in.',
  drops: [{ id: 'summit', name: 'Wildseeloder', x: 14, z: 796, yaw: 20, note: '2,118 m' }, { id: 'west', name: 'West shoulder', x: -185, z: 745, yaw: 10, note: 'The easier way in' }, { id: 'lake', name: 'Above the lake', x: 210, z: 992, yaw: 25, note: 'The back side' }],
  card: [-150, 60, 168, 20, 20],
  runs: [
    { name: 'East shoulder', sub: 'From the summit along the ridge, then between the bands', pts: [[14, 796], [38, 752], [60, 720], [37, 666], [-7, 626], [-63, 604], [-94, 555], [-112, 498], ...LOW], hits: 6, w: 90 },
    { name: 'Straight off the summit', sub: 'Cliff under cliff', pts: [[10, 796], [-10, 741], [-31, 686], [-74, 645], [-102, 592], [-100, 533], [-118, 477], ...LOW], hits: 6, w: 90 },
    { name: 'The funnel', sub: 'One big wall at the top, then fast and open', pts: [[-90, 836], [-87, 777], [-81, 720], [-101, 664], [-104, 604], [-98, 545], [-115, 488], ...LOW], hits: 6, w: 90 },
    { name: 'West shoulder', sub: 'In from the side, no cliffs, forty degrees', pts: [[-190, 720], [-162, 667], [-149, 611], [-147, 552], [-130, 496], ...LOW], hits: 5, w: 90 },
    { name: 'To the lake', sub: 'The back way over rolling snow down to the Wildsee', pts: [[210, 992], [239, 940], [268, 888], [313, 849], [358, 816], [389, 773], [371, 720], [371, 660], [379, 602], [388, 544], [429, 503], [439, 445]], hits: 4, w: 100 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1.1, powder: .9, ice: .06, trees: { density: 1, line: 1700, size: .95, load: .6 }, rock: { kind: 'slate' }, spawn: { x: -190, z: 720 },
    path: [[-190, 720], [-162, 667], [-147, 552], [-130, 496], ...LOW, [-240, -150], [-200, -400], [-150, -600], [-100, -800], [-60, -1000]], trails: [],
    env: { hour: 11.8, dec: -6, cloud: .14, haze: .45, wind: 2.2, snow: 0, seed: .63, temp: -7 }, layout: T => { lips(T, hits); return []; }, hits,
  },
});
