// The haze in the snow a board throws: all that is too fine to be told apart. The grains you do tell apart fly in it, see grains.js. How it flies is worked out in ../spray.js; here each parcel is a wisp of dust without an edge, lit by the sun through all the others.
// The sun's view of the cloud is drawn first, small: how much snow the light has passed on its way, at four depths (opacity shadow maps, T.-Y. Kim and U. Neumann 2001). With it the far side of a plume
// turns grey, the rim glows against the light, and the whole of it throws a shade on the slope, on the rider and on the trees, as in any photograph of a slash.
import * as THREE from 'three';
import { G, FRAG_HEAD, COMMON, material, use, rt } from './shaders.js';
import { Parcels } from '../spray.js';
import { clamp } from '../util.js';
const MOST = 1500, QUAD = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], BINS = 512;
const ALONE = .45; // the most a single parcel can hide of what is behind it (optical depth). It takes many of them to make a cloud, and one that strays from the rest is only a breath. When each could hide everything, the stray ones were balls of cotton wool
const over = { side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending };
// what is left of the sun behind the cloud. uLM: world to the box round the cloud, z grows away from the sun
export const SHADE = `uniform sampler2D uLit; uniform mat4 uLM; uniform float uLitOn;
float inFront(vec3 P){ if (uLitOn < .5) return 0.; vec3 s = (uLM*vec4(P, 1.)).xyz; vec2 b = abs(s.xy - .5); if (max(b.x, b.y) > .5 || s.z <= 0.) return 0.; vec4 t = textureLod(uLit, s.xy, 0.); float z = min(s.z, 1.)*4.; vec4 k = clamp(vec4(z) - vec4(0., 1., 2., 3.), 0., 1.); return t.r*k.r + (t.g - t.r)*k.g + (t.b - t.g)*k.b + (t.a - t.b)*k.a; }\n`;

