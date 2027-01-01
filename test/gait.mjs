// The rider on foot: does he walk and run like a person? Checks the animated skeleton itself, including the parts hard to see from the follow camera.
import assert from 'node:assert/strict';
import { Body, at, blend, PN } from '../src/pose.js';
import { TH, SH, UA, FA, ANKLE } from '../src/skeleton.js';
import { Walker, WALK, RUN } from '../src/foot.js';
import { walkPose } from '../src/figure.js';
import { Vector3 } from 'three';

const D = 180 / Math.PI, LIMBS = [['hi', 'kn', TH], ['kn', 'an', SH], ['sh', 'el', UA], ['el', 'wr', FA]];
const whole = P => { for (const [a, b, length] of LIMBS) for (const s of ['L', 'R']) assert.ok(Math.abs(P[a + s].distanceTo(P[b + s]) - length) < .0015, `${a}${b}${s} ${P[a + s].distanceTo(P[b + s]).toFixed(4)}`); };
const world = (height = () => 0, powder = 0) => ({ height, surface: (x, z, o = {}) => Object.assign(o, { powder, ice: 0 }), treesNear() {}, ox: 0, oz: 0 });
const go = (W, T, dt, o = {}) => W.step({ lx: 0, ly: 0, lt: 0, rt: 0, ...o }, o.cam || 0, dt, T);

// ---- steady going, after two seconds of getting there
function strides(o, grade, powder, hz) {
  const T = world((x, z) => -grade * z, powder), W = new Walker(), B = new Body(), P = B.P, dt = 1 / hz, name = `${JSON.stringify(o)} grade ${grade} powder ${powder} at ${hz} Hz:`;
  W.enter(T, 0, 0, 0); const hips = [], strikes = []; let apart = 0, opposite = 0, lift = 0, bent = 0, straight = 180, air = 0, slide = 0, n = 0, prev = null, dist = 0;
  for (let i = 0; i < hz * 8; i++) {
    const z0 = W.p.z; go(W, T, dt, o); const down = walkPose(B, W, T, dt, i * dt); whole(P); if (i < hz * 2) continue; n++; dist += Math.abs(W.p.z - z0);
    hips.push(P.pelvis.y - W.p.y); const m = W.motion, legs = P.anL.z - P.anR.z, arms = P.wrL.z - P.wrR.z; if (Math.abs(legs) > .28) { apart++; if (legs * arms < 0) opposite++; }
    for (const d of down) strikes.push({ ...d, left: m.last === 'R' }); if (m.L.up && m.R.up) air++;
    // a boot flat on the snow stays exactly where it was put down
    for (const s of ['L', 'R']) if (prev && !m[s].up && !prev[s].up && Math.abs(m[s].roll) < .002 && Math.abs(prev[s].roll) < .002) slide = Math.max(slide, P['an' + s].distanceTo(prev[s].a));
    prev = { L: { up: m.L.up, roll: m.L.roll, a: P.anL.clone() }, R: { up: m.R.up, roll: m.R.roll, a: P.anR.clone() } };
    const knee = P.knL.clone().sub(P.hiL).angleTo(P.anL.clone().sub(P.knL)) * D; bent = Math.max(bent, knee); straight = Math.min(straight, knee); lift = Math.max(lift, P.anL.y - T.height(P.anL.x, P.anL.z) - ANKLE);
  }
  const sec = n * dt, r = { rate: strikes.length / sec * 60, speed: dist / sec, air: air / n, bent, straight, lift, bounce: Math.max(...hips) - Math.min(...hips), slide };
  assert.ok(slide < .0015, `${name} a planted boot slides ${(slide * 1000).toFixed(1)} mm`); assert.ok(opposite > .8 * apart, `${name} the hands swing against the legs`);
  assert.ok(strikes.slice(1).every((p, i) => p.left !== strikes[i].left && p.x < strikes[i].x === p.left && p.z < strikes[i].z), `${name} left, right, left`); return r;
}
const between = (x, a, b, what) => assert.ok(x >= a && x <= b, `${what}: ${x.toFixed(3)}, should be ${a} to ${b}`);
for (const hz of [30, 60, 120]) {
  const walk = strides({ ly: 1 }, 0, 0, hz), run = strides({ ly: 1, lt: 1 }, 0, 0, hz), snow = strides({ ly: 1 }, 0, 1, hz), up = strides({ ly: 1 }, .4, 0, hz), down = strides({ ly: 1, lt: 1 }, -.3, 0, hz);
  // people: 105 to 135 steps a minute and never off the ground when they walk, 155 to 185 and a fifth to a half of the time in the air when they run
  between(walk.speed, WALK - .05, WALK + .05, 'walking speed'); between(walk.rate, 105, 135, 'walking, steps a minute'); between(walk.air, 0, 0, 'walking, time in the air'); between(walk.bent, 50, 75, 'walking, knee in the swing'); between(walk.straight, 0, 25, 'walking, straightest knee'); between(walk.bounce, .02, .055, 'walking, hips up and down');
  between(run.speed, RUN - .05, RUN + .05, 'running speed'); between(run.rate, 155, 185, 'running, steps a minute'); between(run.air, .2, .5, 'running, time in the air'); between(run.bent, 80, 110, 'running, knee in the swing'); between(run.bounce, .04, .09, 'running, hips up and down');
  assert.ok(run.lift > walk.lift + .05, 'running folds the trailing leg'); between(snow.lift, walk.lift - .09, 1, 'powder, the boot comes out of its hole'); assert.ok(snow.bent > walk.bent + 15, 'knees come up in powder'); assert.ok(up.speed < walk.speed * .75, 'uphill is slower'); between(up.bounce, 0, .09, 'uphill, hips'); between(down.bounce, 0, .11, 'downhill, hips');
}

