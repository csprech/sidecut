// The people at a venue: spectators, coaches, photographers and riders waiting their turn. One body for everybody, drawn as instances in two
// levels of detail; the graphics card bends the arms and legs, so ten ways of standing cost one draw call. They turn their heads after the
// rider, throw their arms up when something is landed near them, and step back when somebody comes through.
import * as THREE from 'three';
import { use, material } from './shaders.js';
import { rng, clamp } from '../util.js';

// how they stand
export const POSE = { pockets: 0, easy: 1, crossed: 2, clap: 3, cheer: 4, wave: 5, phone: 6, photo: 7, sit: 8, board: 9 };
// shoulder forward, shoulder out, upper arm turned in, elbow: left then right. Then lean, hips L R, knees L R, how far the hips come down
const P = [
  [.02, .20, .55, .85, .02, .20, .55, .85, .02, 0, 0, 0, 0, 0], [.06, .13, .1, .22, .03, .13, .1, .28, .0, .03, -.03, .05, .02, 0], [.42, .02, 1.15, 1.85, .52, .02, 1.15, 1.75, -.02, 0, .04, 0, .06, 0],
  [.62, .04, .50, 1.35, .62, .04, .50, 1.35, .05, 0, 0, .04, .04, .005], [2.62, -.30, .1, .45, 2.48, -.26, .1, .55, -.06, 0, 0, .06, .06, .005], [.05, .16, .3, .6, 2.66, -.16, 0, .40, -.02, 0, 0, 0, 0, 0],
  [.92, .02, .42, 1.62, .92, .02, .42, 1.62, -.02, 0, 0, 0, 0, 0], [.72, .04, .50, 1.95, .80, .04, .46, 1.95, .12, 1.52, .02, 1.55, 1.50, .43], [-.62, .30, 0, .05, -.62, .30, 0, .05, -.18, 1.95, 1.88, 1.25, 1.12, .74], [.04, .16, .3, .7, .35, .42, -.2, .75, .0, .02, -.02, 0, .05, 0]];

