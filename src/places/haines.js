// Haines, Alaska: the ribbed west wall above the Takhin Glacier.
export default place => ({
  name: 'Haines', region: 'Takhinsha Mountains, Alaska', elev: [2190, 1140], level: 3, lat: 59.22, lon: -136.12, blurb: 'Coastal snow that sticks to anything. Ribs and gullies side by side, seven hundred metres down to the glacier.',
  drops: [{ id: 'ridge', name: 'Ridge', x: 0, z: 760, yaw: 0, note: 'The usual landing' }],
  runs: [{ name: 'Main face', sub: 'Ridge to glacier', pts: [[0, 760], [0, 0], [0, -200]], hits: 5 }],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .95, ice: 0, trees: { density: 0, line: 700, size: 1.1 }, spawn: { x: 0, z: 760 }, water: { level: 0, kind: 'fjord', ice: .1 },
    env: { hour: 14.5, dec: 4, cloud: .12, haze: .7, wind: 2, snow: 0, seed: .31, temp: -6 }, layout: place([]),
  },
});
