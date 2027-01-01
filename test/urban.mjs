// Round-trip a builder line, then ride the decoded copy with normal controls.
import assert from 'node:assert/strict';
import { TEMPLATES } from '../src/world.js';
import { Terrain } from '../src/terrain.js';
import { DISTRICTS, district } from '../src/urban.js';
import { clean, decode, encode } from '../src/store.js';
import { CATALOG, compile, defaults } from '../src/features.js';
import { blockedByStructure, obscured } from '../src/solid.js';
import { Geo } from '../src/render/build.js';
import { buildProps } from '../src/render/parkBuild.js';
import { run } from './lib.mjs';

const template = TEMPLATES.find(t => t.name === 'Urban sandbox');
const source = template.spec(), T = new Terrain();
const s = await decode(await encode(source));
assert(s.custom && !s.park && s.street);
assert.deepEqual(s.base, source.base);
T.build(s);
assert(!s.blocks && !s.posts, 'generated buildings leaked into the saved build');
const b = T.district.blocks[0], y = T.ground(b.x, b.z) + 1;
assert(blockedByStructure(T, b.x, b.z, 1));
assert(obscured(T, { x: 0, z: b.z, y }, { x: -40, z: b.z, y }));
assert(!blockedByStructure(T, 0, s.spawn.z, 1));
for (const [x, expected] of [[0, ['guardrail', 'barrier']], [-5, ['stairs', 'container']], [5, ['bench', 'ledge']]]) {
  const slides = new Set();
  const { R } = run(T, x, s.spawn.z, (_, rider) => {
    if (rider.mode === 'rail') slides.add(rider.rail.owner.f.t);
  }, 12, 'standard', 2.6 + 9 * Math.sin(s.base.steep * Math.PI / 180));
  assert.deepEqual([...slides], expected);
  assert.equal(R.mode, 'ground');
}

const pieces = Object.keys(CATALOG).filter(t => CATALOG[t].cat === 'Street');
source.features = pieces.map((t, i) => ({ t, x: 2, z: 810 - i * 60, r: .25, p: { ...defaults(t), ramp: 0 } }));
source.env.hour = 21;
const posts = d => d.posts.map(([x, z, , radius]) => [x, z, radius]);
const footprints = base => district(base).blocks.map(({x, z, w, d}) => [x, z, w, d]);
for (const [id] of DISTRICTS) {
  source.base.urban = id;
  const copy = await decode(await encode(source));
  assert.deepEqual(copy.features, source.features);
  assert.equal(copy.env.hour, 21);
  assert.deepEqual(district(copy.base), district(source.base));
  assert.equal(district(copy.base).park, id);
  assert.deepEqual(footprints(copy.base), footprints(s.base));
  assert.deepEqual(posts(district(copy.base)), posts(T.district));
}
for (const f of source.features) {
  const o = compile(f, T), g = new Geo();
  buildProps(g, [o], T);
  assert(g.count > 0 && g.p.every(Number.isFinite), f.t + ' placement geometry');
  assert(o.rails[0].len > 1 && !o.off?.(0, -2));
  if (f.t === 'stairs') assert(o.off(1, 2) > 0 && !o.off(-1, 2));
  if (f.t === 'bench') assert.equal(o.rails[0].pts[0][1], o.rails[0].pts.at(-1)[1]);
}
const empty = clean({ ...source, features: [] });
T.build(empty);
assert(T.district.blocks.length && !T.features.length);
const invalid = clean({ ...source, base: { ...source.base, urban: 'unknown' }, blocks: [{}], posts: [[]] });
assert(!invalid.base.urban && !invalid.street && !invalid.blocks && !invalid.posts);
T.build(TEMPLATES[0].spec());
assert(!T.district && !blockedByStructure(T, b.x, b.z, 1));
// The street is groomed from wall to wall, also in builds saved before it was, and stays wild where somebody chose no grooming.
{
  const snow = spec => { T.build(spec); const o = {}; T.surface(3, 800, o); return [o.groom, o.powder, T.ground(3, 800), T.ground(-9, 985)]; };
  const fresh = clean(template.spec()), old = clean({ ...template.spec(), v: 1, groom: { width: 0, smooth: 40, x0: 0 } }), none = clean({ ...fresh, groom: { ...fresh.groom, width: 0 } });
  assert.equal(old.groom.width, fresh.groom.width); assert.equal(none.groom.width, 0); assert.equal(clean(none).groom.width, 0);
  const a = snow(fresh), b = snow(none);
  assert(a[0] === 1 && a[1] === 0 && b[0] === 0 && b[1] > .1, 'street snow');
  assert(Math.abs(a[2] - b[2]) < .001 && Math.abs(a[3] - b[3]) < .001, 'grooming moved the street under a saved line');
}
console.log('Urban sandbox, street pieces and all three starter lines passed');
