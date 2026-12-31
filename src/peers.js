// The others on the mountain: each rides here as he rides over there, a moment later. Out of what comes over the net (stream.js) this makes a figure, tracks, spray, a shadow, a shovel, a snowmobile and the marks of a fall.
// Nobody bumps into anybody: two people who see each other a tenth of a second late cannot meet fairly.
import * as THREE from 'three'; import { Stream, AIR, BAIL, SLED } from './stream.js'; import { PN, RS, ROW, KIND, unpack } from './wire.js'; import { PeerMesh, NEAR, MID } from './render/peerMesh.js'; import { firstDraw } from './render/firstDraw.js'; import { at, J } from './pose.js'; import { Sled } from './sled.js'; import { Works } from './foot.js'; import { clamp, lerp, smooth, damp } from './util.js'; import { defaultSetup } from './physics.js'; import { cleanLook } from './wear.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), S = PN, DENTS = [['pelvis', .13, .17], ['neck', .13, .15], ['crown', .1, .18], ['wrL', .05, .05], ['wrR', .05, .05], ['elL', .06, .06], ['elR', .06, .06], ['knL', .1, .10], ['knR', .1, .10], ['anL', .08, .07], ['anR', .08, .07]].map(([k, r, w]) => [J.indexOf(k) * 3, r, w]);
const row = new Float32Array(ROW);

