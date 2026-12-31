// Cables. A steel rope 6 cm thick is thinner than a pixel from 30 m on, and then it breaks up into dashes that crawl. So it is never drawn thinner than a pixel; instead it covers less of it (after E. Persson, Phone-wire AA, 2012).
import * as THREE from 'three';
import { G, material } from './shaders.js';

let mat; const live = new Map();
const VERT = `attribute vec3 aT; attribute float aS; uniform float uPix; uniform vec3 uEye; varying vec3 vP, vT, vV; varying vec2 vK;
  void main(){ vec3 V = uEye - position; float d = length(V); V /= d; vec3 s = normalize(cross(aT, V)); float r = RAD, w = max(r, uPix*d*.55); vK = vec2(aS, r/w); vT = aT; vV = V; vP = position + s*aS*w; gl_Position = projectionMatrix*(viewMatrix*vec4(vP, 1.)); }`;
const FRAG = `varying vec3 vP, vT, vV; varying vec2 vK; void main(){ vec3 s = normalize(cross(vT, vV)), n = normalize(s*vK.x + normalize(cross(s, vT))*sqrt(max(0., 1. - vK.x*vK.x))); float sv = sunVis(vP, n); vec3 c = lit(vP, n, vV, vec3(.12, .12, .13), .5, vec3(.18), 1., sv, ambient(vP, n, sv), 0.); gl_FragColor = vec4(applyFog(c, vP), vK.y); }`;
// hangs these lines of points in the scene, instead of those that hung there before
export function wires(scene, paths = [], r = .028) {
  const old = live.get(scene); if (old) { scene.remove(old); old.geometry.dispose(); live.delete(scene); } if (!paths.length) return; mat ||= material({ vert: VERT, frag: FRAG, uniforms: { uPix: G.uPix, uEye: G.uCam }, defines: { RAD: r.toFixed(4) }, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const p = [], t = [], s = [], ix = []; for (const L of paths) L.forEach((q, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], d = b.clone().sub(a).normalize(); if (i) { const k = p.length / 3; ix.push(k - 2, k - 1, k, k, k - 1, k + 1); } for (const e of [-1, 1]) { p.push(q.x, q.y, q.z); t.push(d.x, d.y, d.z); s.push(e); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 1)); g.setIndex(ix); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.userData.still = true; scene.add(m); live.set(scene, m);
}
