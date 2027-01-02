// Terrain rendering: quadtree LOD displaced on the GPU, height/normal/surface textures, heightfield global illumination and snow tracks.
import * as THREE from 'three';
import { G, use, material, fsq, pass, rt, ROCKS } from './shaders.js'; import { Wide, uWide, GROUND_H, WIDE_F, EDGE } from './wide.js'; import { FLUTES } from './flutes.js';
import { SnowMaps, Marks, TRACKS, SNOWMAP, SNOWLOOK, snowMaps, early } from './snow.js'; import { Field } from './gi.js';
import { WOODS_V, WOODS_F, uWoods } from './farWoods.js'; import { SHORE } from './water.js'; import { GLACIER, ICE } from './icefield.js'; import { BLOCKS } from '../blocks.js';
import { PW, PH, MN, FN } from '../terrain.js'; import { W as COMB_W } from '../comb.js';
import { clamp, smooth } from '../util.js'; import { Quads } from './quads.js'; import { SNAKES, LAND_WIND } from './skim.js';

const GRID = 32, ROOT = 65536, MAXN = 3000;
const f32tex = (data, w, h) => { const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.FloatType); t.internalFormat = 'R32F'; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

const VERT = /* glsl */`
attribute vec4 iNode; uniform vec4 uLod; uniform vec3 uEye; uniform vec2 uFoc; uniform vec4 uWater, uPipes[8]; uniform sampler2D uPath, uWindM; varying vec3 vP; varying float vD, vPath; varying vec2 vWm;
${GROUND_H}
${TRACKS}
${WOODS_V}${LAND_WIND}void main(){ vec2 g = position.xz, w = iNode.xy + g*iNode.z; float r = iNode.w; float h0 = uLod.y;
  float d = min(distance(vec3(w.x, h0, w.y), uEye), distance(w, uFoc)); float k = clamp((d/r - .72)/.24, 0., 1.);
  vec2 q = g*${GRID}.; g = q - fract(q*.5)*2.*k; w = iNode.xy + g/${GRID}.*iNode.z;
  // The far corner of a square can lie next to one four times its size. Its points then melt together once more, or sky showed through a slit between the two
  float k2 = clamp((min(distance(vec3(w.x, h0, w.y), uEye), distance(w, uFoc))/r*.5 - .72)/.24, 0., 1.); g = (g - fract(g*.25)*4.*k2)/${GRID}.; w = iNode.xy + g*iNode.z; float h = groundH(w); d = length(vec3(w.x, h, w.y) - uEye);
  if (uLod.x > .5 && d < 40.) h += trkH(trkL(w, iNode.z/${GRID}.*.76*exp2(k + k2)))*smoothstep(40., 25., d);
  for (int i = 0; i < 8; i += 2){ vec4 a = uPipes[i], b = uPipes[i + 1]; vec2 q = w - a.xy; float v = q.x*a.w - q.y*a.z; if (abs(q.x*a.z + q.y*a.w) < b.x) h -= b.z*smoothstep(.3, 3.5, min(v, b.y - v)); } // the flat of a halfpipe lies exactly on the ground. There the ground dives away, or it would show through in patches
  if (uWater.w > .5 && h < uWater.x) h -= (uWater.x - h)*min(d*.002, 40.); // far away the floor of the sea sinks, or it would shimmer through
  vP = vec3(w.x, h, w.y); vD = d; vWood = woodAt(w); vPath = textureLod(uPath, vec2((w.y - uAt.y + 1024.)/2048., (w.x - uAt.x + 512.)/1024.), 0.).r; vWm = landWind(w); gl_Position = projectionMatrix*(viewMatrix*vec4(vP, 1.)); }`;