export class Peer {
  constructor(peers, info) {
    const g = this.g = peers.g; this.peers = peers; this.id = info.id; this.s = new Stream((x, z) => g.T.height(x, z)); this.shown = 0; this.d = 1e9; this.hidden = false; this.muted = false; this.head = V(); this.t = 0; this.sf = {}; this.info(info);
    this.P = { mode: 'ground', c: V(), v: V(), f: V(0, 0, -1), r: V(1, 0, 0), n: V(0, 1, 0), p: V(), camF: V(0, 0, -1), u: V(0, 1, 0), sf: this.sf, speed: 0, edge: 0, slip: 0, carveG: 0, landT: 9, landImpact: 0, airH: 0, sw: 1, sup: 0, dive: 0, pit: 0, yawRate: 0, press: 0, setup: this.look };
    const fx = g.fx, own = this.fx = Object.create(fx); own.acc = {}; own.du = { uSee: { value: V() } }; own.tmp = [V(), V(), V()]; own.add = (...a) => fx.add(...a); own.soft = 0; own.turn = { f: V(), on: false }; own.k = fx.k; // the same spray as yours, counted for him alone
    this.trk = { ground: { addStamp: (...a) => g.ground.addStamp(...a) }, T: g.T, sink: 0, pitY: 0 }; this.lastP = V(1e9); this.owed = 0; this.dust = 0; this.steps = [0, 0];
  }
  info(r) { this.name = r.name; this.off = !!r.off; this.rtt = r.rtt || 0; const k = JSON.stringify(r.look || {}); if (k !== this.lookK) { this.lookK = k; this.look = { ...defaultSetup, ...cleanLook(r.look) }; if (this.P) this.P.setup = this.look; this.fresh = true; } }
  get goofy() { return !!this.look.goofy; }
  hear(b, i, now) { const o = unpack(b, row, i); if (o) this.s.add(o, row, now, 0); }
  dress() { this.fresh = false; if (!this.mesh) this.mesh = this.peers.figure(this.look); this.mesh.style(this.look); }
  // ---- one picture. now: the room's time, dt: real seconds
  frame(now, dt, cam, world, awake) {
    const s = this.s, g = this.g, R = s.row, P = this.P; this.t += dt; const on = s.seek(now, dt) && s.world === world && !this.hidden; this.here = on && s.gone < 4; /* no news for a while: he fades */ const want = this.here && awake ? 1 : 0; this.shown = s.cut && want ? Math.max(.4, this.shown) : damp(this.shown, want, want ? 9 : 5, dt); if (s.cut) { this.lastP.set(1e9, 0, 0); this.trk.sink = this.trk.pitY = 0; this.trk.trail?.lift(); this.was = null; }
    if (!on || this.shown < .02) { this.hide(); return; } if (this.fresh && !(this.t - this.worn < 3) && this.peers.may()) { this.worn = this.t; this.dress(); } const m = this.mesh; if (!m) { this.fill(R, P); return; } if (!m.ready) { m.ready = this.peers.built(m); this.fill(R, P); return; } if (m.job) m.work(3);
    this.fill(R, P); const mode = P.mode; this.d = cam.position.distanceTo(P.c); const in_ = m.show(R, dt, P.speed, this.d, cam); m.gone.value = Math.max(m.gone.value, 1 - this.shown); m.u.uDust.value = damp(m.u.uDust.value || .3, clamp(.24 + (P.sf.powder || 0) * .3 + (mode === 'bail' ? .3 : 0)), .4, dt); m.bu.uCake.value = damp(m.bu.uCake.value, clamp(.30 + (P.sf.powder || 0) * .5), .5, dt); if (this.d < 150 && awake) m.outdoors(dt, g.T, this.fx, mode === 'ground' ? P : null);
    this.tools(R, P, dt, cam, in_); if (dt > 0 && awake && s.gone < .3) { this.marks(R, P, dt); if (this.d < 120) g.fx.drift.follow(g.T, this, P.c, dt); } at(R, 'crown', this.head);
  }
  fill(R, P) {
    const g = (v, o) => v.set(R[S + o], R[S + o + 1], R[S + o + 2]); g(P.c, 1); g(P.v, 4); g(P.f, 7); g(P.r, 10); g(P.n, 13); g(P.p, 16); g(P.camF, 27); P.u.copy(P.n); P.mode = KIND[this.s.mode]; P.speed = P.v.length(); P.edge = R[S + 19]; P.slip = R[S + 20]; P.carveG = R[S + 21]; P.landT = R[S + 22]; P.landImpact = R[S + 23]; P.sf.powder = R[S + 24]; P.sf.ice = R[S + 25]; P.airH = R[S + 30]; P.sw = R[S + 31] < 0 ? -1 : 1; P.load = R[S + 32]; P.sup = R[S + 46]; P.dive = P.pit = 0; P.lean = R[S + 47]; P.pit = R[S + 47]; P.yawRate = R[S + 48]; P.press = R[S + 49]; at(R, 'crown', this.head);
    if (P.mode === 'ground' || P.mode === 'rail' || P.mode === 'air') { P.landT = this.s.landed ? 0 : Math.max(.2, P.landT); }
  }
  // what the board, the body, the boots or the machine leave in the snow, and what they throw up
  marks(R, P, dt) {
    const g = this.g, near = this.d < 90, mode = P.mode; if (g.water.on) { this.water ||= Object.create(g.water); if (this.water.touch(P, dt, this.fx)) { this.trk.trail?.lift(); return; } }
    if (mode !== 'ground') this.trk.trail?.lift();
    if (mode === 'ground') { if (near) this.fx.rider(P, dt); const gone = this.lastP.distanceTo(P.p); if (gone > 60 || this.s.landed) this.lastP.copy(P.p); if (gone > .36 || this.s.landed) { this.lastP.copy(P.p); g.T.height(P.p.x, P.p.z); g.track.call(this.trk, P, dt); } }
    else if (mode === 'rail') { if (near) this.fx.rider(P, dt); } else if (mode === 'bail') this.lie(R, P, dt); else if (mode === 'foot') this.walk(R, P, dt); else if (mode === 'sled' && this.sled) { if (this.d < 200) this.sled.fx(this.fx, g.ground, dt); }
  }
  lie(R, P, dt) { // the marks of a fall, from where the joints are; a cloud where the body hits
    const T = this.g.T, V_ = this.s.v, G = this.g.ground, pw = T.surface(R[0], R[2], this.dsf ||= {}).powder || 0, thin = smooth(0, .25, T.depthAt(R[0], R[2])); this.owed += dt; this.dust = Math.max(0, this.dust - dt); const vy = V_[1], hit = this.vy !== undefined ? Math.max(0, vy - this.vy) : 0; this.vy = vy; if (hit > 2 && this.dust <= 0 && R[1] - T.height(R[0], R[2]) < .5 && this.d < 90) { this.dust = .06 + .12 * (1 - Math.min(1, pw * 2)); this.fx.burst({ x: R[0], y: R[1] - .1, z: R[2] }, P.n, V(), clamp(hit / 14) * (.3 + .4 * Math.min(1, pw * 2)), pw); } if (this.owed < 1 / 40 || this.d > 200) return; const step = this.owed; this.owed = 0;
    for (const [i, r, w] of DENTS) { const over = R[i + 1] - T.height(R[i], R[i + 2]) - r; if (over > .035) continue; const vx = V_[i], vz = V_[i + 2], v = Math.hypot(vx, vz), dx = v > .2 ? vx / v : 0, dz = v > .2 ? vz / v : 1, go = clamp(v / 4), k = (1 - clamp(over / .035) * .6) * thin; if (v < .25 && this.calm > .5) continue; G.addStamp(R[i], R[i + 2], dx, dz, Math.max(w * 1.1, Math.min(.5, v * step)), w, lerp(.010 + go * .012, .085 + w * .35, clamp(pw * 1.5)) * k, lerp(.006 + go * .02, .03 + go * .05, clamp(pw * 1.5)) * k, 0, 0, clamp(.25 + go * .7), .35, dx, dz, go * .6); }
    this.calm = Math.hypot(V_[0], V_[2]) < .25 ? (this.calm || 0) + step : 0;
  }
  walk(R, P, dt) { // a print where each boot comes down
    const T = this.g.T; if (this.d > 120) return; ['anL', 'anR'].forEach((k, s) => { const i = J.indexOf(k) * 3, h = R[i + 1] - T.height(R[i], R[i + 2]), low = h < .19, v = Math.hypot(this.s.v[i], this.s.v[i + 2]); if (low && v < .8 && !this.steps[s]) { this.steps[s] = 1; const f = P.f, pw = P.sf.powder || 0; this.g.ground.addStamp(R[i] + f.x * .06, R[i + 2] + f.z * .06, f.x, f.z, .145, .052, .014 + pw * .15, .010 + pw * .035, 0, 0, .35 + pw * .3, .8); this.peers.step?.(this, pw); } else if (h > .23 || v > 1.4) this.steps[s] = 0; });
  }
  tools(R, P, dt, cam, in_) {
    const dig = R[S + 33] > .5 && in_ && this.d < 150; if (dig && !this.shovel) { const own = this.g.works.sh, s = this.shovel = new THREE.Mesh(own.geometry, own.material); s.matrixAutoUpdate = false; s.frustumCulled = false; this.g.e.scene.add(s); this.hand = { sh: s }; } if (this.shovel) { this.shovel.visible = dig; if (dig) Works.prototype.hold.call(this.hand, R, true, at); }
    const o = this.s.sled; if (o && !this.sled && R[S + 34] > .5 && this.d < 400) { this.sled = new Sled(this.g.e); this.sled.mesh.quality(this.g.q); } const Z = this.sled; if (!Z) return; Z.live = !!o && R[S + 34] > .5; if (Z.live) { const q = S + 38, L = Z.look, k = PN + RS; Z.p.set(R[S + 35], R[S + 36], R[S + 37]); Z.q.set(R[q], R[q + 1], R[q + 2], R[q + 3]); Z.steer = R[S + 42]; Z.thr = R[S + 43]; Z.load = R[S + 44]; Z.rpm = R[S + 45]; Z.sf = P.sf; if (P.mode === 'sled') { Z.v.copy(P.v); Z.speed = P.speed; } else { Z.v.set(0, 0, 0); Z.speed = 0; } for (let i = 0; i < 2; i++) { L.comp[i] = R[k + i]; L.skid[i] = R[k + 2 + i]; L.tip[i] = R[k + 4 + i]; } L.brake = R[k + 6]; L.v = R[k + 7]; L.flap = R[k + 8]; L.cake = R[k + 9]; L.dust = R[k + 10]; L.sink = Z.sink = R[k + 11]; L.steer = Z.steer; L.thr = Z.thr; L.rpm = Z.rpm; L.speed = Z.speed; } Z.draw(dt);
  }
  hide() { this.d = 1e9; this.here = false; if (this.mesh?.body.visible || this.mesh?.far.visible || this.mesh?.board.visible) this.mesh.hide(); if (this.mesh) this.mesh.hide(); if (this.shovel) this.shovel.visible = false; if (this.sled?.mesh.visible) this.sled.mesh.visible = false; }
  free() { this.hide(); this.mesh?.free(); if (this.shovel) this.g.e.scene.remove(this.shovel); if (this.sled) { this.sled.visible = false; this.sled.mesh.free?.(); } this.dead = true; }
}

