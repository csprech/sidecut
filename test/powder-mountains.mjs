// Check the actual snow distribution, including the drier venues and surveyed faces.
import assert from 'node:assert/strict';
import { I0, real, slope } from './lib.mjs';
import { LOCATIONS, locSpec, runsAt } from '../src/world.js';
import { Rider } from '../src/physics.js';
import { PowderBed } from '../src/powder.js';

function ride(T, id) {
  const R = new Rider(T), input = I0();
  R.setup.contest = !!runsAt(T, T.spec).length;
  const spots = [];
  for (let z = 930; z > -950; z -= 43) for (let x = -440; x < 450; x += 37) {
    const s = T.surface(x, z, R.sf);
    if (T.hit || s.rock || s.water || s.ice >= .65 || s.groom >= .85 || T.depthAt(x, z) < .2) continue;
    spots.push({ x, z, powder: s.powder });
  }
  spots.sort((a, b) => b.powder - a.powder);
  for (const { x, z, powder } of spots.slice(0, 32)) {
    R.powderBed = new PowderBed();
    const pass = () => {
      R.reset(x, z);
      R.v.copy(R.f).multiplyScalar(10);
      let hit = 0, packed = 0;
      for (let i = 0; i < 60 && R.mode === 'ground'; i++) {
        R.sub(input);
        if (!R.powder) continue;
        assert.ok(Number.isFinite(R.sink + R.speed + R.powder.flow), id);
        hit++;
        packed += R.powder.pack;
      }
      return { hit, packed };
    };
    const fresh = pass();
    if (fresh.hit < 48) continue;
    const repeat = pass();
    assert.equal(fresh.packed, 0, id);
    assert.ok(repeat.packed / repeat.hit > .001, id);
    console.log(id, x, z, 'powder', powder.toFixed(2), 'repeat', (repeat.packed / repeat.hit).toFixed(4));
    return true;
  }
  return false;
}

const missed = [];
for (const id of Object.keys(LOCATIONS)) {
  if (!ride(real(id, locSpec(id)), id)) missed.push(id);
}
assert.deepEqual(missed, []);
const custom = slope(14, [], { custom: true, powder: .9, groom: { width: 0, smooth: 1 } });
assert.ok(ride(custom, 'custom'));
console.log('Repeat tracks verified on', Object.keys(LOCATIONS).length, 'mountains and one custom slope');
