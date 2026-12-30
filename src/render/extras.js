// Accessories: what a rider clips on, straps on or wears on top. Everything is
// built in code, in metres and in the pose the clothes were cut in, and joins
// the rider's own mesh as part 14, so it costs no extra draw call.
// Things on the head follow the head. Things on the jacket are laid on the
// jacket in its chosen size, and take the bones and folds of the spot they sit on.
import { Vector3, Matrix4, Matrix3, Euler } from 'three';
import { BI } from '../skeleton.js'; import { clamp, lerp, smooth } from '../util.js';
import { Form, v3, lattice, box, lathe, ball, sweep, tube, band, ring, plate, rounded, slab } from './forms.js';

// What a surface is made of. BODY in clothes.js draws each of these.
export const M = { dyed: 0, plastic: 1, rubber: 2, metal: 3, dark: 4, glass: 5, shell: 6, web: 7, dyedWeb: 8, pack: 9, painted: 10, rope: 11, pass: 12, knit: 13, fleece: 14, yarn: 15, leather: 16, lamp: 17, screen: 18, foam: 19, label: 20, grille: 21, blade: 22 };
export const HANG = { pass: 0, left: 1, right: 2, chain: 3 }, HANGS = 4;
const still = [0, 1, 2].map(() => [0, 0, 0]), V = (x, y, z) => new Vector3(x, y, z), HEAD = [0, 1.708, .018], DEG = Math.PI / 180;

// ---------------------------------------------------------------- the surface things sit on
export class Shell { // the outside of a garment, asked with rays
  constructor(P, Q, keep = () => true) {
    const T = [], I = []; for (let i = 0; i < Q.length; i += 4) for (const t of Q[i+2] === Q[i+3] ? [[0, 1, 2]] : [[0, 1, 2], [0, 2, 3]]) { const [a, b, c] = t.map(j => Q[i+j]); if (!keep(a) || !keep(b) || !keep(c)) continue; I.push(a, b, c); for (const j of [a, b, c]) T.push(P[j*3], P[j*3+1], P[j*3+2]); }
    this.T = new Float32Array(T); this.I = I;
  }
  cast(from, dir) { // the last wall a ray goes through on its way out
    const T = this.T, o = v3(from), d = v3(dir).clone().normalize(); let best = -1, at = 0, bu = 0, bv = 0;
    for (let i = 0, k = 0; i < T.length; i += 9, k++) {
      const ex = T[i+3] - T[i], ey = T[i+4] - T[i+1], ez = T[i+5] - T[i+2], fx = T[i+6] - T[i], fy = T[i+7] - T[i+1], fz = T[i+8] - T[i+2], px = d.y*fz - d.z*fy, py = d.z*fx - d.x*fz, pz = d.x*fy - d.y*fx, det = ex*px + ey*py + ez*pz; if (Math.abs(det) < 1e-14) continue;
      const sx = o.x - T[i], sy = o.y - T[i+1], sz = o.z - T[i+2], u = (sx*px + sy*py + sz*pz)/det; if (u < 0 || u > 1) continue; const qx = sy*ez - sz*ey, qy = sz*ex - sx*ez, qz = sx*ey - sy*ex, v = (d.x*qx + d.y*qy + d.z*qz)/det; if (v < 0 || u + v > 1) continue;
      const t = (fx*qx + fy*qy + fz*qz)/det; if (t > best) { best = t; at = k; bu = u; bv = v; }
    }
    if (best < 0) return null; const I = this.I, i = at*9, n = V(T[i+3] - T[i], T[i+4] - T[i+1], T[i+5] - T[i+2]).cross(V(T[i+6] - T[i], T[i+7] - T[i+1], T[i+8] - T[i+2])).normalize(); if (n.dot(d) < 0) n.negate();
    return { r: best, p: o.clone().addScaledVector(d, best), n, v: [I[at*3], I[at*3+1], I[at*3+2]], w: [1 - bu - bv, bu, bv] };
  }
}
// How a spot moves: its bones, and how far it shifts in each of the three draped poses
const blend = list => {
  const D = [0, 1, 2].map(q => [0, 1, 2].map(c => list.reduce((s, [r, w]) => s + r.D[q][c]*w, 0))), B = new Map(); for (const [r, w] of list) r.wi.forEach((b, i) => { if (r.ww[i]) B.set(b, (B.get(b) || 0) + r.ww[i]*w); });
  const top = [...B].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, t) => s + t[1], 0), wi = [0, 0, 0, 0], ww = [0, 0, 0, 0]; top.forEach(([b, w], i) => { wi[i] = b; ww[i] = Math.round(255*w/sum); }); ww[0] += 255 - ww.reduce((a, b) => a + b, 0); return { D, wi, ww };
};
const rideOf = (hit, p, jd) => blend(hit.v.map((i, k) => [{ D: jd.map(d => [d[i*3], d[i*3+1], d[i*3+2]]), wi: [...p.wi.subarray(i*4, i*4 + 4)], ww: [...p.ww.subarray(i*4, i*4 + 4)] }, hit.w[k]]));
const even = (rides, times, closed) => { for (let t = 0; t < times; t++) rides = rides.map((r, i) => { const n = rides.length, a = closed ? (i + n - 1) % n : Math.max(0, i - 1), b = closed ? (i + 1) % n : Math.min(n - 1, i + 1); return blend([[rides[a], .25], [r, .5], [rides[b], .25]]); }); return rides; };
const bone = b => ({ D: still, wi: [BI[b], 0, 0, 0], ww: [255, 0, 0, 0] });

// Collects solids into one piece of the rider's mesh.
class Kit {
  constructor() { this.P = []; this.L = []; this.D = [[], [], []]; this.Q = []; this.mat = []; this.ao = []; this.wi = []; this.ww = []; this.grip = []; this.pivot = []; }
  get n() { return this.mat.length; }
  // ride: one spot for the whole thing, or a function of the ring and point.
  // hang: [which pendulum, the point it swings about, or a function that gives it]
  // anchor: the spot of cloth a stiff thing lies on, or a function that gives it. All of it folds as the cloth does there, so it keeps its shape.
  add(g, mat, { ride, ao = 226, hang, anchor, pack = false, soft = false } = {}) {
    if (Array.isArray(g)) { for (const [f, m] of g) this.add(f, m, mat); return this; }
    const L = g.l || g.p, to = new Int32Array(g.n).fill(-1); for (const f of g.f) for (const i of f) to[i] = 0; // corners inside an opening belong to no face
    for (let i = 0; i < g.n; i++) {
      if (to[i] < 0) continue; to[i] = this.n;
      const p = [g.p[i*3], g.p[i*3+1], g.p[i*3+2]], r = typeof ride === 'function' ? ride(g.st ? g.st[i] : 0, p, i) : ride, at = hang ? typeof hang[1] === 'function' ? hang[1](p) : hang[1] : typeof anchor === 'function' ? anchor(g.st ? g.st[i] : 0, p) : anchor;
      this.P.push(...p); this.L.push(L[i*3], L[i*3+1], L[i*3+2]); r.D.forEach((d, q) => this.D[q].push(...d)); this.wi.push(...r.wi); this.ww.push(...r.ww); this.mat.push(mat); this.ao.push(typeof ao === 'function' ? ao(p, i) : ao);
      this.grip.push((soft ? 1 : 0) + (pack ? 2 : 0) + (hang ? 4*(hang[0] + 1) : 0)); this.pivot.push(...(at ? [p[0] - at.x, p[1] - at.y, p[2] - at.z] : [0, 0, 0]), hang ? hang[0] : 0);
    }
    for (const f of g.f) this.Q.push(to[f[0]], to[f[1]], to[f[2]], to[f[f.length - 1]]); return this;
  }
  piece() {
    const n = this.n, made = { base: new Float32Array(this.P), L: new Float32Array(this.L) }; if (n > 65535) throw Error('too many points for one piece');
    return { n, n0: n, quads: new Uint16Array(this.Q), wi: new Uint8Array(this.wi), ww: new Uint8Array(this.ww), ao: new Uint8Array(this.ao), mat: new Uint8Array(this.mat), grip: new Uint8Array(this.grip), pivot: this.pivot, keys: { L: 1 }, shape: k => made[k] };
  }
}
// Put a finished article somewhere: its x to the right, y up and z out of the surface
const place = (list, at, out, top = [0, 1, 0]) => { const z = v3(out).clone().normalize(), y = v3(top).clone(); y.addScaledVector(z, -y.dot(z)).normalize(); const m = new Matrix4().makeBasis(V(0, 0, 0).crossVectors(y, z), y, z).setPosition(v3(at)); for (const [f] of list) { f.l ||= f.p.slice(); f.lay(m); } return list; };
const knurl = (n, d = .06) => (a, j, i) => 1 - (i % 2 ? d : 0);
// flat faces that carry print: the shader gets their place on the face, from -.5 to .5
const face = (w, h, r, d, b = .0004) => plate(rounded(w, h, r, 3), d, b).mark((x, y) => [x/w, y/h, w/h]);
const screw = (r, h, m = M.dark) => [[lathe([[r, 0], [r, h*.6], [r*.8, h], [0, h]], 14), m], [lathe([[r*.45, h], [0, h*1.02]], 6), M.rubber]];