// ---- getting going, stopping and turning are made of steps too
{
  const T = world(), W = new Walker(), B = new Body(), P = B.P, dt = 1 / 60; W.enter(T, 0, 0, 0); let i = 0; const run = (sec, o, each) => { for (const n = i + sec * 60; i < n; i++) { const fresh = !W.motion, last = P.chestF.clone(); go(W, T, dt, o); const down = walkPose(B, W, T, dt, i * dt); whole(P); assert.ok(fresh || last.angleTo(P.chestF) < .12, 'the trunk snaps round'); each?.(down); } };
  run(.5, {}); assert.ok(Math.abs(P.anL.y - P.anR.y) < .001 && W.gait < .001); let steps = 0; run(1, { ly: -1 }, d => { steps += d.length; }); assert.ok(steps >= 2 && Math.abs(Math.abs(W.yaw) - Math.PI) < .1, 'turns round in steps'); const back = W.p.z; assert.ok(back > 0);
  W.enter(T, 0, 0, 0); run(.25, { ly: 1, lt: 1 }); assert.ok(W.speed < 2.5, 'nobody is at full speed in a quarter of a second'); run(2, { ly: 1, lt: 1 }); const z = W.p.z; steps = 0; run(1.6, {}, d => { steps += d.length; }); between(z - W.p.z, .8, 1.8, 'to stop from a run takes'); assert.ok(steps >= 2, 'brakes with its feet');
  assert.ok(W.gait < .01 && Math.abs(P.anL.y - P.anR.y) < .001, 'stands still at the end'); between(P.anL.distanceTo(P.anR), .15, .40, 'feet under the hips'); const a = P.anL.clone(); run(1, {}); assert.ok(a.distanceTo(P.anL) < 1e-6, 'and stays there');
  run(2, { ly: 1, lt: 1 }); let lean = 0; run(.5, { lx: 1, lt: 1 }, () => { lean = Math.max(lean, P.neck.x - P.pelvis.x); }); assert.ok(lean > .05, 'leans into a turn'); // to the right is +x
  W.enter(T, 200, 800, 0); assert.equal(W.motion, null); assert.equal(walkPose(B, W, T, dt, 0).length, 0); assert.ok(P.anR.distanceTo(W.p) < .25, 'a new start forgets the old footprints');
  for (let k = 0; k < 60; k++) { W.v.z = -4; W.speed = 4; assert.equal(walkPose(B, W, T, dt, k * dt).length, 0, 'blocked movement cannot stamp'); }
}

