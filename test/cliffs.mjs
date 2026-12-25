// Big mountain physics: deep-snow drops, cliff roll-offs & wall glances, steep braking & jump turns, falls & self-arrest, steep spawns, rock wear & sharks, thin air & ridge wind, and coaching. Part of: npm test
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { Terrain } from '../src/terrain.js'; import { Rider, ASSIST, safeSpot, rollIn } from '../src/physics.js';
import { airDensity, windExposure, cliffRecover } from '../src/cliff.js'; import { Body, Ragdoll } from '../src/pose.js';
import { coach } from '../src/tricks.js'; import { I0 } from './lib.mjs';

const D = Math.PI / 180, tan = a => Math.tan(a * D);
// Lightweight synthetic survey terrain (fills only the needed arrays once per test case)
function field(H, S = () => 1.5, o = {}) {
  const T = new Terrain(), h = new Float32Array(1024 * 2048), snow = new Uint8Array(1024 * 2048); T.mid = new Float32Array(1024 * 1024); T.far = new Float32Array(512 * 512);
  for (let j = 0; j < 1024; j++) { const z = (j - 511.5) * 8; for (let i = 0; i < 1024; i++) T.mid[j * 1024 + i] = H((i - 511.5) * 8, z); }
  for (let j = 0; j < 2048; j++) { const z = j + .5 - 1024; for (let i = 0; i < 1024; i++) { const x = i + .5 - 512; h[j * 1024 + i] = H(x, z); snow[j * 1024 + i] = Math.max(0, Math.min(255, Math.round(S(x, z) / .02))); } }
  T.own = { h, snow }; T.build({ base: { type: 'real' }, rough: 0, groom: { width: 0, smooth: 40, x0: 0 }, powder: 1, ice: 0, features: [], trees: { density: 0 }, env: { temp: -8 }, ...o }); return T;
}
const lay = (T, g, p, i, temp = -8) => { const old = T.surface.bind(T); T.spec.env = { ...T.spec.env, temp }; T.pack = null; T.surface = (x, z, o) => { old(x, z, o); if (!T.hit) { o.groom = g; o.powder = p; o.ice = i; } return o; }; return T; };
const cliff = (h, above = 25, below = 45, S = () => 1.8, run = 0) => field((x, z) => 1500 + (z > 0 ? z * tan(above) : z > -run ? h / run * z : -h + (z + run) * tan(below)), S);
const face = (deg, S = () => 1.5, y0 = 1500) => field((x, z) => y0 + z * tan(deg), S);
function ride(T, x, z, o, ctl) {
  const R = new Rider(T); R.assist = ASSIST[o.as || 'standard']; R.reset(x, z, o.h ?? 0); if (o.v) R.v.copy(R.f).multiplyScalar(o.v);
  const ev = [], n = Math.round((o.secs || 7) * 240);
  for (let k = 0; k < n; k++) { const t = k / 240, I = I0(); if (ctl && ctl(I, R, t, ev) === false) break; R.sub(I); for (const e of R.events) ev.push(e); R.events.length = 0; if (R.mode === 'bail' && !o.on) break; }
  return { R, ev };
}

test('deep snow plunges and absorbs big cliff drops while thin snow bottoms out', () => {
  const drop = (depth, ly = 0, as = 'standard', h = 15, below = 35) => {
    let deep = 0; const T = lay(cliff(h, 25, below, () => depth), 0, .95, 0);
    const q = ride(T, 0, 3, { as, v: 6, secs: 8 }, (I, R, t) => { if (R.mode === 'air' && R.airT > .1) I.ly = ly; if (R.mode === 'ground' && t > .6) { deep = Math.max(deep, R.dive || 0); if (R.landT > 1.2) return false; } });
    return { q, deep, b: q.ev.find(e => e.type === 'bail'), l: q.ev.find(e => e.type === 'land' && e.air > .2) };
  };
  const deepPow = drop(2.5), shallowPow = drop(.25);
  assert.ok(!deepPow.b && deepPow.deep > .35, `deep snow should plunge and ride away: bail=${deepPow.b?.why} hole=${deepPow.deep}`);
  assert.ok(shallowPow.b || shallowPow.deep < deepPow.deep * .5, `shallow snow cannot cushion like deep powder: bail=${shallowPow.b?.why} hole=${shallowPow.deep}`);
  const fwd = drop(1.5, 1, 'sim', 12, 45), back = drop(1.5, -.5, 'sim', 12, 45);
  assert.equal(fwd.b?.why, 'Went over the front', 'leaning forward into deep snow pitches over the front');
  assert.ok(!back.b, 'leaning back rides away: ' + back.b?.why);
});

