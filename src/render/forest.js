// The forest. Close trees are real branches, the middle distance has the same branches with fewer points, and beyond that each tree is a card
// with a picture of itself from eight sides, taken again whenever the snow on the trees changes. Neighbouring levels are dissolved into each other
// pixel by pixel, both with the same colours and the same light, so nothing pops. The cards never change buffers: the graphics card works out from the distance which are shown.
import * as THREE from 'three';
import { G, use, material, pass, COMMON } from './shaders.js';
import { drawBoughs, TILES, ROWS as BROWS } from './boughs.js';
import { COLS, LINES, MAXV, LEAF, BAND, LIGHT_V } from './treeLight.js';
import { FarWoods } from './farWoods.js';
import { shapeOf, WOODS, ROWS, PATCHES, POINT } from './treeShapes.js';
import { all, clamp, noise } from '../util.js';
import { around, runs, viewOf } from './runs.js';

// near trees read their points from a texture, so that one draw call can mix all kinds of tree
const PULL = /* glsl */`uniform highp sampler2D tV; uniform int uNV; vec4 vt(int i){ return texelFetch(tV, ivec2(i & 1023, i >> 10), 0); }\n`;
const NEAR_V = shadow => `attribute vec4 iA, iB; uniform sampler2D uNoise; uniform float uTime, uSnowLoad; uniform vec2 uWind; uniform vec3 uEye2; ${BAND}${PULL}
  varying vec3 vN; varying vec4 vT; ${shadow ? '' : 'varying vec3 vP, vS; varying vec2 vF;'}
  void main(){ int k = (int(iB.y + .5)*uNV + int(position.x + .5))*3; vec4 a = vt(k), b = vt(k + 1), c = vt(k + 2); vec2 f = bands(distance(iA.xyz + vec3(0., iA.w*.4, 0.), uEye2)); float lo = LOD == 0 ? 0. : f.x, hi = LOD == 0 ? f.x : f.y;
  if (hi - lo < ${shadow ? '.5' : '.004'}){ gl_Position = vec4(0., 0., 2., 1.); vN = vec3(0.); vT = vec4(0.); ${shadow ? '' : 'vP = vS = vec3(0.); vF = vec2(0.);'} return; }
  float co = cos(iB.x), s = sin(iB.x), wd = .82 + .36*fract(iB.z*7.31); mat2 R = mat2(co, s, -s, co); vec3 p = a.xyz; p.xz = R*p.xz*wd; p.y -= c.z*c.z*max(0., uSnowLoad - .3)*.55; p.xz += sway(iA.xyz, max(p.y, 0.), c.z, c.w, iA.w); vec3 w = iA.xyz + p*iA.w; vN = vec3(R*b.xz, b.y).xzy; vT = vec4(c.xy, b.w, a.w);
  ${shadow ? '' : 'vP = w; vS = vec3(iB.z, max(0., 1. - max(p.y, 0.)*1.25)*iB.w, a.y); vF = vec2(lo, hi);'} gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.); }`;
