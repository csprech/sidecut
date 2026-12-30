import { Vector3, Matrix3, Matrix4, Euler, BoxGeometry, TubeGeometry, CatmullRomCurve3, CapsuleGeometry } from 'three';
import { clamp, lerp, smooth } from '../util.js';
import { BI } from '../skeleton.js';
import { Shell } from './extras.js';
import { box, sweep, band } from './forms.js';

// Both sliders are fixed to the pack. The cord and rubber grip swing as one about
// the eye of each slider. Store distances from that eye in the unused cloth UVs.
const sliders = [[-.036, 1.428, -.274, .058], [.042, 1.284, -.294, .045]];
export function packHardware(bag) {
  const pos = [], pivot = [], mat = [], quads = [];
  // Webbing that is pulled tight over the bag: two compression straps round each side, and one down over the lid on both sides of the outer pocket. Rays from the
  // middle of the load find the cloth, so they lie on it. Everything here is as stiff as the bag, and the shader swings only what is made of cord or rubber.
  const skin = new Shell(bag.shape('base'), bag.quads), fix = (form, kind) => {
    const start = mat.length;
    for (let i = 0; i < form.n; i++) { pos.push(form.p[i*3], form.p[i*3+1], form.p[i*3+2]); pivot.push(0, 0, 0, 0); mat.push(kind); }
    for (const f of form.f) quads.push(start + f[0], start + f[1], start + f[2], start + (f[3] ?? f[2]));
  };
  const lay = (from, dirs, w, lift) => { const hits = dirs.map(d => skin.cast(from, d)).filter(Boolean); if (hits.length < 3) return null; const line = hits.map(h => h.p.clone().addScaledVector(h.n, lift)); fix(sweep(line, band(w, .0022), { out: (t, i) => hits[i].n, smooth: false }), 41); return hits; };
  const plate_ = (h, along, w, l, t, kind, lift) => { const f = box(w, l, t, Math.min(.0016, t*.45), 1), z = h.n.clone().normalize(), y = along.clone().addScaledVector(z, -along.dot(z)).normalize(), x = new Vector3().crossVectors(y, z); fix(f.lay(new Matrix4().makeBasis(x, y, z).setPosition(h.p.clone().addScaledVector(z, lift))), kind); };
  for (const s of [-1, 1]) {
    for (const y of [1.338, 1.172]) { // from the webbing beside the outer pocket round to the back panel, through a ladder lock, with the loose end hanging down
      const hits = lay([0, y, -.205], Array.from({ length: 9 }, (_, i) => { const a = (.56 + .082*i)*Math.PI/2; return [s*Math.sin(a), 0, -Math.cos(a)]; }), .017, .0016);
      if (!hits) continue; const at = hits[5], round = hits[6].p.clone().sub(hits[4].p);
      plate_(at, round, .025, .021, .0050, 42, .0034); for (const k of [-.0062, .0062]) plate_({ p: at.p.clone().addScaledVector(round.clone().normalize(), k), n: at.n }, round, .0205, .0030, .0040, 43, .0056);
      const tail = [0, .012, .026, .041, .056].map(d => skin.cast([0, y - d, -.205], [at.p.x, 0, at.p.z + .205])).filter(Boolean); if (tail.length > 2) fix(sweep(tail.map((h, i) => h.p.clone().addScaledVector(h.n, .0042 + .0016*i)), band(.0125, .0018), { out: (t, i) => tail[i].n, smooth: false }), 41);
    }
    const over = lay([s*.102, 1.40, -.20], Array.from({ length: 9 }, (_, i) => { const a = 1.32 - .245*i; return [0, Math.sin(a), -Math.cos(a)]; }), .015, .0016);
    if (over) { const h = over[5], down = over[6].p.clone().sub(over[4].p); // a side-release buckle: a body, and the two spring arms of the part that clicks into it
      plate_(h, down, .024, .021, .0062, 42, .0040); const d = down.clone().normalize(), side = new Vector3().crossVectors(d, h.n).normalize(); plate_({ p: h.p.clone().addScaledVector(d, .016), n: h.n }, down, .0165, .013, .0048, 42, .0036);
      for (const k of [-1, 1]) plate_({ p: h.p.clone().addScaledVector(side, k*.0118).addScaledVector(d, .001), n: h.n }, down, .0030, .010, .0050, 43, .0042); }
  }
  for (const [index, [x, y, z, length]] of sliders.entries()) {
    const add = (g, kind) => {
      const a = g.attributes.position, start = mat.length;
      for (let i = 0; i < a.count; i++) {
        const u = a.getX(i), v = a.getY(i), w = a.getZ(i);
        pos.push(x + u, y + v, z - .008 + w);
        pivot.push(u, v, w, index);
        mat.push(kind);
      }
      const I = g.index.array;
      for (let i = 0; i < I.length; i += 3) quads.push(start + I[i], start + I[i+1], start + I[i+2], start + I[i+2]);
      g.dispose();
    };
    add(new BoxGeometry(.015, .009, .012).translate(0, 0, .004), 43);
    const loop = [[-.002, 0], [-.004, -.012], [-.003, -length + .008], [0, -length], [.003, -length + .008], [.004, -.012], [.002, 0]];
    add(new TubeGeometry(new CatmullRomCurve3(loop.map(([u,v]) => new Vector3(u,v,0))), 16, .00145, 6), 44);
    add(new CapsuleGeometry(.0055, .011, 3, 8).scale(1, 1, .68).translate(0, .007 - length, 0), 45);
  }
  const n = mat.length, wi = new Uint8Array(n*4), ww = new Uint8Array(n*4), base = new Float32Array(pos);
  for (let i = 0; i < n*4; i++) { wi[i] = bag.wi[i%4]; ww[i] = bag.ww[i%4]; }
  return { n, n0: n, wi, ww, keys: {}, shape: () => base, pivot, mat, ao: new Uint8Array(n).fill(218), quads: new Uint16Array(quads) };
}

