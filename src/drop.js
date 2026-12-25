// Helicopter operations: drop-off opening (landed on a bench with a guide, or hover jump from the open door), departure down the valley, and pickup at the bottom of wild/big mountains.
import * as THREE from 'three';
import { Heli, MACHINE } from './heli.js';
import { survey, wayOut } from './pad.js';
import { HeliMesh } from './render/heliMesh.js';
import { Wash } from './render/wash.js';
import { Body, at } from './pose.js';
import { RiderMesh } from './render/riderMesh.js';
import { squat, kneel, perch } from './crew.js';
import { G } from './render/shaders.js';
import { clamp, lerp, smooth, damp, wrap, DEG } from './util.js'; import { wayOff } from './cliff.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), M4 = new THREE.Matrix4(), ONE = V(1, 1, 1);
const GUIDE = { outfit: 1, wear: { top: 0, head: 0, hands: 1, pat: 0, pack: 1, mask: 1 }, size: { jw: .26, jl: .20, pw: .28, pl: .22 }, boardGfx: 0, goofy: false, angF: 15, angB: -12 };

export class HeliOps {
  constructor(game) {
    this.g = game; this.h = new Heli(7); this.mesh = new HeliMesh(game.e); this.wash = new Wash(game.e, game.sky); game.fx.wash = this.wash;
    this.phase = 'off'; this.t = 0; this.awayT = 0; this.drop = null; this.guide = null; this.gBody = new Body(); this.gPos = null;
    this.done = null; this.lifted = false; this.jumping = false; this.jumpT = 0; this.boarded = false; this.pickT = 0;
    this.v0 = V(); this.v1 = V(); this.v2 = V(); this.cPos = V(); this.cTgt = V(); this.cFov = 46;
  }
  load() { return this.mesh.load(); }
  reset() {
    this.phase = 'off'; this.h.live = false; this.mesh.visible = false; this.wash.clear(); this.done = null; this.drop = null;
    this.gPos = null; if (this.guide) { this.guide.visible = false; } this.g.mesh.visible = true;
  }
  cancel() { // quick restart or mode switch: stop any active cutscene, leave the rider ready
    if (this.phase === 'drop' || this.phase === 'hover' || this.phase === 'pickup') {
      if (this.phase === 'pickup') { this.h.live = false; this.mesh.visible = false; this.wash.clear(); this.phase = 'off'; }
      else this.release(false);
    }
    this.g.mesh.visible = true;
  }
  ensureGuide() {
    const outfit = this.g.opt?.setup?.outfit === 1 ? 3 : 1;
    if (this.guide) { if (this.guideOutfit !== outfit) { this.guideOutfit = outfit; this.guide.style({ ...GUIDE, outfit }); } return this.guide; }
    this.guideOutfit = outfit;
    const m = this.guide = new RiderMesh(this.g.e, { ...GUIDE, outfit }); m.style({ ...GUIDE, outfit }); m.board.visible = false; return m;
  }
  // start a heli drop opening at pad `d` (from T.pads)
  startDrop(d) {
    const g = this.g, T = g.T, h = this.h; if (!d) return false;
    this.load(); g.park(); g.setup(true); g.rag.on = false; g.bailT = 0; g.body.reset(); g.ground.clearTracks(); g.repN = 0; g.log.line = []; g.log.butter = null; g.out.trick = null;
    g.spawn = { x: d.x, z: d.z, h: d.h }; g.activeDrop = d; g.fromTop = true; g.rider.reset(d.x, d.z, d.h); g.rider.v.set(0, 0, 0); g.on = 'heli'; g.mesh.visible = true;
    this.drop = d; this.t = 0; this.awayT = 0; this.lifted = false; this.jumping = false; this.jumpT = 0; this.done = null;
    const P = d.pad, F = [Math.sin(d.h), -Math.cos(d.h)], R = [-F[1], F[0]], hover = !!P.hover;
    this.phase = hover ? 'hover' : 'drop';
    h.place(T, P.x, P.z, P.yaw, hover ? 1.9 : 0, .70); h.door = hover ? 1 : 0; h.lamps = 1; h.landing = 1; h.spin = 1;
    // pre-warm the rotor wash so snow is already billowing around the skids on frame 1
    this.wash.clear(); const pw = T.surface(P.x, P.z, this.sf ||= {}).powder ?? .8; for (let i = 0; i < 14; i++) this.wash.step(1 / 24, T, h, g.fx.wind, pw);
    if (!hover) {
      const gx = d.x + R[0] * 1.48 + F[0] * .12, gz = d.z + R[1] * 1.48 + F[1] * .12;
      this.gPos = { x: gx, z: gz, face: Math.atan2(P.x - gx, -(P.z - gz)), up: 0 };
      const gm = this.ensureGuide(); gm.body.visible = true; gm.board.visible = false;
    } else { this.gPos = null; if (this.guide) this.guide.visible = false; }
    // set initial camera cleanly
    this.aimCam(0, true); g.e.cut = true; g.hooks.drop?.(true); return true;
  }
  // start a pickup ride back up at the bottom of the mountain
  startPickup(onDone) {
    const g = this.g, T = g.T, h = this.h; this.load();
    const H = g.here, spot = g.clearSpot(clamp(H.x, -440, 440), clamp(H.z, -985, -920), 2), ht = (x, z) => T.height(x, z);
    let best = null;
    for (const [ox, oz, yw] of [[-4.5, 1.5, Math.PI / 2], [4.5, 1.5, -Math.PI / 2], [-5.5, 3.5, Math.PI / 2], [5.5, 3.5, -Math.PI / 2], [0, 5.5, Math.PI / 2]]) {
      const px = clamp(spot.x + ox, -460, 460), pz = clamp(spot.z + oz, -985, -900), q = survey(ht, px, pz, yw);
      const cost = Math.abs(q.roll) * .15 + Math.abs(q.pitch) * .18 + q.bumps * 3 + Math.max(0, .6 - q.tail) * 3 + Math.max(0, 1.4 - q.disc) * 2;
      if (!best || cost < best.cost) best = { px, pz, yaw: yw, ...q, cost };
    }
    const px = best.px, pz = best.pz, py = T.height(px, pz), yaw = best.yaw, hang = Math.abs(best.roll) > 6.5 || Math.abs(best.pitch) > 5.5 || best.bumps > .22 || best.tail < .25 || best.disc < .7;
    this.drop = { x: spot.x, z: spot.z, h: 0, pad: { x: px, z: pz, y: py, yaw, hover: hang } };
    this.phase = 'pickup'; this.t = 0; this.pickT = 0; this.boarded = false; this.done = onDone; this.gPos = null; if (this.guide) this.guide.visible = false;
    g.park(); g.rider.reset(spot.x, spot.z, 0); g.rider.v.set(0, 0, 0); g.on = 'heli'; g.mesh.visible = true; g.body.reset();
    // spawn the AS350 flying in from 220 m down-valley
    const s = Math.PI + .35, ax = px - Math.sin(s) * 220, az = pz + Math.cos(s) * 220, ay = Math.max(py + 36, T.height(ax, az) + 18);
    h.fly(T, V(ax, ay, az), V(Math.sin(s) * 32, -2.5, -Math.cos(s) * 32), s); h.door = 0; h.lamps = 1; h.landing = 1; h.spin = 1;
    h.give({ k: 'come', x: px, z: pz, y: py, yaw, dec: 1.9, light: .55, hang, over: hang ? 1.8 : undefined });
    this.wash.clear(); this.aimCam(0, true); g.e.cut = true;
  }
  // player pressed A or pushed stick forward to skip / drop in immediately
  skip(push = false) {
    if (this.phase === 'drop') {
      if (!this.lifted) this.liftoff();
      this.release(push);
    } else if (this.phase === 'hover') {
      if (!this.jumping) { this.jumping = true; this.jumpT = 0; }
    } else if (this.phase === 'pickup') {
      const cb = this.done; this.done = null; this.phase = 'off'; this.h.live = false; this.mesh.visible = false; this.wash.clear(); this.g.mesh.visible = true; cb?.();
    }
  }
  liftoff() {
    if (this.lifted || !this.drop) return; this.lifted = true; const d = this.drop, h = this.h;
    h.give({ k: 'lift', y: h.p.y + 1.9, then: { k: 'go', ...wayOut(this.g.T, d), turn: 4.5, till: 34, then: { k: 'gone' } } });
  }
  // hand control seamlessly back to normal riding while the AS350 keeps flying down into the valley
  release(push = false) {
    const g = this.g, d = this.drop; if (!d) return;
    if (this.phase === 'drop') {
      g.morph(); g.on = 'board'; const R = g.rider; R.reset(d.x, d.z, push ? d.h : wayOff(g.T, d.x, d.z, d.h, g.opt.setup.goofy, true)); if (push) g.roll(); else R.camF.set(Math.sin(d.h), 0, -Math.cos(d.h)); /* left alone he stays where the guide let go of him: on his edge, the board across the hill */
      g.body.reset(); g.cam.snap = true; g.glide(); this.phase = 'away'; this.awayT = 0;
    } else if (this.phase === 'hover') {
      const h = this.h, R = g.rider, T = g.T;
      M4.compose(h.p, h.q, ONE); const bPos = V(-1.70, .28, .02).applyMatrix4(M4), out = V(-1, 0, 0).transformDirection(M4);
      g.morph(); g.on = 'board'; R.reset(bPos.x, bPos.z, d.h);
      // launch directly into real air physics from the hovering door sill
      R.p.copy(bPos); R.c.copy(bPos).addScaledVector(UP, .92); R.mode = 'air'; R.airT = 0; R.airH = Math.max(.4, bPos.y - T.height(bPos.x, bPos.z)); R.tLand = .5;
      R.v.set(out.x * 2.1 + Math.sin(d.h) * 1.4, -.3, out.z * 2.1 - Math.cos(d.h) * 1.4); R.speed = R.v.length();
      h.give({ k: 'go', ...wayOut(T, d), turn: 4, till: 34, then: { k: 'gone' } });
      g.body.reset(); g.cam.snap = true; g.glide(); this.phase = 'away'; this.awayT = 0;
    }
  }
  // called during g.on === 'heli' (replaces ride/roam for this frame)
  frame(dt, I, real) {
    const g = this.g, T = g.T, h = this.h, d = this.drop, t = G.uTime.value; dt = Math.max(dt, .0005); this.t += dt;
    if (this.phase === 'drop') {
      if (!this.lifted && this.t >= .95) this.liftoff();
      const up = smooth(3.6, 5.1, this.t), wv = this.wash.at(d.x, T.height(d.x, d.z) + .6, d.z, this.v0).length(), wind = clamp(wv / 16);
      const duck = clamp(smooth(0, .4, this.t) * (1 - smooth(2.6, 4.0, this.t)) * (.55 + .45 * wind));
      const S = g.opt.setup, eye = this.v1.copy(h.p).addScaledVector(UP, 1.4);
      const pose = squat(g.body, { x: d.x, z: d.z, face: d.h, goofy: S.goofy, angF: S.angF, angB: S.angB, up, duck, wind, eye }, T, dt, t);
      g.mesh.apply(pose, t, wv); this.fxSee(d.x, T.height(d.x, d.z) + .7, d.z);
      if (this.gPos) this.poseGuide(dt, t, wind, eye, pose);
      this.aimCam(dt, false); g.focus.set(d.x, T.height(d.x, d.z) + .9, d.z);
      if (this.t >= 5.25 || (this.t > .45 && I.ly > .65)) this.release(I.ly > .65);
    } else if (this.phase === 'hover') {
      if (!this.jumping && (this.t >= 3.0 || (this.t > .35 && I.ly > .55))) { this.jumping = true; this.jumpT = 0; }
      if (this.jumping) this.jumpT += dt;
      const push = this.jumping ? clamp(this.jumpT / .34) : 0, S = g.opt.setup;
      M4.compose(h.p, h.q, ONE);
      const eye = this.v1.set(d.x + Math.sin(d.h) * 28, T.height(d.x + Math.sin(d.h) * 28, d.z - Math.cos(d.h) * 28), d.z - Math.cos(d.h) * 28);
      const pose = perch(g.body, M4, { goofy: S.goofy, angF: S.angF, angB: S.angB, push, eye }, dt, t);
      g.mesh.apply(pose, t, 14); this.fxSee(h.p.x, h.p.y, h.p.z);
      this.aimCam(dt, false); g.focus.copy(h.p);
      if (this.jumping && this.jumpT >= .34) this.release(true);
    } else if (this.phase === 'pickup') {
      const dist = h.p.distanceTo(this.v2.set(d.x, T.height(d.x, d.z), d.z));
      if (!this.boarded) {
        const wv = this.wash.at(d.x, T.height(d.x, d.z) + .6, d.z, this.v0).length(), wind = clamp(wv / 16);
        const S = g.opt.setup, face = Math.atan2(h.p.x - d.x, -(h.p.z - d.z)), up = 1 - smooth(38, 12, dist), duck = smooth(24, 6, dist) * (.45 + .55 * wind);
        const pose = squat(g.body, { x: d.x, z: d.z, face, goofy: S.goofy, angF: S.angF, angB: S.angB, up, duck, wind, eye: h.p }, T, dt, t);
        g.mesh.apply(pose, t, wv); this.fxSee(d.x, T.height(d.x, d.z) + .7, d.z);
        if (h.job.k === 'sit' || (h.job.k === 'hover' && h.t - h.job.t0 > .8) || this.t > 14) {
          this.pickT += dt; h.door = clamp(this.pickT / .55);
          if (this.pickT > 1.05) {
            this.boarded = true; this.pickT = 0; g.mesh.visible = false;
            h.give({ k: 'lift', y: h.p.y + 18, up: 3.5, then: { k: 'go', dir: 0, v: 36, clear: 40 } });
          }
        }
      } else {
        this.pickT += dt; h.door = clamp(1 - this.pickT / .45); this.fxSee(h.p.x, h.p.y, h.p.z);
        if (this.pickT > 2.3) {
          const cb = this.done; this.done = null; this.phase = 'off'; this.h.live = false; this.mesh.visible = false; this.wash.clear(); g.mesh.visible = true; cb?.(); return;
        }
      }
      this.aimCam(dt, false); g.focus.copy(this.boarded ? h.p : this.v2);
    }
  }
  fxSee(x, y, z) { this.g.fx.du.uSee.value.set(x, y, z); }
  poseGuide(dt, t, wind, eye, rPose) {
    const gm = this.guide, gp = this.gPos; if (!gm || !gp) return;
    const T = this.g.T, sign = smooth(.35, .85, this.t) * (1 - smooth(1.8, 2.4, this.t)), up = smooth(3.8, 5.1, this.t);
    const duck = smooth(1.2, 1.9, this.t) * (1 - smooth(2.8, 3.6, this.t)) * (.35 + .65 * wind);
    const face = gp.face + wrap((this.drop?.h ?? 0) - gp.face) * smooth(3.0, 4.4, this.t);
    const pose = kneel(this.gBody, { x: gp.x, z: gp.z, face, up, duck, sign, pat: 0, eye, wind, side: 1 }, T, dt, t);
    gm.apply(pose, t, wind * 14); gm.outdoors(dt, T, this.g.fx, null);
  }
  aimCam(dt, snap) {
    const g = this.g, T = g.T, c = g.e.cam, h = this.h, d = this.drop; if (!d) return;
    const F = [Math.sin(d.h), -Math.cos(d.h)], R = [-F[1], F[0]], ry = T.height(d.x, d.z);
    if (this.phase === 'drop') {
      // arc cleanly around the rider's left: start low in front-side showing crouching rider + guide + AS350 on bench, then swing behind as the heli plunges down the face
      const k = smooth(1.9, 4.7, this.t), a = lerp(-.82, -2.92, k), dist = lerp(6.6, 5.1, k), ca = Math.cos(a), sa = Math.sin(a);
      const px = d.x + (F[0] * ca + R[0] * sa) * dist, pz = d.z + (F[1] * ca + R[1] * sa) * dist;
      const py = Math.max(T.height(px, pz) + .9, lerp(ry + .25, ry + 2.15, k));
      this.v0.set(px, py, pz);
      const hx = lerp(h.p.x, d.x + F[0] * 14, smooth(3.6, 5.2, this.t)), hz = lerp(h.p.z, d.z + F[1] * 14, smooth(3.6, 5.2, this.t));
      const hy = lerp(h.p.y + 1.15, T.height(hx, hz) + .6, smooth(3.6, 5.2, this.t));
      this.v1.set(lerp(d.x, hx, .46), lerp(ry + .85, hy, .44), lerp(d.z, hz, .46));
      this.cFov = lerp(44, 52, k);
    } else if (this.phase === 'hover') {
      M4.compose(h.p, h.q, ONE);
      const p = V(-4.8, .9, 2.8).applyMatrix4(M4), tgt = V(-1.0, .6, -.3).applyMatrix4(M4);
      p.y = Math.max(p.y, T.height(p.x, p.z) + .5); this.v0.copy(p); this.v1.copy(tgt); this.cFov = 48;
    } else if (this.phase === 'pickup') {
      const px = d.x + 5.8, pz = d.z + 4.4, py = Math.max(T.height(px, pz) + 1.3, ry + 1.6);
      this.v0.set(px, py, pz);
      if (this.boarded) this.v1.copy(h.p).addScaledVector(UP, 1.0);
      else this.v1.set(lerp(d.x, h.p.x, .55), lerp(ry + .9, h.p.y + 1.0, .55), lerp(d.z, h.p.z, .55));
      this.cFov = clamp(46 - smooth(60, 220, this.v0.distanceTo(h.p)) * 18, 28, 48);
    }
    if (snap) { this.cPos.copy(this.v0); this.cTgt.copy(this.v1); }
    else { const a = 1 - Math.exp(-dt * 4.5); this.cPos.lerp(this.v0, a); this.cTgt.lerp(this.v1, a); }
    c.position.copy(this.cPos); c.up.copy(UP); c.lookAt(this.cTgt);
    if (Math.abs(c.fov - this.cFov) > .02) { c.fov = this.cFov; c.updateProjectionMatrix(); }
  }
  // called every non-paused frame: steps physics, rotor wash, snow grains, mesh, and lingering guide
  update(dt) {
    const g = this.g, T = g.T, h = this.h;
    if (this.phase === 'off') return;
    if (this.phase === 'away') {
      this.awayT += dt; if (h.door > 0) h.door = Math.max(0, h.door - dt * 1.4);
      if (this.awayT > 34 || h.p.distanceTo(g.focus) > 1200) {
        h.live = false; this.mesh.visible = false; this.wash.clear();
        if (this.guide && (!this.gPos || Math.hypot(g.focus.x - this.gPos.x, g.focus.z - this.gPos.z) > 95)) { this.guide.visible = false; this.gPos = null; this.phase = 'off'; }
        else if (!this.gPos) this.phase = 'off';
      }
    }
    if (h.live && dt > 0) {
      h.wind.copy(g.fx.wind); h.step(dt, T);
      const pw = T.surface(h.p.x, h.p.z, this.sf ||= {}).powder ?? .8;
      this.wash.step(dt, T, h, g.fx.wind, pw);
      this.wash.grains(dt, T, g.fx, g.e.cam.position);
      this.mesh.draw(h, g.e.cam, h.ground, G.uTime.value);
    } else if (!h.live && this.wash.amt > .005 && dt > 0) {
      this.wash.step(dt, T, null, g.fx.wind, .8);
    }
    if (this.phase === 'away' && this.gPos && this.guide) {
      const dist = Math.hypot(g.focus.x - this.gPos.x, g.focus.z - this.gPos.z);
      if (dist > 95) { this.guide.visible = false; this.gPos = null; if (!h.live) this.phase = 'off'; }
      else {
        this.t += dt; const eye = this.v1.copy(g.focus);
        const pose = kneel(this.gBody, { x: this.gPos.x, z: this.gPos.z, face: this.drop?.h || 0, up: 1, duck: 0, sign: 0, pat: 0, eye, wind: clamp(this.wash.power * .6), side: 1 }, T, Math.max(dt, .001), G.uTime.value);
        this.guide.apply(pose, G.uTime.value, 2); this.guide.outdoors(dt, T, g.fx, null);
      }
    }
  }
}
