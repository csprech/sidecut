// The colours and the light of the trees, shared by every level of detail so that they agree.
import { LIGHT } from './shaders.js'; import { WIND } from '../wind.js';
import { TILES, ROWS as BROWS } from './boughs.js';
export const COLS = 16, LINES = 4, MAXV = 8; // the sheet of tree pictures: eight kinds from eight sides

// what near branches, single cards and groups of trees have in common. own: no two trees are quite the same green, s: which tree. thru: the colour of light that has come through, amber through needles and a dull white through snow.
// glow: how much of it reaches the eye when the sun stands behind the tree or beside it, mu: between the eye and the sun, nl: between the branch and the sun
export const THRU = /* glsl */`
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }
vec3 own(vec3 a, float s){ return a*mix(mix(vec3(.84, .90, 1.), vec3(1.14, 1.08, .92), s), vec3(.93 + .10*s), smoothstep(.10, .32, a.g)); }
vec3 thru(vec3 a){ return a*mix(mix(vec3(2.5, 1.15, .32), vec3(.62, .47, .36), sat(a.r/max(a.g, .002)*5. - 5.4)), vec3(.34, .36, .40), smoothstep(.10, .32, a.g)); } // wood, which is redder than any needle, lets nothing through
float glow(float mu, float nl){ float b = .5 - .5*mu; return b*b*b*sat(.62 - .75*nl); }
float side(vec3 n){ return sat(.62 + 1.05*(n.x*uSun.x + n.z*uSun.z)); } // for the cards, which throw no shade on themselves: the side of a crown that is turned away from the sun lies in the shade of the rest of it, its snow too
`;
export const LEAF = THRU + /* glsl */`
#ifndef SHARP
#define SHARP -.3 // which size of the pictures is read, in halvings
#endif
uniform sampler2D tB, tS; uniform float uSnowLoad;
vec2 tileUV(vec2 uv, float kind){ kind = floor(kind + .5); return (vec2(mod(kind, ${TILES}.), floor(kind/${TILES}. + .01)) + clamp(uv, .006, .994))/vec2(${TILES}., ${BROWS}.); }
bool thin(float k){ return k > 6.5 || abs(k - 4.5) < .8; }
float lie(float load){ return .36 + .66*load; } // even after a dry week some snow is left where a branch is wide
// colour and cover of a branch, with the snow that lies on it. edge: 0 seen square on, 1 seen along its plane. px: texels to a pixel. sl: slope of that snow
vec4 leaf(vec2 uv, float kind, float ao, float seed, bool top, float flat_, float edge, float px, out vec2 sl, out float sn){ vec2 t = tileUV(uv, kind); vec4 b = texture2D(tB, t, thin(kind) ? -1. : SHARP); vec3 s = texture2D(tS, t, SHARP + .3).rgb; float load = lie(uSnowLoad) + (seed - .5)*.22 + (ao - .80)*.22 - (1. - flat_)*.34;
  vec3 needle = kind < 1.5 ? vec3(.047, .067, .034) : kind < 2.5 ? vec3(.042, .067, .043) : kind < 3.5 ? vec3(.066, .086, .036) : vec3(.049, .068, .036), wood = kind > 6.5 ? vec3(.17, .15, .135) : kind > 5.5 ? vec3(.095, .070, .050) : kind > 4.5 ? vec3(.150, .122, .106) : kind > 3.5 ? vec3(.190, .140, .090) : vec3(.095, .070, .050);
  needle *= (.36 + 1.60*b.r)*mix(vec3(.92, 1., 1.05), vec3(1.18, 1.02, .80), b.r); // young needles at the tips are lighter and yellower
  vec3 c = mix(needle, wood*(.55 + .9*b.r), sat(b.g)); if (!top) c *= vec3(1.04, .97, .84); // from below you see old needles and brown twigs, and between them the snow that bridges the gaps. The flatter you look, the more of the pad's own thickness shows
  float over = b.b - (1. - load), far = max(0., log2(px + 1e-3) + SHARP), pad = smoothstep(-.05 - .06*far, .11 + .03*far, over); /* a shrunken picture knows only the mean height, so there the step from bare to covered is as wide as the heights it stands for: as much snow is seen from afar as from close by */ if (!top){ if (abs(kind - 3.) < .5) pad = 0.; sn = pad*(1. - smoothstep(.12, .55, b.a - .45*edge*edge)); } else sn = pad; sl = (s.rg - .5)*sn; c *= s.b*(top ? 1. - .30*smoothstep(-.30, -.02, over) : 1.); // a pad of snow shades the needles beside it
  return vec4(mix(c, vec3(.84, .87, .91), sn*.96), max(b.a, pad*smoothstep(.02, .2, b.b))); }
vec3 bark(vec2 uv, float kind, vec3 N, vec3 wd, float seed, out float sn){ float n = texture2D(uNoise, vec2(uv.x*.55 + seed, uv.y*1.1)).r, m = texture2D(uNoise, vec2(uv.x*2.1 + seed, uv.y*7.)).r, g = smoothstep(.30, .62, m*.6 + n*.4); vec3 c;
  if (kind > 9.5 && kind < 10.5){ float l = texture2D(uNoise, vec2(uv.x*.22 + seed*3., uv.y*9.)).r; c = mix(vec3(.50, .47, .41), vec3(.62, .60, .55), n); c = mix(c, vec3(.055, .05, .048), smoothstep(.60, .68, l)*.9); c = mix(c, vec3(.10, .085, .075), smoothstep(.10, .0, uv.y)*.7); }
  else if (kind > 10.5) c = mix(vec3(.15, .14, .13), vec3(.27, .255, .24), g); else if (kind > 8.5) c = mix(vec3(.075, .045, .03), mix(vec3(.20, .125, .080), vec3(.27, .145, .075), smoothstep(.1, .5, uv.y)), g); else c = mix(vec3(.045, .036, .030), vec3(.135, .110, .092), g);
  sn = smoothstep(.62, .80, dot(N, wd)*.5 + .42 + (n - .5)*.7 + (uSnowLoad - .8)*.55) + smoothstep(.55, .85, N.y); sn = sat(sn);
  // Frost follows the windward grooves before it covers the entire trunk.
  float frost = sn*(1.-sn)*4.*smoothstep(.28,.65,m);
  c *= .82 + .32*g;
  c = mix(c, vec3(.50,.59,.69), frost*.68);
  return mix(c, vec3(.84, .87, .91), sn*.95); }
// a tree is a cloud of thin things: light wraps round it, shines through the edges and gets lost inside. ao is already in the colour. leak: sunlight that finds a way through the outer twigs although the shadow map says no
vec3 leafLit(vec3 N, vec3 V, vec3 alb, float ao, float sv, vec3 am, float leak){ float nl = dot(N, uSun), w = sat((nl + .38)/1.38); return alb*(uSunCol*sv*w*mix(.50, 1., ao)/PI + am) + thru(alb)*uSunCol*(glow(dot(V, uSun), nl)*(sv*.65 + leak*.35)/PI); }
`;
export const BAND = WIND + /* glsl */`uniform vec4 uBand; // the two distances where one level dissolves into the next: from, to, from, to
vec2 bands(float d){ return 1. - vec2(smoothstep(uBand.x, uBand.y, d), smoothstep(uBand.z, uBand.w, d)); }
// b: the foot of the tree, h: its size in metres, y and reach: how far up and how far out on a branch, in tree heights, ph: which branch.
// A tree is a heavy pole. It leans some time after the gust has come, a little too far, and swings in its own time: 1.3 s at 6 m, 3 s at 18 m (f = .095 + 3.43 DBH/H^2, Moore and Maguire 2004). What it felt a moment ago is the pattern a little further downwind
vec2 sway(vec3 b, float y, float reach, float ph, float h){ float t = uTime, U = length(uWind), T = .5 + .135*h, run = 1.5*U*T/640.; vec2 d = U > .01 ? uWind/U : vec2(.8, .6), s = vec2(-d.y, d.x), q = vec2(dot(b.xz, vec2(.8, .6)), dot(b.xz, vec2(-.6, .8)))/640.; vec4 m = windMap(b.xz); float k = U*tall(h*.7, m.w);
  vec3 v = k*(m.x + m.z*vec3(textureLod(uGustT, q - uGust.xy + vec2(run*.2, 0.), 0.).r, textureLod(uGustT, q - uGust.xy + vec2(run*.7, 0.), 0.).r, textureLod(uGustT, q - uGust.xy, 0.).r + .35*textureLod(uGustT, q*3.7 - uGust.zw, 0.).r)), F = v*abs(v)*.00042; float a = F.x + .35*(F.x - F.y), sw = k*k*.0007*m.z*(abs(m.x) + .3), f = 6.2832/T; a += sw*sin(t*f + b.x*.7 + b.z*.9); a /= 1. + 2.5*abs(a);
  float e = abs(v.z)*(.4 + .6*y); return (d*a + s*(m.y*a + sw*.5*sin(t*f*.83 + b.z*.6)))*y*y + reach*(d*min(e*v.z*.0011, .09) + (d*sin(t*5.1 + ph*3. + b.x) + s*sin(t*6.3 + ph*5. + b.z))*min(e*.0045, .05)); }
`;
// the common light model, usable per corner of a card
export const LIGHT_V = LIGHT.replace(/gl_FragCoord/g, 'vec4(iA.xzxz)').replace(/dFdx|dFdy/g, '0.*');