test('rolling off a steep cliff lip leaves the edge cleanly and grazing a sheer wall deflects without auto-bailing', () => {
  const T = lay(cliff(10, 20, 45, () => 1.5, 0), 0, .95, 0);
  let rollAir = 0, popAir = 0, leftDeg = 0;
  const r1 = ride(T, 0, 3.6, { as: 'standard', v: 2, secs: 7 }, (I, R) => { if (R.mode === 'air') { if (!leftDeg) leftDeg = Math.acos(R.tn.y) / D; rollAir = Math.max(rollAir, R.airT); } if (rollAir > .2 && R.mode === 'ground' && R.landT > .8) return false; });
  const r2 = ride(T, 0, 3.6, { as: 'standard', v: 2, secs: 7 }, (I, R) => { if (R.mode === 'ground' && !popAir) I.rt = R.p.z > 1.8 ? 1 : 0; if (R.mode === 'air') popAir = Math.max(popAir, R.airT); if (popAir > .2 && R.mode === 'ground' && R.landT > .8) return false; });
  assert.ok(rollAir > .7 && leftDeg < 70, `slow roll-off must leave into air before riding an 80° wall: air=${rollAir} left=${leftDeg}`);
  assert.ok(popAir > rollAir + .35, `popping off clears higher/longer: pop=${popAir} roll=${rollAir}`);
  assert.ok(!r1.ev.find(e => e.type === 'bail') && !r2.ev.find(e => e.type === 'bail'));
  // Wall glance vs hard wall slam on an 81° rock wall
  const Tw = lay(cliff(12, 25, 45, (x, z) => z < 1 && z > -3 ? 0 : 1.5, 2), 0, .95, 0);
  const graze = ride(Tw, 0, 1.3, { as: 'standard', v: 1.5, secs: 6 }, (I, R, t) => { if (R.mode === 'ground' && R.p.z < -4 && R.landT > .8) return false; });
  assert.ok(!graze.ev.find(e => e.type === 'bail'), 'glancing past a cliff wall should not auto-bail: ' + graze.ev.find(e => e.type === 'bail')?.why);
  // Direct hard impact into sheer rock wall bails
  const R = new Rider(Tw); R.assist = ASSIST.standard; R.reset(0, -.5, 0); R.mode = 'air'; R.airT = .5; R.p.set(0, Tw.height(0, -.5) - .1, -.5); R.c.copy(R.p).addScaledVector(R.u, .8); R.v.set(0, -1, 8); R.scrape(R.landN.set(0, .15, -1).normalize(), Tw.height(0, -.5), 1 / 240);
  assert.equal(R.mode, 'bail'); assert.equal(R.why, 'Hit a rock');
});

