// Snowmobile: a rigid body on six sprung contacts (two skis that steer, a driven track). The machine you see is in render/sledMesh.js; `look` is what moves on it.
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, DEG } from './util.js'; import { SledMesh } from './render/sledMesh.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), G = 9.81, M = 380, I3 = [250, 300, 105], REST = .50; // pitch, yaw, roll
const PTS = [[-.47, -1.08, 0], [.47, -1.08, 0], [-.17, .05, 1], [.17, .05, 1], [-.17, .95, 1], [.17, .95, 1]].map(([x, z, t]) => ({ r: V(x, -REST, z), t, c: 0 })), HULL = [V(-.38, .5, -.35), V(.38, .5, -.35), V(0, .38, .8), V(0, .2, -1.2)];
const a = V(), b = V(), F = V(), Q1 = new THREE.Quaternion();

const look = () => ({ steer: 0, comp: [-.02, -.02], skid: [-.02, -.02], tip: [0, 0], brake: 0, thr: 0, flap: 0, v: 0, speed: 0, rpm: 0 });

export class Sled {
  constructor(engine) {
    this.p = V(); this.v = V(); this.w = V(); this.q = new THREE.Quaternion(); this.f = V(0, 0, -1); this.r = V(1, 0, 0); this.u = V(0, 1, 0); this.n = V(0, 1, 0); this.live = false; this.steer = 0; this.speed = 0; this.thr = 0; this.rpm = 0; this.sf = {}; this.airT = 0; this.over = 0; this.comp = [0, 0, 0, 0, 0, 0]; this.look = look(); this.brk = 0; this.ground = 0; this.crash = null; this.lean = 0;
    this.mesh = new SledMesh(engine);
  }
  basis() { this.r.set(1, 0, 0).applyQuaternion(this.q); this.u.set(0, 1, 0).applyQuaternion(this.q); this.f.set(0, 0, -1).applyQuaternion(this.q); }
  norm(T, x, z, n = this.n) { const e = .45; return n.set(T.height(x - e, z) - T.height(x + e, z), 2 * e, T.height(x, z - e) - T.height(x, z + e)).normalize(); }
  place(T, x, z, yaw) { // settled on the snow
    const n = this.norm(T, x, z), f = V(Math.sin(yaw), 0, -Math.cos(yaw)); f.addScaledVector(n, -f.dot(n)).normalize(); const r = V().crossVectors(f, n), m = new THREE.Matrix4().makeBasis(r, n, f.clone().negate()); this.q.setFromRotationMatrix(m); this.basis(); this.p.set(x, T.height(x, z), z).addScaledVector(n, REST - .02); this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.speed = 0; this.steer = 0; this.thr = 0; this.rpm = 0; this.live = true; this.over = 0; this.crash = null; this.airT = 0; this.brk = 0; this.comp.fill(.0675); Object.assign(this.look, look()); this.sight(1, T); this.draw();
  }
  world(x, y, z, o = V()) { return o.copy(this.p).addScaledVector(this.r, x).addScaledVector(this.u, y).addScaledVector(this.f, -z); }
  step(I, dt, T) { const n = Math.max(1, Math.round(Math.min(dt, .1) * 240)), h = Math.min(dt, .1) / n; this.crash = null; for (let k = 0; k < n && !this.crash; k++) this.sub(I, h, T); this.brk = damp(this.brk, I.lt, 12, dt); this.sight(dt, T); this.draw(dt); }
  sub(I, dt, T) {
    const { p, v, w, q, u, f, r, n } = this; this.basis(); const vf = v.dot(f), sp = v.length(); this.speed = sp; T.height(p.x, p.z); const sf = T.surface(p.x, p.z, this.sf), pw = sf.powder, ice = sf.ice; this.norm(T, p.x, p.z);
    { const s = vf < 0 ? -1.35 : 1.35, e = T.height(p.x + f.x * s, p.z + f.z * s) - (p.y + f.y * s - REST * u.y), into = Math.abs(vf), d = T.hit?.d; if (e > .5 && into > .4) { /* the skis meet something upright: it stops the sled, it does not throw it up in the air */ if (into > (d?.soft ? 13 : 8.5)) this.crash = d?.rock ? 'Hit a rock' : 'Hit a wall'; const l = Math.hypot(f.x, f.z) || 1; a.set(f.x / l * s / 1.35, 0, f.z / l * s / 1.35); v.addScaledVector(a, -Math.max(0, v.dot(a)) * 1.25); if (v.y > 2) v.y = 2; p.addScaledVector(a, -.03); w.multiplyScalar(.8); } }
    this.steer = damp(this.steer, I.lx * 34 * DEG / (1 + Math.max(0, sp - 3) / 11), 7, dt); this.thr = damp(this.thr, I.rt, 6, dt); this.lean = damp(this.lean, I.lx * clamp(sp / 9), 5, dt); const tq = V(), cs = Math.cos(this.steer), sn = Math.sin(this.steer); F.set(0, -G * M, 0).addScaledVector(v, -.42 * sp); let load = 0, hit = 0;
    for (let i = 0; i < 6; i++) {
      const P = PTS[i], R = a.copy(r).multiplyScalar(P.r.x).addScaledVector(u, P.r.y).addScaledVector(f, -P.r.z).clone(), x = p.x + R.x, y = p.y + R.y, z = p.z + R.z, c = (T.height(x, z) + .07 - y) * n.y; this.comp[i] = clamp(c, -.3, .4); if (c <= 0) continue;
      const vc = b.copy(w).cross(R).add(v).clone(), vn = vc.dot(n); const N = Math.max(0, 9200 * c + (c > .22 ? 52000 * (c - .22) : 0) - vn * (vn < 0 ? 980 : 620)); load += N; if (-vn > hit) hit = -vn;
      const fd = f.clone().addScaledVector(n, -f.dot(n)).normalize(); let sd = V().crossVectors(fd, n); if (!P.t) { const g = fd.clone(); fd.multiplyScalar(cs).addScaledVector(sd, sn); sd.multiplyScalar(cs).addScaledVector(g, -sn); }
      const vl = vc.dot(sd), vg = vc.dot(fd), mu = (P.t ? .62 : 1.05) * lerp(1, .72, pw) * lerp(1, .55, ice), side = -clamp(vl * (P.t ? 950 : 1500), -mu * N, mu * N); let lon = 0;
      if (P.t) { const cap = N * lerp(1.45, 1.2, pw) * lerp(1, .6, ice), eng = this.thr * Math.min(1350, 82000 / 4 / Math.max(6, Math.abs(vg))) * clamp((40 - vg) / 8); lon = clamp(eng, 0, cap) - Math.sign(vg) * Math.min(Math.abs(vg) * 260, N * (.05 + pw * .05) + (this.thr < .05 ? 55 : 0)); if (I.lt > .05) lon += vg > .6 ? -Math.min(N * 1.7, 2600) * I.lt : vg > -3.4 ? -620 * I.lt : 0; }
      else lon = -Math.sign(vg) * Math.min(Math.abs(vg) * 200, N * (.045 + pw * .09));
      F.addScaledVector(n, N).addScaledVector(sd, side).addScaledVector(fd, lon); const J = n.clone().multiplyScalar(N).addScaledVector(fd, lon * .55); tq.add(R.clone().cross(J)); tq.add(R.clone().addScaledVector(u, REST * .72).cross(sd.clone().multiplyScalar(side))); // rider weight shift keeps it flat in corners
    }
    this.load = load; if (load > 0) { if (this.airT > .25 && hit > 11.5) this.crash = 'Too much impact'; this.airT = 0; this.ground += dt; } else { this.airT += dt; this.ground = 0; }
    for (const h of HULL) { const R = a.copy(r).multiplyScalar(h.x).addScaledVector(u, h.y).addScaledVector(f, -h.z).clone(), c = T.height(p.x + R.x, p.z + R.z) - p.y - R.y; if (c <= 0) continue; const vc = b.copy(w).cross(R).add(v).clone(), N = Math.max(0, 16000 * c - vc.y * 1400), J = V(-vc.x * 260, N, -vc.z * 260); F.add(J); tq.add(R.cross(J)); if (sp > 6 && u.y < .45) this.crash ||= 'Rolled the sled'; }
    if (load === 0) { const path = Math.atan2(v.y, Math.max(3, Math.hypot(v.x, v.z))), want = clamp(path * .75, -.7, .6) + .08 - I.ly * .6, at = Math.atan2(f.y, Math.hypot(f.x, f.z) * Math.sign(u.y || 1)); tq.addScaledVector(r, clamp(want - at, -1, 1) * 1500 - w.dot(r) * 900 /* the rider shifts weight to fly it along its path */).addScaledVector(V().crossVectors(u, V(0, 1, 0)), 190).addScaledVector(w, -95); } else tq.addScaledVector(V().crossVectors(u, n), 900).addScaledVector(w, -210).addScaledVector(f, this.lean * 130);
    v.addScaledVector(F, dt / M); const lr = tq.dot(r) / I3[0], lu = tq.dot(u) / I3[1], lf = tq.dot(f) / I3[2]; w.addScaledVector(r, lr * dt).addScaledVector(u, lu * dt).addScaledVector(f, lf * dt); if (w.length() > 9) w.setLength(9);
    if (load > 0 && sp < .55 && I.rt < .05 && I.lt < .05 && n.y > .8 && u.y > .7) { v.multiplyScalar(Math.exp(-22 * dt)); w.multiplyScalar(Math.exp(-14 * dt)); }
    p.addScaledVector(v, dt); const wl = w.length(); if (wl > 1e-5) q.premultiply(Q1.setFromAxisAngle(a.copy(w).divideScalar(wl), wl * dt)).normalize();
    T.treesNear(p.x, p.z, t => { for (const k of [.95, -.5]) { const x = p.x + f.x * k, z = p.z + f.z * k, R = .16 + t.s * .012 + .42, dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz); if (d < R && d > 1e-4 && p.y - t.y < t.s) { const nx = dx / d, nz = dz / d, vn = v.x * nx + v.z * nz; p.x += nx * (R - d); p.z += nz * (R - d); if (vn < 0) { if (vn < -7.5) this.crash = 'Hit a tree'; v.x -= nx * vn * 1.2; v.z -= nz * vn * 1.2; } } } });
    if (Math.abs(p.x) > 500) { p.x = clamp(p.x, -500, 500); v.x *= .5; } if (p.z > 1012 || p.z < -1004) { p.z = clamp(p.z, -1004, 1012); v.z *= .5; }
    const g = T.height(p.x, p.z); if (p.y < g + .12) { p.y = g + .12; if (v.y < 0) v.y = 0; } this.over = u.y < .35 && sp < 3 ? this.over + dt : 0; if (this.over > 1.1) { const yaw = Math.atan2(f.x, -f.z); this.place(T, p.x, p.z, yaw); }
    this.rpm = damp(this.rpm, clamp(.12 + this.thr * .45 + clamp(Math.abs(vf) / 40) * .55 + (load === 0 ? this.thr * .3 : 0)), 7, dt); if (!isFinite(p.x + p.y + p.z + v.x + q.x)) this.place(T, 0, 900, Math.PI);
  }
  // The parts follow the physics: skis and rails go up and down with their contacts, the skis lie on the snow they stand on, the track runs at its own speed
  sight(dt, T) {
    const L = this.look, { f, r, p, v, comp: c } = this, k = 1 - Math.exp(-26 * dt), air = this.load <= 0, sp = v.dot(f), pw = this.sf.powder || 0, up = (o, i, x, lo, hi) => { o[i] += (clamp(x, lo, hi) - o[i]) * k; };
    up(L.comp, 0, c[0] - .09, -.10, .13); up(L.comp, 1, c[1] - .09, -.10, .13); up(L.skid, 0, (c[2] + c[3]) / 2 - .09, -.10, .16); up(L.skid, 1, (c[4] + c[5]) / 2 - .09, -.12, .18); L.steer = this.steer; L.thr = this.thr; L.brake = this.brk;
    const cs = Math.cos(this.steer), sn = Math.sin(this.steer), fx = f.x * cs + r.x * sn, fz = f.z * cs + r.z * sn, fy = f.y * cs + r.y * sn, l = Math.hypot(fx, fz) || 1; for (let i = 0; i < 2; i++) { const b = this.world(i ? .47 : -.47, 0, -1.08), x = fx / l * .32, z = fz / l * .32; up(L.tip, i, c[i] > -.02 ? Math.atan2(T.height(b.x + x, b.z + z) - T.height(b.x - x, b.z - z), .64) - Math.atan2(fy, l) : .14, -.35, .35); }
    const thr = this.thr; if (air) L.v += (thr > .05 ? (thr * 34 - L.v) * 1.6 : -L.v * .8) * dt; else L.v = damp(L.v, sp * (1 - .85 * this.brk * (sp > 1 ? 1 : 0)) + thr * (1 + 7 * pw + 9 * clamp(1 - Math.abs(sp) / 13)), 11, dt); if (this.brk > .05 && air) L.v *= Math.exp(-9 * this.brk * dt);
    L.speed = Math.abs(sp); L.rpm = this.rpm;
  }
  draw(dt = 0) { this.basis(); const m = this.mesh; if (m.visible !== this.live) m.visible = this.live; if (this.live) m.place(this.p, this.q, this.look, this.look.v, dt); }
  grip(k, o = V()) { this.mesh.grip(k, o); return this.world(o.x, o.y, o.z, o); } // where a hand holds the bar: 1 right, -1 left
  set visible(x) { this.live = x; this.mesh.visible = x; }
  fx(X, ground, dt) { // plume off the track, ski lines and the packed trail
    if (this.load <= 0) return; const s = this.speed, slip = clamp(this.thr * 1.3 - s / 30, 0, 1), { f, v, p, u } = this, pw = this.sf.powder || 0, c = X.rate('sled', (slip * 260 + clamp(s / 20) * 220) * (.4 + pw), dt); for (let i = 0; i < c; i++) { const k = Math.random(), e = (Math.random() - .5) * .5, gr = i % 3 === 0, b = this.world(e, -.42, 1.25); X.add(b.x, b.y, b.z, v.x * .45 - f.x * (1.5 + 6 * slip * k) + (Math.random() - .5) * 1.4, v.y * .4 + .6 + (1 + 3.2 * slip) * k, v.z * .45 - f.z * (1.5 + 6 * slip * k) + (Math.random() - .5) * 1.4, gr ? .5 + k * .5 : .7 + k * 1.2, gr ? .01 + k * .02 : .14 + k * .3, gr ? .9 : .16 + .26 * pw, gr ? 1 : 0); }
    if (s < .3) return; for (const x of [-.47, .47]) { const b = this.world(x, 0, -.7); ground.addStamp(b.x, b.z, f.x, f.z, .6, .07, .022 + pw * .09, .012 + pw * .045, 0, 0, .3 + pw * .3, .9); } const b = this.world(0, 0, .6); ground.addStamp(b.x, b.z, f.x, f.z, .6, .19, .026 + pw * .16, .018 + pw * .07, 0, 0, .5 + pw * .3, .6);
  }
}