// ---------------------------------------------------------------- articles, each round its own middle
export function actionCam(tilt = 0) { // stands on its mount at y = 0 and looks along z. 62 by 45 mm
  let o = []; const y = .0535, z = .0165, foot = o;
  o.push([plate(rounded(.046, .040, .010, 5), .003, .0008).turn(Math.PI/2).move(0, .0015, 0), M.foam], [plate(rounded(.040, .034, .009, 5), .003, .001).turn(Math.PI/2).move(0, .0045, 0), M.plastic], [box(.030, .007, .026, .002).move(0, .009, 0), M.plastic], [box(.018, .003, .008, .001).move(0, .0105, -.015), M.dyed]);
  const prong = [[-.0075, 0], [.0075, 0], [.0075, .012], ...Array.from({ length: 7 }, (_, i) => { const a = i/6*Math.PI; return [.0075*Math.cos(a), .0135 + .0075*Math.sin(a)]; }), [-.0075, .012]];
  for (const x of [-.0062, 0, .0062]) o.push([plate(prong, .0028, .0006).turn(0, Math.PI/2).move(x, .011, 0), M.plastic]); o = []; for (const x of [-.0031, .0031]) o.push([plate(prong.map(([a, b]) => [a, -b]), .0028, .0006).turn(0, Math.PI/2).move(x, .0375, 0), M.dark]);
  foot.push([lathe([[.0072, 0], [.0082, .001], [.0082, .009], [.007, .011], [.004, .011], [.0035, .010], [0, .010]], 28, knurl(28, .09)).aim([1, 0, 0], [.0088, .0245, 0]), M.dyed], [lathe([[.0025, 0], [.0025, .021], [0, .021]], 10).aim([-1, 0, 0], [.0088, .0245, 0]), M.metal], [lathe([[.0045, 0], [.0045, .003], [0, .003]], 6).aim([-1, 0, 0], [-.0078, .0245, 0]), M.metal]);
  o.push([box(.062, .045, .032, .0055, 3).move(0, y, 0), M.plastic], [plate(rounded(.057, .040, .0045, 4), .0024, .0008).move(0, y, z), M.dark]);
  o.push([plate(rounded(.0255, .0255, .005, 4), .007, .0012).move(.0148, y + .0060, z + .002), M.rubber], [lathe([[.0112, 0], [.0112, .0022], [.0102, .003], [.0094, .003], [.0088, .0012], [.0088, 0]], 32).aim([0, 0, 1], [.0148, y + .0060, z + .0050]), M.metal], [lathe([[.0089, 0], [.0080, .0009], [.0055, .0019], [.0028, .0024], [0, .0026]], 28).aim([0, 0, 1], [.0148, y + .0060, z + .0053]), M.glass]);
  o.push([face(.0215, .0165, .0022, .0012, .0004).move(-.0135, y + .0088, z + .0014), M.screen], [ball(.0011, 10, 6).move(-.0264, y - .0145, z + .0012), M.lamp]);
  for (let i = 0; i < 5; i++) o.push([box(.0205, .0016, .0016, .0005, 1).move(-.0135, y - .0045 - i*.0032, z + .0014), M.dark]);
  o.push([lathe([[.0062, 0], [.0062, .0008], [.0055, .0014], [0, .0014]], 24).move(-.014, y + .0223, 0), M.dyed], [box(.0012, .030, .022, .0005, 1).move(.0311, y, -.001), M.dark], [box(.0012, .0075, .012, .0005, 1).move(-.0311, y + .004, 0), M.rubber], [face(.050, .034, .003, .001, .0004).move(0, y, -.0162), M.screen]);
  for (const [f] of o) { f.l ||= f.p.slice(); f.move(0, -.0245, 0).turn(-tilt).move(0, .0245, 0); } // about the thumbscrew
  return [...foot, ...o];
}
function radio() { // back against z = 0
  const o = [[box(.054, .100, .030, .0065, 3).move(0, 0, .017), M.plastic], [plate(rounded(.0455, .0885, .006, 4), .0022, .0009).move(0, -.001, .0325), M.dyed], [plate(rounded(.0365, .030, .003, 3), .0018, .0005).mark().move(0, -.0225, .0340), M.grille], [face(.0345, .0185, .0025, .0018, .0005).move(0, .0275, .0340), M.screen], [face(.022, .0065, .001, .0008, .0003).move(0, .0405, .0338), M.label]];
  for (const x of [-.0118, 0, .0118]) o.push([box(.0092, .0062, .0030, .0012).move(x, .0085, .0342), M.rubber]); o.push([box(.0044, .036, .014, .0018).move(-.0275, .012, .017), M.rubber], [box(.0024, .010, .009, .001).move(-.0290, .017, .017), M.dyed], [ball(.0013, 10, 6).move(.0175, .0405, .0338), M.lamp]);
  o.push([lathe([[.0076, 0], [.0076, .008], [.0068, .0095], [0, .0095]], 32, knurl(32)).move(.0055, .050, .017), M.plastic], [box(.0012, .0045, .0012, .0004, 1).move(.0055, .0562, .0235), M.label], [lathe([[.0056, 0], [.0056, .0065], [.005, .0078], [0, .0078]], 28, knurl(28)).move(-.0095, .050, .017), M.plastic]);
  o.push([lathe([[.0068, 0], [.0068, .006], [.0056, .008], [.0054, .018], [.0050, .020], [.0046, .058], [.0040, .066], [.0024, .070], [0, .0705]], 16).move(.0185, .049, .015), M.rubber], [plate(rounded(.018, .062, .004, 3), .0022, .0008).move(0, .010, -.0040), M.dark], [box(.020, .008, .008, .002).move(0, .038, -.001), M.dark]);
  return o;
}
function handset() { // the speaker and microphone on the shoulder
  const o = [[box(.038, .056, .019, .0065, 3).move(0, 0, .011), M.plastic], [plate(rounded(.0275, .0275, .012, 5), .0018, .0006).mark().move(0, .0085, .0210), M.grille], [box(.0050, .030, .010, .002).move(-.0195, .004, .011), M.dyed], [face(.016, .0052, .001, .0008, .0003).move(0, -.0165, .0207), M.label], [ball(.0011, 10, 6).move(.0125, .0225, .0205), M.lamp], [lathe([[.0056, 0], [.0050, -.006], [.0036, -.014], [0, -.014]], 14).move(.006, -.026, .011), M.rubber]];
  o.push([plate(rounded(.016, .034, .004, 3), .002, .0008).move(0, .002, -.0015), M.dark]); return o;
}
function liftPass() { // hangs from (0, 0, 0), and is seen from z
  const card = plate(rounded(.054, .086, .0045, 4), .0011, .0003).move(0, -.0925, 0).mark((x, y, z) => [x, y + .0925, z]);
  return [[tube([[0, -.002, 0], [-.012, -.022, .0006], [-.0195, -.0535, .0004], [-.0185, -.0565, 0], [0, -.0572, 0], [.0185, -.0565, 0], [.0195, -.0535, -.0004], [.012, -.022, -.0006]], .00095, { closed: true, sides: 7, per: 5, steps: 40 }), M.metal], [card, M.pass], [face(.050, .0072, .0015, .0028, .0005).move(0, -.0535, 0), M.label]];
}
function headphones() { // the middle between the ears is at (0, 0, 0)
  const o = [], A = .1265, B = .1465, arc = a => V(A*Math.sin(a), B*Math.cos(a), 0), cover = [];
  const span = (a, n) => Array.from({ length: n + 1 }, (_, i) => arc(lerp(-a, a, i/n))), out = (t, i, p) => [p.x/(A*A), p.y/(B*B), 0];
  o.push([sweep(span(60*DEG, 40), t => band(.031 - .010*Math.abs(2*t - 1)**4, .0075, .0032), { out }), M.leather]); for (const p of span(62*DEG, 40)) cover.push(p.multiplyScalar(1.034)); o.push([sweep(cover, t => band(.0270 - .008*Math.abs(2*t - 1)**4, .0036, .0015), { out }), M.dyed]);
  for (const s of [-1, 1]) {
    const line = Array.from({ length: 13 }, (_, i) => arc(s*lerp(57, 82, i/12)*DEG)); o.push([sweep(line, band(.0125, .0016, .0006), { out }), M.metal]); const knob = arc(s*62*DEG); o.push([box(.0055, .022, .020, .002).turn(0, 0, -s*20*DEG).move(knob.x*1.004, knob.y, 0), M.plastic]);
    const c = V(s*.1085, -.020, .002), axis = V(s, .10, .03).normalize(), oval = f => f.scale(.94, 1, 1.14), cup = (pr, m, n = 40, sh) => o.push([oval(lathe(pr, n, sh)).turn(0, Math.PI/2).mark().aim(axis, c), m]);
    cup([[.0165, .0010], [.0185, -.0010], [.0235, -.0022], [.0300, -.0018], [.0345, .0012], [.0362, .0060], [.0352, .0110], [.0310, .0135], [.0165, .0135], [.0160, .0060]], M.leather); cup([[.0170, .0062], [0, .0062]], M.grille); cup([[.0325, .0128], [.0366, .0140], [.0376, .0165], [.0372, .0215], [.0345, .0262], [.0290, .0290], [.0245, .0297], [.0240, .0290], [0, .0290]], M.dyed); cup([[.0374, .0150], [.0386, .0158], [.0386, .0186], [.0374, .0194]], M.metal, 48); cup([[.0230, .0286], [.0225, .0298], [0, .0299]], M.label);
    const fork = Array.from({ length: 25 }, (_, i) => { const a = lerp(-96, 96, i/24)*DEG; return V(0, .0490*Math.cos(a), .0415*Math.sin(a)).add(c).addScaledVector(axis, .0165); }); o.push([sweep(fork, band(.0075, .0030, .0011), { out: (t, i, p) => p.clone().sub(c).setX(0) }), M.metal]); for (const e of [fork[0], fork[24]]) o.push([lathe([[.0042, -.003], [.0042, .002], [.0032, .003], [0, .003]], 14).aim([0, 0, Math.sign(e.z - c.z)], e), M.dark]);
    const top = arc(s*80*DEG); o.push([tube([[top.x, top.y - .002, 0], [lerp(top.x, fork[12].x, .5), lerp(top.y, fork[12].y, .55), .001], [fork[12].x, fork[12].y, fork[12].z]], .0042, { sides: 10 }), M.plastic]);
  }
  return o;
}

