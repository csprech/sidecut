// The snow surface in the shader: which kind of snow lies where, its height and slope up close, the light that soaks through it, and its crystals.
// The height tiles come from snowTiles.js, the marks of boards and bodies from marks.js. Terrain (ground.js) and shaped jumps (objects.js) both use this.
import { G } from './shaders.js';
import { TILES, LAYER, bakeTiles, tileMats, warm } from './snowTiles.js';
import { Marks, FINE } from './marks.js'; import { W as COMB_W, H as COMB_H } from '../comb.js';
export { FINE };

// what the game asks for when the quality changes
export class SnowMaps {
  constructor(r, marks) { this.r = r; this.marks = marks; }
  // the first time only the shaders are started: the tiles are drawn when the mountain is there (finish)
  bake(size) { if (this.size === size) return; this.size = size; if (this.t) this.draw(); else warm(this.r, [...tileMats, ...early.flat], early.lit); }
  draw() { this.t?.dispose(); this.t = bakeTiles(this.r, this.size); G.uSnowT.value = this.t.texture; }
  finish() { if (!this.t) this.draw(); }
  fine(n) { this.marks.size(n, 0); }
}
export { Marks };
export const early = { flat: [], lit: [] }; // big materials that every mountain needs: their shaders are started first
export const snowMaps = () => ({ uSnowT: G.uSnowT, uComb: G.uComb, uFine: G.uFine, uFineO: G.uFineO, uTrack: G.uTrack, uTrackO: G.uTrackO, uTrkF: G.uTrkF });

export const TRACKS = /* glsl */`
uniform highp sampler2D uFine; uniform highp sampler2DArray uTrack; uniform vec4 uFineO, uTrackO, uTrkF;
float inMap(vec2 p, vec4 o){ vec2 a = abs(p - o.xy)/o.z; return smoothstep(.49, .44, max(a.x, a.y)); }
float trkH(vec4 s){ return s.g*(1. - smoothstep(.0, .012, s.r)) - s.r; }
// marks at a place, for something fp metres wide
vec4 trkL(vec2 p, float fp){ float f = inMap(p, uFineO); vec4 c = vec4(0.); if (f > 0.) c = textureLod(uFine, p/uFineO.z, max(0., log2(fp/(uFineO.w*uFineO.z))))*f;
  if (f < 1.){ float g = inMap(p, uTrackO); if (g > 0.) c += textureLod(uTrack, vec3(p/uTrackO.z, 0.), max(0., log2(fp/(uTrackO.w*uTrackO.z))))*g*(1. - f); if (g < 1.) c += textureLod(uTrack, vec3(p/uTrkF.z, 1.), max(0., log2(fp/(uTrkF.w*uTrkF.z))))*inMap(p, uTrkF)*(1. - g)*(1. - f); } return c; }
`;
const PK = Object.entries(TILES).map(([k, t]) => `const vec4 T_${k} = vec4(${[...t.pack, t.size].map(x => x.toFixed(4)).join(', ')});\n#define L_${k} ${LAYER[k]}`).join('\n');