export const FRAG = /* glsl */`
varying vec3 vP; varying float vD, vPath; varying vec2 vWm; uniform sampler2D uPlayN, uSurf, uGustT; uniform float uTreeLine, uForest, uBrushOn, uSnowLoad; uniform vec3 uBrush; uniform vec2 uWind; uniform vec4 uWater, uGust;
${ROCKS}${SNOWMAP}${SNOWLOOK}${WOODS_F}${WIDE_F}
// Short-range loss of skylight under the boots and the tilted base.
uniform vec3 uContact[7];
float bootShade(vec3 p, vec3 ankle, vec3 toe){
  vec3 a = p - ankle, v = toe - ankle;
  a -= v*clamp(dot(a,v)/max(dot(v,v), .001), -.18, 1.12);
  return 1. - smoothstep(.035, .21, length(a));
}
float contactShade(vec3 p){
  vec3 b = p - uContact[0], a = p - uContact[3];
  if (min(dot(a,a), dot(b,b)) > 4.) return 1.;
  vec3 f = uContact[1], w = cross(f, uContact[2]);
  b -= f*clamp(dot(b,f), -.66, .66) + w*clamp(dot(b,w), -.116, .116);
  float deck = 1. - smoothstep(.01, .19, length(b));
  float boots = max(bootShade(p,uContact[3],uContact[4]), bootShade(p,uContact[5],uContact[6]));
  return 1. - max(.52*deck, .43*boots);
}
float ns(vec2 p){ return texture2D(uNoise, p).r; }
${SNAKES}// The surface is laid out flat to draw on it. Seen from above, snow on a steep face would be drawn out down the slope, so there it is laid out in the plane of the face: one of sixteen round the mountain, 50 degrees steep.
// fA runs across the slope, fB up it, fN out of it, sP is the place on that plane in metres. Where the mountain bends from one plane to the next every pixel takes one of the two, by the noise that frames adding up turn into a soft change (after I. Quilez, Biplanar Mapping, 2020, and stochastic tiling)
vec3 fA = vec3(1., 0., 0.), fB = vec3(0., 0., 1.), fN = vec3(0., 1., 0.); vec2 sP; float steep = 0.;
void layOut(vec3 P, vec3 pX, vec3 pY, vec2 g, float groomed){ float t = length(g);
  #ifdef MIP
  float j = ign();
  #else
  float j = .5;
  #endif
  sP = P.xz; if (smoothstep(.30, .50, t)*(1. - smoothstep(.05, .4, groomed)) > j){ float a = atan(g.y, g.x)*2.54647909, f = fract(a); a = (floor(a) + step(fract(j*4. + .3), smoothstep(.34, .66, f)))*.39269908; vec2 u = vec2(cos(a), sin(a)); fA = vec3(-u.y, 0., u.x); fB = vec3(u.x*.643, .766, u.y*.643); fN = vec3(-u.x*.766, .643, -u.y*.766);
    sP = vec2(dot(P, fA), dot(P, fB)) + a*7.3; vec2 w = normalize(vec2(dot(vec3(.8, 0., .6), fA), dot(vec3(.8, 0., .6), fB))); RW = mat2(w.x, -w.y, w.y, w.x); steep = 1.; }
  gX = vec2(dot(pX, fA), dot(pX, fB)); gY = vec2(dot(pY, fA), dot(pY, fB)); }
${SHORE}${GLACIER}void main(){ if (uWater.w > .5 && vP.y < uWater.x - 3.){ gl_FragColor = vec4(0., 0., 0., 1.); return; } vec3 P = vP, V = normalize(uCam - P); float d = vD, edge = min(512. - abs(P.x - uAt.x), 1024. - abs(P.z - uAt.y)), away = max(abs(P.x - uAt.x), abs(P.z - uAt.y)); vec3 pX = dFdx(P), pY = dFdy(P); vec2 g = vec2(0.), gb; vec4 pb = vec4(0.); bool play = inPlay(P.xz); Wide wl;
  if (edge < 26.){ wl = wideAt(P, pX, pY); if (away > 1950.){ gl_FragColor = vec4(applyFog(wideLit(wl, P, V, d, vWood.rgb), P), 1.); return; } g = -wl.N.xz/wl.N.y; } gb = g; vec4 pn = vec4(0., 0., -1., 0.); if (edge > 2.){ float e = smoothstep(2., 26., edge); pn = texture2D(uPlayN, playUV(P.xz)); pb = textureLod(uPlayN, playUV(P.xz), 3.); g = mix(g, pn.rg, e); gb = mix(gb, pb.rg, e); }
  float bare = play ? pn.b : -1.; vec3 Nm = normalize(vec3(-g.x, 1., -g.y)), N = Nm; float slope = length(g);
  vec4 sf = play ? texture2D(uSurf, playUV(P.xz)) : vec4(0., .7, 0., 0.); float ab = 0.; if (uGlacier.x > .01){ ab = sf.a; sf.a = 0.; } /* no trees on a glacier: here the shade of the crowns says how deep in a crevasse this is */ layOut(P, pX, pY, gb, sf.r);
  // rock breaks through where it is too steep to hold snow
  vec4 tn3 = textureGrad(uNoise, sP*.13, gX*.13, gY*.13); vec4 tn1 = texture2D(uNoise, P.xz*.0031), tn2 = texture2D(uNoise, P.xz*.021 + .3); float n1 = tn1.r, n2 = tn2.r, n3 = tn3.r; float rk = 0.; vec3 alb = vec3(0.); float far = smoothstep(40., 260., d);
  if (!play || edge < 60.){ float wild = play ? smoothstep(60., 10., edge) : 1.; vec2 dg = vec2(ns(P.xz*.0072) - ns(P.xz*.0072 + vec2(.004, 0.)), ns(P.xz*.0072 + .5) - ns(P.xz*.0072 + vec2(.5, .504)))*3.2; N = normalize(Nm + vec3(dg.x, 0., dg.y)*wild*(.25 + slope*.6)); }
  float st = slope + (n1 - .5)*.5 + (n2 - .5)*.45 + (n3 - .5)*.2; float eSp = mix(.032, .072, far), bm = bare; if (bare > -.5 && bare + pb.b > .01){ float ex = length(pX), ey = length(pY); bm = bkBare(bare, pb.b, bkAt(P, ns(P.xz*.031 + P.y*.017), ns(P.xz*.083 - P.y*.047 + .19)), n2, ns(P.xz*.083 - P.y*.047 + .19), .4*(max(ex, ey) + sqrt(ex*ey))); } rk = smoothstep(play ? .98 : .72, play ? 1.18 : .90, st - (play ? .5*smoothstep(75., 22., abs(P.x - vPath)) : 0.))*(1. - sf.r); if (bare > -.5) rk = mix(rk, smoothstep(.50 - eSp, .50 + eSp, bm)*(1. - sf.r), smoothstep(6., 40., edge)); if (!play) rk = smoothstep(.45, .56, wl.rock + (n2 - .5)*.28 + (n3 - .5)*.22);
  // forest carpet beyond the instanced trees
  #ifdef MT_NEED
  if (rk > .02) rockLit(P, Nm, V, d, 1., vec3(0.), 0., 0.);
  #else
  float fo = play ? 0. : sat(wl.wood*1.1 + (n1*.25 + n2*.40 + n3*.35 - .5)*2.6*wl.wood*(1.15 - wl.wood))*(1. - rk*.8);
  float ice = 0., gully = 0., lap = 0.; Snow sn; sn.s = sn.g = vec2(0.); sn.ao = sn.fluff = sn.dim = sn.glaze = 1.; sn.pack = sn.dep = sn.hard = 0.; sn.grain = .5; sn.sh = vec3(1.);
  float fresh = uWx.x, groom = sf.r*smoothstep(.95, .6, slope), wild = 1. - sf.r;
  if (d < 900. && slope < 1.05){ // long low drifts (10 to 30 m) and broader wind pillows (40 to 80 m) lying across the wind. Flutings down steep faces are in the normal map already (flutes.js)
    vec2 wp = WIND*P.xz*vec2(.009, .0034) + 2.; float h0 = textureLod(uNoise, wp, 3.2).r; vec2 dr = vec2(textureLod(uNoise, wp + vec2(.016, 0.), 3.2).r - h0, textureLod(uNoise, wp + vec2(0., .016), 3.2).r - h0)/.016*vec2(.009, .0034);
    vec2 wp2 = WIND*P.xz*vec2(.0032, .0016) + vec2(4.7, 1.3); float h2 = textureLod(uNoise, wp2, 3.5).r; dr += vec2(textureLod(uNoise, wp2 + vec2(.014, 0.), 3.5).r - h2, textureLod(uNoise, wp2 + vec2(0., .014), 3.5).r - h2)/.014*vec2(.0032, .0016)*.72;
    N = normalize(N - vec3(dr*WIND, 0.).xzy*(1.05 - .55*sf.r)*smoothstep(1.05, .52, slope)*smoothstep(900., 180., d)*(.35 + .65*smoothstep(6., 42., d)));
    // the same two looks at the noise that place the rock also hold the shape of real snow: once with features from a hand to a few steps wide, once from a room to a house. Without them a slope beyond the nearest marks is a sheet of paper. A machine levels nearly all of the small ones
    vec2 mid = (tn2.gb*2. - 1.)*(1.9 - 1.75*sf.r)*smoothstep(3., 17., d)*smoothstep(430., 90., d) + (tn1.gb*2. - 1.)*(1.8 - 1.3*sf.r)*smoothstep(45., 200., d); N = normalize(N - vec3(mid.x, 0., mid.y)*smoothstep(1.05, .60, slope)*smoothstep(900., 520., d)*(1. - .35*fresh)); }
  vec3 Gn = N, tint = vec3(1.); if (d < 420. && rk < .99){ // the surface itself. On the run: what the groomer left, worn away where people ride. Beside it: what wind and sun made of the last snowfall
    Way way = straight(P.xz); if (sf.r > .004) way = wayAt(P.xz); vec3 wr = wornAt(P.xz, way.q.x); float worn = wr.x, z1 = wr.y, z2 = wr.z, old = 1. - fresh, fade = smoothstep(420., 200., d);
    #if SNOW_MARCH > 0
    if (wild > .02 && play){ vec2 e = vec2(9./1024., 9./2048.), u = playUV(P.xz); lap = (texture2D(uPlayN, u + vec2(e.x, 0.)).r - texture2D(uPlayN, u - vec2(e.x, 0.)).r + texture2D(uPlayN, u + vec2(0., e.y)).g - texture2D(uPlayN, u - vec2(0., e.y)).g)/18.; }
    #endif
    // bent outward and facing the wind, the ground is blown hard; in the hollows the snow collects; steep concave gullies collect water ice
    float hollow = smoothstep(.0, .02, lap), deep = smoothstep(.42, .80, sf.g + .15*hollow), expo = sat(smoothstep(.002, .022, -lap) + .5*smoothstep(.12, .45, dot(g, vec2(.8, .6))) - .6*hollow), sunny = smoothstep(.55, .85, dot(Nm, uSun));
    gully = smoothstep(.003, .024, lap)*smoothstep(.48, .85, slope)*wild*(bare > -.5 ? smoothstep(.03, .28, pb.b) : .7*smoothstep(.80, 1.1, length(gb))); /* water runs and freezes only where there is rock */
    ice = sat(iceAt(P.xz, z2, sf.b*mix(.45, .32*expo, wild))*old*(1. - .82*deep) + gully*(1. - sunny*.55)*.55*old); Kind k; k.lane = 1.; k.ice = ice; k.cord = groom*(1. - worn*.55)*(1. - fresh*.85)*(1. - ice*.9); k.wind = wild*old*(1. - ice)*(1. - .75*uForest*smoothstep(uTreeLine + 60., uTreeLine - 160., P.y))*sat(expo*1.4*(1. - .35*deep) + (1. - deep)*smoothstep(.46, .62, z1)*.8); k.crust = wild*old*(1. - k.wind)*(1. - deep)*sunny*smoothstep(.56, .44, z2); k.pow = max(wild*(1. - max(k.wind, k.crust)), fresh*.8);
    k.tracks = (groom*worn + wild*(1. - .92*deep)*smoothstep(.52, .66, z1)*.5)*old*fade; k.skied = groom*worn*(.10 + .45*smoothstep(.40, .70, z2 + .15*sf.b))*old*fade; k.loose = (groom*(.012 + worn*.05) + wild*.02*(1. - deep))*(1. - ice) + sf.a*.75*smoothstep(.38, .62, n3) + smoothstep(.55, .85, slope)*.22*smoothstep(.4, .65, n3)*mix(1., .4, max(deep, fresh)); k.sel = vec2(smoothstep(.35, .65, z2), smoothstep(.65, .35, z2)); k.sel /= max(max(k.sel.x, k.sel.y), .5);
    k.wind *= (1. + .30*pn.a*smoothstep(.95, .45, slope))*mix(1., .32 + .35*smoothstep(.40, .65, z2*.5 + n1*.5), smoothstep(.55, 1.0, slope)); k.loose += max(-pn.a, 0.)*.20*wild*smoothstep(.35, .62, n3); k.sluff = wild*(1. - rk)*smoothstep(.62, .95, slope)*sat(smoothstep(.3, .52, z1*.6 + n1*.4) - pn.a*.35)*(1. - .6*k.wind)*(1. - ice)*(1. - .5*fresh)*fade; vec3 Lt = steep > .5 ? vec3(dot(uSun, fA), dot(uSun, fB), dot(uSun, Nm)) : vec3(uSun.xz - Nm.xz*dot(uSun, Nm)/max(Nm.y, .3), dot(uSun, Nm)); if (steep > .5) way = straight(sP); sn = snowAt(P.xz, mat2(fA.xz, fB.xz), sP, way, sf.r > .5 && steep < .5, k, Lt, d);
    vec2 sl = sn.s*fade + (tn3.gb*2. - 1.)*wild*(1. - .65*fresh)*.16*smoothstep(180., 28., d)*smoothstep(2., 9., d); Gn = normalize(N - fA*(sl.x + sn.g.x) - fB*(sl.y + sn.g.y)); N = normalize(N - fA*sl.x - fB*sl.y);
    ice *= 1. - .6*sn.pack; tint = mix(vec3(1.), vec3(.925, .952, .975), sat(sn.hard*.85 + sn.pack*.3)); tint *= (.985 + .03*n3)*mix(vec3(.968, .984, 1.), vec3(1.012, 1.002, .984), smoothstep(.34, .66, n2*.6 + n1*.4)); }
  ice *= .35 + .65*sn.glaze; tint = mix(tint, vec3(.80, .85, .885), ice*.85); float ao = sn.ao*(1. - sf.a*.45)*(1. + .18*pn.a*(1. - .5*sf.r)), sv = sunVis(P, Nm)*turn(Nm)*sn.dim; if (sf.a > 0.) sv *= 1. - sf.a*.72*smoothstep(150., 330., d);
  vec3 amb = snowAmb(P, Nm, N);
  sn.ao = ao * contactShade(P); vec3 Hh = normalize(V + uSun), c = snowShade(P, N, Gn, Nm, V, d, sv, amb, sn, tint, ice, sP, vec3(vec2(dot(Hh, fA), dot(Hh, fB))/max(dot(Hh, fN), .05) - vec2(dot(N, fA), dot(N, fB))/max(dot(N, fN), .2), 1.));
  if (bm > .26 && rk < .98 && bare > -.5 && d < 240.){ // wind and warm rock keep a gap open at the foot of a wall. Above a rock the snow lies right against it. The gap is narrow and blue like any hole in snow: a wide grey one looked like dirt
    vec2 u = playUV(P.xz), e = vec2(1.5/1024., 1.5/2048.), r = vec2(textureLod(uPlayN, u + vec2(e.x, 0.), 0.).b - textureLod(uPlayN, u - vec2(e.x, 0.), 0.).b, textureLod(uPlayN, u + vec2(0., e.y), 0.).b - textureLod(uPlayN, u - vec2(0., e.y), 0.).b); c *= mix(vec3(1.), vec3(.50, .61, .77), smoothstep(.26, .47, bm)*(.02 + .66*smoothstep(-.1, .5, dot(r, g)/max(slope, .3)))*(1. - .45*sv)*smoothstep(240., 60., d)); }
  bool sea = uWater.y > 0. && P.y < uWater.x + uWater.y*2.2 + .3 && P.y > uWater.x - 1.; if (rk > .002 || sea){ vec3 k = rockLit(P, Nm, V, d, sv, amb, (1. - rk)*.28, gully); if (rk > .002) c = mix(c, k*mix(vec3(.60, .62, .66), vec3(1.), max(smoothstep(.45, 1., slope), smoothstep(90., 240., d))), rk); } /* a slab that lies flat among the snow is wet with what melts beside it, and wet stone is dark. A wall drains */ /* one call for the hill and the shore: a second one doubles the time the driver needs to build this shader */
  if (uGlacier.x > .01) c = glacier(c, rk, ab, P, Nm, V, d, sv, amb);
  if (sea) c = shore(c, rk, bare, P, Nm, V, d, sv, amb);
  if (fo > .01) c = woodGround(c, fo, P, V, Nm, sv, amb, n2, n3);
  if (uWx.y > .01 && d < 520.){ // snow running along the ground where the wind is strong enough to lift it: thin snakes at first, in a gust a closed sheet. By them you see the gust coming
    vec2 q = WIND*P.xz, go = WIND*uWindO; float k = running(P.xz, g, -lap*15. + .25*pn.a, groom, vWm)*(1. - rk*.6)*smoothstep(520., 160., d);
    if (k > .004){ vec2 w = waver(q, go); float lo = .78 - .78*k, hi = lo + .42 + .5*k, m = smoothstep(lo, hi, strands(q, go, w)), sh = m, wide = smoothstep(60., 240., d), off = smoothstep(8., 45., d), tau = (.08 + .32*k)*mix(.4, 1., off), mu = sat(dot(-V, uSun)), sl = sat(dot(Nm, uSun));
#if SNOW_MARCH > 0
      if (d < 130.){ sh = smoothstep(lo, hi, strands(q + WIND*uSun.xz/max(uSun.y, .22)*.35, go, w)); if (d < 40.) m *= mix(1., .4 + 1.2*ns(vec2((q.x - go.x*1.25)*.05, (q.y - go.y*1.25 + w.y)*.9)), smoothstep(40., 14., d)); } // its shadow lies beside it. Close by you see the threads it is made of
#endif
      m = mix(m, k*.8, wide); sh = mix(sh, k*.8, wide); c = mix(c*(1. - mix(.14, .36, off)*sh*tau*sv*smoothstep(0., .2, sl)), uSunCol*sv*(.085 + .24*sl + .62*pow(mu, 5.)) + amb*1.05, .92*(1. - exp(-m*tau/max(dot(V, Nm), .07)))); } }
  if (away > 1400. && !play) c = mix(c, wideLit(wl, P, V, d, vWood.rgb), smoothstep(1400., 1900., away));
  c = applyFog(c, P); if (uBrushOn > .5){ float bd = length(P.xz - uBrush.xy)/uBrush.z; float ring = smoothstep(.035, .0, abs(bd - 1.)) + smoothstep(1., 0., bd)*.12; c = mix(c, vec3(9., 2.4, .3), ring*.75); }
  gl_FragColor = vec4(c, 1.);
  #endif
}`;

