// The running world: owns terrain, renderer, rider, replay buffer and the per-frame order of operations. No interface code here.
import * as THREE from 'three';
import { loadStreets } from './render/build.js';
import { wearing } from './render/clothes.js';
import { PowderBed } from './powder.js';
import { Terrain } from './terrain.js'; import { Rider, assistOf, defaultSetup, safeSpot, rollIn } from './physics.js'; import { cliffRecover, wayOff } from './cliff.js'; import { Body, Ragdoll, PN, at, blend, shift } from './pose.js'; import { TrickLog } from './tricks.js'; import { Trail } from './trail.js'; import { Tape } from './tape.js';
import { Engine, PRESETS, shape } from './render/engine.js'; import { G, MAX_BEAMS, fsq, pass, rt } from './render/shaders.js'; import { Sky } from './render/sky.js'; import { fogTint } from './render/air.js'; import { Ice } from './render/ice.js'; import { Ground, groundSoon } from './render/ground.js'; import { CROWNS } from './render/wide.js'; import { Cliffs } from './render/cliffs.js'; import { ahead } from './render/ahead.js'; import { firstDraw, later } from './render/firstDraw.js'; import { Forest, Props } from './render/objects.js'; import { RiderMesh, loadRider } from './render/riderMesh.js'; import { loadCrowd } from './render/people.js'; import { Fx } from './render/fx.js'; import { Water } from './render/water.js'; import { Steam } from './render/steam.js';
import { FollowCam, FreeCam, WalkCam } from './camera.js'; import { Film } from './replay.js'; import { Walker, Works, STEP_OFF } from './foot.js'; import { Sled } from './sled.js'; import { HeliOps } from './drop.js'; import { walkPose, sitPose, sledBoard } from './figure.js'; import { LOCATIONS, loadBase, runsAt } from './world.js'; import { SLOTS } from './places/slots.js'; import { aimOf, lampHeads } from './parks.js'; import { Weather } from './weather.js'; import { Wind, gustTex } from './wind.js'; import { Slides } from './avalanche.js'; import { SlideView } from './render/avalanche.js'; import { noiseField } from './cover.js'; import { Roam } from './roam.js'; import { clamp, lerp, smooth, damp, noise } from './util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), nextFrame = () => new Promise(r => { let d = 0; const f = () => { if (!d) { d = 1; r(); } }; requestAnimationFrame(() => setTimeout(f)); setTimeout(f, 120); });
const RS = 50, RSEC = 22, RHZ = 60, RN = RSEC * RHZ, MODES = ['ground', 'air', 'rail', 'bail', 'foot', 'sled'], IDLE = { lx: 0, ly: 0, rx: 0, ry: 0, rt: 0, lt: 0 }, SAFE = { ...IDLE, lt: 1 }; // replay