// ---------------------------------------------------------------- the body: rings stacked along y, each part tied to one bone
// bones: 0 pelvis, 1 chest, 2 head, 3/4 left arm, 5/6 right arm, 7/8 left leg, 9/10 right leg; 12 camera, 13 phone, 14 board stood up, 15 board on the feet
// parts: 0 coat, 1 trousers, 2 skin, 3 hat, 4 boots and gloves, 5 goggles or hair, 6 gear, 7 board
function body(fine) {
  const pos = [], tag = [], idx = [], S = fine ? 1 : .55;
  const loft = (bone, part, n, rings, cap = 3) => { // rings: [x, y, z, half width, half depth, part?, bone?, how much of that bone's turn it takes?]
    const base = pos.length / 3; n = Math.max(4, Math.round(n * S)); for (const [x, y, z, a, b, q, o, w] of rings) for (let k = 0; k < n; k++) { const t = k / n * 6.2832; pos.push(x + Math.cos(t) * a, y, z + Math.sin(t) * b); tag.push(o ?? bone, q ?? part, w ?? 1); }
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < n; k++) { const a = base + i * n + k, b = base + i * n + (k + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); }
    for (const e of [0, rings.length - 1]) if (cap & (e ? 2 : 1)) { const r = rings[e], c = pos.length / 3; pos.push(r[0], r[1] + (e ? 1 : -1) * Math.min(r[3], r[4]) * .3, r[2]); tag.push(r[6] ?? bone, r[5] ?? part, r[7] ?? 1); for (let k = 0; k < n; k++) { const a = base + e * n + k, b = base + e * n + (k + 1) % n; e ? idx.push(a, c, b) : idx.push(a, b, c); } }
  };
  const box = (bone, part, x, y, z, a, b, c) => { const v = pos.length / 3; for (let i = 0; i < 8; i++) { pos.push(x + (i & 1 ? a : -a), y + (i & 2 ? b : -b), z + (i & 4 ? c : -c)); tag.push(bone, part, 1); } for (const [p, q, r, s] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) idx.push(v + p, v + q, v + r, v + p, v + r, v + s); };
  // jacket: a skirt over the hips, puffed at the hem, full in the chest, sloping shoulders, a hood or collar round the neck
  loft(0, 1, 12, [[0, .80, 0, .150, .115], [0, .92, .005, .170, .125], [0, 1.0, .005, .165, .120]]);
  loft(1, 0, 14, fine ? [[0, .80, .005, .188, .142], [0, .815, .005, .200, .152], [0, .93, .005, .196, .148], [0, 1.08, 0, .196, .146], [0, 1.24, 0, .212, .152], [0, 1.36, .005, .206, .140], [0, 1.43, .012, .160, .112], [0, 1.475, .015, .092, .088], [0, 1.53, .012, .088, .090], [0, 1.545, .012, .070, .074]] : [[0, .80, .005, .195, .148], [0, 1.02, 0, .195, .147], [0, 1.26, 0, .212, .152], [0, 1.41, .01, .175, .120], [0, 1.50, .015, .085, .085]]);
  if (fine) loft(1, 0, 9, [[0, 1.36, .115, .085, .030], [0, 1.42, .130, .110, .050], [0, 1.50, .115, .090, .045], [0, 1.54, .095, .060, .020]]); // hood lying on the back
  for (const s of [-1, 1]) { const a = s < 0 ? 3 : 5, l = s < 0 ? 7 : 9, x = s * .208, h = s * .098;
    loft(a + 1, 0, 9, fine ? [[x, .878, -.006, .044, .046], [x, .890, -.004, .055, .057], [x, .935, -.003, .058, .060], [x, 1.02, 0, .060, .063], [x, 1.085, 0, .062, .066, 0, a + 1, .85], [x, 1.135, 0, .064, .070, 0, a + 1, .5], [x, 1.185, 0, .064, .068, 0, a + 1, .15], [x, 1.27, 0, .069, .073, 0, a, 1], [x, 1.35, 0, .074, .079, 0, a, .95], [x - s * .010, 1.41, .003, .071, .078, 0, a, .70], [x - s * .036, 1.452, .006, .054, .066, 0, a, .40], [x - s * .080, 1.478, .010, .030, .045, 0, a, .12]] : [[x, .885, -.004, .054, .056], [x, 1.135, 0, .062, .068, 0, a + 1, .5], [x, 1.35, 0, .073, .078, 0, a, .95], [x - s * .035, 1.455, 0, .050, .060, 0, a, .4]]);
    loft(a + 1, 4, 8, fine ? [[x, .752, -.022, .022, .030], [x, .785, -.018, .036, .048], [x, .83, -.010, .041, .052], [x, .87, -.005, .036, .040], [x, .895, -.004, .040, .042]] : [[x, .765, -.014, .032, .042], [x, .89, -.006, .042, .046]]);
    loft(l + 1, 1, 10, fine ? [[h, .075, .008, .080, .094], [h, .095, .006, .090, .106], [h, .14, .010, .084, .096], [h, .19, .008, .088, .100], [h, .30, .008, .079, .090], [h, .41, .004, .078, .088, 1, l + 1, .9], [h, .485, 0, .082, .092, 1, l + 1, .5], [h, .56, 0, .084, .093, 1, l + 1, .12], [h, .70, 0, .091, .103, 1, l, 1], [h, .83, 0, .098, .114, 1, l, .92], [h * .92, .92, .004, .088, .110, 1, l, .5]] : [[h, .085, .006, .086, .100], [h, .485, 0, .080, .090, 1, l + 1, .5], [h, .88, 0, .096, .112, 1, l, .8]]);
    if (fine) { loft(l + 1, 4, 9, [[h, 0, -.035, .056, .140], [h, .05, -.035, .060, .144], [h, .085, -.022, .056, .115], [h, .13, .010, .050, .068], [h, .20, .012, .052, .064]]); } else loft(l + 1, 4, 6, [[h, 0, -.035, .058, .140], [h, .09, -.02, .054, .105]]); }
  // head: jaw, face, then the hat from the brow up; a strip of goggles or hair
  loft(2, 2, 12, fine ? [[0, 1.485, .005, .050, .055], [0, 1.525, -.006, .056, .068], [0, 1.555, -.014, .066, .086], [0, 1.60, -.006, .076, .098], [0, 1.650, -.002, .081, .101], [0, 1.69, 0, .080, .098]] : [[0, 1.50, 0, .055, .065], [0, 1.57, -.008, .070, .092], [0, 1.68, 0, .080, .098]]);
  loft(2, 3, 12, fine ? [[0, 1.655, .004, .090, .108], [0, 1.69, .004, .094, .112], [0, 1.735, .006, .088, .104], [0, 1.775, .008, .066, .078], [0, 1.80, .008, .034, .040]] : [[0, 1.66, .004, .092, .110], [0, 1.735, .006, .086, .102], [0, 1.79, .008, .045, .052]]);
  if (fine) { loft(2, 3, 7, [[0, 1.80, .008, .022, .022], [0, 1.822, .008, .034, .034], [0, 1.845, .008, .020, .020]]); loft(2, 2, 5, [[0, 1.585, -.104, .013, .012], [0, 1.615, -.100, .010, .010]]); loft(2, 5, 10, [[0, 1.612, -.062, .062, .052], [0, 1.628, -.064, .070, .058], [0, 1.652, -.062, .070, .056], [0, 1.664, -.058, .064, .050]]); loft(2, 5, 7, [[0, 1.42, .108, .026, .020], [0, 1.52, .112, .040, .030], [0, 1.62, .090, .055, .035], [0, 1.67, .06, .06, .04]]); } else loft(2, 5, 6, [[0, 1.618, -.060, .068, .054], [0, 1.660, -.060, .068, .054]]);
  if (fine) loft(1, 6, 9, [[0, .98, .185, .115, .050], [0, 1.02, .200, .140, .070], [0, 1.22, .205, .140, .075], [0, 1.36, .190, .120, .055], [0, 1.40, .165, .080, .030]]);
  // gear that only the right people carry
  box(12, 6, 0, 1.612, -.185, .070, .048, .035); { const v = pos.length / 3, n = fine ? 9 : 5, R = [[-.21, .036], [-.36, .040], [-.37, .054], [-.47, .056]]; for (const [z, r] of R) for (let k = 0; k < n; k++) { const t = k / n * 6.2832; pos.push(Math.cos(t) * r, 1.608 + Math.sin(t) * r, z); tag.push(12, 6, 1); } for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) { const a = v + i * n + k, b = v + i * n + (k + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); } const c = pos.length / 3; pos.push(0, 1.608, -.455); tag.push(12, 5, 1); for (let k = 0; k < n; k++) idx.push(c, v + (R.length - 1) * n + (k + 1) % n, v + (R.length - 1) * n + k); }
  box(13, 6, 0, 1.585, -.445, .076, .037, .005);
  for (const [b, at] of [[14, (w, l, t) => [.47 + t * .010, .80 + l * .78, -.10 + w * .14]], [15, (w, l, t) => [l * .77, .09 + w * .10 + t * .008, -.78 + w * .10]]]) { const LS = fine ? [-1, -.985, -.94, -.87, -.78, -.4, 0, .4, .78, .87, .94, .985, 1] : [-1, -.93, -.78, .78, .93, 1], n = LS.length - 1, v = pos.length / 3; for (const t of [-1, 1]) for (let i = 0; i <= n; i++) { const l = LS[i], e = Math.abs(l), w = e > .78 ? Math.sqrt(Math.max(.02, 1 - ((e - .78) / .22) ** 2)) : .88 + .12 * e / .78; for (const s of [-1, 1]) { pos.push(...at(s * w, l, t)); tag.push(b, 7, 1); } } for (const t of [0, 1]) for (let i = 0; i < n; i++) { const a = v + t * (n + 1) * 2 + i * 2; t ? idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) : idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tag', new THREE.Float32BufferAttribute(tag, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

const f = v => { const s = String(v); return /[.e]/.test(s) ? s : s + '.'; };
const MOVE = /* glsl */`attribute vec3 tag; attribute vec4 iA, iB, iC; uniform vec3 uFocus; uniform float uCheer;
const vec4 AL[10] = vec4[10](${P.map(p => `vec4(${p.slice(0, 4).map(f)})`)}), AR[10] = vec4[10](${P.map(p => `vec4(${p.slice(4, 8).map(f)})`)}); const vec3 BD[10] = vec3[10](${P.map(p => `vec3(${[p[8], p[9], p[10]].map(f)})`)}), KN[10] = vec3[10](${P.map(p => `vec3(${p.slice(11, 14).map(f)})`)});
void rx(inout vec3 p, inout vec3 n, vec3 o, float a){ float c = cos(a), s = sin(a); p -= o; p.yz = vec2(p.y*c - p.z*s, p.y*s + p.z*c); n.yz = vec2(n.y*c - n.z*s, n.y*s + n.z*c); p += o; }
void ry(inout vec3 p, inout vec3 n, vec3 o, float a){ float c = cos(a), s = sin(a); p -= o; p.xz = vec2(p.x*c + p.z*s, -p.x*s + p.z*c); n.xz = vec2(n.x*c + n.z*s, -n.x*s + n.z*c); p += o; }
void rz(inout vec3 p, inout vec3 n, vec3 o, float a){ float c = cos(a), s = sin(a); p -= o; p.xy = vec2(p.x*c - p.y*s, p.x*s + p.y*c); n.xy = vec2(n.x*c - n.y*s, n.x*s + n.y*c); p += o; }
void person(inout vec3 p, inout vec3 n, float t){ int ps = int(iB.x + .5), b = int(tag.x + .5); float ph = iB.z*6.283, keen = iB.w; vec3 root = iA.xyz;
  if ((b == 12 && ps != 7) || (b == 13 && ps != 6) || (b == 14 && ps != 9) || (b == 15 && ps != 8)){ p = vec3(0., -50., 0.); return; }
  vec2 to = uFocus.xz - root.xz; float d = length(to), near = smoothstep(90., 14., d), joy = clamp(uCheer*near*1.3 - (1. - keen), 0., 1.)*step(ps == 7 || ps == 8 || ps == 6 ? 1.5 : 0., .5); joy = smoothstep(0., .5, joy);
  float ca = cos(iA.w), sa = sin(iA.w); vec2 l = vec2(to.x*ca + to.y*sa, -to.x*sa + to.y*ca)/max(d, .1); float turn = clamp(atan(l.x, -l.y), -1.35, 1.35)*smoothstep(230., 120., d)*step(-.55, -l.y + .55), up = clamp(atan(uFocus.y - root.y - 1.55, max(d, 1.)), -.5, .9)*smoothstep(230., 120., d); turn += .22*sin(t*.23 + ph*3.)*(1. - near);
  int pj = keen > .72 ? 4 : fract(iB.z*7.3) < .45 ? 5 : 3; vec4 aL = mix(AL[ps], AL[pj], joy), aR = mix(AR[ps], AR[pj], joy); vec3 bd = BD[ps], kn = KN[ps]; float beat = sin(t*(ps == 3 && joy < .5 ? 11. : 9.) + ph), hop = pj == 4 ? max(0., sin(t*8. + ph))*.10*joy*step(.86, keen) : 0.;
  float cl = pj == 3 ? joy : 0.; if (ps == 3) cl = max(cl, .0 + (1. - joy)*step(.75, fract(t*.05 + iB.z))); aL.z += .16*beat*cl; aR.z += .16*beat*cl; float wv = joy*(pj == 3 ? 0. : 1.); aL.y += wv*.14*sin(t*7.3 + ph); aR.y += wv*.16*sin(t*6.7 + ph*1.7); aR.w += wv*.22*sin(t*8.1 + ph);
  float br = .012*sin(t*1.6 + ph), shift = ps == 7 || ps == 8 ? 0. : .022*sin(t*.31 + ph*2.); float lean = bd.x + br*.5;
  bool arm = b >= 3 && b <= 6, right = b == 5 || b == 6;
  if (arm){ float s = right ? 1. : -1.; vec4 a = right ? aR : aL; vec3 sh = vec3(.190*s, 1.405, .0), el = vec3(.208*s, 1.135, 0.); if (b == 4 || b == 6) rx(p, n, el, a.w*tag.z); else a *= tag.z; ry(p, n, sh, a.z*s); rx(p, n, sh, a.x); rz(p, n, sh, a.y*s); }
  if (b == 2 || b == 12 || b == 13){ vec3 nk = vec3(0., 1.50, .01); rx(p, n, nk, up*.75 + br); ry(p, n, nk, -turn*.62); }
  if (b >= 1 && b <= 6 || b == 12 || b == 13){ rx(p, n, vec3(0., .95, 0.), -lean); ry(p, n, vec3(0.), -turn*.38); }
  if (b >= 7 && b <= 10){ bool rt = b > 8; float s = rt ? 1. : -1., h = rt ? bd.z : bd.y, k = rt ? kn.y : kn.x; vec3 hp = vec3(.098*s, .92, 0.), kc = vec3(.098*s, .49, 0.); if (b == 8 || b == 10) rx(p, n, kc, -k*tag.z); else h *= tag.z; rx(p, n, hp, h); float out_ = ps == 8 ? .16 : ps == 7 ? .05 : .03 + .07*fract(iB.z*13.7); rz(p, n, hp, s*out_*(b == 8 || b == 10 ? 1. : tag.z)); }
  if (b < 14){ if (ps != 8 && ps != 7){ float k = smoothstep(.0, .92, p.y)*(1. - .55*smoothstep(1.0, 1.55, p.y)); p.x += (fract(iB.z*5.3) - .5)*.11*k; p.z += (fract(iB.z*9.1) - .5)*.04*k; } float wd = .93 + .16*fract(iC.w*21.7); p.xz *= mix(1., wd, smoothstep(.2, .8, p.y)*(1. - smoothstep(1.42, 1.5, p.y))); p.y += hop - kn.z; p.x += shift*smoothstep(.1, .95, p.y); }
  p *= iB.y; float c = cos(iA.w), s = sin(iA.w); p = vec3(p.x*c - p.z*s, p.y, p.x*s + p.z*c); n = vec3(n.x*c - n.z*s, n.y, n.x*s + n.z*c);
  vec2 aw = root.xz - uFocus.xz; float e = length(aw), go = (1. - smoothstep(.9, 3.2, e))*step(abs(uFocus.y - root.y - .8), 3.); if (go > 0. && ps != 8){ vec2 q = aw/max(e, .15); p.xz += q*go*1.5; p.xz += q*go*p.y*.12; } p += root; }`;
const VERT = /* glsl */`${MOVE} uniform float uTime; varying vec3 vP, vN, vL; flat varying vec4 vC, vB; flat varying vec2 vG; void main(){ vec3 p = position, n = normal; vL = position; person(p, n, uTime); vP = p; vN = n; vC = iC; vB = iB; vG = tag.xy; gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`;
const FRAG = /* glsl */`varying vec3 vP, vN, vL; flat varying vec4 vC, vB; flat varying vec2 vG;
const vec3 CO[14] = vec3[14](vec3(.016, .017, .020), vec3(.020, .021, .024), vec3(.028, .036, .062), vec3(.075, .080, .085), vec3(.21, .025, .022), vec3(.035, .075, .155), vec3(.36, .185, .045), vec3(.058, .070, .042), vec3(.50, .49, .46), vec3(.040, .115, .115), vec3(.26, .080, .030), vec3(.085, .032, .058), vec3(.17, .145, .105), vec3(.048, .095, .052));
void main(){ int g = int(vG.y + .5), cu = int(vC.x + .5), tr = int(vC.y + .5), ha = int(vC.z + .5); float sd = vC.w; vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N; float d = distance(uCam, vP), near = smoothstep(22., 4., d), ro = .86, wr = .10, me = 0.; vec3 a;
  float n1 = texture2D(uNoise, vL.xy*vec2(1.7, 1.1) + vL.z + sd*3.1).r - .5, n2 = texture2D(uNoise, vL.xy*vec2(5.3, 3.7) + vL.z*2. + sd).r - .5;
  if (g == 0){ a = CO[cu]; bool quilt = fract(sd*5.7) < .45; if (fract(sd*3.3) < .30 && vG.x < 1.5 && vL.y > 1.22) a = CO[(cu + 3) % 14]; if (vG.x < 1.5 && vL.z < -.05) a *= 1. - .55*smoothstep(.011, .006, abs(vL.x)); if (quilt){ float q = abs(fract(vL.y/.062) - .5)*2.; N = normalize(N + vec3(0., (fract(vL.y/.062) - .5)*1.0*near, 0.)); a *= .72 + .28*smoothstep(1., .72, q); } a *= 1. - .5*smoothstep(.022, .0, abs(vL.y - .815))*step(vG.x, 1.5); ro = quilt ? .55 : .80; N = normalize(N + near*(vec3(n1, n2*.6, n1)*.9)); }
  else if (g == 1){ a = CO[tr]*.9; N = normalize(N + near*vec3(n1, n2, n1)*.9); a *= 1. - .35*smoothstep(.02, .0, abs(vL.y - .30)); }
  else if (g == 2){ a = mix(vec3(.50, .30, .215), vec3(.115, .060, .038), smoothstep(.45, 1., fract(sd*11.3))); a = mix(a, a*vec3(1.25, .72, .66), .45*smoothstep(.05, .0, abs(vL.y - 1.585))); if (fract(sd*8.1) < .34 && vL.y < 1.575) a = CO[(ha + 5) % 14]; ro = .55; wr = .25; }
  else if (g == 3){ a = CO[ha]; if (fract(sd*17.) < .5) a = mix(a, CO[(ha + 8) % 14], step(.5, fract(vL.y/.045))); else a = vL.y < 1.69 ? a*.8 : a; ro = .95; N = normalize(N + vec3(n2, 0., n1)*near); if (fract(sd*6.9) < .55 && vL.y > 1.798) discard; }
  else if (g == 4){ a = fract(sd*2.3) < .25 ? vec3(.16, .15, .14) : vec3(.022); ro = .7; }
  else if (g == 5){ if (vL.z > 0.){ if (fract(sd*4.7) < .55) discard; a = mix(vec3(.035, .022, .014), vec3(.26, .17, .085), fract(sd*9.7)); ro = .6; } else { if (vG.x > 11.5){ a = vec3(.01); ro = .06; } else { if (fract(sd*7.9) < .18) discard; a = mix(vec3(.02), CO[(cu + 6) % 14]*.6, .4); ro = .10; me = .35; } } }
  else if (g == 6){ a = vec3(.018); ro = .45; if (vG.x < 1.5){ if (fract(sd*19.3) > .30) discard; a = CO[(cu + 9) % 14]*.7 + .004; ro = .8; N = normalize(N + near*vec3(n1, n2, n1)*.8); a *= 1. - .6*smoothstep(.012, .004, abs(abs(vL.x) - .07)); } }
  else { a = mix(CO[(cu + 4) % 14], vec3(.55), step(.5, fract(sd*13.))); a = mix(a, CO[(ha + 2) % 14], step(.25, abs(fract(vL.y*1.3 + vL.x*1.3) - .5))); ro = .28; }
  float hollow = smoothstep(.0, .5, vL.y)*.35 + .65; if (vG.x > 6.5 && vG.x < 10.5) hollow *= .72 + .28*smoothstep(.0, .09, abs(vL.x)); if (vG.x > 2.5 && vG.x < 6.5) hollow *= .86;
  float sv = sunVis(vP, N); gl_FragColor = vec4(applyFog(lit(vP, N, V, a*(1. - me), ro, mix(vec3(.035), a*2. + .1, me), hollow, sv, ambient(vP, N, sv), wr), vP), 1.); }`;

export class People {
  constructor(engine, uFocus) {
    this.e = engine; this.share = 1; this.near = 26; this.far = 260; this.list = []; this.uCheer = { value: 0 }; const u = { uFocus, uCheer: this.uCheer }; this.mat = material({ vert: VERT, frag: FRAG, uniforms: u, side: THREE.DoubleSide });
    this.dep = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...use('uTime'), ...u }, vertexShader: `${VERT.slice(0, VERT.indexOf('uniform float uTime;'))} uniform float uTime; void main(){ vec3 p = position, n = normal; person(p, n, uTime); gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`, fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }' });
    this.lods = [[true, 90], [false, 700]].map(([fine, max], i) => { const b = body(fine), g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'tag']) g.setAttribute(k, b.attributes[k]); g.setIndex(b.index); const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(max * 12), 12); buf.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC'].forEach((k, j) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, j * 4))); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); g.instanceCount = 0; const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; engine.scene.add(m); const c = engine.caster(m, this.dep, i ? 2 : 1); return { g, buf, m, c, max }; }); this.last = new THREE.Vector3(1e9, 0, 0);
  }
  // list: { x, y, z, yaw, pose, keen } with yaw 0 facing down the hill (-z), turning to the right
  load(list, seed = 5) {
    const r = rng(seed * 991 + 7), pick = a => a[r() * a.length | 0]; this.list = list.map((q, i) => { const dark = r() < .52, coat = dark ? pick([0, 1, 2, 3]) : pick([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]), small = q.pose === POSE.photo || q.pose === POSE.board ? 1 : r() < .09 ? .72 : 1; return { ...q, o: i, a: [q.x, q.y, q.z, q.yaw, q.pose, (.93 + .11 * r()) * small, r(), q.keen ?? r(), coat, r() < .72 ? pick([0, 1, 2, 3, 12]) : pick([5, 7, 8, 9]), pick([0, 1, 2, 4, 5, 6, 8, 9, 10, 12]), r()] }; });
    this.last.set(1e9, 0, 0); for (const L of this.lods) { L.m.visible = false; L.g.instanceCount = 0; }
  }
  update(cam, dt, joy) {
    this.uCheer.value += (joy - this.uCheer.value) * (1 - Math.exp(-dt * (joy > this.uCheer.value ? 5 : .7))); if (!this.list.length) return; const c = cam.position; if (this.last.distanceTo(c) < 1.5 && this.sh === this.share + this.near) return; this.last.copy(c); this.sh = this.share + this.near; this.far = this.near < 12 ? 190 : 260;
    const near = [], far = [], R = this.near; for (const p of this.list) { if ((p.o * .618) % 1 > this.share) continue; const d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); if (d < R) near.push([d, p]); else if (d < this.far) far.push([d, p]); }
    near.sort((a, b) => a[0] - b[0]); while (near.length > this.lods[0].max) far.push(near.pop()); if (far.length > this.lods[1].max) { far.sort((a, b) => a[0] - b[0]); far.length = this.lods[1].max; }
    [near, far].forEach((l, k) => { const L = this.lods[k], a = L.buf.array; l.forEach(([, p], i) => a.set(p.a, i * 12)); L.g.instanceCount = l.length; L.m.visible = l.length > 0; L.buf.clearUpdateRanges(); L.buf.addUpdateRange(0, l.length * 12); L.buf.needsUpdate = true; });
  }
}
