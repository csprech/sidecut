// Everything hard that stands on the snow, as simple shapes, for whoever runs into it: the rider on the board, and the body in a fall.
// A bar is a line with a thickness (steel, uprights, trunks, masts); a slab is a line with a width and a height (box, table, beam, net, house). Measures are those of render/objects.js.
import { clamp } from './util.js';
import { iceShapes } from './ice.js';
import { liftsOf } from './liftline.js';
import { housesOf } from './houses.js';
const len = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c); // Math.hypot is many times slower
const RAILS = { round: 1, tube: 1, box: 1, wood: 1, log: 1 };
const bar = (a, b, r, k, R = null, more) => ({ x: a[0], y: a[1], z: a[2], vx: b[0] - a[0], vy: b[1] - a[1], vz: b[2] - a[2], r, w: 0, h: 0, k, R, ...more });
const slab = (a, b, w, h, k, R = null) => ({ ...bar(a, b, 0, k, R), w, h }); // a, b: the middle of its top

function shapes(o, T) { // of one feature
  const out = [], p = o.p, t = o.f.t, g = (x, z) => T.ground(x, z), post = (u, v, h, r, k = 'post') => { const [x, z] = o.world(u, v), y = g(x, z); out.push(bar([x, y - .3, z], [x, y + h, z], r, k)); };
  for (const R of o.rails) {
    const q = R.pts, flat = R.kind === 'box' || R.kind === 'wood', low = flat ? (R.kind === 'wood' ? .06 : .3) : R.r * 2, n = Math.max(2, Math.round(R.len / 2.6));
    for (let i = 0; i < q.length - 1; i++) out.push(flat ? slab(q[i], q[i + 1], R.r, low, R.kind, R) : bar([q[i][0], q[i][1] - R.r, q[i][2]], [q[i + 1][0], q[i + 1][1] - R.r, q[i + 1][2]], R.r, R.kind, R));
    if (!(R.kind === 'box' && p.h0 < .35)) for (let i = 0; i < n; i++) { const s = (i + .5) / n * R.len; let k = 0; while (k < q.length - 2 && s > R.S[k + 1]) k++; const f = (s - R.S[k]) / (R.S[k + 1] - R.S[k] || 1), a = q[k], b = q[k + 1], x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f - low, z = a[2] + (b[2] - a[2]) * f, gy = g(x, z); if (y - gy > .05) out.push(bar([x, gy - .3, z], [x, y, z], R.kind === 'log' ? .07 : .035, 'post', R, { leg: true })); }
    if (R.kind === 'round') for (const [e, f] of [[q[0], q[1]], [q[q.length - 1], q[q.length - 2]]]) { const l = len(e[0] - f[0], e[2] - f[2]) || 1, dx = (e[0] - f[0]) / l * .22, dz = (e[2] - f[2]) / l * .22, y = e[1] - R.r; out.push(bar([e[0], y, e[2]], [e[0] + dx, y - .18, e[2] + dz], R.r, 'round', R, { end: true }), bar([e[0] + dx, y - .18, e[2] + dz], [e[0] + dx, Math.min(y - .3, g(e[0], e[2]) - .2), e[2] + dz], R.r, 'post', R, { end: true })); } // the ends turn down into the snow
    if (R.kind === 'wood') { const a = q[0], b = q[1], l = len(b[0] - a[0], b[2] - a[2]) || 1, sx = -(b[2] - a[2]) / l, sz = (b[0] - a[0]) / l; for (const k of [-1, 1]) { const d = k * (R.r + .35); out.push(slab([a[0] + sx * d, a[1] - .295, a[2] + sz * d], [b[0] + sx * d, b[1] - .295, b[2] + sz * d], .13, .05, 'wood', R)); } } // benches
  }
  if (t === 'roof') { const at = (v, y) => { const [x, z] = o.world(0, v), a = o.rails[0].pts, y0 = a[0][1] + (a[a.length - 1][1] - a[0][1]) * clamp(v / p.len); return [x, y0 - y, z]; }; out.push(slab(at(.15, .85), at(p.len - .15, .85), 1.25, p.h0 + .5, 'house'), slab(at(-.3, .45), at(p.len + .3, .45), p.w / 2 + .55, .45, 'house')); }
  else if (t === 'gate') { post(-p.w / 2, 0, 3.4, .14); post(p.w / 2, 0, 3.4, .14); const a = o.world(-p.w / 2, 0), b = o.world(p.w / 2, 0); out.push(slab([a[0], g(...a) + 3.65, a[1]], [b[0], g(...b) + 3.65, b[1]], .07, .7, 'post')); }
  else if (t === 'fence') { const n = Math.round(p.len / 2.5); let was = null; for (let i = 0; i <= n; i++) { const [x, z] = o.world(0, i * p.len / n), y = g(x, z); out.push(bar([x, y - .3, z], [x, y + 1.45, z], .03, 'net')); if (was) out.push(slab(was, [x, y + 1.35, z], .04, 1.12, 'net')); was = [x, y + 1.35, z]; } }
  else if (t === 'sign') { post(0, 0, 2, .04); const a = o.world(-.28, 0), b = o.world(.28, 0), y = g(o.x, o.z) + 2; out.push(bar([a[0], y, a[1]], [b[0], y, b[1]], .14, 'post')); }
  else if (t === 'cannonball') { post(0, 0, 2.1, .09); const y = g(o.x, o.z) + 2.4, l = len(1, .35), fx = o.s / l, fy = .35 / l, fz = -o.c / l; out.push(bar([o.x - fx * .4, y - fy * .4, o.z - fz * .4], [o.x + fx * .5, y + fy * .5, o.z + fz * .5], .42, 'post')); }
  else if (t === 'wallride') { const run = o.d.geo(p).run; for (const v of [.2, p.len / 2, p.len - .2]) { const [x, z] = o.world(run + 1.2, v), [x1, z1] = o.world(run, v), y = g(x1, z1); out.push(bar([x1, y + p.h - .1, z1], [x, g(x, z) - .2, z], .06, 'post')); } }
  for (const b of out) { b.mx = b.x + b.vx / 2; b.mz = b.z + b.vz / 2; b.far = len(b.vx, b.vz) / 2 + Math.max(b.r, b.w); }
  return out;
}
const known = new WeakMap(), of = (o, T) => { let s = known.get(o); if (!s) known.set(o, s = shapes(o, T)); return s; };
// what stands in a place for good: towers of lifts that run between two points, and houses (houses.js)
const built = new WeakMap(), stands = T => { const S = T.spec; let L = built.get(S); if (L) return L; built.set(S, L = []); const put = (b, far) => L.push({ ...b, mx: b.x + b.vx / 2, mz: b.z + b.vz / 2, far });
  for (const q of liftsOf(S)) for (const { x, z, H } of q.at) { const y = T.ground(x, z); if (q.look === 'portal') for (const k of [-1, 1]) { const a = k * 3.4, b = k * .5, X = x + q.r[0] * a, Z = z + q.r[1] * a; put(bar([X, T.ground(X, Z) - .5, Z], [x + q.r[0] * b, y + H, z + q.r[1] * b], .3, 'tower'), 2.2); } else { put(bar([x, y - .5, z], [x, y + 2.3, z], .56, 'tower'), .6); put(bar([x, y + 2.3, z], [x, y + H, z], .36, 'tower'), .4); } }
  for (const o of S.blocks || []) {
    const y = T.ground(o.x, o.z) + o.h;
    put(slab([o.x, y, o.z - o.d / 2], [o.x, y, o.z + o.d / 2], o.w / 2, o.h + 6, 'house'), Math.hypot(o.w, o.d) / 2);
  }
  for (const o of housesOf(S)) { const y = T.ground(o.x, o.z) + o.h, P = (u, v) => [o.x + o.rx * u + o.fx * v, y, o.z + o.rz * u + o.fz * v], a = o.d / 2, b = o.w / 2; if (o.shell) for (const [p, q] of [[P(-b, -a), P(-b, a)], [P(b, -a), P(b, a)], [P(-b, a * .64), P(b, a * .64)]]) put(slab(p, q, .15, o.h + 4, 'house'), Math.max(a, b)); else put(slab(P(0, -a), P(0, a), b, o.h + o.low, 'house'), o.R); }
  for (const [x, z, h, r] of S.posts || []) { const y = T.ground(x, z); put(bar([x, y - .4, z], [x, y + h * .9, z], r, S.park ? 'post' : 'tree'), r); } return L; };
