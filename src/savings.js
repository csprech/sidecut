// What can be left out when a machine cannot keep up: one list for the graphics card and for the main thread.
//   card, main: ms it frees at Low, Medium, High and Ultra. Measured with tools/steps.mjs at 1920x1080 on an RTX 4070 SUPER and one core of an i7-14700F; on another machine the shares count, not the ms
//   seen: how much it is missed. 0 nobody can tell, 1 you have to know where to look, 3 plain to see
// None of them builds a shader or a big texture again, so each can come and go in the middle of a run. set(g, on, q): g the game, q the untouched settings of the quality level.
export const LEVELS = ['low', 'medium', 'high', 'ultra'];
export const SAVINGS = [
  { id: 'strips', name: 'Light from the snow is renewed more slowly', card: [.02, .04, .14, .16], main: [0, .01, .02, .02], seen: .1, set: (g, on, q) => { g.ground.rest = on ? Math.min(48, q.rest * 4) : q.rest; } },
  { id: 'shade', name: 'Shadows away from the rider are drawn every second picture', card: [.09, .10, .12, .22], main: [.12, .16, .18, .22], seen: .35, set: (g, on) => { g.e.lazy = on; } },
  { id: 'crowd', name: 'Fewer people, and simpler ones', card: [.02, .04, .06, .08], main: [.01, .01, .02, .02], seen: .9, set: (g, on, q) => { g.e.q.crowd = on ? q.crowd * .55 : q.crowd; g.e.q.crowdNear = on ? q.crowdNear * .6 : q.crowdNear; } },
  { id: 'land', name: 'Coarser land', card: [.05, .06, .10, .15], main: [.03, .03, .03, .04], seen: .8, set: (g, on, q) => { g.ground.lodK = on ? q.lod * .78 : q.lod; g.ground.near = on ? Math.min(q.leaf, Math.max(4, q.near * 2)) : Math.min(q.leaf, q.near ?? 4); } },
  { id: 'trees', name: 'Trees lose their detail sooner', card: [.03, .05, .10, .20], main: [.02, .02, .03, .04], seen: 1.4, set: (g, on, q) => { g.forest.scale = on ? q.trees * .62 : q.trees; } },
  { id: 'spray', name: 'Less snow in the air', card: [.01, .02, .03, .04], main: [.01, .02, .03, .04], seen: 1.6, set: (g, on, q) => { g.fx.k = on ? q.particles * .55 : q.particles; } },
];
// ms for a whole picture. pix: the part that grows with the number of pixels drawn, fix: the part that does not
export const WHOLE = { card: { fix: [.55, .85, 1.75, 2.0], pix: [.42, .65, 1.85, 2.7] }, main: { fix: [1.1, 1.5, 1.9, 2.1], pix: [0, 0, 0, 0] } };