// ---------------------------------------------------------------- on the head
const dir = (az, el) => V(Math.sin(az)*Math.cos(el), Math.sin(el), Math.cos(az)*Math.cos(el));
function visor(kit, shell, ride) { // a short brim, moulded into the front of the shell
  const N = 40, root = [], lead = [], end = 74*DEG; for (let i = 0; i <= N; i++) { const a = lerp(-end, end, i/N), y = 1.7665 - .030*smooth(.55, 1, Math.abs(a)/end), h = shell.cast([0, y, .018], [Math.sin(a), 0, Math.cos(a)]); root.push(h.p); lead.push(V(Math.sin(a), 0, Math.cos(a))); }
  const reach = i => { const u = Math.abs(2*i/N - 1); return .0055 + .0290*(1 - u**2.6)**.75; };
  kit.add(sweep(root, (t, i) => { const r = reach(i), d = -.0062*(r/.034), k = .0016; return [[-.004, .0034], [.006, .0034 + d*.02], [r*.55, .0030 + d*.42], [r - .002, .0022 + d], [r, .0008 + d], [r - .002, -.0010 + d], [r*.55, k - .0036 + d*.40], [.006, -.0022], [-.004, -.0026]]; }, { out: () => [0, 1, 0] }), M.shell, { ride });
  // a rubber edge and two screws at the temples
  kit.add(sweep(root.map((p, i) => p.clone().addScaledVector(lead[i], reach(i) - .0006).add(V(0, .0006 - .0062*(reach(i)/.034), 0))), ring(.00135, 8), { out: [0, 1, 0] }), M.rubber, { ride });
  for (const s of [-1, 1]) { const h = shell.cast(HEAD, dir(s*70*DEG, 13*DEG)); kit.add(place(screw(.0052, .003).map(([f, m]) => [f.aim([0, 0, 1]), m]), h.p.addScaledVector(h.n, -.0006), h.n), { ride }); }
}
function chinBar(kit, ride) { // the lower half of a full-face helmet, open at the front for breathing
  const nu = 72, nv = 13, plan = (u, r) => { const a = lerp(-1, 1, u), s = Math.sign(a), b = Math.abs(a); if (b > .62) { const t = (b - .62)/.38; return V(s*(.1235 + r - .034*t*t*(1.6 - .6*t)), 0, lerp(.026, -.070, t)); } const p = b/.62*Math.PI/2, c = Math.cos(p), n = Math.sin(p); return V(s*(.1235 + r)*n**.80, 0, .026 + (.1560 + r)*c**.86); };
  const mid = u => { const b = Math.abs(2*u - 1); return lerp(1.5985, 1.6400, smooth(.12, .70, b)) + .034*smooth(.66, 1, b); }, half = u => { const b = Math.abs(2*u - 1); return lerp(.0270, .0355, smooth(.2, .70, b)) - .023*smooth(.72, 1, b); }, bulge = v => 1 - Math.abs(2*v - 1)**2.4;
  const outer = (u, v) => { const p = plan(u, -.0050 + .0115*bulge(v)), k = 1 - smooth(.35, .75, Math.abs(2*u - 1)); p.y = mid(u) + half(u)*(2*v - 1); p.z += .0050*k*smooth(.75, .30, v)*bulge(v); return [p.x, p.y, p.z]; }, inner = (u, v) => { const p = plan(u, -.0098); p.y = mid(u) + (half(u) - .0022)*(2*v - 1); return [p.x, p.y, p.z]; };
  const hole = (i, j) => { const a = Math.abs(i + .5 - nu/2); return j >= 5 && j <= 7 && (a < 3 || a > 4 && a < 9 || a > 10 && a < 14) || (j >= 5 && j <= 7 && a > 25 && a < 30); };
  const { skin, lining, wall } = slab(nu, nv, outer, inner, { hole }); for (const f of [skin, lining, wall]) f.mark(); kit.add(skin, M.shell, { ride, ao: p => clamp(232 - 40*smooth(1.60, 1.57, p[1]), 0, 255) }); kit.add(lining, M.foam, { ride, ao: 120 }); kit.add(wall, M.plastic, { ride, ao: 150 });
  const mesh = lattice(nu, 3, (i, j) => { const p = outer(i/nu, lerp(.36, .64, j/3)), q = inner(i/nu, lerp(.36, .64, j/3)); return p.map((x, c) => lerp(q[c], x, .30)); }); if (mesh.f.length) kit.add(mesh, M.grille, { ride, ao: 120 }); // gauze behind the vents
  const lip = v => Array.from({ length: nu + 1 }, (_, i) => outer(i/nu, v)); kit.add(sweep(lip(1), ring(.0026, 8), { out: [0, 1, 0] }), M.rubber, { ride }); kit.add(sweep(lip(0), ring(.0026, 8), { out: [0, 1, 0] }), M.rubber, { ride });
  for (const s of [-1, 1]) for (const [u, v] of [[.88, .66], [.88, .34]]) { const p = outer(s > 0 ? u : 1 - u, v); kit.add(place(screw(.0046, .0028).map(([f, m]) => [f.aim([0, 0, 1]), m]), [p[0] - s*.0006, p[1], p[2]], [s, 0, 0]), { ride }); }
}
const rand = seed => () => { seed = (seed*16807) % 2147483647; return seed/2147483647; };
function pompom(kit, shell, ride) {
  const h = shell.cast(HEAD, [0, 1, -.10]), c = h.p.add(V(0, .0225, -.002)), r = rand(77), R = .0315; kit.add(ball(R*.72, 18, 10).move(c.x, c.y, c.z), M.yarn, { ride, ao: 120 }); const tuft = new Form(), n = 460; tuft.l = [];
  for (let i = 0; i < n; i++) { // cut ends of yarn, evenly spread over the ball
    const y = 1 - 2*(i + .5)/n, a = i*2.39996, q = Math.sqrt(1 - y*y), d = V(q*Math.cos(a) + (r() - .5)*.22, y + (r() - .5)*.22, q*Math.sin(a) + (r() - .5)*.22).normalize(), len = R*(.93 + .17*r()), side = V(d.y, d.z, d.x).cross(d).normalize(), other = V(0, 0, 0).crossVectors(d, side), w = .0027 + .0009*r(), s = tuft.n, bend = V(r() - .5, r() - .8, r() - .5).multiplyScalar(.006), hue = r();
    for (const [t, k] of [[.55, .85], [.92, 1.05], [1, .55]]) for (let j = 0; j < 4; j++) { const b = j*Math.PI/2 + a, p = c.clone().addScaledVector(d, len*t).addScaledVector(side, w*k*Math.cos(b)).addScaledVector(other, w*k*Math.sin(b)).addScaledVector(bend, t*t); tuft.p.push(p.x, p.y, p.z); tuft.l.push(hue, t, j); }
    for (let k = 0; k < 2; k++) for (let j = 0; j < 4; j++) { const e = s + k*4 + j, f = s + k*4 + (j + 1) % 4; tuft.f.push([e, f, f + 4, e + 4]); } tuft.f.push([s + 8, s + 9, s + 10, s + 11]);
  }
  kit.add(tuft, M.yarn, { ride, ao: (p, i) => 135 + 95*tuft.l[i*3+1] });
}
function earflaps(kit, head, ride) {
  for (const s of [-1, 1]) {
    const nu = 14, nv = 14, skin = (gap, fat) => (u, v) => { // from the cuff down over the ear, narrowing to a point
      const y = lerp(1.6690, 1.5920, v), wide = .0385*(1 - .06*v)*Math.sqrt(Math.max(0, 1 - Math.max(0, (v - .42)/.60)**2.1)) + .004, z = .010 + wide*(2*u - 1) + .006*v, x = lerp(.1130, .1025, smooth(0, .75, v)) - .10*Math.max(0, Math.abs(z - .012) - .012)**1.35, e = Math.min(1, (1 - Math.abs(2*u - 1)**5)*(1 - v**9)); return [s*(x + gap + fat*e), y, z]; };
    const { skin: a, lining: b, wall: w } = slab(nu, nv, skin(.0010, .0062), skin(-.0010, -.0046)); a.mark((x, y, z) => [z, y, 0]); w.mark((x, y, z) => [z, y, 0]); kit.add(a, M.knit, { ride }); kit.add(b, M.fleece, { ride, ao: 170 }); kit.add(w, M.knit, { ride });
    const rim = [...Array(15).keys()].map(i => skin(0, .0010)(0, i/14)).concat([...Array(13).keys()].map(i => skin(0, .0010)((i + 1)/14, 1)), [...Array(15).keys()].map(i => skin(0, .0010)(1, 1 - i/14))); kit.add(sweep(rim, ring(.0030, 7), { smooth: false }), M.yarn, { ride });
    // a braid of three cords with a brush at its end
    const top = V(s*.1040, 1.5925, .0160), len = .066, hang = [s > 0 ? HANG.left : HANG.right, top], turns = 4.5; for (let c = 0; c < 3; c++) kit.add(tube(Array.from({ length: 41 }, (_, i) => { const t = i/40, a = (t*turns + c/3)*Math.PI*2; return [top.x + s*.004*t + .0026*Math.sin(2*a), top.y - len*t, top.z + .0042*Math.sin(a)]; }), .0025, { sides: 7, per: 1 }), M.yarn, { ride, hang });
    const e = V(top.x + s*.004, top.y - len, top.z); kit.add(lathe([[.0030, .004], [.0060, .002], [.0064, -.002], [.0045, -.005]], 14).move(e.x, e.y, e.z), M.yarn, { ride, hang }); const r = rand(s > 0 ? 5 : 9); for (let i = 0; i < 46; i++) { const a = i*2.4, q = .0042*Math.sqrt((i + .5)/46), sp = 1.7 + .5*r(), l = .021 + .005*r(); kit.add(tube([[e.x + q*Math.cos(a), e.y - .003, e.z + q*Math.sin(a)], [e.x + q*sp*Math.cos(a), e.y - l*.5, e.z + q*sp*Math.sin(a)], [e.x + q*(sp + .5)*Math.cos(a), e.y - l, e.z + q*(sp + .5)*Math.sin(a)]], .0011, { sides: 4, per: 1 }), M.yarn, { ride, hang }); }
  }
}
function headStrap(kit, shell, ride, at) { // elastic webbing round a hat, for the camera
  const loop = (n, fn) => Array.from({ length: n }, (_, i) => { const h = shell.cast(HEAD, fn(i/n)); return h && { p: h.p.addScaledVector(h.n, .0012), n: h.n }; }).filter(Boolean), round = loop(64, t => dir(t*2*Math.PI, 34*DEG - 10*DEG*(1 - Math.cos(t*2*Math.PI))*.5));
  const flat = L => sweep(L.map(q => q.p), band(.021, .0024, .001), { closed: L.length > 40, out: (t, i) => L[i].n }); kit.add(flat(round), M.dyedWeb, { ride }); const over = loop(1, () => dir(0, 1)) && Array.from({ length: 30 }, (_, i) => { const h = shell.cast(HEAD, dir(0, lerp(38, 156, i/29)*DEG)); return { p: h.p.addScaledVector(h.n, .0020), n: h.n }; }); kit.add(flat(over), M.dyedWeb, { ride });
  const b = round[8]; kit.add(place([[box(.013, .026, .0045, .0015), M.plastic], [box(.003, .023, .0060, .001).move(.0035, 0, 0), M.plastic]], b.p.clone().addScaledVector(b.n, .0014), b.n), { ride });
}

