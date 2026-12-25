// The mountain as a map while you look for a place to start: contour lines, rock, cliffs, water, woods and steepness in white ink on black paper, laid over the ground the game has built, jumps and pipes included.
// The patterns are those of the maps on the pages (chart.js). It is one mesh of its own with its own depth, so once the ink covers everything the snow, the trees and their shadows need not be drawn at all.
import * as THREE from 'three';
import { G, HEIGHT, FRAG_HEAD, rt, fsq, pass } from './shaders.js'; import { INKLIB } from '../chart.js';
const GRID = 32, ROOT = 65536, INK = [.039, .039, .039];
const LAND = /* glsl */`uniform highp sampler2D uP; uniform float uCell; uniform vec4 uSea;\n`;
const VERT = HEIGHT + LAND + /* glsl */`attribute vec4 iNode; varying vec3 vP;
float hAt(vec2 p){ vec2 a = abs(p); float m = max(a.x, a.y), e = min(512. - a.x, 1024. - a.y); if (m > 4000.) return farH(p); float h = midH(p); if (m > 3400.) return mix(h, farH(p), smoothstep(3400., 4000., m)); return e > 2. ? mix(h, bs(uP, (p + vec2(512., 1024.))/uCell, vec2(1024., 2048.)/uCell), smoothstep(2., 26., e)) : h; }
void main(){ vec2 w = iNode.xy + (position.xz*${(1 + 2 / GRID).toFixed(4)} - ${(1 / GRID).toFixed(5)})*iNode.z; /* every tile reaches one cell under its neighbours: no gaps where a fine one meets a coarse one */ float h = hAt(w); if (uSea.y > .5) h = max(h, uSea.x); vP = vec3(w.x, h, w.y); gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`;
const FRAG = FRAG_HEAD + INKLIB + LAND + /* glsl */`uniform highp sampler2D uQ, uMidH, uFarH; uniform sampler2D uPlayN, uSurf; uniform vec4 uIv, uCut; uniform vec3 uInk, uLt; uniform float uSteep, uDpr, uPhoto; varying vec3 vP;
vec3 far(vec2 p){ vec3 r = sp(uFarH, p/128. + 256.); r.yz /= 128.; return r; } vec3 near(vec2 p){ vec3 r = sp(uMidH, p/8. + 512.); r.yz /= 8.; return r; }
vec3 land(vec2 p){ float m = max(abs(p.x), abs(p.y)), e = min(512. - abs(p.x), 1024. - abs(p.y)); if (m >= 4000.) return far(p); if (m > 3400.) return mix(near(p), far(p), smoothstep(3400., 4000., m)); if (e < 2.) return near(p); vec3 r = sp(uP, (p + vec2(512., 1024.))/uCell); r.yz /= uCell; return e > 26. ? r : mix(near(p), r, smoothstep(2., 26., e)); }
void main(){
  vec2 f = gl_FragCoord.xy, p = vP.xz, X = dFdx(p), Y = dFdy(p), c0 = p - uCut.xy; float r = length(c0), pr = max(length(vec2(dot(c0, X), dot(c0, Y)))/max(r, 1e-3), 1e-4), cut = clamp((uCut.z - r)/pr + .5, 0., 1.); if (cut <= 0.) discard;
  vec3 g = land(p); float s = length(vec2(dot(g.yz, X), dot(g.yz, Y))), mpp = max(length(X), length(Y)), e = min(512. - abs(p.x), 1024. - abs(p.y)), own = step(0., e), slope = length(g.yz), wet = uSea.y > .5 ? clamp((uSea.x + .4 - g.x)/max(s, .02) + .5, 0., 1.) : 0.;
  vec3 n = normalize(vec3(-g.y*1.15, 1., -g.z*1.15)); float rel = dot(n, uLt) - uLt.y, c = clamp(.07 + sqrt(max(g.x, 0.)/7000.)*.05 + rel*.30, .035, .9);
  vec4 pn = texture2D(uPlayN, (p + vec2(512., 1024.))/vec2(1024., 2048.)); float rock = own > .5 && pn.b > -.5 ? smoothstep(.4, .6, pn.b) : smoothstep(1.08, 1.3, slope), wall = smoothstep(1.43, 1.73, slope); rock *= 1. - wet;
  float hatch = uDpr < 1.5 ? clamp(1. - abs(fract((f.x - f.y)/5.) - .5)*3.6, 0., 1.) : clamp(1.05 - abs(fract((f.x - f.y)/(uDpr*4.2)) - .5)*uDpr*4.2, 0., 1.), ink = 0., near1 = smoothstep(12., 5., mpp);
  if (uSteep > .5){ if (wet < .5 && own > .5){ float P = uDpr*5.; vec2 m = mid(f, P); float k = steps(length(sp(uQ, (p + (m - f).x*X + (m - f).y*Y + vec2(512., 1024.))/4.).yz)/4.); ink = (k > 8. ? 1. : k > 0. ? clamp(k*uDpr + .5 - distance(f, m), 0., 1.) : 0.)*.92; } }
  else { ink = max(rock*hatch*.62, wall*(1. - wet)*max(hatch, .30)*.95)*near1; if (own > .5){ float wood = texture2D(uSurf, (p + vec2(512., 1024.))/vec2(1024., 2048.)).a*(1. - wet), P = uDpr*4.; vec2 m = mid(f, P); ink = max(ink, mix(smoothstep(.05, .30, wood)*clamp(uDpr*.95 + .5 - distance(f, m), 0., 1.)*.62, smoothstep(.25, .6, wood)*.55, smoothstep(.8, .3, mpp))); } }
  float ln = max(iso(g.x, s, uIv.x, uDpr)*uIv.y*(1. - rock*.75), iso(g.x, s, uIv.z, 1.7*uDpr)*uIv.w)*(1. - wet); if (uPhoto > .5){ float a = max(ln*.62, (1. - own)*.30); gl_FragColor = vec4(uInk*a, a)*cut; return; }
  ink = mix(ink, uSteep > .5 && ink > .5 ? 0. : max(ink, ln), ln); if (wet > 0.){ float w = clamp(1. - abs(fract(f.y/(uDpr*5.)) - .5)*uDpr*5./(.5*uDpr + .5) + .35, 0., 1.); c = mix(c, .03, wet); ink = max(ink*(1. - wet), wet*w*.30); float d = abs(g.x - uSea.x - .4)/max(s, .02); ink = max(ink, clamp(.6*uDpr + .5 - d, 0., 1.)*.95*step(s, 60.)); }
  float o = mix(.42, 1., own); c = mix(.045, c, mix(.55, 1., own)); c = (c - .04)/.92 + (1. - c)*ink*o; c = mix(c, 1., clamp(uCut.w*uDpr + .5 - abs(uCut.z - r)/pr, 0., 1.)*step(.01, uCut.w)); gl_FragColor = vec4(mix(uInk, vec3(.957), clamp(c, 0., 1.))*cut, cut); }`;
