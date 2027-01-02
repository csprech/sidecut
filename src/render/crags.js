// Real blocks of rock on the walls round the camera. The ground is a height field: a wall on it is smooth, and its corners are a metre wide. So near the camera every steep piece of rock gets a skin of small triangles that follows the wall and
// stands out from it block by block (blocks.js), with ledges, corners and overhangs that catch light and cast shadows. Where there is snow the skin dips under it, and where the wall ends or is far away it lies on the wall, so nothing shows a gap. What the rider hits stays the height field.
// The skin is laid out in squares of 8 m that hang on fixed lines in space, across the wall and up it; the third number, how far in the wall is, is looked up on the graphics card. Nothing is built while you ride.
import * as THREE from 'three';
import { BS, ROCKS, material, use } from './shaders.js'; import { BLOCKS } from '../blocks.js';
import { PW, PH } from '../terrain.js';
const SIZE = 8, STEEP = .85, MAX = 1600, MARGIN = 26;

const SHAPE = /* glsl */`uniform highp sampler2D uPlayH; uniform sampler2D uPlayN, uNoise; uniform vec3 uCam; uniform vec4 uRockP, uRockS; uniform float uReach; attribute vec4 iA; varying vec3 vR, vB, vN, vF; varying vec4 vK; varying float vHit;
${BS}${BLOCKS}
float sat1(float x){ return clamp(x, 0., 1.); }
vec2 cU(vec2 p){ return (p - uAt + vec2(512., 1024.))/vec2(1024., 2048.); }
mat3 bkRot(float mass){ float a = .54*mass, b = -.34*mass, ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b);
  return mat3(ca, sa*cb, sa*sb, -sa, ca*cb, ca*sb, 0., -sb, cb); }
float rise(vec3 qw, vec3 S, vec2 m, float mass, vec3 n1){ vec3 qw2 = qw + vec3(qw.y*.32, -qw.z*.26, qw.x*.22)*mass + (n1 - .5)*S*BK2*.45*mass; return max(bkRise(qw, S), 0.)*m.x + max(bkRise(qw2, S*BK2), 0.)*m.y; }
void main(){ vec2 g = position.xy*${SIZE}.; float e = position.z*${SIZE}., R = abs(iA.w), s = sign(iA.w), ax = step(50., R); R -= ax*100.; if ((ax > .5) == (s > 0.)) g.x = ${SIZE}. - g.x; /* so that every square turns the same side of its triangles outwards */ float u = iA.x + g.x, y = iA.y + g.y, a = -R, ha = -1., t = R, hit = 0.; vec2 o = ax > .5 ? vec2(u, iA.z) : vec2(iA.z, u), k = ax > .5 ? vec2(0., s) : vec2(s, 0.);
  for (int i = 0; i < 10; i++){ float b = mix(-R, R, float(i)/9.), h = textureLod(uPlayH, cU(o + k*b), 0.).r - y; if (h >= 0.){ if (i > 0){ t = mix(a, b, ha/(ha - h)); hit = 1.; } break; } a = b; ha = h; }
  // corners of the skin snap to bed edges only on stratified rock (not massive granite, which would turn into masonry courses)
  vec2 p = o + k*t; vec3 B = vec3(p.x, y, p.y), S = bkSize(); vec4 N1 = textureLod(uNoise, B.xz*.031 + B.y*.017, 0.), N2 = textureLod(uNoise, B.xz*.0071 + B.y*.009 + .41, 0.), N3 = textureLod(uNoise, B.xz*.083 - B.y*.047 + .19, 0.); float w1 = N1.r, w3 = N3.r; vec3 q = bkAt(B, w1, w3); vec3 b2 = S*BK2; float s2 = b2.y, fine = smoothstep(1.4, 2.6, min(s2, min(b2.x, b2.z)*1.15)/e), snap = smoothstep(.25, .65, uRockP.x);
  if (snap > .01){ float up = (floor(q.y/S.y + .5) - q.y/S.y)*S.y - .04; if (abs(up) > e*.55) up = s2 > e*1.8 ? (floor(q.y/s2 + .5) - q.y/s2)*s2 - .04 : 9.; if (abs(up) < e*.55){ up *= snap; y += up; q += vec3(.18, 1., -.12)*up; } }
  for (int i = 0; i < 2; i++){ float h = bs(uPlayH, p - uAt + vec2(512., 1024.), vec2(1024., 2048.)) - y, m = dot(textureLod(uPlayN, cU(p), 0.).rg, k); p -= k*clamp(h/max(m, .6), -1., 1.); }
  B = vec3(p.x, bs(uPlayH, p - uAt + vec2(512., 1024.), vec2(1024., 2048.)), p.y); vec2 c = cU(p), w = vec2(9./1024., 9./2048.); vec4 n0 = textureLod(uPlayN, c, 0.), n1 = textureLod(uPlayN, c, 1.6), n3 = textureLod(uPlayN, c, 3.); float slope = length(n1.rg), d = distance(B, uCam), edge = min(508. - abs(p.x - uAt.x), 1020. - abs(p.y - uAt.y));
  vN = normalize(vec3(-n1.r, 1., -n1.g)); float bw = bkBare(n0.b, n3.b, q, textureLod(uNoise, B.xz*.021 + .3, 0.).r, w3, 0.), rk = smoothstep(.40, .60, bw)*smoothstep(2., 12., edge), hi = smoothstep(.8, 1.7, slope)*smoothstep(uReach, uReach*.6, d);
  // Match rockLit angular domain warp for massive crystalline rock so 3D displaced slabs align with visual fractures
  float mass = sat1(1. - uRockP.x*1.05)*step(0., uRockP.y); mat3 Rq = bkRot(mass);
  vec3 wAng = (abs(N2.rgb - .5) - .25)*2.2 + (N1.gbr - .5)*1.4 + (N3.brg - .5)*.55;
  vec3 qw = Rq*q + wAng*S*vec3(.34, .48, .34)*mass;
  // how the skin leans here, evened out over the squares beside it: snow and light follow this
  vec3 T1 = normalize(vec3(n1.g, 0., -n1.r) + 1e-5), T2 = cross(vN, T1); vec2 j1 = bkA(), j2 = j1*.56 + vec2(-j1.y, j1.x)*.83; mat3 M = mat3(vec3(j1.x, uRockS.z, j2.x), vec3(.18, 1., -.12), vec3(j1.y, uRockS.w, j2.y)); vec3 d1 = Rq*(M*T1*e), d2 = Rq*(M*T2*e); hi *= rk*mix(.15, 1., smoothstep(.5, .85, bw));
  // how high the wall is that this belongs to. Big blocks stand out metres: right on a face, but a step of rock between two fields of snow would turn into a row of teeth
  vec2 up1 = n1.rg/max(slope, .05)*3.; float tall = textureLod(uPlayH, cU(p + up1), 0.).r - textureLod(uPlayH, cU(p - up1), 0.).r - 4.5, big = max(sat1((tall - 9.)/9.), sat1(tall/9. + .6*smoothstep(.5, .95, n3.b))*smoothstep(.15, .6, n3.b)); vec2 m = vec2(big, fine*mix(.55, 1., big));
  // how far a block may stand out, in metres. Where a board can ride (up to 57 degrees) it is the thickness of two fingers, and only on walls nobody stands on do ledges come out. It depends on the place alone: a block that shrank as the rider came near looked as if it sank into the ground
  float room = mix(.05, mix(1.2, 3., big), smoothstep(mix(1.75, 1.55, big), mix(3.2, 2.5, big), slope));
  float a1 = rise(qw + d1, S, m, mass, N1.rgb), b1 = rise(qw - d1, S, m, mass, N1.rgb), a2 = rise(qw + d2, S, m, mass, N1.rgb), b2_ = rise(qw - d2, S, m, mass, N1.rgb), out0 = rise(qw, S, m, mass, N1.rgb)*.4 + (a1 + b1 + a2 + b2_)*.15; float keep = exp(-out0*hi/room); out0 = room*(1. - keep); vF = normalize(vN - (T1*(a1 - b1) + T2*(a2 - b2_))/(2.*e)*hi*keep); // corners are worn: the height is shared with the spots beside it
  vK = vec4(rk, smoothstep(.006, .034, (textureLod(uPlayN, c + vec2(w.x, 0.), 1.).r - textureLod(uPlayN, c - vec2(w.x, 0.), 1.).r + textureLod(uPlayN, c + vec2(0., w.y), 1.).g - textureLod(uPlayN, c - vec2(0., w.y), 1.).g)/18.)*smoothstep(.6, 1., slope), g);
  vB = B - uCam; vR = vB + normalize(vec3(-mix(n1.rg, n3.rg, .5), 1.).xzy)*mix(-.6, .04 + out0, smoothstep(.3, .7, rk)); vec4 e4 = viewMatrix*vec4(vR + uCam, 1.); e4.xyz *= 1. + ax*.06/max(length(e4.xyz), .5); vHit = hit > .5 ? 1. : -1e4; vec4 cl = projectionMatrix*e4; float cw = max(abs(cl.w), 1.); gl_Position = hit > .5 ? cl : vec4(cl.xy, cw*2., cw); }`; // at corners squares of both kinds cover the same wall: one kind lies a hand's width behind, or they would flicker through each other
