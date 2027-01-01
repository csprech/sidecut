// What the rider wears: outfits, sizes, and how cloth, plastic and skin look. The shapes themselves are draped in tools/human and blended in riderMesh.js.
// Cuts follow winter 2026/27 park clothing: boxy hip-length shells, low-crotch wide trousers that stack on the boot, big mitts, cylindrical goggles.
import { BI } from '../skeleton.js';
import { clamp } from '../util.js';

// colours: jacket, trousers, boots, hands, helmet or hat, lens, neck gaiter, goggle frame, goggle strap, cord. c2 is the pattern's second colour. shell, cloth: what jacket and trousers are made of: 0 ripstop, 1 smooth shell, 3 denim
export const BODIES = ['Male', 'Female'], HAIRS = ['Ponytail', 'Loose', 'Tucked'], TOPS = ['Shell', 'Anorak', 'Hoodie'], HEADS = ['Helmet', 'Beanie', 'Hood up'], STRAPS = ['Under helmet', 'Over helmet'], HANDS = ['Mitts', 'Gloves'], PATS = ['Plain', 'Check', 'Camo', 'Two-tone'], PACKS = ['None', 'Backpack'], MASKS = ['Over the nose', 'Round the neck'];
// Accessories come with the outfit and can be taken off again. Hardware (KIT) belongs to the board and stays when the clothes change.
export const HELMS = ['Classic', 'Visor', 'Full face'], HATS = ['Cuffed', 'Pom-pom', 'Earflaps'], GOGS = ['Framed', 'Frameless'], LENSES = ['Mirror', 'Smoke', 'Prism'], AUDIOS = ['None', 'Headphones'], CAMS = ['None', 'Head', 'Chest'], CLIPS = ['None', 'Lift pass', 'Radio', 'Race bib'], HIPS = ['None', 'Hip pack', 'Pocket chain'], CARRIES = ['None', 'Shovel and probe', 'Rope and ice axe'];
// Finishes for buckles, clips and binding parts: steel, black oxide, gold, oil slick.
export const FINISH = `vec3 finish(float kind, vec3 N, vec3 V, vec3 L){ if (kind < .5) return vec3(.47, .48, .50); if (kind < 1.5) return vec3(.055, .057, .062); if (kind < 2.5) return vec3(.68, .43, .13); float t = dot(N, V)*1.15 + dot(L, vec3(5., 9., 7.)); return .10 + .52*(.5 + .5*cos(6.2832*(t + vec3(.02, .36, .68)))); }`;
export const KIT = { lace: ['Dual dial', 'Laces'], bind: ['Two-strap', 'Step-in'], back: ['Solid', 'Skeletal', 'Winged'], metal: ['Steel', 'Black', 'Gold', 'Oil slick'], stomp: ['Studs', 'Chevrons', 'Dots', 'Paw', 'None'], nose: ['None', 'Camera'], leash: ['None', 'Coiled'] };
// sizes go from 0 to 1: [key, name, what 0 means, what 1 means]
export const SIZES = [['jw', 'Jacket fit', 'slim', 'very baggy'], ['jl', 'Jacket length', 'hip', 'long'], ['pw', 'Trouser fit', 'slim', 'very baggy'], ['pl', 'Trouser length', 'to the boot', 'stacked']], CUTS = [['Regular', { jw: .22, jl: .15, pw: .25, pl: .2 }], ['Baggy', { jw: .74, jl: .5, pw: .86, pl: .6 }], ['Extra baggy', { jw: 1, jl: .8, pw: 1, pl: .95 }]];
export const OUTFITS = [
  { name: 'Blackout', c: ['#25262b', '#1f2024', '#d8d8d4', '#e9e8e3', '#1a1b1e', '#8c5a38', '#1c1d21', '#121316', '#25262a', '#101113'], c2: '#3a3c42' },
  { name: 'Deep forest', c: ['#21432f', '#18191b', '#1c1d1f', '#c4a873', '#18191b', '#ff9a3c', '#ddd5c2', '#18191b', '#ddd5c2', '#ddd5c2'], c2: '#142a1e' },
  { name: 'Rust and stone', c: ['#a5482a', '#b6ab95', '#2b241f', '#2b241f', '#e6e0d3', '#3fb6c9', '#2b241f', '#e6e0d3', '#a5482a', '#2b241f'], c2: '#7a321c', top: 1, cloth: 3 },
  { name: 'Cobalt', c: ['#2049b0', '#1a1c21', '#e2e3e4', '#1a1c21', '#1a1c21', '#e25b8d', '#1a1c21', '#f0efe9', '#2049b0', '#f0efe9'], c2: '#16327a', shell: 1 },
  { name: 'Grey hoodie, wine pants', c: ['#8d8e8f', '#5a1a2a', '#1b1819', '#1b1819', '#e3dccb', '#f0a53a', '#1b1819', '#1b1819', '#5a1a2a', '#e3dccb'], c2: '#6d6e70', top: 2, head: 1, hands: 1, cloth: 3 },
  { name: 'Field check', c: ['#77744b', '#2c2822', '#b4966a', '#b4966a', '#2c2822', '#e8b04a', '#2c2822', '#2c2822', '#77744b', '#2c2822'], c2: '#332d22', pat: 1, cloth: 3 },
  { name: 'Lilac and cream', c: ['#a898c2', '#e2dccf', '#d9d6d0', '#2a2730', '#e2dccf', '#6f5cff', '#2a2730', '#e2dccf', '#a898c2', '#2a2730'], c2: '#7f6fa0', shell: 1, cloth: 1 },
  { name: 'Camo and hood', c: ['#1c1d1f', '#74705a', '#1c1d1f', '#1c1d1f', '#1c1d1f', '#c7ccd2', '#b9502b', '#1c1d1f', '#b9502b', '#b9502b'], c2: '#3a3b2d', head: 2, legs: 2 },
  { name: 'Thrift find', c: ['#5b3a8c', '#17181b', '#e4e1d8', '#d8b23a', '#17181b', '#36d07a', '#17181b', '#17181b', '#d8b23a', '#d8b23a'], c2: '#1fa39a', pat: 3 },
  { name: 'First chair', c: ['#93201f', '#2c2d2e', '#1d1e20', '#1b1c1e', '#141518', '#ff7524', '#1b1c1e', '#e9e8e3', '#e9e8e3', '#17181a'], c2: '#6a1213', pack: 1, cloth: 1 },
  { name: 'Safety orange', c: ['#d2511b', '#c94d1a', '#1d1e20', '#1d1e20', '#17181a', '#e8a33a', '#17181a', '#1b1c1e', '#1b1c1e', '#17181a'], c2: '#8e3210' },
];
export function sizes(s) { const o = { ...CUTS[1][1] }; for (const [k] of SIZES) if (Number.isFinite(s.size?.[k])) o[k] = clamp(s.size[k]); return o; }
// Slots 0-9 match existing saved outfits. A missing extra slot follows
// the outfit (or its parent garment) until the player picks a colour.
export const DYE = { jacket: 0, pants: 1, boots: 2, gloves: 3, helmet: 4, lens: 5, neck: 6, frame: 7, strap: 8, cord: 9,
  pack: 10, hood: 11, pattern: 12, trim: 13, bindings: 14, beanie: 15, hair: 16, extra: 17, hip: 18, bib: 19, wall: 20, stomp: 21 };
export function gearColors(s) {
  const outfit = OUTFITS[s.outfit] || OUTFITS[0], c = s.colors || [];
  const colors = outfit.c.map((base, i) => c[i] ?? base);
  colors[DYE.pack] = c[DYE.pack] ?? '#17181b';
  colors[DYE.hood] = c[DYE.hood] ?? colors[DYE.jacket];
  colors[DYE.pattern] = c[DYE.pattern] ?? outfit.c2;
  colors[DYE.trim] = c[DYE.trim] ?? outfit.c[DYE.lens];
  colors[DYE.bindings] = c[DYE.bindings] ?? null;
  colors[DYE.beanie] = c[DYE.beanie] ?? outfit.c[DYE.helmet];
  colors[DYE.hair] = c[DYE.hair] ?? '#3d281c';
  colors[DYE.extra] = c[DYE.extra] ?? outfit.extra ?? '#c8441f';
  colors[DYE.hip] = c[DYE.hip] ?? '#1d1f23';
  colors[DYE.bib] = c[DYE.bib] ?? '#d9b62c';
  colors[DYE.wall] = c[DYE.wall] ?? null;
  colors[DYE.stomp] = c[DYE.stomp] ?? '#17191c';
  return colors;
}
export function hardware(s) { const k = s.kit || {}, o = {}; for (const n in KIT) o[n] = k[n] ?? 0; return o; }
export function wearing(s) { const o = OUTFITS[s.outfit] || OUTFITS[0], w = s.wear || {}; return { body: s.body === 1 ? 1 : 0, hair: w.hair ?? 0, top: w.top ?? o.top ?? 0, head: s.contest ? 0 : w.head ?? o.head ?? 0, strap: w.strap === 1 ? 1 : 0, hands: w.hands ?? o.hands ?? 0, pat: w.pat ?? o.pat ?? 0, pack: s.contest ? 0 : w.pack ?? o.pack ?? 0, mask: w.mask ?? o.mask ?? 1, legs: o.legs ?? 0,
  helm: w.helm ?? o.helm ?? 0, hat: w.hat ?? o.hat ?? 0, gog: w.gog ?? o.gog ?? 0, lens: w.lens ?? o.lens ?? 0, audio: s.contest ? 0 : w.audio ?? o.audio ?? 0, cam: w.cam ?? o.cam ?? 0, clip: w.clip ?? o.clip ?? 0, hip: s.contest ? 0 : w.hip ?? o.hip ?? 0, carry: s.contest ? 0 : w.carry ?? o.carry ?? 0, num: w.num ?? 7, ...hardware(s),
  shell: o.shell ?? 0, cloth: o.cloth ?? 0, ...sizes(s), c: gearColors(s) }; }

