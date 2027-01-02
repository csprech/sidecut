import { dressPark } from './parks.js';
// Everything standing on the snow: shaped features, rails, lifts, markers, rocks and the forest.
import * as THREE from 'three';
import { G, use, material, ROCKS } from './shaders.js';
import { SNOWMAP, SNOWLOOK, snowMaps, early } from './snow.js';
import { Geo, K, SIGN, propMaterial, plainDepth, liveBuild, focusU, join } from './build.js';
import { buildProps } from './parkBuild.js';
import { People } from './people.js';
import { Bounds } from './bounds.js'; import { Site, contest, wild } from './site.js';
import { rockGeo, rocks, ROCK } from './rocks.js';
import { resort, poles, groomer } from './resort.js';
import { DRESS } from './hood.js'; import { ALPS } from './alps.js'; Object.assign(DRESS, ALPS); import { HIGH } from './high.js'; Object.assign(DRESS, HIGH); import { corbets } from './tetons.js'; DRESS.corbets = corbets;
import { viewOf } from './runs.js';
import { Lift } from './lift.js'; import { Built } from './built.js'; import { Tram } from './tram.js'; import { pillow } from './pillows.js';
export { Forest } from './forest.js';
import { rng, lerp, clamp, fbm, noise, smooth } from '../util.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export { Geo, propMaterial, plainDepth, buildProps, rockGeo };

