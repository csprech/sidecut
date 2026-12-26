// Rock that breaks in blocks, and cornices along lee ridges: the numbers behind the picture, without a browser. Part of: npm test
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { Terrain } from '../src/terrain.js'; import { bareIn } from '../src/blocks.js'; import { findCornices, buildCornices, onPiece } from '../src/render/cornice.js'; import { cragTiles } from '../src/render/crags.js';
import { real } from './lib.mjs';
const PW = 1024, PH = 2048;
function field(H, S = () => 1.5, o = {}) {
  const T = new Terrain(), h = new Float32Array(PW * PH), snow = new Uint8Array(PW * PH); T.mid = new Float32Array(PW * PW); T.far = new Float32Array(512 * 512);
  for (let j = 0; j < PW; j++) for (let i = 0; i < PW; i++) T.mid[j * PW + i] = H((i - 511.5) * 8, (j - 511.5) * 8);
  for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) { const x = i + .5 - 512, z = j + .5 - 1024; h[j * PW + i] = H(x, z); snow[j * PW + i] = Math.max(0, Math.min(255, Math.round(S(x, z) / .02))); }
  T.own = { h, snow }; T.build({ base: { type: 'real' }, rough: 0, groom: { width: 0, smooth: 40, x0: 0 }, powder: 1, ice: 0, features: [], trees: { density: 0 }, env: { temp: -8 }, ...o }); return T;
}
// a ridge along z: up to it from the west at 15 degrees, down on the other side at 50. The wind blows to +x and a little to +z
const ridge = (lee = 50, luv = 15) => (x, z) => 2000 - (x > 0 ? x * Math.tan(lee / 57.3) : -x * Math.tan(luv / 57.3)) + z * .02;

test('cornices hang over the lee side of a ridge, and nowhere else', () => {
  const T = field(ridge()), L = findCornices(T); assert.ok(L.length > 0, 'a sharp ridge across the wind carries cornices'); const { parts, pieces } = buildCornices(L, T); assert.ok(pieces.length > 5 && parts.length > 0);
  for (const p of pieces) { assert.ok(p.out[0] > .7, 'away from the wind'); assert.ok(Math.abs(p.center.x) < 6, `on the ridge, not on the slope: x ${p.center.x.toFixed(1)}`); assert.ok(p.size > .3 && p.size < 6 && p.mass > 0 && p.idxCount % 3 === 0); }
  assert.equal(new Set(pieces.map(p => p.id)).size, pieces.length); assert.equal(findCornices(field(ridge(15, 50))).length, 0, 'no cornice on the side the wind comes from'); assert.equal(findCornices(field((x, z) => 2000 + z * .6)).length, 0, 'an even slope has no edge to hang from');
  const low = field(ridge(), () => 0); assert.equal(buildCornices(findCornices(low), low).pieces.length, 0, 'bare rock along the edge holds no cornice');
});

test('a cornice stands out over the drop, grows out of the ridge and is closed below', () => {
  const T = field(ridge()), { parts, pieces } = buildCornices(findCornices(T), T); let over = 0, all = 0;
  for (const g of parts) { const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array; for (const v of P) assert.ok(isFinite(v)); for (let k = 0; k < N.length; k += 3) assert.ok(Math.abs(Math.hypot(N[k], N[k + 1], N[k + 2]) - 1) < .01 || Math.hypot(N[k], N[k + 1], N[k + 2]) === 0); for (const i of I) assert.ok(i * 3 < P.length); }
  for (const p of pieces) { const P = parts[p.part].attributes.position.array, I = parts[p.part].index.array; let most = 0, ins = 1e9; for (let k = p.idxStart; k < p.idxStart + p.idxCount; k++) { const a = I[k] * 3, h = P[a + 1] - T.ground(P[a], P[a + 2]); most = Math.max(most, h); ins = Math.min(ins, h); } all++; if (most > p.size * .5) over++; assert.ok(ins < -.02, 'its root sits in the ground'); assert.ok(most < p.size * 2.2 + .5, `air below: ${most.toFixed(2)} for ${p.size}`); }
  assert.ok(over > all * .7, `${over} of ${all} pieces clearly overhang`);
  const p = pieces[pieces.length >> 1], q = p.line[p.line.length >> 1], s = onPiece(p, q[0] + q[4] * q[3] * .5, q[2] + q[5] * q[3] * .5); assert.ok(Math.abs(s[0] - .5) < .02 && s[1] === q[1]); assert.equal(onPiece(p, q[0] + 300, q[2] + 300), null);
});

