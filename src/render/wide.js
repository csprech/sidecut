// The land from the edge of the slopes to the horizon. The shape of every mountain is real: 8 m cells out to 4 km (mid), then 30 m cells growing with distance (ring.js), or the old 128 m field where that file is missing.
// Once per place the graphics card works it all out on one net of square rings round the middle of the field, whose cells grow with distance, so every cell is about two pixels wide on the screen:
// heights, with the gullies, ribs and beds of rock that lie between the measured points, the way every spot faces, how much sky it sees, sun and shadow, bare rock, wood, ice and water. Drawing a mountain is then hardly more than two look-ups.
//   gullies that follow the slope and branch: C. John, Eroded Terrain Noise (2018); R. S. Johansen, Fast and Gorgeous Erosion Filter (2026)
import * as THREE from 'three';
import { G, AT, use, material, fsq, pass, rt, BS, HEIGHT } from './shaders.js';
import { stoneOf } from './stone.js'; import { MT } from './matterGlsl.js';
import { clamp, smooth } from '../util.js';
const C0 = 480, C1 = 98304, L = Math.log(C1 / C0), R0 = 3500, IN = 1984, F = (x, n = 4) => Number(x).toFixed(n); // C0, C1: the net from the first ring to the last, in metres from the middle. R0: where the ring file begins. IN: where the far mesh begins, a little inside the edge of the near one (EDGE)
export const EDGE = 2048; G.uWater ||= { value: new THREE.Vector4(-1e5, 0, 0, 0) }; // belongs to water.js, which is read later

// ---- the net. O: the side of the square a point lies on, as a direction outward. A: the direction along that side. c: which ring, t: how far along the side, -1 to 1
export const WIDE = AT + /* glsl */`
vec2 wideUV(vec2 p, out vec2 O, out vec2 A, out float c, out float t){ vec2 a = abs(p); O = a.y >= a.x ? vec2(0., p.y < 0. ? -1. : 1.) : vec2(p.x < 0. ? -1. : 1., 0.); A = vec2(O.y, -O.x); c = max(max(a.x, a.y), 1.); t = dot(p, A)/c; return vec2(((O.y > .5 ? 0. : O.x > .5 ? 1. : O.y < -.5 ? 2. : 3.) + t*.5 + .5)*.25, log(c/${F(C0, 1)})/${F(L)}); }
vec2 wideUV(vec2 p){ vec2 O, A; float c, t; return wideUV(p, O, A, c, t); }
`;
const BACK = /* glsl */`vec2 wideP(vec2 u, out vec2 O, out vec2 A, out float c, out float t){ float q = fract(u.x)*4., s = floor(q); t = (q - s)*2. - 1.; O = s < .5 ? vec2(0., 1.) : s < 1.5 ? vec2(1., 0.) : s < 2.5 ? vec2(0., -1.) : vec2(-1., 0.); A = vec2(O.y, -O.x); c = ${F(C0, 1)}*exp(u.y*${F(L)}); return c*(O + A*t); }\n`;
const HASH = /* glsl */`vec2 h22(vec2 p){ vec3 q = fract(p.xyx*vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz)*q.zy); }\n`;
const COLS = /* glsl */`uniform sampler2D uCovM, uCovR; // what covers the ground, as shares: wood, bare rock, glacier, water
vec4 coverAt(vec2 p, vec2 u, float c){ vec4 a = textureLod(uCovM, p/8192. + .5, 0.); if (c > 3500.) a = mix(a, textureLod(uCovR, vec2(u.x, ${F(Math.log(C0 / R0) / Math.log(C1 / R0))} + u.y*${F(L / Math.log(C1 / R0))}), 0.), smoothstep(3500., 3950., c)); return a; }\n`;

// the belt round the field that can be ridden: the 8 m field and the finer survey on top of it (T.skirt), by the same sums as Terrain.wide. r: metres to add, g: depth of the snow
const SKIRT = /* glsl */`uniform highp sampler2D uSkirt; float skirtH(vec2 p){ return bs(uSkirt, p*.5 + vec2(448., 704.), vec2(896., 1408.)); }\n`;
// 1. the measured shape on the net
const BASE = HEIGHT + SKIRT + WIDE + BACK + /* glsl */`uniform highp sampler2D uRing; uniform float uOn;
float cr(highp sampler2D t, vec2 p, vec2 sz){ p -= .5; vec2 i = floor(p), f = p - i, w0 = f*(-.5 + f*(1. - .5*f)), w1 = 1. + f*f*(-2.5 + 1.5*f), w2 = f*(.5 + f*(2. - 1.5*f)), w3 = f*f*(-.5 + .5*f), w = w1 + w2, a = (i - .5)/sz, b = (i + .5 + w2/w)/sz, c = (i + 2.5)/sz; // through every point, so peaks keep their height
  return (textureLod(t, vec2(b.x, a.y), 0.).r*w.x*w0.y + textureLod(t, vec2(a.x, b.y), 0.).r*w0.x*w.y + textureLod(t, b, 0.).r*w.x*w.y + textureLod(t, vec2(c.x, b.y), 0.).r*w3.x*w.y + textureLod(t, vec2(b.x, c.y), 0.).r*w.x*w3.y)/(w.x*w.y + w.x*(w0.y + w3.y) + w.y*(w0.x + w3.x)); }
void main(){ vec2 O, A, p; float c, t, h = 0., e; p = wideP(vUv, O, A, c, t); e = max(abs(p.x) - 512., abs(p.y) - 1024.);
  if (c < 4040.){ h = midH(p + uAt); if (e < 384.) h += skirtH(p); if (e > 340.) h = mix(h, cr(uMidH, p/8. + 512., vec2(1024.)), smoothstep(340., 500., e)); }
  if (c > 3500.){ float f = uOn > .5 ? cr(uRing, vec2(vUv.x, ${F(Math.log(C0 / R0) / Math.log(C1 / R0))} + vUv.y*${F(L / Math.log(C1 / R0))})*vec2(textureSize(uRing, 0)), vec2(textureSize(uRing, 0))) : cr(uFarH, p/128. + 256., vec2(512.)); h = mix(h, f, smoothstep(3500., 4030., c)); }
  gl_FragColor = vec4(h, 0., 0., 1.); }`;