// where a wall jumps back behind an edge, the skin would be drawn across the gap. Such triangles are far longer than the square they belong to, and are left out. b is measured from the camera, or the steps of the numbers high above the sea show
const GAP = /* glsl */`bool gap(vec3 b, vec2 g){ vec3 x = dFdx(b), y = dFdy(b); vec2 u = dFdx(g), v = dFdy(g); float D = abs(u.x*v.y - u.y*v.x); return length(cross(x, y)) > 2.6*max(D, 1e-9); }`;
const LOOK = /* glsl */`varying vec3 vR, vB, vN, vF; varying vec4 vK; varying float vHit;
#define RK_FINE .9
${ROCKS}${GAP}
void main(){ if (vHit < .5 || gap(vB, vK.zw)) discard; vec3 P = vR + uCam, V = normalize(-vR), G = cross(dFdx(vR), dFdy(vR)), Nb = normalize(vN); float a = length(G); rkF = G/max(a, 1e-12); if (dot(rkF, V) < 0.) rkF = -rkF; rkK = smoothstep(.22, .55, length(cross(dFdx(vB), dFdy(vB)))/max(a, 1e-12)); vec3 F = normalize(vF); float ledge = smoothstep(.25, .65, rkF.y - F.y); rkF = normalize(mix(rkF, F, mix(.42, .82, rkK)*(1. - .65*ledge))); F = normalize(mix(F, rkF, mix(.42, .72, ledge))); float d = distance(uCam, P), sv = sunVis(P, F); rkB = vec4(vB + uCam, 1.);
  vec3 c = rockLit(P, F, V, d, sv, snowAmb(P, Nb, F), (1. - vK.x)*.50, vK.y); gl_FragColor = vec4(applyFog(c, P), 1.); }`;

