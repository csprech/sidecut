// Regression checks for all offline NVIDIA Warp / Newton calibrated tables and runtime hooks:
// CARVE, PLUNGE, TRACK, SLED (MPM), WIND_* (FEM potential flow), SLAB_* (MPM + wp.Tape), BOARD_FEM (3D FEM).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TOW, CARVE, PLUNGE, TRACK, SLED } from '../src/powderData.js';
import { PowderBed, interpolateCarve, interpolateTrack } from '../src/powder.js';
import { interpolatePlunge, plungePitch, windExposure } from '../src/cliff.js';
import { interpolateSled } from '../src/sled.js';
import { WIND_RIDGE, WIND_NOTCH, WIND_EXPOSURE, WIND_FIT } from '../src/windData.js';
import { SLAB_MPM, SLAB_FIT } from '../src/slabData.js';
import { BOARD_FEM } from '../src/boardData.js';
import { Rider } from '../src/physics.js';
import { I0, slope } from './lib.mjs';

test('expanded MPM tables (CARVE, PLUNGE, TRACK, SLED) are complete, finite and physically ordered', () => {
  assert.equal(TOW.length, 24);
  assert.equal(CARVE.length, 24);
  assert.equal(PLUNGE.length, 32);
  assert.equal(TRACK.length, 12);
  assert.equal(SLED.length, 8);

  for (const r of CARVE) {
    assert.ok(r.length === 10 && r.every(Number.isFinite));
    assert.ok(r[4] > 0 && r[5] > 0 && r[6] > 0 && r[7] >= 0 && r[8] >= 0 && r[9] >= -1 && r[9] <= 1);
  }
  const c0 = interpolateCarve({}, 30, 0, .25, .5);
  const c60 = interpolateCarve({}, 30, 60, .25, .5);
  assert.ok(c60.drag > c0.drag * 2 && c60.side > c0.side * 2, 'slashing at 60° yaw increases drag and side force');

  for (const r of PLUNGE) {
    assert.ok(r.length === 10 && r.every(Number.isFinite));
    assert.ok(r[5] > 0 && r[6] >= 0 && r[8] > 0 && r[8] <= r[2] + 1e-4 && r[9] > 0 && r[9] <= 1);
  }
  const pBack = interpolatePlunge(8, 10, .6, .3, -8);
  const pNose = interpolatePlunge(8, 10, .6, .3, 8);
  assert.ok(pBack.torque > 0 && pNose.torque < 0, 'tail-weighted vs nose-down plunge flips pitching torque');
  assert.ok(pNose.hole > pBack.hole, 'nose-down landing plunges deeper than tail-weighted');
  const U = { deep: .6, loose: .85 };
  assert.ok(plungePitch(8, 10, U, 8) > 0 && plungePitch(8, 10, U, -8) < 0);

  for (const r of TRACK) {
    assert.ok(r.length === 7 && r.every(Number.isFinite));
    assert.ok(r[3] > 0 && r[4] > 0 && r[6] > 0);
  }
  const tFollow = interpolateTrack({}, 0, 0, .5);
  const tCross = interpolateTrack({}, 30, 0, .5);
  assert.ok(tFollow.dragRatio < tCross.dragRatio, 'following a furrow drags less than crossing it at 30°');

  for (const r of SLED) {
    assert.ok(r.length === 8 && r.every(Number.isFinite));
    assert.ok(r[3] > 0 && r[4] > 0 && r[5] > 0 && r[6] > 0 && r[7] > 0);
  }
  const sLow = interpolateSled(.25, .4, .05), sHi = interpolateSled(.25, .4, .35);
  const sShallow = interpolateSled(.15, .4, .2), sDeep = interpolateSled(.35, .4, .2);
  assert.ok(sHi.shear > sLow.shear * 1.5, 'lugged track shear grows with slip');
  assert.ok(sDeep.skiRut > sShallow.skiRut * 1.4, 'deeper powder cuts a deeper ski rut');
});

