// The people at a venue: spectators, coaches, photographers and riders waiting their turn. They are the rider's own body and clothes (assets/rider/crowd.png, see tools/human/crowd.py) thinned
// out to three levels of detail and drawn as instances. What they do is kept as one picture of bones (crowdPose.js), so a hundred people who all move cost three draw calls. They turn their
// heads after the rider, throw their arms up when something is landed near them, and step back when somebody comes through.
import * as THREE from 'three';
import { use, material } from './shaders.js';
import { rng, clamp } from '../util.js'; import { png16 } from '../world.js'; import { JOINT } from '../skeleton.js';
import { POSE, ROWS, LOOP, SECS, STEPS, BEAT, TEX, crowdRows, chairPose } from './crowdPose.js';
export { POSE };

export const PART = ['jacket', 'pants', 'boots', 'mitts', 'beanie', 'helmet', 'gaiter', 'frame', 'lens', 'strap', 'strapcap', 'head', 'hood', 'hoodup', 'bag', 'hair', 'board', 'phone', 'camera'], PI_ = Object.fromEntries(PART.map((k, i) => [k, i])), bits = l => l.reduce((s, k) => s + 2 ** PI_[k], 0);
let KIT = null; // the unpacked file: header, then one block of numbers for each kind of value
export async function loadCrowd(face) {
  if (KIT) return KIT; const buf = (await png16('./assets/rider/crowd.png')).a.buffer, n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), T = { pos: Int16Array, dc: Int16Array, da: Int16Array, L: Int16Array, n: Int8Array, nc: Int8Array, na: Int8Array, tag: Uint8Array, wi: Uint8Array, ww: Uint8Array };
  return KIT = { face, rows: crowdRows(), lods: h.lods.map(l => ({ v: l.v, idx: new Uint16Array(buf, 4 + n + l.at.idx, l.i), ...Object.fromEntries(Object.entries(T).map(([k, A]) => [k, new A(buf, 4 + n + l.at[k], l.v * 4)])) })) };
}
export const kit = () => KIT;
// Somebody's clothes, from a throw of the dice: which parts are drawn. shape: 1 for long hair
export function wardrobe(r, pose) {
  const hat = r(), helmet = hat < (pose === POSE.sit || pose === POSE.board ? .62 : .30), hood = !helmet && hat > .90, goggles = r() < .80, hair = !hood && r() < .36, l = ['jacket', 'pants', 'boots', 'mitts', 'head']; l.push(helmet ? 'helmet' : hood ? 'hoodup' : 'beanie'); if (goggles) l.push('frame', 'lens', helmet ? 'strap' : 'strapcap'); if (r() < .52 || hood || pose === POSE.sit) l.push('gaiter'); if (hair) l.push('hair'); if (!hood && r() < .55) l.push('hood'); if (r() < .24 && pose !== POSE.sit && !hair) l.push('bag');
  if (pose === POSE.phone) l.push('phone'); if (pose === POSE.photo) l.push('camera'); if (pose === POSE.board || pose === POSE.sit) l.push('board'); return bits(l);
}

