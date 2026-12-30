// The chairlift: towers with their steelwork, a station at each end, and chairs that go up one side, round the wheel and down the other.
import * as THREE from 'three';
import { Geo, K, SIGN, propMaterial, plainDepth } from './build.js';
import { GALV, STEELY } from './site.js';
import { cabin } from './resort.js';
import { barn, skin } from './house.js';
import { theLift, liftsOf } from '../liftline.js';
import { sitter, plank } from './people.js'; import { POSE } from './crowd.js';
import { lerp, clamp } from '../util.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), GAUGE = 2.9, STEEL = [.62, .64, .67], INK = [.02, .026, .034], GREY = [.50, .52, .53], GREY0 = GREY;

// A vinyl wrap over the tower footing. Round the corners and draw in
// the cover under its two belts. The opening at the back faces downhill.
function towerPad(F) {
  const g = F.g, vinyl = [.76, .095, .012], buckle = [.15, .17, .17];
  const profile = [[-1.7, .59], [.52, .62], [.69, .59], [.84, .62], [1.51, .62], [1.67, .59], [1.8, .62], [2, .61], [2.06, .565], [2.07, .35]];
  const point = (i, radius, y) => {
    const a = i * Math.PI / 8, c = Math.cos(a), s = Math.sin(a);
    const round = k => Math.sign(k) * Math.pow(Math.abs(k), .48);
    return [round(c) * radius, y, round(s) * radius];
  };
  skin(F, (i, j) => point(i, profile[j][1], profile[j][0]), 16, profile.length - 1, K.plain, vinyl, [.62, 0]);
  g.pen();
  for (const y of [.69, 1.67]) {
    skin(F, (i, j) => point(i, .602, y + (j - .5) * .053), 16, 1, K.plain, INK);
    F.box(.14, y, .614, .106, .08, .036, buckle, STEELY);
  }
  F.box(0, 1.37, .611, .065, 1.33, .03, [.49, .055, .006], [.8, 0]);
  F.sign([-.41, 1.21, -.632], [.41, 1.21, -.632], [.41, 1.34, -.632], [-.41, 1.34, -.632], SIGN.white, .7);
}