// ---------------------------------------------------------------- on the jacket
function beltLine(S, y, n = 72) { // pulled tight, a belt spans the hollows
  const R = [], hits = []; for (let i = 0; i < n; i++) { const a = i/n*Math.PI*2, h = S.cast([0, y(a), 0], [Math.sin(a), 0, Math.cos(a)]); hits.push(h || hits.at(-1)); R.push((h || hits.at(-1)).r); }
  const pt = i => [R[i]*Math.sin(i/n*Math.PI*2), R[i]*Math.cos(i/n*Math.PI*2)], out = R.slice(); for (let i = 0; i < n; i++) { const a = i/n*Math.PI*2, d = [Math.sin(a), Math.cos(a)]; for (let j = 1; j < 14; j++) for (let k = 1; k < 14; k++) { const p = pt((i + n - j) % n), q = pt((i + k) % n), e = [q[0] - p[0], q[1] - p[1]], det = d[0]*e[1] - d[1]*e[0]; if (Math.abs(det) > 1e-9) { const t = (p[0]*e[1] - p[1]*e[0])/det; if (t < .4) out[i] = Math.max(out[i], t); } } }
  return { hits, r: out.map((r, i) => Math.max(r, .25*out[(i + n - 1) % n] + .5*r + .25*out[(i + 1) % n])), at(t) { const i = Math.floor(t*n), f = t*n - i, a = t*Math.PI*2; const r = lerp(this.r[(i + n) % n], this.r[(i + 1 + n) % n], f); return V(r*Math.sin(a), y(a), r*Math.cos(a)); } };
}
function hipPack(kit, belt, rides, front) {
  const n = rides.length, mid = front ? n - Math.round(n*.045) : n/2, w = 9, ride = blend(Array.from({ length: 2*w + 1 }, (_, i) => [rides[(mid - w + i + n) % n], 1/(2*w + 1)])), own = i => { const d = Math.min((i - mid + n) % n, (mid - i + n) % n); return front ? smooth(25, 8.5, d) : smooth(15, 10, d); }, R = rides.map((r, i) => own(i) > 0 ? blend([[ride, own(i)], [r, 1 - own(i)]]) : r), c = mid/n, spot = belt.at(c), o = { ride: i => R[i], anchor: (i, p) => v3(p).clone().lerp(spot, own(i)), soft: true }, solid = { ride, anchor: spot, soft: true };
  const line = Array.from({ length: n }, (_, i) => { const p = belt.at(i/n), l = Math.hypot(p.x, p.z); return V(p.x*(1 + .0026/l), p.y, p.z*(1 + .0026/l)); }), away = (t, i, p) => [p.x, 0, p.z]; kit.add(sweep(line, band(.030, .0026, .0011), { closed: true, out: away }), M.web, o);
  const span = .205, H = .142, nu = 40, nv = 22; let arc = 0; for (let i = 0; i < 20; i++) arc += belt.at(c + span*(i/20 - .5)).distanceTo(belt.at(c + span*((i + 1)/20 - .5)));
  const body = (fat, foot = .004) => (u, v) => { const a = 2*u - 1, b = 2*v - 1, sq = Math.max(0, 1 - Math.abs(a)**4.2 - 0*b), top = Math.max(0, 1 - Math.abs(b)**3.4), low = 1 - .16*smooth(-.1, 1, b), p = belt.at(c + span*(u - .5)*(1 - .14*Math.abs(b)**3)), l = Math.hypot(p.x, p.z), d = foot + fat*Math.sqrt(sq)*Math.sqrt(top)*low; return [p.x*(1 + d/l), p.y + H/2*b*(1 - .10*Math.abs(a)**3) - .006, p.z*(1 + d/l)]; };
  const at = body(.074), { skin, lining, wall } = slab(nu, nv, at, body(0, .0006)); { let i = 0; skin.mark(() => { const u = i % (nu + 1)/nu, v = Math.floor(i/(nu + 1))/nv; i++; return [(u - .5)*arc, (v - .5)*H, .074]; }); } lining.mark(() => [0, 0, 0]); wall.mark(() => [0, 0, 0]); kit.add(skin, M.pack, { ...solid, ao: (p, i) => 236 - 60*smooth(.35, 0, Math.floor(i/(nu + 1))/nv) }); kit.add(lining, M.web, solid); kit.add(wall, M.pack, solid);
  const nrm = (u, v) => { const p = v3(at(u, v)), a = v3(at(Math.min(1, u + .01), v)).sub(v3(at(Math.max(0, u - .01), v))), b = v3(at(u, Math.min(1, v + .01))).sub(v3(at(u, Math.max(0, v - .01)))); return { p, n: a.cross(b).normalize() }; };
  // zip pulls, a woven tab, and the straps that draw the load in
  for (const [u, v] of [[.80, .770], [.225, .435]]) { const q = nrm(u, v); kit.add(place([[box(.0085, .0055, .0040, .0012), M.metal], [tube([[-.001, -.001, .001], [-.0025, -.012, .0022], [-.0018, -.026, .002], [.0018, -.026, .002], [.0025, -.012, .0022], [.001, -.001, .001]], .0011, { sides: 6 }), M.rope], [box(.0062, .018, .0044, .002).move(0, -.034, .002), M.rubber]], q.p.addScaledVector(q.n, .0012), q.n), solid); }
  for (const u of [.075, .925]) { const run = Array.from({ length: 13 }, (_, i) => nrm(u, lerp(.12, .86, i/12))); kit.add(sweep(run.map(q => q.p.addScaledVector(q.n, .0010)), band(.016, .0020, .0008), { out: (t, i) => run[i].n }), M.web, solid); const q = nrm(u, .55); kit.add(place([[plate(rounded(.022, .026, .003, 3), .0045, .0012), M.plastic], [box(.018, .0035, .0065, .0012).move(0, .004, 0), M.plastic], [box(.018, .0035, .0065, .0012).move(0, -.005, 0), M.plastic]], q.p.addScaledVector(q.n, .0032), q.n), solid); }
  // side-release buckle and its keeper, on the far side of the belt
  const far = (mid + Math.round(n*.5) - (front ? 0 : 3)) % n, b = line[far], z = V(b.x, 0, b.z).normalize(); kit.add(place([[box(.026, .034, .0085, .0028).move(-.012, 0, .002), M.plastic], [box(.012, .024, .0065, .002).move(.008, 0, .002), M.plastic], [box(.020, .0050, .0075, .0018).move(.006, .0130, .002), M.plastic], [box(.020, .0050, .0075, .0018).move(.006, -.0130, .002), M.plastic], [box(.011, .034, .0080, .0025).move(.021, 0, .002), M.plastic], [face(.014, .009, .002, .0008, .0003).move(-.013, 0, .0065), M.label]], b, z), { ride: R[far], anchor: b, soft: true }); const k = (far + 5) % n, kb = line[k]; kit.add(place([[box(.009, .036, .0068, .002), M.rubber]], kb, V(kb.x, 0, kb.z)), { ride: R[k], anchor: kb, soft: true });
}
function pocketChain(kit, S, rideAt, hem) { // from a belt loop to the back pocket, down the right thigh
  const ends = [[-28*DEG, hem + .030], [-128*DEG, hem + .035]], n = 46, line = [], at = (a, y) => S.cast([-.095, y, 0], [Math.sin(a), 0, Math.cos(a)]), low = hem - .150, k = 2.1, dip = t => (Math.cosh(k) - Math.cosh(k*(2*t - 1)))/(Math.cosh(k) - 1);
  for (let i = 0; i <= 90; i++) { const t = i/90, y = lerp(ends[0][1], ends[1][1], t) - (ends[0][1] - low)*dip(t), h = at(lerp(ends[0][0], ends[1][0], t), y); line.push(h.p.addScaledVector(V(h.p.x + .095, 0, h.p.z).normalize(), .0052)); }
  for (let q = 0; q < 6; q++) for (let i = 1; i < 90; i++) line[i].lerp(line[i-1].clone().add(line[i+1]).multiplyScalar(.5), .5);
  const S0 = [0]; for (let i = 1; i < line.length; i++) S0.push(S0[i-1] + line[i].distanceTo(line[i-1])); const total = S0.at(-1), get = s => { let i = 1; while (i < 90 && S0[i] < s) i++; return line[i-1].clone().lerp(line[i], (s - S0[i-1])/(S0[i] - S0[i-1])); }, A = line[0], B = line[90], chord = B.clone().sub(A), own = p => { const t = clamp(V(...p).sub(A).dot(chord)/chord.lengthSq()); return A.clone().addScaledVector(chord, t); };
  const N = Math.round(total/.0078), oval = Array.from({ length: 12 }, (_, i) => { const a = i/12*Math.PI*2; return [.0030*Math.cos(a), (.0030*Math.abs(Math.sin(a)) + (Math.abs(Math.sin(a)) > .3 ? .0027 : 0))*Math.sign(Math.sin(a)), 0]; });
  for (let i = 0; i < N; i++) { const s = (i + .5)/N*total, p = get(s), t = get(Math.min(total, s + .004)).sub(get(Math.max(0, s - .004))).normalize(), o = V(p.x + .095, 0, p.z).normalize(), y = t, z = o.addScaledVector(y, -o.dot(y)).normalize(), x = V(0, 0, 0).crossVectors(y, z), c = i % 2 ? .82 : -.72, m = new Matrix4().makeBasis(x.clone().multiplyScalar(Math.cos(c)).addScaledVector(z, Math.sin(c)), y, z.clone().multiplyScalar(Math.cos(c)).addScaledVector(x, -Math.sin(c))).setPosition(p); const link = sweep(oval, ring(.00115, 6), { closed: true, out: [0, 0, 1] }); link.l = null; kit.add(link.lay(m), M.metal, { ride: rideAt(p), hang: [HANG.chain, own], ao: 214 }); }
  for (const [p, q] of [[A, line[2]], [B, line[88]]]) kit.add([[lathe([[.0036, -.010], [.0050, -.008], [.0050, .004], [.0036, .007], [0, .007]], 16).aim(p.clone().sub(q), p), M.metal], [sweep(ring(.0072, 20).map(([a, b]) => [a, b, 0]), ring(.0013, 7), { closed: true, out: [0, 0, 1] }).aim([1, 0, 0], [p.x, p.y + .012, p.z]), M.metal]], { ride: rideAt(p) });
}