const NECK = JOINT.neck, F1 = v => (Number.isInteger(v) ? v + '.' : String(+v.toFixed(5)));
const MOVE = /* glsl */`attribute vec4 dc, da, nc, na, L0, tag, wi, ww, iA, iB, iC, iD; uniform vec3 uFocus; uniform float uCheer; uniform highp sampler2D uRows;
vec4 bone(int b, int c, int r){ return texelFetch(uRows, ivec2(b*3 + c, r), 0); }
mat3x4 pick(ivec4 b, vec4 w, int r){ mat3x4 m; for (int c = 0; c < 3; c++) m[c] = bone(b.x, c, r)*w.x + bone(b.y, c, r)*w.y
#ifdef FOUR
  + bone(b.z, c, r)*w.z + bone(b.w, c, r)*w.w
#endif
  ; return m; }
mat3x4 both(ivec4 b, vec4 w, float r, int a, int n, bool round){ float f = floor(r); int i = int(f), k = i + 1; if (round && k >= n) k = 0; k = min(k, n - 1); mat3x4 A = pick(b, w, a + i), B = pick(b, w, a + k); return A*(1. - (r - f)) + B*(r - f); }
vec2 rot(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(v.x*c + v.y*s, -v.x*s + v.y*c); }
bool person(out vec3 p, out vec3 n, float t){ int part = int(tag.x + .5), ps = int(iB.x + .5); if (((int(iD.z + .5) >> part) & 1) == 0){ p = vec3(0., -9e3, 0.); n = vec3(0., 1., 0.); return false; }
  float ph = iB.z, keen = iB.w; vec3 root = iA.xyz; vec2 to = uFocus.xz - root.xz; float d = length(to), near = smoothstep(90., 14., d), joy = ps > 5 && ps < 9 ? 0. : smoothstep(0., .9, clamp(uCheer*near*1.3 - (1. - keen), 0., 1.)*1.4);
  int j = keen > .72 ? 2 : fract(ph*7.3) < .45 ? 1 : 0; ivec4 b = ivec4(wi + .5); vec4 w = ww;
#ifndef FOUR
  w.xy /= max(w.x + w.y, .01);
#endif
  mat3x4 M = both(b, w, fract(t/${F1(SECS)} + ph)*${F1(LOOP)}, ps*${LOOP}, ${LOOP}, true);
  if (joy > .001){ mat3x4 A = both(b, w, joy*${F1(STEPS - 1)}, ${10 * LOOP} + (ps*3 + j)*${STEPS}, ${STEPS}, false); float k = smoothstep(0., .15, joy); M = M*(1. - k) + A*k; k = smoothstep(.75, 1., joy); if (k > 0.) M = M*(1. - k) + both(b, w, fract(t*(j == 0 ? 2.6 : j == 1 ? 1.15 : 1.5) + ph*5.)*${F1(BEAT)}, ${10 * LOOP + 30 * STEPS} + j*${BEAT}, ${BEAT}, true)*k; }
  int r0 = ps*${LOOP} + int(fract(t/${F1(SECS)} + ph)*${F1(LOOP)}); vec3 q = position/16000.; float sit = ps == 8 ? .95 : ps == 7 ? .70 : 0., up = joy*(j == 0 ? .25 : 1.); if (ps == 6) up = .5; if (part < 2){ q += normal*iD.w*(part == 0 ? 1. + 1.6*smoothstep(1.30, 1.08, q.y)*smoothstep(-.02, .10, q.z) : .55); if (part == 1) q.xz -= normal.xz*.012*smoothstep(.80, .88, q.y); }
  if (part == 1) up = 0.; if (part == 0) sit = 0.; if (part > 1) sit = 0.; if (iB.y < .85 && q.y > 1.5 && part > 3 && part < 16) q = vec3(0., 1.52, 0.) + (q - vec3(0., 1.52, 0.))*vec3(1.22, 1.24, 1.22); // a child's head is large for its body
  vec3 ax = normalize(vec3(M[0].x, M[1].x, M[2].x)), az = normalize(cross(ax, vec3(M[0].y, M[1].y, M[2].y))); mat3 R = mat3(ax, cross(az, ax), az); vec3 m = normalize(normal*(1. - max(sit, up)) + nc.xyz*sit + na.xyz*up*(1. - sit)); p = vec4(q, 1.)*M + R*((dc.xyz*sit + da.xyz*up)*.33); if (part == 1 && ps != 7) p.y -= .035*smoothstep(.42, .10, q.y)*(1. - sit); n = R*m;
  if (part < 16 || part > 16){ float c = cos(iA.w), s = sin(iA.w); vec2 l = vec2(to.x*c + to.y*s, -to.x*s + to.y*c)/max(d, .1); float see = smoothstep(230., 120., d)*step(-.55, -l.y + .55)*(ps == 8 ? .5 : 1.), a = clamp(atan(l.x, -l.y), -1.35, 1.35)*see, v = clamp(atan(uFocus.y - root.y - 1.55, max(d, 1.)), -.5, .9)*see, hd = 0., ch = 0.; // everybody looks at whoever comes down
    for (int i = 0; i < 4; i++){ int k = b[i]; if (k == 5) hd += ww[i]; else if (k == 4) hd += ww[i]*.45; ch += ww[i]*(k == 0 ? 0. : k > 29 ? 1. : k == 1 ? .33 : k == 2 ? .66 : k > 13 && k < 18 || k > 25 && k < 30 ? 0. : 1.); } if (ps == 6 || ps == 7){ hd = 0.; a *= 2.2; }
    vec3 o = vec4(${NECK.map(F1).join(', ')}, 1.)*mat3x4(bone(4, 0, r0), bone(4, 1, r0), bone(4, 2, r0)); if (hd > 0.){ p -= o; p.xz = rot(p.xz, -a*.62*hd); n.xz = rot(n.xz, -a*.62*hd); vec2 f = vec2(sin(a*.62), -cos(a*.62)); float h = dot(p.xz, f), z = v*.7*hd, cz = cos(z), sz = sin(z), h1 = h*cz - p.y*sz; p.y = h*sz + p.y*cz; p.xz += f*(h1 - h); p += o; } p.xz = rot(p.xz, -a*.34*ch); n.xz = rot(n.xz, -a*.34*ch); }
  p *= iB.y; float c = cos(iA.w), s = sin(iA.w); p = vec3(p.x*c - p.z*s, p.y, p.x*s + p.z*c); n = vec3(n.x*c - n.z*s, n.y, n.x*s + n.z*c); p.y += clamp(dot(p.xz, iD.xy), -.35, .35)*(ps == 8 || ps == 7 ? 1. : smoothstep(.85, .15, p.y)); // one foot higher than the other on a slope
  vec2 aw = root.xz - uFocus.xz; float e = length(aw), go = (1. - smoothstep(.9, 3.2, e))*step(abs(uFocus.y - root.y - .8), 3.); if (go > 0. && ps != 8){ vec2 u = aw/max(e, .15); p.xz += u*go*1.5; p.xz += u*go*p.y*.12; } p += root; return true; }`;
