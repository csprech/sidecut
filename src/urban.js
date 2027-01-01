// The same street plan in three architectural styles. Only the seed and
// district travel in mountain codes. The scenery never consumes feature slots.
import { rng } from './util.js';

export const DISTRICTS = [['brooklyn', 'Brooklyn'], ['tokyo', 'Tokyo'], ['bergen', 'Bergen']];
export const AVENUE = 14;
export const COMBED = 50; // metres the groomer covers: from wall to wall, across the plazas as well

export function district(base) {
  const park = base.urban, rnd = rng(base.seed), town = park === 'bergen';
  const blocks = [], posts = [], sidewalk = [], crossings = [], skywalks = [], garlands = [];
  // The first block frames the start. Alternate long blocks with open plazas.
  // Leave continuous service alleys at x = +/- 40 and clear cross streets.
  for (let i = 0, z = 1000; z > -960; i++, z -= 144) {
    const plaza = i % 3 === 1, length = plaza ? 72 : 114;
    for (const side of [-1, 1]) {
      const edge = plaza ? 23 : AVENUE;
      for (const row of [0, 1, 2]) {
        const start = row === 0 ? edge : row === 1 ? 48 : 76;
        const span = row ? 120 : length;
        const count = Math.round(span / (row ? 20 : 15)), depth = span / count;
        for (let j = 0; j < count; j++) {
          const w = (row ? 21 : 34 - start) - 2 * rnd();
          const h = town ? 8 + 6 * rnd() : park === 'tokyo' ? 16 + (23 + 18 * row) * rnd() : 12 + (12 + 8 * row) * rnd();
          blocks.push({ x: side * (start + w / 2), z: z - depth * (j + .5), w, d: depth - .7, h, row, sideGable: town && j % 3 === 1 });
        }
      }
      for (let v = 16; v < length; v += 24) {
        posts.push([side * (edge - 1), z - v, 6, .09]);
        if (v + 10 >= length) continue;
        const x = side * (edge - 1.6), tree = rnd() < .58;
        sidewalk.push({ x, z: z - v - 10, side, tree });
        if (tree) posts.push([x, z - v - 10, 3, .38, 'planter']);
      }
    }
    // Reuse the viaduct footings for a footbridge or a string of lights.
    // A district change must never put a new post across an edited line.
    if (i % 2 === 0) {
      const crossing = z - 116;
      for (const side of [-1, 1]) posts.push([side * 18, crossing, town ? 10.5 : 12, .55, 'support']);
      if (town) garlands.push({ x: 0, z: crossing, w: 36 });
      else if (park === 'tokyo') skywalks.push({ z: crossing, x: 0, span: 49 });
      else crossings.push(crossing);
    }
    if (town) garlands.push({ x: 0, z: z - 48, w: 2 * (plaza ? 23 : AVENUE) });
  }
  return { base, park, street: AVENUE, blocks, posts, sidewalk, crossings, skywalks, garlands, tracks: [] };
}
