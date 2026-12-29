// Exercise the actual approach, slide, jump and collision physics across all Famous Spots.
import assert from 'node:assert/strict';
import { Terrain } from '../src/terrain.js';
import { locSpec } from '../src/world.js';
import { PARKS, parkSpec } from '../src/parks.js';
import { solids, parkContact, blockedByStructure } from '../src/solid.js';
import { Site } from '../src/render/site.js';
import { furniture } from '../src/render/street.js';
import { run } from './lib.mjs';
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
  // No rail may be buried by a jump landing or clip into a building or post.
  for (const o of T.features) for (const { pts } of o.rails) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) * 2);
      for (let j = 0; j <= n; j++) {
        const [x, y, z] = a.map((q, k) => q + (b[k] - q) * j / n);
        assert(y - T.height(x, z) > .1, `${p.name} buried ${o.f.t} at ${x}, ${z}`);
        assert(!s.blocks.some(bl => Math.abs(bl.x - x) < bl.w / 2 + 1 && Math.abs(bl.z - z) < bl.d / 2 + 1), `${p.name} blocked rail at ${x}, ${z}`);
        assert(!blockedByStructure(T, x, z, .6), `${p.name} post/structure hit rail at ${x}, ${z}`);
      }
    }
  }
  // Verify opening ride engages the signature spot (either a rail/ledge slide or a gap launch).
  const speed = 3.2 + 9 * Math.sin(p.pitch * Math.PI / 180);
  const ride = (x, z, duration) => {
    const slides = [], landings = [];
    let first = null, mode;
    run(T, x, z, (_, R) => {
      if (R.mode === 'rail') {
        first ||= R.rail;
        if (R.rail === first) slides.push(R.p.z);
      }
      if (mode === 'air' && R.mode === 'ground') landings.push(R.p.z);
      mode = R.mode;
    }, duration, 'standard', speed);
    return { slides, landings, first };
  };
  const sp0 = s.spots[0];
  const opening = ride(sp0.x, sp0.z, 16);
  const slideLen = opening.slides.length > 1 ? opening.slides[0] - opening.slides.at(-1) : 0;
  assert(slideLen > 3 || opening.landings.length >= 1, `${p.name} opening line missed spot (slide=${slideLen.toFixed(1)}, landings=${opening.landings.length})`);

  // Solid building collisions and clear start lines
  const b = s.blocks[0];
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

  // Every listed spot drop-in must be unobstructed.
  assert(s.spots.length >= 4, p.name + ' missing start lines');
  for (const sp of s.spots) {
    assert(!blockedByStructure(T, sp.x, sp.z, 1.0), `${p.name} blocked drop-in ${sp.name}`);
  }
  console.log(p.name, 'passed');
}