const NEAR_F = /* glsl */`uniform vec2 uWind; uniform float uMs; varying vec3 vP, vN, vS; varying vec4 vT; varying vec2 vF; ${LEAF}
  void main(){ float g = ign(gl_FragCoord.xy); if (g < vF.x || g >= vF.y) discard; vec3 V = normalize(uCam - vP), N = normalize(vN); float ao = vT.w*(1. - vS.y*.55), al = 1., sn; vec3 alb, Ng = N;
  if (vT.z > 7.5){ if (dot(N, V) < 0.) N = -N; Ng = N; alb = bark(vT.xy, vT.z, N, vec3(-normalize(uWind + 1e-4), 0.).xzy, vS.x, sn); }
  else { vec2 sl; bool top = gl_FrontFacing; vec4 l = leaf(vT.xy, vT.z, vT.w, vS.x, top, sat(N.y*1.5), sl, sn); float px = max(fwidth(vT.x), fwidth(vT.y))*512., lv = clamp(log2(px + 1e-3), 0., 3.); if (thin(vT.z)) al = sat((l.a - .09)*(1.6 + .7*lv)); else { al = l.a*(1. + .25*lv); al = sat((al - .45)/max(fwidth(al), .12) + .5); } if (al < (uMs > .5 ? .12 : .5)) discard; alb = l.rgb*(.80 + .40*vS.x);
    #if LOD < 1
    vec3 p1 = dFdx(vP), p2 = dFdy(vP); vec2 u1 = dFdx(vT.xy), u2 = dFdy(vT.xy); vec3 a2 = cross(p2, N), a1 = cross(N, p1), T = a2*u1.x + a1*u2.x, B = a2*u1.y + a1*u2.y; float q = max(dot(T, T), dot(B, B)); if (q > 1e-14) N = normalize(N + (T*sl.x + B*sl.y)/sqrt(q)*1.7);
    #endif
    if (!top){ N.y *= abs(vT.z - 3.) < .5 ? .2 : -.3; N = normalize(N); ao *= .78; } }
  float sv = sunVis(vP, Ng); vec3 am = ambient(vP, N, sv); vec3 c = leafLit(N, V, alb*ao, ao, sv, am); gl_FragColor = vec4(applyFog(c, vP), al); }`;
const NEAR_D = `varying vec4 vT; varying vec3 vN; uniform sampler2D tB; uniform float uSnowLoad; void main(){ if (vT.z < 7.5){ float k = floor(vT.z + .5); vec4 b = texture2D(tB, (vec2(mod(k, ${TILES}.), floor(k/${TILES}. + .01)) + clamp(vT.xy, .006, .994))/vec2(${TILES}., ${BROWS}.)); if (max(b.a, step(1. - uSnowLoad, b.b)) < (vT.z > 6.5 || abs(vT.z - 4.5) < .8 ? .18 : .42)) discard; } gl_FragColor = vec4(1.); }`;

// pictures of the trees: all kinds and sides in a single draw
const BAKE_V = `precision highp float; precision highp int; in vec3 position; in float iK; uniform vec4 uVar[${MAXV}]; uniform float uSnowLoad; ${PULL} out vec3 vN; out vec4 vT; out vec3 vL;
  void main(){ int v = int(iK)/8; int k = (v*uNV + int(position.x + .5))*3; vec4 a = vt(k), b = vt(k + 1), c = vt(k + 2); vec3 p = a.xyz; p.y -= c.z*c.z*max(0., uSnowLoad - .3)*.55; float q = mod(iK, 8.)/8.*6.2831853; vec3 to = vec3(sin(q), 0., cos(q)), r = vec3(to.z, 0., -to.x); vec2 s = vec2(dot(p, r)/uVar[v].x, (p.y + .03)/1.06); vL = vec3(s, float(v)*.13); vN = b.xyz; vT = vec4(c.xy, b.w, a.w); vec2 cell = vec2(float(v & 1)*8. + mod(iK, 8.), float(v >> 1)); gl_Position = vec4((cell + vec2(s.x*.5 + .5, s.y))/vec2(${COLS}., ${LINES}.)*2. - 1., -dot(p, to)*.8, 1.); }`;
