// Frozen lakes, sea ice floes, tabular & sculpted icebergs, and glacier/crevasse shading.
// Optical absorption of pure glacial ice (red absorbed strongly, blue/cyan transmitted): S. G. Warren & R. E. Brandt, Optical constants of ice from the ultraviolet to the microwave (2008).
// Internal reflection & refraction of lake ice (n = 1.31): Snell parallax across three fracture depths.
import * as THREE from 'three';
import { G, use, material } from './shaders.js';
import { TRACKS } from './snow.js';
import { clamp, lerp } from '../util.js';

const V4 = (...a) => new THREE.Vector4(...a);
// x: glacier/crevasse strength (0 off), yz: flow direction (cos, sin), w: min elevation (metres)
G.uGlacier = { value: V4(0, 0, -1, -1e5) };

// ---- glacier ice for the ground material. ab: how deep in a crevasse the spot lies (crevasse.js writes it where trees write the shade under their crowns; 0 outside), rk: how much of it is rock
// Snow turns to firn and firn to ice as it is buried: white with a grey line for every summer near the rim, then bluer the deeper it goes, because ice swallows red light a hundred times faster than blue (S. Warren, R. Brandt 2008)
export const GLACIER = /* glsl */`uniform vec4 uGlacier;
vec3 glacier(vec3 c, float rk, float ab, vec3 P, vec3 Nm, vec3 V, float d, float sv, vec3 amb){
  float slope = length(Nm.xz)/max(Nm.y, .05), dm = max(0., ab*255. - 40.)*.0651, in1 = smoothstep(.12, .30, ab), high = smoothstep(uGlacier.w - 40., uGlacier.w + 80., P.y);
  float n1 = ns(P.xz*.0061 + .13), n2 = ns(P.xz*.043 + P.y*.031), wall = max(in1, smoothstep(1.32, 1.62, slope + (n1 - .5)*.7 + (n2 - .5)*.35)*uGlacier.x*high)*(1. - rk); if (wall < .01) return c;
  vec2 al = vec2(-Nm.z, Nm.x)/max(length(Nm.xz), .02); float run = smoothstep(-.35, .35, abs(al.x) - abs(al.y) + (ign() - .5)*.5) > .5 ? P.x : P.z + 37., fine = smoothstep(120., 20., d); // along the wall
  float y = P.y + (ns(P.xz*.023) - .5)*.7 + (ns(vec2(run*.007, .37)) - .5)*1.2, yr = y*.72, line = ns(vec2(.31, floor(yr)*.0731 + .02)), f = fract(yr), dirt = smoothstep(.10, .0, abs(f - .5) - .02*line)*smoothstep(.42, .62, line)*mix(.35, 1., fine); // a summer's dust, one line for every 1.4 m of old snow
  float deep = in1 > .01 ? smoothstep(.6, 9.5, dm) : smoothstep(.30, .70, ns(P.xz*.0093 + P.y*.013 + .4)*.7 + ns(vec2(run*.03, P.y*.06))*.4), flute = ns(vec2(run*.37, P.y*.045)), chip = ns(vec2(run*.83 + P.y*.21, P.y*.71)); // blue where the ice has just broken off, white where the sun has crumbled it
  vec3 N = normalize(Nm + vec3(al.x, 0., al.y)*(flute - .5)*.9*mix(.4, 1., fine) + (vec3(chip, ns(vec2(run*.61, P.y*.93)), ns(P.xz*.93)) - .5)*.55*fine);
  vec3 alb = mix(vec3(.83, .885, .925), mix(vec3(.46, .70, .82), vec3(.20, .47, .68), smoothstep(.35, 1., deep + (flute - .5)*.6)), clamp(deep*1.25 + (chip - .5)*.35, 0., 1.)); alb *= 1. - .22*dirt*(1. - .8*deep);
  float nl = max(dot(N, uSun), 0.), nv = max(dot(N, V), .05), F = .018 + .5*pow(1. - nv, 5.), open = in1 > .01 ? mix(1., 1./(1. + dm*.42), in1) : 1.; vec3 R = reflect(-V, N), H = normalize(V + uSun), sun = uSunCol*gRed*sv;
  // light that went into the ice next door and comes out here has lost its red. It is what makes the shade in a crevasse glow
  vec3 glow = (uSunCol*gRed*max(uSun.y, 0.)/PI*.5 + amb)*vec3(.045, .20, .34)*(in1 > .01 ? 1.8*smoothstep(0., 2., dm)/(1. + dm*.12 + dm*dm*.035) : .9*deep);
  vec3 g = alb*(sun*(nl*.8 + .10)/PI + amb*open) + glow + sun*F*D_ggx(sat(dot(N, H)), .16)*.35*sat(nl*4.) + skyLod(vec3(R.x, abs(R.y) + .05, R.z), 3.)*F*.6*open;
  return mix(c, g, wall)*(1. - .28*smoothstep(.05, .14, ab)*(1. - in1)); }
`;

