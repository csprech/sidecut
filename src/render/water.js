// Sea, fjords and lakes. One sheet of water round the camera that reaches the horizon, waves from a table that is worked out new every frame, and a surface lit from figures measured at sea:
//   how steep waves are at each wind speed: C. Cox and W. Munk, Measurement of the Roughness of the Sea Surface from Photographs of the Sun's Glitter (1954)
//   light from waves too small to see: E. Bruneton, F. Neyret, N. Holzschuch, Real-time Realistic Ocean Lighting (2010)
//   height and length of waves by wind and by the room it has to blow: JONSWAP, K. Hasselmann and others (1973). Foam: E. Monahan and I. O'Muircheartaigh (1980)
// The mountains in the water are found by walking along the mirrored ray over the height maps. Their colour comes from the last frame where they stood in the picture, and from slope and light where they did not.
import * as THREE from 'three';
import { AT, G, use, material, fsq, pass, rt } from './shaders.js';
import { SPACE } from './temporal.js';
import { Ripples, splash, spray } from './ripples.js';
import { IceField } from './icefield.js';
import { clamp, smooth } from '../util.js';

const V2 = () => new THREE.Vector2(), V3 = (...a) => new THREE.Vector3(...a), V4 = (...a) => new THREE.Vector4(...a);
G.uPond = { value: V4(0, 0, 1e6, 1e6) }; // the box round the lake: middle and half size
G.uWater ||= { value: V4(-1e5, 0, 0, 0) }; // level in metres above the sea, or far below everything; height of the strip that the tide keeps free of snow; ice on the shore; 1 when all land below the level is under water, as at the sea
const GR = 9.81, REACH = 30000, ROUND = 7.43e6; // where the sheet starts to bend down, and the radius of the Earth as light sees it (air bends it by a seventh)

// what the water is made of: share of the light it sends back from the deep in red, green and blue, how fast light fades in it per metre, the ground under it, and how much steeper that ground really is than the sloping floor in the height map
export const TINT = {
  ocean: { deep: [.0032, .0135, .036], fade: [.36, .075, .045], bed: [.22, .20, .16], drop: 1 },
  coast: { deep: [.0034, .0135, .0185], fade: [.42, .13, .17], bed: [.13, .12, .10], drop: 1.6 },
  fjord: { deep: [.0022, .0062, .0062], fade: [.60, .28, .40], bed: [.075, .070, .062], drop: 3.5 },
  lake: { deep: [.0030, .0150, .0260], fade: [.40, .10, .10], bed: [.12, .11, .095], drop: 2 },
  milk: { deep: [.045, .130, .150], fade: [2.1, 1.4, 1.35], bed: [.16, .16, .15], drop: 2 }, // rock flour from a glacier
  silt: { deep: [.150, .170, .165], fade: [4.5, 3.8, 3.9], bed: [.16, .16, .15], drop: 2 }, // river water below a glacier
};

// ---- waves
const TILE = [5.3, 71, 890], BAND = [[.09, 1.2], [1.2, 14], [14, 230]], SKEW = [.31, -.52, .12], CAP = .009; // three tiles in metres, the wave lengths in each, and how each is turned, so that they never line up
const rnd = s => () => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; const t = Math.imul(s ^ s >>> 12, 0x297a2d39); return ((t ^ t >>> 15) >>> 0) / 4294967296; };
export const steepness = U => { const k = smooth(.3, 2.6, U); return .0004 * (1 - k) + k * (.003 + .00508 * U); }; // mean square slope of clean water at wind U
// height (highest third) and length of the wind waves for a wind and the metres of water it blows over
export function windSea(U, fetch) { U = Math.max(U, .5); const x = GR * fetch / (U * U), H = Math.min(.0016 * Math.sqrt(x), .243) * U * U / GR, T = Math.min(.286 * Math.cbrt(x), 8.134) * U / GR; return { H, L: GR * T * T / (2 * Math.PI) }; }

const WAVES = n => `uniform vec4 w[${n}]; uniform float uK; void main(){ vec2 u = vUv*6.28318531; vec3 s = vec3(0.); for (int i = 0; i < ${n}; i++){ vec4 k = w[i]; float a = dot(k.xy, u) + k.w, e = exp(sin(a) - 1.); s.xy += k.xy*(k.z*cos(a)*e); s.z += k.z*(e - .4658); } s.xy *= uK; gl_FragColor = vec4(s, dot(s.xy, s.xy)); }`; // sharp crests and wide troughs. rg: slope, b: height, a: slope squared, so that the picture still knows how rough it was after it was shrunk
// whitecaps: where the crests of the long waves fall faster than a third of gravity they break, and the foam stays where it was made while the wave runs on. It lives a few seconds
const BREAK = n => `uniform sampler2D was; uniform vec4 w[${n}], k; void main(){ vec2 u = vUv*6.28318531; float a = 0.; for (int i = 0; i < ${n}; i++) a += w[i].z*length(w[i].xy)*(exp(sin(dot(w[i].xy, u) + w[i].w) - 1.) - .4658); gl_FragColor = vec4(max(textureLod(was, vUv, 0.).r - k.z, clamp((a*k.x - k.y)*1.4, 0., 1.)), 0., 0., 1.); }`; // k: turns the sum into spreads, how many spreads a breaking crest lies above the mean, how much foam goes
const above = p => { let z = 2; for (let i = 0; i < 12; i++) z = Math.sqrt(Math.max(.2, -2 * Math.log(p * 2.5066 * z))); return z; }; // the height that only a share p of a bell curve reaches
export const whitecaps = U => 3.84e-6 * Math.max(U, 0) ** 3.41;
// a net of foam that tears into threads as it dies (red), and the bright lines that small waves throw on the floor (green). Tiles, like the waves
const NET = `vec2 h2(vec2 p, float n){ p = mod(p, n); vec3 q = fract(vec3(p.xyx)*vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33 + n); return fract((q.xx + q.yz)*q.zy); }
vec2 cells(vec2 u, float n){ vec2 p = u*n, i = floor(p), f = p - i; float a = 9., b = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 o = vec2(float(x), float(y)), h = h2(i + o, n), r = o + h - f; float d = sqrt(dot(r, r)) + .45*fract(h.x*7.7 + h.y*3.1); if (d < a){ b = a; a = d; } else if (d < b) b = d; } return vec2(a, b); }
void main(){ vec2 k = vUv*6.28318531, w = vec2(sin(k.y*2. + 1. + sin(k.x)*1.3)*.034 + sin(k.y*5. + k.x*2.)*.017 + sin(k.y*11. - k.x*7.)*.007, sin(k.x*2. + 2. + sin(k.y*2.)*1.1)*.034 + sin(k.x*4. - k.y*3.)*.018 + sin(k.x*13. + k.y*6.)*.006), u = vUv + w; vec2 a = cells(u, 7.), b = cells(u + w*.7 + .37, 17.), c = cells(u - w + .71, 43.); float ra = exp(-(a.y - a.x)*9.), rb = exp(-(b.y - b.x)*7.), rc = exp(-(c.y - c.x)*5.), v = .5 + .25*sin(k.x*3. + sin(k.y*2.)*2.) + .25*sin(k.y*4. + sin(k.x)*2. + 1.);
  float l = clamp(ra*(.55 + .45*v) + rb*(.34 + .4*(1. - v)) + rc*.22, 0., 1.); vec2 q = cells(u, 5.), r = cells(u.yx + .23, 7.); gl_FragColor = vec4(l, pow(clamp(q.x*.8, 0., 1.), 3.) + pow(clamp(r.x*.8, 0., 1.), 3.), 0., 1.); }`;