const BAKE_F = `precision highp float; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; in vec3 vN; in vec4 vT; in vec3 vL; uniform sampler2D uNoise;\n#define texture2D texture\n#define sat(x) clamp(x, 0., 1.)\n#define PI 3.14159265\nuniform vec3 uSun, uSunCol; uniform vec2 uWind;
  ${LEAF} void main(){ if (abs(vL.x) > .985 || vL.y < .002 || vL.y > .998) discard; vec3 N = normalize(vN), alb; float ao = vT.w, al = 1., sn; if (vT.z > 7.5) alb = bark(vT.xy, vT.z, N, vec3(-normalize(uWind + 1e-4), 0.).xzy, .5, sn); else { vec2 sl; bool top = gl_FrontFacing; vec4 l = leaf(vT.xy, vT.z, vT.w, .5, top, sat(N.y*1.5), sl, sn); al = thin(vT.z) ? sat((l.a - .09)*2.6) : sat((l.a - .45)/.3 + .5); if (al < .1) discard; alb = l.rgb; if (!top){ N.y *= abs(vT.z - 3.) < .5 ? .2 : -.3; N = normalize(N); ao *= .78; } } o0 = vec4(sqrt(alb*ao), al); o1 = vec4(N*.5 + .5, 1.); }`;

// cards: light and haze are worked out at the corners, the picture and its normals per pixel
const FAR_V = shadow => `attribute vec4 iA, iB; ${shadow ? 'uniform vec3 uSun; uniform float uTime; uniform sampler2D uNoise;' : COMMON + LIGHT_V} uniform vec3 uEye2; uniform vec2 uWind; uniform vec4 uVar[${MAXV}]; ${BAND} varying vec4 vQ; varying vec3 vK; ${shadow ? '' : 'varying vec4 vS, vI; varying vec3 vTr, vAm; varying vec4 vV;'}
  void main(){ float f = bands(distance(iA.xyz + vec3(0., iA.w*.4, 0.), uEye2)).y; if (f > ${shadow ? '.5' : '.996'}){ gl_Position = vec4(0., 0., 2., 1.); vQ = vec4(0.); vK = vec3(0.); ${shadow ? '' : 'vS = vI = vV = vec4(0.); vTr = vAm = vec3(0.);'} return; }
  int v = int(iB.y + .5); vec4 S = uVar[v]; vec3 to = ${shadow ? 'uSun' : 'uEye2 - iA.xyz'}; to.y = 0.; to = normalize(to + vec3(1e-5, 0., 0.)); vec3 r = vec3(to.z, 0., -to.x); float az = fract((atan(to.x, to.z) + iB.x)/6.2831853)*8., wd = .82 + .36*fract(iB.z*7.31), y = position.y; vec2 q = vec2(position.x*mix(1., S.y, y), y);
  vec3 p = r*q.x*S.x*wd + vec3(0., y*1.06 - .03, 0.); p.xz += sway(iA.xyz, max(p.y, 0.), 0., 0., iA.w); vec3 P = iA.xyz + p*iA.w; vec2 c0 = vec2(float(v & 1)*8., float(v >> 1)); float k0 = floor(az), k1 = mod(k0 + 1., 8.); vQ = vec4(q.x*.5 + .5, y, c0); vK = vec3(k0, k1, fract(az)); gl_Position = projectionMatrix*viewMatrix*vec4(P, 1.);
  ${shadow ? '' : `vec3 Q = iA.xyz + vec3(uSun.x, 0., uSun.z)*S.x*iA.w*1.2 + vec3(0., mix(.18, .85, y)*iA.w, 0.) + r*q.x*S.x*iA.w*.5; float sv = sunVis(Q, vec3(0.)); vec4 g = giAt(P); float cr = 1. - max(0., 1. - y*1.25)*iB.w*.55; vec3 bn = .86*(uSunCol*max(uSun.y, 0.)/PI*sv + g.rgb)*.85*cr; vAm = bn; vec3 I = applyFog(vec3(0.), P); vTr = applyFog(vec3(1.), P) - I; vI = vec4(I, f); vS = vec4(iB.x, .80 + .40*iB.z, sv, mix(.35, 1., g.a)*cr); vV = vec4(normalize(uCam - P), cr);`} }`;
