// Terrain rendering: quadtree LOD displaced on the GPU, height/normal/surface textures, heightfield global illumination and snow tracks.
import * as THREE from 'three';
import { G, use, material, fsq, pass, rt, HEIGHT, ROCKS } from './shaders.js';
import { SnowMaps, Marks, TRACKS, SNOWMAP, SNOWLOOK, snowMaps, early } from './snow.js'; import { Field } from './gi.js';
import { WOODS_V, WOODS_F, uWoods } from './farWoods.js';
import { PW, PH, MN, FN } from '../terrain.js';
import { clamp, smooth } from '../util.js';

const GRID = 32, ROOT = 65536;
const f32tex = (data, w, h) => { const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.FloatType); t.internalFormat = 'R32F'; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

const VERT = /* glsl */`
attribute vec4 iNode; uniform vec4 uLod; uniform vec3 uEye; uniform vec2 uFoc; uniform sampler2D uPath; varying vec3 vP; varying float vD, vPath;
${HEIGHT}
${TRACKS}
${WOODS_V}void main(){ vec2 g = position.xz, w = iNode.xy + g*iNode.z; float r = iNode.w; float h0 = uLod.y;
  float d = min(distance(vec3(w.x, h0, w.y), uEye), distance(w, uFoc)); float k = clamp((d/r - .72)/.24, 0., 1.);
  vec2 q = g*${GRID}.; g = (q - fract(q*.5)*2.*k)/${GRID}.; w = iNode.xy + g*iNode.z; float h = groundH(w); d = length(vec3(w.x, h, w.y) - uEye);
  if (uLod.x > .5 && d < 40.) h += trkH(trkL(w, iNode.z/${GRID}.*.76*exp2(k)))*smoothstep(40., 25., d);
  vP = vec3(w.x, h, w.y); vD = d; vWood = woodAt(w); vPath = textureLod(uPath, vec2((w.y + 1024.)/2048., .5), 0.).r; gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`;

