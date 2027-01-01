// Snowmobile model, rig, suspension, moving track, replay state and rider pose without a browser.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import zlib from 'node:zlib';
import * as THREE from 'three';
import { slope } from './lib.mjs'; import { PRESETS } from '../src/render/presets.js'; import { Body } from '../src/pose.js'; import { sitPose, sledBoard } from '../src/figure.js';

// Read assets/sled/sled.png directly on disk the same way png16 + loadSled do in the browser.
function readPacked(path) {
  const b = fs.readFileSync(path), dv = new DataView(b.buffer, b.byteOffset, b.byteLength); let o = 8, w = 0, h = 0, ch = 4; const parts = [];
  while (o < b.length) { const n = dv.getUint32(o), t = b.subarray(o + 4, o + 8).toString(); if (t === 'IHDR') { w = dv.getUint32(o + 8); h = dv.getUint32(o + 12); ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[b[o + 17]]; } else if (t === 'IDAT') parts.push(b.subarray(o + 8, o + 8 + n)); o += 12 + n; }
  const raw = zlib.inflateSync(Buffer.concat(parts)), st = w * ch, a = new Uint8Array(st * h);
  for (let y = 0; y < h; y++) a.set(raw.subarray(y * (st + 1) + 1, y * (st + 1) + 1 + st), y * st);
  const n = new DataView(a.buffer).getUint32(0, true), hdr = JSON.parse(new TextDecoder().decode(a.subarray(4, 4 + n)));
  hdr.data = a.subarray(4 + n); return hdr;
}

const H = readPacked('assets/sled/sled.png');

test('packed sled assets exist, stay within size budget and unpack cleanly at every LOD', () => {
  const meshBytes = fs.statSync('assets/sled/sled.png').size, decalBytes = fs.statSync('assets/sled/decals.webp').size;
  assert.ok(meshBytes > 200000 && meshBytes < 2_000_000, `sled.png size ${meshBytes}`);
  assert.ok(decalBytes > 20000 && decalBytes < 500_000, `decals.webp size ${decalBytes}`);
  assert.equal(H.levels.length, 3); assert.equal(H.tracks.length, 3);
  assert.ok(H.levels[0].triangles > H.levels[1].triangles && H.levels[1].triangles > H.levels[2].triangles, 'body LODs descend');
  assert.ok(H.tracks[0].triangles > H.tracks[1].triangles && H.tracks[1].triangles > H.tracks[2].triangles, 'track LODs descend');
  assert.ok(H.levels[2].triangles < 25000 && H.tracks[2].triangles * (H.belt.count / 2) < 4000, 'LOD 2 stays light for Low');
  const D = H.data, num = (o, len, i) => { const z = D[o + i] | D[o + len + i] << 8; return z >> 1 ^ -(z & 1); };
  for (const [name, list] of [['body', H.levels], ['track', H.tracks]]) {
    for (let lv = 0; lv < list.length; lv++) {
      const g = list[lv], at = g.at, R = g.pieces, n0 = R.reduce((s, r) => s + r[0], 0), nt = R.reduce((s, r) => s + r[1] * 3, 0);
      let v0 = 0, i0 = 0, vo = 0, minX = 9, maxX = -9, minY = 9, maxY = -9, minZ = 9, maxZ = -9;
      for (const [np, tris, a, b, mat, dec, heat, fl] of R) {
        assert.ok(mat >= 0 && mat < H.mats.length); assert.ok(a >= 0 && a < H.parts.length);
        for (let c = 0; c < 3; c++) { let x = 0; for (let i = 0; i < np; i++) { x += num(at.p, n0 * 3, c * n0 + v0 + i); const v = x / 32767 * 2; if (c === 0) { minX = Math.min(minX, v); maxX = Math.max(maxX, v); } else if (c === 1) { minY = Math.min(minY, v); maxY = Math.max(maxY, v); } else { minZ = Math.min(minZ, v); maxZ = Math.max(maxZ, v); } } }
        let top = 0; for (let i = 0; i < tris * 3; i++) { const e = top - (D[at.i + i0 + i] | D[at.i + nt + i0 + i] << 8); assert.ok(e >= 0 && e < np, `${name}${lv} bad index ${e}/${np}`); if (e + 1 > top) top = e + 1; }
        v0 += np; i0 += tris * 3; vo += np * (fl & 1 ? 2 : 1);
      }
      assert.equal(vo, g.points);
      if (name === 'body') { const len = maxZ - minZ, ht = maxY - minY; assert.ok(len > 3.0 && len < 3.5, `length ${len}`); assert.ok(ht > 1.1 && ht < 1.5, `height ${ht}`); }
    }
  }
});

