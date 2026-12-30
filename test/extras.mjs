import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { Vector3, TextureLoader, Texture, BufferGeometry } from 'three';
import { Rig, BI } from '../src/skeleton.js';
import { Cloth } from '../src/render/cloth.js';
import { PackMotion } from '../src/render/pack.js';
import { Swing } from '../src/render/extras.js';
import * as F from '../src/render/forms.js';
import { wearing, hardware, KIT, HELMS, HATS, GOGS, AUDIOS, CAMS, CLIPS, HIPS, CARRIES, DYE } from '../src/render/clothes.js';
import { BOARDS, boardGeo, bindings, fittings } from '../src/render/boardMesh.js';
import { loadRider, RiderMesh } from '../src/render/riderMesh.js'; import { normalsOf } from '../src/render/hardware.js';
import { cleanLook } from '../src/wear.js';

const load = t => {
  t.mock.method(globalThis, 'fetch', async path => new Response(readFileSync(path)));
  t.mock.method(TextureLoader.prototype, 'loadAsync', async () => new Texture());
  return loadRider();
};
const rider = () => Object.assign(Object.create(RiderMesh.prototype), {
  body: { geometry: new BufferGeometry() }, bc: { m: { geometry: new BufferGeometry() } },
  cloth: new Cloth(), pack: new PackMotion(), hung: new Swing(), u: { uHem: {} }, ct: { image: { data: new Uint16Array(0) } }
});
// Sew a rider and look every accessory point over. Gives how many points part k has
function sew(mesh, setup, fine, name) {
  mesh.sculpt(wearing(setup), fine);
  const { position, normal, ms, wi, ww, d1, d2, d3, n1, n2, n3 } = mesh.body.geometry.attributes, index = mesh.body.geometry.index.array, count = {}, bad = m => assert.fail(name + ': ' + m);
  if (!position.array.every(Number.isFinite)) bad('a point is not a number');
  for (const i of index) if (i >= position.count) bad('a triangle points past the end');
  for (let i = 0; i < position.count; i++) {
    const k = ms.array[i*4]; count[k] = (count[k] || 0) + 1; if (k !== 14 && k !== 9) continue;
    if (ww.array[i*4] + ww.array[i*4+1] + ww.array[i*4+2] + ww.array[i*4+3] !== 255) bad('bone weights do not add up');
    if (Math.hypot(position.getX(i), position.getY(i) - 1, position.getZ(i)) > 1.1) bad('a point lies far from the rider');
    if (k === 14 && ms.array[i*4+3] & 1) for (const n of [n1, n2, n3]) if (Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) < .5) bad('a draped point has no normal');
    if (Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) < .5) bad('a point has no normal');
    // stored at twice their length, so that half a metre fits
    for (const d of [d1, d2, d3]) if (Math.hypot(d.getX(i), d.getY(i), d.getZ(i)) > 1) bad('a drape moves too far');
  }
  return count;
}

test('solids are closed and hold the volume they should', () => {
  const volume = f => { let v = 0; for (const q of f.f) for (let t = 1; t < q.length - 1; t++) { const [a, b, c] = [q[0], q[t], q[t+1]].map(i => new Vector3(f.p[i*3], f.p[i*3+1], f.p[i*3+2])); v += a.dot(b.cross(c))/6; } return v; };
  const near = (f, v, tol) => { const got = volume(f); assert.ok(Math.abs(got - v) < tol*v, `${got} for ${v}`); };
  near(F.box(1, 1, 1, .1), 1, .05); near(F.ball(1, 24, 16), 4*Math.PI/3, .04); near(F.plate(F.rounded(1, 1, .1), .1, .01), .1, .05); near(F.tube([[0,0,0],[0,1,0],[0,2,0]], .1, { sides: 16 }), Math.PI*.02, .06);
});

