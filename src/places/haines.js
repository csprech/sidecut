// Haines, Alaska: the wall above the Chilkat river. Sample place, to be replaced by a better face.
export default place => ({
  name: 'Haines', region: 'Chilkat Valley, Alaska', elev: [1260, 25], level: 3, lat: 59.36, lon: -135.77, blurb: 'Coastal snow that sticks to anything. A thousand metres of ribs and gullies, straight down to the river.',
  drops: [{ id: 'ridge', name: 'Ridge', x: 0, z: 985, yaw: 0, note: 'The usual landing' }],
  runs: [{ name: 'Main face', sub: 'Ridge to river', pts: [[0, 985], [0, 0], [0, -300]], hits: 5 }],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .92, ice: .02, trees: { density: .35, line: 620, size: 1.2 }, spawn: { x: 0, z: 985 }, water: { level: 0, kind: 'fjord', ice: .1 },
    env: { hour: 13.2, cloud: .15, haze: .7, wind: 2, snow: 0, seed: .31 }, layout: place([]),
  },
});
