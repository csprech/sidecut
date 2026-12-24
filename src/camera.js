// Cameras: physical follow-cam behaviour (weight, lag, terrain avoidance), replay orbit and the editor's free camera.
import { Vector3 as V3 } from 'three';
import { clamp, lerp, damp, smooth, wrap } from './util.js';
export const VIEWS = [
  { name: 'Follow', d: 3.05, h: .62, fov: 62, side: 0, aim: .30, lag: 9, air: .75 },
  { name: 'Filmer', d: 3.1, h: .25, fov: 82, side: .9, aim: .35, lag: 9 },
  { name: 'Wide', d: 7.2, h: 2.1, fov: 56, side: 0, aim: .5, lag: 5 },
  { name: 'Helmet', fov: 92 },
];
const a = new V3(), b = new V3(), c = new V3(), UP = new V3(0, 1, 0);
export class FollowCam {
  constructor(cam) { this.cam = cam; this.view = 0; this.dir = new V3(0, 0, -1); this.pos = new V3(); this.look = new V3(); this.pitch = -.2; this.fov = 60; this.t = 0; this.snap = true; this.shake = 0; this.dip = this.dipV = 0; this.up = new V3(0, 1, 0); this.fovK = 1; this.yaw = 0; this.sd = this.om = 0; this.was = new V3(); }
  // S: {c, v, camF, mode, landT, airH, speed, headP, headF, headU}
  update(S, T, dt, orbit = 0) {
    const cam = this.cam, V = VIEWS[this.view]; this.t += dt; const air = S.mode === 'air', sp = S.speed;
    if (V.name === 'Helmet') { this.up.lerp(S.headU, this.snap ? 1 : 1 - Math.exp(-14 * dt)).normalize(); this.look.lerp(S.headF, this.snap ? 1 : 1 - Math.exp(-12 * dt)).normalize(); cam.position.copy(S.headP).addScaledVector(this.look, .16); cam.up.copy(this.up); cam.lookAt(a.copy(cam.position).add(this.look)); this.setFov(V.fov, dt); cam.up.copy(UP); this.snap = false; this.pos.copy(cam.position); return; }
    const k = this.snap ? 1 : 1 - Math.exp(-(air ? 1.6 : lerp(2.2, 4.2, clamp(sp / 12))) * dt); { const p = this.was, o = this.snap ? 0 : clamp((p.x * S.camF.z - p.z * S.camF.x) / Math.max(.004, dt), -1.6, 1.6); this.om = this.snap ? 0 : damp(this.om, air ? 0 : o, 2.6, dt); p.copy(S.camF); this.sd = this.snap ? 0 : damp(this.sd, air && !V.side ? .80 * Math.max(smooth(.9, 3.2, S.airH || 0), smooth(.55, 1.25, S.hang || 0)) * (S.sideK ?? 1) : 0, air ? 2.6 : 1.1, dt); } /* the filmer looks into the turn, and in a big air drifts out to the rider's open side so the landing is not behind them */ this.dir.lerp(S.camF, k).normalize(); a.copy(this.dir); if (orbit) a.applyAxisAngle(UP, orbit);
    const slope = clamp(Math.asin(clamp(S.v.y / Math.max(4, sp), -1, 1)), -.62, .10); this.pitch = this.snap ? slope : damp(this.pitch, air ? Math.min(this.pitch, -.16) : slope, air ? .8 : 2.2, dt);
    const far = V.d * (S.far || 1) * (1 + smooth(.8, 5, S.airH || 0) * (air ? V.air ?? .34 : 0) + clamp(sp / 34) * .16), cp = Math.cos(this.pitch), s = Math.sin(this.pitch);
    b.copy(S.c).addScaledVector(a, -far * cp); b.y += V.h * (S.far || 1) - s * far; b.addScaledVector(c.set(-a.z, 0, a.x), V.side * (S.sideK ?? 1) + this.sd); // desired
    // Off the snow the camera is slow to go up and slow to come down, the way a filmer riding behind is: you see the rider climb out of the frame's middle, hang, and drop back onto the snow
    if (this.snap) { this.pos.copy(b); this.dip = this.dipV = 0; } else { const y0 = this.pos.y; this.pos.addScaledVector(S.v, dt); if (air) this.pos.y = y0 + S.v.y * dt * .42; const h = 1 - Math.exp(-V.lag * dt), vy = 1 - Math.exp(-(air ? 2.4 : 6.5) * dt); this.pos.x += (b.x - this.pos.x) * h; this.pos.z += (b.z - this.pos.z) * h; this.pos.y += (b.y - this.pos.y) * vy; }
    // keep above the snow and keep the rider in view over rollers and lips
    let lift = Math.max(0, T.height(this.pos.x, this.pos.z) + .55 - this.pos.y); for (const f of [.3, .55, .8]) { const x = lerp(this.pos.x, S.c.x, f), z = lerp(this.pos.z, S.c.z, f), y = lerp(this.pos.y, S.c.y, f), need = T.height(x, z) + .3 - y; if (need > 0) lift = Math.max(lift, need / (1 - f)); } this.lift = this.snap ? lift : Math.max(damp(this.lift || 0, lift, lift > (this.lift || 0) ? 14 : 3, dt), Math.max(0, T.height(this.pos.x, this.pos.z) + .3 - this.pos.y));
    c.copy(S.c).addScaledVector(a, .9 + clamp(sp / 25) * 1.6); c.y += V.aim + s * 1.2 - .25; { const o = this.om * .42; c.x -= a.z * o; c.z += a.x * o; } if (this.snap) this.look.copy(c); else { const y0 = this.look.y; this.look.addScaledVector(S.v, dt); if (air) this.look.y = y0 + S.v.y * dt * .7; this.look.lerp(c, 1 - Math.exp(-(air ? 4.2 : 7) * dt)); }
    this.shake = damp(this.shake, 0, 6, dt); const j = (clamp((sp - 9) / 26) * .012 + this.shake * .05) * (air ? .4 : 1), t = this.t; { const h = Math.min(dt, .04); this.dipV -= (this.dip * 95 + this.dipV * 13) * h; this.dip = clamp(this.dip + this.dipV * h, -.45, .2); } cam.position.copy(this.pos); cam.position.y += Math.max(this.dip, T.height(this.pos.x, this.pos.z) + .3 - this.pos.y - (this.lift || 0)) + (this.lift || 0) + Math.sin(t * 23) * j; cam.position.x += Math.sin(t * 17.3) * j * .7;
    cam.up.copy(UP); cam.lookAt(this.look); cam.rotateZ(-this.om * .028 + Math.sin(t * .9) * .0035 + Math.sin(t * 13) * j * .12); this.setFov(V.fov + clamp((sp - 6) / 26) * 13, dt); this.snap = false;
  }
  hit(v) { this.shake = clamp(v / 10); this.dipV = -Math.min(7, v * .62); } // the ground stops the rider, then the camera
  setFov(f, dt) { f = clamp(f * this.fovK, 24, 118); this.fov = this.snap ? f : damp(this.fov, f, 3, dt); if (Math.abs(this.cam.fov - this.fov) > .01) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); } }
}
export class WalkCam { // on foot: you turn it, it drifts in behind you while you walk
  constructor(cam) { this.cam = cam; this.yaw = 0; this.pitch = -.2; this.d = 3.6; this.at = new V3(); this.snap = true; this.fovK = 1; this.free = 0; }
  turn(x, y) { this.yaw += x; this.pitch = clamp(this.pitch + y, -1.25, .55); this.free = 1.6; }
  update(p, W, T, dt) {
    const n = this.snap; this.snap = false; this.free -= dt; if (W.speed > .5 && this.free < 0) this.yaw += wrap(W.yaw - this.yaw) * (1 - Math.exp(-.9 * clamp(W.speed / 3) * dt)); this.d = n ? (W.tool ? 4.7 : 3.7) : damp(this.d, W.tool ? 4.7 : 3.7, 3, dt); a.copy(p); a.y += W.tool ? .95 : 1.25; if (n) this.at.copy(a); else { this.at.x = damp(this.at.x, a.x, 16, dt); this.at.y = damp(this.at.y, a.y, 7, dt); this.at.z = damp(this.at.z, a.z, 16, dt); }
    const cp = Math.cos(this.pitch), sd = this.sd = n ? (W.tool ? .95 : .38) : damp(this.sd, W.tool ? .95 : .38, 4, dt), sx = -Math.cos(this.yaw) * sd, sz = -Math.sin(this.yaw) * sd; b.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp); let d = this.d, up = 0; c.copy(this.at).addScaledVector(b, -d); c.x -= sx; c.z -= sz; for (const f of [.35, .6, .8, 1]) { const y = lerp(this.at.y, c.y, f), g = T.height(lerp(this.at.x, c.x, f), lerp(this.at.z, c.z, f)) + .35 - y; if (g > 0) up = Math.max(up, g / f); } this.up = n ? up : damp(this.up || 0, up, up > (this.up || 0) ? 14 : 4, dt); c.y += this.up; c.y = Math.max(c.y, T.height(c.x, c.z) + .28);
    const cam = this.cam; cam.position.copy(c); cam.up.copy(UP); cam.lookAt(a.copy(this.at).addScaledVector(b, 2.4 + (sd - .38) * 4)); const f = 58 * this.fovK; cam.fov = n ? f : damp(cam.fov, f, 5, dt); cam.updateProjectionMatrix();
  }
}
export class FreeCam {
  constructor(cam) { this.cam = cam; this.p = new V3(); this.yaw = 0; this.pitch = -.35; this.v = new V3(); }
  from(cam) { this.p.copy(cam.position); cam.getWorldDirection(a); this.yaw = Math.atan2(a.x, -a.z); this.pitch = Math.asin(clamp(a.y, -1, 1)); this.v.set(0, 0, 0); }
  dir(o = a) { return o.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }
  move(f, r, u, spd, dt, T, min = .8) { const d = this.dir(new V3()), s = new V3(Math.cos(this.yaw), 0, Math.sin(this.yaw)); b.set(0, 0, 0).addScaledVector(d, f).addScaledVector(s, r); b.y += u; b.multiplyScalar(spd); this.v.lerp(b, 1 - Math.exp(-9 * dt)); this.p.addScaledVector(this.v, dt); this.p.x = clamp(this.p.x, -900, 900); this.p.z = clamp(this.p.z, -1400, 1500); this.p.y = Math.max(this.p.y, T.height(this.p.x, this.p.z) + min); }
  turn(dx, dy) { this.yaw += dx; this.pitch = clamp(this.pitch + dy, -1.5, 1.35); }
  apply(fov = 60, dt = .016) { const c = this.cam; c.position.copy(this.p); c.up.copy(UP); c.lookAt(b.copy(this.p).add(this.dir())); if (Math.abs(c.fov - fov) > .05) { c.fov = damp(c.fov, fov, 8, dt); c.updateProjectionMatrix(); } }
}
