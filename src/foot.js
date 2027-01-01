// Off the board: walking on snow, and building with the shovel.
// Jumps you shovel are ordinary features whose size follows the volume of snow moved. Pile, dig and pack work on the terrain itself.
import { parkContact } from './solid.js';
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, wrap, DEG } from './util.js'; import { OUT } from './terrain.js';
import { compile, lipState, arcFrom } from './features.js'; import { shapedGeometry, Geo } from './render/objects.js'; import { onFoot } from './wade.js'; import { brink } from './crevasse.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const STEP_OFF = .5, WALK = 1.65, RUN = 4.2; // m/s. In snowboard boots, with a board on the back
export class Walker {
  constructor() { this.p = V(); this.v = V(); this.yaw = 0; this.vy = 0; this.speed = 0; this.phase = 0; this.gait = 0; this.crouch = 0; this.tool = false; this.toolK = 0; this.act = -1; this.pat = 0; this.air = false; this.stepped = 0; this.powder = 0; this.sf = {}; this.go = null; this.landed = 0; }
  enter(T, x, z, yaw) { this.p.set(x, T.height(x, z), z); this.v.set(0, 0, 0); this.yaw = yaw; this.vy = 0; this.speed = 0; this.act = -1; this.pat = 0; this.air = false; this.tool = false; this.toolK = 0; this.spot = null; this.stuck = 0; this.stepped = 0; this.phase = .12; this.gait = this.crouch = this.powder = 0; this.motion = null; this.hy = undefined; this.go = null; this.landed = 0; }
  step(I, camYaw, dt, T) { T = onFoot(this, T, dt); brink(this, T);
    const p = this.p, busy = this.act >= 0 || this.pat > .3, m = Math.min(1, Math.hypot(I.lx, I.ly)); T.height(p.x, p.z); this.powder = T.surface(p.x, p.z, this.sf).powder;
    const e = .3, gx = (T.height(p.x + e, p.z) - T.height(p.x - e, p.z)) / (2 * e), gz = (T.height(p.x, p.z + e) - T.height(p.x, p.z - e)) / (2 * e), v0 = Math.hypot(this.v.x, this.v.z), hold = 1 - .55 * clamp(this.sf.ice || 0), go = this.go ||= { x: 0, z: 0 }; go.x = go.z = 0;
    if (m > .12) {
      const a = camYaw + Math.atan2(I.lx, I.ly), up = gx * Math.sin(a) - gz * Math.cos(a), top = busy ? .5 : this.tool ? 1.5 : lerp(WALK, RUN, clamp(I.lt * 1.2)), off = wrap(a - this.yaw);
      // The feet turn first and then go: nobody runs round a sharp corner at full speed or sets off backwards. Steep ground takes its share both ways
      const want = top * m * (1 - .3 * this.powder) * clamp(1.04 - Math.max(0, up) * .75 - Math.max(0, up) ** 2 * .6, .25, 1) * (1 - clamp((-up - .30) * .7, 0, .45)) * smooth(2.3, .7, Math.abs(off)); go.x = Math.sin(a) * want; go.z = -Math.cos(a) * want;
      // on the spot he turns as fast as the feet can follow, at a run only as fast as the legs can push him round
      const spin = busy ? 1.6 : lerp(4.8, 2.6, smooth(.6, 4, v0)); this.yaw += clamp(off * (1 - Math.exp(-(busy ? 3 : 10) * dt)), -spin * dt, spin * dt);
    }
    // The legs push with about half his weight, and a little more to stop
    { const ax = go.x - this.v.x, az = go.z - this.v.z, d = Math.hypot(ax, az), brake = ax * this.v.x + az * this.v.z < 0, A = Math.min(d * 9, (brake ? 7.2 : 5.4) * hold); if (d > 1e-5) { const k = Math.min(1, A * dt / d); this.v.x += ax * k; this.v.z += az * k; } if (d < .02 && !(m > .12)) this.v.multiplyScalar(0); }
    // walls stop you, soft steps do not
    const tryMove = (dx, dz) => { const d = Math.hypot(dx, dz); if (d < 1e-6) return true; const h0 = T.height(p.x, p.z), r = .28 / d, x1 = p.x + dx + dx * r, z1 = p.z + dz + dz * r; if (T.height(x1, z1) - h0 > .28 * 1.7 + .12) return false; p.x = clamp(p.x + dx, T.ox - 510 - OUT, T.ox + 510 + OUT); p.z = clamp(p.z + dz, T.oz - 1022 - OUT, T.oz + 1022 + OUT); return true; };
    const dx = this.v.x * dt, dz = this.v.z * dt; if (!tryMove(dx, dz) && !tryMove(dx, 0) && !tryMove(0, dz)) this.v.multiplyScalar(.5);
    parkContact(T, p, .34, this.v);
    T.treesNear(p.x, p.z, t => { const r = .14 + t.s * .012 + .26, x = p.x - t.x, z = p.z - t.z, d = Math.hypot(x, z); if (d < r && d > 1e-4) { p.x = t.x + x / d * r; p.z = t.z + z / d * r; } });
    const g = T.height(p.x, p.z); if (p.y > g + .35 || this.vy < -.5 && p.y > g) { this.air = true; this.vy -= 9.81 * dt; p.y = Math.max(g, p.y + this.vy * dt); } else { if (this.air) { this.landed = -this.vy; this.v.multiplyScalar(.6); } this.air = false; this.vy = 0; p.y = damp(p.y, g, 18, dt); if (p.y < g - .3) p.y = g - .3; }
    this.speed = Math.hypot(this.v.x, this.v.z);
    // Bend to lift the board, then straighten as it reaches the pack.
    this.stepped = Math.max(0, this.stepped - dt);
    const c = this.tool ? (this.act >= 0 ? .55 + .45 * Math.sin(Math.min(1, this.act / .45) * Math.PI) : this.pat > .3 ? .45 : .12) : .58 * smooth(.18, .34, this.stepped); this.crouch = damp(this.crouch, c, this.stepped > 0 ? 14 : 8, dt); this.toolK = damp(this.toolK, this.tool ? 1 : 0, 9, dt);
    return T; // the walking surface can be the bed beneath shallow water
  }
}