// Keep the other moving bodies and follow cameras out of the same scenery as the board.
export function parkContact(T, p, radius, velocity) {
  if (!T.spec?.park) return 0;
  let impact = 0;
  for (const b of stands(T)) {
    const dx = p.x - b.mx, dz = p.z - b.mz, reach = b.far + radius;
    if (dx*dx + dz*dz > reach*reach || !meets(p.x, p.y, p.z, 0, 0, 0, radius, b)) continue;
    p.x += N.x * N.pen;
    p.z += N.z * N.pen;
    if (velocity) {
      const speed = Math.max(0, -velocity.x * N.x - velocity.z * N.z);
      velocity.x += N.x * speed;
      velocity.z += N.z * speed;
      impact = Math.max(speed, impact);
    }
  }
  return impact;
}

// A slab has square ends. Treating it as a thick bar would block the streets
// beyond each building by half the building's width.
export function footprintDistance(b, x, z) {
  const dx = x - b.x, dz = z - b.z, length = len(b.vx, b.vz);
  if (!length) return len(dx, dz) - Math.max(b.r, b.w);
  const along = (dx * b.vx + dz * b.vz) / length;
  const across = Math.abs(dx * b.vz - dz * b.vx) / length;
  return len(along - clamp(along, 0, length), Math.max(0, across - b.w)) - b.r;
}

