// The squares of the mountain that are drawn: the same ones as a plain, slow version picks, near ones before far ones, and without making rubbish for the garbage collector.
import * as THREE from 'three'; import { real } from './lib.mjs'; import { Quads } from '../src/render/quads.js'; import { PW, PH } from '../src/terrain.js'; import { rng } from '../src/util.js';
const T = real('mammoth'), ROOT = 65536, MAX = 3000, EDGE = 2048, tree = new Quads(ROOT, MAX, EDGE), out = new Float32Array(MAX * 4), r = rng(7), bounds = new Map(); let bad = 0; const check = (n, ok, x = '') => { console.log((ok ? 'ok  ' : 'FAIL') + ' ' + n + ' ' + x); if (!ok) bad++; };
const plain = (eye, hy, F, fr, K, leaf, near, pad) => {
  const L = [], box = new THREE.Box3(), bound = (x, z, s) => {
    const k = x + ',' + z + ',' + s; let b = bounds.get(k); if (!b) {
      const X = x + s, Z = z + s, inPlay = x < 512 && X > -512 && z < 1024 && Z > -1024, purePlay = inPlay && x >= -486 && X <= 486 && z >= -998 && Z <= 998;
      let lo = 1e9, hi = -1e9;
      if (!purePlay) { const st = s > 2048 ? 12 : 4, x0 = Math.max(x, -EDGE), z0 = Math.max(z, -EDGE), dx = (Math.min(X, EDGE) - x0) / st, dz = (Math.min(Z, EDGE) - z0) / st; for (let i = 0; i <= st; i++) for (let j = 0; j <= st; j++) { const h = T.wide(x0 + dx * i, z0 + dz * j); lo = Math.min(lo, h); hi = Math.max(hi, h); } const p = Math.min(s * .3, 260) + pad; lo -= p; hi += p; }
      if (inPlay) { const i0 = Math.max(0, Math.max(x, -512) + 512 - 2), i1 = Math.min(PW - 1, Math.min(X, 512) + 512 + 1), j0 = Math.max(0, Math.max(z, -1024) + 1024 - 2), j1 = Math.min(PH - 1, Math.min(Z, 1024) + 1024 + 1); let plo = 1e9, phi = -1e9; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const h = T.play[j * PW + i]; if (h < plo) plo = h; if (h > phi) phi = h; } lo = Math.min(lo, plo - pad); hi = Math.max(hi, phi + pad); }
      bounds.set(k, b = [lo, hi]);
    } return b;
  };
  const walk = (x, z, s, b) => { if (x >= EDGE || z >= EDGE || x + s <= -EDGE || z + s <= -EDGE) return; b = s < 16 ? b : bound(x, z, s); box.min.set(x, Math.fround(b[0]), z); box.max.set(x + s, Math.fround(b[1]), z + s); const dx = Math.max(x - eye.x, 0, eye.x - x - s), dz = Math.max(z - eye.z, 0, eye.z - z - s), d = Math.min(Math.hypot(dx, dz, eye.y - hy), Math.hypot(Math.max(x - F.x, 0, F.x - x - s), Math.max(z - F.z, 0, F.z - z - s))); if (fr && !fr.intersectsBox(box)) return; if (s > EDGE || (s > leaf || s > near && d < 34) && d < s * K * .5) { const h = s / 2; walk(x, z, h, b); walk(x + h, z, h, b); walk(x, z + h, h, b); walk(x + h, z + h, h, b); return; } L.push([x, z, s, s * K].map(Math.fround).join()); };
  walk(-ROOT / 2, -ROOT / 2, ROOT); return L;
};
const views = Array.from({ length: 60 }, (_, i) => { const x = (r() - .5) * 700, z = (r() - .5) * 1900, y = T.ground(x, z) + 1.5 + (i % 5 ? 0 : r() * 200), cam = i % 4 ? new THREE.PerspectiveCamera(62, 1.78, .12, 60000) : new THREE.OrthographicCamera(-42, 42, 42, -42, 0, 300); cam.position.set(x, y, z); cam.rotation.set((r() - .5) * 1.2, r() * 6.28, 0, 'YXZ'); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); return { eye: cam.position, hy: T.ground(x, z), F: { x: x + (r() - .5) * 8, z: z + (r() - .5) * 8 }, fr: i % 7 ? new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)) : null, K: [1.7, 2.6, 3.4, 2.1][i % 4], leaf: i % 3 ? 16 : 8, near: [1, 2, 4][i % 3] }; });
let same = 0, tot = 0, front = 0, pairs = 0; for (const v of views) { const n = tree.pick(out, T, v.eye, v.hy, v.F, v.fr, v.K, v.leaf, v.near, 1e9, 14), a = [], P = plain(v.eye, v.hy, v.F, v.fr, v.K, v.leaf, v.near, 14); for (let i = 0; i < n; i++) a.push([...out.subarray(i * 4, i * 4 + 4)].join()); tot += n; if (n === MAX ? new Set(a).size === n && a.every(k => P.includes(k)) : [...a].sort().join('|') === P.sort().join('|')) same++;
  const D = i => Math.hypot(Math.max(out[i * 4] - v.eye.x, 0, v.eye.x - out[i * 4] - out[i * 4 + 2]), Math.max(out[i * 4 + 1] - v.eye.z, 0, v.eye.z - out[i * 4 + 1] - out[i * 4 + 2])); for (let k = 0; k < 400 && n > 1; k++) { const i = r() * n | 0, j = r() * n | 0; if (i === j || Math.abs(D(i) - D(j)) < 30) continue; pairs++; if (i < j === D(i) < D(j)) front++; } }
