// Under Tharpu Chuli (Tent Peak, 5,695 m), Annapurna range, Nepal: its south face and the snowfields below it, in the middle of the ring of peaks round the Annapurna base camp.
// The shape of the ground is the 30 m model of the Copernicus satellites; what is finer than that is made by us (tools/dem/rock.py).
import { pads } from './pads.js';
export default place => ({
  name: 'Annapurna', region: 'Himalaya, Nepal', elev: [5640, 4600], level: 3, lat: 28.55, lon: 83.89, blurb: 'A thousand metres of snow at the height where the air holds half its oxygen. All round stand walls that go on for three thousand metres more.',
  drops: [{ id: 'top', name: 'Tharpu Chuli', x: 0, z: 960, yaw: 0, note: 'Helicopter, on the summit' }],
  runs: [
    { name: 'Middle', sub: 'Test', pts: [[-229, 760], [-248, 720], [-248, 642], [-237, 624], [-196, 595], [-208, 574], [-215, 531], [-242, 495], [-239, 486], [-212, 469], [-214, 434], [-228, 420], [-233, 382], [-292, 327], [-253, 250], [-199, 257], [-145, 149], [-144, -204], [-100, -298], [-112, -332], [-118, -897]], hits: 3 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .8, ice: .08, trees: { density: 0, line: 0, size: 1 }, spawn: { x: 0, z: 960 }, dress: 'annapurna',
    env: { hour: 8.4, dec: 5, cloud: .1, haze: .5, wind: 3, snow: 0, seed: .55, temp: -12 }, layout: place([]),
  },
});