// all of it within `reach` of a spot, seen from above
export function solids(T, x, z, reach, out = []) {
  out.length = 0; const L = T.near(x, z), put = b => { const d = reach + b.far, dx = b.mx - x, dz = b.mz - z; if (dx * dx + dz * dz < d * d) out.push(b); };
  if (L) for (let i = 0; i < L.length; i++) { const o = L[i], dx = o.x - x, dz = o.z - z, d = reach + o.R + 2; if (dx * dx + dz * dz < d * d && (o.rails.length || !o.off)) for (const b of of(o, T)) put(b); }
  T.treesNear(x, z, t => { const b = t.bar ||= { ...bar([t.x, t.y - .4, t.z], [t.x, t.y + t.s * .8, t.z], .04 + t.s * .0125, 'tree'), mx: t.x, mz: t.z, far: .04 + t.s * .0125 }; put(b); });
  const S = T.spec?.lift; if (S) { const x0 = clamp(T.pathX[1000] + S.x, -470, 470); if (Math.abs(x0 - x) < reach + 1) { const k = clamp(Math.round((940 - z) / 95), 0, 20), tz = 940 - 95 * k; if (Math.abs(tz - z) < reach + 1) { const y = T.ground(x0, tz); out.push({ ...bar([x0, y - .5, tz], [x0, y + 2.3, tz], .56, 'tower'), mx: x0, mz: tz, far: .6 }, { ...bar([x0, y + 2.3, tz], [x0, y + 11, tz], .36, 'tower'), mx: x0, mz: tz, far: .4 }); } } }
  if (T.bergs?.length) iceShapes(T, x, z, reach, out);
  if (T.spec?.lifts || T.spec?.blocks || T.spec?.houses || T.spec?.posts) for (const b of stands(T)) put(b);
  return out;
}

