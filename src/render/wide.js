// The land from the edge of the slopes to the horizon. The shape of every mountain is real: 8 m cells out to 4 km (mid), then 30 m cells growing with distance (ring.js), or the old 128 m field where that file is missing.
// Once per place the graphics card works it all out on one net of square rings round the middle of the field, whose cells grow with distance, so every cell is about two pixels wide on the screen:
// heights, with the gullies, ribs and beds of rock that lie between the measured points, the way every spot faces, how much sky it sees, sun and shadow, bare rock, wood, ice and water. Drawing a mountain is then hardly more than two look-ups.
//   gullies that follow the slope and branch: C. John, Eroded Terrain Noise (2018); R. S. Johansen, Fast and Gorgeous Erosion Filter (2026)
import * as THREE from 'three';
import { G, use, material, fsq, pass, rt, BS, HEIGHT } from './shaders.js';
import { clamp, smooth } from '../util.js';
const C0 = 480, C1 = 98304, L = Math.log(C1 / C0), R0 = 3500, IN = 1984, F = (x, n = 4) => Number(x).toFixed(n); // C0, C1: the net from the first ring to the last, in metres from the middle. R0: where the ring file begins. IN: where the far mesh begins, a little inside the edge of the near one (EDGE)
export const EDGE = 2048;

// ---- the net. O: the side of the square a point lies on, as a direction outward. A: the direction along that side. c: which ring, t: how far along the side, -1 to 1
export const WIDE = /* glsl */`
vec2 wideUV(vec2 p, out vec2 O, out vec2 A, out float c, out float t){ vec2 a = abs(p); O = a.y >= a.x ? vec2(0., p.y < 0. ? -1. : 1.) : vec2(p.x < 0. ? -1. : 1., 0.); A = vec2(O.y, -O.x); c = max(max(a.x, a.y), 1.); t = dot(p, A)/c; return vec2(((O.y > .5 ? 0. : O.x > .5 ? 1. : O.y < -.5 ? 2. : 3.) + t*.5 + .5)*.25, log(c/${F(C0, 1)})/${F(L)}); }
vec2 wideUV(vec2 p){ vec2 O, A; float c, t; return wideUV(p, O, A, c, t); }
`;
const BACK = /* glsl */`vec2 wideP(vec2 u, out vec2 O, out vec2 A, out float c, out float t){ float q = fract(u.x)*4., s = floor(q); t = (q - s)*2. - 1.; O = s < .5 ? vec2(0., 1.) : s < 1.5 ? vec2(1., 0.) : s < 2.5 ? vec2(0., -1.) : vec2(-1., 0.); A = vec2(O.y, -O.x); c = ${F(C0, 1)}*exp(u.y*${F(L)}); return c*(O + A*t); }\n`;
const HASH = /* glsl */`vec2 h22(vec2 p){ vec3 q = fract(p.xyx*vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz)*q.zy); }\n`;
const COLS = /* glsl */`uniform sampler2D uCovM, uCovR; // what covers the ground, as shares: wood, bare rock, glacier, water
vec4 coverAt(vec2 p, vec2 u, float c){ vec4 a = textureLod(uCovM, p/8192. + .5, 0.); if (c > 3500.) a = mix(a, textureLod(uCovR, vec2(u.x, ${F(Math.log(C0 / R0) / Math.log(C1 / R0))} + u.y*${F(L / Math.log(C1 / R0))}), 0.), smoothstep(3500., 3950., c)); return a; }\n`;