class Waves {
  constructor(r) { this.r = r; this.tile = { value: TILE.map((L, i) => V4(1, 0, 1 / L, 1)) }; this.tex = { value: null }; this.foamT = { value: null }; this.rest = 0; }
  size(n, N, fast = false) {
    if (this.n === n && this.N === N && this.fast === !!fast) return; this.n = n; this.N = N; this.fast = !!fast; this.rt?.dispose(); this.mat?.dispose(); this.fm?.forEach(t => t.dispose()); this.fm = null; this.mFoam?.dispose(); this.mFoam = null; this.foamT.value = null;
    this.rt = new THREE.WebGLArrayRenderTarget(n, n, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: fast ? 2 : 8 }); this.tex.value = this.rt.texture; const net = fsq(NET, {}), ac = this.r.autoClear; this.r.autoClear = false; this.rt.texture.mipmapsAutoUpdate = false; pass(this.r, net, this.rt, 3); this.r.autoClear = ac; net.dispose();
    this.mat = fsq(WAVES(N), { w: { value: Array.from({ length: N }, () => V4()) }, uK: { value: 1 } }); this.dir = null;
    if (!this.fast) { this.fm = [0, 1].map(() => rt(256, 256, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 })); this.mFoam = fsq(BREAK(N), { w: this.mat.uniforms.w, k: { value: V4() }, was: { value: null } }); }
  }
  // chooses the waves of each tile. dir: where the wind blows to, as an angle in x and z
  cast(dir) {
    if (this.dir === dir) return; this.dir = dir; const R = rnd(7919), N = this.N; this.w = BAND.map(([a, b], c) => { const L = TILE[c], out = [], seen = new Set(), sw = c === 2 ? N >> 2 : 0; this.tile.value[c].x = Math.cos(SKEW[c]); this.tile.value[c].y = Math.sin(SKEW[c]);
      for (let i = 0; i < N; i++) for (let q = 0; q < 40; q++) { const roll = i < sw, l = roll ? 75 + 95 * R() : a * Math.pow(b / a, (i - sw + R()) / (N - sw)), wide = roll ? .22 : 1.15 - .35 * c, z = Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(6.2832 * R()), t = dir + (roll ? .75 : 0) + z * wide * .62 - SKEW[c], m = Math.round(L / l * Math.cos(t)), n = Math.round(L / l * Math.sin(t)), id = m + ',' + n; if (!m && !n || seen.has(id) && q < 38) continue; seen.add(id); const k = 2 * Math.PI * Math.hypot(m, n) / L; out.push({ m, n, k, w: Math.sqrt(GR * k + 7.3e-5 * k ** 3), p: R() * 6.2832, l: 2 * Math.PI / k, roll }); break; } return out; });
  }
  // heights for a wind, the length of its longest waves and the height of the swell from far away. Each stretch of wave lengths adds the same share of steepness, up to the longest
  blow(U, longest, swell) {
    const all = steepness(U), share = all / Math.log(Math.max(longest, .5) / CAP); this.rest = share * Math.log(Math.min(BAND[0][0], longest) / CAP) + (this.fast ? share * Math.log(BAND[1][1] / BAND[1][0]) : 0);
    this.w.forEach((W, c) => { const n = W.filter(w => !w.roll).length, each = share * Math.log(BAND[c][1] / BAND[c][0]) / n; for (const w of W) w.a = w.roll ? swell / 4 * Math.SQRT2 / Math.sqrt(W.length - n) : Math.sqrt(2 * each * Math.exp(-1.25 * (w.l / longest) ** 2)) / w.k; });
  }
  // the long waves are the last tile drawn, so the list of waves still holds them
  foam(dt, U) { const f = this.foamT; if (this.fast || U < 4.2) { f.value = null; this.old = true; return false; } const k = this.mFoam.uniforms, s = Math.sqrt(this.w[2].reduce((a, w) => a + (w.a * w.k) ** 2 / 2, 0)) * TILE[2] / (2 * Math.PI); k.k.value.set(1 / s, above(Math.min(.2, whitecaps(U) * .22)), this.old ? 9 : dt / 4.5, 0); this.old = false; k.was.value = this.fm[0].texture; pass(this.r, this.mFoam, this.fm[1]); this.fm.reverse(); f.value = this.fm[0].texture; return true; }
  step(t) { const u = this.mat.uniforms, r = this.r, ac = r.autoClear; r.autoClear = false; this.w.forEach((W, c) => { if (this.fast && c === 1) return; u.uK.value = 2 * Math.PI / TILE[c]; W.forEach((w, i) => u.w.value[i].set(w.m, w.n, w.a * 2.155, (w.p - w.w * t) % 6.283185307)); this.rt.texture.mipmapsAutoUpdate = c === 2; pass(r, this.mat, this.rt, c); }); r.autoClear = ac; }
}

