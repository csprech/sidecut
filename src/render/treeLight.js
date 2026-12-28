// The colours and the light of the trees, shared by every level of detail so that they agree.
import { LIGHT } from './shaders.js'; import { WIND } from '../wind.js';
import { TILES, ROWS as BROWS } from './boughs.js';
export const COLS = 16, LINES = 4, MAXV = 8; // the sheet of tree pictures: eight kinds from eight sides

export const LEAF = /* glsl */`
uniform sampler2D tB, tS; uniform float uSnowLoad;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }
vec2 tileUV(vec2 uv, float kind){ kind = floor(kind + .5); return (vec2(mod(kind, ${TILES}.), floor(kind/${TILES}. + .01)) + clamp(uv, .006, .994))/vec2(${TILES}., ${BROWS}.); }
bool thin(float k){ return k > 6.5 || abs(k - 4.5) < .8; }
// colour and cover of a branch, with the snow that lies on it. sl: slope of that snow
vec4 leaf(vec2 uv, float kind, float ao, float seed, bool top, float flat_, out vec2 sl, out float sn){ vec2 t = tileUV(uv, kind); vec4 b = texture2D(tB, t, thin(kind) ? -1. : -.3); vec3 s = texture2D(tS, t).rgb; float load = uSnowLoad + (seed - .5)*.22 + (ao - .75)*.28 - (1. - flat_)*.34;
  vec3 needle = kind < 1.5 ? vec3(.034, .054, .029) : kind < 2.5 ? vec3(.030, .055, .037) : kind < 3.5 ? vec3(.052, .070, .028) : vec3(.038, .058, .030), wood = kind > 6.5 ? vec3(.17, .15, .135) : kind > 5.5 ? vec3(.075, .056, .042) : kind > 4.5 ? vec3(.098, .078, .072) : kind > 3.5 ? vec3(.185, .125, .072) : vec3(.075, .056, .042);
  vec3 c = mix(needle*(.38 + 1.5*b.r), wood*(.55 + .9*b.r), sat(b.g)); sn = top ? smoothstep(-.05, .11, b.b - (1. - load)) : .10*smoothstep(.55, 1., load)*b.r; sl = (s.rg - .5)*sn; c = mix(c*s.b, vec3(.84, .87, .91), sn*.96); return vec4(c, max(b.a, top ? sn*smoothstep(.02, .2, b.b) : 0.)); }
vec3 bark(vec2 uv, float kind, vec3 N, vec3 wd, float seed, out float sn){ float n = texture2D(uNoise, vec2(uv.x*.55 + seed, uv.y*1.1)).r, m = texture2D(uNoise, vec2(uv.x*2.1 + seed, uv.y*7.)).r, g = smoothstep(.30, .62, m*.6 + n*.4); vec3 c;
  if (kind > 9.5 && kind < 10.5){ float l = texture2D(uNoise, vec2(uv.x*.22 + seed*3., uv.y*9.)).r; c = mix(vec3(.50, .47, .41), vec3(.62, .60, .55), n); c = mix(c, vec3(.055, .05, .048), smoothstep(.60, .68, l)*.9); c = mix(c, vec3(.10, .085, .075), smoothstep(.10, .0, uv.y)*.7); }
  else if (kind > 10.5) c = mix(vec3(.15, .14, .13), vec3(.27, .255, .24), g); else if (kind > 8.5) c = mix(vec3(.075, .045, .03), mix(vec3(.20, .125, .080), vec3(.27, .145, .075), smoothstep(.1, .5, uv.y)), g); else c = mix(vec3(.045, .036, .030), vec3(.135, .110, .092), g);
  sn = smoothstep(.62, .80, dot(N, wd)*.5 + .42 + (n - .5)*.7 + (uSnowLoad - .8)*.55) + smoothstep(.55, .85, N.y); sn = sat(sn);
  // Frost follows the windward grooves before it covers the entire trunk.
  float frost = sn*(1.-sn)*4.*smoothstep(.28,.65,m);
  c *= .82 + .32*g;
  c = mix(c, vec3(.50,.59,.69), frost*.68);
  return mix(c, vec3(.84, .87, .91), sn*.95); }
// a tree is a cloud of thin things: light wraps round it, shines through the edges and gets lost inside. ao is already in the colour
vec3 leafLit(vec3 N, vec3 V, vec3 alb, float ao, float sv, vec3 am){ float nl = dot(N, uSun), w = sat((nl + .38)/1.38), t = pow(sat(dot(-V, uSun)), 4.)*sat(1. - nl); return alb*(uSunCol*sv*(w + t*.55)*mix(.50, 1., ao)/PI + am); }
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
