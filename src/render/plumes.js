// Snow banners. In a hard wind the high crests and summits trail loose snow for hundreds of metres out over their lee side, white in the sun and brightest against it.
// Which crests: those above the forest that stand out from the land round them, bulge along the usual wind and fall away behind (Muir watched them stream from the peaks of the Sierra, "The Mountains of California", ch. 3).
// A crest is hung with strips along the wind, side by side, that turn their flat side to the eye and together make the curtain. The threads in it run downwind with the air and come in bursts. Nothing is to be seen under about 6 m/s in the open.
import * as THREE from 'three';
import { G, material, use, COMMON, CLOUDSHADE } from './shaders.js';
import { smooth } from '../util.js';
const MAX = 110, PARTS = 10, RUN = [2600, 1150, 430, 1500];

export class Plumes {
  constructor(engine) {
    this.e = engine; const u = this.u = { uDepth: engine.uDepth, uNF: engine.uNF, uRes: { value: new THREE.Vector2() }, uPow: { value: 0 }, uRun: { value: new THREE.Vector4() }, ...use('uSun', 'uSunCol', 'uCam', 'uFogTint', 'uSH', 'uUp', 'uFog', 'uTime', 'uCloud', 'uCloudO', 'uWindO', 'uWx', 'uSky', 'uNoise', 'uWind') };
    this.mat = material({ light: false, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u,
      vert: `${COMMON}${CLOUDSHADE} attribute vec4 iA, iB; uniform vec2 uWind; uniform float uPow; uniform vec4 uRun; varying vec4 vQ, vS; varying vec3 vR, vC;
      void main(){ float u = position.x, v = position.y, L = iB.x, H = iB.y; vec2 d = normalize(uWind + 1e-4); vec3 A = vec3(d.x, 0., d.y), C = iA.xyz + A*(u*L - 5.); C.y += H*(-.02 + .60*u - .46*u*u); // it lifts off the crest, and then sinks slowly. The lower half starts behind the crest, so that no sky shows between the two
        vec3 E = C - uCam; float D = length(E); vec3 W = cross(A, E/D); float s = length(W), w = H*(.24 + .76*pow(u, .6)); W *= sign(W.y + 1e-5)/max(s, 1e-3); vec3 P = C + W*(v*w); vec4 c = viewMatrix*vec4(P, 1.); vS = vec4(iB.z*uPow*smoothstep(.03, .2, s)*smoothstep(160., 480., D), -c.z, iA.w, 0.); if (vS.x < .01){ gl_Position = vec4(2., 2., 2., 1.); return; }
        float a = dot(P.xz, d), b = dot(P.xz, vec2(-d.y, d.x))/1500., sway = (textureLod(uNoise, vec2(a/${RUN[3]}. - uRun.w, b + .4), 0.).r - .5)*u; vS.w = textureLod(uNoise, vec2(a/${RUN[3]}. - uRun.w, b*2.7 + iA.w*.08), 0.).r*.5 - .25; vQ = vec4(u, v, a, P.y - sway*H*.9); vR = vec3(v - sway*.7, b, iA.w*7.7); // the threads are laid out in the world, not on the strip: neighbours share them
        vC = applyFog(uUp*1.2 + uSunCol*(.17 + .85*pow(max(dot(normalize(P - uCam), uSun), 0.), 5.))*cloudShade(P), P); gl_Position = projectionMatrix*c; }`,
      frag: `uniform highp sampler2D uDepth; uniform sampler2D uNoise; uniform vec2 uNF, uRes; uniform vec4 uRun; varying vec4 vQ, vS; varying vec3 vR, vC;
      void main(){ float z = textureLod(uDepth, gl_FragCoord.xy/uRes, 0.).r, dz = uNF.x*uNF.y/(uNF.y - z*(uNF.y - uNF.x)) - vS.y, soft = smoothstep(-.002*vS.y, 5. + .006*vS.y, dz); if (soft < .01) discard;
        float body = smoothstep(1., -.25, vR.x)*smoothstep(-1., .1, vR.x)*.54 - .10*vQ.x + vS.w; if (body < -.35) discard; float q = vQ.w, n = texture2D(uNoise, vec2(vQ.z/${RUN[0]}. - uRun.x, q/230. + vR.y)).r*.40 + texture2D(uNoise, vec2(vQ.z/${RUN[1]}. - uRun.y, q/84. + vR.y*1.9)).r*.35 + texture2D(uNoise, vec2(vQ.z/${RUN[2]}. - uRun.z, q/31. + vR.z)).r*.25;
        float a = smoothstep(0., .015, vQ.x)*pow(1. - vQ.x, 1.4)*smoothstep(1., .8, abs(vQ.y))*smoothstep(.60, 1.16, n + body); a = (1. - exp(-1.5*a))*vS.x*soft; if (a < .004) discard; gl_FragColor = vec4(vC*a, a); }` });
    const P = [], X = []; for (let i = 0; i <= PARTS; i++) { const u = (i / PARTS) ** 1.5; P.push(u, -1, 0, u, 1, 0); if (i < PARTS) { const k = i * 2; X.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    const g = this.geo = new THREE.InstancedBufferGeometry(), at = k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); g.setAttribute(k, a); return a; }; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(X); this.a = at('iA'); this.b = at('iB'); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = -3; engine.fxScene.add(this.mesh); this.run = 0; this.T = null;
  }
  load(T) { this.T = T; this.found = null; }
  // the crests that carry one: [x, y, z, length, height, strength]
  pick(T, line) {
    const out = [], best = (L, max, far) => { L.sort((a, b) => b[5] - a[5]); let n = 0; for (const q of L) { if (n >= max) break; if (out.some(p => Math.hypot(p[0] - q[0], p[2] - q[2]) < far)) continue; out.push(q); n++; } };
    const drawn = (M, n, k) => (M[k] * 16 + (M[k - 1] + M[k + 1] + M[k - n] + M[k + n]) * 4 + M[k - n - 1] + M[k - n + 1] + M[k + n - 1] + M[k + n + 1]) / 36; // the ground is drawn a little rounder than its heights are
    { const M = T.mid, n = Math.round(Math.sqrt(M.length)), up = 5 * n + 6, C = 12, r = 100, o = n / 2, L = []; for (let j = r; j < n - r; j += 3) for (let i = r; i < n - r; i += 3) { const k = j * n + i, h = M[k]; if (h < line - 40) continue; const e = (h - (M[k - up] + M[k + up]) / 2) / 62, f = h - M[k + 3 * up]; if (e < .09 || f < 25) continue; let m = 0; for (let q = 0; q < 8; q++) m += M[k + Math.round(Math.sin(q * .785) * r * .98) * n + Math.round(Math.cos(q * .785) * r * .98)] / 8; const p = h - m, x = (i + .5 - o) * 8, z = (j + .5 - o) * 8, s = smooth(.06, .34, e) * smooth(50, 380, p) * smooth(15, 90, f); if (s > .12) L.push([x, drawn(M, n, k), z, 200 + 420 * s, 26 + 44 * s, .4 + .6 * s]); } best(L, 92, 52); }
    { const M = T.far, n = Math.round(Math.sqrt(M.length)), o = n / 2, L = []; for (let j = o - 120; j < o + 120; j++) for (let i = o - 120; i < o + 120; i++) { const k = j * n + i, h = M[k], x = (i + .5 - o) * 128, z = (j + .5 - o) * 128; if (h < line + 150 || Math.max(Math.abs(x), Math.abs(z)) < 3900) continue; let top = true, m = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { if (M[k + b * n + a] > h) { top = false; break; } m += M[k + (b * n + a) * 8] / 8; } const p = h - m; if (!top || p < 190) continue; L.push([x, drawn(M, n, k), z, 600 + Math.min(900, p * 1.3), 90 + Math.min(150, p * .25), smooth(150, 500, p) * smooth(16000, 7000, Math.hypot(x, z)) * .9]); } best(L.filter(q => q[5] > .1), MAX - out.length, 700); }
    const w = out.map(q => { let n = 0; for (const p of out) n += smooth(260, 60, Math.hypot(p[0] - q[0], p[2] - q[2])); return n; }); out.forEach((q, i) => { q[5] /= .55 + .45 * Math.sqrt(w[i]); }); // where many hang side by side each is thinner
    return out.sort((a, b) => b[5] - a[5]);
  }
  update(dt, warm) {
    if (!this.T) return; if (!this.found) { const F = this.found = this.pick(this.T, G.uTreeLine.value); F.forEach((q, i) => { this.a.setXYZW(i, q[0], q[1], q[2], (i * .618034) % 1); this.b.setXYZW(i, q[3], q[4], q[5], 0); }); this.a.needsUpdate = this.b.needsUpdate = true; }
    const w = G.uWind.value, U = Math.hypot(w.x, w.y), s = smooth(4.4, 8.4, U), r = this.u.uRun.value; this.run += U * 1.5 * dt; r.set(this.run / RUN[0] % 1, this.run / RUN[1] % 1, this.run / RUN[2] % 1, this.run / RUN[3] % 1); this.u.uPow.value = s * .85; const n = this.geo.instanceCount = Math.min(this.found.length, this.e.q?.banners ?? MAX); this.mesh.visible = n > 0 && (s > .01 || warm);
  }
}
