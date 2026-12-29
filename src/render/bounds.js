// The line that says "no further", far outside the field: a rope with signs round a resort, bamboo wands at a mountain without lifts. Beyond it somebody comes and gets you (Terrain OUT).
// Eight kilometres of it would be a lot to draw, so it is put up in lengths of 96 m as the rider comes near, one a frame, and stays where it is after that. It costs nothing on the slopes.
import * as THREE from 'three';
import { Geo, K, SIGN } from './build.js'; import { noise } from '../util.js'; import { LOCATIONS } from '../world.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), CANE = [.42, .33, .17], DARK = [.03, .04, .05]; export const LINE = 236, STEP = 6, LONG = 16; // LINE: metres beyond the field, STEP: from pole to pole, LONG: poles in one length
// where the line runs: round the field, corners cut, not as straight as a ruler
export function lineAt(T) {
  const X = 512 + LINE, Z = 1024 + LINE, C = 120, L = [[X, Z - C], [X, C - Z], [X - C, -Z], [C - X, -Z], [-X, C - Z], [-X, Z - C], [C - X, Z], [X - C, Z]], P = []; let s = 0;
  for (let i = 0; i < 8; i++) { const [ax, az] = L[i], [bx, bz] = L[(i + 1) % 8], n = Math.round(Math.hypot(bx - ax, bz - az) / STEP); for (let k = 0; k < n; k++, s++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, q = Math.hypot(x, z), w = noise(x * .011 + 3, z * .011) * 22; P.push([x - x / q * w, z - z / q * w]); } }
  return P;
}
// a resort has a rope; where only a helicopter or your own feet bring you up there are wands
export const roped = spec => { const L = spec.base.type === 'real' ? LOCATIONS[spec.base.loc] || {} : {}; return !!(spec.lift || spec.lifts) || L.set !== 'big' && L.set !== 'wild' && !L.drops; };
export class Bounds {
  constructor(e, mat, dep) { this.e = e; this.mat = mat; this.dep = dep; this.parts = []; }
  load(T, spec) { for (const p of this.parts) if (p.m) { this.e.scene.remove(p.m); this.e.uncast(p.c); p.m.geometry.dispose(); } this.T = T; this.rope = roped(spec); const P = lineAt(T); this.parts = []; for (let i = 0; i < P.length; i += LONG) { const p = Array.from({ length: LONG + 1 }, (_, k) => P[(i + k) % P.length]); this.parts.push({ p, x: p[LONG / 2][0], z: p[LONG / 2][1], m: null }); } }
  // poles stand on snow, not in water or on a wall, and the rope leaves out what is too steep to walk along
  build(q) {
    const T = this.T, g = new Geo(), H = (x, z) => T.height(x, z); let run = []; const flush = () => { if (run.length > 1) this.cord(g, run, H); run = []; };
    q.p.forEach(([x, z], i) => { const y = H(x, z), good = T.rockAt(x, z) < .5 && !(T.deep(x, z, y - .3) > 0) && y !== T.water; if (!good) { flush(); return; } if (this.rope) { if (run.length && Math.abs(H(...run.at(-1)) - y) > 6.5) flush(); run.push([x, z]); if (i % 8 === 4) this.sign(g, x, z, y); return; }
      if (i % 4 || i === LONG) return; const l = .07 * Math.sin(x * 3.1 + z); g.pen(K.pole, H); g.tube([V(x, y - .4, z), V(x + l, y + 1.9, z - l)], .013, CANE, [.6, 0], 5); g.tube([V(x + l * .8, y + 1.55, z - l * .8), V(x + l, y + 1.86, z - l)], .020, DARK, [.7, 0], 6); g.pen(); });
    flush(); return g;
  }
  // poles, the rope between them and a strip of cloth on it every metre and a half, black and white by turns
  cord(g, P, H) {
    P.forEach(([x, z], i) => { const y = H(x, z); g.pen(K.pole, H); g.tube([V(x, y - .4, z), V(x, y + 1.4, z)], .021, i & 1 ? DARK : CANE, [.5, 0], 6); if (i === P.length - 1) return; const [a, b] = P[i + 1], q = H(a, b), Q = t => V(x + (a - x) * t, y + (q - y) * t + 1.12 - .72 * t * (1 - t), z + (b - z) * t); g.tube([0, .25, .5, .75, 1].map(Q), .009, [.62, .045, .03], [.8, 0], 4, false);
      for (let k = 0; k < 4; k++) { const t = .125 + k * .25, c = Q(t), d = Q(t + .02), n = V(0, -.30, 0); g.quad(c.clone().add(n), d.clone().add(n), d, c, k & 1 ? [.8, .8, .8] : DARK, [.8, 0]); } }); g.pen();
  }
  sign(g, x, z, y) { const a = Math.atan2(-x, z), c = Math.cos(a), s = Math.sin(a), at = (u, h, v) => V(x + c * u - s * v, y + h, z + s * u + c * v); g.pen(K.pole, (p, q) => this.T.height(p, q)); g.tube([at(0, -.4, 0), at(0, 2.15, 0)], .022, DARK, [.5, 0], 6); g.pen(); /* read from the slopes; its back is plain */ const n = SIGN.bound, h = .62, w = .68; g.sign(at(-w / 2, 1.5, .03), at(w / 2, 1.5, .03), at(w / 2, 1.5 + h, .03), at(-w / 2, 1.5 + h, .03), n, .75); g.sign(at(w / 2, 1.5, .02), at(-w / 2, 1.5, .02), at(-w / 2, 1.5 + h, .02), at(w / 2, 1.5 + h, .02), SIGN.dark, .75); }
  update(eye) {
    if (!this.T || !this.parts.length) return; if (this.T.region) { for (const q of this.parts) if (q.m) q.m.visible = false; return; } /* the whole mountain is open (roam.js) */ const out = this.T.beyond(eye.x, eye.z), on = out > 20; let made = false;
    for (const q of this.parts) { const d = on ? Math.hypot(q.x - eye.x, q.z - eye.z) : 1e9; if (!q.m) { if (made || d > 240) continue; made = true; const g = this.build(q).build(); q.m = new THREE.Mesh(g, this.mat); q.m.matrixAutoUpdate = q.m.matrixWorldAutoUpdate = false; q.m.userData.still = true; this.e.scene.add(q.m); q.c = this.e.caster(q.m, this.dep, 2); } q.m.visible = d < 300 && !!q.m.geometry.attributes.position.count; }
  }
}
