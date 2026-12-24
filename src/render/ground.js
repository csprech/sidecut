// Terrain rendering: quadtree LOD displaced on the GPU, height/normal/surface textures, heightfield global illumination and snow tracks.
import * as THREE from 'three';
import { G, use, material, fsq, pass, rt, HEIGHT, ROCKS, snowUniforms } from './shaders.js';
import { SnowMaps, Stamps, TRACKS, SNOWMAP } from './snow.js';
import { PW, PH, MN, FN } from '../terrain.js';
import { clamp, smooth } from '../util.js';

const GRID = 32, ROOT = 65536;
const f32tex = (data, w, h) => { const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.FloatType); t.internalFormat = 'R32F'; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

const VERT = /* glsl */`
attribute vec4 iNode; uniform vec4 uLod; uniform vec3 uEye; uniform vec2 uFoc; uniform sampler2D uPath; varying vec3 vP; varying float vD, vPath;
${HEIGHT}
${TRACKS}
void main(){ vec2 g = position.xz, w = iNode.xy + g*iNode.z; float r = iNode.w; float h0 = uLod.y;
  float d = min(distance(vec3(w.x, h0, w.y), uEye), distance(w, uFoc)); float k = clamp((d/r - .72)/.24, 0., 1.);
  vec2 q = g*${GRID}.; g = (q - fract(q*.5)*2.*k)/${GRID}.; w = iNode.xy + g*iNode.z; float h = groundH(w); d = length(vec3(w.x, h, w.y) - uEye);
  if (uLod.x > .5 && d < 40.){ float c = iNode.z/${GRID}., f = fineW(w), a = wideW(w); vec4 s = vec4(0.); if (f > 0.) s = textureLod(uFine, w/uFineO.z, max(0., log2(c/(uFineO.w*uFineO.z)) + k - .4))*f; if (f < 1. && a > 0.) s += textureLod(uTrack, (w - uTrackO.xy)/uTrackO.z + .5, max(0., log2(c/(uTrackO.w*uTrackO.z)) + k - .4))*a*(1. - f); h += trkH(s)*smoothstep(40., 25., d); }
  vP = vec3(w.x, h, w.y); vD = d; vPath = textureLod(uPath, vec2((w.y + 1024.)/2048., .5), 0.).r; gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`;

