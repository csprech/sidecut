// The running world: owns terrain, renderer, rider, replay buffer and the per-frame order of operations. No interface code here.
import * as THREE from 'three';
import { Terrain } from './terrain.js'; import { Rider, assistOf, defaultSetup, safeSpot, rollIn } from './physics.js'; import { Body, Ragdoll, PN, at, blend, shift } from './pose.js'; import { TrickLog } from './tricks.js';
import { Engine, PRESETS } from './render/engine.js'; import { G, fsq, pass, rt } from './render/shaders.js'; import { Sky } from './render/sky.js'; import { Ground } from './render/ground.js'; import { ahead } from './render/ahead.js';
import { Forest, Props } from './render/objects.js'; import { RiderMesh, loadRider } from './render/riderMesh.js'; import { Fx } from './render/fx.js';
import { FollowCam, FreeCam, WalkCam } from './camera.js'; import { Walker, Works } from './foot.js'; import { Sled } from './sled.js'; import { walkPose, sitPose, sledBoard } from './figure.js'; import { loadBase, runsAt } from './world.js'; import { Weather } from './weather.js'; import { clamp, lerp, smooth, damp, noise } from './util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), nextFrame = () => new Promise(r => { let d = 0; const f = () => { if (!d) { d = 1; r(); } }; requestAnimationFrame(() => setTimeout(f)); setTimeout(f, 120); });
const RS = 50, RSEC = 22, RHZ = 60, RN = RSEC * RHZ, MODES = ['ground', 'air', 'rail', 'bail', 'foot', 'sled'], IDLE = { lx: 0, ly: 0, rx: 0, ry: 0, rt: 0, lt: 0 }; // replay

