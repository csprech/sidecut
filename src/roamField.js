// A field of the mountain, shaped and planted, as plain arrays that a worker can hand to the page, and how the page takes one on (roam.js).
import { Terrain } from './terrain.js'; import { Woods } from './woods.js';
// what belongs to the field and changes with it. The jumps, the lines, the crevasses and the landings are those of the place: they are in metres from its middle and stay
export const OWN = ['play', 'base', 'surf', 'pathX', 'pathF', 'pistes', 'prof', 'trail8', 'mid', 'far', 'skirt', 'ring', 'wood', 'own', 'rock', 'snow', 'stone', 'rockW', 'abyss', 'forms', 'water', 'tide', 'pool', 'pools', 'pond', 'frozen', 'shored', 'mask', 'paintTrees', 'trees', 'treeCells', 'woods', 'spec', 'ox', 'oz', 'ix', 'iz'];
const SENT = ['play', 'base', 'surf', 'pathX', 'pathF', 'prof', 'trail8', 'mid', 'far', 'skirt', 'ring', 'wood', 'own', 'rock', 'snow', 'stone', 'rockW', 'abyss', 'forms', 'water', 'tide', 'pools', 'pond', 'frozen'];
export async function fieldOf(land, spec, home) {
  const [cx, cz] = spec.part, w = await land.window(cx, cz), T = Object.assign(new Terrain(), w, { cornices: [], bearing: home.bearing, lat: home.lat }); T.build({ ...spec, home }); const o = {}; for (const k of SENT) if (T[k] !== undefined) o[k] = T[k];
  const t = o.trees = new Float64Array(T.trees.length * 6); T.trees.forEach((e, i) => t.set([e.x, e.z, e.y, e.s, e.r, e.k], i * 6)); return o;
}
// o: what fieldOf gave, spec: the plan it was made from. Gives what a Terrain has of its own, in slices
export function* open(o, spec) {
  const [ox, oz] = spec.part, T = Object.assign(Object.create(Terrain.prototype), { pistes: null, shored: o.mid, mask: null, paintTrees: null, treeCells: new Map() }, o, { spec, ox, oz, ix: 512 - ox, iz: 1024 - oz }), t = o.trees, L = T.trees = [], C = T.treeCells;
  T.pool = o.pools ? (x, z) => { x -= ox; z -= oz; const q = Math.max(Math.abs(x), Math.abs(z)) < 4000, M = q ? o.pools.mid : o.pools.far, n = q ? 1024 : 512, c = q ? 8 : 128, i = Math.floor(x / c + n / 2), j = Math.floor(z / c + n / 2); return !!M && i >= 0 && j >= 0 && i < n && j < n && M[j * n + i] > 0; } : null;
  for (let i = 0; i < t.length; i += 6) { const e = { x: t[i], z: t[i + 1], y: t[i + 2], s: t[i + 3], r: t[i + 4], k: t[i + 5] }; L.push(e); const k = ((e.x + 16384) >> 3) * 8192 + ((e.z + 16384) >> 3), c = C.get(k); if (c) c.push(e); else C.set(k, [e]); if (i % 48000 === 0) yield; }
  T.woods = new Woods(T, spec); yield; return T;
}