// ---- Frozen Lake Shader (reuses Water's radial mesh, clipped by uPool)
const REACH = 30000, ROUND = 7.43e6;
const FLOOR = /* glsl */`float floorAt(vec2 p){ vec2 a = abs(p); return a.x < 508. && a.y < 1020. ? textureLod(uPlayH, (p + vec2(512., 1024.))/vec2(1024., 2048.), 0.).r : max(a.x, a.y) < 3990. ? textureLod(uMidH, p/8192. + .5, 0.).r : textureLod(uFarH, p/65536. + .5, 0.).r; }
`;
const FROZEN_V = /* glsl */`
uniform float uLevel, uFar; varying vec3 vP;
void main(){
  float r = mix(position.y, uFar, position.z); vec2 e = vec2(cos(position.x), sin(position.x));
  vec3 v = vec3(e.x*r, uLevel - cameraPosition.y - (r > ${REACH.toFixed(1)} ? (r - ${REACH.toFixed(1)})*(r - ${REACH.toFixed(1)})/${(2 * ROUND).toExponential(3)} : 0.), e.y*r);
  v *= min(1., 56000./length(v)); vP = cameraPosition + v; gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}`;

const FROZEN_F = TRACKS + /* glsl */`
varying vec3 vP; uniform sampler2D uPool, uFarN; uniform highp sampler2D uPlayH, uMidH, uFarH;
uniform float uLevel, uTop, uSeed, uTreeLine, uForest;
float ns(vec2 p){ return texture2D(uNoise, p).r; }
${FLOOR}
float rise(vec2 p){ return (max(abs(p.x), abs(p.y)) < 3990. ? textureLod(uMidH, p/8192. + .5, 0.).r : textureLod(uFarH, p/65536. + .5, 0.).r) - uLevel; }
vec3 land(vec3 X){ bool in8 = max(abs(X.x), abs(X.z)) < 3990.; vec4 g = in8 ? textureLod(uMidN, X.xz/8192. + .5, 1.) : vec4(textureLod(uFarN, X.xz/65536. + .5, 0.).rg*1.4, 1., .9); vec3 N = normalize(vec3(-g.x, 1., -g.y)); float n = textureLod(uNoise, X.xz*.0031 + X.y*.0007, 0.).r - .5, rk = smoothstep(.72, .98, length(g.xy) + n*.7), wood = uForest*smoothstep(uTreeLine + 60., uTreeLine - 160., X.y)*smoothstep(-.12, .08, n)*(1. - rk);
  vec3 alb = mix(mix(vec3(.87, .895, .925), vec3(.15, .14, .135), rk), vec3(.055, .062, .06), wood*.85); if (uSun.y < .3) gRed = exp(uLow*clamp(X.y - uFog.z, -2500., 2500.)); return alb*(uSunCol*gRed*max(dot(N, uSun), 0.)/PI*g.b*cloudShade(X) + uUp*mix(.62, 1., g.a)); }
#if STEPS > 0
vec4 mirror(vec3 P, vec3 R, float sg, float t){ float l = max(length(R.xz), .02), tr = R.y/l, best = -1e3, tb = t, was = 0., th = -1.; vec2 D = R.xz/l; if (tr > 2.5) return vec4(0.); t *= mix(1., GROW, ign());
  for (int i = 0; i < STEPS; i++){ float n = t*GROW + 3., H = rise(P.xz + D*n), a = H/n; if (a > best){ best = a; tb = n; } if (th < 0. && H > tr*n){ float q = max(tr*t - was, 0.); th = mix(t, n, q/(q + H - tr*n + 1e-3)); } if (best - tr > 2.5*sg && th > 0. || tr*n > uTop) break; t = n; was = H; if (n > 32000.) break; }
  float k = smoothstep(-1.9*sg - .001, 1.9*sg + .001, best - tr); if (k < .004) return vec4(0.); vec3 X = th > 0. ? vec3(P.xz + D*th, uLevel + tr*th).xzy : vec3(P.xz + D*tb, uLevel + best*tb).xzy; return vec4(applyFog(land(X), X), k); }
#endif
// Cracks. Every family runs one way, wavers, starts and stops. A crack is a wall standing in the ice: looking down at a slant you see it as a pale ribbon that goes down from the line at the top (the ray through the ice either passes it within the thickness of the ice or does not).
// p: metres, dir: across the cracks, gap: metres between them, wide: of the line at the top, thick: of the ice, slip: how far the ray in the ice goes sideways for every metre down. x: the line, y: the ribbon, z: how deep the ray meets it
vec3 cracks(vec2 p, vec2 dir, float gap, float wide, float thick, vec2 slip, float px){
  vec2 al = vec2(-dir.y, dir.x); float v = dot(p, al), u = dot(p, dir) + (ns(vec2(v*.004, .31) + gap*.013) - .5)*gap*2.4 + (ns(vec2(v*.031, floor(dot(p, dir)/gap*.25)*.37 + gap*.07)) - .5)*gap*.38 + (ns(vec2(v*.19, gap*.03)) - .5)*min(gap*.10, .7), q = u/gap, id = floor(q), at = (id + .5 + (fract(sin(id*91.7 + gap)*4375.5) - .5)*.7)*gap - u; // metres to the crack of this strip
  float on = smoothstep(.50, .56, ns(vec2(v/gap*.021 + id*.173, id*.317 + gap*.11))), w = wide*(.35 + 1.3*ns(vec2(v*.17, id*.53))), l = on*clamp((w + px)/max(px, w) - 0., 0., 1.)*smoothstep(w*.5 + px, max(w*.5 - px, 0.), abs(at))*min(1., w/px + .10);
  float go = dot(slip, dir), t = at/(abs(go) > 1e-3 ? go : 1e-3), r = on*step(0., t)*smoothstep(thick, thick*.25, t)*smoothstep(.02, .20, abs(go)); return vec3(l, r, t); }
void main(){
  vec3 P = vP, r = P - uCam; float d = length(r); r /= d;
  if (d > ${(REACH * .95).toFixed(1)}){ d = min((uCam.y - uLevel)/max(-r.y, 1e-5), 130000.); P = uCam + r*d; }
  vec3 V = -r;
  #ifdef LAKE
  if (max(abs(P.x), abs(P.z)) < 4000. ? textureLod(uPool, P.xz/8192. + .5, 0.).r < .4 : textureLod(uPool, P.xz/65536. + .5, 0.).g < .4) discard;
  #endif
  float dep = max(0., uLevel - floorAt(P.xz)), px = d*.0011/max(V.y, .06), near = smoothstep(70., 12., d);
  // drifts lie along the wind and are frozen on. The numbers are those of frozenSnow() in src/ice.js; close by the edge is eaten out finer
  vec2 wp = vec2(P.x*.8 - P.z*.6, P.x*.6 + P.z*.8); float s0 = uSeed*.17, d1 = ns(wp*vec2(.0038, .0105) + s0), d2 = ns(wp*vec2(.0125, .038) + .41), d3 = ns(wp*vec2(.042, .11) + .73), e1 = ns(wp*vec2(.13, .47) + .2), e2 = ns(wp*vec2(.71, 1.9) + .6);
  float bank = smoothstep(.55, .03, dep + (d2 - .5)*.5), f = max(d1*.55 + d2*.29 + d3*.16, bank*.72) + ((e1 - .5)*.055 + (e2 - .5)*.03)*smoothstep(400., 60., d), snow = smoothstep(.505, .565, f), dust = smoothstep(.40, .54, f)*(.18 + .5*smoothstep(.42, .62, e1))*.55;
  vec4 tk = d < 120. ? trkL(P.xz, max(.06, d*.003)) : vec4(0.); float scrape = sat(tk.r*24. + tk.b*.85 + tk.a*.45)*(1. - snow); // an edge on bare ice leaves white grooves
  // what is in the ice
  vec3 q = refract(-V, vec3(0., 1., 0.), 1./1.31); vec2 slip = q.xz/max(-q.y, .3); float thick = .55;
  vec3 k1 = cracks(P.xz, vec2(.94, .34), 47., .16, thick, slip, px), k2 = cracks(P.xz, vec2(-.42, .907), 21., .035, thick, slip, px), k3 = vec3(0.), k4 = k3; float bub = 0., old = smoothstep(.35, .62, ns(P.xz*.0071 + .8)); // old: windows of clear black ice between ice that froze from slush and is grey
  #ifndef FAST
  if (d < 220.) k3 = cracks(P.xz, vec2(.55, -.835), 7.3, .014, thick, slip, px)*smoothstep(220., 120., d); if (d < 60.) k4 = cracks(P.xz, vec2(.17, .985), 1.9, .004, .16, slip, px)*smoothstep(60., 25., d);
  // gas from the bottom freezes in as flat white discs, one above the other
  if (d < 45.) for (int i = 0; i < 4; i++){ float t = .06 + .12*float(i); vec2 g = (P.xz + slip*t)*1.9, c = floor(g), h = vec2(hash1(c), hash1(c + 5.3)), z = g - c - .25 - .5*h; float cl = smoothstep(.50, .66, ns(c*.043 + .15)), R = (.03 + .15*fract(h.x*7.1)*fract(h.x*3.3))*(.6 + .5*fract(h.y*3.7 + float(i)*.37)); bub = max(bub, cl*step(.45, fract(h.y*5.3 + h.x))*smoothstep(R, R*.72, length(z)*(1. + .9*(ns(g*.9 + h) - .5)))*exp(-t*2.6)*smoothstep(45., 20., d)); }
  #endif
  float line = max(max(k1.x, k2.x), max(k3.x, k4.x)), rib = 0.; { vec3 k[4]; k[0] = k1; k[1] = k2; k[2] = k3; k[3] = k4; for (int i = 0; i < 4; i++) if (k[i].y > 0.){ vec2 X = P.xz + slip*k[i].z; rib = max(rib, k[i].y*(.10 + .55*smoothstep(.38, .75, ns(vec2(X.x + X.y, k[i].z*2.2)*.33 + float(i)*.3)))*exp(-k[i].z*2.2)); } } rib *= near*.9 + .1; // the face of a crack is shells and feathers: some of it shines, some lets you through
  vec2 g = (vec2(ns(P.xz*.043 + .1), ns(P.xz*.043 + .6)) - .5)*.010 + (vec2(ns(P.xz*.9), ns(P.xz*.9 + .5)) - .5)*.018*near*(1. + 3.*scrape); vec3 N = normalize(vec3(g.x, 1., g.y)); float sv = sunVis(P, vec3(0., 1., 0.)); vec3 amb = giAt(P).rgb, E = uSunCol*gRed*sv*max(uSun.y, 0.)/PI + amb*.95;
  vec3 clear = mix(vec3(.0045, .016, .021), vec3(.055, .085, .080), exp(-dep*1.1)), body = mix(clear, vec3(.115, .170, .190), (1. - old)*(.35 + .65*ns(P.xz*.11))*.8); body = mix(body, vec3(.42, .56, .62), rib*.55); body = mix(body, vec3(.66, .74, .78), clamp(bub*.6 + line*.62, 0., .9)); body = mix(body, vec3(.72, .79, .84), scrape*.8);
  float rough = clamp(.035 + .10*(1. - old)*ns(P.xz*.37) + .3*scrape + .16*dust + .1*line, .035, .42), nv = max(dot(N, V), .02), F = (.018 + .982*pow(1. - nv, 5.))/(1. + 6.*rough*rough*8.); vec3 R = reflect(-V, N), H = normalize(V + uSun); R.y = max(abs(R.y), .012); R = normalize(R);
  #if STEPS > 0
  vec4 m = mirror(P, R, rough*.30 + .002, max(4., dep*3. + 8.));
  #else
  vec4 m = vec4(0.);
  #endif
  float al = max(rough*rough, .003); vec3 cIce = body*E*(1. - F) + mix(skyLod(R, 1. + rough*9.), m.rgb, m.a)*F + uSunCol*gRed*sv*min(F*D_ggx(sat(dot(N, H)), al)*.25/max(nv, .1), 9.)*(1. - m.a);
  cIce = mix(cIce, E*vec3(.80, .84, .88), dust*(1. - scrape)); vec3 c = cIce;
  if (snow > .005){ vec2 e = vec2(.0045, 0.), z = vec2(ns(wp*vec2(.13, .47) + .2 + e) - e1, ns(wp*vec2(.13, .47) + .2 + e.yx) - e1)*vec2(.13, .47)/.0045*.10 + vec2(ns(wp*vec2(.042, .11) + .73 + e) - d3, ns(wp*vec2(.042, .11) + .73 + e.yx) - d3)*vec2(.042, .11)/.0045*.35; z *= smoothstep(500., 80., d)*(1. - .7*bank); vec2 w = vec2(z.x*.8 + z.y*.6, -z.x*.6 + z.y*.8);
    float ao = clamp(1. - tk.r*4.5, .65, 1.); vec3 Ns = normalize(vec3(-w.x, 1., -w.y)); c = mix(cIce, snowLit(P, Ns, vec3(0., 1., 0.), V, d, sv, amb, ao, .85, vec3(.985, .995, 1.)), snow); }
  gl_FragColor = vec4(applyFog(c, P), 1.); // it lies still, so the frames may add up for as long as they like
}`;