function noiseTex(n = 512) { // tileable fractal noise
  const g = new Float32Array(n * n), per = 8; const hash = (x, y, p, s) => { let h = Math.imul((x % p + p) % p + s * 57, 374761393) + Math.imul((y % p + p) % p + s * 131, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967295 * 6.2831853; };
  for (let o = 0, p = per, a = 1; o < 6; o++, p *= 2, a *= .54) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n * p, y = j / n * p, X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10); const d = (a, b) => { const h = hash(X + a, Y + b, p, o); return Math.cos(h) * (fx - a) + Math.sin(h) * (fy - b); }; g[j * n + i] += a * lerp(lerp(d(0, 0), d(1, 0), u), lerp(d(0, 1), d(1, 1), u), v); }
  let s = 0; for (const x of g) s += x * x; s = Math.sqrt(s / g.length); const h = new Uint16Array(n * n); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(clamp(.5 + g[i] / s * .165)); const t = new THREE.DataTexture(h, n, n, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export class Game {
  constructor(canvas, opt) {
    this.opt = opt; this.canvas = canvas; this.T = new Terrain(); this.e = new Engine(canvas); this.mode = 'menu'; this.time = 1; this.out = {}; this.log = new TrickLog(); this.body = new Body(); this.rag = new Ragdoll(); this.focus = V(); this.pose = new Float32Array(PN); this.marker = null; this.hooks = {}; this.ready = false; this.bailT = 0; this.stats = {}; this.wx = new Weather(); this.snowed = 0;
    this.rep = new Float32Array(RN * (PN + RS)); this.repN = 0; this.repAcc = 0; this.fade = 0; this.rider = null; this.menuT = 0;
    this.on = 'board'; this.walk = new Walker(); this.spawns = []; this.orb = 0; this.px = { c: V(), v: V(), f: V(), r: V(), n: V(0, 1, 0), p: V(), camF: V(), u: V(0, 1, 0), w: V(), speed: 0, edge: 0, slip: 0, carveG: 0, landT: 9, landImpact: 0, airH: 0, sw: 1, yawRate: 0, sf: {}, setup: opt.setup };
  }
  async init(progress) {
    const e = this.e, L = new THREE.TextureLoader(), tex = (f, srgb) => L.loadAsync('./assets/tex/' + f).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });
    progress?.('Waxing the board'); G.uNoise.value = noiseTex(); const [a, b, c, d] = await Promise.all([tex('rock.webp', 1), tex('rock_n.webp'), tex('snow_n.webp'), tex('twig.webp'), loadRider()]); G.uRock.value = a; G.uRockN.value = b; { const m = fsq('uniform sampler2D a, b; void main(){ gl_FragColor = vec4(textureLod(a, vUv, 0.).r, textureLod(b, vUv, 0.).rg, 1.); }', { a: { value: G.uNoise.value }, b: { value: c } }), t = rt(1024, 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 }); pass(e.r, m, t); G.uNoise.value = t.texture; } d.wrapS = d.wrapT = THREE.ClampToEdgeWrapping; G.uTwig.value = d;
    this.sky = new Sky(e.r); e.scene.add(this.sky.mesh); this.ground = new Ground(e.r, e.scene); e.caster(this.ground.mesh, this.ground.depthMat, 3); this.forest = new Forest(e); this.forest.bakeAtlas(); this.props = new Props(e); this.fx = new Fx(e); this.fx.land = (x, z, s) => { if (this.ground.stamps.L.length < 60) this.ground.addStamp(x, z, Math.sin(x * 91), Math.cos(x * 91), s * .8, s * .7, 0, s * 1.1, 0, 0, clamp(s * 22, .15, .5), 0); }; this.mesh = new RiderMesh(e, this.opt.setup); this.cam = new FollowCam(e.cam); this.free = new FreeCam(e.cam); this.walkCam = new WalkCam(e.cam); this.sled = new Sled(e, this.props); this.works = new Works(this);
    this.quality();
  }
  quality() {
    const o = this.opt.gfx, p = PRESETS[o.preset] || PRESETS.high, q = { ...p, ...(o.custom || {}), dynamic: o.dynamic !== false, dpr: o.dpr ?? 1.5 }; this.q = q; this.e.setQuality(q); this.ground.lodK = q.lod; this.ground.leaf = q.leaf; this.ground.rest = q.rest; this.ground.near = Math.min(q.leaf, q.near ?? 4); this.ground.maps.bake(q.snow || 1024); this.ground.maps.fine(q.fine || 1024); this.forest.scale = q.trees; this.fx.k = q.particles; this.e.fxOn = q.particles > 0; if (this.ground.trN !== q.track) this.ground.initTracks(q.track); if (this.sky.w !== q.sky) { this.sky.size(q.sky); if (this.spec) this.light(true); } this.e.blurK = o.blur === false ? 0 : 1; this.e.expBias = o.exposure || 0; if (this.cam) this.cam.fovK = this.walkCam.fovK = o.fov || 1; this.forest.last.set(1e9, 0, 0); ahead(this.e);
  }
  light(keep) {
    const s = this.spec, E = s.env, alt = this.alt = this.T.ground(0, 700); if (!keep) this.wx.begin(E, this.wxMode()); this.geoE = { lat: this.geo?.lat ?? 46, bearing: this.geo?.bearing ?? 150, ...E }; this.sky.update({ ...this.geoE, ...this.wx.now }, alt);
    G.uTreeLine.value = s.trees?.line ?? 2000; G.uForest.value = clamp((s.trees?.density ?? .4) * 1.25 + .05); this.load0 = clamp(.14 + (s.powder ?? .5) * .45 + (E.snow || 0) * .3); G.uSnowLoad.value = this.load0; if (Math.abs((this.forest.baked ?? -1) - G.uSnowLoad.value) > .01) this.forest.bakeAtlas(); this.air(0); this.ground.live = false; this.ground.relight(); this.e.cut = true;
  }
  // lessons keep the weather the place was set up with, unless you choose one yourself
  wxMode() { const m = this.opt.weather || 'place'; return this.mode === 'edit' || m === 'live' && this.calm ? 'place' : m; }
  setWeather(m) { this.opt.weather = m; const X = this.wx, f = X.fresh; X.set(this.wxMode(), m !== 'live'); X.fresh = X.mode === 'place' ? 0 : f; this.light(true); }
  settle(on) { if (!!this.calm === on) return; this.calm = on; if (!this.spec) return; const was = this.wx.mode; this.wx.set(this.wxMode(), true); if (this.wx.mode !== was) this.light(true); }
  // wind, fog, falling snow and white balance for the weather of this moment
  air(dt) {
    const X = this.wx, E = X.now, gust = X.gust ?? 1, w = E.wind * gust, a = X.moving ? .6435 + Math.sin(X.t * .017) * .35 : .6435, wx = w * Math.cos(a), wz = w * Math.sin(a); G.uWind.value.set(wx, wz); this.T.wind = wx; this.T.fresh = X.cover; this.fx.wind.set(wx, 0, wz); this.fx.snow = E.snow; this.gale = w;
    const O = G.uCloudO.value, W = G.uWindO.value, lift = 5 + E.wind * 2.2; O.x += Math.cos(a) * lift * dt; O.y += Math.sin(a) * lift * dt; W.x += wx * dt; W.y += wz * dt;
    G.uWx.value.set(X.cover, smooth(4.5, 9, w) * .9 * (1 - smooth(.3, 1, E.fog / .003) * .5), smooth(0, .0015, E.fog) * .55, 0); { const f = 1 - .66 * smooth(.0008, .007, E.fog); G.uSunCol.value.copy(this.sky.direct).multiplyScalar(f); G.uWx.value.w = (1 / f - 1) * .62; } G.uFog.value.set(1.9e-5 * E.haze + E.fog, 1 / 2400, this.alt, E.valley); G.uFogTint.value.set(1, 1, 1);
    { const c = G.uSunCol.value, H = G.uSH.value, h = (this.up ||= V()).copy(H[0]).add(H[1]).sub(H[6]).sub(H[8]).addScaledVector(c, G.uWx.value.w * G.uSun.value.y / 3.14), l = v => v.x * .3 + v.y * .59 + v.z * .11, a = Math.max(1e-4, l(c)), b = Math.max(1e-4, l(h)), o = Math.max(smooth(.45, .95, b / (b + a * G.uSun.value.y / 3.14)), smooth(.001, .004, E.fog)), k = this.spec.env.night ? 0 : lerp(.62, .80, o), q = ['x', 'y', 'z'].map(n => lerp(a / Math.max(1e-4, c[n]), b / Math.max(1e-4, h[n]), o) ** k), t = this.e.mFinal.uniforms.uTint.value.set(...q); t.multiplyScalar(1 / l(t)); this.e.evK = .62 * o; } // a camera balances most of the light's colour away: the snow stays white and the shade goes blue
  }
  weather(dt) {
    const X = this.wx; if (!X.moving) { if (this.ground.live) this.ground.live = false; return; } X.step(dt); this.sky.flow({ ...this.geoE, ...X.now }, this.alt, this.q.strips || 240); this.air(dt); this.ground.live = true; const E = X.now;
    if (E.snow > .04 && (this.snowed += dt) > .5) { this.ground.snowed(Math.exp(-this.snowed * E.snow * .022)); this.snowed = 0; }
    const load = clamp(this.load0 + X.cover * .4, 0, 1); G.uSnowLoad.value = load; if (Math.abs(this.forest.baked - load) > .09) this.forest.bakeAtlas();
  }
  async load(spec, progress) {
    this.ready = false; const say = async t => { progress?.(t); await nextFrame(); }; await say('Surveying the mountain'); const T = this.T; this.geo = null; if (spec.base.type === 'real') { const b = await loadBase(spec.base.loc); T.mid = b.mid; T.far = b.far; this.geo = b; }
    await say('Shaping the snow'); T.features = []; T.cells.clear(); T.build(spec); this.spec = spec; this.rider ||= new Rider(T); await say('Setting up lifts, rails and trees'); this.ground.load(T); this.props.rebuild(T, spec); this.forest.load(T); await say('Waiting for the light'); this.light(); this.fx.clear();
    this.spawn = { x: spec.spawn?.x ?? T.pathX[clamp(Math.round((spec.spawn?.z ?? 990) + 1024), 0, 2047)], z: spec.spawn?.z ?? 990, h: spec.spawn?.h }; this.top = this.spawn; this.runs = runsAt(T, spec); this.setRun(spec.run || 0); this.spawns = spec.spawns ||= []; this.home(); this.sled.visible = false; this.works.vol.clear(); this.works.touched = false; this.log.reset(); this.drop(this.spawn); this.rider.v.set(0, 0, 0); this.ground.addStamp(this.spawn.x, this.spawn.z, 0, 1, .1, .01, 0, 0); this.fx.add(this.spawn.x, this.rider.p.y, this.spawn.z, 0, 0, 0, .05, .01, 0, 0); /* builds the track and powder shaders now, not at the first move */ this.e.cut = true; this.e.warm = this.fx.warm = 3; this.ground.snowed(1); /* so nothing has to be built when it first snows or fogs in */ this.ready = true;
  }
  // the events held here: each has its own start and finish
  setRun(i) { this.run = this.runs[i] || this.runs[0] || null; this.runI = this.run ? this.runs.indexOf(this.run) : 0; this.spawn = this.run ? { ...this.run.start } : this.top; }
  // features were edited
  refresh(kind = 'features') { const T = this.T; if (kind !== 'height') { T.setFeatures(this.spec.features); } this.props.rebuild(T, this.spec); this.ground.composite(); }
  replant() { this.T.plant(this.spec); this.forest.load(this.T); this.ground.canopy(); }
  setup(ride) { const o = this.opt; Object.assign(this.rider.setup, defaultSetup, o.setup); if (ride) this.mesh.u.uFill.value = .3; this.rider.setup.contest = !!(ride && this.run); /* helmets are compulsory in contests */ this.rider.assist = assistOf(o.assist, o.help); this.mesh.style(this.rider.setup); }
  drop(at) { // place the rider: marker, top, or a given spot
    this.park(); const p = at || this.marker || this.spawn; this.setup(true); this.rider.reset(p.x, p.z, p.h); this.roll(p.v); this.rag.on = false; this.bailT = 0; this.body.reset(); this.cam.snap = true; this.e.cut = true; this.repN = 0; this.log.line = []; this.log.butter = null; this.out.trick = null; this.ground.clearTracks(); this.fromTop = p === this.spawn; this.hooks.drop?.(true);
  }
  // you drop in already rolling, faster where it is steeper, so there is no long wait to get going again
  roll(v) { const R = this.rider; if (v === undefined || v === null) rollIn(R); else R.v.copy(R.f).multiplyScalar(v); }
  // ---- spawn points: up to twelve per mountain, one of them active
  setMarker() { const h = this.here; return h.down ? null : this.addSpawn(h.x, h.z, h.h); }
  addSpawn(x, z, h) {
    x = clamp(x, -500, 500); z = clamp(z, -1000, 1010); let s = this.spawns.find(q => Math.hypot(q.x - x, q.z - z) < 4); if (s) { s.x = x; s.z = z; s.h = h; } else { if (this.spawns.length >= 12) this.spawns.splice(this.spawns.findIndex(q => q !== this.marker), 1); let n = 1; while (this.spawns.some(q => q.n === n)) n++; this.spawns.push(s = { x, z, h, n }); } this.activate(s); return s;
  }
  activate(s) { for (const q of this.spawns) q.on = q === s; this.marker = s; }
  removeSpawn(s) { const i = this.spawns.indexOf(s); if (i >= 0) this.spawns.splice(i, 1); if (this.marker === s) { const l = this.spawns.at(-1); this.marker = null; if (l) this.activate(l); } }
  home() { this.marker = this.spawns.find(s => s.on) || null; }
  get here() { const R = this.rider, d = this.on === 'fall' || this.on === 'board' && R.mode === 'bail'; if (d) { const p = this.rag.x[0]; return { x: p.x, z: p.z, h: Math.atan2(R.f.x * R.sw, -R.f.z * R.sw), speed: this.rag.speed, down: true }; } if (this.on === 'foot') { const W = this.walk; return { x: W.p.x, z: W.p.z, h: W.yaw, speed: W.speed }; } if (this.on === 'sled') { const S = this.sled; return { x: S.p.x, z: S.p.z, h: Math.atan2(S.f.x, -S.f.z), speed: S.speed }; } return { x: R.p.x, z: R.p.z, h: Math.atan2(R.f.x * R.sw, -R.f.z * R.sw), speed: R.speed }; }
  clearSpot(x, z, r = 1, ride = false) { return this.T.clearSpot(x, z, r, ride); } // nearest place without a tree, a rail or a cliff
  // ---- on and off the board and the snowmobile
  park() { this.on = 'board'; if (this.walk.act >= 0 || this.works.touched) { this.walk.act = -1; this.works.settle(); } this.walk.tool = false; this.works.hide(); this.works.sh.visible = false; this.bk = 1; }
  morph() { this.from = this.body.data.slice(); this.bk = 0; }
  stepOff() {
    const R = this.rider; if (R.mode !== 'ground') return 'air'; if (R.speed > 3.2) return 'fast'; this.morph(); const c = this.e.cam.getWorldDirection(V()), h = this.here; const p = this.clearSpot(R.p.x, R.p.z, .3); this.walk.enter(this.T, p.x, p.z, h.h); this.walk.hy = undefined; this.on = 'foot'; const w = this.walkCam; w.yaw = Math.atan2(c.x, -c.z); w.pitch = -.22; w.snap = true; w.free = 1; this.glide(); return 'ok';
  }
  strapIn() { const W = this.walk; this.park(); this.setup(true); this.rider.reset(W.p.x, W.p.z, W.yaw); this.morph(); const from = this.from; this.body.reset(); this.from = from; this.cam.snap = true; this.glide(); this.log.line = []; this.hooks.drop?.(); }
  // every part of a falling body that touches the snow marks it: hips and shoulders plough, hands and knees scratch, the board cuts a line where it lies
  dent(dt) {
    const G = this.rag, T = this.T, x = G.x, pw = T.surface(x[0].x, x[0].z, this.dsf ||= {}).powder || 0; let on = 0;
    for (const [i, r, w] of [[0, .13, .17], [1, .13, .15], [2, .1, .18], [3, .12, .10], [5, .06, .06], [6, .05, .05], [8, .06, .06], [9, .05, .05], [10, .1, .10], [11, .08, .07], [13, .1, .10], [14, .08, .07]]) {
      const p = x[i], over = p.y - T.height(p.x, p.z) - r; if (over > .035) continue; if (i < 3) on++; const vx = (p.x - G.o[i].x) * 240, vz = (p.z - G.o[i].z) * 240, v = Math.hypot(vx, vz), dx = v > .2 ? vx / v : 0, dz = v > .2 ? vz / v : 1, go = clamp(v / 4), k = 1 - clamp(over / .035) * .6;
      this.ground.addStamp(p.x, p.z, dx, dz, Math.max(w * 1.1, Math.min(.4, v * dt)), w, lerp(.010 + go * .012, .085 + w * .35, clamp(pw * 1.5)) * k, lerp(.006 + go * .02, .03 + go * .05, clamp(pw * 1.5)) * k, 0, 0, clamp(.25 + go * .7), .35, dx, dz, go * .6);
    }
    if (G.n > 16) { const a = x[16], b = x[17], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, over = (a.y + b.y) / 2 - T.height(mx, mz) - .13; if (over < .05) { const vx = (a.x - G.o[16].x) * 240, vz = (a.z - G.o[16].z) * 240, v = Math.hypot(vx, vz), go = clamp(v / 4), s = v > .2 ? 1 / v : 0; this.ground.addStamp(mx, mz, G.f.x, G.f.z, .70, .07, lerp(.022, .12, clamp(pw * 1.5)), lerp(.012 + go * .016, .05, clamp(pw * 1.5)), 0, 0, clamp(.3 + go * .6), .5, s ? vx * s : G.f.x, s ? vz * s : G.f.z, go); } }
    this.sink = damp(this.sink || 0, on ? .008 + clamp(pw * 1.5) * .075 : 0, 9, dt);
  }
  tumble(dt) { // snow knocked up each time a falling body hits: a cloud in powder, a scatter of chips on packed snow
    this.dent(Math.min(dt, .05));
    this.rung = Math.max(0, (this.rung || 0) - dt); if (this.rag.clang > 1 && !this.rung) { this.rung = .12; const R = this.T.near(this.rag.x[0].x, this.rag.x[0].z)?.find(o => o.rails.length)?.rails[0]; this.hooks.event?.({ type: 'clank', v: 1 + this.rag.clang, kind: R?.kind }, this.rider); }
    this.dust = Math.max(0, (this.dust || 0) - dt); const h = this.rag.hit, p = this.rag.x[0]; if (h < 2.5 || this.dust > 0) return; const pw = this.T.surface(p.x, p.z, this.rsf ||= {}).powder || 0; this.dust = .05 + .12 * (1 - Math.min(1, pw * 2)); this.fx.burst(p, V(0, 1, 0), V(), clamp(h / 14) * (.3 + .4 * Math.min(1, pw * 2)), pw);
  }
  callSled() { const W = this.walk, S = this.sled; if (S.live && S.p.distanceTo(W.p) < 4.5) { this.mount(); return 'mount'; } const a = W.yaw, p = this.clearSpot(W.p.x + Math.sin(a) * 2.6 + Math.cos(a) * 1.4, W.p.z - Math.cos(a) * 2.6 + Math.sin(a) * 1.4, 1.5); S.place(this.T, p.x, p.z, a); this.fx.burst(S.p, V(0, 1, 0), V(), .5, .5); return 'call'; }
  mount() { this.morph(); if (this.works.touched) this.works.settle(); this.walk.tool = false; this.works.hide(); this.works.sh.visible = false; this.on = 'sled'; this.orb = 0; this.cam.snap = true; this.glide(); }
  dismount() { const S = this.sled; if (S.speed > 3) return false; this.morph(); const h = this.here, p = this.clearSpot(S.p.x - S.r.x * 1.05, S.p.z - S.r.z * 1.05, .3); this.walk.enter(this.T, p.x, p.z, h.h); this.walk.hy = undefined; this.on = 'foot'; const w = this.walkCam, c = this.e.cam.getWorldDirection(V()); w.yaw = Math.atan2(c.x, -c.z); w.pitch = -.22; w.snap = true; this.glide(); return true; }
  toSled() { const S = this.sled; this.drop({ x: S.p.x, z: S.p.z, h: Math.atan2(S.f.x, -S.f.z) }); this.on = 'sled'; this.bk = 1; this.orb = 0; }
  arrive(at, how) { this.drop(at); if (how === 'foot') { this.walk.enter(this.T, this.rider.p.x, this.rider.p.z, this.here.h); this.walk.hy = undefined; this.on = 'foot'; this.walkCam.yaw = this.walk.yaw; this.walkCam.pitch = -.22; this.walkCam.snap = true; } else if (how === 'sled') { this.sled.place(this.T, this.rider.p.x, this.rider.p.z, this.here.h); this.on = 'sled'; this.orb = 0; } }
  standUp() { const p = this.rag.x[0], q = this.clearSpot(p.x, p.z, .3); this.morph(); this.rag.on = false; this.walk.enter(this.T, q.x, q.z, this.here.h); this.walk.hy = undefined; this.on = 'foot'; this.walkCam.yaw = this.walk.yaw; this.walkCam.snap = true; this.glide(); this.hooks.drop?.(); }
  glide() { const c = this.e.cam; this.cb = { p: c.position.clone(), q: c.quaternion.clone(), f: c.fov, t: 0 }; } // ease from this view into the next camera
  ease(dt) { const b = this.cb, c = this.e.cam; if (!b) return; b.t += dt / .6; if (b.t >= 1) { this.cb = null; c.updateProjectionMatrix(); return; } const k = smooth(0, 1, b.t), f = c.fov; c.position.lerpVectors(b.p, c.position, k); c.quaternion.slerpQuaternions(b.q, c.quaternion.clone(), k); c.fov = lerp(b.f, f, k); c.updateProjectionMatrix(); c.fov = f; this.e.cut = b.t < .5; }
  settled(d, dt) { if (!(this.bk < 1)) return d; this.bk += dt / .38; return blend(this.from, d, smooth(0, 1, this.bk), this.pose); }
  recover() { const p = this.rag.x[0], q = safeSpot(this.T, p.x, p.z, this.rider.assist); this.rider.reset(q.x, q.z); rollIn(this.rider); this.rag.on = false; this.bailT = 0; this.body.reset(); this.e.cut = true; this.hooks.drop?.(); }

  // -------- one frame. dt is real time; I the input state
  frame(dt, I) {
    if (!this.ready) return; const R = this.rider, sdt = dt * this.time; this.pdt = sdt;
    if (this.mode === 'ride') { if (this.on === 'board') this.ride(sdt, I, dt); else this.roam(sdt, I); this.ease(dt); } else if (this.mode === 'map') this.hooks.map?.(dt); else if (this.mode === 'replay') this.playReplay(dt); else if (this.mode === 'edit') this.hooks.edit?.(dt); else if (this.mode === 'menu') this.menu(dt);
    const T = this.T, e = this.e; if (this.ready && this.mode !== 'pause' && this.mode !== 'map' && this.mode !== 'edit') this.weather(Math.min(sdt, .05)); if (this.mode !== 'pause') { if (this.mode !== 'map') { this.ground.tracks(this.focus); this.fx.ambient(T, this.spec, e.cam.position, sdt); } this.fx.update(T, Math.min(sdt, .05), e.cam); this.props.update(G.uTime.value, this); } this.forest.update(e.cam);
    e.render(this.mode === 'pause' ? 0 : Math.min(sdt, .05), this.focus, this.ground);
  }
  // What the board leaves behind. Flat it presses a shallow lane; on edge it cuts a narrow, deep groove and throws the snow to the outside; sideways it scrapes a wide patch and ploughs a bank in front of itself
  track(R, dt) {
    if (R.mode !== 'ground' || R.speed < .25) { this.sink = damp(this.sink || 0, 0, 10, dt); return; } const g = this.ground, E = Math.abs(R.edge), pw = R.sf.powder, ice = R.sf.ice, s = Math.sign(R.edge) || 1, sp = R.speed, sl = clamp((Math.abs(R.slip) - .5) / 3.5), L = smooth(0, .5, pw), dir = Math.sign(R.slip) || s;
    const cut = smooth(.08, .45, E) * (1 - sl), hard = (1 - ice * .65), load = clamp(.75 + (R.carveG || 1) * .25, .8, 1.5), dx = R.v.x / sp, dz = R.v.z / sp;
    const w = lerp(lerp(.130, .038, cut), lerp(.150, .105, cut), L), o = cut * s * (.130 - w), dep = lerp(lerp(.010, .034 * load, cut) + sl * .008, lerp(.105, .19, cut) + sl * .03, L) * hard, rim = lerp(lerp(.003, .019, cut) + sl * .034, lerp(.045, .085, cut) + sl * .06, L) * hard, deb = clamp(lerp(.12 + cut * .55 + sl * .85, .35 + cut * .4 + sl * .4, L)) * hard, berm = clamp((cut * -s + sl * dir * 1.0) || 0, -1, 1);
    const at = (e, len, d, r, W = w, B = berm, D = deb) => g.addStamp(R.p.x + R.f.x * e + R.r.x * o, R.p.z + R.f.z * e + R.r.z * o, R.f.x, R.f.z, len, W, d, r, cut * s, B, D, lerp(.95, .45, L), dx, dz, sl);
    this.sink = damp(this.sink || 0, this.T.hit ? 0 : dep * lerp(.6, .8, L), 14, dt);
    if (Math.abs(R.pit) > .07) { at(-Math.sign(R.pit) * .56 - R.sup, .15, dep * 1.3 + .006, rim * 1.2 + .004, .125); return; } // one end down leaves a short, deep mark that smears round with the spin
    at(-R.sup, .60, dep, rim); if (R.landT < dt * 1.5 && R.landImpact > .08) { const k = clamp(R.landImpact * 1.5); at(-R.sup, .74, dep + lerp(.018, .09, L) * k, rim + lerp(.02, .07, L) * k, .16, 0, clamp(deb + .5 * k)); }
  }
  // snow sticks to the board and the clothes: it builds up in powder, on landings and in falls, and shakes off again
  snowOn(R, dt) {
    const m = this.mesh, pw = R.sf.powder || 0, C = this.cake ||= { b: .46, d: .30 }, down = R.mode === 'bail', air = R.mode === 'air', go = R.mode === 'ground' ? clamp(R.speed / 9) : 0; C.b += dt * (go * pw * .30 * Math.max(0, .80 - C.b) + go * clamp(Math.abs(R.slip) / 6) * .07 - (C.b - .38) * (air ? .10 : R.mode === 'rail' ? .3 : .025)); C.d += dt * (go * pw * .16 * Math.max(0, .47 - C.d) + this.fx.snow * .06 * Math.max(0, .55 - C.d) + (down && this.rag.speed > 1 ? .7 * Math.max(0, lerp(.56, .94, clamp(pw * 1.5)) - C.d) : 0) - (C.d - .24) * .03);
    if (R.mode === 'ground' && R.landT < dt * 1.5) { C.b += clamp(R.landImpact) * lerp(.05, .25, pw); C.d += clamp(R.landImpact) * lerp(.02, .16, pw); } C.b = clamp(C.b, .1, .95); C.d = clamp(C.d, .1, .92); m.bu.uCake.value = C.b; m.u.uDust.value = C.d;
  }
  // the board rides down in the snow it has pressed, and the rider with it
  sunk(d) { const s = this.sink || 0; if (s < .002) return d; const p = this.sk ||= new Float32Array(PN); p.set(d); shift(p, -s); return p; }
  headState(d) { const h = this.hs ||= { p: V(), n: V(), f: V(), u: V() }; at(d, 'neck', h.n); at(d, 'crown', h.p); at(d, 'headF', h.f); h.u.copy(h.p).sub(h.n).normalize(); h.p.lerp(h.n, .45); return h; }
  camState(R, d) { const h = this.headState(d); const c = this.cs ||= { c: V(), v: V(), camF: V() }; c.c.copy(R.mode === 'bail' ? at(d, 'pelvis', V()) : R.c); if (R.mode === 'ground' && R.leg) { const q = at(d, 'pelvis', V()).sub(R.c); c.off = (c.off || V()).lerp(q.setY(0), .2); } else c.off?.multiplyScalar(.9); if (c.off && R.mode !== 'bail') c.c.addScaledVector(c.off, .8); /* film the rider, not the board: in a turn the board goes out from under the body, the body stays where it is in the picture */ if (R.mode !== 'bail') { c.v.copy(R.v); c.camF.copy(R.camF); } else { c.v.copy(this.rag.x[0]).sub(this.rag.o[0]).multiplyScalar(240 * this.time); } return Object.assign(c, { mode: R.mode === 'bail' ? 'ground' : R.mode, airH: R.airH, hang: R.mode === 'air' && !R.wallAir ? R.airT + R.tLand : 0, speed: R.mode === 'bail' ? this.rag.speed : R.speed, headP: h.p, headF: h.f, headU: h.u, sideK: this.opt.setup.goofy ? -1 : 1 }); }
  ride(dt, I, real) {
    const R = this.rider, out = this.out; out.trick = null; out.bail = null; const was = R.mode; let air = R.mode === 'air' ? R.airT : 0;
    if (R.mode !== 'bail') { R.step(I, dt + (this.late || 0) * this.time); this.late = 0; const S = this.sled; if (S.live && R.speed > 3 && R.mode !== 'bail' && Math.abs(R.p.x - S.p.x) < 3 && Math.abs(R.p.z - S.p.z) < 3) { const q = V().copy(R.p).sub(S.p); if (Math.abs(q.dot(S.r)) < .55 && Math.abs(q.dot(S.f)) < 1.5 && Math.abs(q.dot(S.u)) < .85) R.bail('Hit the snowmobile'); } } for (const e of R.events) this.hooks.event?.(e, R); this.log.update(R, dt, out);
    for (const e of R.events) if (e.type === 'land' && e.air > .2) this.cam.hit(e.impact); else if (e.type === 'railOn') this.cam.hit(1 + (e.hit || 0) * 1.5); else if (e.type === 'clank' && e.v > 1.2) this.cam.hit(e.v * .8); R.events.length = 0; let d;
    if (R.mode === 'bail') { if (!this.rag.on) { this.rag.start(this.body, R, this.T); this.fx.burst(R.p, R.n, R.v, .8, R.sf.powder || 0); } d = this.rag.step(dt); this.bailT += dt; this.tumble(dt); }
    else { d = this.body.update(R, Math.max(dt, .0005)); this.track(R, dt); this.fx.rider(R, dt); }
    d = this.settled(d, dt); this.snowOn(R, dt); d = this.sunk(d); this.mesh.apply(d, G.uTime.value, R.speed); const c = this.camState(R, d); c.far = 1; this.focus.copy(c.c); this.cam.update(c, this.T, dt); this.record(d, R, dt);
  }
  // -------- walking, driving, and being thrown off
  as(mode, c, v, f, speed, sf) { const q = this.px; q.mode = mode; q.c.copy(c); q.v.copy(v); q.p.copy(c); q.f.set(f.x, 0, f.z).normalize(); q.camF.copy(q.f); q.r.set(-q.f.z, 0, q.f.x); q.speed = speed; q.sf.powder = sf?.powder || 0; q.sf.ice = sf?.ice || 0; return q; }
  roam(dt, I) {
    const T = this.T, S = this.sled, W = this.walk, B = this.body, t = G.uTime.value; dt = Math.max(dt, .0005); this.out.trick = null; let q, d;
    if (this.on === 'foot') {
      const C = this.walkCam, busy = W.tool && I.alt; if (!busy && Math.hypot(I.rx, I.ry) > .06) C.turn(I.rx * 2.7 * dt, I.ry * 1.8 * dt); if (W.tool && W.act < 0 && Math.hypot(I.lx, I.ly) < .12 && C.free > 0) { const a = Math.atan2(Math.sin(C.yaw - W.yaw), Math.cos(C.yaw - W.yaw)); W.yaw += a * (1 - Math.exp(-7 * dt)); }
      W.step(I, C.yaw, dt, T); if (S.live) { S.step(IDLE, dt, T); const x = W.p.x - S.p.x, z = W.p.z - S.p.z, a = x * S.r.x + z * S.r.z, b = x * S.f.x + z * S.f.z; if (Math.abs(a) < .72 && Math.abs(b) < 1.55) { const k = (a < 0 ? -.72 : .72) - a; W.p.x += S.r.x * k; W.p.z += S.r.z * k; } }
      const cut = W.act; this.works.update(W, I, dt, true); if (cut < .12 && W.act >= .12) this.hooks.work?.('cut'); const down = walkPose(B, W, T, dt, t); for (const p of down) { this.ground.addStamp(p.x + Math.sin(W.yaw) * .06, p.z - Math.cos(W.yaw) * .06, Math.sin(W.yaw), -Math.cos(W.yaw), .145, .052, .014 + W.powder * .15, .010 + W.powder * .035, 0, 0, .35 + W.powder * .3, .8); this.hooks.step?.(W.powder); if (W.powder > .4) for (let i = 0; i < 4; i++) this.fx.add(p.x, T.height(p.x, p.z) + .05, p.z, W.v.x * .6 + (Math.random() - .5) * .8, .5 + Math.random() * .7, W.v.z * .6 + (Math.random() - .5) * .8, .5, .06 + Math.random() * .08, .22, 0); }
      d = this.settled(B.pack(), dt); this.works.hold(d, W.toolK > .3, at); q = this.as('foot', V(W.p.x, W.p.y + .95, W.p.z), W.v, V(Math.sin(W.yaw), 0, -Math.cos(W.yaw)), W.speed, W.sf); this.fx.du.uSee.value.copy(q.c); this.mesh.apply(d, t, 2 + W.speed); this.focus.copy(q.c); C.update(W.p, W, T, dt);
    } else if (this.on === 'sled') {
      const was = S.airT, vy = S.v.y; S.step(I, dt, T); if (was > .3 && S.airT === 0) { this.hooks.thud?.(clamp(-vy / 9)); this.cam.shake = clamp(-vy / 10); this.fx.burst(S.p, S.n, S.v, clamp(-vy / 10), S.sf.powder || 0); } sitPose(B, S, dt, t); d = this.settled(B.pack(), dt); S.fx(this.fx, this.ground, dt); q = this.as('sled', B.P.pelvis, S.v, S.f, S.speed, S.sf); q.airH = S.airT > .15 ? Math.max(0, S.p.y - T.height(S.p.x, S.p.z)) : 0; this.fx.du.uSee.value.copy(q.c); this.mesh.apply(d, t, S.speed); this.focus.copy(q.c); this.orb = damp(this.orb, I.rx * 2.7, 6, dt); const c = this.camState(q, d); c.far = 1.3; c.mode = S.airT > .15 ? 'air' : 'ground'; c.sideK = 0; this.cam.update(c, T, dt, this.orb);
      if (S.crash) { q.mode = 'bail'; q.w.copy(S.w); q.v.copy(S.v).multiplyScalar(.9); q.v.y += 1.4; this.rag.start(B, q, T, false); this.on = 'fall'; this.bailT = 0; this.fx.burst(S.p, S.n, S.v, .8, .5); this.hooks.thrown?.(S.crash); S.v.multiplyScalar(.35); }
    } else { // thrown off the snowmobile
      S.step(IDLE, dt, T); this.rag.step(dt); sledBoard(B.P, S); d = B.pack(); this.bailT += dt; q = this.as('bail', this.rag.x[0], V(), this.px.f.clone(), this.rag.speed, null); this.tumble(dt); this.mesh.apply(d, t, 2); const c = this.camState(q, d); c.far = 1.1; this.focus.copy(c.c); this.cam.update(c, T, dt);
    }
    this.record(d, q, dt);
  }
  // -------- replay: a ring buffer of finished poses plus what the effects need
  record(d, R, dt) {
    this.repAcc += dt; if (this.repAcc < 1 / RHZ) return; this.repAcc = Math.min(this.repAcc - 1 / RHZ, 1 / RHZ); const o = (this.repN % RN) * (PN + RS), B = this.rep; B.set(d, o); const m = MODES.indexOf(R.mode), S = this.sled, c = R.mode === 'bail' ? this.rag.x[0] : R.c;
    B.set([m, c.x, c.y, c.z, R.v.x, R.v.y, R.v.z, R.f.x, R.f.y, R.f.z, R.r.x, R.r.y, R.r.z, R.n.x, R.n.y, R.n.z, R.p.x, R.p.y, R.p.z, R.edge, R.slip, R.carveG, R.landT, R.landImpact, R.sf.powder || 0, R.sf.ice || 0, R.speed, R.camF.x, R.camF.y, R.camF.z, R.airH, R.sw, R.load, +(this.works.sh.visible), +S.live, S.p.x, S.p.y, S.p.z, S.q.x, S.q.y, S.q.z, S.q.w, S.steer, S.thr, S.load > 0 ? 1 : 0, S.rpm, R.sup || 0, R.pit || 0, R.yawRate || 0, R.press || 0], o + PN); this.repN++;
  }
  get repLen() { return Math.min(this.repN, RN) / RHZ; }
  startReplay() { if (this.repN < 30) return false; const n = Math.min(this.repN, RN); this.rp = { t: Math.max(0, n / RHZ - 9), n, base: this.repN - n, rate: 1, play: true, yaw: 2.4, pitch: -.05, dist: 5.2, fov: 55, auto: true }; this.mode = 'replay'; this.fx.clear(); this.e.cut = true; this.cam.snap = true; this.pr = { f: V(), r: V(), n: V(), p: V(), v: V(), c: V(), camF: V(), u: V(), sf: {} }; return true; }
  playReplay(dt) {
    const r = this.rp, B = this.rep, W = PN + RS, step = r.play ? dt * r.rate : 0; const was = r.t; r.t += step; const end = (r.n - 2) / RHZ; if (r.t >= end) { r.t = r.loop === false ? end : 0; if (r.t === 0) { this.e.cut = true; this.cam.snap = true; } } r.t = clamp(r.t, 0, end); const x = r.t * RHZ, i = Math.floor(x), k = x - i, A = ((r.base + i) % RN) * W, C = ((r.base + i + 1) % RN) * W; const a = B.subarray(A, A + W), b = B.subarray(C, C + W); this.pdt = this.pdt * r.rate;
    blend(a, b, k, this.pose); const s = PN, P = this.pr, g = (v, o) => v.set(lerp(a[s + o], b[s + o], k), lerp(a[s + o + 1], b[s + o + 1], k), lerp(a[s + o + 2], b[s + o + 2], k)); g(P.c, 1); g(P.v, 4); g(P.f, 7).normalize(); g(P.r, 10).normalize(); g(P.n, 13).normalize(); g(P.p, 16); P.u.copy(P.n); g(P.camF, 27).normalize(); const m = MODES[a[s]]; Object.assign(P, { mode: m === 'bail' ? 'ground' : m, edge: a[s + 19], slip: a[s + 20], carveG: a[s + 21], landT: a[s + 22], landImpact: a[s + 23], speed: a[s + 26], airH: a[s + 30], sw: a[s + 31], sup: a[s + 46], pit: a[s + 47], yawRate: a[s + 48], press: a[s + 49] }); P.sf.powder = a[s + 24]; P.sf.ice = a[s + 25];
    this.works.hold(this.pose, a[s + 33] > .5, at); const S = this.rs ||= Object.assign(Object.create(this.sled), { p: V(), q: new THREE.Quaternion(), v: V(), f: V(), r: V(), u: V(), sf: P.sf }); S.live = a[s + 34] > .5; if (S.live) { g(S.p, 35); const o = s + 38; S.q.set(a[o], a[o + 1], a[o + 2], a[o + 3]); S.q.slerp(new THREE.Quaternion(b[o], b[o + 1], b[o + 2], b[o + 3]), k); S.steer = a[s + 42]; S.thr = a[s + 43]; S.load = a[s + 44]; S.rpm = a[s + 45]; S.v.copy(P.v); S.speed = P.speed; S.draw(); if (step > 0 && m === 'sled') S.fx(this.fx, this.ground, step); } else S.draw();
    this.mesh.apply(this.pose, G.uTime.value, P.speed); if (step > 0 && m !== 'bail') { this.fx.rider(P, step); this.track(P); } this.focus.copy(P.c); const h = this.headState(this.pose);
    if (r.auto) { this.cam.update({ far: m === 'sled' ? 1.3 : m === 'foot' ? .8 : 1, c: P.c, v: V().copy(P.v).multiplyScalar(r.play ? r.rate : 0), camF: P.camF, mode: P.mode, airH: P.airH, speed: P.speed, headP: h.p, headF: h.f, headU: h.u, sideK: 1 }, this.T, dt); }
    else { const f = this.free; const d = V(Math.sin(r.yaw) * Math.cos(r.pitch), Math.sin(r.pitch), -Math.cos(r.yaw) * Math.cos(r.pitch)); f.p.copy(P.c).addScaledVector(d, -r.dist); f.p.y = Math.max(f.p.y + .2, this.T.height(f.p.x, f.p.z) + .3); f.yaw = r.yaw; f.pitch = Math.asin(clamp((P.c.y + .1 - f.p.y) / Math.max(.5, f.p.distanceTo(P.c)), -1, 1)); f.apply(r.fov, dt); }
  }
  // attract shot behind the menus
  menu(dt) {
    if (this.on !== 'board') this.park(); this.menuT += dt; const T = this.T, R = this.rider, t = this.menuT; if (!this.menuPose) { this.setup(); R.reset(this.spawn.x + 3, this.spawn.z - 40, .9); this.menuPose = true; this.cam.snap = true; } R.v.set(0, 0, 0); R.speed = 0; R.crouch = .22; R.yawRate = 0; const f = V(R.n.x, 0, R.n.z).normalize(); R.f.set(-f.z, 0, f.x).multiplyScalar(this.opt.setup.goofy ? 1 : -1); R.basis(); R.edge = -.12 * (this.opt.setup.goofy ? -1 : 1); R.com(); R.mode = 'ground'; R.twist = Math.sin(t * .4) * .08; const d = this.body.update(R, dt); this.mesh.apply(d, G.uTime.value, 3 + this.spec.env.wind); this.focus.copy(R.c);
    const c = this.e.cam, m = this.menuCam || { yaw: .3, d: 4.6, h: .3, x: -1, fov: 40, y: .2, swing: .1, fill: 0 }; this.mc ||= { ...m }; for (const k in m) this.mc[k] = damp(this.mc[k] ?? m[k], m[k], 2.6, dt); const M = this.mc, gs = this.opt.setup.goofy ? 1 : -1, a = Math.atan2(R.f.x * -gs, R.f.z * gs) + M.yaw + Math.sin(t * (M.swing > .5 ? .38 : .11)) * (M.swing ?? .1); this.mesh.u.uFill.value = M.fill || .3; const dir = V(Math.sin(a), 0, -Math.cos(a)), side = V(-dir.z, 0, dir.x); const tgt = R.c.clone().add(V(0, M.y, 0)).addScaledVector(side, M.x); c.position.copy(R.c).addScaledVector(dir, -M.d).addScaledVector(side, M.x * .6); c.position.y = Math.max(c.position.y + M.h, T.height(c.position.x, c.position.z) + .4); c.up.set(0, 1, 0); c.lookAt(tgt); if (Math.abs(c.fov - M.fov) > .01) { c.fov = M.fov; c.updateProjectionMatrix(); }
  }
}
