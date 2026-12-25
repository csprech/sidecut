// Houses on the mountain, as the snow, the trees and the solid world see them. The wind digs a moat along the walls it blows against and piles the snow up behind; no tree grows in a wall, on a named line or under a lift.
// `spec.houses: [{ x, z, yaw, w, d, h, low, drift }]`: the middle, its heading, w metres across it, d along it, h from the snow at its middle up, low: how far down it is solid (3), drift: how much snow its walls have gathered, 1 is a winter at the tree line.
// `spec.mounds: [{ x, z, yaw, w, d, h }]`: a bank of snow that ploughs, roofs and storms have left. `spec.blow: [x, z]`: towards where the storms come from. `spec.groves: [[x, z, radius, density], ...]`: where trees stand together
import { clamp, lerp, smooth, noise } from './util.js';
import { liftsOf } from './liftline.js';
const PW = 1024, PH = 2048, known = new WeakMap();
// all of them, the houses round the wheels of the lifts too: those are open in front (`shell`)
export function housesOf(spec) {
  let L = known.get(spec); if (L) return L; const add = o => { const s = Math.sin(o.yaw || 0), c = Math.cos(o.yaw || 0); L.push({ low: 3, drift: 0, ...o, fx: s, fz: -c, rx: c, rz: s, R: Math.hypot(o.w, o.d) / 2 }); }; known.set(spec, L = []); (spec.houses || []).forEach(add);
  for (const q of liftsOf(spec)) if (q.house) for (const top of [true, false]) { const k = top ? -1 : 1, [w, l] = q.house, m = l / 2 - 5; add({ x: (top ? q.ax : q.bx) + k * q.f[0] * m, z: (top ? q.az : q.bz) + k * q.f[1] * m, yaw: q.yaw + (top ? Math.PI : 0), w, d: l, h: 6, drift: .35, shell: true }); } return L;
}
const V = { d: 0, nx: 0, nz: 0 }; // metres from its wall, under zero inside, and which way is out
const wall = (o, x, z) => { const a = x - o.x, b = z - o.z, u = a * o.rx + b * o.rz, v = a * o.fx + b * o.fz, p = Math.abs(u) - o.w / 2, q = Math.abs(v) - o.d / 2, su = Math.sign(u) || 1, sv = Math.sign(v) || 1; let nu = 0, nv = 0; if (p > 0 && q > 0) { V.d = Math.hypot(p, q); nu = p / V.d * su; nv = q / V.d * sv; } else if (p > q) { V.d = p; nu = su; } else { V.d = q; nv = sv; } V.nx = nu * o.rx + nv * o.fx; V.nz = nu * o.rz + nv * o.fz; return V; };
export function drifts(T, spec) {
  const N = T.base, S = T.surf, L = housesOf(spec).filter(o => o.drift > 0), [bx, bz] = spec.blow || [1, 0], done = L.length ? new Uint8Array(PW * PH) : null, span = (o, r, f) => { for (let j = Math.max(1, Math.floor(o.z - r + PH / 2)); j < Math.min(PH - 1, o.z + r + PH / 2); j++) for (let i = Math.max(1, Math.floor(o.x - r + PW / 2)); i < Math.min(PW - 1, o.x + r + PW / 2); i++) f(j * PW + i, i + .5 - PW / 2, j + .5 - PH / 2); };
  for (const o of spec.mounds || []) { const s = Math.sin(o.yaw || 0), c = Math.cos(o.yaw || 0); span(o, Math.hypot(o.w, o.d) / 2, (k, x, z) => { const a = x - o.x, b = z - o.z, e = Math.hypot((a * c + b * s) / o.w, (a * s - b * c) / o.d) * 2; if (e < 1) N[k] += o.h * smooth(1, .15, e) * (.9 + .25 * noise(x * .12, z * .12)); }); }
  for (const o of L) span(o, o.R + 16, (k, x, z) => { if (done[k]) return; done[k] = 1; let d = 1e9, w = 0, g = 0; for (const h of L) { if (Math.abs(x - h.x) > h.R + 16 || Math.abs(z - h.z) > h.R + 16) continue; const q = wall(h, x, z); if (q.d < d) { d = q.d; w = q.nx * bx + q.nz * bz; g = h.drift * (h.shell && q.nx * h.fx + q.nz * h.fz < -.5 ? 0 : 1); } } if (d > 16) return; d = Math.max(0, d);
    const n = .8 + .45 * noise(x * .10 + 3, z * .10), lee = smooth(.35, -.45, w + .3 * noise(x * .05, z * .05 + 9)), front = -1.0 * Math.exp(-((d / 1.5) ** 2)) + 1.0 * Math.exp(-(((d - 4.4) / 2.3) ** 2)), back = 2.3 * Math.exp(-((d / 5.2) ** 2)) - .5 * Math.exp(-((d / .8) ** 2)), q = g * n * lerp(front, back, lee); N[k] += q; S[k * 4 + 1] = Math.max(S[k * 4 + 1], 200 * clamp(q / 1.2) * (1 - S[k * 4] / 255)); });
}
export const far = (P, x, z) => { let m = 1e9; for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], dx = P[i][0] - ax, dz = P[i][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)); m = Math.min(m, (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2); } return Math.sqrt(m); };
// how thick trees may stand at a spot, given how thick they would: q from 0 to 1. ways: the lines of the place that run through given points
export function room(T, spec, x, z, q) {
  for (const [gx, gz, r, d] of spec.groves || []) { const e = Math.hypot(x - gx, z - gz) / r; if (e < 1) q = Math.max(q, d * smooth(1, .5, e + .3 * noise(x * .08, z * .08))); } if (!(q > 0)) return 0;
  for (const o of housesOf(spec)) if (Math.abs(x - o.x) < o.R + 6 && Math.abs(z - o.z) < o.R + 6) q *= smooth(1.5, 4, wall(o, x, z).d); for (const w of T.ways || []) q *= smooth(4, 9, far(w, x, z)); for (const l of liftsOf(spec)) { const a = x - l.ax, b = z - l.az, s = a * l.f[0] + b * l.f[1]; if (s > -12 && s < l.len + 12) q *= smooth(5, 9, Math.abs(a * l.r[0] + b * l.r[1]) - 4 * smooth(26, 18, Math.min(Math.abs(s), Math.abs(l.len - s)))); } return q;
}