// ---------------------------------------------------------------- how it looks
// A small picture made once: how a shell crumples (its slope in r and g, its height in b) and soft blotches (a). It repeats without a seam.
export const FABRIC = `float hh(vec2 p, float n){ p = mod(p, n); return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); } float vn(vec2 p, float n){ vec2 i = floor(p), f = p - i; f = f*f*f*(f*(f*6. - 15.) + 10.); return mix(mix(hh(i, n), hh(i + vec2(1., 0.), n), f.x), mix(hh(i + vec2(0., 1.), n), hh(i + vec2(1., 1.), n), f.x), f.y); }
  float crease(vec2 p, float n){ vec2 i = floor(p), f = p - i; float a = 9., b = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = vec2(float(x), float(y)), o = vec2(hh(i + g, n), hh(i + g + 57., n)), r = g + o - f; float d = dot(r, r); if (d < a){ b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
  float flat_(vec2 p, float n){ vec2 i = floor(p), f = p - i; float a = hh(i, n), b = hh(i + vec2(1., 0.), n), c = hh(i + vec2(0., 1.), n), d = hh(i + vec2(1.), n); return f.x > f.y ? a + (b - a)*f.x + (d - b)*f.y : a + (c - a)*f.y + (d - c)*f.x; } // flat faces that meet in sharp edges, as laminated cloth crumples
  float H(vec2 u){ vec2 w = vec2(vn(u*5., 5.), vn(u*5. + 3.7, 5.))*.55 + vec2(vn(u*11. + 1.3, 11.), vn(u*11. + 8.1, 11.))*.16; float a = 2.*vn(u*5. + w*1.6, 5.) - 1., b = 2.*vn(u*12. + w*2., 12.) - 1., c = min(1., crease(u*6. + w*1.2, 6.)*1.3), d = vn(u*37. + w, 37.); return (1. - sqrt(a*a + .012))*.36 + (1. - sqrt(b*b + .02))*.09 + (c*(2. - c))*.12*vn(u*3. + 5., 3.) + d*.02 + flat_(u*7. + w*2., 7.)*.24 + flat_(u*16. + w*3., 16.)*.10; }
  void main(){ float e = 1./512., h = H(vUv), x = H(vUv + vec2(e, 0.)) - H(vUv - vec2(e, 0.)), y = H(vUv + vec2(0., e)) - H(vUv - vec2(0., e)); gl_FragColor = vec4(.5 + vec2(x, y)*.5/(2.*e)*.12, h, vn(vUv*4., 4.)*.45 + vn(vUv*9. + 2., 9.)*.30 + vn(vUv*23., 23.)*.25); }`;

