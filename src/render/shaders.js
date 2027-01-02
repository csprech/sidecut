// Shared uniforms and GLSL. Every material in the game lights itself with the same model:
// sun (cascades + ray-marched mountain shadow) + sky/bounce irradiance from the heightfield GI + prefiltered sky reflections + aerial perspective.
import * as THREE from 'three';
import { PCSS } from './shadow.js'; import { MATTERS, MATTER, MT } from './matterGlsl.js'; import { BLOCKS, DRAWN } from '../blocks.js';
const V2 = (x = 0, y = 0) => new THREE.Vector2(x, y), V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V4 = () => new THREE.Vector4();

export const MAX_LAMPS = 8, MAX_SPOTS = 16; // street lamps at a time (lamps.js picks them), and room for them after the work lights and the lamps of up to four drop-ins
export const MAX_BEAMS = 8; // how many of them throw shadows
export const G = {
  uAt: { value: V2() }, // where the middle of the field lies on the mountain (T.ox, T.oz). Every place in every shader is in metres from the middle of the place, and pictures of the field are looked up less this
  uStreet: { value: V3() }, // avenue half-width, night, Orbit lights
  uHand: { value: 0 }, // 1 where jumps are shovelled by hand, because no groomer gets there
  uSpotP: { value: Array.from({ length: MAX_SPOTS }, () => V4()) },
  uSpotC: { value: Array.from({ length: MAX_SPOTS }, () => V4()) },
  uSpotD: { value: Array.from({ length: MAX_SPOTS }, () => new THREE.Vector4(0, 0, 0, 0)) }, // where a lamp is aimed (nothing: it shines all round), and 1 + the place of its shadow map (0: none)
  uSpotM: { value: Array.from({ length: MAX_BEAMS }, () => new THREE.Matrix4()) }, uSpotT: { value: .005 }, // into the shadow map of a lamp, and how wide one point of that map is a metre away
  uSpotN: { value: 0 },
  uSun: { value: V3(0, 1, 0) }, uSunCol: { value: V3(17, 16, 14) }, uTime: { value: 0 }, uCam: { value: V3() }, uPix: { value: .001 }, uWind: { value: V2(2, 0) }, uWindM: { value: null }, uGust: { value: V4() }, uGustT: { value: null }, uBlow: { value: 0 }, // the wind: see wind.js
  uSky: { value: null }, uSH: { value: Array.from({ length: 9 }, () => V3()) },
  uPlayH: { value: null }, uMidH: { value: null }, uSkirt: { value: null }, uFarH: { value: null }, uPlayN: { value: null }, uMidN: { value: null }, uFarN: { value: null },
  uSurf: { value: null }, uGI: { value: null }, uPath: { value: null }, uComb: { value: null }, // the middle of the main run, and which way the groomer drove everywhere (../comb.js)
  uPipes: { value: Array.from({ length: 8 }, V4) }, // up to four halfpipes, two each: where the middle of its top is (x, z) and which way it runs (cos, sin); half its width, its length, and how far the ground dives under it
  uShadow: { value: null }, uShM: { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] }, uShN: { value: 3 }, uShTexel: { value: V4() }, uShRes: { value: 1 / 4096 }, uBlk: { value: null }, uShK: { value: V4() }, uShG: { value: V4() }, uJit: { value: 0 }, uIce: { value: 0 }, uUp: { value: V3() }, uLow: { value: V3() },
  uTrack: { value: null }, uTrackO: { value: V4() }, uFine: { value: null }, uFineO: { value: V4() }, uNoise: { value: null }, uTwig: { value: null }, uMx: { value: null }, uMtK: { value: V4() }, uMt: { value: MATTERS.map(() => new THREE.Vector4(1, 0, 6, .5)) }, uMtD: { value: null }, uMtS: { value: V4() }, uRockM: { value: new THREE.Vector3(MT.boulder, MT.crag, MT.cliff) }, // scanned materials: matterGlsl.js, matter.js
  uValleyY: { value: 0 }, uFog: { value: V4() }, uFogTint: { value: V3(1, 1, 1) }, uGlint: { value: 1 }, uTreeLine: { value: 9999 }, uForest: { value: .5 }, uCloud: { value: .3 }, uCloudO: { value: V3() }, uWx: { value: V4() }, uWindO: { value: V2() }, uSnowLoad: { value: .6 }, uRockTint: { value: V3(1, 1, 1) }, uRockA: { value: V3(.225, .208, .190) }, uRockB: { value: V3(.125, .120, .117) }, uRockP: { value: new THREE.Vector4(.32, .22, 1.7, .55) }, uRockS: { value: new THREE.Vector4(.45, .74, 0, 0) }, uRockW: { value: new THREE.Vector4(.8, .6, 2000, .35) },
};
// set a different uJit every frame (0-1) when something later in the frame averages frames; 0 keeps the grain still
export const use = (...k) => Object.fromEntries(['uAt', ...k].map(n => [n, G[n]]));
export const AT = '\n#ifndef HAS_AT\n#define HAS_AT\nuniform highp vec2 uAt;\n#endif\n';

export const BS = AT + /* glsl */`
float bs(highp sampler2D t, vec2 p, vec2 sz){ p -= .5; vec2 i = floor(p), f = p - i, f2 = f*f, f3 = f2*f;
  vec2 w0 = (1. - 3.*f + 3.*f2 - f3)/6., w1 = (4. - 6.*f2 + 3.*f3)/6., w3 = f3/6., w2 = 1. - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3;
  vec2 a = (i - .5 + w1/g0)/sz, b = (i + 1.5 + w3/g1)/sz;
  return g0.y*(g0.x*textureLod(t, a, 0.).r + g1.x*textureLod(t, vec2(b.x, a.y), 0.).r) + g1.y*(g0.x*textureLod(t, vec2(a.x, b.y), 0.).r + g1.x*textureLod(t, b, 0.).r); }
`;
export const HEIGHT = BS + /* glsl */`uniform highp sampler2D uMidH, uFarH;
float midH(vec2 p){ return bs(uMidH, (p - uAt)/8. + 512., vec2(1024.)); }
float farH(vec2 p){ return bs(uFarH, (p - uAt)/128. + 256., vec2(512.)); }
`;