// `edge` says where on the feature a point is: metres past the edge of the top (negative on it), what kind of edge (0 none, 1 a side cut by shovel, 2 the lip of a pipe), metres above the foot of the cut or up from the flat. `dye`: metres from the lip and from the knuckle, and how much of it is packed. On a pipe the second is the height of its lip
const SHAPED = { side: THREE.DoubleSide, vert: `attribute vec3 dye, edge; varying vec3 vP, vN, vDye, vEdge; varying vec2 vUv2; void main(){ vP = position; vN = normal; vUv2 = uv; vDye = dye; vEdge = edge; gl_Position = projectionMatrix*(viewMatrix*vec4(position, 1.)); }`,
  frag: `varying vec3 vP, vN, vDye, vEdge; varying vec2 vUv2; uniform float uGhost, uHand;
` + SNOWMAP + SNOWLOOK + `
  float fp; float grit(vec2 p, float k){ return textureLod(uNoise, p, max(0., log2(fp*k*700.))).r; } // fine noise, k times as dense as the metres on the surface
  void main(){ vec3 P = vP, V = normalize(uCam - P), Nm = normalize(vN), N = Nm; float d = distance(P, uCam); vec3 T = normalize(cross(Nm, vec3(0., 0., 1.)) + 1e-4), B = cross(T, Nm); vec2 uv = vUv2; float pipe = step(1.5, vEdge.y), side = step(.01, vEdge.x), out_ = sign(vUv2.x);
  vec3 pX = dFdx(P), pY = dFdy(P); vec2 eg = vec2(dFdx(vEdge.x), dFdy(vEdge.x)), lg = vec2(dFdx(vUv2.y), dFdy(vUv2.y)); gX = dFdx(vUv2); gY = dFdy(vUv2); if (pipe*side > .5){ uv.x = out_*vEdge.x; gX.x = out_*eg.x; gY.x = out_*eg.y; } // the top of a pipe is measured from its lip, so that the comb runs along it even where the walls grow out of the ground
  { vec3 a2 = cross(pY, Nm), a1 = cross(Nm, pX), t = a2*gX.x + a1*gY.x, b = a2*gX.y + a1*gY.y; if (dot(t, t) > 1e-14 && dot(b, b) > 1e-14){ T = normalize(t); B = normalize(b); } }
  vec4 nA = texture2D(uNoise, vUv2*.13), nB = texture2D(uNoise, vUv2*.43 + .37); float n1 = texture2D(uNoise, vUv2*.013 + .2).r, n3 = nA.r, fresh = uWx.x, shaped = vDye.z; fp = max(length(gX), length(gY)); Way run = wayAt(P.xz); vec3 wr = wornAt(P.xz, run.q.x); float worn = wr.x;
  if (shaped < .5 && d < 900.){ vec2 wp = RW*P.xz*vec2(.009, .0034) + 2.; float h0 = textureLod(uNoise, wp, 3.2).r; vec2 dr = vec2(textureLod(uNoise, wp + vec2(.016, 0.), 3.2).r - h0, textureLod(uNoise, wp + vec2(0., .016), 3.2).r - h0)/.016*vec2(.009, .0034); Nm = normalize(Nm - vec3(dr*RW, 0.).xzy*.65*smoothstep(900., 200., d)*(.35 + .65*smoothstep(6., 45., d))*smoothstep(.45, .75, Nm.y)); N = Nm; } /* loose snow lies in the same low drifts as the ground beside it, so no edge shows */
  float jump = step(.5, vEdge.y)*(1. - pipe), hand = max(step(vEdge.y, .9), uHand), past = vDye.x - .16, wall = shaped*(1. - pipe)*(side > .5 ? smoothstep(.97, .86, Nm.y) : past > 8.6 ? smoothstep(.80, .55, Nm.y) : step(.005, past)*smoothstep(.66, .48, Nm.y)), cut = wall*jump; // a face is only a wall where nobody rides: the sides, and the back of a lip
  // A pipe is all machine work. A groomer drives down the flat, along the deck and down the side behind it (comb), and an arm with teeth, curved like the wall, cuts the walls (up). Between the two is a hand of bare snow, and there the pattern may turn: people ride down the flat but up and down the walls.
  // Where the pipe is still nearly as low as the run in front of it (low), the comb of the run goes on, so that no edge shows. The change is spread over the pixels by the noise that frames adding up turn into a soft one. On Low no frames add up, and there both patterns run out just before they meet (bare)
  #ifdef MIP
  float grade = ign(), bare = 1.;
  #else
  float grade = .5, bare = smoothstep(.03, .45, abs(vDye.y - .75));
  #endif
  float low = pipe*step(vDye.y + (grade - .5)*.7, .75), up = pipe*bare*(1. - side)*(1. - low)*smoothstep(.36, .66, vEdge.z), comb = pipe*bare*max(low, 1. - (1. - side)*smoothstep(.10, .30, vEdge.z + (nB.r - .5)*.22));
  if (low > .5){ mat2 C = turnOf(run); uv = run.q; gX = C*pX.xz; gY = C*pY.xz; gX.y *= run.k; gY.y *= run.k; T = vec3(run.r.x, 0., run.r.y); B = vec3(-run.r.y, 0., run.r.x); } else if (up > 0.){ uv = uv.yx; gX = gX.yx; gY = gY.yx; vec3 t = T; T = B; B = t; }
  else if (pipe > .5) uv.x += side > .5 ? out_*(.70 + 1.4*step(4., vEdge.x)) - .25 : 2.45; // no join between two passes in the middle of the flat, on the deck or on its shoulder: they lie at the foot of the walls and across the bank
  if (pipe > .5 && up <= 0.){ float s = 1. + .25*smoothstep(RIB*.10, RIB*.26, max(abs(gX.x), abs(gY.x)))*smoothstep(.2, 1.4, vDye.y); gX.x *= s; gY.x *= s; } // where the sun only grazes a deck its ribs stand out so much that they beat against the pixels: here they melt a little sooner than on the run
  // the last steps before a lip are raked and shaved by hand and stay hard; past the knuckle the landing is chewed up and soft
  float shave = shaped*smoothstep(4.5, 1.5, abs(vDye.x))*(1. - wall)*(1. - pipe), chewed = shaped*(1. - pipe)*smoothstep(-1., 4., vDye.y)*step(vDye.y, 8.99), mid = jump*(1. - wall)*smoothstep(1.7, .3, abs(vUv2.x + (n1 - .5)*1.6)); Kind k; k.lane = .7*jump*(1. - hand); /* driven over by the same machine as the run */ k.ice = 0.; k.cord = shaped*(1. - worn*.55)*(1. - wall*mix(.45, 1., hand))*(1. - shave)*(1. - chewed*mix(.30, 1., hand))*(1. - fresh*.85)*(1. - mix(.15, .7, hand)*mid); k.tracks = shaped*worn*(1. - shave*.8)*(1. - .7*fresh)*(1. - wall) + mid*mix(.10, .35, hand)*(1. - fresh); k.skied = sat(shaped*worn*mix(.15, .55, hand)*(1. - wall) + (chewed*.6 + wall*.45)*mix(.10, 1., hand))*(1. - shave)*(1. - fresh); k.loose = chewed*mix(.06, .38, hand)*smoothstep(.3, .6, n3) + (1. - shaped)*.03; k.wind = 0.; k.crust = 0.; k.sluff = 0.; k.pow = max(1. - shaped, fresh*.8); k.sel = vec2(smoothstep(.44, .56, n1), smoothstep(.56, .44, n1)); k.sel /= max(max(k.sel.x, k.sel.y), .5);
  // Three people have been down a pipe since it was cut: a thin line up one wall, a gap where they flew, and down again a little further on and across to the other side. ln: slope of these lines, over the surface and along it; been: how much of a line this is
  vec2 ln = vec2(0.); float been = 0., rub = 0., tone = 0.; if (pipe*(1. - side)*(1. - low)*(1. - fresh) > .1 && d < 160.){ float half_ = abs(vUv2.x) - vEdge.x, x = .5 + .5*vUv2.x/half_; vec2 s1 = vec2(out_*eg.x, lg.x), s2 = vec2(out_*eg.y, lg.y);
    for (int i = 0; i < 3; i++){ float n = float(i), v = vUv2.y + 2.1*sin(vUv2.y*.071 + n*2.3) + 1.2*sin(vUv2.y*.137 + n*4.1) - n*n*7.3 - n*9.1, per = 41. + 5.3*n, go = per*.5 - 4.;
      for (int j = 0; j < 2; j++){ float e = float(j)*2. - 1., t = e > 0. ? x : 1. - x, c = (v - float(j)*per*.5 - go*(t - .35*sin(6.2832*t)/6.2832))/per, m = floor(c + .5), D = (c - m)*per, sl = -e*go*(1. - .35*cos(6.2832*t))/(2.*half_), k_ = 1./sqrt(1. + sl*sl), r = hash1(vec2(m*1.7 + n, 3.1 + e)), r2 = fract(r*7.31);
        vec2 dir = vec2(sl, 1.)*k_; D *= k_; float f = abs(dot(dir, s1)) + abs(dot(dir, s2)), two = r2 < .45 ? 0. : r2 < .75 ? .17 : .115, q = two > 0. ? abs(D) - two : D, w2 = .00068 + .36*f*f, a = smoothstep(.12, .40, r)*(two == .115 ? .55 : 1.)*(.35 + .65*smoothstep(.36, .60, nA.r))*exp(-q*q/w2)*.0261/sqrt(w2);
        ln += dir*(two > 0. ? sign(D) : 1.)*q/w2*.0125*a; been = max(been, a); rub = max(rub, exp(-D*D/.012)*step(.2, r)); } } ln *= 1. - fresh; been *= 1. - fresh; }
  if (pipe > .5){ float dry = 1. - fresh, ridden = low*worn*dry; k.lane = 1.; k.cord = comb*(1. - worn*mix(.25, .5, low)*(1. - side))*(1. - fresh*.85)*(1. - been); k.tracks = ridden*smoothstep(.75, .30, vDye.y); k.skied = k.tracks*.25; k.loose = (1. - side)*(1. - low)*smoothstep(.45, .20, abs(vEdge.z - .12))*.30*smoothstep(.40, .62, nB.r)*dry; k.pow = fresh*.8*(1. - .6*up); if (low > .5){ k.sel = vec2(smoothstep(.35, .65, wr.z), smoothstep(.65, .35, wr.z)); k.sel /= max(max(k.sel.x, k.sel.y), .5); } }
  float heap = step(.3, shaped)*step(shaped, .4); if (heap > .5){ k.cord = 0.; k.tracks = 0.; k.skied = .30*(1. - fresh); k.loose = .10 + .28*smoothstep(.35, .6, nB.r); } // thrown up with a shovel or by the wind: no machine has been over it
  // Hand-packed street snow has shovel marks and crushed ice. Leave the
  // long grooves to the player's board, with loose crumbs on the banks.
  if (uHand > .5 && shaped > .5) {
    float churn = smoothstep(.32, .70, n3*.62 + n1*.38);
    k.cord = 0.;
    k.tracks = 0.;
    k.skied = (.19 + .32*churn)*(1. - fresh);
    k.loose = (.05 + .22*churn + .32*wall)*(1. - fresh);
    k.pow = max(k.pow, .15 + .28*wall);
    k.crust = .14*(1. - churn);
  }
  // What a shovel, a rake and the blade of a machine leave. rl: its slope, rh: its height, in metres
  float foot = cut*smoothstep(.50, .02, vEdge.z + (nB.r - .5)*.9)*step(vEdge.z, 8.), rough = max(cut*mix(.10, 1., hand), heap*.75*(1. - fresh*.6)), rh = 0.; vec2 rl = vec2(0.); k.loose = max(k.loose, max(foot*.85, cut*.16*smoothstep(.40, .62, nB.r))*(1. - fresh*.6)*mix(.12, 1., hand));
  if (rough > .01){ rl = ((nA.gb*2. - 1.)*.85 + (nB.gb*2. - 1.)*.60)*smoothstep(1.4, .3, fp);
    #if SNOW_MARCH > 0
    if (d < 170.){ const mat2 A = mat2(.40, .11, -.11, .40), C = mat2(-.21, .70, -.70, -.21); vec4 a = tile(A*uv + .3, A*gX, A*gY, T_crust, L_crust), b = tile(C*uv + .7, C*gX, C*gY, T_crust, L_crust); rl += (a.xy*A)*4.2*(.35 + 1.1*nB.r) + (b.xy*C)*1.5*(.2 + 1.3*n3); rh = a.z*2.6 + b.z*1.3 + (nB.r - .5)*.03; } // scoops a shovel wide, and smaller ones between them
    #endif
    rl *= rough; rh *= rough*(1. - .5*fresh); }
  #if SNOW_MARCH > 0
  // Before the lip the snow is shaved with a straight blade, a strip at a time, and scratched over with a rake; the way in and the landing ripple from everybody who has braked there
  float top_ = jump*(1. - wall)*(1. - fresh); if (top_ > .01 && d < 60.){ float s = vUv2.x/.86 + (textureLod(uNoise, vec2(vUv2.y*.021, .71), 1.).r - .5)*.9, id = floor(s), f = s - id, h = hash1(vec2(id, 3.7)) - .5, on = smoothstep(.40, .60, textureLod(uNoise, vec2(vUv2.y*.11, id*.317), 3.).r), g = vUv2.x + vUv2.y*h*.55 + (n3 - .5)*.10, gw = abs(gX.x + gX.y*h*.55) + abs(gY.x + gY.y*h*.55), rk = shave*(.35 + .65*smoothstep(.38, .60, nB.r))*(1. - .55*mid)*mix(.6, 1., hand);
    rl += vec2(1., h*.55)*ribS(g*.46, gw*.46)*rk*.85*smoothstep(.05, .02, gw); rl.x += (h*.10 + (smoothstep(.10, .02, f) - smoothstep(.90, .98, f))*.16*smoothstep(.10, .02, fp))*shave*on;
    rl.y += (cos((vUv2.y + (n1 - .5)*3.)*13.6)*.055 + cos((vUv2.y + (n3 - .5)*1.2)*8.3)*.04)*top_*(1. - .5*shave)*smoothstep(.42, .66, n1*.5 + nB.r*.5)*smoothstep(.25, .08, fp)*mix(.25, 1., hand); }
  #endif
  if (up > .01){ // The cutter leaves the walls as smooth as chalk. Along them run long faint lines, one for every tooth that stood out a little, and none like the next. There are more of them low down
    float w = abs(gX.y) + abs(gY.y), dry = up*(1. - fresh), low_ = (uSpotN > .5 ? .5 : 1.)*mix(1.45, .75, smoothstep(.5, 5., vEdge.z)); vec4 b1 = textureLod(uNoise, vUv2*vec2(.13, .0021) + .31, max(1.5, log2(w*133.))), b2 = textureLod(uNoise, vUv2*vec2(.71, .0083) + .77, max(2., log2(w*727.)));
    rl.y += ((b1.g*2. - 1.)*.5 + (b2.g*2. - 1.)*.4)*dry*low_; tone = ((b1.r - .5)*.7 + (b2.r - .5)*.5)*dry;
    if (d < 24.) rl.y += (textureLod(uNoise, vUv2*vec2(4.3, .043) + .13, max(1., log2(w*4400.))).g*2. - 1.)*1.2*dry*low_*smoothstep(24., 8., d)*smoothstep(.34, .60, nB.r); // and close by the fine scratches between them
  }
  rl += up > 0. ? ln.yx : ln; tone -= been*.55;
  // the edge where the top breaks off is worn round, and never quite straight
  { float e = (side > .5 ? vEdge.x : -vEdge.x) + ((n3 - .5)*.10 + (nB.r - .5)*.10)*mix(.3, 1., hand), b = mix(.18, .50, hand)*exp(-max(e, 0.)/.085)*jump*shaped*step(vEdge.x, 8.); rl.x += out_*(side > .5 ? b : -b*.8); k.loose = max(k.loose, b*.55*hand); if (cut > .5 && side < .5) rl.y += .45*exp(-max(past, 0.)/.07); }
  Snow sn = snowAt(P.xz, mat2(T.xz, B.xz), uv, straight(uv), true, k, vec3(low > .5 ? turnOf(run)*(uSun.xz - Nm.xz*dot(uSun, Nm)/max(Nm.y, .3)) : vec2(dot(uSun, T), dot(uSun, B)), dot(uSun, Nm)), d); sn.hard = max(sn.hard, max(max(shave*.45, mid*.55), max(wall*.22, up*.25))*(1. - fresh)*(1. - foot)); sn.s += rl; sn.ao *= clamp(1. + rh*3.2, .72, 1.08)*(1. - .22*cut*smoothstep(.40, .0, vEdge.z));
  vec2 sl = sn.s*smoothstep(260., 120., d); N = normalize(Nm - T*sl.x - B*sl.y); vec3 Gn = normalize(Nm - T*(sl.x + sn.g.x) - B*(sl.y + sn.g.y)), Hh = normalize(V + uSun);
  float sv = sunVis(P, Nm)*turn(Nm)*sn.dim, ice = k.ice*(.35 + .65*sn.glaze); vec3 amb = snowAmb(P, Nm, N);
  vec3 tint = mix(vec3(1.), vec3(.965, .985, 1.), (1. - Nm.y)*.8*shaped)*mix(vec3(1.), vec3(.955, .975, .99), sn.hard)*mix(.985 + .03*n3, 1., shaped)*mix(vec3(1.), vec3(.79, .885, .97), sat(-rh*20.)); tint = mix(tint, vec3(.80, .85, .885), ice*.85); tint *= 1. + min(tone, 0.)*vec3(.16, .11, .06) + max(tone, 0.)*.05;
  #if SNOW_MARCH > 0
  if (cut > .05 && vEdge.z < 8.){ float b = grit(vec2(abs(vUv2.x)*.55 + (n1 - .5)*.10, vUv2.y*.006 + .3), .55); tint *= mix(vec3(1.), vec3(.91, .94, .965), cut*smoothstep(.50, .68, b)*smoothstep(.36, .60, nA.r*.6 + nB.r*.4)*.7*hand); } // it was pushed up in layers: what froze between two of them shows as faint grey bands
  #endif
  vec3 c = snowShade(P, N, Gn, Nm, V, d, sv, amb, sn, tint, ice, uv, vec3(vec2(dot(Hh, T), dot(Hh, B))/max(dot(Hh, Nm), .05) + sl, 1.));
  if (pipe > .5 && low < .5 && abs(vEdge.x) < 3.){ // The lip of a pipe is painted: a hand of solid colour under the edge that has run a little everywhere and a long way in a few places, a breath of it further down, and some over the top. Boards have scraped it off where they went over
    float q = -vEdge.x, v = vUv2.y + out_*41., wl = abs(lg.x) + abs(lg.y), we = abs(eg.x) + abs(eg.y), n0 = textureLod(uNoise, vec2(v*.021, .61), 2.).r - .5, s = textureLod(uNoise, vec2(v*.93, v*.131 + .3), max(0., log2(wl*940.))).r - .5, few = smoothstep(.52, .70, textureLod(uNoise, vec2(v*.047, .83), 1.).r), run = textureLod(uNoise, vec2(v*1.9, v*.27 + .1), max(0., log2(wl*1960.))).r, b = grit(vUv2*4.7 + .3, 4.7) - .5;
    float wide = .15 + .20*n0 + .18*pow(sat(s*2. + .2), 1.2) + few*1.1*pow(smoothstep(.66, .92, run), 1.5), e = max(.010, we*.8) + .05*smoothstep(.02, .1, wl), far = textureLod(uNoise, vec2(v*.11, q*.05 + .2), max(0., log2(wl*113.))).r;
    float dk = q > 0. ? smoothstep(-e, e + .02 + .6*max(wide - .17, 0.), wide - q + b*.10)*(.88 + .5*n0 + .8*s + .75*b)*mix(1., smoothstep(.36, .52, textureLod(uNoise, vec2(v*.31, q*1.3), max(0., log2(max(wl*.31, we*1.3)*1024.))).r), smoothstep(.35, .6, q)) + smoothstep(2.8, .1, q)*.16*smoothstep(.40, .72, far) : smoothstep(.16, .01, -q + b*.12 - s*.10)*(.70 + .5*b); dk = sat(dk*(1. - .8*rub*step(-.01, q)*step(q, .7)*smoothstep(-.35, .05, s + b)))*smoothstep(.7, 1.8, vDye.y)*(1. - .75*fresh*side);
    c *= mix(vec3(1.), mix(vec3(.50, .85, .91), vec3(.05, .36, .48), smoothstep(.30, .98, dk)), smoothstep(0., .50, dk)); }
  float clean = jump*smoothstep(.04, .24, vEdge.x); if (pipe < .5 && min(abs(vDye.x), abs(vDye.y)) < .75 && clean < 1.){ // dye out of a garden sprayer: soft at the edge, thicker where the hand slowed down, drops beside the line, and scraped off again where boards have gone over it
    float a = grit(vUv2*.9, .9) - .5, b = grit(vUv2*4.7 + .3, 4.7), e = clamp((grit(vUv2*.23, .23) - .5)*1.3 + (grit(vUv2.yx*.071 + .6, .071) - .5)*1.1, -.42, .42); float rub = smoothstep(.50, .70, grit(vUv2*vec2(.83, .07) + .13, .83)*.7 + grit(vUv2*vec2(3.1, .19) + .57, 3.1)*.3);
    vec2 q = abs(vDye.xy) + a*.10 + e*.24, core = smoothstep(vec2(.30), vec2(.02), q)*(.66 + .28*b - e*.8)*(1. - .50*rub), mist = smoothstep(vec2(.70), vec2(.08), q)*(.34 + .42*b)*(1. - .30*rub), dv = max(core, mist) + smoothstep(vec2(.66), vec2(.18), q)*smoothstep(.64, .78, b)*.30; float dk = sat(max(dv.x, dv.y*.72))*(1. - clean); c *= mix(vec3(1.), mix(vec3(.50, .87, .93), vec3(.12, .61, .74), smoothstep(.30, .95, dk)), smoothstep(0., .50, dk)); }
  c = mix(c, vec3(1.2, 3.4, 5.), uGhost*(.35 + .35*step(.5, fract((P.x + P.y + P.z)*1.5)))); gl_FragColor = vec4(applyFog(c, P), 1. - .05*shaped*step(dot(uSun, Nm), 0.)); }` }; // alpha .95 marks a face in its own shade. It can be bright there, with light from the other wall of a pipe, but contact shadows would only leave smudges on it