// ---- Procedural Iceberg & Sea Ice Floe Geometries (non-indexed for crisp faceted glacial planes)
function buildHull(rings, sides, capTop, jitter, shapeFn) {
  const pos = [], nrm = [], info = [];
  // sample irregular polygon outline once per radial angle
  const prof = Array.from({ length: sides }, (_, i) => {
    const a = i / sides * Math.PI * 2;
    const r = 1 + jitter * (Math.sin(a * 3 + 1.1) * .12 + Math.cos(a * 5 - .7) * .08 + Math.sin(a * 2 + .4) * .09);
    return { c: Math.cos(a), s: Math.sin(a), r, a };
  });
  const pt = (ri, si) => {
    const R = rings[ri], P = prof[si % sides], k = shapeFn ? shapeFn(R, P, ri, si) : null;
    const rad = P.r * (k?.r ?? R.r), y = k?.y ?? R.y;
    return [P.c * rad, y, P.s * rad, k?.cap ?? R.cap, k?.cav ?? R.cav];
  };
  const pushTri = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); nrm.push(nx, ny, nz); info.push(p[3], p[4]); }
  };
  for (let ri = 0; ri < rings.length - 1; ri++) {
    for (let si = 0; si < sides; si++) {
      const a = pt(ri, si), b = pt(ri, si + 1), c = pt(ri + 1, si + 1), d = pt(ri + 1, si);
      pushTri(a, c, b); pushTri(a, d, c);
    }
  }
  if (capTop) {
    const topR = rings.length - 1, mid = capTop();
    for (let si = 0; si < sides; si++) pushTri(pt(topR, si), mid, pt(topR, si + 1));
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 2));
  return g;
}