// 2. what lies between the measured points. Octave by octave, waves across the slope from the longest the data does not hold down to two cells; each follows the slope the ones before it left, so small gullies run into big ones.
// Beside the height three signals are kept, packed into one number: gully (-1) or rib (1), ledge or step in the beds of rock, and how deep a crevasse is
const PACK = /* glsl */`float pack3(vec3 v){ v = floor(clamp(v, -1., 1.)*127. + 127.5); return v.x + v.y*256. + v.z*65536.; } vec3 unpack3(float f){ float z = floor(f/65536.), y = floor((f - z*65536.)/256.); return (vec3(f - z*65536. - y*256., y, z) - 127.)/127.; }\n`;
const GROW = WIDE + BACK + HASH + COLS + PACK + /* glsl */`uniform highp sampler2D uH; uniform sampler2D uNoise; uniform float uCell, uOn, uFill[6]; uniform vec4 uKind; uniform vec2 uLean; // uCell: width of a cell as a part of the distance. uFill: how much is missing in the 8 m field, for waves of 8, 16 ... 256 m. uKind: ribs, beds, thickness of a bed. uLean: which way the beds dip
float H(vec2 p){ return textureLod(uH, wideUV(p), 0.).r; } vec2 slope(vec2 p, float e){ return vec2(H(p + vec2(e, 0.)) - H(p - vec2(e, 0.)), H(p + vec2(0., e)) - H(p - vec2(0., e)))/(2.*e); }
float rill(vec2 q, vec2 dir){ vec2 i = floor(q), f = q - i, z = vec2(0.); for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++){ vec2 o = vec2(x, y), k = h22(i + o), r = f - o - (k - .5)*.95; float w = max(0., 1. - dot(r, r)*.42), a = dot(r, dir)*(3.9 + 4.8*fract(k.x*7.3 + k.y*3.1)); z += w*w*(.35 + 1.3*fract(k.x*3.7 + k.y*9.1))*vec2(cos(a), sin(a)); } return atan(z.y, z.x); } // 0 on a ridge, pi in a gully. Every cell has its own spacing and strength, or they line up in rows
void main(){ vec2 O, A, p; float c, t; p = wideP(vUv, O, A, c, t); float cell = c*uCell, h0 = textureLod(uH, vUv, 0.).r, e = max(abs(p.x) - 512., abs(p.y) - 1024.), ring = smoothstep(3500., 4030., c), res = uOn > .5 ? max(c/256., 30.) : 128.; vec4 cov = coverAt(p, vUv, c); vec2 P = p + uAt;
  vec2 g0 = slope(p, max(cell*2., mix(20., res*1.2, ring))), g = slope(p, max(cell*1.2, 6.)); float sl = length(g0), n = textureLod(uNoise, P*.00037, 0.).r - .5, n2 = textureLod(uNoise, P*.0017 + .3, 0.).r - .5;
  float all = smoothstep(330., 580., e)*(1. - cov.a), k = (.105 + .058*smoothstep(.52, 1.08, sl))*smoothstep(.24, 1.02, sl + n*.25)*uKind.x*all*(1. - .8*cov.b*smoothstep(.75, .4, sl)), off = smoothstep(3950., 4400., c), under = smoothstep(.02, .25, cov.r); // within 4 km trees stand on the measured ground, so there it stays as it is
  float h = 0., sig = 0., ws = 1e-3, crev = 0.; vec2 ga = g0;
  if (sl > .12) for (int i = 10; i >= 0; i--){ float l = 8.*exp2(float(i)), lo = smoothstep(2.2, 4.2, l/cell); if (lo <= 0.) break; float miss = mix(i < 6 ? uFill[i] : 0., 1. - smoothstep(2.6, 8., l/res), ring), w = lo*miss; if (w < .01) continue;
    vec2 d = vec2(-ga.y, ga.x)/max(length(ga), .08); float a = rill(P/(l*1.7) + float(i)*17.3, d*1.7), q = abs(a)/3.14159265, v = 2.*(1. - q)*(1. - q) - .6667; w *= mix(smoothstep(55., 240., l), 1., smoothstep(.66, .98, sl + n2*.35 + n*.2)); /* where snow stays it has filled the small ones */ float am = k*l*w*(1. + n2*.9)*mix(1. - under, 1. - cov.r*mix(.9, .45, smoothstep(5., 16., l/cell)), off); // a wood hides what is small
    h += am*v; ga += d*am*(-4.*(1. - q)*sign(a)/3.14159265)*6.2831853/l*.8; sig += w*v; ws += w; }
  // beds of rock: a steep step and a ledge above it, again and again, each as thick as it likes
  float bed = 0.; if (uKind.y > .01){ float y = h0 + h + dot(P, uLean) + n*65. + n2*26.; for (int i = 0; i < 2; i++){ float T = uKind.z*(i == 0 ? 1. : .31), o = smoothstep(2., 5., T/max(sl, .3)/cell)*smoothstep(.42, .75, sl)*all*(1. - cov.b*.7)*(1. - smoothstep(.02, .3, cov.r)); if (o <= .01) continue; float s = y/T + textureLod(uNoise, vec2(floor(y/T)*.137, (P.x + P.y)*.00004), 0.).r*2., f = fract(s), id = floor(s), run = smoothstep(.36, .60, textureLod(uNoise, P*.00055 + id*.217, 0.).r); o *= run*uKind.y; h += T*.55*o*(smoothstep(.45, 1., f) - f); bed += o*(smoothstep(.40, .55, f)*smoothstep(1., .85, f) - .35)*(i == 0 ? 1. : .6); } }
  // a glacier tears open where it speeds up over a step: rows of crevasses across the way it flows, 30 to 90 m apart
  if (cov.b > .05){ vec2 gd = normalize(g0 + 1e-5), g1 = slope(p - gd*130., 40.), g2 = slope(p + gd*130., 40.); float tear = cov.b*all*smoothstep(.015, .16, length(g1) - length(g2) + max(sl - .22, 0.)*.45 + n2*.12)*smoothstep(1.1, .7, sl); if (tear > .02) for (int i = 0; i < 2; i++){ float l = i == 0 ? 84. : 38., lo = smoothstep(2.6, 4.5, l/cell); if (lo <= 0.) break; float a = rill(P/(l*1.5) + 31.7*float(i), gd*1.5), q = abs(a)/3.14159265; crev = max(crev, tear*lo*smoothstep(.70, .93, q)); h += tear*lo*l*.045*(1. - q); } h -= crev*6.5; }
  gl_FragColor = vec4(h0 + h, pack3(vec3(sig/ws, bed, crev)), 0., 1.); }`;
// the ground for the mesh, and beside it how high the wood stands on it: what throws the shadows
const LOW = WIDE + BACK + COLS + /* glsl */`uniform highp sampler2D uH; uniform sampler2D uNoise; void main(){ vec2 O, A, p; float c, t; p = wideP(vUv, O, A, c, t); float w = coverAt(p, vUv, c).r, n = textureLod(uNoise, (p + uAt)*.0043, 1.).r - .5; gl_FragColor = vec4(textureLod(uH, vUv, 0.).r, 17.*smoothstep(.30, .70, w + n*.7), 0., 1.); }`;