export const COMMON = AT + /* glsl */`
#define PI 3.14159265
#define sat(x) clamp(x, 0., 1.)
#define MAX_SPOTS ${MAX_SPOTS}
#define MAX_BEAMS ${MAX_BEAMS}
uniform vec3 uStreet, uSun, uSunCol, uCam, uFogTint, uSH[9], uUp; uniform vec4 uFog, uSpotP[MAX_SPOTS], uSpotC[MAX_SPOTS], uSpotD[MAX_SPOTS]; uniform float uTime, uCloud, uSpotN, uValleyY; uniform vec3 uCloudO; uniform vec2 uWindO; uniform vec4 uWx; // uWx: new snow, snow blowing along the ground, uneven fog, sunlight the fog has spread out
// Light of lamp i at P, and the way L to it. A work light throws a wide beam forward: bright in the middle, soft at the rim, and hardly anything behind the housing.
vec3 spotAt(int i, vec3 P, out vec3 L){
  vec4 lp = uSpotP[i], ld = uSpotD[i]; L = lp.xyz - P; float d2 = dot(L, L), r2 = d2*lp.w; L *= inversesqrt(max(d2, .01)); if (r2 > 1.6) return vec3(0.);
  float beam = dot(ld.xyz, ld.xyz) < .5 ? 1. : mix(.03, 1.2, smoothstep(.02, .82, -dot(L, ld.xyz)));
  return uSpotC[i].rgb*beam*(1. - smoothstep(.08, 1.6, r2))/(2.2 + d2*.14);
}
// Only the nearest arch reaches the snow here. Its two feet are brightest.
vec3 ringLight(vec3 P){
  float i = clamp(floor((940.-P.z)/82.+.5),0.,23.);
  vec2 q = vec2(abs(P.x)-15.5,P.z-(940.-82.*i));
  vec3 tint = mod(i,3.) < .5 ? vec3(1.,.055,.24) : vec3(.03,.58,1.);
  float deck = 1.-smoothstep(65.,115.,abs(P.x));
  float spill = exp(-.003*q.y*q.y);
  // Overlap the floodlights between arches, including the pipe and jump lanes.
  return deck*vec3(.105,.145,.205)*(1.+.48*spill)
    + tint*(.48*exp(-.054*dot(q,q))+.17*exp(-.003*q.x*q.x-.009*q.y*q.y));
}
uniform sampler2D uSky, uNoise; // uUp: light from the whole sky on flat ground, shAmb(up)
vec2 eq(vec3 d){ return vec2(atan(d.z, d.x)/(2.*PI) + .5, asin(clamp(d.y, -1., 1.))/PI + .5); }
vec3 skyLod(vec3 d, float l){ return textureLod(uSky, eq(d), max(l - 1., .9)).rgb; } // l counts from a picture 2048 wide; the real one has half of that
vec3 shAmb(vec3 n){ // irradiance / pi
  return max(vec3(0.), uSH[0] + uSH[1]*n.y + uSH[2]*n.z + uSH[3]*n.x + uSH[4]*n.x*n.y + uSH[5]*n.y*n.z + uSH[6]*(3.*n.z*n.z - 1.) + uSH[7]*n.x*n.z + uSH[8]*(n.x*n.x - n.y*n.y)) + uWx.w*uSunCol*max(uSun.y, .05)/PI*(.75 + .25*n.y); }
float hash1(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)))*43758.5453); }
vec3 hash3(vec3 p){ p = fract(p*vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx)*p.zyx); }
// aerial perspective: uFog = (density, height falloff, reference height, valley fog amount)
// what a thick bank of fog looks like from inside: all the light that falls into it, stirred together, and a glow round the sun
vec3 fogLight(vec3 r){ vec3 a = skyLod(normalize(vec3(r.x, max(r.y, 0.)*.6 + .06, r.z)), 5.)*uFogTint; float mu = max(dot(r, uSun), 0.), k = smoothstep(.0002, .0022, uFog.x); if (uCloud > .62) a = mix(a, uUp*vec3(.86, .9, .95), .8*smoothstep(.62, .82, uCloud)); a += uSunCol*.012*pow(mu, 8.)*(1. + uFog.x*4000.); if (k <= 0.) return a; vec3 e = vec3(.97, 1., 1.035)*mix(uSunCol, vec3(dot(uSunCol, vec3(.27, .67, .06))), .7)*(max(uSun.y, .05)/PI*(1. + .35*uWx.w) + .035*(1. + uWx.w)*pow(mu, 5.)) + vec3(.975, 1., 1.03)*uUp*.90; return mix(a, e, k); }
// A temperature inversion traps cloud below the ridges. Sample its top along the sightline
// so a whole valley shares one surface, even where the terrain behind it drops away.
vec3 valleyCloud(vec3 c, vec3 r, float d, vec3 haze){
  float amount = uFog.w*(1. - smoothstep(.00015, .0015, uFog.x));
  float eye = uCam.y - uValleyY, endH = eye + r.y*d;
  if (amount < .001 || d < 75. || min(eye, endH) > 190.) return c;
  float top = smoothstep(25., 165., eye);
  float t = min(d, max(eye, 0.)/max(.004, -r.y));
  vec2 p = (uCam.xz + r.xz*t - uWindO*.55)*.000084 + uCloudO.z;
  float roll = textureLod(uNoise, p, 3.).r - .5;
  vec2 q = mat2(3.2, 2.4, -2.4, 3.2)*p + roll*.08;
  float lod = 2. + smoothstep(4500., 19000., t)*2.5;
  float fold = textureLod(uNoise, q, lod).r - .5;
  // Feather the shore and thin the bank where a rider is looking up out of it.
  float height = top*(roll*210. + fold*54.);
  float depth = height - min(eye, endH);
  float path = d*clamp((depth + 65.)/(abs(eye - endH) + 130.), 0., 1.);
  float shore = smoothstep(-65., 95., depth);
  float a = smoothstep(180., 1450., d)*shore*(1. - exp(-path*.003));
  // Under the inversion the nearer trees stay distinct while more distant ones disappear.
  float mist = smoothstep(75., 240., d)*shore*(1. - exp(-min(path, 2500.)*amount*.005));
  a = mix(mist, a*min(1., amount*(1.29 + roll + fold*.55)), top);
  if (a < .001) return c;
  float sunward = textureLod(uNoise, q + mat2(.017, .01275, -.01275, .017)*uSun.xz, lod).r - .5;
  float light = clamp(.67 + (fold - sunward)*.76 + roll*.5, .24, 1.06);
  vec3 bank = uUp*(.89 + .22*roll) + uSunCol*(max(uSun.y, 0.)/PI)*light;
  vec3 diffuse = uUp*.85 + uSunCol*(max(uSun.y, 0.)*.45/PI);
  bank = mix(diffuse, mix(haze, bank, exp(-t*.000042)), top);
  return mix(c, bank, a);
}
vec3 applyFog(vec3 c, vec3 P){ vec3 v = P - uCam; float d = length(v); if (d < 150. && uFog.x < 8e-5 && (uFog.w < .001 || d < 75.)) return c; vec3 r = v/max(d, 1e-3); float k = uFog.y, h0 = uCam.y - uFog.z;
  float od = uFog.x*exp(-max(h0, -900.)*k)*(abs(r.y*k*d) < 1e-3 ? d : (1. - exp(-r.y*k*d))/(r.y*k)); if (uWx.z > .01){ vec2 m = mix(P.xz, uCam.xz, .35) - uWindO; od *= max(.3, 1. + uWx.z*exp(-d*.0011)*((textureLod(uNoise, m*.00061 + P.y*.0011, 0.).r - .5)*5.2 + (textureLod(uNoise, m*.0023 - P.y*.003, 0.).r - .5)*2.2)); } od = clamp(od, 0., 60.);
  vec3 T = exp(-od*mix(vec3(.88, 1., 1.14), vec3(.95), smoothstep(.0001, .0016, uFog.x)) - d*exp((uCam.y + P.y)*-6.25e-5)*vec3(22.e-6, 35.e-6, 64.e-6)); vec3 ins = fogLight(r)*mix(pow(1. - exp(-vec3(.715, 1.67, 4.08)*exp(uCam.y*-1.25e-4)), vec3(-.55)*smoothstep(.80, .40, uCloud)), vec3(1.), smoothstep(.0001, .0008, uFog.x)); // haze and fog, then the air itself, for the broad red and blue of a screen (620, 550, 460 nm), and twice as much of it as on the cleanest day: valleys hold damp, and it is this pale blue that sets one range off from the next. The low sky fogLight looks at is still thin in red: made as deep as it would be from here to the edge of the world, it is the colour of air in sunlight, near white and not blue. Under a closed deck of clouds the light is white already
  return valleyCloud(c*T + ins*(1. - T), r, d, ins); }
`;