export const SNOWMAP = TRACKS + PK + /* glsl */`
#if SNOW_MARCH > 5
#define SNOW_STEP 1.8
#elif SNOW_MARCH > 3
#define SNOW_STEP 2.1
#else
#define SNOW_STEP 3.2
#endif
#if SNOW_MARCH > 0
#define BROAD 4.
#define SWELLS 210.
#else
#define BROAD 14.
#define SWELLS 85.
#endif
uniform highp sampler2DArray uSnowT; vec2 gX, gY; // how the place on the surface changes from one pixel to the next: set these first
vec4 trk(vec2 p, vec2 gx, vec2 gy){ float f = inMap(p, uFineO); vec4 c = vec4(0.); if (f > 0.) c = textureGrad(uFine, p/uFineO.z, gx/uFineO.z, gy/uFineO.z)*f;
  if (f < 1.){ float g = inMap(p, uTrackO); if (g > 0.) c += textureGrad(uTrack, vec3(p/uTrackO.z, 0.), gx/uTrackO.z, gy/uTrackO.z)*g*(1. - f); if (g < 1.) c += textureGrad(uTrack, vec3(p/uTrkF.z, 1.), gx/uTrkF.z, gy/uTrkF.z)*inMap(p, uTrkF)*(1. - g)*(1. - f); } return c; }
vec4 tile(vec2 p, vec2 gx, vec2 gy, vec4 k, float l){ vec4 t = textureGrad(uSnowT, vec3(p/k.w, l), gx/k.w, gy/k.w); return vec4((t.rg*2. - 1.)*k.x, (t.b - k.z)*k.y, t.a); }
vec2 tileH(vec2 p, float fp, vec4 k, float l){ vec2 t = textureLod(uSnowT, vec3(p/k.w, l), max(0., log2(fp*float(textureSize(uSnowT, 0).x)/k.w))).ba; return vec2((t.x - k.z)*k.y, t.y); }
const mat2 RA = mat2(.8253, .5646, -.5646, .8253), RB = mat2(-.9553, .2955, -.2955, -.9553), WIND = mat2(.8, -.6, .6, .8); mat2 RW = WIND; // two turns that hide the repeat, and the one that lays x along the usual wind (on a steep face: as the wind runs over that face)
// how much there is of each: corduroy, other people's tracks, skidded and scraped, loose pieces, wind-carved, powder, sun crust, bare ice, runnels of loose snow down a steep face. lane: 1 where a groomer drove in passes. sel: which of two copies of the tracks
struct Kind { float cord, lane, tracks, skied, loose, wind, pow, crust, ice, sluff; vec2 sel; };
// s: slope of what you can see the shape of. g: slope of single grains. sh: sunlight that gets there. hard: scraped or glazed. grain: brightness of this one grain. glaze: how clear the ice is here
struct Snow { vec2 s, g; float ao, pack, dep, hard, grain, fluff, dim, glaze; vec3 sh; };
// a rib is broad and round on top with a narrow groove beside it. Height averaged over nothing: ribS takes the exact mean slope between two points, so ribs never flicker
const float RIB = .025, PASS = 5.4;
const vec2 FINEST = vec2(.35, .19)*RIB; // so many metres to a pixel, and a rib is gone, or there in full: with three pixels to a rib and with a little over five, whichever way it runs in the picture. Finer ribs beat with the pixels, most of all where three fit almost exactly, and faint fans stood in the snow
float ribH(float u){ float t = abs(fract(u/RIB)*2. - 1.); return .0072*(.76 - t*t*t); }
float ribS(float u, float f){ f = max(f, .0015); return (ribH(u + f*.5) - ribH(u - f*.5))/f; }
// weights of the layers at this pixel, shared with the walk toward the sun
float wM, wT, wS, wW, wP, wC, wR, wV, wD, wU, wK; vec2 wSel;
float hAt(vec2 w, vec2 p, vec2 q, float ru, float fp){ float h = 0.; if (wM > 0.) h += trkH(trkL(w, fp)); if (wT > .02) h += (wSel.x >= wSel.y ? tileH(q, fp, T_tracks, L_tracks).x*wSel.x : tileH(RB*q*1.21 + 5.3, fp, T_tracks, L_tracks).x*wSel.y)*wT;
  if (wS > .02) h += tileH(q, fp, T_skied, L_skied).x*wS; if (wW > .02) h += tileH(RW*p, fp, T_wind, L_wind).x*wW; if (wC > .02) h += tileH(RW*p, fp, T_crust, L_crust).x*wC; if (wR > .02) h += ribH(ru)*wR;
  if (wU > .02) h += tileH(p, fp, T_sluff, L_sluff).x*wU; if (wK > .02) h += tileH(q, fp, T_raked, L_raked).x*wK; if (wV > .02){ vec2 c = tileH(RA*p, fp, T_crumb, L_crumb); h += c.x*smoothstep(c.y - .05, c.y + .05, wD)*wV; } return h; }
// The lifts have just opened: most of a run is as the groomer left it, and a few people have been down.
// Which way the groomer drove at a place on the map (../comb.js). q: metres to the right of the middle of the run, and up along it. r: the way across the run, k: how much longer a step along the run counts in the inside of a bend. e: metres to the nearest edge of a comb, the one the run ends at or the one of another run that lies over it, and off: the way from that edge to here
struct Way { vec2 q, r, off; float k, e; };
Way straight(vec2 p){ return Way(p, vec2(1., 0.), vec2(0.), 1., 9.); } // where no machine has been: as if it had driven straight down the map
uniform highp sampler2D uComb;
mat2 turnOf(Way y){ return mat2(y.r.x, -y.r.y, y.r.y, y.r.x); } // a step over the map becomes one across and up the run
Way wayAt(vec2 P){ Way o = straight(P); ivec2 c = ivec2(floor((P - uAt)*.125)) + ivec2(${COMB_W / 2}, ${COMB_H / 2}); if (c.x < 0 || c.y < 0 || c.x > ${COMB_W - 1} || c.y > ${COMB_H - 1}) return o;
  vec4 L = texelFetch(uComb, c, 0); float m = 6., top = m; vec2 g = vec2(0.), tg = g; int n = int(L.x); // the first run in the list that covers the place, on it the piece whose middle is nearest, and where none covers it the one whose edge is
  while (n != 0){ if (n < 0){ L = texelFetch(uComb, ivec2(-n & ${COMB_W - 1}, -n >> ${Math.log2(COMB_W)}), 0); n = int(L.x); } if ((n & 1) == 0){ if (m < 0.) break; top = m; tg = g; } n = (n >> 1)*2 + ${COMB_W * COMB_H - 2}; ivec2 at = ivec2(n & ${COMB_W - 1}, n >> ${Math.log2(COMB_W)});
    vec4 a = texelFetch(uComb, at, 0), b = texelFetch(uComb, at + ivec2(1, 0), 0); vec2 w = P - a.xy, t = a.zw; float s = dot(w, t), u = w.y*t.x - w.x*t.y, h = 1.; // s along the piece, u across it, t the way down it
    if (b.x != 0.){ float A = 1. - b.x*u, B = b.x*s; h = max(sqrt(A*A + B*B), 1e-4); u = (2.*u - b.x*(s*s + u*u))/(1. + h); s = atan(B, A)/b.x; t = vec2(t.x*A - t.y*B, t.y*A + t.x*B)/h; }
    float side = abs(u) - mix(floor(b.z)/16., fract(b.z)*256., clamp(s/(2.*b.y) + .5, 0., 1.)), end = (abs(s) - b.y - .1)*h, e = max(side, end), d = e < 0. ? abs(u) - 1000. : e;
    if (d < m){ m = d; vec2 r = vec2(-t.y, t.x); g = side > end ? r*sign(u) : t*sign(s); o = Way(vec2(u, b.w - s), r, r*-sign(u), 1./h, -side); } L = vec4(L.yzw, 0.); n = int(L.x); }
  if (m > 0.){ o.e = m; o.off = g; } else if (top < o.e){ o.e = top; o.off = tg; } return o; }
// how worn a run is at a place, u metres from its middle, and where the base is bare ice; both kinds of ground ask the same question so that no seam shows
vec3 wornAt(vec2 p, float u){ float a = texture2D(uNoise, p*.0091 + .17).r, b = texture2D(uNoise, p*.027 + .61).r; return vec3(.85*smoothstep(.53, .70, a*.65 + b*.35 + .03*smoothstep(26., 4., abs(u))), a, b); }
float iceAt(vec2 q, float b, float amount){ return amount < .02 ? 0. : smoothstep(0., .07, b*.45 + texture2D(uNoise, q*.083 + .29).r*.55 + (texture2D(uNoise, q*vec2(.93, .31)).r - .5)*.14 - .80 + amount*1.15); }
// w: position on the map and M: how a step over the surface moves on it. p: metres over the surface. y: where that is on the run, whose comb lies along it (as a Way over the surface). on: a run it is, and what people leave lies along it as well. L: the sun over the surface (xy) and above it (z)
// a slope no steeper than m. Seen from far off and nearly flat, every bank steep enough to turn from the sun is a hard dark dash
vec2 ease(vec2 s, float m){ return s/sqrt(1. + dot(s, s)/(m*m)); }
Snow snowAt(vec2 w, mat2 M, vec2 p, Way y, bool on, Kind k, vec3 L, float d){
  // cX, cY: from one pixel to the next, across and up the run. The marks people leave take q, A, aX and aY: the same on a run, and the surface itself where there is none
  mat2 C = turnOf(y), A = on ? C : mat2(1.); vec2 cX = C*gX, cY = C*gY, q = on ? y.q : p; cX.y *= y.k; cY.y *= y.k; vec2 aX = on ? cX : gX, aY = on ? cY : gY;
  Snow o; float fp = max(length(gX), length(gY)), near = smoothstep(40., 14., d), h0 = 0., deb = k.loose, lm = 0.; o.s = o.g = vec2(0.); o.hard = 0.; o.dim = o.glaze = 1.;
  // marks. Most of the mountain has none: one coarse look settles that
  vec4 T0 = vec4(0.), Tm = trkL(w, .18); wM = Tm.r + Tm.g + Tm.b > 1e-5 ? 1. : 0.;
  if (wM > 0.){ vec2 a = M*gX, b = M*gY; float e = max(mix(uTrackO.w*uTrackO.z, uFineO.w*uFineO.z, inMap(w, uFineO)), .5*fp); T0 = trk(w, a, b); o.s = (vec2(trkH(trk(w + vec2(e, 0.), a, b)) - trkH(trk(w - vec2(e, 0.), a, b)), trkH(trk(w + vec2(0., e), a, b)) - trkH(trk(w - vec2(0., e), a, b)))/(2.*e))*M; h0 = trkH(T0); lm = h0 - trkH(Tm); deb = max(deb*(1. - T0.a*.75), T0.b*mix(1., .15, smoothstep(.002, .010, T0.r)*smoothstep(.09, .05, T0.r))); } // pieces lie beside a mark, not on the floor that was just scraped
  float wall = 1./(1. + 1.6*dot(o.s, o.s)); /* on the steep side of a trench the small shapes, laid out from above, would be drawn out into teeth */ float left = 1. - sat(T0.a*.9 + T0.r*22.), lt = 0., ribs = 1.; float open = smoothstep(.05, .6, y.e); /* where one machine drove over the run of another, the tracks are gone as well */ wT = k.tracks*left*open; wS = k.skied*left*open; wW = k.wind*left; wP = k.pow*left; wC = k.crust*left; wSel = k.sel; o.fluff = 1. - .7*T0.a;
  // (the walk toward the sun below follows the stronger of the two copies only)
  // ribs: how much of the corduroy is left here. Skis press it flat, a scrape planes it off and a bank buries it. Where it showed through a scrape, its lines and those of the edge crossed like the threads of a cloth
  #if SNOW_MARCH == 0
  k.sel = k.sel.x >= k.sel.y ? vec2(1., 0.) : vec2(0., 1.); // weak machines: one copy at a time
  #endif
  if (wT > .02){ vec4 l = vec4(0.); if (k.sel.x > .01) l += tile(q, aX, aY, T_tracks, L_tracks)*k.sel.x; float one = l.z; if (k.sel.y > .01){ mat2 R = RB*1.21; vec4 b = tile(R*q + 5.3, R*aX, R*aY, T_tracks, L_tracks); b.xy = b.xy*R; if (k.sel.y > k.sel.x || k.sel.x <= .01) one = b.z*k.sel.y; l += b*k.sel.y; } o.s += (l.xy*A)*wT; lt += l.z*wT; h0 += (one - l.z)*wT; deb = max(deb, l.w*wT); ribs -= smoothstep(.002, .006, -l.z)*smoothstep(.05, .20, wT); }
  if (wS > .02){ vec4 l = tile(q, aX, aY, T_skied, L_skied); ribs *= 1. - max(smoothstep(.42, .28, l.w), smoothstep(.58, .74, l.w))*smoothstep(.10, .55, wS); deb = max(deb, smoothstep(.52, 1., l.w)*.85*wS); o.hard = smoothstep(.46, .10, l.w)*wS; wS *= mix(.66, 1., smoothstep(5., 18., d)); /* underfoot the grain counts more than the mounds, which looked poured there. The walk toward the sun reads this weight too: heights that differ would throw shadows of nothing */ float full = wS, most = mix(.9, .16, smoothstep(7., 22., d)); wS *= smoothstep(14., 5., d); /* their shadows are for close by as well */ o.s += (ease(l.xy, most)*A)*full; lt += l.z*wS; lm += l.z*(full - wS)*.6;
    // broader scrapes and the low swells between them, which is what is left to see from further off
    if (d > BROAD && SNOW_MARCH > 0){ const mat2 R4 = RB*.42; l = tile(R4*q + .63, R4*aX, R4*aY, T_skied, L_skied); float a = full*smoothstep(BROAD, 26., d); o.s += (ease(l.xy, most)*RB*A)*a*mix(1.2, .8, smoothstep(20., 70., d)); o.hard = max(o.hard, smoothstep(.46, .10, l.w)*a*.8); } }
  // What a blade or a rake left. On a jump shaped by hand it is all there is to see from close by. On a groomed run it shows only where many people have been down
  float hewn = (1. - k.lane)*(1. - k.pow), rake = left*max(hewn*(1. - .5*k.cord), k.lane*k.skied*.45*smoothstep(4., 16., d))*(1. - .8*k.ice)*(uSpotN > .5 ? .42 : 1.); // lamps stand low, and light that comes in flat makes a furrow of every scratch
  #if SNOW_MARCH == 0
  rake *= step(.3, hewn); // weak machines: on the shaped jumps only
  #endif
  wK = 0.;
  if (rake > .02){
    float wide = length(vec2(aX.x, aY.x)); /* across the lines: once they are finer than a pixel they would only flicker */ if (wide < .15){ vec4 l = tile(q, aX, aY, T_raked, L_raked); float a = rake*smoothstep(.15, .05, wide); wK = a*hewn*smoothstep(34., 20., d); o.s += (l.xy*A)*a; lt += l.z*wK; lm += l.z*(a - wK)*.6*smoothstep(50., 15., d); deb = max(deb, smoothstep(.62, 1., l.w)*.8*a*smoothstep(40., 14., d)); o.hard = max(o.hard, smoothstep(.42, .10, l.w)*a*.8); }
    #if SNOW_MARCH > 0
    if (d > 7.){ const float R = .27; vec4 l = tile(q*R + .41, aX*R, aY*R, T_raked, L_raked); float a = rake*smoothstep(7., 26., d); o.s += (ease(l.xy, mix(1., .22, k.lane))*A)*a*mix(1., .55, k.lane); lm += l.z*a*mix(.8, .4, k.lane); o.hard = max(o.hard, smoothstep(.42, .10, l.w)*a*.6); }
    #endif
  }
  if (wW > .02){ vec4 l; if (d < 200.){ l = tile(RW*p, RW*gX, RW*gY, T_wind, L_wind); float a = wW*smoothstep(200., 130., d); o.s += (l.xy*RW)*a; lt += l.z*a; o.hard = max(o.hard, a*.45*smoothstep(.35, .8, l.w)); }
    // the same shapes again five times larger, for what you see from further off: wind carves at every size
    if (d > 9.){ mat2 R5 = RW*.21; l = tile(R5*p + .37, R5*gX, R5*gY, T_wind, L_wind); o.s += (l.xy*RW)*wW*.85*smoothstep(9., 34., d); lm += l.z*wW*.5*smoothstep(9., 34., d); o.hard = max(o.hard, wW*.45*smoothstep(.35, .8, l.w)*smoothstep(9., 34., d)); } }
  if (wC > .02){ vec4 l = tile(RW*p, RW*gX, RW*gY, T_crust, L_crust); o.s += (l.xy*RW)*wC; lt += l.z*wC; o.hard = max(o.hard, wC*l.w*.9); }
  #if SNOW_MARCH > 0
  vec2 di = vec2(dFdx(k.ice), dFdy(k.ice)); if (k.ice > .01){ // bare ice: cloudy where a little snow is frozen on, scratched by edges, and lying a finger lower than the snow around it
    const mat2 R3 = mat2(2.9, .5, -.5, 2.9); vec4 l = tile(R3*q + .21, R3*aX, R3*aY, T_skied, L_skied); o.glaze = smoothstep(.78, .26, l.w + (.5 - k.ice)*.25); o.s += (l.xy*R3*A)*k.ice*left*.10; float det = gX.x*gY.y - gX.y*gY.x; if (d < 30. && abs(det) > 1e-9){ vec2 e = vec2(gY.y*di.x - gX.y*di.y, gX.x*di.y - gY.x*di.x)/det*.008*smoothstep(26., 9., d); o.s -= e*min(1., .7/max(length(e), 1e-4)); }
    o.hard = max(o.hard, k.ice*(.35 + .65*o.glaze)); }
  #else
  o.hard = max(o.hard, k.ice);
  #endif
  if (wP > .02 && d < SWELLS){
    float far = wP*(1. - smoothstep(70., 210., d)), pf = wP*(1. - smoothstep(16., 85., d));
    vec4 l = vec4(0.); if (pf > .01) l = tile(RW*p, RW*gX, RW*gY, T_powder, L_powder);
    #if SNOW_MARCH > 0
    // Keep just the swells of a second, broader layer. Its lee pockets
    // shelter the small ripples, breaking up their repeat across a field.
    mat2 R = mat2(.94, .342, -.342, .94)*RW;
    float lod = log2(max(fp*.27, .26)*float(textureSize(uSnowT, 0).x)/T_powder.w);
    vec4 bank = textureLod(uSnowT, vec3((R*p*.27 + .63)/T_powder.w, L_powder), lod);
    o.s += ((bank.xy*2. - 1.)*R)*(T_powder.x*far*1.25);
    lm += (bank.z - T_powder.z)*T_powder.y*far*1.35;
    pf *= .35 + .54*bank.w + .56*smoothstep(.39, .62, bank.z);
    #else
    // Without the shelter mask the same ripple train would stand out at every repeat.
    pf *= .72;
    #endif
    o.s += (l.xy*RW)*pf; lm += l.z*pf*.76;
  }
  // loose snow that ran down the slope, modulated by low-frequency organic patches so big faces don't tile uniform streaks
  wU = 0.; if (k.sluff > .02){ float uMask = smoothstep(.24, .76, textureLod(uNoise, p*.014 + .23, 0.).r*.65 + textureLod(uNoise, p*.037 + .71, 0.).r*.35), a = k.sluff*left*(.18 + .82*uMask), n = smoothstep(42., 14., d); vec4 l;
    if (n > .02){ wU = a*n; l = tile(p, gX, gY, T_sluff, L_sluff); o.s += l.xy*wU; lt += l.z*wU; deb = max(deb, l.w*wU); }
    float fMask = .25 + .75*smoothstep(.26, .76, textureLod(uNoise, p*.0075 + .57, 0.).r);
    #if SNOW_MARCH > 0
    if (d > 5.){ const vec2 F = vec2(-.19, .19); l = tile(p*F + .37, gX*F, gY*F, T_sluff, L_sluff); float af = a*fMask*smoothstep(5., 30., d); o.s += vec2(-l.x, l.y)*af*.50; lm += l.z*af*.42; deb = max(deb, l.w*af*.45); }
    #else
    if (n < .98){ const vec2 F = vec2(-.19, .19); l = tile(p*F + .37, gX*F, gY*F, T_sluff, L_sluff); float af = a*fMask*(1. - n); o.s += vec2(-l.x, l.y)*af*.50; lm += l.z*af*.42; }
    #endif
  }
  // corduroy. Passes overlap: a low ridge of crumbs marks each join, and neighbouring passes lean opposite ways because the machine came back up
  float ru = y.q.x, fu = abs(cX.x) + abs(cY.x) + abs(cX.y + cY.y)*.03, fm = max(abs(cX.x), abs(cY.x)); wR = 0.;
  if (k.cord > .02){ ru += textureLod(uNoise, vec2(y.q.y*.0061, .37), max(0., log2(max(abs(cX.y), abs(cY.y))*6.25))).r*.5; float id = floor(ru/PASS), x = ru - (id + .5)*PASS, jn = PASS*.5 - abs(x), way = mod(id, 2.)*2. - 1., n = textureLod(uNoise, y.q*vec2(.9, .21), max(4.6, log2(fp*512.))).r, c = k.cord*left, a = smoothstep(FINEST.x, FINEST.y, fm); float seam = k.lane*exp(-jn*jn/.0045), rim = exp(-y.e*y.e/.0072), whole = mix(1., smoothstep(.04, .24, n), a)*(1. - .85*max(seam, rim)); /* spots the comb skipped go when the ribs go: without them they were rows of white dashes, the same every metre */
    ru += k.lane*id*.0171; float all = c*whole*ribs; wR = all*a; vec2 rs = vec2(ribS(ru, fu*1.3)*wR + sign(x)*k.lane*jn/.0045*.018*seam*2.*c*.55*smoothstep(.12, .03, fu), k.lane*way*.055*c*smoothstep(8., 30., d));
    rs.x += sign(x)*k.lane*jn/.0289*.030*exp(-jn*jn/.0289)*2.*(k.cord*.8 + k.skied*.35)*left*(.35 + 1.1*n)*smoothstep(9., 24., d)*smoothstep(.30, .10, fu); /* the join, as a low bank a hand high at most, is what is left to see of the passes from further off */
    if (y.e < .8){ float fe = abs(dot(gX, y.off)) + abs(dot(gY, y.off)); o.s -= y.off*y.e*2.*c*(rim/.0072*.013*smoothstep(.14, .03, fe) + exp(-y.e*y.e/.036)/.036*.034*(.35 + 1.1*n)*smoothstep(9., 24., d)*smoothstep(.36, .12, fe)); } // the edge of a comb, where it lies over another: a bank like those between the passes, a little higher
    // A rib is as wide far away as it is under the board. Where it is finer than a pixel it is gone, and no wider one may stand in for it: that looked like a run made with two combs.
    // Only the faintest streaks are left there, because a comb never presses evenly: many metres long, none like the next, and each in its place from wherever you look. Three times as strong they were wide ribs again
    #if SNOW_MARCH > 0
    if (a < 1.) rs.x += (textureLod(uNoise, vec2(ru, y.q.y)*vec2(.11, .0022) + id*vec2(.37, .23), log2(max(fm*112.6, 1.))).g*2. - 1.)*.14*c*ribs*(1. - a);
    #endif
    o.s += rs*C; h0 += ribH(ru)*wR; lt += max(seam, rim)*.012*c; deb = max(deb, c*(max(seam, rim)*.62 + (1. - whole)*.20));
    // and it stays as dark as the ribs made it, or a bright band would show where they end. They shade it when the sun shines across them and not when it shines along them, and at half their height a quarter as much. Measured on pictures of the same snow from the same place through a long lens
    o.dim = 1. - (all - wR*a)*.20*smoothstep(.25, .90, abs(dot(L.xy, y.r))/(abs(dot(L.xy, y.r)) + max(L.z, 0.) + .01)); }
  h0 += lt; wD = deb*.92; wV = near*step(.03, deb); float cav = 0.;
  if (wV > 0.){ vec4 c = tile(RA*p, RA*gX, RA*gY, T_crumb, L_crumb); float v = smoothstep(c.w - .05, c.w + .05, wD)*wV; o.s += (c.xy*RA)*v*wall; h0 += c.z*v; cav = deb*(1. - v)*.5; o.hard *= 1. - v; }
  // grains, twice: as they are, and as the clumps you see from a few steps away
  float soft = 1. - .75*o.hard - .35*T0.a; o.grain = .5; if (d < 34.){ vec4 g = d < 14. ? tile(p, gX, gY, T_grain, L_grain) : vec4(0., 0., 0., .5); vec2 g2 = vec2(0.);
    #if SNOW_MARCH > 0
    mat2 R = RA*.52; g2 = tile(R*p + .4, R*gX, R*gY, T_grain, L_grain).xy*R*.55;
    #endif
    o.g = (g.xy*.8*smoothstep(14., 6., d) + g2*smoothstep(34., 10., d))*soft*wall; o.grain = mix(g.w, .5, 1. - soft); }
  // hollows see less sky, but the light bounces about in them, so they never go black
  o.pack = T0.a; o.dep = T0.r; o.ao = clamp(1. + (clamp(lt, -.05, .04)*5. + clamp(lm, -.07, .03)*8.)*(1. + uCloud)*smoothstep(90., 20., d) - cav*.35, mix(.5, .72, smoothstep(.5, .8, uCloud)), 1.12)*(1. - sat(T0.r*3.)*.22); o.sh = vec3(1.);
  #if SNOW_MARCH > 0
  // a short walk toward the sun. What counts is how much snow the light has to come through: a thin lip glows, a thick bank throws a shadow
  float hl = length(L.xy); if (d < 34. && hl > .02 && wM + wT + wS + wW + wC + wR + wV + wU + wK > .02){ vec2 dv = L.xy/hl; float tn = max(L.z, .05)/hl, thick = 0., j = ign() /* another grain every frame, so that added-up frames smooth it out: one that stood still lay over the far ribs as rows of dots */, t0 = 0., t = .005 + d*.0011;
    for (int i = 0; i < SNOW_MARCH; i++){ float r = mix(t0, t, .35 + .65*j); vec2 e = dv*r; float h = hAt(w + M*e, p + e, q + A*e, ru + dot(e, y.r), max(fp*.8, r*.10)); thick += (t - t0)*sat((h - h0 - r*tn)/(.0015 + .10*r)); t0 = t; t *= SNOW_STEP; }
    // new snow is mostly air and lets light through three times as far; light passing through thin lips and ridges shifts toward ice-blue
    float T = 1./(1. + max(0., thick - .001)/mix(.0075, .024, k.pow*(1. - .7*T0.a))); T = mix(1., T, smoothstep(34., 16., d)); o.sh = T + (1. - T)*mix(vec3(.21, .245, .285), vec3(.13, .185, .245), sat(T0.r*9.)); }
  #endif
  return o; }
`;

