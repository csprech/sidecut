// Haines, Alaska: the ribbed west wall of a 2,190 m peak in the Takhinsha Mountains, above the Takhin Glacier. The names of the lines only describe the ground, no real ones are known for this wall.
export default place => ({
  name: 'Haines', region: 'Takhinsha Mountains, Alaska', elev: [2190, 1140], level: 3, lat: 59.22, lon: -136.12, blurb: 'Coastal snow that sticks to anything. Ribs and gullies side by side, nine hundred metres down to the Takhin Glacier.',
  drops: [{ id: 'shoulder', name: 'Shoulder', x: -66, z: 764, yaw: 0, note: 'Flat snow under the summit' }, { id: 'ridge', name: 'Low ridge', x: 332, z: 650, yaw: 0, note: 'Toe-in on the crest' }],
  runs: [
    { name: 'South bowl', sub: 'Round the ribs, never steeper than it has to be', pts: [[-78, 752], [-67, 695], [-97, 644], [-99, 587], [-133, 539], [-170, 497], [-228, 506], [-273, 468], [-323, 431], [-343, 374], [-350, 314], [-350, 254], [-348, 194], [-319, 140], [-285, 89], [-239, 47], [-201, 1], [-159, -43], [-122, -86], [-132, -146], [-134, -206], [-120, -260]], hits: 4 },
    { name: 'Low ridge', sub: 'An open slab, a bench, then the exit gully', pts: [[332, 648], [335, 588], [362, 534], [394, 484], [418, 430], [426, 370], [422, 310], [418, 250], [410, 192], [396, 150], [370, 123], [338, 117], [298, 107], [254, 58], [218, 6], [193, -50], [173, -108], [152, -166], [126, -222], [110, -260]], hits: 4 },
    { name: 'Long gully', sub: 'Six hundred metres between two ribs', pts: [[-60, 748], [-2, 727], [47, 693], [89, 649], [125, 604], [178, 573], [213, 525], [248, 474], [242, 416], [227, 358], [249, 302], [238, 242], [249, 182], [242, 122], [225, 64], [206, 6], [187, -52], [167, -110], [144, -166], [118, -222], [100, -260]], hits: 4 },
    { name: 'Middle gully', sub: 'Narrower, and it steepens', pts: [[-60, 748], [-13, 708], [8, 656], [16, 596], [63, 560], [96, 508], [102, 450], [67, 399], [81, 344], [81, 287], [58, 232], [60, 175], [30, 124], [19, 64], [-2, 8], [1, -52], [20, -110], [22, -170], [22, -230], [20, -260]], hits: 4 },
    { name: 'Last gully', sub: 'Fifty degrees at the end', pts: [[-60, 748], [-14, 708], [2, 652], [-10, 592], [-13, 532], [-29, 474], [-41, 414], [-65, 361], [-82, 304], [-78, 244], [-90, 185], [-122, 150], [-71, 117], [-60, 60], [-52, 2], [-58, -58], [-58, -118], [-58, -178], [-60, -260]], hits: 4 },
  ],
  card: [420, 300, 235, 0, 120],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .95, ice: 0, trees: { density: 0, line: 700, size: 1.1 }, spawn: { x: -66, z: 764 }, water: { level: 0, kind: 'fjord', ice: .1 },
    env: { hour: 11.7, dec: 2, cloud: .12, haze: .7, wind: 2, snow: 0, seed: .31, temp: -6 }, layout: place([]),
  },
});
