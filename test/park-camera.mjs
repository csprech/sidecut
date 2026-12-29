// Simulate the starts against the rendered meshes. Physics excludes scenery
// such as scaffold handrails, work lights, parked cars and bridge piers.
import assert from 'node:assert/strict';
import { Box3, PerspectiveCamera, Ray, Vector3 } from 'three';
import { FollowCam, VIEWS } from '../src/camera.js';
import { PARKS, parkSpec } from '../src/parks.js';
import { Terrain } from '../src/terrain.js';
import { Rider, rollIn, ASSIST } from '../src/physics.js';
import { Geo, buildProps, shapedGeometry } from '../src/render/objects.js';
import { Site } from '../src/render/site.js';
import { dressPark } from '../src/render/parks.js';
import { I0 } from './lib.mjs';

// Nearby triangles tend to be built together. Skip whole batches outside
// the sightline before testing individual triangles on both faces.
function scene(T, spec) {
  const site = new Site(T), props = new Geo(), batches = [];
  dressPark(site, spec);
  const heaps = buildProps(props, T.features, T).concat(site.heaps);
  const snow = shapedGeometry(T.features, T, heaps);
  for (const g of [snow, props.build(), ...Array.from(site.cells.values(), cell => cell.build())]) {
    const positions = g.getAttribute('position'), indices = g.index.array;
    const points = Array.from({ length: positions.count }, (_, i) => new Vector3().fromBufferAttribute(positions, i));
    for (let i = 0; i < indices.length; i += 384) {
      const vertices = Array.from(indices.subarray(i, i + 384), j => points[j]);
      batches.push({ vertices, box: new Box3().setFromPoints(vertices) });
    }
  }
  return batches;
}

function checkLine(T, sp, batches) {
  const R = new Rider(T), input = I0(), cams = [];
  R.assist = ASSIST.standard;
  R.reset(sp.x, sp.z, sp.h);
  rollIn(R);
  for (const [view, preset] of VIEWS.entries()) {
    if (preset.name === 'Helmet') continue;
    for (const sideK of [-1, 1]) for (const dist of [.8, 1, 1.7]) {
      const C = new FollowCam(new PerspectiveCamera(60, 16 / 9, .1, 3000));
      C.view = view;
      Object.assign(C.set, { shake: 0, dist, height: dist === 1 ? 0 : -.3 });
      cams.push({ C, sideK, label: [sp.name, preset.name, dist, sideK].join(' ') });
    }
  }
  const ray = new Ray(), hit = new Vector3(), board = new Vector3(), bounds = new Box3();
  for (let i = 0; i < 90; i++) {
    R.step(input, 1 / 30);
    assert.notEqual(R.mode, 'bail', sp.name);
    board.copy(R.p).y += .12;
    for (const { C, sideK, label } of cams) {
      for (const event of R.events) C.event(event, R);
      C.update({ c: R.c, v: R.v, camF: R.camF, speed: R.speed, mode: R.mode, sideK }, T, 1 / 30);
      const eye = C.cam.position;
      for (const aim of [R.c, board]) {
        ray.origin.copy(eye);
        ray.direction.subVectors(aim, eye).normalize();
        bounds.makeEmpty().expandByPoint(eye).expandByPoint(aim);
        const far = eye.distanceToSquared(aim);
        for (const { vertices: v, box } of batches) {
          if (!box.intersectsBox(bounds) || !ray.intersectsBox(box)) continue;
          for (let j = 0; j < v.length; j += 3) {
            if (ray.intersectTriangle(v[j], v[j + 1], v[j + 2], false, hit) && eye.distanceToSquared(hit) < far)
              assert.fail(label + ' blocked on frame ' + i + ' at ' + hit.toArray());
          }
        }
      }
    }
    R.events.length = 0;
  }
  return cams.length;
}

let runs = 0;
for (const park of PARKS) {
  const T = new Terrain(), spec = parkSpec(park, true); // includes the extra night fixtures
  T.build(spec);
  const batches = scene(T, spec);
  for (const sp of spec.spots) runs += checkLine(T, sp, batches);
}
console.log(runs + ' clear drop-in camera runs');