const FRAG = /* glsl */`
varying vec3 vP; varying float vD, vPath; uniform sampler2D uPlayN, uFarN, uSurf; uniform float uTreeLine, uForest, uBrushOn, uSnowLoad; uniform vec3 uBrush; uniform vec2 uWind;
${ROCKS}${SNOWMAP}
vec2 grad(vec2 p){ float m = max(abs(p.x), abs(p.y)); vec2 a = abs(p); float e = min(512. - a.x, 1024. - a.y); vec2 g; if (m > 3990.) g = texture2D(uFarN, p/65536. + .5).rg; else { g = texture2D(uMidN, p/8192. + .5).rg; if (m > 3400.) g = mix(g, texture2D(uFarN, p/65536. + .5).rg, smoothstep(3400., 3990., m)); } if (e > 2.) g = mix(g, texture2D(uPlayN, playUV(p)).rg, smoothstep(2., 26., e)); return g; }
float ns(vec2 p){ return texture2D(uNoise, p).r; }
void main(){ vec3 P = vP, V = normalize(uCam - P); float d = vD; vec2 g = grad(P.xz); bool play = inPlay(P.xz); vec3 Nm = normalize(vec3(-g.x, 1., -g.y)), N = Nm; float slope = length(g);
  vec4 sf = play ? texture2D(uSurf, playUV(P.xz)) : vec4(0., .7, 0., 0.); float edge = min(512. - abs(P.x), 1024. - abs(P.z));
  // rock breaks through where it is too steep to hold snow
  float n1 = ns(P.xz*.0031), n2 = ns(P.xz*.021 + .3), n3 = ns(P.xz*.13); float rk = 0.; vec3 alb = vec3(0.); float far = smoothstep(40., 260., d);
  if (!play || edge < 60.){ float wild = play ? smoothstep(60., 10., edge) : 1.; vec2 dg = vec2(ns(P.xz*.0072) - ns(P.xz*.0072 + vec2(.004, 0.)), ns(P.xz*.0072 + .5) - ns(P.xz*.0072 + vec2(.5, .504)))*3.2; N = normalize(Nm + vec3(dg.x, 0., dg.y)*wild*(.35 + slope)*mix(1.2, .8, smoothstep(600., 6000., d))); }
  if (!play){ float mm = smoothstep(2600., 7000., max(abs(P.x), abs(P.z))); slope *= 1. + mm*.55; float n4 = ns(vec2((P.x + P.z)*.0021, P.y*.0052)) - .5, n5 = ns(vec2((P.x - P.z)*.0083 + .3, P.y*.013)) - .5; slope += (n4*.8 + n5*.5)*smoothstep(.45, .8, slope); }
  float st = slope + (n1 - .5)*.5 + (n2 - .5)*.45 + (n3 - .5)*.2; rk = smoothstep(play ? .98 : .72, play ? 1.18 : .90, st - (play ? .5*smoothstep(75., 22., abs(P.x - vPath)) : 0.))*(1. - sf.r);
  // forest carpet beyond the instanced trees
  float fo = 0.; if (!play){ float box = max(abs(P.x) - 900., abs(P.z) - 1500.); float line = uTreeLine + (n1 - .5)*260.; fo = sat(.55 + uForest*.6)*step(.06, uForest)*smoothstep(-.12, .12, (box + 95.)/260. + (n1 - .5)*1.1 + (n2 - .5)*.5)*smoothstep(line + 60., line - 160., P.y)*smoothstep(.95, .7, slope)*smoothstep(.40, .56, ns(P.zx*.000093 + 2.1)*.4 + ns(P.xz*.00047 + 7.3)*.3 + n1*.17 + n2*.17 + .16*(uForest - .4) - .17*smoothstep(.12, .02, length(g))); }
  float micro = smoothstep(90., 8., d); float path = 0.;
  if (play) path = vPath;
  float ao = 1., sparkle = 1., msh = 1.; vec3 tint = vec3(1.); float groom = sf.r*smoothstep(.95, .6, slope)*(1. - uWx.x), wild = 1. - sf.r*(1. - uWx.x);
  { float wx = ns(P.xz*vec2(.05, .013) + 2.); float w2 = ns(P.xz*vec2(.05, .013) + vec2(2.012, 2.)); N = normalize(N + vec3((wx - w2)*1.25, 0., 0.)*(1. - sf.r*.75)*smoothstep(700., 60., d)); }
  if (d < 420. && rk < .99){ // the surface itself: corduroy the groomer left, worn away where people ride, then grain, chunks, old lines and fresh tracks
    vec2 q = vec2(P.x - path, P.z); float z1 = ns(q*.0091 + .17), z2 = ns(q*.027 + .61), worn = sat(smoothstep(.40, .56, z1*.65 + z2*.35 + .05*smoothstep(26., 4., abs(q.x)))*1.1); float traffic = groom*mix(.30, 1., worn) + wild*smoothstep(.52, .66, z1)*.30;
    float u = q.x, fw = fwidth(u), a = smoothstep(.031, .008, fw), wob = ns(q*vec2(.3, .02)), seam = smoothstep(.12, .0, abs(fract(u/5.6) - .5)*5.6)*smoothstep(70., 20., d);
    float canopy = sf.a, fresh = max(wild*smoothstep(.45, .85, sf.g), uWx.x), loose = wild*(.10 + .10*smoothstep(.5, .7, z2))*mix(1., .25, fresh) + canopy*.45 + smoothstep(.45, .8, slope)*.25*mix(1., .4, fresh); vec3 Lt = vec3(uSun.xz - Nm.xz*dot(uSun, Nm)/max(Nm.y, .3), dot(uSun, Nm)); vec2 sel = vec2(smoothstep(.35, .65, z2), smoothstep(.65, .35, z2)); sel /= max(max(sel.x, sel.y), .5);
    Snow sn = snowAt(P.xz, mat2(1.), P.xz, q, traffic*smoothstep(420., 160., d)*mix(1., .35, fresh)*(1. - uWx.x), loose, mix(mix(wild, -.62, fresh), -.16, uWx.x), Lt, d, sel); float cord = groom*(1. - worn*.92)*(1. - sn.pack)*(1. - sat(sn.dep*60.)); vec2 cs = vec2(cos(u*2.*PI/.062 + wob*2.)*.27*a*(.7 + .5*wob) + sign(fract(u/5.6) - .5)*seam*.35, 0.)*cord;
    float fade = smoothstep(420., 220., d); vec2 sl = (sn.s*mix(1.35, 1., smoothstep(30., 120., d)) + cs)*fade; N = normalize(N + vec3(-sl.x, 0., -sl.y)); ao *= sn.ao; msh = sn.sh; sparkle *= 1. - .5*sn.pack; tint *= mix(vec3(1.), vec3(.965, .985, 1.), sat(sn.dep*14.)*.7); }
  ao *= 1. - sf.a*.45; tint *= mix(1., .965 + .07*n3, micro); if (sf.b > .15) tint = mix(tint, vec3(.86, .93, .98), sat(sf.b - .15)*.8);
  float sv = sunVis(P, Nm)*mix(1., msh, .82); if (sf.a > 0.) sv *= 1. - sf.a*.72*smoothstep(150., 330., d);
  vec4 gi = giAt(P); vec3 shM = shAmb(Nm), shN = shAmb(N); vec3 rt_ = clamp(shN/max(shM, vec3(1e-4)), vec3(.4), vec3(1.6)); vec3 amb = gi.rgb*mix(rt_*sqrt(rt_), sqrt(rt_), smoothstep(.5, .8, uCloud))*clamp(1. + (N.y - Nm.y)*.55, .6, 1.);
  vec3 c = snowLit(P, N, Nm, V, d, sv, amb, ao, sparkle*(1. - sf.r*.35), tint);
  if (sf.b > .2){ float ic = sat(sf.b - .2)*(1. - sf.r*.4); vec3 r = reflect(-V, normalize(mix(Nm, N, .35))); c += skyLod(vec3(r.x, abs(r.y), r.z), 2.5)*ic*(.04 + .7*pow(1. - sat(dot(Nm, V)), 5.)); }
  if (rk > .002) c = mix(c, rockLit(P, Nm, V, d, sv, amb, (1. - rk)*.35), rk);
  if (fo > .01){ vec2 cp = P.xz*.085 + (ns(P.xz*.011) - .5)*1.4, ci = floor(cp), cf = fract(cp) - .5 - (vec2(hash1(ci), hash1(ci + 7.)) - .5)*.55; float crown = smoothstep(.62, .1, length(cf))*smoothstep(5200., 900., d), tr = ns(P.xz*.035)*.6 + ns(P.xz*.11)*.4; vec3 fN = normalize(Nm + vec3(ns(P.xz*.05) - .5, 0., ns(P.zx*.05) - .5)*2.4 + vec3(cf.x, 0., cf.y)*2.6*smoothstep(5200., 900., d)); vec3 fa = mix(vec3(.022, .036, .028), vec3(.55, .62, .68), smoothstep(.56, .82, tr + uSnowLoad*.10)*.2 + crown*(.05 + uSnowLoad*.22)*hash1(ci + 3.)); fa *= mix(1., .45 + .75*crown, smoothstep(5200., 900., d)); vec3 fc = lit(P, fN, V, fa, .97, vec3(.008), .6, sv, amb*.7, .2); c = mix(c, fc, smoothstep(.12, .62, fo + (n3 - .5)*.5)*.96); }
  if (uWx.y > .01 && d < 260.){ // snow running along the ground in the wind
    vec2 wd = normalize(uWind + 1e-4), p2 = P.xz - uWindO*1.4, p3 = P.xz - uWindO*1.9; float side = dot(P.xz, vec2(-wd.y, wd.x)); float a1 = dot(p2, wd), a2 = dot(p3, wd), b1 = side + (ns(vec2(a1*.004, side*.004)) - .5)*7.; float r1 = 1. - abs(ns(vec2(a1*.0055, b1*.046)) - .5)*5., r2 = 1. - abs(ns(vec2(a2*.016 + .3, b1*.13 + .7)) - .5)*4.5, gst = smoothstep(.40, .64, ns(vec2(a1*.0023 + .6, side*.0035)));
    float k = sat(max(r1, 0.)*.75 + max(r2, 0.)*.55 - .28)*(.35 + .65*gst)*smoothstep(260., 50., d)*uWx.y*(.35 + .65*pow(1. - sat(V.y), 2.)); float mu = sat(dot(-V, uSun)); c = mix(c, uSunCol*sv*(.27 + .5*pow(mu, 5.)) + amb, k*.92); }
  c = applyFog(c, P); if (uBrushOn > .5){ float bd = length(P.xz - uBrush.xy)/uBrush.z; float ring = smoothstep(.035, .0, abs(bd - 1.)) + smoothstep(1., 0., bd)*.12; c = mix(c, vec3(9., 2.4, .3), ring*.75); }
  gl_FragColor = vec4(c, 1.); }`;

