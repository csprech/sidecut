// Mt. Hood, Timberline, Oregon: the south side above Timberline Lodge, from the lower Palmer snowfield down the Magic Mile.
export default place => ({
  name: 'Mt. Hood, Timberline', region: 'Oregon, USA', elev: [2240, 1812], level: 1, lat: 45.33, lon: -121.71, blurb: 'Test.',
  drops: [{ id: 'mile', name: 'Magic Mile', x: 200, z: 640, yaw: 0, note: 'Top of the lift' }],
  runs: [{ name: 'Mile canyon', sub: 'Test', pts: [[142, 700], [144, 450], [104, 217], [58, -12], [83, -371], [-40, -771], [-140, -960]], hits: 0 }],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: .8, powder: .5, ice: .06, trees: { density: .2, line: 1880, size: 1 }, spawn: { x: 0, z: 985 },
    env: { hour: 10.5, cloud: .12, haze: .7, wind: 2, snow: 0, seed: .31 }, layout: place([]),
  },
});
