// What can be left out when a machine cannot keep up: one list for the graphics card and for the main thread.
//   card, main: ms it frees at Low, Medium, High and Ultra. Measured with tools/steps.mjs at 1920x1080 on an RTX 4070 SUPER and one core of an i7-14700F; on another machine the shares count, not the ms
//   seen: how much it is missed: by how many steps of 255 the picture changes on average, beyond what two pictures of the same thing differ by anyway (tools/seen.mjs)
//   free: costs nothing to look at, and frees something only while the light settles or the weather moves. Goes along with whichever step comes first
// None of them builds a shader or a big texture again, so each can come and go in the middle of a run. set(g, on, q): g the game, q the untouched settings of the quality level.
export const LEVELS = ['low', 'medium', 'high', 'ultra'];
export const SAVINGS = [
  { id: 'strips', name: 'Light from the snow is renewed more slowly', card: [.03, .08, .20, .22], main: [.02, .05, .25, .25], seen: 0, free: true, set: (g, on, q) => { g.ground.rest = on ? Math.min(48, q.rest * 4) : q.rest; } },
  { id: 'shade', name: 'Shadows away from the rider are drawn every second picture', card: [.08, .09, .11, .21], main: [.10, .10, .11, .17], seen: .1, set: (g, on) => { g.e.lazy = on; } },
  { id: 'crowd', name: 'Fewer people, and simpler ones', card: [.03, .06, .10, .13], main: [.01, .02, .03, .03], seen: .3, set: (g, on, q) => { g.e.q.crowd = on ? q.crowd * .55 : q.crowd; g.e.q.crowdNear = on ? q.crowdNear * .6 : q.crowdNear; } },
  { id: 'land', name: 'Coarser land', card: [.03, .20, .30, .45], main: [.03, .04, .05, .05], seen: .17, set: (g, on, q) => { g.ground.lodK = on ? q.lod * .78 : q.lod; g.ground.near = on ? Math.min(q.leaf, Math.max(4, q.near * 2)) : Math.min(q.leaf, q.near ?? 4); } },
  { id: 'trees', name: 'Trees lose their detail sooner', card: [.01, .03, .05, .09], main: [0, .01, .02, .03], seen: .9, set: (g, on, q) => { g.forest.scale = on ? q.trees * .62 : q.trees; } },
  { id: 'spray', name: 'Less snow in the air', card: [.01, .02, .03, .05], main: [0, 0, 0, .01], seen: .4, set: (g, on, q) => { g.fx.k = on ? q.particles * .55 : q.particles; } },
];
// ms for a whole picture. pix: the part that grows with the number of pixels drawn, fix: the part that does not
export const WHOLE = { card: { fix: [.55, 1.20, 1.55, 1.95], pix: [.35, .30, 1.65, 1.95] }, main: { fix: [1.3, 1.7, 2.1, 2.3], pix: [0, 0, 0, 0] } };
// Low, and less than that: for graphics built into the processor of a thin laptop, where even Low would be a slide show. Everything here needs new shaders or textures, so it is chosen while loading and never in the middle of a run. part: what is left of the cost of Low
export const LITE = { custom: { scale: .5, shadow: 512, cascades: 1, beamAir: 0, taps: 1, lod: 1.3, near: 8, trees: .3, cards: .35, crowd: .2, particles: .2, bloom: 2, sky: 1024, scan: 0 }, part: { fix: .45, pix: .5 } };