// 1. the measured shape on the net
const BASE = HEIGHT + WIDE + BACK + /* glsl */`uniform highp sampler2D uRing; uniform float uOn;
float cr(highp sampler2D t, vec2 p, vec2 sz){ p -= .5; vec2 i = floor(p), f = p - i, w0 = f*(-.5 + f*(1. - .5*f)), w1 = 1. + f*f*(-2.5 + 1.5*f), w2 = f*(.5 + f*(2. - 1.5*f)), w3 = f*f*(-.5 + .5*f), w = w1 + w2, a = (i - .5)/sz, b = (i + .5 + w2/w)/sz, c = (i + 2.5)/sz; // through every point, so peaks keep their height
  return (textureLod(t, vec2(b.x, a.y), 0.).r*w.x*w0.y + textureLod(t, vec2(a.x, b.y), 0.).r*w0.x*w.y + textureLod(t, b, 0.).r*w.x*w.y + textureLod(t, vec2(c.x, b.y), 0.).r*w3.x*w.y + textureLod(t, vec2(b.x, c.y), 0.).r*w.x*w3.y)/(w.x*w.y + w.x*(w0.y + w3.y) + w.y*(w0.x + w3.x)); }
void main(){ vec2 O, A, p; float c, t, h = 0., e; p = wideP(vUv, O, A, c, t); e = max(abs(p.x) - 512., abs(p.y) - 1024.);
  if (c < 4040.){ h = midH(p); if (e > 40.) h = mix(h, cr(uMidH, p/8. + 512., vec2(1024.)), smoothstep(40., 240., e)); }
  if (c > 3500.){ float f = uOn > .5 ? cr(uRing, vec2(vUv.x, ${F(Math.log(C0 / R0) / Math.log(C1 / R0))} + vUv.y*${F(L / Math.log(C1 / R0))})*vec2(textureSize(uRing, 0)), vec2(textureSize(uRing, 0))) : cr(uFarH, p/128. + 256., vec2(512.)); h = mix(h, f, smoothstep(3500., 4030., c)); }
  gl_FragColor = vec4(h, 0., 0., 1.); }`;

// 2. what lies between the measured points. Octave by octave, waves across the slope from the longest the data does not hold down to two cells; each follows the slope the ones before it left, so small gullies run into big ones
const GROW = WIDE + BACK + HASH + COLS + /* glsl */`uniform highp sampler2D uH; uniform sampler2D uNoise; uniform float uCell, uOn, uFill[6]; uniform vec4 uKind; // uCell: width of a cell as a part of the distance. uFill: how much is missing in the 8 m field, for waves of 8, 16 ... 256 m. uKind: ribs, beds, thickness of a bed, how much the beds dip
float H(vec2 p){ return textureLod(uH, wideUV(p), 0.).r; } vec2 slope(vec2 p, float e){ return vec2(H(p + vec2(e, 0.)) - H(p - vec2(e, 0.)), H(p + vec2(0., e)) - H(p - vec2(0., e)))/(2.*e); }
float rill(vec2 q, vec2 dir){ vec2 i = floor(q), f = q - i, z = vec2(0.); for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++){ vec2 o = vec2(x, y), r = f - o - (h22(i + o) - .5)*.8; float w = max(0., 1. - dot(r, r)*.42), a = dot(r, dir)*6.2831853; z += w*w*vec2(cos(a), sin(a)); } return atan(z.y, z.x); } // 0 on a ridge, pi in a gully
void main(){ vec2 O, A, p; float c, t; p = wideP(vUv, O, A, c, t); float cell = c*uCell, h0 = textureLod(uH, vUv, 0.).r, e = max(abs(p.x) - 512., abs(p.y) - 1024.), ring = smoothstep(3500., 4030., c), res = uOn > .5 ? max(c/256., 30.) : 128.; vec4 cov = coverAt(p, vUv, c);
  vec2 g0 = slope(p, max(cell*2., mix(20., res*1.2, ring))), g = slope(p, max(cell*1.2, 6.)); float sl = length(g0), n = textureLod(uNoise, p*.00037, 0.).r - .5, n2 = textureLod(uNoise, p*.0017 + .3, 0.).r - .5;
  float k = .105*smoothstep(.26, 1.05, sl + n*.25)*uKind.x*smoothstep(4., 260., e)*(1. - cov.a)*(1. - .8*cov.b*smoothstep(.75, .4, sl))*mix(1. - smoothstep(.02, .25, cov.r), 1. - .55*cov.r, smoothstep(3950., 4400., c));
  float h = 0., sig = 0., ws = 1e-3; vec2 ga = g0;
  if (k > .0005) for (int i = 10; i >= 0; i--){ float l = 8.*exp2(float(i)), lo = smoothstep(2.2, 4.2, l/cell); if (lo <= 0.) break; float miss = mix(i < 6 ? uFill[i] : 0., 1. - smoothstep(2.6, 8., l/res), ring), w = lo*miss; if (w < .01) continue;
    vec2 d = vec2(-ga.y, ga.x)/max(length(ga), .08); float a = rill(p/(l*1.7) + float(i)*17.3, d*1.7), q = abs(a)/3.14159265, v = 2.*(1. - q)*(1. - q) - .6667, am = k*l*w*(1. + n2*.9);
    h += am*v; ga += d*am*(-4.*(1. - q)*sign(a)/3.14159265)*6.2831853/l*.8; sig += w*v; ws += w; }
  // beds of rock: a steep step and a ledge above it, again and again, each as thick as it likes
  float bed = 0.; if (uKind.y > .01){ float y = h0 + h + dot(p, vec2(.8, .6))*uKind.w + n*60. + n2*22.; for (int i = 0; i < 2; i++){ float T = uKind.z*(i == 0 ? 1. : .31), o = smoothstep(2., 5., T/max(sl, .3)/cell)*smoothstep(.42, .75, sl)*smoothstep(4., 260., e)*(1. - cov.a)*(1. - cov.b*.7)*(1. - smoothstep(.02, .3, cov.r)); if (o <= .01) continue; float s = y/T + textureLod(uNoise, vec2(floor(y/T)*.137, dot(p, A)*.00004), 0.).r*2., f = fract(s), id = floor(s), run = smoothstep(.36, .60, textureLod(uNoise, p*.00055 + id*.217, 0.).r); o *= run*uKind.y; float st = smoothstep(.0, .58, f) - f; h += T*.55*o*(smoothstep(.45, 1., f) - f); bed += o*(smoothstep(.40, .55, f)*smoothstep(1., .85, f) - .35)*(i == 0 ? 1. : .6); } }
  gl_FragColor = vec4(h0 + h, clamp(sig/ws, -1., 1.), clamp(bed, -1., 1.), 1.); }`;