// lines on the ground as wide as asked for on the screen. c: what it is (0 a line, 1 the way down from a landing, 2 a lift, 3 the edge of the field, 4 where a line ends, 5 a jump or a rail), which one, metres along it at both ends
const LINE_V = /* glsl */`attribute vec3 a, b; attribute vec4 c; uniform mat4 uVP; uniform vec2 uRes; uniform float uDpr, uOn, uCase; varying vec2 vQ; varying vec3 vK; varying vec4 vS;
void main(){ vec4 A = uVP*vec4(a, 1.), B = uVP*vec4(b, 1.); vec2 p = (A.xy/A.w*.5 + .5)*uRes, q = (B.xy/B.w*.5 + .5)*uRes, d = q - p; float L = length(d); d = L > .01 ? d/L : vec2(1., 0.); float on = abs(c.y - uOn) < .5 && c.x != 2. && c.x != 3. ? 1. : 0., w = (c.x < 1.5 ? mix(1.5, 3.4, on) : c.x < 3.5 ? 1. : c.x < 4.5 ? mix(6., 9., on) : mix(3.6, 9., on))*uDpr, e = w*.5 + uCase*1.6*uDpr + 1.;
  vec2 at = mix(p - d*e, q + d*e, position.x) + vec2(-d.y, d.x)*e*position.y; vQ = vec2(mix(-e, L + e, position.x), e*position.y); vK = vec3(c.x, w, on); vS = vec4(c.zw, L, max(length(b - a), 1e-3)); gl_Position = min(A.w, B.w) < 1. || uCase > .5 && c.x > 1.5 && c.x < 3.5 ? vec4(2., 2., 2., 1.) : vec4(at/uRes*2. - 1., 0., 1.); }`;
