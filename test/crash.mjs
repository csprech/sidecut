// Crashes: how far the rider slides, how much they tumble, and that nothing breaks or flies off.
import { slope, I0 } from './lib.mjs'; import { Rider, ASSIST } from '../src/physics.js'; import { Vector3 as V } from 'three';
const { Body, Ragdoll } = await import(process.argv[2] || '../src/pose.js'); let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
const T = slope(14, []), out = [];
for (const sp of [8, 15, 23]) for (const [wx, wy, wz] of [[0, 0, 0], [5, 0, 0], [0, 6, 2], [-4, 3, 0], [2, -7, 3], [0, 0, 6]]) {
  const R = new Rider(T), B = new Body(), G = new Ragdoll(); R.assist = ASSIST.standard; R.reset(0, 100, 0); R.v.copy(R.f).multiplyScalar(sp); for (let i = 0; i < 20; i++) { R.step(I0(), 1 / 60); B.update(R, 1 / 60); }
  R.mode = 'bail'; R.w.set(wx, wy, wz); R.yawRate = 0; G.start(B, R, T); const p0 = G.x[0].clone(); let turn = 0, late = 0, top = 0, nan = 0, arm = 0, stop = 0; const pv = new V(), pc = new V();
  for (let i = 0; i < 60 * 9; i++) { G.step(1 / 60); const P = B.P, a = P.neck.clone().sub(P.pelvis).normalize(), l = P.chestF.clone(); if (i) { const d = Math.max(a.angleTo(pv), l.angleTo(pc)); if (G.speed > 1.5) { turn += d; if (i > 60) late += d; } } pv.copy(a); pc.copy(l); top = Math.max(top, G.x[0].y - T.height(G.x[0].x, G.x[0].z)); if (!isFinite(G.x[0].x)) nan++; arm = Math.max(arm, P.shL.distanceTo(P.elL), P.knR.distanceTo(P.anR)); if (!stop && G.speed < .5) stop = i / 60; }
  out.push({ sp, d: G.x[0].distanceTo(p0), turn: turn / 6.28, late: late / 6.28, top, nan, arm, stop: stop || 9 });
}
for (const sp of [8, 15, 23]) { const q = out.filter(o => o.sp === sp), m = k => q.reduce((a, o) => a + o[k], 0) / q.length; console.log(`     ${Math.round(sp * 3.6)} km/h: slides ${m('d').toFixed(0)} m, tumbles ${m('turn').toFixed(1)} turns (${m('late').toFixed(1)} after the first second), stops after ${m('stop').toFixed(1)} s, highest ${Math.max(...q.map(o => o.top)).toFixed(1)} m`); }
const f = out.filter(o => o.sp === 23), mean = (q, k) => q.reduce((a, o) => a + o[k], 0) / q.length;
ok('no broken numbers', !out.some(o => o.nan)); ok('limbs stay joined', Math.max(...out.map(o => o.arm)) < .6, Math.max(...out.map(o => o.arm)).toFixed(2) + ' m'); ok('a fast crash slides a long way', mean(f, 'd') > 25 && mean(f, 'd') < 95); ok('it keeps tumbling after the first hit', mean(f, 'late') > .8); ok('nobody is thrown sky high', Math.max(...out.map(o => o.top)) < 3.5); ok('everyone comes to rest', out.filter(o => o.sp < 20).every(o => o.stop < 9));
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
