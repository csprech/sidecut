// A cable car: two big cabins that pull each other up and down, four track ropes on lattice towers. `spec.tram: { top: [x, z, h], towers: [[x, z, h], ...], foot: [x, z, y], gauge }`: h is the height of the ropes over the ground, y a height above the sea.
// The ropes hang as their weight pulls them. One cabin comes in at the top while the other arrives in the valley; then both stand while people change.
import * as THREE from 'three';
import { G } from './shaders.js';
import { Geo, K } from './build.js';
import { GALV, STEELY } from './site.js';
import { wires } from './wire.js';
import { lerp, clamp, smooth } from '../util.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), RED = [.36, .016, .014], GREY = [.46, .47, .48], DARK = [.03, .032, .035], SAG = 2.55e-5, HANG = 5.6, TALL = 2.8, LONG = 7.4, WIDE = 3.5; // how far its roof hangs under the ropes, and the size of a cabin

// where the line runs: its supports from the top to the valley, and a point at d metres from the top in lane k (-1 left, 1 right looking down)
export function tramline(T, q) {
  const P = [q.top, ...q.towers].map(([x, z, h]) => V(x, T.ground(x, z) + h, z)); P.push(V(q.foot[0], q.foot[2], q.foot[1])); const D = [0], yaw = Math.atan2(P.at(-1).x - P[0].x, P[0].z - P.at(-1).z), r = [Math.cos(yaw), Math.sin(yaw)], g = (q.gauge || 8.8) / 2; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  return { P, D, L: D.at(-1), yaw, r, g, at(d, k = 0, o = 0) { let i = 0; while (i < D.length - 2 && d > D[i + 1]) i++; const s = D[i + 1] - D[i], t = clamp((d - D[i]) / s), a = P[i], b = P[i + 1], u = k * g + o; return V(lerp(a.x, b.x, t) + u * r[0], lerp(a.y, b.y, t) - SAG * s * s * 4 * t * (1 - t), lerp(a.z, b.z, t) + u * r[1]); } };
}

// a tower of angle iron: four legs that lean together, crossed all the way up, and a head with a shoe for every lane that the ropes lie in
export function pylon(S, line, x, z, H) {
  const F = S.at(x, z, line.yaw, S.T.ground(x, z)), g = F.g, b = 1.9 + H * .062, c = 1.15, w = y => lerp(b, c, clamp(y / (H - 2.2))), n = Math.max(3, Math.round(H / 3.3)), top = H - 2.2, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], at = (k, y) => [C[k & 3][0] * w(y), y, C[k & 3][1] * w(y)], r = .06 + H * .0022; g.pen(K.frame);
  for (let k = 0; k < 4; k++) { const y0 = Math.min(0, F.snow(C[k][0] * b, C[k][1] * b)) - 1.2, a = at(k, 0); F.bar([a[0], y0, a[2]], at(k, top), r, GREY, STEELY, 8); g.pen(); F.box(a[0], F.snow(a[0], a[2]) - .5, a[2], 1.3, 1.5, 1.3, [.36, .35, .33], [.9, 0]); g.pen(K.frame); const q = F.p(...a); S.heap(q.x, q.z, 1.6, .4); }
  for (let i = 0; i < n; i++) { const y0 = top * (i / n) ** .92, y1 = top * ((i + 1) / n) ** .92; for (let k = 0; k < 4; k++) { F.bar(at(k, y0), at(k + 1, y1), r * .42, GREY, STEELY, 5); F.bar(at(k + 1, y0), at(k, y1), r * .42, GREY, STEELY, 5); F.bar(at(k, y1), at(k + 1, y1), r * .5, GREY, STEELY, 5); } }
  const e = line.g + .45, y = H - .55, lo = top, B = [[-1, lo], [1, lo], [1, y - .15], [-1, y - .15]]; for (const [v, h] of B) F.bar([-e, h, v], [e, h, v], .085, GREY, STEELY, 7); for (let i = 0; i < 10; i++) { const a = -e + e * .2 * i, d = a + e * .2; for (const v of [-1, 1]) F.bar([a, i & 1 ? lo : y - .15, v], [d, i & 1 ? y - .15 : lo, v], .045, GREY, STEELY, 5); F.bar([a, y - .15, i & 1 ? 1 : -1], [d, y - .15, i & 1 ? -1 : 1], .035, GREY, STEELY, 5); } for (const u of [-e, -line.g, 0, line.g, e]) { F.bar([u, lo, -1], [u, lo, 1], .05, GREY, STEELY, 5); F.bar([u, y - .15, -1], [u, y - .15, 1], .05, GREY, STEELY, 5); }
  for (const k of [-1, 1]) { const u = k * line.g; for (const o of [-.3, .3]) for (let i = 0; i < 8; i++) { const v = (i - 3.5) * .8, h = -.0145 * v * v * 1.6; F.box(u + o, H - .16 + h, v, .16, .22, .84, GREY, STEELY, 0, -.046 * v); } for (const v of [-2.3, -.8, .8, 2.3]) F.bar([u, H - .28 - .023 * v * v, v], [u, lo + .3, clamp(v, -1, 1)], .06, GREY, STEELY, 6); // the shoes, bent like the ropes
    g.pen(K.grate); F.box(u - k * 1.0, y - .1, 0, .7, .03, 6.2, [.40, .41, .43], [.5, .6]); g.pen(K.frame); for (const h of [.5, 1.05]) F.bar([u - k * 1.35, y - .1 + h, -3.1], [u - k * 1.35, y - .1 + h, 3.1], .018, GREY, STEELY, 5); for (let v = -3.1; v < 3.2; v += 1.55) F.bar([u - k * 1.35, y - .1, v], [u - k * 1.35, y + .95, v], .018, GREY, STEELY, 5); } // on the inside: the arm of the cabin goes by outside
  for (const k of [-1, 1]) { const u = k * (line.g - 1.8); F.bar([u, y, 0], [u, y + 3.1, 0], .06, GREY, STEELY, 6); F.bar([k * e, y + 3.1, 0], [0, y + 3.1, 0], .06, GREY, STEELY, 6); F.bar([u, y + 1.9, 0], [k * (line.g - .4), y + 3.1, 0], .04, GREY, STEELY, 5); } F.bar([0, y, 0], [0, y + 3.1, 0], .06, GREY, STEELY, 6); // the frame the ropes are lifted with
  for (const o of [-.2, .2]) F.bar([w(2) * .2 + o, 2, -w(2) - .12], [w(top) * .2 + o, top, -w(top) - .12], .02, GREY, STEELY, 4); for (let h = 2.2; h < top; h += .45) F.bar([w(h) * .2 - .2, h, -w(h) - .12], [w(h) * .2 + .2, h, -w(h) - .12], .013, GREY, STEELY, 4); g.pen();
}

