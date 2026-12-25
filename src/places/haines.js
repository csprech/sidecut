// Haines, Alaska: the ribbed west wall of a 2,190 m peak in the Takhinsha Mountains, above the Takhin Glacier. The names of the lines only describe the ground, no real ones are known for this wall.
export default place => ({
  name: 'Haines', region: 'Takhinsha Mountains, Alaska', elev: [2130, 1175], level: 3, lat: 59.22, lon: -136.12, blurb: 'Coastal snow that sticks to anything. Ribs and gullies side by side, nine hundred metres down to the Takhin Glacier.',
  drops: [{ id: 'shoulder', name: 'Shoulder', x: -60, z: 768, yaw: 0, note: 'Flat snow under the summit' }, { id: 'ridge', name: 'Low ridge', x: 174, z: 694, yaw: 35, note: 'A dug step on the crest' }, { id: 'bench', name: 'Bench', x: 360, z: 306, yaw: -35, note: 'Halfway, for a short lap' }],
  runs: [
    { name: 'South bowl', sub: 'Round the ribs, never steeper than it has to be', pts: [[-78, 752], [-60, 694], [-62, 634], [-77, 576], [-112, 551], [-158, 514], [-208, 501], [-261, 471], [-308, 434], [-332, 381], [-342, 322], [-347, 262], [-350, 202], [-317, 151], [-283, 101], [-245, 53], [-202, 10], [-162, -36], [-123, -82], [-128, -142], [-130, -202], [-120, -260]], hits: 4 },
    { name: 'Low ridge', sub: 'An open slab, a bench, then the exit gully', pts: [[174, 688], [212, 652], [262, 614], [266, 554], [257, 494], [251, 434], [239, 374], [249, 314], [248, 254], [260, 196], [241, 138], [230, 78], [211, 20], [191, -38], [172, -96], [147, -152], [122, -208], [100, -260]], hits: 4 },
    { name: 'Long gully', sub: 'Six hundred metres between two ribs', pts: [[-60, 748], [-4, 724], [47, 693], [92, 651], [130, 604], [181, 570], [217, 520], [251, 468], [250, 410], [239, 352], [253, 292], [249, 232], [254, 174], [238, 116], [223, 58], [204, 0], [185, -58], [163, -116], [137, -172], [114, -228], [100, -260]], hits: 4 },
    { name: 'Middle gully', sub: 'Narrower, and it steepens', pts: [[-60, 748], [-46, 688], [-18, 634], [10, 582], [23, 522], [2, 468], [22, 417], [61, 378], [90, 326], [76, 268], [84, 209], [61, 160], [33, 106], [17, 47], [-2, -8], [3, -68], [18, -126], [20, -186], [20, -260]], hits: 4 },
    { name: 'Long rib', sub: 'On the crest, with a gully on either side', pts: [[-60, 748], [-61, 700], [-21, 656], [2, 600], [21, 542], [59, 495], [82, 438], [122, 396], [133, 358], [114, 300], [83, 248], [88, 188], [85, 130], [62, 74], [72, 16], [57, -42], [44, -102], [46, -162], [50, -260]], hits: 5 },
    { name: 'Last gully', sub: 'Fifty degrees at the end', pts: [[-60, 748], [-46, 688], [-22, 632], [-18, 572], [-15, 514], [-30, 456], [-35, 396], [-72, 350], [-78, 290], [-74, 230], [-97, 174], [-85, 129], [-70, 76], [-48, 22], [-60, -38], [-62, -98], [-62, -158], [-62, -218], [-60, -260]], hits: 4 },
  ],
  card: [330, 120, 215, 10, 190],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .95, ice: 0, trees: { density: 0, line: 700, size: 1.1 }, spawn: { x: -60, z: 762 },
    env: { hour: 11.7, dec: 2, cloud: .12, haze: .7, wind: 2, snow: 0, seed: .31, temp: -6 }, layout: place([]),
  },
});