const FAR_F = /* glsl */`uniform sampler2D tA, tN; uniform float uMs; varying vec4 vQ; varying vec3 vK; varying vec4 vS, vI; varying vec3 vTr, vAm; varying vec4 vV; ${LEAF.slice(LEAF.indexOf('float ign'), LEAF.indexOf('vec2 tileUV'))}
  void main(){ float g = ign(gl_FragCoord.xy); if (g < vI.w) discard; float k = ign(gl_FragCoord.yx + 7.) > smoothstep(.465, .535, vK.z) ? vK.x : vK.y; const vec2 sz = 1./vec2(${COLS}., ${LINES}.); vec2 u = (vQ.zw + vec2(k, 0.) + vQ.xy)*sz, dx = dFdx(vQ.xy)*sz, dy = dFdy(vQ.xy)*sz; vec4 a = textureGrad(tA, u, dx, dy); if (a.a < .04) discard;
  float lod = log2(max(length(dy)*TILEPX, 1e-3)); float sharp = sat((a.a - .45)/.25 + .5), al = mix(sharp, min(1., a.a*1.08), sat(lod*.6)); if (uMs > .5 ? al < .10 : al < mix(.42, g, .55)) discard;
  vec3 n = textureGrad(tN, u, dx, dy).rgb*2. - 1.; float c = cos(vS.x), s = sin(vS.x); n.xz = mat2(c, s, -s, c)*n.xz; n = normalize(n); vec3 V = normalize(vV.xyz), alb = a.rgb*a.rgb*vS.y;
  vec3 am = shAmb(n)*vS.w*(.7 + .3*n.y) + vAm*(.5 - .5*n.y); float nl = dot(n, uSun), w = sat((nl + .38)/1.38), t = pow(sat(dot(-V, uSun)), 4.)*sat(1. - nl); vec3 o = alb*vV.w*(uSunCol*vS.z*(w + t*.55)*.80/PI + am); gl_FragColor = vec4(o*vTr + vI.rgb, al); }`;

