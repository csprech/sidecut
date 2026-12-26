// Reading a face (face.js), keeping lines (lines.js), the tour (tour.js) and the three lessons for steep ground.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { slope, real, I0 } from './lib.mjs'; import { locSpec, runsAt, LOCATIONS } from '../src/world.js'; import { Rider, ASSIST } from '../src/physics.js';
const mem = {}; globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); } };
const F = await import('../src/face.js'), { book, pack, open, apart, offPath } = await import('../src/lines.js'), T = await import('../src/tour.js'), { Lesson, LESSONS } = await import('../src/lessons.js');
const G = slope(38), K = real('kamchatka', locSpec('kamchatka'));

test('an even slope is an open face without cliffs, and has the steepness it was built with', () => { const q = F.what(G, 0, 0); assert.ok(Math.abs(q.a - 38) < 1, q.a); assert.match(q.kind, /face/i); assert.equal(F.cliffsOf(G, -100, 100, 100, -100).length, 0); });
test('a line through marks passes every one of them and knows what it amounts to', () => { const M = [[0, 100], [30, 20], [-10, -80]], L = F.drape(G, F.through(M), 5), q = F.sum(G, L); for (const m of M) assert.ok(L.some(p => Math.hypot(p[0] - m[0], p[2] - m[1]) < 1)); assert.ok(Math.abs(q.drop - 180 * Math.tan(38 * Math.PI / 180)) < 2, q.drop); assert.ok(Math.abs(q.most - 38) < 1); });
test('what stands in the way is seen as such', () => { const top = { x: 0, z: 200, y: G.ground(0, 200) + 2 }; assert.ok(F.seen(G, top, 0, G.ground(0, 0), 0)); const e = { x: 0, z: 200, y: G.ground(0, 200) - 30 }; assert.ok(!F.seen(G, e, 0, G.ground(0, 0), 0)); });
test('on a real mountain: cliffs are steps, couloirs and spines run down, the stand sees the face', () => {
  const C = F.cliffsOf(K, -480, 480, 850, -300); assert.ok(C.length > 8, C.length); for (const c of C) { assert.ok(c.h >= 2.5 && c.y > c.y1); assert.ok((c.y - c.y1) / Math.max(1, Math.hypot(c.x - c.x1, c.z - c.z1)) > 1, JSON.stringify(c)); } for (const s of F.shapesOf(K, -480, 480, 850, -300)) assert.ok(K.ground(...s.pts[0]) > K.ground(...s.pts.at(-1)) + 40);
  const s = F.standOf(K, 0, 900, -900); assert.ok(s.v > .3, s.v); assert.ok(s.y < K.ground(0, 900));
});
test('every big mountain has an event that starts high and ends low enough to be judged', () => { let n = 0; for (const id of T.STOPS) { const t = id === 'kamchatka' ? K : real(id, locSpec(id)), r = runsAt(t, locSpec(id)).find(r => r.free), E = F.eventOf(t, r); n++; assert.ok(E.F.H > 450, `${id} ${E.F.H}`); assert.ok(E.end < E.start.z); assert.ok(t.rockAt(E.start.x, E.start.z) < .5, id); } assert.equal(n, 6); });

test('a kept line comes back where it was, with its speed and its flags', () => { const P = Array.from({ length: 200 }, (_, i) => { const x = 20 * Math.sin(i / 9), z = 200 - i * 2; return [x, G.ground(x, z) + (i > 90 && i < 99 ? 2 : 0), z, 10 + i % 5, 38, 0, 1, i > 90 && i < 99 ? 1 : 0]; }), S = pack(G, P), Q = open(S, G); assert.ok(S.p.length < 200 * 5 * 1.4); for (const q of Q) assert.ok(P.some(p => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < .5)); assert.ok(Q.some(q => q[3] & 1)); assert.ok(Math.hypot(Q.at(-1)[0] - P.at(-1)[0], Q.at(-1)[2] - P.at(-1)[2]) < .5); assert.ok(apart(Q, Q) === 0); assert.deepEqual(open({ p: '%%%' }, G), []); });
test('the book keeps the three best different lines, and only real records', () => {
  const S = (x, s) => ({ ...pack(G, Array.from({ length: 60 }, (_, i) => [x, G.ground(x, 100 - i * 3), 100 - i * 3, 9, 38, 0, 2, 0])), s, run: 'x' }); for (const [x, s] of [[0, 50], [100, 60], [200, 55], [-100, 40], [2, 58]]) book.add('test', S(x, s)); const B = book.of('test'); assert.deepEqual(B.lines.map(l => l.s), [60, 58, 55]); assert.equal(B.best, 60); assert.equal(B.n, 5); assert.deepEqual(book.record('test', { cliff: 6, v: 20 }), ['cliff', 'v']); assert.deepEqual(book.record('test', { cliff: 5.9 }), []);
  assert.ok(offPath([[30, 0, 0, 9, 38, 0, 1, 0]], [{ pts: [[0, 100], [0, -100]] }]) === 30);
});