function noiseTex(n = 512) { // tileable fractal noise
  const g = noiseField(), h = new Uint16Array(n * n); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(g[i]); const t = new THREE.DataTexture(h, n, n, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export class Game {
  constructor(canvas, opt) {
    this.opt = opt; this.canvas = canvas; this.T = new Terrain(); this.e = new Engine(canvas); this.mode = 'menu'; this.time = 1; this.out = {}; this.log = new TrickLog(); this.tape = new Tape(); this.body = new Body(); this.rag = new Ragdoll(); this.focus = V(); this.pose = new Float32Array(PN); this.marker = null; this.hooks = {}; this.ready = false; this.bailT = 0; this.bagT = 0; this.buried = 0; this.stats = {}; this.wx = new Weather(); this.snowed = 0; this.T.slides = new Slides(this.T); this.wind = new Wind(); this.land = new Roam(this);
    this.rep = new Float32Array(RN * (PN + RS)); this.repN = 0; this.repAcc = 0; this.fade = 0; this.rider = null; this.menuT = 0;
    this.on = 'board'; this.walk = new Walker(); this.spawns = []; this.orb = 0; this.px = { c: V(), v: V(), f: V(), r: V(), n: V(0, 1, 0), p: V(), camF: V(), u: V(0, 1, 0), w: V(), speed: 0, edge: 0, slip: 0, carveG: 0, landT: 9, landImpact: 0, airH: 0, sw: 1, yawRate: 0, sf: {}, setup: opt.setup };
  }
  async init(progress, first) { // first: a promise to wait for before the quality level is put into effect
    let done; const soon = () => { shape({ ...(PRESETS[this.opt.gfx.preset] || PRESETS.high), ...this.opt.gfx.custom }); const at = this.opt.last, s = LOCATIONS[at]?.spec; done = groundSoon(this.e.r, this.e.cam, !!(s?.water || s?.glacier || SLOTS[at])); }; if (first) first.then(soon); else soon();
    const e = this.e, L = new THREE.TextureLoader(), tex = (f, srgb) => L.loadAsync('./assets/tex/' + f).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });
    progress?.('Waxing the board'); G.uNoise.value = noiseTex(); G.uGustT.value = gustTex(); const [c, d] = await Promise.all([tex('snow_n.webp'), tex('twig.webp'), loadRider().then(k => loadCrowd(k.face)), this.e.matter.load()]); { const m = fsq(CROWNS + 'uniform sampler2D a, b; void main(){ gl_FragColor = vec4(textureLod(a, vUv, 0.).r, textureLod(b, vUv, 0.).rg, crowns(vUv)); }', { a: { value: G.uNoise.value }, b: { value: c } }), t = rt(1024, 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 }); pass(e.r, m, t); G.uNoise.value = t.texture; } d.wrapS = d.wrapT = THREE.ClampToEdgeWrapping; G.uTwig.value = d;
    this.sky = new Sky(e.r); e.scene.add(this.sky.mesh); this.sky.ice = new Ice(e.fxScene, { uDepth: e.uDepth, uNF: e.uNF }); this.ground = new Ground(e.r, e.scene); e.caster(this.ground.mesh, this.ground.depthMat, 3); this.cliffs = new Cliffs(e); this.forest = new Forest(e); this.forest.bakeAtlas(); this.props = new Props(e); this.fx = new Fx(e); this.slip = new SlideView(e, this.ground, this.sky); this.slip.bake(); this.fx.land = (x, z, s) => { if (this.ground.stamps.L.length < 60) this.ground.addStamp(x, z, Math.sin(x * 91), Math.cos(x * 91), s * .8, s * .7, 0, s * 1.1, 0, 0, clamp(s * 22, .15, .5), 0); }; this.fx.scatter = (x, z, q) => { if (this.ground.stamps.L.length < 40) this.ground.addStamp(x, z, Math.sin(x * 91), Math.cos(x * 91), .10 + q.lump * 5, .09 + q.lump * 4, 0, .003 + q.lump * .35, 0, 0, clamp(.18 + q.amount * .3), 0); }; /* what was thrown lies about beside the track */ this.mesh = new RiderMesh(e, this.opt.setup); this.cam = new FollowCam(e.cam); this.cam.set = this.opt.cam || this.cam.set; this.free = new FreeCam(e.cam); this.walkCam = new WalkCam(e.cam); this.sled = new Sled(e); this.heli = new HeliOps(this); this.works = new Works(this); this.water = new Water(e); this.steam = new Steam(e); this.water.say = q => this.hooks.event?.(q, this.rider);
    await first; this.quality(); done(); e.warmUp(true);
  }
  quality() {
    const o = this.opt.gfx, p = PRESETS[o.preset] || PRESETS.high, q = { ...p, ...(o.custom || {}), dynamic: o.dynamic !== false, dpr: o.custom?.dpr ?? o.dpr ?? 1.5 }; if (this.e.matter.gone) q.scan = 0; this.q = q; this.e.setQuality(q); this.ground.lodK = q.lod; this.ground.leaf = q.leaf; this.ground.rest = q.rest; this.ground.wide.size(q.wide || 2048, q.ring || 512); this.cliffs.setQuality(q); this.ground.near = Math.min(q.leaf, q.near ?? 4); this.ground.maps.bake(q.snow || 1024); this.ground.maps.fine(q.fine || 1024); this.forest.scale = q.trees; this.fx.k = q.particles; this.fx.spray.quality(q); this.fx.grains.quality(q); this.fx.fall.quality(q); this.fx.skim.quality(q); this.sled.mesh.quality(q); this.slip.quality(q); this.water.quality(q); this.e.fxOn = q.particles > 0; if (this.ground.trN !== q.track) this.ground.initTracks(q.track); if (this.sky.w !== q.sky) { this.sky.size(q.sky); if (this.spec) this.light(true); } this.e.blurK = o.blur === false ? 0 : 1; this.e.grain = o.grain !== false && !!q.lens; this.e.expBias = o.exposure || 0; if (this.cam) this.cam.fovK = this.walkCam.fovK = o.fov || 1; this.forest.last.set(1e9, 0, 0); this.slip.plates.mesh.userData.late = this.ground.hole.userData.late = true; ahead(this.e, this.slip.parts); if (this.ready) this.drawOnce();
  }
  drawOnce() { firstDraw(this.e, this.ground, this.slip.parts); const g = this.ground, p = this.slip.plates; later(this.e, g, [...g.spare, [p.mesh, p.mat]]); }
  light(keep) {
    const s = this.spec, E = s.base.urban ? { ...s.env, night: s.env.hour >= 18 || s.env.hour <= 6 } : s.env, alt = this.alt = this.T.ground(0, 700); if (!keep) this.wx.begin(E, this.wxMode()); this.geoE = { lat: this.geo?.lat ?? 46, bearing: this.geo?.bearing ?? 150, ...E }; this.sky.update({ ...this.geoE, ...this.wx.now }, alt);
    G.uValleyY.value = E.valleyAlt ?? alt - 340;
    G.uHand.value = s.street && !(s.groom?.width > 0) ? 1 : 0; G.uStreet.value.set(s.street || 0, E.night ? 1 : 0, s.park === 'orbit' && E.night ? 1 : 0);
    const L = E.night && s.lights?.length ? s.lights : [];
    G.uSpotN.value = Math.min(G.uSpotP.value.length, L.length);
    const beams = []; for (let i = 0; i < G.uSpotN.value; i++) {
      const q = L[i], aim = aimOf(q), k = aim && beams.length < MAX_BEAMS ? beams.length : -1;
      const y = (aim ? this.T.ground(q.x, q.z) : this.T.height(q.x, q.z)) + (q.h ?? 3.5) + (q.kind === 'flood' ? .16 : 0);
      G.uSpotP.value[i].set(q.x, y, q.z, 1 / Math.max(25, (q.r || 22) ** 2));
      G.uSpotC.value[i].set(q.col[0], q.col[1], q.col[2], q.kind === 'pole' ? 0 : 1);
      if (aim) { G.uSpotD.value[i].set(...aim, k + 1); if (k >= 0) beams.push({ i, k, dir: V(...aim) }); } else G.uSpotD.value[i].set(0, 0, 0, 0);
    }
    this.e.light(beams, E.night && s.park ? lampHeads(s).map(q => ({ p: V(q.x, this.T.height(q.x, q.z) + q.h, q.z), c: V(...q.col) })) : []);
    if (L.length) this.sky.direct.multiplyScalar(.16);
    G.uTreeLine.value = s.trees?.line ?? 2000; G.uForest.value = clamp((s.trees?.density ?? .4) * 1.25 + .05); this.load0 = s.trees?.load ?? clamp(.14 + (s.powder ?? .5) * .45 + (E.snow || 0) * .3); /* load: rime and storms can leave more on the trees than the snow on the ground tells */ G.uSnowLoad.value = this.load0; if (Math.abs((this.forest.baked ?? -1) - G.uSnowLoad.value) > .01) this.forest.bakeAtlas(); this.air(0); this.balance(9); this.ground.live = false; this.ground.relight(); this.e.cut = true;
  }
  // lessons keep the weather the place was set up with, unless you choose one yourself
  wxMode() { const m = this.opt.weather || 'place'; return this.mode === 'edit' || m === 'live' && this.calm ? 'place' : m; }
  setWeather(m) { this.opt.weather = m; const X = this.wx, f = X.fresh; X.set(this.wxMode(), m !== 'live'); X.fresh = X.mode === 'place' ? 0 : f; this.light(true); }
  settle(on) { if (!!this.calm === on) return; this.calm = on; if (!this.spec) return; const was = this.wx.mode; this.wx.set(this.wxMode(), true); if (this.wx.mode !== was) this.light(true); }
  // wind, fog, falling snow and white balance for the weather of this moment
  air(dt) {
    const X = this.wx, E = X.now, gust = X.gust ?? 1, w = E.wind * gust, a = X.moving ? .6435 + Math.sin(X.t * .017) * .2 : .6435, wx = w * Math.cos(a), wz = w * Math.sin(a); G.uWind.value.set(wx, wz); const wl = Math.hypot(wx, wz) || 1; G.uRockW.value.set(wx / wl, wz / wl, G.uTreeLine.value, clamp(.18 + E.wind * .08 + (this.spec?.powder ?? .5) * .25, .1, .85)); this.T.wind = wx; this.T.windZ = wz; this.T.fresh = X.cover; this.T.slides.fresh = X.fresh; this.fx.wind.set(wx, 0, wz); this.fx.snow = E.snow; this.e.lamps.snow = E.snow || 0; this.gale = w;
    const O = G.uCloudO.value, lift = 5 + E.wind * 2.2; O.x += Math.cos(a) * lift * dt; O.y += Math.sin(a) * lift * dt;
    G.uWx.value.set(X.cover, smooth(2.4, 4, w) * (1 - smooth(.3, 1, E.fog / .003) * .35), smooth(0, .0015, E.fog) * .55, 0); { const f = 1 - .66 * smooth(.0008, .007, E.fog); G.uSunCol.value.copy(this.sky.direct).multiplyScalar(f); G.uWx.value.w = (1 / f - 1) * .62; } G.uFog.value.set(8e-6 * E.haze + E.fog, 1 / 2400, this.alt, E.valley); G.uFogTint.value.set(...fogTint(this.alt, this.sky.u.uHaze.value, this.geoE?.dust));
  }
  // The picture is balanced as a camera does it: most of the light's colour goes, sunlit snow stays white and shade a little blue. Standing in the shade the balance leans towards the shade, over several seconds, so that riding through one does not turn the picture's colour. At night most of the blue stays. A step of more than 8 s sets it at once
  balance(dt) {
    if (!this.geoE) return; if ((this.shT = (this.shT || 0) - dt) <= 0) { this.shT = .3; const s = G.uSun.value, p = this.rider?.p, T = this.T; let k = 0; if (p && s.y < .8) for (let i = 1, d = 5; i < 15 && !k; i++, d *= 1.38) if (T.height(p.x + s.x * d, p.z + s.z * d) > p.y + .8 + s.y * d) k = 1; this.shK = k; if (dt > 8) this.shD = k; } this.shD = damp(this.shD ?? 0, this.shK, .3, Math.min(dt, .1)); if (this.sky.ice) this.sky.ice.shade = this.shD * .85;
    { const E = this.wx.now, dark = this.sky.dark, c = G.uSunCol.value, H = G.uSH.value, h = (this.up ||= V()).copy(H[0]).add(H[1]).sub(H[6]).sub(H[8]).addScaledVector(c, G.uWx.value.w * G.uSun.value.y / 3.14), l = v => v.x * .3 + v.y * .59 + v.z * .11, a = Math.max(1e-4, l(c)), b = Math.max(1e-4, l(h)), hi = dark > 0 ? dark : smooth(.02, .17, G.uSun.value.y), o = Math.max(smooth(.45, .95, b / (b + a * G.uSun.value.y / 3.14)) * Math.max(hi * (1 - dark * .6), smooth(.5, .8, E.cloud)), smooth(.001, .004, E.fog)), os = Math.max(o, this.shD * .2 * (1 - dark)), k = lerp(lerp(.76 * lerp(.27, 1, dark > 0 ? hi : smooth(.005, .115, G.uSun.value.y)) * this.sky.red, .9, o), .30, dark), wet = smooth(.001, .004, E.fog) * Math.max(0, G.uSun.value.y) / 3.14, bw = b + a * wet /* fog mixes sun and sky before they arrive */, q = ['x', 'y', 'z'].map(n => lerp(a / Math.max(1e-4, c[n]), bw / Math.max(1e-4, h[n] + c[n] * wet), os) ** k), t = this.e.mFinal.uniforms.uTint.value.set(...q); t.multiplyScalar(1 / l(t)); if (G.uSpotN.value > .5) { t.set(1, 1, 1); this.e.evK = .22; } else this.e.evK = lerp(lerp(.16, .78, o), .42 + .42 * G.uStreet.value.z, dark); } // a camera balances most of the light's colour away: the snow stays white and the shade goes blue
  }
  weather(dt) {
    const X = this.wx; if (!X.moving) { if (this.ground.live) this.ground.live = false; return; } X.step(dt); this.sky.flow({ ...this.geoE, ...X.now }, this.alt, this.q.strips || 240); this.air(dt); this.ground.live = true; const E = X.now;
    if (E.snow > .04 && (this.snowed += dt) > .5) { const left = Math.exp(-this.snowed * E.snow * .022); this.ground.snowed(left); this.powderBed?.fade(left); this.snowed = 0; }
    const load = clamp(this.load0 + X.cover * .4, 0, 1); G.uSnowLoad.value = load; if (Math.abs(this.forest.baked - load) > .09) this.forest.bakeAtlas();
  }
  async load(spec, progress) {
    this.ready = false; const say = async t => { progress?.(t); await nextFrame(); }; this.land.close(); await say('Surveying the mountain'); const T = this.T; this.geo = null; if (spec.base.type === 'real') { const b = await loadBase(spec.base.loc); T.mid = b.mid; T.far = b.far; T.own = b.own; T.ring = b.ring; T.wood = b.wood; T.cornices = b.cornices; T.skirt = b.skirt; T.lat = b.lat; T.bearing = b.bearing; this.geo = b; } else { T.cornices = []; T.own = T.ring = T.wood = T.skirt = T.lat = T.bearing = null; }
    if (spec.street) await loadStreets();
    await say('Shaping the snow'); T.features = []; T.cells.clear(); await T.raise(spec, nextFrame, 45); this.heli.wash.mesh.userData.late = !T.pads?.length; if (T.pads?.length) this.heli.load(); this.spec = spec; this.rider ||= new Rider(T);
    this.powderBed = new PowderBed();
    this.rider.powderBed = null;
    this.rider.slides = T.slides; await say('Setting up lifts, rails and trees'); this.wind.load(T); await this.ground.arrive(T, nextFrame); T.holed = () => { this.ground.dirty(); }; this.water.load(T, spec); this.steam.load(spec); this.cliffs.load(T); await nextFrame(); this.props.rebuild(T, spec); this.ground.coast(); this.e.matter.begin(); ahead(this.e, this.slip.parts); await nextFrame(); this.forest.load(T); await nextFrame(); this.fx.drift.load(T); await say('Waiting for the light'); this.light(); await nextFrame(); this.fx.clear();
    this.spawn = { x: spec.spawn?.x ?? T.pathX[clamp(Math.round((spec.spawn?.z ?? 990) + 1024), 0, 2047)], z: spec.spawn?.z ?? 990, h: spec.spawn?.h }; this.top = this.spawn; this.runs = runsAt(T, spec); this.setRun(spec.run || 0); this.spawns = spec.spawns ||= []; this.home(); this.sled.visible = false; this.heli.reset(); if (T.pads?.length) { await this.heli.load(); this.heli.ensureGuide().visible = false; /* made here, not when the first machine comes: a second rider takes a quarter of a second */ const steps = this.q.wash ?? 14; ahead(this.e, [], steps ? [this.heli.wash.mat(steps)] : []); } this.works.vol.clear(); this.works.touched = false; this.log.reset(); this.drop(this.spawn); this.rider.v.set(0, 0, 0); this.ground.addStamp(this.spawn.x, this.spawn.z, 0, 1, .1, .01, 0, 0); this.fx.add(this.spawn.x, this.rider.p.y, this.spawn.z, 0, 0, 0, .05, .01, 0, 0); /* builds the track and powder shaders now, not at the first move */ this.e.cut = true; this.e.warm = this.fx.warm = 3; this.ground.snowed(1); /* so nothing has to be built when it first snows or fogs in */ this.drawOnce(); this.ready = true; this.land.load(spec);
  }
  // The field has moved over the mountain (roam.js): what is looked up on it is made again, what stands on the mountain stays. was: where its middle lay
  // made: what `ahead` has worked out for it. riding: somebody is on the way there, so what can wait is done one thing a frame: trees and rocks stand where they stood, whatever field you see them from
  field(was, made, riding) {
    const T = this.T; this.wind.load(T, made?.wind); for (const _ of this.ground.loading(T, was, made?.ground)); this.water.load(T, this.spec); const L = this.then = [() => this.forest.load(T, made?.forest), () => this.cliffs.load(T, made?.cliffs), () => this.fx.drift.load(T)]; if (!riding) while (L.length) L.shift()(); this.rider.look = 0; if (T.features.some(o => o.f.dug)) this.props.dugSet(T);
  }
  // everything about the next field that takes long, in pieces, while the one you are on is still shown
  *ahead(T) { return { wind: yield* this.wind.make(T), ground: yield* this.ground.make(T), cliffs: yield* this.cliffs.make(T), forest: yield* this.forest.make(T) }; }
  // f is done at p; if that is elsewhere on the mountain, first the field goes there
  there(p, f) {
    const L = this.land, off = !L.on && !L.inside(p.x, p.z); if (off) { const no = L.no, go = () => { if (no !== L.no) return; if (L.on) return this.there(p, f); if (p === this.marker) this.marker = null; this.drop(this.spawn); }; /* the mountain round the place is still being unpacked, or cannot be had */ if (!L.opening) return go(); this.hooks.veil?.(true); L.opening.then(go).finally(() => this.hooks.veil?.(false)); return; } if (!L.on) return f(); L.seat(p); if (L.fits(p, 40)) return f(); const no = L.no;
    this.hooks.veil?.(true); L.go(p.x, p.z).then(ok => { if (ok && no === L.no) f(); }, e => { console.warn('the way there: ' + (e.message || e)); if (no === L.no && p !== this.spawn) { this.marker = null; this.drop(this.spawn); } }).finally(() => this.hooks.veil?.(false));
  }
  // the events held here: each has its own start and finish
  setRun(i) { this.run = this.runs[i] || this.runs[0] || null; this.runI = this.run ? this.runs.indexOf(this.run) : 0; this.spawn = this.run ? { ...this.run.start } : this.top; this.activeDrop = this.padAt(this.spawn); }
  // the landing where a line starts, if there is one: then the helicopter brings you
  padAt(p, r = 45) { let b = null; for (const d of this.T.pads || []) { const q = Math.hypot(d.x - p.x, d.z - p.z); if (q < r) { r = q; b = d; } } return b; } // the landing beside the start of the line, if it has one
  // features were edited
  refresh(kind = 'features') { const T = this.T; if (kind !== 'height') { T.setFeatures(this.spec.features); } this.props.rebuild(T, this.spec); this.ground.composite(); }
  replant() { this.T.plant(this.spec); this.forest.load(this.T); this.wind.load(this.T); this.ground.canopy(); }
  setup(ride) { const o = this.opt; Object.assign(this.rider.setup, defaultSetup, o.setup); if (ride) { this.mesh.u.uFill.value = .3; this.mesh.u.uCuff.value = false; } this.rider.setup.contest = !!(ride && this.run); /* helmets are compulsory in contests */ this.rider.assist = assistOf(o.assist, o.help); this.T.slides.rule(o, ride && this.run); this.mesh.style(this.rider.setup); this.walk.size = wearing(this.rider.setup); }
  drop(at) { const p = at || this.marker || this.spawn; this.there(p, () => this.put(p)); } // place the rider: marker, top, or a given spot
  put(at) {
    this.heli.cancel(); this.park(); this.wind.restart(); const p = at || this.marker || this.spawn; this.setup(true); this.rider.reset(p.x, p.z, p.v !== undefined || p !== this.spawn && p.h !== undefined ? p.h : wayOff(this.T, p.x, p.z, p.h, this.opt.setup.goofy)); /* a spawn point keeps the way you looked when you set it */ this.roll(p.v); this.rag.on = false; this.rag.bag = this.rag.wet = 0; this.bailP = null; this.bailT = this.bagT = this.buried = 0; this.body.reset(); this.cam.snap = true; this.e.cut = true; this.repN = 0; this.log.line = []; this.log.butter = null; this.out.trick = null; if (!this.others) { this.ground.clearTracks(); this.powderBed?.fade(.6); } this.T.slides.soften(.6); this.cliffs.resetCornices(); this.slip.clear(); this.fromTop = p === this.spawn; this.hooks.drop?.(true);
  }
  // you drop in already rolling, faster where it is steeper, so there is no long wait to get going again
  roll(v) { const R = this.rider; if (v === undefined || v === null) rollIn(R); else R.v.copy(R.f).multiplyScalar(v); }
  // ---- spawn points: up to twelve per mountain, one of them active
  setMarker() { const h = this.here; return h.down ? null : this.addSpawn(h.x, h.z, h.h); }
  addSpawn(x, z, h) {
    { const b = this.T.region || [-560, -1060, 560, 1070]; x = clamp(x, b[0] + 60, b[2] - 60); z = clamp(z, b[1] + 60, b[3] - 60); } let s = this.spawns.find(q => Math.hypot(q.x - x, q.z - z) < 4); if (s) { s.x = x; s.z = z; s.h = h; } else { if (this.spawns.length >= 12) this.spawns.splice(this.spawns.findIndex(q => q !== this.marker), 1); let n = 1; while (this.spawns.some(q => q.n === n)) n++; this.spawns.push(s = { x, z, h, n }); } this.activate(s); return s;
  }
  activate(s) { for (const q of this.spawns) q.on = q === s; this.marker = s; }
  removeSpawn(s) { const i = this.spawns.indexOf(s); if (i >= 0) this.spawns.splice(i, 1); if (this.marker === s) { const l = this.spawns.at(-1); this.marker = null; if (l) this.activate(l); } }
  home() { this.marker = this.spawns.find(s => s.on) || null; }
  get here() { const R = this.rider, d = this.on === 'fall' || this.on === 'board' && R.mode === 'bail'; if (d) { const p = this.rag.x[0]; return { x: p.x, z: p.z, h: Math.atan2(R.f.x * R.sw, -R.f.z * R.sw), speed: this.rag.speed, down: true }; } if (this.on === 'foot') { const W = this.walk; return { x: W.p.x, z: W.p.z, h: W.yaw, speed: W.speed }; } if (this.on === 'sled') { const S = this.sled; return { x: S.p.x, z: S.p.z, h: Math.atan2(S.f.x, -S.f.z), speed: S.speed }; } return { x: R.p.x, z: R.p.z, h: Math.atan2(R.f.x * R.sw, -R.f.z * R.sw), speed: R.speed }; }
  clearSpot(x, z, r = 1, ride = false) { return this.T.clearSpot(x, z, r, ride); } // nearest place without a tree, a rail or a cliff
  // ---- on and off the board and the snowmobile
  park() { this.on = 'board'; if (this.walk.act >= 0 || this.works.touched) { this.walk.act = -1; this.works.settle(); } this.walk.tool = false; this.works.hide(); this.works.sh.visible = false; this.bk = 1; }
  morph(stepOff = false) { this.steppingOff = stepOff; this.from = this.body.data.slice(); this.bk = 0; }
  stepOff() {
    const R = this.rider; if (R.mode !== 'ground') return 'air'; if (R.speed > 3.2) return 'fast'; this.morph(true); const c = this.e.cam.getWorldDirection(V()), h = this.here; const p = this.clearSpot(R.p.x, R.p.z, .3); this.walk.enter(this.T, p.x, p.z, h.h); this.walk.stepped = STEP_OFF; this.on = 'foot'; const w = this.walkCam; w.yaw = Math.atan2(c.x, -c.z); w.pitch = -.22; w.snap = true; w.free = 1; this.glide(); return 'ok';
  }
  strapIn() { const W = this.walk; this.park(); this.setup(true); this.rider.reset(W.p.x, W.p.z, W.yaw); this.morph(); const from = this.from; this.body.reset(); this.body.act('strap'); this.from = from; this.cam.snap = true; this.glide(); this.log.line = []; this.hooks.drop?.(); }
  // every part of a falling body that touches the snow marks it: hips and shoulders plough, hands and knees scratch, the board cuts a line where it lies
  dent(dt) {
    const G = this.rag, T = this.T, x = G.x, pw = T.surface(x[0].x, x[0].z, this.dsf ||= {}).powder || 0, thin = smooth(0, .25, T.depthAt(x[0].x, x[0].z)); let on = 0;
    for (const [i, r, w] of [[0, .13, .17], [1, .13, .15], [2, .1, .18], [3, .12, .10], [5, .06, .06], [6, .05, .05], [8, .06, .06], [9, .05, .05], [10, .1, .10], [11, .08, .07], [13, .1, .10], [14, .08, .07]]) {
      const p = x[i], over = p.y - T.height(p.x, p.z) - r; if (over > .035) continue; if (i < 3) on++; const vx = (p.x - G.o[i].x) * 240, vz = (p.z - G.o[i].z) * 240, v = Math.hypot(vx, vz), dx = v > .2 ? vx / v : 0, dz = v > .2 ? vz / v : 1, go = clamp(v / 4), k = (1 - clamp(over / .035) * .6) * thin;
      this.ground.addStamp(p.x, p.z, dx, dz, Math.max(w * 1.1, Math.min(.4, v * dt)), w, lerp(.010 + go * .012, .085 + w * .35, clamp(pw * 1.5)) * k, lerp(.006 + go * .02, .03 + go * .05, clamp(pw * 1.5)) * k, 0, 0, clamp(.25 + go * .7), .35, dx, dz, go * .6);
    }
    if (G.n > 16) { const a = x[16], b = x[17], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, over = (a.y + b.y) / 2 - T.height(mx, mz) - .13; if (over < .05) { const vx = (a.x - G.o[16].x) * 240, vz = (a.z - G.o[16].z) * 240, v = Math.hypot(vx, vz), go = clamp(v / 4), s = v > .2 ? 1 / v : 0; this.ground.addStamp(mx, mz, G.f.x, G.f.z, .70, clamp(Math.abs(vx * G.f.z - vz * G.f.x) * dt * .62, .07, .22) /* scraping sideways it leaves one smooth patch, not a line a frame */, lerp(.022, .12, clamp(pw * 1.5)), lerp(.012 + go * .016, .05, clamp(pw * 1.5)), 0, 0, clamp(.3 + go * .6), .5, s ? vx * s : G.f.x, s ? vz * s : G.f.z, go); } }
    this.sink = damp(this.sink || 0, on ? .008 + clamp(pw * 1.5) * .075 : 0, 9, dt);
  }
  tumble(dt) { // snow knocked up each time a falling body hits: a cloud in powder, a scatter of chips on packed snow
    if (this.water.fall(this.rag, dt, this.fx)) { const w = this.water; if (w.t0 > 1.1 && w.t0 - dt <= 1.1) this.hooks.event?.({ type: 'wet' }, this.rider); return; }
    this.dent(Math.min(dt, .05));
    this.rung = Math.max(0, (this.rung || 0) - dt); if (this.rag.clang > 1 && !this.rung) { this.rung = .12; if (this.rag.struck?.k === 'tree') this.fx.drift.knock(this.T, this.rag.struck.mx, this.rag.struck.mz, this.rag.clang); this.hooks.event?.({ type: 'clank', v: 1 + this.rag.clang, kind: this.rag.stuff }, this.rider); }
    this.dust = Math.max(0, (this.dust || 0) - dt); const h = this.rag.hit, p = this.rag.x[0]; if (h < 2.5 || this.dust > 0) return; const pw = this.T.surface(p.x, p.z, this.rsf ||= {}).powder || 0; this.dust = .05 + .12 * (1 - Math.min(1, pw * 2)); this.fx.burst(p, V(0, 1, 0), V(), clamp(h / 14) * (.3 + .4 * Math.min(1, pw * 2)), pw);
  }
  callSled() { const W = this.walk, S = this.sled; if (S.live && S.p.distanceTo(W.p) < 4.5) { this.mount(); return 'mount'; } const a = W.yaw, p = this.clearSpot(W.p.x + Math.sin(a) * 2.6 + Math.cos(a) * 1.4, W.p.z - Math.cos(a) * 2.6 + Math.sin(a) * 1.4, 1.5); S.place(this.T, p.x, p.z, a); this.fx.burst(S.p, V(0, 1, 0), V(), .5, .5); return 'call'; }
  mount() { this.morph(); if (this.works.touched) this.works.settle(); this.walk.tool = false; this.works.hide(); this.works.sh.visible = false; this.on = 'sled'; this.orb = 0; this.cam.snap = true; this.glide(); }
  dismount() { const S = this.sled; if (S.speed > 3) return false; this.morph(); const h = this.here, p = this.clearSpot(S.p.x - S.r.x * 1.05, S.p.z - S.r.z * 1.05, .3); this.walk.enter(this.T, p.x, p.z, h.h); this.on = 'foot'; const w = this.walkCam, c = this.e.cam.getWorldDirection(V()); w.yaw = Math.atan2(c.x, -c.z); w.pitch = -.22; w.snap = true; this.glide(); return true; }
  toSled() { const S = this.sled; this.drop({ x: S.p.x, z: S.p.z, h: Math.atan2(S.f.x, -S.f.z) }); this.on = 'sled'; this.bk = 1; this.orb = 0; }
  arrive(at, how) { this.there(at, () => this.come(at, how)); }
  come(at, how) { this.put(at); if (how === 'foot') { this.walk.enter(this.T, this.rider.p.x, this.rider.p.z, this.here.h); this.on = 'foot'; this.walkCam.yaw = this.walk.yaw; this.walkCam.pitch = -.22; this.walkCam.snap = true; } else if (how === 'sled') { this.sled.place(this.T, this.rider.p.x, this.rider.p.z, this.here.h); this.on = 'sled'; this.orb = 0; } }
  standUp() { const p = this.rag.x[0], q = this.clearSpot(p.x, p.z, .3); this.morph(); this.rag.on = false; this.walk.enter(this.T, q.x, q.z, this.here.h); this.on = 'foot'; this.walkCam.yaw = this.walk.yaw; this.walkCam.snap = true; this.glide(); this.hooks.drop?.(); }
  glide() { const c = this.e.cam; this.cb = { p: c.position.clone(), q: c.quaternion.clone(), f: c.fov, t: 0 }; } // ease from this view into the next camera
  ease(dt) { const b = this.cb, c = this.e.cam; if (!b) return; b.t += dt / .6; if (b.t >= 1) { this.cb = null; c.updateProjectionMatrix(); return; } const k = smooth(0, 1, b.t), f = c.fov; c.position.lerpVectors(b.p, c.position, k); c.quaternion.slerpQuaternions(b.q, c.quaternion.clone(), k); c.fov = lerp(b.f, f, k); c.updateProjectionMatrix(); c.fov = f; this.e.cut = b.t < .5; }
  settled(d, dt) { if (!(this.bk < 1)) return d; this.bk += dt / (this.steppingOff ? STEP_OFF : .38); return blend(this.from, d, smooth(0, 1, this.bk), this.pose, this.steppingOff); }
  recover() { const p = this.rag.x[0], q = cliffRecover(this.T, p, this.bailP, safeSpot, this.rider.assist); this.rider.reset(q.x, q.z, wayOff(this.T, q.x, q.z, undefined, this.opt.setup.goofy)); rollIn(this.rider); this.rag.on = false; this.rag.bag = this.rag.wet = 0; this.bailP = null; this.bailT = this.bagT = this.buried = 0; this.body.reset(); this.body.act('rise'); this.e.cut = true; this.hooks.drop?.(); }
  pullBag() { if (this.bagT > 0) return false; this.bagT = .001; this.rag.bag = .1; this.hooks.event?.({ type: 'airbag' }, this.rider); return true; }

  // -------- one frame. dt is real time; I the input state
  frame(dt, I) {
    if (!this.ready) return; const R = this.rider, still = this.mode === 'replay' && !this.rp.play, sdt = dt * this.time * (this.mode === 'replay' ? still ? 0 : this.rp.rate : 1); this.pdt = still ? 0 : dt * this.time; this.e.photo = still; this.e.open = this.mode === 'replay' || this.mode === 'menu'; this.e.wall = dt;
    const halt = this.mode === 'pause' && !this.others; if (this.others && (this.mode === 'pause' || this.others.hold)) I = this.on === 'foot' || this.on === 'sled' && this.sled.speed < 1 ? IDLE : SAFE; /* riding together the mountain does not stop for you: you brake and stand while the menu is open */ if (this.mode === 'ride' || this.mode === 'pause' && this.others) { if (this.on === 'board') this.ride(sdt, I, dt); else if (this.on === 'heli') this.heli.frame(sdt, I, dt); else this.roam(sdt, I); this.ease(dt); } else if (this.mode === 'map') this.hooks.map?.(dt); else if (this.mode === 'replay') this.playReplay(dt); else if (this.mode === 'edit') this.hooks.edit?.(dt); else if (this.mode === 'menu') this.menu(dt);
    if (this.then?.length) this.then.shift()(); if (this.mode === 'ride' || this.mode === 'replay' || this.mode === 'pause') this.land.step(this.focus, this.mode === 'replay' ? this.pr.v : this.on === 'foot' ? this.walk.v : this.on === 'sled' ? this.sled.v : R.v, this.mode === 'replay');
    const T = this.T, e = this.e, fdt = Math.min(this.pdt, .05); /* in a replay the snow and the clothes move as slowly as the rider, and stop with him */ G.uTime.value += fdt - Math.min(sdt, .05); if (this.ready && !halt && this.mode !== 'map' && this.mode !== 'edit') { this.weather(fdt); this.balance(e.cut ? 9 : fdt); this.wind.frame(this, fdt); } this.others?.frame(fdt, dt); if (!halt) { if (this.mode === 'ride' || this.mode === 'pause') this.heli.update(fdt); if (this.mode !== 'map') { this.ground.tracks(this.focus); this.fx.ambient(T, this.spec, e.cam.position, this.mode === 'replay' ? fdt : sdt); this.fx.drift.update(this, fdt, e.cam); } this.mesh.outdoors(fdt, T, this.fx, this.on === 'board' && this.mode === 'ride' ? this.rider : null); this.slip.frame(T.slides, fdt, this.fx.wind, this.focus, this.body, this.mode === 'ride' ? clamp(this.bagT / .35) : 0); this.cliffs.update(fdt, T, this.fx, this.mode === 'ride' && this.on === 'board' ? this.rider : null); this.fx.spray.film = this.mode === 'replay' ? 1 : 0; this.fx.update(T, fdt, e.cam); this.fx.flakes(this, fdt, e.cam); this.props.update(G.uTime.value, this); } this.forest.update(e.cam);
    this.ground.riderShade(this.mesh);
    e.render(halt ? 0 : Math.min(sdt, .05), this.focus, this.ground);
  }
  // What the board leaves behind. Flat it presses a shallow lane; on edge it cuts a narrow, deep groove and throws the snow to the outside; sideways it scrapes a wide patch and ploughs a bank in front of itself
  track(R, dt) {
    const trail = this.trail ||= new Trail();
    if (R.mode === 'bail' && this.pitY) this.sink = (this.sink || 0) + this.pitY; const pit = this.pitY = R.mode === 'ground' && R.dive > .01 ? R.dive / Math.max(.4, R.n.y) : 0; /* after a drop the board goes down into deep snow and leaves a hole */
    if (R.mode !== 'ground' || R.speed < .25 || this.T.slides.feel.plate >= 0 /* on a plate that moves: the marks would stay behind on the bed */) { this.sink = damp(this.sink || 0, 0, 10, dt); trail.lift(); return; } const g = this.ground, E = Math.abs(R.edge), pw = R.sf.powder, ice = R.sf.ice, s = Math.sign(R.edge) || 1, sp = R.speed, sl = clamp((Math.abs(R.slip) - .5) / 3.5), L = smooth(0, .5, pw), dir = Math.sign(R.slip) || s;
    const room = this.T.depthAt(R.p.x, R.p.z), cut = smooth(.08, .45, E) * (1 - sl), hard = (1 - ice * .65) * smooth(0, .25, this.T.hit?.d.rock ? .1 : room) /* no trench where a hand of snow lies on rock */, load = clamp(.75 + (R.carveG || 1) * .25, .8, 1.5), dx = R.v.x / sp, dz = R.v.z / sp;
    const w = lerp(lerp(.130, .038, cut), lerp(.150, .105, cut), L), o = cut * s * (.130 - w), baseCut = lerp(lerp(.010, .034 * load, cut) + sl * .008, lerp(.105, .19, cut) + sl * .03, L) * hard, baseRim = lerp(lerp(.003, .019, cut) + sl * .034, lerp(.045, .085, cut) + sl * .06, L) * hard, deb = clamp(lerp(.12 + cut * .55 + sl * .85, .35 + cut * .4 + sl * .4, L)) * hard, berm = clamp((cut * -s + sl * dir * 1.0) || 0, -1, 1);
    const q = R.powder;
    const dep = q ? lerp(baseCut, Math.min(.22, q.cut + .10 * q.pack + .035 * cut), q.gain) : baseCut;
    const rim = q ? lerp(baseRim, q.rim + .023 * cut, q.gain) : baseRim;
    const side = o * Math.hypot(R.r.x, R.r.z) / Math.max(.05, Math.hypot(R.f.x, R.f.z)), sort = (e, len, d, r, W = w, B = berm, D = deb) => [e, side, len, W, d, r, cut * s, B, D, lerp(.95, .45, L) + .42 * (q?.pack || 0), sl];
    // in the first picture on the snow the trail begins where the board came down, not where it has got to since
    const down = !trail.on && R.landT < dt * 1.5, tx = R.p.x - R.v.x * R.landT, tz = R.p.z - R.v.z * R.landT, lay = p => { if (down) trail.to(g, tx, tz, R.f.x, R.f.z, dx, dz, p); trail.to(g, R.p.x, R.p.z, R.f.x, R.f.z, dx, dz, p); };
    this.sink = damp(this.sink || 0, this.T.hit ? 0 : q ? lerp(dep * lerp(.6, .8, L), Math.min(dep, R.sink + .11 * q.pack), q.gain) : dep * lerp(.6, .8, L), 14, dt);
    if (pit > .04) { const k = smooth(.05, .6, pit); lay(sort(-R.sup, lerp(.62, .82, k), dep + pit, rim + .07 * k, lerp(w, .27, k), 0, 1)); return; }
    if (Math.abs(R.pit) > .07) { lay(sort(-Math.sign(R.pit) * .56 - R.sup, .15, dep * 1.3 + .006, rim * 1.2 + .004, .125)); return; } // one end down leaves a short, deep mark that smears round with the spin
    lay(sort(-R.sup, .60, dep, rim)); if (down && R.landImpact > .08) { const k = clamp(R.landImpact * 1.5); trail.print(g, tx, tz, Math.atan2(R.f.z, R.f.x), Math.atan2(dz, dx), Math.hypot(R.f.x, R.f.z), sort(-R.sup, .74, dep + lerp(.018, .09, L) * k, rim + lerp(.02, .07, L) * k, .16, 0, clamp(deb + .5 * k)), trail.way); }
  }
  // snow sticks to the board and the clothes: it builds up in powder, on landings and in falls, and shakes off again
  snowOn(R, dt) {
    const m = this.mesh, C = this.cake ||= { b: .46, d: .30 }, wet = this.water.inn && R.mode === 'ground' || R.mode === 'bail' && this.water.t0 > 0, pw = wet ? 0 : R.sf.powder || 0, down = R.mode === 'bail', air = R.mode === 'air', go = R.mode === 'ground' ? clamp(R.speed / 9) : 0; C.b += dt * (go * pw * .30 * Math.max(0, .80 - C.b) + go * clamp(Math.abs(R.slip) / 6) * .07 - (C.b - .38) * (air ? .10 : R.mode === 'rail' ? .3 : .025)); C.d += dt * (go * pw * .16 * Math.max(0, .47 - C.d) + this.fx.snow * .06 * Math.max(0, .55 - C.d) + (down && this.rag.speed > 1 ? .7 * Math.max(0, lerp(.56, .94, clamp(pw * 1.5)) - C.d) : 0) - (C.d - .24) * .03);
    if (R.mode === 'ground' && R.landT < dt * 1.5) { C.b += clamp(R.landImpact) * lerp(.05, .25, pw); C.d += clamp(R.landImpact) * lerp(.02, .16, pw); } if (wet) C.b = C.d = 0; C.b = clamp(C.b, .1, .95); C.d = clamp(C.d, .1, .92); m.bu.uCake.value = C.b; m.u.uDust.value = C.d;
  }
  // the board rides down in the snow it has pressed, and the rider with it
  sunk(d) { const s = (this.sink || 0) + (this.pitY || 0); if (s < .002) return d; const p = this.sk ||= new Float32Array(PN); p.set(d); shift(p, -s); return p; }
  headState(d) { const h = this.hs ||= { p: V(), n: V(), f: V(), u: V() }; at(d, 'neck', h.n); at(d, 'crown', h.p); at(d, 'headF', h.f); h.u.copy(h.p).sub(h.n).normalize(); h.p.lerp(h.n, .45); return h; }
  camState(R, d) { const h = this.headState(d); const c = this.cs ||= { c: V(), v: V(), camF: V() }; c.c.copy(R.mode === 'bail' ? at(d, 'pelvis', V()) : R.c); if (R.mode === 'ground' && R.leg) { const q = at(d, 'pelvis', V()).sub(R.c); c.off = (c.off || V()).lerp(q.setY(0), .2); } else c.off?.multiplyScalar(.9); if (c.off && R.mode !== 'bail') c.c.addScaledVector(c.off, .8); /* film the rider, not the board: in a turn the board goes out from under the body, the body stays where it is in the picture */ if (R.mode !== 'bail') { c.v.copy(R.v); c.camF.copy(R.camF); } else { c.v.copy(this.rag.x[0]).sub(this.rag.o[0]).multiplyScalar(240 * this.time); } return Object.assign(c, { mode: R.mode === 'bail' ? 'ground' : R.mode, airH: R.airH, hang: R.mode === 'air' && !R.wallAir ? R.airT + R.tLand : 0, speed: R.mode === 'bail' ? this.rag.speed : R.speed, headP: h.p, headF: h.f, headU: h.u, sideK: this.opt.setup.goofy ? -1 : 1, wall: R.mode === 'air' && R.wallAir, bal: R.mode === 'rail' ? R.bal : 0, grain: R.mode === 'ground' ? (1 - clamp((R.sf?.powder || 0) * 2.2)) * (.28 + .72 * (1 - (R.sf?.groom || 0))) * smooth(3, 20, R.speed) : 0, heli: this.heli.h?.live ? this.heli.h.p : null }); }
  ride(dt, I, real) {
    const R = this.rider, out = this.out; out.trick = out.bail = out.review = null; const was = R.mode; let air = R.mode === 'air' ? R.airT : 0;
    // A named solo line also sets setup.contest for the helmet. Only a tour
    // or a shared room needs to exclude the player's local snow history.
    R.powderBed = this.others || this.hooks.inTour?.() ? null : this.powderBed;
    if (R.mode !== 'bail') { const D = dt + (this.late || 0) * this.time; if (I.sub) for (const q of I.sub) { R.step(Object.assign(this.isub ||= {}, I, q), D * q.k); this.tape.put(R.t, this.isub); } /* what the thumbs did between the two pictures, in the order they did it */ else { R.step(I, D); this.tape.put(R.t, I); } this.late = 0; const S = this.sled; if (S.live && R.speed > 3 && R.mode !== 'bail' && Math.abs(R.p.x - S.p.x) < 3 && Math.abs(R.p.z - S.p.z) < 3) { const q = V().copy(R.p).sub(S.p); if (Math.abs(q.dot(S.r)) < .55 && Math.abs(q.dot(S.f)) < 1.5 && Math.abs(q.dot(S.u)) < .85) R.bail('Hit the snowmobile'); } } for (const e of R.events) { this.hooks.event?.(e, R); if (e.tree) this.fx.drift.knock(this.T, e.tree.mx, e.tree.mz, e.into); } this.log.update(R, dt, out); if (R.events.length || R.mode === 'rail') out.review = this.tape.watch(R);
    for (const e of R.events) this.cam.event(e, R); R.events.length = 0; let d;
    if (this.bagT > 0) this.bagT += dt;
    if (R.mode === 'bail') { if (!this.rag.on) { this.bailP = { x: R.p.x, z: R.p.z, y: R.p.y, tk: R.fell === 'air' ? { x: R.tkP.x, z: R.tkP.z, y: R.tkP.y } : null }; this.track(R, dt); this.rag.start(this.body, R, this.T.slides.floor()); this.rag.wet = 0; this.fx.burst(R.p, R.n, R.v, .8, R.sf.powder || 0); } this.rag.bag = this.bagT > 0 ? clamp(this.bagT / .35) : 0; this.T.slides.tick(dt); d = this.rag.step(dt, I?.lt || 0); this.bailT += dt; this.buried = Math.max(0, this.T.height(this.rag.x[3].x, this.rag.x[3].z) - this.rag.x[3].y); this.tumble(dt); }
    else { d = this.body.update(R, Math.max(dt, .0005)); if (!this.water.touch(R, dt, this.fx)) { this.track(R, dt); this.fx.rider(R, dt); } else this.trail?.lift(); }
    if (this.T.slides.events.length) { for (const e of this.T.slides.events) { this.cam.event(e, R); this.hooks.event?.(e, R); } this.T.slides.events.length = 0; }
    d = this.settled(d, dt); this.snowOn(R, dt); d = this.sunk(d); this.mesh.apply(d, G.uTime.value, R.speed); const c = this.camState(R, d); c.far = 1; this.focus.copy(c.c); this.cam.update(c, this.T, dt); this.record(d, R, dt); if (out.trick) this.mark(out.trick.name, out.trick.air); if (was !== 'bail' && R.mode === 'bail') this.mark('Fall');
  }
  // -------- walking, driving, and being thrown off
  as(mode, c, v, f, speed, sf) { const q = this.px; q.mode = mode; q.c.copy(c); q.v.copy(v); q.p.copy(c); q.f.set(f.x, 0, f.z).normalize(); q.camF.copy(q.f); q.r.set(-q.f.z, 0, q.f.x); q.speed = speed; q.sf.powder = sf?.powder || 0; q.sf.ice = sf?.ice || 0; return q; }
  roam(dt, I) {
    const T = this.T, S = this.sled, W = this.walk, B = this.body, t = G.uTime.value; dt = Math.max(dt, .0005); T.slides.tick(dt); this.out.trick = null; let q, d;
    if (this.on === 'foot') {
      const C = this.walkCam, busy = W.tool && I.alt; if (!busy && Math.hypot(I.rx, I.ry) > .06) C.turn(I.rx * 2.7 * dt, I.ry * 1.8 * dt); if (W.tool && W.act < 0 && Math.hypot(I.lx, I.ly) < .12 && C.free > 0) { const a = Math.atan2(Math.sin(C.yaw - W.yaw), Math.cos(C.yaw - W.yaw)); W.yaw += a * (1 - Math.exp(-7 * dt)); }
      const surface = W.step(I, C.yaw, dt, T); if (W.deep > .02) for (const s of [-1, 1]) this.water.stir({ x: W.p.x + Math.cos(W.yaw) * .13 * s, y: W.p.y, z: W.p.z + Math.sin(W.yaw) * .13 * s }, { x: Math.sin(W.yaw), z: -Math.cos(W.yaw) }, W.speed * (.6 + .5 * Math.sin(W.phase * 6.28 + s)), .1, .1, dt, this.fx); if (S.live) { S.step(IDLE, dt, T, true); const x = W.p.x - S.p.x, z = W.p.z - S.p.z, a = x * S.r.x + z * S.r.z, b = x * S.f.x + z * S.f.z; if (Math.abs(a) < .72 && Math.abs(b) < 1.55) { const k = (a < 0 ? -.72 : .72) - a; W.p.x += S.r.x * k; W.p.z += S.r.z * k; } }
      const cut = W.act; this.works.update(W, I, dt, true); if (cut < .12 && W.act >= .12) this.hooks.work?.('cut'); const down = walkPose(B, W, surface, dt, t); for (const p of down) { this.ground.addStamp(p.x + p.fx * .06, p.z + p.fz * .06, p.fx, p.fz, .145, .052, .014 + W.powder * .15, .010 + W.powder * .035, 0, 0, .35 + W.powder * .3, .8); this.hooks.step?.(W.powder); if (W.powder > .4) for (let i = 0; i < 4; i++) this.fx.add(p.x, T.height(p.x, p.z) + .05, p.z, W.v.x * .6 + (Math.random() - .5) * .8, .5 + Math.random() * .7, W.v.z * .6 + (Math.random() - .5) * .8, .5, .06 + Math.random() * .08, .22, 0); }
      d = this.settled(B.pack(), dt); this.works.hold(d, W.toolK > .3, at); q = this.as('foot', V(W.p.x, W.p.y + .95, W.p.z), W.v, V(Math.sin(W.yaw), 0, -Math.cos(W.yaw)), W.speed, W.sf); this.fx.du.uSee.value.copy(q.c); this.mesh.apply(d, t, 2 + W.speed); this.focus.copy(q.c); C.update(W.p, W, T, dt);
    } else if (this.on === 'sled') {
      const was = S.airT, vy = S.v.y; S.step(I, dt, T); if (S.struck) { this.fx.drift.knock(T, S.struck.x, S.struck.z, S.struck.v * 1.5); S.struck = null; } /* it weighs more than a rider */ if (was > .3 && S.airT === 0) { this.hooks.thud?.(clamp(-vy / 9)); this.cam.hit(-vy); this.fx.burst(S.p, S.n, S.v, clamp(-vy / 10), S.sf.powder || 0); } sitPose(B, S, dt, t); d = this.settled(B.pack(), dt); if (this.water.wet(S.p, 1)) this.water.stir(S.p, S.f, S.speed, 1.3, .35, dt, this.fx); else S.fx(this.fx, this.ground, dt); q = this.as('sled', B.P.pelvis, S.v, S.f, S.speed, S.sf); q.airH = S.airT > .15 ? Math.max(0, S.p.y - T.height(S.p.x, S.p.z)) : 0; this.fx.du.uSee.value.copy(q.c); this.mesh.apply(d, t, S.speed); this.focus.copy(q.c); this.orb = damp(this.orb, I.rx * 2.7, 6, dt); const c = this.camState(q, d); c.far = 1.3; c.mode = S.airT > .15 ? 'air' : 'ground'; c.sideK = 0; this.cam.update(c, T, dt, this.orb);
      if (S.crash) { q.mode = 'bail'; q.w.copy(S.w); q.v.copy(S.v).multiplyScalar(.9); q.v.y += 1.4; this.rag.start(B, q, T, false); this.on = 'fall'; this.bailT = 0; this.fx.burst(S.p, S.n, S.v, .8, .5); this.hooks.thrown?.(S.crash); S.v.multiplyScalar(.35); }
    } else { // thrown off the snowmobile
      S.step(IDLE, dt, T); this.rag.step(dt); sledBoard(B.P, S); d = B.pack(); this.bailT += dt; q = this.as('bail', this.rag.x[0], V(), this.px.f.clone(), this.rag.speed, null); this.tumble(dt); this.mesh.apply(d, t, 2); const c = this.camState(q, d); c.far = 1.1; this.focus.copy(c.c); this.cam.update(c, T, dt);
    }
    this.record(d, q, dt);
  }
  // -------- replay: a ring buffer of finished poses plus what the effects need
  record(d, R, dt) {
    this.clock = (this.clock || 0) + dt; this.repAcc += dt; if (this.repAcc < 1 / RHZ - 5e-4) return; (this.repT ||= new Float64Array(RN))[this.repN % RN] = this.clock; (this.repW ||= new Uint8Array(RN))[this.repN % RN] = R.wallAir ? 1 : 0; // every picture knows when it was taken, or a replay would run too fast on a slow computer and unevenly on a fast one
    this.repAcc = Math.min(this.repAcc - 1 / RHZ, 1 / RHZ); const o = (this.repN % RN) * (PN + RS), B = this.rep; B.set(d, o); const m = MODES.indexOf(R.mode), S = this.sled, c = R.mode === 'bail' ? this.rag.x[0] : R.c;
    B.set([m, c.x, c.y, c.z, R.v.x, R.v.y, R.v.z, R.f.x, R.f.y, R.f.z, R.r.x, R.r.y, R.r.z, R.n.x, R.n.y, R.n.z, R.p.x, R.p.y, R.p.z, R.edge, R.slip, R.carveG, R.landT, R.landImpact, R.sf.powder || 0, R.sf.ice || 0, R.speed, R.camF.x, R.camF.y, R.camF.z, R.airH, R.sw, R.load, +(this.works.sh.visible), +S.live, S.p.x, S.p.y, S.p.z, S.q.x, S.q.y, S.q.z, S.q.w, S.steer, S.thr, S.load > 0 ? 1 : 0, S.rpm, R.sup || 0, R.pit || 0, R.yawRate || 0, R.press || 0], o + PN); S.keep(this.repN % RN, RN); this.repN++;
  }
  get repLen() { return Math.min(this.repN, RN) / RHZ; }
  mark(n, d = 0) { const L = this.marks ||= []; L.push({ n, t: this.clock, d }); if (L.length > 60) L.shift(); } // what was landed when, for the time line of the replay
  startReplay() {
    if (this.repN < 30) return false; const n = Math.min(this.repN, RN), base = this.repN - n, B = this.rep, W = PN + RS, M = this.film = new Film(this.T, { n, s: PN, modes: MODES, t: i => this.repT[(base + i) % RN], row: i => { const o = (base + i) % RN * W; return B.subarray(o, o + W); }, wall: i => this.repW[(base + i) % RN] }, { cam: this.opt.cam, fov: this.opt.gfx.fov, goofy: this.opt.setup.goofy, sun: G.uSun.value.clone() }), t0 = this.repT[base % RN];
    const marks = (this.marks || []).filter(m => m.t - m.d > t0 && m.t - t0 <= M.end + .1).map(m => { const b = m.t - t0, k = M.keys.find(k => b > k.a && b < k.b + .5); return { n: m.n, a: k && m.n !== 'Fall' ? k.a : Math.max(0, b - (m.d || .5)), b: k && m.n !== 'Fall' ? k.b : b }; }), last = marks.at(-1), from = Math.max(0, last && last.a > M.end - 14 ? Math.min(last.a - 2.6, M.end - 2) : M.end - 9);
    this.rp = { t: from, from, len: M.end, marks, n, rate: 1, play: true, yaw: 2.4, pitch: -.05, dist: 5.2, fov: 55, zoom: 1, cam: this.shotCam || 'Tripod', get auto() { return this.cam !== 'Orbit'; } }; this.mode = 'replay'; this.fx.clear(); this.e.cut = true; this.cam.snap = true; this.pr = { f: V(), r: V(), n: V(), p: V(), v: V(), c: V(), camF: V(), u: V(), sf: {} }; return true; }
  playReplay(dt) {
    const r = this.rp, M = this.film, step = r.play ? dt * r.rate : 0; r.t += step; if (r.t >= M.end) { r.t = r.loop === false ? M.end : r.from; if (r.loop !== false) this.e.cut = true; } r.t = clamp(r.t, 0, M.end); if (r.t < (r.seen ?? 0)) { this.trail?.lift(); this.fx.drift.forget(); this.pr.felt = null; } r.seen = r.t; M.seek(r.t); const k = M.k, a = M.clip.row(M.at[1]), b = M.clip.row(M.at[2]); this.pdt = step;
    M.blend(PN, this.pose); const s = PN, P = this.pr, g = (v, o) => v.set(lerp(a[s + o], b[s + o], k), lerp(a[s + o + 1], b[s + o + 1], k), lerp(a[s + o + 2], b[s + o + 2], k)); M.mix(M.c, 3, this.fc ||= [0, 0, 0]); P.c.fromArray(this.fc); g(P.v, 4); g(P.f, 7).normalize(); g(P.r, 10).normalize(); g(P.n, 13).normalize(); g(P.p, 16); P.u.copy(P.n); g(P.camF, 27).normalize(); const m = MODES[a[s]]; Object.assign(P, { mode: m === 'bail' ? 'ground' : m, edge: a[s + 19], slip: a[s + 20], carveG: a[s + 21], landT: a[s + 22], landImpact: a[s + 23], speed: a[s + 26], airH: a[s + 30], sw: a[s + 31], sup: a[s + 46], pit: a[s + 47], yawRate: a[s + 48], press: a[s + 49] }); P.sf.powder = a[s + 24]; P.sf.ice = a[s + 25];
    this.works.hold(this.pose, a[s + 33] > .5, at); const S = this.rs ||= Object.assign(Object.create(this.sled), { p: V(), q: new THREE.Quaternion(), v: V(), f: V(), r: V(), u: V(), sf: P.sf }); S.live = a[s + 34] > .5; if (S.live) { g(S.p, 35); const o = s + 38; S.q.set(a[o], a[o + 1], a[o + 2], a[o + 3]); S.q.slerp(new THREE.Quaternion(b[o], b[o + 1], b[o + 2], b[o + 3]), k); S.steer = a[s + 42]; S.thr = a[s + 43]; S.load = a[s + 44]; S.rpm = a[s + 45]; S.v.copy(P.v); S.speed = P.speed; S.recall(a.byteOffset / 4 / (PN + RS), b.byteOffset / 4 / (PN + RS), k); S.draw(step); if (step > 0 && m === 'sled') { if (this.water.wet(S.p, 1)) this.water.stir(S.p, S.f, S.speed, 1.3, .35, step, this.fx); else S.fx(this.fx, this.ground, step); } } else S.draw();
    this.fx.drift.follow(this.T, P, P.c, step); this.mesh.apply(this.pose, G.uTime.value, P.speed); if (step > 0 && m !== 'bail' && !this.water.touch(P, step, this.fx)) { this.fx.rider(P, step); this.track(P, step); } else if (step > 0) this.trail?.lift(); this.focus.copy(P.c);
    if (r.auto) { if (M.take(r.cam, r.t, this.e.cam, r.zoom)) this.e.cut = true; }
    else { const f = this.free; const d = V(Math.sin(r.yaw) * Math.cos(r.pitch), Math.sin(r.pitch), -Math.cos(r.yaw) * Math.cos(r.pitch)); f.p.copy(P.c).addScaledVector(d, -r.dist); f.p.y = Math.max(f.p.y + .2, this.T.height(f.p.x, f.p.z) + .3); f.yaw = r.yaw; f.pitch = Math.asin(clamp((P.c.y + .1 - f.p.y) / Math.max(.5, f.p.distanceTo(P.c)), -1, 1)); f.apply(r.fov, dt); }
  }
  // attract shot behind the menus
  menu(dt) {
    if (this.heli.phase !== 'off') this.heli.reset(); if (this.on !== 'board') this.park(); this.menuT += dt; const T = this.T, R = this.rider, t = this.menuT; if (!this.menuPose) { this.setup(); const ms = this.spec?.menuSpot; this.land.seat(ms || this.spawn); if (ms) R.reset(ms.x, ms.z, ms.h ?? .9); else R.reset(this.spawn.x + 3, this.spawn.z - 40, .9); this.menuPose = true; this.cam.snap = true; this.body.reset(); } R.v.set(0, 0, 0); R.speed = 0; R.crouch = .22; R.yawRate = 0; const f = V(R.n.x, 0, R.n.z).normalize(); R.f.set(-f.z, 0, f.x).multiplyScalar(this.opt.setup.goofy ? 1 : -1); R.basis(); R.edge = -.12 * (this.opt.setup.goofy ? -1 : 1); R.com(); R.mode = 'ground'; R.twist = Math.sin(t * .4) * .08; const d = this.body.update(R, dt); this.mesh.apply(d, G.uTime.value, 3 + this.spec.env.wind); this.focus.copy(R.c);
    this.mesh.u.uCuff.value = this.inspectGear === 'Boots';
    this.mesh.bu.uCake.value = this.inspectGear ? .02 : .45;
    // Narrow screens put the controls below the preview. Keep the
    // camera above the snow and tilt down to frame the top 38%.
    const stacked = this.riderMenu && innerWidth <= 760;
    if (this.inspectGear) {
      const v = this.mesh.v, c = this.e.cam, face = this.inspectGear === 'Goggles' || this.inspectGear === 'Neck';
      const forward = face ? v.headF : v.boardF, up = face ? v.crown.clone().sub(v.neck).normalize() : v.boardU;
      const across = V().crossVectors(forward, up).normalize().multiplyScalar(this.opt.setup.goofy ? -1 : 1);
      let target = face ? v.neck.clone().lerp(v.crown, .59).addScaledVector(forward,.055)
        : v.board.clone().addScaledVector(forward,.27).addScaledVector(up,.135);
      const rear = this.inspectGear === 'Bindings';
      // Sweep from the lens to the temple so both strap positions are visible.
      const angle = .78 + .74 * Math.sin(t * .42);
      let view = face ? forward.clone().multiplyScalar(Math.cos(angle)).addScaledVector(across, Math.sin(angle))
        : forward.clone().addScaledVector(across, (rear ? -1.55 : .32) + .39*Math.sin(t*.55)).addScaledVector(up,.52);
      let distance = face ? .59 : .89;
      if (this.inspectGear === 'Gloves') {
        const side = this.opt.setup.goofy ? 'R' : 'L';
        target = v['wr' + side].clone().lerp(v['tip' + side], .45);
        view = v['sh' + side].clone().sub(v.neck).normalize().addScaledVector(v.chestF, .55);
        distance = .67;
      } else if (this.inspectGear === 'Backpack') {
        target = v.pelvis.clone().lerp(v.neck, .66);
        view = v.chestF.clone().negate().addScaledVector(v.chestU, .3).addScaledVector(v.boardF, .45 * Math.sin(t * .5));
        distance = 1.55;
      } else if (this.inspectGear === 'Chest') {
        target = v.pelvis.clone().lerp(v.neck, .62);
        view = v.chestF.clone().addScaledVector(v.chestU, .12).addScaledVector(v.boardF, .55 * Math.sin(t * .5));
        distance = 1.45;
      } else if (this.inspectGear === 'Hips') {
        target = v.pelvis.clone().addScaledVector(v.chestU, .02);
        view = v.chestF.clone().multiplyScalar(-Math.cos(t * .4)).addScaledVector(v.boardF, 1.1 * Math.sin(t * .4)).addScaledVector(v.chestU, .22);
        distance = 1.45;
      } else if (this.inspectGear === 'Board') {
        target = v.board.clone();
        view = across.clone().addScaledVector(up, 1.15).addScaledVector(forward, .5 * Math.sin(t * .4));
        distance = 2.7;
      } else if (this.inspectGear === 'Neck') {
        target = v.neck.clone().lerp(v.crown, .18);
        view = v.headF.clone().addScaledVector(across, .95).addScaledVector(up, .42);
        distance = .83;
      }
      const margin = stacked ? 0 : Math.max(400, innerWidth*.31) / innerWidth;
      const dist = distance * (stacked ? 2.5 : Math.max(1, .95/(c.aspect*Math.max(.35, 1-margin))));
      c.position.copy(target).addScaledVector(view.normalize(), dist);
      c.up.set(0,1,0); c.lookAt(target); c.fov = 36; c.updateProjectionMatrix();
      if (stacked) c.rotateX(-Math.atan(.62 * Math.tan(Math.PI/10)));
      else c.translateX(-dist * Math.tan(Math.PI/10) * c.aspect * margin);
      this.mesh.u.uFill.value = 2;
      return;
    }
    const c = this.e.cam, m = this.menuCam || { yaw: .3, d: 4.6, h: .3, x: -1, fov: 40, y: .2, swing: .1, fill: 0 }; this.mc ||= { ...m }; for (const k in m) this.mc[k] = damp(this.mc[k] ?? m[k], m[k], 2.6, dt); const M = this.mc, gs = this.opt.setup.goofy ? 1 : -1, a = Math.atan2(R.f.x * -gs, R.f.z * gs) + M.yaw + Math.sin(t * (M.swing > .5 ? .38 : .11)) * (M.swing ?? .1); this.mesh.u.uFill.value = M.fill || .3; const dir = V(Math.sin(a), 0, -Math.cos(a)), side = V(-dir.z, 0, dir.x); const x = stacked ? 0 : M.x, tgt = R.c.clone().add(V(0, M.y, 0)).addScaledVector(side, x); c.position.copy(R.c).addScaledVector(dir, stacked ? -7.5 : -M.d).addScaledVector(side, x * .6); c.position.y = Math.max(c.position.y + M.h, T.height(c.position.x, c.position.z) + .4); c.up.set(0, 1, 0); c.lookAt(tgt); if (stacked) c.rotateX(-Math.atan(.62 * Math.tan(M.fov * Math.PI / 360))); if (Math.abs(c.fov - M.fov) > .01) { c.fov = M.fov; c.updateProjectionMatrix(); }
  }
}