// 1. Tabular iceberg: flat snow mesa, fluted calved vertical walls, wave-cut waterline notch, submerged turquoise foot
function tabGeo() {
  const rings = [
    { y: -.58, r: .84, cap: 0, cav: .6 }, // deep keel
    { y: -.14, r: 1.13, cap: 0, cav: .75 }, // submerged turquoise foot
    { y: .03, r: .92, cap: 0, cav: .95 }, // wave-cut waterline notch
    { y: .19, r: 1.02, cap: 0, cav: .35 }, // overhang lip
    { y: .58, r: 1.00, cap: 0, cav: .15 }, // vertical fluted wall
    { y: .93, r: .98, cap: .5, cav: 0 }, // cornice edge
    { y: 1.00, r: .82, cap: 1, cav: 0 }, // snow mesa margin
  ];
  return buildHull(rings, 16, () => [0, 1.01, 0, 1, 0], 1, (R, P, ri, si) => {
    const flute = ri === 3 || ri === 4 ? (si & 1 ? .035 : -.03) : 0;
    const mesa = ri >= 5 ? .025 * Math.sin(P.a * 2 + .8) : 0;
    return { r: R.r + flute, y: R.y + mesa };
  });
}

// 2. Sculpted / pinnacled calved iceberg: dramatic asymmetric twin ridges, carved blue saddle, sharp fracture facets
function spireGeo() {
  const rings = [
    { y: -.60, r: .82, cap: 0, cav: .65 },
    { y: -.15, r: 1.10, cap: 0, cav: .75 },
    { y: .03, r: .91, cap: 0, cav: .92 },
    { y: .22, r: .94, cap: 0, cav: .35 },
    { y: .52, r: .68, cap: .15, cav: .25 },
    { y: .82, r: .34, cap: .45, cav: .10 },
  ];
  return buildHull(rings, 14, () => [-.12, 1.0, .05, .75, 0], 1.15, (R, P, ri) => {
    if (ri <= 2) return null;
    // asymmetric twin-peak silhouette: main spire on -x, secondary ridge on +x, deep carved saddle in between
    const main = Math.exp(-((P.c + .7) ** 2 + (P.s - .15) ** 2) * 1.4);
    const side = Math.exp(-((P.c - .75) ** 2 + (P.s + .2) ** 2) * 1.8) * .68;
    const saddle = Math.exp(-(P.c * P.c) * 4.5);
    const lift = (ri - 2) / 3;
    const y = R.y * (.52 + .62 * Math.max(main, side) - .24 * saddle * lift);
    const r = R.r * (.85 + .22 * Math.max(main, side) - .14 * saddle * lift);
    return { r, y, cav: clamp(R.cav + saddle * .55 * lift) };
  });
}