// How snow looks. The sunlight it gives back follows the asymptotic solution of light bouncing through ice grains (Kokhanovsky and Zege 2004, "Scattering optics of snow"):
// nearly even seen from above, much brighter low toward the sun, a little darker looking away from it. Light travels a centimetre or two inside, so grains
// hardly shade themselves: they show as specks, and as crystal faces that flash when they happen to mirror the sun.
export const SNOWLOOK = /* glsl */`
uvec3 pcg3(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
vec3 rnd3(ivec2 c, int s){ return vec3(pcg3(uvec3(c.x, c.y, s)))/4294967295.; }
#ifdef GLINTS
// Crystal faces as points that stay where they are on the snow. Cells grow with distance, each cell stands for all the faces in it, and a face shines only while the half-way
// direction h (in the frame of the surface) is inside its own small cone. Tight specular microfacet cone, sparse high-contrast flashes, and subtle prismatic dispersion on the brightest nearby facets. In the spirit of Zirr and Kaplanyan 2016 and Deliot and Belcour 2023
vec3 glints(vec2 p, vec3 h, float many){ float det = gX.x*gY.y - gX.y*gY.x, a = max(dot(gX, gX), dot(gY, gY)), c = max(2.8*sqrt(a), .004), lv = log2(c/.004), f0 = floor(lv), fr = lv - f0; vec3 sum = vec3(0.); vec2 hs = h.xy/max(h.z, .15); float D = exp(-dot(hs, hs)*5.0); if (D < .008 || abs(det) < 1e-12) return sum;
  float cap = .025*(.18 + .82*D);
  for (int i = 0; i < 2; i++){ float s = .004*exp2(f0 + float(i)); vec2 cp = p/s; ivec2 id = ivec2(floor(cp)); vec3 r = rnd3(id, int(f0) + i); vec2 off = (vec2(id) + .22 + .56*r.xy)*s - p, px = vec2(gY.y*off.x - gY.x*off.y, gX.x*off.y - gX.y*off.x)/det; float disc = exp(-dot(px, px)*2.6); if (disc < .02) continue;
    vec2 an = hs/.072 + r.yz*17.; ivec2 ai = ivec2(floor(an)); vec2 af = an - vec2(ai); vec3 u = rnd3(id*7 + ai, 91 + i); float lobe = 16.*af.x*(1. - af.x)*af.y*(1. - af.y), n = many*s*s*D;
    float flash = step(u.x, cap*(1. - exp(-n/max(cap, 1e-4))))*lobe*disc*(.015 + 3.4*pow(u.y, 10.))*(i == 0 ? 1. - fr : fr)*min(1., .009/s);
    vec3 prism = u.z < .333 ? vec3(1.24, 1.06, .64) : u.z < .667 ? vec3(.66, 1.08, 1.28) : vec3(1.10, .86, 1.08);
    sum += flash*mix(vec3(1.), prism, smoothstep(.62, .96, u.y)*smoothstep(.048, .008, s)); }
  return sum; }
#endif
// sun: how much of it reaches this hillside. N: the shape of the surface, G: with its grains, Nm: the hill. ice: 0 snow, 1 clear blue ice
vec3 snowShade(vec3 P, vec3 N, vec3 G, vec3 Nm, vec3 V, float d, float sun, vec3 amb, Snow s, vec3 tint, float ice, vec2 gp, vec3 gh){
  vec3 sv = sun*s.sh, alb = vec3(.930, .945, .958)*tint; vec3 Nd = normalize(mix(N, G, .30)); float nl = dot(Nd, uSun), nv = max(dot(Nd, V), .06); vec3 m0 = sat((nl + vec3(.10, .115, .14))/vec3(1.10, 1.115, 1.14)); m0 *= smoothstep(-.12, .18, dot(Nm, uSun)); float mu = max(nl, .08);
  // Preserve the blue in compacted grooves and the warm ridge beside each
  // one in flat light. Close by it counts in full; further out most
  // of it stays, so that swells and rakings keep a warm and a cool side.
  float relief = clamp(dot(N-Nm,normalize(vec3(uSun.x,.36,uSun.z))),-.28,.28);
  float detail = mix(.80, 1., smoothstep(32., 6., d))*smoothstep(420., 90., d)*(.45+.55*uCloud);
  alb *= 1. + detail * (relief*vec3(.30,.22,.13) - (1.-s.ao)*vec3(.14,.08,.03));
  float th = degrees(acos(clamp(dot(uSun, -V), -1., 1.))), ph = 11.1*exp(-.087*th) + 1.1*exp(-.014*th), R0 = min((1.247 + 1.186*(mu + nv) + 5.157*mu*nv + ph)/(4.*(mu + nv)), 2.2), K = (3./7.)*(1. + 2.*mu)*(3./7.)*(1. + 2.*nv); vec3 R = R0*pow(alb, vec3(K/R0*1.7));
  vec3 H = normalize(V + uSun); float vh = sat(dot(V, H)), fr = .02 + .98*pow(1. - vh, 5.), nh = sat(dot(normalize(mix(N, G, .5)), H)), hd = sat(s.hard + ice);
  vec3 sunC = uSunCol*gRed, c = sunC*sv*(R/PI*m0*vec3(1.006, 1., .988)*(1. + (s.grain - .5)*.42*smoothstep(16., 3., d)) + fr*(D_ggx(nh, mix(.42, .16, hd))*mix(.10, .16, hd))*sat(nl*4.));
  // Forward-scattering backlit grazing sheen when looking toward the sun across sunlit snow ridges and slopes
  float fwd = sat(dot(-V, uSun));
  if (fwd > .25 && sv.g > .02){
    float rim = pow(sat(1. - nv), 3.2), litEdge = smoothstep(-.16, .28, dot(Nm, uSun))*smoothstep(-.12, .25, nl), softPow = mix(.45, 1., s.fluff*(1. - .65*hd));
    c += sunC*sv*vec3(1.03, .99, .92)*(pow(fwd, 4.5)*.22 + pow(fwd, 10.)*.26)*rim*litEdge*softPow*(1. - .55*uCloud);
  }
  #ifdef GLINTS
  if (d < 60. && uGlint > 0. && nl > 0. && sv.g > .08){ vec3 gl = glints(gp, gh, mix(420., 80., hd)*(.35 + .65*s.fluff)); c += sunC*sv*gl*46.*min(fr/.02, 12.)*uGlint*smoothstep(60., 22., d)*sat(nl*4.); }
  #endif
  // whatever leans away from the slope faces the bright snow around it, so walls and hollows fill with light instead of going dark
  c += sunC*sun*max(dot(Nm, uSun), 0.)/PI*alb*alb*mix(vec3(.96, .985, 1.), vec3(.70, .88, 1.04), sat(s.dep*6.))*(sat(.5 - .5*dot(N, Nm))*.85 + sat(s.dep*3.)*.13);
  // skylight. Deep inside a hole the light has come a long way through ice and has lost its red
  if (uSpotN > .5) {
    // Famous spots at night: deep dark winter ambient outside the beams, lit by crisp generator floodlights & warm amber perimeter lamps.
    amb *= vec3(.16, .21, .34);
    vec3 Nr = normalize(mix(N, G, .42));
    for (int i = 0; i < MAX_SPOTS; i++) {
      if (float(i) >= uSpotN) break;
      vec3 L, E = spotAt(i, P, L); if (E.g < 1e-3) continue; E *= beamShade(i, P, Nm, L);
      float nl2 = dot(Nr, L), nm2 = smoothstep(-.14, .18, dot(Nm, L));
      vec3 H2 = normalize(V + L); float nh2 = sat(dot(normalize(mix(N, G, .55)), H2)), fr2 = .02 + .98 * pow(1. - sat(dot(V, H2)), 5.);
      float relief2 = 1. + (s.grain - .5) * .65 * smoothstep(22., 3., d);
      c += E * (alb / PI * sat((nl2 + .12) / 1.12) * nm2 * relief2 + fr2 * D_ggx(nh2, mix(.38, .15, hd)) * mix(.18, .28, hd) * sat(nl2 * 4.)) * s.ao;
    }
  } else if (uStreet.x > 0.) {
    vec2 lane = vec2(abs(P.x) - (uStreet.x - 3.), mod(P.z + 12., 24.) - 12.);
    // Foot traffic compacts the powder along both curbs. Pools of amber light break up the blue snow.
    float path = smoothstep(2.4,.2,abs(lane.x-1.)) * smoothstep(0.,.56,textureLod(uNoise, P.xz*.022, 0.).r);
    // Light scattered by the low cloud deck returns a cool fill to the shaded street.
    float sky = smoothstep(.03,.63,gF.b);
    amb *= mix(vec3(.83,.91,1.05),vec3(.68,.78,1.),uStreet.y);
    amb += uStreet.y * vec3(.052,.082,.139)*(.44+.56*sky);
    alb *= mix(vec3(1.),vec3(.53,.45,.36),path*.68);
    float rut = abs(lane.x-1.12+.08*sin(P.z*.87));
    alb *= 1. - .17*smoothstep(.11,.01,abs(rut-.41))*path;
    vec3 spill = mix(vec3(1.,.09,.025),vec3(.01,.48,1.),.5+.5*sin(P.z*.51+sign(P.x)));
    c += uStreet.y * spill * .065 * exp(-lane.x*lane.x*.12)*s.ao;

    c += vec3(1.,.56,.26)*exp(-dot(lane,lane)*.07)*mix(.46,.105,uStreet.y)*alb*s.ao;
  }
  if (uStreet.z > .5) amb += ringLight(P);
  // A deep cut or wind scoop still gets diffuse light from surrounding snow, losing red as the ice path length grows.
  // Separate sunlit snow (clean white) from shadowed alpine snow (luminous cool sky-blue) without crushing darks.
  float clear = (1. - .55*uCloud)*(uSpotN > .5 ? 0. : 1.);
  float trench = smoothstep(.012, .15, s.dep)*(1. - .5*uCloud), hollow = sat(1. - s.ao);
  vec3 fill = mix(vec3(1.), vec3(.78, .93, 1.11), max(trench, hollow*.65*clear))*s.ao;
  fill += vec3(.11, .25, .42)*trench*hollow + vec3(.03, .08, .15)*hollow*hollow*clear;
  if (uSpotN <= .5 && uStreet.x <= 0.) fill *= mix(vec3(1.), vec3(.94, .985, 1.055), (1. - .65*uCloud)*(1. - sat(sv.g*max(nl, 0.)*2.5)));
  c += amb*alb*fill*(1. + (s.grain - .5)*(.24 + .22*uCloud)*smoothstep(16., 3., d));
  vec3 r = reflect(-V, N); float ed = pow(1. - max(dot(N, V), .16), 5.); c += skyLod(vec3(r.x, abs(r.y), r.z), mix(6., 3., hd))*(mix(.03, .42, hd)*ed + .04*hd)*s.ao*(uSpotN > .5 ? .22 : 1.); return c; }
`;