export class Peers {
  constructor(game) { this.g = game; this.L = new Map(); this.busy = 0; this.spare = this.make({ ...defaultSetup, ...cleanLook({}) }); this.spare.style(this.spare.worn); }
  make(look) { return new PeerMesh(this.g.e, look, this.g.mesh); }
  figure(look) { const m = this.spare?.ready ? this.spare : null; if (!m) return this.make(look); this.spare = null; m.ready = false; return m; } // the first friend gets the figure that was made when the room was entered, while you still stood in a menu
  add(info) { let p = this.L.get(info.id); if (p) p.info(info); else this.L.set(info.id, p = new Peer(this, info)); return p; }
  drop(id) { this.L.get(id)?.free(); this.L.delete(id); }
  // the driver builds the shaders beside the game; until they are done he is only a name
  built(m) { const q = this.g.e.r.properties; if (m.work(this.g.mode === 'menu' ? 10 : 3)) return false; if (m.start) { m.build(); return false; } if (![m.body.material, m.far.material, m.board.material].flat().every(x => { const p = q.get(x).currentProgram; return !p || p.isReady(); })) return false; if (!Peers.drawn) { Peers.drawn = true; m.hide(); firstDraw(this.g.e, this.g.ground); } return true; }
  clear() { for (const id of [...this.L.keys()]) this.drop(id); this.spare?.free(); this.spare = null; }
  may() { const t = performance.now(); if (t < this.busy) return false; this.busy = t + 350; return true; } // putting clothes on somebody takes a moment: never two in one picture
  // awake: false while a replay or the map is on, then nobody is drawn, but everybody goes on
  frame(now, dt, cam, world, awake) { const s = this.spare; if (s && !s.ready) { s.ready = this.built(s); s.hide(); } for (const p of this.L.values()) p.frame(now, dt, cam, world, awake); }
}
