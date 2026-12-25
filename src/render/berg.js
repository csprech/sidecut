// The shapes of icebergs. Ice breaks along flat faces, so a berg is a lump cut by planes: one or two blocks grown together, each what is left between its cuts. Then the sea and the sun work on it: a notch at the waterline, runnels down the walls, small dents.
// Every shape is about one wide and one high; the mesh is stretched to the size of the berg. aInfo: x how much it lies level and carries snow, y how much it is a hollow or below the water (dense blue ice)
import * as THREE from 'three';
import { clamp, smooth, rng, noise } from '../util.js';

const unit = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
// planes: [normal, distance from the middle at the waterline]. The nearest one along the way out is the wall
const reach = (P, d) => { let r = 9; for (const [n, k] of P) { const c = n[0] * d[0] + n[1] * d[1] + n[2] * d[2]; if (c > 1e-3) r = Math.min(r, k / c); } return r; };
const block = (R, sides, wide, lean, tops) => { const P = [], a0 = R() * 6.28; for (let i = 0; i < sides; i++) { const a = a0 + (i + (R() - .5) * .7) / sides * 6.283, up = lean[0] + (lean[1] - lean[0]) * R(); P.push([unit(Math.cos(a), up, Math.sin(a)), wide * (.82 + .3 * R())]); } for (const [tilt, h] of tops) { const a = R() * 6.28; P.push([unit(Math.cos(a) * tilt, 1, Math.sin(a) * tilt), h]); } return P; };

export function bergGeo(kind, seed) {
  const R = rng(seed * 7919 + kind.length * 101), blocks = kind === 'tab' ? [block(R, 10, .9, [-.02, .05], [[.03, 1], [.07, 1.04]])] : kind === 'spire' ? [block(R, 7, .92, [.1, .55], [[.35, .42], [.5, .5]]), block(R, 6, .5, [.1, .45], [[.9, .72], [.55, .95], [1.6, .9]])] : [block(R, 7, .9, [.05, .5], [[.25, .85], [.6, .9], [.7, 1]])];
  const N = kind === 'growler' ? 20 : 44, tall = kind === 'growler' ? .06 : .03, el = []; for (const a of kind === 'growler' ? [-38, -16, -4, 4, 14, 26, 40, 56, 74] : [-38, -16, -5, 0, 4, 9, 16, 24, 32, 40, 48, 57, 66, 78]) el.push(a * Math.PI / 180);
  const at = (i, e) => { const a = i / N * 6.2832, c = Math.cos(e), d = [Math.cos(a) * c, Math.sin(e), Math.sin(a) * c]; let r = 0; for (const b of blocks) r = Math.max(r, reach(b, d)); const y = d[1] * r, wall = 1 - smooth(.35, .8, e), run = noise(Math.cos(a) * 5 + seed, Math.sin(a) * 5 + y * .8), dent = noise(d[0] * 3.1 + seed * 3, d[1] * 3.1 + d[2] * 2.7);
    r *= 1 + run * tall * 1.6 * wall + dent * tall; const k = y > -.06 && y < .1 ? 1 - .05 * smooth(.1, .03, y) * smooth(-.06, 0, y) : 1; return [d[0] * r * k, y, d[2] * r * k]; };
  const V = el.map(e => Array.from({ length: N }, (_, i) => at(i, e))), top = at(0, Math.PI / 2); let H = top[1], W = 0; for (const r of V) for (const p of r) { H = Math.max(H, p[1]); if (p[1] > -.1) W = Math.max(W, Math.hypot(p[0], p[2])); } const fit = p => [p[0] / W, p[1] / H, p[2] / W], G = V.map(r => r.map(fit)), T = fit(top);
  // faces, and a normal for every corner that takes in only the faces that lie about the same way: cuts stay sharp, dents are round
  const F = [], tri = (a, b, c) => { const [A, B, C] = [a, b, c].map(k => k < 0 ? T : G[k / N | 0][k % N]), u = [0, 1, 2].map(i => B[i] - A[i]), v = [0, 1, 2].map(i => C[i] - A[i]); F.push({ k: [a, b, c], p: [A, B, C], n: [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] }); };
  for (let j = 0; j < G.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N, c = b + N, d = a + N; tri(a, c, b); tri(a, d, c); } for (let i = 0, j = (G.length - 1) * N; i < N; i++) tri(j + i, -1, j + (i + 1) % N);
  const by = new Map(); for (const f of F) for (const k of f.k) { let l = by.get(k); if (!l) by.set(k, l = []); l.push(f); } const pos = [], nrm = [], info = [];
  for (const f of F) { const L = Math.hypot(...f.n) || 1; f.k.forEach((k, i) => { const s = [0, 0, 0]; for (const g of by.get(k)) { const M = Math.hypot(...g.n) || 1; if ((g.n[0] * f.n[0] + g.n[1] * f.n[1] + g.n[2] * f.n[2]) / (L * M) > .86) for (let q = 0; q < 3; q++) s[q] += g.n[q]; } const l = Math.hypot(...s) || 1, p = f.p[i], dent = clamp(.5 - noise(p[0] * 2.3 + seed, p[1] * 1.7 + p[2] * 2.3) * .9); pos.push(...p); nrm.push(s[0] / l, s[1] / l, s[2] / l); info.push(smooth(.62, .9, s[1] / l) * smooth(.12, .25, p[1]), clamp(.55 * dent + (p[1] < .12 ? .4 : 0))); }); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 2)); return g;
}