// how much of the sky a spot sees
const OPEN = WIDE + BACK + /* glsl */`uniform highp sampler2D uH; uniform float uCell; float H(vec2 p){ return textureLod(uH, wideUV(p), 0.).r; }
void main(){ vec2 O, A, p; float c, t, sky = 0.; p = wideP(vUv, O, A, c, t); float h = textureLod(uH, vUv, 0.).r + c*.0004; for (int k = 0; k < 12; k++){ float a = (float(k) + .5)/12.*6.2831853, hz = 0., s = c*.0045; vec2 d = vec2(cos(a), sin(a)); for (int i = 0; i < 9; i++){ hz = max(hz, (H(p + d*s) - h)/s); s *= 1.75; } sky += 1./(1. + hz*hz); } gl_FragColor = vec4(sky/12., 0., 0., 1.); }`;

// 3. the two pictures everything outside the slopes is drawn from. First: the way the ground faces (east, south), open sky, sun. Second: bare rock, wood, ice or water, tone (on ice: 0 deep in a crevasse)
const FACE = PACK + /* glsl */`float at(ivec2 q){ ivec2 s = textureSize(uH, 0); return texelFetch(uH, ivec2((q.x + s.x) % s.x, clamp(q.y, 0, s.y - 1)), 0).r; }
vec2 grade(ivec2 q, vec2 O, vec2 A, float c, float t){ vec2 s = vec2(textureSize(uH, 0)); float a = (at(q + ivec2(1, 0)) - at(q - ivec2(1, 0)))*s.x/16./c, b = (at(q + ivec2(0, 1)) - at(q - ivec2(0, 1)))*s.y/(2.*${F(L)}*c) - t*a; return A*a + O*b; }
float curvAt(ivec2 q, float c, float cell){ float lap = 4.*at(q) - at(q + ivec2(1, 0)) - at(q - ivec2(1, 0)) - at(q + ivec2(0, 1)) - at(q - ivec2(0, 1)); return clamp(lap/max(c*cell*2.2, 10.), -.55, .55); }\n`;
const PIC0 = WIDE + BACK + HASH + /* glsl */`uniform highp sampler2D uH; uniform sampler2D uOpen; ${FACE}
void main(){ vec2 O, A; float c, t; wideP(vUv, O, A, c, t); ivec2 q = ivec2(gl_FragCoord.xy); vec2 g = grade(q, O, A, c, t); vec3 N = normalize(vec3(-g.x, 1., -g.y)), m = unpack3(texelFetch(uH, q, 0).g); vec2 r = h22(gl_FragCoord.xy); gl_FragColor = vec4(N.xz*.5 + .5 + (r - .5)/255., clamp(textureLod(uOpen, vUv, 0.).r*(1. + .24*m.x + .14*m.y)*(1. - .58*m.z), 0., 1.), 1.); }`;
const PIC1 = WIDE + BACK + HASH + COLS + /* glsl */`uniform highp sampler2D uH, uSkirt; uniform float uBelt; uniform sampler2D uNoise; uniform float uOn, uCell, uHold; uniform vec2 uSouth; ${FACE}
float ns(vec2 p){ return textureLod(uNoise, p, 0.).r - .5; }
float crevAt(ivec2 q){ ivec2 s = textureSize(uH, 0); return unpack3(texelFetch(uH, ivec2((q.x + s.x) % s.x, clamp(q.y, 0, s.y - 1)), 0).g).z; }
void main(){ vec2 O, A, p; float c, t; p = wideP(vUv, O, A, c, t); ivec2 q = ivec2(gl_FragCoord.xy); vec2 g = grade(q, O, A, c, t); float curv = curvAt(q, c, uCell); vec3 m = unpack3(texelFetch(uH, q, 0).g); vec4 cov = coverAt(p, vUv, c); float sl = length(g), n = ns((p + uAt)*.00041 + .1), n2 = ns((p + uAt)*.0023 + .6), n3 = ns((p + uAt)*.011), ring = smoothstep(3500., 4030., c), res = mix(8., uOn > .5 ? max(c/256., 30.) : 128., ring);
  // Crevasse walls cut into a glacier are ice, never bare brown rock: check neighbouring texels so the steep lips beside a trench stay glacier snow/ice
  float glac = smoothstep(.18, .65, cov.b)*(1. - smoothstep(.12, .48, cov.g));
  float nearCrev = max(m.z, max(max(crevAt(q + ivec2(1, 0)), crevAt(q - ivec2(1, 0))), max(crevAt(q + ivec2(0, 1)), crevAt(q - ivec2(0, 1)))));
  // too steep for snow. Convex ribs & arêtes strip cleanly; concave couloirs & gullies trap deeper wind-loaded snow
  float thr = mix(1.04, .80, smoothstep(8., 110., res)) + uHold;
  float ribBias = (m.x*.46 + curv*.46*smoothstep(.26, .72, sl))*(1. - glac*.85) + smoothstep(.08, .65, m.x)*.08*(1. - glac) - smoothstep(.08, .65, -m.x)*.14 - smoothstep(.06, .45, -curv)*.18;
  float st = sl + ribBias + m.y*.38*(1. - glac) + n*.26 + n2*.32 + n3*.18 + cov.g*.28 - cov.b*.34 + dot(g, -uSouth)*.10, rk = clamp(.5 + (st - thr)*1.15, 0., 1.)*(1. - cov.a)*(1. - smoothstep(.04, .32, nearCrev));
  if (uBelt > .5){ float e = max(abs(p.x) - 512., abs(p.y) - 1024.); if (e < 380.) rk = mix(smoothstep(.30, .06, textureLod(uSkirt, p/vec2(1792., 2816.) + .5, 0.).g + n3*.12)*(1. - cov.a), rk, smoothstep(300., 380., e)); } // beside the field the depth of the snow is known
  // woods: stands of different age and thickness with glades and old cuttings between them, thicker on the ribs, swept clean in the gullies avalanches run down: in some valleys many, in the next hardly one, or the hill turns into a zebra. The noises are turned against each other and their spans have no common measure, so that nothing comes round again within sight
  vec2 r1 = mat2(.80, .60, -.60, .80)*p, r2 = mat2(.34, -.94, .94, .34)*p; float s1 = ns(r1*.00071 + .11), s2 = ns(r2*.00163 + .37), s3 = ns(r1*.0047 + .23), s4 = ns(r2*.0121 + .51), stand = s1*.80 + s2*.95 + s3*.70, wd = cov.r;
  float k = wd + (stand + s4*.55 + (m.x*.62 + curv*.30)*smoothstep(.20, .52, sl))*(.16 + 2.5*wd*(1. - wd))*step(.02, wd) - smoothstep(.17, .36, -stand - s4*.35)*.62*wd - (smoothstep(.10, .60, -m.x)*smoothstep(.30, .62, sl)*.72 + smoothstep(.08, .40, -curv)*smoothstep(.32, .66, sl)*.45)*smoothstep(-.06, .26, s2 + s1*.6); wd = clamp(k, 0., 1.)*smoothstep(1.35, .95, sl);
  // glaciers, broken where they pour over a step
  float ice = cov.b*smoothstep(1.05, .6, sl), wat = cov.a;
  gl_FragColor = vec4(rk, wd, .5 + .5*ice - .5*wat, clamp(mix(.5 + m.x*.28 + curv*.20 + mix(n2*.38 + n3*.30, s2*.75 + s3*.45 - s1*.35, min(wd*1.6, 1.)), .55 + n2*.3, ice)*(1. - m.z), 0., 1.)); }`;