test('steep braking, holding, jump turns, compression and gentle ridge starts on 40-55 degrees', () => {
  const F45 = face(45);
  // Brake from 40 km/h on 45° deep powder, chalk and glare ice
  const brake45 = (g, p, i, temp) => {
    const T = lay(F45, g, p, i, temp);
    return ride(T, 0, 800, { as: 'standard', v: 11.1, secs: 8.5 }, (I, R, t) => { if (t > .25) { I.lt = 1; I.lx = 1; } if (t > .4 && R.speed < .35) return false; }).R.speed * 3.6;
  };
  const vPow = brake45(0, .97, 0, -9), vChalk = brake45(.5, .12, .1, -8), vIce = brake45(1, 0, 1, -8);
  assert.ok(vPow < 3, `45° deep powder should stop cleanly: ${vPow.toFixed(1)} km/h`);
  assert.ok(vChalk < 16, `45° chalk should slow dramatically: ${vChalk.toFixed(1)} km/h`);
  assert.ok(vIce > 85, `45° glare ice should slide away: ${vIce.toFixed(1)} km/h`);
  // Holding from rest across 50° chalk with LT vs hands-off vs ice
  const F50 = face(50);
  const hold50 = (lt, g, p, i) => ride(lay(F50, g, p, i, -8), 0, 800, { as: 'standard', v: 0, h: Math.PI / 2, secs: 4 }, I => { I.lt = lt; }).R.speed;
  assert.ok(hold50(1, .5, .12, .1) < .35 && hold50(0, .5, .12, .1) < .35, '50° chalk holds with LT and hands off');
  assert.ok(hold50(1, 1, 0, 1) > 10, '50° glare ice slides out even with LT');
  // Jump turn on 48° face: pop + left stick pivots board >100° while conserving angular momentum in air
  const F48 = lay(face(48), .5, .2, 0, -8); let yaw = 0, airT = 0, dL = 0, L0 = null;
  ride(F48, 0, 600, { as: 'standard', v: 3, h: Math.PI / 2, secs: 3 }, (I, R, t) => {
    if (R.mode === 'ground' && !airT) { I.rt = t < .45 ? 1 : 0; I.lx = t > .35 ? 1 : 0; }
    if (R.mode === 'air') { airT = Math.max(airT, R.airT); yaw += R.w.dot(R.u) / 240; if (R.tail <= 0) { if (L0) dL = Math.max(dL, R.L.distanceTo(L0)); else L0 = R.L.clone(); } }
    if (airT > .1 && R.mode === 'ground') return false;
  });
  assert.ok(airT > .2 && Math.abs(yaw) / D > 90 && dL < 1e-5, `jump turn: air=${airT.toFixed(2)}s yaw=${(yaw / D).toFixed(0)}° dL=${dL}`);
  // Steep compression at an abrupt 50° -> 5° transition compresses legs deeply / bails when met way too fast
  const Tcomp = lay(field((x, z) => 1500 + (z > 0 ? z * tan(50) : z * tan(5)), () => .5), .5, .1, 0, -8);
  let maxCrouch = 0; const fastComp = ride(Tcomp, 0, 60, { as: 'standard', v: 26, secs: 4 }, (I, R) => { maxCrouch = Math.max(maxCrouch, R.crouch); });
  assert.ok(maxCrouch > .95 || fastComp.R.mode === 'bail', `steep compression: crouch=${maxCrouch.toFixed(2)} mode=${fastComp.R.mode}`);
  // Gentle steep ridge start vs brisk 20° resort start
  const r50 = new Rider(F50); r50.reset(0, 600, 0); rollIn(r50);
  const r20 = new Rider(face(20)); r20.reset(0, 600, 0); rollIn(r20);
  assert.ok(r50.v.length() < 2.5 && r20.v.length() > 4.5, `rollIn 50°=${r50.v.length().toFixed(2)} 20°=${r20.v.length().toFixed(2)}`);
});