// A four-seat chair, hung from its grip on the cable at the origin and facing -z. `who`: where people sit across it. far: the same in a few hundred triangles
// A cushion: a slab w wide with its edges and corners rounded off, square to the matrix M. puff: how far its face swells. For snow, only the top half is kept
function cushion(g, M, w, h, d, col, rm, puff = .012, snow = false) {
  const S = [], n = 12, U = [-1, -.93, -.5, 0, .5, .93, 1], nor = new THREE.Matrix3().getNormalMatrix(M); for (const u of U) { const e = Math.abs(u) > .99 ? .80 : 1, row = []; for (let i = 0; i <= n; i++) { const a = i / n * 6.2832, c = Math.cos(a), s = Math.sin(a), sq = q => Math.sign(q) * Math.abs(q) ** .42, lump = snow ? 1 + .10 * Math.sin(u * 5 + c * 2.3) : 1; row.push([V(u * w / 2, Math.max(snow ? -.35 : -1, sq(s)) * (h / 2 * e * lump + (s > .2 ? puff * (1 - u * u) : 0)), sq(c) * d / 2 * (Math.abs(u) > .99 ? .92 : 1)), V(Math.abs(u) > .99 ? u * 1.4 : Math.abs(u) > .9 ? u * .25 : 0, s * d / (h + d) * 1.6, c * h / (h + d) * 1.6).normalize()]); } S.push(row); }
  const b = g.count, k = g.k; for (const [j, row] of S.entries()) row.forEach(([p, q], i) => { p.applyMatrix4(M); q.applyMatrix3(nor).normalize(); g.p.push(p.x, p.y, p.z); g.n.push(q.x, q.y, q.z); g.c.push(...col); g.m.push(...rm); g.t.push(k, U[j] * w / 2, i / n * (h + d) * 2, 0); });
  for (let j = 0; j < S.length - 1; j++) for (let i = 0; i < n; i++) { const a = b + j * (n + 1) + i, c = a + n + 1; g.x.push(a, a + 1, c, a + 1, c + 1, c); } for (const j of [0, S.length - 1]) { const o = b + j * (n + 1); for (let i = 1; i < n - 1; i++) g.x.push(o, o + i, o + i + 1); }
}
const COATS = [[.26, .045, .035], [.030, .065, .115], [.30, .20, .055], [.045, .075, .050], [.20, .19, .175]];
function chairGeo(who, id, far) {
  const g = new Geo(), M = new THREE.Matrix4(), S = n => far ? Math.max(3, Math.round(n * .4)) : n, tube = (p, r, c, m, n, cap) => g.tube(far && p.length > 6 ? p.filter((_, i) => i % 3 === 0 || i === p.length - 1) : p, r, c, m, S(n), cap), at = (x, y, z, rx = 0) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(M.makeRotationX(rx)), pipe = [.42, .8], pad = [.035, .04, .05], F = [];
  g.box(at(0, .02, 0), .11, .16, .46, INK, [.5, .5]); g.pen(K.frame); tube([V(0, 0, 0), V(0, -.25, .12), V(0, -.7, .30), V(0, -1.3, .40), V(0, -1.8, .40)], .038, STEEL, pipe, 8, false);
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; F.push(V(.80 + .28 * Math.sin(a), -2.08 + .28 * Math.cos(a), .40)); } const half = [...F, V(1.08, -2.45, .36), V(1.07, -2.72, .26), V(1.04, -2.84, .05), V(1.0, -2.84, -.26)]; tube([...half.map(p => V(-p.x, p.y, p.z)).reverse(), ...half], .030, STEEL, pipe, 8); if (!far) { g.tube([V(-1.0, -2.84, -.25), V(1.0, -2.84, -.25)], .022, STEEL, pipe, 6, false); g.tube([V(-1.06, -2.80, .22), V(1.06, -2.80, .22)], .022, STEEL, pipe, 6, false); } g.pen();
  if (far) { g.box(at(0, -2.76, -.02, -.06), 2.02, .07, .50, pad, [.75, 0]); g.box(at(0, -2.40, .33, .14), 2.02, .56, .055, pad, [.75, 0]); if (!who.length) g.box(at(0, -2.68, .02, -.06), 1.9, .09, .42, [.86, .89, .93], [.9, 0]); }
  else { for (let i = 0; i < 4; i++) { const x = -.765 + i * .51; cushion(g, at(x, -2.757, -.02, -.06), .485, .085, .50, pad, [.62, 0]); cushion(g, at(x, -2.40, .325, .14).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)), .485, .080, .56, pad, [.62, 0]); if (!who.length) { const h = .05 + .032 * ((i * 5 + 2) % 3); g.pen(K.snow); cushion(g, at(x + .02 * (i & 1), -2.715 + h * .30, .03, -.06), .50, h * 1.5, .43 - .03 * (i & 1), [.9, .9, .9], [.9, 0], .02, true); g.pen(); } }
    // the shell behind the backs, the plate that joins hanger and frame, clamps at the grip, and what has fallen on it all
    g.pen(K.frame); g.box(at(0, -2.40, .385, .14), 2.0, .50, .012, [.34, .35, .36], [.5, .4]); g.box(at(0, -1.80, .40), .20, .16, .11, STEEL, pipe); for (const s of [-1, 1]) { g.box(at(s * .07, -1.80, .40), .012, .22, .15, INK, [.5, .4]); g.tube([V(s * .066, -.02, -.16), V(s * .066, -.02, .16)], .022, STEEL, pipe, 6); g.tube([V(s * .90, -2.44, .33), V(s * .98, -2.80, .24)], .016, STEEL, pipe, 5, false); } g.tube([V(-.06, .10, .05), V(.06, .10, .05)], .055, INK, [.6, .2], 10);
    g.pen(K.snow); for (const [x0, x1] of [[-.74, -.12], [.13, .69]]) cushion(g, at((x0 + x1) / 2, -1.768, .40), x1 - x0, .040, .058, [.9, .9, .9], [.9, 0], .006, true); cushion(g, at(0, .112, 0), .10, .05, .36, [.9, .9, .9], [.9, 0], .008, true); g.pen(); }
  g.pen(K.frame); if (!who.length) { g.tube([V(-1.04, -2.30, .30), V(-1.02, -1.62, .08), V(1.02, -1.62, .08), V(1.04, -2.30, .30)], .02, STEEL, pipe, S(6), false); return g.build(); } // the bar is up
  g.tube([V(-1.04, -2.36, .30), V(-1.0, -2.42, -.30), V(1.0, -2.42, -.30), V(1.04, -2.36, .30)], .022, STEEL, pipe, S(6), false); if (!far) for (const x of [-.5, .5]) { g.tube([V(x, -2.42, -.30), V(x, -2.85, -.52), V(x, -3.16, -.50)], .018, STEEL, pipe, 6, false); g.tube([V(x - .24, -3.16, -.50), V(x + .24, -3.16, -.50)], .018, STEEL, pipe, 6, false); } g.pen();
  who.forEach((x, i) => { // the same people as beside the run, sitting
    const n = id * 4 + i, lod = far ? 2 : 1, col = COATS[(n * 2 + 1) % 5]; sitter(g, V(x, -2.615, .10), n, lod); if (n % 2) for (const s of [-1, 1]) plank(g, new THREE.Matrix4().makeTranslation(x + s * .15, -3.225, -.55).multiply(new THREE.Matrix4().makeRotationX(.12 + s * .02)), lod, col, .33); else { const m = new THREE.Matrix4().makeTranslation(x - .10, -3.235, -.50).multiply(new THREE.Matrix4().makeRotationY(1.02 + .12 * i)).multiply(new THREE.Matrix4().makeRotationX(.10)); plank(g, m, lod, col); }
  }); return g.build();
}