// 3. Growler / bergy bit: low wave-sculpted faceted ice chunk
function growlerGeo() {
  const rings = [
    { y: -.72, r: .80, cap: 0, cav: .6 },
    { y: -.14, r: 1.08, cap: 0, cav: .75 },
    { y: .05, r: .92, cap: 0, cav: .82 },
    { y: .45, r: .84, cap: .25, cav: .20 },
    { y: .86, r: .46, cap: .85, cav: .05 },
  ];
  return buildHull(rings, 11, () => [.06, 1.0, -.04, .9, 0], 1.25, (R, P, ri) => {
    if (ri < 3) return null;
    return { y: R.y * (.85 + .22 * Math.cos(P.a - .6)) };
  });
}

// 4. Sea ice floe / pancake ice: flat polygonal slab with raised frost rim and deep underwater keel
function floeGeo() {
  const rings = [
    { y: -1.8, r: .88, cap: 0, cav: .7 }, // deep underwater keel so waves never expose a gap
    { y: -.08, r: 1.02, cap: 0, cav: .65 },
    { y: .68, r: 1.00, cap: .15, cav: .20 }, // vertical icy edge
    { y: 1.00, r: .95, cap: .92, cav: 0 }, // raised frost pancake rim
    { y: .86, r: .72, cap: 1.0, cav: 0 }, // interior snow pan
  ];
  return buildHull(rings, 11, () => [0, .88, 0, 1, 0], 1.35);
}