const FRAG = /* glsl */`
varying vec3 vP; varying float vD, vPath; uniform sampler2D uPlayN, uFarN, uSurf; uniform float uTreeLine, uForest, uBrushOn, uSnowLoad; uniform vec3 uBrush; uniform vec2 uWind; uniform vec4 uGust;
${ROCKS}${SNOWMAP}${SNOWLOOK}${WOODS_F}
vec2 grad(vec2 p){ float m = max(abs(p.x), abs(p.y)); vec2 a = abs(p); float e = min(512. - a.x, 1024. - a.y); vec2 g; if (m > 3990.) g = texture2D(uFarN, p/65536. + .5).rg; else { g = texture2D(uMidN, p/8192. + .5).rg; if (m > 3400.) g = mix(g, texture2D(uFarN, p/65536. + .5).rg, smoothstep(3400., 3990., m)); } if (e > 2.) g = mix(g, texture2D(uPlayN, playUV(p)).rg, smoothstep(2., 26., e)); return g; }
float ns(vec2 p){ return texture2D(uNoise, p).r; }
// snow before the wind: long wavering strands, the fine ones faster. p: downwind and across, go: how far the wind has come, w: how they waver
float strands(vec2 p, vec2 go, vec2 w){ vec2 a = p - go*.8, b = p - go*1.15; return (1. - abs(ns(vec2(a.x*.0042, (a.y + w.x)*.058)) - .5)*5.)*.60 + (1. - abs(ns(vec2(b.x*.015 + .3, (b.y + w.y)*.21 + .7)) - .5)*4.5)*.5; }
void main(){ vec3 P = vP, V = normalize(uCam - P); float d = vD; gX = dFdx(P.xz); gY = dFdy(P.xz); vec2 g = grad(P.xz); bool play = inPlay(P.xz); vec4 pn = play ? texture2D(uPlayN, playUV(P.xz)) : vec4(0., 0., -1., 1.); float bare = pn.b; vec3 Nm = normalize(vec3(-g.x, 1., -g.y)), N = Nm; float slope = length(g);
  vec4 sf = play ? texture2D(uSurf, playUV(P.xz)) : vec4(0., .7, 0., 0.); float edge = min(512. - abs(P.x), 1024. - abs(P.z));
  // rock breaks through where it is too steep to hold snow
  float n1 = ns(P.xz*.0031), n2 = ns(P.xz*.021 + .3), n3 = ns(P.xz*.13); float rk = 0.; vec3 alb = vec3(0.); float far = smoothstep(40., 260., d);
  if (!play || edge < 60.){ float wild = play ? smoothstep(60., 10., edge) : 1.; vec2 dg = vec2(ns(P.xz*.0072) - ns(P.xz*.0072 + vec2(.004, 0.)), ns(P.xz*.0072 + .5) - ns(P.xz*.0072 + vec2(.5, .504)))*3.2; N = normalize(Nm + vec3(dg.x, 0., dg.y)*wild*(.35 + slope)*mix(1.2, .8, smoothstep(600., 6000., d))); }
  if (!play){ float mm = smoothstep(2600., 7000., max(abs(P.x), abs(P.z))); slope *= 1. + mm*.55; float n4 = ns(vec2((P.x + P.z)*.0021, P.y*.0052)) - .5, n5 = ns(vec2((P.x - P.z)*.0083 + .3, P.y*.013)) - .5; slope += (n4*.8 + n5*.5)*smoothstep(.45, .8, slope); }
  float st = slope + (n1 - .5)*.5 + (n2 - .5)*.45 + (n3 - .5)*.2; rk = smoothstep(play ? .98 : .72, play ? 1.18 : .90, st - (play ? .5*smoothstep(75., 22., abs(P.x - vPath)) : 0.))*(1. - sf.r); if (bare > -.5) rk = mix(rk, smoothstep(.38, .62, bare + (n3 - .5)*.34 + (n2 - .5)*.2)*(1. - sf.r), smoothstep(6., 40., edge));
  // forest carpet beyond the instanced trees
  float fo = play ? 0. : woodCover(P, V, Nm, n1, n2, n3)*(1. - rk*.8);
  float path = play ? vPath : 0., ice = 0.; Snow sn; sn.s = sn.g = vec2(0.); sn.ao = sn.fluff = sn.dim = sn.glaze = 1.; sn.pack = sn.dep = sn.hard = 0.; sn.grain = .5; sn.sh = vec3(1.);
  float fresh = uWx.x, groom = sf.r*smoothstep(.95, .6, slope), wild = 1. - sf.r;
  if (d < 900.){ // long low drifts, 10 to 30 m, lying across the wind
    vec2 wp = RW*P.xz*vec2(.046, .017) + 2.; float h0 = ns(wp); vec2 dr = vec2(ns(wp + vec2(.014, 0.)) - h0, ns(wp + vec2(0., .014)) - h0)/.014*vec2(.046, .017); N = normalize(N - vec3(dr*RW, 0.).xzy*(.30 - .22*sf.r)*smoothstep(900., 200., d)*(.35 + .65*smoothstep(6., 45., d))); }
  vec3 Gn = N, tint = vec3(1.); if (d < 420. && rk < .99){ // the surface itself. On the run: what the groomer left, worn away where people ride. Beside it: what wind and sun made of the last snowfall
    vec2 q = vec2(P.x - path, P.z); vec3 wr = wornAt(q); float worn = wr.x, z1 = wr.y, z2 = wr.z, old = 1. - fresh, lap = 0., fade = smoothstep(420., 200., d);
    #if SNOW_MARCH > 0
    if (wild > .02 && play){ vec2 e = vec2(9./1024., 9./2048.), u = playUV(P.xz); lap = (texture2D(uPlayN, u + vec2(e.x, 0.)).r - texture2D(uPlayN, u - vec2(e.x, 0.)).r + texture2D(uPlayN, u + vec2(0., e.y)).g - texture2D(uPlayN, u - vec2(0., e.y)).g)/18.; }
    #endif
    // bent outward and facing the wind, the ground is blown hard; in the hollows the snow collects
    float hollow = smoothstep(.0, .02, lap), deep = smoothstep(.42, .80, sf.g + .15*hollow), expo = sat(smoothstep(.002, .022, -lap) + .5*smoothstep(.12, .45, dot(g, vec2(.8, .6))) - .6*hollow), sunny = smoothstep(.55, .85, dot(Nm, uSun));
    ice = iceAt(q, z2, sf.b*(1. - .5*wild))*old*(1. - .6*deep); Kind k; k.lane = 1.; k.ice = ice; k.cord = groom*(1. - worn*.94)*(1. - fresh*.85)*(1. - ice*.9); k.wind = wild*old*(1. - ice)*(1. - .75*uForest*smoothstep(uTreeLine + 60., uTreeLine - 160., P.y))*sat(expo*1.4*(1. - .35*deep) + (1. - deep)*smoothstep(.46, .62, z1)*.8); k.crust = wild*old*(1. - k.wind)*(1. - deep)*sunny*smoothstep(.56, .44, z2); k.pow = max(wild*(1. - max(k.wind, k.crust)), fresh*.8);
    k.tracks = (groom*mix(.22, .85, worn) + wild*(1. - .92*deep)*smoothstep(.52, .66, z1)*.5)*old*fade; k.skied = groom*worn*(.25 + 1.15*smoothstep(.28, .60, z2 + .15*sf.b))*old*fade; k.loose = (groom*worn*.05 + wild*.02*(1. - deep))*(1. - ice) + sf.a*.75*smoothstep(.38, .62, n3) + smoothstep(.55, .85, slope)*.22*smoothstep(.4, .65, n3)*mix(1., .4, max(deep, fresh)); k.sel = vec2(smoothstep(.35, .65, z2), smoothstep(.65, .35, z2)); k.sel /= max(max(k.sel.x, k.sel.y), .5);
    vec3 Lt = vec3(uSun.xz - Nm.xz*dot(uSun, Nm)/max(Nm.y, .3), dot(uSun, Nm)); sn = snowAt(P.xz, mat2(1.), P.xz, q, k, Lt, d);
    vec2 sl = sn.s*fade; Gn = normalize(N + vec3(-sl.x - sn.g.x, 0., -sl.y - sn.g.y)); N = normalize(N + vec3(-sl.x, 0., -sl.y));
    ice *= 1. - .6*sn.pack; tint = mix(vec3(1.), vec3(.925, .952, .975), sat(sn.hard*.85 + sn.pack*.3)); tint *= .985 + .03*n3; }
  ice *= .35 + .65*sn.glaze; tint = mix(tint, vec3(.74, .805, .85), ice*.85); float ao = sn.ao*(1. - sf.a*.45), sv = sunVis(P, Nm)*turn(Nm)*sn.dim; if (sf.a > 0.) sv *= 1. - sf.a*.72*smoothstep(150., 330., d);
  vec3 amb = snowAmb(P, Nm, N);
  sn.ao = ao; vec3 Hh = normalize(V + uSun), c = snowShade(P, N, Gn, Nm, V, d, sv, amb, sn, tint, ice, P.xz, vec3(Hh.xz/max(Hh.y, .05) - N.xz/max(N.y, .2), 1.));
  if (rk > .002) c = mix(c, rockLit(P, Nm, V, d, sv, amb, (1. - rk)*.35), rk);
  if (fo > .01) c = woodGround(c, fo, P, V, Nm, sv, amb, n2, n3);
  if (uWx.y > .01 && d < 520.){ // snow running along the ground where the wind is strong enough to lift it: thin snakes at first, in a gust a closed sheet. By them you see the gust coming
    vec2 q = RW*P.xz, go = RW*uWindO, gq = q/640.; float gu = textureLod(uNoise, gq - uGust.xy, 1.).a + .35*textureLod(uNoise, gq*3.7 - uGust.zw, 1.).a, k = smoothstep(0., 5.5, length(uWind)*pn.a*(1. + .23*gu) - mix(7., 8.6, groom*(1. - fresh)))*(1. - rk*.6)*uWx.y*smoothstep(520., 160., d);
    if (k > .004){ vec2 w = vec2((ns((q - go*.8)*vec2(.003, .006)) - .5)*6., (ns((q - go*1.15)*vec2(.008, .014) + .4) - .5)*1.8); float lo = .78 - .78*k, hi = lo + .42 + .5*k, m = smoothstep(lo, hi, strands(q, go, w)), sh = m, wide = smoothstep(60., 240., d), tau = .08 + .32*k, mu = sat(dot(-V, uSun)), sl = sat(dot(Nm, uSun));
#if SNOW_MARCH > 0
      if (d < 130.){ sh = smoothstep(lo, hi, strands(q + RW*uSun.xz/max(uSun.y, .22)*.35, go, w)); if (d < 40.) m *= mix(1., .4 + 1.2*ns(vec2((q.x - go.x*1.25)*.05, (q.y - go.y*1.25 + w.y)*.9)), smoothstep(40., 14., d)); } // its shadow lies beside it. Close by you see the threads it is made of
#endif
      m = mix(m, k*.8, wide); sh = mix(sh, k*.8, wide); c = mix(c*(1. - .62*sh*tau*sv*smoothstep(0., .2, sl)), uSunCol*sv*(.085 + .24*sl + .62*pow(mu, 5.)) + amb*1.05, .92*(1. - exp(-m*tau/max(dot(V, Nm), .07)))); } }
  c = applyFog(c, P); if (uBrushOn > .5){ float bd = length(P.xz - uBrush.xy)/uBrush.z; float ring = smoothstep(.035, .0, abs(bd - 1.)) + smoothstep(1., 0., bd)*.12; c = mix(c, vec3(9., 2.4, .3), ring*.75); }
  gl_FragColor = vec4(c, 1.); }`;