// and once more for chairs a few dozen pixels high: boxes only, in the same places and colours
function speckGeo(who, id) {
  const g = new Geo(), M = new THREE.Matrix4(), at = (x, y, z, rx = 0) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(M.makeRotationX(rx)), pad = [.035, .04, .05]; g.box(at(0, -.9, .2, -.22), .08, 1.86, .08, STEEL, [.42, .8]); g.box(at(0, -1.80, .40), 1.7, .06, .06, STEEL, [.42, .8]); for (const s of [-1, 1]) g.box(at(s * 1.06, -2.35, .30, .2), .06, 1.0, .06, STEEL, [.42, .8]); g.box(at(0, -2.76, -.02, -.06), 2.02, .07, .50, who.length ? pad : [.6, .62, .65], [.75, 0]); g.box(at(0, -2.40, .33, .14), 2.02, .56, .055, pad, [.75, 0]);
  who.forEach((x, i) => { const k = (i * 2 + id * 3) % 5, pant = COATS[(k + 2) % 5].map(c => c * .35 + .02), hat = i % 2 ? INK : COATS[(k + 1) % 5]; g.box(at(x, -2.38, .10), .40, .58, .28, COATS[k], [.9, 0]); g.box(at(x, -1.98, .06), .22, .25, .23, hat, [.5, 0]); g.box(at(x, -2.65, -.18), .34, .17, .48, pant, [.9, 0]); g.box(at(x, -2.92, -.44), .32, .50, .16, pant, [.9, 0]); if ((i + id) % 2) g.box(new THREE.Matrix4().makeTranslation(x - .08, -3.24, -.46).multiply(new THREE.Matrix4().makeRotationY(1.05)), .27, .03, 1.5, COATS[(k + 3) % 5], [.35, 0]); else g.box(at(x, -3.215, -.50, .10), .30, .03, 1.72, COATS[(k + 3) % 5], [.35, 0]); }); return g.build();
}

