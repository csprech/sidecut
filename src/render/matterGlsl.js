// Scanned materials for every shader: nineteen surfaces photographed and measured (Poly Haven and ambientCG, CC0), read from the one page cache that matter.js keeps.
// A surface has eight channels: colour as a factor of its own mean (so the game's colours stay what they were and the scan gives them their grain), height, normal, roughness, open sky.
// The parts, each from published work:
//   sparse virtual texturing with feedback: S. Barrett (2008); M. Mittring, Advanced Virtual Texture Topics (2008)
//   one sample instead of eight, chosen at random and averaged over frames: M. Fajardo et al., Stochastic Texture Filtering (2023)
//   repeats broken up by hexagons: M. Mikkelsen, Practical Real-Time Hex-Tiling (2022), with one of the three tiles chosen at random
//   relief: N. Tatarchuk, Practical Parallax Occlusion Mapping (2006), with a few steps from a random start
//   the small shadows of pores and cracks: M. Chan, Material Advances in Call of Duty: WWII (2018)
export const MATTERS = ['cliff', 'crag', 'boulder', 'basalt', 'strata', 'wood', 'painted', 'timber', 'stone', 'granite', 'plaster', 'concrete', 'brick', 'cobble', 'asphalt', 'zinc', 'enamel', 'rust', 'bark'];
export const METRES = [20, 6.8, 1.8, 2.4, 5.7, 1, 1, .5, 2.5, 1.9, 1.5, 2, 1.15, 1.6, 3, .8, 1, 2.2, 2]; // how much of the world one repeat covers. assets/matter/index.json says so too; this is for when it could not be loaded
export const MT = Object.fromEntries(MATTERS.map((n, i) => [n, i]));
// the cache: 2048 wide, 14 x 14 places for pages of 128 and a border of eight on every side. Colour and height lie in the even sheets, the rest one sheet further on.
// In the first two sheets the last rows hold the page table, and every material keeps two places for good: its 128 version, and all that is smaller
export const SHEET = 2048, PAGE = 128, RIM = 8, CELL = PAGE + 2 * RIM, ROW = 14, TABLE = 1952, FINEST = 6, SQUARE = 8; // FINEST: how many sizes come in pages, 8192 down to 256. The sixth, 128, and what is smaller never leaves. SQUARE: a file holds as many pages each way
export const TAIL = [[0, 0], [0, 0], [80, 0], [80, 48], [112, 48], [0, 80], [20, 80], [38, 80]]; // where in its two places each of the small ones begins, with its border: 128, then 64, 32 ... 1
export const MATTER = /* glsl */`
#ifndef MT_POM
#define MT_POM 0
#endif
#ifndef MT_SUN
#define MT_SUN 0
#endif
#if defined(MIP) || defined(MT_NEED)
#define MT_CHANCE
#endif
uniform highp sampler2DArray uMx; uniform highp vec4 uMtK, uMt[${MATTERS.length}]; // uMt: 1/metres to a repeat, depth of the relief in metres, its largest size, how much of the sky it sees on the whole: a spot that sees more than that is no darker for it. uMtK: how much finer or coarser to read, number of this frame, 1/distance to which relief is walked. MT_CHANCE: frames are averaged, so what would take many looks is one, chosen at random
struct Matter { vec3 c; float h; vec2 n; float r, ao; };
const vec2 MT_T[8] = vec2[8](${TAIL.map(([x, y]) => `vec2(${x}., ${y}.)`).join(', ')});
float mtC = 0.; // a different number for every pixel, every frame and every choice that a pixel makes
float mtRand(){ mtC += 1.; return fract(52.9829189*fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))) + mtC*.2914 + uMtK.y*(.61803399 + .1327*mtC)); }
#ifdef MT_NEED
vec4 mtAsk = vec4(0.); float mtN = 0.; // the same shaders, built to ask instead of to draw: which page would this spot read? Of several one is named, picked at random
#endif
// which size to read. 0 is 8192 wide. The narrow side of the spot decides, as long as the long side is no more than six times that: the card follows it with more samples
float mtLod(vec2 dx, vec2 dy){ float a = dot(dx, dx), b = dot(dy, dy); return .5*log2(max(max(min(a, b), max(a, b)/36.)*6.7108864e7, 1e-9)) + uMtK.x; }
int mtSize(int i, vec2 dx, vec2 dy){ float l = mtLod(dx, dy);
  #ifdef MT_CHANCE
  l += mtRand();
  #else
  l += .5;
  #endif
  return clamp(int(floor(l)), int(uMt[i].z), 13); }
// seen along its plane a surface needs more looks than the eight the card takes: up to four times as many, one of them in each frame
void mtLong(inout vec2 u, inout vec2 dx, inout vec2 dy){
  #ifdef MT_CHANCE
  float a = dot(dx, dx), b = dot(dy, dy), k = sqrt(max(a, b)/max(min(a, b), 1e-14)); if (k > 6.){ k = max(6./k, .25); u += (a > b ? dx : dy)*(mtRand() - .5)*(1. - k); if (a > b) dx *= k; else dy *= k; }
  #endif
}
// where in the cache the spot lies. s: how many cache texels one repeat is wide there, k: the sheet
vec2 mtFind(int i, vec2 uv, int l, out float s, out float k){ vec2 f = fract(uv); k = 0.;
  if (l < ${FINEST}){ ivec2 o = ivec2(64*i + (l > 0 ? 64 - (128 >> l) : 0), ${TABLE} + (l > 0 ? 64 : 0)); vec4 e = floor(texelFetch(uMx, ivec3(o + ivec2(f*float(64 >> l)), 0), 0)*255. + .5); l = int(e.w); if (l < ${FINEST}){ float m = float(64 >> l); k = e.z*2.; s = m*${PAGE}.; return e.xy*${CELL}. + ${RIM}. + fract(f*m)*${PAGE}.; } }
  int t = l - ${FINEST}; s = float(${PAGE} >> t); return vec2(float((2*i + (t > 0 ? 1 : 0)) % ${ROW}), float(2*i/${ROW}))*${CELL}. + MT_T[t] + ${RIM}. + f*s; }
vec2 mtHash(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))))*43758.5453); }
Matter mtRead(int i, vec2 uv, vec2 dx, vec2 dy, int l){
  #ifdef MT_NEED
  mtN += 1.; if (mtRand()*mtN <= 1.){ ivec2 p = ivec2(fract(uv)*float(64 >> min(l, 6))); mtAsk = vec4(float(i + 1), float(l), float(p.x), float(p.y))/255.; } return Matter(vec3(1.), .5, vec2(0.), .7, 1.);
  #elif defined(MT_OFF)
  // switched off: worked out on the spot, from the noise that every shader has at hand. It takes no memory and no download, and has no size at which it ends
  vec4 a = textureGrad(uNoise, uv*1.3 + float(i)*.17, dx*1.3, dy*1.3), b = textureGrad(uNoise, uv*7.1 + .37, dx*7.1, dy*7.1); float h = a.r*.35 + b.r*.65, fine = sat(1.6 - max(length(dx), length(dy))*2600.), line = (smoothstep(.055, .0, abs(a.r - .5))*.6 + smoothstep(.075, .0, abs(b.r - .5))*.5)*fine, o = (smoothstep(.22, .46, h)*.3 + .7)*(1. - .4*line); vec2 n = (a.gb - .5)*1.1 + (b.gb - .5)*1.3; vec3 c = vec3((.68 + .68*smoothstep(.34, .64, h))*(1. - .30*line)); // line: fine cracks where the noise crosses its middle, as long as they are wider than a dot
  vec2 z = i == ${MATTERS.indexOf('brick')} ? vec2(.225, .075) : i == ${MATTERS.indexOf('cobble')} ? vec2(.17, .12) : i == ${MATTERS.indexOf('granite')} ? vec2(.46, .28) : i == ${MATTERS.indexOf('stone')} ? vec2(.52, .11) : vec2(0.);
  if (z.x > 0.){ // what is laid in courses: how far it is to the next joint, in metres
    vec2 q = uv/(uMt[i].x*z); float row = floor(q.y); vec2 r = mtHash(vec2(row, 3.)); q.x += .5*mod(row, 2.) + (z.y > .08 ? r.x*.6 + .12*sin(q.x*2.1 + r.y*6.) : 0.); vec2 f = fract(q) - .5, e = (.5 - abs(f))*z; float w = max(length(dx), length(dy))/uMt[i].x, near = sat(1.5 - w*25.), m = min(e.x, e.y) + (b.r - .5)*.014, j = smoothstep(.014 + w, .003, m)*near;
    c *= mix(1., .66 + .68*mtHash(floor(q) + 7.).x, near)*mix(1., .42, j); o *= 1. - .5*j; h = mix(.35 + .4*h, .08, j); n += smoothstep(.03, .005, m)*near*(e.x < e.y ? vec2(sign(f.x), 0.) : vec2(0., sign(f.y)))*.7; }
  return Matter(c, h, n, .7, o);
  #else
  float s, k; vec2 t = mtFind(i, uv, l, s, k)/${SHEET}.; s /= ${SHEET}.; vec4 a = textureGrad(uMx, vec3(t, k), dx*s, dy*s), b = textureGrad(uMx, vec3(t, k + 1.), dx*s, dy*s); return Matter(a.rgb*a.rgb*4., a.a, b.xy*2. - 1., b.z, min(b.w/uMt[i].w, 1.2));
  #endif
}
float mtHigh(int i, vec2 uv, int l){ float s, k; vec2 t = mtFind(i, uv, l, s, k)/${SHEET}.; return textureLod(uMx, vec3(t, k), 0.).a; }
// Every spot lies where three hexagons meet, each of which is cut from another part of the scan. w: how much each counts, h: where the three are
void mtHexes(vec2 s, out vec3 w, out vec2 h[3]){ vec2 k = vec2(s.x - s.y*.57735027, s.y*1.15470054), b = floor(k), f = fract(k); float z = 1. - f.x - f.y, q = step(0., -z), e = 2.*q - 1.; w = vec3(-z*e, q - f.y*e, q - f.x*e); w *= w; w *= w*w; w /= w.x + w.y + w.z; h = vec2[3](b + q, b + vec2(q, 1. - q), b + vec2(1. - q, q)); }
// the spot moved into one of them. n: hexagons to a repeat
vec2 mtHex(vec2 uv, float n){ vec3 w; vec2 h[3]; mtHexes(uv*n, w, h);
  #ifdef MT_CHANCE
  float r = mtRand(); return uv + mtHash(r < w.x ? h[0] : r < w.x + w.y ? h[1] : h[2]);
  #else
  return uv + mtHash(w.x > max(w.y, w.z) ? h[0] : w.y > w.z ? h[1] : h[2]);
  #endif
}
// without repeats. Where frames are not averaged all three hexagons have to be looked at
Matter mtFree(int i, vec2 uv, float n, vec2 dx, vec2 dy, int l){
  #if defined(MT_OFF) && !defined(MT_NEED)
  return mtRead(i, uv, dx, dy, l);
  #elif defined(MT_CHANCE)
  return mtRead(i, mtHex(uv, n), dx, dy, l);
  #else
  vec3 w; vec2 h[3]; mtHexes(uv*n, w, h); w = max(w - .04, 0.); w /= w.x + w.y + w.z; Matter m = Matter(vec3(0.), 0., vec2(0.), 0., 0.); for (int k = 0; k < 3; k++) if (w[k] > 0.){ Matter a = mtRead(i, uv + mtHash(h[k]), dx, dy, l); m.c += a.c*w[k]; m.h += a.h*w[k]; m.n += a.n*w[k]; m.r += a.r*w[k]; m.ao += a.ao*w[k]; } return m;
  #endif
}
// How far the eye sees to the side in a surface that is not flat. vt: the way to the eye, along the picture, down the picture and straight out. Returns the shift, and how high the spot is that is really seen.
// The first steps are long, so they walk over the heights as they are when a texel is as long as a step: on finer ones every frame would stop somewhere else, and the average of that is fur. The last one looks closely, or the last three where there is time for it
int mtStride(float s, int l){ return clamp(int(log2(max(s*6000., 1.)) + .5), l + 1, 9); }
vec2 mtDeep(int i, vec2 uv, vec3 vt, float k, int l, out float h){ h = 1.;
  #if MT_POM > 0
  #ifndef MT_NEED
  float D = uMt[i].y*uMt[i].x*k; if (D < 1e-5) return uv; vec2 S = vt.xy/max(vt.z, .38)*D; float st = 1./float(MT_POM), j = mtRand(), t0 = 0., t = 0., e0 = 0., a; int c = mtStride(length(S)*st, l);
  for (int n = 0; n < MT_POM; n++){ t = (float(n) + j)*st; a = mtHigh(i, uv - S*t, c) - (1. - t); if (a >= 0.) break; t0 = t; e0 = a; } float lo = t0, hi = t; t = mix(t0, t, e0/min(e0 - max(a, 0.), -1e-4)); l = max(l + 1, c - 3);
  for (int n = 0; n < (MT_POM > 6 ? 3 : 1); n++){ a = mtHigh(i, uv - S*t, l) - (1. - t); if (a >= 0.) hi = t; else lo = t; t = clamp(t - a*.6, lo, hi); } h = 1. - t; return uv - S*t;
  #endif
  #endif
  return uv; }
// whether the sun reaches that spot, or a bump stands before it. lt: the way to the sun in the same axes. The further off, the coarser the heights that are asked: the edge of a shadow is soft there too
float mtShade(int i, vec2 uv, vec3 lt, float k, int l, float h){
  #if MT_SUN > 0
  #ifndef MT_NEED
  if (lt.z < .02) return 1.; float D = uMt[i].y*uMt[i].x*k, j = mtRand(), o = 0.; vec2 S = lt.xy/max(lt.z, .15)*D; for (int n = 0; n < MT_SUN; n++){ float q = (float(n) + j)/float(MT_SUN); q = q*q*(1. - h) + .015; o = max(o, (mtHigh(i, uv + S*q, mtStride(length(S)*q*.35, l)) - h - q)/(q + .10)); } return 1. - sat(o*2.2)*k;
  #endif
  #endif
  return 1.; }
float mtMicro(float ao, float nl){ return sat(abs(nl) + 2.*ao*ao - 1.); } // a pore is open only towards part of the sky. When the sun stands lower than that it does not get in
vec3 mtBend(vec3 N, vec3 T, vec3 B, vec2 n, float k){ n *= k; return normalize(N*sqrt(max(1. - dot(n, n), .04)) + T*n.x - B*n.y); } // T along the picture, B down it
`;