// ---------------------------------------------------------------- on the backpack
function shovelAndProbe(kit, o) { // blade over the outer pocket, shaft up past the lid
  const wide = y => .098 + .012*smooth(-.10, .10, y), blade = (d, e) => (u, v) => { const y = lerp(-.128, .118, v), a = 2*u - 1, cut = .020*Math.max(0, (Math.abs(a) - .78)/.22)**2, x = a*wide(y)*(1 - .10*smooth(.86, 1, v)), dish = .0130*(a*a) + .010*smooth(.65, 1, v)*(1 - a*a), rib = .0042*Math.exp(-(((Math.abs(a) - .42)/.10)**2))*smooth(-1, -.6, 2*v - 1)*smooth(1, .7, 2*v - 1), tip = -.012*(1 - a*a)*smooth(.14, 0, v); return [x, y + (v < .5 ? cut : -cut) + tip*1.3, -(d - dish + rib) + e]; }, hole = (i, j) => (j === 12 || j === 13) && (i === 4 || i === 5 || i === 18 || i === 19), s = slab(24, 18, blade(0, 0), blade(0, .0022), { hole }), at = V(0, 1.232, -.3280); for (const f of [s.skin, s.lining, s.wall]) f.mark(); for (const f of [s.skin, s.lining, s.wall]) kit.add(f.move(at.x, at.y, at.z), M.blade, o);
  const z = at.z - .0085; kit.add([[lathe([[.0165, -.052], [.0180, -.046], [.0180, .010], [.0165, .016], [.0140, .017]], 24).scale(1, 1, .82).move(0, 1.300, z), M.blade], [lathe([[.0128, 0], [.0128, .165], [.0118, .166], [0, .166]], 20).scale(1, 1, .82).move(0, 1.290, z), M.painted], [lathe([[.0146, 0], [.0150, .003], [.0150, .021], [.0142, .024], [.0128, .024]], 20).scale(1, 1, .82).move(0, 1.432, z), M.plastic], [lathe([[.0104, 0], [.0104, .100], [0, .100]], 18).scale(1, 1, .82).move(0, 1.440, z), M.metal], [ball(.0036, 12, 6).move(0, 1.446, z - .0115), M.metal], [ball(.0042, 12, 6).move(0, 1.326, z - .0150), M.metal]], o);
  const g = 1.5385; kit.add([[tube([[-.007, g - .004, z], [-.030, g + .012, z], [-.0485, g + .034, z], [-.0490, g + .046, z], [-.041, g + .0535, z], [0, g + .0555, z], [.041, g + .0535, z], [.0490, g + .046, z], [.0485, g + .034, z], [.030, g + .012, z], [.007, g - .004, z]], t => .0070 + .0026*smooth(.30, .42, t)*smooth(.70, .58, t), { sides: 12, per: 4 }), M.dyed], [lathe([[.0128, -.020], [.0140, -.017], [.0140, .004], [.0115, .012], [0, .014]], 18).scale(1, 1, .85).move(0, g - .002, z), M.dyed]], o); for (let i = 0; i < 7; i++) kit.add(sweep(ring(.0098, 14).map(([a, b]) => [(i - 3)*.0082, g + .0553 + a, z + b]), ring(.0011, 5), { closed: true, out: [1, 0, 0] }), M.rubber, o);
  // two straps over the blade, with their buckles
  for (const [y, w] of [[1.312, .126], [1.146, .122]]) { const L = [[-w, .062], [-w*.985, .012], [-w*.86, -.012], [-w*.5, -.0245], [0, -.0275], [w*.5, -.0245], [w*.86, -.012], [w*.985, .012], [w, .062]].map(([x, q]) => [x, y, -.302 + q - .016*smooth(.06, -.01, q)]); kit.add(sweep(L, band(.019, .0022, .0009), { steps: 40, out: (t, i, p) => [p.x*.9, 0, p.z + .235] }), M.web, o); kit.add(place([[box(.024, .026, .0085, .0025).move(-.009, 0, .001), M.plastic], [box(.011, .026, .0078, .0022).move(.014, 0, .001), M.plastic], [box(.010, .017, .0060, .002).move(.004, 0, .001), M.plastic]], [w*.70, y, -.302 - .0375], [.42, 0, -1]), o); }
  // the probe: six sections, folded, their cable round the ends
  const px = .1475, pz = -.180; for (let i = 0; i < 6; i++) { const a = i/6*Math.PI*2, x = px + .0108*Math.cos(a), q = pz + .0108*Math.sin(a), y0 = 1.098 + .004*(i % 2); kit.add([[lathe([[0, 0], [.0044, 0], [.0050, .002], [.0050, .405], [.0044, .407], [0, .407]], 12).move(x, y0, q), i ? M.painted : M.metal], [lathe([[.0053, .02], [.0056, .022], [.0056, .040], [.0053, .042]], 12).move(x, y0, q), i ? M.metal : M.dyed]], o); const b = (i + 1)/6*Math.PI*2, e = i % 2 ? y0 : y0 + .407, s = i % 2 ? -1 : 1; kit.add(tube([[x, e - s*.004, q], [x, e + s*.008, q], [px + .0108*Math.cos((a + b)/2), e + s*.015, pz + .0108*Math.sin((a + b)/2)], [px + .0108*Math.cos(b), e + s*.008, pz + .0108*Math.sin(b)], [px + .0108*Math.cos(b), e - s*.004, pz + .0108*Math.sin(b)]], .0013, { sides: 6 }), M.metal, o); }
  for (const y of [1.180, 1.400]) { kit.add(sweep(ring(.0190, 22).map(([a, b]) => [px + a, y, pz + b]), band(.022, .0022, .0009), { closed: true, out: (t, i, p) => [p.x - px, 0, p.z - pz] }), M.web, o); kit.add(box(.020, .020, .010, .002).move(px - .020, y, pz), M.web, o); }
}
function axeAndRope(kit, o) {
  // Forty metres of rope in a mountaineer's coil, wound off at the top.
  const r = rand(31), c = V(-.020, 1.270, -.312), loops = 13, P = []; for (let k = 0; k < loops; k++) { const w = .070 + .012*r(), h = .124 + .014*r(), dz = ((k % 5) - 2)*.0088 + (r() - .5)*.004, dx = (r() - .5)*.010, dy = (r() - .5)*.012; for (let i = 0; i < 16; i++) { const a = -Math.PI/2 + i/16*Math.PI*2, pinch = 1 - .42*smooth(.55, 1, Math.sin(a)); P.push([c.x + dx + w*Math.cos(a)*pinch*(1 + .06*Math.sin(3*a + k)), c.y + dy + h*Math.sin(a), c.z + dz*(1 - .35*smooth(.6, 1, Math.sin(a))) - .012*Math.cos(2*a)*.5]); } }
  kit.add(tube(P, .0046, { sides: 8, per: 3 }), M.rope, { ...o, ao: p => 205 + 25*smooth(-.29, -.33, p[2]) }); const W = []; for (let i = 0; i <= 78; i++) { const t = i/78, a = t*Math.PI*2*6; W.push([c.x + .0310*Math.cos(a), 1.352 + .0520*t, c.z + .0245*Math.sin(a)]); } kit.add(tube(W, .0046, { sides: 8, per: 2 }), M.rope, o); kit.add(tube([[c.x + .030, 1.404, c.z], [c.x + .012, 1.432, c.z - .010], [c.x - .018, 1.446, c.z - .006], [c.x - .034, 1.424, c.z - .004], [c.x - .030, 1.385, c.z - .024], [c.x - .036, 1.330, c.z - .038], [c.x - .046, 1.285, c.z - .040]], .0046, { sides: 8, per: 7 }), M.rope, o); kit.add(tube([[c.x - .046, 1.287, c.z - .040], [c.x - .047, 1.272, c.z - .040]], .0052, { sides: 10 }), M.rubber, o);
  for (const [y, w] of [[1.196, .108]]) kit.add(sweep([[-.128, y, -.235], [-.124, y, -.300], [-.090, y, -.352], [-.020, y, -.364], [.050, y, -.352], [.098, y, -.312], [.126, y, -.235]], band(.019, .0022, .0009), { steps: 36, out: (t, i, p) => [p.x, 0, p.z + .24] }), M.web, o);
  // A mountain axe on the rider's right: head low, spike up.
  const x = .112, z = -.306, top = 1.590, foot = 1.105, shaft = (y0, y1, m, k = 1) => kit.add(sweep([[x, y0, z], [x, y1, z]], ring(.0088*k, 18, .0125*k).map(([a, b]) => [a, b]), { out: [1, 0, 0] }), m, o); shaft(foot, top - .055, M.painted); shaft(foot + .235, foot + .345, M.rubber, 1.08); for (let i = 0; i < 9; i++) shaft(foot + .243 + i*.0115, foot + .2475 + i*.0115, M.rubber, 1.16);
  kit.add(plate([[-.0085, 0], [.0085, 0], [.0085, .018], [.0050, .030], [0, .064], [-.0050, .030], [-.0085, .018]], .0075, .0014).turn(0, Math.PI/2).move(x, top - .064, z), M.metal, o); kit.add(sweep(ring(.0042, 14).map(([a, b]) => [0, a, b]), ring(.0016, 7), { closed: true, out: [1, 0, 0] }).move(x, top - .050, z), M.metal, o);
  const pick = []; for (let i = 0; i <= 20; i++) { const t = i/20; pick.push([-.014 - .148*t, -.0125 - .036*t*t + .0085*t]); } for (let i = 0; i <= 26; i++) { const t = 1 - i/26, tooth = t > .42 ? (i % 2 ? .0028 : 0) : 0; pick.push([-.014 - .146*t, -.0125 - .036*t*t + .0085*t - .0205*(1 - t)**.7 - .0035 - tooth*.8]); } // drooped, with teeth towards the shaft
  const head = plate(pick.map(([a, b]) => [a, b + .020]), .0042, .0009), adze = slab(12, 10, (u, v) => { const t = v, w = lerp(.0090, .0290, t), a = 2*u - 1; return [.012 + .070*t, .0020 - .016*t*t + .0075*a*a*t + .0016, a*w]; }, (u, v) => { const t = v, w = lerp(.0090, .0290, t), a = 2*u - 1; return [.012 + .070*t, .0020 - .016*t*t + .0075*a*a*t - .0016*(1 - .8*t), a*w]; });
  const mount = f => { f.mark(); return f.turn(Math.PI, 0, 0).turn(0, Math.PI/2, 0).move(x, foot - .006, z); }; for (const f of [head, adze.skin.join(adze.lining, adze.wall)]) kit.add(mount(f), M.metal, o); kit.add(mount(box(.036, .030, .0200, .0055, 3).move(0, -.004, 0)), M.metal, o); kit.add([[lathe([[.0048, 0], [.0048, .0225], [0, .0225]], 14).aim([1, 0, 0], [x - .01125, foot - .002, z]), M.dark]], o);
  for (const y of [1.180, 1.505]) { if (y > 1.45) { kit.add(sweep([[x - .012, 1.468, -.262], [x - .006, 1.500, -.286], [x + .012, 1.506, z + .004], [x + .008, 1.506, z - .015], [x - .010, 1.505, z - .010], [x - .016, 1.480, -.272]], band(.014, .0020, .0008), { steps: 26, out: (t, i, p) => [p.x - x, 0, p.z - z] }), M.web, o); continue; } kit.add(sweep(ring(.0155, 20, .0125).map(([a, b]) => [x + b, y, z + a]), band(.016, .0020, .0008), { closed: true, out: (t, i, p) => [p.x - x, 0, p.z - z] }), M.web, o); kit.add(box(.016, .014, .024, .002).move(x, y, z + .022), M.web, o); }
}