// Nearest points of a rod (from a, along u, thickness r) and a shape. Fills N: normal away from the shape, pen: how deep, s: where along the rod
export const N = { x: 0, y: 0, z: 0, pen: 0, s: 0, t: 0 };
export function meets(ax, ay, az, ux, uy, uz, r, b) {
  if (!b.w) {
    const wx = ax - b.x, wy = ay - b.y, wz = az - b.z, { vx, vy, vz } = b, uu = ux * ux + uy * uy + uz * uz || 1e-9, vv = vx * vx + vy * vy + vz * vz || 1e-9, uv = ux * vx + uy * vy + uz * vz, uw = ux * wx + uy * wy + uz * wz, vw = vx * wx + vy * wy + vz * wz, D = uu * vv - uv * uv;
    let s = D > 1e-7 * uu * vv ? clamp((uv * vw - vv * uw) / D) : .5; const t = clamp((uv * s + vw) / vv); s = clamp((uv * t - uw) / uu);
    const x = wx + ux * s - vx * t, y = wy + uy * s - vy * t, z = wz + uz * s - vz * t, q = x * x + y * y + z * z, R = r + b.r; if (q >= R * R) return false; const d = Math.sqrt(q);
    if (d < 1e-5) { N.x = 0; N.y = 1; N.z = 0; } else { N.x = x / d; N.y = y / d; N.z = z / d; } N.pen = R - d; N.s = s; N.t = t; return true;
  }
  const L = len(b.vx, b.vy, b.vz) || 1, tx = b.vx / L, ty = b.vy / L, tz = b.vz / L, hl = len(tx, tz) || 1, sx = -tz / hl, sz = tx / hl, nx = -sz * ty, ny = sz * tx - sx * tz, nz = sx * ty; // along, across, and up from its top
  const n = Math.max(1, Math.ceil(len(ux, uy, uz) / .1)); let best = 0;
  for (let i = 0; i <= n; i++) {
    const f = i / n, x = ax + ux * f - b.x, y = ay + uy * f - b.y, z = az + uz * f - b.z, a = x * tx + y * ty + z * tz, c = x * sx + z * sz, e = x * nx + y * ny + z * nz;
    const da = a - clamp(a, 0, L), dc = c - clamp(c, -b.w, b.w), de = e - clamp(e, -b.h, 0), d = len(da, dc, de); if (d >= r) continue;
    let pa = 0, pc = 0, pe = 0, pen; if (d > 1e-5) { pa = da / d; pc = dc / d; pe = de / d; pen = r - d; } else { const up = -e, dn = b.h + e, sd = b.w - Math.abs(c), en = Math.min(a, L - a), m = Math.min(up, dn, sd, en); if (m === up) pe = 1; else if (m === dn) pe = -1; else if (m === sd) pc = Math.sign(c) || 1; else pa = a < L / 2 ? -1 : 1; pen = r + m; }
    if (pen > best) { best = pen; N.x = tx * pa + sx * pc + nx * pe; N.y = ty * pa + ny * pe; N.z = tz * pa + sz * pc + nz * pe; N.pen = pen; N.s = f; N.t = clamp(a / L); }
  }
  return best > 0;
}
// The same for a rod that has just moved by (mx, my, mz) in one step: looks along the way it came, so that the first touch decides which way it is pushed and nothing thin is jumped over
export function sweeps(ax, ay, az, ux, uy, uz, r, b, mx, my, mz) {
  const n = Math.min(8, Math.ceil(len(mx, my, mz) / .03)); if (n < 2) return meets(ax, ay, az, ux, uy, uz, r, b);
  for (let i = n - 1; i >= 0; i--) { const k = i / n; if (!meets(ax - mx * k, ay - my * k, az - mz * k, ux, uy, uz, r, b)) continue; N.pen += Math.max(0, -(mx * N.x + my * N.y + mz * N.z)) * k; return true; } return false;
}
export const isRail = b => !!RAILS[b.k];