const LINE_F = FRAG_HEAD + /* glsl */`uniform float uDpr, uCase, uShow; uniform vec3 uInk; varying vec2 vQ; varying vec3 vK; varying vec4 vS;
void main(){ float D = length(vec2(max(max(-vQ.x, vQ.x - vS.z), 0.), vQ.y)), a = clamp(vK.y*.5 + uCase*1.6*uDpr + .5 - D, 0., 1.), m = vS.x + (vS.y - vS.x)*clamp(vQ.x/max(vS.z, .01), 0., 1.), px = vS.z/vS.w; if (uCase < .5){ float P = (vK.x == 1. ? 8. : 5.)*uDpr, S = exp2(floor(log2(max(P/max(px, 1e-4), 1e-4)) + .5)); /* dashes in whole steps of metres, so that they stand still on the ground */ if (vK.x == 1. || vK.x == 3.) a *= smoothstep(.0, .12, abs(fract(m/S) - .5) - (vK.x == 1. ? .22 : .30)); if (vK.x == 3.) a *= .75; if (vK.x == 2.) a *= .8; }
  a *= uShow; vec3 k = uCase > .5 ? uInk : vec3(.957); if (vK.x == 4. && uCase < .5 && vK.z < .5) k = mix(vec3(.957), uInk, clamp(vK.y*.5 - 1.2*uDpr + .5 - D, 0., 1.)); gl_FragColor = vec4(k*a, a); }`;
