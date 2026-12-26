import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PowderBed } from '../src/powder.js';
import { TOW } from '../src/powderData.js';
import { Rider } from '../src/physics.js';
import { Haptics } from '../src/haptics.js';
import { I0, slope, real } from './lib.mjs';
import { locSpec } from '../src/world.js';

test('GPU sweep is complete, finite and in interpolation order', () => {
  assert.equal(TOW.length, 24);
  let i = 0;
  for (const v of [6, 15]) for (const h of [.15, .35]) for (const rho of [90, 170]) for (const trim of [-1, 0, 1]) {
    const r = TOW[i++];
    assert.deepEqual(r.slice(0, 4), [v, h, rho, trim]);
    assert.ok(r.length === 8 && r.every(Number.isFinite));
    assert.ok(r[4] > 0 && r[5] > 0 && r[6] >= 0 && r[6] <= h && r[7] >= 0);
  }
});

test('a cut has raised edges, stays fresh under its own board, and fills in with snowfall', () => {
  const bed = new PowderBed();
  bed.stamp(-1.6, 0, 0, -1, .15, .12, .06, .5);
  assert.equal(bed.height(-1.6, 0), 0);
  bed.restart();
  assert.ok(Math.abs(bed.height(-1.6, 0) - .12) < .001);
  assert.ok(bed.height(-1.35, 0) < bed.height(-1.85, 0));
  assert.ok(bed.height(-1.85, 0) < 0);
  bed.fade(.5);
  assert.ok(Math.abs(bed.height(-1.6, 0) - .06) < .001);
  for (let i = 0; i < 4000; i++) bed.stamp(i * 2, 0, 0, -1, .15, .12, .06, 0);
  assert.equal(bed.tiles.size, 2048);
});

const T = slope(12);
T.surf.fill(0);
for (let i = 1; i < T.surf.length; i += 4) T.surf[i] = 250;
T.depthAt = () => .55;
function pass(bed, ly = 0, x = 0, sw = 1, terrain = T, z = 700) {
  const r = new Rider(terrain);
  r.powderBed = bed;
  r.reset(x, z, sw > 0 ? 0 : Math.PI);
  r.v.copy(r.f).multiplyScalar(12 * sw);
  const I = { ...I0(), ly };
  let pack = 0, bank = 0, sink = 0, flow = 0, n = 0;
  for (let i = 0; i < 240; i++) {
    r.sub(I);
    if (r.powder) {
      pack += r.powder.pack; bank += r.powder.bank; sink += r.sink; flow += r.powder.flow; n++;
    }
  }
  return { pack: pack / n, bank: bank / n, sink: sink / n, flow: flow / n, speed: r.speed, n, r };
}

test('nose pressure digs and slows, tail pressure floats, including switch', () => {
  for (const sw of [1, -1]) {
    const [tail, flat, nose] = [-.53, 0, .53].map(y => pass(new PowderBed(), y, 0, sw));
    assert.ok(tail.speed > flat.speed && nose.speed < flat.speed);
    assert.ok(tail.sink < flat.sink && nose.sink > flat.sink);
    assert.ok(flat.pack === 0 && flat.n === 240);
  }
});

test('a second lap glides through the channel, slows at the rim and throws less snow', () => {
  const bed = new PowderBed(), fresh = pass(bed), used = pass(bed), rim = pass(bed, 0, .25);
  assert.ok(fresh.pack === 0 && used.pack > .4);
  assert.ok(used.flow < fresh.flow && used.speed > fresh.speed && used.sink < fresh.sink);
  assert.ok(rim.bank > .15 && rim.speed < fresh.speed);
  const h = new Haptics({ kind: 'pad', opt: { rumble: 1 } });
  let motors;
  h.mix = (...v) => { motors = v; };
  h.update(used.r, .04, T);
  assert.ok(motors[0] > 0 && motors[1] > 0);
  console.log('fresh / tracked / bank [speed, sink, flow]', [fresh, used, rim].map(q => [q.speed, q.sink, q.flow].map(x => +x.toFixed(3))));
});

test('small stick movements trim the board without starting a butter', () => {
  const a = pass(new PowderBed(), -.3), b = pass(new PowderBed(), .3);
  assert.equal(a.r.press, 0);
  assert.equal(b.r.press, 0);
  assert.ok(a.sink < b.sink && a.speed > b.speed);
});

test('a fast pass cuts a continuous line across tile boundaries', () => {
  const bed = new PowderBed(), r = new Rider(T);
  r.reset(0, 700, 0);
  r.v.set(0, 0, -46);
  r.sf.powder = .98;
  r.snow = { wet: 0 };
  for (let i = 0; i < 80; i++) {
    r.p.z = 700 - i * 46 / 240;
    bed.contact(r, 46, .42, 1 / 240);
  }
  bed.restart();
  for (let i = 1; i < 145; i++) assert.ok(bed.height(0, 700 - i / 10) > .03);
});

test('groomers, ice, rocks, water, park features and moving plates leave no powder trail', () => {
  const r = new Rider(T), bed = new PowderBed();
  r.reset(0, 700, 0);
  r.v.copy(r.f).multiplyScalar(10);
  r.snow = { wet: 0 };
  for (const hard of [{ groom: 1 }, { ice: .8 }, { rock: true }, { wall: true }, { water: .5 }, { powder: 0 }]) {
    r.sf = { powder: .95, ...hard };
    assert.equal(bed.contact(r, 10, .42, 1 / 240), null);
  }
  r.sf = { powder: 1 };
  r.slides = { feel: { plate: 0 } };
  assert.equal(bed.contact(r, 10, .42, 1 / 240), null);
  r.slides = null;
  r.ter = { depthAt: () => 1, hit: { d: { rail: true } } };
  assert.equal(bed.contact(r, 10, .42, 1 / 240), null);
  assert.equal(bed.tiles.size, 0);
});

test('shallow snow leaves the unmodified ride unchanged', () => {
  T.depthAt = () => .04;
  const a = pass(null), b = pass(new PowderBed());
  assert.equal(a.speed, b.speed);
  assert.equal(b.n, 0);
});

test('real Niseko terrain accepts a repeat line', () => {
  const hill = real('niseko', locSpec('niseko')), bed = new PowderBed();
  const ride = () => pass(bed, 0, hill.pathX[1724] + 22, 1, hill);
  const a = ride(), b = ride();
  assert.ok(a.n > 120 && b.pack > .2);
  assert.ok(Number.isFinite(b.speed));
});
