// Snowmobile: a rigid body on six sprung contacts (two skis that steer, a driven track). The machine you see is in render/sledMesh.js; `look` is what moves on it.
import { parkContact } from './solid.js';
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, DEG } from './util.js'; import { SledMesh } from './render/sledMesh.js'; import { drown } from './wade.js'; import { pit } from './crevasse.js'; import { SLED } from './powderData.js'; import { airDensity } from './cliff.js'; import { tempOf } from './snowpack.js';

// Interpolate the 8-case snowmobile ski & lugged track MPM snow table.
export function interpolateSled(depth, dense, slip, o = {}) {
  const h = clamp((depth - .15) / .20), r = clamp(dense), s = clamp((slip - .05) / .30);
  o.skiDrag = o.skiLift = o.skiRut = o.shear = o.trkRut = 0;
  for (let i = 0; i < 8; i++) {
    const w = (i & 4 ? h : 1 - h) * (i & 2 ? r : 1 - r) * (i & 1 ? s : 1 - s);
    if (!w) continue;
    const row = SLED[i];
    o.skiDrag += w * row[3]; o.skiLift += w * row[4]; o.skiRut += w * row[5]; o.shear += w * row[6]; o.trkRut += w * row[7];
  }
  return o;
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), G = 9.81, M = 380, I3 = [250, 300, 105], REST = .50; // pitch, yaw, roll
const PTS = [[-.47, -1.08, 0], [.47, -1.08, 0], [-.17, .05, 1], [.17, .05, 1], [-.17, .95, 1], [.17, .95, 1]].map(([x, z, t]) => ({ r: V(x, -REST, z), t, c: 0 })), HULL = [V(-.37, .56, -.40), V(.37, .56, -.40), V(0, .38, .8), V(0, .2, -1.2)];
const a = V(), b = V(), F = V(), Q1 = new THREE.Quaternion();

const NK = 12, look = () => ({ steer: 0, comp: [-.02, -.02], skid: [-.02, -.02], tip: [0, 0], brake: 0, thr: 0, flap: 0, v: 0, speed: 0, rpm: 0, sink: .022, cake: .3, dust: .5 });