export class Forest {
  constructor(engine) {
    this.e = engine; this.scale = 1; this.last = new THREE.Vector3(1e9, 0, 0); this.max = [600, 3200]; this.band = { value: new THREE.Vector4() }; this.eye = { value: new THREE.Vector3() }; this.uVar = { value: Array.from({ length: MAXV }, () => new THREE.Vector4(.2, .5, 1, 0)) }; this.uMs = { value: 1 };
    this.boughs = drawBoughs(engine.r, 512); const [tB, tS] = this.boughs.textures, own = { uBand: this.band, uEye2: this.eye, uMs: this.uMs, ...use('uWind', 'uWindM', 'uGust', 'uGustT', 'uNoise', 'uSnowLoad', 'uTime') }; this.lods = []; this.sets = []; this.tiles = [];
    for (const lod of [0, 1]) {
      const g = new THREE.InstancedBufferGeometry(), nP = PATCHES[lod], per = ROWS[lod] * 3, n = nP * per, X = []; g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1)); for (let q = 0; q < nP; q++) for (let j = 0; j < ROWS[lod] - 1; j++) for (let i = 0; i < 2; i++) { const a = q * per + j * 3 + i; X.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } g.setIndex(X); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(this.max[lod] * 8), 8); buf.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(buf, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(buf, 4, 4)); g.instanceCount = 0;
      const u = { ...own, tV: { value: null }, uNV: { value: n }, tB: { value: tB }, tS: { value: tS } }, mat = material({ vert: NEAR_V(false), frag: NEAR_F, uniforms: u, defines: { LOD: lod }, side: THREE.DoubleSide, alphaToCoverage: true }), dep = new THREE.ShaderMaterial({ vertexShader: NEAR_V(true), fragmentShader: NEAR_D, uniforms: u, defines: { LOD: lod }, side: THREE.DoubleSide });
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = -8 + lod; engine.scene.add(m); engine.caster(m, dep, lod ? 2 : 1); this.lods.push({ g, buf, u, n, m, tex: null }); this.sets.push({ n: 0, m, geo: g });
    }
    const px = this.px = 128; const mk = (o = {}) => new THREE.WebGLRenderTarget(px * COLS, px * 2 * LINES, { count: 2, type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o }); this.mk = mk; this.atlas = mk();
    this.farU = { ...own, uVar: this.uVar, tA: { value: this.atlas.textures[0] }, tN: { value: this.atlas.textures[1] } }; this.farMat = material({ vert: FAR_V(false), frag: FAR_F, uniforms: this.farU, defines: { TILEPX: (px * 2 * LINES).toFixed(1) }, side: THREE.DoubleSide, alphaToCoverage: true });
    this.farDep = new THREE.ShaderMaterial({ vertexShader: FAR_V(true), fragmentShader: `uniform sampler2D tA; varying vec4 vQ; varying vec3 vK; void main(){ if (texture2D(tA, (vQ.zw + vec2(vK.z > .5 ? vK.y : vK.x, 0.) + vQ.xy)/vec2(${COLS}., ${LINES}.)).a < .42) discard; gl_FragColor = vec4(1.); }`, uniforms: { ...this.farU, uSun: G.uSun }, side: THREE.DoubleSide });
    for (const [s, m] of [[engine.scene, this.farMat], [engine.shadowScene, this.farDep]]) { const q = new THREE.Mesh(new THREE.BufferGeometry(), m); q.visible = false; q.userData.still = true; s.add(q); } // never drawn: it lets ahead.js know about these two before any forest is loaded
    this.back = new FarWoods(this); this.mix = null; this.wood('other'); this.sets.push({ get n() { return this.f.shown; }, f: this, m: { visible: true } });
  }
  // the kinds of tree of this place, packed into one texture per level of detail
  wood(name) {
    if (this.mix === name) return; this.mix = name; this.kinds = (WOODS[name] || WOODS.other).slice(0, MAXV); this.baked = -9;
    this.lods.forEach((L, lod) => { const len = L.n * POINT, d = new Float32Array(Math.ceil(this.kinds.length * L.n * 3 / 1024) * 1024 * 4); this.kinds.forEach(([k], i) => { const s = shapeOf(k, lod); d.set(s.d.subarray(0, len), i * len); if (!lod) { let top = .06; for (let q = 0; q < s.d.length; q += POINT) if (s.d[q + 1] > .84) top = Math.max(top, Math.hypot(s.d[q], s.d[q + 2]) / s.wide); this.uVar.value[i].set(s.wide * 1.04, Math.min(1, top * 1.1 + .08), 1, 0); } }); L.tex?.dispose(); const t = L.tex = new THREE.DataTexture(d, 1024, d.length / 4096, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; L.u.tV.value = t; });
  }
  bakeAtlas() { // one draw for all kinds and sides, then a pass that carries the colours a little past the edges of each tree
    const r = this.e.r, B = this.bk ||= (() => { const g = new THREE.InstancedBufferGeometry(), s = this.lods[0].g; g.setAttribute('position', s.attributes.position); g.setIndex(s.index); g.boundingSphere = s.boundingSphere; g.setAttribute('iK', new THREE.InstancedBufferAttribute(Float32Array.from({ length: MAXV * 8 }, (_, i) => i), 1));
      const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { ...use('uSnowLoad', 'uNoise', 'uWind', 'uSun', 'uSunCol'), uVar: this.uVar, tV: this.lods[0].u.tV, uNV: this.lods[0].u.uNV, tB: this.lods[0].u.tB, tS: this.lods[0].u.tS }, vertexShader: BAKE_V, fragmentShader: BAKE_F }), q = new THREE.Mesh(g, m), sc = new THREE.Scene(); q.frustumCulled = false; sc.add(q);
      return { g, sc, cam: new THREE.Camera() }; })();
    B.g.instanceCount = this.kinds.length * 8; const raw = this.mk({ depthBuffer: true, samples: 4 }); r.setRenderTarget(raw); r.setClearColor(0, 0); r.clear(true, true, false); r.render(B.sc, B.cam); this.settle(raw, this.atlas); raw.dispose(); this.back.bake(); r.setRenderTarget(null); this.baked = G.uSnowLoad.value;
  }
  settle(raw, to) { const m = this.sm ||= new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { a: { value: null }, b: { value: null } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `precision highp float; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; uniform sampler2D a, b; void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec2 u = gl_FragCoord.xy/vec2(textureSize(a, 0)); vec4 c = texelFetch(a, p, 0), n = texelFetch(b, p, 0); float al = n.a; for (int i = 1; i < 7 && n.a < .02; i++){ c = textureLod(a, u, float(i)); n = textureLod(b, u, float(i)); } float k = max(n.a, .004); o0 = vec4(c.rgb/k, al); o1 = vec4(n.a < .004 ? vec3(.5, .8, .5) : n.rgb/k, 1.); }` }); m.uniforms.a.value = raw.textures[0]; m.uniforms.b.value = raw.textures[1]; pass(this.e.r, m, to); }
  pick(t) { const n = noise(t.x * .011 + 5, t.z * .011), h = (Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453 % 1 + 1) % 1; let sum = 0; const w = this.kinds.map(([, p, g]) => { const q = p * clamp(1 + g * n * 2.6, .04, 3); sum += q; return q; }); let a = h * sum; for (let i = 0; i < w.length; i++) if ((a -= w[i]) <= 0) return i; return 0; }
  load(T, made) {
    const B = T.spec?.base || {}; this.wood(B.type === 'real' ? B.loc : 'other'); made ||= all(this.make(T)); this.trees = T.trees; this.cells = made.cells;
    for (const q of this.tiles) { this.e.scene.remove(q.m); this.e.uncast(q.c); q.m.geometry.dispose(); q.c.m.geometry.dispose(); } this.tiles = made.tiles; for (const q of this.tiles) { this.e.scene.add(q.m); q.c = this.e.caster({ geometry: q.own, matrixWorld: q.m.matrixWorld, visible: true }, this.farDep, 3, 1); q.c.m.frustumCulled = true; }
    this.back.load(T, made.back); this.last.set(1e9, 0, 0);
  }
  // the same trees sorted for drawing, a few thousand at a time. Only for the wood that stands now
  *make(T) {
    const trees = T.trees, n = trees.length, cr = new Map(), key = (x, z) => ((x + 32768) >> 3) * 8192 + ((z + 32768) >> 3); for (const t of trees) { const k = key(t.x, t.z); cr.set(k, (cr.get(k) || 0) + 1); }
    const crowd = t => { let s = 0; for (let i = -8; i <= 8; i += 8) for (let j = -8; j <= 8; j += 8) s += cr.get(key(t.x + i, t.z + j)) || 0; return clamp((s - 3) / 15); };
    // near lists come from cells of 32 m; the cards lie sorted in tiles of 660 by 1000 m that are left out when they are not in view
    const cells = new Map(), tile = new Map(), tiles = []; let no = 0; yield;
    for (const t of trees) { if (++no % 4000 === 0) yield; t.v = t.f ? Math.min(t.k, this.kinds.length - 1) : this.pick(t); t.c = crowd(t); let k = (Math.floor(t.x / 32) + 512) * 1024 + Math.floor(t.z / 32) + 512, c = cells.get(k); if (!c) cells.set(k, c = { t: [], x: Math.floor(t.x / 32) * 32 + 16, z: Math.floor(t.z / 32) * 32 + 16 }); c.t.push(t); k = Math.floor((t.x - T.ox + 4950) / 660) * 100 + Math.floor((t.z - T.oz + 4000) / 1000); if (!(c = tile.get(k))) tile.set(k, c = []); c.push(t); }
    yield; const data = new Float32Array(Math.max(1, n) * 8), buf = new THREE.InstancedInterleavedBuffer(data, 8); let o = 0;
    const quad = new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3), ix = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
    const v = new THREE.Vector3(); for (const { L, b } of [...tile.values()].map(L => { const b = new THREE.Box3(); for (const t of L) { b.expandByPoint(v.set(t.x, t.y, t.z)); b.expandByPoint(v.set(t.x, t.y + t.s, t.z)); } return { L, b, a: around(b) }; }).sort((p, q) => p.a - q.a)) { yield; const at = o; for (const t of L) this.put(data, o++ * 8, t);
      const ball = b.getBoundingSphere(new THREE.Sphere()); ball.radius += 6; const [g, own] = [0, 1].map(() => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', quad); g.setIndex(ix); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(buf, 4, at * 8)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(buf, 4, at * 8 + 4)); g.instanceCount = L.length; g.boundingSphere = ball; return g; }), m = new THREE.Mesh(g, this.farMat); m.frustumCulled = false; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.userData.still = true; m.renderOrder = -6; tiles.push({ m, c: null, own, g, b, at, n: L.length, box: b.clone().expandByScalar(6) }); }
    return { cells, tiles, back: yield* this.back.make(T) };
  }
  put(a, i, t) { a[i] = t.x; a[i + 1] = t.y; a[i + 2] = t.z; a[i + 3] = t.s; a[i + 4] = t.r % 6.2831853; a[i + 5] = t.v; a[i + 6] = (t.r * 7.3) % 1; a[i + 7] = t.c; }
  get shown() { return this.tiles.reduce((s, t) => s + t.n, 0); }
  update(cam) { // choose the trees near the camera again when it has moved far enough
    { const view = viewOf(cam); runs(this.tiles, view); this.back.update(view); }
    if (this.seen !== this.e.q) { this.seen = this.e.q; this.warm = 3; } if (this.warm > 0 !== this.warming) { this.warming = this.warm > 0; for (const q of this.tiles) q.c.m.frustumCulled = !this.warming; } if (this.warm > 0) this.last.set(1e9, 0, 0); /* a new quality level: every kind is drawn once now, or the first tree that comes near stops the picture while its shader is built */
    const c = cam.position; this.eye.value.copy(c); this.uMs.value = ((this.e.q?.msaa ?? 4) > 0 || this.e.q?.up) ? 1 : 0; const d0 = 26 * this.scale, d1 = 75 * this.scale; this.band.value.set(d0 * .72, d0, d1 * .80, d1); if (!this.cells || (this.last.distanceTo(c) < 2.5 && this.sc === this.scale)) return; this.last.copy(c); this.sc = this.scale;
    const near = [[], []], r1 = d1 + 3; for (let i = Math.floor((c.x - r1) / 32); i <= Math.floor((c.x + r1) / 32); i++) for (let j = Math.floor((c.z - r1) / 32); j <= Math.floor((c.z + r1) / 32); j++) { const q = this.cells.get((i + 512) * 1024 + j + 512); if (q) for (const t of q.t) { const e = Math.hypot(t.x - c.x, t.y + t.s * .4 - c.y, t.z - c.z); if (e < d0 + 3) near[0].push([e, t]); if (e < r1 && e > d0 * .72 - 3) near[1].push([e, t]); } }
    this.lods.forEach((L, k) => { const l = near[k].sort((a, b) => a[0] - b[0]), n = Math.min(l.length, this.max[k]), a = L.buf.array; for (let i = 0; i < n; i++) this.put(a, i * 8, l[i][1]); L.g.instanceCount = this.sets[k].n = n; L.m.visible = n > 0; L.buf.clearUpdateRanges(); L.buf.addUpdateRange(0, n * 8); L.buf.needsUpdate = true; if (this.warm > 0 && !n) { L.m.visible = true; L.g.instanceCount = 1; } }); if (this.warm > 0 && !--this.warm) this.last.set(1e9, 0, 0);
  }
}