test('oblique powder track crossing triggers crossDeg and bounded lateral rim deflection', () => {
  const T = slope(12);
  T.surf.fill(0);
  for (let i = 1; i < T.surf.length; i += 4) T.surf[i] = 250;
  T.depthAt = () => .55;

  const bed = new PowderBed();
  // Lay down a straight furrow along z at x = 0
  for (let z = 710; z >= 680; z -= .08) bed.stamp(0, z, 0, -1, .16, .14, .07, 0);
  bed.restart();

  const r = new Rider(T);
  r.powderBed = bed;
  r.reset(-1.5, 700, 0.55); // cross track obliquely (~31°)
  r.v.copy(r.f).multiplyScalar(11);
  let maxCross = 0, maxDeflect = 0;
  for (let i = 0; i < 120; i++) {
    r.sub(I0());
    if (r.powder) {
      maxCross = Math.max(maxCross, r.powder.crossDeg || 0);
      maxDeflect = Math.max(maxDeflect, Math.abs(r.powder.rimDeflect || 0));
    }
  }
  assert.ok(maxCross > 15, `expected oblique crossing angle > 15°, got ${maxCross.toFixed(1)}°`);
  assert.ok(maxDeflect > .02 && maxDeflect <= .45, `expected bounded rim deflection, got ${maxDeflect.toFixed(3)}`);
});

test('Warp FEM wind curves and fits are monotonic and physically bounded', () => {
  assert.equal(WIND_RIDGE.length, 5);
  for (let i = 1; i < WIND_RIDGE.length; i++) {
    assert.ok(WIND_RIDGE[i][1] > WIND_RIDGE[i - 1][1], 'ridge crest speedup increases with H/L');
  }
  assert.ok(WIND_NOTCH.at(-1)[1] > 1.15 && WIND_NOTCH.at(-1)[2] > .1, '3D notch accelerates and deflects wind');
  const flat = WIND_EXPOSURE.find(r => r[0] === 'flat');
  const ridge = WIND_EXPOSURE.find(r => r[0] === 'ridge');
  const gully = WIND_EXPOSURE.find(r => r[0] === 'gully');
  assert.ok(gully[2] < flat[2] && flat[2] < ridge[2], 'gully < flat < ridge exposure');
  assert.ok(WIND_FIT.ridgeSlope > .7 && WIND_FIT.ridgeSlope < 1.3);
  const flatT = { ground: () => 1500 };
  assert.equal(windExposure(flatT, 0, 0), 1);
});

test('Warp MPM + wp.Tape slab calibration is complete, finite and physically ordered', () => {
  assert.equal(SLAB_MPM.length, 8);
  for (const r of SLAB_MPM) {
    assert.ok(r.length === 7 && r.every(Number.isFinite));
    assert.ok(r[3] > 0 && r[4] > 0 && r[5] > 0 && r[6] > 1);
  }
  // Steeper slope (40° vs 34°) yields faster peak velocity for matching thickness & density
  assert.ok(SLAB_MPM[4][3] > SLAB_MPM[0][3] && SLAB_MPM[6][3] > SLAB_MPM[2][3]);
  assert.ok(SLAB_FIT.mu0 > SLAB_FIT.muRun && SLAB_FIT.decayDist > .5 && SLAB_FIT.xi >= 1500);
});

test('Warp FEM 3D board elasticity modes and flex stiffness scale monotonically', () => {
  assert.equal(BOARD_FEM.eiMid.length, 3);
  assert.equal(BOARD_FEM.plateHz.length, 10);
  for (let i = 1; i < 3; i++) {
    assert.ok(BOARD_FEM.eiMid[i] > BOARD_FEM.eiMid[i - 1], 'EI_mid increases with flex');
    assert.ok(BOARD_FEM.eiTip[i] > BOARD_FEM.eiTip[i - 1], 'EI_tip increases with flex');
    assert.ok(BOARD_FEM.gj[i] > BOARD_FEM.gj[i - 1], 'GJ torsion increases with flex');
    assert.ok(BOARD_FEM.f0[i] > BOARD_FEM.f0[i - 1], 'f0 increases with flex');
  }
  for (let i = 1; i < BOARD_FEM.plateHz.length; i++) {
    assert.ok(BOARD_FEM.plateHz[i] > BOARD_FEM.plateHz[i - 1], 'plate modal frequencies strictly ascend');
  }
  // Runtime check: a stiffer board deflects less than a soft board under identical press
  const T = slope(10);
  const pressPeak = flex => {
    const r = new Rider(T);
    r.setup.flex = flex;
    r.reset(0, 500, 0);
    r.v.copy(r.f).multiplyScalar(10);
    let peak = 0;
    for (let i = 0; i < 120; i++) {
      r.sub({ ...I0(), ly: .8 });
      peak = Math.max(peak, Math.abs(r.bn), Math.abs(r.bt));
    }
    return peak;
  };
  assert.ok(pressPeak(0) > pressPeak(1) * 1.3, 'soft board bends further than stiff board');
});