test('every accessory sits on every size of clothes', async t => {
  await load(t); const mesh = rider(), sizes = [{ jw: 0, jl: 0, pw: 0, pl: 0 }, { jw: 1, jl: 1, pw: 1, pl: 1 }];
  const looks = [...HELMS.map((n, i) => [n, { head: 0, helm: i }, i > 0]), ...HATS.map((n, i) => [n, { head: 1, hat: i }, i > 0]), ...GOGS.map((n, i) => [n, { head: 0, gog: i }, false]), ...[0, 1, 2].flatMap(head => AUDIOS.map((n, i) => [n, { head, audio: i }, i > 0])), ...[0, 1, 2].flatMap(head => CAMS.map((n, i) => [n + ' camera', { head, cam: i }, i > 0])), ...[0, 1].flatMap(pack => CLIPS.map((n, i) => [n, { head: 0, clip: i, pack, num: 88 }, i === 1 || i === 2])), ...[0, 1].flatMap(pack => HIPS.map((n, i) => [n, { head: 0, hip: i, pack }, i > 0])), ...CARRIES.map((n, i) => [n, { head: 0, pack: 1, carry: i }, i > 0]), ['Shovel without a pack', { head: 0, pack: 0, carry: 1 }, false]];
  for (const [name, wear, shown] of looks) for (const [i, size] of sizes.entries()) {
    const got = sew(mesh, { outfit: 0, body: i, size, wear }, i === 1, name); assert.equal(!!got[14], shown, name); assert.equal(!!got[9], wear.clip === 3, name + ' bib');
    assert.ok((got[14] || 0) < 32000, name + ' has too many points: ' + got[14]);
  }
  const drawn = (g, k) => { const I = g.index.array, M = g.attributes.ms.array; let n = 0; for (let i = 0; i < I.length; i += 3) if (M[I[i]*4] === k) n++; return n; };
  sew(mesh, { outfit: 0, wear: { head: 0, clip: 3, hip: 1 } }, true, 'from far away'); for (const k of [9, 14]) assert.ok(drawn(mesh.bc.m.geometry, k) > 500, 'a rider far away keeps part ' + k);
  const all = { head: 1, hat: 1, audio: 1, cam: 1, clip: 2, hip: 1, pack: 1, carry: 2, gog: 1 }; for (const fine of [false, true]) assert.ok(sew(mesh, { outfit: 9, wear: all }, fine, 'everything at once')[14] > 5000);
});

test('stiff gear keeps its shape however the jacket folds', async t => {
  await load(t); const mesh = rider(); for (const [name, wear, mats] of [['hip pack at the back', { hip: 1, pack: 0 }, [9]], ['hip pack in front', { hip: 1, pack: 1 }, [9]], ['chest camera', { cam: 2 }, [1, 2, 3, 5]]]) {
    mesh.sculpt(wearing({ outfit: 9, wear: { head: 0, ...wear } }), true); const { position, ms, cl, d1, d2, d3, wi, ww } = mesh.body.geometry.attributes, kinds = new Set(), at = []; let n = 0;
    for (let i = 0; i < position.count; i++) { if (ms.array[i*4] !== 14 || !mats.includes(ms.array[i*4+1])) continue; n++; const p = [position.getX(i) - cl.getX(i), position.getY(i) - cl.getY(i)]; at.push(p); kinds.add([d1, d2, d3].map(d => [0, 1, 2].map(c => d.array[i*4+c])) + '|' + [wi, ww].map(a => [...a.array.subarray(i*4, i*4 + 4)])); }
    // the shader picks the fold from this spot: all of the thing has to give the same one, and go with the same bones
    assert.ok(n > 400, name); assert.equal(kinds.size, 1, name + ' moves as one'); for (const p of at) assert.ok(Math.hypot(p[0] - at[0][0], p[1] - at[0][1]) < 1e-3, name + ' folds as one');
  }
});

test('contests keep the helmet and leave the loose things at the start', () => {
  const w = wearing({ outfit: 0, contest: true, wear: { head: 1, pack: 1, helm: 2, audio: 1, hip: 2, carry: 1, clip: 3, num: 12 } });
  assert.deepEqual([w.head, w.pack, w.audio, w.hip, w.carry], [0, 0, 0, 0, 0]); assert.deepEqual([w.helm, w.clip, w.num], [2, 3, 12]);
});