test('cornices of a surveyed mountain sit where the survey saw them', () => {
  const T = real('verbier', {}); assert.ok(T.cornices.length > 0); const { pieces } = buildCornices(findCornices(T), T); assert.ok(pieces.length > 4); for (const p of pieces) { const L = T.cornices[p.ridgeId], d = Math.min(...L.pts.map(q => Math.hypot(q[0] - p.center.x, q[2] - p.center.z))); assert.ok(d < 8, `${d.toFixed(1)} m from its line`); }
});

test('the edge of rock follows the blocks: the same place gives the same answer, more rock never means less', () => {
  const k = { beds: .5, step: 4, joint: .6, lean: [.1, -.2] }, ns = (x, z) => .5 + .5 * Math.sin(x * 40) * Math.cos(z * 37); let half = 0, n = 0;
  for (let i = 0; i < 4000; i++) { const x = (i * 37.7) % 400, z = (i * 91.3) % 600, y = 1500 + (i * 13.1) % 90, a = bareIn(k, .5, .5, x, y, z, ns); assert.ok(a >= 0 && a <= 1); assert.equal(a, bareIn(k, .5, .5, x, y, z, ns)); half += a; n++; assert.ok(bareIn(k, 1, 1, x, y, z, ns) > .99 && bareIn(k, 0, 0, x, y, z, ns) < .01); }
  assert.ok(Math.abs(half / n - .5) < .06, `as much rock as snow where the survey says half: ${(half / n).toFixed(3)}`);
});

test('real blocks are laid out on steep rock only', () => {
  const t = cragTiles(field((x, z) => 2000 + (z > 0 ? 30 : z > -12 ? (z + 12) * 2.5 : 0) + z * .2, (x, z) => z < 2 && z > -14 ? 0 : 1.5)); assert.ok(t.n > 100, `${t.n} squares on a wall 30 m high`); for (let i = 0; i < t.n; i++) assert.ok(Math.abs(t.c[i * 4 + 2] + 6) < 14, `on the wall: z ${t.c[i * 4 + 2]}`); assert.equal(cragTiles(field((x, z) => 2000 + z * .3)).n, 0);
});

test('every stone under thin snow that can catch the board is drawn, and no other', async () => {
  const { Tips } = await import('../src/render/tips.js'), { sharkAt } = await import('../src/cliff.js'), T = field((x, z) => 2000 + z * .4, (x) => x < 0 ? .16 : 1.5), t = Object.create(Tips.prototype); t.T = T; let n = 0, deep = 0;
  for (let j = -3; j < 3; j++) for (let i = -4; i < 4; i++) { const q = t.square(i, j); if (i >= 0) { deep += q.length; continue; } const seen = new Set(); for (let k = 0; k < q.length; k += 10) { const cx = Math.floor(q[k] / 1.6), cz = Math.floor(q[k + 2] / 1.6); seen.add(cx + ',' + cz); n++; assert.ok(Math.abs(q[k + 1] - T.ground(q[k], q[k + 2])) < .05, 'it stands on the ground'); assert.ok(q[k + 5] > .01 && q[k + 5] < .4); }
    for (let b = 0; b < 10; b++) for (let a = 0; a < 10; a++) { const cx = i * 10 + a, cz = j * 10 + b, x = (cx + .5) * 1.6, z = (cz + .5) * 1.6, sf = T.surface(x, z, {}); T.hit = null; assert.equal(!!sharkAt(T, x, z, sf, .3, 2.5, 12), seen.has(cx + ',' + cz), `${x} ${z}`); } }
  assert.ok(n > 60, `${n} stones`); assert.equal(deep, 0, 'none where the snow is deep');
});