// Shaft of the shovel in body space [right, up, forward]: grip end, then blade
const KEYS = [[0, [.22, 1.0, .10], [.06, .34, .80]], [.20, [.22, .72, .16], [.10, -.10, 1.0]], [.38, [.22, .60, .10], [.08, .16, .96]], [.58, [.26, .92, .02], [.02, .74, .90]], [.72, [.10, 1.06, .40], [-.22, 1.22, 1.28]], [1, [.22, 1.0, .10], [.06, .34, .80]]];
const CARRY = [[.30, .86, .06], [-.34, 1.02, .50]];
export function shovelFrame(W, t, a, b) { // grip and blade positions relative to the body
  let A = KEYS[0][1], B = KEYS[0][2];
  if (W.act >= 0) { let i = 0; while (i < KEYS.length - 2 && W.act > KEYS[i + 1][0]) i++; const k = smooth(KEYS[i][0], KEYS[i + 1][0], W.act), m = (x, y) => x.map((q, j) => lerp(q, y[j], k)); A = m(KEYS[i][1], KEYS[i + 1][1]); B = m(KEYS[i][2], KEYS[i + 1][2]); }
  else if (W.pat > .05) { const k = Math.abs(Math.sin(t * 7.5)); A = [.2, .98 + .05 * k, .22]; B = [0, .10 + .26 * k, 1.02]; }
  else { const k = smooth(.2, 1, W.speed); A = A.map((q, j) => lerp(q, CARRY[0][j], k)); B = B.map((q, j) => lerp(q, CARRY[1][j], k)); }
  a.set(...A); b.set(...B);
}

export function shovelMesh() { // origin at the grip, blade toward +z, scoop facing +y
  const g = new Geo(), AL = [.72, .74, .78], OR = [.86, .16, .05], BK = [.02, .025, .03]; g.tube([V(-.075, 0, 0), V(.075, 0, 0)], .017, BK, [.7, 0], 10); g.tube([V(0, 0, 0), V(0, 0, .90)], .016, AL, [.32, .9], 10); g.tube([V(0, 0, .58), V(0, 0, .98)], .020, BK, [.6, .1], 10);
  const nx = 8, nz = 7, at = (i, j) => { const x = (i / nx - .5) * 2, z = j / nz, w = lerp(.115, .135, z) * (1 - .22 * smooth(.75, 1, z) * Math.abs(x)); return V(x * w, .045 * x * x + .04 * smooth(.35, 0, z) - .012, .96 + z * .29 - .035 * x * x * z); };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); g.quad(a, d, c, b, OR, [.42, .25]); } return g.build();
}