// 4. sun and shade, thrown by everything between here and the horizon, woods with their height
const SUN = WIDE + BACK + /* glsl */`uniform highp sampler2D uH; uniform vec3 uSun; uniform float uCell, uTop; float H(vec2 p){ vec2 a = textureLod(uH, wideUV(p), 0.).rg; return a.r + a.g; }
void main(){ vec2 O, A, p; float c, t; p = wideP(vUv, O, A, c, t); vec2 h = textureLod(uH, vUv, 0.).rg; float s = c*uCell*1.6 + 2., a = 1., y = h.r + h.g + c*.0004 + .5 + 1.5*step(.5, h.g); for (int i = 0; i < 52; i++){ vec2 q = p + uSun.xz*s; float r = y + uSun.y*s; if (r > uTop || max(abs(q.x), abs(q.y)) > ${F(C1, 1)}) break; a = min(a, .5 + (r - H(q))/s*80.); if (a <= 0.) break; s += max(s*.135, c*uCell); } gl_FragColor = vec4(0., 0., 0., smoothstep(0., 1., a)); }`;
// the same, turned into the map of the first 4 km that lifts, trees and people read
const MID = WIDE + /* glsl */`uniform highp sampler2DArray uWideT; void main(){ vec2 p = (vUv - .5)*8192.; if (max(abs(p.x) - 512., abs(p.y) - 1024.) < 8.) discard; vec4 a = textureLod(uWideT, vec3(wideUV(p), 0.), max(0., log2(8./(max(abs(p.x), abs(p.y))*8./float(textureSize(uWideT, 0).x))))); vec2 n = a.rg*2. - 1.; gl_FragColor = vec4(-n/sqrt(max(1. - dot(n, n), .02)), a.a, a.b); }`;