// how much of the sky a spot sees
const OPEN = WIDE + BACK + /* glsl */`uniform highp sampler2D uH; uniform float uCell; float H(vec2 p){ return textureLod(uH, wideUV(p), 0.).r; }
void main(){ vec2 O, A, p; float c, t, sky = 0.; p = wideP(vUv, O, A, c, t); float h = textureLod(uH, vUv, 0.).r + c*.0004; for (int k = 0; k < 12; k++){ float a = (float(k) + .5)/12.*6.2831853, hz = 0., s = c*.0045; vec2 d = vec2(cos(a), sin(a)); for (int i = 0; i < 9; i++){ hz = max(hz, (H(p + d*s) - h)/s); s *= 1.75; } sky += 1./(1. + hz*hz); } gl_FragColor = vec4(sky/12., 0., 0., 1.); }`;

// 3. the two pictures everything outside the slopes is drawn from. First: the way the ground faces (east, south), open sky, sun. Second: bare rock, wood, ice or water, tone
const FACE = /* glsl */`float at(ivec2 q){ ivec2 s = textureSize(uH, 0); return texelFetch(uH, ivec2((q.x + s.x) % s.x, clamp(q.y, 0, s.y - 1)), 0).r; }
vec2 grade(ivec2 q, vec2 O, vec2 A, float c, float t){ vec2 s = vec2(textureSize(uH, 0)); float a = (at(q + ivec2(1, 0)) - at(q - ivec2(1, 0)))*s.x/16./c, b = (at(q + ivec2(0, 1)) - at(q - ivec2(0, 1)))*s.y/(2.*${F(L)}*c) - t*a; return A*a + O*b; }\n`;
const PIC0 = WIDE + BACK + HASH + /* glsl */`uniform highp sampler2D uH; uniform sampler2D uOpen; ${FACE}
void main(){ vec2 O, A; float c, t; wideP(vUv, O, A, c, t); ivec2 q = ivec2(gl_FragCoord.xy); vec2 g = grade(q, O, A, c, t); vec3 N = normalize(vec3(-g.x, 1., -g.y)); float sig = texelFetch(uH, q, 0).g; vec2 r = h22(gl_FragCoord.xy); gl_FragColor = vec4(N.xz*.5 + .5 + (r - .5)/255., clamp(textureLod(uOpen, vUv, 0.).r*(1. + .16*sig), 0., 1.), 1.); }`;
const PIC1 = WIDE + BACK + HASH + COLS + /* glsl */`uniform highp sampler2D uH; uniform sampler2D uNoise; uniform float uOn, uCell, uSea; uniform vec2 uSouth; uniform vec4 uKind; ${FACE}
float ns(vec2 p){ return textureLod(uNoise, p, 0.).r - .5; }
void main(){ vec2 O, A, p; float c, t; p = wideP(vUv, O, A, c, t); ivec2 q = ivec2(gl_FragCoord.xy); vec2 g = grade(q, O, A, c, t); vec4 m = texelFetch(uH, q, 0), cov = coverAt(p, vUv, c); float sl = length(g), n = ns(p*.00041 + .1), n2 = ns(p*.0023 + .6), n3 = ns(p*.011), ring = smoothstep(3500., 4030., c), res = mix(8., uOn > .5 ? max(c/256., 30.) : 128., ring);
  // too steep for snow. Coarse data smooths the steepest walls away, so there less is enough
  float thr = mix(1.02, .84, smoothstep(8., 90., res)), st = sl + m.g*.20 + m.b*.42 + n*.22 + n2*.30 + n3*.16 + cov.g*.16 - cov.b*.10 + dot(g, -uSouth)*.10, rk = clamp(.5 + (st - thr)*1.25, 0., 1.)*(1. - cov.a);
  // woods: real, but thin where snow slides down every winter, and never with a straight edge
  float wd = cov.r, k = wd + (n2*.55 + n3*.45)*(.35 + .65*wd*(1. - wd)*4.)*step(.02, wd) - smoothstep(.15, .9, -m.g)*smoothstep(.45, .75, sl)*.6; wd = clamp(k, 0., 1.)*smoothstep(1.35, .95, sl);
  // glaciers, broken where they pour over a step
  float ice = cov.b*smoothstep(.95, .5, sl), wat = cov.a;
  gl_FragColor = vec4(rk, wd, .5 + .5*ice - .5*wat, clamp(.5 + m.g*.22 + n2*.35 + n3*.3, 0., 1.)); }`;