// The jacket owns the shoulder pads and chest buckle. At the back the webbing
// ends inside the bag, and takes its bone weights, size offset and inertia.
export function anchorStraps(part, bag) {
  const P = part.shape('base'), grip = part.grip = new Uint8Array(part.n);
  for (let i = 0; i < part.n; i++) {
    grip[i] = Math.round(255 * smooth(-.01, P[3*i+1] > 1.3 ? -.11 : -.083, P[3*i+2]));
    const t = grip[i] / 255;
    if (!t) continue;
    const weights = new Map();
    for (let j = 0; j < 4; j++) {
      const b = part.wi[4*i+j];
      weights.set(b, (weights.get(b) || 0) + part.ww[4*i+j] * (1-t));
    }
    for (let j = 0; j < 4; j++) weights.set(bag.wi[j], (weights.get(bag.wi[j]) || 0) + bag.ww[j] * t);
    const top = [...weights].sort((a,b) => b[1] - a[1]).slice(0,4);
    let sum = 0;
    for (let j = 1; j < 4; j++) {
      part.wi[4*i+j] = top[j]?.[0] ?? 0;
      sum += part.ww[4*i+j] = Math.round(top[j]?.[1] ?? 0);
    }
    part.wi[4*i] = top[0][0]; part.ww[4*i] = 255 - sum;
  }
}

export function fitPack(parts, bag, straps) {
  const rest = parts.bag.shape('base'), base = parts.straps.shape('base'), shift = [0,1,2].map(i => bag.P[i] - rest[i]);
  for (let i = 0; i < parts.straps.n; i++) {
    const t = parts.straps.grip[i] / 255, j = i*3;
    if (!t) continue;
    const pad = base[j+1] > 1.3;
    for (let c = 0; c < 3; c++) {
      const inset = c === 0 ? -Math.sign(base[j]) * (pad ? .019 : .026) : c === 2 ? (pad ? -.039 : -.066) : 0;
      straps.P[j+c] = lerp(straps.P[j+c], base[j+c] + shift[c] + inset, t);
      for (const d of straps.D) d[j+c] *= 1-t;
    }
  }
  const P = parts.pulls.shape('base').slice();
  for (let i = 0; i < P.length; i++) P[i] += shift[i%3];
  return { P };
}