const VERT = /* glsl */`${MOVE} uniform float uTime; varying vec3 vP, vN, vL; flat varying vec4 vC, vB; varying vec2 vG; flat varying vec2 vI; void main(){ vec3 p, n; person(p, n, uTime); vL = L0.xyz/16000.; vP = p; vN = n; vC = iC; vB = iB; vI = tag.xy; vG = vec2(tag.z/255., position.y/16000.); gl_Position = projectionMatrix*(viewMatrix*vec4(p, 1.)); }`;
const FRAG = /* glsl */`varying vec3 vP, vN, vL; flat varying vec4 vC, vB; varying vec2 vG; flat varying vec2 vI; uniform sampler2D uFace;
const vec3 CO[14] = vec3[14](vec3(.016, .017, .020), vec3(.026, .027, .031), vec3(.028, .036, .062), vec3(.085, .090, .095), vec3(.23, .025, .022), vec3(.030, .080, .19), vec3(.40, .20, .045), vec3(.062, .075, .042), vec3(.52, .50, .46), vec3(.035, .125, .13), vec3(.30, .085, .028), vec3(.095, .032, .060), vec3(.19, .155, .105), vec3(.045, .105, .055));
vec2 arm(vec3 L){ float a = abs(L.x) - .21, b = 1.428 - L.y; return vec2(a*.703 + b*.711, a*.711 - b*.703); }
void main(){ int g = int(vI.x + .5), mt = int(vI.y + .5), cu = int(vC.x + .5), tr = int(vC.y + .5), ha = int(vC.z + .5); float sd = vC.w; vec3 L = vL, V = normalize(uCam - vP), N = normalize(vN); if (!gl_FrontFacing) N = -N; float d = distance(uCam, vP), near = smoothstep(16., 3., d), clo = smoothstep(6., 1.5, d), far = smoothstep(75., 12., d), ro = .82, wr = .10, me = 0., ao = vG.x; vec3 a;
  vec2 c2 = L.xy + L.z*vec2(.73, .41); float n1 = texture2D(uNoise, c2*1.3 + sd*3.1).r - .5, n2 = texture2D(uNoise, c2.yx*3.1 + sd).r - .5, n3 = texture2D(uNoise, c2*11.).r - .5; vec2 fo = vec2(0.);
  if (g < 2 || g > 11 && g < 14){ float up = g == 1 ? L.y : arm(L).x; fo = texture2D(uNoise, vec2(up*1.15 + L.z*.5, L.x*.35 + L.z*.4 + sd*7.)).gb*2. - 1.; N = normalize(N + (vec3(fo.y, fo.x*.9, -fo.y))*.42*far); wr = .14; } // cloth lies in folds as wide as a hand: they carry the light when seams and quilting are too small to see
  if (g == 0 || g == 12 || g == 13){ a = CO[cu]; float kind = fract(sd*5.7), sl = g == 0 ? smoothstep(-.155, -.105, arm(L).y)*smoothstep(.18, .245, abs(L.x)) : 0., along = mix(L.y, arm(L).x, sl), half_ = fract(sd*3.3); bool puff = kind < .34 && g == 0;
    if (g == 0 && half_ < .22) a = mix(a, CO[(cu + 5) % 14], sl < .5 ? step(1.22, L.y) : step(along, .10)); else if (g == 0 && half_ > .86) a = mix(a, CO[(cu + 3) % 14]*.8, step(.5, sl)); if (g > 0 && fract(sd*8.7) < .4) a *= .62;
    if (puff){ float q = fract(along/.068), k = abs(q - .5)*2.; N = normalize(N + vec3(0., (q - .5)*.6*near*(1. - sl), 0.)); a *= .66 + .34*smoothstep(1., .68, k); ro = .50; }
    if (sl < .5 && g == 0 && L.z > 0.){ float x = abs(L.x); a *= 1. - .6*near*smoothstep(.010, .005, x) ; a *= 1. - .5*near*smoothstep(.004, .0015, abs(x - .020)); float pk = abs((L.y - 1.0) - (x - .11)*2.2); a *= 1. - .75*near*smoothstep(.006, .002, pk)*step(.935, L.y)*step(L.y, 1.07); }
    if (g == 0) a *= 1. - .35*near*smoothstep(.006, .001, abs(L.y - 1.225))*(1. - sl); a *= 1. + .16*n1 + .10*n3*clo; N = normalize(N + near*vec3(n1, n2, n1 - n2)*.28 + clo*vec3(n3, 0., n3)*.10); }
  else if (g == 1){ bool denim = fract(sd*23.1) < .16; a = denim ? vec3(.055, .085, .15) : CO[tr]*.92; a *= 1. + .18*n1 + .12*n3*clo; if (denim) a *= 1. + .5*smoothstep(.25, .0, abs(L.y - .52))*smoothstep(-.02, .06, L.z); a = mix(a, vec3(.60, .64, .70), near*.42*smoothstep(.16, .04, L.y + n2*.45)*step(.35, fract(sd*4.9))); N = normalize(N + near*vec3(n1, n2, n1)*.28); float s = min(abs(abs(L.x) - .165), 1.); a *= 1. - .3*near*smoothstep(.006, .001, s)*step(.3, L.y); }
  else if (g == 2){ a = mix(vec3(.020), vec3(.16, .15, .14), step(.72, fract(sd*2.3))); if (mt == 1) a = vec3(.30, .30, .29)*.6; if (mt > 2) a *= .5; a = mix(a, vec3(.62, .66, .72), .55*smoothstep(.02, .14, n2 + .06 - vG.y*.5)*smoothstep(.0, .5, N.y + .2)); ro = .6; }
  else if (g == 3){ a = fract(sd*6.1) < .25 ? CO[(ha + 8) % 14] : vec3(.024, .024, .026); if (mt > 0) a *= .7; a *= 1. + .3*n1; ro = .7; }
  else if (g == 4){ a = CO[ha]; float an = atan(L.x, L.z); if (fract(sd*17.) < .45) a = mix(a, CO[(ha + 8) % 14], step(.5, fract(L.y/.05))); a *= .80 + .20*mix(1., abs(sin(an*46.)), clo); if (L.y < 1.735) a *= .82; N = normalize(N + clo*vec3(cos(an), 0., -sin(an))*cos(an*46.)*.30); ro = .95; }
  else if (g == 5){ a = fract(sd*9.3) < .6 ? vec3(.022, .023, .026) : CO[ha]; if (mt == 1) a *= .5; ro = mt == 0 ? .34 : .8; }
  else if (g == 6){ a = CO[(ha + 5) % 14]*.9; a *= 1. + .25*n2; ro = .92; }
  else if (g == 7 || g == 9 || g == 10){ a = fract(sd*3.9) < .5 ? vec3(.02) : CO[(cu + 6) % 14]; ro = .5; }
  else if (g == 8){ vec3 t = fract(sd*7.9) < .4 ? vec3(.62, .30, .10) : fract(sd*7.9) < .7 ? vec3(.12, .30, .55) : vec3(.30, .32, .35); a = t*.8; ro = .09; me = .85; }
  else if (g == 11){ a = texture2D(uFace, vec2(L.x, 1. - L.y)).rgb; float tone = fract(sd*11.3); a = pow(a, vec3(1. + .5*smoothstep(.55, .8, tone)))*mix(vec3(1.03, .97, .94), vec3(.33, .30, .29), smoothstep(.62, .92, tone)); a = mix(a, vec3(dot(a, vec3(.3, .6, .1))), .22); ro = .5; wr = .25; }
  else if (g == 14){ a = CO[(cu + 9) % 14]*.6 + .004; a *= 1. - .5*near*smoothstep(.02, .0, abs(fract(L.y*7.) - .5)); ro = .8; }
  else if (g == 15){ float s = texture2D(uNoise, vec2(L.x*9. + sd, L.y*.35)).r; a = mix(vec3(.030, .018, .011), vec3(.36, .23, .11), pow(fract(sd*9.7), 1.5))*(.55 + .9*s)*(1. - .35*step(.0, -dot(N, V))); ro = .5; wr = .2; N = normalize(N + vec3(s - .5, 0., s - .5)*.8); }
  else if (g == 16){ bool top_ = N.y > .3; a = mix(CO[(cu + 4) % 14], vec3(.55), step(.5, fract(sd*13.))); float q = L.z*1.4 + L.x*(fract(sd*5.) - .5)*9.; a = mix(a, CO[(ha + 2) % 14], step(.32, abs(fract(q + sd) - .5))); a = mix(a, vec3(.70), step(.62, abs(L.z))*step(.5, fract(sd*31.))); if (mt == 1){ a = vec3(.022); ro = .5; } else ro = .22; }
  else { a = vec3(.014); ro = .35; if (g == 18 && length(L.xy) < .047 && L.z < -.255){ a = vec3(.004, .004, .012); ro = .04; } }
  if (vG.y < .95 && g == 0) ao *= .8; ao = mix(1., ao, .85); a *= 1. + .38*fo.x*far; if (g == 0 || g == 13 || g == 4) { float dust = uWx.x*smoothstep(.55, .95, N.y + n2*.5); a = mix(a, vec3(.75, .78, .82), dust*.8); } float sv = sunVis(vP, N); gl_FragColor = vec4(applyFog(lit(vP, N, V, a*(1. - me), ro, mix(vec3(.035), a + .05, me), ao, sv, ambient(vP, N, sv), wr), vP), 1.); }`;