// 4. sun and shade, thrown by everything between here and the horizon
const SUN = WIDE + BACK + /* glsl */`uniform highp sampler2D uH; uniform vec3 uSun; uniform float uCell, uTop; float H(vec2 p){ return textureLod(uH, wideUV(p), 0.).r; }
void main(){ vec2 O, A, p; float c, t; p = wideP(vUv, O, A, c, t); float s = c*uCell*1.6 + 2., a = 1., y = textureLod(uH, vUv, 0.).r + c*.0004 + .5; for (int i = 0; i < 52; i++){ vec2 q = p + uSun.xz*s; float r = y + uSun.y*s; if (r > uTop || max(abs(q.x), abs(q.y)) > ${F(C1, 1)}) break; a = min(a, .5 + (r - H(q))/s*60.); if (a <= 0.) break; s += max(s*.135, c*uCell); } gl_FragColor = vec4(0., 0., 0., smoothstep(0., 1., a)); }`;
// the same, turned into the map of the first 4 km that lifts, trees and people read
const MID = WIDE + /* glsl */`uniform highp sampler2DArray uWideT; void main(){ vec2 p = (vUv - .5)*8192.; if (max(abs(p.x) - 512., abs(p.y) - 1024.) < 8.) discard; vec4 a = textureLod(uWideT, vec3(wideUV(p), 0.), max(0., log2(8./(max(abs(p.x), abs(p.y))*8./float(textureSize(uWideT, 0).x))))); vec2 n = a.rg*2. - 1.; gl_FragColor = vec4(-n/sqrt(max(1. - dot(n, n), .02)), a.a, a.b); }`;