// ---- how it is drawn: shared by the ground material near the slopes and by the far mesh
// height of the ground anywhere, for the near mesh: the field itself, and outside it the net
export const GROUND_H = BS + WIDE + SKIRT + /* glsl */`uniform highp sampler2D uPlayH, uWideH, uMidH; float groundH(vec2 p){ p -= uAt; vec2 a = abs(p); float e = min(512. - a.x, 1024. - a.y); if (e > 26.) return bs(uPlayH, p + vec2(512., 1024.), vec2(1024., 2048.)); float w = 0.; if (e > -384.) w = bs(uMidH, p/8. + 512., vec2(1024.)) + skirtH(p); if (e < -300.) w = mix(w, textureLod(uWideH, wideUV(p), 0.).r, smoothstep(-300., -380., e)); if (e > 2.) w = mix(w, bs(uPlayH, p + vec2(512., 1024.), vec2(1024., 2048.)), smoothstep(2., 26., e)); return w; }
`;
export const WIDE_F = WIDE + /* glsl */`uniform highp sampler2DArray uWideT; uniform vec3 uStone, uStone2, uEarth; uniform vec4 uClime; uniform vec2 uLean; uniform float uPix; // uClime: below this height trees carry no snow, below this the ground is bare, above this lakes are frozen, how strongly beds show
struct Wide { vec3 N; float sky, sun, rock, wood, ice, water, tone; }; vec3 wPx, wPy; // wPx, wPy: how the point on the ground changes from one pixel to the next
Wide wideAt(vec3 P, vec3 dx, vec3 dy){ vec2 O, A; float c, t; vec2 u = wideUV(P.xz - uAt, O, A, c, t);
  #ifdef MIP
  dx *= exp2(MIP); dy *= exp2(MIP);
  #endif
  wPx = dx; wPy = dy; vec2 kx = vec2((dot(dx.xz, A) - t*dot(dx.xz, O))*.125, dot(dx.xz, O)/${F(L)})/c, ky = vec2((dot(dy.xz, A) - t*dot(dy.xz, O))*.125, dot(dy.xz, O)/${F(L)})/c; vec4 a = textureGrad(uWideT, vec3(u, 0.), kx, ky), b = textureGrad(uWideT, vec3(u, 1.), kx, ky); vec2 n = a.rg*2. - 1.; Wide w; w.N = vec3(n.x, sqrt(max(1. - dot(n, n), .01)), n.y); w.sky = a.b; w.sun = a.a; w.rock = b.r; w.wood = b.g; w.ice = max(b.b*2. - 1., 0.); w.water = max(1. - b.b*2., 0.); w.tone = b.a; return w; }
// screen-adaptive multi-octave samples of uNoise: .r = fractal noise, .gb = wind-sculpted relief normal, .a = tree crown heaps (woods ONLY!)
vec4 fit4(vec2 q, vec2 a, vec2 b, float l){ float i = floor(l), f = l - i, s = exp2(-i); return (mix(textureGrad(uNoise, q*s + fract(i*.37), a*s, b*s), textureGrad(uNoise, q*s*.5 + fract(i*.37 + .37), a*s*.5, b*s*.5), f) - .5)/sqrt(f*f + (1. - f)*(1. - f)); }
vec3 fit3(vec2 q, vec2 a, vec2 b, float l){ float i = floor(l), f = l - i, s = exp2(-i); return (mix(textureGrad(uNoise, q*s + fract(i*.37), a*s, b*s).rgb, textureGrad(uNoise, q*s*.5 + fract(i*.37 + .37), a*s*.5, b*s*.5).rgb, f) - .5)/sqrt(f*f + (1. - f)*(1. - f)); }
float fitR(vec2 q, vec2 a, vec2 b, float l){ float i = floor(l), f = l - i, s = exp2(-i); return (mix(textureGrad(uNoise, q*s + fract(i*.37), a*s, b*s).r, textureGrad(uNoise, q*s*.5 + fract(i*.37 + .37), a*s*.5, b*s*.5).r, f) - .5)/sqrt(f*f + (1. - f)*(1. - f)); }
float fitA(vec2 q, vec2 a, vec2 b, float l){ float i = floor(l), f = l - i, s = exp2(-i); return (mix(textureGrad(uNoise, q*s + fract(i*.37), a*s, b*s).a, textureGrad(uNoise, q*s*.5 + fract(i*.37 + .37), a*s*.5, b*s*.5).a, f) - .5)/sqrt(f*f + (1. - f)*(1. - f)); }
vec3 wideLit(Wide w, vec3 P, vec3 V, float d, vec3 fir){
  vec2 q = P.xz + P.y*vec2(.31, -.27), qx = wPx.xz + wPx.y*vec2(.31, -.27), qy = wPy.xz + wPy.y*vec2(.31, -.27);
  float px = max(d*uPix, .02), l = log2(px) + 9.2;
  vec4 n4 = fit4(q, qx, qy, l);
  if (uSun.y < .3) gRed = exp(uLow*clamp(P.y - uFog.z, -2500., 2500.));
  float cl = cloudShade(P);
  vec3 N0 = w.N, sun = uSunCol*gRed*(w.sun*cl/PI);
  // Orthonormal tangent basis on the mountain face (N0.y >= 0.1 always -> singularity-free)
  vec3 tU = normalize(vec3(N0.y, -N0.x, 0.)), tV = cross(N0, tU);
  float distFade = mix(.42, 1., smoothstep(45000., 3500., d));
  // Sculpted snow micro-relief from wind-draped normal channels (uNoise.gb)
  vec2 snG = n4.yz*mix(1.45, 2.35, smoothstep(.12, .80, 1. - N0.y))*distFade;
  vec3 Ns = normalize(N0 + tU*snG.x + tV*snG.y);
  float nl0 = dot(N0, uSun), nlS = dot(Ns, uSun), nv0 = max(dot(N0, V), .1), nvS = max(dot(Ns, V), .08);
  float term = smoothstep(-.12, .16, nl0);
  // woods: organic feathery treeline & snow-clearing edge (ridges hold trees, concave pockets hold snow). Single crowns show only while one is wider than a pixel or two (single: 1). Drawn further off than that they were trees a hundred metres wide, an even speckle over every hill
  float wd = 0., single = smoothstep(6.5, 1.6, px), grain = .16 + .84*single;
  if (w.wood > .02){
    float edge = .12 + 2.5*w.wood*(1. - w.wood);
    float wMask = sat(w.wood*1.05 + (n4.x*.80 + n4.w*.46*grain + (n4.y - n4.z)*.28*grain + (w.tone - .5)*.32)*edge);
    wd = 1. - pow(1. - min(wMask*wMask*(3. - 2.*wMask), .98), min(.64/nv0, 4.));
  }
  // Light in the shade: open azure sky (shAmb) + restrained cool-tinted sunlit-snow bounce from surrounding ridges
  float skyOpen = clamp(w.sky*(.93 + .16*w.tone), 0., 1.);
  vec3 land = (uSunCol*gRed*max(uSun.y, 0.)*(cl*.45/PI) + uUp*.78)*(.84 - .52*w.wood - .36*w.rock)*vec3(.92, .96, 1.03);
  vec3 amb0 = shAmb(N0)*skyOpen + land*((.5 - .5*N0.y)*.74 + (1. - skyOpen)*.62);
  vec3 ambS = shAmb(Ns)*skyOpen + land*((.5 - .5*Ns.y)*.74 + (1. - skyOpen)*.62);
  // Physically-based Kokhanovsky-Zege snow reflectance matching near-field snowShade
  vec3 snAlb = vec3(.925, .940, .955)*(1. + n4.x*.045 + clamp(w.tone - .5, -.35, .35)*.08);
  float mu = max(nlS, .08), th = degrees(acos(clamp(dot(uSun, -V), -.9999, .9999)));
  float ph = 11.1*exp(-.087*th) + 1.1*exp(-.014*th);
  float R0 = min((1.247 + 1.186*(mu + nvS) + 5.157*mu*nvS + ph)/(4.*(mu + nvS)), 1.90);
  float K = (3./7.)*(1. + 2.*mu)*(3./7.)*(1. + 2.*nvS);
  vec3 Rsn = R0*pow(snAlb, vec3(K/R0*1.7)), m0 = sat((nlS + vec3(.07, .085, .11))/vec3(1.07, 1.085, 1.11))*term;
  float fwd = pow(sat(dot(-V, uSun)), 5.)*sat(1.15 - abs(nl0))*pow(sat(1. - nvS), 1.5);
  vec3 c = sun*Rsn*m0 + uSunCol*gRed*(w.sun*cl*.028)*vec3(1., .97, .93)*fwd + ambS*snAlb + shAmb(Ns)*.045*pow(sat(1. - nvS), 4.)*skyOpen;
  if (w.ice > .05){ // glacier icefalls & crevassed seracs: deep sapphire-cyan glacial absorption + crisp facet highlights
    float serac = smoothstep(.52, .12, w.tone + n4.x*.18), deep = smoothstep(.32, .05, w.tone + n4.x*.12);
    vec3 Ni = normalize(N0 + (tU*n4.y + tV*n4.z)*3.2*distFade);
    float nli = dot(Ni, uSun);
    vec3 iceAlb = mix(vec3(.56, .76, .86), vec3(.11, .38, .58), deep);
    vec3 iceGlow = (uSunCol*gRed*max(uSun.y, 0.)*(cl*.42/PI) + amb0)*vec3(.04, .22, .36)*(.45 + .95*deep);
    float iceSpec = pow(sat(dot(Ni, normalize(V + uSun + vec3(0., 1e-4, 0.)))), 24.)*.28*sat(nli*3.)*w.sun*cl;
    vec3 ic = iceAlb*(sun*sat((nli + .10)/1.10)*term*.72 + amb0*mix(.85, .52, deep)) + iceGlow + uSunCol*gRed*iceSpec*vec3(.75, .92, 1.);
    c = mix(c, ic, w.ice*serac*.88);
  }
  float bare = uClime.y > -50. ? smoothstep(-170., 170., uClime.y - P.y + n4.x*420. + (w.tone - .5)*160. + dot(N0.xz, uSun.xz)*260.) : 0.;
  if (bare > 0.) c = mix(c, uEarth*(.75 + w.tone*.55 + n4.x*.75 + n4.y*.45)*(sun*sat((nlS + .1)/1.1)*term + ambS*.88), bare);
  if (w.rock > .05){ // exposed alpine rock: pure fractal stratification & fractured buttress normals (NEVER crowns uNoise.a!)
    const mat2 R2 = mat2(.8, -.6, .6, .8);
    vec3 r2 = fit3(R2*q, R2*qx, R2*qy, l - 1.05);
    float bedW = max(uClime.w - .15, 0.), bed = 0.;
    if (bedW > .02){
      float yB = P.y + dot(P.xz, uLean);
      vec2 b = vec2(dot(P.xz, vec2(.24, .18)) - P.y*.06, yB*.68);
      vec2 bx = vec2(dot(wPx.xz, vec2(.24, .18)) - wPx.y*.06, (wPx.y + dot(wPx.xz, uLean))*.68);
      vec2 by = vec2(dot(wPy.xz, vec2(.24, .18)) - wPy.y*.06, (wPy.y + dot(wPy.xz, uLean))*.68);
      bed = fitR(b, bx, by, l + .35);
    }
    float rk = smoothstep(.46, .55, w.rock*1.06 + n4.x*.62 + r2.x*.44 + bed*bedW*1.15 + (w.tone - .5)*.22 - uWx.x*.18);
    if (rk > .005){
      vec2 rkG = (n4.yz*1.7 + r2.yz*3.0 + vec2(r2.x*.55, bed*bedW*1.25))*mix(.55, 1., smoothstep(45000., 3500., d));
      vec3 Nr = normalize(N0 + tU*rkG.x + tV*rkG.y);
      float nlR = dot(Nr, uSun), crevAO = sat(.60 + r2.x*1.2 + n4.x*.60 + bed*bedW*.75 + (w.tone - .5)*1.05);
      vec3 st = mix(uStone2, uStone, sat(.44 + n4.x*1.1 + r2.x*.95 + bed*.75 + (w.tone - .5)*1.3));
      st *= mix(vec3(.92, .96, 1.04), vec3(1.08, 1.01, .92), sat(.5 + n4.x*.9 + r2.x*.7));
      vec3 ambR = shAmb(Nr)*skyOpen*mix(.58, 1., crevAO) + land*((.5 - .5*Nr.y)*.65 + (1. - skyOpen)*.55)*mix(.65, 1., crevAO);
      float back = 1. + .22*sat(dot(V, uSun));
      vec3 rkC = st*(sun*sat((nlR + .06)/1.06)*smoothstep(-.16, .14, nl0)*back*mix(.30, 1.15, crevAO) + ambR);
      // Faint wind-blown snow dusting clinging to gentler rock ledges
      float dust = smoothstep(.56, .84, Nr.y + bed*bedW*.35 + r2.x*.25)*smoothstep(.15, .55, 1. - w.rock + uWx.x*.4)*.38;
      if (dust > .01) rkC = mix(rkC, snAlb*(sun*sat((nlR + .09)/1.09)*term + ambS), dust);
      c = mix(c, rkC, rk);
    }
  }
  if (wd > .01){ // distant conifer canopy: deep blue-green under-canopy gaps, sunlit frosted crowns, & forward-scatter rim glow matching farWoods cards
    float e = px*1.3; vec2 s = normalize(uSun.xz + 1e-4)*e;
    float low = smoothstep(uClime.x, uClime.x - 520., P.y), cr = single > .01 ? (n4.w - fitA(q + s, qx, qy, l))*single : 0.;
    float crownTop = mix(.26, smoothstep(-.18, .26, n4.w), grain), gapAO = mix(.48, 1.12, crownTop);
    vec3 baseFir = fir*mix(vec3(1.), vec3(.28, .36, .28), low);
    vec3 f = mix(baseFir*vec3(.76, .88, .92), baseFir*mix(vec3(1.16, 1.18, 1.20), vec3(1.06, 1.08, 1.02), low), crownTop)*(.72 + .52*w.tone + n4.x*.75);
    float fwdT = pow(sat(dot(-V, uSun)), 4.)*sat(1. - nl0)*(.45 + .55*crownTop);
    vec3 canSun = sun*.88*(sat((nl0 + .38)/1.38)*max(1. + cr*3.2, .08)*(1. + .28*sat(dot(V, uSun))) + fwdT*.52);
    vec3 canAmb = amb0*(.62*gapAO + .22*crownTop)*vec3(.90, .96, 1.03);
    c = mix(c, f*(canSun + canAmb), wd);
  }
  if (w.water > .02){ float k = smoothstep(.35, .65, w.water + n4.x*.2), froz = smoothstep(-6., 6., P.y - uClime.z + n4.x*70.); vec3 R = reflect(-V, vec3(0., 1., 0.)); float fr = .02 + .98*pow(1. - sat(V.y), 5.); vec3 wt = vec3(.012, .020, .024)*(uSunCol*cl*max(uSun.y, 0.)/PI + uUp) + skyLod(vec3(R.x, abs(R.y) + .10, R.z), 5.)*fr*.75; if (froz > 0.) wt = mix(wt, vec3(.86, .89, .92)*(1. + n4.x*.16)*(sun*sat(uSun.y) + shAmb(vec3(0., 1., 0.))*w.sky), froz); c = mix(c, wt, k); }
  return c; }
`;
// for the noise picture (game.js): crowns of trees, lumps of rock and drifts, each a few texels wide. Two layers of round heaps on a grid that repeats
export const CROWNS = HASH + /* glsl */`float heaps(vec2 u, float n){ vec2 p = u*n, i = floor(p), f = p - i; float h = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 o = vec2(x, y), k = mod(i + o, n), r = h22(k + n), v = f - o - r; h = max(h, (1. - dot(v, v)*1.35)*(.45 + .55*fract(r.x*7.7 + r.y*3.1))); } return h; } float crowns(vec2 u){ return clamp(heaps(u, 128.)*.62 + heaps(u, 213.)*.50 - .16, 0., 1.); }\n`;
const FAR_V = /* glsl */`attribute vec2 iAt; uniform highp sampler2D uWideH; uniform vec4 uNet; uniform vec3 uCam;${G.uWater ? ' uniform vec4 uWater;' : ''} varying vec3 vP; ${WIDE}${BACK}
void main(){ vec2 g = position.xz + iAt; float j = min(g.y, uNet.y), c = ${F(IN, 1)}*exp(j*uNet.z); float q = g.x/uNet.x*4., s = floor(q), t; if (q >= 4.){ s = 0.; q -= 4.; } t = (q - s)*2. - 1.; vec2 O = s < .5 ? vec2(0., 1.) : s < 1.5 ? vec2(1., 0.) : s < 2.5 ? vec2(0., -1.) : vec2(-1., 0.), p = c*(O + vec2(O.y, -O.x)*t);
  float h = textureLod(uWideH, vec2(g.x/uNet.x, log(c/${F(C0, 1)})/${F(L)}), 0.).r; if (g.y > uNet.y - .5){ p *= 2.2; h *= .4; } ${G.uWater ? 'if (uWater.w > .5 && h < uWater.x) h -= min((uWater.x - h)*c*.002, 40.) + 3.;' : ''}
  float r = max(length(p) - 30000., 0.); vP = vec3(p.x + uAt.x, h - r*r/1.486e7, p.y + uAt.y); vec3 v = vP - uCam; v *= min(1., (${G.uWater ? 'uWater.w > .5 && h < uWater.x + 1. ? 56900. : ' : ''}47000.)/length(v)); gl_Position = projectionMatrix*(viewMatrix*vec4(uCam + v, 1.)); }`; // the Earth is round: from 30 km on the land sinks away, by the same rule as the sea (water.js). What lies beyond the far plane is drawn just before it: the sea at 56 km, land above it in front of that and its bed behind, or the two would lie at one depth and show through each other in stripes