export class Ground {
  constructor(renderer, scene) {
    this.r = renderer; this.lodK = 2.6; this.leaf = 16; this.detail = 1; this.frame = 0;
    const g = new THREE.InstancedBufferGeometry(), v = [], ix = []; for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) v.push(i / GRID, 0, j / GRID);
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * (GRID + 1) + i, b = a + 1, c = a + GRID + 1, d = c + 1; (i + j) & 1 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); this.nodes = new THREE.InstancedBufferAttribute(new Float32Array(4 * 3000), 4); this.nodes.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iNode', this.nodes);
    this.foc = new THREE.Vector3(1e6, 0, 1e6); this.near = 1; this.uFoc = { value: new THREE.Vector2(1e6, 1e6) }; this.stamps = new Marks(renderer); this.maps = new SnowMaps(renderer, this.stamps); this.uLod = { value: new THREE.Vector4(1, 0, 0, 0) }; this.uEye = { value: new THREE.Vector3() }; this.uBrush = { value: new THREE.Vector3(0, 0, 10) }; this.uBrushOn = { value: 0 };
    const vu = { ...use('uPlayH', 'uMidH', 'uFarH', 'uTrack', 'uTrackO', 'uTrkF', 'uFine', 'uFineO', 'uPath'), ...uWoods, uLod: this.uLod, uEye: this.uEye, uFoc: this.uFoc };
    this.mat = material({ vert: VERT, frag: FRAG, uniforms: { ...vu, ...snowMaps(), ...use('uPlayN', 'uFarN', 'uSurf', 'uRock', 'uRockN', 'uTreeLine', 'uForest', 'uSnowLoad', 'uRockTint', 'uWind', 'uGust'), uBrush: this.uBrush, uBrushOn: this.uBrushOn } });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -5; scene.add(this.mesh);
    this.depthMat = new THREE.ShaderMaterial({ vertexShader: 'precision highp float;' + VERT, fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }', uniforms: vu, side: THREE.DoubleSide }); this.mesh.userData.depth = this.depthMat; early.flat.push(this.mat, this.depthMat);
    // derived textures
    const mip = { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 };
    this.nPlay = rt(PW, PH, mip); this.nMid = rt(MN, MN, mip); this.nFar = rt(FN, FN, mip); G.uPlayN.value = this.nPlay.texture; G.uMidN.value = this.nMid.texture; G.uFarN.value = this.nFar.texture;
    this.nm = fsq(`uniform highp sampler2D h; uniform sampler2D rk, wm; uniform ivec2 s; uniform float c, on; float a(ivec2 p){ return texelFetch(h, clamp(p, ivec2(0), s - 1), 0).r; }
      void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec3 w = vec3(1., 4., 1.)/6.; float x = 0., z = 0.; for (int j = -1; j <= 1; j++){ x += w[j + 1]*(a(p + ivec2(1, j)) - a(p + ivec2(-1, j))); z += w[j + 1]*(a(p + ivec2(j, 1)) - a(p + ivec2(j, -1))); } gl_FragColor = vec4(x, z, 0., 1.)/(2.*c); gl_FragColor.b = on > .5 ? texelFetch(rk, p, 0).r : -1.; /* bare rock, or -1 where only the steepness tells */ gl_FragColor.a = 1.; if (c < 2.){ // how much of the free wind runs along the ground here, for blowing snow: the map of wind.js, and the lips and dips its 8 m cells cannot see
      vec4 m = textureLod(wm, (gl_FragCoord.xy - vec2(512., 1024.))/vec2(1536., 2560.) + .5, 0.); float o = a(p), r = o - .5*(a(p - ivec2(5, 4)) + a(p + ivec2(5, 4))), t = max(max((a(p - ivec2(2, 1)) - o)/2.24, (a(p - ivec2(4, 3)) - o)/5.), (a(p - ivec2(8, 6)) - o)/10.); gl_FragColor.a = max(0., (m.r*2.4 - .2)*(1. - .82*m.a)*(1. + clamp(r*.6, -.5, .8))*(1. - .85*smoothstep(.24, .5, t))); } }`, { wm: G.uWindM, rk: { value: null }, on: { value: 0 }, h: { value: null }, s: { value: new THREE.Vector2() }, c: { value: 1 } });
    this.field = new Field(renderer); this.comp = this.field.comp;
    this.initTracks(1024); this.maps.fine(1024);
  }
  initTracks(n) { this.trN = n; this.stamps.size(0, n); }
  addStamp(...a) { this.stamps.add(...a); }
  tracks(focus) { const r = this.r, ac = r.autoClear; r.autoClear = false; this.stamps.update(focus); r.autoClear = ac; }
  snowed(k) { this.stamps.fade(k); }
  clearTracks() { this.stamps.redraw(.6); } // a new start: the lines you left are still there, a little softer every time

  // upload a freshly built terrain
  load(T) {
    this.T = T; for (const k of ['tPlay', 'tMid', 'tFar', 'tSurf', 'tPath', 'tRock']) this[k]?.dispose(); this.tRock = new THREE.DataTexture(T.rock || new Uint8Array(1), T.rock ? PW : 1, T.rock ? PH : 1, THREE.RedFormat); this.tRock.unpackAlignment = 1; this.tRock.needsUpdate = true;
    this.tPlay = f32tex(T.play, PW, PH); this.tMid = f32tex(T.mid, MN, MN); this.tFar = f32tex(T.far, FN, FN); this.tPath = f32tex(T.pathX, PH, 1);
    this.tSurf = new THREE.DataTexture(T.surf, PW, PH, THREE.RGBAFormat); this.tSurf.minFilter = THREE.LinearMipmapLinearFilter; this.tSurf.magFilter = THREE.LinearFilter; this.tSurf.generateMipmaps = true; this.tSurf.anisotropy = 4;
    G.uPlayH.value = this.tPlay; G.uMidH.value = this.tMid; G.uFarH.value = this.tFar; G.uSurf.value = this.tSurf; G.uPath.value = this.tPath; this.lit = false; this.canopy(); this.normals(true); this.composite(); this.stamps.forget(); this.maps.finish();
    // height bounds per quadtree node, for culling
    this.bounds = new Map();
  }
  canopy() { this.field.plant(this.T.trees); if (this.lit) this.relight(true); const s = this.T.surf; for (let i = 3; i < s.length; i += 4) s[i] = 0; for (const t of this.T.trees) { const R = 1.2 + t.s * .16, x0 = Math.max(0, t.x + 512 - R | 0), x1 = Math.min(PW - 1, t.x + 512 + R | 0), z0 = Math.max(0, t.z + 1024 - R | 0), z1 = Math.min(PH - 1, t.z + 1024 + R | 0); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const d = Math.hypot(i + .5 - 512 - t.x, j + .5 - 1024 - t.z) / R, k = (j * PW + i) * 4 + 3; if (d < 1) s[k] = Math.min(255, s[k] + (1 - d) * 210); } } this.tSurf.needsUpdate = true; }
  normals(all) { const u = this.nm.uniforms, f = (tx, w, h, c, t) => { u.h.value = tx; u.rk.value = this.tRock; u.on.value = t === this.nPlay && this.T.rock ? 1 : 0; u.s.value.set(w, h); u.c.value = c; pass(this.r, this.nm, t); }; f(this.tPlay, PW, PH, 1, this.nPlay); if (all) { f(this.tFar, FN, FN, 128, this.nFar); } }
  composite(soft) { // terrain plus shaped features on a 2 m grid, used by the light transport
    const T = this.T, c = this.comp, p = T.play; for (let j = 0; j < 1024; j++) for (let i = 0; i < 512; i++) { const k = j * 2 * PW + i * 2; c[j * 512 + i] = (p[k] + p[k + 1] + p[k + PW] + p[k + PW + 1]) * .25; }
    for (const o of T.features) if (o.off) { const x0 = clamp(Math.floor((o.x - o.R + 512) / 2), 0, 511), x1 = clamp(Math.ceil((o.x + o.R + 512) / 2), 0, 511), z0 = clamp(Math.floor((o.z - o.R + 1024) / 2), 0, 1023), z1 = clamp(Math.ceil((o.z + o.R + 1024) / 2), 0, 1023); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const x = i * 2 + 1 - 512, z = j * 2 + 1 - 1024, dx = x - o.x, dz = z - o.z, h = o.off(dx * o.c + dz * o.s, dx * o.s - dz * o.c); if (h > 0) c[j * 512 + i] = Math.max(c[j * 512 + i], T.ground(x, z) + h); } }
    this.relight(soft);
  }
  relight(soft) { this.field.relight(soft ? null : this.nMid); this.lit = true; }
  dirty(rect) { // after a brush stroke: push heights and refresh what depends on them
    this.tPlay.needsUpdate = true; this.tSurf.needsUpdate = true; this.normals(false);
  }
  updateGI(per = 1) { this.field.update(per, this.live, this.rest || 3, this.rest > 20 ? 40 : 150); }

  // choose quadtree nodes for a camera; `margin` inflates culling for shadow casters
  select(eye, frustum, maxDist = 1e9, coarse = 1) {
    const T = this.T, out = this.nodes.array, K = this.lodK * coarse, leaf = this.leaf, near = this.near, F = this.foc; let n = 0; const box = new THREE.Box3(), hy = T.ground(eye.x, eye.z); this.uLod.value.y = hy; this.uEye.value.copy(eye); this.uFoc.value.set(F.x, F.z);
    const bound = (x, z, s) => { const k = x + ',' + z + ',' + s; let b = this.bounds.get(k); if (!b) { let lo = 1e9, hi = -1e9; const st = s > 2048 ? 12 : 4; for (let i = 0; i <= st; i++) for (let j = 0; j <= st; j++) { const h = T.wide(x + s * i / st, z + s * j / st); lo = Math.min(lo, h); hi = Math.max(hi, h); } const pad = Math.min(s * .3, 260) + (this.pad || 14); this.bounds.set(k, b = [lo - pad, hi + pad]); } return b; };
    const walk = (x, z, s, b) => {
      b = s < 16 ? b : bound(x, z, s); box.min.set(x, b[0], z); box.max.set(x + s, b[1], z + s); const dx = Math.max(x - eye.x, 0, eye.x - x - s), dz = Math.max(z - eye.z, 0, eye.z - z - s), d = Math.min(Math.hypot(dx, dz, eye.y - hy), Math.hypot(Math.max(x - F.x, 0, F.x - x - s), Math.max(z - F.z, 0, F.z - z - s))); if (d > maxDist || (frustum && !frustum.intersectsBox(box))) return;
      if ((s > leaf || s > near && d < 34) && d < s * K * .5) { const h = s / 2; walk(x, z, h, b); walk(x + h, z, h, b); walk(x, z + h, h, b); walk(x + h, z + h, h, b); return; }
      if (n < 3000) out.set([x, z, s, s * K], n++ * 4);
    };
    walk(-ROOT / 2, -ROOT / 2, ROOT); this.mesh.geometry.instanceCount = n; this.nodes.clearUpdateRanges(); this.nodes.addUpdateRange(0, n * 4); this.nodes.needsUpdate = true; if (this.bounds.size > 60000) this.bounds.clear(); return n;
  }
}
