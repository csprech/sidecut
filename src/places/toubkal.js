// Jbel Toubkal, 4,167 m, High Atlas, Morocco: the summit and the two valleys that lead down from it to the refuge, Ikhibi Sud on the left and Ikhibi Nord on the right.
// The shape of the ground is the 30 m model of the Copernicus satellites; what is finer than that is made by us (tools/dem/rock.py).
export default place => ({
  name: 'Toubkal', region: 'High Atlas, Morocco', elev: [4155, 3220], level: 2, lat: 31.06, lon: -7.91, blurb: 'The highest mountain of North Africa. You sleep at the refuge, walk up with an ice axe, and ride down between black and red rock with the desert on the horizon.',
  drops: [{ id: 'summit', name: 'Summit', x: 0, z: 920, yaw: 0, foot: 1, note: 'On foot from the refuge, four hours' }],
  runs: [
    { name: 'Ikhibi Sud', sub: 'The way everybody walks up', pts: [[0, 920], [-60, 870], [-150, 830], [-340, 600], [-350, 200], [-340, -200], [-300, -900]], hits: 3 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .6, ice: .1, trees: { density: 0, line: 0, size: 1 }, spawn: { x: 0, z: 920 },
    env: { hour: 16.4, dec: -6, cloud: .1, haze: 1.6, wind: 3, snow: 0, seed: .67, temp: -4 }, layout: place([]),
  },
});