const FAR_F = /* glsl */`varying vec3 vP; uniform sampler2D uWoodT; ${WIDE_F}
void main(){ vec3 v = uCam - vP; float d = length(v); Wide w = wideAt(vP, dFdx(vP), dFdy(vP)); vec3 fir = textureLod(uWoodT, vec2(.5), 12.).rgb; gl_FragColor = vec4(applyFog(wideLit(w, vP, v/d, d, fir*fir*1.12), vP), 1.); }`;

const tex = (data, w, h, f, t, o = {}) => { const x = new THREE.DataTexture(data, w, h, f, t); x.minFilter = x.magFilter = THREE.LinearFilter; if (t === THREE.FloatType) x.internalFormat = 'R32F'; x.wrapS = o.wrap || THREE.ClampToEdgeWrapping; x.unpackAlignment = 1; x.needsUpdate = true; return x; };
export const uWide = { uWideT: { value: null }, uWideH: { value: null }, uStone: { value: new THREE.Vector3(.22, .2, .19) }, uStone2: { value: new THREE.Vector3(.12, .12, .115) }, uEarth: { value: new THREE.Vector3(.15, .118, .078) }, uClime: { value: new THREE.Vector4(-999, -999, 900, .3) }, uLean: { value: new THREE.Vector2() } };