const grid = n => { const P = [], X = [], w = n + 1; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) P.push(i / n, j / n, 1 / n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; (i + j) & 1 ? X.push(a, b, c, b, d, c) : X.push(a, b, d, a, d, c); } return [new THREE.Float32BufferAttribute(P, 3), new THREE.Uint16BufferAttribute(X, 1)]; };

// the squares that hold steep rock: { a: 4 numbers for the shader (across, up, how far in, how far to look; the sign tells which side is uphill, and 100 is added when it is looked for along z), c: middle and size for culling }
export function cragTiles(T) {
  const H = T.play, R = T.rock, W = T.water ?? -1e9, L = new Map(), X0 = T.ox || 0, Z0 = T.oz || 0; if (!H || !R) return { n: 0, a: new Float32Array(0), c: new Float32Array(0) };
  for (let j = MARGIN; j < PH - MARGIN; j++) for (let i = MARGIN, k = j * PW + i; i < PW - MARGIN; i++, k++) {
    if (R[k] < 60) continue; const gx = (H[k + 1] - H[k - 1]) / 2, gz = (H[k + PW] - H[k - PW]) / 2, s = Math.hypot(gx, gz); if (s < STEEP || H[k] < W + .5) continue;
    const ax = Math.abs(gx) >= Math.abs(gz) ? 0 : 1, up = (ax ? gz : gx) > 0 ? 1 : 0, x = i + .5 - PW / 2, z = j + .5 - PH / 2, u = Math.floor((ax ? x : z) / SIZE), w = ax ? z : x, y0 = Math.floor((H[k] - s * .5 - .3) / SIZE), y1 = Math.floor((H[k] + s * .5 + .3) / SIZE);
    for (let y = y0; y <= y1; y++) { const key = ((y + 512) * 512 + u + 256) * 4 + ax * 2 + up; let q = L.get(key); if (!q) L.set(key, q = []); let e = null; for (const o of q) if (w > o[0] - 5 && w < o[1] + 5) { e = o; break; } if (e) { if (w < e[0]) e[0] = w; if (w > e[1]) e[1] = w; e[2]++; } else q.push([w, w, 1]); }
  }
  const a = [], c = []; for (const [key, q] of L) { const up = key & 1 ? 1 : -1, ax = key >> 1 & 1, m = Math.floor(key / 4), u = (m % 512 - 256) * SIZE, y = (Math.floor(m / 512) - 512) * SIZE; q.sort((p, r) => p[0] - r[0]); for (let i = 1; i < q.length;) if (q[i][0] < q[i - 1][1] + 5) { q[i - 1][1] = Math.max(q[i - 1][1], q[i][1]); q[i - 1][2] += q[i][2]; q.splice(i, 1); } else i++;
    for (const [w0, w1, n] of q) { if (n < 2) continue; const w = (w0 + w1) / 2, r = Math.min(14, (w1 - w0) / 2 + 2.5), h = SIZE / 2; const U = u + (ax ? X0 : Z0), V = w + (ax ? Z0 : X0); a.push(U, y, V, up * (r + ax * 100)); c.push(ax ? U + h : V, y + h, ax ? V : U + h, Math.hypot(h, h, r)); } }
  return { n: a.length / 4, a: new Float32Array(a), c: new Float32Array(c) };
}