// ---- Shared Glacial Iceberg & Floe Material
const BERG_V = shadow => /* glsl */`
attribute vec2 aInfo; attribute vec4 iPos, iDim; // iPos: x, z, yaw, seed. iDim: rx, h, rz, kind (0 floe, 1 growler, 2 spire, 3 tab)
uniform float uLevel, uTime; uniform vec4 uSurf;
${shadow ? '' : 'varying vec3 vP, vN; varying vec4 vI;'}
void main(){
  float mass = iDim.x*iDim.z*max(iDim.y, .2), light = 1. - smoothstep(14., 750., mass);
  float amp = mix(.015, .09, light)*clamp(uSurf.x, .15, 1.2), ph = uTime*mix(.38, 1.15, light) + iPos.w*6.2832;
  float bob = sin(ph)*amp, roll = cos(ph*.73 + 1.1)*amp*mix(.006, .035, light);
  vec3 p = position*iDim.xyz;
  // subtle per-instance shape variation along fractures
  p.xz *= 1. + .08*sin(p.y*.5 + iPos.w*19. + atan(position.z, position.x)*2.);
  float cr = cos(roll), sr = sin(roll);
  p = vec3(p.x*cr - p.y*sr, p.x*sr + p.y*cr, p.z);
  float c = cos(iPos.z), s = sin(iPos.z);
  vec3 w = vec3(iPos.x + p.x*c - p.z*s, uLevel + p.y + bob, iPos.y + p.x*s + p.z*c);
  ${shadow ? '' : `
  vec3 n = normalize(normal/max(iDim.xyz, vec3(.05)));
  n = vec3(n.x*cr - n.y*sr, n.x*sr + n.y*cr, n.z);
  vN = normalize(vec3(n.x*c - n.z*s, n.y, n.x*s + n.z*c));
  vP = w; vI = vec4(aInfo, iPos.w, iDim.w);`}
  gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.);
}`;