export class Spray extends Parcels {
  constructor(engine) {
    super(MOST); this.e = engine; this.film = 0; this.warm = 0; const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(QUAD, 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.a = at('iA'); this.b = at('iB'); this.c = at('iC'); // place and radius; how thick, number, age, how much light it takes from the others; speed, and for how long it is drawn out
    this.key = new Uint16Array(MOST); this.order = new Uint16Array(MOST); this.bin = new Uint32Array(BINS + 1); this.lm = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.sx = new THREE.Vector3(); this.sy = new THREE.Vector3(); this.tmp = new THREE.Vector3();
    const lit = this.lit = { uLit: { value: null }, uLM: { value: this.lm }, uLitOn: { value: 0 } }, view = this.u = { uDepth: engine.uDepth, uNF: engine.uNF, uRes: { value: new THREE.Vector2(1, 1) }, uSee: { value: new THREE.Vector3() }, uFilm: { value: 0 } };
    this.mat = material({ ...over, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...lit, ...view },
      vert: `${COMMON}uniform vec3 uSee; uniform float uFilm; attribute vec4 iA, iB, iC; varying vec2 q; varying vec3 vP, vL; varying vec4 vB; varying float vZ, vR; varying mat3 vM;
      void main(){ q = position.xy; vB = iB; vR = iA.w; vec4 c = viewMatrix*vec4(iA.xyz, 1.); vM = transpose(mat3(viewMatrix)); vec3 e = uSee - cameraPosition, p = iA.xyz - cameraPosition; float l = max(length(e), .01), k = dot(p, e)/l; // you can still make out the rider in it, more so while you ride than in a film of it
        vB.x *= 1. - mix(.80, .30, uFilm)*smoothstep(1.5, .4, length(p - e*(k/l)))*smoothstep(l + .1, l - .6, k); vec2 o = q*iA.w*1.12, d = (mat3(viewMatrix)*iC.xyz).xy; float s = length(d); if (s > 1e-3){ d /= s; s = min(s*iC.w/iA.w, 2.2); o += d*dot(o, d)*s; vB.x /= 1. + s*.6; } /* fresh off the board it is a streak, not yet a ball: together they make a sheet */ c.xy += o; vZ = -c.z; vP = iA.xyz; gl_Position = projectionMatrix*c;
        vL = vec3(0.); if (uSpotN > .5) for (int i = 0; i < MAX_SPOTS; i++){ if (float(i) >= uSpotN) break; vec3 l, E = spotAt(i, vP, l); float m = max(dot(p/max(length(p), .01), l), 0.); vL += E/PI*(.62 + .8*m*m*m + pow(m, 9.)); } /* lamps, at night */ }`,
      frag: SHADE + `uniform highp sampler2D uDepth; uniform vec2 uNF, uRes; varying vec2 q; varying vec3 vP, vL; varying vec4 vB; varying float vZ, vR; varying mat3 vM;
      float sceneZ(){ float z = textureLod(uDepth, gl_FragCoord.xy/uRes, 0.).r; return uNF.x*uNF.y/(uNF.y - z*(uNF.y - uNF.x)); }
      void main(){ float r2 = dot(q, q); if (r2 > 1.) discard; float z = sqrt(1. - r2), a0 = vB.y*6.28, ca = cos(a0), sa = sin(a0), dz = sceneZ() - vZ, od = vB.x*z*z*z*z*smoothstep(-vR*.15, vR*.75, dz)*smoothstep(.5, 2.6, vZ); if (od < .003) discard; // it has no edge and no folds: flour in the air is thickest in the middle and thins out to nothing. Folds are what makes smoke of it
        vec2 u = mat2(ca, sa, -sa, ca)*q*vR*2.5 + vB.y*vec2(37.3, 91.7); float l = max(1., log2(vZ/uRes.y*3070.)), dust = clamp(8.*exp2(.8*max(0., 4.5 - l))*(textureLod(uNoise, u, l - .3).r - textureLod(uNoise, u, l + 1.2).r), -1., 1.); od *= 1. + .55*dust; float a = 1. - exp(-od); // and up close it is dust, not milk: only the finest marks of the pattern count, a pixel or two wide
        vec3 N = normalize(vM*vec3(q*.7, z + .35)), P = vP + vM*vec3(q*vR, z*vR*.6), V = normalize(vP - uCam); float mu = dot(V, uSun);
        // light goes through many grains before it comes out: some of it straight, most of it on roundabout ways that are much harder to block
        float tau = uLitOn > .5 ? inFront(P + uSun*vR*.35)*.9 : vB.w*.8*(.6 - .6*dot(N, uSun)) /* no view from the sun: at least it shades itself */, through = .50*exp(-tau*1.1) + .32*exp(-tau*.32) + .18*exp(-tau*.07), wrap = clamp(dot(N, uSun)*.42 + .60, 0., 1.), sv = sunVis(vP, uSun);
        float m1 = max(mu, 0.), fwd = .80*m1*m1*m1 + 1.0*pow(m1, 9.) + 2.4*pow(m1, 28.); // grains of ice throw light mostly forward: against the sun the thin parts shine, and the rim of the cloud is the brightest of all
        vec3 sun = uSunCol*gRed*sv/PI*(through*wrap*1.10 + fwd*exp(-tau*.9)*(1. - .75*a)); vec4 gi = giAt(vP); float dull = smoothstep(.5, .8, uCloud); vec3 sky = (gi.rgb*.62 + shAmb(N)*.42)*mix(mix(.62, 1.12, dull), 1. + .24*dull, exp(-tau*.22))*mix(vec3(1.), vec3(.99, 1., 1.03), dull) /* under a grey sky light comes from everywhere, and the cloud is as bright as the snow round it */*(.86 + .14*N.y);
        if (uSpotN > .5) sky = sky*vec3(.20, .24, .34) + vL; vec3 c = vec3(.93, .95, .98)*(sun + sky); c = applyFog(c*(1. + .14*dust), vP); gl_FragColor = vec4(c*a, a); }` });
    const m = this.mesh = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.visible = false; m.renderOrder = -1; engine.fxScene.add(m);
    // the shade it throws. Laid over the finished light: a place loses the sun's part of what lights it, and nothing where the sun does not get to anyway
    this.uBox = { value: new THREE.Vector4(-1, -1, 1, 1) }; this.uPI = { value: new THREE.Matrix4() };
    this.dim = material({ ...over, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { ...lit, uDepth: engine.uDepth, uBox: this.uBox, uPI: this.uPI }, vert: 'uniform vec4 uBox; varying vec2 vUv; void main(){ vec2 p = mix(uBox.xy, uBox.zw, position.xy*.5 + .5); vUv = p*.5 + .5; gl_Position = vec4(p, 0., 1.); }',
      frag: SHADE + `varying vec2 vUv; uniform highp sampler2D uDepth; uniform mat4 uPI; void main(){ float z = textureLod(uDepth, vUv, 0.).r; if (z > .999999) discard; vec4 h = uPI*vec4(vUv*2. - 1., z*2. - 1., 1.); vec3 P = h.xyz/h.w; float tau = inFront(P); if (tau < .01) discard;
        float sv = sunVis(P, vec3(0., 1., 0.)); vec3 s = uSunCol*gRed*sv*max(uSun.y, .22)/PI, a = giAt(P).rgb*.9 + 1e-4; gl_FragColor = vec4((a + s*(.90*exp(-tau*.85) + .10*exp(-tau*.1)))/(a + s), 1.); }` });
    const f = this.floor = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3)), this.dim); f.frustumCulled = false; f.visible = false; f.renderOrder = -3; engine.fxScene.add(f);
    // seen from the sun: each parcel adds itself to every depth that lies behind it
    this.mLit = new THREE.ShaderMaterial({ ...over, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uLM: { value: this.lm }, uSize: { value: new THREE.Vector2(1, 1) } }, vertexShader: `uniform mat4 uLM; uniform vec2 uSize; attribute vec4 iA, iB; varying vec2 q; varying vec3 v; void main(){ q = position.xy; vec3 s = (uLM*vec4(iA.xyz, 1.)).xyz; v = vec3(iB.w, s.z*4., iA.w*uSize.y*4.); gl_Position = vec4(s.xy*2. - 1. + q*iA.w*uSize.x*2., 0., 1.); }`,
      fragmentShader: FRAG_HEAD + `varying vec2 q; varying vec3 v; void main(){ float b = 1. - dot(q, q); if (b <= 0.) discard; gl_FragColor = v.x*b*b*clamp((vec4(1., 2., 3., 4.) - v.y)/max(v.z*2., .02) + .5, 0., 1.); }` });
    const k = new THREE.Mesh(g, this.mLit); k.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.scene.add(k); this.cam = new THREE.Camera();
  }
  // plume: how many parcels there may be, shade: width of the sun's view in pixels, 0 for none
  quality(q) { this.most = Math.min(MOST, q.plume ?? 640); this.n = Math.min(this.n, this.most); const w = q.shade ?? 192; if (w === this.w) return; this.w = w; this.map?.dispose(); this.map = w ? rt(w, w) : null; this.lit.uLit.value = this.map?.texture || null; }
  clear() { this.n = 0; }
  // far ones first, by counting: they change places too often to be sorted every time
  sort(cam) {
    const n = this.n, e = cam.matrixWorldInverse.elements, P = this.P, bin = this.bin.fill(0); let lo = 1e9, hi = -1e9; const d = this.dist ||= new Float32Array(MOST);
    for (let i = 0; i < n; i++) { const z = d[i] = -(e[2] * P[i * 3] + e[6] * P[i * 3 + 1] + e[10] * P[i * 3 + 2] + e[14]); if (z < lo) lo = z; if (z > hi) hi = z; } const k = (BINS - 1) / Math.max(hi - lo, 1e-3);
    for (let i = 0; i < n; i++) bin[(this.key[i] = (hi - d[i]) * k | 0) + 1]++; for (let i = 1; i <= BINS; i++) bin[i] += bin[i - 1]; for (let i = 0; i < n; i++) this.order[bin[this.key[i]]++] = i;
  }
  view(cam) { // fills in what is drawn, for this camera
    const { P, r, t, s } = this, A = this.a.array, B = this.b.array, C = this.c.array, n = this.n, on = n > 0 || this.warm > 0; this.mesh.visible = on; this.floor.visible = on && !!this.map; this.geo.instanceCount = Math.max(1, n); if (!on) return; cam.updateMatrixWorld(); this.sort(cam);
    if (!n) { A.fill(0, 0, 4); B.fill(0, 0, 4); } for (let j = 0; j < n; j++) { const i = this.order[j], q = j * 4, a = i * 3, k = clamp(t[i] * 18 + .25), th = this.thick(i); A[q] = P[a]; A[q + 1] = P[a + 1]; A[q + 2] = P[a + 2]; A[q + 3] = r[i]; B[q] = ALONE * (1 - Math.exp(-th * 1.1 / ALONE)) * k; B[q + 1] = s[i]; B[q + 2] = t[i]; B[q + 3] = Math.min(4, th * Math.min(1, this.g[i])) * k; /* the finest grains pass on most of the light they catch: a mist glows, where as much coarse snow would be grey like smoke */ C[q] = this.V[a]; C[q + 1] = this.V[a + 1]; C[q + 2] = this.V[a + 2]; C[q + 3] = .060 * Math.exp(-t[i] * 3); }
    for (const b of [this.a, this.b, this.c]) { b.clearUpdateRanges(); b.addUpdateRange(0, Math.max(1, n) * 4); b.needsUpdate = true; } this.u.uFilm.value = this.film; this.u.uRes.value.set(this.e.w, this.e.h); if (this.map) this.light(cam);
  }
  light(cam) {
    const { P, r, n } = this, S = G.uSun.value, x = this.sx.set(S.z, 0, -S.x), y = this.sy; if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); y.crossVectors(S, x); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9, c0 = 1e9, c1 = -1e9, y0 = 1e9;
    // a box round it along the light. Other riders' clouds may be far away: only what is near the camera counts
    const ex = cam.position.x, ez = cam.position.z; for (let i = 0; i < n; i++) { const X = P[i * 3], Y = P[i * 3 + 1], Z = P[i * 3 + 2], R = r[i]; if ((X - ex) ** 2 + (Z - ez) ** 2 > 3600) continue; const a = X * x.x + Z * x.z, b = X * y.x + Y * y.y + Z * y.z, c = -(X * S.x + Y * S.y + Z * S.z); a0 = Math.min(a0, a - R); a1 = Math.max(a1, a + R); b0 = Math.min(b0, b - R); b1 = Math.max(b1, b + R); c0 = Math.min(c0, c - R); c1 = Math.max(c1, c + R); y0 = Math.min(y0, Y); }
    const on = a1 > a0 && S.y > .02 && G.uSunCol.value.y > .05; this.lit.uLitOn.value = on ? 1 : 0; if (!on && !this.warm) { this.floor.visible = false; return; } if (!on) { a0 = b0 = c0 = 0; a1 = b1 = c1 = 1; }
    const w = Math.min(44, Math.max(a1 - a0, b1 - b0) * 1.06 + .2), d = Math.max(c1 - c0, .5) * 1.02, ca = (a0 + a1) / 2, cb = (b0 + b1) / 2; this.lm.set(x.x / w, 0, x.z / w, .5 - ca / w, y.x / w, y.y / w, y.z / w, .5 - cb / w, -S.x / d, -S.y / d, -S.z / d, -c0 / d, 0, 0, 0, 1); this.mLit.uniforms.uSize.value.set(1 / w, 1 / d);
    const R = this.e.r, was = R.getRenderTarget(), col = R.getClearColor(this.col ||= new THREE.Color()), al = R.getClearAlpha(); R.setRenderTarget(this.map); R.setClearColor(0, 0); R.clear(true, false, false); R.render(this.scene, this.cam); R.setRenderTarget(was); R.setClearColor(col, al);
    // the part of the picture the shade can fall on: the box, drawn out along the light until it is well under the snow
    const far = Math.min(30, (c1 - c0) + 3.5 / Math.max(S.y, .12)), v = this.tmp, B = this.uBox.value.set(1, 1, -1, -1), M = this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); let whole = false;
    for (let k = 0; k < 8; k++) { const a = ca + (k & 1 ? w : -w) / 2, b = cb + (k & 2 ? w : -w) / 2, c = k & 4 ? c0 + far : c0; v.set(0, 0, 0).addScaledVector(x, a).addScaledVector(y, b).addScaledVector(S, -c); const e = M.elements, q = e[3] * v.x + e[7] * v.y + e[11] * v.z + e[15]; if (q < .2) { whole = true; break; } v.applyMatrix4(M); B.x = Math.min(B.x, v.x); B.y = Math.min(B.y, v.y); B.z = Math.max(B.z, v.x); B.w = Math.max(B.w, v.y); }
    if (whole) B.set(-1, -1, 1, 1); else { B.x = Math.max(-1, B.x); B.y = Math.max(-1, B.y); B.z = Math.min(1, B.z); B.w = Math.min(1, B.w); if (B.x >= B.z || B.y >= B.w) this.floor.visible = false; } this.uPI.value.copy(M).invert();
  }
}
