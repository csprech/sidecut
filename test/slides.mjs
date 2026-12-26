// Sluffs and slab avalanches: triggers, mode rules, Voellmy runout and deposition, slab fracture propagation, rider push/carry/airbag, track erasure, audio synthesis, and determinism.
import * as THREE from 'three';
import { Terrain } from '../src/terrain.js'; import { Rider, DT, ASSIST } from '../src/physics.js'; import { Body, Ragdoll } from '../src/pose.js';
import { Slides, STEP } from '../src/avalanche.js'; import { Marks } from '../src/render/marks.js'; import { Synth, P, K, NP } from '../src/audio/dsp.js';
import { slope, real, I0 } from './lib.mjs';

let bad = 0; const ok = (c, t) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${t}`); if (!c) bad++; };
const powSlope = (deg, o = {}) => { const T = slope(deg, [], { groom: { width: 0, smooth: 1 }, powder: .95, ice: 0, ...o }); T.slides = new Slides(T); return T; };
// 42 deg steep headwall transitioning smoothly into an 8 deg concave gully runout trap below z = 0
function runoutTerrain(gully = 0) {
  const T = new Terrain(), s1 = Math.tan(42 * Math.PI / 180), s2 = Math.tan(8 * Math.PI / 180); T.mid = new Float32Array(1024 * 1024);
  let y = 500; for (let j = 0; j < 1024; j++) {
    const z = (j - 511.5) * 8, t = Math.max(0, Math.min(1, (z + 40) / 80)); y += 8 * (s2 + (s1 - s2) * t * t * (3 - 2 * t));
    if (!gully) T.mid.fill(y, j * 1024, j * 1024 + 1024);
    else for (let i = 0; i < 1024; i++) { const x = (i - 511.5) * 8; T.mid[j * 1024 + i] = y + gully * Math.min(x * x * .018, 80); }
  }
  T.far = new Float32Array(512 * 512); T.build({ base: { type: 'x' }, rough: 0, groom: { width: 0, smooth: 1 }, features: [], ice: 0, powder: .95 }); T.slides = new Slides(T); return T;
}

// 1. Mode rules & sluff triggering
{
  const T = powSlope(42); const S = T.slides;
  S.rule({ slides: 'auto', assist: 'standard' }, null); ok(S.mode === 'loose', 'auto + standard -> loose sluffs');
  S.rule({ slides: 'auto', assist: 'sim' }, null); ok(S.mode === 'real', 'auto + sim -> real avalanches');
  S.rule({ slides: 'real', assist: 'sim' }, { name: 'Slopestyle' }); ok(S.mode === 'loose', 'contest runs disable slab release');
  S.rule({ slides: 'real', assist: 'sim' }, { name: 'Spine', pts: [[0, 100], [0, -100]] }); ok(S.mode === 'real', 'freeride line keeps real avalanches');
  S.rule({ slides: 'off', assist: 'sim' }, null); ok(S.mode === 'off', 'explicit off disables slides');

  // Off mode: carving steep powder produces zero tiles
  const R = new Rider(T); R.slides = S; R.assist = ASSIST.standard; R.reset(0, 200, 0); R.v.copy(R.f).multiplyScalar(10);
  for (let i = 0; i < 180; i++) R.sub({ ...I0(), lx: i < 90 ? .85 : -.85 });
  ok(S.n === 0 && S.stat.vol === 0, 'off mode leaves snow untouched');

  // Loose mode on steep 42 deg powder triggers a real Voellmy sluff
  S.rule({ slides: 'loose', assist: 'standard' }, null);
  R.reset(0, 200, 0); R.v.copy(R.f).multiplyScalar(10);
  for (let i = 0; i < 240; i++) R.sub({ ...I0(), lx: i < 120 ? .9 : -.9 });
  ok(S.n > 0 && S.stat.vol > 1 && S.stat.v > 2, `steep powder carve triggers Voellmy sluff: ${S.n} tiles, ${S.stat.vol.toFixed(1)} m3, ${S.stat.v.toFixed(1)} m/s`);

  // Gentle 18 deg slope does not trigger a running sluff
  const Tg = powSlope(18), Rg = new Rider(Tg); Rg.slides = Tg.slides; Rg.assist = ASSIST.standard; Rg.reset(0, 200, 0); Rg.v.copy(Rg.f).multiplyScalar(10);
  for (let i = 0; i < 240; i++) Rg.sub({ ...I0(), lx: i < 120 ? .9 : -.9 });
  ok(Tg.slides.n === 0 && Tg.slides.stat.vol === 0, 'gentle 18 deg slope does not sluff');
}

// 2. Voellmy runout, entrainment, scouring, deposition, and clean ground restore
{
  const T = runoutTerrain(), S = T.slides; S.mode = 'loose';
  const yBeforeTop = T.play[(1024 + 120) * 1024 + 512], pwBeforeTop = T.surf[((1024 + 120) * 1024 + 512) * 4 + 1];
  const initVol = S.add(0, 120, 6, 0, -4, false) + S.shake(0, 120, 3, .8, 0, -4);
  let maxV = 0, maxVol = 0, nan = false, scourScars = 0, debScars = 0;
  for (let i = 0; i < 60 * 35; i++) {
    S.tick(STEP);
    for (const q of S.scars) { if (q.dep > 0) scourScars++; if (q.rim > .02 && q.deb > .5) debScars++; } S.scars.length = 0;
    if (S.stat.v > maxV) maxV = S.stat.v;
    if (S.stat.vol > maxVol) maxVol = S.stat.vol;
    if (!Number.isFinite(S.stat.v) || !Number.isFinite(S.stat.vol)) nan = true;
    if (i > 120 && !S.busy) break;
  }
  let scoured = 0, piled = 0;
  for (const [, o] of S.undo) for (let q = 0; q < 256; q++) { if (o.dz[q] < -.02) scoured++; if (o.dz[q] > .02) piled++; }
  ok(!nan && maxV > 6 && maxV <= 42, `Voellmy acceleration realistic and bounded: peak ${maxV.toFixed(1)} m/s`);
  ok(maxVol > initVol * 1.4, `entrainment grows slide volume on steep slope: ${initVol.toFixed(1)} -> ${maxVol.toFixed(1)} m3`);
  ok(!S.busy && scoured > 20 && piled > 20, `slide arrests on runout apron: scoured ${scoured} cells, deposited ${piled} cells, scourScars ${scourScars}, debScars ${debScars}`);
  ok(debScars > 10 && scourScars > 10, 'scouring and deposition emit bed and debris pile scars');
  // hide(true/false) and soften(0) cleanly restore terrain
  const sampleIdx = (1024 + 120) * 1024 + 512;
  const changedY = T.play[sampleIdx];
  S.hide(true); ok(Math.abs(T.play[sampleIdx] - yBeforeTop) < 1e-4, 'hide(true) restores untouched terrain for saving');
  S.hide(false); ok(Math.abs(T.play[sampleIdx] - changedY) < 1e-4, 'hide(false) puts slide bed back');
  S.soften(0); ok(Math.abs(T.play[sampleIdx] - yBeforeTop) < 1e-4 && T.surf[sampleIdx * 4 + 1] === pwBeforeTop, 'soften(0) restores original height and powder');
}

// 3. The slab: where it can break, that nothing shows before it moves, plates that slide, break, and lie as blocks
{
  const T = powSlope(38); const S = T.slides, P = S.plates; S.mode = 'real'; S.fresh = .18; const cj = 1110; let ci = 0; for (let i = 640; i < 720 && !ci; i++) if (S.slabAt(i, cj)?.layer > .9) ci = i; const cx = ci - 512, cz = cj - 1024; // where the weak layer is: it lies in pockets
  ok(ci > 0 && S.slabAt(ci, cj).layer > .9 && [...Array(100)].some((_, i) => S.slabAt(300 + i * 4, cj)?.layer === 0), 'the weak layer lies in pockets: there are places with it and places without');
  T.wind = 0; T.windZ = -9; const hLee = S.slabAt(ci, cj); T.windZ = 9; const hWind = S.slabAt(ci, cj); // downhill is -z
  ok(hLee.lee > .95 && hWind.lee < .05 && hLee.weak > hWind.weak * 1.4, `lee loading raises slab hazard: lee=${hLee?.weak.toFixed(2)} vs windward=${hWind?.weak.toFixed(2)}`);
  T.windZ = -9; const y0 = T.play[cj * 1024 + ci], pts = [...Array(500)].map((_, i) => [cx + ((i * 37) % 70 - 35), cz + ((i * 53) % 70 - 45)]), h0 = pts.map(q => T.height(...q)), s0 = pts.map(q => T.surface(...q, {}).powder), y1 = T.height(cx, cz);
  const fired = S.triggerSlab(cx, cz, { by: 'landing' }); ok(fired && S.events.some(e => e.type === 'slab' && e.by === 'landing' && e.crown > .2), 'a slab lets go and says what set it off');
  let n = 0; while (P.jobs.length && n < 40) { S.tick(STEP); n++; } const mv = () => P.P.filter(p => !p.fixed), worst = Math.max(...pts.map((q, i) => Math.abs(T.height(...q) - h0[i]))), sf = Math.max(...pts.map((q, i) => Math.abs(T.surface(...q, {}).powder - s0[i])));
  ok(n < 16 && mv().length > 12 && worst < .005 && sf < .02, `cut into ${mv().length} plates within ${n} steps, and one stands as high and in the same snow as before: ${(worst * 1000).toFixed(1)} mm`);
  ok(mv().every(p => p.size > 1.1 && p.size < 8 && p.D > .15 && p.D < .9) && T.play[cj * 1024 + ci] < y0 - .2, `plates ${Math.min(...mv().map(p => p.size)).toFixed(1)} to ${Math.max(...mv().map(p => p.size)).toFixed(1)} m wide, ${mv()[0].D.toFixed(2)} m thick; the bed lies free under them`);
  let v1 = 0, lean = 0, jump = 0, sunk = 0, gone = 0, small = 0, blocksEarly = 0; const med = a => a.sort((x, y) => x - y)[a.length >> 1] || 0, was = new Map();
  for (let i = 0; i < 60 * 14; i++) { S.tick(STEP); if (i === 58) v1 = med(mv().map(p => Math.hypot(p.vx, p.vz))); if (i < 90) blocksEarly = Math.max(blocksEarly, S.blocks.length); S.blocks.length = S.scars.length = 0; for (const p of mv()) { if (p.size > 2) lean = Math.max(lean, Math.hypot(p.lx, p.lz)); const o = was.get(p); if (o !== undefined) jump = Math.max(jump, Math.abs(p.y - o) - Math.hypot(p.vx, p.vz) * STEP * 1.6); was.set(p, p.y); sunk = Math.max(sunk, T.ground(p.x, p.z) + p.D * .55 - p.y); } if (i === 420) small = med(mv().map(p => p.size)); }
  ok(v1 > .3 && v1 < 2.5 && blocksEarly === 0, `it starts slowly, as plates: ${v1.toFixed(1)} m/s after a second, and nothing is thrown up`);
  ok(lean < .55 && jump < .08 && sunk < .3, `no plate of two metres stands up (${(Math.atan(lean) * 57.3).toFixed(0)} degrees at most), none jumps (${jump.toFixed(3)} m) or sinks into the ground (${sunk.toFixed(2)} m)`);
  ok(small > .4 && small < 2 && S.n > 0, `after seven seconds the plates are blocks of ${small.toFixed(2)} m in flowing snow`);
  ok(Math.abs(T.height(cx, cz) - (y1 - hLee.thick)) < .25, 'where it broke one now stands on the bed, a slab lower');
  const Tr = runoutTerrain(), Sr = Tr.slides, Pr = Sr.plates; Sr.mode = 'real'; ok(Sr.triggerSlab(0, 62, { thick: .5 }), 'a slab above a runout'); for (let i = 0; i < 60 * 60 && Sr.busy; i++) { Sr.tick(STEP); Sr.blocks.length = Sr.scars.length = 0; } const rest = Pr.P.filter(p => !p.fixed), at = rest.map(p => p.y); for (let i = 0; i < 300; i++) Sr.tick(STEP); ok(!Sr.busy && rest.length > 5 && Pr.P.filter(p => !p.fixed).length === rest.length && rest.every((p, i) => p.y === at[i]), `it comes to rest below, and ${rest.length} blocks stay lying there`);
  Sr.soften(.45); ok(Pr.n === 0 && !Sr.raised, 'a new start clears the blocks');
  const Tc = powSlope(38), Rc = new Rider(Tc); Rc.slides = Tc.slides; Rc.assist = ASSIST.chill; Tc.slides.rule({ slides: 'real', assist: 'chill' }, null); ok(Tc.slides.mode === 'loose', 'with all assists on no slab ever breaks');
  // quiet riding does not set it off, a slash is warned first, and going on after the warning sets it off
  const ride = (carve, land) => { const T = powSlope(38), S = T.slides; T.wind = 0; T.windZ = -9; S.mode = 'real'; S.fresh = .1; const R = { mode: 'ground', speed: 9, landT: 9, landImpact: 0, carveG: carve, slip: 0, sink: 0, n: new THREE.Vector3(0, Math.cos(38 / 57.3), -Math.sin(38 / 57.3)), p: new THREE.Vector3(cx, 0, cz), v: new THREE.Vector3(0, 0, -9), sf: { groom: 0, powder: .95 } }; const E = []; for (let i = 0; i < 300; i++) { S.now += STEP; S.feels(R, land && i % 100 === 40 ? land : 0); for (const e of S.events) E.push(e.type); S.events.length = 0; if (E.includes('slab')) break; } return E; };
  const quiet = ride(.3, 0), hard = ride(1.5, 0), big = ride(.2, 1.3); ok(quiet.length === 0 && hard[0] === 'cracks' && hard.at(-1) === 'slab' && big[0] === 'slab', `riding quietly: ${quiet.join(',') || 'nothing'}; slashing on: ${hard.join(', ')}; a very hard landing: ${big.join(',')}`);
}

{
  // Organic rider trigger on real Haines 1 m DEM
  const Th = real('haines', { env: { wind: 7 } }); Th.slides = new Slides(Th); Th.slides.mode = 'real'; Th.slides.fresh = .2;
  let spot = null;
  for (let j = 1350; j < 1650 && !spot; j += 8) for (let i = 650; i < 980 && !spot; i += 8) { const h = Th.slides.slabAt(i, j); if (h && h.weak > .55) spot = { x: i - 512, z: j - 1024, h }; }
  ok(!!spot, spot ? `found natural wind-loaded slab pocket on Haines at ${spot.x},${spot.z} (weak=${spot.h.weak.toFixed(2)}, thick=${spot.h.thick.toFixed(2)} m)` : 'found slab pocket on Haines');
  if (spot) {
    const Rh = new Rider(Th); Rh.slides = Th.slides; Rh.assist = ASSIST.sim; Rh.reset(spot.x, spot.z, 0); Rh.v.set(0, 0, -10); Rh.speed = 10;
    Rh.landT = .01; Rh.landImpact = 1.1; Rh.sink = .1; Th.slides.was = 9;
    Th.slides.board(Rh, STEP);
    ok(Th.slides.events.some(e => e.type === 'slab' || e.type === 'cracks'), `heavy landing on Haines slab pocket triggers ${Th.slides.events.map(e => e.type).join(',')}`);
  }
}

// 4. Rider interaction: sluff push, sweep-off-feet, ragdoll carry & airbag buoyancy
{
  const T = powSlope(40), S = T.slides; S.mode = 'real'; S.fresh = .2; T.wind = 0; T.windZ = -9;
  S.triggerSlab(0, 120);
  for (let i = 0; i < 120; i++) S.tick(STEP); // build deep fast avalanche front
  const R = new Rider(T); R.slides = S; R.assist = ASSIST.sim; R.reset(0, 96, 0); R.v.set(0, 0, -1);
  let pushed = false, bailed = false, why = '';
  let secs = 0, first = 0; for (let i = 0; i < 9 / DT; i++) {
    R.sub({ ...I0(), lt: 1 }, DT); if (i % Math.round(STEP / DT) === 0) S.scars.length = S.blocks.length = 0;
    if (S.feel.plate >= 0 && R.speed > 1.5) pushed = true; if (pushed && !first) first = i * DT; secs = i * DT;
    if (R.mode === 'bail') { bailed = true; why = R.why; break; }
  }
  ok(pushed && bailed && /avalanche|slab/.test(why), `whoever only stands on it is carried off (after ${first.toFixed(1)} s) and goes down after ${secs.toFixed(1)} s: "${why}"`);

  // Compare ragdoll carry with and without airbag in identical settling avalanche inside a gully terrain trap
  const simCarry = withBag => {
    const Tr = runoutTerrain(1), Sr = Tr.slides; Sr.mode = 'real'; Sr.fresh = .22; Tr.wind = 0; Tr.windZ = -9;
    const Rr = new Rider(Tr); Rr.slides = Sr; Rr.assist = ASSIST.sim; Rr.reset(0, 32, 0); Rr.v.set(0, 0, -4);
    const B = new Body(); B.update(Rr, STEP);
    Sr.triggerSlab(0, 58);
    for (let i = 0; i < 70; i++) Sr.tick(STEP);
    const rag = new Ragdoll(); rag.start(B, Rr, Sr.floor()); rag.bag = withBag ? 1 : 0; rag.wet = 0;
    const z0 = rag.x[0].z;
    for (let i = 0; i < 60 * 16; i++) { Sr.tick(STEP); rag.step(STEP); if (!Sr.busy && i > 180) break; }
    const buried = Tr.height(rag.x[3].x, rag.x[3].z) - rag.x[3].y;
    return { dist: z0 - rag.x[0].z, wet: rag.wet, buried, pile: Sr.piled(rag.x[3].x, rag.x[3].z) };
  };
  const noBag = simCarry(false), bag = simCarry(true);
  ok(noBag.dist > 5 && noBag.wet > .2, `avalanche carries ragdoll downhill: ${noBag.dist.toFixed(1)} m, wet=${noBag.wet.toFixed(2)}, pile=${noBag.pile.toFixed(2)} m`);
  ok(noBag.buried > .25 && bag.buried < noBag.buried - .12, `airbag keeps head higher in settled debris: buried ${bag.buried.toFixed(2)} m (pile ${bag.pile.toFixed(2)} m) vs ${noBag.buried.toFixed(2)} m without bag`);
}

// 5. Determinism: identical ride gives bit-exact identical slide
{
  const runOnce = () => {
    const T = powSlope(40); T.wind = -4; T.windZ = -8; const S = T.slides; S.mode = 'real'; S.fresh = .15;
    const R = new Rider(T); R.slides = S; R.assist = ASSIST.sim; R.reset(0, 200, 0); R.v.set(0, 0, -10);
    for (let i = 0; i < 180; i++) R.sub({ ...I0(), lx: Math.sin(i * .08) * .9 });
    S.triggerSlab(0, 140);
    for (let i = 0; i < 120; i++) S.tick(STEP);
    let hSum = 0, dzSum = 0;
    for (let q = 0; q < S.n; q++) { const o = S.live[q] * 256; for (let k = 0; k < 256; k++) hSum += S.h[o + k]; }
    for (const [, o] of S.undo) for (let k = 0; k < 256; k++) dzSum += Math.abs(o.dz[k]);
    return { n: S.n, v: S.stat.v, vol: S.stat.vol, area: S.stat.area, hSum, dzSum, broken: S.broken.size };
  };
  const a = runOnce(), b = runOnce();
  ok(JSON.stringify(a) === JSON.stringify(b), `deterministic bit-exact replay: ${JSON.stringify(a)}`);
}

// 6. Marks erasure inside slide path & audio synthesis
{
  const gl = new Proxy({}, { get: () => () => 0 }), r = { autoClear: true, getContext: () => gl, state: { activeTexture() { }, bindTexture() { }, unbindTexture() { } }, properties: { get: () => ({}) }, setRenderTarget() { }, render() { } };
  const m = new Marks(r); m.size(256, 0); m.size(0, 256);
  m.add(0, 0, 0, 1, .6, .13, .04, .02);   // narrow board track inside slide path
  m.add(10, 0, 0, 1, .6, .13, .04, .02);  // board track outside slide path
  m.add(0, 0, 0, 1, 1.5, 1.3, .05, 0);    // wide slide scar inside slide path
  m.update({ x: 0, z: 0 });
  m.bury(0, 0, 2.5);
  ok(m.log[15] > 1e8 && m.log[16 + 15] < 10 && m.log[32 + 15] < 10 && m.buried, 'Marks.bury erases board tracks in slide path while preserving outside tracks and wide scars');

  const sy = new Synth(48000), p = new Float32Array(NP);
  p[P.live] = 1; p[P.out] = 1; p[P.around] = 1; p[P.board] = 1; p[P.slide] = .9; p[P.slideV] = 14; p[P.slideAz] = .4;
  sy.set(p); sy.hit(K.crack, 1.2, 0); sy.hit(K.bag, 1);
  let e = 0, okAudio = true;
  for (let b = 0; b < 60; b++) { sy.block(); for (let j = 0; j < sy.L.length; j++) { const v = sy.L[j], w = sy.R[j]; if (!Number.isFinite(v) || !Number.isFinite(w)) okAudio = false; e += v * v + w * w; } }
  ok(okAudio && e > 1e-4, `slide + fracture + airbag DSP runs cleanly: energy=${e.toFixed(4)}`);
}

console.log(bad ? `${bad} FAILED` : 'slides ok');
process.exit(bad ? 1 : 0);