const BERG_F = /* glsl */`
varying vec3 vP, vN; varying vec4 vI;
uniform float uLevel; uniform vec3 uFade;
float ns(vec2 p){ return texture2D(uNoise, p).r; }
void main(){
  vec3 P = vP, V = normalize(uCam - P); float d = length(uCam - P);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  float h = P.y - uLevel, cap = vI.x, cav = vI.y, sd = vI.z, kind = vI.w;
  // conchoidal fracture planes & vertical ablation flutes on calved ice walls
  float n1 = ns(P.xz*.07 + P.y*.05 + sd), n2 = ns(vec2(P.x + P.z, P.y*1.6)*.23 + sd*3.7), n3 = ns(P.xz*.55 + P.y*.42);
  vec3 Nf = normalize(N + vec3(n2 - .5, (n3 - .5)*.5, ns(P.zx*.23 + P.y*.31 + sd) - .5)*mix(.42, .12, cap)*smoothstep(450., 40., d));

  // snow cap on upward-facing tops & shelves (never below waterline)
  float snow = smoothstep(.56, .78, max(cap, N.y + (n1 - .5)*.26))*smoothstep(.04, .26, h);
  if (kind < .5) snow = max(snow, smoothstep(.45, .82, cap)*smoothstep(.02, .14, h)); // snow pan on sea-ice floes

  float sv = sunVis(P, N); vec3 amb = ambient(P, Nf, sv);
  // glacial blue ice: bubble-free dense ice absorbs red -> sapphire-cyan in cavities & undercuts, frosty white-cyan on fractured ridges
  float deepBlue = clamp(cav*.78 + (1. - n1)*.32 + smoothstep(.65, -.1, h)*.45, 0., 1.);
  vec3 iceAlb = mix(vec3(.68, .82, .88), vec3(.10, .38, .56), deepBlue);
  // wet dark-blue splash band right above the waterline
  float wet = smoothstep(.65, .02, h)*smoothstep(-.18, .02, h);
  iceAlb *= mix(1., .62, wet);

  float nl = max(dot(Nf, uSun), 0.), nv = max(dot(Nf, V), .02);
  vec3 H = normalize(V + uSun), R = reflect(-V, Nf);
  float rough = mix(mix(.24, .12, deepBlue), .06, wet), F = .018 + .982*pow(1. - nv, 5.);
  // forward & wrap subsurface scatter through sunlit glacial ridges
  float thin = (1. - cav*.6)*smoothstep(2.5, -.1, h*.12 + cav);
  vec3 sss = uSunCol*gRed*sv*vec3(.14, .56, .74)*(.22*sat((dot(N, uSun) + .45)/1.45) + .55*pow(sat(dot(-V, uSun)), 3.2))*thin;
  vec3 iceC = iceAlb*(uSunCol*gRed*sv*nl/PI*.92 + amb*.96) + sss + uSunCol*gRed*sv*F*D_ggx(sat(dot(Nf, H)), max(rough*rough, .005))*.32*sat(nl*4.) + skyLod(vec3(R.x, abs(R.y) + .04, R.z), 1. + rough*6.)*F*.82;

  // snow cap lit with snowLit for exact match with mountain snow
  vec3 c = iceC;
  if (snow > .01){
    vec3 snC = snowLit(P, Nf, N, V, d, sv, amb, 1. - cav*.25, .75, vec3(.985, .995, 1.));
    c = mix(iceC, snC, snow);
  }
  // subtle foam collar right where waves lap the iceberg
  float collar = exp(-abs(h - .03)*14.)*smoothstep(.35, .75, n3 + .18)*smoothstep(260., 30., d);
  c = mix(c, (uSunCol*gRed*sv*max(uSun.y, 0.)/PI + amb)*vec3(.86, .90, .92), collar*.62);
  // submerged ice foot: glows turquoise beneath the water surface
  if (h < 0.){
    vec3 tr = exp(-uFade*max(-h, 0.)*1.8);
    c = mix(vec3(.02, .11, .16)*(uSunCol*gRed*max(uSun.y, 0.)/PI*sv + amb)*.8, c*vec3(.55, .92, 1.05), tr);
  }
  gl_FragColor = vec4(applyFog(c, P), 1.);
}`;