// Lumps that broke off when a wall was cut, lying at its foot. Each is a small broken block with flat sides; they are crumbs of snow and nothing a board would feel
const LUMP = (() => { const t = (1 + Math.sqrt(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(q => q.map(c => c / 1.902)); return { v, f: [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] }; })();
function lump(x, y, z, s, r, P, N, U, D, E, X) { // the faces underneath are left out: nobody sees them
  const T = [], a = r() * 6.28, c = Math.cos(a), q = Math.sin(a), flat = .55 + .3 * r(), wide = .75 + .5 * r(), v = LUMP.v.map(p => { const k = s * (.62 + .60 * r()), u = p[0] * k * wide, w = p[2] * k; return [x + u * c - w * q, y + p[1] * k * flat, z + u * q + w * c]; });
  for (const f of LUMP.f) { const [i, j, k] = f.map(n => v[n]), n = [(j[1] - i[1]) * (k[2] - i[2]) - (j[2] - i[2]) * (k[1] - i[1]), (j[2] - i[2]) * (k[0] - i[0]) - (j[0] - i[0]) * (k[2] - i[2]), (j[0] - i[0]) * (k[1] - i[1]) - (j[1] - i[1]) * (k[0] - i[0])], m = [i[0] + j[0] + k[0] - 3 * x, i[1] + j[1] + k[1] - 3 * y, i[2] + j[2] + k[2] - 3 * z], w = (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0 ? -1 : 1) / (Math.hypot(...n) || 1); if (n[1] * w < -.45) continue; const b = P.length / 3; for (const p of [i, j, k]) { const l = Math.hypot(p[0] - x, p[1] - y, p[2] - z) || 1; P.push(...p); N.push(n[0] * w * .6 + (p[0] - x) / l * .4, n[1] * w * .6 + (p[1] - y) / l * .4, n[2] * w * .6 + (p[2] - z) / l * .4); U.push(p[0] + p[1] * .7, p[2] + p[1] * .3); D.push(9, 9, .6); E.push(0, 0, 0); } T.push(b, b + 1, b + 2); } X.push({ s, T });
}

export function shapedGeometry(list, ter, heaps = []) {
  const P = [], N = [], U = [], D = [], E = [], X = [], C = [], pad = () => { while (E.length < P.length) E.push(0); };
  for (const { x, z, r, h, a = 0, l = 0 } of heaps) { // snow piled up at the foot of something: round, or drawn out along a for l metres
    const b = P.length / 3, n = 12, R = [0, .3, .55, .8, 1], ca = Math.cos(a), sa = Math.sin(a); for (const q of R) for (let k = 0; k < n; k++) { const t = k / n * 6.2832, w = q * r * (1 + .34 * noise(x * 3.1 + Math.cos(t) * 1.4, z * 2.7 + Math.sin(t) * 1.4) + .16 * noise(x * 5.3 + Math.cos(t) * 3.1, z * 4.7 + Math.sin(t) * 3.1)), c = Math.cos(t) * w, s = Math.sin(t) * (w + l * q * .5), px = x + c * ca + s * sa, pz = z + c * sa - s * ca, f = h * (1 - q * q) ** 1.3 * (1 + .62 * noise(px * 4.3, pz * 4.1) + .30 * noise(px * 11.3, pz * 10.7)); P.push(px, ter.ground(px, pz) + (q === 1 ? -.03 : f + .004), pz); N.push(0, 1, 0); U.push(px, pz); D.push(9, 9, .35); } const at = X.length; for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) { const p = b + i * n + k, q = b + i * n + (k + 1) % n; X.push(p, q, p + n, q, q + n, p + n); }
    const g = V(0, 0, 0), e1 = V(0, 0, 0), e2 = V(0, 0, 0); for (let i = b; i < P.length / 3; i++) N[i * 3 + 1] = 1e-3; for (let i = at; i < X.length; i += 3) { const [p, q, s] = [X[i], X[i + 1], X[i + 2]]; e1.set(P[q * 3] - P[p * 3], P[q * 3 + 1] - P[p * 3 + 1], P[q * 3 + 2] - P[p * 3 + 2]); e2.set(P[s * 3] - P[p * 3], P[s * 3 + 1] - P[p * 3 + 1], P[s * 3 + 2] - P[p * 3 + 2]); g.crossVectors(e1, e2); if (g.y < 0) g.negate(); for (const v of [p, q, s]) { N[v * 3] += g.x; N[v * 3 + 1] += g.y; N[v * 3 + 2] += g.z; } } for (let i = b; i < P.length / 3; i++) { const m = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); N[i * 3] /= m; N[i * 3 + 1] /= m; N[i * 3 + 2] /= m; }
  }
  for (const o of list) {
    if (o.d.round) { pillow(o, ter, P, N, U, D, X); continue; } pad(); const S = o.d.sections(o.p); if (!S.length) continue; const m = S[0].pts.length, base = P.length / 3, lip = o.d.lip?.(o.p), pipe = o.d.pipe, ends = S[0].e || (m === 13 && !pipe ? [1, m - 2] : null), slab = !!ends, [k0, k1] = ends || [0, m - 1], hand = o.f.dug ? .75 : 1; /* ends: the columns where the top breaks off to the sides. hand: dug with a shovel, not pushed by a machine */ const pos = [], e0 = E.length, half = o.p.w / 2;
    const sink = q => pipe || q < 0 || q > .012 ? q : q * 2.5 - .018; // where a shape runs out level with the terrain, the two surfaces showed through each other in patches, each with its own ribs. So the last centimetre dives under it
    // The pattern is laid out in metres over the surface: across from the middle, and along by the way really gone, up the take-off and down the face behind the lip. (Counted in metres on the map, a cut face would be one row of the pattern drawn out into stripes.)
    const mid = S[0].pts.reduce((b, q, i, a) => Math.abs(q[0]) < Math.abs(a[b][0]) - 1e-9 ? i : b, 0); let run = 0, rl = 0, was = null;
    for (const s of S) { const W = s.pts.map(([u, off, sv = s.v]) => { const [x, z] = o.world(u, sv); return V(x, ter.ground(x, z) + sink(off), z); }), A = [0]; for (let i = 1; i < m; i++) A.push(A[i - 1] + Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1], s.dye ? s.pts[i][2] - s.pts[i - 1][2] : 0)); if (was) run += was.distanceTo(W[mid]); was = W[mid]; const over = lip && s.v > lip.v + .005, tall = pipe ? Math.min(8.9, Math.max(...s.pts.map(q => q[1]))) : 0, at_ = (w, f) => s.pts.findIndex(q => Math.abs(Math.abs(q[0]) - w) < 1e-6 && Math.sign(q[0]) === f), rim = pipe && [-1, 1].map(f => [at_(half, f), at_(o.p.flat / 2, f)]); if (!over) rl = run;
      s.pts.forEach(([u, off, sv], i) => { pos.push(W[i]); const cl = q => clamp(q, -9, 9), ln = (q, on) => off > .02 || on ? cl(q) : q < 0 ? -9 : 9; /* the sides keep to one side of the line, or it would run down them */ let a0 = 9, b0 = 9; if (lip) { a0 = ln(over ? .16 + run - rl : s.v - lip.v + .16, over); if (lip.far && lip.far > lip.v + 2) b0 = ln(s.v - lip.far + 1.5); } if (pipe) b0 = tall; /* how high the lip stands here */ if (s.dye) a0 = ln(s.dye[i]); if (s.plan) U.push(u, sv); /* what is ridden from every side keeps the pattern of the run round it */ else U.push(A[i] - A[mid], run); D.push(a0, b0, o.d.soft ? 0 : 1);
        if (slab) { const e = i < k0 ? A[k0] - A[i] : i > k1 ? A[i] - A[k1] : -Math.min(A[i] - A[k0], A[k1] - A[i]), foot = S[0].e ? 1 : 0; E.push(e, hand, i <= k0 ? A[i] - A[foot] - (foot ? 0 : .2) : i >= k1 ? A[m - 1 - foot] - A[i] - (foot ? 0 : .2) : 9); } else if (pipe) { const f = i > mid ? 1 : -1, [li, g] = rim[i > mid ? 1 : 0]; E.push(f * (A[i] - A[li]), 2, f * (A[i] - A[g])); } else E.push(-9, 1, 9); }); }
    const nor = pos.map(() => V(0, 0, 0)), idx = [], fl = []; const at = (i, j) => i * m + j;
    for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < m - 1; j++) for (const [a, b, c] of [[at(i, j), at(i, j + 1), at(i + 1, j)], [at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]]) { const n = pos[b].clone().sub(pos[a]).cross(pos[c].clone().sub(pos[a])); if (n.lengthSq() < 1e-12) continue; if (n.y < 0) n.negate(); fl.push([a, b, c, n, n.clone().normalize()]); }
    // smooth within 38 degrees, keep crisp lips
    const inc = pos.map(() => []); for (const f of fl) for (let k = 0; k < 3; k++) inc[f[k]].push(f); if (S[0].ring) for (let i = 0; i < S.length; i++) inc[at(i, 0)] = inc[at(i, m - 1)] = [...inc[at(i, 0)], ...inc[at(i, m - 1)]]; // it closes on itself without a seam
    for (const f of fl) { const fn = f[4]; for (let k = 0; k < 3; k++) { const v = f[k], a = V(0, 0, 0); for (const q of inc[v]) if (q[4].dot(fn) > .79) a.add(q[3]); a.normalize(); if (pipe && (v < m || v >= pos.length - m)){ const { x, z } = pos[v]; a.set(ter.ground(x - .5, z) - ter.ground(x + .5, z), 1, ter.ground(x, z - .5) - ter.ground(x, z + .5)).normalize(); } X.push(P.length / 3); P.push(pos[v].x, pos[v].y, pos[v].z); N.push(a.x, a.y, a.z); idx.push(v + base); } }
    o._idx = idx; const u2 = U.splice(U.length - pos.length * 2), d2 = D.splice(D.length - pos.length * 3), e2 = E.splice(e0); for (const v of idx) { const k = v - base; U.push(u2[k * 2], u2[k * 2 + 1]); D.push(d2[k * 3], d2[k * 3 + 1], d2[k * 3 + 2]); E.push(e2[k * 3], e2[k * 3 + 1], e2[k * 3 + 2]); }
    if (slab && !o.d.soft && o.f.dug) { // what fell off while the sides were cut with a shovel, more of it under the higher parts. A machine leaves none
      const r = rng((Math.imul(Math.round(o.x * 50), 73856093) ^ Math.imul(Math.round(o.z * 50), 19349663)) >>> 0); for (let i = 1; i < S.length - 1; i++) for (const [j, k, f] of [[S[0].e ? 1 : 0, k0, -1], [m - (S[0].e ? 2 : 1), k1, 1]]) { const h = S[i].pts[k][1], a = pos[at(i, j)], b = pos[at(i + 1, j)], t = pos[at(i, k)], L = a.distanceTo(b); if (h < .35 || L > 4) continue; const steep = h / (Math.hypot(a.x - t.x, a.z - t.z) || 1); for (let n = L * Math.min(5, 1.8 + h * 1.4) * (steep > 1.5 ? 1 : .5); n > r(); n--) { const q = r(), dx = a.x - t.x, dz = a.z - t.z, l = Math.hypot(dx, dz) || 1, off = -.14 + r() * r() * .75, x = lerp(a.x, b.x, q) + dx / l * off, z = lerp(a.z, b.z, q) + dz / l * off, s = .022 + .115 * r() ** 2.6 * Math.min(1.3, .5 + h * .4), g = ter.ground(x, z); if (ter.height && ter.height(x, z) - g > .16) continue; lump(x, Math.max(g, ter.height ? ter.height(x, z) : g) + s * .18, z, s, r, P, N, U, D, E, C); }
        const t1 = pos[at(i + 1, k)]; for (let n = L * 2.2; n > r(); n--) { const q = r(), w = .02 + .10 * r() * r(), s = .010 + .022 * r() ** 2; lump(lerp(t.x, t1.x, q) + (a.x - t.x) * w, lerp(t.y, t1.y, q) + (a.y - t.y) * w, lerp(t.z, t1.z, q) + (a.z - t.z) * w, s, r, P, N, U, D, E, C); } } } // and crumbs that hang on just under the edge
  }
  pad(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('dye', new THREE.Float32BufferAttribute(D, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(E, 3)); // Crumbs come last, the biggest first: whoever has no time for the small ones stops earlier.
  const all = X.length; C.sort((a, b) => b.s - a.s); let big = all; for (const c of C) { for (const i of c.T) X.push(i); if (c.s > .055) big = X.length; } g.setIndex(X); g.userData.crumbs = [all, big, X.length]; return g;
}

// several of these as one
function weld(L) {
  const g = new THREE.BufferGeometry(), at = []; let n = 0, m = 0; for (const q of L) { at.push(n); n += q.attributes.position.count; m += q.index.count; }
  for (const k in L[0].attributes) { const s = L[0].attributes[k].itemSize, a = new Float32Array(n * s); L.forEach((q, i) => a.set(q.attributes[k].array, at[i] * s)); g.setAttribute(k, new THREE.BufferAttribute(a, s)); }
  const X = new Uint32Array(m); let o = 0; L.forEach((q, i) => { for (const v of q.index.array) X[o++] = v + at[i]; }); g.setIndex(new THREE.BufferAttribute(X, 1)); g.userData.crumbs = [m, m, m]; return g;
}

// ---------------------------------------------------------------- static world built from the feature list
export class Props {
  constructor(engine) {
    this.e = engine; this.snowMat = material({ ...SHAPED, uniforms: { ...snowMaps(), uHand: G.uHand, uGhost: { value: 0 } } }); this.ghostMat = material({ ...SHAPED, uniforms: { ...snowMaps(), uHand: G.uHand, uGhost: { value: 1 } } }); this.pm = propMaterial(); this.rm = material({ ...ROCK, uniforms: use('uRockM', 'uRockTint', 'uRockA', 'uRockB', 'uRockP', 'uRockS', 'uRockW') }); this.dep = plainDepth(); this.site = []; this.people = new People(engine, focusU); early.lit.push(this.snowMat, this.pm);
    const mk = m => { const q = new THREE.Mesh(new THREE.BufferGeometry(), m); q.frustumCulled = false; engine.scene.add(q); q.cast = engine.caster(q, this.dep, 3); return q; }; this.snow = mk(this.snowMat); this.hard = mk(this.pm); this.rock = mk(this.rm); this.caps = mk(this.snowMat); this.dug = mk(this.snowMat); this.bounds = new Bounds(engine, this.pm, this.dep); this.lift = new Lift(engine); this.tram = new Tram(engine, this.pm, this.dep); this.built = new Built(engine, this.pm, this.dep, this.lift);
    const still = new THREE.Matrix4(), cast = (geometry, minC) => { const mesh = { geometry, matrixWorld: still, visible: false }, c = engine.caster(mesh, this.dep, 3, minC); return { mesh, c }; }; this.cast = cast; this.strips = [cast(new THREE.BufferGeometry(), 2), cast(new THREE.BufferGeometry(), 2)]; this.runs = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.BufferGeometry(), this.pm); m.frustumCulled = false; m.visible = false; engine.scene.add(m); return m; }); this.ball = new THREE.Sphere();
  }
  set(mesh, g) {
    mesh.geometry.dispose(); mesh.cast.m.geometry.dispose(); mesh.geometry = mesh.cast.m.geometry = g; mesh.visible = !!(g.attributes.position?.count);
    if (g.userData.crumbs) { const c = mesh.cast.m.geometry = new THREE.BufferGeometry(); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]); c.setIndex(g.index); this.sift(mesh); }
  }
  // crumbs at the foot of a cut face: all of them, the bigger ones or none, in the picture and in the shadows
  sift(mesh) { const n = mesh.geometry.userData.crumbs, [seen, cast] = this.e.q?.crumbs ?? [2, 1]; if (!n) return; mesh.geometry.setDrawRange(0, n[seen]); mesh.cast.m.geometry.setDrawRange(0, n[cast]); }
  // the venue: a part for every 96 m square, sorted down the hill (see `strip`)
  dress(T, spec) {
    // Moving a rail or changing its height shouldn't rebuild every city block.
    const cacheable = T.district && !spec.lift && !spec.markers && !T.features.some(o => o.f.t === 'gate');
    if (cacheable && this.district === T.district) return this.districtHeaps;
    this.district = cacheable ? T.district : null;
    for (const q of this.site) { this.e.uncast(q.c); q.c.m.geometry.dispose(); } this.site = []; const S = new Site(T); if (spec.park) dressPark(S, spec); else if (DRESS[spec.dress]) DRESS[spec.dress](S, spec); else if (T.lines?.length) contest(S, spec, groomer); else if (T.glade) wild(S, T.glade);
    else { if (T.district) dressPark(S, T.district); else if (spec.lift) resort(S, spec); for (const o of T.features) if (o.f.t === 'gate') { const F = S.at(o.x, o.z, o.f.r || 0); S.arch(F, Math.max(6.4, o.p.w), F.snow(0, 0) + 4.1, SIGN.park, { tall: .8 }); } }
    if (spec.markers) poles(S, spec); if (spec.lift || spec.lifts) this.lift.build(S, T, spec); else this.lift.clear(); if (spec.tram) this.tram.build(S, T, spec); else this.tram.clear();
    const cells = [...S.cells.values()].filter(g => g.count).sort((a, b) => a.row - b.row || a.col - b.col), J = join(cells); J.parts.forEach((q, i) => { const ball = q.g.boundingSphere, { mesh, c } = this.cast(q.g, 0); ball.radius += 3; c.m.frustumCulled = true; this.site.push({ mesh, c, ball, row: cells[i].row, start: q.start, end: q.start + q.count }); }); for (const s of this.strips) { s.mesh.geometry.dispose(); s.mesh.geometry = s.c.m.geometry = J.part(); s.mesh.visible = false; } for (const m of this.runs) { m.geometry.dispose(); m.geometry = J.part(); m.visible = false; } this.people.load(S.people, 5, T); this.e.screens = S.screens; this.districtHeaps = S.heaps; return S.heaps;
  }
  // What is in view is drawn in one to three runs of squares. For shadows the squares near the camera count one by one, all further down the hill as one, all further up as another
  strip(cam) {
    const view = viewOf(cam), z = cam.position.z / 96, lo = [1e9, 1e9], hi = [0, 0], b = this.ball, R = this.runs; let k = -1, from = 0, to = 0; const put = () => { if (k < 0) return; R[k].geometry.setDrawRange(from, to - from); R[k].visible = true; }; for (const m of R) m.visible = false;
    for (const q of this.site) { const d = q.row + .5 - z, near = Math.abs(d) < 1.6; q.mesh.visible = near; b.copy(q.ball); if (view.intersectsSphere(b)) { if (k < 0 || q.start - to > 9000 && k < 2) { put(); k++; from = q.start; } to = q.end; } if (near) continue; b.radius += 25; if (view.intersectsSphere(b)) { const i = d < 0 ? 0 : 1; lo[i] = Math.min(lo[i], q.start); hi[i] = Math.max(hi[i], q.end); } }
    put(); this.strips.forEach((s, i) => { s.mesh.visible = hi[i] > lo[i]; if (s.mesh.visible) s.mesh.geometry.setDrawRange(lo[i], hi[i] - lo[i]); });
  }
  rebuild(T, spec) { this.job = null; for (const _ of this.steps(T, spec)); }
  // The same while somebody rides: a piece with every picture (in update), for all at once would hold the game for a tenth of a second
  soon(T, spec) { this.job = { T, steps: this.steps(T, spec, 3) }; }
  *steps(T, spec, few = 1e9) {
    { const L = T.features.filter(o => o.d.pipe); G.uPipes.value.forEach((v, i) => { const o = L[i >> 1]; if (!o) v.set(0, 0, 0, 0); else if (i & 1) v.set(o.p.w / 2 + 2, o.p.len + 3, .12, 0); else v.set(o.x, o.z, o.c, o.s); }); }
    this.bounds.load(T, spec); const g = new Geo(), heaps = buildProps(g, T.features, T).concat(this.dress(T, spec)), L = T.features.filter(o => !o.f.dug), parts = []; yield;
    for (let i = 0; !i || i < L.length; i += few) { parts.push(shapedGeometry(L.slice(i, i + few), T, i ? [] : heaps)); yield; }
    this.set(this.snow, parts.length > 1 ? weld(parts) : parts[0]); yield; this.dugSet(T); { const r = rocks(T.features, T); this.set(this.rock, r.rock); this.set(this.caps, r.snow); } yield;
    this.set(this.hard, g.build());
  }
  dugSet(T) { this.set(this.dug, shapedGeometry(T.features.filter(o => o.f.dug), T)); } // jumps shovelled by hand change often, so they have their own mesh
  update(t, game) {
    if (this.job && (this.job.T !== game?.T || this.job.steps.next().done)) this.job = null;
    if (game) { const R = game.rider, e = this.e, dt = Math.min(.1, Math.max(0, t - (this.t0 ?? t))); this.t0 = t; liveBuild(e, game.focus); if (R && R.mode === 'air' && R.airT > .35) this.hung = R.airT; const joy = !R || game.mode !== 'ride' && game.mode !== 'replay' ? .3 : R.mode === 'bail' ? 0 : R.mode === 'air' && R.airT > .35 || R.mode === 'rail' ? 1 : R.landT < 2.2 && this.hung > .6 ? 1 : .15; if (R?.mode === 'ground' && R.landT > 2.2) this.hung = 0; this.people.share = e.q?.crowd ?? 1; this.people.near = e.q?.crowdNear ?? 26; this.people.update(e.cam, dt, joy); }
    this.bounds.update(this.e.cam.position); this.lift.update(t, this.e.cam, game?.wind); this.tram.update(t, this.e.cam); this.built.update(t, this.e.cam); this.strip(this.e.cam);
    if (this.seen !== this.e.q) { this.seen = this.e.q; this.warm = 3; this.sift(this.snow); this.sift(this.dug); } if (this.warm > 0) { this.warm--; for (const L of this.people.lods) if (!L.m.visible) { L.m.visible = true; L.g.instanceCount = 1; } for (const s of this.lift.sets) for (const q of s) { q.m.visible = true; q.m.count = q.c.m.count = Math.max(1, q.m.count); } this.people.last.set(1e9, 0, 0); } else if (this.warm === 0) { this.warm = -1; for (const L of this.people.lods) L.m.visible = L.g.instanceCount > 0 && this.people.list.length > 0; if (!this.lift.on && !this.lift.more.length) this.lift.clear(); } // everything that can come into view is drawn once before the ride
  }
}
