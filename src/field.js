// The field moves over the mountain. Riding, light, tracks and snow all live on a field of 1024 x 2048 m; when somebody nears its rim, the next one is built round where they are going, and everything is told by how much the middle has moved.
// What stands on the mountain belongs to a spot of the mountain and not of the field, so a tree, a drift or a lift is the same from whatever field it is seen.
import { liftsOf } from './liftline.js';
export const hash = (i, j, n) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(n, 1597334677) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 16, 2246822519); return ((h ^ h >>> 13) >>> 0) / 4294967296; };

const near = ([a, b], [c, d]) => Math.hypot(a - c, b - d) < 140;
// Everything people have built on the mountain, in metres from the middle of the place: what the place itself says (places/*.js), and round it what the map says (tools/dem/osm.py). Where both know a lift or a house, the place wins
export function builtOn(spec, J) {
  const lifts = [...spec.lifts || []], houses = [...spec.houses || []]; for (const l of J.lifts || []) if (!lifts.some(q => near(q.top, l.top) && near(q.foot, l.foot) || near(q.top, l.foot) && near(q.foot, l.top))) lifts.push({ name: l.n, top: l.top, foot: l.foot, t: l.t, h: l.h, y: l.y, H: l.k === 'drag' ? 7 : l.k === 'chair' ? 10.5 : 16, side: 1, kind: l.k, seats: l.seats, chairs: l.k === 'chair', osm: true });
  const ends = liftsOf({ lifts }).flatMap(q => [[q.ax, q.az], [q.bx, q.bz]]);
  for (const [x, z, yaw, w, d, h, y, name] of J.houses || []) if (!(Math.abs(x) < 506 && Math.abs(z) < 1040) && !houses.some(q => Math.hypot(q.x - x, q.z - z) < (Math.hypot(q.w, q.d) + Math.hypot(w, d)) * .3) && !ends.some(([a, b]) => Math.hypot(a - x, b - z) < 9 + Math.hypot(w, d) / 2)) houses.push({ x, z, yaw, w, d, h, drift: .7, y, name, osm: true });
  const trails = [...(J.pistes || []).map(q => ({ pts: q.pts, g: q.g, n: q.n, d: q.d })), ...(J.roads || []).map(q => ({ pts: q.pts.map(p => [p[0], p[1], q.w]), road: 1, n: q.n }))]; for (const q of trails) { q.box = [1e9, 1e9, -1e9, -1e9]; for (const [x, z] of q.pts) { q.box[0] = Math.min(q.box[0], x); q.box[1] = Math.min(q.box[1], z); q.box[2] = Math.max(q.box[2], x); q.box[3] = Math.max(q.box[3], z); } }
  return { lifts, houses, trails };
}
// The plan of the field whose middle lies at cx, cz: the same mountain, the same weather, without the lines and runs of the place. Everything in it stays in metres from the middle of the place
export function partOf(spec, B, cx, cz) {
  const X = 512 + 460, Z = 1024 + 460, over = (x0, z0, x1, z1) => x0 < cx + X && x1 > cx - X && z0 < cz + Z && z1 > cz - Z, by = q => over(...q.box), at = o => Math.abs(o.x - cx) < X && Math.abs(o.z - cz) < Z, { base, rough, powder, ice, trees, blow, scour, mounds, groves, water, env } = spec;
  return { base: { type: 'real', loc: base.loc }, part: [cx, cz], rough, powder, ice, trees: { ...trees }, blow, scour, water, env, groom: { width: 0, smooth: 40, x0: 0 }, features: [], mounds: (mounds || []).filter(at), groves: (groves || []).filter(([x, z]) => at({ x, z })), houses: B.houses.filter(at),
    lifts: B.lifts.filter(q => over(Math.min(q.top[0], q.foot[0]), Math.min(q.top[1], q.foot[1]), Math.max(q.top[0], q.foot[0]), Math.max(q.top[1], q.foot[1]))), trails: B.trails.filter(by).map(q => ({ g: q.g, road: q.road, pts: q.pts.map(([x, z, w]) => [x, z, w || 24]) })) };
}