// The same text with some parts replaced: [from here, this instead, up to there]. Without an end only the words themselves, with null all the rest
export const swap = (s, L) => L.reduce((s, [a, b, end]) => { const i = s.indexOf(a), j = end ? s.indexOf(end, i) : i; if (i < 0 || j < 0) throw new Error('the ground has changed: ' + (i < 0 ? a : end)); return end === null ? s.slice(0, i) + b : end ? s.slice(0, i) + b + s.slice(j) : s.split(a).join(b); }, s);
// Most of what is in view is snow and nothing else. The squares of which that is certain (quads.js) are drawn with this: the same picture to the last dot, without everything a card has to keep ready for rock, water, glaciers, woods and the edge of the field.
// Among rocks no square is certain, but most of its dots still are. So these squares are drawn twice: first with `holes`, the same short shader, which leaves out every dot where something else may show, then with the long one. By then the depth of the snow is there, and the card throws those dots away before it works on them: the long shader only fills the holes. Up to 26 metres from the edge of the field that holds: from there on the land around it is mixed in
const DRY = () => swap([SHORE, GLACIER].reduce((s, a) => s.replace(a, () => ''), FRAG), [['if (rk > .002 || sea){', 'if (rk > .002){ '], ['if (uGlacier.x > .01) c = glacier(', '', 'if (sea) c = shore('], ['if (sea) c = shore(', '', 'if (fo > .01) c = woodGround('], ['if (uGlacier.x > .01){ ab', '', 'layOut(P, pX']]); // most places have neither a glacier nor a shore. What draws those takes the driver a quarter of the time the whole shader takes
const SNOW_ONLY = holes => swap([[ROCKS, holes ? 'uniform vec4 uRockP, uRockS;' + BLOCKS : ''], [WOODS_F, ''], [WIDE_F, ''], [SHORE, ''], [GLACIER, holes ? ICE : 'uniform vec4 uGlacier;\n']].reduce((s, [a, b]) => s.replace(a, () => b), FRAG), [
  ['if (uWater.w > .5 && vP.y < uWater.x - 3.){', '', 'vec3 P = vP, V'], ['vec2 g = vec2(0.), gb;', 'const bool play = true; vec4 pn = texture2D(uPlayN, playUV(P.xz)), pb = textureLod(uPlayN, playUV(P.xz), 3.); vec2 g = pn.rg, gb = pb.rg;\n  ', 'float bare = play'],
  ...holes ? [] : [['float ab = 0.; if (uGlacier', 'if (uGlacier.x > .01) sf.a = 0.; ', 'layOut(P, pX']], ...holes ? [] : [['if (!play || edge < 60.){ float wild', '', 'float st = slope']],
  holes ? ['if (!play) rk = smoothstep(.45', 'if (edge < 26. || rk > 0. || bm > .26 || (uWater.w > .5 || uWater.y > 0.) && P.y < uWater.x + uWater.y*2.2 + .3 || uGlacier.x > .01 && iceWall(ab, P, length(Nm.xz)/max(Nm.y, .05)) >= .01) discard; rk = 0.;\n  ', '// forest carpet'] : ['float st = slope', 'const float bm = 0.;\n  ', '// forest carpet'], ['#ifdef MT_NEED', '', 'float fo = play'], ['float fo = play', '', 'float ice = 0.'],
  ['if (bm > .26', '', 'if (uWx.y > .01 && d < 520.){'], ['if (away > 1400. && !play)', '', 'c = applyFog(c, P);'], ['gl_FragColor = vec4(c, 1.);\n  #endif', 'gl_FragColor = vec4(c, 1.);'],
]);