// the shadow of the very clouds you see: look up along the sun to where the cloud layer is
export const COVER = /* glsl */`float coverFrom(){ return mix(.73, .30, uCloud) - .05*smoothstep(.0, .35, uCloud) + .05*smoothstep(.5, .7, uCloud) - .32*smoothstep(.72, .95, uCloud); }\nfloat coverAt(vec2 p){ return textureLod(uNoise, p*.37, 2.5).r*.5 + textureLod(uNoise, p*.83 + 3., 3.3).r*.4; }\n`; // cloud noise above this is cloud. Taken from smoothed noise: nothing smaller than a few hundred metres makes a cloud of its own
export const CLOUDSHADE = COVER + /* glsl */`float cloudShade(vec3 P){ if (uCloud < .02) return 1.; vec2 q = (P.xz + uSun.xz/max(uSun.y, .12)*(mix(2150., 1380., smoothstep(.62, .82, uCloud)) - P.y + uFog.z) - uCloudO.xy)*.000052 + uCloudO.z; float n = coverAt(q) + .05, th = coverFrom(); return 1. - mix(.88, .62, uCloud)*smoothstep(th + .03, th + .16, n); }`;
export const LIGHT = /* glsl */`
uniform highp sampler2DShadow uShadow; uniform mat4 uShM[4]; uniform int uShN; uniform vec4 uShTexel; uniform float uShRes, uJit;
uniform sampler2D uGI, uMidN; uniform float uGlint;
float tap(vec3 s){ return texture(uShadow, s); }
float ign(){ return fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uJit); }
// How much of lamp i gets to P: the lamp's own shadow map, in the half of the atlas that the wide cascades leave free at night. The lens of a work light is a hand wide, so an edge is a little soft
uniform mat4 uSpotM[MAX_BEAMS]; uniform float uSpotT;
float beamShade(int i, vec3 P, vec3 N, vec3 L){
  int k = int(uSpotD[i].w + .5) - 1; if (k < 0) return 1.;
  float t = distance(P, uSpotP[i].xyz)*uSpotT; vec4 q = uSpotM[k]*vec4(P + N*t*1.9 + L*(.015 + t*.8), 1.); if (q.w <= 0.) return 1.;
  vec3 s = q.xyz/q.w; if (any(greaterThan(abs(s.xy - .5), vec2(.485))) || s.z >= 1.) return 1.;
  vec2 uv = (s.xy + vec2(float(k & 3), float(k >> 2)))*.25 + vec2(0., .5); float a = ign()*6.2831853, v = 0.;
  for (int j = 0; j < 6; j++){ float r = sqrt((float(j) + .5)/6.)*uShRes*2.4, w = float(j)*2.3999632 + a; v += tap(vec3(uv + r*vec2(cos(w), sin(w)), s.z)); }
  return v/6.;
}
#ifdef SOFT
${PCSS}
#endif
float cascade(vec3 P, vec3 N, out float inside){ inside = 0.;
  #ifdef SOFT
  float j = ign(), nl = dot(N, uSun), of = 2.6 - 1.7*smoothstep(.03, .22, nl), v = 0., w = 1.; // from one map to the next they are blended: a scatter of dots between the two would show as a weave in low light. And where light only skims the snow the coarse maps are too coarse, so the light field answers there
  for (int c = 0; c < 4; c++){ if (c >= uShN || w < .01) break; vec3 s = (uShM[c]*vec4(P + N*uShTexel[c]*of, 1.)).xyz; vec2 q = abs(s.xy - .5); float m = max(q.x, q.y); if (m > .485 || s.z > 1. || s.z < 0.) continue;
    bool l = c == uShN - 1; float f = l ? w : w*(1. - smoothstep(.435, .485, m)), k = f*(l ? 1. - smoothstep(.40, .485, m) : 1.)*(c > 1 ? smoothstep(-.02, .09, nl) : 1.); w -= f; if (k > 0.){ v += k*soft(c, s, N, j); inside += k; } } return inside > 0. ? v/inside : 1.;
  #else
  for (int c = 0; c < 4; c++){ if (c >= uShN) break; float tx = uShTexel[c]; vec3 s = (uShM[c]*vec4(P + N*tx*1.6, 1.)).xyz; vec2 q = abs(s.xy - .5);
    if (max(q.x, q.y) < .485 && s.z < 1. && s.z > 0.){ inside = c == uShN - 1 ? 1. - smoothstep(.40, .485, max(q.x, q.y)) : 1.;
      vec2 o = vec2(float(c & 1), float(c >> 1))*.5; vec2 uv = o + s.xy*.5; float z = s.z - .00018*float(c + 1);
      float a = hash1(gl_FragCoord.xy + fract(uTime)*61.)*6.2831, r = 0.; vec2 e = vec2(cos(a), sin(a))*uShRes*1.55;
      #if SHADOW_TAPS > 4
      r += tap(vec3(uv + e*.3, z)) + tap(vec3(uv - e.yx*vec2(1., -1.)*.55, z)) + tap(vec3(uv - e*.8, z)) + tap(vec3(uv + e.yx*vec2(1., -1.), z)) + tap(vec3(uv + (e + e.yx*vec2(1., -1.))*.9, z)) + tap(vec3(uv - (e + e.yx*vec2(1., -1.))*.9, z)) + tap(vec3(uv + (e - e.yx*vec2(1., -1.))*.9, z)) + tap(vec3(uv - (e - e.yx*vec2(1., -1.))*.9, z)); r /= 8.;
      #else
      r += tap(vec3(uv + e*.5, z)) + tap(vec3(uv - e*.5, z)) + tap(vec3(uv + e.yx*vec2(.5, -.5), z)) + tap(vec3(uv - e.yx*vec2(.5, -.5), z)); r *= .25;
      #endif
      return r; } }
  return 1.;
  #endif
  }
bool inPlay(vec2 p){ p -= uAt; return abs(p.x) < 508. && abs(p.y) < 1020.; }
vec2 playUV(vec2 p){ p -= uAt; return vec2((p.x + 512.)/1024., (p.y + 1024.)/2048.); }
${CLOUDSHADE}
uniform vec3 uLow; vec3 gRed = vec3(1.); // a low sun is redder down in the valley and whiter on the high peaks
vec4 gF = vec4(1., 1., 1., 0.); float gSun = 1., gCl = 1.; // gF: the fourth part of the light field, here. gSun and gCl are set by sunVis: how much sun arrives before the marks in the snow shade each other, and how much of it the clouds let through
// the light field (gi.js), four pictures in one: what comes from each side in red, green and blue (average, then x y z), and the sun, the open sky and the height of the snow
vec4 fieldQ(vec2 u, vec2 k){ return textureLod(uGI, (u + k)*.5, 0.); }
vec3 fieldE(vec2 u, vec3 n){ vec4 k = vec4(1., 2.*n); vec3 a = vec3(fieldQ(u, vec2(0.)).x, fieldQ(u, vec2(1., 0.)).x, fieldQ(u, vec2(0., 1.)).x); return max(vec3(dot(fieldQ(u, vec2(0.)), k), dot(fieldQ(u, vec2(1., 0.)), k), dot(fieldQ(u, vec2(0., 1.)), k)), a*.06); }
float inW(vec2 p){ p -= uAt; return smoothstep(4., 48., min(512. - abs(p.x), 1024. - abs(p.y))); } // fades from the field to the coarser figures for the land outside it
vec4 giOut(vec3 P){ vec2 p = P.xz - uAt; float v = textureLod(uMidN, p/8192. + .5, 0.).a; if (max(abs(p.x), abs(p.y)) > 4000.) v = .9; return vec4(uUp*(v + (1. - v)*.62) + uSunCol*max(uSun.y, 0.)*(1. - v)*.12, v); }
float sunVis(vec3 P, vec3 N){ float ins, c = cascade(P, N, ins), far = 1.;
  float w = inW(P.xz); if (w > 0.){ gF = fieldQ(playUV(P.xz), vec2(1.)); far = mix(min(gF.r, gF.g), gF.g, ins); } if (w < 1.) far = mix(textureLod(uMidN, (P.xz - uAt)/8192. + .5, 0.).b, far, w);
  if (uSun.y < .3) gRed = exp(uLow*clamp(P.y - uFog.z, -2500., 2500.)); gCl = cloudShade(P);
  gCl *= 1. - .88*uFog.w*smoothstep(-45., 130., uValleyY - P.y);
  return gSun = mix(1., c, ins)*far*gCl; }
float turn(vec3 Nm){ return smoothstep(-.07, .05, dot(Nm, uSun)); } // land that turns away from the sun is in its own shade, whatever the small marks on it do
vec4 giAt(vec3 P){ if (inPlay(P.xz)){ vec2 u = playUV(P.xz); return vec4(fieldE(u, vec3(0., 1., 0.)), fieldQ(u, vec2(1.)).b); } return giOut(P); }
// everything but the sun itself, on snow that lies along Nm and whose grain points to N
// (under cloud real snow shows almost no shape, but a rider has to read the slope: there every tilt and hollow counts for more than it does in nature)
vec3 snowAmb(vec3 P, vec3 Nm, vec3 N){ vec3 a, c; float w = inW(P.xz), dull = smoothstep(.5, .8, uCloud); if (w > 0.){ vec2 u = playUV(P.xz); vec4 r = fieldQ(u, vec2(0.)), g = fieldQ(u, vec2(1., 0.)), b = fieldQ(u, vec2(0., 1.)), k = vec4(1., 2.*Nm), m = vec4(1., 2.*N); vec3 lo = vec3(r.x, g.x, b.x)*.1; a = max(vec3(dot(r, k), dot(g, k), dot(b, k)), lo); c = max(vec3(dot(r, m), dot(g, m), dot(b, m)), lo); if (dull > 0.){ vec3 f = vec3(r.x + 2.*r.z, g.x + 2.*g.z, b.x + 2.*b.z); vec3 k0 = a/max(f, lo); vec2 s = normalize(uSun.xz + 1e-4); f = clamp(k0, .80, 1.15)*mix(1., clamp(gF.b*1.08, .5, 1.05), .3)*clamp(1. + .28*dot(Nm.xz, s), .86, 1.14)/k0; f = mix(vec3(1.), f, dull); a *= f; c *= f*(1. + .75*dull*dot(N.xz - Nm.xz, s)); } if (dull < 1.) c *= clamp(1. + 1.6*(1. - dull)*dot(N.xz - Nm.xz, normalize(uSun.xz + 1e-4)), .6, 1.4); /* a blue sky is brightest round the sun, also where a ridge hides it: that shows the shape of snow in the shade */ } // a sheet of cloud glows more on the side where the sun is
  if (w < 1.){ vec3 o = giOut(P).rgb; a = w > 0. ? mix(o, a, w) : o; o *= clamp(shAmb(N)/max(shAmb(Nm), vec3(1e-4)), vec3(.4), vec3(1.6)); c = w > 0. ? mix(o, c, w) : o; } vec3 q = clamp(c/a, vec3(.4), vec3(1.7)); vec3 F = max(mix(q*sqrt(q), q*q, dull)*clamp(1. + (N.y - Nm.y)*mix(.95, 1.1, dull), .5, mix(1.12, 1., dull)), .62*dull); float l = log2(max(F.g, .02)); return a*F*exp2(l/(1. + abs(l)/mix(.80, 1.6, dull)) - l); } // small tilts count in full, steep ones less and less: light goes round inside snow, so the back of a lump in the shade is never black
// light from all round on something that stands on the snow: the field near the ground, and higher up the open sky above and the lit snow below
vec3 ambient(vec3 P, vec3 N, float sv){ float up = .5 + .5*N.y; vec3 sk = shAmb(N), sun = uSunCol*max(uSun.y, 0.)/PI*gCl;
  if (!inPlay(P.xz)){ vec4 g = giOut(P); return sk*mix(.35, 1., g.a)*up + .84*(sun*.8 + g.rgb)*(1. - up)*.8; }
  #ifndef GLINTS
  // on Low, things further off do without the colour of the light field: a forest is a great many pixels
  float nr = smoothstep(45., 30., distance(P, uCam)); vec3 plain = sk*mix(.35, 1., gF.b)*up + .84*(sun*gF.r*gF.g*.9 + uUp*mix(.45, .8, gF.b))*(1. - up); if (nr <= 0.) return plain;
  #endif
  vec2 u = playUV(P.xz); vec4 r = fieldQ(u, vec2(0.)), g = fieldQ(u, vec2(1., 0.)), b = fieldQ(u, vec2(0., 1.)), s = gF, k = vec4(1., 2.*N); vec3 e = max(vec3(dot(r, k), dot(g, k), dot(b, k)), vec3(r.x, g.x, b.x)*.06);
  e = mix(e, sk*up + .84*(sun*s.r*s.g + vec3(r.x + 2.*r.z, g.x + 2.*g.z, b.x + 2.*b.z))*(1. - up), smoothstep(2.5, 24., P.y - uFog.z - s.a))*mix(.88, 1., sv);
  #ifndef GLINTS
  e = mix(plain, e, nr);
  #endif
  if (uSpotN > .5) {
    // Real street-snowboarding night: drop flat sky ambient into deep dark shadow so portable floodlights & warm poles drive the contrast.
    e *= vec3(.20, .24, .34);
  } else if (uStreet.x > 0.) { // light from the two rows of lamps falling across the rider and props
    float zone = mod(P.z + 12., 24.) - 12.;
    e += vec3(.065,.095,.16)*uStreet.y*(.55+.45*up);
    float intensity = mix(17., 7., uStreet.y);
    for (int i=0; i<2; i++) {
      float side = i == 0 ? -1. : 1.;
      vec3 toLamp = vec3(side*(uStreet.x - 3.) - P.x, 6. - (P.y - uFog.z - s.a), -zone);
      vec3 lamp = vec3(1.,.62,.32);
      e += lamp*(.18 + .82*sat(dot(N,normalize(toLamp))))*intensity/(24. + dot(toLamp,toLamp));
    }
  }
  if (uStreet.z > .5) e += ringLight(P)*(.9+.45*up);
  return e; }
float D_ggx(float nh, float a){ float a2 = a*a, d = nh*nh*(a2 - 1.) + 1.; return a2/(PI*d*d); }
// A curved surface can reflect a whole patch of sky into one pixel. Widen
// the solar highlight by the normal variance over that pixel so fine steel,
// lacquer and lenses do not blink as the camera moves.
float glossWidth(vec3 normalDir, float width){
  vec3 dx = dFdx(normalDir), dy = dFdy(normalDir);
  return sqrt(width*width + min(.032, .12*(dot(dx,dx) + dot(dy,dy))));
}
vec3 lit(vec3 P, vec3 N, vec3 V, vec3 alb, float rough, vec3 f0, float ao, float sv, vec3 amb, float wrap){
  vec3 H = normalize(V + uSun); float nl = dot(N, uSun), nv = max(dot(N, V), .02), nh = sat(dot(N, H)), vh = sat(dot(V, H)), a = rough*rough;
  a = min(1., glossWidth(N, a));
  float dl = sat((nl + wrap)/(1. + wrap)); float k = a*.5 + .02; float l1 = sat(nl);
  vec3 F = f0 + (max(vec3(1. - rough), f0) - f0)*pow(1. - vh, 5.); vec3 sp = F*D_ggx(nh, max(a, .02))*.25/max((l1*(1. - k) + k)*(nv*(1. - k) + k), .02);
  vec3 c = uSunCol*gRed*sv*(alb/PI*dl + sp*l1);
  if (uSpotN > .5) {
    for (int i = 0; i < MAX_SPOTS; i++) {
      if (float(i) >= uSpotN) break;
      vec3 L, E = spotAt(i, P, L); if (E.g < 1e-3) continue; float flood = uSpotC[i].w;
      float nl2 = dot(N, L), dl2 = sat((nl2 + wrap) / (1. + wrap)), l2 = sat(nl2), sh = dl2 > 0. ? beamShade(i, P, N, L) : 0.;
      vec3 H2 = normalize(V + L); float nh2 = sat(dot(N, H2)), vh2 = sat(dot(V, H2));
      vec3 F2 = f0 + (max(vec3(1. - rough), f0) - f0) * pow(1. - vh2, 5.);
      vec3 sp2 = F2 * D_ggx(nh2, max(a, .025)) * .25 / max((l2 * (1. - k) + k) * (nv * (1. - k) + k), .02);
      // Lit snow all round sends light back: it reaches the underside and
      // the back of the rider, and what stands in somebody's shadow.
      float bounce = .16 * (1. - .75 * sat(N.y)) * mix(.4, 1., flood);
      c += E * (alb / PI * (dl2 * sh + bounce) + sp2 * l2 * sh * mix(.65, 1.35, flood));
    }
  }
  vec3 R = reflect(-V, N); vec3 Fe = f0 + (max(vec3(1. - rough), f0) - f0)*pow(1. - nv, 5.);
  vec3 env = skyLod(R.y < 0. ? vec3(R.x, -R.y*.2, R.z) : R, 1. + rough*6.); if (R.y < 0.) env = mix(env, amb*1.1, sat(-R.y*3.));
  if (uSpotN > .5) env *= .22;
  return c + ao*(alb*amb + env*Fe*sat(.35 + ao*.65)*mix(.5, 1., sat(amb.g*2.))); }
`;

