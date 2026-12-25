// The Armchair, 2,068 m, in the Liebig Range: heli ski ground above the Tasman Lake, straight across the glacier from Aoraki / Mount Cook. Heights from the 1 m laser survey of New Zealand.
export default place => ({
  name: 'Aoraki', region: 'Liebig Range, New Zealand', elev: [2065, 815], level: 3, lat: -43.677, lon: 170.215, blurb: 'Heli country above the Tasman Lake. Eleven hundred metres of couloirs and long flutes, with the highest peak of New Zealand across the glacier.',
  drops: [{ id: 'seat', name: 'The seat', x: -170, z: 880, yaw: 0, note: 'Wide snowfield under the summit' }],
  runs: [
    { name: 'West arm', sub: 'Round the side', pts: [[-168, 880], [-167, 836], [-195, 777], [-200, 722], [-234, 687], [-291, 661], [-353, 573], [-418, 444], [-424, 412], [-459, 336], [-458, 288], [-430, 263], [-428, 236], [-416, 223], [-410, 168], [-400, 147], [-404, 119], [-372, 76], [-383, 45], [-357, 26], [-330, -19], [-289, -60], [-294, -94], [-260, -179], [-244, -248], [-157, -405], [-93, -473], [-46, -577], [-45, -629], [-58, -670], [-59, -897]], hits: 3 },
    { name: 'The notch', sub: 'Couloir off the seat', pts: [[-167, 880], [-151, 849], [-151, 723], [-157, 692], [-143, 655], [-145, 588], [-154, 554], [-138, 491], [-144, 457], [-83, 364], [-81, 283], [-88, 238], [-73, 194], [-60, 173], [-12, 139], [-15, 95], [-54, 42], [-43, -24], [-52, -89], [-24, -152], [-7, -252], [-12, -470], [15, -539], [15, -664], [2, -701], [1, -836], [-28, -897]], hits: 4 },
    { name: 'Diagonal', sub: 'Under the castle', pts: [[-167, 880], [-151, 850], [-151, 723], [-157, 691], [-144, 656], [-146, 610], [-135, 585], [-114, 564], [-76, 547], [-79, 518], [-56, 497], [-19, 483], [36, 505], [59, 493], [49, 483], [61, 471], [129, 446], [153, 401], [201, 359], [227, 302], [226, 264], [204, 251], [214, 184], [252, 73], [251, 44], [283, 20], [264, -26], [261, -374], [247, -444], [167, -606], [163, -690], [143, -730], [110, -765], [69, -847], [62, -896]], hits: 4 },
  ],
  spec: {
    groom: { width: 0, smooth: 40, x0: 0 }, rough: 1, powder: .9, ice: .05, trees: { density: 0, line: 0, size: 1 }, spawn: { x: -168, z: 880 }, water: { level: 704, kind: 'lake', ice: .3 },
    env: { hour: 11, dec: 11, cloud: .12, haze: .35, wind: 3, snow: 0, seed: .41 }, layout: place([]),
  },
});