test('steep falls slide fast on ice, self-arrest slows chalk slides, and ragdoll handles cliffs cleanly', () => {
  const slide = (T, dig, secs = 4.5) => {
    const R = new Rider(T), B = new Body(), G = new Ragdoll(); R.assist = ASSIST.standard; R.reset(0, 400, 0); R.v.copy(R.f).multiplyScalar(12);
    for (let i = 0; i < 15; i++) { R.step(I0(), 1 / 60); B.update(R, 1 / 60); }
    R.mode = 'bail'; R.why = 'Lost it'; G.start(B, R, T); const p0 = G.x[0].clone(); let nan = 0, maxAir = 0;
    for (let i = 0; i < secs * 60; i++) { G.step(1 / 60, dig); maxAir = Math.max(maxAir, G.air || 0); if (!isFinite(G.x[0].x + G.x[0].y + G.x[0].z)) nan++; }
    return { dist: G.x[0].distanceTo(p0), sp: G.speed, nan, maxAir, end: G.x[0].clone() };
  };
  const iceSlide = slide(lay(face(42), 1, 0, 1, -8), 0), powSlide = slide(lay(face(42), 0, .97, 0, -9), 0);
  assert.ok(iceSlide.sp > powSlide.sp + 4 && iceSlide.dist > powSlide.dist + 10, `ice slides faster than powder: ice=${iceSlide.sp.toFixed(1)} pow=${powSlide.sp.toFixed(1)}`);
  const Tchalk = lay(face(38), .5, .15, .05, -8), limp = slide(Tchalk, 0), dig = slide(Tchalk, 1);
  assert.ok(dig.dist < limp.dist * .82 || dig.sp < limp.sp * .7, `self-arrest slows slide: dig=${dig.dist.toFixed(1)}m/${dig.sp.toFixed(1)} limp=${limp.dist.toFixed(1)}m/${limp.sp.toFixed(1)}`);
  // Sliding over a cliff in a fall
  const Tcliff = lay(cliff(14, 30, 40, () => 1.5, 0), .5, .15, 0, -8);
  const R = new Rider(Tcliff), B = new Body(), G = new Ragdoll(); R.reset(0, 8, 0); R.v.copy(R.f).multiplyScalar(12);
  for (let i = 0; i < 10; i++) { R.step(I0(), 1 / 60); B.update(R, 1 / 60); }
  R.mode = 'bail'; G.start(B, R, Tcliff); let nan = 0, air = 0;
  for (let i = 0; i < 240; i++) { G.step(1 / 60, 0); air = Math.max(air, G.air || 0); if (!isFinite(G.x[0].x + G.x[0].y)) nan++; }
  assert.ok(!nan && air > .4 && G.x[0].z < -4, `cliff fall ragdoll: nan=${nan} air=${air.toFixed(2)} z=${G.x[0].z.toFixed(1)}`);
  // cliffRecover places the rider uphill & clear of the cliff
  const rec = cliffRecover(Tcliff, G.x[0], { x: 0, z: 8, y: Tcliff.height(0, 8), tk: { x: 0, z: 12, y: Tcliff.height(0, 12) } }, safeSpot, ASSIST.standard);
  assert.ok(rec.z > 4, `should recover above cliff, got z=${rec.z.toFixed(1)}`);
});

test('steep spawns allow 52-degree snow faces while rejecting bare rock, water and sheer cliffs', () => {
  const T52 = face(52, () => 1.5); const q52 = T52.clearSpot(0, 200, .8, true);
  assert.ok(Math.hypot(q52.x, q52.z - 200) < 2, `52° snow face must be spawnable: moved ${Math.hypot(q52.x, q52.z - 200).toFixed(1)} m`);
  const Trock = face(30, (x, z) => Math.abs(x) < 6 && Math.abs(z - 200) < 6 ? 0 : 1.5); const qr = Trock.clearSpot(0, 200, .8, false);
  assert.ok(Trock.rockAt(qr.x, qr.z) <= .5, `must avoid bare rock patch: rockAt=${Trock.rockAt(qr.x, qr.z)}`);
  const Twat = field((x, z) => 100 + z * tan(20), () => 1.5, { water: { level: 100, kind: 'lake' } }); const qw = Twat.clearSpot(0, -10, .8, false);
  assert.ok(Twat.height(qw.x, qw.z) >= 100.5, `must avoid water: y=${Twat.height(qw.x, qw.z)}`);
});