export class Ground {
  constructor(renderer, scene) {
    this.r = renderer; this.lodK = 2.6; this.leaf = 16; this.detail = 1; this.frame = 0;
    const g = new THREE.InstancedBufferGeometry(), v = [], ix = []; for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) v.push(i / GRID, 0, j / GRID);
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * (GRID + 1) + i, b = a + 1, c = a + GRID + 1, d = c + 1; (i + j) & 1 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); this.nodes = new THREE.InstancedBufferAttribute(new Float32Array(4 * 3000), 4); this.nodes.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iNode', this.nodes);
    this.foc = new THREE.Vector3(1e6, 0, 1e6); this.near = 1; this.uFoc = { value: new THREE.Vector2(1e6, 1e6) }; this.maps = new SnowMaps(renderer); this.stamps = new Stamps(); this.uLod = { value: new THREE.Vector4(1, 0, 0, 0) }; this.uEye = { value: new THREE.Vector3() }; this.uBrush = { value: new THREE.Vector3(0, 0, 10) }; this.uBrushOn = { value: 0 };
    const vu = { ...use('uPlayH', 'uMidH', 'uFarH', 'uTrack', 'uTrackO', 'uFine', 'uFineO', 'uPath'), uLod: this.uLod, uEye: this.uEye, uFoc: this.uFoc };
    this.mat = material({ vert: VERT, frag: FRAG, uniforms: { ...vu, ...snowUniforms(), ...use('uPlayN', 'uFarN', 'uSurf', 'uRock', 'uRockN', 'uTreeLine', 'uForest', 'uSnowLoad', 'uRockTint', 'uWind'), uBrush: this.uBrush, uBrushOn: this.uBrushOn } });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -5; scene.add(this.mesh);
    this.depthMat = new THREE.ShaderMaterial({ vertexShader: 'precision highp float;' + VERT, fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }', uniforms: vu, side: THREE.DoubleSide }); this.mesh.userData.depth = this.depthMat;
    // derived textures
    const mip = { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 };
    this.nPlay = rt(PW, PH, mip); this.nMid = rt(MN, MN, mip); this.nFar = rt(FN, FN, mip); G.uPlayN.value = this.nPlay.texture; G.uMidN.value = this.nMid.texture; G.uFarN.value = this.nFar.texture;
    this.nm = fsq(`uniform highp sampler2D h; uniform ivec2 s; uniform float c; float a(ivec2 p){ return texelFetch(h, clamp(p, ivec2(0), s - 1), 0).r; }
      void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec3 w = vec3(1., 4., 1.)/6.; float x = 0., z = 0.; for (int j = -1; j <= 1; j++){ x += w[j + 1]*(a(p + ivec2(1, j)) - a(p + ivec2(-1, j))); z += w[j + 1]*(a(p + ivec2(j, 1)) - a(p + ivec2(j, -1))); } gl_FragColor = vec4(x, z, 0., 1.)/(2.*c); gl_FragColor.a = 1.; }`, { h: { value: null }, s: { value: new THREE.Vector2() }, c: { value: 1 } });
    this.gi = [0, 1].map(() => rt(512, 1024)); this.sv = rt(512, 1024); G.uGI.value = this.gi[0].texture; G.uSV.value = this.sv.texture;
    this.comp = new Float32Array(512 * 1024); this.compTex = f32tex(this.comp, 512, 1024);
    const HF = `uniform highp sampler2D uComp, uMidH; float H(vec2 p){ vec2 a = abs(p); if (a.x < 510. && a.y < 1022.) return textureLod(uComp, vec2((p.x + 512.)/1024., (p.y + 1024.)/2048.), 0.).r; return textureLod(uMidH, p/8192. + .5, 0.).r; }
      vec3 NN(vec2 p, float e){ return normalize(vec3(H(p - vec2(e, 0.)) - H(p + vec2(e, 0.)), 2.*e, H(p - vec2(0., e)) - H(p + vec2(0., e)))); }\n`;
    const hu = { uComp: { value: this.compTex }, uMidH: G.uMidH, uSun: G.uSun };
    this.svPass = fsq(HF + `uniform vec3 uSun; uniform vec4 uArea; void main(){ vec2 p = (vUv - .5)*uArea.xy; vec3 o = vec3(p.x, H(p) + uArea.z, p.y); float a = 1., b = 1., t = uArea.w, sky = 0.;
      for (int i = 0; i < 72; i++){ vec3 q = o + uSun*t; float k = .5 + (q.y - H(q.xz))/t*55.; a = min(a, k); if (t > 160.) b = min(b, k); t = t*1.065 + uArea.w*.35; if (max(abs(q.x), abs(q.z)) > 4000.) break; }
      if (uArea.x > 4000.){ for (int k = 0; k < 12; k++){ float an = (float(k) + .5)/12.*6.2832; vec2 d = vec2(cos(an), sin(an)); float hz = 0., s = 12.; for (int i = 0; i < 14; i++){ hz = max(hz, (H(p + d*s) - o.y)/s); s *= 1.45; } sky += 1./(1. + hz*hz); } sky /= 12.; }
      vec2 r = smoothstep(0., 1., vec2(a, b)); gl_FragColor = uArea.x > 4000. ? vec4(NN(p, 8.).xz/-NN(p, 8.).y, r.x, sky) : vec4(r, 0., 1.); }`, { ...hu, uArea: { value: new THREE.Vector4() } });
    this.giPass = fsq(`#define PI 3.14159265\n` + HF + `uniform sampler2D uPrev, uSV, uSky; uniform vec3 uSun, uSunCol; uniform float uFrame, uBlend, uCloud; uniform vec3 uCloudO; uniform vec4 uFog, uWx; uniform sampler2D uNoise;
      float shade(vec3 P){ vec2 q = (P.xz + uSun.xz/max(uSun.y, .12)*(2900. - P.y + uFog.z) - uCloudO.xy)*.000052 + uCloudO.z; float n = textureLod(uNoise, q*.37, 0.).r*.5 + textureLod(uNoise, q*.83 + 3., 0.).r*.4 + .05, th = mix(.67, .30, uCloud) - .32*smoothstep(.72, .95, uCloud); return uCloud < .02 ? 1. : 1. - mix(.88, .62, uCloud)*smoothstep(th + .03, th + .16, n); }
      float hs(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y)*p.z); } vec3 sky(vec3 d){ return textureLod(uSky, vec2(atan(d.z, d.x)/(2.*PI) + .5, asin(clamp(d.y, -1., 1.))/PI + .5), 4.).rgb; }
      void main(){ vec2 p = (vUv - .5)*vec2(1024., 2048.); vec3 n = NN(p, 2.), o = vec3(p.x, H(p), p.y) + n*.3; float cs = shade(o); vec3 t1 = normalize(cross(n, vec3(.3, .1, 1.))), t2 = cross(n, t1); vec3 S = vec3(0.); float open = 0.; const int K = 6;
      for (int k = 0; k < K; k++){ float u = hs(vec3(gl_FragCoord.xy, uFrame*7. + float(k))), v = hs(vec3(gl_FragCoord.yx + 17., uFrame*13. + float(k)*3. + 5.)); float r = sqrt(u), a = 6.2832*v; vec3 d = t1*r*cos(a) + t2*r*sin(a) + n*sqrt(1. - u); float t = 1.2; bool hit = false; vec2 q;
        for (int i = 0; i < 18; i++){ vec3 w = o + d*t; q = w.xz; if (w.y < H(q)){ hit = true; break; } t *= 1.36; }
        if (hit){ vec2 uv = vec2((q.x + 512.)/1024., (q.y + 1024.)/2048.); bool in_ = all(lessThan(abs(uv - .5), vec2(.498))); float sv = in_ ? textureLod(uSV, uv, 0.).r : 1.; vec3 e = in_ ? textureLod(uPrev, uv, 0.).rgb : sky(vec3(0., 1., 0.)); S += .88*(uSunCol*sv*cs*max(dot(NN(q, 3.), uSun), 0.)/PI + e); } else { d.y = max(d.y, .02); S += min(sky(d), vec3(30.)) + uWx.w*uSunCol*max(uSun.y, .05)/PI; open += 1.; } }
      vec4 pr = textureLod(uPrev, vUv, 0.); gl_FragColor = mix(pr, vec4(S, open)/float(K), uBlend); }`, { ...hu, ...use('uSV', 'uSky', 'uSunCol', 'uCloud', 'uCloudO', 'uFog', 'uNoise', 'uWx'), uPrev: { value: null }, uFrame: { value: 0 }, uBlend: { value: 1 } });
    this.initTracks(1024); this.maps.fine(1024);
  }
  initTracks(n) {
    this.tr?.forEach(t => t.dispose()); this.trN = n; this.trS = 96; this.tr = [0, 1].map(() => rt(n, n, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true })); this.trC = [1e9, 1e9];
    this.trCopy ||= fsq('uniform sampler2D t; uniform vec2 o; void main(){ vec2 u = vUv + o; gl_FragColor = all(lessThan(abs(u - .5), vec2(.5))) ? textureLod(t, u, 0.) : vec4(0.); }', { t: { value: null }, o: { value: new THREE.Vector2() } });
    G.uTrack.value = this.tr[0].texture; G.uTrackO.value.set(0, 0, this.trS, 1 / n);
  }
  addStamp(...a) { this.stamps.add(...a); }
  tracks(focus) {
    const r = this.r, st = 12, cx = Math.round(focus.x / st) * st, cz = Math.round(focus.z / st) * st, ac = r.autoClear; r.autoClear = false;
    if (cx !== this.trC[0] || cz !== this.trC[1]) { this.trCopy.uniforms.t.value = this.tr[0].texture; this.trCopy.uniforms.o.value.set((cx - this.trC[0]) / this.trS, (cz - this.trC[1]) / this.trS); pass(r, this.trCopy, this.tr[1]); this.tr.reverse(); this.trC = [cx, cz]; G.uTrack.value = this.tr[0].texture; G.uTrackO.value.set(cx, cz, this.trS, 1 / this.trN); }
    this.maps.scroll(focus); this.stamps.flush(r, this.tr[0], this.trC[0], this.trC[1], this.trS, this.maps.f); r.autoClear = ac;
  }
  snowed(k) { this.maps.fade(k, this.tr[0]); }
  clearTracks() { this.trC = [1e9, 1e9]; this.maps.clear(); }

  // upload a freshly built terrain
  load(T) {
    this.T = T; for (const k of ['tPlay', 'tMid', 'tFar', 'tSurf', 'tPath']) this[k]?.dispose();
    this.tPlay = f32tex(T.play, PW, PH); this.tMid = f32tex(T.mid, MN, MN); this.tFar = f32tex(T.far, FN, FN); this.tPath = f32tex(T.pathX, PH, 1);
    this.tSurf = new THREE.DataTexture(T.surf, PW, PH, THREE.RGBAFormat); this.tSurf.minFilter = THREE.LinearMipmapLinearFilter; this.tSurf.magFilter = THREE.LinearFilter; this.tSurf.generateMipmaps = true; this.tSurf.anisotropy = 4;
    G.uPlayH.value = this.tPlay; G.uMidH.value = this.tMid; G.uFarH.value = this.tFar; G.uSurf.value = this.tSurf; G.uPath.value = this.tPath; this.canopy(); this.normals(true); this.composite(); this.clearTracks();
    // height bounds per quadtree node, for culling
    this.bounds = new Map();
  }
  canopy() { const s = this.T.surf; for (let i = 3; i < s.length; i += 4) s[i] = 0; for (const t of this.T.trees) { const R = 1.2 + t.s * .16, x0 = Math.max(0, t.x + 512 - R | 0), x1 = Math.min(PW - 1, t.x + 512 + R | 0), z0 = Math.max(0, t.z + 1024 - R | 0), z1 = Math.min(PH - 1, t.z + 1024 + R | 0); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const d = Math.hypot(i + .5 - 512 - t.x, j + .5 - 1024 - t.z) / R, k = (j * PW + i) * 4 + 3; if (d < 1) s[k] = Math.min(255, s[k] + (1 - d) * 210); } } this.tSurf.needsUpdate = true; }
  normals(all) { const u = this.nm.uniforms, f = (tx, w, h, c, t) => { u.h.value = tx; u.s.value.set(w, h); u.c.value = c; pass(this.r, this.nm, t); }; f(this.tPlay, PW, PH, 1, this.nPlay); if (all) { f(this.tFar, FN, FN, 128, this.nFar); } }
  composite(soft) { // terrain plus shaped features on a 2 m grid, used by the light transport
    const T = this.T, c = this.comp, p = T.play; for (let j = 0; j < 1024; j++) for (let i = 0; i < 512; i++) { const k = j * 2 * PW + i * 2; c[j * 512 + i] = (p[k] + p[k + 1] + p[k + PW] + p[k + PW + 1]) * .25; }
    for (const o of T.features) if (o.off) { const x0 = clamp(Math.floor((o.x - o.R + 512) / 2), 0, 511), x1 = clamp(Math.ceil((o.x + o.R + 512) / 2), 0, 511), z0 = clamp(Math.floor((o.z - o.R + 1024) / 2), 0, 1023), z1 = clamp(Math.ceil((o.z + o.R + 1024) / 2), 0, 1023); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const x = i * 2 + 1 - 512, z = j * 2 + 1 - 1024, dx = x - o.x, dz = z - o.z, h = o.off(dx * o.c + dz * o.s, dx * o.s - dz * o.c); if (h > 0) c[j * 512 + i] = Math.max(c[j * 512 + i], T.ground(x, z) + h); } }
    this.compTex.needsUpdate = true; this.relight(soft);
  }
  relight(soft) { const a = this.svPass.uniforms.uArea.value; a.set(1024, 2048, .35, 2.2); pass(this.r, this.svPass, this.sv); if (!soft) { a.set(8192, 8192, 4, 10); pass(this.r, this.svPass, this.nMid); } this.frame = soft ? Math.min(this.frame, 4) : 0; }
  dirty(rect) { // after a brush stroke: push heights and refresh what depends on them
    this.tPlay.needsUpdate = true; this.tSurf.needsUpdate = true; this.normals(false);
  }
  updateGI(per = 1, max = 90) { if (this.live && this.frame > 21) { this.frame = 22; if (this.lt = ((this.lt || 0) + 1) % (this.rest || 3)) return; } for (let k = 0; k < per && this.frame < max; k++) { const u = this.giPass.uniforms; u.uPrev.value = this.gi[0].texture; u.uFrame.value = this.frame % 512; u.uBlend.value = 1 / (this.frame + 1); pass(this.r, this.giPass, this.gi[1]); this.gi.reverse(); G.uGI.value = this.gi[0].texture; this.frame++; } }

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
