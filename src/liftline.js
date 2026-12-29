// Where the lifts of a place run, for whoever draws them (render/lift.js) and whoever runs into them (solid.js).
// `spec.lift: { x }` is the usual chairlift straight down the hill, x metres beside the run. `spec.lifts` stand where they really stand, between any two points of the field:
//   { top: [x, z], foot: [x, z], z: [tower, tower, ...] from the top down (or `step`, metres between them), H: height of the towers, look: 'mono' | 'portal', house: [width, length] or 0, chairs: false when they are taken off for the winter, side: 1 | -1 where people get on and off }
import { clamp } from './util.js';
const finish = q => { const dx = q.bx - q.ax, dz = q.bz - q.az, L = Math.hypot(dx, dz); q.yaw = Math.atan2(dx, -dz); q.f = [dx / L, dz / L]; q.r = [-dz / L, dx / L]; q.len = L; return q; }; // f: along the line down the hill, r: to its right
export function theLift(T, spec) {
  const x = clamp(T.pathX[1000] + spec.lift.x, -470, 470), top = Math.min(986, (spec.spawn?.z ?? 990) + 18), at = []; for (let z = top - 46; z > -880; z -= 95) at.push({ x, z, H: at.length ? 11 : 8 }); at.push({ x, z: -906, H: 8 });
  return finish({ ax: x, az: top, bx: x, bz: -938, at, chairs: true, look: 'mono', house: 0, side: 0 });
}
const known = new WeakMap();
export function liftsOf(spec) {
  if (!spec.lifts) return []; let L = known.get(spec.lifts); if (L) return L;
  known.set(spec.lifts, L = spec.lifts.map(({ top: [ax, az], foot: [bx, bz], z, t: along, h, step = 95, H = 11, ...q }) => { const o = finish({ look: 'mono', house: 0, chairs: true, side: 1, ...q, ax, az, bx, bz }), n = z || along ? 0 : Math.max(2, Math.round((o.len - 70) / step)), t = along && (h || along.length > 1) ? along : z ? z.map(v => (v - az) / (bz - az)) : Array.from({ length: n + 1 }, (_, i) => (38 + (o.len - 76) * i / n) / o.len); o.at = t.map((v, i) => ({ x: ax + (bx - ax) * v, z: az + (bz - az) * v, H: h ? h[i] : i && i < t.length - 1 ? H : Math.min(H, 8) })); return o; })); return L;
}