// snow: light goes a few centimetres into it and comes out white, so the shade of a crumb or a groove is filled in by the lit snow round it and only a big shadow turns blue. Then faint grain specular and view-dependent crystal glints
export const SNOW = /* glsl */`
vec3 snowLit(vec3 P, vec3 N, vec3 Nm, vec3 V, float d, float sv, vec3 amb, float ao, float sparkle, vec3 tint){
  vec3 alb = vec3(.915, .93, .95)*tint; float nl = dot(N, uSun), sss = sat((nl + .14)/1.14), nm = sat((dot(Nm, uSun) + .06)/1.06), deep = .36*smoothstep(150., 50., d);
  vec3 H = normalize(V + uSun); float nh = sat(dot(N, H)), fr = .02 + .98*pow(1. - sat(dot(V, H)), 5.);
  vec3 c = uSunCol*gRed*(alb/PI*(sv*sss*(1. - deep) + min(gSun, sv + deep*3.)*nm*deep*mix(1., ao, .6)) + sv*fr*D_ggx(nh, .34)*.22*sat(nl*4.));
  // forward scatter when looking into the sun across the snow
  c += uSunCol*sv*vec3(1., .97, .92)*pow(sat(dot(-V, uSun)), 6.)*.035*sat(1.2 - abs(nl));
  #ifdef GLINTS
  if (d < 45. && sv > .1){ float gl = 0.; float lv = log2(max(d*.55, 1.)), fl = floor(lv); for (int i = 0; i < 2; i++){ float s = 210./exp2(fl + float(i)); vec3 q = P*s, id = floor(q); vec3 h = hash3(id), f = fract(q) - .5 - (h - .5)*.5; vec3 mn = normalize(N + (hash3(id + 71.) - .5)*1.7); float g = pow(sat(dot(mn, H)), 380.); gl += g*smoothstep(.36, .05, length(f))*step(.3, h.x)*(i == 0 ? 1. - fract(lv) : fract(lv)); }
    c += uSunCol*sv*gl*11.*sparkle*uGlint*smoothstep(45., 22., d)*sat(nl*3.); }
  #endif
  if (uSpotN > .5) {
    for (int i = 0; i < MAX_SPOTS; i++) {
      if (float(i) >= uSpotN) break;
      vec3 L, E = spotAt(i, P, L); if (E.g < 1e-3) continue; E *= beamShade(i, P, Nm, L);
      float nl2 = dot(N, L); vec3 H2 = normalize(V + L); float nh2 = sat(dot(N, H2)), fr2 = .02 + .98 * pow(1. - sat(dot(V, H2)), 5.);
      c += E * (alb / PI * sat((nl2 + .14) / 1.14) + fr2 * D_ggx(nh2, .30) * .28 * sat(nl2 * 4.)) * ao;
    }
  }
  c += amb*alb*ao; vec3 R = reflect(-V, N); c += skyLod(vec3(R.x, abs(R.y), R.z), 6.)*.05*pow(1. - sat(dot(N, V)), 4.)*ao*(uSpotN > .5 ? .25 : 1.); return c; }
`;