export class IceField {
  constructor(e, sheetGeo, waterU) {
    this.e = e; this.sheetGeo = sheetGeo; this.wu = waterU;
    this.uSeed = { value: 0 };
    // frozen lake mesh (shown only when T.frozen is true)
    this.frozenMesh = new THREE.Mesh(sheetGeo);
    this.frozenMesh.frustumCulled = false; this.frozenMesh.renderOrder = -4; this.frozenMesh.visible = false; this.frozenMesh.userData.still = true;
    // procedural instanced meshes for icebergs (tabular, spire, growler) and sea ice floes
    this.geos = { tab: tabGeo(), spire: spireGeo(), growler: growlerGeo(), floe: floeGeo() };
    this.mat = material({ vert: BERG_V(false), frag: BERG_F, uniforms: { uLevel: waterU.uLevel, uSurf: waterU.uSurf, uFade: waterU.uFade }, side: THREE.FrontSide });
    this.depMat = new THREE.ShaderMaterial({ vertexShader: 'precision highp float;\n' + BERG_V(true), fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }', uniforms: { uLevel: waterU.uLevel, uSurf: waterU.uSurf, uTime: G.uTime }, side: THREE.FrontSide });
    this.meshes = {}; this.casters = [];
    for (const [k, g] of Object.entries(this.geos)) {
      const m = new THREE.Mesh(g, this.mat);
      m.frustumCulled = false; m.visible = false; m.userData.still = true;
      this.meshes[k] = m;
    }
    this.q = { steps: 16, fast: false, floeK: 1, cast: true };
  }
  quality(q) {
    this.q = { steps: q.mirror ?? 16, fast: !!q.fast, floeK: q.floes ?? (q.fast ? .35 : 1), cast: q.iceCast ?? !q.fast };
    if (this.T) this.apply(this.T, this.spec);
  }
  clearCasters() { for (const c of this.casters) this.e.uncast(c); this.casters.length = 0; }
  makeFrozen() {
    const Q = this.q, grow = Math.pow(32000 / 40, 1 / Math.max(4, Q.steps || 4));
    this.frozenMesh.material?.dispose?.();
    this.frozenMesh.material = material({
      vert: FROZEN_V, frag: FROZEN_F,
      uniforms: {
        uLevel: this.wu.uLevel, uFar: this.wu.uFar, uTop: this.wu.uTop, uPool: this.wu.uPool, uSeed: this.uSeed,
        ...use('uPlayH', 'uMidH', 'uFarH', 'uFarN', 'uTreeLine', 'uForest', 'uFine', 'uFineO', 'uTrack', 'uTrackO', 'uTrkF'),
      },
      defines: { STEPS: Q.steps, GROW: grow.toFixed(3), ...(Q.fast && { FAST: 1 }), ...(this.T?.pools && { LAKE: 1 }) },
      side: THREE.DoubleSide,
    });
    if (!this.frozenMesh.parent) this.e.scene.add(this.frozenMesh);
  }
  fill(kind, list, kindId) {
    const m = this.meshes[kind], g = this.geos[kind], n = list.length;
    if (!n) { m.visible = false; g.instanceCount = 0; return; }
    const pos = new Float32Array(n * 4), dim = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const b = list[i], o = i * 4;
      pos[o] = b.x; pos[o + 1] = b.z; pos[o + 2] = b.yaw; pos[o + 3] = b.seed;
      dim[o] = b.rx; dim[o + 1] = b.h; dim[o + 2] = b.rz; dim[o + 3] = kindId;
    }
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 4));
    g.setAttribute('iDim', new THREE.InstancedBufferAttribute(dim, 4));
    g.instanceCount = n; m.visible = true;
    if (!m.parent) this.e.scene.add(m);
  }
  apply(T, spec) {
    this.T = T; this.spec = spec; this.clearCasters();
    // Glacier / crevasse shading uniform (0 on non-glacier mountains)
    const W = spec?.water, gl = spec?.glacier ?? W?.glacier ?? (T.crevasses?.length ? .6 : 0);
    if (gl) {
      const amt = typeof gl === 'object' ? clamp(gl.amount ?? .85) : clamp(Number(gl) || .85);
      const ang = typeof gl === 'object' ? (gl.dir ?? 0) : 0;
      const elev = typeof gl === 'object' ? (gl.elev ?? -1e5) : -1e5;
      G.uGlacier.value.set(amt, Math.sin(ang), -Math.cos(ang), elev);
    } else { // floes on the water do not make the slopes above it a glacier: a place that has one says so
      G.uGlacier.value.set(0, 0, -1, 1e6);
    }
    // Frozen lake sheet
    this.uSeed.value = spec?.env?.seed || .2;
    this.frozenMesh.visible = !!T.frozen;
    if (T.frozen) this.makeFrozen();
    // Icebergs & sea ice floes
    const B = T.bergs || [], F = T.floes || [];
    const floeN = Math.round(F.length * this.q.floeK);
    this.fill('tab', B.filter(b => b.kind === 'tab'), 3);
    this.fill('spire', B.filter(b => b.kind === 'spire'), 2);
    this.fill('growler', B.filter(b => b.kind === 'growler'), 1);
    this.fill('floe', floeN < F.length ? F.slice(0, floeN) : F, 0);
    if (this.q.cast) {
      for (const k of ['tab', 'spire', 'growler']) if (this.meshes[k].visible) this.casters.push(this.e.caster(this.meshes[k], this.depMat, 2));
    }
  }
}