const SCOOP = .42, TIME = .86;
export const TOOLS = [['lip', 'Kicker'], ['bank', 'Side hit'], ['raise', 'Pile snow'], ['lower', 'Dig down']];
const LIM = { h: 3.6, ang: [14, 62], w: [1.5, 9], len: [5, 26] };
export function volume(f) { // cubic metres, from the shape itself
  const o = compile({ ...f, id: 1e6 }, FLAT), s = .22, R = o.R; let q = 0; for (let v = 0; v < R; v += s) for (let u = -R; u < R; u += s) q += o.off(u, v); return q * s * s;
}
const FLAT = { ground: () => 0 };

export class Works { // everything the shovel changes
  constructor(game) {
    this.g = game; this.k = 0; this.shape = { lip: { ang: 34, w: 3 }, bank: { ang: 50, len: 7 } }; this.vol = new Map(); this.idle = 0; this.touched = false; this.terrain = false; this.fly = null; this.pt = V(); this.info = null; this.it = 0; const P = game.props;
    const mk = m => { const q = new THREE.Mesh(new THREE.BufferGeometry(), m); q.frustumCulled = false; q.visible = false; game.e.scene.add(q); return q; }, flat = c => new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = projectionMatrix*(modelViewMatrix*vec4(position, 1.)); }', fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.); }', uniforms: { c: { value: V(...c) } }, side: THREE.DoubleSide });
    this.ghost = mk(P.ghostMat); this.arc = mk(flat([7, 1.9, .25])); this.ring = mk(flat([.4, 2.6, 5]));
    const s = this.sh = new THREE.Mesh(shovelMesh(), P.pm); s.matrixAutoUpdate = false; s.frustumCulled = false; s.visible = false; game.e.scene.add(s); game.e.caster(s, P.dep, 1);
  }
  get tool() { return TOOLS[this.k][0]; }
  get T() { return this.g.T; }
  hide() { this.ghost.visible = this.arc.visible = this.ring.visible = false; this.info = null; this.gk = null; }
  setGeo(m, geo) { m.geometry.dispose(); m.geometry = geo; m.visible = !!geo.attributes.position?.count; }
  cycle(d) { this.k = (this.k + d + TOOLS.length) % TOOLS.length; this.hide(); }
  L(p) { return p.h / Math.tan(p.ang * DEG / 2); } // length of the run-up arc
  near(W) { // the hand-built jump you are standing at; one just begun is still short of its full length
    let best = null, bs = 3.6; for (const o of this.T.features) { if (!o.f.dug || o.f.t !== this.tool) continue; const dx = W.p.x - o.x, dz = W.p.z - o.z, u = dx * o.c + dz * o.s, v = dx * o.s - dz * o.c, lip = o.f.t === 'lip', L = lip ? this.L(o.p) : o.p.len, w = lip ? o.p.w / 2 : 1.5; const d = Math.hypot(Math.max(0, Math.abs(u) - w), v - clamp(v, lip ? Math.min(0, L - this.L({ ...o.p, h: 1.2 })) : 0, L)); if (d < bs) { bs = d; best = o; } } return best;
  }
  plan(W) { const s = this.shape[this.tool], h = this.tool === 'lip' ? 1.2 : 1.6, p = { ...s, h }, a = W.yaw, f = [Math.sin(a), -Math.cos(a)]; if (this.tool === 'lip') return { t: 'lip', x: W.p.x + f[0] * .9, z: W.p.z + f[1] * .9, r: a, p, dug: 1 }; return { t: 'bank', x: W.p.x + f[0] * 1.2, z: W.p.z + f[1] * 1.2, r: a, p, dug: 1 }; }
  inside(f) { const b = this.T.region || [-512, -1024, 512, 1024]; return f.x > b[0] + 10 && f.x < b[2] - 10 && f.z > b[1] + 10 && f.z < b[3] - 10; } // on the whole mountain where it is open (roam.js), elsewhere on its one field
  // height that a given volume fills, holding the other dimensions
  fill(f, vol) { let lo = .02, hi = LIM.h; const q = { t: f.t, x: 0, z: 0, r: 0, p: { ...f.p } }; q.p.h = hi; if (volume(q) <= vol) return hi; for (let i = 0; i < 13; i++) { q.p.h = (lo + hi) / 2; if (volume(q) < vol) lo = q.p.h; else hi = q.p.h; } return (lo + hi) / 2; }
  volOf(f) { let v = this.vol.get(f); if (v === undefined) this.vol.set(f, v = volume(f)); return v; }
  put(f, h) { // resize in place; a kicker keeps its lip where you started it
    if (f.t === 'lip') { const d = this.L(f.p) - this.L({ ...f.p, h }); f.x += Math.sin(f.r) * d; f.z -= Math.cos(f.r) * d; } f.p.h = h; const T = this.T, i = T.features.findIndex(o => o.f === f); if (i >= 0) { T.features[i] = compile(f, T); T.index(); } this.dirty = true;
  }
  mesh() { this.g.props.dugSet(this.T); this.dirty = false; }
  throwAt(W, out) { let r = 1.7; if (this.tool === 'lip' || this.tool === 'bank') { r = 2.6; const o = this.near(W); if (o) { const v = o.f.t === 'lip' ? this.L(o.p) * .7 : clamp((W.p.x - o.x) * o.s - (W.p.z - o.z) * o.c, 1, o.p.len - 1), [x, z] = o.world(o.f.t === 'lip' ? 0 : this.L(o.p) * .8, v), d = Math.hypot(x - W.p.x, z - W.p.z); if (d > 1.2 && d < 5.5) return out.set(x, 0, z); } } return out.set(W.p.x + Math.sin(W.yaw) * r, 0, W.p.z - Math.cos(W.yaw) * r); }
  scoop(W) { // one shovelful lands
    const T = this.T, g = this.g; this.idle = 0; this.touched = true; g.hooks.work?.('scoop');
    if (this.tool === 'raise' || this.tool === 'lower') { const p = this.throwAt(W, this.pt); T.brush(this.tool, p.x, p.z, this.tool === 'raise' ? 2 : 1.9, this.tool === 'raise' ? .24 : .2); g.ground.dirty(); this.terrain = true; this.dirty = true; return; }
    let o = this.near(W), f; if (!o) { f = this.plan(W); if (!this.inside(f)) return; const want = this.L(f.p); f.p.h = .03; f.x += Math.sin(f.r) * (f.t === 'lip' ? want - this.L(f.p) : 0); f.z -= Math.cos(f.r) * (f.t === 'lip' ? want - this.L(f.p) : 0); g.spec.features.push(f); T.defs = g.spec.features; T.features.push(compile(f, T)); T.index(); this.vol.set(f, 0); this.hide(); } else f = o.f;
    if (f.p.h >= LIM.h - .01) { this.full = true; return; } this.vol.set(f, this.volOf(f) + SCOOP); this.tgt = { f, h: this.fill(f, this.vol.get(f)) };
  }
  reshape(W, x, y, dt) { // right stick with the shape button held
    const o = this.near(W), f = o?.f, s = f ? f.p : this.shape[this.tool]; if (!s) return; const other = this.tool === 'lip' ? 'w' : 'len', V0 = f && this.volOf(f); s.ang = clamp(s.ang + y * 26 * dt, ...LIM.ang); s[other] = clamp(s[other] + x * (other === 'w' ? 2.6 : 7) * dt, ...LIM[other]);
    if (f) { const L0 = this.L(o.p); this.idle = 0; this.touched = true; Object.assign(this.shape[this.tool], { ang: s.ang, [other]: s[other] }); const h = Math.min(this.fill(f, V0), LIM.h), L1 = this.L({ ...f.p, h }); if (f.t === 'lip') { f.x += Math.sin(f.r) * (L0 - L1); f.z -= Math.cos(f.r) * (L0 - L1); } f.p.h = h; this.tgt = null; const T = this.T, i = T.features.findIndex(q => q.f === f); if (i >= 0) { T.features[i] = compile(f, T); T.index(); } this.dirty = true; } this.gk = null;
  }
  remove(f) { const g = this.g; g.spec.features = g.spec.features.filter(q => q !== f); this.vol.delete(f); this.tgt = null; g.T.setFeatures(g.spec.features); this.touched = true; this.idle = 0; this.dirty = true; this.hide(); }
  // each frame on foot
  update(W, I, dt, active) {
    const g = this.g, T = this.T, tool = W.tool && active;
    if (tool) {
      if (W.act < 0 && I.rt > .3 && !I.alt) { W.act = 0; W.done = false; } if (W.act >= 0) { const a0 = W.act; W.act += dt / TIME; if (a0 < .2 && W.act >= .2) this.puff(W, 5, .4); if (a0 < .7 && W.act >= .7) this.toss(W); if (W.act >= 1) W.act = I.rt > .3 ? 0 : -1; }
      W.pat = W.act < 0 ? I.lt : 0;
      if (W.pat > .3) { const p = this.throwAt(W, this.pt), A = Math.min(dt, .05); this.idle = 0; this.touched = true; T.brush('smooth', p.x, p.z, 2.3, A * 2.4); T.brush('pack', p.x, p.z, 2.3, A * 1.5); this.acc = (this.acc || 0) + dt; this.terrain = true; if (this.acc > .13) { this.acc = 0; g.ground.dirty(); this.dirty = true; g.hooks.work?.('pat'); this.puff(W, 3, .15); } }
      if (I.alt && Math.hypot(I.rx, I.ry) > .15 && (this.tool === 'lip' || this.tool === 'bank')) this.reshape(W, I.rx, I.ry, dt);
    } else { W.act = -1; W.pat = 0; }
    if (this.fly && (this.fly.t -= dt) <= 0) { this.fly = null; this.scoop(W); }
    const G = this.tgt; if (G) { const h = damp(G.f.p.h, G.h, 9, dt), done = Math.abs(G.h - h) < .003; this.put(G.f, done ? G.h : h); if (done) this.tgt = null; } if (this.dirty) this.mesh();
    this.guides(W, tool, dt); this.idle += dt; if (this.touched && this.idle > .7) this.settle();
  }
  settle() { // light and everything standing on moved snow catch up once you pause
    const g = this.g, T = this.T; if (!this.touched) return; if (this.tgt) { this.put(this.tgt.f, this.tgt.h); this.tgt = null; } this.touched = false; if (this.terrain) { T.setFeatures(g.spec.features); if (T.features.some(o => !o.f.dug && Math.hypot(o.x - g.focus.x, o.z - g.focus.z) < o.R + 8)) g.props.rebuild(T, g.spec); } this.mesh(); g.ground.composite(true); g.hooks.built?.(this.terrain); this.terrain = false;
  }
  toss(W) { // snow leaves the blade and arrives a moment later
    const fx = this.g.fx, b = this.blade || W.p, p = this.throwAt(W, this.pt), T = this.T, y = T.height(p.x, p.z) + .2, t = .32; this.fly = { t }; for (let i = 0; i < 26; i++) { const c = i % 3; fx.add(b.x + (Math.random() - .5) * .22, b.y + .06 + Math.random() * .1, b.z + (Math.random() - .5) * .22, (p.x - b.x) / t * .8 + (Math.random() - .5) * 1.1, (y - b.y) / t + 4.9 * t + Math.random() * .7, (p.z - b.z) / t * .8 + (Math.random() - .5) * 1.1, c ? .5 : .55, c ? .022 + Math.random() * .035 : .12 + Math.random() * .12, c ? .95 : .3, c ? 1 : 0); }
  }
  puff(W, n, a) { const p = this.blade || W.p; for (let i = 0; i < n; i++) this.g.fx.add(p.x, this.T.height(p.x, p.z) + .05, p.z, (Math.random() - .5) * .9, .3 + Math.random() * .6, (Math.random() - .5) * .9, .6, .08 + Math.random() * .1, a, 0); }
  // outline of the jump you would start, and the flight it gives at the speed you would arrive with
  guides(W, on, dt) {
    if (!on) { if (this.ghost.visible || this.arc.visible || this.ring.visible || this.info) this.hide(); return; } this.it -= dt; const T = this.T, jump = this.tool === 'lip' || this.tool === 'bank';
    if (!jump) { this.ghost.visible = this.arc.visible = false; const p = this.throwAt(W, this.pt), k = p.x.toFixed(2) + p.z.toFixed(2); if (this.it <= 0 || k !== this.rk) { this.rk = k; this.it = .15; const G = new Geo(), L = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * 6.2832, x = p.x + Math.cos(a) * 1.5, z = p.z + Math.sin(a) * 1.5; L.push(V(x, T.height(x, z) + .03, z)); } G.tube(L, .018, [1, 1, 1], [1, 0], 5, false); this.setGeo(this.ring, G.build()); } this.info = { n: 'flat', out: !this.inside(p), brief: !!T.kept /* only the first field keeps moved snow (roam.js) */ }; return; }
    this.ring.visible = false; const o = this.near(W), f = o ? o.f : this.plan(W), k = o ? 'n' + f.id + f.p.h.toFixed(2) + f.p.ang.toFixed(1) + f.p.w : [f.x.toFixed(1), f.z.toFixed(1), f.r.toFixed(2), f.p.ang.toFixed(1), f.p.w, f.p.len].join(); if (k === this.gk || this.it > 0) return; this.gk = k; this.it = .09; const c = compile({ ...f, id: 1e6 }, T);
    if (o) this.ghost.visible = false; else this.setGeo(this.ghost, shapedGeometry([c], T)); const inf = this.info = { t: f.t, h: f.p.h, ang: f.p.ang, w: f.p.w, len: f.p.len, built: !!o, out: !o && !this.inside(f) };
    this.arc.visible = false; if (f.t !== 'lip') return; const L = lipState(c, T); if (!L) return; const ax = Math.sin(f.r), az = -Math.cos(f.r), fly = v => { const ve = Math.sqrt(Math.max(.01, v * v - 19.62 * f.p.h)); if (ve < 2.2) return null; const A = arcFrom(L, ve, T, .05); return { v, A, drop: A.impact ** 2 / 19.62 }; };
    let best = null; for (let d = 8; d <= 64; d += 4) { const x = L.x - ax * d, z = L.z - az * d; if (!this.inside({ x, z })) break; const q = fly(coast(T, x, z, f.x, f.z, 1)); if (!q || q.A.dist < 1) continue; q.d = d; if (!best || (q.drop <= 1.9 ? best.drop > 1.9 || q.A.dist > best.A.dist : q.drop < best.drop)) best = q; } // the longest flight that still lands kindly
    if (best) { Object.assign(inf, { v: best.v, back: best.d, dist: best.A.dist, drop: best.drop }); const G = new Geo(), P = best.A.pts.filter((_, i) => i % 2 === 0).map(p => V(p[0], p[1] + .9, p[2])); if (P.length > 2) { G.tube(P, .03, [1, 1, 1], [1, 0], 6, false); this.setGeo(this.arc, G.build()); } }
    const m = this.g.marker; if (m) { const dx = f.x - m.x, dz = f.z - m.z, d = Math.hypot(dx, dz); if (d > 8 && d < 420 && (dx * ax + dz * az) / d > .8 && T.ground(m.x, m.z) > T.ground(f.x, f.z)) inf.sp = coast(T, m.x, m.z, f.x, f.z, 1); }
  }
  // place the shovel between the hands of the finished pose
  hold(d, on, at) { const s = this.sh; s.visible = on; if (!on) return; const a = at(d, 'wrR', V()).lerp(at(d, 'tipR', V()), .4), b = at(d, 'wrL', V()).lerp(at(d, 'tipL', V()), .4), z = b.sub(a).normalize(), x = V(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x); a.addScaledVector(z, -.02); s.matrix.makeBasis(x, y, z).setPosition(a); s.matrixWorld.copy(s.matrix); this.blade = (this.blade || V()).copy(a).addScaledVector(z, 1.12); }
}

export function coast(T, x0, z0, x1, z1, v = 1) { // speed after gliding straight from one point to another
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(4, Math.ceil(d / 1.5)), sf = {}; let y = T.height(x0, z0); for (let i = 1; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n), h = T.height(x, z), pw = T.surface(x, z, sf).powder, s = Math.hypot(d / n, h - y); v = Math.sqrt(Math.max(.2, v * v + 2 * 9.81 * (y - h) - (.055 * 9.81 * (1 + pw * .7) + .0035 * v * v + pw * (.5 + .0032 * v * v)) * 2 * s)); y = h; } return v;
}
