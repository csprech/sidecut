import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { sprayOf, Parcels } from '../src/spray.js';
import { Grains, flown, FLY, JETS } from '../src/render/grains.js';
import { snowAt } from '../src/snowpack.js';
import { clamp, lerp, rng } from '../src/util.js';
import { run, slope } from './lib.mjs';
Math.random = rng(5); // the same spray in every run

// groomed, loose, icy, and how cold the air is: the same surfaces as in tools/spray.mjs, in the order in which they throw
const KINDS = { ice: [1, 0, .95, -8], hard: [1, 0, .05, -15], packed: [1, 0, .02, -7], soft: [.9, .04, 0, -1], slush: [.5, .05, 0, 7], chopped: [.2, .32, 0, -6], powder: [0, .95, 0, -9] };
const snow = k => { const [groom, powder, ice, temp] = KINDS[k], T = slope(12); T.pack = temp; T.packed = T.spec; return snowAt(T, { groom, powder, ice, rock: false }, {}); };
const slash = u => ({ speed: u + 1, slip: u, edge: .55, carveG: .6 }), carve = v => ({ speed: v, slip: .2, edge: .9, carveG: 1.2 });
// throws half a second of it straight up and out, as Fx.rider does, and answers how high the top of the haze gets and how much snow is left after t seconds
function plume(q, sn, t = 3) {
  const S = new Parcels(1200), dt = 1 / 60, out = []; let top = 0;
  for (let i = 0; i < t * 60; i++) {
    if (i < 30) for (let k = 0; k < 13; k++) { const f = 1 - .8 * Math.random() ** 1.5; S.add(Math.random(), .05, 0, q.out * f, q.up * f, 0, .028 + sn.layer * .40, .0050 * q.cloud * lerp(.88, 1, q.loose), q.coarse); }
    S.step(dt, () => 0, { x: 0, y: 0, z: 0 }); const h = []; let m = 0; for (let j = 0; j < S.n; j++) { h.push(S.top(j)); m += S.m[j]; assert.ok(S.P[j * 3 + 1] >= 0 && Number.isFinite(S.P[j * 3] + S.r[j] + S.m[j] + S.V[j * 3 + 1])); }
    h.sort((a, b) => a - b); top = Math.max(top, h[Math.floor(h.length * .95)] || 0); out.push(m);
  } return { top, m: out, n: S.n };
}