const FLOOR = AT + /* glsl */`float floorAt(vec2 p){ p -= uAt; vec2 a = abs(p); return a.x < 508. && a.y < 1020. ? textureLod(uPlayH, (p + vec2(512., 1024.))/vec2(1024., 2048.), 0.).r : max(a.x, a.y) < 3990. ? textureLod(uMidH, p/8192. + .5, 0.).r : textureLod(uFarH, p/65536. + .5, 0.).r; }
`;
// swell that feels the ground: lines of waves that turn toward the shore, stand up and break there. From the distance to the shore: x how far behind the front (0 to 1), y height, z how strong this wave is here, w its number
const SURF = /* glsl */`float soft(vec2 u){ vec2 n = vec2(textureSize(uNoise, 1)); u = u*n + .5; vec2 i = floor(u), f = u - i; f = f*f*f*(f*(f*6. - 15.) + 10.); return textureLod(uNoise, (i + f - .5)/n, 1.).r; } // without the straight pieces between the dots of the picture
vec4 surf(vec2 p, float off){ float ph = off/uSurf.y + uTime/uSurf.z + (soft(p*.0053) - .5)*2.6, id = floor(ph), set = clamp(soft(vec2(p.x + p.y, p.y - p.x)*.0043 + id*.173)*2.6 - .75, 0., 1.); return vec4(ph - id, min(uSurf.x, .05 + .055*off)*(.35 + .65*set), set, id); }
float crest(float f){ return f > .84 ? smoothstep(.84, 1., f) : exp(-f*3.4); }
float shoreAt(float dep){ return dep < .37 ? dep*2.7 : 1. + (dep - .37)/.07; }
`; // off: metres to the shore, from the even slope of the floor in the height map
const VERT = /* glsl */`
uniform float uLevel, uFar; uniform vec4 uTile[3], uSea; uniform highp sampler2DArray uWave; uniform highp sampler2D uPlayH, uMidH, uFarH; uniform vec4 uSurf, uTankO; uniform float uTime; uniform sampler2D uNoise, uTank; varying vec3 vP;
${FLOOR}${SURF}void main(){ float r = mix(position.y, uFar, position.z); vec2 e = vec2(cos(position.x), sin(position.x)), q = cameraPosition.xz + e*r; float y = uLevel;
  #ifndef FAST
  float cell = r*.034;
  if (r < 1200.){ float dep = uLevel - floorAt(q), h = 0.; for (int i = 1; i < 3; i++){ vec4 k = uTile[i]; vec2 u = vec2(k.x*q.x + k.y*q.y, k.x*q.y - k.y*q.x)*k.z; h += k.w*textureLod(uWave, vec3(u, float(i)), log2(max(cell*k.z*float(textureSize(uWave, 0).x), 1.)) + .5).b; }
    y += (h*smoothstep(0., 1.5 + 2.*uSurf.x, dep) + uSurf.x*.3*sin(6.2831853*(uTime/uSurf.z + dot(q, vec2(.013, .017))) + 2.*sin(q.x*.05 + q.y*.031))*smoothstep(1.3*uSurf.x + .4, 0., dep))*smoothstep(1200., 700., r); if (uSurf.x > .4 && r < 90. && dep > 0.){ float o = shoreAt(dep); vec4 b = surf(q, o); y += b.y*(crest(b.x) - .3)*smoothstep(0., 4., o)*smoothstep(22.*uSurf.x + 12., 12.*uSurf.x, o)*smoothstep(90., 45., r); } } // the wash runs up the shore and back
  #endif
  if (uTankO.w > 0. && r < 16.){ vec2 k = (q - uTankO.xy)*uTankO.z, m = abs(k - .5); if (max(m.x, m.y) < .5) y += textureLod(uTank, k, 0.).r*uTankO.w*smoothstep(16., 11., r); }
  vec3 v = vec3(e.x*r, y - cameraPosition.y - (r > ${REACH.toFixed(1)} ? (r - ${REACH.toFixed(1)})*(r - ${REACH.toFixed(1)})/${(2 * ROUND).toExponential(3)} : 0.), e.y*r); v *= min(1., 56000./length(v)); vP = cameraPosition + v; gl_Position = projectionMatrix*(viewMatrix*vec4(vP, 1.)); }`;