// The ground's shader takes the driver longer than all others: 10 s where the game has never run. So it is asked for before anything else, through a stand-in, and is ready when the rest is. Throw the stand-in away once the ground itself has been built
let full = false; export function groundSoon(r, cam, wet) {
  full = wet; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)); g.setAttribute('iNode', new THREE.InstancedBufferAttribute(new Float32Array(4), 4)); const L = [wet ? FRAG : DRY(), SNOW_ONLY()].map(frag => material({ vert: VERT, frag })), s = new THREE.Scene(), t = rt(4, 4), was = r.getRenderTarget(); for (const m of L) s.add(new THREE.Mesh(g, m)); r.setRenderTarget(t); r.compile(s, cam); r.setRenderTarget(was); const end = () => { if (L.some(m => { const p = r.properties.get(m).currentProgram; return p && !p.isReady(); })) return setTimeout(end, 200); /* a shader the driver is still working on must not be thrown away */ for (const m of L) m.dispose(); g.dispose(); t.dispose(); }; return end;
}
export class Ground {
  constructor(renderer, scene) {
    this.r = renderer; this.bounds = this.tree = new Quads(ROOT, MAXN, EDGE); this.lodK = 2.6; this.leaf = 16; this.detail = 1; this.frame = 0;
    const g = new THREE.InstancedBufferGeometry(), v = [], ix = []; for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) v.push(i / GRID, 0, j / GRID);
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * (GRID + 1) + i, b = a + 1, c = a + GRID + 1, d = c + 1; (i + j) & 1 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); this.nodes = new THREE.InstancedBufferAttribute(new Float32Array(4 * MAXN), 4); this.nodes.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iNode', this.nodes);
    this.foc = new THREE.Vector3(1e6, 0, 1e6); this.near = 1; this.uFoc = { value: new THREE.Vector2(1e6, 1e6) }; this.stamps = new Marks(renderer); this.maps = new SnowMaps(renderer, this.stamps); this.uLod = { value: new THREE.Vector4(1, 0, 0, 0) }; this.uEye = { value: new THREE.Vector3() }; this.uBrush = { value: new THREE.Vector3(0, 0, 10) }; this.uBrushOn = { value: 0 };
    const vu = { ...use('uPlayH', 'uMidH', 'uSkirt', 'uTrack', 'uTrackO', 'uTrkF', 'uFine', 'uFineO', 'uPath', 'uWindM', 'uWater', 'uPond', 'uPipes'), ...uWoods, uWideH: uWide.uWideH, uLod: this.uLod, uEye: this.uEye, uFoc: this.uFoc };
    this.contact = Array.from({ length: 7 }, () => new THREE.Vector3(0, -1e6, 0));
    const all = { uContact: { value: this.contact }, ...vu, ...snowMaps(), ...uWide, uPix: G.uPix, ...use('uPlayN', 'uSurf', 'uRockM', 'uTreeLine', 'uForest', 'uSnowLoad', 'uRockTint', 'uRockA', 'uRockB', 'uRockP', 'uRockS', 'uRockW', 'uWind', 'uGust', 'uGustT', 'uGlacier'), uBrush: this.uBrush, uBrushOn: this.uBrushOn }; this.mat = material({ vert: VERT, frag: FRAG, uniforms: all }); this.dryMat = material({ vert: VERT, frag: DRY(), uniforms: all }); this.snowMat = material({ vert: VERT, frag: SNOW_ONLY(), uniforms: all }); this.holeMat = material({ vert: VERT, frag: SNOW_ONLY(true), uniforms: all }); this.mat.depthFunc = this.dryMat.depthFunc = THREE.LessDepth; /* not where the snow is already */
    this.mesh = new THREE.Mesh(g, this.dryMat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -5; scene.add(this.mesh);
    for (const [k, mat, order] of [['snow', this.snowMat, -5.5], ['hole', this.holeMat, -5.25]]) { const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', g.attributes.position); q.setIndex(g.index); const a = this[k + 'Nodes'] = new THREE.InstancedBufferAttribute(new Float32Array(4 * MAXN), 4); a.setUsage(THREE.DynamicDrawUsage); q.setAttribute('iNode', a); q.instanceCount = 0; const m = this[k] = new THREE.Mesh(q, mat); m.frustumCulled = false; m.renderOrder = order; m.userData.still = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; scene.add(m); } // the squares with nothing but snow, and the snow in those with something else
    this.hole.visible = false; this.hole.userData.late = true; // it only saves time, so it is built once the game runs: see later() in firstDraw.js
    this.depthMat = new THREE.ShaderMaterial({ vertexShader: 'precision highp float;' + VERT, fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }', uniforms: vu, side: THREE.DoubleSide }); this.mesh.userData.depth = this.depthMat; early.flat.push(this.dryMat, this.snowMat, this.depthMat);
    // derived textures
    const mip = { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 };
    this.nPlay = rt(PW, PH, mip); this.nMid = rt(MN, MN, mip); this.nFar = rt(FN, FN, mip); G.uPlayN.value = this.nPlay.texture; G.uMidN.value = this.nMid.texture; G.uFarN.value = this.nFar.texture;
    this.fl = rt(PW, PH, { type: THREE.UnsignedByteType }); this.mFl = fsq(FLUTES, { h: { value: null }, rk: { value: null }, uNoise: G.uNoise, on: { value: 0 } }); this.nm = fsq(`uniform highp sampler2D h; uniform sampler2D rk, fl; uniform float fo; uniform ivec2 s; uniform float c, on; float a(ivec2 p){ return texelFetch(h, clamp(p, ivec2(0), s - 1), 0).r; }
      void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec3 w = vec3(1., 4., 1.)/6.; float x = 0., z = 0.; for (int j = -1; j <= 1; j++){ x += w[j + 1]*(a(p + ivec2(1, j)) - a(p + ivec2(-1, j))); z += w[j + 1]*(a(p + ivec2(j, 1)) - a(p + ivec2(j, -1))); } gl_FragColor = vec4(x, z, 0., 1.)/(2.*c); gl_FragColor.b = on > .5 ? texelFetch(rk, p, 0).r : -1.; /* bare rock, or -1 where only the steepness tells */ gl_FragColor.a = 0.; if (fo > .5){ vec4 f = texelFetch(fl, p, 0); gl_FragColor.rg += (f.rg*255. - 128.)/127.; gl_FragColor.a = (f.b*255. - 128.)/127.; } /* 1 on the crest of a fluting, -1 in the runnel beside it */ }`, { rk: { value: null }, fl: { value: this.fl.texture }, fo: { value: 0 }, on: { value: 0 }, h: { value: null }, s: { value: new THREE.Vector2() }, c: { value: 1 } });
    this.field = new Field(renderer); this.comp = this.field.comp;
    this.initTracks(1024); this.maps.fine(1024); this.wide = new Wide(renderer, scene, uWoods.uWoodT); // mountains around
  }
  initTracks(n) { this.trN = n; this.stamps.size(0, n); }
  addStamp(...a) { this.stamps.add(...a); }
  tracks(focus) { const r = this.r, ac = r.autoClear; r.autoClear = false; this.stamps.update(focus); r.autoClear = ac; }
  snowed(k) { this.stamps.fade(k); }
  clearTracks() { this.stamps.redraw(.6); } // a new start: the lines you left are still there, a little softer every time

  // upload a freshly built terrain
  async arrive(T, rest) { for (const _ of this.loading(T)) await rest(); }
  // what can be worked out before a field is shown: the shade under the trees, what they hide of the sky, and the ground on the grid of the light
  *make(T) { this.under(T); yield; const crowns = this.field.crowns(T); yield; return { crowns, comp: this.half(T.play, new Float32Array(this.comp.length)) }; }
  *loading(T, was, made) {
    this.T = T; for (const k of ['tPlay', 'tSkirt', 'tMid', 'tFar', 'tSurf', 'tPath', 'tComb', 'tRock']) this[k]?.dispose(); this.tRock = new THREE.DataTexture(T.rock || new Uint8Array(1), T.rock ? PW : 1, T.rock ? PH : 1, THREE.RedFormat); this.tRock.unpackAlignment = 1; this.tRock.needsUpdate = true;
    this.tPlay = f32tex(T.play, PW, PH); this.tMid = f32tex(T.mid, MN, MN); this.tFar = f32tex(T.far, FN, FN); this.tPath = T.spec?.part ? f32tex(new Float32Array([1e5]), 1, 1) : f32tex(T.pathX, PH, 1); /* the main run belongs to the place. Out on the mountain there is none */ this.tComb = new THREE.DataTexture(T.comb, COMB_W, T.comb.length / 4 / COMB_W, THREE.RGBAFormat, THREE.FloatType); this.tComb.needsUpdate = true;
    this.tSurf = new THREE.DataTexture(T.surf, PW, PH, THREE.RGBAFormat); this.tSurf.minFilter = THREE.LinearMipmapLinearFilter; this.tSurf.magFilter = THREE.LinearFilter; this.tSurf.generateMipmaps = true; this.tSurf.anisotropy = 4;
    G.uPlayH.value = this.tPlay; G.uMidH.value = this.tMid; { const K = T.skirt, n = K ? K.h.length : 1, a = new Float32Array(n * 2); for (let i = 0; K && i < n; i++) { a[i * 2] = K.h[i]; a[i * 2 + 1] = K.snow[i] * .02; } const t = this.tSkirt = new THREE.DataTexture(a, K ? 896 : 1, K ? 1408 : 1, THREE.RGFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; G.uSkirt.value = t; } G.uFarH.value = this.tFar; G.uSurf.value = this.tSurf; G.uPath.value = this.tPath; G.uComb.value = this.tComb; this.lit = false; yield; this.canopy(made?.crowns); yield; { const u = this.mFl.uniforms; u.h.value = this.tPlay; u.rk.value = this.tRock; u.on.value = T.rock ? 1 : 0; pass(this.r, this.mFl, this.fl); } this.normals(true); yield; this.wide.load(T); yield; this.composite(false, made?.comp); if (was) this.field.move((T.ox - was[0]) / 2, (T.oz - was[1]) / 2); else this.stamps.forget(); this.maps.finish();
    // height bounds per quadtree node, for culling
    this.tree.clear(); this.tree.bake(T);
  }
  canopy(made) { this.field.plant(this.T, this.T.district?.blocks || this.T.spec?.blocks, made); if (this.lit) this.relight(true); if (!made) this.contactShadows(); else this.tSurf.needsUpdate = true; /* the shade is in it already */ }
  contactShadows() { this.under(this.T); this.tSurf.needsUpdate = true; }
  under(T) { const s = T.surf, X0 = T.ix, Z0 = T.iz; for (let i = 3; i < s.length; i += 4) s[i] = 0; for (const t of T.trees) { const R = 1.2 + t.s * .16, x0 = Math.max(0, t.x + X0 - R | 0), x1 = Math.min(PW - 1, t.x + X0 + R | 0), z0 = Math.max(0, t.z + Z0 - R | 0), z1 = Math.min(PH - 1, t.z + Z0 + R | 0); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const d = Math.hypot(i + .5 - X0 - t.x, j + .5 - Z0 - t.z) / R, k = (j * PW + i) * 4 + 3; if (d < 1) s[k] = Math.min(255, s[k] + (1 - d) * 210); } } if (T.district || T.spec?.blocks) streetShade(T); if (T.abyss) for (const [k, v] of T.abyss) s[k * 4 + 3] = v; }
  normals(all) { const u = this.nm.uniforms, f = (tx, w, h, c, t) => { u.h.value = tx; u.rk.value = this.tRock; u.on.value = t === this.nPlay && this.T.rock ? 1 : 0; u.fo.value = t === this.nPlay ? 1 : 0; u.s.value.set(w, h); u.c.value = c; pass(this.r, this.nm, t); }; f(this.tPlay, PW, PH, 1, this.nPlay); if (all) { f(this.tFar, FN, FN, 128, this.nFar); } }
  half(p, c) { for (let j = 0; j < 1024; j++) for (let i = 0; i < 512; i++) { const k = j * 2 * PW + i * 2; c[j * 512 + i] = (p[k] + p[k + 1] + p[k + PW] + p[k + PW + 1]) * .25; } return c; }
  composite(soft, made) { // terrain plus shaped features on a 2 m grid, used by the light transport
    const T = this.T, c = this.comp; if (made) c.set(made); else this.half(T.play, c);
    for (const o of T.features) if (o.off && T.beyond(o.x, o.z) < -30) { const x0 = clamp(Math.floor((o.x - o.R + T.ix) / 2), 0, 511), x1 = clamp(Math.ceil((o.x + o.R + T.ix) / 2), 0, 511), z0 = clamp(Math.floor((o.z - o.R + T.iz) / 2), 0, 1023), z1 = clamp(Math.ceil((o.z + o.R + T.iz) / 2), 0, 1023); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const x = i * 2 + 1 - T.ix, z = j * 2 + 1 - T.iz, dx = x - o.x, dz = z - o.z, h = o.off(dx * o.c + dz * o.s, dx * o.s - dz * o.c); if (h > 0) c[j * 512 + i] = Math.max(c[j * 512 + i], T.ground(x, z) + h); } }
    if (T.district) this.contactShadows();
    this.relight(soft);
  }
  relight(soft) { this.field.relight(soft ? null : this.nMid); if (!soft && this.lit) this.wide.light(this.nMid); this.lit = true; }
  riderShade(mesh) {
    const a = this.contact, p = mesh.v;
    if (!mesh.body.visible) { for (const v of a) v.set(0, -1e6, 0); return; }
    a[0].copy(p.board); a[1].copy(p.boardF).normalize(); a[2].copy(p.boardU).normalize();
    a[3].copy(p.anL); a[4].copy(p.toL); a[5].copy(p.anR); a[6].copy(p.toR);
  }
  dirty(rect) { // after a brush stroke: push heights and refresh what depends on them
    this.tPlay.needsUpdate = true; this.tSurf.needsUpdate = true; this.tRock.needsUpdate = true;
    if (!rect) { const u = this.mFl.uniforms; u.h.value = this.tPlay; u.rk.value = this.tRock; u.on.value = this.T.rock ? 1 : 0; pass(this.r, this.mFl, this.fl); }
    this.normals(false); this.tree.update(this.T, rect);
  }
  updateGI(per = 1) { this.field.update(per, this.live, this.rest || 3, this.rest > 20 ? 40 : 150); }

  // The shader for this place. Asked before the shaders are built and again with every picture. Where there is neither glacier nor shore both will do: then it is the one that is there
  coast() { const there = m => m.userData.made === m.version; this.mesh.material = G.uGlacier.value.x > .01 || G.uWater.value.y > 0 || !there(this.dryMat) && (there(this.mat) || full) ? this.mat : this.dryMat; }
  get spare() { return [[this.hole, this.holeMat], [this.mesh, this.mat]].filter(([, m]) => m && m.userData.made !== m.version); } // not built yet: the one makes it quicker, the other the next place may need

  // choose quadtree nodes for a camera. apart (hidden.js): for the picture itself, where squares of pure snow have a shader of their own and those beyond a ridge are left out. Shadows take all of them together
  select(eye, frustum, maxDist = 1e9, coarse = 1, apart = null) {
    this.uLod.value.y = this.T.ground(eye.x, eye.z); this.uEye.value.copy(eye); this.uFoc.value.set(this.foc.x, this.foc.z); this.coast(); { const m = this.mesh.material; m.userData.made = m.version; } const t = this.tree, W = G.uWater?.value, ice = G.uGlacier.value.x > .01, on = apart && (!ice || t.ice) && !this.whole; t.not = ice ? 3 : 1; const H = this.holeMat, twice = apart && !this.whole && H.userData.made === H.version; t.sea = W && (W.w > .5 || W.y > 0) ? W.x + W.y * 2.2 + .5 : -1e9;
    const n = t.pick(this.nodes.array, this.T, eye, this.uLod.value.y, this.foc, frustum, this.lodK * coarse, this.leaf, this.near, maxDist, this.pad || 14, on ? this.snowNodes.array : null, apart, twice ? this.holeNodes.array : null); for (const [m, a, k] of [[this.mesh, this.nodes, n], [this.snow, this.snowNodes, t.c2], [this.hole, this.holeNodes, t.c3]]) { m.geometry.instanceCount = k; a.clearUpdateRanges(); if (!k) continue; a.addUpdateRange(0, k * 4); a.needsUpdate = true; } this.snow.visible = t.c2 > 0; this.hole.visible = t.c3 > 0; return n + t.c2;
  }
}