class Spring {
  x = 0; v = 0;
  step(h, force, stiffness, damping, lo, hi) {
    this.v += h * (force - stiffness*this.x - damping*this.v);
    const p = this.x + h*this.v;
    this.x = clamp(p, lo, hi);
    if (this.x !== p) this.v = 0;
    return this.x;
  }
}

const torque = (x, f, g) => f * Math.cos(x) - g * Math.sin(x);

export class PackMotion {
  offset = new Vector3();
  pulls = sliders.map(() => new Matrix3());
  springs = Array.from({length: 7}, () => new Spring());
  point = new Vector3(); last = new Vector3(); speed = new Vector3(); velocity = new Vector3();
  force = new Vector3(); wind = new Vector3(); axes = new Matrix3(); rotation = new Matrix4(); angles = new Euler();
  age = 0;
  reset() {
    this.age = 0;
    this.offset.setScalar(0);
    for (const s of this.springs) s.x = s.v = 0;
    for (const m of this.pulls) m.identity();
  }
  step(dt, rig, air) {
    if (!(dt > 0 && dt <= .1)) return this.reset();
    // Follow the centre of the load, so a spin also pulls it away from the back.
    const { point, last, speed, velocity, force, wind, axes, springs: s } = this;
    const chest = rig.M[BI.spine2];
    point.set(0, 1.29, -.21).applyMatrix4(chest);
    if (this.age && point.distanceToSquared(last) > Math.max(6, (65*dt)**2)) this.reset();
    speed.subVectors(point, last).multiplyScalar(1/dt);
    last.copy(point);
    if (this.age > 1) force.subVectors(velocity, speed).multiplyScalar(2/(this.dt+dt)).clampLength(0, 65);
    else force.setScalar(0);
    velocity.copy(speed); this.dt = dt;
    if (!this.age++) return;
    axes.setFromMatrix4(chest).transpose();
    force.y -= 9.81;
    force.applyMatrix3(axes);
    wind.fromArray(air).sub(speed).applyMatrix3(axes).clampLength(0, 40);
    // Spring travel is measured in the rider's frame. The back stops inward
    // travel early. Upright, the weight of the bag already tensions the straps.
    const n = Math.ceil(120*dt), h = dt/n, drag = .011*wind.length();
    for (let j = 0; j < n; j++) {
      this.offset.set(
        s[0].step(h, force.x + drag*wind.x, 870, 31, -.023, .023),
        s[1].step(h, force.y + 9.81 + drag*wind.y, 1100, 34, -.022, .028),
        s[2].step(h, force.z + drag*wind.z, 980, 38, -.018, .004));
      // A short pendulum in each plane, with a stop against the pocket face.
      for (let i = 0; i < sliders.length; i++) {
        const a = s[3+2*i], b = s[4+2*i], r = 1/sliders[i][3], g = Math.max(0, -force.y);
        a.step(h, r * torque(a.x, force.x + wind.x*drag*2, g), 50, 7, -1.22, 1.22);
        b.step(h, r * torque(b.x, -force.z - wind.z*drag*2, g), 65, 9, 0, 1.18);
      }
    }
    this.offset.applyMatrix3(axes.transpose());
    for (let i = 0; i < this.pulls.length; i++) {
      this.angles.set(s[4+2*i].x, 0, s[3+2*i].x, 'ZXY');
      this.pulls[i].setFromMatrix4(this.rotation.makeRotationFromEuler(this.angles));
    }
  }
}