export class Lift {
  constructor(engine) {
    this.e = engine; this.on = false; this.mat = propMaterial(); this.dep = plainDepth(); this.max = 700; this.all_ = []; this.more = []; /* those of the rest of the mountain (built.js) */ this.near = 95; this.fr = new THREE.Frustum(); this.pv = new THREE.Matrix4(); this.sp = new THREE.Sphere(V(0, 0, 0), 2.4); const seats = [[], [-.52, .5], [-.8, -.27, .78]];
    this.sets = [0, 1, 2].map(far => seats.map((who, i) => { const m = new THREE.InstancedMesh(far > 1 ? speckGeo(who, i) : chairGeo(who, i, !!far), this.mat, far ? this.max : 40); m.frustumCulled = false; m.visible = false; m.count = 0; engine.scene.add(m); const c = engine.caster(m, this.dep, far ? 3 : 2, far ? 2 : 1); engine.shadowScene.remove(c.m); const im = new THREE.InstancedMesh(m.geometry, this.dep, 1); im.instanceMatrix = m.instanceMatrix; im.frustumCulled = false; im.matrixAutoUpdate = false; im.count = 0; c.m = im; engine.shadowScene.add(im); return { m, c }; }));
  }
  clear() { this.on = false; this.all_ = []; for (const s of this.sets) for (const q of s) { q.m.visible = false; q.m.count = q.c.m.count = 0; } }
  // every lift of the place, one after the other. What belongs to the line that is being built or moved stands in `this` while it is its turn: P, L, all, n, q
  build(S, T, spec) { this.all_ = []; const list = [...spec.lift ? [theLift(T, spec)] : [], ...liftsOf(spec)]; for (const q of list) this.all_.push(this.line(S, T, q)); if (list.length) this.take(this.all_[0]); this.on = list.length > 0; }
  take(l) { this.P = l.P; this.L = l.L; this.all = l.all; this.n = l.n; this.q = l.q; this.i0 = 0; }
  line(S, T, q) {
    this.q = q; this.i0 = 0; const tw = q.at.map(o => this.tower(S, o.x, o.z, o.H)), a = this.station(S, T, q.ax, q.az, true), b = this.station(S, T, q.bx, q.bz, false); const P = this.P = [a, ...tw, b], L = this.L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + P[i].distanceTo(P[i - 1]));
    for (const k of [-1, 1]) for (let i = 0; i < P.length - 1; i++) { const n = 10, q = Array.from({ length: n + 1 }, (_, j) => this.at(lerp(L[i], L[i + 1], j / n), k)), g = S.geo(q[5].x, q[5].z); g.pen(K.frame); g.tube(q, .022, [.10, .10, .11], [.5, .5], 5, false); g.pen(); }
    const all = 2 * L.at(-1) + 2 * Math.PI * GAUGE; return { q, P, L, all, n: q.chairs ? Math.min(260, Math.round(all / 25)) : 0 };
  }
  at(d, k, to) { const L = this.L, P = this.P; let i = this.i0 || 0; while (i > 0 && d < L[i]) i--; while (i < L.length - 2 && d > L[i + 1]) i++; this.i0 = i; const t = clamp((d - L[i]) / (L[i + 1] - L[i])), a = P[i], b = P[i + 1], sag = Math.min(1.35, (L[i + 1] - L[i]) ** 2 * .00015); const r = this.q.r; return (to || V(0, 0, 0)).set(lerp(a.x, b.x, t) + k * GAUGE * r[0], lerp(a.y, b.y, t) - sag * 4 * t * (1 - t), lerp(a.z, b.z, t) + k * GAUGE * r[1]); }
  // one tower: tapered tube, cross arm, wheels on rocker beams, walkways, ladder, and the pad round its foot
  tower(S, x, z, H) {
    const F = S.at(x, z, this.q.yaw, S.T.ground(x, z)), g = F.g, GREY = this.q.col || GREY0, mono = this.q.look !== 'portal'; g.pen(K.frame); if (mono) { g.tube([F.p(0, -1, 0), F.p(0, H * .5, 0), F.p(0, H + .1, 0)], t => .40 - t * .14, GREY, STEELY, 18); g.tube([F.p(0, H * .5 - .05, 0), F.p(0, H * .5 + .05, 0)], .40, GREY, STEELY, 18); g.tube([F.p(0, -.3, 0), F.p(0, .22, 0)], .85, [.38, .37, .35], [.9, 0], 16); }
    else { for (const k of [-1, 1]) { F.bar([k * 3.4, F.snow(k * 3.4, 0) - .6, 0], [k * .45, H + .1, 0], .27, GREY, STEELY, 14); const q = F.p(k * 3.4, 0, 0); S.heap(q.x, q.z, 1.5, .4); } F.bar([0, F.snow(0, -3.8) - .6, -3.8], [0, H - .3, 0], .22, GREY, STEELY, 12); for (const t of [.34, .68]) F.bar([-lerp(3.4, .45, t), H * t, 0], [lerp(3.4, .45, t), H * t, 0], .10, GREY, STEELY, 8); } // two legs astride the line and a third against the push of the snow
    F.box(0, H + .18, 0, 6.3, .40, .30, GREY, STEELY); for (const k of [-1, 1]) { F.bar([k * .15, H - .9, 0], [k * 1.6, H + .02, 0], .05, GREY); F.bar([k * 3.05, H + .3, 0], [k * 3.05, H + 1.25, 0], .035, GREY); F.bar([k * 3.05, H + 1.25, 0], [0, H + .38, 0], .025, GREY); } F.bar([-3.05, H + 1.25, 0], [3.05, H + 1.25, 0], .045, GREY, STEELY, 8);
    for (const k of [-1, 1]) { const u = k * GAUGE; F.box(u, H + .40, 0, .14, .10, 3.3, GREY, STEELY); for (const v of [-.86, .86]) { F.box(u, H + .33, v, .09, .10, 1.45, STEEL, STEELY); for (const e of [-.36, .36]) { F.box(u, H + .27, v + e, .06, .08, .62, STEEL, STEELY); for (const w of [-.19, .19]) { const c = F.p(u, H + .27, v + e + w), s = V(1, 0, 0).transformDirection(F.m).multiplyScalar(.05); g.pen(K.plain); g.tube([c.clone().sub(s), c.clone().add(s)], .165, [.03, .03, .032], [.6, .1], 12); g.tube([c.clone().addScaledVector(s, -1.2), c.clone().addScaledVector(s, 1.2)], .09, STEEL, [.4, .7], 8); g.pen(K.frame); } } }
      g.pen(K.grate); F.box(u + k * .52, H + .16, 0, .56, .03, 3.6, [.42, .43, .45], [.5, .6]); g.pen(K.frame); for (const y of [.62, 1.1]) F.bar([u + k * .79, H + y, -1.8], [u + k * .79, H + y, 1.8], .015, GREY, STEELY, 5); for (const v of [-1.8, -.6, .6, 1.8]) F.bar([u + k * .79, H + .16, v], [u + k * .79, H + 1.1, v], .015, GREY, STEELY, 5); }
    if (!mono) { g.pen(); return F.p(0, H + .45, 0); } const lv = y => lerp(-.52, -.40, (y - 2) / H); for (const q of [-.2, .2]) F.bar([q, 2.2, lv(2.2)], [q, H + .4, lv(H + .4)], .017, GREY, STEELY, 5); for (let y = 2.3; y < H + .3; y += .3) F.bar([-.2, y, lv(y)], [.2, y, lv(y)], .012, GREY, STEELY, 4); for (let y = 2.6; y < H; y += 2.1) F.bar([0, y, -.25], [0, y, lv(y)], .02, GREY, STEELY, 4);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; F.bar([Math.cos(a) * .70, .20, Math.sin(a) * .70], [Math.cos(a) * .70, .31, Math.sin(a) * .70], .022, GREY, STEELY, 5); } // what holds it to its footing
    S.cap(F, 0, H + .37, 0, 5.9, .30, .11); for (const k of [-1, 1]) S.cap(F, k * (GAUGE + .52), H + .17, .3, .50, 2.6, .09);
    towerPad(F); S.heap(x, z, 1.7, .32); return F.p(0, H + .45, 0);
  }
  // a station: the wheel under a long hood on two columns, a hut for whoever runs it, and a place to get on or off. v points away from the line
  station(S, T, x, z, top) {
    const F = S.at(x, z, this.q.yaw + (top ? Math.PI : 0), T.ground(x, z)), g = F.g, H = 4.35, shell = [.028, .031, .036], roof = [.62, .63, .64], run = (this.q.side || Math.sign(T.pathX[clamp(Math.floor(z + 1024), 0, 2047)] - x)) * (top ? -1 : 1), conc = [.38, .37, .35]; if (this.q.house) barn(S, F, this.q.house, top); else { g.pen(K.frame); for (const v of [-2.2, 3.4]) { const y = F.snow(0, v); F.box(0, (H + y) / 2, v, .75, H - y + 1, .75, GREY, STEELY); F.box(0, y + .1, v, 1.5, .5, 1.5, conc, [.9, 0]); const q = F.p(0, 0, v); S.heap(q.x, q.z, 1.5, .25); }
    const ring = (r, y, n = 40) => Array.from({ length: n + 1 }, (_, i) => F.p(Math.cos(i / n * 6.2832) * r, y, Math.sin(i / n * 6.2832) * r)); g.tube(ring(GAUGE - .03, H), .085, STEEL, [.4, .7], 8, false); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; F.bar([Math.cos(a) * .3, H + .06, Math.sin(a) * .3], [Math.cos(a) * (GAUGE - .05), H, Math.sin(a) * (GAUGE - .05)], .05, STEEL, STEELY, 6); } F.bar([0, H - .4, 0], [0, H + .7, 0], .3, GREY, STEELY, 14); F.box(0, H + .62, .2, 1.1, .30, 9, GREY, STEELY); for (const v of [-3.4, 1, 4.2]) F.box(0, H + .62, v, 5.2, .22, .22, GREY, STEELY);
    // the hood: a rounded box over the wheel with a winter's snow on top
    const n = 7, W = 3.65, D = [-4.3, 5.0], hh = 1.24, y0 = H + .25, vm = (D[0] + D[1]) / 2, vl = (D[1] - D[0]) / 2, prof = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI / 2; return [Math.max(0, Math.cos(a)) ** .6, Math.sin(a) ** .8]; }), sec = Array.from({ length: 25 }, (_, i) => { const a = i / 24 * 6.2832, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** .45, Math.sign(s) * Math.abs(s) ** .45]; }), low = (i, y) => F.p(sec[i][0] * W, y0 + y, vm + sec[i][1] * vl), pt = (i, j) => { const [e, y] = prof[j], q = j === n; return F.p(sec[i][0] * W * (.72 + .28 * e) * (q ? .72 : 1), y0 + .5 + y * hh, vm + sec[i][1] * vl * (.80 + .20 * e) * (q ? .8 : 1)); };
    g.pen(); for (let i = 0; i < 24; i++) { g.quad(low(i, 0), low(i + 1, 0), low(i + 1, .5), low(i, .5), shell, [.62, .1]); for (let j = 0; j < n; j++) g.quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), j < 3 ? shell : roof, [.62, .08]); }
    // Close the underside above the bullwheel and the top underneath the snow.
    for (let i = 0; i < 24; i++) {
      const base = F.p(0, y0, vm), top = F.p(0, y0 + .5 + hh, vm);
      g.quad(base, low(i, 0), low(i + 1, 0), base, shell, [.68, .15], V(0, -1, 0));
      g.quad(top, pt(i, n), pt(i + 1, n), top, roof, [.7, 0], V(0, 1, 0));
    }
    S.cap(F, 0, y0 + .5 + hh - .06, vm, W * 1.5, vl * 1.68, .42);
    for (const k of [-1, 1]) F.sign([k * (W + .012), y0 + .06, vm - k * 2.6], [k * (W + .012), y0 + .06, vm + k * 2.6], [k * (W + .012), y0 + .87, vm + k * 2.6], [k * (W + .012), y0 + .87, vm - k * 2.6], SIGN.black, .5); for (const [k, v] of [[-1, D[0] - .012], [1, D[1] + .012]]) F.sign([k * 1.9, y0 + .1, v], [-k * 1.9, y0 + .1, v], [-k * 1.9, y0 + .69, v], [k * 1.9, y0 + .69, v], SIGN.black, .5);
    { const u = top ? run * 6.4 : -run * 6.4, q = F.p(top ? 6.6 : -6.6, 0, top ? 1.6 : -1); cabin(S, S.at(q.x, q.z, F.yaw), 2.4, 2.6, 2.35); } } // the lift operator's hut, on the side where the empty chairs go
    if (!this.q.chairs) return F.p(0, H, 0);
    const f = (u, v) => { const q = F.p(u, 0, v); return [q.x, q.z]; }, group = [POSE.pockets, POSE.easy, POSE.board, POSE.easy, POSE.phone, POSE.crossed];
    if (!top) { // three lanes between ropes; people face the hill and wait for their chair
      for (const u of [.4, 2.1, 3.8, 5.5]) S.rope([f(u, 7.5), f(u, 16.5)], 3, [.03, .04, .05]); for (let i = 0; i < 24; i++) { const c = i % 3, q = f(1.25 + c * 1.7 + (S.r() - .5) * .5, 6.8 + Math.floor(i / 3) * 1.3 + S.r() * .4); S.stand(q[0], q[1], F.yaw + Math.PI + (S.r() - .5) * .7, group[i * 7 % 6], .1); } for (let i = 0; i < 8; i++) { const q = f(run * (9 + S.r() * 12), 6 + S.r() * 11); S.stand(q[0], q[1], S.r() * 6.28, group[i % 6], .15); }
      const [bx, bz] = f(2.95, 7.2), B = S.at(bx, bz, F.yaw), y = Math.max(B.snow(-2.9, 0), B.snow(2.9, 0)); g.pen(K.frame); B.g.pen(K.frame); for (const u of [-2.9, 2.9]) B.bar([u, B.snow(u, 0) - .3, 0], [u, y + 3.6, 0], .045, GALV, STEELY, 8); B.bar([-2.9, y + 3.6, 0], [2.9, y + 3.6, 0], .045, GALV, STEELY, 8); B.g.pen(); B.sign([1.4, y + 2.68, .02], [-1.4, y + 2.68, .02], [-1.4, y + 3.55, .02], [1.4, y + 3.55, .02], SIGN.load, .7); g.pen();
    } else { // whoever arrives reads STEP OFF, slides away from the line and sits down to strap in
      const [bx, bz] = f(-5.3, -6), B = S.at(bx, bz, F.yaw), y = B.snow(0, 0); B.g.pen(K.frame); for (const u of [-.9, .9]) B.bar([u, y - .4, 0], [u, y + 2.7, 0], .03, GALV, STEELY, 8); B.g.pen(); B.sign([-1.1, y + 1.95, -.04], [1.1, y + 1.95, -.04], [1.1, y + 2.64, -.04], [-1.1, y + 2.64, -.04], SIGN.step, .7); for (let i = 0; i < 12; i++) { const p = f(run * (9 + S.r() * 13), -9 + S.r() * 15); S.stand(p[0], p[1], S.r() * 6.28, [POSE.sit, POSE.board, POSE.easy, POSE.sit, POSE.pockets][i % 5], .2); } }
    return F.p(0, H, 0);
  }
  update(t, cam, wind) { // everything circles; full chairs go up, empty ones come down, and each hangs in the wind that blows where it is (wind.js), a damped pendulum of 2.9 m
    if (!this.on && !this.more.length) return; this.near = this.e.q?.liftNear ?? 95; this.far = this.e.q?.liftFar ?? 300; const slow = this.far <= this.near, pt = this.pt ||= V(0, 0, 0); if (slow && !this.close && (this.odd = !this.odd) && this.c0?.distanceTo(cam.position) < 2) return; (this.c0 ||= V(0, 0, 0)).copy(cam.position); /* Low: chairs that are all far away move every second frame, under a pixel at a time */ const arc = Math.PI * GAUGE, M = this.m0 ||= new THREE.Matrix4(), R = this.r0 ||= new THREE.Matrix4(), E = this.e0 ||= new THREE.Euler(), dt = clamp(t - (this.t0 ?? t), 0, .05), step = this.step = (this.step || 0) + 1, N = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], c = cam.position; this.fr.setFromProjectionMatrix(this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const l of this.more.length ? this.all_.concat(this.more) : this.all_) { if (l.mid && c.distanceTo(l.mid) > l.R + 1800) continue; this.take(l); const A = this.all, Lm = this.L.at(-1), P = this.P, top = P[0], end = P.at(-1), { r, f, yaw: turn } = l.q, Q = l.hang ||= new Float32Array(this.n * 6); for (let i = 0; i < this.n; i++) {
      let d = (i / this.n * A + t * 2.2) % A, yaw, p; const full = d < Lm + arc * .4; if (d < Lm) { p = this.at(Lm - d, 1, pt); yaw = Math.PI; } else if ((d -= Lm) < arc) { const a = d / GAUGE; p = pt.set(top.x + (Math.cos(a) * r[0] - Math.sin(a) * f[0]) * GAUGE, top.y, top.z + (Math.cos(a) * r[1] - Math.sin(a) * f[1]) * GAUGE); yaw = Math.PI - a; } else if ((d -= arc) < Lm) { p = this.at(d, -1, pt); yaw = 0; } else { const a = (d - Lm) / GAUGE; p = pt.set(end.x - (Math.cos(a) * r[0] - Math.sin(a) * f[0]) * GAUGE, end.y, end.z - (Math.cos(a) * r[1] - Math.sin(a) * f[1]) * GAUGE); yaw = -a; }
      const e = p.distanceTo(c), far = e > this.far ? 2 : e > this.near ? 1 : 0, kind = full && i % 5 !== 3 ? 1 + (this.far > this.near ? (i * 7 + (i >> 2)) % 2 : 0) : 0; this.sp.center.copy(p); this.sp.center.y -= 1.6; this.sp.radius = slow ? 14 : 2.4; if (e > 150 && !this.fr.intersectsSphere(this.sp) || N[far][kind] >= (far ? this.max : 40)) continue; { const j = i * 6, hy = yaw - turn; if (wind && !((i + step) & 7)) { const o = wind.at(p.x, p.z, 8), v = Math.hypot(o.x, o.z) * (full && i % 5 !== 3 ? .00035 : .0008), s = Math.sin(hy), q = Math.cos(hy); Q[j + 4] = -(o.x * s + o.z * q) * v; Q[j + 5] = (o.x * q - o.z * s) * v; } Q[j + 1] += ((Q[j + 4] - Q[j]) * 3.38 - Q[j + 1] * .24) * dt; Q[j] += Q[j + 1] * dt; Q[j + 3] += ((Q[j + 5] - Q[j + 2]) * 3.38 - Q[j + 3] * .24) * dt; Q[j + 2] += Q[j + 3] * dt; E.set(Q[j] + .012 * Math.sin(t * .9 + i * 1.7), hy, Q[j + 2], 'YXZ'); } M.makeTranslation(p.x, p.y, p.z).multiply(R.makeRotationFromEuler(E)); this.sets[far][kind].m.setMatrixAt(N[far][kind]++, M);
    } } if (this.all_.length) this.take(this.all_[0]);
    this.t0 = t; this.close = N[0][0] + N[0][1] + N[0][2] > 0; this.sets.forEach((s, f) => s.forEach((q, k) => { const n = N[f][k]; q.m.count = q.c.m.count = n; q.m.visible = n > 0; if (!n) return; const b = q.m.instanceMatrix; b.clearUpdateRanges(); b.addUpdateRange(0, n * 16); b.needsUpdate = true; }));
  }
}
