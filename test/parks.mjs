// Exercise the actual approach, slide and landing physics, not just the course data.
import assert from 'node:assert/strict';
import { Terrain } from '../src/terrain.js';
import { locSpec } from '../src/world.js';
import { PARKS, parkSpec } from '../src/parks.js';
import { solids, parkContact } from '../src/solid.js';
import { Site } from '../src/render/site.js';
import { furniture } from '../src/render/street.js';
import { run } from './lib.mjs';
import { Geo } from '../src/render/build.js';
import { buildProps } from '../src/render/parkBuild.js';
import { Vector3 } from 'three';

{
  const g = new Geo(), pts = Array.from({length:65}, (_,i) =>
    new Vector3(17*Math.sin(i*Math.PI/32), 17*Math.cos(i*Math.PI/32), 0));
  g.tube(pts, .82, [1,1,1], [.3,.7], 8);
  assert.equal(g.count, 65*9, 'a closed ring has no end caps');
  for (let i=9; i<g.count; i++) {
    const n = new Vector3().fromArray(g.n,i*3), prev = new Vector3().fromArray(g.n,(i-9)*3);
    assert(n.dot(prev) > .99, 'ring section flips at ' + i);
  }
}

for (const p of PARKS) {
  const s = parkSpec(p), T = new Terrain();
  for (const night of [false, true]) {
    const peer = locSpec(parkSpec(p, night).base.loc);
    assert.equal(peer.env.night, night);
    assert.deepEqual(peer.features, s.features);
    assert.deepEqual(peer.blocks, s.blocks);
    assert.deepEqual(peer.houses, s.houses);
    assert.equal(peer.id, s.id);
  }
  if (p.id === 'tokyo') assert(s.env.night && s.env.snow > 0);
  T.build(s);
  const feature = T.features.find(o => o.rails.length && !o.p.bench && !o.p.coping);
  const appearance = id => {
    const g = new Geo();
    buildProps(g, [Object.assign(Object.create(feature), { id })], T);
    assert(g.count > 0);
    return g.c;
  };
  assert.deepEqual(appearance(1), appearance(2026), p.name + ' paint depends on load order');
  // A landing can swallow the middle of a slide even if both ends are clear.
  for (const o of T.features) for (const { pts } of o.rails) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i-1], b = pts[i], n = Math.ceil(Math.hypot(b[0]-a[0], b[2]-a[2]) * 2);
      for (let j = 0; j <= n; j++) {
        const [x,y,z] = a.map((q,k) => q + (b[k]-q)*j/n);
        assert(y - T.height(x,z) > .1, `${p.name} buried ${o.f.t} at ${x}, ${z}`);
      }
    }
  }
  const speed = 2.6 + 9 * Math.sin(p.pitch * Math.PI / 180);
  const ride = (x, z, duration) => {
    const slides = [], landings = [];
    let first = null;
    let mode;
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
  const { slides } = ride(p.id === 'prism' ? 28 : 0, s.spawn.z, 25);
  const length = slides[0] - slides.at(-1);
  assert(length > (p.street ? 18 : p.id === 'orbit' ? 230 : 170), p.name + ' opening slide');
  if (p.street) {
    for (const [name,x,min] of [['bench',p.street-4,2], ['stairs',4-p.street,4], ['coping',4-p.street-1.96,4]]) {
      const { first, slides } = ride(x, s.spawn.z, 7);
      assert(first?.owner.p[name], p.name + ' missed the ' + name);
      assert(slides[0] - slides.at(-1) > min, p.name + ' short slide on ' + name);
    }
    const b = s.blocks[0];
    assert(solids(T, b.x, b.z, 1).some(q => q.k === 'house'));
    const crossing = { x: p.street + 12, z: s.crossings[0] + 7 };
    assert.deepEqual(T.clearSpot(crossing.x, crossing.z, .8), crossing, p.name + ' blocked crossing');
    const outside = T.clearSpot(b.x, b.z, .8);
    assert(Math.abs(outside.x - b.x) >= b.w / 2 + .8 || Math.abs(outside.z - b.z) >= b.d / 2 + .8);
    const wall = b.x + b.w / 2, point = { x: wall - .1, y: T.ground(wall, b.z), z: b.z }, velocity = { x: -3, z: 2 };
    assert.equal(parkContact(T, point, .4, velocity), 3);
    assert(point.x >= wall + .39 && velocity.x === 0 && velocity.z === 2);
    // The two metal edges of the stair ledge should end at the grind surface.
    const coping = T.features.find(o => o.p.coping);
    const site = new Site({ features: [coping], ground: T.ground.bind(T) });
    const ends = [];
    site.geo(coping.x, coping.z).tube = pts => ends.push(pts.at(-1).y);
    furniture(site);
    assert.equal(ends.length, 2);
    for (const y of ends) assert(Math.abs(y + .02 - coping.rails[0].pts.at(-1)[1]) < .001, p.name + ' floating coping');
    for (const f of T.features) for (const r of f.rails) for (const [x,,z] of r.pts) {
      assert(!s.blocks.some(b => Math.abs(b.x - x) < b.w / 2 + 1 && Math.abs(b.z - z) < b.d / 2 + 1), p.name + ' blocked rail');
    }
  } else {
    for (const { x, z } of s.spire || []) for (const radius of [.8, 1.6]) {
      const at = T.clearSpot(x, z, radius);
      assert(s.posts.every(([a, b,, r]) => Math.hypot(at.x - a, at.z - b) >= r + radius),
        `Spawn inside a crystal near ${x}, ${z} (radius ${radius})`);
    }
    const { landings } = ride(p.id === 'orbit' ? -25 : 0, s.spawn.z, 38);
    assert(landings.length >= 3, p.name + ' big air line');
  }
  console.log(p.name, 'passed');
}
