// The board and the bindings on it: a sandwich (topsheet, sidewall, steel edge, sintered base) that bends with the flex the ride works out, and two strap bindings
// modelled in tools/human/gear.py round the boot that stands in them.
import * as THREE from 'three';
import { FINISH } from './clothes.js';
import { bindingParts, boardParts, normalsOf } from './hardware.js';
export const BOARDS = [{ name: 'Sunset lines', a: '#e8532b', b: '#142a4a', c: '#f4d9a8', k: 0 }, { name: 'Topo', a: '#0f5a53', b: '#e9ede6', c: '#0b2b2a', k: 1 }, { name: 'Night school', a: '#121317', b: '#e23c64', c: '#f2efe8', k: 2 }, { name: 'Birch', a: '#c79a62', b: '#5d3d22', c: '#23303d', k: 3 }, { name: 'Blackletter', a: '#15161a', b: '#c4c5c3', c: '#c0392b', k: 4 },
  { name: 'Halftone sun', a: '#f2e6cf', b: '#e0512f', c: '#12384a', k: 5 }, { name: 'Tide', a: '#10294d', b: '#dfe9ea', c: '#3f8fa6', k: 6 }, { name: 'Checker fade', a: '#ece9e1', b: '#17181b', c: '#d0a019', k: 7 }, { name: 'Alpenglow', a: '#f0a27c', b: '#2b2f55', c: '#f6e7cf', k: 8 }, { name: 'Terrazzo', a: '#e9e4d8', b: '#2f6f62', c: '#d8694a', k: 9 }];
