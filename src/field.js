// The field moves over the mountain. Riding, light, tracks and snow all live on a field of 1024 x 2048 m; when somebody nears its rim, the next one is built round where they are going, and everything is told by how much the middle has moved.
// What stands on the mountain belongs to a spot of the mountain and not of the field, so a tree, a drift or a lift is the same from whatever field it is seen.
import { liftsOf } from './liftline.js'; import { clamp } from './util.js';
export const hash = (i, j, n) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(n, 1597334677) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 16, 2246822519); return ((h ^ h >>> 13) >>> 0) / 4294967296; };

const near = ([a, b], [c, d]) => Math.hypot(a - c, b - d) < 140;
// Everything people have built on the mountain, in metres from the middle of the place: what the place itself says (places/*.js), and round it what the map says (tools/dem/osm.py). Where both know a lift or a house, the place wins
export function builtOn(spec, J) {
  const lifts = [...spec.lifts || []], houses = [...spec.houses || []]; for (const l of J.lifts || []) if (!lifts.some(q => near(q.top, l.top) && near(q.foot, l.foot) || near(q.top, l.foot) && near(q.foot, l.top))) lifts.push({ name: l.n, top: l.top, foot: l.foot, t: l.t, h: l.h, y: l.y, H: l.k === 'drag' ? 7 : l.k === 'chair' ? 10.5 : 16, side: 1, kind: l.k, seats: l.seats, chairs: l.k === 'chair', osm: true });
  const ends = liftsOf({ lifts }).flatMap(q => [[q.ax, q.az], [q.bx, q.bz]]);
  for (const [x, z, yaw, w, d, h, y, name] of J.houses || []) if (!(Math.abs(x) < 506 && Math.abs(z) < 1040) && !houses.some(q => Math.hypot(q.x - x, q.z - z) < (Math.hypot(q.w, q.d) + Math.hypot(w, d)) * .3) && !ends.some(([a, b]) => Math.hypot(a - x, b - z) < 9 + Math.hypot(w, d) / 2)) houses.push({ x, z, yaw, w, d, h, drift: .7, y, name, osm: true });
  const trails = [...(J.pistes || []).map(q => ({ pts: q.pts, g: q.g, n: q.n, d: q.d, w: q.w })), ...(J.roads || []).map(q => ({ pts: q.pts.map(p => [p[0], p[1], q.w]), road: 1, n: q.n }))]; for (const q of trails) { q.box = [1e9, 1e9, -1e9, -1e9]; for (const [x, z] of q.pts) { q.box[0] = Math.min(q.box[0], x); q.box[1] = Math.min(q.box[1], z); q.box[2] = Math.max(q.box[2], x); q.box[3] = Math.max(q.box[3], z); } }
  return { lifts, houses, trails };
}
export const HARD = ['easy', 'medium', 'hard', 'expert'];
// the run that passes a spot: the nearest one of those whose snow you stand on, those with a name first
export function runAt(B, x, z, more = 0) {
  let b = null, bd = 1e9; for (const q of B?.trails || []) { if (q.road) continue; const m = (q.w || 30) / 2 + 4 + more, [x0, z0, x1, z1] = q.box; if (x < x0 - m || x > x1 + m || z < z0 - m || z > z1 + m) continue;
    for (let i = 1; i < q.pts.length; i++) { const [ax, az] = q.pts[i - 1], ux = q.pts[i][0] - ax, uz = q.pts[i][1] - az, t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1)), d = Math.hypot(x - ax - ux * t, z - az - uz * t); if (d < m && d + (q.n ? 0 : 60) < bd) { bd = d + (q.n ? 0 : 60); b = q; } } }
  return b;
}
// says for a tree whether it stands where people have cut the wood: on a run or a road, under a lift, in a house. Looked up in squares of 64 m
export function cutOf(B) {
  const C = new Map(), S = 64, put = (x0, z0, x1, z1, f) => { for (let i = Math.floor(x0 / S); i <= Math.floor(x1 / S); i++) for (let j = Math.floor(z0 / S); j <= Math.floor(z1 / S); j++) { const k = i * 65536 + j, L = C.get(k); L ? L.push(f) : C.set(k, [f]); } };
  const line = (ax, az, bx, bz, r) => { const ux = bx - ax, uz = bz - az, l = ux * ux + uz * uz || 1, f = (x, z) => { const t = clamp(((x - ax) * ux + (z - az) * uz) / l); return Math.hypot(x - ax - ux * t, z - az - uz * t) < r; }; const n = Math.ceil(Math.sqrt(l) / S); for (let i = 0; i < n; i++) put(ax + ux * i / n - r - (ux < 0 ? -ux / n : 0), az + uz * i / n - r - (uz < 0 ? -uz / n : 0), ax + ux * i / n + r + (ux > 0 ? ux / n : 0), az + uz * i / n + r + (uz > 0 ? uz / n : 0), f); };
  for (const q of B.trails) for (let i = 1; i < q.pts.length; i++) { const a = q.pts[i - 1], b = q.pts[i]; line(a[0], a[1], b[0], b[1], (Math.max(a[2] || 24, b[2] || 24)) / 2 + (q.road ? 2 : 1)); }
  for (const q of B.lifts) line(q.top[0], q.top[1], q.foot[0], q.foot[1], 7); for (const o of B.houses) { const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0), r = Math.hypot(o.w, o.d) / 2 + 2; put(o.x - r, o.z - r, o.x + r, o.z + r, (x, z) => { const dx = x - o.x, dz = z - o.z; return Math.abs(dx * c + dz * s) < o.w / 2 + 2 && Math.abs(dz * c - dx * s) < o.d / 2 + 2; }); }
  return (x, z) => { const L = C.get(Math.floor(x / S) * 65536 + Math.floor(z / S)); return !!L && L.some(f => f(x, z)); };
}
// The plan of the field whose middle lies at cx, cz: the same mountain, the same weather, without the lines and runs of the place. Everything in it stays in metres from the middle of the place
export function partOf(spec, B, cx, cz) {
  const X = 512 + 460, Z = 1024 + 460, over = (x0, z0, x1, z1) => x0 < cx + X && x1 > cx - X && z0 < cz + Z && z1 > cz - Z, by = q => over(...q.box), at = o => Math.abs(o.x - cx) < X && Math.abs(o.z - cz) < Z, { base, rough, powder, ice, trees, blow, scour, mounds, groves, water, env } = spec;
  return { base: { type: 'real', loc: base.loc }, part: [cx, cz], rough, powder, ice, trees: { ...trees }, blow, scour, water, env, groom: { width: 0, smooth: 40, x0: 0 }, features: [], mounds: (mounds || []).filter(at), groves: (groves || []).filter(([x, z]) => at({ x, z })), houses: B.houses.filter(at),
    lifts: B.lifts.filter(q => over(Math.min(q.top[0], q.foot[0]), Math.min(q.top[1], q.foot[1]), Math.max(q.top[0], q.foot[0]), Math.max(q.top[1], q.foot[1]))), trails: B.trails.filter(by).map(q => ({ g: q.g, road: q.road, pts: q.pts.map(([x, z, w]) => [x, z, w || 24]) })) };
}
