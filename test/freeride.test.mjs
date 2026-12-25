// The freeride judge: runs that were really ridden (kept in lines.json), made-up ones that try to trick it, and live ones on a face made of numbers.
// node test/freeride.test.mjs record  rides Haines again and writes lines.json
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { slope, real } from './lib.mjs'; import { ride } from './freerider.mjs'; import { locSpec, runsAt } from '../src/world.js'; import * as FR from '../src/freeride.js';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; }, file = new URL('./lines.json', import.meta.url), r1 = (v, k = 100) => Math.round(v * k) / k;
const lean = L => ({ P: L.P.map(p => [0, r1(p[1], 10), 0, r1(p[3], 10), Math.round(p[4]), r1(p[5]), r1(p[6]), p[7]]), ...Object.fromEntries(['slips', 'stops', 'turns', 'airs'].map(k => [k, L[k].map(q => JSON.parse(JSON.stringify(q, (a, v) => typeof v === 'number' ? r1(v) : v)))])), ...Object.fromEntries(['slows', 'slid', 'rock', 'trav', 'vmax', 'path', 'over'].map(k => [k, typeof L[k] === 'number' ? r1(L[k]) : L[k]])) });
if (process.argv[2] === 'record') {
  const T = real('haines', { ...locSpec('haines'), trees: { density: 0 } }), r = runsAt(T, locSpec('haines'))[0], S = r.start, zE = r.pts.at(-1)[1], F = FR.scaleFace(T, T.ground(S.x, S.z), T.ground(0, zE), [-300, 300, S.z, zE]), out = { F, runs: {} };
  for (const [name, nerve, want] of [['timid', 'timid', J => J.valid && !J.airs.some(q => q.h > 1)], ['plain', 'sound', J => J.valid && !J.airs.some(q => q.h > 1.2)], ['bold', 'bold', J => J.valid && J.airs.some(q => q.h > 4 && q.clean > .9)], ['fell', 'bold', J => J.fell && J.part > .3 && J.score > 60]]) for (let s = 1; s < 60; s++) { const { L } = ride(T, { x: S.x + (s % 9 - 4) * 9, z: S.z, h: 0 }, { nerve, seed: s, side: s & 1 ? 1 : -1, goal: [S.x, zE], done: R => R.p.z < zE && R.mode === 'ground' }), J = FR.judgeLine(L, F); if (!want(J)) continue; out.runs[name] = lean(L); console.log(name, 'seed', s, J.score.toFixed(1), J.valid, J.words.join(' ')); break; }
  fs.writeFileSync(file, JSON.stringify(out)); process.exit(0);
}

// ---- runs that were ridden
{
  const { F, runs } = JSON.parse(fs.readFileSync(file)), J = Object.fromEntries(Object.entries(runs).map(([k, L]) => [k, FR.judgeLine(L, F)])); for (const k in J) console.log(k.padEnd(6), J[k].valid ? J[k].score.toFixed(1) : `no score, the sheet stood at ${J[k].score.toFixed(1)}`, JSON.stringify(J[k].pts, (a, v) => typeof v === 'number' ? r1(v, 10) : v), J[k].words.join(' '));
  ok(J.timid.valid && J.plain.valid && J.bold.valid, 'three got down'); ok(J.bold.score > J.plain.score + 10 && J.plain.score > J.timid.score + 3, 'a clean bold line beats a plain one, and that beats a timid one'); ok(J.bold.score > 72 && J.bold.score < 95, 'bold and clean is in the seventies or eighties'); ok(J.timid.score > 25 && J.timid.score < 56, 'timid is under the middle');
  ok(J.fell.fell && !J.fell.valid, 'a fall ends the contest score'); ok(J.fell.score > 40, 'though the sheet stood well until then');
  { const L = structuredClone(runs.bold); L.over = { fell: true, why: 'Lost it on the landing' }; ok(!FR.judgeLine(L, F).valid, 'the bold run with a fall at the end counts nothing'); }
  { const L = structuredClone(runs.bold), n = L.P.length * .3 | 0; L.P.length = n; L.airs = L.airs.filter(q => q.i < n); L.slips = []; L.turns = L.turns.filter(q => q.i < n); ok(!FR.judgeLine(L, F).valid, 'the first third alone is not a run'); }
  { const L = structuredClone(runs.bold); L.stops = [{ i: 200, t: 12, e: .3 }]; const K = FR.judgeLine(L, F); ok(K.score < J.bold.score - 3 && /stood still for 12 s/.test(K.words[2]), 'standing still costs, and the judge says so'); }
}

