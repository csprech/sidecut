// The lamps you see at the street spots and the light that comes from them are written down in two places. Each light has to sit in a glowing lamp, and each work light has to face the snow.
import assert from 'node:assert/strict';
import { PARKS, parkSpec, lampHeads, aimOf } from '../src/parks.js';
import { Terrain } from '../src/terrain.js';
import { Site } from '../src/render/site.js';
import { K } from '../src/render/build.js';
import { dressPark } from '../src/render/parks.js';

let n = 0;
for (const park of PARKS) {
  const spec = parkSpec(park, true), T = new Terrain(); T.build(spec);
  const site = new Site(T), glow = []; dressPark(site, spec);
  for (const g of site.cells.values()) for (let i = 0; i < g.count; i++) if (Math.floor(g.t[i * 4] + .5) === K.neon) glow.push([g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2]]);
  const lit = (x, y, z, what) => { const d = Math.min(...glow.map(q => Math.hypot(q[0] - x, q[1] - y, q[2] - z))); assert(d < .95, `${park.name}: ${what} at ${x.toFixed(1)}, ${z.toFixed(1)} is ${d.toFixed(2)} m from the nearest lamp`); n++; };
  const heads = lampHeads(spec); assert(heads.length > 2, park.name + ' has street lamps');
  for (const q of heads) lit(q.x, T.height(q.x, q.z) + q.h, q.z, 'street lamp');
  assert(spec.lights.length + 8 <= 16, park.name + ': more lights than the shaders take');
  for (const L of spec.lights) {
    const a = aimOf(L); if (!a) continue;
    assert(Math.abs(Math.hypot(...a) - 1) < 1e-6 && a[1] < -.2, 'a work light shines down on the snow');
    lit(L.x, T.ground(L.x, L.z) + L.h, L.z, L.kind);
    // the glass is on the side the light goes to
    const near = glow.filter(q => Math.hypot(q[0] - L.x, q[1] - T.ground(L.x, L.z) - L.h, q[2] - L.z) < .75), m = near.reduce((s, q) => s + (q[0] - L.x) * a[0] + (q[2] - L.z) * a[2], 0) / near.length;
    assert(m > 0, `${park.name}: a ${L.kind} light shines out of its back`);
  }
}
console.log(n + ' lamps shine from where they stand');
