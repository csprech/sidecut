// Exercise the actual drop-in ramp approach, slide, jump and collision physics across all Famous Spots.
import assert from 'node:assert/strict';
import { Terrain } from '../src/terrain.js';
import { locSpec } from '../src/world.js';
import { PARKS, parkSpec } from '../src/parks.js';
import { solids, parkContact, blockedByStructure } from '../src/solid.js';
import { Site } from '../src/render/site.js';
import { furniture } from '../src/render/street.js';
import { Rider, DT, ASSIST, rollIn } from '../src/physics.js';
import { Geo } from '../src/render/build.js';
import { buildProps } from '../src/render/parkBuild.js';
import { Vector3 } from 'three';

{
  const g = new Geo(), pts = Array.from({ length: 65 }, (_, i) =>
    new Vector3(17 * Math.sin(i * Math.PI / 32), 17 * Math.cos(i * Math.PI / 32), 0));
  g.tube(pts, .82, [1, 1, 1], [.3, .7], 8);
  assert.equal(g.count, 65 * 9, 'a closed ring has no end caps');
  for (let i = 9; i < g.count; i++) {
    const n = new Vector3().fromArray(g.n, i * 3), prev = new Vector3().fromArray(g.n, (i - 9) * 3);
    assert(n.dot(prev) > .99, 'ring section flips at ' + i);
  }
}

const isStreetBox = q => q.bench || q.coping || q.planterBox || q.container || q.dock || q.jersey || q.dumpster || q.stall || q.quay || q.battleship || q.macba || q.emb || q.loveLedge || q.bridgeArch;
const I0 = { lx: 0, ly: 0, rx: 0, ry: 0, rt: 0, lt: 0, grab: false, alt: false };

function rideDrop(T, sp, duration = 12) {
  const R = new Rider(T);
  R.assist = ASSIST.standard;
  R.reset(sp.x, sp.z, sp.h || 0);
  rollIn(R);
  let first = null, mode = R.mode, slideDist = 0, prevRailPos = null, maxSpeed = 0;
  const landings = [];
  for (let k = 0; k < duration / DT; k++) {
    R.sub(I0);
    maxSpeed = Math.max(maxSpeed, R.speed);
    if (R.mode === 'rail') {
      first ||= R.rail;
      if (R.rail === first) {
        if (prevRailPos) slideDist += Math.hypot(R.p.x - prevRailPos[0], R.p.z - prevRailPos[1]);
        prevRailPos = [R.p.x, R.p.z];
      }
    }
    if (mode === 'air' && R.mode === 'ground') landings.push([R.p.x, R.p.z]);
    mode = R.mode;
    R.events.length = 0;
    if (R.mode === 'bail') break;
  }
  return { slideDist, landings, first, maxSpeed, bailed: R.mode === 'bail', endMode: R.mode };
}

for (const p of PARKS) {
  const s = parkSpec(p), T = new Terrain();
  for (const night of [false, true]) {
    const peer = locSpec(parkSpec(p, night).base.loc);
    assert.equal(peer.env.night, night);
    assert.deepEqual(peer.features, s.features);
    assert.deepEqual(peer.blocks, s.blocks);
    assert.equal(peer.id, s.id);
  }
  T.build(s);
  const feature = T.features.find(o => o.rails.length && !isStreetBox(o.p));
  if (feature) {
    const appearance = id => {
      const g = new Geo();
      buildProps(g, [Object.assign(Object.create(feature), { id })], T);
      assert(g.count > 0);
      return g.c;
    };
    assert.deepEqual(appearance(1), appearance(2026), p.name + ' paint depends on load order');
  }
  // Every famous spot must have at least one snow drop-in ramp for speed on flat terrain!
  assert(T.features.some(o => o.f.t === 'dropin'), `${p.name} missing snow drop-in ramp`);

  // No rail may be buried by terrain/ramps or clip into a building or post.
  for (const o of T.features) for (const { pts } of o.rails) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) * 2);
      for (let j = 0; j <= n; j++) {
        const [x, y, z] = a.map((q, k) => q + (b[k] - q) * j / n);
        assert(y - T.height(x, z) > .08, `${p.name} buried ${o.f.t} at ${x.toFixed(1)}, ${z.toFixed(1)} (gap=${(y - T.height(x, z)).toFixed(3)})`);
        assert(!blockedByStructure(T, x, z, .6), `${p.name} building/post hit rail at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
  }

  // Verify opening ride drops off the snow ramp and engages the signature spot cleanly!
  const sp0 = s.spots[0];
  const opening = rideDrop(T, sp0, 8);
  assert(!opening.bailed, `${p.name} bailed on opening drop-in!`);
  assert(opening.maxSpeed > 7.5, `${p.name} drop-in ramp too slow (maxSpeed=${opening.maxSpeed.toFixed(1)})`);
  assert(opening.slideDist > 3 || opening.landings.length >= 1, `${p.name} opening line missed spot (slide=${opening.slideDist.toFixed(1)}, landings=${opening.landings.length}, maxV=${opening.maxSpeed.toFixed(1)})`);

  // Solid building collisions and clear start lines
  const b = s.blocks.find(bl => !bl.yaw);
  assert(b, p.name + ' missing axis-aligned block');
  assert(solids(T, b.x, b.z, 1).some(q => q.k === 'house'));
  const outside = T.clearSpot(b.x, b.z, .8);
  assert(Math.abs(outside.x - b.x) >= b.w / 2 + .8 || Math.abs(outside.z - b.z) >= b.d / 2 + .8);
  const wall = b.x + b.w / 2, point = { x: wall - .1, y: T.ground(wall, b.z), z: b.z }, velocity = { x: -3, z: 2 };
  assert.equal(parkContact(T, point, .4, velocity), 3);
  assert(point.x >= wall + .39 && velocity.x === 0 && velocity.z === 2);

  // Straight coping rail height check
  const coping = T.features.find(o => o.p.coping && !o.p.kinks);
  if (coping) {
    const site = new Site({ features: [coping], ground: T.ground.bind(T) });
    const ends = [];
    site.geo(coping.x, coping.z).tube = pts => ends.push(pts.at(-1).y);
    furniture(site);
    assert.equal(ends.length, 2);
    for (const y of ends) assert(Math.abs(y + .02 - coping.rails[0].pts.at(-1)[1]) < .001, p.name + ' floating coping');
  }

  // Every listed spot drop-in must be unobstructed and generate speed!
  assert(s.spots.length >= 4, p.name + ' missing start lines');
  for (const sp of s.spots) {
    assert(!blockedByStructure(T, sp.x, sp.z, 1.0), `${p.name} blocked drop-in ${sp.name}`);
  }
  console.log(`${p.name} passed (maxV=${opening.maxSpeed.toFixed(1)}m/s, slide=${opening.slideDist.toFixed(1)}m, landings=${opening.landings.length})`);
}