const FURTHER = (p, q) => q.k > p.k ? 1 : q.k < p.k ? -1 : 0; // whole numbers only: a fraction would leave rubbish behind at every comparison
export class Wide {
  constructor(renderer, scene, woodT) {
    this.r = renderer; this.n = 0; const T = () => ({ value: null }), N = { uNoise: G.uNoise }, cell = this.cell = { value: 1 / 512 }, H = this.H = T(), cov = { uCovM: T(), uCovR: T() }, on = { value: 0 }, kind = this.kind = { value: new THREE.Vector4(1, .35, 70, 0) };
    this.mBase = fsq(BASE, { ...use('uPlayH', 'uMidH', 'uFarH', 'uSkirt'), uRing: T(), uOn: on }); this.mGrow = fsq(GROW, { uH: T(), ...N, ...cov, uCell: cell, uOn: on, uFill: { value: [1, 1, 1, 1, .5, 0] }, uKind: kind, uLean: uWide.uLean }); this.mOpen = fsq(OPEN, { uH: uWide.uWideH, uCell: cell });
    this.mPic0 = fsq(PIC0, { uH: H, uOpen: T() }); this.mPic1 = fsq(PIC1, { uH: H, ...N, ...cov, uCell: cell, uOn: on, uSouth: { value: new THREE.Vector2(0, 1) }, uHold: { value: 0 }, uBelt: { value: 0 }, ...use('uSkirt') });
    this.mSun = fsq(SUN, { uH: uWide.uWideH, uSun: G.uSun, uCell: cell, uTop: { value: 0 } }, {}, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor }); this.mMid = fsq(MID, { uWideT: uWide.uWideT }); this.cov = cov; this.on = on;
    this.mLow = fsq(LOW, { uH: H, ...N, ...cov });
    this.uNet = { value: new THREE.Vector4(1024, 512, 0, 0) }; this.mat = material({ vert: FAR_V, frag: FAR_F, uniforms: { ...uWide, uNet: this.uNet, uPix: G.uPix, uWoodT: woodT, ...(G.uWater ? use('uWater') : {}) }, depthFunc: THREE.AlwaysDepth });
    const g = this.geo = new THREE.InstancedBufferGeometry(), S = 32, v = [], ix = []; for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) v.push(i, 0, j); for (let j = S - 1; j >= 0; j--) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + 1, c = a + S + 1, d = c + 1; (i + j) & 1 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); this.at = new THREE.InstancedBufferAttribute(new Float32Array(2 * 4096), 2); this.at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iAt', this.at); g.instanceCount = 0;
    const m = this.mesh = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = -9; m.userData.still = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; scene.add(m); // drawn before everything else, from the horizon inward, so what is nearer simply covers what is further: at 20 km the depth buffer could not tell a ridge from the next one 200 m behind it
  }
  // n: cells once round, m: corners of the mesh once round
  size(n, m) {
    this.uNet.value.set(m, Math.round(Math.log(C1 / IN) * m / 8 / 32) * 32, 0, 0); this.uNet.value.z = Math.log(C1 / IN) / this.uNet.value.y; this.boxes = null; if (n === this.n) return; this.n = n; this.cell.value = 8 / n; this.pic?.dispose(); this.low?.dispose();
    this.pic = new THREE.WebGLArrayRenderTarget(n, n / 2, 2, { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, anisotropy: 8 }); uWide.uWideT.value = this.pic.texture;
    this.low = rt(2048, 1024, { type: THREE.FloatType, format: THREE.RGFormat, wrapS: THREE.RepeatWrapping }); uWide.uWideH.value = this.low.texture; if (this.T) { this.load(this.T); this.light(); }
  }
  // how much structure the 8 m field lacks at each size, against steep ground that was measured finely. Second differences of steep ground grow with their span to the power of .9; from 11 m at a span of 64 m
  missing(T) { const M = T.mid, N = 1024, D = [0, 0, 0, 0, 0], F = [1, 0, 0, 0, 0, 0]; let n = 0; for (let j = 24; j < N - 24; j += 9) for (let i = 24 + j % 7; i < N - 24; i += 7) { const k = j * N + i, gx = (M[k + 4] - M[k - 4]) / 64, gz = (M[k + 4 * N] - M[k - 4 * N]) / 64; if (gx * gx + gz * gz < .36) continue; n++; for (let q = 0, s = 1; q < 5; q++, s *= 2) { const a = M[k] - .5 * (M[k + s] + M[k - s]), b = M[k] - .5 * (M[k + s * N] + M[k - s * N]); D[q] += (a * a + b * b) / 2; } } if (n < 200) return [1, 1, 1, 1, .3, 0]; for (let q = 0; q < 5; q++) { const want = 11.3 * (q - 3 ? 2 ** ((q - 3) * .9) : 1), has = Math.sqrt(D[q] / n); F[q + 1] = Math.sqrt(Math.max(0, 1 - (has / want) ** 2)); } F[5] *= .5; return F; }
  load(T) {
    this.T = T; const k = this.stone = stoneOf(T); G.uRockA.value.set(...k.col); G.uRockB.value.set(...k.col2); G.uRockM.value.set(...k.scan.map(n => MT[n])); G.uRockP.value.set(k.beds, (k.columns ? -1 : 1) / (k.step || 5), k.joint, k.cleave ?? .35); G.uRockS.value.set(k.streak ?? .4, k.rough ?? .76, k.lean[0], k.lean[1]); if (!this.n) return; const r = this.r, n = this.n, R = T.spec?.base.type === 'real' ? T.ring : null, W = T.woods, RGBA = THREE.RGBAFormat, U8 = THREE.UnsignedByteType, F32 = THREE.FloatType, ac = r.autoClear; r.autoClear = false; const old = [];
    const wood = (a, N) => { const c = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) c[i * 4] = a[i]; return c; }, keep = t => (old.push(t), t);
    this.on.value = R ? 1 : 0; this.mPic1.uniforms.uBelt.value = T.skirt ? 1 : 0; this.mBase.uniforms.uRing.value = R ? keep(tex(R.h, R.NU, R.NV, THREE.RedFormat, F32, { wrap: THREE.RepeatWrapping })) : null; this.cov.uCovM.value = keep(tex(R ? R.mid : wood(W.mid, 512), 512, 512, RGBA, U8)); this.cov.uCovR.value = keep(R ? tex(R.cover, R.NU, R.NV, RGBA, U8, { wrap: THREE.RepeatWrapping }) : this.net(W.far));
    this.mGrow.uniforms.uFill.value = this.missing(T); const b = (T.bearing ?? 150) * Math.PI / 180, s = (T.lat ?? 46) < 0 ? -1 : 1; let foot = 1e9, peak = -1e9; for (let i = 0; i < T.play.length; i += 97) { foot = Math.min(foot, T.play[i]); peak = Math.max(peak, T.play[i]); } this.kind.value.set(k.ribs, k.beds, k.thick, 0); uWide.uLean.value.set(...k.lean); uWide.uStone.value.set(...k.col); uWide.uStone2.value.set(...k.col2); uWide.uEarth.value.set(...k.land); uWide.uClime.value.set(Math.max(foot - 60, peak - 900), k.bare, k.ice, .22 + .55 * k.beds); this.mPic1.uniforms.uHold.value = k.hold ?? 0; this.mPic1.uniforms.uSouth.value.set(Math.sin(b) * s, Math.cos(b) * s); // the side the sun stands on at noon
    const o = { type: F32, wrapS: THREE.RepeatWrapping }, h0 = rt(n, n / 2, { ...o, format: THREE.RedFormat }), h1 = rt(n, n / 2, { ...o, format: THREE.RGFormat }), op = rt(1024, 512, { wrapS: THREE.RepeatWrapping }); pass(r, this.mBase, h0); this.mGrow.uniforms.uH.value = h0.texture; pass(r, this.mGrow, h1); this.H.value = h1.texture; pass(r, this.mLow, this.low); pass(r, this.mOpen, op); this.mPic0.uniforms.uOpen.value = op.texture;
    this.pic.texture.mipmapsAutoUpdate = false; pass(r, this.mPic0, this.pic, 0); this.pic.texture.mipmapsAutoUpdate = true; pass(r, this.mPic1, this.pic, 1); for (const t of [h0, h1, op, ...old]) t.dispose(); r.autoClear = ac; this.boxes = null; let top = -1e9; for (const a of [T.mid, R ? R.h : T.far]) for (let i = 0; i < a.length; i += 3) if (a[i] > top) top = a[i]; this.mSun.uniforms.uTop.value = top + 40;
  }
  net(far) { const NU = 1024, NV = 192, c = new Uint8Array(NU * NV * 4); for (let j = 0; j < NV; j++) { const d = R0 * (C1 / R0) ** ((j + .5) / NV); for (let i = 0; i < NU; i++) { const q = (i + .5) / NU * 4, s = Math.floor(q), t = (q - s) * 2 - 1, [x, z] = [[t * d, d], [d, -t * d], [-t * d, -d], [-d, t * d]][s], u = Math.round(x / 128 + 255.5), v = Math.round(z / 128 + 255.5); c[(j * NU + i) * 4] = u >= 0 && v >= 0 && u < 512 && v < 512 ? far[v * 512 + u] : 0; } } return tex(c, NU, NV, THREE.RGBAFormat, THREE.UnsignedByteType, { wrap: THREE.RepeatWrapping }); }
  // the sun has moved: shade again, and pass it on to the map of the first 4 km
  light(mid) { if (!this.T || !this.n) return; const r = this.r, ac = r.autoClear; r.autoClear = false; pass(r, this.mSun, this.pic, 0); if (mid) pass(r, this.mMid, mid); r.autoClear = ac; }
  // x, z from the middle of the field
  hAt(x, z) { const T = this.T, R = T.spec?.base.type === 'real' && T.ring, c = Math.max(Math.abs(x), Math.abs(z)); if (!R || c < 3900) return c < 32600 ? T.wide(x + T.ox, z + T.oz) : T.farAt(clamp(x, -32600, 32600) + T.ox, clamp(z, -32600, 32600) + T.oz); const s = z >= c ? 0 : x >= c ? 1 : z <= -c ? 2 : 3, t = [x, -z, -x, z][s] / c, i = Math.min(R.NU - 1, Math.floor((s + t * .5 + .5) / 4 * R.NU)), j = Math.min(R.NV - 1, Math.max(0, Math.floor(Math.log(c / R.C0) / Math.log(R.C1 / R.C0) * R.NV))); return R.h[j * R.NU + i]; }
  // the patches in view, furthest first. Where two of them meet a line of sight runs away from the side the viewer stands on, so in one ring those on the other side come first
  update(frustum, eye) {
    if (!this.T || !this.n) return; const U = this.uNet.value, nu = U.x, nv = U.y, k = U.z, S = 32; if (!this.boxes) { this.boxes = []; for (let j = nv - S; j >= 0; j -= S) for (let i = 0; i < nu; i += S) { const b = new THREE.Box3(), v = new THREE.Vector3(), pad = 40 + IN * Math.exp(j * k) * .03; for (let a = 0; a <= S; a += 4) for (let e = 0; e <= S; e += 4) { const c = IN * Math.exp(Math.min(j + e, nv) * k), q = (i + a) / nu * 4 % 4, s = Math.floor(q), t = (q - s) * 2 - 1, [x, z] = [[t * c, c], [c, -t * c], [-t * c, -c], [-c, t * c]][s], h = this.hAt(x, z), g = j + e >= nv ? 2.2 : 1, f = Math.max(Math.hypot(x, z) * g - 30000, 0) ** 2 / 1.486e7; b.expandByPoint(v.set(x * g, h - f, z * g)); if (g > 1) b.expandByPoint(v.set(x * g, h * .4 - f, z * g)); } b.min.y -= pad; b.max.y += pad; this.boxes.push({ i, j, b, a: Math.atan2(b.min.z + b.max.z, b.min.x + b.max.x), k: 0 }); } }
    const a = this.at.array, P = frustum.planes, v = this.v ||= new THREE.Vector3(), see = this.see ||= [], X = this.T.ox, Z = this.T.oz, me = Math.atan2(eye.z - Z, eye.x - X); let n = 0; for (const p of this.boxes) { let ok = true; for (let q = 0; q < 4 && ok; q++) { const N = P[q].normal, b = p.b; ok = P[q].distanceToPoint(v.set((N.x > 0 ? b.max.x : b.min.x) + X, N.y > 0 ? b.max.y : b.min.y, (N.z > 0 ? b.max.z : b.min.z) + Z)) >= 0; } if (!ok) continue; const w = Math.abs(p.a - me); p.k = p.j * 16 + Math.min(w, Math.PI * 2 - w); see[n++] = p; } see.length = n; see.sort(FURTHER); for (let s = 0; s < n; s++) { a[s * 2] = see[s].i; a[s * 2 + 1] = see[s].j; } this.geo.instanceCount = n; this.at.clearUpdateRanges(); this.at.addUpdateRange(0, n * 2); this.at.needsUpdate = true;
  }
}
