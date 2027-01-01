// Rider and board. The body is a scanned person (assets/rider, see tools/human): real face, and clothes that were draped over it with a cloth solver in many
// sizes and poses. Here the chosen sizes are blended into one mesh; the graphics card bends it, takes the folds of the nearest poses, and adds how far loose cloth is off (cloth.js).
import * as THREE from 'three';
import { G, material, fsq, pass } from './shaders.js';
import { clamp, lerp, smooth } from '../util.js'; import { DYE, wearing, BODY, FABRIC } from './clothes.js';
import { png16 } from '../world.js'; import { J, H } from '../pose.js'; import { BONES, BI, Rig } from '../skeleton.js'; import { Cloth, spot, AROUND, TALL } from './cloth.js'; import { Stuck } from './stuck.js'; import { BOARDS, BOARD, boardGeo, bindings, fittings } from './boardMesh.js';
export { BOARDS }; const V = (x, y, z) => new THREE.Vector3(x, y, z);

import { PackMotion, packHardware, anchorStraps, fitPack } from './pack.js';
import { finishGear, raiseHood } from './gear.js';
import { morphFemale, buildFemaleHair } from './female.js';
import { Extras, Swing } from './extras.js';
let KIT = null; // the unpacked file, stored as a lossless picture: every part with its quads, weights and shapes
const COARSE = { slim: 1, wide: 1, short: 1, long: 1 };
class Piece { // garments: the first n0 points are a coarse net, the others lie between those (`up`: between which)
  constructor(p, buf, o) {
    const n = p.n, u8 = (k, m = n) => p[k] === undefined ? null : new Uint8Array(buf, o + p[k], m), rigged = p.wi !== undefined; this.n = n; this.n0 = p.n0 || n; this.keys = rigged ? p.shapes : { ...p.shapes, uv: p.uv }; this.buf = buf; this.o = o; this.made = {}; this.quads = new Uint16Array(buf, o + p.quads, p.f * 4); this.quads0 = p.n0 ? new Uint16Array(buf, o + p.quads0, p.f0 * 4) : null;
    this.ao = new Uint8Array(buf, o + p.ao); this.gap = u8('gap'); this.mat = u8('mat'); this.near = p.near === undefined ? null : new Uint16Array(buf, o + p.near, n); this.nor = p.nor === undefined ? null : new Int16Array(buf, o + p.nor, n * 3); this.uv = rigged && p.uv !== undefined ? new Uint16Array(buf, o + p.uv, n * 2) : null; this.wi = new Uint8Array(n * 4); this.ww = new Uint8Array(n * 4);
    if (rigged) { const a = u8('wi', n * 4), b = u8('ww', n * 4); for (let c = 0; c < 4; c++) for (let i = 0; i < n; i++) { this.wi[i * 4 + c] = a[c * n + i]; this.ww[i * 4 + c] = b[c * n + i]; } }
    if (p.n0) { // four small quads in a row make a big one: its corners are the parents of the points between them
      const n0 = p.n0, up = this.up = new Uint16Array((n - n0) * 4), cnt = new Uint8Array(n - n0), Q = this.quads; for (let f = 0; f < Q.length; f += 4) { let a = 0; for (let j = 0; j < 4; j++) if (Q[f + j] < n0) a = Q[f + j]; for (let j = 0; j < 4; j++) { const i = Q[f + j] - n0; if (i < 0) continue; let has = false; for (let c = 0; c < cnt[i]; c++) has ||= up[i * 4 + c] === a; if (!has) up[i * 4 + cnt[i]++] = a; } }
      for (let i = 0; i < cnt.length; i++) if (cnt[i] === 2) { up[i * 4 + 2] = up[i * 4]; up[i * 4 + 3] = up[i * 4 + 1]; }
    }
  }
  shape(k) { // points in metres, worked out when first asked for
    if (this.made[k]) return this.made[k]; const n = COARSE[k] ? this.n0 : this.n, n0 = Math.min(n, this.n0), b = new Uint8Array(this.buf, this.o + this.keys[k], n * 6), a = new Int32Array(n * 3), hi = n * 3, u = this.up;
    for (let c = 0; c < 3; c++) { const s = c * n; let v = 0; for (let i = 0; i < n0; i++) a[i * 3 + c] = v = v + b[s + i] + b[hi + s + i] * 256 - 32768; for (let i = n0; i < n; i++) { const j = (i - n0) * 4; a[i * 3 + c] = b[s + i] + b[hi + s + i] * 256 - 32768 + ((a[u[j] * 3 + c] + a[u[j + 1] * 3 + c] + a[u[j + 2] * 3 + c] + a[u[j + 3] * 3 + c]) >> 2); } }
    const f = new Float32Array(n * 3); for (let i = 0; i < f.length; i++) f[i] = a[i] / 16000; return this.made[k] = f;
  }
  spread(a, w = 3) { // a value per coarse point on the fine net, evened out
    const o = new Float32Array(this.n * w), n0 = this.n0, u = this.up; o.set(a.subarray(0, n0 * w)); for (let i = n0; i < this.n; i++) { const j = (i - n0) * 4; for (let c = 0; c < w; c++) o[i * w + c] = (o[u[j] * w + c] + o[u[j + 1] * w + c] + o[u[j + 2] * w + c] + o[u[j + 3] * w + c]) * .25; } return this.even(o, this.quads, w, 2);
  }
  even(o, Q, w, times) {
    const n = o.length / w, c = new Uint8Array(n), s = new Float32Array(o.length); for (const i of Q) c[i] += 2; const on = []; for (let i = 0; i < n; i++) if (c[i]) on.push(i);
    for (let t = 0; t < times; t++) { for (const i of on) for (let k = 0; k < w; k++) s[i * w + k] = 0; for (let i = 0; i < Q.length; i += 4) for (let j = 0; j < 4; j++) { const a = Q[i + j] * w, b = Q[i + (j + 1) % 4] * w, d = Q[i + (j + 3) % 4] * w; for (let k = 0; k < w; k++) s[a + k] += o[b + k] + o[d + k]; } for (const i of on) for (let k = 0; k < w; k++) o[i * w + k] = o[i * w + k] * .5 + s[i * w + k] / c[i] * .5; } return o;
  }
}
export async function loadRider() {
  if (KIT) return KIT;
  const [buf, face, faceF] = await Promise.all([
    png16('./assets/rider/rider.png').then(p => p.a.buffer),
    new THREE.TextureLoader().loadAsync('./assets/rider/head.webp'),
    new THREE.TextureLoader().loadAsync('./assets/rider/head_f.webp').catch(() => null),
  ]);
  face.colorSpace = THREE.SRGBColorSpace; face.flipY = false; face.anisotropy = 8;
  if (faceF) { faceF.colorSpace = THREE.SRGBColorSpace; faceF.flipY = false; faceF.anisotropy = 8; }
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), parts = {}; for (const [k, p] of Object.entries(h.parts)) parts[k] = new Piece(p, buf, 4 + n);
  for (const k of ['jacket', 'pants']) { const p = parts[k], Q = p.quads, s = new Float32Array(p.n), c = new Uint8Array(p.n); for (const i of Q) c[i] += 2; for (let b = 0; b < 4; b++) { const a = p.ao.subarray(b * p.n, (b + 1) * p.n); s.fill(0); for (let i = 0; i < Q.length; i++) s[Q[i]] += a[Q[i - i % 4 + (i + 1) % 4]] + a[Q[i - i % 4 + (i + 3) % 4]]; for (let i = 0; i < p.n; i++) if (c[i]) a[i] = Math.max(a[i], s[i] / c[i] * .85); } } // a fold that goes through itself had points without any light, which looked like holes
  if (h.bones.join() !== BONES.join()) throw Error('the rider file belongs to another skeleton');
  finishGear(parts); anchorStraps(parts.straps, parts.bag); parts.pulls = packHardware(parts.bag);
  return KIT = { parts, face, faceF: faceF || face, poses: h.poses };
}
// Puts a garment into one of the poses it was draped in: where every point is, and the frame the cloth has there (the shader has the same sum)
function posed(P, d, p, M, n) {
  const o = new Float32Array(n * 3), R = new Float32Array(n * 9), B = new Float32Array(12); for (let i = 0; i < n; i++) {
    B.fill(0); for (let j = 0; j < 4; j++) { const w = p.ww[i * 4 + j] / 255, m = p.wi[i * 4 + j] * 12; if (w) for (let k = 0; k < 12; k++) B[k] += M[m + k] * w; }
    let ax = B[0], ay = B[4], az = B[8], l = 1 / Math.sqrt(ax * ax + ay * ay + az * az); ax *= l; ay *= l; az *= l; let zx = ay * B[9] - az * B[5], zy = az * B[1] - ax * B[9], zz = ax * B[5] - ay * B[1]; l = 1 / Math.sqrt(zx * zx + zy * zy + zz * zz); zx *= l; zy *= l; zz *= l; const yx = zy * az - zz * ay, yy = zz * ax - zx * az, yz = zx * ay - zy * ax, r = i * 9;
    R[r] = ax; R[r + 1] = ay; R[r + 2] = az; R[r + 3] = yx; R[r + 4] = yy; R[r + 5] = yz; R[r + 6] = zx; R[r + 7] = zy; R[r + 8] = zz; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], u = d ? d[i * 3] : 0, v = d ? d[i * 3 + 1] : 0, w = d ? d[i * 3 + 2] : 0;
    o[i * 3] = B[0] * x + B[1] * y + B[2] * z + B[3] + ax * u + yx * v + zx * w; o[i * 3 + 1] = B[4] * x + B[5] * y + B[6] * z + B[7] + ay * u + yy * v + zy * w; o[i * 3 + 2] = B[8] * x + B[9] * y + B[10] * z + B[11] + az * u + yz * v + zz * w;
  } return [o, R];
}
const faced = (P, d, p, M, n, Q) => { const [o, R] = posed(P, d, p, M, n), N = normals(o, Q); for (let i = 0; i < n; i++) { const x = N[i * 3], y = N[i * 3 + 1], z = N[i * 3 + 2], r = i * 9; N[i * 3] = R[r] * x + R[r + 1] * y + R[r + 2] * z; N[i * 3 + 1] = R[r + 3] * x + R[r + 4] * y + R[r + 5] * z; N[i * 3 + 2] = R[r + 6] * x + R[r + 7] * y + R[r + 8] * z; } return N; };
function normals(P, Q, weld) {
  const N = new Float32Array(P.length); for (let i = 0; i < Q.length; i += 4) {
    const a = Q[i] * 3, b = Q[i + 1] * 3, c = Q[i + 2] * 3, d = Q[i + 3] * 3, t = c === d, e = t ? b : c, f = t ? a : b, g = t ? c : d, ux = P[e] - P[a], uy = P[e + 1] - P[a + 1], uz = P[e + 2] - P[a + 2], vx = P[g] - P[f], vy = P[g + 1] - P[f + 1], vz = P[g + 2] - P[f + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z; if (!t) { N[d] += x; N[d + 1] += y; N[d + 2] += z; }
  }
  if (weld) { const M = {}; for (let i = 0; i < P.length; i += 3) (M[Math.round(P[i] * 8e3) + ',' + Math.round(P[i + 1] * 8e3) + ',' + Math.round(P[i + 2] * 8e3)] ||= []).push(i); for (const g of Object.values(M)) if (g.length > 1) { const s = [0, 0, 0]; for (const i of g) for (let k = 0; k < 3; k++) s[k] += N[i + k]; for (const i of g) for (let k = 0; k < 3; k++) N[i + k] = s[k]; } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.sqrt(N[i] * N[i] + N[i + 1] * N[i + 1] + N[i + 2] * N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N;
}
// Sizes are shifts from the usual one: how wide and how long, each between its two ends
const USUAL = { jacket: [.74, .5], pants: [.86, .6] };
function sized(k, w, l, fine) {
  const p = KIT.parts[k], [w0, l0] = USUAL[k], o = new Float32Array(p.n0 * 3), add = (a, t) => { if (t > .002) { const s = p.shape(a); for (let i = 0; i < o.length; i++) o[i] += s[i] * t; } }; w = clamp(w); l = clamp(l); add('slim', (w0 - w) / w0); add('wide', (w - w0) / (1 - w0)); add('short', (l0 - l) / l0); add('long', (l - l0) / (1 - l0));
  const d = fine ? p.spread(o) : o, b = p.shape('base'); for (let i = 0; i < d.length; i++) d[i] += b[i]; return d;
}
// The net is too wide for the sharp back of a fold in stiff cloth. Lean every normal away from the average round it, and put a little shade in the valleys: how far a point lies under that average. Worked out on the coarse net, once per outfit.
function crisp(p, P, D, N, m, k) {
  const n0 = p.n0, A = new Float32Array(n0 * 6), o = new Float32Array(n0 * 4), out = new Float32Array(m * 3), shade = new Float32Array(m), at = (i, c) => P[i * 3 + c] + (D ? D[i * 3 + c] : 0); for (let i = 0; i < n0; i++) for (let c = 0; c < 3; c++) { A[i * 6 + c] = N[i * 3 + c]; A[i * 6 + 3 + c] = at(i, c); } p.even(A, p.quads0, 6, 3);
  for (let i = 0; i < n0; i++) { let h = 0; for (let c = 0; c < 3; c++) { o[i * 4 + c] = (N[i * 3 + c] - A[i * 6 + c]) * k; h += (at(i, c) - A[i * 6 + 3 + c]) * N[i * 3 + c]; } o[i * 4 + 3] = 1 + clamp(h / .005, -1, .3) * .28; } const f = m > n0 ? p.spread(o, 4) : o;
  for (let i = 0; i < m; i++) { let l = 0; for (let c = 0; c < 3; c++) { const v = out[i * 3 + c] = N[i * 3 + c] + f[i * 4 + c]; l += v * v; } l = 1 / (Math.sqrt(l) || 1); for (let c = 0; c < 3; c++) out[i * 3 + c] *= l; shade[i] = f[i * 4 + 3]; } return [out, shade];
}
const lin = h => { const c = new THREE.Color(h); return V(c.r, c.g, c.b); };

function wordmark() { // the game's own name, for the helmet, jacket, goggle strap and base
  const c = document.createElement('canvas'); c.width = 1024; c.height = 176; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8;
  const draw = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 176); g.fillStyle = '#fff'; g.font = '700 190px Heros, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText('SIDECUT').width; g.translate(512, 96); g.scale(980 / w, 1); g.fillText('SIDECUT', 0, 0); t.needsUpdate = true; };
  draw(); document.fonts?.load('700 100px Heros').then(draw, () => { }); return t;
}
// Print for accessories: ten figures for a race bib above, and the two sides of a lift pass below
function tags() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8;
  const type = (s, x, y, h, w, col, al = 'center') => { g.save(); g.fillStyle = col; g.font = `700 ${h}px Heros, Helvetica, Arial, sans-serif`; g.textBaseline = 'middle'; g.textAlign = al; const k = w ? w / g.measureText(s).width : 1; g.translate(x, y); g.scale(k, 1); g.fillText(s, 0, 0); g.restore(); };
  const draw = () => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512); for (let i = 0; i < 10; i++) type(String(i), (i + .5) * 102.4, 138, 318, i === 1 ? 62 : 90, '#fff');
    const bars = (x, y, w, h) => { let a = 7; for (let q = 0; q < w;) { a = (a * 73 + 41) % 101; const b = 1 + a % 3; g.fillStyle = '#111'; g.fillRect(x + q, y, b, h); q += b + 1 + a % 2; } };
    // front: dawn over three ridges
    const sky = g.createLinearGradient(0, 256, 0, 400); sky.addColorStop(0, '#173a5e'); sky.addColorStop(.55, '#e2764a'); sky.addColorStop(1, '#f6c98a'); g.fillStyle = sky; g.fillRect(0, 256, 160, 256); g.fillStyle = '#fbe7c0'; g.beginPath(); g.arc(112, 344, 15, 0, 7); g.fill();
    for (const [y, a, col, k] of [[372, 30, '#5e4a6d', 1.3], [390, 24, '#33415f', 2.1], [408, 16, '#16243c', 3.7]]) { g.fillStyle = col; g.beginPath(); g.moveTo(0, 440); for (let x = 0; x <= 160; x += 4) g.lineTo(x, y - a * Math.abs(Math.sin(x * .031 * k + k)) - a * .4 * Math.abs(Math.sin(x * .083 * k))); g.lineTo(160, 440); g.fill(); }
    g.fillStyle = '#f2efe8'; g.fillRect(0, 424, 160, 88); type('SIDECUT', 80, 290, 30, 126, '#fff'); type('ALL MOUNTAIN', 80, 311, 12, 126, '#fff'); type('DAY PASS', 12, 440, 17, 86, '#15161a', 'left'); type('ADULT', 148, 440, 11, 38, '#c0392b', 'right'); type('OPENING TO LAST CHAIR', 12, 457, 8.5, 0, '#5b5d63', 'left'); bars(12, 468, 136, 26); type('0 4 1 7   2 2 8 9   5 5 0 3', 80, 502, 9, 120, '#333');
    // back: the small print
    g.fillStyle = '#eceae3'; g.fillRect(160, 256, 160, 256); g.fillStyle = '#15161a'; g.fillRect(160, 278, 160, 30); type('SIDECUT', 240, 336, 22, 96, '#15161a'); for (let i = 0; i < 13; i++) { g.fillStyle = '#8b8d92'; g.fillRect(174, 362 + i * 8.5, 132 - (i * 37) % 46, 2.4); } type('SKI PATROL', 240, 490, 14, 100, '#c0392b'); t.needsUpdate = true;
  }; draw(); document.fonts?.load('700 100px Heros').then(draw, () => { }); return t;
}
const NAMES = [...J, ...H], SEWN = [0, 1, 6, 9, 10, 13], ARMS = BONES.map(b => /^(up|fore|hand)/.test(b) ? 1 : 0), CREW = ['helm', 'hat', 'gog', 'audio', 'cam', 'clip', 'hip', 'carry', 'lace'];
// The part of the jacket under a race bib. Its edge is cut in the shader, see bibEdge in clothes.js
function bibPiece(p, fine) {
  const L = p.shape('L'), Q = fine ? p.quads : p.quads0, to = new Map(), from = [], quads = [], in_ = i => { let a = 0; for (let c = 0; c < 4; c++) a += ARMS[p.wi[i * 4 + c]] * p.ww[i * 4 + c]; return a < 190 && L[i * 3 + 1] > .915 && L[i * 3 + 1] < 1.56 && Math.abs(L[i * 3]) < .19; };
  for (let i = 0; i < Q.length; i += 4) { const q = Q.subarray(i, i + 4); if (!q.every(in_)) continue; for (const j of q) { let k = to.get(j); if (k === undefined) { to.set(j, k = from.length); from.push(j); } quads.push(k); } }
  const low = []; for (let i = 0; i < p.quads0.length; i += 4) { const q = Array.from(p.quads0.subarray(i, i + 4), j => to.get(j)); if (!q.includes(undefined)) low.push(...q); } // what shadows and riders far away are drawn from
  return { n: from.length, n0: from.length, from, quads: new Uint16Array(quads), quads0: new Uint16Array(low) };
}
// A hood that is down lies on the lid of the pack, instead of inside it: what would hang behind the lid is gathered on top of it.
function hoodOver({ P, D }, dy) {
  const lid = 1.522 + dy; for (let i = 0; i < P.length; i += 3) { const t = smooth(-.085, -.125, P[i + 2]) * smooth(.165, .13, Math.abs(P[i])); if (!t) continue; const low = Math.max(0, lid - P[i + 1]); P[i + 1] += t * low * .84; for (const d of D) { d[i] *= 1 - t; d[i + 1] *= 1 - t; d[i + 2] *= 1 - t; } }
}
const loosened = (B, d) => { const P = new Float32Array(B); for (let i = 0; i < P.length; i += 3) { const x = P[i], z = P[i + 2] - .005, r = Math.hypot(x, z) || 1; P[i] += x / r * d; P[i + 2] += z / r * d; } return P; }; // the neck warmer sits outside the collar, and inside a hood that is up
export class RiderMesh {
  constructor(engine, setup, like, veil = s => s) { // like: another rider whose cloth picture and lettering are used again. veil: a change to how it is drawn, see peerMesh.js
    this.e = engine; this.rig = new Rig(); this.t = -1; this.cloth = new Cloth(); this.pack = new PackMotion(); this.hung = new Swing(); this.air = [0, 0, 0]; this.stuck = new Stuck(); this.lung = 0; this.puffed = 0; this.was = V(1e9); this.mix = Array.from({ length: 5 }, () => [1, 0, 0, 0]);
    const ct = this.ct = new THREE.DataTexture(new Uint16Array(AROUND * TALL * 4), AROUND, TALL, THREE.RGBAFormat, THREE.HalfFloatType); ct.wrapS = THREE.RepeatWrapping; ct.minFilter = ct.magFilter = THREE.LinearFilter; ct.needsUpdate = true;
    const f = like ? { texture: like.u.uWeave.value } : new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 }), fm = like ? null : fsq(FABRIC, {});
    this.u = { uPack: { value: this.pack.offset }, uPull: { value: this.pack.pulls }, uHang: { value: this.hung.turn }, uKit: { value: new THREE.Vector4() }, uX: { value: [V(), V(), V()] }, uTag: { value: like ? like.u.uTag.value : tags() }, uCuff: { value: false }, uB: { value: this.rig.M }, uSkirt: { value: this.rig.skirt }, uSnow: { value: this.stuck.a }, uLeg: { value: new THREE.Vector4() }, uArm: { value: V() }, uHem: { value: .8 }, uFace: { value: KIT.face }, uHair: { value: V() }, uC: { value: Array.from({ length: 11 }, () => V()) }, uC2: { value: V() }, uHood: { value: V() }, uTrim: { value: V() }, uWear: { value: new THREE.Vector4() }, uFab: { value: new THREE.Vector4() }, uWord: { value: like ? like.u.uWord.value : wordmark() }, uCloth: { value: ct }, uThigh: { value: [new THREE.Matrix4(), new THREE.Matrix4()] }, uWeave: { value: f.texture }, uFlap: { value: 0 }, uDust: { value: 0 }, uCold: { value: .5 }, uFill: { value: .3 }, uTime: G.uTime, uMidH: G.uMidH }; const mat = defines => material({ ...BODY, frag: veil(BODY.frag), defines, side: THREE.DoubleSide, uniforms: this.u }); this.mats = [[{ SEWN: 1 }, { GEAR: 1 }].map(mat), mat({ SEWN: 1, GEAR: 1 })]; // cloth and gear apart, which is quicker to draw; and in one go for Low, which is quicker to hand over
    this.dep = new THREE.ShaderMaterial({ defines: { CAST: 1 }, vertexShader: BODY.vert, fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }', uniforms: this.u, side: THREE.DoubleSide }); this.body = new THREE.Mesh(new THREE.BufferGeometry(), this.mats[0]); this.body.frustumCulled = false; engine.scene.add(this.body); this.bc = engine.caster(this.body, this.dep, 2);
    this.bu = { uArt: { value: null }, uCustom: { value: false }, uFill: this.u.uFill, uBend: { value: V() }, uA: { value: V() }, uBB: { value: V() }, uCC: { value: V() }, uBinding: { value: V() }, uKind: { value: 0 }, uWall: { value: V() }, uExtra: { value: V() }, uStomp: { value: new THREE.Vector4() }, uMetal: { value: 0 }, uCake: { value: .45 }, uWord: this.u.uWord }; this.bmat = material({ ...BOARD, frag: veil(BOARD.frag), uniforms: this.bu }); this.board = new THREE.Mesh(new THREE.BufferGeometry(), this.bmat); this.board.frustumCulled = false; this.board.matrixAutoUpdate = false; engine.scene.add(this.board);
    this.bdep = new THREE.ShaderMaterial({ vertexShader: BOARD.vert, fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }', uniforms: this.bu, side: THREE.DoubleSide }); this.dc = engine.caster(this.board, this.bdep, 2); this.v = {}; for (const k of NAMES) this.v[k] = V(); this.worn = setup;
    const r = engine.r, build = (m, s) => r.compile(m, engine.cam, s); this.begin = () => { this.begin = null; this.style(this.worn); r.setRenderTarget(fm ? f : engine.main); if (fm) build(new THREE.Mesh(new THREE.BufferGeometry(), fm), engine.scene); build(this.body, engine.scene); build(this.board, engine.scene); build(this.bc.m, engine.shadowScene); build(this.dc.m, engine.shadowScene); r.setRenderTarget(null); }; queueMicrotask(() => this.begin?.()); // dressed once the graphics settings are known, and the driver builds the shaders while the mountain loads
    if (fm) this.weave = () => { pass(r, fm, f); r.setRenderTarget(null); fm.dispose(); this.weave = null; };
  }
  boardArt(canvas) {
    const u = this.bu;
    u.uArt.value?.dispose();
    u.uCustom.value = !!canvas;
    u.uArt.value = null;
    if (!canvas) return;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    u.uArt.value = tex;
  }
  style(s) {
    this.worn = s; const w = wearing(s), fine = this.fine = this.e.q.cloth !== 0, cut = [w.body, w.hair, w.jw, w.jl, w.pw, w.pl, w.top, w.head, w.strap, w.hands, w.pack, w.mask, fine, w.clip === 3, ...CREW.map(k => w[k])].join(); if (cut !== this.cut) { this.cut = cut; this.sculpt(w, fine); this.mat = this.body.material = this.mats[fine ? 0 : 1]; }
    const c = w.c;
    this.u.uFace.value = w.body && KIT.faceF ? KIT.faceF : KIT.face;
    this.u.uHair.value.copy(lin(c[DYE.hair]));
    this.u.uC.value.forEach((v, i) => v.copy(lin(c[i])));
    if (w.head === 1) this.u.uC.value[DYE.helmet].copy(lin(c[DYE.beanie]));
    this.u.uHood.value.copy(lin(c[DYE.hood]));
    this.u.uTrim.value.copy(lin(c[DYE.trim]));
    [DYE.extra, DYE.hip, DYE.bib].forEach((k, i) => this.u.uX.value[i].copy(lin(c[k])));
    this.u.uKit.value.set(w.metal, w.lens, w.num, 0);
    this.u.uC2.value.copy(lin(c[DYE.pattern]));
    const binding = this.bu.uBinding.value;
    if (c[DYE.bindings]) binding.copy(lin(c[DYE.bindings]));
    else binding.setScalar(-1);
    this.u.uWear.value.set(w.top, w.pat, w.legs, w.head); this.u.uFab.value.set(w.top === 2 ? 2 : w.shell, w.cloth, w.mask, w.pack); this.cloth.fabric(this.u.uFab.value.x, w.cloth);
    const b = BOARDS[s.boardGfx] || BOARDS[4]; this.bu.uA.value.copy(lin(b.a)); this.bu.uBB.value.copy(lin(b.b)); this.bu.uCC.value.copy(lin(b.c)); this.bu.uKind.value = b.k;
    this.bu.uMetal.value = w.metal; this.bu.uExtra.value.copy(lin(c[DYE.extra])); const st = lin(c[DYE.stomp]); this.bu.uStomp.value.set(st.x ?? st.r, st.y ?? st.g, st.z ?? st.b, w.stomp); if (c[DYE.wall]) this.bu.uWall.value.copy(lin(c[DYE.wall])); else this.bu.uWall.value.setScalar(-1);
    const key = [s.angF, s.angB, s.goofy, w.bind, w.back, w.stomp, w.nose, w.leash].join(); if (key !== this.bk) { this.bk = key; const G = boardGeo(), B = KIT.parts.binding; bindings(G, B, B.normal ||= normals(B.shape('base'), B.quads), s.angF ?? 15, s.angB ?? -12, s.goofy, w); fittings(G, w); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.N, 3)); g.setAttribute('rm2', new THREE.Float32BufferAttribute(G.R, 4)); g.setIndex(G.X); this.board.geometry.dispose(); this.board.geometry = g; this.dc.m.geometry = g; }
  }
  sculpt(w, fine) { for (const _ of this.sewing(w, fine)); }
  *sewing(w, fine) { // in small steps, because a friend who arrives while you ride is dressed between your pictures. Dress the rider: blend the draped sizes, let hood and pack sit on the jacket, and lay everything out as one mesh
    const K = KIT.parts, fem = w.body === 1, memo = new Map(), look = (P, D, p, M, m, Q) => { const k = D || P; if (!memo.has(k)) memo.set(k, faced(P, D, p, M, m, Q)); return memo.get(k); }, cnt = p => fine ? p.n : p.n0, net = p => fine || !p.quads0 ? p.quads : p.quads0, jd = ['half', 'crouch', 'arms'].map(k => K.jacket.shape(k)), jb = K.jacket.shape('base'), cap = w.head === 1, jl = K.jacket.shape('L'), JK = ['half', 'crouch', 'arms'], PK = ['half', 'crouch', 'stand'];
    let jp = sized('jacket', w.jw, w.jl, fine);
    if (fem) jp = morphFemale('jacket', jp, jl, w);
    const hemOf = P => { let y = 0, c = 0; for (let i = 0; i < K.jacket.n0; i++) if (jl[i * 3 + 1] < .815 && Math.abs(jl[i * 3]) < .22) { y += P[i * 3 + 1]; c++; } return y / Math.max(1, c); }, hem = hemOf(jp), hem0 = hemOf(jb);
    const X = new Extras(K, w, ARMS), load = X.press(fine ? jp.subarray(0, K.jacket.n0*3) : jp); let held = null; if (w.pack || load.size) { // straps hold the jacket down, and press its folds flat
      const p = K.jacket, a = new Float32Array(p.n0).fill(1), Q = net(p), R = []; if (w.pack) for (const k of ['bag', 'straps']) for (const i of K[k].near) a[i] = 0; for (const i of load) a[i] = 0; held = p.even(a, p.quads0, 1, 3); if (fine) held = p.spread(held, 1); for (let i = 0; i < Q.length; i += 4) if (Math.min(held[Q[i]], held[Q[i + 2]]) < .97) R.push(Q[i], Q[i + 1], Q[i + 2], Q[i + 3]);
      yield; const press = a => { const f = p.even(new Float32Array(a), R, 3, fine ? 14 : 5); for (let i = 0; i < f.length; i++) { const h = held[i / 3 | 0]; f[i] += (a[i] - f[i]) * smooth(.25, .95, h); } return f; }; jp.set(press(jp)); for (let i = 0; i < 3; i++) { yield; jd[i] = press(jd[i].subarray(0, jp.length)); }
    }
    yield;
    const bootKey = w.lace ? 'laced' : 'boots', handKey = w.hands ? 'gloves' : 'mitts', gaiterKey = w.mask ? 'gaiterdown' : 'gaiterup';
    let pp = sized('pants', w.pw, w.pl, fine), gaiterP = w.mask ? loosened(K.gaiterdown.shape('base'), w.head === 2 ? -.014 : -.004) : null;
    if (fem) { pp = morphFemale('pants', pp, K.pants.shape('L'), w); gaiterP = morphFemale(gaiterKey, gaiterP || K[gaiterKey].shape('base'), null, w); }
    const list = [
      ['jacket', 0, { P: jp, D: jd, poses: JK }],
      ['pants', 1, { P: pp, D: PK.map(k => K.pants.shape(k)), poses: PK }],
      [bootKey, 2, fem ? { P: morphFemale('boots', K[bootKey].shape('base'), K[bootKey].shape('L'), w) } : undefined],
      [handKey, 3, fem ? { P: morphFemale(handKey, K[handKey].shape('base'), null, w) } : undefined],
      ['head', 11, fem ? { P: morphFemale('head', K.head.shape('base'), null, w) } : undefined],
      [gaiterKey, 6, gaiterP ? { P: gaiterP } : {}],
      ['frame', 7, w.gog ? { P: K.frame.bare } : undefined],
      ['lens', 5, w.gog ? { P: K.lens.bare } : undefined]
    ];
    if (fem) {
      const hairPiece = buildFemaleHair(w.hair, w.head, !!w.pack);
      if (hairPiece && hairPiece.n > 0) list.push(['hair', 12, { piece: hairPiece }]);
    }
    if (w.head === 0) {
      if (w.strap === 1) list.push(['strap', 8], ['helmet', 4]);
      else list.push(['strapcap', 8, { P: K.strapcap.tucked }], ['helmet', 4, { ao: K.helmet.exposed }]);
    } else {
      list.push(['strapcap', 8, cap ? {} : { P: K.strapcap.tucked }]);
      if (cap) list.push(['beanie', 4]);
    }
    const ride = (k, base, soft) => { const p = K[k], n = cnt(p), P = new Float32Array(base.subarray(0, n * 3)), D = JK.map(() => new Float32Array(n * 3)), m = [0, 0, 0]; if (soft < 1) for (let i = 0; i < p.n; i++) for (let c = 0; c < 3; c++) m[c] += (jp[p.near[i] * 3 + c] - jb[p.near[i] * 3 + c]) / p.n; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { const j = p.near[i] * 3 + c, o = i * 3 + c; P[o] += soft < 1 ? m[c] : jp[j] - jb[j]; for (let q = 0; q < 3; q++) D[q][o] = jd[q][j] * soft; } if (k === 'straps') { for (let i = 0; i < P.length; i++) P[i] -= base[i]; for (const a of [P, ...D]) p.even(a, net(p), 3, 8); for (let i = 0; i < P.length; i++) P[i] += base[i]; const J = K.jacket, B = J.nb ||= faced(jb, null, J, KIT.poses.ride, J.n0, J.quads0), on = new Float32Array(J.n0), dot = (u, i, v, j, N) => (u[i] - v[j]) * N[j] + (u[i + 1] - v[j + 1]) * N[j + 1] + (u[i + 2] - v[j + 2]) * N[j + 2]; for (let i = 0; i < n; i++) on[p.near[i]] = 1; J.even(on, J.quads0, 1, 4);
      JK.forEach((q, z) => { const N = look(jp, jd[z], J, KIT.poses[q], cnt(J), net(J)), up = new Float32Array(J.n0), d = D[z], g = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const o = i * 3, j = p.near[i] * 3, s = clamp(dot(base, o, jb, j, B), .002, .02), t = (P[o] - jp[j]) * N[j] + (P[o + 1] - jp[j + 1]) * N[j + 1] + (P[o + 2] - jp[j + 2]) * N[j + 2] + dot(d, o, jd[z], j, N); up[j / 3] = Math.max(up[j / 3], Math.min(s - t, .03)); } J.even(up, J.quads0, 1, 4); for (let i = 0; i < n; i++) { const j = p.near[i], u = up[j] / Math.max(on[j], .05); for (let c = 0; c < 3; c++) g[i * 3 + c] = N[j * 3 + c] * u; } p.even(g, net(p), 3, 8); for (let i = 0; i < g.length; i++) d[i] += g[i]; }); } /* webbing does not follow every crease under it, and stays on top */ return { P, D, poses: JK }; };
    yield; if (w.pack) for (let i = 0; i < 3; i++) { look(jp, jd[i], K.jacket, KIT.poses[JK[i]], cnt(K.jacket), net(K.jacket)); yield; }
    const hood = ride('hood', K.hood.shape(w.head === 2 ? 'up' : 'base'), 1); list.push(['hood', 13, w.head === 2 ? raiseHood(K.hood, hood) : hood]);
    if (w.pack) {
      const bag = ride('bag', K.bag.shape('base'), 0), straps = ride('straps', K.straps.shape('base'), 1);
      if (w.head !== 2) hoodOver(hood, bag.P[1] - K.bag.shape('base')[1]);
      list.push(['bag', 10, bag], ['straps', 10, straps], ['pulls', 10, fitPack(K, bag, straps)]);
    }
    if (w.clip === 3) list.push(['bib', 9, { piece: bibPiece(K.jacket, fine) }]);
    let bag = null; for (const e of list) if (e[0] === 'bag') bag = e[2]; if (X.on) { yield; for (const e of X.build({ jp, jd, pp, hem, bag })) { list.push(['extras', 14, e]); yield; } }
    list.sort((a, b) => !SEWN.includes(a[1]) - !SEWN.includes(b[1])); let n = 0, q = 0, q0 = 0, sewn = 0; const low = p => p.quads0 || p.quads; for (const [k, , s] of list) { const p = s?.piece || K[k]; n += cnt(p); q += net(p).length / 4; q0 += low(p).length / 4; } const i16 = () => new Int16Array(n * 4), pos = new Float32Array(n * 3), L0 = new Float32Array(n * 3), normal = i16(), d = [i16(), i16(), i16()], nn = [i16(), i16(), i16()], cl = i16(), wi = new Uint8Array(n * 4), ww = new Uint8Array(n * 4), ms = new Uint8Array(n * 4), X_ = new Uint32Array(q * 6), X0 = fine ? new Uint32Array(q0 * 6) : X_, S = 32767 / .33, dress = [], ARM = ARMS; let o = 0; const lay = (Q, X, x) => { for (let i = 0; i < Q.length; i += 4) { const a = Q[i] + o, b = Q[i + 1] + o, c = Q[i + 2] + o, e = Q[i + 3] + o; X[x++] = a; X[x++] = b; X[x++] = c; if (c !== e) { X[x++] = a; X[x++] = c; X[x++] = e; } } return x; }; let x = 0, x0 = 0;
    for (const [k, id, s = {}] of list) {
      yield;
      if (id === 9) { // points of the jacket once more, which the shader lifts off it as a layer of its own
        const p = s.piece; for (let i = 0; i < p.n; i++) { const a = (o + i) * 4, b = p.from[i] * 4; for (const A of [normal, ...d, ...nn, cl, wi, ww, ms]) for (let c = 0; c < 4; c++) A[a + c] = A[b + c]; ms[a] = 9; for (const A of [pos, L0]) for (let c = 0; c < 3; c++) A[(o + i) * 3 + c] = A[p.from[i] * 3 + c]; }
        x = lay(p.quads, X_, x); sewn = x; if (fine) x0 = lay(p.quads0, X0, x0); o += p.n; continue;
      }
      const p = s.piece || K[k], m = cnt(p), P = s.P || p.shape('base'), Q = net(p), L = p.keys.L !== undefined ? p.shape('L') : p.shape('base'), own = p.nor && !s.D && !s.P, N = own ? p.nor : s.D ? look(P, null, p, KIT.poses.ride, m, Q) : normals(P, Q, id === 11), nk = own ? 1 : 32767, bare = id === 1 && hem > hem0 + .01, sky = (i, c) => { const a = (s.ao || p.ao)[c * p.n + i]; if (id === 0 && held) return a * (.62 + .38 * held[i]); // shade under the webbing and pack
        if (!bare) return a; const y = P[i * 3 + 1], x = P[i * 3], open = 222 - 130 * Math.max(0, -N[i * 3] * Math.sign(x)); return Math.max(a, lerp(a, open, smooth(hem + .01, hem - .05, y) * smooth(hem0 - .18, hem0 - .06, y))); } /* the shade was worked out under a jacket of the usual length */, draped = k === 'jacket' || k === 'pants'; pos.set(P.subarray(0, m * 3), o * 3); L0.set(L.subarray(0, m * 3), o * 3); wi.set(p.wi.subarray(0, m * 4), o * 4); ww.set(p.ww.subarray(0, m * 4), o * 4);
      const folds = draped && p.quads0, [NC, dip] = folds ? crisp(p, P, null, N, m, .55) : [N];
      for (let i = 0; i < m; i++) { const a = (o + i) * 4; for (let c = 0; c < 3; c++) normal[a + c] = NC[i * 3 + c] * nk; ms[a] = id; ms[a + 1] = p.mat ? p.mat[i] : 0; ms[a + 2] = Math.min(255, sky(i, k === 'hood' && w.head === 2 ? 1 : 0) * (dip ? dip[i] : 1)); }
      if (s.D) for (const [j, D] of s.D.entries()) { yield; let M = look(P, D, p, KIT.poses[s.poses[j]], m, Q), dip = null; if (folds) [M, dip] = crisp(p, P, D, M, m, .55); for (let i = 0; i < m; i++) { const a = (o + i) * 4; for (let c = 0; c < 3; c++) { d[j][a + c] = clamp(D[i * 3 + c], -.33, .33) * S; nn[j][a + c] = M[i * 3 + c] * 32767; } d[j][a + 3] = Math.min(255, draped ? sky(i, j + 1) * (dip ? dip[i] : 1) : ms[a + 2]) / 255 * 32767; } }
      else for (let a = o * 4; a < (o + m) * 4; a += 4) for (const j of [0, 1, 2]) { for (let c = 0; c < 3; c++) nn[j][a + c] = normal[a + c]; d[j][a + 3] = ms[a + 2] / 255 * 32767; } // a part without shapes for the poses keeps its surface in all of them: webbing on the pack had none once the rider went halfway down, and shone white
      yield;
      if (id === 14) for (let i = 0; i < m; i++) { const a = (o + i) * 4; ms[a + 3] = p.grip[i]; for (let j = 0; j < 3; j++) cl[a + j] = Math.round(32767 * p.pivot[i * 4 + j]); }
      if (id === 10) {
        for (let i = 0; i < m; i++) {
          const a = (o + i) * 4;
          ms[a + 3] = p.grip ? p.grip[i] : 255;
          if (p.pivot) for (let j = 0; j < 4; j++) cl[a + j] = Math.round(32767 * p.pivot[i * 4 + j]);
        }
      }
      if (id === 0 || id === 1 || id === 13) { // where it sits on the net of loose cloth, and how much room it has there
        const wide = id === 1 ? w.pw : w.jw, gap = new Float32Array(m), mix = new Float32Array(m), C = new Float32Array(m * 4), W = new Float32Array(m * 4); for (let i = 0; i < m; i++) {
          const a = (o + i) * 4, x0 = L[i * 3], y0 = L[i * 3 + 1], z0 = L[i * 3 + 2]; let u, v, t = 0; if (id === 1) { u = spot('legL', x0, y0, z0); v = spot('legR', x0, y0, z0); t = smooth(.03, -.03, x0); } else if (id === 13) u = v = spot('hood', x0, y0, z0); else { let arm = 0; for (let c = 0; c < 4; c++) arm += ARM[p.wi[i * 4 + c]] * p.ww[i * 4 + c] / 255; u = spot('torso', x0, y0, z0); v = spot(x0 > 0 ? 'armL' : 'armR', x0, y0, z0); t = smooth(.25, .75, arm); }
          C[i * 4] = u[0]; C[i * 4 + 1] = u[1]; C[i * 4 + 2] = v[0]; C[i * 4 + 3] = v[1]; mix[i] = t; let g = p.gap ? p.gap[i] / 255 * .15 * lerp(.45, 1.15, wide) : 0; if (id === 0) { g *= smooth(1.50, 1.41, y0); if (held) g *= held[i]; } if (id === 13) g = w.head === 2 ? .012 : (w.pack ? .014 : .036) * smooth(.02, .12, y0 - 1.50); if (id === 1) g *= smooth(1., .86, y0); gap[i] = clamp(g - .006, 0, .149); for (let c = 0; c < 4; c++) { cl[a + c] = C[i * 4 + c] * 32767; W[i * 4 + c] = p.ww[i * 4 + c] / 255; } nn[0][a + 3] = gap[i] / .15 * 32767; nn[1][a + 3] = t * 32767;
        } yield; dress.push({ P, NN: N, gap, cl: C, mix, wi: p.wi, ww: W, from: 0, to: m });
        if (id === 1) { const H = []; for (const [j, q] of ['ride', ...PK].entries()) { yield; const M = KIT.poses[q], A = posed(P, j ? s.D[j - 1] : null, p, M, m)[0]; H.push(...['thighL', 'thighR'].map((b, leg) => { const B = BI[b], T = M.slice(B * 12, B * 12 + 12), at = new Float32Array(m * 3), w = new Float32Array(m); for (let i = 0; i < m; i++) { const x = A[i * 3] - T[3], y = A[i * 3 + 1] - T[7], z = A[i * 3 + 2] - T[11]; for (let c = 0; c < 3; c++) at[i * 3 + c] = T[c] * x + T[c + 4] * y + T[c + 8] * z; for (let c = 0; c < 4; c++) if (p.wi[i * 4 + c] === B) w[i] += W[i * 4 + c]; } return { leg, pose: j, at, w }; })); } yield; this.cloth.hulls(H); }
      }
      if (p.uv) for (let i = 0; i < m; i++) { L0[(o + i) * 3] = p.uv[i * 2] / 65535; L0[(o + i) * 3 + 1] = 1 - p.uv[i * 2 + 1] / 65535; }
      x = lay(Q, X_, x); if (SEWN.includes(id)) sewn = x; if (fine) x0 = lay(low(p), X0, x0); o += m;
    }
    yield; this.cloth.dress(dress, ['ride', 'half', 'crouch', 'ride', 'arms', 'stand'].map(k => KIT.poses[k]), !fine); this.u.uHem.value = hem; yield;
    const g = new THREE.BufferGeometry(), put = (k, a, c, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, c, norm)); put('position', pos, 3); put('L0', L0, 3); put('normal', normal, 4, true); d.forEach((a, i) => put('d' + (i + 1), a, 4, true)); nn.forEach((a, i) => put('n' + (i + 1), a, 4, true)); put('cl', cl, 4, true); put('wi', wi, 4); put('ww', ww, 4, true); put('ms', ms, 4); g.setIndex(new THREE.BufferAttribute(X_.subarray(0, x), 1)); g.addGroup(0, sewn, 0); g.addGroup(sewn, x - sewn, 1); let gs = g; if (fine) { gs = new THREE.BufferGeometry(); for (const k in g.attributes) gs.setAttribute(k, g.attributes[k]); gs.setIndex(new THREE.BufferAttribute(X0.subarray(0, x0), 1)); } /* the coarse net is enough to cast the shadow */ this.bc.m.geometry.dispose(); this.body.geometry.dispose(); this.body.geometry = g; this.bc.m.geometry = gs; this.verts = n;
    this.hasPack = !!w.pack; this.pack.reset(); this.hangs = w.clip === 1 || w.hip === 2 || w.head === 1 && w.hat === 2; this.hung?.reset(); this.ct.image.data.fill(0); this.ct.needsUpdate = true;
  }
  apply(d, t, speed) {
    this.begin?.(); this.weave?.(); if ((this.e.q.cloth !== 0) !== this.fine) this.style(this.worn); const v = this.v; NAMES.forEach((k, i) => v[k].set(d[i * 3], d[i * 3 + 1], d[i * 3 + 2])); const R = this.rig, o = NAMES.length * 3; R.curl.L = lerp(.16, 1, d[o + 3]); R.curl.R = lerp(.16, 1, d[o + 4]); R.solve(v); this.u.uThigh.value.forEach((m, i) => m.copy(R.M[BI[i ? 'thighR' : 'thighL']]).invert()); this.u.uLeg.value.set(...R.leg); this.u.uArm.value.set(R.fold, R.arm[0], R.arm[1]); this.u.uFlap.value = clamp(((this.rel ?? speed) - 4) / 18, 0, 1); this.swing(t);
    const f = v.boardF, u = v.boardU, r = V().crossVectors(f, u).normalize(); this.board.matrix.makeBasis(r, u, f.clone().negate()).setPosition(v.board); this.board.matrixWorld.copy(this.board.matrix); this.bu.uBend.value.set(d[o], d[o + 1], d[o + 2]);
  }
  swing(t) { // loose cloth has weight of its own, and the wind has hold of it
    const dt = t - this.t; if (dt === 0 || !this.fine && dt > 0 && dt < .03) return; this.t = t; const R = this.rig, M = this.mix, set = (m, a, e = 0) => { a = Math.min(a, 1.04); m[3] = Math.min(1, e); m[2] = Math.max(0, 2 * a - 1); m[1] = Math.min(2 * a, Math.max(0, 2 - 2 * a)); m[0] = Math.max(0, 1 - m[1] - m[2] - m[3]); }; set(M[0], R.leg[0], R.leg[2]); set(M[1], R.leg[1], R.leg[3]); set(M[4], R.fold);
    for (let i = 0; i < 2; i++) set(M[2+i], R.fold, Math.min(1, R.arm[i]) * (1 - .35*R.fold));
    if (this.hasPack) this.pack.step(dt, R, this.air); if (this.hangs) this.hung.step(dt, R, this.air);
    if (dt < 0) this.cloth.rest(); else this.cloth.step(dt, R.M, M, this.air, R.skirt); const a = this.cloth.data, h = this.ct.image.data; for (let i = 0; i < a.length; i++) h[i] = THREE.DataUtils.toHalfFloat(a[i]); this.ct.needsUpdate = true;
  }
  // Some thirty times a second: the wind in the clothes, snow that sticks and shakes off, and breath in the cold. R: the rider while on the board
  outdoors(dt, T, fx, R) {
    if (!(dt > 0) || (this.due = (this.due || 0) + dt) < .03) return; dt = this.due; this.due = 0; const v = this.v, p = this.rig.p, w = fx.wind, sf = this.sf ||= {}, c = v.pelvis, gone = this.was.distanceTo(c), sp = Math.min(30, gone / dt), vx = (c.x - this.was.x) / dt, vy = (c.y - this.was.y) / dt, vz = (c.z - this.was.z) / dt; this.was.copy(c); const wb = fx.wash?.power > .02 ? fx.wash.at(c.x, c.y, c.z, this.wb ||= V()) : null; this.air[0] = w.x + (wb ? wb.x : 0); this.air[1] = wb ? wb.y : 0; this.air[2] = w.z + (wb ? wb.z : 0); this.washU = wb ? Math.hypot(this.air[0], this.air[1], this.air[2]) : 0; if (gone < 60 * dt) this.rel = lerp(this.rel ?? 0, Math.hypot(this.air[0] - vx, this.air[1] - vy, this.air[2] - vz), .35); /* what the clothes feel: the wind less the rider's own way */ T.surface(c.x, c.z, sf); const on = R && R.mode === 'ground'; this.stuck.step(dt, p, (x, z) => T.height(x, z), { powder: sf.powder || 0, go: on ? R.speed : 0, slip: on ? Math.abs(R.slip) : 0, speed: sp > 29 ? 0 : sp, snow: fx.snow || 0, hit: on && R.landT < dt * 1.5 ? clamp(R.landImpact) : 0, sea: T.deep && T.deep(c.x, c.z, T.bed(c.x, c.z)) > 0 ? T.water : -1e9 });
    const W = Math.hypot(w.x, w.z); this.u.uCold.value = clamp(.35 + W * .025 + (fx.snow || 0) * .3); this.puffed += (clamp(sp / 14) - this.puffed) * (1 - Math.exp(-dt / (sp > 3 ? 14 : 30))); this.lung = (this.lung + dt / lerp(3.9, 2.1, this.puffed)) % 1; if (this.lung > .34 || sp > 4.5) return;
    const n = fx.rate('breath', 46 * Math.sin(this.lung / .34 * Math.PI), dt), f = v.headF, m = this.u.uFab.value.z < .5 ? .5 : 1; for (let i = 0; i < n; i++) { const r = () => Math.random() - .5, k = v.crown.clone().sub(v.neck).normalize(), s = (.55 + Math.random() * .5) * m; fx.add(v.crown.x - k.x * .168 + f.x * .125 + r() * .014, v.crown.y - k.y * .168 + f.y * .125 - .004, v.crown.z - k.z * .168 + f.z * .125 + r() * .014, f.x * s + r() * .14, f.y * s - .10 + r() * .1, f.z * s + r() * .14, .7 + Math.random() * .9, .026 + Math.random() * .02, .15 * m, 3); }
  }
  set visible(x) { this.body.visible = this.board.visible = x; }
}