// The cabin with its hanger, or (`truck`) the carriage on the ropes, which leans as they do while the cabin hangs straight. The ropes run through the origin along z; the arm passes the shoes on the side of x+
export function cabinGeo(paint = RED, truck = false) {
  const g = new Geo(), M = new THREE.Matrix4(), box = (x, y, z, a, b, c, col, rm, rx = 0) => g.box(new THREE.Matrix4().makeTranslation(x, y, z).multiply(M.makeRotationX(rx)), a, b, c, col, rm), bar = (a, b, r, col = GREY, n = 7) => g.tube([V(...a), V(...b)], r, col, STEELY, n, false); g.pen(K.frame);
  if (truck) { for (const x of [-.3, .3]) { box(x, .30, 0, .10, .20, 6.6, GREY, STEELY); for (let i = 0; i < 10; i++) { const z = (i - 4.5) * .66; g.pen(); g.tube([V(x - .05, .19, z), V(x + .05, .19, z)], .165, DARK, [.6, .2], 12); g.pen(K.frame); } } for (const z of [-2.4, -.8, .8, 2.4]) box(0, .42, z, .8, .10, .3, GREY, STEELY); box(.35, .42, 0, 1.6, .34, .7, GREY, STEELY); return g.build(); } // the carriage with its twenty wheels
  for (const z of [-.42, .42]) { g.tube([V(.5, .42, z * .6), V(1.02, .15, z * .6), V(1.10, -.8, z * .7), V(1.10, -2.9, z), V(.75, -4.3, z * 1.8), V(0, -HANG + .05, z * 3.2)], t => .13 + .05 * Math.sin(t * 3.14), GREY, STEELY, 9); } for (const [y, s] of [[-.9, .30], [-2.1, .36], [-3.3, .52]]) bar([1.08, y, -s], [1.08, y, s], .06); // the arm
  const n = 36, a = WIDE / 2, b = LONG / 2, R = Array.from({ length: n }, (_, i) => { const t = (i + .5) / n * 6.28318, c = Math.cos(t), s = Math.sin(t); return [Math.sign(c) * Math.abs(c) ** .30 * a, Math.sign(s) * Math.abs(s) ** .22 * b]; }), y0 = -HANG - TALL, ring = (i, y, k) => { const [x, z] = R[(i + n) % n]; return V(x * (1 - k / a), y, z * (1 - k / b)); }, band = (ya, ka, yb, kb, pen, col, rm) => { g.pen(pen); for (let i = 0; i < n; i++) g.quad(ring(i + 1, ya, ka), ring(i, ya, ka), ring(i, yb, kb), ring(i + 1, yb, kb), col, rm); };
  band(y0 - .22, .45, y0, .05, K.plain, DARK, [.7, .1]); band(y0, 0, y0 + .78, 0, K.plain, paint, [.28, 0]); band(y0 + .78, .03, y0 + 2.28, .10, K.glass, DARK, [.05, 0]); band(y0 + 2.28, .06, y0 + 2.62, .10, K.plain, paint, [.28, 0]); band(y0 + 2.62, .10, y0 + TALL, .42, K.plain, [.50, .51, .52], [.45, .2]); // skirt, wall, windows, wall, edge of the roof
  g.pen(); for (const [y, k, s] of [[y0 + TALL, .42, 1], [y0 - .22, .45, -1]]) { const c = V(0, y, 0); for (let i = 0; i < n; i += 2) { const p = [ring(i, y, k), ring(i + 1, y, k), ring(i + 2, y, k)]; g.quad(...(s > 0 ? [c, p[2], p[1], p[0]] : [c, p[0], p[1], p[2]]), s > 0 ? [.52, .53, .54] : DARK, [.6, .1], V(0, s, 0)); } }
  for (let i = 0; i < n; i += 3) { const p = ring(i, y0 + .78, .0), q = ring(i, y0 + 2.28, .07); g.tube([p, q], .035, paint, [.3, 0], 5, false); } for (const z of [-1, 1]) for (const x of [-1, 1]) box(x * (a - .03), y0 + 1.15, z * 1.0, .05, 2.2, .05, DARK, [.5, 0]); // the posts of the windows and the doors
  g.pen(K.frame); const yr = y0 + TALL; for (const [x, z] of [[-1.1, -2.6], [1.1, -2.6], [-1.1, 2.6], [1.1, 2.6], [-1.1, 0], [1.1, 0]]) bar([x, yr - .05, z], [x, yr + .95, z], .022, GREY, 5); for (const h of [.5, .95]) { for (const x of [-1.1, 1.1]) bar([x, yr + h, -2.6], [x, yr + h, 2.6], .018, GREY, 5); for (const z of [-2.6, 2.6]) bar([-1.1, yr + h, z], [1.1, yr + h, z], .018, GREY, 5); } box(0, yr + .12, 0, 1.0, .3, 3.2, GREY, STEELY); g.pen(); g.pen(K.snow); box(0, yr + .02, 2.0, 1.8, .10, 1.0, [.9, .9, .9], [.9, 0]); box(-.5, yr + .02, -1.9, 1.0, .08, 1.2, [.9, .9, .9], [.9, 0]); g.pen(); return g.build();
}