export class Crags {
  constructor(engine) {
    this.e = engine; this.reach = 0; this.tiles = { n: 0 }; const reach = this.uReach = { value: 140 }, U = { ...use('uPlayH', 'uPlayN', 'uRockM', 'uRockTint', 'uRockA', 'uRockB', 'uRockP', 'uRockS', 'uRockW'), uReach: reach };
    this.mat = material({ vert: SHAPE, frag: LOOK, side: THREE.FrontSide, uniforms: U }); this.dep = new THREE.ShaderMaterial({ vertexShader: SHAPE, fragmentShader: `varying vec3 vB; varying vec4 vK; varying float vHit; ${GAP} void main(){ if (vHit < .5 || gap(vB, vK.zw)) discard; gl_FragColor = vec4(1.); }`, uniforms: { ...U, ...use('uNoise', 'uCam') }, side: THREE.DoubleSide });
    // squares with cells of 20, 33, 50 and 80 cm, by distance, each once for the picture and once for the shadows, which also need what stands behind you
    const still = new THREE.Matrix4(); this.sets = [40, 24, 16, 10].map(n => { const [pos, ix] = grid(n), mk = () => { const g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', pos); g.setIndex(ix); g.setAttribute('iA', b); g.instanceCount = 0; return { g, b, n: 0 }; }, see = mk(), cast = mk();
      const m = new THREE.Mesh(see.g, this.mat); m.frustumCulled = false; m.renderOrder = -6; m.visible = false; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.userData.still = true; engine.scene.add(m); const sh = { geometry: cast.g, matrixWorld: still, visible: false }; engine.caster(sh, this.dep, 1); return { see, cast, m, sh }; }); this.lists = this.sets.flatMap(s => [[s.see, s.m], [s.cast, s.sh]]);
    engine.early.push(() => this.pick()); this.fr = new THREE.Frustum(); this.vp = new THREE.Matrix4(); this.ball = new THREE.Sphere(); this.known = [];
  }
  setQuality(k) { this.reach = 130 * k; this.close = 11 * k; this.fine = 30 * k; this.mid = 66 * k; this.uReach.value = Math.max(1, this.reach); }
  load(T, tiles) { this.known = []; this.tiles = this.reach && tiles || this.reach ? cragTiles(T) : { n: 0 }; }
  // which squares are near enough and in the picture
  pick() {
    const { n, a, c } = this.tiles, [N, A, B, C] = this.sets, cam = this.e.cam, X = cam.position, far = this.reach, near = this.fine, close = this.close, mid = this.mid; for (const s of this.sets) s.see.n = s.cast.n = 0;
    if (n && far) { this.fr.setFromProjectionMatrix(this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const F = this.fr, S = this.ball; for (let i = 0; i < n; i++) { const o = i * 4, dx = c[o] - X.x, dy = c[o + 1] - X.y, dz = c[o + 2] - X.z, r = c[o + 3], d = dx * dx + dy * dy + dz * dz, m = far + r; if (d > m * m) continue; const s = d < close * close ? N : d < near * near ? A : d < mid * mid ? B : C; S.center.set(c[o], c[o + 1], c[o + 2]); S.radius = r + 2; if (F.intersectsSphere(S) && s.see.n < MAX && !this.e.hidden.behind(this.known[i] ||= { hn: 0, ha: -1 }, c[o] - r, c[o + 1] - r, c[o + 2] - r, c[o] + r, c[o + 1] + r, c[o + 2] + r)) { const q = s.see.n++ * 4, t = s.see.b.array; t[q] = a[o]; t[q + 1] = a[o + 1]; t[q + 2] = a[o + 2]; t[q + 3] = a[o + 3]; } if (d < 4900 && s.cast.n < MAX) { const q = s.cast.n++ * 4, t = s.cast.b.array; t[q] = a[o]; t[q + 1] = a[o + 1]; t[q + 2] = a[o + 2]; t[q + 3] = a[o + 3]; } } }
    for (const l of this.lists) { const q = l[0], o = l[1]; o.visible = q.n > 0; q.g.instanceCount = q.n; if (q.n) { q.b.clearUpdateRanges(); q.b.addUpdateRange(0, q.n * 4); q.b.needsUpdate = true; } }
  }
}