// ---------------------------------------------------------------- dress the rider
const TORSO = (p, L, arms) => i => { let a = 0; for (let c = 0; c < 4; c++) a += arms[p.wi[i*4+c]]*p.ww[i*4+c]; return a < 110; };
// The jacket is asked twice: which points are pressed flat before its folds are
// settled, and, once they are, where everything goes.
export class Extras {
  constructor(K, w, arms) { this.K = K; this.w = w; this.arms = arms; this.on = w.clip || w.hip || w.carry || w.cam || w.audio || w.head === 0 && w.helm || w.head === 1 && w.hat; }
  jacket(P) { const p = this.K.jacket; return new Shell(P, p.quads0, TORSO(p, null, this.arms)); }
  get chestCam() { return this.w.cam === 2 || this.w.cam === 1 && this.w.head === 2; }
  belt(S) { const b = beltLine(S, a => 1.000 - .012*Math.cos(a)); if (this.w.clip === 3) b.r = b.r.map(r => r + .0055); return b; }
  spots() { const w = this.w, o = {}; if (w.clip === 2) { o.radio = [.098, 1.268]; o.mic = [.112, 1.402]; } if (this.chestCam) o.cam = [-.098, 1.300]; if (w.clip === 1) o.pass = [.150, 1.030]; return o; }
  hit(S, [x, y]) { return S.cast([x, y, .0], [0, 0, 1]) || S.cast([x*.8, y, 0], [x*.3, 0, 1]); }
  press(P) { // jacket points under a load
    const w = this.w; if (!w.hip && !w.clip && !w.cam) return []; const S = this.jacket(P), on = new Set(); if (w.hip === 1) for (const h of this.belt(S).hits) for (const i of h.v) on.add(i); for (const [k, q] of Object.entries(this.spots())) if (k !== 'pass') for (const [a, b] of [[0, 0], [.02, .03], [-.02, .03], [.02, -.03], [-.02, -.03]]) { const h = this.hit(S, [q[0] + a, q[1] + b]); if (h) for (const i of h.v) on.add(i); } return on;
  }
  build({ jp, jd, pp, hem, bag }) {
    const { K, w } = this, fixed = new Kit(), worn = new Kit(), head = { ride: bone('head') }, out = []; if (!this.on) return out;
    if (w.head === 0 && w.helm || w.cam === 1 && w.head !== 2 || w.head === 1 && w.hat) {
      const hat = w.head === 0 ? K.helmet : K.beanie, S = new Shell(hat.shape('base'), hat.quads, i => i < (hat.core ?? 1e9)); /* not the brim */ if (w.head === 0 && w.helm === 1) visor(fixed, S, head.ride); if (w.head === 0 && w.helm === 2) chinBar(fixed, head.ride); if (w.head === 1 && w.hat === 1) pompom(fixed, S, head.ride); if (w.head === 1 && w.hat === 2) earflaps(fixed, null, head.ride);
      if (w.cam === 1) { const h = S.cast(HEAD, w.head === 0 ? dir(0, 57*DEG) : dir(0, 33*DEG)); if (w.head === 1) headStrap(fixed, S, head.ride); if (w.head === 0) fixed.add(place(actionCam(-.12), h.p.addScaledVector(h.n, -.0012), [0, h.n.y > .97 ? 0 : -h.n.z*.9, 1], h.n), head); else fixed.add(place(actionCam().map(([f, m]) => [f.move(0, -.012, 0), m]), h.p.addScaledVector(h.n, .010).add(V(0, -.004, 0)), [0, -.05, 1]), head); }
    }
    if (w.audio) {
      const set = headphones(); if (w.head === 1) fixed.add(place(set, [0, 1.6985, .000], [0, w.hat === 1 ? -.36 : .06, 1], [0, 1, w.hat === 1 ? .36 : -.05]), head); // round the neck, with a helmet or a hood on
      else { for (const [f] of set) f.l ||= f.p.slice(); for (const [f] of set) f.each((x, y, z) => [x*(y > 0 ? 1 - .12*smooth(0, .08, y) : 1), y*.86, z]); fixed.add(place(set, [0, 1.497, .034], [0, 1, .52], [0, .42, -1]), { ride: { D: still, wi: [BI.spine2, BI.neck ?? BI.head, 0, 0], ww: [215, 40, 0, 0] } }); }
    }
    if (w.clip || w.hip || this.chestCam) {
      const p = K.jacket, S = this.jacket(jp), at = this.spots(), ride = h => rideOf(h, p, jd), lift = w.pack ? .0135 : 0, spot = q => { const h = this.hit(S, q), near = [[0, 0], [.018, .022], [-.018, .022], [.018, -.022], [-.018, -.022]].map(([a, b]) => this.hit(S, [q[0] + a, q[1] + b])).filter(Boolean), n = near.reduce((s, x) => s.add(x.n), V(0, 0, 0)).normalize(); n.y *= .5; n.normalize(); const top = Math.max(...near.map(x => x.p.clone().sub(h.p).dot(n))); return { p: h.p.clone().addScaledVector(n, Math.max(0, top) + lift + .002), n, ride: blend(near.map(x => [ride(x), 1/near.length])) }; };
      if (at.radio) { const a = spot(at.radio), b = spot(at.mic); worn.add(place(radio(), a.p, a.n), { ride: a.ride, anchor: a.p, soft: true }); worn.add(place(handset(), b.p, b.n), { ride: b.ride, anchor: b.p, soft: true });
        const A = v3(a.p).clone().add(V(-.018, .052, 0)).addScaledVector(a.n, .016), B = v3(b.p).clone().add(V(.006, -.040, 0)).addScaledVector(b.n, .011), mid = A.clone().lerp(B, .5).add(V(-.026, -.012, .020)), path = [A.clone().add(V(0, -.004, 0)), A.clone().add(V(-.002, .010, .003)), mid, B.clone().add(V(0, -.010, .004)), B], n = 300, turns = 21, line = []; const C = i => { const t = i/n*(path.length - 1), k = Math.min(path.length - 2, Math.floor(t)), f = t - k, P0 = path[Math.max(0, k-1)], P1 = path[k], P2 = path[k+1], P3 = path[Math.min(path.length - 1, k+2)]; return P1.clone().multiplyScalar(2).addScaledVector(P2.clone().sub(P0), f).addScaledVector(P0.clone().multiplyScalar(2).addScaledVector(P1, -5).addScaledVector(P2, 4).sub(P3), f*f).addScaledVector(P1.clone().multiplyScalar(3).sub(P0).addScaledVector(P2, -3).add(P3), f*f*f).multiplyScalar(.5); }; for (let i = 0; i <= n; i++) { const p0 = C(i), T = C(Math.min(n, i + 1)).sub(C(Math.max(0, i - 1))).normalize(), U = V(0, 0, 1).addScaledVector(T, -T.z).normalize(), W = V(0, 0, 0).crossVectors(T, U), q = .0043*smooth(0, .07, i/n)*smooth(1, .93, i/n), ang = i/n*turns*2*Math.PI; line.push(p0.addScaledVector(U, q*Math.cos(ang)).addScaledVector(W, q*Math.sin(ang))); }
        const mix = Array.from({ length: 9 }, (_, i) => blend([[a.ride, 1 - i/8], [b.ride, i/8]])); worn.add(sweep(line, ring(.00135, 6), {}), M.rubber, { ride: i => mix[Math.round(i/n*8)], soft: true }); }
      if (at.cam) { const a = spot(at.cam); worn.add(place([[plate(rounded(.050, .058, .010, 5), .006, .0018), M.plastic], [box(.036, .012, .012, .003).move(0, -.018, .007), M.plastic]], a.p, a.n), { ride: a.ride, anchor: a.p, soft: true }); worn.add(place(actionCam().map(([f, m]) => [f.move(0, -.020, .0290), m]), a.p, [a.n.x*.5, 0, 1]), { ride: a.ride, anchor: a.p, soft: true }); }
      if (at.pass) { const h = S.cast([.02, at.pass[1], 0], [.72, 0, .72]), n = V(h.n.x, 0, h.n.z).normalize(), o = h.p.clone().addScaledVector(n, .0075); let far = 0; for (const [a, b] of [[-.03, -.06], [.03, -.06], [0, -.1], [-.03, -.13], [.03, -.13]]) { const t = V(n.z, 0, -n.x), q = S.cast([.02 + t.x*a, o.y + b, t.z*a], [.72, 0, .72]); if (q) far = Math.max(far, q.p.sub(o).dot(n)); } o.addScaledVector(n, Math.max(0, far + .004)); const r = ride(h); worn.add(place(liftPass(), o, n), { ride: r, soft: true, hang: [HANG.pass, o] }); worn.add(place([[tube([[0, 0, -.012], [.004, .003, -.002], [0, .001, .002], [-.004, .003, -.002], [0, 0, -.012]], .0011, { sides: 6 }), M.rubber]], o, n), { ride: r, anchor: o, soft: true }); this.passAt = o; }
      if (w.hip === 1) { const b = this.belt(S); hipPack(worn, b, even(b.hits.map(ride), 5, true), !!w.pack); }
      if (w.hip === 2) { const q = K.pants, T = new Shell(pp, q.quads0, i => pp[i*3] < .004), D = ['half', 'crouch'].map(k => q.shape(k)), zero = new Float32Array(q.n0*3), rides = new Map(); pocketChain(worn, T, c => { const h = T.cast([-.095, c.y, 0], [c.x + .095, 0, c.z]); const r = rideOf(h, q, [...D, zero]); return rides.set(c, r), r; }, hem); }
    }
    if (w.carry && w.pack === 1 && bag) { const rest = K.bag.shape('base'), shift = [0, 1, 2].map(i => bag.P[i] - rest[i]), s = fixed.n, o = { ride: { D: still, wi: [...K.bag.wi.subarray(0, 4)], ww: [...K.bag.ww.subarray(0, 4)] }, pack: true }; (w.carry === 1 ? shovelAndProbe : axeAndRope)(fixed, o); for (let i = s; i < fixed.n; i++) for (let c = 0; c < 3; c++) fixed.P[i*3+c] += shift[c]; }
    if (worn.n) { const piece = worn.piece(); out.push({ piece, P: piece.shape('base'), D: worn.D.map(d => new Float32Array(d)), poses: ['half', 'crouch', 'arms'] }); }
    if (fixed.n) out.push({ piece: fixed.piece() }); return out;
  }
}