const line = id => JSON.parse(fs.readFileSync(`assets/lines/${id}.json`)), marks = L => L.map(R => R.map(S => S.s));
test('the others really rode every stop: whole lines, from the gate to the finish, with marks', () => { for (const id of T.STOPS) { assert.ok(LOCATIONS[id], id); const L = line(id); assert.equal(L.length, T.RIDERS.length); const E = F.eventOf(id === 'kamchatka' ? K : real(id, locSpec(id)), runsAt(K, locSpec(id)).find(r => r.free)); for (const R of L) { assert.ok(R.length >= 2); for (const S of R) { assert.ok(S.s > 0 && S.s < 96); const Q = open(S); assert.ok(Math.hypot(Q[0][0] - E.start.x, Q[0][2] - E.start.z) < 12, id); assert.ok(Q.at(-1)[2] < E.end + 12, id); assert.equal(S.w.length, 3); } } } });
test('the draw belongs to the season and the stop, and is the better of two runs', () => { const M = marks(line('haines')), a = T.field(48, 1, M); assert.deepEqual(a, T.field(48, 1, M)); assert.notDeepEqual(a.map(q => q.i), T.field(85, 1, M).map(q => q.i)); for (const q of a) assert.ok(M[q.r].filter(s => s <= q.s).length >= 2 || M[q.r].length < 2); });
test('a season: two runs a stop, no score is last, the best four stops count', () => {
  const t = new T.Tour(); assert.equal(t.stop, 'kamchatka'); let n = 0; while (!t.over) { const Fd = T.field(t.d.seed, t.at, marks(line(t.stop))); assert.equal(t.run(n ? 95 : null, Fd), null); assert.equal(t.left, 1); const B = t.run(null, Fd); assert.equal(B.length, 8); const me = B.find(q => q.r < 0); assert.equal(me.no, n ? 1 : 8); assert.equal(me.pts, n ? 10000 : 0); n++; } assert.equal(n, 6); assert.equal(t.run(99, []), null); assert.equal(t.table[0].r, -1); assert.equal(t.table[0].sum, 40000);
  t.save(); assert.deepEqual(T.Tour.load().d, t.d); mem['sidecut.tour'] = '{"v":1,"seed":"x"}'; assert.equal(T.Tour.load().at, 0); t.next(); assert.equal(t.d.no, 2); assert.equal(t.at, 0);
});

const lesson = (id, f, s) => { const L = new Lesson(LESSONS.findIndex(q => q.id === id)), [x, z, h, v] = L.L.start, R = new Rider(K), I = I0(); R.assist = ASSIST.standard; R.reset(x, z, h); R.v.copy(R.f).multiplyScalar(v); for (let t = 0; t < s && !L.done; t += 1 / 60) { Object.assign(I, I0(), f(t, R, L.S)); R.step(I, 1 / 60); L.update(R, 1 / 60, R.events, null); R.events.length = 0; } return L; };
test('the lessons for steep ground can be done as they say, and not by doing nothing', () => {
  assert.ok(lesson('sideslip', (t, R, S) => ({ lt: S.k < 1 ? .4 : 1 }), 35).done); assert.ok(!lesson('sideslip', () => ({}), 10).done); assert.ok(!lesson('sideslip', () => ({ lt: 1 }), 10).done); assert.ok(lesson('cliff', () => ({}), 20).done); assert.ok(!lesson('jumpturn', t => ({ lt: t % 2 < 1 ? 1 : 0, lx: Math.sin(t) }), 20).done);
  let sd = -1, c = 0, was = 'ground'; assert.ok(lesson('jumpturn', (t, R) => { if (R.mode !== was) { if (was === 'air') { sd = -sd; c = 0; } was = R.mode; } c += 1 / 60; return R.mode === 'air' ? { rx: R.airT < .25 ? sd * .65 : 0, lx: sd * .3 } : c < 1.1 ? { lt: 1, lx: -sd * .3 } : c < 1.5 ? { lx: -sd * .3 } : c < 2.1 ? { rt: 1, rx: -sd * .6, lx: -sd * .3 } : { rx: sd * .65 }; }, 30).done);
});

test('a run kept for riding along is the run that was ridden', async () => {
  const { squeeze, frame } = await import('../src/ghost.js'), { PN } = await import('../src/pose.js'), n = 40, P = new Float32Array(n * PN); for (let f = 0; f < n; f++) for (let i = 0; i < PN; i++) P[f * PN + i] = i < 63 ? [300, 1500, -700][i % 3] + f * .5 + Math.sin(i) : i < PN - 5 && i > 62 ? Math.sin(i + f) : 0;
  const S = squeeze(P, n), o = new Float32Array(PN); for (const f of [0, 17, 39]) { frame(S, f, o); for (let i = 0; i < PN; i++) assert.ok(Math.abs(o[i] - P[f * PN + i]) < .002, `${f} ${i}`); } assert.ok(S.d.byteLength + S.at.byteLength < P.byteLength * .56);
});