const FRAG = SPACE + /* glsl */`
varying vec3 vP; uniform sampler2D uFoam, uPool; uniform highp sampler2D uTank; uniform vec4 uSurf, uTankO, uWater; uniform float uLevel, uTop, uCap, uDrop; uniform vec4 uTile[3], uSea; uniform vec3 uDeep, uFade, uBed; uniform vec2 uDown; uniform highp sampler2DArray uWave; uniform highp sampler2D uPlayH, uMidH, uFarH; uniform sampler2D uFarN; uniform float uTreeLine, uForest;
float ns(vec2 p){ return texture2D(uNoise, p).r; }
${FLOOR}${SURF}float rise(vec2 p){ p -= uAt; return (max(abs(p.x), abs(p.y)) < 3990. ? textureLod(uMidH, p/8192. + .5, 0.).r : textureLod(uFarH, p/65536. + .5, 0.).r) - uLevel; }
// the land as it looks from the water: snow, rock where it is steep, woods below the tree line
vec3 land(vec3 X){ vec2 xz = X.xz - uAt; bool in8 = max(abs(xz.x), abs(xz.y)) < 3990.; vec4 g = in8 ? textureLod(uMidN, xz/8192. + .5, 1.) : vec4(textureLod(uFarN, xz/65536. + .5, 0.).rg*1.4, 1., .9); vec3 N = normalize(vec3(-g.x, 1., -g.y)); float n = textureLod(uNoise, X.xz*.0031 + X.y*.0007, 0.).r - .5, rk = smoothstep(.72, .98, length(g.xy) + n*.7), wood = uForest*smoothstep(uTreeLine + 60., uTreeLine - 160., X.y)*smoothstep(-.12, .08, n)*(1. - rk);
  vec3 alb = mix(mix(vec3(.87, .895, .925), vec3(.15, .14, .135), rk), vec3(.055, .062, .06), wood*.85); if (uSun.y < .3) gRed = exp(uLow*clamp(X.y - uFog.z, -2500., 2500.)); return alb*(uSunCol*gRed*max(dot(N, uSun), 0.)/PI*g.b*cloudShade(X) + uUp*mix(.62, 1., g.a)); }
#ifdef MEMORY
uniform sampler2D uHist, uAux; uniform mat4 uWas; uniform float uKeep;
vec4 seen(vec3 X){ vec4 c = uWas*vec4(X, 1.); if (uKeep < .5 || c.w < 1.) return vec4(0.); vec2 u = c.xy/c.w*.5 + .5, e = min(u, 1. - u); float k = smoothstep(.0, .06, min(e.x, e.y)); if (k <= 0.) return vec4(0.); float L = textureLod(uAux, u, 0.).z; k *= 1. - smoothstep(.04, .10, abs(L - c.w)/c.w); return k > 0. ? vec4(dec(textureLod(uHist, u, 0.).rgb), k) : vec4(0.); }
#endif
#if STEPS > 0
// what stands behind the water along the mirrored ray R from P: colour, and how much of the reflection it fills. sg: how far waves too small to see spread the ray
vec4 mirror(vec3 P, vec3 R, float sg, float t, out float old){ old = 0.; float l = max(length(R.xz), .02), tr = R.y/l, best = -1e3, tb = t, was = 0., th = -1.; vec2 D = R.xz/l; if (tr > 2.5) return vec4(0.); t *= mix(1., GROW, ign());
  for (int i = 0; i < STEPS; i++){ float n = t*GROW + 3., H = rise(P.xz + D*n), a = H/n; if (a > best){ best = a; tb = n; } if (th < 0. && H > tr*n){ float q = max(tr*t - was, 0.); th = mix(t, n, q/(q + H - tr*n + 1e-3)); } if (best - tr > 2.5*sg && th > 0. || tr*n > uTop) break; t = n; was = H; if (n > 32000.) break; }
  float k = smoothstep(-1.9*sg - .001, 1.9*sg + .001, best - tr); if (k < .004) return vec4(0.); vec3 X = th > 0. ? vec3(P.xz + D*th, uLevel + tr*th).xzy : vec3(P.xz + D*tb, uLevel + best*tb).xzy; vec3 c; vec4 s = vec4(0.);
  #ifdef MEMORY
  s = seen(X);
  #endif
  c = s.a < .99 ? applyFog(land(X), X) : vec3(0.); old = s.a; return vec4(mix(c, s.rgb, s.a), k); }
#endif
// one lump of ice in every square of size s, or none: a slab with straight sides, no two alike. x: how much of the dot it fills, y: white on top, dark and wet at the edge. Too far away to see one of them it is as much white as they would be together
float h11(vec2 c, float k){ return fract(sin(dot(c, vec2(127.1, 311.7)) + k)*43758.5453); }
vec2 bits(vec2 p, float s, float fill, float px){ if (fill <= 0.) return vec2(0.); vec2 g = p/s, c = floor(g); float far = smoothstep(.18, .7, px/s), one = 0., top = 1.; if (far < 1. && h11(c, 0.) < fill){ float a = h11(c, 1.)*6.283, R = .17 + .27*h11(c, 2.)*h11(c, 3.) + .05, e = max(px/s, .015); vec2 q = g - c - .5 - (vec2(h11(c, 4.), h11(c, 5.)) - .5)*(.92 - 2.*R); q = vec2(cos(a)*q.x - sin(a)*q.y, sin(a)*q.x + cos(a)*q.y); q.y *= 1. + .9*h11(c, 6.); float m = max(max(abs(q.x), abs(q.y)), max(dot(q, vec2(.8, .6)), dot(q, vec2(-.5, .87)))*(1. + .35*h11(c, 7.))); one = smoothstep(R + e*.5, R - e*.5, m); top = smoothstep(R, R - .06 - e, m)*(.6 + .4*h11(c, 8.)); } return vec2(mix(one, fill*.27, far), mix(top, .75, far)); }
uniform vec4 uBerg[8]; uniform float uBergs;
#if STEPS > 0
// // middle, half width, height; flat ones have a negative width
// icebergs are not in the height maps. The ray passes each one at some distance from its middle, and there it is as high as its outline
vec4 bergs(vec3 P, vec3 R, float sg, vec3 lit, vec3 amb){ float l = max(length(R.xz), .02), tr = R.y/l, near = 1e6; vec2 D = R.xz/l; vec4 o = vec4(0.); for (int i = 0; i < 8; i++){ if (float(i) >= uBergs) break; vec4 b = uBerg[i]; float r = abs(b.z); vec2 q = b.xy - P.xz; float al = dot(q, D), la = (q.x*D.y - q.y*D.x)/r; if (al < 0. || abs(la) > 1.15) continue; float t = max(al - r*.8, .5), top = b.z < 0. ? 1. - .35*la*la*la*la : (1. - .75*abs(la + .25))*.95, soft = 1.9*sg + .002, k = smoothstep(-soft, soft, b.w*top/t - tr)*smoothstep(1. + soft*t/r, 1. - soft*t/r - .04, abs(la)); if (k > .01 && t < near){ near = t; float up = tr*t/b.w; o = vec4(mix(vec3(.38, .62, .74), vec3(.80, .87, .91), smoothstep(.1, .8, up))*(lit*sat(.3 - dot(D, uSun.xz)*.9) + amb), k); } } return o; }
#endif
float erfcc(float x){ return 2.*exp(-x*x)/(2.319*x + sqrt(4. + 1.52*x*x)); }
float hidden(float c, float s2){ float v = c/sqrt(max(1. - c*c, 1e-5)*2.*s2); return v > 3. ? 0. : max(0., (exp(-v*v) - v*1.7724539*erfcc(v))/(2.*v*1.7724539)); } // waves standing in front of each other
void main(){ vec3 P = vP, r = P - uCam; float d = length(r); r /= d; if (d > ${(REACH * .95).toFixed(1)}){ d = min((uCam.y - uLevel)/max(-r.y, 1e-5), 130000.); P = uCam + r*d; } vec3 V = -r;
  #ifdef LAKE
  { vec2 q = P.xz - uAt; if (max(abs(q.x), abs(q.y)) < 4000. ? textureLod(uPool, q/8192. + .5, 0.).r < .4 : textureLod(uPool, q/65536. + .5, 0.).g < .4) discard; }
  #endif
  float dep = uLevel - floorAt(P.xz), off = shoreAt(dep); // depth, and from the even slope of the floor the metres to the shore (up to 124)
  // gusts: dark paws that run with the wind, and lanes along it. Close to land the water is calmer
  vec2 w = vec2(dot(P.xz, uDown), dot(P.xz, vec2(-uDown.y, uDown.x))), wo = vec2(dot(uWindO, uDown), dot(uWindO, vec2(-uDown.y, uDown.x))), wg = w - wo*.8; float g1 = ns(wg*vec2(.00052, .00125) + .2), g2 = ns(wg*vec2(.0021, .0056) + .7), g3 = ns(w*vec2(.00033, .0061) + vec2(uTime*.0004, .4));
  float brash = uWater.z > .12 ? sat((ns(vec2(w.x*.0009, w.y*.0023) + .15)*.45 + ns(vec2(w.x*.0041 + w.y*.0013, w.y*.0097 - w.x*.0007) + .5)*.35 + ns(vec2(w.x*.023 - w.y*.009, w.y*.041 + w.x*.006) + .2)*.20 - .74 + uWater.z*.36)*5.)*smoothstep(4200., 900., d) : 0.; // grease & brash ice damps capillary chop in icy fjords
  float gust = clamp(1. + (g1 - .5)*2.6 + (g2 - .5)*1.7 + (g3 - .5)*1.0, .12, 1.9)*mix(.45, 1., smoothstep(0., 90., off))*(1. - brash*.72), U = uSea.x*gust, still = smoothstep(.3, 2.6, U), mss = .0004*(1. - still) + still*(.003 + .00508*U), g = sqrt(mss/uSea.y);
  // surf: lines that run to the shore and break in water as deep as they are high
  vec4 b = vec4(0.); float reach = 19.*uSurf.x + .6, zone = 0.; vec2 s = vec2(0.);
  #ifndef FAST
  if (off < reach*1.6){ b = surf(P.xz, off); zone = smoothstep(reach*1.6, reach*.8, off); vec2 sh = vec2(floorAt(P.xz + vec2(2., 0.)) - floorAt(P.xz - vec2(2., 0.)), floorAt(P.xz + vec2(0., 2.)) - floorAt(P.xz - vec2(0., 2.))); sh /= max(length(sh), 1e-4); s = sh*(b.x > .84 ? -6.*b.y*sin((b.x - .84)*19.6) : 3.4*b.y*exp(-b.x*3.4))/uSurf.y*zone*mix(.45, 1., smoothstep(.1, .6, uSurf.x))*smoothstep(.5, .12, d*.0011/max(V.y, .04)/uSurf.y); }
  #endif
  // the waves: three tiles of slopes (two on Low), and what was lost when they were shrunk comes back as roughness
  vec3 amp = vec3(g, mix(1., g, .65), mix(1., g, .15))*vec3(uTile[0].w, uTile[1].w, uTile[2].w)*mix(vec3(.6, .5, .4), vec3(1.), smoothstep(0., 25., off)); float v = uCap*g*g, hh = 0.;
  for (int i = 0; i < 3; i++){
    #ifdef FAST
    if (i == 1) continue;
    #endif
    vec4 k = uTile[i]; vec4 t = texture(uWave, vec3(vec2(k.x*P.x + k.y*P.z, k.x*P.z - k.y*P.x)*k.z, float(i)) BIAS); s += amp[i]*vec2(k.x*t.x - k.y*t.y, k.y*t.x + k.x*t.y); v += amp[i]*amp[i]*max(t.w - dot(t.xy, t.xy), 0.); hh += amp[i]*t.z; }
  float own = 0.; if (uTankO.w > 0. && d < 60.){ vec2 k = (P.xz - uTankO.xy)*uTankO.z, m = abs(k - .5); if (max(m.x, m.y) < .5){ vec2 e = vec2(1.5/float(textureSize(uTank, 0).x), 0.); vec4 t = textureLod(uTank, k, 0.); s += clamp(vec2(textureLod(uTank, k + e, 0.).r - textureLod(uTank, k - e, 0.).r, textureLod(uTank, k + e.yx, 0.).r - textureLod(uTank, k - e.yx, 0.).r)*uTankO.z/(2.*e.x), -1.4, 1.4)*uTankO.w; own = t.b*uTankO.w; } } // rings and wake of whoever is in the water
  float sg = sqrt(v*.5); vec3 N = normalize(vec3(-s.x, 1., -s.y)); float nv = dot(N, V); if (nv < .02){ N = normalize(N + V*(.02 - nv)); nv = .02; }
  // seen at a low angle, the sides of the waves that face you count for more: the mirror tilts toward you and shows a higher piece of sky
  vec2 vh = V.xz/max(length(V.xz), 1e-4); float x = max(V.y, 0.)/max(length(V.xz), 1e-4)/max(sg, 1e-4), tilt = x > 30. ? 0. : sg/(x + .798*exp(-x*(.707 + .313*x))); vec3 Ne = normalize(vec3(-s.x, 1., -s.y) + vec3(vh.x, 0., vh.y)*tilt), R = reflect(-V, Ne); R.y = abs(R.y); R = normalize(vec3(R.x, max(R.y, .012), R.z));
  float F = .02 + .98*pow(1. - nv, 5.*exp(-2.69*sg))/(1. + 22.7*sg*sqrt(sg)), sv = sunVis(P, vec3(0., 1., 0.)); vec3 red = gRed; float cl = gCl;
  // light that comes back out of the water, from the deep and from the floor
  vec3 E = uSunCol*red*max(uSun.y, 0.)/PI*sv*.95 + uUp*.93, tr = exp(-uFade*max(dep*uDrop + hh, 0.)*(1. + 1./max(V.y*.6 + .45, .5))); vec2 bp = P.xz + r.xz/max(V.y + .45, .5)*min(dep, 2.)*.8; vec3 bed = uBed*(.35 + 1.3*ns(bp*.31))*(.45 + 1.1*ns(bp*.047 + .4)); vec3 body = E*.54*mix(uDeep, bed, tr);
  body += uSunCol*red*sv*uDeep*1.6*pow(sat(dot(-V.xz, normalize(uSun.xz + 1e-4))*.5 + .5), 3.)*sat(hh*1.2)*(1. - F); // a low sun shines through the crests
  if (uBergs > 0. && d < 900.) for (int i = 0; i < 8; i++){ if (float(i) >= uBergs) break; float q = length(P.xz - uBerg[i].xy)/abs(uBerg[i].z); if (q < 1.4) body = mix(body, E*vec3(.03, .25, .31), smoothstep(1.4, .9, q)*.5); } // the foot of an iceberg shines up through the water
  // the sun's glitter: how many facets point the right way
  vec3 H = normalize(V + uSun); vec2 z = -H.xz/max(H.y, .05) - s, zz = vec2(dot(z, uDown), dot(z, vec2(-uDown.y, uDown.x))); vec2 vv = max(v, 2.5e-5)*vec2(.58, .42); float pr = exp(-.5*min(dot(zz*zz, 1./vv), 160.))/(6.2831853*sqrt(vv.x*vv.y)), fh = .02 + .98*pow(1. - sat(dot(V, H)), 5.), nl = max(dot(N, uSun), .012);
  vec3 sun = uSunCol*red*sv*min(fh*pr/(4.*max(nv, .02)*H.y*H.y*H.y*H.y*(1. + hidden(nv, v*.5) + hidden(nl, v*.5))), 60.)*step(0., uSun.y);
  float old = 0.;
  #if STEPS > 0
  vec4 m = mirror(P, R, 2.*sg + .0008, max(2., off < 100. ? off*.7 : 50.), old); if (uBergs > 0.){ vec4 k = bergs(P, R, 2.*sg + .0008, uSunCol*red*sv/PI, uUp); m = vec4(mix(m.rgb*m.a, k.rgb, k.a)/max(mix(m.a, 1., k.a), 1e-4), mix(m.a, 1., k.a)); }
  #else
  vec4 m = vec4(0.);
  #endif
  vec3 sky = skyLod(R, 1. + log2(1. + sg*330.));
  // foam: whitecaps where the wind is up, broken surf, and the edge of the wash. It starts as a white sheet and tears into threads
  float foam = 0., much = 0.;
  #ifdef FAST
  much = smoothstep(.6 + uSurf.x*1.8, 0., off)*smoothstep(.08, .55, uSurf.x)*.75;
  #else
  if (uSurf.w > .5 && gust > .8){ vec4 k = uTile[2]; much = texture2D(uFoam, vec2(k.x*P.x + k.y*P.z, k.x*P.z - k.y*P.x)*k.z).r*smoothstep(.8, 1.2, gust); }
  if (zone > 0.) much = max(much, max(zone*b.z*(.95*exp(-b.x*4.2) + .30*exp(-b.x*1.3)), smoothstep(.3 + uSurf.x*1.1, 0., off)*(.45 + .35*b.z))*smoothstep(.08, .55, uSurf.x)); /* a wave as high as a hand does not break */
  #endif
  much = max(much, own); if (much > .02){ vec2 fp = P.xz + s*.5 + (vec2(ns(P.xz*.037), ns(P.zx*.037 + .4)) - .5)*3.; float net = max(texture(uWave, vec3(fp/8.3, 3.) BIAS).r, .8*texture(uWave, vec3(vec2(fp.x*.8 + fp.y*.6, fp.y*.8 - fp.x*.6)/3.1, 3.) BIAS).r); foam = mix(smoothstep(1. - much, 1.32 - much*.75, net)*(.55 + .45*much), much*.5, smoothstep(50., 190., d)); }
  vec3 c = body*(1. - F) + sun*(1. - m.a) + sky*F*(1. - m.a) + m.rgb*F*m.a; c = mix(c, E*vec3(.80, .83, .84)*(.82 + .36*sat(hh + .5)), foam);
  if (brash > .01){ float px = d*.0011/max(V.y, .05); vec2 q = P.xz + s*.3, a = bits(q, 2.9, brash*.9 - .22, px), e;
    #ifndef FAST
    e = bits(mat2(.8, .6, -.6, .8)*q, 1.15, brash*1.1 - .08, px); if (e.x > a.x) a = e; e = bits(mat2(.28, .96, -.96, .28)*q, .43, brash*1.25, px); if (e.x > a.x) a = e;
    #endif
    c = mix(c, E*mix(vec3(.30, .46, .53), vec3(.80, .86, .90), a.y), a.x); } // broken ice, big pieces where it is packed and only crumbs at the edge of a field
  c = applyFog(c, P); gl_FragColor = vec4(c, .75); }`; // alpha tells the pass that adds up frames that this surface changes all the time

