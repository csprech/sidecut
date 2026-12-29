// Loose cloth and stuck snow, without a browser: a jacket and two trouser legs as plain tubes on a skeleton that is moved about.
import { Matrix4, Vector3 } from 'three'; import { Cloth, spot, AROUND, AREAS, ROWS, THIGH } from '../src/render/cloth.js'; import { Stuck } from '../src/render/stuck.js'; import { BONES, BI, JOINT } from '../src/skeleton.js';
let bad = 0; const ok = (c, name, note = '') => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + name + (note ? ' ' + note : '')); }, GAP = .06, DT = 1 / 60;
const tube = (area, bone, cx, y0, y1, r) => { const P = [], N = [], C = [], n = 40, m = 24; for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const a = i / n * 6.2832, x = cx + Math.sin(a) * r, y = y0 + (y1 - y0) * j / m, z = Math.cos(a) * r, s = spot(area, x, y, z); P.push(x, y, z); N.push(Math.sin(a), 0, Math.cos(a)); C.push(...s, ...s); } const k = P.length / 3, wi = new Uint8Array(k * 4), ww = new Float32Array(k * 4); for (let i = 0; i < k; i++) { wi[i * 4] = BI[bone]; ww[i * 4] = 1; } return { P, NN: N, gap: new Float32Array(k).fill(GAP), cl: C, mix: new Float32Array(k), wi, ww, from: 0, to: k }; };
const flat = BONES.flatMap(() => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]), M = BONES.map(() => new Matrix4()), mix = Array.from({ length: 5 }, () => [1, 0, 0, 0]);
const make = (half = false) => { const c = new Cloth(); c.dress([tube('torso', 'spine1', 0, .78, 1.42, .19), tube('legL', 'calfL', .105, .14, .90, .11), tube('legR', 'calfR', -.105, .14, .90, .11)], [flat, flat, flat, flat], half); return c; };
const run = (c, n, pos, each, dt = DT, along = false) => { let was = pos(-dt); for (let i = 0; i < n; i++) { const p = pos(i * dt), v = p.map((x, j) => (x - was[j]) / dt); was = p; for (const m of M) m.makeTranslation(p[0], p[1], p[2]); c.step(dt, M, mix, along ? v : [0, 0, 0]); each?.(c, i * dt); } }, live = c => [...c.live.keys()].filter(k => c.live[k]), size = c => Math.max(...live(c).map(k => Math.hypot(c.x[k * 3], c.x[k * 3 + 1], c.x[k * 3 + 2]))), up = c => { const l = live(c); return l.reduce((s, k) => s + c.x[k * 3 + 1], 0) / l.length; };
const OUT = GAP * 1.06 + .054, LIFT = Math.hypot(OUT, GAP * .1 + OUT * .5 + .001) + 1e-4; // in the wind the lee side stands off by the whole slack, an open hem by 5 cm more
const pulled = c => { let w = 0; for (const k of live(c)) { const o = k % AROUND < AROUND - 1 ? k + 1 : k - AROUND + 1, r = (k < 96 ? .19 : .11) * 2 * Math.sin(Math.PI / AROUND); w = Math.max(w, Math.hypot(c.x[k * 3] - c.x[o * 3], c.x[k * 3 + 1] - c.x[o * 3 + 1], c.x[k * 3 + 2] - c.x[o * 3 + 2]) / r); } return w; }; // how far two neighbours have come apart, in distances between them
const inside = c => live(c).every(k => { let d = 0; for (let i = 0; i < 3; i++) d += c.x[k * 3 + i] * c.nw[k * 3 + i]; return d > -c.gap[k] - 1e-5 && Number.isFinite(d); }), mm = x => (x * 1000).toFixed(1) + ' mm';
{ const c = make(); run(c, 120, () => [0, 1, 0]); ok(size(c) < 1e-3, 'cloth hangs still on a rider who stands still', mm(size(c))); }
{ const c = make(); mix[0] = [0, 0, 1, .65]; run(c, 60, () => [0, 0, 0]); mix[0] = [1, 0, 0, 0];
  ok(size(c) < .0001, 'overlapping drape weights do not multiply gravity');
}
const stepAt = (c, dt, x, y, z, wind) => { for (const m of M) m.makeTranslation(x, y, z); c.step(dt, M, mix, wind); };
const difference = (a, b) => a.x.reduce((worst, x, i) => Math.max(worst, Math.abs(x - b.x[i])), 0);
{ // The same relative wind on a moving rider and on a stationary rider far away.
  const a = make(), b = make(); let worst = 0;
  for (let i = 0; i < 240; i++) {
    const t = i / 120, gust = Math.sin(t * 4) * 3;
    stepAt(a, 1 / 120, 16 * t, 0, -4 * t, [gust, 0, 0]);
    stepAt(b, 1 / 120, -4123.45, 2610.7, 8203.61, [gust - 16, 0, 4]);
    worst = Math.max(worst, difference(a, b));
  }
  ok(worst < .0001, 'flutter follows relative airflow anywhere on the mountain', mm(worst));
}
{ const c = make(); let t = 0, err = 0;
  for (let i = 0; i < 60; i++) {
    const dt = i % 2 ? 1 / 30 : 1 / 120, speed = 5 * (t + .5 * dt); t += dt;
    stepAt(c, dt, 2.5 * t * t, 0, 0, [speed, 0, 0]);
    if (i > 3) err = Math.max(err, Math.abs(c.f[0] + 5));
  }
  ok(err < .001, 'a steady acceleration feels steady across uneven frame times', err.toFixed(5) + ' m/s²');
}
{ const a = make(), b = make();
  for (let i = 0; i < 40; i++) { stepAt(a, DT, 0, 0, 0, [45, 0, 0]); stepAt(b, DT, 0, 0, 0, [90, 0, 0]); }
  ok(difference(a, b) < .0001, 'storm pressure stays capped on both sides of the garment');
  a.dress([tube('torso', 'spine1', 0, .78, 1.42, .19)], [flat, flat, flat, flat], true);
  ok(!a.x.some(Boolean) && !a.v.some(Boolean) && !a.data.some(Boolean), 'changing garments or detail clears the old folds and velocities');
}
{ const c = make(true); run(c, 60, t => [40 * t, 0, 0], null, 1 / 15);
  ok(size(c) > .01 && size(c) < LIFT, 'a fast descent at 15 fps keeps the wind in the clothes');
  c.hull.fill(.10); run(c, 30, t => [40 * t, 0, 0]);
  const first = ROWS * AROUND * 4;
  ok(Array.from({ length: AROUND / 2 }, (_, i) => c.data[first + (2 * i + 1) * 4]).some(h => h > .11), 'on Low the thigh hull also swells between simulated columns');
}
{ const a = make(), b = make(), d = make(); b.fabric(2, 0); d.fabric(0, 3);
  const movement = (c, start, end) => { let sum = 0; for (let i = start * AROUND * 3; i < end * AROUND * 3; i++) sum += c.x[i] ** 2; return sum; };
  const jacket = c => movement(c, ...AREAS.torso), pants = c => movement(c, AREAS.legL[0], AREAS.hood[0]);
  for (const c of [a, b, d]) run(c, 5, t => [7 * t, 0, 0]);
  ok(jacket(b) < .8 * jacket(a) && pants(b) === pants(a), 'fleece responds more slowly than ripstop, independently of the trousers');
  ok(pants(d) < .8 * pants(a) && jacket(d) === jacket(a), 'denim resists a gust without changing the jacket');
}
{ // In the last drape the arms and legs have different rest directions.
  const c = new Cloth(), up = flat.slice(), straight = flat.slice();
  up.splice(BI.upL * 12 + 4, 3, 1, 0, 0); straight.splice(BI.calfL * 12 + 4, 3, 0, 0, 1);
  c.dress([tube('armL', 'upL', .4, 1.12, 1.4, .07), tube('legL', 'calfL', .105, .14, .90, .11), tube('torso', 'spine1', 0, .78, 1.42, .19)], [flat, flat, flat, flat, up, straight]);
  const down = (area, axis) => live(c).filter(k => k >= AREAS[area][0] * AROUND && k < (AREAS[area][0] + AREAS[area][1]) * AROUND).some(k => c.down[k * 12 + 9 + axis] === -1);
  ok(down('armL', 0) && down('legL', 2) && down('torso', 1), 'raised sleeves and straight trousers use their own draped gravity');
}
{ const c = make(); let a = 0, b = 0; run(c, 60, () => [0, 1, 0]); run(c, 48, t => [0, 60 - 4.905 * t * t, 0], (c, t) => { if (t > .4) a = Math.max(a, up(c)); }); const v = 9.81 * .8, y = 60 - 4.905 * .64; run(c, 20, t => [0, y - v * t + (t < .1 ? v * t * t * 5 : v * t - v * .05), 0], c => { b = Math.min(b, up(c)); }); ok(a > .004, 'cloth floats up in free fall', mm(a)); ok(b < -.003 && b < a - .01, 'and drops when the rider lands', mm(b)); }
{ const c = make(), S = {}; for (const v of [0, 4, 60 / 3.6]) { let lo = 9, hi = -9; const k = (AREAS.legL[0] + 5) * AROUND + 12, k2 = (AREAS.torso[0] + 4) * AROUND + 8; run(c, 240, t => [v * t, 1, 0], (c, t) => { if (t > 1) { const q = c.x[k * 3] + c.x[k2 * 3 + 2]; lo = Math.min(lo, q); hi = Math.max(hi, q); } }); S[v] = hi - lo; c.rest(); } const f = S[60 / 3.6]; ok(f > .004 && S[4] < f * .5 && S[0] < 1e-4, 'cloth flutters at 60 km/h and hardly at walking speed', mm(f) + ', ' + mm(S[4])); }
const thrown = t => [Math.sin(t * 31) * .5 + t * 9, Math.sin(t * 23) * .6, Math.cos(t * 37) * .5];
{ const c = make(); let worst = 0, fine = true; run(c, 600, thrown, c => { worst = Math.max(worst, size(c)); fine &&= inside(c); }, DT, true); ok(fine && worst < GAP * 1.2, 'thrown about at 20 g, with the air, it stays outside the body and close to it', mm(worst)); }
{ const c = make(); let worst = 0, tug = 0, fine = true; run(c, 600, thrown, c => { worst = Math.max(worst, size(c)); tug = Math.max(tug, pulled(c)); fine &&= inside(c); }); ok(fine && worst < LIFT && tug < 1.35, 'thrown about in still air it stands off no further than its slack and the lift of a hem, and does not stretch', mm(worst) + ', ' + tug.toFixed(2) + ' (1.62 before the lee side could stand off)'); const w = size(c); run(c, 1, () => [500, 80, -300]); ok(size(c) < 1e-6, 'a jump to another place starts it afresh', mm(w) + ' before'); run(c, 200, () => [500, 80, -300]); ok(size(c) < 1e-3, 'and it comes to rest', mm(size(c))); }
{ const c = make(); let fine = true; for (const dt of [1 / 144, 1 / 60, 1 / 30, 1 / 15]) { run(c, 90, t => [12 * t, 1 + Math.sin(t * 9) * .3, 0], c => { fine &&= inside(c) && size(c) < LIFT; }, dt); c.rest(); } ok(fine, 'steady from 15 to 144 frames a second'); }
{ const c = make(true), d = make(); let worst = 0, off = 0; for (const e of [c, d]) run(e, 240, t => [Math.sin(t * 5) * .4 + t * 14, 1 + Math.sin(t * 7) * .3, 0], (e, t) => { worst = Math.max(worst, size(e)); }); for (const k of live(d)) off += Math.abs(c.x[k * 3 + 1] - d.x[k * 3 + 1]) / live(d).length; ok(worst < LIFT && off < .01, 'the half net for Low moves like the full one', mm(off) + ' apart'); }
{ // what the jacket has to stay out of: a table of how far the trousers reach round each thigh, blended between the draped poses and swelling with the wind in them
  const c = make(), T = [tube('legL', 'thighL', .105, .40, 1., .10), tube('legR', 'thighR', -.105, .40, 1., .10)], list = T.flatMap((t, leg) => [0, 1, 2, 3].map(pose => ({ leg, pose, w: new Float32Array(t.to).fill(1), at: Float32Array.from(t.P, (x, i) => i % 3 === 1 ? x : (x - (i % 3 ? 0 : leg ? -.105 : .105)) * (pose === 2 ? 1.2 : 1) + (i % 3 ? 0 : leg ? -.105 : .105)) }))); c.hulls(list);
  const at = l => Array.from({ length: AROUND * (THIGH - 1) }, (_, i) => c.data[(ROWS * AROUND + l * THIGH * AROUND + i) * 4]), near = (a, b) => a.every(x => Math.abs(x - b) < .003); run(c, 4, () => [0, 1, 0]); const a = near(at(0), .10) && near(at(1), .10); mix[0] = [0, 0, 1, 0]; run(c, 1, () => [0, 1, 0]); const b = near(at(0), .12) && near(at(1), .10); mix[0] = [1, 0, 0, 0]; ok(a && b, 'the hull of a thigh follows the trousers and the pose of its own leg'); run(c, 200, t => [16 * t, 1, 0]); ok(Math.max(...at(0)) > .115, 'and swells with the wind', mm(Math.max(...at(0))) + ' from the bone'); }
{ const s = new Stuck(), at = y => BONES.map(k => new Vector3(JOINT[k][0], JOINT[k][1] + y, JOINT[k][2])), lie = BONES.map(k => new Vector3(JOINT[k][0], .12 + JOINT[k][2], JOINT[k][1])), O = { powder: 0, go: 0, slip: 0, speed: 0, snow: 0, hit: 0 }, g = () => 0, a = k => s.a[BI[k]]; const go = (sec, p, o) => { for (let i = 0; i < sec * 60; i++) s.step(DT, p, g, { ...O, ...o }); };
  go(20, at(.1), { go: 12, speed: 12 }); ok(a('spine1') < .02 && a('footL') > .1 && a('footL') < .5, 'riding a groomer whitens the boots, not the jacket'); go(20, at(.1), { go: 12, speed: 12, powder: 1 }); ok(a('calfL') > a('spine1') + .2, 'powder reaches the shins'); go(2, lie, { speed: 4, powder: .8 }); const f = a('pelvis'); ok(f > .5, 'a fall leaves snow on the back', f.toFixed(2)); go(60, at(.1), { go: 12, speed: 12 }); ok(a('pelvis') < f * .25, 'which shakes off again', a('pelvis').toFixed(2)); go(120, at(.1), { snow: 1 }); ok(a('spine2') > .2 && Math.max(...s.a) <= 1, 'and falling snow settles on the shoulders', a('spine2').toFixed(2)); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
