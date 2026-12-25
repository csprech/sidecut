// Greenland: a face over an unnamed arm of the fjords, 30 km north-east of Maniitsoq (65.654 N, 52.561 W), from ArcticDEM at 2 m. Snow slopes between towers of gneiss, from a notch at 1,190 m to the sea.
export default place => ({
  name: 'Maniitsoq', region: 'West Greenland', elev: [1190, 0], level: 3, lat: 65.65, lon: -52.56, blurb: 'Gneiss towers over a fjord, just below the Arctic Circle. No lifts, no trees, no tracks. The helicopter leaves you on the ridge in the evening sun and picks you up on the beach.',
  profile: [],
  drops: [
    { id: 'shelf', name: 'The shelf', x: 82, z: 363, yaw: 14, note: 'Wide and flat, 720 m over the fjord' },
    { id: 'saddle', name: 'The saddle', x: 430, z: 867, yaw: 0, note: 'Flat saddle, then a steep entrance' },
    { id: 'notch', name: 'The notch', x: 10, z: 884, yaw: 0, note: 'Between the towers. Room for one skid' },
    { id: 'shoulder', name: 'The shoulder', x: 140, z: 906, yaw: 40, note: 'Small snow shoulder over the rib' }],
  card: [0, -1500, 180, 8, 300],
  runs: [
    { name: 'Shelf to beach', sub: '700 m down a wide valley with small steps', hits: 5, w: 130, pts: [[82, 363], [46, 330], [19, 292], [2, 251], [6, 205], [23, 161], [39, 116], [44, 71], [23, 28], [-6, -9], [-33, -48], [-54, -91], [-76, -134], [-98, -177], [-122, -218], [-141, -261], [-154, -306], [-170, -350], [-179, -395], [-172, -441], [-143, -478], [-123, -517], [-94, -552], [-71, -593], [-47, -631], [-46, -679], [-46, -727]] },
    { name: 'The saddle', sub: 'Steep for 200 m, then open snow all the way to the water', hits: 6, w: 130, pts: [[433, 863], [425, 830], [449, 799], [445, 765], [453, 721], [451, 673], [446, 627], [430, 582], [410, 539], [392, 495], [364, 458], [336, 422], [337, 375], [338, 327], [338, 279], [338, 231], [338, 183], [339, 136], [357, 92], [378, 49], [384, 3], [368, -41], [347, -84], [334, -127], [330, -172], [309, -215], [288, -258], [271, -302], [288, -343], [298, -386], [311, -431], [324, -476], [322, -523], [314, -569], [293, -612], [272, -655], [258, -700], [257, -747], [254, -791]] },
    { name: 'The notch', sub: 'A couloir between the towers, 50 degrees at the top', hits: 5, w: 130, pts: [[10, 878], [14, 841], [15, 796], [11, 751], [1, 706], [8, 660], [36, 623], [45, 582], [32, 537], [26, 490], [26, 442], [26, 394], [26, 346], [10, 302], [-4, 258], [5, 212], [19, 168], [36, 124], [45, 78], [27, 35], [0, -4], [-29, -41], [-51, -84], [-72, -127], [-94, -170], [-118, -211], [-138, -254], [-153, -299], [-167, -343], [-180, -387], [-175, -434], [-148, -472], [-125, -510], [-99, -546], [-75, -587], [-46, -623], [-42, -669], [-42, -717]] },
    { name: 'Under the wall', sub: 'Left out of the couloir and below 500 m of bare rock', hits: 5, w: 130, pts: [[10, 878], [14, 841], [15, 796], [11, 751], [1, 706], [8, 660], [36, 623], [45, 582], [32, 537], [15, 495], [-14, 450], [-40, 405], [-58, 360], [-72, 318], [-84, 271], [-97, 228], [-117, 189], [-142, 152], [-179, 129], [-223, 111], [-266, 92], [-297, 58], [-310, 18], [-318, -27], [-324, -75], [-328, -123], [-334, -165], [-350, -196], [-382, -210], [-406, -238], [-414, -275], [-414, -316], [-414, -364], [-411, -410], [-389, -451], [-350, -478], [-309, -501], [-284, -538], [-276, -585], [-254, -622], [-214, -646], [-173, -665], [-148, -700]] }],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .92, ice: .03, trees: { density: 0, line: 0, size: 1 }, spawn: { x: 82, z: 363 }, water: { level: 0, kind: 'fjord', ice: .5 },
    env: { hour: 16.5, dec: 6, cloud: .1, haze: .4, wind: 1, snow: 0, seed: .31, temp: -9 }, layout: place([]),
  },
});
