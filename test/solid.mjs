// Solid things are solid: straight at every one of them, from walking pace to 90 km/h, on the snow and in the air, on the board and as a falling body.
import { slope, I0 } from './lib.mjs'; import { Rider, ASSIST } from '../src/physics.js'; import { Body, Ragdoll } from '../src/pose.js'; import { solids, meets } from '../src/solid.js';
import { parkContact, obscured } from '../src/solid.js';
import { theLift } from '../src/liftline.js';
import { openWay } from '../src/cliff.js';
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
{
  const T = slope(12, [], { lift: { x: 50 }, spawn: { z: 880 }, houses: [{ x: 0, z: 0, w: 14, d: 6, h: 7, drift: 0 }] });
  const towers = theLift(T, T.spec).at;
  ok('all lift collisions follow the visible towers', towers.every(({ x,z,H }) =>
    solids(T,x,z,.5).some(b => b.k === 'tower' && Math.abs(b.y+b.vy-T.ground(x,z)-H) < .001)));
  const { x,z } = towers[0];
  ok('no invisible tower above a lower lift station', !solids(T,x,940,1).some(b => b.k === 'tower'));
  const p = { x, z, y: T.ground(x,z)+1 }, v = { x: 0, z: -9 };
  ok('a direct hit stops the sled at the padded tower', parkContact(T,p,1,v) === 9 && p.z > z+1.5 && !v.z);
  const foot = { x: 7.12, z: 0, y: T.ground(7,0) };
  parkContact(T,foot,.34);
  ok('the walker stays outside a mountain hut', foot.x >= 7.33);
  const sight = (z, h) => obscured(T, { x:-25, y:T.ground(0,0)+h, z }, { x:25, y:T.ground(0,0)+h, z });
  ok('replay angles avoid walls but can see past a corner and over a roof', sight(0,3) && !sight(3.2,3) && !sight(0,8));
  ok('a path across the front of a hut is open', openWay(T,-6,4.5,Math.PI/2,12) === 12);
  const start = T.clearSpot(0,8,.5,true);
  ok('a riding start clears the hut ahead', Math.abs(start.x) > 7.7 || start.z < -3);
}
const Q = Math.PI / 2, THINGS = { tree: { t: 'tree', p: { s: 12 }, h: 9 }, sign: { t: 'sign', p: {}, h: 1.9 }, 'gate post': { t: 'gate', p: { w: 5 }, x: 2.5, h: 3.4 }, 'snow gun': { t: 'cannonball', p: {}, h: 2.4 }, fence: { t: 'fence', p: { len: 20 }, x: -10, r: Q, h: 1.3 }, 'rail from the side': { t: 'rail', p: { len: 20, h0: .55, h1: .55, ramp: 0 }, x: -10, r: Q, h: .5 }, 'rail at chest height': { t: 'rail', p: { len: 20, h0: 1.3, h1: 1.3, ramp: 0 }, x: -10, r: Q, h: 1.3 }, 'box from the side': { t: 'box', p: { len: 16, h0: .6, h1: .6, ramp: 0 }, x: -8, r: Q, h: .6 }, 'culvert from the side': { t: 'culvert', p: { len: 16, h0: .7, h1: .7, ramp: 0 }, x: -8, r: Q, h: .7 }, 'flat bar from the side': { t: 'flatbar', p: { len: 18, h0: .55, h1: .55, ramp: 0 }, x: -9, r: Q, h: .5 }, 'end of a rail': { t: 'rail', p: { len: 12, h0: .55, h1: .55, ramp: 0 }, z: -.01, h: .5, xs: [0, .06, -.1] } };
for (const [n, w] of Object.entries(THINGS)) {
  const T = slope(12, [{ t: w.t, x: w.x || 0, z: w.z || 0, r: w.r || 0, p: w.p }]), thru = [], inside = []; let rides = 0;
  for (const kmh of [8, 20, 40, 60, 90]) for (const yaw of [0, 90]) for (const x of w.xs || [0, .06, -.18]) { rides++;
    const R = new Rider(T), B = new Body(), G = new Ragdoll(), f = 9 * (1 + kmh / 90); R.assist = ASSIST.standard; R.reset(x, f, 0); R.v.copy(R.f).multiplyScalar(kmh / 3.6); if (yaw) { R.f.applyAxisAngle(R.u, 1.57); R.basis(); } let hit = false;
    for (let i = 0; i < 900 && R.mode !== 'bail' && R.p.z > -3; i++) { R.step(I0(), 1 / 60); B.update(R, 1 / 60); if (R.events.some(e => /clank|slap/.test(e.type))) hit = true; R.events.length = 0; if (R.speed < .3) break; }
    if (R.mode === 'ground' && !hit && R.p.z < -1) thru.push(kmh + (yaw ? ' across' : '')); if (R.mode !== 'bail') continue;
    G.start(B, R, T); const L = solids(T, 0, 0, 4).slice(); for (let i = 0; i < 90; i++) { G.step(1 / 60); if (i < 3) continue; const c = G.x[2], p = G.x[0]; for (const b of L) if (meets(p.x, p.y, p.z, c.x - p.x, c.y - p.y, c.z - p.z, .03, b)) { inside.push(kmh); break; } }
  }
  ok(`${n}: nobody rides through it`, !thru.length, `${rides} rides up to 90 km/h${thru.length ? ', through at ' + thru.join() : ''}`); ok(`${n}: no backbone ends up inside it`, inside.length < 2, inside.length ? inside.length + ' frames' : '');
}
{ // brushing past a post with the shoulder knocks you, it does not end the run
  const T = slope(12, [{ t: 'gate', x: 2.5, z: 0, r: 0, p: { w: 5 } }]), R = new Rider(T); R.reset(.27, 4, 0); R.v.copy(R.f).multiplyScalar(4); let k = 0; for (let i = 0; i < 400 && R.mode !== 'bail' && R.p.z > -2; i++) { R.sub(I0()); if (R.events.some(e => e.type === 'clank')) k++; R.events.length = 0; } ok('a shoulder that brushes a post is a knock, no more', R.mode !== 'bail' && k > 0 && R.p.z < -1, `${k} knocks, ${R.mode}`);
}
{ // the body in a fall stays in one piece and inside what joints can do, and then lies still
  let gap = 0, over = 0, wake = 0, n = 0; const T = slope(14, [{ t: 'tree', x: 1, z: 0, r: 0, p: { s: 12 } }, { t: 'rail', x: -2, z: 4, r: .4, p: { len: 12, h0: .6, h1: .6, ramp: 0 } }]); for (const v of [5, 14, 25]) for (const yaw of [0, 1.57, 3.1, -1.57]) for (const x of [-1.6, 0, 1]) { n++; const R = new Rider(T), B = new Body(), G = new Ragdoll(); R.reset(x, 12, 0); R.v.copy(R.f).multiplyScalar(v); for (let i = 0; i < 8; i++) { R.step(I0(), 1 / 60); B.update(R, 1 / 60); } R.bail('test'); R.w.set(yaw, v / 9, -yaw); G.start(B, R, T);
    for (let i = 0; i < 60 * 14; i++) { G.step(1 / 60); G.use(); const P = B.P; for (const s of ['L', 'R']) gap = Math.max(gap, Math.abs(P['kn' + s].distanceTo(P['hi' + s]) - .3985), Math.abs(P['el' + s].distanceTo(P['wr' + s]) - .2705), Math.abs(P['kn' + s].distanceTo(P['an' + s]) - .3966)); if (i > 30) for (let j = 0; j < G.nj; j++) over = Math.max(over, G.bound(j, true) * 57.3); } if (G.speed > .3) wake++; }
  ok('joints stay together, even when a post meets a shin at 90 km/h', gap < .03, `${(gap * 100).toFixed(1)} cm at most`); ok('no joint bends further than people do', over < 22, `${over.toFixed(0)} degrees past the end for a moment at most`); ok('everybody comes to rest and lies still', wake === 0, `${n - wake} of ${n}`);
}
{ // standing right in front of something and pushing on: whichever way the stick is, you turn along it and get away
  const slow = []; let n = 0; for (const [name, w] of Object.entries(THINGS)) for (const lx of [-1, -.5, 0, .5, 1]) for (const yaw of [-.8, 0, .8]) { const T = slope(8, [{ t: w.t, x: w.x || 0, z: w.z || 0, r: w.r || 0, p: w.p }]), R = new Rider(T); R.assist = ASSIST.standard; R.reset(0, 1.1, yaw); const x = R.p.x, z = R.p.z; let t = 0; n++;
    for (; t < 12 && Math.hypot(R.p.x - x, R.p.z - z) < 2.5; t += 1 / 60) { const I = I0(); I.lx = lx; I.ly = 1; R.step(I, 1 / 60); R.events.length = 0; if (R.mode === 'bail') break; } if (t >= 12) slow.push(`${name} stick ${lx} yaw ${yaw}`); }
  ok('pushing on in front of something, you get past it', slow.length <= 2 /* 15 when the board did not turn along it */, `${n - slow.length} of ${n} away within 12 s ${slow.join(', ')}`);
}
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
