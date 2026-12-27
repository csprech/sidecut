// Check the animated skeleton itself, including the parts hard to see from the follow camera.
import assert from 'node:assert/strict';
import { Body, at, blend, PN } from '../src/pose.js';
import { TH, SH, UA, FA } from '../src/skeleton.js';
import { Walker } from '../src/foot.js';
import { walkPose } from '../src/figure.js';
import { Vector3 } from 'three';

function strides(speed, grade, powder, hz) {
  const T = { height: (x, z) => -grade * z }, W = new Walker(), B = new Body(), P = B.P;
  W.enter(T, 0, 0, 0); W.powder = powder; W.v.z = -speed; W.speed = speed;
  const dt = 1 / hz, heights = [], strikes = [];
  let overlap = 0, opposite = 0, maxLift = 0, planted = 0, prev;
  for (let i = 0; i < hz * 5; i++) {
    W.p.z -= speed * dt; W.p.y = T.height(0, W.p.z);
    const down = walkPose(B, W, T, dt, i * dt);
    if (i < hz) continue;
    heights.push(P.pelvis.y - W.p.y);
    for (const [a, b, length] of [['hi', 'kn', TH], ['kn', 'an', SH], ['sh', 'el', UA], ['el', 'wr', FA]]) {
      for (const s of ['L', 'R']) assert.ok(Math.abs(P[a + s].distanceTo(P[b + s]) - length) < .001, a + b + s);
    }
    const legs = P.anL.z - P.anR.z, arms = P.wrL.z - P.wrR.z;
    if (Math.abs(legs) > .28) { overlap++; if (legs * arms < 0) opposite++; }
    if (down.length) strikes.push(down[0]);
    if (prev && W.phase > .20 && W.phase < .30 && speed === 2) {
      assert.ok(P.anL.distanceTo(prev) < .002, 'loaded boot slides'); planted++;
    }
    prev = P.anL.clone();
    maxLift = Math.max(maxLift, P.anL.y - T.height(P.anL.x, P.anL.z) + .09 * powder);
  }
  assert.ok(Math.max(...heights) - Math.min(...heights) < .065, 'excessive bouncing');
  assert.ok(opposite > .8 * overlap, 'hands should swing against the legs');
  assert.ok(strikes.length >= 9 && strikes.length <= 19);
  assert.ok(strikes.slice(1).every((p, i) => p.x * strikes[i].x < 0 && p.z < strikes[i].z), 'alternating prints');
  if (speed === 2) assert.ok(planted > 5);
  return maxLift;
}
for (const hz of [30, 60, 120]) {
  const walk = strides(2, 0, 0, hz);
  assert.ok(strides(4.6, 0, 0, hz) > walk + .09, 'running folds the trailing leg');
  assert.ok(strides(2, 0, 1, hz) > walk + .10, 'boots lift higher in powder');
  strides(2, .4, 0, hz); strides(4.6, -.4, 0, hz);
}

const T = { height: () => 0 }, W = new Walker(), B = new Body();
W.enter(T, 0, 0, 0);
W.v.z = -4; W.speed = 4;
for (let i = 0; i < 60; i++) assert.equal(walkPose(B, W, T, 1 / 60, i / 60).length, 0, 'blocked movement cannot stamp');
const carry = B.pack().slice(), out = new Float32Array(PN);
B.P.boardF.set(0, 0, -1); B.P.boardU.set(0, 1, 0); B.P.board.set(0, 0, 0);
for (let i = 0; i <= 20; i++) {
  blend(B.pack(), carry, i / 20, out, true);
  const f = at(out, 'boardF', new Vector3()), u = at(out, 'boardU', new Vector3());
  assert.ok(Math.abs(f.dot(u)) + Math.abs(f.length() - 1) + Math.abs(u.length() - 1) < 1e-5);
}
// A reversal turns the head first. Stops settle, and a new entry forgets
// the previous boot anchors even if the rider was in the middle of a run.
const flat = { ...T, surface: () => ({ powder: 0 }), treesNear() {} };
W.enter(flat, 0, 0, 0);
for (let i = 0; i < 210; i++) {
  const dt = 1 / 60, direction = i < 60 ? 0 : Math.PI;
  W.step({ lx: 0, ly: i < 135 ? 1 : 0, lt: 1 }, direction, dt, flat);
  const last = B.P.chestF.clone();
  walkPose(B, W, flat, dt, i * dt);
  if (i) assert.ok(last.angleTo(B.P.chestF) < .23, 'torso snapped during a turn');
  assert.ok(B.pack().every(Number.isFinite));
}
assert.ok(W.gait < .001 && Math.abs(B.P.anL.y - B.P.anR.y) < .001);
W.enter(flat, 200, 800, 0);
assert.equal(W.motion, null);
assert.equal(walkPose(B, W, flat, 1 / 60, 0).length, 0);
assert.ok(B.P.anR.distanceTo(W.p) < .2);
W.air = true;
for (let i = 0; i < 30; i++) {
  W.p.z -= .06;
  assert.equal(walkPose(B, W, T, 1 / 60, i / 60).length, 0);
}
console.log('ok   step-off, foot plants, reachable limbs, arm timing and stride clearance at 30, 60 and 120 Hz');