export class Water {
  constructor(e) {
    this.e = e; this.waves = new Waves(e.r); this.tank = new Ripples(e.r); const a = [], ix = [], S = 192, far = 12, rings = [0, .35]; while (rings.at(-1) < REACH) { const r = rings.at(-1); rings.push(r + Math.max(r < 1.6 ? .3 : .07, r * (r < 70 ? .032 : .115))); } rings[rings.length - 1] = REACH; const R = rings.length - 1; for (let j = 0; j <= R + far; j++) for (let i = 0; i < S; i++) a.push(i / S * Math.PI * 2, rings[Math.min(j, R)], Math.max(0, j - R) / far); for (let j = 0; j < R + far; j++) for (let i = 0; i < S; i++) { const p = j * S + i, q = j * S + (i + 1) % S; ix.push(p, q, p + S, q, q + S, p + S); }
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); this.geo.setIndex(ix); const n = v => ({ value: v });
    this.u = { uLevel: n(0), uFar: n(1e5), uTop: n(1000), uCap: n(.01), uDrop: n(1), uTile: this.waves.tile, uSea: n(V4(3, .02, 0, 0)), uDeep: n(V3()), uFade: n(V3()), uBed: n(V3()), uDown: n(V2()), uWave: this.waves.tex, uHist: n(null), uAux: n(null), uWas: n(new THREE.Matrix4()), uKeep: n(0), uPool: n(null), uFoam: this.waves.foamT, uTank: this.tank.tex, uTankO: this.tank.at, uSurf: n(V4(.1, 2, 2, 0)), uBerg: n(Array.from({ length: 8 }, () => V4())), uBergs: n(0), ...use('uPlayH', 'uMidH', 'uFarH', 'uFarN', 'uTreeLine', 'uForest', 'uWater') };
    this.mesh = new THREE.Mesh(this.geo); this.mesh.frustumCulled = false; this.mesh.renderOrder = -4; this.mesh.visible = false; this.mesh.userData.still = true; this.on = false; this.ice = new IceField(e, this.geo, this.u); this.watch(e.r.getContext()); e.early.push(dt => this.tick(dt));
  }
  // Asks the graphics card whether a single dot of the water got into the picture. While none does, the waves are not worked out. The answer comes a picture or two later, and after a cut nobody waits for it
  watch(gl) {
    const K = gl.ANY_SAMPLES_PASSED || gl.ANY_SAMPLES_PASSED_CONSERVATIVE; let q = null, open = false; this.seen = 4; if (!K) { this.look = () => true; return; } this.mesh.onBeforeRender = () => { if (!q) { q = gl.createQuery(); gl.beginQuery(K, q); open = true; } }; this.mesh.onAfterRender = () => { if (open) { gl.endQuery(K); open = false; } };
    this.look = () => { if (this.e.cut) this.seen = 4; if (q && !open && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { this.seen = gl.getQueryParameter(q, gl.QUERY_RESULT) ? 4 : Math.max(0, this.seen - 1); gl.deleteQuery(q); q = null; } return this.seen > 0; };
  }
  quality(q) { this.tank.size(q.tank || 256, 22); this.q = { tile: q.waves || 256, count: q.waveN || 48, steps: q.mirror ?? 20, memory: !!q.up, fast: !!q.fast }; if (this.on) this.make(); this.ice.quality(q); }
  make() {
    const Q = this.q; this.dir = null; this.lastT = -1; this.seen = 4; this.waves.size(Q.tile, Q.count, Q.fast); this.mesh.material?.dispose?.(); const grow = Math.pow(32000 / 40, 1 / Math.max(4, Q.steps || 4));
    this.mesh.material = material({ vert: 'precision highp sampler2DArray;\n' + VERT, frag: FRAG.replace(/\bBIAS\b/g, Q.memory ? ', MIP' : ''), uniforms: this.u, defines: { STEPS: Q.steps, GROW: grow.toFixed(3), ...(Q.fast && { FAST: 1 }), ...(Q.memory && { MEMORY: 1 }), ...(this.T.pools && { LAKE: 1 }) }, side: THREE.DoubleSide });
    if (!this.mesh.parent) this.e.scene.add(this.mesh);
  }
  // a new place. spec.water: { level, kind: 'sea' | 'fjord' | 'lake', ice, tint: a name from TINT or the colour of the deep, tide, swell: metres, at: [x, z] of a spot in the lake }
  load(T, spec) {
    const W = spec.water, u = this.u; this.T = T; this.on = !T.frozen && T.water !== null && T.water !== undefined; this.mesh.visible = this.on; u.uPool.value?.dispose(); u.uPool.value = null; G.uPond.value.set(...(T.pond || [0, 0, 1e6, 1e6]));
    if (T.water === null || T.water === undefined) { G.uWater.value.set(-1e5, 0, 0, 0); this.ice.apply(T, spec); return; }
    this.kind = W.kind || 'sea'; const L = T.water, bed = this.kind === 'sea' ? 'coast' : this.kind; u.uLevel.value = L; let top = 0; for (const A of [T.mid, T.far]) for (let i = 0; i < A.length; i += 3) if (A[i] > top) top = A[i]; u.uTop.value = Math.max(20, top - L); G.uWater.value.set(L, T.tide, W.ice || 0, this.kind === 'lake' ? 0 : 1);
    if (T.pools) { const n = 1024, a = new Uint8Array(n * n * 2), { mid, far } = T.pools; for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 2) { a[k] = mid ? mid[j * n + i] : 0; a[k + 1] = far ? far[(j >> 1) * 512 + (i >> 1)] : 0; } const t = u.uPool.value = new THREE.DataTexture(a, n, n, THREE.RGFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; }
    const t = Array.isArray(W.tint) ? { ...TINT[bed], deep: W.tint } : TINT[W.tint] || TINT[bed] || TINT.coast; u.uDeep.value.set(...t.deep); u.uFade.value.set(...t.fade); u.uBed.value.set(...t.bed); u.uDrop.value = t.drop; this.swell = W.swell ?? (this.kind === 'sea' ? 1.1 : 0);
    if (this.on) this.make();
    this.ice.apply(T, spec);
  }
  tick(dt) {
    this.dt = dt; const e = this.e, u = this.u;
    if (this.T?.frozen) { u.uFar.value = Math.sqrt(REACH * REACH + 2 * ROUND * Math.max(2, e.cam.position.y - u.uLevel.value)); return; }
    if (!this.on) return; const run = this.look(); this.tank.tick(dt); const W = G.uWind.value, U = Math.hypot(W.x, W.y), kind = this.kind; u.uFar.value = Math.sqrt(REACH * REACH + 2 * ROUND * Math.max(2, e.cam.position.y - u.uLevel.value));
    if (this.T.bergs?.length) { const c = e.cam.position, big = b => (b.h * 2 + b.r) / Math.hypot(b.x - c.x, b.z - c.z); if (this.mirrored !== this.T || !(this.wait-- > 0)) { this.mirrored = this.T; this.wait = 20; this.top = [...this.T.bergs].sort((a, b) => big(b) - big(a)).slice(0, 8); this.top.forEach((b, i) => u.uBerg.value[i].set(b.x, b.z, (b.rx + b.rz) * .48 * (b.kind === 'spire' ? 1 : -1), b.h)); } u.uBergs.value = this.top.length; } else u.uBergs.value = 0; // the eight that stand tallest in the picture are mirrored
    if (this.q.memory) { u.uKeep.value = !e.cut && e.tm.seen && e.auxOk ? 1 : 0; u.uHist.value = e.hist[0].texture; u.uAux.value = e.aux[1].texture; u.uWas.value.copy(e.tm.vp); }
    const fresh = this.dir === null; if (fresh) { this.dir = Math.atan2(W.y, W.x); u.uDown.value.set(Math.cos(this.dir), Math.sin(this.dir)); this.waves.cast(this.dir); this.U = U; }
    else if (!run || (dt === 0 && this.lastT === G.uTime.value)) return;
    if (!fresh && this.q.fast && ((this.skip = (this.skip || 0) + 1) & 1)) return;
    this.lastT = G.uTime.value; this.U += (U - this.U) * .02; const s = windSea(this.U, kind === 'sea' ? 3e5 : kind === 'fjord' ? 6000 : 1500); this.waves.blow(this.U, s.L, this.swell); this.waves.step(G.uTime.value); { const roll = this.swell, H = Math.max(.06, Math.hypot(s.H * .8, roll)), T = roll ? 8 : Math.max(1.4, .8 * Math.sqrt(2 * Math.PI * s.L / GR)); u.uSurf.value.set(H, T * Math.sqrt(GR * .7 * H), T, this.waves.foam(dt, kind === 'sea' ? this.U : this.U * .85) ? 1 : 0); } u.uCap.value = this.waves.rest; u.uSea.value.set(this.U, steepness(this.U), s.H, kind === 'sea' ? 1 : 0);
  }
}

