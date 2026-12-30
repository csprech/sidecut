import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sprayOf, Parcels } from '../src/spray.js';
import { snowAt } from '../src/snowpack.js';
import { run, slope } from './lib.mjs';

// groomed, loose, icy, and how cold the air is: the same surfaces as in tools/spray.mjs, in the order in which they throw
const KINDS = { ice: [1, 0, .95, -8], hard: [1, 0, .05, -15], packed: [1, 0, .02, -7], soft: [.9, .04, 0, -1], slush: [.5, .05, 0, 7], chopped: [.2, .32, 0, -6], powder: [0, .95, 0, -9] };
const snow = k => { const [groom, powder, ice, temp] = KINDS[k], T = slope(12); T.pack = temp; T.packed = T.spec; return snowAt(T, { groom, powder, ice, rock: false }, {}); };
const slash = u => ({ speed: u + 1, slip: u, edge: .55, carveG: .6 }), carve = v => ({ speed: v, slip: .2, edge: .9, carveG: 1.2 });
// throws one second of it straight up and out and answers how high the top of the cloud gets, how thick it still is and how much snow is left after t seconds
function plume(q, sn, t = 3) {
  const S = new Parcels(1200), dt = 1 / 60, out = []; let top = 0;
  for (let i = 0; i < t * 60; i++) {
    if (i < 30) for (let k = 0; k < 6; k++) { const f = 1 - .8 * Math.random() ** 1.5; S.add(Math.random(), .05, 0, q.out * f, q.up * f, 0, .035 + sn.layer * .5, .0085 * q.cloud, q.coarse); }
    S.step(dt, () => 0, { x: 0, y: 0, z: 0 }); const h = []; let m = 0; for (let j = 0; j < S.n; j++) { h.push(S.top(j)); m += S.m[j]; assert.ok(S.P[j * 3 + 1] >= 0 && Number.isFinite(S.P[j * 3] + S.r[j] + S.m[j] + S.V[j * 3 + 1])); }
    h.sort((a, b) => a - b); top = Math.max(top, h[Math.floor(h.length * .95)] || 0); out.push(m);
  } return { top, m: out, n: S.n };
}

test('the same slash throws higher the looser the snow is', () => {
  let last = 0, cloud = 0; for (const k in KINDS) { const sn = snow(k), q = sprayOf(slash(11), sn), p = plume(q, sn); assert.ok(q.top > last * 1.1, `${k} ${q.top.toFixed(2)} after ${last.toFixed(2)}`); assert.ok(p.top > cloud - .03, `${k}: cloud ${p.top.toFixed(2)} after ${cloud.toFixed(2)}`); last = q.top; cloud = p.top; }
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
test('a real rider in a real slash: more comes up from deep snow than from a groomed run', () => {
  const top = k => { const T = slope(16), [groom, powder, ice, temp] = KINDS[k]; let top = 0; T.surface = (x, z, o = {}) => Object.assign(o, { groom, powder, ice, rock: false }); T.pack = temp; T.packed = T.spec; if (powder > .6) T.depthAt = () => .6; run(T, 0, 700, (I, R, t) => { I.lx = .75; I.lt = .75; if (R.mode === 'ground' && R.snow) top = Math.max(top, sprayOf(R, R.snow, R.powder?.flow ?? 1).top); }, .8, 'standard', 13); return top; };
  const a = top('packed'), b = top('powder'); assert.ok(a > .05 && b > a * 2, `${a.toFixed(2)} ${b.toFixed(2)}`);
});