test('the same slash throws higher the looser the snow is', () => { // one throw differs from the next by a few centimetres. The haze of slush is not in the row: it is wet and falls at once, while that of dry snow hangs as a mist
  let last = 0, cloud = 0; for (const k in KINDS) { const sn = snow(k), q = sprayOf(slash(11), sn), p = plume(q, sn); assert.ok(q.top > last * 1.1, `${k} ${q.top.toFixed(2)} after ${last.toFixed(2)}`); last = q.top; if (k === 'slush') continue; assert.ok(p.top > cloud - .08, `${k}: cloud ${p.top.toFixed(2)} after ${cloud.toFixed(2)}`); cloud = p.top; }
});
test('ice gives a puff at the ankles, deep powder comes up to the chest', () => {
  const at = k => plume(sprayOf(slash(11), snow(k)), snow(k)).top; assert.ok(at('ice') < .4); assert.ok(at('packed') < .6); const p = at('powder'); assert.ok(p > .9 && p < 1.7, p.toFixed(2));
});
test('faster and sharper throws more, a flat board throws nothing', () => {
  for (const k in KINDS) { const sn = snow(k); let last = -1; for (const u of [3, 6, 9, 12]) { const t = sprayOf(slash(u), sn).top; assert.ok(t > last, k); last = t; } assert.ok(sprayOf({ speed: 15, slip: 0, edge: 0, carveG: 0 }, sn).amount < .01, k); }
});
test('a clean carve cuts firm snow without a cloud but opens deep snow', () => {
  const firm = sprayOf(carve(14), snow('packed')), deep = sprayOf(carve(14), snow('powder')); assert.ok(firm.amount < .25, firm.amount.toFixed(2)); assert.ok(deep.amount > .4 && deep.top > firm.top * 5);
});
test('it goes to the side the board slides to, and to the outside of a carve', () => {
  const sn = snow('powder'), o = s => sprayOf({ ...slash(8), slip: 8 * s }, sn).way; assert.equal(o(1), 1); assert.equal(o(-1), -1); assert.equal(sprayOf({ ...carve(14), slip: 0 }, sn).way, -1); assert.equal(sprayOf({ ...carve(14), slip: 0, edge: -.9 }, sn).way, 1);
});
test('a track that is packed already has less to give', () => { const sn = snow('powder'); const a = sprayOf(slash(8), sn, 1).cloud, b = sprayOf(slash(8), sn, .3).cloud; assert.ok(b < a * .4); });
test('the cloud thins out: wet snow falls at once, powder hangs and is gone in a few seconds', () => {
  const left = k => { const sn = snow(k), p = plume(sprayOf(slash(11), sn), sn, 5), full = Math.max(...p.m); return [p.m[89] / full, p.m[299] / full]; }, dry = left('powder'), wet = left('slush');
  assert.ok(dry[0] > .15, `dry after 1.5 s ${dry[0].toFixed(2)}`); assert.ok(dry[1] < .12, `dry after 5 s ${dry[1].toFixed(2)}`); assert.ok(wet[0] < dry[0] * .6, `wet ${wet[0].toFixed(2)}`);
});
test('there are never more parcels than allowed, and the thinnest make room', () => { const S = new Parcels(50); for (let i = 0; i < 400; i++) S.add(0, 1, 0, 0, 0, 0, .1, .01); assert.equal(S.n, 50); S.most = 0; S.n = 0; S.add(0, 0, 0, 0, 0, 0, .1, .01); assert.equal(S.n, 0); });
test('where a grain is follows at once from when it left: the same as going there in small steps', () => {
  for (const fine of [0, .4, 1]) { const k = lerp(...FLY.hold, fine), w = flown(0, 0, 60, fine).vy, dt = 1e-4; let x = 0, y = 0, vx = 8, vy = 5; for (let i = 0; i < 8000; i++) { vx -= k * vx * dt; vy -= k * (vy - w) * dt; x += vx * dt; y += vy * dt; } const o = flown(8, 5, .8, fine); assert.ok(Math.abs(o.x - x) < .01 && Math.abs(o.y - y) < .01 && Math.abs(o.vy - vy) < .01, `${fine}: ${o.x.toFixed(3)} ${o.y.toFixed(3)}, in steps ${x.toFixed(3)} ${y.toFixed(3)}`); }
  const drop = flown(0, 0, .1, 0).vy; assert.ok(drop < -.85 && drop > -.981, 'a coarse one falls'); assert.ok(Math.abs(flown(0, 0, 3, 1).vy + FLY.sink) < .01, 'flour hangs'); assert.ok(flown(8, 0, 1, 0).x > flown(8, 0, 1, 1).x * 2, 'and stops sooner');
});
test('the grains stay with the haze between them, on every kind of snow', () => {
  const R = Math.random; for (const k in KINDS) { const sn = snow(k), q = sprayOf(slash(11), sn), haze = plume(q, sn).top; let top = 0;
    for (let t = .05; t < lerp(.8, 1.9, sn.fine); t += .05) { const h = []; for (let i = 0; i < 2000; i++) { const big = R() ** 16, open = lerp(.35, .8, q.loose) + .03 * q.u; h.push(flown(0, (q.up * (.6 + .5 * R()) + .15) * lerp(.30, 1.05, R() ** .8) + (R() + R() - 1) * open, t, clamp(q.dust + (R() - .5) * .8 - big * .6)).y); } h.sort((a, b) => a - b); top = Math.max(top, h[1900]); }
    assert.ok(top > haze * .35 && top < haze * 1.25, `${k}: grains ${top.toFixed(2)}, haze ${haze.toFixed(2)}`); }
});
test('the card goes through no more jets than there are in the air, and none goes out before its time', () => {
  const E = { uDepth: { value: null }, uNF: { value: null }, fxScene: new THREE.Scene(), wall: 1 / 60 }, g = new Grains(E, {}, { uSee: { value: null }, uMove: { value: null } }), still = new THREE.Vector3(), A = g.a.array, C = g.c.array;
  const air = (rate, life, s) => { let owed = 0, asked = 0, got = 0; for (let i = 0; i < s * 60; i++) { for (owed += rate / 60; owed >= 1; owed--) { const { n, gaps } = g, j = g.free[gaps - 1] * 4; if (gaps) assert.ok(A[j + 3] + C[j + 2] <= g.time, 'cut off'); asked++; g.add(0, 0, 0, 1, 1, 1, g.time + Math.random() / 60, .5, .001, .5, life); got += g.n - n + gaps - g.gaps; } g.step(1 / 60, still); g.view(false); } return { asked, got, live: rate * life }; };
  g.quality({ particles: .3 }); const low = g.most; g.quality({ particles: 1.6 }); assert.ok(low > 1000 && low < g.most && g.most <= JETS); g.quality({ particles: 0 }); assert.ok(g.most > 0); g.quality({ particles: .3 });
  let r = air(300, 1, 3); assert.equal(r.got, r.asked); assert.ok(g.n < r.live * 1.1, `${g.n} for ${r.live}`); r = air(1200, .8, 2); assert.equal(r.got, r.asked); assert.ok(g.n < r.live * 1.15, `${g.n} for ${r.live}`); r = air(300, 1, 2.5); assert.ok(g.n < r.live * 1.1, `${g.n} for ${r.live} after a slash`);
  r = air(4000, 1, 2); assert.equal(g.n, g.most); assert.ok(r.got < r.asked); g.step(0, still); assert.equal(g.n, g.most, 'nothing passes while the picture stands still'); air(0, 1, 1.2); assert.equal(g.n, 0); assert.equal(g.time, 0);
  const shut = g.u.uShut; air(60, 1, .2); assert.equal(shut.value, g.shut); g.step(1 / 240, still); assert.ok(Math.abs(shut.value - g.shut / 4) < 1e-9, 'slow motion'); g.step(0, still); assert.ok(Math.abs(shut.value - g.shut / 4) < 1e-9, 'and a pause changes nothing');
});
test('a real rider in a real slash: more comes up from deep snow than from a groomed run', () => {
  const top = k => { const T = slope(16), [groom, powder, ice, temp] = KINDS[k]; let top = 0; T.surface = (x, z, o = {}) => Object.assign(o, { groom, powder, ice, rock: false }); T.pack = temp; T.packed = T.spec; if (powder > .6) T.depthAt = () => .6; run(T, 0, 700, (I, R, t) => { I.lx = .75; I.lt = .75; if (R.mode === 'ground' && R.snow) top = Math.max(top, sprayOf(R, R.snow, R.powder?.flow ?? 1).top); }, .8, 'standard', 13); return top; };
  const a = top('packed'), b = top('powder'); assert.ok(a > .05 && b > a * 2, `${a.toFixed(2)} ${b.toFixed(2)}`);
});