test('quality presets keep Low fast and define LODs for every tier', () => {
  for (const k of ['low', 'medium', 'high', 'ultra']) {
    const p = PRESETS[k]; assert.ok(Array.isArray(p.sledLevels) && p.sledLevels.length === 3, k);
    assert.ok(Array.isArray(p.sledFar) && p.sledFar.length === 2, k);
    assert.ok(p.sledBlur === 0 || p.sledBlur === 1, k);
  }
  assert.deepEqual(PRESETS.low.sledLevels, [2, 2, 2]);
  assert.equal(PRESETS.low.sledBlur, 0);
});

test('SledMesh rig, moving track shader uniforms, Sled replay ring and rider pose stay finite and aligned', async () => {
  // Stub fetch & TextureLoader for SledMesh in Node
  const origFetch = globalThis.fetch, origLoad = THREE.TextureLoader.prototype.loadAsync;
  globalThis.fetch = async url => { const p = String(url).replace(/^\.\//, ''); const b = fs.readFileSync(p); return { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
  THREE.TextureLoader.prototype.loadAsync = async () => new THREE.DataTexture(new Uint8Array(4), 1, 1);
  try {
    const { Sled } = await import('../src/sled.js');
    const eng = { scene: { add() {} }, cam: { position: new THREE.Vector3(0, 2, 4) }, caster(m, dep) { return { m, mesh: m, dep }; } };
    const S = new Sled(eng); await S.mesh.ready; S.mesh.quality(PRESETS.high);
    const T = slope(10); S.place(T, 0, 20, 0);
    const B = new Body(), I = { lx: .35, ly: 0, rx: 0, ry: 0, rt: .85, lt: 0 };
    for (let i = 0; i < 90; i++) {
      S.step(I, 1 / 60, T); S.keep(i, 120); sitPose(B, S, 1 / 60, i / 60);
      // Verify no NaN in rig matrices, belt spline, or track blur uniforms at speed
      const u = S.mesh.u;
      assert.ok(Number.isFinite(u.uRoll.value.x) && Number.isFinite(u.uLodRoll.value.x) && Number.isFinite(u.uLodRoll.value.y) && Number.isFinite(u.uLodRoll.value.z), `step ${i} track roll finite`);
      for (let j = 0; j < u.uBelt.value.length; j++) assert.ok(Number.isFinite(u.uBelt.value[j]), `belt[${j}] finite`);
      for (let j = 0; j < u.uPart.value.length; j++) assert.ok(Number.isFinite(u.uPart.value[j]), `part[${j}] finite`);
    }
    { // sliding backwards down a slope, the brake must hold too: it used to do nothing there, or drive in reverse. A locked track holds .36 g on packed snow and up to .52 (SAE 2016-01-1477), so on 10 degrees it stops, and on 36 it only slides slower than a sled nobody holds
      const back = (deg, lt) => { const Z = new Sled(eng), H = slope(deg); Z.draw = () => {}; Z.place(H, 0, 20, Math.PI); Z.v.copy(Z.f).multiplyScalar(-9); for (let i = 0; i < 480; i++) Z.step({ lx: 0, ly: 0, rx: 0, ry: 0, rt: 0, lt }, 1 / 60, H); return Z.speed; }, held = back(10, 1), steep = back(36, 1), loose = back(36, 0);
      assert.ok(held < 3.6, /* LT is the reverse gear too, and that is how fast it backs up */ `brake holds a sled that slides backwards on 10 degrees, ${held.toFixed(1)} m/s after 8 s`); assert.ok(steep < loose - 3, `on 36 degrees it slides on, but slower: ${steep.toFixed(1)} against ${loose.toFixed(1)} m/s`); assert.ok(steep > 9, `and does not stop there like on rails: ${steep.toFixed(1)} m/s`);
    }
    assert.ok(S.speed > 8, `sled accelerated to ${S.speed.toFixed(1)} m/s`);
    assert.ok(S.mesh.fast, 'fast track blur activates at driving speed on High');
    assert.ok(S.mesh.u.uLodRoll.value.y > 0 && S.mesh.u.uLodRoll.value.y <= .178, `blur span ${S.mesh.u.uLodRoll.value.y}`);
    // Rider pose alignment: hands near grips, boots on running boards, board in rack
    for (const [s, k] of [['L', -1], ['R', 1]]) {
      const g = S.grip(k), wr = B.P['wr' + s], tip = B.P['tip' + s];
      assert.ok(wr.distanceTo(g) < .16 && tip.distanceTo(g) < .24, `hand ${s} near grip`);
      const boardPt = S.world(k * .31, -.195, -.10);
      assert.ok(B.P['an' + s].distanceTo(boardPt) < .16, `ankle ${s} above running board`);
    }
    sledBoard(B.P, S); assert.ok(B.P.board.distanceTo(S.world(.262, .205, .93)) < 1e-4);
    // Replay ring recall interpolates cleanly and restores static pose at dt=0
    const rs = Object.assign(Object.create(S), { p: S.p.clone(), q: S.q.clone(), v: S.v.clone(), f: S.f.clone(), r: S.r.clone(), u: S.u.clone(), sf: S.sf });
    rs.recall(20, 21, .5); rs.draw(0);
    assert.ok(Number.isFinite(rs.look.v) && Number.isFinite(rs.look.flap) && Number.isFinite(rs.look.cake));
    assert.equal(S.mesh.fast, false, 'paused replay uses crisp unblurred track');
    // Low quality disables track blur and selects LOD 2
    S.mesh.quality(PRESETS.low); S.draw(1 / 60);
    assert.equal(S.mesh.lv, 2); assert.equal(S.mesh.fast, false);
  } finally {
    globalThis.fetch = origFetch; THREE.TextureLoader.prototype.loadAsync = origLoad;
  }
});

test('the sled has weight: it stays where it is parked, the engine holds it back downhill, and the tail stays behind', async () => {
  const origFetch = globalThis.fetch, origLoad = THREE.TextureLoader.prototype.loadAsync;
  globalThis.fetch = async url => { const b = fs.readFileSync(String(url).replace(/^\.\//, '')); return { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
  THREE.TextureLoader.prototype.loadAsync = async () => new THREE.DataTexture(new Uint8Array(4), 1, 1);
  try {
    const { Sled } = await import('../src/sled.js'), eng = { scene: { add() {} }, cam: { position: new THREE.Vector3(0, 2, 4) }, caster(m, dep) { return { m, mesh: m, dep }; } }, I0 = { lx: 0, ly: 0, rx: 0, ry: 0, rt: 0, lt: 0 }, DT = 1 / 60;
    const mk = (T, z, yaw, kmh = 0) => { const S = new Sled(eng); S.draw = () => {}; S.place(T, 0, z, yaw); S.v.copy(S.f).multiplyScalar(kmh / 3.6); return S; }, slip = S => Math.abs(Math.atan2(S.v.dot(S.r), Math.abs(S.v.dot(S.f)))) * 180 / Math.PI;
    const run = (S, T, t, ctl) => { let most = 0; for (let k = 0; k < t / DT; k++) { const I = { ...I0 }; ctl?.(I, k * DT, S); S.step(I, DT, T); assert.equal(S.crash, null, `crashed: ${S.crash}`); if (S.speed > 2) most = Math.max(most, slip(S)); } return most; }, hold = v0 => (I, t, S) => { I.rt = Math.max(0, Math.min(1, (v0 - S.v.dot(S.f)) * .5 + .25)); };
    const H = slope(20), F = slope(0);
    const steep = slope(43), parked = mk(steep, 300, Math.PI/2), called = parked.p.clone();
    for (let i = 0; i < 300; i++) parked.step(I0, DT, steep, true);
    assert.ok(parked.p.distanceTo(called) < .05, 'a called sled waits within reach on a steep traverse');
    parked.step({ ...I0, rt: 1 }, DT, steep);
    assert.ok(parked.v.length() > 0, 'mounting releases the parking brake');
    for (const [how, yaw] of [['nose down', 0], ['across', Math.PI / 2]]) { const S = mk(H, 1000, yaw), p = S.p.clone(); run(S, H, 5); assert.ok(S.p.distanceTo(p) < .05, `parked ${how} on 20 degrees it stays: moved ${S.p.distanceTo(p).toFixed(2)} m in 5 s`); }
    { const S = mk(H, 1000, 0, 3.6); run(S, H, 10); const v = S.v.dot(S.f) * 3.6; assert.ok(v > 8 && v < 40, `throttle closed down 20 degrees it rolls, held back by the engine: ${v.toFixed(0)} km/h after 10 s (it used to do 80)`); }
    { const U = slope(35), S = mk(U, -1000, Math.PI, 30); run(S, U, 6, I => { I.rt = 1; }); assert.ok(S.v.dot(S.f) * 3.6 > 20, `still climbs 35 degrees: ${(S.v.dot(S.f) * 3.6).toFixed(0)} km/h`); }
    { const S = mk(F, 0, 0, 40), v0 = 40 / 3.6, a = run(S, F, 6, (I, t, S) => { if (t < 2.5) hold(v0)(I, t, S); I.lx = t > 1 ? .7 : 0; }); assert.ok(a < 20, `lifting off in a turn does not bring the tail round: ${a.toFixed(0)} degrees of slide (it used to spin)`); }
    { const S = mk(F, 0, 0, 30); let w = 0; const a = run(S, F, 4, (I, t, S) => { I.rt = 1; I.lx = t > .5 ? 1 : 0; w = Math.max(w, Math.abs(S.w.dot(S.u))); }); assert.ok(a > 1.5 && a < 20, `full throttle in a turn slides the tail a little and holds it: ${a.toFixed(0)} degrees`); assert.ok(w > .35, `and it still turns: ${w.toFixed(2)} rad/s`); }
    { const S = mk(F, 0, 0, 60), v0 = 60 / 3.6; let w = 0, n = 0; run(S, F, 5, (I, t, S) => { hold(v0)(I, t, S); I.lx = t > 1 ? 1 : 0; if (t > 4) { w += Math.abs(S.w.dot(S.u)); n++; } }); const g = w / n * S.speed / 9.81; assert.ok(g > .45 && g < .9, `full stick at 60 km/h corners at ${g.toFixed(2)} g`); }
    { const S = mk(F, 900, 0); let s = 0; while (S.speed < 60 / 3.6 && s < 20) { S.step({ ...I0, rt: 1 }, DT, F); s += DT; } const g = 60 / 3.6 / s / 9.81; assert.ok(g > .5 && g < .75, `full throttle on packed snow, 0 to 60 km/h: ${g.toFixed(2)} g (SAE 2023-01-0615: about .6)`); }
    for (const [how, c, lo, hi] of [['the brake', { lt: 1 }, .3, .53], ['a closed throttle', {}, .13, .4]]) { const S = mk(F, 900, 0, 64), p = S.p.clone(), v = S.v.length(); S.speed = v; for (let k = 0; k < 1800 && S.speed > 1; k++) S.step({ ...I0, ...c }, DT, F); const g = (v * v - S.speed ** 2) / 2 / S.p.distanceTo(p) / 9.81; assert.ok(g > lo && g < hi, `${how} from 64 km/h: ${g.toFixed(2)} g (SAE 2016-01-1477: ${lo} to ${hi})`); }
    { const S = mk(H, 1000, Math.PI / 2, 30), v0 = 30 / 3.6; run(S, H, 5, hold(v0)); const turned = Math.abs(Math.atan2(S.f.x, -S.f.z) - Math.PI / 2) * 180 / Math.PI; assert.ok(turned < 8, `across 20 degrees with hands off it holds its line: turned ${turned.toFixed(0)} degrees (it used to turn 14 uphill)`); }
  } finally { globalThis.fetch = origFetch; THREE.TextureLoader.prototype.loadAsync = origLoad; }
});
