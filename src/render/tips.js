// Stones that just reach through thin snow. Where the snow is thin, the board can catch one (sharkAt in cliff.js). Here the same stones are drawn, in the same squares of 1.6 m, so that whoever looks ahead sees where not to ride: a dark tip where the snow is a hand deep, only a rough spot where it is deeper.
// Found square by square as the rider comes near, a few in every frame, so nothing is built at the start and nothing stops.
import * as THREE from 'three';
import { ROCKS, material, use } from './shaders.js'; import { hidden } from '../cliff.js'; import { lerp } from '../util.js';
const CELL = 1.6, N = 10, SIDE = CELL * N, FAR = 46, MAX = 900, NEW = 3;
const VERT = /* glsl */`attribute vec4 iA, iB; attribute vec2 iC; uniform vec3 uCam; varying vec3 vR, vS; varying float vCov;
void main(){ float c = cos(iB.x), s = sin(iB.x); vec3 p = position, o = iA.xyz - uCam; float k = smoothstep(${FAR.toFixed(1)}, ${(FAR * .7).toFixed(1)}, length(o)); p *= vec3(iA.w, iB.y, iA.w*iB.z)*mix(vec3(.6, 0., .6), vec3(1.), k); p.xz = mat2(c, s, -s, c)*p.xz; p.y -= .06*(1. - k); /* it lies in the slope, turned with it and never sheared */ vec2 q = iC*min(1., 1.2/max(length(iC), 1e-4)); vS = normalize(vec3(-iC.x, 1., -iC.y)); vec3 Y = normalize(vec3(-q.x, 1., -q.y)), X = normalize(vec3(1., q.x, 0.)); p = X*p.x + Y*p.y + cross(X, Y)*p.z; vR = o + p; vCov = iB.w; gl_Position = projectionMatrix*viewMatrix*vec4(vR + uCam, 1.); }`;
const FRAG = /* glsl */`varying vec3 vR, vS; varying float vCov; ${ROCKS}
void main(){ vec3 P = vR + uCam, V = normalize(-vR), N = normalize(cross(dFdx(vR), dFdy(vR))); if (dot(N, V) < 0.) N = -N; float sv = sunVis(P, N); gl_FragColor = vec4(applyFog(rockLit(P, N, V, length(vR), sv, snowAmb(P, normalize(vS), normalize(N + .6*vS)), vCov), P), 1.); }`;
// a low broken lump: rings of corners round a top that is not in the middle
function lump() { const P = [0.12, 1, -.08], X = [], n = 7, R = [[.42, .86], [.80, .46], [1, -.55]], j = (i, k) => .5 + .5 * Math.sin(i * 12.9898 + k * 78.233); R.forEach(([r, y], k) => { for (let i = 0; i < n; i++) { const a = (i + .5 * (k & 1) + j(i, k) * .5) / n * 6.2832, q = r * (.78 + .44 * j(k, i + 3)); P.push(Math.cos(a) * q, y * (.8 + .4 * j(i, k + 7)), Math.sin(a) * q); } }); for (let i = 0; i < n; i++) { const e = (i + 1) % n; X.push(0, 1 + e, 1 + i); for (let k = 0; k < 2; k++) { const a = 1 + k * n + i, b = 1 + k * n + e, c = a + n, d = b + n; X.push(a, b, c, b, d, c); } } return [new THREE.Float32BufferAttribute(P, 3), X]; }

export class Tips {
  constructor(engine) {
    this.e = engine; const g = this.g = new THREE.InstancedBufferGeometry(), [pos, ix] = lump(); g.setAttribute('position', pos); g.setIndex(ix); this.b = [['iA', 4], ['iB', 4], ['iC', 2]].map(([k, n]) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; }); g.instanceCount = 0;
    const m = this.m = new THREE.Mesh(g, material({ vert: VERT, frag: FRAG, side: THREE.DoubleSide, uniforms: use('uRock', 'uRockN', 'uRockTint', 'uRockA', 'uRockB', 'uRockP', 'uRockS', 'uRockW') })); m.frustumCulled = false; m.renderOrder = -6; m.visible = false; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.userData.still = true; engine.scene.add(m);
    this.on = true; this.T = null; this.found = new Map(); this.at = NaN; engine.early.push(() => this.tick());
  }
  setQuality(k) { this.on = k > 0; this.at = NaN; }
  load(T) { this.T = T; this.found.clear(); this.at = NaN; }
  // the stones of one square: x, y, z, half its width; turned by, height, how long, snow on it; the slope there
  square(i, j) {
    const T = this.T, o = []; for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { const cx = i * N + a, cz = j * N + b, x = (cx + .5) * CELL, z = (cz + .5) * CELL; if (Math.abs(x) > 505 || Math.abs(z) > 1015) continue; if (!hidden(cx, cz, .15)) continue; const d = T.depthAt(x, z); if (T.hit || !hidden(cx, cz, d) || (T.water ?? -1e9) > T.ground(x, z) - .3 || T.surface(x, z, this.s ||= {}).groom > .25 || this.s.rock) continue;
      const r = k => { const v = Math.sin(cx * 41.3 + cz * 17.9 + k * 7.7) * 9631.7; return v - Math.floor(v); }, X = x + (r(1) - .5) * .9, Z = z + (r(2) - .5) * .9, w = lerp(.15, .38, r(3) * r(3)) * lerp(1.1, .85, d / .45), G = (a, b) => T.ground(X + a, Z + b); o.push(X, G(0, 0) - .02, Z, w, r(4) * 6.28, lerp(.17, .08, d / .45) * (.7 + .6 * r(5)), .55 + .7 * r(6), lerp(.02, .28, d / .45), G(.4, 0) / .8 - G(-.4, 0) / .8, G(0, .4) / .8 - G(0, -.4) / .8); }
    return o;
  }
  tick() {
    const T = this.T; if (!T?.play || !this.on) { this.m.visible = false; return; } const c = this.e.cam.position, ci = Math.floor(c.x / SIDE), cj = Math.floor(c.z / SIDE), n = Math.ceil(FAR / SIDE), here = ci * 4096 + cj; let fresh = 0, left = false; if (here === this.at) return; if (c.y - T.ground(c.x, c.z) > FAR) { this.m.visible = false; return; }
    const L = []; for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) { const k = i * 4096 + j; let q = this.found.get(k); if (!q) { if (fresh >= NEW) { left = true; continue; } fresh++; this.found.set(k, q = this.square(i, j)); } if (q.length) L.push(q); }
    if (left && !fresh) return; const [A, B, C] = this.b; let m = 0; for (const q of L) for (let k = 0; k < q.length && m < MAX; k += 10, m++) { for (let e = 0; e < 4; e++) { A.array[m * 4 + e] = q[k + e]; B.array[m * 4 + e] = q[k + 4 + e]; } C.array[m * 2] = q[k + 8]; C.array[m * 2 + 1] = q[k + 9]; }
    this.g.instanceCount = m; this.m.visible = m > 0; for (const b of this.b) { b.clearUpdateRanges(); b.addUpdateRange(0, m * b.itemSize); b.needsUpdate = true; } if (!left) this.at = here; if (this.found.size > 1500) this.found.clear();
  }
}
