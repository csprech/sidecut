// What each quality level turns on. Every part of the picture has its own block; later blocks add to the core one.
const core = {
  low: { label: 'Low', scale: .7, msaa: 0, shadow: 1024, cascades: 2, taps: 4, lod: 1.7, leaf: 16, ssgi: 0, blur: 0, bloom: 3, glints: 0, trees: .45, particles: .3, track: 512, fine: 1024, near: 4, march: 0, snow: 512, sky: 1024, strips: 480, rest: 10 },
  medium: { label: 'Medium', scale: .85, msaa: 0, shadow: 1536, cascades: 3, taps: 4, lod: 2.1, leaf: 16, ssgi: 0, blur: 0, bloom: 4, glints: 1, trees: .7, particles: .6, track: 1024, fine: 1024, near: 2, march: 3, snow: 1024, sky: 1536, strips: 320, rest: 5 },
  high: { label: 'High', scale: 1, msaa: 2, shadow: 2048, cascades: 3, taps: 8, lod: 2.6, leaf: 16, ssgi: 8, blur: 1, bloom: 5, glints: 1, trees: 1, particles: 1, track: 2048, fine: 2048, near: 1, march: 5, snow: 2048, sky: 2048, strips: 240, rest: 3, rays: 1 },
  ultra: { label: 'Ultra', scale: 1, msaa: 4, shadow: 3072, cascades: 4, taps: 8, lod: 3.4, leaf: 8, ssgi: 14, blur: 1, bloom: 6, glints: 1, trees: 1.5, particles: 1.6, track: 2048, fine: 2048, near: 1, march: 7, snow: 2048, sky: 3072, strips: 240, rest: 2, rays: 1 },
};
// anti-aliasing, upscaling, lens and film
const image = {
  low: { up: 0 }, // up: 0 off, 1 native, less: drawn smaller and rebuilt, and scale is then the size of the finished picture. At what Low may cost, plain drawing keeps more of the snow's texture
  medium: { scale: 1, up: .77, lens: 1 },
  high: { up: 1, lens: 1 },
  ultra: { up: 1, lens: 1 },
};
// shadows, bounced light, sky
const light = {
  low: { sky: 1536, strips: 1536, rest: 48 },
  medium: { sky: 2048, strips: 1024, rest: 16 },
  high: { soft: 1, sky: 4096, slices: 2, steps: 6, rest: 6 },
  ultra: { soft: 1, taps: 12, sky: 5120, slices: 3, steps: 8, rest: 4 },
};
// lamps at night. beams: how many work lights round the rider get fresh shadows in every frame, beamAir: looks along each line of sight at the light they throw into the air (0: none), heads: street lamps at a time
const lamps = {
  low: { beams: 1, beamAir: 2, heads: 3 },
  medium: { beams: 2, beamAir: 3, heads: 5 },
  high: { beams: 4, beamAir: 5, heads: 8 },
  ultra: { beams: 4, beamAir: 8, heads: 8 },
};
// snow surface and spray. plume: how many parcels of haze can hang in the air (how many grains fly in it goes by particles), shade: how finely the light through them is worked out, in pixels (0: the cloud neither shades itself nor the slope)
const snow = {
  low: { plume: 230, shade: 0 },
  medium: { plume: 500, shade: 96 },
  high: { plume: 900, shade: 160 },
  ultra: { plume: 1500, shade: 256 },
};
// trees, rocks, lifts, buildings, people
const world = { // cards: share of the groups of trees far away, crowd: how many of the people are there, crowdNear and liftNear: metres within which people and chairs get the fine body, liftFar: metres beyond which chairs are boxes, crumbs: how many of the lumps of snow at the foot of a jump are drawn, and how many throw a shadow (0: none, 1: the bigger ones, 2: all)
  low: { cards: .55, crowd: .4, crowdNear: 10, liftNear: 55, liftFar: 55, crumbs: [1, 0] },
  medium: { cards: .8, crowd: .7, crowdNear: 17, liftNear: 60, liftFar: 160, crumbs: [2, 0] },
  high: { cards: 1, crowd: 1, crowdNear: 26, liftNear: 95, liftFar: 300, crumbs: [2, 1] },
  ultra: { cards: 1, crowd: 1, crowdNear: 36, liftNear: 120, liftFar: 400, crumbs: [2, 2] },
};
// body, clothes, board
const rider = {
  low: { cloth: 0 },
  medium: {},
  high: {},
  ultra: {},
};
// snowmobile
const sled = {
  low: { sledLevels: [2, 2, 2], sledFar: [1, 1], sledBlur: 0 },
  medium: { sledLevels: [1, 2, 2], sledFar: [9, 24], sledBlur: 1 },
  high: { sledLevels: [0, 1, 2], sledFar: [7, 28], sledBlur: 1 },
  ultra: { sledLevels: [0, 1, 2], sledFar: [11, 38], sledBlur: 1 },
};
// sliding snow. dust: its cloud is worked out at this fraction of the picture's width (0: none, a few puffs instead), clods: how many pieces of it can roll about, plates: into how many blocks a slab may break
const slides = {
  low: { dust: 0, clods: 80, plates: 230 },
  medium: { dust: 5, clods: 260, plates: 360 },
  high: { dust: 4, clods: 620, plates: 460 },
  ultra: { dust: 3, clods: 950, plates: 508 },
};
// helicopter wash
const heli = {
  low: { wash: 0, washRes: 4 },
  medium: { wash: 8, washRes: 4 },
  high: { wash: 10, washRes: 3 },
  ultra: { wash: 16, washRes: 2 },
};
// sea and lakes. waves: size of a wave picture, waveN: waves in each, mirror: steps to look for the mountains behind the water, tank: cells across the 22 metres of water round a rider that make rings, fast: cheap path for weak machines, floes: share of sea-ice floes drawn, iceCast: icebergs cast shadows
const water = {
  low: { waves: 64, waveN: 12, mirror: 0, tank: 128, fast: 1, floes: .35, iceCast: 0 },
  medium: { waves: 256, waveN: 32, mirror: 12, tank: 256, floes: .7, iceCast: 1 },
  high: { waves: 256, waveN: 48, mirror: 20, tank: 448, floes: 1, iceCast: 1 },
  ultra: { waves: 384, waveN: 48, mirror: 24, tank: 512, floes: 1, iceCast: 1 },
};
// mountains, rock, cornices. wide: cells once round in the map of the land outside the slopes, ring: corners of its mesh once round, cliffs: near rock outcrops/talus density, cornices: overhanging ridge cornices
const cliffs = {
  low: { wide: 2048, ring: 512, cliffs: 0, cornices: 0 },
  medium: { wide: 2048, ring: 768, cliffs: .5, cornices: 1 },
  high: { wide: 4096, ring: 1024, cliffs: 1, cornices: 1 },
  ultra: { wide: 4096, ring: 1536, cliffs: 1.4, cornices: 1 },
};
// wind and falling snow. flakes: how many at most, roof: how fine the picture of what is in their way (0: they fall through roofs and trees), skim: grains that run along the ground with the wind, at most (0: only the painted film), banners: strips of snow off the high crests in a hard wind
const gusts = {
  low: { flakes: 12000, roof: 0, skim: 6000, banners: 0 },
  medium: { flakes: 32000, roof: 128, skim: 20000, banners: 60 },
  high: { flakes: 70000, roof: 256, skim: 50000, banners: 110 },
  ultra: { flakes: 110000, roof: 384, skim: 90000, banners: 110 },
};
// scanned surfaces (matter.js). sheets: size of the page cache, 196 pages and 32 MB for each, pages: how many at most are unpacked in a frame, every: how many beats of fetch.js from one look at what is needed to the next, bias: how much coarser than a dot of the screen they are read, deep: metres to which the relief of a surface is walked through, walk and sun: in how many steps, along the eye's way and the sun's
export const SCANS = [null,
  { sheets: 1, pages: 3, every: 2, bias: .5, deep: 0 },
  { sheets: 2, pages: 5, every: 1, bias: 0, deep: 12, walk: 4, sun: 0 },
  { sheets: 4, pages: 6, every: 1, bias: 0, deep: 26, walk: 6, sun: 3 },
  { sheets: 6, pages: 10, every: 1, bias: 0, deep: 36, walk: 8, sun: 4 },
];
const matter = { low: { scan: 1 }, medium: { scan: 2 }, high: { scan: 3 }, ultra: { scan: 4 } };
export const PRESETS = Object.fromEntries(Object.entries(core).map(([k, v]) => [k, { ...v, ...image[k], ...light[k], ...lamps[k], ...snow[k], ...world[k], ...rider[k], ...sled[k], ...slides[k], ...heli[k], ...water[k], ...cliffs[k], ...gusts[k], ...matter[k] }]));