// Two shaders come out of this one: SEWN for everything made of cloth, and one for the rest, so that neither has to carry the other.
// The mesh brings the real folds, for the pose the rider is in. The shader adds what is smaller than those: crumpled shell, weave, seams and the puckers beside them, zips, pockets, wear, stuck snow.
export const BODY = { vert: `attribute vec4 d1, d2, d3, n1, n2, n3, wi, ww, ms, cl; attribute vec3 L0; uniform mat4 uB[30], uThigh[2], uSkirt[2]; uniform float uSnow[30]; uniform vec3 uArm, uPack; uniform mat3 uPull[2], uHang[4];
#ifdef CAST
#define LIFT 0. // layers lie on each other in a shadow, or they would shade themselves
#else
#define LIFT 1.
#endif
 uniform vec4 uLeg; uniform float uTime, uFlap, uHem; uniform bool uCuff; uniform sampler2D uCloth; varying vec3 vP, vN, vL; varying vec4 vQ, vM; varying mat3 vT;
  vec4 net(vec4 c, float m){ return mix(textureLod(uCloth, c.xy, 0.), textureLod(uCloth, c.zw, 0.), m); }
  mat4 bone(int i, bool coat){ return coat && i == ${BI.thighL} ? uSkirt[0] : coat && i == ${BI.thighR} ? uSkirt[1] : uB[i]; } // the hem of a jacket has bones of its own where the trousers have the thighs, see skeleton.js
  void main(){ int k = int(ms.x + .5), use_ = k == 14 ? int(ms.w + .5) : 0; bool bib = k == 9; if (bib) k = 0; bool dressed = k < 2 || (k == 10 && ms.y < 42.5) || k == 13 || (use_ & 1) == 1; vec3 lies = k == 14 && dressed ? position - cl.xyz : position; float y = position.y, left = smoothstep(-.03, .03, lies.x), t, e; // a stiff thing on the jacket folds as the cloth at one spot does, or it would bend
    if (k == 1){ t = mix(uLeg.y, uLeg.x, left); e = mix(uLeg.w, uLeg.z, left); } else { t = mix(uArm.x, mix(uLeg.y, uLeg.x, left), smoothstep(1.08, .92, lies.y)); e = min(1., mix(uArm.z, uArm.y, left))*(1. - .35*t); } if (!dressed) t = e = 0.; t = min(t, 1.04); // folds for the pose: riding, halfway down, all the way down, arms up or legs straight
    float w2 = max(0., 2.*t - 1.), w1 = min(2.*t, max(0., 2. - 2.*t)), w0 = max(0., 1. - w1 - w2 - e); vec3 q = (d1.xyz*w1 + d2.xyz*w2 + d3.xyz*e)*.33, n = normalize(normal*w0 + n1.xyz*w1 + n2.xyz*w2 + n3.xyz*e); float ao = (ms.z/255.*w0 + d1.w*w1 + d2.w*w2 + d3.w*e)/(w0 + w1 + w2 + e), al = (abs(position.x) - .21)*.703 + (1.428 - y)*.711, back = 0.;
    if (k == 1){ q -= n*smoothstep(uHem + .03, uHem + .14, y)*.022; back = .035*smoothstep(.18, .44, y); } // held in where the jacket hangs over it
    if (k == 2) { q -= n*smoothstep(.15, .24, y)*.006; back = .03*smoothstep(.14, .19, y)*(uCuff ? 0. : 1.); } if (k == 3){ q -= n*smoothstep(.565, .535, al)*.006; back = .025*smoothstep(.572, .555, al); } if (k == 6) back = .02*smoothstep(1.575, 1.55, y); if (k == 10) back = -.012; if (k == 13) back = -.010; if (k == 14 && dressed) back = (abs(ms.y - 7.) < .5 && lies.y < 1.06 ? -.026 : -.009)*LIFT; /* a belt is pulled tight: shallow folds do not close over it */ // the shaft of a boot is inside the trouser leg, the cuff of a mitt inside the sleeve
    // In the boot close-up draw the hems up to expose the upper cable reels.
    if (uCuff && k == 1) q.y += max(.0,.42-y)*.34;
    ivec4 b = ivec4(wi + .5); bool coat = k == 0 || k == 10; mat4 M = bone(b.x, coat)*ww.x + bone(b.y, coat)*ww.y + bone(b.z, coat)*ww.z + bone(b.w, coat)*ww.w; vec3 ax = normalize(M[0].xyz), az = normalize(cross(ax, M[1].xyz)); mat3 R = mat3(ax, cross(az, ax), az); vec4 w = M*vec4(position, 1.); w.xyz += R*q; n = R*n;
    if (k == 10) {
      w.xyz += uPack*(ms.w/255.);
      if (ms.y > 43.5) {
        mat3 turn = uPull[int(cl.w + .5)];
        w.xyz += R*(turn*cl.xyz - cl.xyz);
        n = R*turn*transpose(R)*n;
      }
    }
    // Accessories: carried on the pack, or free to swing about their clip.
    if ((use_ & 2) == 2) w.xyz += uPack;
    if (use_ > 3) { mat3 turn = uHang[(use_ >> 2) - 1]; w.xyz += R*(turn*cl.xyz - cl.xyz); n = R*turn*transpose(R)*n; }
    if (k == 12 && ms.y < .5) {
      float ht = clamp(L0.x, 0., 1.), ht2 = ht*ht, ph = uTime*(6.5 + 4.5*uFlap) - ht*4.5 + L0.z*6.283185;
      float amp = ht2*(.004 + .022*uFlap);
      vec3 outT = n - R[1]*dot(n, R[1]);
      float ol = length(outT);
      vec3 lat = ol > 1e-3 ? normalize(R[0]*.75 + (outT/ol)*.45) : R[0];
      w.xyz += lat*(sin(ph)*amp) + R[1]*(cos(ph*.72 + L0.z*3.1416)*amp*.25) - R[2]*(uFlap*ht2*.028);
    }
    float g = dressed ? n1.w*.15*(k == 1 ? 1. - .6*t : 1.) : 0.; if (g > .0015){ // where loose cloth is just now, and which way that turns it
      vec4 o = net(cl, n2.w); float r = min(g/(o.w + .004), 1.25); vec3 O = o.xyz*r; float dn = dot(O, n); if (dn < -.85*g) O -= n*(dn + .85*g); w.xyz += O;
#ifndef CAST
      // Don't sample another limb or the thigh hull across the end of a
      // pattern piece. Rows run upwards on the hood and down elsewhere.
      vec2 first = k == 1 ? vec2(22.5,30.5) : k == 13 ? vec2(38.5) : vec2(.5, cl.w < 14./52. ? 6.5 : 14.5);
      vec2 last = first + (k == 1 ? vec2(7.) : k == 13 ? vec2(3.) : vec2(5.,7.));
      vec4 du = vec4(1./16., 0., 1./16., 0.), hi = cl, lo = cl;
      hi.yw = min(cl.yw + 1./52., last/52.); lo.yw = max(cl.yw - 1./52., first/52.);
      vec3 gu = (net(cl + du, n2.w) - net(cl - du, n2.w)).xyz*r;
      vec3 gv = (net(hi, n2.w) - net(lo, n2.w)).xyz*(k == 13 ? -r : r);
      float s = k == 1 ? 0. : n2.w; vec2 l = k == 1 ? vec2(.10, .229) : mix(vec2(.157, .288), vec2(.067, .171), s); vec3 tv = normalize(mix(-R[1], R*vec3(.703*sign(position.x), -.711, 0.), s)), tu = cross(n, tv); float a = uFlap*min(g, .05)*.05, f = uTime*43. + y*88. + position.x*41. + cl.x*9.; // gu: round the limb, gv: along it
      n = normalize(n - tu*dot(gu, n)/l.x - tv*(dot(gv, n)/l.y + a*88.*cos(f))); w.xyz += n*a*sin(f);
#endif
    }
    if (k == 0 && y < 1.12) for (int l = 0; l < 2; l++){ // a jacket lies on the thighs and never goes through them: hulls of the trousers, see cloth.js
      vec3 p = (uThigh[l]*vec4(w.xyz, 1.)).xyz; vec2 c = vec2(p.x + (l == 0 ? -.105 : .105), p.z); float r = max(length(c), 1e-3), v = (.92 - p.y)*8.75, h = textureLod(uCloth, vec2(atan(c.x, c.y)/6.2832, (42.5 + float(l)*5. + clamp(v, 0., 4.))/52.), 0.).r, d = (h + .010 - r)*smoothstep(-.3, .3, v)*smoothstep(4.4, 3.6, v)*step(.05, h);
      if (d > 0.){ vec3 o = vec3(c.x, 0., c.y)/r*mat3(uThigh[l]); w.xyz += o*d; n = normalize(mix(n, o, .55*smoothstep(0., .03, d))); }
    }
    if (bib) w.xyz += n*.0045*LIFT; // a layer of its own over the jacket
    vP = w.xyz; vN = n; vT = R; vL = L0; vQ = vec4(ms.x, ao, y, g); vM = vec4(ms.y, uSnow[b.x]*ww.x + uSnow[b.y]*ww.y + uSnow[b.z]*ww.z + uSnow[b.w]*ww.w, t, e); vec4 v = viewMatrix*w; if (k == 0) back = .07*smoothstep(1.15, 1., y)*smoothstep(.1, -.2, -dot(mat3(viewMatrix)*n, normalize(v.xyz))); /* where we look into a jacket from below, the legs are in front of it */ if (bib) back = -.006*LIFT; v.xyz *= 1. + back/length(v.xyz); /* what lies underneath never wins */ gl_Position = projectionMatrix*v; }`,
  frag: `varying vec3 vP, vN, vL; varying vec4 vQ, vM; varying mat3 vT; uniform vec3 uC[11], uC2, uHood, uTrim, uHair, uX[3]; uniform vec4 uKit; uniform sampler2D uTag; uniform vec4 uWear, uFab, uLeg; uniform float uFill, uHem, uCold; uniform sampler2D uWord, uFace, uWeave; uniform highp sampler2D uMidH;
  float px, H, dim; // the size of a pixel on the cloth, the height of everything that is only drawn, both in metres, and how much light seams and sewn edges leave it
  float seen(float w){ return 1. - smoothstep(w*.22, w*.50, px); } // fade periodic detail before a repeat spans less than two pixels
  vec2 arm(vec3 L){ float a = abs(L.x) - .21, b = 1.428 - L.y; return vec2(a*.703 + b*.711, a*.711 - b*.703); } // along the sleeve, and across it
  float onArm(vec3 L){ return smoothstep(-.155, -.105, arm(L).y)*smoothstep(.18, .245, abs(L.x)); }
  float word(vec2 uv){ return uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1. ? 0. : texture2D(uWord, uv).r; }
  float line(float d, float w){ float a = max(px*.65, w*.24); return (1. - smoothstep(abs(w - a), w + a, abs(d)))*min(1., w/a); } // approximate coverage of a narrow strip, including when it straddles a pixel
  vec3 bump(vec3 N, float h){ vec3 a = dFdx(vP), b = dFdy(vP), r = cross(b, N), s = cross(N, a); float d = dot(a, r); vec3 g = (dFdx(h)*r + dFdy(h)*s)*sign(d)/max(abs(d), 1e-14); return normalize(N - g*min(1., .5/max(length(g), 1e-6))); } // Mikkelsen 2010, never steeper than a real crease
  // Unresolved stitches read as a continuous line of thread. Keep the height of
  // each stitch out of the normal map once it is smaller than a pixel.
  void stitch(float d, float s, inout vec3 alb){
    float t = line(d, .00048)*mix(.68, 1. - smoothstep(.24, .44, abs(fract(s/.0036) - .5)), seen(.0036));
    H += .00021*t*seen(.0036);
    alb += (alb*.34 + .012)*t;
  }
  // Thread pulls cloth into a trough and gathers it on both sides, as wide as on a real taped shell: that still reads from the follow camera, where the thread itself is long gone.
  void gather(float d, float s, float k){
    float a = abs(d), v = exp(-a*a*17000.);
    dim *= 1. - .20*k*v;
    H += k*(.0015*sin(s*205. + 2.1*sin(s*57.))*exp(-a*36.)*(1. - .7*v)*seen(.024) - .0021*v);
  }
  void sew(float d, float s, inout vec3 alb){
    float a = abs(d); if (a > .095) return;
    gather(d, s, 1.);
    H -= .0011*exp(-d*d/5.e-6)*seen(.009);
    H += .0008*sin(s*520. + sin(s*90.)*2.)*exp(-a*120.)*seen(.012);
    alb *= 1. - .40*line(d, .0012);
    stitch(a - .0045, s, alb);
  }
  void zip(float d, float s, float cut, inout vec3 alb, inout float rough){
    // A matte woven tape, with two staggered rows of glossier teeth.
    if (abs(d) > .05 || cut <= 0.) return;
    float tape = line(d, .006)*cut, teeth = line(d, .0024)*cut;
    float tooth = sin(s*2450.)*clamp(d*1800., -1., 1.)*seen(.00256);
    dim *= 1. - .26*cut*exp(-d*d*9000.);
    H += (.00065*tape + (.00065 + .00032*tooth)*teeth)*seen(.014);
    alb = mix(alb, alb*.33 + .009, tape);
    alb = mix(alb, vec3(.030 + .016*tooth), teeth);
    rough = mix(rough, .36, teeth);
  }
  void panel(float d, float s, float up, inout vec3 alb){ // a piece sewn on top: d < 0 inside. It throws a little shade on what it is sewn to
    if (d > .05) return; float w = max(.0012, px*.7), o = d*sign(up); H += up*(1. - smoothstep(-w, w, d)); alb *= 1. - .35*line(d, .0011); stitch(d + .0050, s, alb);
    dim *= 1. - .36*smoothstep(-w, w, o)*exp(-max(o, 0.)/(abs(up)*5.));
  }
  void tone(float d, float k, inout vec3 alb){ float w = max(.0006, px*.6); alb *= mix(k, 1., smoothstep(-w, w, d)); } // another piece of cloth from the same dye bath: d < 0 inside
  float lace(vec2 c, float w){ vec2 f = abs(fract(c/w) - .5); return max(smoothstep(.40, .47, f.x), smoothstep(.40, .47, f.y)); }
  vec3 pattern(vec3 alb, vec3 L, vec3 n0, float pat, bool top){
    if (pat < .5) return alb;
    float m = top ? onArm(L) : 0.; vec2 a = arm(L);
    if (pat < 1.5){
      // Nine repeats round the torso, four round a sleeve. Keep the checks
      // attached to the pattern pieces as the fold normals turn under them.
      vec2 u = m > .5 ? vec2(atan(a.y, L.z + .012)*(2./PI), a.x*8.)
                       : vec2(atan(L.x, L.z)*(4.5/PI), L.y*8.);
      vec2 f = abs(fract(u) - .5);
      float aa = max(.012, px*5.), resolve = seen(.125);
      vec2 bands = mix(vec2(.5), 1. - smoothstep(.25 - aa, .25 + aa, f), resolve);
      vec3 col = mix(alb, uC2, .42*(bands.x + bands.y));
      vec2 pin = abs(fract(u + .5) - .5);
      float stripe = max(line(pin.x*.125, .0034), line(pin.y*.125, .0034));
      return mix(col, vec3(.62, .57, .47), .55*mix(.106, stripe, resolve));
    }
    if (pat < 2.5){ vec3 q = vec3(L.xy*.55, L.z*.55); float a1 = textureLod(uNoise, q.xy*.9 + q.z*.37, 3.).r + textureLod(uNoise, q.zy*1.1 + q.x*.3, 3.).r - 1., a2 = textureLod(uNoise, q.xy*1.12 + q.z*.46 + 1.3, 3.).r + textureLod(uNoise, q.zy*1.37 + q.x*.37 + 5.3, 3.).r - 1.; vec3 c = mix(alb, uC2, smoothstep(.03, .045, a1)); c = mix(c, uC2*.35, smoothstep(.10, .115, a2)); return mix(c, alb*1.55, smoothstep(-.12, -.135, a2)); }
    if (top) return mix(alb, uC2, max(smoothstep(.004, -.004, 1.315 + abs(L.x)*.16 - L.y)*(1. - m), m*step(a.x, .15))); return mix(alb, uC2, smoothstep(.70, .74, n0.x*sign(L.x))); }
${FINISH}
  // One figure of a number: the first row of the picture holds 0 to 9.
  float digit(vec2 q, float d){ return q.x < .02 || q.x > .98 || q.y < 0. || q.y > 1. ? 0. : texture2D(uTag, vec2((d + q.x)/10., .5 + q.y*.5)).r; }
  float number(vec2 q, float n){ if (n < 9.5) return digit(q + vec2(.5, .5), n); return max(digit(q + vec2(.94, .5), floor(n/10.)), digit(q + vec2(.06, .5), mod(n, 10.))); }
  // The outline of a race bib on the flat jacket, in metres. Negative inside.
  float bibEdge(vec3 L){ float ax = abs(L.x), f = step(0., L.z), d = max(ax - .160, mix(.935, .985, f) - L.y); vec2 neck = vec2(ax, L.y - mix(1.560, 1.545, f))/vec2(.088, mix(.090, .135, f)); d = max(d, (1. - length(neck))*.088); vec2 hole = vec2(ax - .222, L.y - 1.405)/vec2(.085, .130); return max(d, (1. - length(hole))*.085); }
#ifdef GEAR
  vec3 mirrored(vec3 R, float sv, vec3 am){ // what a mirror sees from here: the sky, the real skyline, and below it lit snow and dark forest
    vec2 d = normalize(R.xz + 1e-4); float top = -.05; for (int i = 0; i < 7; i++){ float s = 130.*pow(1.95, float(i)); vec2 q = uCam.xz - uAt + d*s; if (max(abs(q.x), abs(q.y)) < 4000.) top = max(top, (textureLod(uMidH, q/8192. + .5, 0.).r - vP.y)/s); }
    float el = R.y/max(length(R.xz), .05), n = textureLod(uNoise, vec2(atan(d.y, d.x)*2.2282, .31 + clamp(el, -1., 1.)*3.1), 0.).r, wood = smoothstep(.25, .62, n)*.7; vec3 snowy = .80*(uSunCol*max(uSun.y, .05)/PI*mix(.55, 1., sv) + am), far = mix(snowy, snowy*vec3(.10, .13, .13), wood*smoothstep(-.45, -.02, el - top)); far = mix(far, shAmb(vec3(0., 1., 0.))*.9, .25*smoothstep(-.5, 0., el - top)); return mix(far, skyLod(vec3(R.x, max(R.y, .01), R.z), .5), smoothstep(-.012, .012, el - top - (n - .5)*.03)); }
#endif
  void main(){ int k = int(vQ.x + .5), m = int(vM.x + .5);
#ifdef SEWN
    if (k == 1 && vQ.z > uHem + .125 + .20*max(uLeg.x, uLeg.y)) discard;
    if (k == 13 && uWear.w < 1.5 && vL.z - .022 > (vL.y - 1.52)*.75) discard; // lying back, a hood ends at the side of the collar
#endif
    bool hood = k == 13, bib = k == 9, back = !gl_FrontFacing;
#ifdef SEWN
    float hem_ = bib ? bibEdge(vL) : 0.; if (hem_ > 0.) discard;
#endif
    if (hood || bib) k = 0; vec3 V = normalize(uCam - vP), N = normalize(vN); if (back) N = -N; vec3 Ng = N, L = vL, n0 = normalize(vN*vT), alb = hood ? uHood : bib ? uX[2] : uC[k < 11 ? k : 0], spec = vec3(-1.);
#ifdef GEAR
    if (k == 11) alb = texture2D(uFace, L.xy).rgb;
#endif
   
    float rough = .9, f0 = .03, wrap = .10, ao = vQ.y, ax = abs(L.x), sx = sign(L.x), ink = 0., sheen = 0., fuzz = 0., coat = 0., crumple = 0.; px = max(length(dFdx(vP)), length(dFdy(vP))); H = 0.; dim = 1.; vec3 inkC = dot(alb, vec3(.33)) > .22 ? vec3(.02) : vec3(.80); int fab = bib ? 1 : k == 0 ? int(uFab.x + .5) : k == 1 ? int(uFab.y + .5) : k == 6 ? 2 : k == 10 && m == 40 ? 4 : -1; // 0 ripstop, 1 smooth shell, 2 fleece, 3 denim, 4 pack cloth
    vec2 a = arm(L), c = abs(n0.x) > .7 ? L.zy : abs(n0.y) > .75 ? L.xz : L.xy; float sl = k == 0 && !hood ? onArm(L) : 0., hand = 1.; vec3 tv = vT[1]; if (k == 0){ if (sl > .5){ c = vec2(atan(a.y, L.z + .012)*.085, a.x); tv = vT*vec3(.703*sx, -.711, 0.); hand = -sx; } else c = vec2(atan(L.x, L.z)*.19, L.y); } else if (k == 1) c = vec2(atan(L.x - sx*.105, L.z)*.105, L.y);
#ifdef SEWN
    if (bib){
      // Light nylon: a white field with the rider's number, a printed band and a bound edge.
      float s = L.z < 0. ? -1. : 1., big = L.z < 0. ? 1. : .86; vec2 q = vec2(L.x*s, L.y - (L.z < 0. ? 1.205 : 1.165)); vec3 ground = alb;
      vec2 e = abs(q) - vec2(.122, .098*big); float field = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - .012;
      alb = mix(alb, vec3(.80), 1. - smoothstep(-.0008, .0008, field)); alb = mix(alb, ground*.35, line(field + .006, .0012));
      alb = mix(alb, vec3(.016), number(q/vec2(.118, .172)/big, uKit.z));
      inkC = dot(ground, vec3(.33)) > .22 ? vec3(.02) : vec3(.80); ink = max(word(vec2(.5 + q.x/.150, .5 + (q.y + .098*big + .040)/.0265)), .9*word(vec2(.5 + q.x/.070, .5 + (q.y - .098*big - .028)/.0125)));
      float stripe = abs(q.y + .098*big + .078) - .010; alb = mix(alb, vec3(.80), step(stripe, 0.)*step(.25, abs(fract((q.x + q.y)*24.) - .5)));
      panel(hem_ + .009, L.x + L.y, -.0006, alb); if (hem_ > -.009) alb = ground*.30 + .006; fuzz = 0.;
    } else if (k == 0){ if (!hood) alb = pattern(alb, L, n0, uWear.y, true); float fr = step(.03, L.z), body = 1. - sl; bool sweat = uWear.x > 1.5, half_ = uWear.x > .5 && !sweat;
      if (hood){
        float mid = abs(L.x) - .046 - .10*max(0., 1.70 - L.y); // three pieces: a strip from the brow down to the neck, in a tone of its own
        if (L.z < .06){ tone(mid, .78, alb); sew(mid, L.y - L.z, alb); }
        if (L.y < 1.56) sew(L.y - 1.512, L.x, alb);
        // Turned edge of the face opening, in the flat pattern.
        float rim = .075 - L.z - .10*(L.y - 1.70);
        if (rim < .035) {
          panel(rim - .016, L.y + L.x, .0014, alb);
          alb *= .84 + .16*smoothstep(.002, .018, rim);
        }
      }
      else if (sl > .5){ float r = c.x*1.8724, under = (abs(r + .25) - .125)*.534; sew(a.x - .025, c.x, alb);
        if (sweat){ sew(a.x - .305, c.x, alb); if (a.y < 0.) sew(L.z + .012, a.x, alb); if (a.x > .53){ H += .0011*sin(c.x*1500.)*seen(.004); alb *= .93; } sew(a.x - .53, c.x, alb); }
        else { // cut for a bent arm: a strip under it, a forearm set on at a slant that is lowest inside the elbow, two darts over the point of it, and a cuff with a tab
          float fore = a.x - .292 - .040*cos(r*6.2832), over = .5 - abs(r); tone(-fore, .88, alb); tone(under, .58, alb); sew(fore, c.x, alb); if (a.x > .06) sew(under, a.x, alb);
          if (over < .17){ float dart = abs(a.x - .318 - .05*over) - .026*smoothstep(.17, .02, over); if (abs(dart) < .02) gather(dart, r, .55); }
          tone(.553 - a.x, .54, alb); sew(a.x - .553, c.x, alb); float tab = max(abs(a.x - .574) - .013, abs(L.z - .035) - .046); panel(tab, a.x + L.z, .0022, alb); if (tab < 0.) alb = mix(alb*1.5, vec3(.05), step(.058, L.z)*.8); } }
      else { float yoke = L.y - 1.315 - ax*.16; if (!sweat) tone(-yoke, .78, alb); if (uWear.y > 2.5 || !sweat) sew(yoke, L.x, alb);
        if (sweat){ if (ax > .09) sew(L.z, L.y, alb); } else { // panels under the arms that widen towards the hem, a seam across the small of the back, a drawn-in hem
          float flank = abs(L.z + .004) - .040 - .045*smoothstep(1.12, .86, L.y); if (ax > .09 && yoke < -.02){ tone(flank, .54, alb); sew(flank, L.y, alb); }
          if (L.z < 0. && flank > 0.){ float skirt = L.y - 1.012 + ax*.22; sew(skirt, L.x, alb); tone(skirt, .86, alb); } tone(L.y - .828, .62, alb); if (L.y > 1.50) tone(1.50 - L.y, .84, alb); }
        if (sweat){ float bx = max(ax - .160 + max(0., L.y - .97)*.55, abs(L.y - .96) - .085); if (fr > .5) panel(bx, L.x + L.y, .0016, alb); float dr = smoothstep(.0055, .0035, abs(ax - .036 - (1.50 - L.y)*.04))*fr*step(1.33, L.y)*step(L.y, 1.51); alb = mix(alb, uC[9], dr); H += dr*.003; if (L.y < .845){ H += .0012*sin(c.x*1300.)*seen(.005); alb *= .93; } sew(L.y - .845, c.x, alb); }
        else { sew(L.y - .828, c.x, alb); if (L.y > 1.50) sew(L.y - 1.553, L.x, alb);
          if (half_){ if (fr > .5){ zip(L.x, L.y, step(1.26, L.y), alb, rough); float bx = max(ax - .145, abs(L.y - 1.065) - .095); panel(bx, L.x + L.y, .0018, alb); panel(max(ax - .150, abs(L.y - 1.135) - .028), L.x, .0014, alb); } }
          else if (fr > .5){ float f = abs(L.x - .010) - .024; if (uFab.x > .5) zip(L.x, L.y, step(.80, L.y), alb, rough); else { tone(f, .88, alb); panel(f, L.y, .0024, alb); float sn = length(vec2(L.x - .010, fract((L.y - .90)/.135)*.135 - .0675)) - .0068; H += .0011*smoothstep(.0008, -.0008, sn); alb = mix(alb, vec3(.030), smoothstep(.0008, -.0008, sn)*.8); } // storm flap with press studs, or a taped zip
            float hp = ax - .128 - (L.y - 1.02)*.34; if (abs(L.y - 1.01) < .10){ zip(hp, L.y, smoothstep(.092, .088, abs(L.y - 1.01)), alb, rough); H += .0016*smoothstep(-.016, -.014, hp)*step(hp, 0.)*smoothstep(.094, .090, abs(L.y - 1.01)); } if (abs(L.y - 1.29) < .09) zip(L.x - .108, L.y, smoothstep(.078, .074, abs(L.y - 1.29)), alb, rough); } }
        if (!sweat){ if (L.z > .03) ink = word(vec2(.5 + (L.x - .084)/.064, .5 + (L.y - 1.392)/.0125))*(half_ ? 1. : step(.05, L.x)); if (L.z < -.03) ink = word(vec2(.5 - L.x/.19, .5 + (L.y - 1.335)/.036))*.85; } } }
    if (k == 1){ alb = pattern(alb, L, n0, uWear.z, false); float zc = mix(.012, -.012, smoothstep(.45, .85, L.y)), side = L.z - zc, o = n0.x*sx; if (o > .1){ sew(side, L.y, alb); float cg = max(abs(L.y - .640) - .090, abs(side + .018) - .076); if (o > .25){ panel(cg, L.y + L.z, .0022, alb); if (cg < .012) panel(max(abs(L.y - .708) - .024, abs(side + .018) - .080), L.z, .0018, alb); } if (abs(L.y - .83) < .10) zip(side - .030, L.y, smoothstep(.096, .092, abs(L.y - .83)), alb, rough); } else sew(L.z + .004, L.y, alb);
      if (L.z > .01){ float k0 = L.y - .575 + abs(ax - .105)*.45, k1 = L.y - .420 - abs(ax - .105)*.30; tone(max(k0, -k1), .82, alb); sew(k0, L.x, alb); sew(k1, L.x, alb); } else { sew(L.y - .505, L.x, alb); tone(.865 - L.y, .86, alb); sew(L.y - .865, L.x, alb); } sew(L.y - .112, c.x, alb); { float cuff = L.y - .172 - .016*cos(c.x*9.52); tone(cuff, .56, alb); sew(cuff, c.x, alb); } if (o < -.05){ float gd = max(L.y - .235, -side - .075); panel(gd, L.y + L.z, .0007, alb); if (gd < 0.) alb *= .62; } } // knee darts, hem, a tough patch inside the ankle
    // How a shell folds. One picture of crumpled cloth is laid on twice: as it is, small and all over, and drawn out into long folds, where cloth is pressed together or pulled:
    // round the elbow and over the cuff, up to the armpit, in at the waist, round the knee and stacked on the boot. Whole repeats go round a limb, so there is no join at its back.
    vec2 q1 = c*1.9, q3 = vec2(0.); vec4 lay = vec4(0.); // lay: how deep the long folds are, what the slopes of the picture along x and y are worth across and along the limb, and how much they slant
    if (fab >= 0 && !hood){ float t = c.x, y = L.y;
      if (k == 1){ t *= 1.5158; q1.x = t; float up = abs(fract(t + .25) - .5); q3 = vec2(t, y*4.1 + up*.9); lay = vec4(.16 + .62*smoothstep(.17, .03, abs(y - .50))*(.45 + .55*vM.z) + .55*smoothstep(.33, .13, y) + .35*smoothstep(.11, .02, abs(y - .84)), 1.52, 4.1, .9*sign(fract(t + .25) - .5)); }
      else if (sl > .5){ t *= 1.8724; q1.x = t; q3 = vec2(t, a.x*4.6 + t); lay = vec4(.16 + .55*smoothstep(.15, .03, abs(a.x - .30))*(.6 + .4*vM.z) + .45*smoothstep(.40, .51, a.x)*step(a.x, .553) + .40*smoothstep(.12, .02, a.x), 1.87, 4.6, 1.); }
      else if (k == 0 && !bib){ t *= .8377; q1.x = t*2.; q3 = vec2(t, y*3.7 - abs(t)*2.4); lay = vec4(.14 + .46*smoothstep(.13, .02, abs(y - 1.03)) + .42*smoothstep(.10, .17, ax)*smoothstep(.13, .02, abs(y - 1.25)) + .20*smoothstep(.92, .84, y), .84, 3.7, -2.4*sign(t)); } }
    vec4 g1 = vec4(dFdx(q1), dFdy(q1)), g3 = vec4(dFdx(q3), dFdy(q3)); g1.xz -= floor(g1.xz + .5); g3 -= floor(g3 + .5); // the angle jumps by whole turns at the back
    if (fab >= 0){ vec4 w1 = textureGrad(uWeave, q1, g1.xy, g1.zw), w2 = textureGrad(uWeave, q1*3. + .37, g1.xy*3., g1.zw*3.), w3 = vec4(.5); if (lay.x > 0.) w3 = textureGrad(uWeave, q3, g3.xy, g3.zw); lay.x *= fab == 0 ? 1. : fab == 1 ? .92 : fab == 3 ? .80 : .55;
      crumple = (fab == 0 ? .21 : fab == 1 ? .13 : fab == 3 ? .22 : fab == 4 ? .09 : .12)*(k == 1 ? .28 : 1.); if (back){ crumple *= .5; lay.x *= .5; }
      vec2 g = ((w1.rg*2. - 1.)*1.0 + (w2.rg*2. - 1.)*.55)*crumple*.62; w3.rg = w3.rg*2. - 1.; g += vec2(w3.r + w3.g*lay.w, w3.g)*lay.x*lay.yz*.17; vec3 u = cross(tv, Ng)*hand; u *= inversesqrt(max(.01, dot(u, u))); vec3 v = cross(Ng, u)*hand; N = normalize(N - u*g.x - v*g.y); ao *= mix(1., .72 + .40*w1.b, crumple*.4)*mix(1., .66 + .70*w3.b, min(1., lay.x)); alb *= mix(1., .95 + .10*w3.b, min(1., lay.x)); float blot = w1.a - .5, fine_ = fab == 1 || fab == 4 ? textureGrad(uWeave, q1*12., g1.xy*12., g1.zw*12.).b - .4 : 0.;
      if (fab == 0){
        float l = lace(c, .0062)*seen(.0062);
        H += l*.00010;
        alb *= 1. + l*.07;
        rough = min(rough, (k == 1 ? .82 : .74) + .10*blot - .05*l); f0 = .036; sheen = .024;
      }
      else if (fab == 1){ alb *= 1. + fine_*.04*seen(.02); rough = min(rough, (k == 1 ? .80 : .69) + .08*blot); f0 = k == 1 ? .032 : .040; sheen = .018; }
      else if (fab == 2){ float z = texture2D(uNoise, c*31.).r, z2 = texture2D(uNoise, c*97. + .3).r; alb *= .90 + .34*(z - .5)*1.4 + .30*(z2 - .5)*seen(.01); H += (z2*.0006*seen(.008) + z*.0009*seen(.02)); H += .0002*sin(c.x*2600.)*seen(.0026); rough = .98; f0 = .022; sheen = .34; fuzz = 1.; wrap = .26; }
      else if (fab == 3){ float tw = sin((c.x + c.y)*4400.), sb = texture2D(uNoise, vec2(c.x*41., c.y*2.3)).r - .5, sw = texture2D(uNoise, vec2(c.x*2.1, c.y*37.)).r - .5; H += tw*.00009*seen(.0016); float worn = k == 1 ? smoothstep(-.02, .09, L.z)*(smoothstep(.20, .04, abs(L.y - .52))*.8 + smoothstep(.24, .06, abs(L.y - .74))*.6) + smoothstep(.0, -.10, L.z)*smoothstep(.16, .04, abs(L.y - .84))*.7 : 0.; alb = mix(alb, vec3(dot(alb, vec3(.33)))*1.6 + .055, sat(worn*(.30 + blot*.9 + w1.b*.35))*.55); alb *= 1. + sb*.42 + sw*.20 + tw*.10*seen(.0016) + blot*.12; rough = .90; f0 = .028; sheen = .06; } // denim: slubs along the warp, pale where knees and seat rub
      else { vec2 q = fract(c/.0022 + vec2(0., step(.5, fract(c.x/.0044))*.5)) - .5; H += .0002*(.25 - dot(q, q))*4.*seen(.0022); alb *= 1. + blot*.14 + fine_*.18*seen(.02); rough = .72; f0 = .035; sheen = .03; }
      if (fab < 2) alb = alb*(.94 + .13*w2.b) + .002; else if (fab != 3) alb *= .97 + .09*w2.a; /* no islands of lighter cloth: new shell is one colour */ if (k == 1) alb *= mix(.72, 1., smoothstep(.10, .24, L.y + blot*.08)); } // wet, darker hems
#endif
#ifdef GEAR
    if (k == 2){ float u = L.y, r = L.z, tt = L.x, n = texture2D(uNoise, L.xy*9. + r*5.).r; if (m == 0){ rough = .50; f0 = .04; H += n*.0010*seen(.03) + texture2D(uNoise, L.xy*70. + r*31.).r*.00012*seen(.004); float toe = tt - .070 + u*.35, eye = abs(r) - .031 - max(0., tt - .02)*.05, heel = tt + .072 + (u - .06)*.15; if (u < .10){ panel(-toe, r + u, .0010, alb); if (toe > 0.) alb *= .80; } if (tt > -.05 && u > .05) panel(eye, u, -.0012, alb); if (heel < .02) panel(max(heel, u - .12), u, .0010, alb); // Woven quarter inset and a double-stitched heel counter.
        vec2 pt = vec2((tt+.021)/.059, (u-.077)/.044);
        float inset = max(abs(pt.x)+abs(pt.y)*.48, abs(pt.y)-.20*pt.x)-1.;
        if (abs(r) > .03) {
          panel(inset*.036,tt+u,.0014,alb);
          if (inset<0.) {
            float mesh = sin((tt+u)*1450.)*sin((tt-u)*1450.);
            alb = mix(alb,vec3(.064,.071,.081),.67)+mesh*.018*seen(.005);
            H += mesh*.00034*seen(.005); rough=.86;
          }
          float randEdge = u - .034 - .009*smoothstep(.067,.15,tt) - .025*smoothstep(-.08,-.14,tt);
          panel(randEdge,tt,.0013,alb);
          if(randEdge < 0.) alb = vec3(.026,.027,.032);
        }
        if (u > .29) alb = mix(alb, vec3(.03), .5); sew(u - .292, r + tt, alb); if (r > 0.) {
          float tab = max(abs(tt+.046)-.026, abs(u-.168)-.004);
          alb = mix(alb, mix(uTrim, vec3(.35),.35), smoothstep(.001,.0,tab));
        } } else if (m == 1){ alb = vec3(.44, .43, .41); rough = .72; H += n*.0005*seen(.02); } else if (m == 2){ alb = vec3(.022); rough = .66; float lug = step(.42, fract(tt*44. + step(0., r)*.5)); if (u < .016) H += .0035*lug; } else if (m == 3){ alb = mix(vec3(.13), alb, .35); rough = .85; H += .0002*sin((tt + u)*3000.)*seen(.002); } else if (m == 5) { alb=vec3(.013,.015,.018); rough=.35; coat=.15; }
      else if (m == 6) { alb=mix(uTrim,vec3(.38),.22); rough=.28; }
      else { alb = vec3(.10); rough = .4; } }
    if (k == 3){ float al = a.x, e = dot(vec3(n0.x*sx, n0.yz), vec3(-.807, -.566, -.165)) - .22; int part = abs(al - .590) < .0100 ? 2 : al < .580 ? 3 : e > 0. ? 1 : 0; float n = texture2D(uNoise, c*17.).r; rough = .80; f0 = .03; alb *= mix(.95, .62, smoothstep(.1, .7, alb.g)); { vec2 q = vec2(al, dot(L, vec3(.35*sx, .35, 1.))); vec4 w1 = texture2D(uWeave, q*3.1), w2 = texture2D(uWeave, q*8.3 + .4); H += part == 3 ? 0. : (w1.b - .4)*.0050 + (w2.b - .4)*.0011; ao *= part == 3 ? 1. : .80 + .34*w1.b; if (part < 2) sew(al - .655 - .10*(L.z - .10), L.z, alb); } // back, palm of soft leather, wrist strap, cuff
      if (part == 1){ alb = alb*.52 + .006; rough = .58; f0 = .04; H += n*.0007 + texture2D(uNoise, c*61.).r*.0002*seen(.006); } else if (part == 0){ sheen = .02; { float bn = length(vec2(fract((al - .583)/.024) - .5, 0.)); if (al > .668 && al < .730) H += .0016*(.25 - bn*bn)*4.*smoothstep(-.35, -.55, e); } H += n*.0006; alb *= .92 + .22*(n - .5); alb *= 1. - .4*smoothstep(-.10, .0, e); if (e < -.5) ink = word(vec2(.5 + (.100 - L.z)*sx/.050, .5 - (al - .622)/.0095))*.9; } else if (part == 2){ alb = vec3(.030); rough = .62; H += .0002*sin(al*4200.)*seen(.0016); float bk = max(abs(al - .590) - .0080, abs(L.z - .105) - .010); H += .002*smoothstep(.001, -.001, bk); alb = mix(alb, vec3(.20), smoothstep(.001, -.001, bk)*.7); } else { alb *= .80; H += .0010*sin(al*900.)*seen(.007); } }
    if (k == 4 && uWear.w > .5){ float r = atan(L.x, L.z - .018), q = r*74., rib = seen(min(.006, .085*length(vec2(L.x, L.z - .018)))); bool cuff = L.y < 1.652 + .076*smoothstep(.01, .108, L.z) + .052; H += .0016*abs(sin(q*.5))*rib; vec2 st = vec2(q/PI, L.y*230.); H += .0004*abs(sin((st.y + abs(fract(st.x) - .5)*3.)*1.6))*min(rib, seen(.004)); alb *= (.74 + .30*mix(.64, abs(sin(q*.5)), rib))*(cuff ? 1. : .96); alb *= .92 + .22*(texture2D(uNoise, vec2(r*2.3, L.y*19.)).r - .5)*2.; rough = 1.; f0 = .02; sheen = .28; fuzz = 1.; wrap = .22; if (cuff && L.z > .06) ink = word(vec2(.5 + L.x/.052, .5 + (L.y - 1.752)/.0085))*.9; }
    else if (k == 4){ if (m <= 22){ float cut = L.z < -.075 ? mix(1.634, 1.638, smoothstep(-.13, -.075, L.z)) : L.z < -.04 ? mix(1.638, 1.652, (L.z + .075)/.035) : L.z < -.01 ? mix(1.652, 1.672, (L.z + .04)/.03) : L.z < .03 ? mix(1.672, 1.690, (L.z + .01)/.04) : L.z < .062 ? mix(1.690, 1.707, (L.z - .03)/.032) : L.z < .10 ? mix(1.707, 1.742, (L.z - .062)/.038) : mix(1.742, 1.750, min(1., (L.z - .10)/.025)); float e = L.y - cut - .0078; rough = .52; f0 = .04; coat = .62; float sc = texture2D(uNoise, vec2(L.x*3. + L.z*11., L.y*23.)).r; rough += .10*(sc - .5); alb *= 1. + .08*(sc - .5); { // A crown in the colour that was picked, under a satin lacquer, and a lower shell in a matte tone of it: darker, or charcoal where the colour is black already. The step between them is in the mesh, and so are the vents, which get a dark moulded frame.
          float low = L.y - 1.768 - .10*(L.z - .02) + .5*max(0., L.z - .07), lum = dot(alb, vec3(.33)), up = smoothstep(-.0008, .0008, low); alb = mix(mix(alb*1.5 + .009, alb*.50, smoothstep(.02, .10, lum)), alb, up); rough = mix(.62, rough, up); coat = mix(.22, .85, up); dim *= 1. - .45*exp(-abs(low + .0012)*620.);
          float slot = 1.; if (L.y > 1.75) for (int i = 0; i < 3; i++){ vec3 h = i == 0 ? vec3(.074, .015, .030) : i == 1 ? vec3(.026, .019, .035) : vec3(-.030, .019, .037); slot = min(slot, length(vec2(max(0., abs(L.z - h.x) - h.y), ax - h.z - (L.z - h.x)*.10)) - .0058); } if (L.z < -.06) slot = min(slot, length(vec2(max(0., abs(ax - .046) - .015), L.y - 1.725 + (ax - .046)*.25)) - .0052);
          float frame = smoothstep(.0042, .0034, slot); alb = mix(alb, vec3(.012), frame); coat *= 1. - .85*frame; dim *= 1. - .30*smoothstep(.010, .0034, slot)*(1. - frame); H += .0010*frame; }
        if (e < 0.){ alb = vec3(.016); rough = .70; coat = 0.; } alb *= 1. - .5*line(e, .0010); if (m == 22 || back){ alb = vec3(.008); rough = .9; coat = 0.; ao *= .3; } ink = ax > .05 && L.y > 1.70 ? word(vec2(.5 - (L.z + .030)*sx/.0965, .5 + (L.y - 1.7465)/.0170)) : 0.; }
      else if (m == 23){ alb = vec3(.030); rough = .95; f0 = .02; sheen = .12; H += texture2D(uNoise, c*43.).r*.0006*seen(.01); } else if (m == 24){ alb = vec3(.035); rough = .75; H += .00025*sin((L.x + L.y)*3300.)*seen(.002); } else { alb = vec3(.030); rough = .36; } }
#endif
#ifdef SEWN
    if (k == 6){ H += .0004*sin(L.y*1500.)*seen(.004); if (uFab.z < .5){ float br = length((L - vec3(0., 1.602, .140))/vec3(.034, .022, .05)), n = texture2D(uNoise, c*29.).r; alb = mix(alb, vec3(.74, .78, .82), uCold*smoothstep(1.25, .25, br + (n - .5)*1.3)*.75); } } // breath freezes on the cloth over the mouth
#endif
#ifdef GEAR
    if (k == 7){ if (m == 3) { alb = mix(uC[5], vec3(.012), .9); rough=.24; coat=.5; }
      else if (m == 2) { alb = mix(uC[7], vec3(.032),.82); rough=.32; }
      else if (m == 1){ alb = vec3(.035); rough = 1.; f0 = .02; sheen = .10; } else { rough = .40; f0 = .04; coat = .20; } }
    if (k == 8){
      if (m == 1){ alb = vec3(.03); rough = .4; }
      else {
        // The strap rises ten millimetres towards the back (parts.py).
        // Measure across it from its own centreline, including at the temples.
        vec2 radial = normalize(vec2(L.x, L.z - .021));
        float y = L.y - 1.696 - .010*(1. - smoothstep(-.8, .3, radial.y));
        float s = .12*atan(radial.x, -radial.y), edge = abs(y);
        float rib = sin(s*2450.)*seen(.00256), yarn = sin(y*3100.)*seen(.002);
        rough = .84; sheen = .075;
        alb *= 1. + .055*rib + .040*yarn - .32*smoothstep(.014, .018, edge);
        H += .00013*rib + .00009*yarn + .00045*line(edge - .016, .0016);
        stitch(edge - .014, s, alb);
        if (L.z < -.02) ink = word(vec2(.5 - L.x/.12, .5 + y/.0155));
      }
    }
#endif
#ifdef GEAR
    if (k == 14){ // accessories, by what they are made of: see M in extras.js
      float n = texture2D(uNoise, L.xy*23. + L.z*17.).r, round_ = atan(L.z, L.y);
      if (m == 0){ alb = uX[0]; rough = .44; coat = .30; H += n*.00012*seen(.004); }
      else if (m == 1){ alb = vec3(.030, .031, .034); rough = .50; f0 = .04; H += texture2D(uNoise, L.xy*90. + L.z*71.).r*.00016*seen(.003); }
      else if (m == 2){ alb = vec3(.019); rough = .78; H += n*.0002*seen(.004); }
      else if (m == 3){ spec = finish(uKit.x, Ng, V, L); rough = .27 + .12*n; }
      else if (m == 4){ spec = vec3(.115, .118, .125); rough = .34 + .10*n; }
      else if (m == 5){ alb = vec3(.004, .005, .012); rough = .10; coat = 1.; spec = mix(vec3(.05, .04, .10), vec3(.03, .10, .09), sat(dot(N, V))); }
      else if (m == 6){ alb = uC[4]; rough = .52; f0 = .04; coat = .85; float sc = texture2D(uNoise, vec2(L.x*3. + L.z*11., L.y*23.)).r; rough += .10*(sc - .5); alb *= 1. + .08*(sc - .5); }
      else if (m == 7 || m == 8){ // webbing: along, across
        float rib = sin(L.x*2450.)*seen(.00256), yarn = sin(L.y*3100.)*seen(.002); alb = m == 7 ? vec3(.024) : mix(uX[0], uX[0]*.22, line(abs(L.y) - .0045, .0016)); alb *= 1. + .10*rib + .07*yarn; rough = .84; sheen = .06; H += .00014*rib + .0001*yarn; }
      else if (m == 9){ // the hip pack, laid out flat: along the belt, up, and how far it stands off
        alb = uX[1]; vec4 w1 = texture2D(uWeave, L.xy*2.6), w2 = texture2D(uWeave, L.xy*7.9 + .3); vec2 g = (w1.rg*2. - 1. + (w2.rg*2. - 1.)*.6)*.13; vec3 u = normalize(cross(vT[1], Ng)); N = normalize(N - u*g.x - cross(Ng, u)*g.y); ao *= .90 + .16*w1.b;
        vec2 r = fract(L.xy/.0022 + vec2(0., step(.5, fract(L.x/.0044))*.5)) - .5; H += .0002*(.25 - dot(r, r))*4.*seen(.0022); alb *= .93 + .16*w2.b; rough = .72; f0 = .036; sheen = .03;
        if (L.z > .01){ float base = L.y + .046; panel(base, L.x, .0012, alb); alb *= .60 + .40*smoothstep(-.002, .002, base);
          float x = abs(L.x); zip(L.y - .0385 + x*x*.35, L.x, 1. - smoothstep(.118, .126, x), alb, rough); vec2 q = vec2(x - .074, abs(L.y + .012) - .012); float p = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .014; if (L.y > -.012) zip(p, L.x + L.y, 1., alb, rough); else stitch(p, L.x + L.y, alb); stitch(p + .010, L.x + L.y, alb);
          ink = word(vec2(.5 + L.x/.086, .5 + (L.y + .013)/.0145)); inkC = dot(alb, vec3(.33)) > .22 ? vec3(.02) : vec3(.72); } }
      else if (m == 10){ alb = uX[0]*.85; rough = .30; coat = .42; float sc = texture2D(uNoise, vec2(L.x*61. + L.z*53., L.y*2.7)).r; alb = mix(alb, vec3(.42), smoothstep(.70, .80, sc)*.35); }
      else if (m == 11){ // a woven sheath: strands both ways, every fourth one in the second colour
        float a = round_*1.2732, s = L.x*330.; vec2 w = vec2(s + a, s - a); float k1 = sin(w.x*6.2832), k2 = sin(w.y*6.2832), d = seen(.004); float fleck = step(.72, fract(w.x*.25))*step(.5, fract(w.y*.5)); alb = mix(uX[0], mix(vec3(.70, .68, .62), vec3(.03, .035, .05), step(.5, fract(w.y*.125))), mix(.16, fleck, d)); alb *= 1. - .26*(1. - abs(k1*k2))*d; H += .00035*(k1*k2)*d; rough = .88; sheen = .10; wrap = .16; }
      else if (m == 12){ vec2 q = vec2(L.x/.054 + .5, L.y/.086 + .5); if (L.z < 0.) q.x = 1. - q.x; alb = texture2D(uTag, vec2((q.x + (L.z < 0. ? 1. : 0.))*.15625, q.y*.5)).rgb; rough = .24; coat = .55; f0 = .045; H += n*.0002*seen(.01); }
      else if (m == 13){ float q = L.x*690., rib = seen(.0095); alb = uC[4]; H += .0014*abs(sin(q*.5))*rib + .0004*abs(sin((L.y*230. + abs(fract(q/PI) - .5)*3.)*1.6))*seen(.004); alb *= .74 + .30*mix(.64, abs(sin(q*.5)), rib); alb *= .92 + .4*(n - .5); rough = 1.; f0 = .02; sheen = .28; fuzz = 1.; wrap = .22; }
      else if (m == 14){ float c1 = texture2D(uNoise, L.xy*19. + L.z*11.).r, c2_ = texture2D(uNoise, L.xy*67. + L.z*31.).r; alb = vec3(.58, .53, .45)*(.70 + .55*c1); H += c1*.0030 + c2_*.0010*seen(.006); rough = 1.; f0 = .02; sheen = .34; fuzz = 1.; wrap = .30; }
      else if (m == 15){ float tw = sin(L.x*1900. + round_)*seen(.0034); alb = uC[4]*(.86 + .20*fract(L.x*7.3 + .2) + .14*tw); H += .00022*tw; rough = 1.; f0 = .02; sheen = .30; fuzz = 1.; wrap = .30; }
      else if (m == 16){ float g = texture2D(uNoise, L.xy*41. + L.z*37.).r; alb = vec3(.026)*(.9 + .3*g); H += g*.0005*seen(.006); rough = .56; f0 = .045; sheen = .02; }
      else if (m == 17){ alb = vec3(.55, .012, .008); rough = .3; coat = .4; }
      else if (m == 18){ vec2 q = abs(L.xy); alb = vec3(.115, .135, .120); vec2 g = vec2(L.x*7. + .5, L.y*2.6 + .5); float seg = step(abs(fract(g.x) - .5), .33)*step(q.x, .36)*step(q.y, .24)*step(.16, abs(fract(g.y*1.45) - .5)); alb *= 1. - .78*seg*seen(.003); alb = mix(alb, vec3(.012), smoothstep(.40, .43, max(q.x, q.y))); rough = .20; coat = .75; }
      else if (m == 19){ alb = vec3(.020); rough = .95; f0 = .02; sheen = .08; H += n*.0006*seen(.01); }
      else if (m == 20){ alb = vec3(.020); rough = .42; coat = .2; inkC = vec3(.74); float a = L.z*.176; vec2 q = a > 1. ? vec2(L.x*a, L.y) : vec2(L.x, L.y/a); ink = word(q*vec2(1.12, 1.45) + .5); }
      else if (m == 21){ vec2 q = L.xy/.0025; q.x += step(.5, fract(q.y*.5))*.5; float d = length(fract(q) - .5), h_ = (1. - smoothstep(.26, .34, d)); alb = vec3(.036)*(1. - mix(.24, h_, seen(.0025))*.9); H -= .0008*h_*seen(.0025); rough = .5; }
      else { alb = uX[0]; rough = .36; coat = .45; float low = L.y + .128, sc = texture2D(uNoise, vec2(L.x*17., L.y*3.1)).r, wear = smoothstep(.030, .0, low - (sc - .5)*.05) + smoothstep(.66, .80, texture2D(uNoise, vec2(L.x*43. + 3., L.y*2.3)).r)*.45; if (abs(L.y) < .13){ alb = mix(alb, vec3(.36), sat(wear)*.8); coat *= 1. - sat(wear); ink = word(vec2(.5 - L.x/.115, .5 + (L.y + .034)/.0195)); inkC = dot(uX[0], vec3(.33)) > .22 ? vec3(.02) : vec3(.80); } } // powder paint, worn to bare metal along the cutting edge
      if (spec.x >= 0. && m != 5) alb = vec3(0.);
    }
#endif
#ifdef SEWN
    if (k == 10){
      if (m == 41){
        float rib = sin((L.y + L.x)*2600.)*seen(.0024);
        rough = .80; sheen = .035; H += .00015*rib; alb = vec3(.027 + .004*rib);
      } else if (m == 42){ alb = vec3(.030); rough = .38; f0 = .045; }
      else if (m == 43){ alb = vec3(.042); rough = .31; f0 = .18; if (uKit.x > .5){ spec = finish(uKit.x, Ng, V, L); alb = vec3(0.); } } // gunmetal slider
      else if (m == 44){ alb = uC[9]; rough = .79; sheen = .10; }
      else if (m == 45){ alb = vec3(.014); rough = .60; }
      else if (L.z < -.12){
        // Two cloths: a coarse one that takes the wear, and a smooth coated one let into the sides and the lid. Follow the groove in the lid and the curved corners of the outer pocket.
        float bk = -L.z, lid = L.y - 1.413 + (L.z + .125)*.1, side = max(.150 - bk, bk - .232) - .004*sin(L.y*40.), coarse = 1.;
        if (ax > .09 && L.y > 1.128 && L.y < 1.392){ float in_ = max(side, max(1.128 - L.y, L.y - 1.392)); coarse = smoothstep(-.001, .001, in_); gather(in_, L.y, .30); stitch(abs(in_) - .0035, L.y + L.z, alb); }
        coarse *= smoothstep(.001, -.001, lid - .012); vec2 cord_ = vec2(c.x + c.y, c.x - c.y)*3100.; alb *= mix(mix(1.45, 1.06, smoothstep(.02, .10, dot(alb, vec3(.33)))), 1.06 + .22*sin(cord_.x)*sin(cord_.y)*seen(.0020), coarse); H += .00012*coarse*sin(cord_.x)*sin(cord_.y)*seen(.0020); rough = mix(.60, .80, coarse); sheen = mix(.02, .04, coarse);
        zip(lid, L.x + L.z, 1. - smoothstep(.118, .128, ax), alb, rough);
        if (bk > .24){
          vec2 q = vec2(ax - .059, L.y - 1.265);
          float p = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .019;
          alb = mix(alb, alb*.72, smoothstep(.0012, -.0012, max(p, 1.121 - L.y)));
          zip(p, L.x + L.y, smoothstep(1.118, 1.124, L.y), alb, rough);
          stitch(max(p + .010, 1.121 - L.y), L.x + L.y, alb);
          alb = mix(alb, vec3(.34), line(p - .0085, .0011)*step(1.121, L.y)*.8); // piping that shines back at a lamp
          ink = word(vec2(.5 - L.x/.105, .5 + (L.y - 1.225)/.0175));
        }
        // Reinforced base and two lengths of webbing sewn to the sides of the pocket.
        float base = L.y - 1.118 - .012*smoothstep(.055, .105, ax);
        panel(base, L.x + L.z, .0012, alb);
        alb *= .62 + .38*smoothstep(-.002, .002, base); rough = mix(.46, rough, smoothstep(-.002, .002, base));
        float cs = max(abs(ax - .104) - .0095, abs(L.y - 1.237) - .126);
        if (bk > .16 && cs < .006){
          float band = 1. - smoothstep(-.001, .001, cs);
          alb = mix(alb, vec3(.024), band); rough = mix(rough, .8, band);
          H += band*(.0014 + .00018*sin(L.y*2600.)*seen(.0024));
          stitch(cs + .003, L.y, alb);
        }
      } else if (L.z > 0.) sew(ax - .098, L.y, alb);
    }
#endif
#ifdef GEAR
    if (k == 11){ vec3 b = alb; float n = texture2D(uNoise, L.xy*29.).r; rough = .53 + .10*(n - .5); f0 = .028; H += texture2D(uNoise, L.xy*61.).r*.00022*seen(.004); alb *= vec3(1.03, .97, .94); vec2 ck = abs(L.xy - vec2(.5, .5)); alb *= mix(vec3(1.), vec3(1.12, .80, .78), uCold*.55*smoothstep(.15, .0, abs(ck.x - .13))*smoothstep(.13, .0, abs(L.y - .53))); alb *= mix(vec3(1.), vec3(1.14, .80, .78), uCold*.7*smoothstep(.055, .0, length((L.xy - vec2(.5, .545))*vec2(1., .8)))); }
    if (k == 12){
      if (m == 1){
        float rib = sin(L.y*160. + L.x*40.)*seen(.0022);
        alb = vec3(.028, .029, .034)*(1. + .08*rib);
        H += .00018*rib; rough = .88; f0 = .028; sheen = .08;
      } else {
        float ht = sat(L.x), hu = L.y, sd = L.z, det = seen(.0045);
        float fiber = sin(hu*76. + sd*31.)*.55 + sin(hu*148. + sd*17. + ht*5.)*.45;
        float n1 = texture2D(uNoise, vec2(hu*4.5 + sd*3.7, ht*.85 + sd*1.9)).r;
        float n2 = texture2D(uNoise, vec2(hu*15. + sd*11.3, ht*2.1 + sd*5.1)).r;
        float streak = (fiber*.35 + (n2 - .5)*.75)*det + (n1 - .5)*.55;
        vec3 tone = mix(vec3(.88, .86, .85), vec3(1.13, 1.07, .98), fract(sd*7.31 + .17));
        alb = uHair*tone*mix(.66, 1.05, smoothstep(0., .24, ht))*(1. + .20*streak);
        H += .000045*(n1 - .5)*seen(.012);
        rough = .72; f0 = .02; wrap = .24;
      }
    }
#endif
    ao *= dim; alb *= mix(1., dim, .22);
    alb = mix(alb, inkC, ink); if (back && k < 2){ float in_ = 1.; if (k == 0 && !hood) in_ = max(mix(smoothstep(uHem + .32, uHem + .18, L.y), smoothstep(.40, .47, arm(L).x), onArm(L)), smoothstep(1.46, 1.50, L.y)); /* the lining shows at the hem, the cuffs and the collar. Anywhere else it is a fold that has gone through itself */ alb *= mix(1., k == 1 || hood ? .85 : .55, in_); ao *= mix(.9, k == 1 || hood ? .7 : .5, in_); sheen = 0.; coat = 0.; }
    float snow = vM.y, stuck = 0., wet = sat(-snow*1.7); alb *= 1. - .46*wet; rough = mix(rough, .30, wet*.85); f0 = mix(f0, .035, wet); sheen *= 1. - wet; // soaked cloth is darker and shines
    if (k != 5 && !back && snow > .01){ // stuck snow: loose specks at first, then clumps where it was pressed on; folds and whatever faces up hold it longest
      vec2 q = fab >= 0 || k == 3 ? c : L.xy + L.z*vec2(.73, .41); float n = texture2D(uNoise, q*1.3 + .11).r - .5, hard = k == 4 && uWear.w < .5 || k == 7 || k == 14 && fuzz < .5 ? 1. : 0., sc_ = mix(4.6, k == 2 ? 9. : 19., k == 2 ? 1. : hard), g = textureLod(uNoise, q*sc_, max(2.4, log2(px*sc_*512.))).r + (texture2D(uNoise, q*21. + .23).r - .5)*.12, s = snow*(k == 11 ? .25 : k == 12 ? .55 : k == 2 ? .90 : k == 3 ? 1.1 : k == 7 || k == 4 || k == 14 ? .6 : fuzz > 0. || fab == 3 ? 1.2 : 1.); if (k == 1) s += snow*.45*smoothstep(.42, .10, L.y);
      s += smoothstep(.0, .35, s)*(clamp(Ng.y, -.6, 1.)*.13 + (1. - ao)*.22) + n*(.25 + s*1.1); float d = sat(s*1.25 - .06), lump = smoothstep(.0, mix(.13, .06, hard), g - (.97 - .47*d))*step(.001, d), clump = smoothstep(-.02, .16, s - .70 + (g - .5)*.55); // a film of rime first, then lumps the size of a pea or a bean, thicker in the middle, that grow together where snow is pressed on
      stuck = max(max(mix(d*d*.42, lump, seen(mix(.024, .008, hard))), d*d*.22*(.6 + g)), clump); alb = mix(alb, mix(vec3(.60, .71, .88), vec3(.87, .90, .94), smoothstep(.15, .80, max(lump, clump))), stuck); H += stuck*.0004 + lump*(1. - clump)*.0016*seen(.012) + clump*(.0014 + .0030*g); rough = mix(rough, .95, stuck); coat *= 1. - stuck; wrap = mix(wrap, .28, stuck); }
    N = bump(N, H*(back ? -1. : 1.)); if (k != 5){ float t = dot(N, V), lo = fuzz > 0. ? .05 : .16; if (t < lo) N = normalize(N + V*(lo - t)); } /* the lip of a fold that turns from the eye does not shine like glass */ float sv = sunVis(vP, Ng), open_ = mix(1., smoothstep(.05, .45, ao), .55); vec3 am = ambient(vP, N, sv)*(1. + uFill), o; float nv = sat(dot(N, V)); vec3 Hn = normalize(V + uSun); float nh = sat(dot(N, Hn)), nl = sat(dot(N, uSun));
#ifdef GEAR
    if (k == 5){ // a coated lens: a mirror on dark glass, whose colour shifts towards its edges
      vec3 R = reflect(-V, N), e = mirrored(R, sv, am); float g = 1. - nv, fr = mix(.33, 1., pow(g, 4.)); vec3 tint = mix(alb*1.55 + .05, mix(alb.brg*1.3 + .12, vec3(.9), g*.6), smoothstep(.25, .95, g + .22*N.x*sx)); float rim = smoothstep(.04,.087,abs(L.x));
      tint = mix(tint, tint.gbr*.57 + vec3(.35,.16,.08), .42*rim);
      if (uKit.y > 1.5) { float t = L.x*4.2 + L.y*7. + g*.9; tint = mix(vec3(.10), .5 + .5*cos(6.2832*(t + vec3(0., .33, .67))), .85)*1.15 + alb*.35; fr = mix(.30, 1., pow(g, 4.)); }
      else if (uKit.y > .5) { tint = mix(vec3(.40), alb*.6 + .22, .35); fr = mix(.055, .9, pow(g, 5.)); }
      o = e*tint*fr*mix(.55, 1., ao) + alb*.018*am; float w = texture2D(uNoise, L.xy*9.).r, fl = smoothstep(.96 - snow*.34, 1.02 - snow*.34, texture2D(uNoise, L.xy*13.).r + (w - .5)*.5)*step(.30, snow); o += uSunCol*sv*(D_ggx(nh, glossWidth(N, .018))*.020 + D_ggx(nh, .12)*.012*(.4 + w))*tint; o = mix(o, vec3(.86, .9, .94)*(am + uSunCol*sv*nl/PI), fl*.8); }
    else
#endif
    { bool soft = rough > .45, hairStr = k == 12 && m == 0; o = lit(vP, N, V, alb*(1. + (1. - ao)*alb*.8), soft ? 1. : rough, spec.x >= 0. ? mix(spec, vec3(.04), stuck) : vec3(soft ? 0. : f0), ao, sv*open_, am, wrap); float s2 = 1. - nh*nh, gr = max(1. - rough, f0) - f0; if (soft && !hairStr){ float r2 = rough*rough, kk = r2*.5; o += uSunCol*sv*open_*nl*(f0 + gr*pow(1. - sat(dot(V, Hn)), 5.))*D_ggx(nh, r2)*.25/((nl*(1. - kk) + kk)*(nv*(1. - kk) + kk)) + am*ao*ao*(f0 + gr*pow(1. - nv, 5.))*.8; } // cloth and leather do not mirror the skyline
      o += sheen*(1. - stuck)*mix(vec3(1.), alb*2.2 + .1, .6)*(uSunCol*sv*open_*nl*.64*s2/(4.*max(nl + nv - nl*nv, .1)) + am*ao*pow(1. - nv, 3.)*1.1); // sheen: Estevez and Kulla 2017
      if (k == 11){ float dl = dot(N, uSun); o += smoothstep(.08, .30, alb.r)*(uSunCol*sv*alb*vec3(.55, .13, .06)*(sat((dl + .45)/1.45) - sat(dl))*.62/PI + am*alb*vec3(.05, .012, .006)*(1. - ao*ao)); } // light bleeds red through skin, past the edge of a shadow
#ifdef GEAR
      if (k == 14 && m == 17) o += vec3(9., .10, .05)*(1. - stuck); // a recording light
      if (hairStr){
        vec3 dp1 = dFdx(vP), dp2 = dFdy(vP), r1 = cross(dp2, N), r2 = cross(N, dp1);
        float detT = dot(dp1, r1);
        vec3 Tgrad = (dFdx(L.x)*r1 + dFdy(L.x)*r2)*sign(detT), fb = -vT[1] - N*dot(-vT[1], N);
        float tl = length(Tgrad), fl = length(fb);
        vec3 T = tl > 1e-10 ? Tgrad/tl : (fl > 1e-4 ? fb/fl : vT[0]);
        float sh = (texture2D(uNoise, vec2(L.y*14. + L.z*5.3, L.x*1.2)).r - .5)*.12*seen(.005);
        vec3 T1 = normalize(T + N*(-.08 + sh)), T2 = normalize(T + N*(.14 + sh));
        float th1 = dot(T1, Hn), th2 = dot(T2, Hn);
        float kk1 = pow(sqrt(max(0., 1. - th1*th1)), 64.), kk2 = pow(sqrt(max(0., 1. - th2*th2)), 18.);
        float hm = sat(dot(N, uSun)*2.5 + .35)*(1. - stuck);
        o += uSunCol*gRed*sv*open_*hm*(vec3(.96, .98, 1.)*kk1*.055 + (alb*1.8 + vec3(.06, .035, .02))*kk2*.085);
        float aniso = sqrt(max(0., 1. - dot(T, V)*dot(T, V)));
        o += uSunCol*gRed*sv*(alb*1.5 + vec3(.14, .08, .03))*pow(sat(dot(-V, uSun)), 4.)*(1. - nv)*.16*(1. - stuck);
        o += am*ao*mix(vec3(.95, .97, 1.), alb*1.8 + .06, .65)*(.04 + .06*aniso)*pow(1. - nv, 2.2)*(1. - stuck);
      }
#endif
      if (coat > 0.){ vec3 R = reflect(-V, Ng), e = skyLod(R.y < 0. ? vec3(R.x, .02, R.z) : R, 3.6); /* a scuffed shell: sky, but no clouds with edges, which would look like dirt */ if (R.y < 0.) e = mix(e, .80*(uSunCol*uSun.y/PI*sv + am), sat(-R.y*4.)); float f = (.04 + .96*pow(1. - sat(dot(Ng, V)), 5.))*coat, h2 = sat(dot(Ng, Hn)); o = o*(1. - f) + e*f*ao + uSunCol*sv*D_ggx(h2, glossWidth(Ng, .02))*.014*coat*step(0., dot(Ng, uSun)); } }
    gl_FragColor = vec4(applyFog(o, vP), 0.); }` };