Object.assign(Water.prototype, {
  // is this place in the water, and p no higher above it than up metres
  wet(p, up = .3) { const T = this.T; return this.on && p.y < T.water + up && T.deep(p.x, p.z, T.bed(p.x, p.z)) > .02; },
  // the rider on the board (or the one in a replay). True while he is in the water, so nothing is thrown up or marked as if it were snow
  touch(R, dt, fx) {
    const p = R.p, was = this.inn; if (!this.on || R.mode !== 'ground' || !this.wet(p)) { this.inn = false; return false; } this.inn = true; if (!(dt > 0)) return true; const L = this.T.water, { v, f, r } = R, V = Math.hypot(v.x, v.z), sn = Math.sin(Math.abs(R.pit || 0)), s = clamp(L - p.y + .75 * sn, .02, 1.6), wet = Math.min(1.48, sn > .02 ? s / sn : 1.48), sw = R.sw || 1, k = clamp(V / 7); fx.soft = 1; this.floor = null;
    const at = (e, o) => [p.x + f.x * e * sw + r.x * o, p.z + f.z * e * sw + r.z * o]; if (!was) { splash(fx, p.x, L, p.z, v, clamp((R.landImpact > .1 && R.landT < .1 ? R.landImpact * 9 : 0) / 9 + V / 22 + .1)); this.tank.press(...at(-.7, 0), ...at(.7, 0), .34, -.22, .9, .9); }
    else if (s < .45) this.tank.press(...at(-.74, 0), ...at(wet - .74, 0), .14, -s * .75, .85, .25 + .55 * k); if (s > .22) for (const e of [-.27, .27]) this.tank.press(...at(e, 0), ...at(e, 0), .11, .05 * k, .5 * k, .2 + .75 * k); if (V > 1.5) for (const o of [-.17, .17]) this.tank.press(...at(-.8, o), ...at(wet - .9, o), .05, 0, 0, .95 * smooth(1, 6, V)); if (V > 1) spray(fx, p, { x: f.x * sw, z: f.z * sw }, r, v, L, s, wet, dt); return true;
  },
  // a body that has fallen in: hips, chest, knees and hands stir the water
  fall(rag, dt, fx) {
    const x = rag.x, o = rag.o; if (!this.on || !this.wet(x[0], .8)) { this.t0 = 0; return false; } const L = this.T.water; fx.soft = 1; this.t0 = (this.t0 || 0) + dt; for (const [i, w] of [[0, .24], [2, .2], [11, .12], [6, .09], [9, .09]]) { const p = x[i], d = L - p.y; if (d < -.12 || d > .7) continue; const vx = (p.x - o[i].x) * 240, vy = (p.y - o[i].y) * 240, vz = (p.z - o[i].z) * 240, V = Math.hypot(vx, vy, vz); this.tank.press(p.x, p.z, p.x, p.z, w, clamp(vy * .05, -.2, .08), clamp(V / 5, 0, .8), clamp(V / 4.5)); }
    const h = rag.plunge || 0; rag.plunge = 0; if (h > 1.8 && !(this.quiet > 0)) { this.quiet = .12; splash(fx, x[0].x, L, x[0].z, { x: (x[0].x - o[0].x) * 240, z: (x[0].z - o[0].z) * 240 }, clamp(h / 11)); this.say?.({ type: 'splash', v: h }); } this.quiet = (this.quiet || 0) - dt; return true;
  },
  // boots, or a snowmobile. half: metres to the front and back
  stir(p, f, V, half, wide, dt, fx) { if (!this.on || !(dt > 0) || !this.wet(p, half > .5 ? .9 : .3)) return; const L = this.T.water, k = clamp(V / (half > .5 ? 12 : 1.6)); fx.soft = 1; this.tank.press(p.x - f.x * half, p.z - f.z * half, p.x + f.x * half, p.z + f.z * half, wide, -.12 * k - .02, .5, .8 * k); if (half > .5 && V > 1) spray(fx, p, f, { x: -f.z, z: f.x }, { x: f.x * V, z: f.z * V }, L, .3, 1.4, dt); }
});