export class People {
  constructor(engine, uFocus) {
    this.e = engine; this.share = 1; this.near = 26; this.far = 260; this.list = []; this.uCheer = { value: 0 }; const K = KIT, rows = K.rows, tex = this.tex = new THREE.DataTexture(rows.D, TEX, ROWS.all, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; const u = { uFocus, uCheer: this.uCheer, uRows: { value: tex }, uFace: { value: K.face } };
    const mat = d => material({ vert: VERT, frag: FRAG, uniforms: u, side: THREE.DoubleSide, defines: d }), dep = d => new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: d, uniforms: { ...use('uTime'), ...u }, vertexShader: `${MOVE} uniform float uTime; void main(){ vec3 p, n; person(p, n, uTime); gl_Position = projectionMatrix*(viewMatrix*vec4(p, 1.)); }`, fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }' }); this.mats = [mat({ FOUR: 1 }), mat({})]; this.deps = [dep({ FOUR: 1 }), dep({})];
    this.lods = [16, 110, 700].map((max, i) => { const b = K.lods[i], g = new THREE.InstancedBufferGeometry(), put = (k, a, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, 4, norm)); put('position', b.pos); put('normal', b.n, true); put('nc', b.nc, true); put('na', b.na, true); put('dc', b.dc, true); put('da', b.da, true); put('L0', b.L); put('tag', b.tag); put('wi', b.wi); put('ww', b.ww, true); g.setIndex(new THREE.BufferAttribute(b.idx, 1));
      const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(max * 16), 16); buf.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC', 'iD'].forEach((k, j) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, j * 4))); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); g.instanceCount = 0; const m = new THREE.Mesh(g, this.mats[i ? i - 1 : 0]); if (i === 1) m.material = this.mats[0]; if (i === 2) m.material = this.mats[1]; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; engine.scene.add(m); const c = engine.caster(m, this.deps[i < 2 ? 0 : 1], i ? 2 : 1, i === 2 ? 1 : 0); return { g, buf, m, c, max }; }); this.last = new THREE.Vector3(1e9, 0, 0);
  }
  // list: { x, y, z, yaw, pose, keen } with yaw 0 facing down the hill (-z), turning to the right. T: the land, for standing on a slope
  load(list, seed = 5, T = null) {
    KIT.rows.more(1e9); this.tex.needsUpdate = true; const r = rng(seed * 991 + 7), pick = a => a[r() * a.length | 0]; this.list = list.map((q, i) => { const dark = r() < .50, coat = dark ? pick([0, 1, 2, 3]) : pick([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]), small = q.pose === POSE.photo || q.pose === POSE.board || q.pose === POSE.sit ? 1 : r() < .08 ? .70 : 1, gx = T ? clamp((T.height(q.x + .4, q.z) - T.height(q.x - .4, q.z)) / .8, -.7, .7) : 0, gz = T ? clamp((T.height(q.x, q.z + .4) - T.height(q.x, q.z - .4)) / .8, -.7, .7) : 0; return { ...q, o: i, a: [q.x, q.y, q.z, q.yaw, q.pose, (.92 + .11 * r()) * small, r(), q.keen ?? r(), coat, r() < .72 ? pick([0, 1, 2, 3, 12]) : pick([5, 7, 8, 9]), pick([0, 1, 2, 4, 5, 6, 8, 9, 10, 12]), r(), gx, gz, wardrobe(r, q.pose), r() ** 2 * .040 - .006] }; });
    this.last.set(1e9, 0, 0); for (const L of this.lods) { L.m.visible = false; L.g.instanceCount = 0; }
  }
  update(cam, dt, joy) {
    this.uCheer.value += (joy - this.uCheer.value) * (1 - Math.exp(-dt * (joy > this.uCheer.value ? 5 : .7))); if (!this.list.length) return; const c = cam.position; if (this.last.distanceTo(c) < (this.close ? .5 : 1.5) && this.sh === this.share + this.near) return; this.last.copy(c); this.sh = this.share + this.near; this.far = this.near < 12 ? 190 : 260;
    const S = [[], [], []], R = this.near, R0 = R * .27; for (const p of this.list) { if ((p.o * .618) % 1 > this.share) continue; const d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); if (d < R) S[d < R0 ? 0 : 1].push([d, p]); else if (d < this.far) S[2].push([d, p]); } this.close = S[0].length + S[1].length > 0;
    for (let i = 0; i < 3; i++) { const l = S[i], max = this.lods[i].max; if (l.length > max) { l.sort((a, b) => a[0] - b[0]); const rest = l.splice(max); if (i < 2) S[i + 1].push(...rest); } }
    S.forEach((l, k) => { const L = this.lods[k], a = L.buf.array; l.forEach(([, p], i) => a.set(p.a, i * 16)); L.g.instanceCount = l.length; L.m.visible = l.length > 0; L.buf.clearUpdateRanges(); L.buf.addUpdateRange(0, l.length * 16); L.buf.needsUpdate = true; });
  }
}
// Somebody who sits on a chairlift, as plain triangles in the chair's own piece (g, see build.js). at: where the hips are, id: who it is, lod: 1 near, 2 far
const COATS = [[.21, .030, .024], [.026, .060, .13], [.34, .17, .045], [.045, .075, .050], [.30, .29, .27], [.020, .021, .025], [.030, .10, .105], [.24, .068, .026]], SKIN = [.44, .26, .18];
export function sitter(g, at, id, lod) {
  const b = KIT.lods[lod], r = rng(id * 77 + 5), [M] = chairPose({ ly: (r() - .5) * 1.1, tw: (r() - .5) * .16, kick: r() * 2 - 1, wide: .10 + r() * .12, out: .1 + r() * .3 }), ms = M.map(m => m.elements), coat = COATS[id * 3 % 8], pants = r() < .6 ? [.022, .023, .027] : COATS[(id + 3) % 8].map(c => c * .5 + .01), hat = COATS[(id * 5 + 2) % 8], helmet = r() < .45, hair = r() < .35, dark = [.018, .018, .020];
  const col = { jacket: coat, pants, boots: dark, mitts: dark, beanie: hat, helmet: r() < .5 ? dark : hat, gaiter: hat.map(c => c * .6), frame: dark, lens: [.16, .10, .05], head: SKIN, hood: coat.map(c => c * .8), hair: [.09, .055, .03] }, on = ['jacket', 'pants', 'boots', 'mitts', 'head', helmet ? 'helmet' : 'beanie', 'frame', 'lens', ...(r() < .6 ? ['gaiter'] : []), ...(hair ? ['hair'] : []), ...(r() < .6 ? ['hood'] : [])], rough = { lens: .1, helmet: .35, jacket: .82, pants: .85 };
  const put = new Int32Array(b.v).fill(-1), k0 = g.k; for (let i = 0; i < b.v; i++) { const part = PART[b.tag[i * 4]]; if (!on.includes(part)) continue; put[i] = g.count; const sit = part === 'pants' ? .85 : 0, q = [0, 1, 2].map(c => b.pos[i * 4 + c] / 16000), n = [0, 1, 2].map(c => b.n[i * 4 + c] * (1 - sit) + b.nc[i * 4 + c] * sit), d = [0, 1, 2].map(c => b.dc[i * 4 + c] / 32767 * .33 * sit), B = new Float64Array(16); for (let j = 0; j < 4; j++) { const w = b.ww[i * 4 + j] / 255, m = ms[b.wi[i * 4 + j]]; if (w && m) for (let c = 0; c < 16; c++) B[c] += m[c] * w; }
    const p = [0, 1, 2].map(c => B[c] * (q[0] + d[0]) + B[4 + c] * (q[1] + d[1]) + B[8 + c] * (q[2] + d[2]) + B[12 + c]), N = [0, 1, 2].map(c => B[c] * n[0] + B[4 + c] * n[1] + B[8 + c] * n[2]), l = Math.hypot(...N) || 1, sh = .45 + .55 * b.tag[i * 4 + 2] / 255; g.p.push(p[0] + at.x, p[1] + at.y, p[2] + at.z); g.n.push(N[0] / l, N[1] / l, N[2] / l); g.c.push(...col[part].map(c => c * sh)); g.m.push(rough[part] ?? .8, part === 'lens' ? .6 : 0); g.t.push(k0, 0, 0, 0); }
  for (let i = 0; i < b.idx.length; i += 3) { const [x, y, z] = [put[b.idx[i]], put[b.idx[i + 1]], put[b.idx[i + 2]]]; if (x >= 0 && y >= 0 && z >= 0) g.x.push(x, y, z); }
}
// a board, or half of it as a ski, put into the same piece. m: where it lies (z along it, y up)
export function plank(g, m, lod, col, narrow = 1) {
  const b = KIT.lods[lod], put = new Int32Array(b.v).fill(-1), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m); for (let i = 0; i < b.v; i++) { if (b.tag[i * 4] !== PI_.board || narrow !== 1 && b.tag[i * 4 + 1]) continue; put[i] = g.count; v.set(b.pos[i * 4] / 16000 * narrow, b.pos[i * 4 + 1] / 16000, b.pos[i * 4 + 2] / 16000).applyMatrix4(m); g.p.push(v.x, v.y, v.z); v.set(b.n[i * 4], b.n[i * 4 + 1], b.n[i * 4 + 2]).applyMatrix3(nm).normalize(); g.n.push(v.x, v.y, v.z); g.c.push(...(b.tag[i * 4 + 1] ? [.02, .02, .022] : v.y < -.3 ? col.map(c => c * .5 + .2) : col)); g.m.push(.35, 0); g.t.push(0, 0, 0, 0); }
  for (let i = 0; i < b.idx.length; i += 3) { const [x, y, z] = [put[b.idx[i]], put[b.idx[i + 1]], put[b.idx[i + 2]]]; if (x >= 0 && y >= 0 && z >= 0) g.x.push(x, y, z); }
}