// bare rock: typed per place (uRockA/B: the stone, uRockP: beds, 1/metres from bed to bed, joints, cleavage, uRockS: streaks, roughness, lean of the beds, uRockW: wind, tree line, rime). It is broken into blocks (blocks.js), snow lies on their ledges, water runs and freezes in gullies, rime grows on edges that meet the wind
export const ROCKS = /* glsl */`
${MATTER}
#ifndef RK_FINE
#define RK_FINE 0. /* relief of the finest scan as well: only on the blocks you can stand before (crags.js). Each layer with relief takes the driver two seconds more in every shader that has rock */
#endif
#ifndef RK_DEEP
#define RK_DEEP 1. /* relief of the blocks. 0. where a shader has rock but shows little of it */
#endif
uniform vec3 uRockTint, uRockA, uRockB, uRockM; uniform vec4 uRockP, uRockS, uRockW; // uRockM: which scans this stone is made of (stone.js): a hand's breadth of it, a few metres, a wall
${BLOCKS}${DRAWN}
vec3 rkX, rkY; // how the spot moves from pixel to pixel. Given by hand, so that a side which does not count is not read at all
vec3 rkC; float rkR, rkA, rkL; // what the scans say of the spot: colour round 1, roughness, how much of the sky it sees, and whether a bump keeps the sun from it
// A scan laid on from one of three sides. s: repeats to a metre, soft: how much coarser it may be read where a finer one lies over it, deep: how deep its relief is walked through
void rkSide(int i, int a, vec3 P, float s, float soft, float w, float deep, vec3 V, vec3 F, inout vec3 g, inout vec3 c, inout vec2 ra){
  vec3 T = a == 0 ? vec3(0., 0., 1.) : vec3(1., 0., 0.), B = a == 1 ? vec3(0., 0., 1.) : vec3(0., -1., 0.); vec2 u = vec2(dot(P, T), dot(P, B))*s, dx = vec2(dot(rkX, T), dot(rkX, B))*s*soft, dy = vec2(dot(rkY, T), dot(rkY, B))*s*soft; mtLong(u, dx, dy); int l = mtSize(i, dx, dy); Matter m;
  #if MT_POM > 0 && !defined(MT_NEED)
  if (deep > .02){ u = mtHex(u, 1.7); float h; u = mtDeep(i, u, vec3(dot(V, T), dot(V, B), max(dot(V, F), .08)), deep, l, h); rkL *= mtShade(i, u, vec3(dot(uSun, T), dot(uSun, B), dot(uSun, F)), deep, l, h); m = mtRead(i, u, dx, dy, l); } else
  #endif
  m = mtFree(i, u, 1.7, dx, dy, l); g += w*(T*m.n.x - B*m.n.y); c += w*m.c; ra += w*vec2(m.r, m.ao); }
// Where frames are averaged one side is enough, picked by how much it counts
void rkLay(float id, vec3 P, vec3 w, float s, float soft, float k, float deep, vec3 V, vec3 F, inout vec3 g, inout float l){ if (k < .01) return; int i = int(id + .5); s *= uMt[i].x; vec3 q = vec3(0.), c = vec3(0.); vec2 ra = vec2(0.);
  #ifdef MT_CHANCE
  float r = mtRand(); rkSide(i, r < w.x ? 0 : r < w.x + w.y ? 1 : 2, P, s, soft, 1., deep, V, F, q, c, ra);
  #else
  for (int a = 0; a < 3; a++) if (w[a] > 0.) rkSide(i, a, P, s, soft, w[a], 0., V, F, q, c, ra);
  #endif
  g += q*k; c = min(c, vec3(2.)); float y = dot(c, vec3(.30, .59, .11)); c = mix(vec3(1.), mix(vec3(y), c, .7)*pow(max(y, .04), -.28), k); /* some of the shade in the cracks is in the colour of a scan already, and it comes once more with what they see of the sky */ /* the place has its own colours: the scan may shade them, not repaint them */ rkC *= c; l *= dot(c, vec3(.30, .59, .11)); rkR = mix(rkR, ra.x, k*.5); rkA *= mix(1., ra.y, k); }
// Angular domain warp rotation for visual fractures (NOT bkBare): turns horizontal brick courses on massive crystalline rock into jagged slabs & dihedrals while preserving sedimentary beds
mat3 bkRot(float mass){ float a = .54*mass, b = -.34*mass, ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b);
  return mat3(ca, sa*cb, sa*sb, -sa, ca*cb, ca*sb, 0., -sb, cb); }
vec3 rkO = vec3(0.); // what rockLit found last, without the snow that lies on it
vec4 rkB = vec4(0.); vec3 rkF = vec3(0.); float rkK = 1.; // set by the real blocks near the camera (crags.js): the spot on the smooth wall this one was raised from, and 1; the way the small triangle itself faces; how little it was pulled out of shape. On the side of a block the spot on the wall hardly moves while the rock goes on for metres: there nothing may be drawn by that spot
vec3 rockLit(vec3 P, vec3 Nm, vec3 V, float d, float sv, vec3 amb, float cover, float gully){
  float jK = clamp(1.55/max(uRockP.z, .60), .70, 1.65);
  rkX = dFdx(P); rkY = dFdy(P); vec3 wn = cross(rkX, rkY); float wl = length(wn); wn = wl > 1e-12 ? normalize(Nm + 2.2*wn*(dot(wn, Nm) < 0. ? -1. : 1.)/wl) : Nm; // the side a scan is laid on from goes by how the triangle really lies. By the smooth normal alone it was drawn out where the two differ
  vec3 w = pow(abs(wn), vec3(9.)); w = max(w/(w.x + w.y + w.z) - .06, 0.); w /= w.x + w.y + w.z; vec3 g = vec3(0.); float l = 1.;
  rkC = vec3(1.); rkR = .75; rkA = rkL = 1.; { float deep = smoothstep(1., .35, d*uMtK.z); // five sizes of stone, each a scan of stone that size: what you could hold, a block, a wall, a face, a mountainside
    rkLay(uRockM.x, P, w, 1., 1., .85*smoothstep(95., 22., d), RK_FINE*deep, V, wn, g, l); rkLay(uRockM.y, P, w, 1., mix(1.6, 1., smoothstep(20., 90., d)), .9*smoothstep(320., 90., d), RK_DEEP*deep, V, wn, g, l); rkLay(uRockM.z, P, w, 1., mix(2.4, 1., smoothstep(60., 400., d)), .85*smoothstep(1900., 420., d)*smoothstep(3., 26., d), 0., V, wn, g, l); rkLay(uRockM.z, P.yzx, w.yzx, .23, mix(2.4, 1., smoothstep(300., 1500., d)), .75*smoothstep(7500., 1500., d)*smoothstep(90., 320., d), 0., V, wn, g, l); rkLay(uRockM.z, P, w, .062, 1.6, .7*smoothstep(900., 2600., d), 0., V, wn, g, l); } // never more than three of them at once, mostly two
  #ifdef MT_NEED
  return vec3(0.);
  #else
  // Sample multi-channel noise in unstretched world P so steep extruded crag sides never smear; blend B smoothly for bkAt alignment
  float bBlend = rkB.w > .5 ? smoothstep(.18, .65, rkK) : 0.;
  vec3 B = rkB.w > .5 ? mix(P, rkB.xyz, bBlend) : P;
  vec4 N1 = texture2D(uNoise, P.xz*.031 + P.y*.017), N2 = texture2D(uNoise, P.xz*.0071 + P.y*.009 + .41), N3 = texture2D(uNoise, P.xz*.083 - P.y*.047 + .19);
  float n = N1.r, n2 = N2.r, n3 = N3.r, st = smoothstep(.94, .58, Nm.y), ex = length(dFdx(P)), ey = length(dFdy(P)), px = .4*(max(ex, ey) + sqrt(ex*ey));
  float nb1 = rkB.w > .5 ? mix(n, texture2D(uNoise, rkB.xz*.031 + rkB.y*.017).r, bBlend) : n;
  float nb3 = rkB.w > .5 ? mix(n3, texture2D(uNoise, rkB.xz*.083 - rkB.y*.047 + .19).r, bBlend) : n3;
  Crag c = Crag(0., 1., 0., 0., 0., vec3(0.)); vec3 q = bkAt(B, nb1, nb3), S = bkSize();
  // Massive crystalline rocks (low beds, non-columnar): oblique rotation + ridged angular domain warp breaks horizontal brick courses
  float mass = sat(1. - uRockP.x*1.05)*step(0., uRockP.y);
  mat3 Rq = bkRot(mass);
  vec3 wAng = (abs(N2.rgb - .5) - .25)*2.2 + (N1.gbr - .5)*1.4 + (N3.brg - .5)*.55;
  vec3 qw = Rq*q + wAng*S*vec3(.34, .48, .34)*mass;
  vec3 qw2 = qw + vec3(qw.y*.32, -qw.z*.26, qw.x*.22)*mass + (N1.rgb - .5)*S*BK2*.45*mass;
  bkDraw(qw, S, px, rkB.w, c); vec3 gs = c.g; float ls = c.led, nigh = smoothstep(46., 12., d); bkDraw(qw2, S*BK2, px, rkB.w, c); gs = mix(gs, c.g, nigh)*Rq*rkK; c.led = mix(ls, c.led, nigh); // gs: how the ground lies that snow could rest on. The ledges of the small blocks hold any to speak of only when you stand before them
  c.g = (c.g*Rq)*rkK*1.45; c.cav = mix(1., c.cav, rkK); c.led *= rkK; c.edge *= rkK;
  // From further off the single blocks melt into one grey. What the eye still reads there are the buttresses, slabs and chimneys they add up to: the same pattern, four times as large
  #ifdef GLINTS
  float afar = .35 + .65*smoothstep(50., 260., d); { Crag e = Crag(0., 1., 0., 0., 0., vec3(0.)); bkDraw(qw + (N2.gbr - .5)*S*1.9, S*vec3(3.3, 4.1, 3.7), px, 0., e); e.g = e.g*Rq*afar; c.g += e.g*2.; gs += e.g; c.cav *= mix(1., e.cav, .85*afar); c.tone += e.tone*.8*afar; c.edge = max(c.edge, e.edge*afar); c.led = max(c.led, e.led*afar); }
  #endif
  vec2 bed = bkHash(vec3(floor(q.y/S.y), floor(q.y/S.y/BK2.y), 3.)).xy - .5;
  #ifdef GLINTS
  if (d < 28.){ Crag e = Crag(0., 1., 0., 0., 0., vec3(0.)); float k = smoothstep(28., 10., d); vec3 qp = Rq*bkAt(P, n, n3) + wAng*S*BK2*.32*mass; bkDraw(qp, S*BK2*.24, px, 0., e); c.g += (e.g*Rq)*.75*k; c.cav *= mix(1., e.cav, .58*k); c.tone += e.tone*.5*k; }
  #endif
  vec2 ja = bkA(), jb = ja*.56 + vec2(-ja.y, ja.x)*.83;
  // Secondary steep diagonal alpine fissures & chiseled cleavage micro-facets (2 m to 420 m)
  vec4 fn1 = texture2D(uNoise, vec2(dot(P.xz, ja)*.135 + P.y*.062, P.y*.044 - dot(P.xz, jb)*.052));
  vec4 fn2 = texture2D(uNoise, vec2(dot(P.xz, jb)*.25 - P.y*.125, P.y*.092 + dot(P.xz, ja)*.078));
  float fFade = st*smoothstep(420., 36., d), fMid = smoothstep(220., 20., d);
  float r1 = fn1.r*2. - 1. + (fn2.g - .5)*.38, r2 = fn2.r*2. - 1. + (fn1.b - .5)*.32;
  float fis1 = 1. - smoothstep(0., .062 + px*.035, abs(r1)), fis2 = 1. - smoothstep(0., .080 + px*.065, abs(r2));
  float fis = sat(fis1*.85 + fis2*.55*fMid)*fFade;
  float cleaveK = (.20 + .34*uRockP.w)*fFade;
  vec3 cleaveG = (vec3(ja.x, .38, ja.y)*(smoothstep(-.14, .14, r1)*2. - 1.) + vec3(jb.x, -.42, jb.y)*(smoothstep(-.16, .16, r2)*2. - 1.)*.65*fMid)*cleaveK;
  vec3 bg = (vec3(ja.x, .18, ja.y)*c.g.x + vec3(uRockS.z, 1., uRockS.w)*c.g.y + vec3(jb.x, -.12, jb.y)*c.g.z)*mix(.35, 1., st) + cleaveG;
  float cav = sat(.68 + l*.24)*c.cav*(1. - fis*.58)*(1. - .30*gully);
  // where snow could gather: a noise without its fine octaves, so that patches are metres wide and their outline runs smoothly
  float lay = textureLod(uNoise, P.xz*.031 + P.y*.017, max(4.4, log2(px*33.))).r, led = c.led*st*smoothstep(.40, .50, lay + (n3 - .5)*.10 + c.tone*.12)*(1. - mass*.25);
  float bTone = clamp(.5 + c.tone*.44 + (bed.x*.58 + bed.y*.38)*uRockP.x + bed.y*.22*uRockP.w + (fn1.a - .5)*.22*mass, 0., 1.);
  // Meltwater drainage streaks (gully-focused & meandering to avoid vertical barcodes), verglas ice, and windward rime
  float streak = 0., gIce = 0., rime = 0.;
  #ifdef GLINTS
  float nr = smoothstep(520., 60., d)*st;
  if (nr > .01){
    float hDrift = (n2 - .5)*.65 + (n - .5)*.22;
    float lv = log2(px*1024. + 1e-3), s1 = textureLod(uNoise, vec2(dot(P.xz, ja)*.055 + dot(P.xz, jb)*.048 + hDrift, P.y*.019), lv - 3.8).r;
    float s2 = textureLod(uNoise, vec2(dot(P.xz, jb)*.14 - dot(P.xz, ja)*.11 + s1*.38, P.y*.038), lv - 2.5).r;
    float shade = mix(1.15, .45, sat(dot(Nm, uSun)));
    float drain = sat(gully*.95 + smoothstep(.52, .80, s1*.54 + s2*.46)*.85);
    streak = smoothstep(.32, .78, drain)*uRockS.x*nr*shade*smoothstep(.90, .52, Nm.y);
    gIce = sat(gully*smoothstep(.82, .45, Nm.y)*smoothstep(.60, .74, s1*.55 + s2*.45)*shade);
    float rn = textureLod(uNoise, vec2(dot(P.xz, uRockW.xy)*.26, P.y*.11 + dot(P.xz, vec2(-uRockW.y, uRockW.x))*.09), lv - 1.9).r; // feathers of ice on edges that meet the wind
    rime = smoothstep(.16, .70, dot(Nm.xz, -uRockW.xy))*smoothstep(.86, .40, Nm.y)*uRockW.w*(1. - .70*sat(dot(Nm, uSun)*2.)*sv)*smoothstep(.62, .96, rn*.62 + c.edge*.58)*smoothstep(160., 24., d);
  }
  #endif
  vec3 Ns = normalize(Nm + g*.32 - bg), N = normalize(Nm + g*.90 - bg);
  // Geological mineral & weathering color variation: cool weathered stone vs warm iron-oxide ochre/rust streaks along fractures & bands
  float mineral = smoothstep(.28, .74, n2*.48 + n*.32 + bTone*.20);
  float rust = smoothstep(.50, .74, N1.b*.50 + fn1.g*.50)*smoothstep(.15, .75, (1. - c.cav*.55) + fis*.45)*(1. - gIce), sunny = sat(dot(Nm, uSun)*1.5);
  vec3 alb = mix(uRockB, uRockA, sat(mix(1., l, .3)*.40 + (bTone - .5)*1.05 + (n2 - .5)*.40 - .03))*rkC*mix(vec3(.86, .93, 1.05), vec3(1.10, 1.0, .88), mineral)*uRockTint;
  alb = mix(alb, alb*vec3(1.50, .93, .58), rust*mix(.46, .26, uRockP.w)*(.40 + .60*sunny)); // iron comes out red-brown where the sun bakes it, and hardly where it is always damp
  alb *= mix(.58, 1.06, smoothstep(.16, .66, cav));
  alb *= 1. + .55*c.edge*smoothstep(520., 60., d); // corners are knocked and scoured: fresh stone, paler than the crust beside it
  float warm = smoothstep(uRockW.z + 280., uRockW.z - 120., P.y)*sat(dot(Nm, uSun))*smoothstep(.58, .78, n3*.6 + n*.4)*(1. - streak); // a little lichen on dry sunny rock, not high up
  alb = mix(alb, alb*vec3(1.08, 1.06, .78), warm*.28);
  // Grazing crystalline mica / frost micro-roughness on dry stone, distinct wet stone vs glossy verglas ice
  float rough = clamp(uRockS.y + (rkR - .75)*.7 - uRockP.w*.10*sat(l - .55) - (fn2.a - .5)*.08, .34, .95); vec3 f0 = vec3(.036 + .009*uRockP.w);
  if (streak > .01 || gIce > .01){
    alb *= mix(1., .48, streak); alb = mix(alb, vec3(.22, .29, .33), gIce*.55);
    rough = mix(rough, .28, streak*.85); rough = mix(rough, .085, gIce);
    f0 = mix(f0, vec3(.048, .058, .070), streak*.65); f0 = mix(f0, vec3(.062, .080, .102), gIce);
  }
  // Snow holds on ledges, small shelves and rough pockets. Its edge is an edge: a hand's depth of snow that ends, not a stain
  float snW = mix(.026, .070, smoothstep(14., 240., d));
  // It lies where a face or the top of a block leans back, in patches metres wide. Asking the grain of the stone instead gives a confetti of white specks that breaks up every shape. Where rock lies bare on gentle ground the wind keeps it so, and only the flatter spots are dusted
  vec3 bl = vec3(ja.x, .18, ja.y)*gs.x + vec3(uRockS.z, 1., uRockS.w)*gs.y + vec3(jb.x, -.12, jb.y)*gs.z;
  float lies = normalize(Nm + g*.12*nigh - bl*mix(.35, 1., st)).y, snRaw = lies - (cover > -.15 ? .74 : .77) - (cover < 0. ? 0. : max(0., Nm.y - .70)) + (lay - .5)*.55 + (n2 - .5)*.20 + (n3 - .5)*.06 + c.tone*.08 + clamp(.84 - l, -.5, .4)*.12*smoothstep(60., 12., d) + cover - streak*.16 - gIce*.24;
  float sn = smoothstep(0., snW, snRaw)*smoothstep(.20, .48, c.cav + Ns.y - .46);
  sn = max(max(sn, smoothstep(.18, .54, led)*step(-1., cover)), smoothstep(.15, .65, rime)*.72);
  // right beside it the stone is wet from the melt and lies in the shade of that edge: a thin dark line, without which snow looks painted on
  float damp = max(smoothstep(-.17, .0, snRaw), smoothstep(.04, .26, cover))*(1. - sn)*st; alb *= 1. - .36*damp; rough = mix(rough, .40, .6*damp);
  float rimAO = (1. - .20*smoothstep(0., .32, sn)*smoothstep(1., .38, sn))*(1. - .30*damp);
  cav *= mix(1., rkA, .6); float ms = mix(1., mtMicro(rkA, dot(N, uSun)), .8*smoothstep(160., 30., d))*rkL; // the sun does not get into a crack it stands low over
  vec3 o = lit(P, N, V, alb, rough, f0, cav*rimAO, sv*mix(.26, 1., cav)*ms, amb, .015);
  float mica = pow(1. - max(dot(N, V), .02), 4.)*(.04 + .05*uRockP.w)*(1. - gIce)*smoothstep(180., 18., d);
  o += (amb*.75 + uSunCol*gRed*sv*sat(dot(N, uSun))*.06)*mica*cav;
  rkO = o;
  vec3 X = dFdx(P), Y = dFdy(P); vec2 dS = vec2(dFdx(snRaw), dFdy(snRaw));
  if (sn > .003){ vec3 Nn = mix(N, normalize(Ns + vec3(0., .58*led, 0.)), .78), a1 = cross(Y, Nm), a2 = cross(Nm, X); float det = dot(X, a1); vec3 gr = (dS.x*a1 + dS.y*a2)*sign(det)/max(abs(det), 1e-9); // the patch rounds off toward its edge, so the side to the sun lights up and the other falls into shade
    gr *= .30/max(length(gr), .45); Nn = normalize(Nn - gr*1.7*smoothstep(.34, .02, snRaw)*smoothstep(260., 60., d));
    o = mix(o, snowLit(P, Nn, Nm, V, d, sv, amb, mix(1., .88, rime)*mix(1., c.cav, .38)*rimAO, .68, mix(vec3(1.), vec3(.95, .98, 1.01), rime*.55)), sn); } return o;
  #endif
}
vec3 rockLit(vec3 P, vec3 Nm, vec3 V, float d, float sv, vec3 amb, float cover){ return rockLit(P, Nm, V, d, sv, amb, cover, 0.); }
`;