const L = .77, half = z => { const a = Math.abs(z), e = .60; if (a <= e) return .124 + .0225 * (a / e) ** 2; const t = (a - e) / (L - e); return .1465 * Math.sqrt(Math.max(0, 1 - t ** 2.3)); }, rise = z => { const a = Math.max(0, Math.abs(z) - .585); return a * a * 1.75; };
export { half as boardHalf };
// parts: 0 topsheet, 1 base, 2 steel edge, 3 sidewall, 10 to 19 the binding (see gear.py). rm2: part, two coordinates to draw with, light in the corners
export function boardGeo() {
  const P = [], N = [], R = [], X = [], n = 72, m = 8, zs = Array.from({ length: n + 1 }, (_, i) => -L * Math.cos(i / n * Math.PI)), thick = z => 1 - .30 * Math.max(0, (Math.abs(z) - .40) / .37);
  const strip = (rows, k) => { const b = P.length / 3, w = rows[0].length; for (const r of rows) for (const [p, q] of r) { P.push(...p); const l = Math.hypot(...q) || 1; N.push(q[0] / l, q[1] / l, q[2] / l); R.push(k, 0, 0, 1); } for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < w - 1; j++) { const a = b + i * w + j; X.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } };
  const at = (z, sd, inset, y) => [sd * Math.max(0, half(z) - inset), rise(z) + y * thick(z), z], slope = z => Math.sign(z) * Math.max(0, Math.abs(z) - .585) * 3.5, up = (z, s) => [0, s, -slope(z) * s];
  const out = z => { const e = .004, z0 = Math.max(-L, z - e), z1 = Math.min(L, z + e), d = (half(z1) - half(z0)) / (z1 - z0); return Math.abs(z) > L - 1e-4 ? [0, Math.sign(z)] : [1, -d]; };
  const flat = (y, inset, k, s) => strip(zs.map(z => Array.from({ length: m + 1 }, (_, j) => { const u = j / m * 2 - 1, p = at(z, Math.sign(u) || 1, inset, y); return [[p[0] * Math.abs(u), p[1], z], up(z, s)]; })), k);
  flat(.0090, .0040, 0, 1); flat(0, .0024, 1, -1);
  for (const sd of [-1, 1]) {
    const o = (z, y) => { const q = out(z); return [sd * q[0], y * Math.hypot(...q), q[1]]; };
    strip(zs.map(z => [[at(z, sd, .0024, 0), up(z, -1)], [at(z, sd, .0002, 0), up(z, -1)]]), 2); strip(zs.map(z => [[at(z, sd, .0002, 0), o(z, -.15)], [at(z, sd, 0, .0004), o(z, 0)], [at(z, sd, 0, .0021), o(z, 0)]]), 2);
    strip(zs.map(z => [[at(z, sd, .0004, .0021), o(z, .15)], [at(z, sd, .0018, .0076), o(z, .22)]]), 3); strip(zs.map(z => [[at(z, sd, .0018, .0076), o(z, .5)], [at(z, sd, .0026, .0086), o(z, 1.4)], [at(z, sd, .0040, .0090), up(z, 1)]]), 0);
  }
  return { P, N, R, X };
}
function put(G, forms, M, mir = 1) { // add made parts to the board's lists
  const p = new THREE.Vector3(), m3 = new THREE.Matrix3().getNormalMatrix(M); for (const [f, k] of forms) {
    const N = normalsOf(f), L = f.l, to = new Int32Array(f.p.length / 3).fill(-1); for (const q of f.f) for (const i of q) to[i] = 0;
    for (let i = 0; i < f.p.length; i += 3) { if (to[i / 3] < 0) continue; to[i / 3] = G.P.length / 3; p.set(f.p[i], f.p[i + 1], f.p[i + 2] * mir).applyMatrix4(M); G.P.push(p.x, p.y, p.z); p.set(N[i], N[i + 1], N[i + 2] * mir).applyMatrix3(m3).normalize(); G.N.push(p.x, p.y, p.z); const own = k === 13 || k === 14; G.R.push(k, L ? L[i] * (own ? 4 * mir : 1) : 0, L ? L[i + 1] * (own ? 4 : 1) : 0, k === 11 || k === 14 ? .8 : .92); }
    for (const q of f.f) for (let t = 1; t < q.length - 1; t++) mir > 0 ? G.X.push(to[q[0]], to[q[t]], to[q[t + 1]]) : G.X.push(to[q[0]], to[q[t + 1]], to[q[t]]);
  }
}
export function fittings(G, kit) { put(G, boardParts(kit), new THREE.Matrix4().makeTranslation(0, .009, 0)); }
export function bindings(G, B, NN, angF, angB, goofy, kit = {}) { // B: the unpacked binding, NN: its normals
  const p = new THREE.Vector3(), q = new THREE.Vector3(), m3 = new THREE.Matrix3(), V = B.shape('base'), U = B.shape('uv'); for (const s of [1, -1]) {
    const M = new THREE.Matrix4().makeTranslation(0, .009, -s * .27).multiply(new THREE.Matrix4().makeRotationY((s > 0 ? angF : angB) * Math.PI / 180 * (goofy ? -1 : 1) + (goofy ? Math.PI : 0))), mir = (s > 0) !== !!goofy ? -1 : 1, b = G.P.length / 3; m3.getNormalMatrix(M);
    for (let i = 0; i < B.n; i++) { p.set(V[i * 3], V[i * 3 + 1], V[i * 3 + 2] * mir).applyMatrix4(M); q.set(NN[i * 3], NN[i * 3 + 1], NN[i * 3 + 2] * mir).applyMatrix3(m3).normalize(); G.P.push(p.x, p.y, p.z); G.N.push(q.x, q.y, q.z); G.R.push(B.mat[i], U[i * 3] * 4 * mir, U[i * 3 + 1] * 4, B.ao[i] / 255); }
    const { gone, add } = bindingParts(B, kit, s > 0);
    for (let i = 0; i < B.quads.length; i += 4) { if (gone(B.quads[i])) continue; const a = B.quads[i] + b, c = B.quads[i + 1] + b, d = B.quads[i + 2] + b, e = B.quads[i + 3] + b; G.X.push(a, c, d); if (d !== e) G.X.push(a, d, e); }
    put(G, add, M, mir);
  }
}
export const BOARD = { side: THREE.DoubleSide, vert: `attribute vec4 rm2; uniform vec3 uBend; varying vec3 vP, vN, vL, vT0, vN0, vB0; varying vec4 vR; void main(){ vec3 q = position; float z = -q.z; float a = abs(z), o = max(0., a - .27), e = z > 0. ? uBend.y : uBend.z; q.y += a < .27 ? .5*uBend.x*(z*z - .0729) : uBend.x*.27*o + .5*e*o*o; float sl = (a < .27 ? uBend.x*z : sign(z)*(uBend.x*.27 + e*o)); vec3 nq = normalize(vec3(normal.x, normal.y, normal.z + normal.y*sl)); vec4 w = modelMatrix*vec4(q, 1.); vP = w.xyz; vN = mat3(modelMatrix)*nq; vT0 = mat3(modelMatrix)*vec3(1., 0., 0.); vN0 = mat3(modelMatrix)*vec3(0., 1., 0.); vB0 = mat3(modelMatrix)*vec3(0., 0., 1.); vL = position; vR = rm2; gl_Position = projectionMatrix*(viewMatrix*w); }`,
  frag: `varying vec3 vP, vN, vL, vT0, vN0, vB0; varying vec4 vR; uniform vec3 uA, uBB, uCC, uBinding, uWall, uExtra; uniform vec4 uStomp; uniform float uMetal; uniform float uKind, uCake, uFill; uniform sampler2D uWord, uArt; uniform bool uCustom;
  // Top and base share one atlas. Looking through the base reverses the width.
  vec3 printFace(vec2 p, float side){
    return texture2D(uArt, vec2((.5 + side + (1.-2.*side)*p.x/.30)*.5, .5-p.y/1.54)).rgb;
  }
  ${FINISH}
  float hash(vec2 p){ return fract(sin(dot(p, vec2(41.7, 289.1)))*4375.85); }
  // Printed topsheets. p is metres from the middle: across, and along with the nose at the far end.
  vec3 graphic(vec2 p){
    float px = max(.00012, .7*(fwidth(p.x) + fwidth(p.y))); vec3 c = uA;
    if (uKind < 5.5){ // a sun in dots that shrink away from it, over solid water
      vec2 q = mat2(.866, -.5, .5, .866)*p/.0125, f = fract(q) - .5; vec2 at = (mat2(.866, .5, -.5, .866)*((floor(q) + .5)*.0125)); float d = length(at - vec2(0., -.10)), r = .62*smoothstep(.52, .06, d) + .05; float dot_ = smoothstep(px, -px, (length(f) - r)*.0125);
      c = mix(c, uBB, dot_); float sun = length(p - vec2(0., -.10)) - .118; c = mix(c, uBB, smoothstep(px, -px, sun)); float y = p.y - .30, wave = sin(p.x*46.)*.008 + sin(p.x*21. + 1.)*.010; c = mix(c, uCC, smoothstep(-px, px, y - wave)); float s = abs(fract((y - wave)*19.) - .5) - .5*smoothstep(.0, .42, y); c = mix(c, uA, smoothstep(px*19., -px*19., s + .16)*step(0., y - wave - .004)); c = mix(c, uCC, smoothstep(px, -px, abs(sun - .012) - .0016)); }
    else if (uKind < 6.5){ // seigaiha: overlapping rings, every row half a step on
      float R = .049; vec2 q = p/vec2(R, R*.5); float best = 0.; vec3 col = uA; for (int i = 2; i >= -1; i--){ float row = floor(q.y) + float(i); vec2 o = vec2((floor(q.x + .5*mod(row, 2.)) + .5 - .5*mod(row, 2.))*R, row*R*.5); float d = length(p - o)/(R*.5); if (d < 1. && best < .5){ best = 1.; float w = px/(R*.5), ringed = smoothstep(.16 + w, .16 - w, abs(fract(d*3.) - .5)); col = mix(mix(uA, uCC, smoothstep(.55, -.75, p.y + .15*hash(o*31.))), uBB, ringed); } } c = col; }
    else if (uKind < 7.5){ // checks that thin out from the tips to the middle
      float n = .0293; vec2 q = p/n + vec2(0., .5), id = floor(q), f = abs(fract(q) - .5); float odd = mod(id.x + id.y, 2.), k = smoothstep(.10, .62, abs((id.y)*n)); float half_ = mix(.10, .52, k); c = mix(uA, uBB, odd*smoothstep(px/n, -px/n, max(f.x, f.y) - half_)); float bar = abs(p.x - .072) - .0065; c = mix(c, uCC, smoothstep(px, -px, bar)); c = mix(c, uBB, smoothstep(px, -px, abs(p.x - .086) - .0016)); }
    else if (uKind < 8.5){ // ridges stacked up the board, the last light on the far ones
      c = mix(uCC, uA, smoothstep(-.72, -.30, p.y)); float moon = length(p - vec2(.045, -.47)) - .030; c = mix(c, uCC, smoothstep(px, -px, moon));
      for (int i = 0; i < 7; i++){ float t = float(i)/6., s = float(i)*3.71, y = -.34 + t*.92; float h = .085*(1. - abs(fract(p.x*(3.1 + t*1.7) + s) - .5)*2.) + .040*(1. - abs(fract(p.x*9.3 + s*1.9) - .5)*2.) + .013*(1. - abs(fract(p.x*27. + s*2.3) - .5)*2.) + .006*texture2D(uNoise, vec2(p.x*7. + s, s)).r; float e = p.y - (y - h); vec3 tone = mix(mix(uA, uBB, .22), uBB, pow(t, .72)); float snow = smoothstep(.030, .024, e + .020*texture2D(uNoise, vec2(p.x*5. + s, p.y*3.)).r)*step(t, .60); tone = mix(tone, mix(uCC, tone, .25 + t*.5), snow); c = mix(c, tone, smoothstep(-px, px, e)); } }
    else { // chips of stone in cement
      c = uA*(.97 + .05*texture2D(uNoise, p*31.).r); for (int l = 0; l < 2; l++){ float n = l == 0 ? .046 : .0195; vec2 q = p/n + float(l)*7.3, id = floor(q); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ vec2 g = id + vec2(float(i), float(j)); float a = hash(g), b = hash(g + 17.3), z = hash(g + 5.1); if (z < .22) continue; vec2 d = q - g - .5 - (vec2(a, b) - .5)*.62; float r = 0.; for (int k = 0; k < 5; k++){ float w = float(k)*1.2566 + a*6.28 + hash(g + float(k))*.75; r = max(r, dot(d, vec2(cos(w), sin(w)))/(.20 + .17*hash(g + 3.*float(k) + 1.))); } vec3 s = b < .34 ? uBB : b < .62 ? uCC : b < .80 ? mix(uCC, vec3(.80, .58, .22), .75) : vec3(.045, .05, .06); s *= .88 + .24*texture2D(uNoise, p*17. + a).r; c = mix(c, s, smoothstep(px/n*4., -px/n*4., r - 1.)); } } }
    return c;
  }
  float word(vec2 q){ return q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. ? 0. : texture2D(uWord, q).r; }
  vec3 bump(vec3 N, float h){ vec3 a = dFdx(vP), b = dFdy(vP), r = cross(b, N), s = cross(N, a); float d = dot(a, r); vec3 g = (dFdx(h)*r + dFdy(h)*s)*sign(d)/max(abs(d), 1e-14); return normalize(N - g*min(1., .5/max(length(g), 1e-6))); } // Mikkelsen 2010, never steeper than a real crease
  float scratch(vec2 p, float n){ vec2 q = vec2(p.x*n, p.y*3.1); float r = texture2D(uNoise, q).r, s = texture2D(uNoise, q*vec2(2.7, 1.3) + .37).r; return smoothstep(.60, .74, r)*.6 + smoothstep(.62, .78, s)*.6; } // fine lines along the board
  void main(){ vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N; vec3 Ng = N; int k = int(vR.x + .5); vec3 alb; float rough = .28, met = 0., h = 0., near = smoothstep(7., 1.5, distance(uCam, vP)), coat = 0., ao = vR.w; vec2 p = vL.xz, uv = vR.yz;
    // Only moulded parts and webbing take the dye. Preserve the metal,
    // stitching, footbed and printed board, including imported artwork.
    bool dyed = uBinding.x >= 0.;
    vec3 accent = dyed ? uBinding : uCC;
    if (k == 0){ float t; if (uKind > 4.5) alb = graphic(p); else if (uKind < .5){ t = p.y*3.2 + sin(p.x*9.)*.12; float s = smoothstep(.02, .0, abs(fract(t*2.2) - .5) - .16); alb = mix(uA, uBB, smoothstep(-.35, .5, p.y)); alb = mix(alb, uCC, s*step(abs(p.y), .52)); } else if (uKind < 1.5){ float n = (textureLod(uNoise, p*.75 + .19, 3.5).r + textureLod(uNoise, p*.75 + .21, 3.5).r)*.5; float l = abs(fract(n*13.) - .5), w = fwidth(n*13.); alb = mix(uA, uBB, mix(sat((.065 - l)/max(w, .03) + .5), .13, smoothstep(.22, .60, w))); } else if (uKind < 2.5){ alb = uA; float d = length(p - vec2(0., .28)), w = fwidth(d); alb = mix(alb, uBB, smoothstep(.104, .104 - max(w, .0008), d)); float bar = step(abs(p.x), .055)*step(-.5, p.y)*step(p.y, .02)*step(.35, fract(p.y*14.)); alb = mix(alb, uCC, bar); } else if (uKind > 3.5){ float n = texture2D(uNoise, p*vec2(1.1, .8) + .13).r, w = abs(fract(n*5. + p.y*.6) - .5); alb = mix(uA, uBB, smoothstep(.10, .03, w)*.55*smoothstep(.10, .30, abs(p.y))); } else { float g = texture2D(uNoise, p*vec2(5., .35)).r, f = texture2D(uNoise, p*vec2(31., 1.1) + .4).r; alb = mix(uA, uBB, smoothstep(.45, .8, g)*.75)*(.90 + .22*f); alb = mix(alb, uCC, step(.40, abs(p.y))); }
      float ink = word(vec2(.5 - (p.y + .435)/.13, .5 + p.x/.0225))*step(p.y, -.36); alb = mix(alb, dot(alb, vec3(.33)) > .25 ? vec3(.03) : vec3(.72), ink*.9); // small mark at the nose
      if (uCustom) alb = printFace(p, 0.);
      // Rounded rubber stomp pad with raised, bevelled studs.
      vec2 corner = max(abs(p-vec2(0.,.105))-vec2(.052,.032),0.);
      float pad = length(corner)-.010, px = max(.0002, fwidth(p.x)+fwidth(p.y));
      if (pad < 0. && uStomp.w < .5) {
        vec2 tile = abs(fract(p*62.)-.5);
        float g = (1.-smoothstep(.20,.39,max(tile.x,tile.y)))*(1.-smoothstep(-.006,-.002,pad));
        g = mix(g,.35,smoothstep(.004,.016,px));
        alb = uStomp.rgb*2.4 + .016*g; rough = .7; h += .0012*g;
      } // the pad the back foot rests on when it is out
      else { float sc = scratch(p + p.yx*.13, 9.)*smoothstep(.02, .10, abs(p.x)); rough = .30 + sc*.25; alb = mix(alb, alb*1.15 + .012, sc*.35); coat = .9; } }
    else if (k == 1){ alb = uKind > 3.5 && uKind < 4.5 ? uBB : mix(uBB, uA, step(.5, fract(p.y*1.6 + .25)))*.8; vec2 q = vec2(.5 - p.y/1.02, .5 + p.x/.185); float t = word(q); alb = mix(alb, uKind > 3.5 && uKind < 4.5 ? vec3(.02) : uCC*.9, t); if (uCustom) alb = printFace(p, 1.); float s = scratch(p + p.yx*.05, 15.), dry = smoothstep(.035, .0, .124 + .0225*min(1., p.y*p.y/.36) - abs(p.x))*smoothstep(.62, .5, abs(p.y)); // sintered polyethylene: waxed, ground with fine lines, scratched, a little dry and pale along the edges
      alb = mix(alb, mix(alb, vec3(.62), .35), sat(s*.35 + dry*.45)); h += sin(p.x*4400.)*.000012*near; rough = .33 + .30*dry + .16*s; }
    else if (k == 2){ float r = texture2D(uNoise, p*vec2(3., 9.)).r, s = texture2D(uNoise, vec2(p.y*17., .3)).r; alb = mix(vec3(.60, .59, .57), vec3(.35, .21, .12), smoothstep(.64, .76, r)*.28)*(.88 + .26*s); met = 1.; rough = .15 + .15*s; } // steel, filed along its length, with the first specks of rust
    else if (k == 3){ alb = uWall.x >= 0. ? uWall*.9 : uKind > 3.5 && uKind < 4.5 ? uCC*.6 : vec3(.025); rough = .42; alb = mix(alb, vec3(.30), .10 + .5*scratch(vec2(vL.y*2., p.y), 6.)*near); }
    else if (k == 10){ alb = dyed ? uBinding*.72 : vec3(.044, .048, .058); rough = .46; h += texture2D(uNoise, vL.xz*60. + vL.y*33.).r*.00012*near; } else if (k == 11){ alb = vec3(.085); rough = .92; h += texture2D(uNoise, vL.xz*21.).r*.0006*near; }
    else if (k == 12){ alb = vec3(.36, .37, .39); met = 1.; rough = .36; if (uMetal > .5) alb = finish(uMetal, Ng, V, vL); } // anodised hoop
    else if (k == 13){ alb = dyed ? uBinding : mix(vec3(.042, .045, .051), uCC, .02); rough = .44; h += texture2D(uNoise, vL.xy*70. + vL.z*33.).r*.00018*near; float w = max(abs(uv.x) - .30, abs(uv.y - .60) - .20); alb = mix(alb, accent*.85, smoothstep(.012, .0, abs(w + .05) - .012)*step(uv.y, .82)); alb = mix(alb, vec3(.62), word(vec2(.5 + uv.x/.56, .5 + (uv.y - .60)/.085))*.9); coat = .3; }
    else if (k == 14){ alb = vec3(.028); rough = .95; vec2 g = fract(vec2(uv.x*9. + step(.5, fract(uv.y*8.))*.5, uv.y*16.)) - .5; h -= .0012*smoothstep(.34, .22, length(g)); }
    else if (k == 15 || k == 16){ alb = k == 15 ? vec3(.44, .45, .46) : vec3(.30, .31, .33); met = .9; rough = .34; if (uMetal > .5) alb = finish(uMetal, Ng, V, vL); }
    else if (k == 21){ alb = vec3(.019); rough = .78; h += texture2D(uNoise, vL.xz*50. + vL.y*31.).r*.0002*near; }
    else if (k == 22){ float g = texture2D(uNoise, vL.xz*40.).r; alb = uStomp.rgb*(2.0 + .35*g); rough = .60; h += g*.00022*near; alb = mix(alb, vec3(.30), .05*smoothstep(.0122, .0140, vL.y)*smoothstep(.45, .7, g)); }
    else if (k == 23){ alb = vec3(.030, .031, .034); rough = .50; h += texture2D(uNoise, vL.xy*90. + vL.z*71.).r*.00016*near; }
    else if (k == 24){ float f = sat(dot(N, V)); alb = mix(vec3(.05, .04, .10), vec3(.03, .10, .09), f); met = 1.; rough = .10; coat = 1.; }
    else if (k == 25){ alb = vec3(.55, .012, .008); rough = .3; }
    else if (k == 26){ alb = uExtra; rough = .34; coat = .35; }
    else if (k == 27){ alb = vec3(.024); rough = .84; h += .00014*sin(uv.x*2450.)*near; }
    else if (k == 28){ alb = uExtra; rough = .44; coat = .3; }
    else if (k == 29){ alb = vec3(.115, .135, .120); vec2 g = abs(fract(vec2(uv.x*7. + .5, uv.y*3.8 + .5)) - .5), q = abs(uv); alb *= 1. - .78*step(g.x, .33)*step(.16, g.y)*step(q.x, .36)*step(q.y, .24)*near; alb = mix(alb, vec3(.012), smoothstep(.40, .43, max(q.x, q.y))); rough = .20; coat = .75; }
    else if (k == 17 || k == 19){ alb = dyed ? uBinding*.75 : vec3(.092, .096, .11); rough = .62; float e = abs(uv.y), l = uv.x; h += .0011*smoothstep(.90, .80, e) - .0009*smoothstep(.045, .02, abs(e - .74)); float st = smoothstep(.028, .012, abs(e - .74))*step(.45, fract(l*46.)); alb = mix(alb, vec3(.34), st*near*.8); // padded, sewn round the rim
      if (k == 17){ float w = smoothstep(.62, .55, e)*smoothstep(1.05, .95, abs(l)); h += .0010*w*smoothstep(.42, .30, abs(fract(l*6. + e*1.2) - .5)); alb = mix(alb, mix(vec3(.28),accent,dyed ? .84 : .22), w*.92); alb = mix(alb, vec3(.55), word(vec2(.5 + (l + .05)/.92, .5 + uv.y/.62))*w*.85); } else { float w = smoothstep(.10, .14, abs(fract(l*3.3) - .5))*smoothstep(.56, .48, e)*step(abs(l), 1.1); h -= .0022*w; ao *= mix(1., .45, w); } }
    else if (k == 20){ alb = mix(vec3(.17), accent, .60); rough = .34; coat = .28; }
    else if (k == 18){ alb = dyed ? uBinding*.55 : vec3(.052); rough = .40; h += .0007*smoothstep(-.2, .6, sin(uv.x*2300.))*smoothstep(.8, .6, abs(uv.y)); } else { alb = vec3(.085); rough = .42; }
    if (k != 0 && k != 2 && k != 3 || rough == .7) N = bump(N, h);
    // Snow that has stuck to the top: packed between and around the feet, broken off towards the tips. The outline comes from a smoothed picture, so it lies in clods as wide as a hand, a few millimetres thick with round edges, and not as grit; a few crumbs lie next to them.
    { if (k > 2) p += vL.y*vec2(.83, .61); vec2 u = p*vec2(1.75, 1.3) + 3.1; float lod = log2(max(length(dFdx(vP)), length(dFdy(vP)))*900.), g = textureLod(uNoise, u*4.7, max(2.6, lod + 2.2)).r, fine = texture2D(uNoise, u*19.).r, n = (textureLod(uNoise, u, max(3.4, lod)).r - .5)*.95 + (g - .5)*.13 + .5 + (1. - smoothstep(.26, .66, abs(p.y)))*.30 - smoothstep(.085, .15, abs(p.x))*.06 + (k == 0 ? 0. : k == 11 ? .02 : -.20) + (1. - ao)*(k > 9 ? .16 : 0.), th = 1.02 - uCake*.62, up = smoothstep(-.2, .25, Ng.y)*(k == 1 ? 0. : 1.);
      float crumb = smoothstep(.70, .76, g + (fine - .5)*.2)*smoothstep(th - .12, th - .02, n)*near*near, body = smoothstep(th - .008, th + .040, n), m = max(body, crumb*.9)*up, thick = smoothstep(th - .01, th + .17, n);
      vec3 Ns = bump(Ng, (thick*(2. - thick)*.0075 + crumb*(1. - body)*.0022 + (fine - .5)*.0016*near)*up); N = normalize(mix(N, Ns, smoothstep(0., .5, m))); ao *= 1. - .34*smoothstep(th - .09, th, n)*(1. - m)*up; ao *= mix(1., .80 + .20*thick, m);
      alb = mix(alb, mix(vec3(.62, .73, .90), vec3(.86, .90, .945), smoothstep(.0, .5, thick)), m); rough = mix(rough, .95, m); met *= 1. - m; coat *= 1. - m; }
    float sv = sunVis(vP, Ng); vec3 am = ambient(vP, N, sv) * (1. + max(0., uFill - .3)); bool soft = met < .1 && rough > .55; vec3 c = lit(vP, N, V, alb*(1. - met), soft ? 1. : rough, soft ? vec3(0.) : mix(vec3(.045), alb, met), ao, sv, am, 0.);
    if (coat > 0.){ vec3 R = reflect(-V, Ng); float f = (.04 + .96*pow(1. - sat(dot(Ng, V)), 5.))*coat; vec3 e = skyLod(R.y < 0. ? vec3(R.x, .02, R.z) : R, 1.5); if (R.y < 0.) e = mix(e, .86*(uSunCol*uSun.y/PI*sv + am), sat(-R.y*4.)); vec3 H = normalize(V + uSun); c = c*(1. - f) + e*f*ao + uSunCol*sv*D_ggx(sat(dot(Ng, H)), glossWidth(Ng, .012))*.012*coat*sat(dot(Ng, uSun)*8.); } // clear lacquer
    if (k == 25) c += vec3(9., .10, .05);
    gl_FragColor = vec4(applyFog(c, vP), 0.); }` };