// ---------------------------------------------------------------- what hangs, swings
// One pendulum each, in the frame of the bone it hangs from. The body stops it
// on one side; wind and the rider's own way push it about.
const ROPES = [{ bone: 'spine1', at: [.15, 1.03, .13], len: .088, k: 14, c: 3.2, x: [-1.2, 1.2], z: [-1.5, .04], air: 2.6, out: [.71, .71] }, { bone: 'head', at: [.104, 1.59, .016], len: .062, k: 30, c: 6, x: [-.9, .9], z: [-1.0, .10], air: 1.7, out: [1, 0] }, { bone: 'head', at: [-.104, 1.59, .016], len: .062, k: 30, c: 6, x: [-.9, .9], z: [-1.0, .10], air: 1.7, out: [-1, 0] }, { bone: 'thighR', at: [-.17, .82, 0], len: .10, k: 10, c: 2.6, x: [-.30, .30], z: [-1.1, .02], air: .5, out: [-1, 0] }];
export class Swing {
  turn = Array.from({ length: HANGS }, () => new Matrix3()); s = ROPES.map(() => ({ x: 0, vx: 0, z: 0, vz: 0, last: new Vector3(), vel: new Vector3(), age: 0 }));
  reset() { for (const s of this.s) { s.x = s.vx = s.z = s.vz = s.age = 0; } for (const m of this.turn) m.identity(); }
  step(dt, rig, air) {
    if (!(dt > 0 && dt <= .1)) return this.reset(); const p = this.p ||= new Vector3(), v = this.v ||= new Vector3(), f = this.f ||= new Vector3(), w = this.w ||= new Vector3(), m = this.m ||= new Matrix3(), e = this.e ||= new Euler(), q = this.q ||= new Matrix4();
    ROPES.forEach((r, i) => {
      const s = this.s[i], B = rig.M[BI[r.bone] ?? BI.spine2]; p.fromArray(r.at).applyMatrix4(B); if (s.age && p.distanceToSquared(s.last) > Math.max(6, (65*dt)**2)) { s.x = s.vx = s.z = s.vz = s.age = 0; } v.subVectors(p, s.last).multiplyScalar(1/dt); if (s.age > 1) f.subVectors(s.vel, v).multiplyScalar(1/dt).clampLength(0, 60); else f.setScalar(0); s.last.copy(p); s.vel.copy(v); if (!s.age++) return;
      m.setFromMatrix4(B).transpose(); f.y -= 9.81; f.applyMatrix3(m); w.fromArray(air).sub(v).applyMatrix3(m).clampLength(0, 30); const a = .010*w.length()*r.air; f.addScaledVector(w, a); const ox = r.out[0], oz = r.out[1], away = f.x*ox + f.z*oz, along = f.x*oz - f.z*ox, g = Math.max(1.5, -f.y), n = Math.ceil(120*dt), h = dt/n;
      for (let j = 0; j < n; j++) { s.vz += h*((-away*Math.cos(s.z) - g*Math.sin(s.z))/r.len - r.k*s.z - r.c*s.vz); const z = clamp(s.z + h*s.vz, ...r.z); if (z === s.z + h*s.vz) s.z = z; else { s.z = z; s.vz *= -.25; } s.vx += h*((along*Math.cos(s.x) - g*Math.sin(s.x))/r.len - r.k*s.x - r.c*s.vx); const x = clamp(s.x + h*s.vx, ...r.x); if (x !== s.x + h*s.vx) s.vx = 0; s.x = x; }
      // z lifts it away from the body, x swings it along the body
      const yaw = Math.atan2(ox, oz); q.makeRotationY(yaw).multiply(this.r2 ? this.r2.makeRotationFromEuler(e.set(s.z, 0, s.x, 'XYZ')) : (this.r2 = new Matrix4()).makeRotationFromEuler(e.set(s.z, 0, s.x, 'XYZ'))).multiply((this.r3 ||= new Matrix4()).makeRotationY(-yaw)); this.turn[i].setFromMatrix4(q);
    });
  }
}