export const FRAG_HEAD = 'precision highp float; precision highp int;\n';
// frames that are added up may each be sharper than one frame could be: textures are read a little finer
const FINE = '#ifdef MIP\nvec4 fine(sampler2D s, vec2 u){ return texture(s, u, MIP); }\nvec4 fine(sampler2D s, vec2 u, float b){ return texture(s, u, b + (MIP)); }\n#undef texture2D\n#define texture2D fine\n#endif\n';
export const lightUniforms = () => use('uStreet', 'uSpotP', 'uSpotC', 'uSpotD', 'uSpotM', 'uSpotT', 'uSpotN', 'uSun', 'uSunCol', 'uCam', 'uFogTint', 'uSH', 'uFog', 'uValleyY', 'uTime', 'uCloud', 'uCloudO', 'uWindO', 'uWx', 'uSky', 'uNoise', 'uShadow', 'uShM', 'uShN', 'uShTexel', 'uShRes', 'uBlk', 'uShK', 'uShG', 'uJit', 'uLow', 'uUp', 'uGI', 'uMidN', 'uGlint');

let DEF = { SHADOW_TAPS: 8, SNOW_MARCH: 0, SAMPLES: 4 }; const all = new Set();
export function setDefines(d) { DEF = d; for (const m of all) { m.defines = { ...m.userData.own, ...DEF }; if (m.userData.veil) veil(m); m.needsUpdate = true; } }
// Trees leave a mark where they cover only a part of a pixel: 1 + a(1 - a) in the alpha of the picture, 1 where they cover all of it. temporal.js calms the noise there. Written as it is, that alpha would look like the .75 of water
const veil = m => { m.blending = DEF.SAMPLES > 0 ? THREE.CustomBlending : THREE.NormalBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor; m.blendSrcAlpha = THREE.OneMinusSrcAlphaFactor; m.blendDstAlpha = THREE.OneFactor; };
// leaves cover part of a pixel: with frames added up, that part is drawn as a part of the frames, so a tree's outline is as soft as it really is and does not change with the resolution
const SPIN = { value: new THREE.Vector2() }; export const spin = (f, k = 1) => { SPIN.value.set(f * 5.588238, Math.log2(k)); }; const THIN = `uniform vec2 uSpin; // the frame's own noise, and how much smaller than the picture it is drawn
  // how much of a pixel leaves cover: a: from the picture, f: its texels per pixel. A shrunken picture of twigs loses more than a real tree does, so it is filled up with distance, by k per halving
  float thick(float a, float f, float k, float at){ float l = log2(max(f, 1e-3)) + uSpin.y; return clamp((a*(1. + k*max(0., l)) - at)*max(2.2, 1./max(f, 1e-3)) + .5, 0., 1.); }
  float cover(float a){
  #ifdef MIP
    float n = fract(52.9829189*fract(dot(gl_FragCoord.xy + uSpin.x, vec2(.06711056, .00583715))));
    #if SAMPLES > 0
    return a > .995 ? 1. : a + (n - .5)/float(SAMPLES);
    #else
    return step(n*.995, a - .001);
    #endif
  #elif SAMPLES == 0
    return step(.3, a);
  #else
    return a;
  #endif
  }\n`;