// Buildings occlude the sky in the light field. The surface map adds the shorter
// contact shadows of walls, supports and furniture that fall between its 2 m cells.
function streetShade(T) {
  const mask = T.surf;
  function stamp(x,z,a,b,soft,strength,yaw=0) {
    const s = Math.sin(yaw), c = Math.cos(yaw);
    const rx = Math.abs(c)*a + Math.abs(s)*b, rz = Math.abs(s)*a + Math.abs(c)*b;
    const left = Math.max(0, Math.floor(x+512-rx-soft)), right = Math.min(PW,Math.ceil(x+512+rx+soft));
    const start = Math.max(0,Math.floor(z+1024-rz-soft)), end = Math.min(PH,Math.ceil(z+1024+rz+soft));
    for (let j = start; j < end; j++) for (let i = left; i < right; i++) {
      const wx = i+.5-512-x, wz = j+.5-1024-z;
      const lx = yaw ? wx*c + wz*s : wx, lz = yaw ? -wx*s + wz*c : wz;
      const dx = Math.max(0,Math.abs(lx)-a), dz = Math.max(0,Math.abs(lz)-b);
      const k = 4*(j*PW+i)+3, fade = Math.max(0,1-Math.sqrt(dx*dx+dz*dz)/soft);
      mask[k] = Math.max(mask[k], strength*fade);
    }
  }
  for (const b of (T.district || T.spec).blocks) stamp(b.x,b.z,b.w/2,b.d/2,2.3,220,b.yaw||0);
  for (const [x,z] of (T.district || T.spec).posts) stamp(x,z,.25,.25,1.05,210);
  for (const o of T.features) {
    const p = o.p;
    if (p.bench || p.stairs || p.subway || p.eltoro || p.hollywood16 || p.multiStair || p.planterBox || p.container || p.dock || p.dumpster || p.stall || p.quay || p.macba || p.emb || p.loveLedge) {
      const half = p.eltoro ? 4.4 : p.hollywood16 ? 4.1 : p.multiStair ? 2.5 : p.stairs || p.subway ? 1 : (p.w || .6) * .52;
      const offU = p.hollywood16 ? 1.5 : p.eltoro || p.multiStair ? 0 : p.stairs || p.subway ? (p.stairs || p.subway) : 0;
      const n = Math.max(2, Math.ceil((p.len || 4) / 3));
      const step = (p.len || 4) / n;
      for (let i = 0; i < n; i++) {
        const [sx, sz] = o.world(offU, (i + .5) * step);
        stamp(sx, sz, half, step * .55, .95, p.container || p.dock || p.stall || p.eltoro || p.macba ? 245 : 225);
      }
    } else if ((p.jersey || p.battleship || p.bridgeArch) && o.rails[0]) {
      for (const pt of o.rails[0].pts) stamp(pt[0], pt[2], p.battleship ? .55 : .36, .65, .8, 220);
    }
  }
}