test('bare rock wears the base and thin survey snowpack hides deterministic sharks', () => {
  const Trock = field((x, z) => 1500 + z * tan(20), (x, z) => z < 500 && z > 460 ? 0 : 1.5);
  const q = ride(Trock, 0, 510, { as: 'standard', v: 12, secs: 5 });
  assert.ok(q.R.wear > .2, `riding bare rock must wear base: wear=${q.R.wear.toFixed(3)}`);
  assert.ok(q.ev.some(e => e.type === 'clank' && e.kind === 'rock'), 'rock scrape emits rock clank');
  // Worn base glides slower than fresh base
  const F12 = lay(face(12), 1, 0, 0, -6);
  const fresh = new Rider(F12), worn = new Rider(F12); fresh.reset(0, 400, 0); worn.reset(0, 400, 0); worn.wear = .8; fresh.v.copy(fresh.f).multiplyScalar(10); worn.v.copy(worn.f).multiplyScalar(10);
  for (let i = 0; i < 480; i++) { fresh.sub(I0()); worn.sub(I0()); }
  assert.ok(worn.speed < fresh.speed - .5, `worn base must be slower: fresh=${fresh.speed.toFixed(2)} worn=${worn.speed.toFixed(2)}`);
  // Thin snowpack (0.22 m, visually snow-covered) triggers sharks; deep snow (1.5 m) and groomed runs do not
  const Tthin = field((x, z) => 1500 + z * tan(25), () => .22);
  const Tdeep = field((x, z) => 1500 + z * tan(25), () => 1.5);
  const Tgr = field((x, z) => 1500 + z * tan(25), () => .22, { groom: { width: 60, smooth: 40, x0: 0 } });
  const sh1 = ride(Tthin, 0, 600, { as: 'chill', v: 12, secs: 6 }), sh2 = ride(Tdeep, 0, 600, { as: 'chill', v: 12, secs: 6 }), sh3 = ride(Tgr, 0, 600, { as: 'chill', v: 12, secs: 6 });
  assert.ok(sh1.ev.some(e => e.type === 'shark') && sh1.R.wear > 0, 'thin ungroomed snowpack hits hidden sharks');
  assert.ok(!sh2.ev.some(e => e.type === 'shark'), 'deep snowpack never hits sharks');
  assert.ok(!sh3.ev.some(e => e.type === 'shark'), 'groomed runs never hit sharks');
});

test('thin air lowers drag at high altitude and ridge wind exceeds gully wind', () => {
  assert.ok(airDensity(0) > 1.2 && airDensity(2000) > .98 && airDensity(2000) < 1.03 && airDensity(4000) < .84);
  const vAt = alt => ride(lay(face(25, () => 1.5, alt), 1, 0, 0, -6), 0, 900, { as: 'standard', v: 10, secs: 25 }).R.speed;
  const vLow = vAt(200), vHigh = vAt(4200);
  assert.ok(vHigh > vLow + 3.5, `thin air at 4200 m must yield higher speed than 200 m: high=${vHigh.toFixed(1)} low=${vLow.toFixed(1)}`);
  // Ridge vs uniform plane vs gully wind exposure
  const Tflat = face(20), Tridge = field((x, z) => 2000 + z * tan(20) - Math.abs(x) * .45), Tgully = field((x, z) => 2000 + z * tan(20) + Math.abs(x) * .45);
  const eFlat = windExposure(Tflat, 0, 0), eRidge = windExposure(Tridge, 0, 0), eGully = windExposure(Tgully, 0, 0);
  assert.ok(Math.abs(eFlat - 1) < 1e-4 && eRidge > 1.35 && eGully < .6, `wind exposure flat=${eFlat.toFixed(2)} ridge=${eRidge.toFixed(2)} gully=${eGully.toFixed(2)}`);
  const drift = T => { T.wind = 9; const R = new Rider(T); R.reset(0, 300, 0); R.v.copy(R.f).multiplyScalar(15); R.v.y += 10; R.takeoff(I0()); while (R.mode === 'air' && R.airT < 4) R.sub(I0()); return R.p.x; };
  assert.ok(drift(Tridge) > drift(Tgully) * 1.8, `crosswind must push further on ridge than gully: ridge=${drift(Tridge).toFixed(2)} gully=${drift(Tgully).toFixed(2)}`);
});

test('coaching covers cliffs, steeps, compressions, rocks and sharks', () => {
  assert.match(coach('Went over the front'), /Deep snow/);
  assert.match(coach('Hit a hidden rock'), /Thin snow/);
  assert.match(coach('Hit a rock'), /Rock does not give/);
  assert.match(coach('Too much impact', { air: 0, impact: 9 }), /compression/i);
  assert.match(coach('Too much impact', { air: 1.5, hole: .6, impact: 14 }), /depth of snow/i);
  assert.match(coach('Legs gave out', { steep: true }), /steep/i);
});