export function material({ vert, frag, uniforms = {}, defines = {}, light = true, tree = false, ...o }) {
  const scan = /\buMx\b/.test(frag), plain = frag; if (scan) uniforms = { ...uniforms, ...use('uMx', 'uMtK', 'uMt', 'uMtD', 'uMtS') };
  if (o.alphaToCoverage) { if (!/\bcover\(/.test(frag)) frag = frag.replace(/void main\(\)\s*\{/, 'void inner(){') + '\nvoid main(){ inner(); gl_FragColor.a = min(cover(gl_FragColor.a), 1.); if (gl_FragColor.a < .1) discard; }'; frag = THIN + frag; uniforms = { ...uniforms, uSpin: SPIN }; }
  const head = FRAG_HEAD + (light ? FINE + COMMON + LIGHT + SNOW : ''), u = { uAt: G.uAt, ...(light ? lightUniforms() : {}), ...uniforms }, m = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: head + frag, uniforms: u, defines: { ...defines, ...DEF }, ...o });
  m.userData.own = defines; if (tree) { m.userData.veil = true; veil(m); } all.add(m); m.addEventListener('dispose', () => all.delete(m)); if (scan) m.userData.need = asking(m, vert, head, plain, u, defines, o.side, tree); return m;
}
// The same surface built a second time, to say which page of which scan it looks at (matter.js). Its light is never worked out, and what stands behind something in the finished picture says nothing
function asking(of, vert, head, frag, uniforms, own, side = THREE.FrontSide, tree) {
  const d = { ...own, MT_NEED: 1 }, m = new THREE.ShaderMaterial({ vertexShader: vert, side, uniforms, defines: { ...d, ...DEF }, fragmentShader: head + (tree ? THIN : '') + frag.replace(/void main\(\)\s*\{/, 'void seen(){') + `\nuniform highp sampler2D uMtD; uniform vec4 uMtS; void main(){ float z = gl_FragCoord.z, a = 1. - z, b = 1. - textureLod(uMtD, (gl_FragCoord.xy + uMtS.zw)*uMtS.xy, 0.).r; if (a < b*.97 - 1.5*fwidth(z)) discard; seen(); gl_FragColor = mtAsk; }` });
  m.userData.own = d; all.add(m); of.addEventListener('dispose', () => { all.delete(m); m.dispose(); }); return m;
}
// fullscreen pass helper
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mesh = new THREE.Mesh(tri); mesh.frustumCulled = false; const sc = new THREE.Scene(); sc.add(mesh); sc.matrixWorldAutoUpdate = false;
const made = new Set(); export function fsq(frag, uniforms, defines = {}, extra = {}) { const m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy*.5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FRAG_HEAD + 'varying vec2 vUv;\n' + frag, uniforms: { uAt: G.uAt, ...uniforms }, defines, depthTest: false, depthWrite: false, ...extra }); made.add(m); m.addEventListener('dispose', () => made.delete(m)); return m; }
// hands the graphics driver every shader at once. It then works on them side by side while the land is still being read, instead of one after the other when the first picture is due
export function warm(r, scenes, passes) { if (passes) { const s = new THREE.Scene(); for (const m of made) s.add(new THREE.Mesh(tri, m)); r.compile(s, cam); } for (const [s, c] of scenes) r.compile(s, c); }
export function pass(r, m, target, layer = 0) { mesh.material = m; r.setRenderTarget(target, layer); r.render(sc, cam); }
export function rt(w, h, o = {}) { return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o }); }
