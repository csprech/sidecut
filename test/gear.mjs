// Exercise the real packed geometry and rig without a browser or WebGL.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TextureLoader, Texture, Vector3 } from 'three';
import { raiseHood } from '../src/render/gear.js';
import { BI } from '../src/skeleton.js';
import { loadRider } from '../src/render/riderMesh.js';

test('goggles fit the frame on all headwear', async t => {
  t.mock.method(globalThis, 'fetch', async path => new Response(readFileSync(path)));
  t.mock.method(TextureLoader.prototype, 'loadAsync', async () => new Texture());
  const { parts: { frame, lens, strap, strapcap } } = await loadRider();
  for (const p of [frame, lens, strap, strapcap]) {
    assert.equal(p.shape('base').length, 3 * p.n);
    assert.ok(p.quads.every(i => i < p.n));
    for (let i = 0; i < p.n; i++) {
      assert.equal(p.wi[4 * i], BI.head);
      assert.equal(p.ww[4 * i], 255);
    }
  }

  // The entire rim must touch both the shield and the seating lip. A gap
  // of even a millimetre shows up as a bright line at grazing angles.
  const point = (p, i) => new Vector3().fromArray(p.shape('base'), 3 * i);
  const start = frame.mat.indexOf(3);
  for (let i = 0; i < lens.n / 9; i++) {
    const edge = point(frame, start + i * 3), seat = point(frame, start + i * 3 + 2);
    assert.deepEqual(edge, point(lens, i * 9 + 8));
    assert.deepEqual(seat, point(frame, i * 5 + 3));
    assert.ok(edge.z > seat.z && edge.distanceTo(seat) < .007);
  }

  for (const band of [strap.shape('base'), strapcap.shape('base'), strapcap.tucked]) {
    for (const side of [-1, 1]) {
      // The end of the webbing overlaps the wing, which ends at z = 64 mm.
      let end = new Vector3();
      for (let j = 0; j < band.length; j += 3) {
        if (side * band[j] > 0 && band[j + 2] > end.z) end.fromArray(band, j);
      }
      assert.ok(end.z > .067 && Math.abs(end.x) < .110 && Math.abs(end.x) > .103);
    }
  }
});

test('the raised hood follows the head without changing the lowered hood', async t => {
  t.mock.method(globalThis, 'fetch', async path => new Response(readFileSync(path)));
  t.mock.method(TextureLoader.prototype, 'loadAsync', async () => new Texture());
  const { parts: { hood } } = await loadRider();
  const base = hood.shape('up');
  for (const n of [hood.n0, hood.n]) {
    const P = base.slice(0, n*3), D = [0,1,2].map(() => new Float32Array(n*3).fill(.02));
    for (let i = 0; i < P.length; i++) P[i] += .01;
    const {piece} = raiseHood(hood, { P, D });
    let collar = 0, crown = 0, temple = 0;
    for (let i = 0; i < n; i++) {
      assert.equal(hood.ww[4*i], 255);
      assert.equal(hood.wi[4*i], BI.spine2);
      assert.equal(piece.ww[4*i] + piece.ww[4*i+1], 255);
      const y = base[i*3+1], z = base[i*3+2];
      if (y < 1.51) {
        assert.equal(piece.ww[4*i], 255);
        assert.ok(Math.abs(P[i*3] - base[i*3] - .01) < 1e-6);
        collar++;
      }
      if (y > 1.66) {
        assert.equal(piece.wi[4*i+1], BI.head);
        assert.equal(piece.ww[4*i+1], 255);
        assert.equal(D[2][i*3], 0);
        crown++;
      }
      if (y > 1.68 && y < 1.72 && z > 0 && z < .04) {
        assert.ok(Math.abs(P[i*3]) >= .126);
        temple++;
      }
    }
    assert.ok(collar && crown && temple);
  }
});