// ---- how it is drawn: shared by the ground material near the slopes and by the far mesh
// height of the ground anywhere, for the near mesh: the field itself, and outside it the net
export const GROUND_H = BS + WIDE + /* glsl */`uniform highp sampler2D uPlayH, uWideH; float groundH(vec2 p){ vec2 a = abs(p); float e = min(512. - a.x, 1024. - a.y); if (e > 26.) return bs(uPlayH, p + vec2(512., 1024.), vec2(1024., 2048.)); float w = textureLod(uWideH, wideUV(p), 0.).r; if (e > 2.) w = mix(w, bs(uPlayH, p + vec2(512., 1024.), vec2(1024., 2048.)), smoothstep(2., 26., e)); return w; }
`;
export const WIDE_F = WIDE + /* glsl */`uniform highp sampler2DArray uWideT; uniform vec3 uStone; uniform float uPix;
struct Wide { vec3 N; float sky, sun, rock, wood, ice, water, tone; };
Wide wideAt(vec2 p, vec2 dx, vec2 dy){ vec2 O, A; float c, t; vec2 u = wideUV(p, O, A, c, t);
  #ifdef MIP
  dx *= exp2(MIP); dy *= exp2(MIP);
  #endif
  vec2 kx = vec2((dot(dx, A) - t*dot(dx, O))*.125, dot(dx, O)/${F(L)})/c, ky = vec2((dot(dy, A) - t*dot(dy, O))*.125, dot(dy, O)/${F(L)})/c; vec4 a = textureGrad(uWideT, vec3(u, 0.), kx, ky), b = textureGrad(uWideT, vec3(u, 1.), kx, ky); vec2 n = a.rg*2. - 1.; Wide w; w.N = vec3(n.x, sqrt(max(1. - dot(n, n), .01)), n.y); w.sky = a.b; w.sun = a.a; w.rock = b.r; w.wood = b.g; w.ice = max(b.b*2. - 1., 0.); w.water = max(1. - b.b*2., 0.); w.tone = b.a; return w; }
vec3 wideLit(Wide w, vec3 P, vec3 V, float d, vec3 fir){ // the grain of rock, trees and drifts keeps its size on the screen: two sizes of the same noise, one fading into the next
  float l = log2(max(d*uPix, .02)) + 8.2, f = fract(l), s = exp2(-floor(l)); vec2 q = P.xz + P.y*vec2(.71, -.63); float n = mix(texture2D(uNoise, q*s).r, texture2D(uNoise, q*s*.5 + .37).r, f) - .5;
  float rk = smoothstep(.40, .60, w.rock + n*.55), wd = smoothstep(.30, .62, w.wood + n*.5), nl = dot(w.N, uSun); vec3 N = w.N; if (uSun.y < .3) gRed = exp(uLow*clamp(P.y - uFog.z, -2500., 2500.)); float cl = cloudShade(P); vec3 sun = uSunCol*gRed*(w.sun*cl/PI);
  // light in the shade: the open sky, and the sunlit snow all round, which turns the blue of the sky almost white
  vec3 land = (uSunCol*max(uSun.y, 0.)*(cl*.62/PI) + uUp*.85)*(.86 - .45*wd), amb = shAmb(N)*w.sky + land*((.5 - .5*N.y)*.95 + (1. - w.sky)*.85);
  vec3 c = vec3(.905, .92, .94)*(1. + n*.05)*(sun*sat((nl + .05)/1.05) + amb); 
  vec3 st = uStone*(.55 + w.tone*.9)*(1. + n*1.1); c = mix(c, st*(sun*sat((nl + .1 + n*.5)/1.1) + amb*.9), rk);
  c = mix(c, fir*(.75 + n*1.4 + .5*w.tone)*(sun*sat((nl + .38)/1.38)*1.2 + amb*.85), wd*.96);
  if (w.water > .02){ vec3 R = reflect(-V, vec3(0., 1., 0.)); float fr = .02 + .98*pow(1. - sat(V.y), 5.); c = mix(c, vec3(.004, .010, .014)*(uSunCol*cl*max(uSun.y, 0.)/PI + uUp) + skyLod(vec3(R.x, abs(R.y) + .04, R.z), 4.)*fr*.8, smoothstep(.3, .7, w.water + n*.2)); }
  return c; }
`;
const FAR_V = /* glsl */`attribute vec2 iAt; uniform highp sampler2D uWideH; uniform vec4 uNet; uniform float uLevel; varying vec3 vP; ${WIDE}${BACK}
void main(){ vec2 g = position.xz + iAt; float j = min(g.y, uNet.y), c = ${F(IN, 1)}*exp(j*uNet.z); float q = g.x/uNet.x*4., s = floor(q), t; if (q >= 4.){ s = 0.; q -= 4.; } t = (q - s)*2. - 1.; vec2 O = s < .5 ? vec2(0., 1.) : s < 1.5 ? vec2(1., 0.) : s < 2.5 ? vec2(0., -1.) : vec2(-1., 0.), p = c*(O + vec2(O.y, -O.x)*t);
  float h = textureLod(uWideH, vec2(g.x/uNet.x, log(c/${F(C0, 1)})/${F(L)}), 0.).r; if (g.y > uNet.y - .5){ p *= 2.2; h *= .4; } float r = max(length(p) - 30000., 0.); vP = vec3(p.x, h - r*r/1.486e7, p.y); gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`; // the Earth is round: from 30 km on the land sinks away, by the same rule as the sea (water.js)