// ---- made up: what somebody would try who wants points without riding
{
  const F = { top: 1000, bottom: 500, H: 500, mid: 36, hard: 46, shift: 0 }, air = (h, o = {}) => ({ i: 5, t: Math.sqrt(h * 2 / 9.81) * 1.6, h, drop: h * 2, cliff: h, v: 14, a: 40, e: .3, clean: 1, at: 10, spin: 0, r: { type: 'land', spin: 0, flip: 0, roll: 0, inv: 0, minUp: 1, tkSw: 1, air: 1.2, clean: 1, grabs: null }, made: false, ...o });
  const line = (deg, e, v, o = {}) => { const P = [], d = 3 * Math.sin(deg * Math.PI / 180), n = Math.round(500 / d); for (let i = 0; i <= n; i++) P.push([0, 1000 - d * i, 0, v, deg, e, i ? d : 0, 0]); return { P, airs: [], slips: [], stops: [], turns: Array.from({ length: 24 }, (_, i) => ({ G: .8, sk: .2, v, a: deg, d: 60, i })), slows: 0, slid: 0, rock: 0, trav: 0, vmax: v, path: n * 3, over: null, ...o }; }, S = L => FR.judgeLine(L, F).score;
  const base = S(line(38, .1, 12)), steep = S(line(46, .4, 12)); ok(steep > base + 5, 'steeper and more exposed ground is worth more'); ok(S(line(24, 0, 12)) < 40, 'a piste down the side is not a line');
  const one = S(line(38, .1, 12, { airs: [air(6)] })), many = S(line(38, .1, 12, { airs: Array.from({ length: 14 }, (_, i) => air(1.2, { at: i * 5 })) })); ok(one > base + 8, 'one stomped six metre cliff'); ok(many < one - 4, 'fourteen little hops do not beat it');
  ok(S(line(38, .1, 12, { airs: [air(6, { made: true })] })) <= base + .5, 'a kicker somebody shovelled counts for nothing'); ok(S(line(38, .1, 12, { airs: [air(6, { clean: .1 })] })) < one - 6, 'nor does a cliff you only just survive bring much');
  const spun = { ...air(6), r: { ...air(6).r, spin: 365, grabs: { Indy: { t: 1, tw: 0, bone: .5 } } } }; ok(S(line(38, .1, 12, { airs: [spun] })) > one + 5, 'a grabbed 360 off the same cliff is worth more'); ok(FR.airMark(spun).plus < 2.4 * FR.airMark(air(6)).plus, 'but at most about twice as much');
  ok(FR.airMark(air(3, { a: 47, e: .9 })).base > 1.25 * FR.airMark(air(3, { a: 25, e: 0 })).base, 'the same rock is worth more above exposure than at the bottom'); { const m = FR.airMark(air(3, { a: 45, e: .7 })).base; ok(m > 5.5 && m < 9.5, `three metres above exposure are about eight points (${m.toFixed(1)})`); } ok(FR.airMark(air(30)).base < 25, 'no cliff alone is worth more than 25');
  ok(S(line(46, .4, 12, { slid: 20, turns: [] })) < steep - 12, 'slipping down sideways'); ok(S(line(46, .4, 4)) < S(line(46, .4, 14)) - 4, 'creeping down'); ok(S(line(46, .4, 12, { slips: [{ w: .75, i: 9, e: .4 }, { w: .8, i: 50, e: .4 }] })) < steep - 8, 'being saved twice by luck');
  { const L = line(46, .4, 12), P = L.P; for (let k = 0; k < 6; k++) P.push(...P.slice(20, 60).map(p => [p[0], p[1], p[2], p[3], p[4], p[5], 0, p[7]])); ok(Math.abs(S(L) - steep) < 1, 'riding the best part again and again adds nothing'); }
  const J = FR.judgeLine(line(46, .4, 14, { airs: [spun, { ...air(9), i: 60, at: 30 }] }), F); ok(J.score > 85 && J.score < 100, `nearly everything right (${J.score.toFixed(1)})`); ok(J.words.length === 3 && /46°/.test(J.words[0]) && /9 m|360/.test(J.words[1]), 'says what it saw');
}

// ---- live, on a face made of numbers: 40 degrees, on the right a band of rock with steep snow under it, on the left a way round
{
  const T = slope(37, [], { powder: .9, groom: { width: 0, smooth: 1 } }), band = z => { const s = [[250, 5], [90, 6], [-60, 5]]; let h = 0; for (const [z0, c] of s) { const u = z0 - z; h += u < 0 ? 0 : u < 1.6 ? -c * u / 1.6 : -c * Math.max(0, 1 - (u - 1.6) / 46); } return h; };
  T.rock = new Uint8Array(1024 * 2048); for (let j = 0; j < 2048; j++) { const z = j + .5 - 1024, b = band(z); for (let i = 0; i < 1024; i++) { const x = i + .5 - 512, w = Math.min(1, Math.max(0, (x + 40) / 40)), k = j * 1024 + i, r = Math.sin(x / 13) * 6; const h = w * band(z + r); T.play[k] += h; T.base[k] += h; for (const c of [250, 90, -60]) { const u = c - z - r; if (w > .5 && u > -.5 && u < 2.4) T.rock[k] = 255; } } }
  const top = 420, end = -260, F = FR.scaleFace(T, T.ground(0, top), T.ground(0, end), [-200, 200, top, end]), go = (nerve, x, seed, o) => { const q = ride(T, { x, z: top, h: 0 }, { nerve, seed, goal: [x, end], done: R => R.p.z < end && R.mode === 'ground', ...o }); return { ...q, J: FR.judgeLine(q.L, F) }; }, best = L => L.filter(q => q.J.valid).sort((a, b) => b.J.score - a.J.score)[0];
  const A = [1, 2, 3, 4].map(s => go('timid', -160, s)), B = [1, 2, 3, 4, 5, 6].map(s => go('bold', 90, s)); for (const [k, L] of [['left', A], ['right', B]]) for (const q of L) console.log('live', k, q.J.valid ? q.J.score.toFixed(1) : 'no score', `${q.L.down.toFixed(0)} m in ${q.t.toFixed(0)} s, airs ${q.L.airs.map(a => a.h.toFixed(1)).join(' ')}`, q.L.over?.why || '', q.J.words.join(' '));
  ok(best(A) && best(B), 'somebody got down each side'); ok(best(B).J.score > best(A).J.score + 12, 'the side with the cliffs brings more'); ok(best(B).L.airs.some(a => a.cliff > 3), 'the cliff is known as one'); ok(best(A).L.down > .95 * F.H && Math.abs(best(A).L.down - best(A).L.P.reduce((a, p) => a + p[6], 0)) < 6, 'metres down add up');
}
console.log(`${n} freeride checks passed`);
