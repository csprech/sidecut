import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { Vector3, Matrix3, TextureLoader, Texture, BufferGeometry } from 'three';
import { Rig, BI } from '../src/skeleton.js';
import { PackMotion } from '../src/render/pack.js';
import { Cloth } from '../src/render/cloth.js';
import { wearing } from '../src/render/clothes.js';
import { loadRider, RiderMesh } from '../src/render/riderMesh.js';

const still = [0,0,0], down = new Vector3(0,-1,0);
test('the straps arrest the load and the zipper pulls pivot out from the bag', () => {
  for (const fps of [15,30,60,144]) {
    const rig = new Rig(), pack = new PackMotion(), step = (t, air = still) => {
      rig.M[BI.spine2].makeTranslation(0, t, 0);
      pack.step(1/fps, rig, air);
      assert.ok(pack.offset.length() < .041);
      for (const m of pack.pulls) {
        assert.ok(Math.abs(m.determinant() - 1) < 1e-6);
        assert.ok(down.clone().applyMatrix3(m).z <= 0);
      }
    };
    for (let i = 0; i < fps; i++) step(0);
    assert.ok(pack.offset.length() < 1e-6);
    for (let i = 1; i <= Math.floor(.5*fps); i++) step(-4.905*(i/fps)**2);
    assert.ok(pack.offset.y > .005, 'the load lifts in free fall');
    // The legs absorb the fall over a tenth of a second.
    const fall = Math.floor(.5*fps)/fps, landed = -4.905*fall*(fall+.1);
    for (let i = 1; i <= Math.ceil(.1*fps); i++) {
      const t = Math.min(.1, i/fps);
      step(-4.905*fall*fall - 9.81*fall*t*(1-5*t));
    }
    assert.ok(pack.offset.y < 0, 'it compresses the straps on landing');
    for (let i = 0; i < fps; i++) step(landed, [20,0,-15]);
    assert.ok(pack.offset.x > .003 && pack.offset.z < -.002);
    for (const m of pack.pulls) assert.ok(down.clone().applyMatrix3(m).x > .25);
    for (let i = 0; i < 3*fps; i++) step(landed);
    assert.ok(pack.offset.length() < 1e-5 && pack.pulls.every(m => down.clone().applyMatrix3(m).distanceTo(down) < .001));
    step(0, [30,0,0]); step(500);
    assert.equal(pack.offset.length(), 0);
    assert.ok(pack.pulls.every(m => m.equals(new Matrix3())));
  }
});

test('webbing and hardware stay attached across jacket sizes and quality settings', async t => {
  t.mock.method(globalThis, 'fetch', async path => new Response(readFileSync(path)));
  t.mock.method(TextureLoader.prototype, 'loadAsync', async () => new Texture());
  const { parts: { bag, straps, pulls } } = await loadRider();
  const mesh = Object.assign(Object.create(RiderMesh.prototype), {
    body: { geometry: new BufferGeometry() }, bc: { m: { geometry: new BufferGeometry() } },
    cloth: new Cloth(), pack: new PackMotion(), u: { uHem: {} }, ct: { image: { data: new Uint16Array(0) } }
  });
  for (const fine of [false,true]) for (const fit of [0,1]) {
    mesh.sculpt(wearing({outfit:9, size:{jw:fit,jl:fit}}),fine);
    const { position, normal, ms, wi, ww, d1, d2, d3, n1, n2, n3 } = mesh.body.geometry.attributes;
    // Without a surface in one of the poses a point has no direction there, and the graphics card draws it white.
    for (let i = 0; i < ms.count; i++) {
      const k = ms.getX(i), folds = k < 2 || k === 13 || k === 10 && ms.getY(i) < 42.5 || k === 14 && ms.getW(i) & 1;
      if (folds) for (const n of [normal,n1,n2,n3]) assert.ok(Math.hypot(n.getX(i),n.getY(i),n.getZ(i)) > .5, `part ${k}, kind ${ms.getY(i)}`);
    }
    const start = ms.array.findIndex((k,i) => i%4 === 0 && k === 10)/4;
    assert.ok(start > 0 && position.array.every(Number.isFinite));
    const z = position.getZ(start) - bag.shape('base')[2];
    const ends = new Set();
    for (let i = start; i < start + bag.n + straps.n + pulls.n; i++) {
      assert.equal(ms.getX(i),10);
      assert.equal(ww.array.slice(i*4,i*4+4).reduce((a,b) => a+b),255);
      const j = i-start-bag.n;
      if (j >= 0 && j < straps.n && straps.shape('base')[3*j+2] > 0) assert.equal(ms.getW(i),0);
      if (ms.getW(i) !== 255) continue;
      assert.equal(wi.getX(i),BI.spine2);
      assert.equal(ww.getX(i),ww.getX(start));
      if (j < 0 || j >= straps.n) continue;
      for (const d of [d1,d2,d3]) assert.equal(Math.hypot(d.getX(i),d.getY(i),d.getZ(i)),0);
      if (position.getZ(i)-z < -.15 && Math.abs(position.getX(i)) < .105)
        ends.add(Math.sign(position.getX(i)) * (position.getY(i)>1.3 ? 1 : 2));
    }
    assert.equal(ends.size,4);
    assert.ok(pulls.quads.every(i => i < pulls.n));
  }
});