// The strip between water and snow, for the ground: wet stones, darker the nearer the last wave was, and a skin of ice where the spray froze. c: the ground as it was, rk: how much of it is bare rock, bare: below 0 where no survey says so
export const SHORE = /* glsl */`uniform vec4 uPond;
vec4 cobble(vec2 p){ vec2 i = floor(p), f = p - i, m = vec2(0.); float a = 9., b = 9., id = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 o = vec2(float(x), float(y)), h = vec2(hash1(i + o), hash1(i + o + 7.3)), r = o + .12 + .76*h - f; float k = dot(r, r)*(1. + 1.4*h.y*h.y); if (k < a){ b = a; a = k; m = r; id = h.x; } else if (k < b) b = k; } return vec4(m, sqrt(b) - sqrt(a), id); }
vec3 shore(vec3 c, float rk, float bare, vec3 P, vec3 Nm, vec3 V, float d, float sv, vec3 amb){
  vec2 q = abs(P.xz - uPond.xy); if (q.x > uPond.z || q.y > uPond.w) return c; float y = P.y - uWater.x, n = ns(P.xz*.041)*.7 + ns(P.xz*.19 + .3)*.3, k = mix(smoothstep(.14, -.14, y/uWater.y - (.62 + (n - .5)*1.1)), bare > -.5 && uWater.w > .5 ? rk : smoothstep(.14, -.14, y/uWater.y - (.72 + (n - .5)*2.4)), smoothstep(.70, .86, Nm.y)); if (k < .004) return c;
  float wet = smoothstep(uWater.y*.95 + .15, uWater.y*.25, y + (n - .5)*.5), flt = smoothstep(.78, .94, Nm.y)*smoothstep(70., 30., d), ao = 1.; vec3 N = Nm, r;
  r = rkO; if (flt > 0.){ vec4 a = cobble(P.xz*1.35 + n), e = cobble(P.xz*4.7 + 9.); float big = smoothstep(.38, .52, a.w)*smoothstep(.02, .10, a.z); vec4 z = mix(e, a, big); ao = mix(.38, 1., smoothstep(.0, .26, z.z)); N = normalize(Nm + vec3(-z.x, 0., -z.y)*mix(.9, 1.25, big)); vec3 alb = mix(vec3(.10, .098, .094), vec3(.30, .285, .265), fract(z.w*7.3))*uRockTint*mix(1., .85, big); r = mix(r, lit(P, N, V, alb, .8, vec3(.03), ao, sv, amb*.95, .02), flt); }
  r *= mix(1., .40, wet); vec3 R = reflect(-V, N), H = normalize(V + uSun); float F = .02 + .98*pow(1. - sat(dot(N, V)), 5.); r += wet*ao*(skyLod(normalize(vec3(R.x, abs(R.y) + .05, R.z)), 3.6)*F*.8 + uSunCol*gRed*sv*F*D_ggx(sat(dot(N, H)), .16)*.25*sat(dot(N, uSun)*4.)); // a film of water on the stones
  if (uWater.z > .01){ float g = smoothstep(.62 - uWater.z*.5, .72 - uWater.z*.42, n + .16*sat(1. - abs(y/uWater.y - .55)*1.6)), e = ns(P.xz*.63 + P.y*.4); vec3 M = normalize(Nm + vec3(e - .5, 0., ns(P.zx*.51) - .5)*.9); r = mix(r, lit(P, M, V, mix(vec3(.36, .50, .58), vec3(.72, .80, .84), smoothstep(.35, .7, e)), .22, vec3(.02), 1., sv, amb, .3), g*.9); }
  return mix(c, r, k)*(1. - .45*k*(1. - k)*smoothstep(120., 20., d)); }
`;