// ---- off a ledge: no steps in the air, knees that take it up, both boots down at once
{
  const T = world((x, z) => z < -3 ? -1.2 : 0), W = new Walker(), B = new Body(), P = B.P, dt = 1 / 60; W.enter(T, 0, 0, 0); let flew = 0, low = 9, landed = 0, stood = 0;
  for (let i = 0; i < 240; i++) { const air = W.air; go(W, T, dt, i < 110 ? { ly: 1, lt: .6 } : {}); const down = walkPose(B, W, T, dt, i * dt); whole(P); if (W.air) { flew++; assert.equal(down.length, 0); } else if (air) landed = down.length; if (landed) { low = Math.min(low, P.pelvis.y - W.p.y); stood = P.pelvis.y - W.p.y; } }
  assert.ok(flew > 10); assert.equal(landed, 2); assert.ok(low < .80 && stood > .87, `bends its knees and gets up again: ${low.toFixed(2)}, ${stood.toFixed(2)}`);
}

// ---- a minute of wild thumbs on rough ground, at three rates: nothing comes apart, snaps or sinks
for (const hz of [25, 60, 144]) {
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, T = world((x, z) => .5 * Math.sin(x * .31) + .6 * Math.sin(z * .23) - .18 * z + .05 * Math.sin(x * 2.1 + z * 1.7), .4), W = new Walker(), B = new Body(), P = B.P, dt = 1 / hz; W.enter(T, 0, 0, 0); let I = {}, old = null, deep = 0, fast = 0, hip = 0;
  for (let i = 0; i < hz * 60; i++) {
    if (rnd() < 1.4 * dt) { const a = rnd() * 6.283, m = rnd() < .3 ? 0 : rnd() < .5 ? 1 : rnd(); I = { lx: Math.sin(a) * m, ly: Math.cos(a) * m, lt: rnd() < .5 ? rnd() : 0 }; if (rnd() < .1) W.tool = !W.tool; }
    go(W, T, dt, I); walkPose(B, W, T, dt, i * dt); whole(P); assert.ok(B.pack().every(Number.isFinite)); if (W.air) { old = null; continue; }
    for (const s of ['L', 'R']) deep = Math.max(deep, T.height(P['an' + s].x, P['an' + s].z) - P['an' + s].y); // the ankle itself never goes into the snow
    const now = ['anL', 'anR', 'knL', 'knR', 'wrL', 'wrR', 'crown'].map(k => P[k].clone()), y = P.pelvis.y - T.height(W.p.x, W.p.z); if (old) { now.forEach((q, k) => { fast = Math.max(fast, q.distanceTo(old.now[k]) / dt); }); hip = Math.max(hip, Math.abs(y - old.y) / dt); } old = { now, y };
  }
  assert.ok(deep < .03, `${hz} Hz: an ankle is ${deep.toFixed(2)} m under the snow`); assert.ok(fast < 16, `${hz} Hz: a limb snaps at ${fast.toFixed(1)} m/s`); assert.ok(hip < 1.8, `${hz} Hz: the hips snap at ${hip.toFixed(1)} m/s`);
}

// ---- the board moves from the feet to the back without changing its shape
{
  const T = world(), W = new Walker(), B = new Body(), out = new Float32Array(PN); W.enter(T, 0, 0, 0); walkPose(B, W, T, 1 / 60, 0); const carry = B.pack().slice(); B.P.boardF.set(0, 0, -1); B.P.boardU.set(0, 1, 0); B.P.board.set(0, 0, 0);
  for (let i = 0; i <= 20; i++) { blend(B.pack(), carry, i / 20, out, true); const f = at(out, 'boardF', new Vector3()), u = at(out, 'boardU', new Vector3()); assert.ok(Math.abs(f.dot(u)) + Math.abs(f.length() - 1) + Math.abs(u.length() - 1) < 1e-5); }
}
console.log('ok   walks and runs at human step rates, plants every boot, starts, stops, turns and lands in steps, at 25 to 144 Hz');