const FAST = 9, RAMP = 26, STAND = 80; // metres a second, seconds to get up to speed, seconds in the station
export class Tram {
  constructor(engine, mat, dep) { this.e = engine; this.mat = mat; this.dep = dep; this.cars = []; this.line = null; }
  clear() { this.line = null; wires(this.e.scene, []); for (const c of this.cars) c.visible = false; }
  build(S, T, spec) {
    const q = spec.tram, l = this.line = tramline(T, q); this.t0 = null; q.towers.forEach(([x, z, h]) => { if (Math.abs(x) < 540 && Math.abs(z) < 1050) pylon(S, l, x, z, h); });
    const W = []; for (const k of [-1, 1]) for (const [o, y] of [[-.3, 0], [.3, 0], [0, -.42]]) { const p = []; for (let i = 0; i < l.D.length - 1; i++) { const s = l.D[i + 1] - l.D[i], n = clamp(Math.round(s / 18), 8, 60); for (let j = i ? 1 : 0; j <= n; j++) { const a = l.at(l.D[i] + s * j / n, k, o); a.y += y; p.push(a); } } W.push(p); } wires(this.e.scene, W, .026);
    if (!this.cars.length) for (const truck of [false, true]) { const geo = cabinGeo(RED, truck); for (const k of [-1, 1]) { const m = new THREE.Mesh(geo, this.mat); m.userData.truck = truck; m.frustumCulled = true; m.userData.lane = k; this.e.scene.add(m); m.cast = this.e.caster(m, this.dep, 3, 0); this.cars.push(m); } }
    this.trip = l.L / FAST + RAMP; // with a ramp at either end
  }
  // how far down the line the right-hand cabin is after so many seconds: 0 to 1 and back
  phase(t) { const R = this.trip, A = R + STAND, u = ((t % (2 * A)) + 2 * A) % (2 * A), v = u % A, s = v >= R ? 1 : v < RAMP ? v * v / (2 * RAMP) * FAST / this.line.L : v > R - RAMP ? 1 - (R - v) ** 2 / (2 * RAMP) * FAST / this.line.L : (v - RAMP / 2) * FAST / this.line.L; return u < A ? s : 1 - s; }
  update(t, cam) {
    const l = this.line; if (!l) return; this.t0 ??= t; const T0 = this.trip * 2 + STAND - RAMP / 2 - 400 / FAST, s = this.phase(t - this.t0 + T0), w = Math.hypot(G.uWind.value.x, G.uWind.value.y); // the ride begins with one of them on its way up, a few hundred metres under the top
    for (const m of this.cars) { const k = m.userData.lane, d = lerp(5, l.L - 6, k > 0 ? s : 1 - s), p = l.at(d, k), far = p.distanceTo(cam.position); m.visible = far < 2600; if (!m.visible) continue; m.position.copy(p); if (m.userData.truck) m.rotation.set(k * Math.atan2(l.at(d + 2, k).y - l.at(d - 2, k).y, 4), -l.yaw + (k > 0 ? 0 : Math.PI), 0, 'YXZ'); else m.rotation.set(.012 * Math.sin(t * .55 + k), -l.yaw + (k > 0 ? 0 : Math.PI), (.004 + .003 * w) * Math.sin(t * .8 + k * 2), 'YXZ'); m.updateMatrixWorld(); }
  }
}