test('hardware builds in both stances and leaves no straps on a step-in', async t => {
  const { parts: { binding: B } } = await load(t), NN = normalsOf({ p: B.shape('base'), f: Array.from({ length: B.quads.length/4 }, (_, i) => [...B.quads.subarray(i*4, i*4 + 4)]) });
  for (const goofy of [false, true]) for (const [k, names] of Object.entries(KIT)) for (let i = 0; i < names.length; i++) {
    const kit = hardware({ kit: { [k]: i } }), G = boardGeo(); bindings(G, B, NN, 15, -12, goofy, kit); fittings(G, kit); const n = G.P.length/3, name = k + ' ' + names[i];
    assert.ok([...G.P, ...G.N, ...G.R].every(Number.isFinite), name); assert.ok(G.X.every(x => x < n), name); assert.equal(G.N.length/3, n); assert.equal(G.R.length/4, n); for (const j of G.X) if (G.R[j*4] > 20) assert.ok(Math.abs(Math.hypot(G.N[j*3], G.N[j*3+1], G.N[j*3+2]) - 1) < 1e-3, name + ' has every normal');
    for (let j = 0; j < n; j++) { assert.ok(Math.abs(G.P[j*3]) < .30 && Math.abs(G.P[j*3+2]) < .78 && G.P[j*3+1] > -.01 && G.P[j*3+1] < .33, name + ' lies on the board'); }
    const used = new Set(G.X.map(x => G.R[x*4])); assert.equal(used.has(17), !(k === 'bind' && i === 1), name); assert.ok(used.has(13), name + ' keeps a highback');
  }
});

test('a look survives the trip to another player, and junk does not', () => {
  const full = cleanLook({ outfit: 3, boardGfx: BOARDS.length - 1, size: { jw: .33, jl: .66, pw: .12, pl: .98 }, kit: Object.fromEntries(Object.entries(KIT).map(([k, v]) => [k, v.length - 1])), wear: { top: 1, head: 1, strap: 1, hands: 1, pat: 1, pack: 1, mask: 1, hair: 1, helm: 2, hat: 2, gog: 1, lens: 2, audio: 1, cam: 2, clip: 3, hip: 2, carry: 2, num: 99 }, colors: Object.keys(DYE).map(() => '#123456') });
  assert.equal(full.wear.num, 99); assert.equal(full.kit.metal, KIT.metal.length - 1); assert.ok(JSON.stringify(full).length < 1500, 'fits what the server accepts'); assert.deepEqual(cleanLook(full), full);
  const junk = cleanLook({ kit: { metal: 99, stomp: -1, back: 1.5, bind: '1', evil: 1 }, wear: { num: 100, clip: 9, helm: null } }); assert.deepEqual(junk.kit, {}); assert.deepEqual(junk.wear, {}); assert.equal(cleanLook({ kit: 'x' }).kit, null);
});

test('what hangs swings, comes to rest and never turns into the body', () => {
  const down = new Vector3(0, -1, 0); for (const fps of [15, 30, 60, 144]) {
    const rig = new Rig(), s = new Swing(), all = y => { for (const b of ['head', 'spine1', 'thighR']) rig.M[BI[b]].makeTranslation(0, y, 0); }, check = () => { for (const m of s.turn) { assert.ok(m.elements.every(Number.isFinite)); assert.ok(Math.abs(m.determinant() - 1) < 1e-6); } assert.ok(down.clone().applyMatrix3(s.turn[0]).dot(new Vector3(.71, 0, .71)) > -.06); };
    for (let i = 0; i < 2*fps; i++) { all(0); s.step(1/fps, rig, [0, 0, 0]); check(); } const rest = s.turn.map(m => down.clone().applyMatrix3(m)); let far = 0;
    for (let i = 0; i < 2*fps; i++) { all(0); s.step(1/fps, rig, [18*Math.sin(i/fps*5), 0, 14*Math.cos(i/fps*3)]); check(); far = Math.max(far, down.clone().applyMatrix3(s.turn[1]).distanceTo(rest[1])); } assert.ok(far > .05, 'the wind moves it');
    for (let i = 0; i < 6*fps; i++) { s.step(1/fps, rig, [0, 0, 0]); check(); } s.turn.forEach((m, i) => assert.ok(down.clone().applyMatrix3(m).distanceTo(rest[i]) < .01, 'it settles'));
  }
});