check('picks the same squares as the plain version', same === views.length, `${same} of ${views.length} views, ${(tot / views.length).toFixed(0)} squares each`); check('near squares come first', front / pairs > .72, `${(front / pairs * 100).toFixed(0)}% of pairs`);
const run = f => { for (let k = 0; k < 6; k++) for (const v of views) f(v); globalThis.gc?.(); const t0 = performance.now(), m0 = process.memoryUsage().heapUsed; for (let k = 0; k < 10; k++) for (const v of views) f(v); return [(performance.now() - t0) / 10 / views.length, (process.memoryUsage().heapUsed - m0) / 10 / views.length]; }, [a, am] = run(v => tree.pick(out, T, v.eye, v.hy, v.F, v.fr, v.K, v.leaf, v.near, 1e9, 14)), [b, bm] = run(v => plain(v.eye, v.hy, v.F, v.fr, v.K, v.leaf, v.near, 14));
check('and is much quicker', a < b * .5, `${a.toFixed(3)} ms against ${b.toFixed(3)} ms, ${(am / 1024).toFixed(1)} kB of rubbish`);
// Extreme sculpted terrain (deep canyon & tall spire) must remain unculled at riding pad = 14 after incremental update
const hasCell = (n, x, z) => { for (let i = 0; i < n; i++) { const o = i * 4, qx = out[o], qz = out[o + 1], qs = out[o + 2]; if (x >= qx && x <= qx + qs && z >= qz && z <= qz + qs) return true; } return false; };
const scRect = [472, 984, 552, 1064];
for (let j = scRect[1]; j <= scRect[3]; j++) for (let i = scRect[0]; i <= scRect[2]; i++) {
  const x = i + .5 - 512, z = j + .5 - 1024;
  if (Math.hypot(x + 12, z) < 24) T.play[j * PW + i] -= 140 * (1 - Math.hypot(x + 12, z) / 24);
  if (Math.hypot(x - 20, z) < 16) T.play[j * PW + i] += 140 * (1 - Math.hypot(x - 20, z) / 16);
}
tree.update(T, scRect);
const camC = new THREE.PerspectiveCamera(62, 1.78, .12, 60000);
camC.position.set(-12, T.ground(-12, 6) + 2, 6); camC.lookAt(-12, T.ground(-12, -2), -2); camC.updateMatrixWorld(); camC.updateProjectionMatrix();
const frC = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camC.projectionMatrix, camC.matrixWorldInverse));
const nInc = tree.pick(out, T, camC.position, T.ground(-12, 6), { x: -12, z: 0 }, frC, 2.6, 16, 1, 1e9, 14);
const incList = Array.from({ length: nInc }, (_, i) => [...out.subarray(i * 4, i * 4 + 4)].join()).sort().join('|');
check('keeps deep sculpted canyon floor in view', hasCell(nInc, -12, 0), `${nInc} squares`);
tree.clear();
const nFull = tree.pick(out, T, camC.position, T.ground(-12, 6), { x: -12, z: 0 }, frC, 2.6, 16, 1, 1e9, 14);
const fullList = Array.from({ length: nFull }, (_, i) => [...out.subarray(i * 4, i * 4 + 4)].join()).sort().join('|');
check('incremental update matches full rebuild', incList === fullList, `${nInc} vs ${nFull} squares`);
const camS = new THREE.PerspectiveCamera(62, 1.78, .12, 60000);
camS.position.set(20, T.ground(20, 0) - 20, 32); camS.lookAt(20, T.ground(20, 0), 0); camS.updateMatrixWorld(); camS.updateProjectionMatrix();
const frS = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camS.projectionMatrix, camS.matrixWorldInverse));
const nSpire = tree.pick(out, T, camS.position, T.ground(20, 32), { x: 20, z: 0 }, frS, 2.6, 16, 1, 1e9, 14);
check('keeps tall sculpted spire peak in view', hasCell(nSpire, 20, 0), `${nSpire} squares`);
if (bad) process.exit(1);
