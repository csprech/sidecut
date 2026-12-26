// Riding a steep line as people do: legs that stay on the snow over rolls, walls no edge holds on, snow that slows by its depth, landings that take time to get over, and a way down that somebody has looked at first. Part of: npm test
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { Terrain } from '../src/terrain.js'; import { Rider, ASSIST } from '../src/physics.js'; import { real, I0 } from './lib.mjs'; import { LOCATIONS, locSpec } from '../src/world.js'; import { study, Guide } from './freerider.mjs';
const tan = a => Math.tan(a * Math.PI / 180);
function field(H, depth = 1.5) { const T = new Terrain(), h = new Float32Array(1024 * 2048), snow = new Uint8Array(1024 * 2048).fill(depth * 50); T.mid = new Float32Array(1024 * 1024); T.far = new Float32Array(512 * 512); for (let j = 0; j < 1024; j++) for (let i = 0; i < 1024; i++) T.mid[j * 1024 + i] = H((i - 511.5) * 8, (j - 511.5) * 8); for (let j = 0; j < 2048; j++) for (let i = 0; i < 1024; i++) h[j * 1024 + i] = H(i + .5 - 512, j + .5 - 1024); T.own = { h, snow }; T.build({ base: { type: 'real' }, rough: 0, groom: { width: 0, smooth: 40, x0: 0 }, powder: 1, ice: 0, features: [], trees: { density: 0 }, env: { temp: -8 } }); return T; }
const lay = (T, g, p) => { const old = T.surface.bind(T); T.surface = (x, z, o) => { old(x, z, o); if (!T.hit) { o.groom = g; o.powder = p; o.ice = 0; } return o; }; return T; };
const go = (T, z, h, v, secs, ctl) => { const R = new Rider(T), ev = [], I = I0(); R.assist = ASSIST.standard; R.reset(0, z, h); R.v.copy(R.f).multiplyScalar(v); for (let i = 0; i < secs * 60 && R.mode !== 'bail'; i++) { Object.assign(I, I0()); if (ctl?.(I, R, i / 60) === false) break; R.step(I, 1 / 60); ev.push(...R.events); R.events.length = 0; } return { R, ev }; };

test('small rolls are ridden, not jumped: the legs take them, and a rider who wants to jump still does', () => {
  const roll = lay(field((x, z) => 2000 + z * tan(25) + .5 * Math.sin(z / 18 * Math.PI * 2)), .2, .5); // waves of a metre, 18 m apart: before the legs learnt to look ahead he was in the air for 28 % of it
  const air = pop => { let up = 0, n = 0; go(roll, 700, 0, 13, 12, (I, R, t) => { if (pop) I.rt = t % 2 < 1.6 ? 1 : 0; if (R.speed > 17) I.lt = .5; n++; up += R.mode === 'air'; }); return up / n; };
  const still = air(false), wish = air(true); assert.ok(still < .06, `in the air ${(still * 100).toFixed(0)} % of the time without a jump`); assert.ok(wish > .15, `a jump is still a jump: ${(wish * 100).toFixed(0)} %`);
});

test('no edge holds on a wall of 70 degrees, and 50 still can be stood on', () => {
  const slide = a => go(lay(field((x, z) => 6000 + z * tan(a)), .1, .5), 400, Math.PI / 2, 0, 2, I => { I.lt = 1; }).R.speed; const steep = slide(70), slope = slide(50);
  assert.ok(steep > 4, `after 2 s on 70 degrees ${steep.toFixed(1)} m/s`); assert.ok(slope < 1.5, `on 50 degrees ${slope.toFixed(1)} m/s`);
});

test('deep snow slows by its depth, and a turn in it costs speed', () => {
  const run = (p, lx) => { const q = go(lay(field((x, z) => 4000 + z * tan(35)), 0, p), 900, 0, 6, 14, (I, R, t) => { I.lx = lx * (t % 2 < 1 ? 1 : -1); }); return q.R.speed * 3.6; };
  const hard = run(.1, 0), deep = run(.97, 0), turns = run(.97, .75); assert.ok(deep > 45 && deep < 95 && deep < hard * .7, `straight down 35 degrees: ${deep.toFixed(0)} km/h in powder, ${hard.toFixed(0)} on hard snow`); assert.ok(turns < deep - 6, `with turns ${turns.toFixed(0)}`);
  const flat = go(lay(field((x, z) => 4000 + z * tan(14)), 0, .97), 900, 0, 4, 15).R.speed * 3.6; assert.ok(flat > 22, `nobody is stuck on 14 degrees: ${flat.toFixed(0)} km/h`);
});

test('a big landing stays in the legs, a small one does not', () => {
  const T = h => lay(field((x, z) => 1500 + (z > 0 ? z * tan(25) : -h + z * tan(40)), 1.8), 0, .95), sore = h => { let s = 0, late = 0, t0 = -1; const q = go(T(h), 5, 0, 7, 6, (I, R, t) => { if (t0 < 0 && R.sore) t0 = t; s = Math.max(s, R.sore); if (t0 >= 0 && t - t0 > .6 && t - t0 < .7) late = R.sore; }); return { s, late, q }; };
  const big = sore(12), small = sore(1); assert.notEqual(big.q.R.mode, 'bail'); assert.ok(big.s > .3 && big.late > .05, `after twelve metres ${big.s.toFixed(2)}, .6 s later ${big.late.toFixed(2)}`); assert.ok(small.s < .1, `after one ${small.s.toFixed(2)}`);
});

test('a rider who has studied the line rides it in linked turns, and the same way every time', () => {
  const T = real('annapurna', locSpec('annapurna')), P = LOCATIONS.annapurna.runs.find(r => r.name === 'West couloir').pts, S = study(T, P); assert.ok(S.p.filter(([x, z]) => T.rockAt(x, z) > .35).length < 8, 'the way stays off the rock');
  const once = () => { S.jumps.forEach(j => { j.done = false; }); const R = new Rider(T), B = new Guide(T, { nerve: 'bold', seed: 1, side: 1, way: P, S }), I = I0(); R.assist = ASSIST.standard; R.reset(P[0][0], P[0][1], S.th[6]); R.v.copy(R.f).multiplyScalar(3); const y = R.p.y; let turns = 0, side = B.side, top = 0, up = 0; for (let i = 0; i < 3600 && R.mode !== 'bail'; i++) { Object.assign(I, I0()); B.ctl(I, R, 1 / 60); R.step(I, 1 / 60); R.events.length = 0; top = Math.max(top, R.speed); up += R.mode === 'air'; if (B.side !== side) { side = B.side; turns++; } } return { m: R.mode, down: y - R.p.y, turns, top: top * 3.6, up: up / 36, p: [R.p.x, R.p.y, R.p.z] }; };
  const a = once(), b = once(); assert.notEqual(a.m, 'bail'); assert.deepEqual(a, b); assert.ok(a.down > 180 && a.turns >= 12 && a.top < 95 && a.up < 8, JSON.stringify(a));
});