const FAR_F = /* glsl */`varying vec3 vP; uniform sampler2D uWoodT; ${WIDE_F}
void main(){ vec3 v = uCam - vP; float d = length(v); Wide w = wideAt(vP.xz, dFdx(vP.xz), dFdy(vP.xz)); vec3 fir = textureLod(uWoodT, vec2(.5), 12.).rgb; gl_FragColor = vec4(applyFog(wideLit(w, vP, v/d, d, fir*fir*1.12), vP), 1.); }`;

const tex = (data, w, h, f, t, o = {}) => { const x = new THREE.DataTexture(data, w, h, f, t); x.minFilter = x.magFilter = THREE.LinearFilter; if (t === THREE.FloatType) x.internalFormat = 'R32F'; x.wrapS = o.wrap || THREE.ClampToEdgeWrapping; x.unpackAlignment = 1; x.needsUpdate = true; return x; };
export const uWide = { uWideT: { value: null }, uWideH: { value: null }, uStone: { value: new THREE.Vector3(.17, .16, .15) } };

export class Wide {
  constructor(renderer, scene, woodT) {
    this.r = renderer; this.n = 0; const T = () => ({ value: null }), N = { uNoise: G.uNoise }, cell = this.cell = { value: 1 / 512 }, H = this.H = T(), cov = { uCovM: T(), uCovR: T() }, on = { value: 0 }, kind = this.kind = { value: new THREE.Vector4(1, .35, 70, .05) };
    this.mBase = fsq(BASE, { ...use('uPlayH', 'uMidH', 'uFarH'), uRing: T(), uOn: on }); this.mGrow = fsq(GROW, { uH: T(), ...N, ...cov, uCell: cell, uOn: on, uFill: { value: [1, 1, 1, 1, .5, 0] }, uKind: kind }); this.mOpen = fsq(OPEN, { uH: uWide.uWideH, uCell: cell });
    this.mPic0 = fsq(PIC0, { uH: H, uOpen: T() }); this.mPic1 = fsq(PIC1, { uH: H, ...N, ...cov, uCell: cell, uOn: on, uKind: kind, uSea: { value: 0 }, uSouth: { value: new THREE.Vector2(0, 1) } });
    this.mSun = fsq(SUN, { uH: uWide.uWideH, uSun: G.uSun, uCell: cell, uTop: { value: 0 } }, {}, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor }); this.mMid = fsq(MID, { uWideT: uWide.uWideT }); this.cov = cov; this.on = on;
    this.copy = fsq('uniform highp sampler2D t; void main(){ gl_FragColor = vec4(textureLod(t, vUv, 0.).r, 0., 0., 1.); }', { t: H });
    this.uNet = { value: new THREE.Vector4(1024, 512, 0, 0) }; this.mat = material({ vert: FAR_V, frag: FAR_F, uniforms: { ...uWide, uNet: this.uNet, uPix: G.uPix, uWoodT: woodT, uLevel: { value: -1e5 } }, depthFunc: THREE.AlwaysDepth });
    const g = this.geo = new THREE.InstancedBufferGeometry(), S = 32, v = [], ix = []; for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) v.push(i, 0, j); for (let j = S - 1; j >= 0; j--) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + 1, c = a + S + 1, d = c + 1; (i + j) & 1 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); this.at = new THREE.InstancedBufferAttribute(new Float32Array(2 * 4096), 2); this.at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iAt', this.at); g.instanceCount = 0;
    const m = this.mesh = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = -9; m.userData.still = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; scene.add(m); // drawn before everything else, from the horizon inward, so what is nearer simply covers what is further: at 20 km the depth buffer could not tell a ridge from the next one 200 m behind it
  }
  // n: cells once round, m: corners of the mesh once round
  size(n, m) {
    this.uNet.value.set(m, Math.round(Math.log(C1 / IN) * m / 8 / 32) * 32, 0, 0); this.uNet.value.z = Math.log(C1 / IN) / this.uNet.value.y; this.boxes = null; if (n === this.n) return; this.n = n; this.cell.value = 8 / n; this.pic?.dispose(); this.low?.dispose();
    this.pic = new THREE.WebGLArrayRenderTarget(n, n / 2, 2, { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, anisotropy: 8 }); uWide.uWideT.value = this.pic.texture;
    this.low = rt(2048, 1024, { type: THREE.FloatType, format: THREE.RedFormat, wrapS: THREE.RepeatWrapping }); uWide.uWideH.value = this.low.texture; if (this.T) { this.load(this.T); this.light(); }
  }
  // how much structure the 8 m field lacks at each size, against steep ground that was measured finely. Second differences of steep ground grow with their span to the power of .9; from 11 m at a span of 64 m
  missing(T) { const M = T.mid, N = 1024, D = [0, 0, 0, 0, 0], F = [1, 0, 0, 0, 0, 0]; let n = 0; for (let j = 24; j < N - 24; j += 9) for (let i = 24 + j % 7; i < N - 24; i += 7) { const k = j * N + i, gx = (M[k + 4] - M[k - 4]) / 64, gz = (M[k + 4 * N] - M[k - 4 * N]) / 64; if (gx * gx + gz * gz < .36) continue; n++; for (let q = 0, s = 1; q < 5; q++, s *= 2) { const a = M[k] - .5 * (M[k + s] + M[k - s]), b = M[k] - .5 * (M[k + s * N] + M[k - s * N]); D[q] += (a * a + b * b) / 2; } } if (n < 200) return [1, 1, 1, 1, .3, 0]; for (let q = 0; q < 5; q++) { const want = 11.3 * (q - 3 ? 2 ** ((q - 3) * .9) : 1), has = Math.sqrt(D[q] / n); F[q + 1] = Math.sqrt(Math.max(0, 1 - (has / want) ** 2)); } F[5] *= .5; return F; }
  load(T) {
    this.T = T; if (!this.n) return; const r = this.r, n = this.n, R = T.spec?.base.type === 'real' ? T.ring : null, W = T.woods, RGBA = THREE.RGBAFormat, U8 = THREE.UnsignedByteType, F32 = THREE.FloatType, ac = r.autoClear; r.autoClear = false; const old = [];
    const wood = (a, N) => { const c = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) c[i * 4] = a[i]; return c; }, keep = t => (old.push(t), t);
    this.on.value = R ? 1 : 0; this.mBase.uniforms.uRing.value = R ? keep(tex(R.h, R.NU, R.NV, THREE.RedFormat, F32, { wrap: THREE.RepeatWrapping })) : null; this.cov.uCovM.value = keep(tex(R ? R.mid : wood(W.mid, 512), 512, 512, RGBA, U8)); this.cov.uCovR.value = keep(R ? tex(R.cover, R.NU, R.NV, RGBA, U8, { wrap: THREE.RepeatWrapping }) : this.net(W.far));
    this.mGrow.uniforms.uFill.value = this.missing(T); const b = this.geoBearing = (T.bearing ?? 150) * Math.PI / 180, s = (T.lat ?? 46) < 0 ? -1 : 1; this.mPic1.uniforms.uSouth.value.set(Math.sin(b) * s, Math.cos(b) * s); // the side the sun stands on at noon
    const o = { type: F32, wrapS: THREE.RepeatWrapping }, h0 = rt(n, n / 2, { ...o, format: THREE.RedFormat }), h1 = rt(n, n / 2, o), op = rt(1024, 512, { wrapS: THREE.RepeatWrapping }); pass(r, this.mBase, h0); this.mGrow.uniforms.uH.value = h0.texture; pass(r, this.mGrow, h1); this.H.value = h1.texture; pass(r, this.copy, this.low); pass(r, this.mOpen, op); this.mPic0.uniforms.uOpen.value = op.texture;
    this.pic.texture.mipmapsAutoUpdate = false; pass(r, this.mPic0, this.pic, 0); this.pic.texture.mipmapsAutoUpdate = true; pass(r, this.mPic1, this.pic, 1); for (const t of [h0, h1, op, ...old]) t.dispose(); r.autoClear = ac; this.boxes = null; let top = -1e9; for (const a of [T.mid, R ? R.h : T.far]) for (let i = 0; i < a.length; i += 3) if (a[i] > top) top = a[i]; this.mSun.uniforms.uTop.value = top + 40;
  }
  net(far) { const NU = 1024, NV = 192, c = new Uint8Array(NU * NV * 4); for (let j = 0; j < NV; j++) { const d = R0 * (C1 / R0) ** ((j + .5) / NV); for (let i = 0; i < NU; i++) { const q = (i + .5) / NU * 4, s = Math.floor(q), t = (q - s) * 2 - 1, [x, z] = [[t * d, d], [d, -t * d], [-t * d, -d], [-d, t * d]][s], u = Math.round(x / 128 + 255.5), v = Math.round(z / 128 + 255.5); c[(j * NU + i) * 4] = u >= 0 && v >= 0 && u < 512 && v < 512 ? far[v * 512 + u] : 0; } } return tex(c, NU, NV, THREE.RGBAFormat, THREE.UnsignedByteType, { wrap: THREE.RepeatWrapping }); }
  // the sun has moved: shade again, and pass it on to the map of the first 4 km
  light(mid) { if (!this.T || !this.n) return; const r = this.r, ac = r.autoClear; r.autoClear = false; pass(r, this.mSun, this.pic, 0); if (mid) pass(r, this.mMid, mid); r.autoClear = ac; }
  hAt(x, z) { const T = this.T, R = T.spec?.base.type === 'real' && T.ring, c = Math.max(Math.abs(x), Math.abs(z)); if (!R || c < 3900) return c < 32600 ? T.wide(x, z) : T.farAt(clamp(x, -32600, 32600), clamp(z, -32600, 32600)); const s = z >= c ? 0 : x >= c ? 1 : z <= -c ? 2 : 3, t = [x, -z, -x, z][s] / c, i = Math.min(R.NU - 1, Math.floor((s + t * .5 + .5) / 4 * R.NU)), j = Math.min(R.NV - 1, Math.max(0, Math.floor(Math.log(c / R.C0) / Math.log(R.C1 / R.C0) * R.NV))); return R.h[j * R.NU + i]; }
  // the patches in view, furthest first
  update(frustum) {
    if (!this.T || !this.n) return; const [nu, nv, k] = this.uNet.value.toArray(), S = 32; if (!this.boxes) { this.boxes = []; for (let j = nv - S; j >= 0; j -= S) for (let i = 0; i < nu; i += S) { const b = new THREE.Box3(), v = new THREE.Vector3(), pad = 40 + IN * Math.exp(j * k) * .03; for (let a = 0; a <= S; a += 4) for (let e = 0; e <= S; e += 4) { const c = IN * Math.exp(Math.min(j + e, nv) * k), q = (i + a) / nu * 4 % 4, s = Math.floor(q), t = (q - s) * 2 - 1, [x, z] = [[t * c, c], [c, -t * c], [-t * c, -c], [-c, t * c]][s], h = this.hAt(x, z), g = j + e >= nv ? 2.2 : 1, f = Math.max(Math.hypot(x, z) * g - 30000, 0) ** 2 / 1.486e7; b.expandByPoint(v.set(x * g, h - f, z * g)); if (g > 1) b.expandByPoint(v.set(x * g, h * .4 - f, z * g)); } b.min.y -= pad; b.max.y += pad; this.boxes.push({ i, j, b }); } }
    const a = this.at.array; let n = 0; for (const { i, j, b } of this.boxes) if (frustum.intersectsBox(b)) { a[n * 2] = i; a[n * 2 + 1] = j; n++; } this.geo.instanceCount = n; this.at.clearUpdateRanges(); this.at.addUpdateRange(0, n * 2); this.at.needsUpdate = true;
  }
}