export class Sled {
  constructor(engine) {
    this.p = V(); this.v = V(); this.w = V(); this.q = new THREE.Quaternion(); this.f = V(0, 0, -1); this.r = V(1, 0, 0); this.u = V(0, 1, 0); this.n = V(0, 1, 0); this.live = false; this.steer = 0; this.speed = 0; this.thr = 0; this.rpm = 0; this.sf = {}; this.airT = 0; this.over = 0; this.comp = [0, 0, 0, 0, 0, 0]; this.look = look(); this.brk = 0; this.sink = .022; this.path = 0; this.ground = 0; this.crash = null; this.lean = 0;
    this.mesh = new SledMesh(engine);
  }
  basis() { this.r.set(1, 0, 0).applyQuaternion(this.q); this.u.set(0, 1, 0).applyQuaternion(this.q); this.f.set(0, 0, -1).applyQuaternion(this.q); }
  norm(T, x, z, n = this.n) { const e = .45; return n.set(T.height(x - e, z) - T.height(x + e, z), 2 * e, T.height(x, z - e) - T.height(x, z + e)).normalize(); }
  place(T, x, z, yaw) { // settled on the snow
    const n = this.norm(T, x, z), f = V(Math.sin(yaw), 0, -Math.cos(yaw)); f.addScaledVector(n, -f.dot(n)).normalize(); const r = V().crossVectors(f, n), m = new THREE.Matrix4().makeBasis(r, n, f.clone().negate()); this.q.setFromRotationMatrix(m); this.basis(); T.surface(x, z, this.sf); this.sink = .022 + (this.sf.powder || 0) * .12; this.p.set(x, T.height(x, z), z).addScaledVector(n, REST + .0025 - this.sink); this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.speed = 0; this.steer = 0; this.thr = 0; this.rpm = 0; this.live = true; this.over = 0; this.crash = null; this.airT = 0; this.brk = 0; this.comp.fill(.0675); this.fresh = true; Object.assign(this.look, look(), { cake: .22 + .5 * (this.sf.powder || 0), dust: .35 + .5 * (this.sf.powder || 0) }); this.fw = 0; this.vy0 = 0; this.sight(1, T); this.draw();
  }
  world(x, y, z, o = V()) { return o.copy(this.p).addScaledVector(this.r, x).addScaledVector(this.u, y).addScaledVector(this.f, -z); }
  step(I, dt, T, parked = false) {
    // Set the parking brake while the rider is on foot. A loose sled from
    // a crash still has to come to rest, and digging can remove its support.
    if (parked && !this.airT && this.speed <= 3 && this.u.y > .5 &&
        Math.abs(this.p.y - T.height(this.p.x, this.p.z) - REST + this.sink) < .45) {
      this.v.set(0, 0, 0); this.w.set(0, 0, 0);
      this.speed = this.thr = this.rpm = this.brk = 0;
      this.sight(dt, T); this.draw(dt);
      return;
    }
    const n = Math.max(1, Math.round(Math.min(dt, .1) * 240)), h = Math.min(dt, .1) / n;
    this.crash = null;
    for (let k = 0; k < n && !this.crash; k++) this.sub(I, h, T);
    this.brk = damp(this.brk, I.lt, 12, dt); this.sight(dt, T); this.draw(dt);
  }
  sub(I, dt, T) { T = drown(this, T, dt); pit(this, T);
    const { p, v, w, q, u, f, r, n } = this; this.basis(); const vf = v.dot(f), sp = v.length(); this.speed = sp; T.height(p.x, p.z); const sf = T.surface(p.x, p.z, this.sf), pw = sf.powder, ice = sf.ice; this.norm(T, p.x, p.z);
    const mpmS = pw > .05 ? interpolateSled(T.depthAt ? Math.min(.45, T.depthAt(p.x, p.z)) : .15 + .2 * pw, 1 - pw, clamp(Math.abs(this.look.v - vf) / Math.max(4, sp + 4), .05, .35), this.mpmS ||= {}) : null;
    const sinkScale = mpmS ? clamp(mpmS.skiRut / .13, .75, 1.35) : 1;
    this.sink = damp(this.sink, .022 + pw * sinkScale * (.12 - .06 * clamp(sp / 12) + .05 * clamp((this.look.v - vf) / 14)), 3, dt); const sink = this.sink;
    { const s = vf < 0 ? -1.35 : 1.35, e = T.height(p.x + f.x * s, p.z + f.z * s) - (p.y + sink + f.y * s - REST * u.y), into = Math.abs(vf), d = T.hit?.d; if (e > .5 && into > .4) { /* the skis meet something upright: it stops the sled, it does not throw it up in the air */ if (into > (d?.soft ? 13 : 8.5)) this.crash = d?.rock ? 'Hit a rock' : 'Hit a wall'; const l = Math.hypot(f.x, f.z) || 1; a.set(f.x / l * s / 1.35, 0, f.z / l * s / 1.35); v.addScaledVector(a, -Math.max(0, v.dot(a)) * 1.25); if (v.y > 2) v.y = 2; p.addScaledVector(a, -.03); w.multiplyScalar(.8); } }
    this.steer = damp(this.steer, I.lx * 34 * DEG / (1 + (Math.max(0, sp - 3) / 5.5) ** 2), 7, dt); this.thr = damp(this.thr, I.rt, 6, dt); this.lean = damp(this.lean, I.lx * clamp(sp / 9), 5, dt); const tq = V(), cs = Math.cos(this.steer), sn = Math.sin(this.steer); const rho = airDensity(p.y, tempOf(T)); { const ax = v.x - (T.air?.x || 0) * .6, az = v.z - (T.air?.z || 0) * .6, k = .5 * rho * .76 * Math.hypot(ax, v.y, az); F.set(-k * ax, -G * M - k * v.y, -k * az); } /* .76 m2 of drag, machine and rider, in the air of this height and the wind near the snow */ const engine = 90e3 * rho / 1.225; /* an engine breathes the same thin air: 90 kW by the sea, 70 at 2500 m */ let load = 0, hit = 0;
    for (let i = 0; i < 6; i++) {
      const P = PTS[i], R = a.copy(r).multiplyScalar(P.r.x).addScaledVector(u, P.r.y).addScaledVector(f, -P.r.z).clone(), x = p.x + R.x, y = p.y + R.y, z = p.z + R.z, c = (T.height(x, z) + .07 - sink - y) * n.y; this.comp[i] = clamp(c, -.3, .4); if (c <= 0) continue;
      const vc = b.copy(w).cross(R).add(v).clone(), vn = vc.dot(n); const N = Math.max(0, 9200 * c + (c > .22 ? 52000 * (c - .22) : 0) - vn * (vn < 0 ? 980 : 620)); load += N; if (-vn > hit) hit = -vn;
      const fd = f.clone().addScaledVector(n, -f.dot(n)).normalize(); let sd = V().crossVectors(fd, n); if (!P.t) { const g = fd.clone(); fd.multiplyScalar(cs).addScaledVector(sd, sn); sd.multiplyScalar(cs).addScaledVector(g, -sn); }
      const vl = vc.dot(sd), vg = vc.dot(fd), av = Math.abs(vg); let lon = 0, used = 0;
      if (P.t) { const trkBoost = mpmS ? lerp(1, clamp(.82 + .35 * Math.min(1.5, mpmS.shear), .85, 1.25), pw) : 1, cap = N * lerp(1.35, 1.2 * trkBoost, pw) * lerp(1, .65, ice), eng = this.thr * Math.min(lerp(740, 850, pw), engine / 4 / Math.max(6, av)) * clamp((40 - vg) / 8), drive = clamp(eng, 0, cap), ebr = vg < 0 && vg > -3.4 && I.lt > .05 ? 0 : (1 - clamp(this.thr / .2)) * clamp((av - 1.5) / 2.5) * Math.min(160, 26 * av); /* throttle closed: the engine holds it back through the belt for as long as the clutch is in */ used = cap > 1 ? Math.min(1, drive / (cap * .85)) : 0; lon = drive - Math.sign(vg) * Math.min(av * 260, N * (.07 + pw * .07) + Math.min(N * .9, 3.5 * av + ebr) + (this.thr < .05 ? 55 : 0)); if (I.lt > .05) { const B = Math.min(N * lerp(1.7, .27 + .15 * pw, smooth(.5, 3, av)) * lerp(1, .5, ice), 2600) * I.lt; /* standing, the lugs are locked into the snow. Sliding, the stopped belt only rubs: four tested machines slowed by .23 to .52 g on packed snow, .36 in the middle (SAE 2016-01-1477) */ lon += vg > .6 ? -B : f.y > .35 ? B * clamp(-vg / .6, -1, 1) : vg > -3.4 ? -620 * I.lt : B * clamp((-3.4 - vg) / 2); } } /* the brake holds both ways: on a steep slope it is no reverse gear, and a sled that slides backwards is slowed as much as one going forwards. Steeper than about 24 degrees on packed snow a stopped belt does not hold any more, there you drive down slowly or not at all */
      else { const skiDragK = mpmS ? clamp((mpmS.skiDrag / Math.max(1, mpmS.skiLift)) / .67, .85, 1.25) : 1; lon = -Math.sign(vg) * Math.min(av * 200, N * (.06 + pw * .09 * skiDragK)); }
      const mu = (P.t ? 1 - .9 * used * used : .8) * lerp(1, .72, pw) * lerp(1, .55, ice), vs = P.t ? vl + (P.r.z - .5) * b.copy(w).cross(f).dot(sd) : vl, side = -clamp(vs * (P.t ? 2400 : 2800), -mu * N, mu * N) - (P.t ? clamp(vs * 120 * (1 + pw), -N, N) : 0); // the long belt with its lugs holds better sideways than two skis, so the front washes out first and the tail stays behind. It acts at its middle: a belt does not fight its own turning. One that drives at its limit lets go sideways, and what it then pushes up beside it grows with the slide, so the tail comes out a little and stays there
      F.addScaledVector(n, N).addScaledVector(sd, side).addScaledVector(fd, lon); const J = n.clone().multiplyScalar(N).addScaledVector(fd, lon * (lon > 0 ? .4 : .55)); tq.add(R.clone().cross(J)); tq.add(R.clone().addScaledVector(u, REST * .72).cross(sd.clone().multiplyScalar(side))); // rider weight shift keeps it flat in corners
    }
    this.load = load; if (load > 0) { if (this.airT > .25 && hit > 11.5) this.crash = 'Too much impact'; this.airT = 0; this.ground += dt; } else { this.airT += dt; this.ground = 0; }
    for (const h of HULL) { const R = a.copy(r).multiplyScalar(h.x).addScaledVector(u, h.y).addScaledVector(f, -h.z).clone(), c = T.height(p.x + R.x, p.z + R.z) - sink - p.y - R.y; if (c <= 0) continue; const vc = b.copy(w).cross(R).add(v).clone(), N = Math.max(0, 16000 * c - vc.y * 1400), J = V(-vc.x * 260, N, -vc.z * 260); F.add(J); tq.add(R.cross(J)); if (sp > 6 && u.y < .45) this.crash ||= 'Rolled the sled'; }
    if (load === 0) { const path = Math.atan2(v.y, Math.max(3, Math.hypot(v.x, v.z))), want = clamp(path * .75, -.7, .6) + .08 - I.ly * .6, at = Math.atan2(f.y, Math.hypot(f.x, f.z) * Math.sign(u.y || 1)); tq.addScaledVector(r, clamp(want - at, -1, 1) * 1500 - w.dot(r) * 900 /* the rider shifts weight to fly it along its path */).addScaledVector(V().crossVectors(u, V(0, 1, 0)), 190).addScaledVector(w, -95); } else tq.addScaledVector(V().crossVectors(u, n), 900).addScaledVector(w, -210).addScaledVector(f, this.lean * 130);
    v.addScaledVector(F, dt / M); const lr = tq.dot(r) / I3[0], lu = tq.dot(u) / I3[1], lf = tq.dot(f) / I3[2]; w.addScaledVector(r, lr * dt).addScaledVector(u, lu * dt).addScaledVector(f, lf * dt); if (w.length() > 9) w.setLength(9);
    if (load > 0 && sp < .55 && I.rt < .05 && I.lt < .05 && n.y > .8 && u.y > .7) { const k = G * n.y * dt; v.x -= k * n.x; v.y += G * dt - k * n.y; v.z -= k * n.z; /* standing still it sits in the snow and stays: what pulls it down the slope is held, it does not creep */ v.multiplyScalar(Math.exp(-22 * dt)); w.multiplyScalar(Math.exp(-14 * dt)); }
    p.addScaledVector(v, dt); const wl = w.length(); if (wl > 1e-5) q.premultiply(Q1.setFromAxisAngle(a.copy(w).divideScalar(wl), wl * dt)).normalize();
    if (parkContact(T, p, 1.08, v) > 7.5) this.crash = 'Hit an obstacle';
    T.treesNear(p.x, p.z, t => { for (const k of [.95, -.5]) { const x = p.x + f.x * k, z = p.z + f.z * k, R = .16 + t.s * .012 + .42, dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz); if (d < R && d > 1e-4 && p.y - t.y < t.s) { const nx = dx / d, nz = dz / d, vn = v.x * nx + v.z * nz; p.x += nx * (R - d); p.z += nz * (R - d); if (vn < 0) { if (vn < -7.5) this.crash = 'Hit a tree'; if (vn < -.8) this.struck = { x: t.x, z: t.z, v: -vn }; v.x -= nx * vn * 1.2; v.z -= nz * vn * 1.2; } } } });
    if (T.bergs?.length) for (const b of T.bergs) { const R = b.r * .78 + .65, dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz); if (d < R && d > 1e-4 && p.y < T.water + b.h + .5) { const nx = dx / d, nz = dz / d, vn = v.x * nx + v.z * nz; p.x += nx * (R - d); p.z += nz * (R - d); if (vn < 0) { if (vn < -6.5) this.crash = 'Hit an iceberg'; v.x -= nx * vn * 1.2; v.z -= nz * vn * 1.2; } } }
    if (T.region) { const b = T.region; p.x = clamp(p.x, b[0] + 12, b[2] - 12); p.z = clamp(p.z, b[1] + 12, b[3] - 12); } else { if (Math.abs(p.x) > 900) { p.x = clamp(p.x, -900, 900); v.x *= .5; } if (Math.abs(p.z) > 1412) { p.z = clamp(p.z, -1412, 1412); v.z *= .5; } }
    const g = T.height(p.x, p.z); if (p.y < g + .12) { p.y = g + .12; if (v.y < 0) v.y = 0; } this.over = u.y < .35 && sp < 3 ? this.over + dt : 0; if (this.over > 1.1) { const yaw = Math.atan2(f.x, -f.z); this.place(T, p.x, p.z, yaw); }
    this.rpm = damp(this.rpm, clamp(.12 + this.thr * .45 + clamp(Math.abs(vf) / 40) * .55 + (load === 0 ? this.thr * .3 : 0)), 7, dt); if (!isFinite(p.x + p.y + p.z + v.x + q.x)) this.place(T, 0, 900, Math.PI);
  }
  // The parts follow the physics: skis and rails go up and down with their contacts, the skis lie on the snow they stand on, the track runs at its own speed
  sight(dt, T) {
    const L = this.look, { f, r, p, v, comp: c } = this, k = 1 - Math.exp(-26 * dt), air = this.load <= 0, sp = v.dot(f), pw = this.sf.powder || 0, up = (o, i, x, lo, hi) => { o[i] += (clamp(x, lo, hi) - o[i]) * k; };
    up(L.comp, 0, c[0] - .09, -.10, .13); up(L.comp, 1, c[1] - .09, -.10, .13); up(L.skid, 0, (c[2] + c[3]) / 2 - .09, -.10, .16); up(L.skid, 1, (c[4] + c[5]) / 2 - .09, -.12, .18); L.steer = this.steer; L.thr = this.thr; L.brake = this.brk;
    const cs = Math.cos(this.steer), sn = Math.sin(this.steer), fx = f.x * cs + r.x * sn, fz = f.z * cs + r.z * sn, fy = f.y * cs + r.y * sn, l = Math.hypot(fx, fz) || 1; for (let i = 0; i < 2; i++) { const b = this.world(i ? .47 : -.47, 0, -1.08), x = fx / l * .32, z = fz / l * .32; up(L.tip, i, c[i] > -.02 ? Math.atan2(T.height(b.x + x, b.z + z) - T.height(b.x - x, b.z - z), .64) - Math.atan2(fy, l) : .14, -.35, .35); }
    const thr = this.thr; if (air) L.v += (thr > .05 ? (thr * 34 - L.v) * 1.6 : -L.v * .8) * dt; else L.v = damp(L.v, sp * (1 - .85 * this.brk * (sp > 1 ? 1 : 0)) + thr * (1 + 7 * pw + 9 * clamp(1 - Math.abs(sp) / 13)), 11, dt); if (this.brk > .05 && air) L.v *= Math.exp(-9 * this.brk * dt);
    const sw = clamp(Math.abs(L.v) * .012, 0, .35), fa = (sw - L.flap) * 90 - (this.fw || 0) * 9 - clamp(v.y - (this.vy0 ?? v.y), -2, 2) * 14; this.vy0 = v.y; this.fw = clamp((this.fw || 0) + fa * Math.min(dt, .03), -8, 8); L.flap = clamp(L.flap + this.fw * Math.min(dt, .03), -.25, .8); // the flap hangs and swings
    { const d = Math.min(dt, .1), go = clamp(Math.abs(sp) / 14), wet = .15 + pw * .85; L.cake = clamp(L.cake + (go * pw * .030 - (1 - pw) * go * .012) * d, .12, 1); L.dust = clamp(L.dust + (go * (wet - L.dust) * .10) * d, .1, 1); } // snow collects while it drives through deep snow and shakes off on hard snow
    L.speed = Math.abs(sp); L.rpm = this.rpm; L.sink = this.sink;
  }
  draw(dt = 0) { this.basis(); const m = this.mesh; if (m.visible !== this.live) m.visible = this.live; if (this.live) m.place(this.p, this.q, this.look, this.look.v, dt); }
  grip(k, o = V()) { this.mesh.grip(k, o); return this.world(o.x, o.y, o.z, o); } // where a hand holds the bar: 1 right, -1 left
  set visible(x) { this.live = x; this.mesh.visible = x; }
  // For the replay: what sight() worked out goes into a ring beside the game's own, NK numbers for every picture
  keep(i, n) { const L = this.look; (this.ring ||= new Float32Array(n * NK)).set([...L.comp, ...L.skid, ...L.tip, L.brake, L.v, L.flap, L.cake, L.dust, L.sink], i * NK); }
  recall(i, j, k) { const L = Object.hasOwn(this, 'look') ? this.look : this.look = look(), R = this.ring, a = (i | 0) * NK, b = (j | 0) * NK, m = o => lerp(R[a + o], R[b + o], k); if (!R || a < 0 || b < 0 || Math.max(a, b) + NK > R.length) return; for (let o = 0; o < 2; o++) { L.comp[o] = m(o); L.skid[o] = m(o + 2); L.tip[o] = m(o + 4); } L.brake = m(6); L.v = m(7); L.flap = m(8); L.cake = m(9); L.dust = m(10); L.sink = m(11); L.steer = this.steer; L.thr = this.thr; L.rpm = this.rpm; L.speed = this.speed; }
  // Marks: two skis with the line of the keel, and the belt with its paddles, all as deep as they really stand in the snow. The plume comes off the back of the track, and only as much as the track digs
  fx(X, ground, dt) {
    if (this.load <= 0) return; const L = this.look, { f, v, u, r } = this, pw = this.sf.powder || 0, ice = this.sf.ice || 0, vf = v.dot(f), s = this.speed, slip = L.v - vf, sk = L.sink, go = Math.abs(vf) * dt; this.path += vf * dt; this.gone = (this.gone || 0) + go;
    if (this.gone > .09 || this.fresh) {
      const h = this.gone / 2, st = (x, z, len, wid, dep, rim, deb, pack, tilt = 0) => { const b = this.world(x, 0, z), w = Math.hypot(f.x, f.z) || 1; ground.addStamp(b.x, b.z, f.x / w, f.z / w, len, wid, dep, rim, tilt, 0, deb, pack); }, k = 1 - .8 * ice, turn = Math.min(.05, Math.abs(L.steer) * .09), fl = Math.max(0, sk - .038) + .010;
      for (const x of [-.47, .47]) { st(x, -.72, .52 + h, .066 + turn, sk * k, .010 + pw * .045, .16 + pw * .3, .9); st(x, -.68, .46 + h, .0065, (sk + .022) * k, .003, 0, 1); }
      st(0, .56, .62 + h, .188, fl * k, .012 + pw * .06, .25 + pw * .35, .55); st(0, 1.02 - h, .10 + h, .186, (fl + .040) * k, 0, 0, .8, 10 + ((this.path / .1778 % 1) + 1) % 1); this.gone = 0; this.fresh = false;
    }
    const dig = clamp(slip / 9) * (L.thr > .04 ? 1 : 0), n = X.rate('sled', (dig * (90 + 240 * pw) + Math.abs(L.v) * (.8 + 7 * pw * L.thr)) * (1 - .7 * ice), dt), V0 = Math.abs(L.v);
    for (let i = 0; i < n; i++) { const k = Math.random(), e = (Math.random() - .5) * .34, m = i % 4, b = this.world(e, -.40 + .10 * k, 1.27 + .05 * k), up = V0 * (.05 + .17 * k * k) + dig * 1.6 * k, back = Math.max(0, slip) * (.25 + .5 * k); X.add(b.x, b.y, b.z, v.x * (.10 + .32 * k) - f.x * back + r.x * e * 3 + (Math.random() - .5) * .7, v.y * .35 + up + .25, v.z * (.10 + .32 * k) - f.z * back + r.z * e * 3 + (Math.random() - .5) * .7, m === 1 ? .5 + k * .5 : m === 3 ? .8 + k * .6 : .6 + k * .8, m === 1 ? .008 + k * .018 : m === 3 ? .10 + k * .14 : .09 + k * (.12 + .16 * pw), m === 1 ? .9 : m === 3 ? .5 : .10 + .22 * pw + .10 * dig, m === 1 ? 1 : m === 3 ? 5 : 0); }
    if (pw > .3 && s > 3) { const c = X.rate('skis', s * pw * (1 + 5 * Math.abs(L.steer)) * 1.6, dt); for (let i = 0; i < c; i++) { const sd = i % 2 ? 1 : -1, k = Math.random(), b = this.world(sd * (.47 + .05 * k), -.47 + sk, -1.35 + .3 * k); X.add(b.x, b.y, b.z, v.x * .55 + r.x * sd * (.5 + k), v.y * .3 + .5 + .9 * k, v.z * .55 + r.z * sd * (.5 + k), .35 + .35 * k, .05 + .07 * k, .16 * pw, i % 3 ? 0 : 5); } }
  }
}