const tex = (a, w, h) => { const t = new THREE.DataTexture(a, w, h, THREE.RedFormat, THREE.FloatType); t.internalFormat = 'R32F'; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

export class MapInk {
  constructor(e) {
    this.e = e; this.solo = false; this.cam = new THREE.PerspectiveCamera(); this.scene = new THREE.Scene(); this.layer = 0; this.on = -1; const v = x => ({ value: x }), g = this.g = new THREE.InstancedBufferGeometry(), P = [], I = [];
    for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) P.push(i / GRID, 0, j / GRID); for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * (GRID + 1) + i, b = a + 1, c = a + GRID + 1, d = c + 1; (i + j) & 1 ? I.push(a, c, b, b, c, d) : I.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); this.nodes = new THREE.InstancedBufferAttribute(new Float32Array(4 * 1600), 4); this.nodes.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iNode', this.nodes); g.instanceCount = 0;
    this.u = { uP: v(null), uQ: v(null), uMidH: G.uMidH, uFarH: G.uFarH, uPlayN: G.uPlayN, uSurf: G.uSurf, uCell: v(2), uSea: v(new THREE.Vector4()), uIv: v(new THREE.Vector4(20, .5, 100, .95)), uCut: v(new THREE.Vector4(0, 0, 1e6, 0)), uInk: v(new THREE.Vector3(...INK)), uLt: v(new THREE.Vector3(.55, .58, .6)), uSteep: v(0), uDpr: v(1), uPhoto: v(0) };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: 'precision highp float;' + VERT, fragmentShader: FRAG, uniforms: this.u, transparent: false })); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    const q = this.lg = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3)); q.setIndex([0, 1, 2, 2, 1, 3]); this.lu = { uVP: v(new THREE.Matrix4()), uRes: v(new THREE.Vector2(1, 1)), uDpr: this.u.uDpr, uOn: v(-1), uShow: v(1), uInk: this.u.uInk }; this.strokes([]);
    for (const k of [1, 0]) { const m = new THREE.Mesh(q, new THREE.ShaderMaterial({ vertexShader: 'precision highp float;' + LINE_V, fragmentShader: LINE_F, uniforms: { ...this.lu, uCase: v(k) }, depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor })); m.frustumCulled = false; m.renderOrder = 2 - k; this.scene.add(m); }
    this.put = fsq('uniform sampler2D t; void main(){ gl_FragColor = textureLod(t, vUv, 0.); }', { t: v(null) }, {}, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); e.r.compile(this.scene, this.cam); // the driver starts on them now, beside everything else
  }
  // a new mountain: its ground on a 2 m grid with the jumps in it (ground.js has that for the light), and on a 4 m grid for looking from far away and for the steepness
  load(ground) {
    const a = ground.comp, b = new Float32Array(256 * 512); for (let j = 0; j < 512; j++) for (let i = 0, n = j * 1024; i < 256; i++, n += 2) b[j * 256 + i] = (a[n] + a[n + 1] + a[n + 512] + a[n + 513]) * .25;
    this.a?.dispose(); this.b?.dispose(); this.a = tex(a.slice(), 512, 1024); this.b = tex(b, 256, 512); this.u.uQ.value = this.b; const w = ground.T.water; this.u.uSea.value.set(w ?? 0, w === null || w === undefined ? 0 : 1, 0, 0);
  }
  // L: [{ kind, no, pts: [[x, y, z], ...] }]
  strokes(L) {
    const A = [], B = [], C = []; for (const { kind, no = -9, pts } of L) { let s = 0; if (pts.length === 1) { A.push(...pts[0]); B.push(...pts[0]); C.push(kind, no, 0, 0); } for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); A.push(...p); B.push(...q); C.push(kind, no, s, s + d); s += d; } }
    const at = (n, a, k) => this.lg.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(a.length ? a : k), k)); at('a', A, 3); at('b', B, 3); at('c', C, 4); this.lg.instanceCount = A.length / 3;
  }
  // tiles fine enough for this view: cells of about four pixels around x, z, coarser further away
  tiles(x, z, mpp, span) {
    const key = [Math.round(x / 40), Math.round(z / 40), Math.round(Math.log2(mpp) * 4)].join(); if (key === this.key) return; this.key = key; const out = this.nodes.array; let n = 0;
    const walk = (X, Z, s) => { const dx = Math.max(X - x, 0, x - X - s), dz = Math.max(Z - z, 0, z - Z - s), far = Math.abs(X + s / 2) - s / 2 > 512 || Math.abs(Z + s / 2) - s / 2 > 1024, want = Math.max(.5, mpp * (far ? 9 : 4.5) * (1 + Math.max(0, Math.hypot(dx, dz) / span - 1) * 2.5)); if (s / GRID > want && s > 16) { const h = s / 2; walk(X, Z, h); walk(X + h, Z, h); walk(X, Z + h, h); walk(X + h, Z + h, h); } else if (n < 1600) out.set([X, Z, s, 0], n++ * 4); };
    walk(-ROOT / 2, -ROOT / 2, ROOT); this.g.instanceCount = n; this.nodes.clearUpdateRanges(); this.nodes.addUpdateRange(0, n * 4); this.nodes.needsUpdate = true;
  }
  // v: x, z (what lies in the middle), d (how far away the eye is), mpp (metres per css pixel there), span (metres from top to bottom), yaw, cut: [x, z, radius, width of its edge], show (0-1, the lines), iv: [interval, strength, interval, strength]
  set(cam, v) {
    this.v = v; const c = this.cam; c.position.copy(cam.position); c.quaternion.copy(cam.quaternion); c.fov = cam.fov; c.aspect = cam.aspect; c.near = Math.max(2, v.d * .12); c.far = Math.max(20000, v.d * 14); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.lu.uVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const u = this.u, fine = v.mpp < 1.5; u.uP.value = fine ? this.a : this.b; u.uCell.value = fine ? 2 : 4; u.uCut.value.set(...v.cut); u.uIv.value.set(...v.iv); u.uSteep.value = this.layer === 1 ? 1 : 0; u.uPhoto.value = this.layer === 2 ? 1 : 0; const s = Math.sin(v.yaw), k = Math.cos(v.yaw); u.uLt.value.set(.55 * k + .6 * s, .58, -.55 * s + .6 * k); this.lu.uOn.value = this.on; this.lu.uShow.value = v.show; this.tiles(v.x, v.z, v.mpp, v.span);
  }
  draw() {
    if (!this.v || !this.a || this.off) return; const e = this.e, r = e.r; if (this.solo) { e.resize(); e.shInit = 0; r.info.reset(); } const W = e.W, H = e.H, n = e.q.msaa || e.q.up ? 4 : 0; if (!this.t || this.t.width !== W || this.t.height !== H) { this.t?.dispose(); this.t = rt(W, H, { type: THREE.UnsignedByteType, depthBuffer: true, samples: n }); }
    this.u.uDpr.value = W / Math.max(1, r.domElement.clientWidth); this.lu.uRes.value.set(W, H); const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.t); r.setClearColor(new THREE.Color(...(this.solo ? INK : [0, 0, 0])), this.solo ? 1 : 0); r.clear(true, true, false); r.render(this.scene, this.cam); this.put.uniforms.t.value = this.t.texture; pass(r, this.put, null); r.autoClear = ac; r.setClearColor(0, 1);
  }
  // everything goes up to the card and through the driver once, behind the loading screen
  prime(ground, cam) { this.load(ground); this.key = ''; this.set(cam, { x: 0, z: 0, d: 4000, mpp: 2, span: 2000, yaw: 0, cut: [0, 0, 1e6, 0], show: 1, iv: [20, .5, 100, .95] }); const r = this.e.r, t = rt(64, 64, { type: THREE.UnsignedByteType, depthBuffer: true }); r.setRenderTarget(t); r.clear(true, true, false); r.render(this.scene, this.cam); r.setRenderTarget(null); t.dispose(); this.v = null; }
  free() { this.v = null; this.solo = false; this.t?.dispose(); this.t = null; }
}
