// Everything standing on the snow: shaped features, rails, lifts, markers, rocks and the forest.
import * as THREE from 'three';
import { G, use, material, ROCKS, snowUniforms } from './shaders.js';
import { SNOWMAP } from './snow.js';
import { Geo, K, SIGN, propMaterial, plainDepth, liveBuild, focusU } from './build.js';
import { buildProps } from './parkBuild.js';
import { People } from './people.js';
import { Site, contest, wild } from './site.js';
export { Forest } from './forest.js';
import { rng, lerp, clamp, fbm, noise, smooth } from '../util.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export { Geo, propMaterial, plainDepth, buildProps };

const SHAPED = { side: THREE.DoubleSide, vert: `attribute vec3 dye; varying vec3 vP, vN, vDye; varying vec2 vUv2; void main(){ vP = position; vN = normal; vUv2 = uv; vDye = dye; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`,
  frag: `varying vec3 vP, vN, vDye; varying vec2 vUv2; uniform float uGhost;
` + SNOWMAP + `
  void main(){ vec3 P = vP, V = normalize(uCam - P), Nm = normalize(vN), N = Nm; float d = distance(P, uCam), mic = smoothstep(80., 8., d); vec3 T = normalize(cross(Nm, vec3(0., 0., 1.)) + 1e-4), B = cross(T, Nm);
  { vec3 p1 = dFdx(P), p2 = dFdy(P); vec2 u1 = dFdx(vUv2), u2 = dFdy(vUv2); vec3 a2 = cross(p2, Nm), a1 = cross(Nm, p1), t = a2*u1.x + a1*u2.x, b = a2*u1.y + a1*u2.y; if (dot(t, t) > 1e-14 && dot(b, b) > 1e-14){ T = normalize(t); B = normalize(b); } }
  float n1 = texture2D(uNoise, vUv2*.013 + .2).r, wob = texture2D(uNoise, vUv2*vec2(.3, .02)).r, fw = fwidth(vUv2.x), worn = smoothstep(.38, .55, n1); vec2 sel = n1 > .5 ? vec2(1., 0.) : vec2(0., 1.); sel = vec2(smoothstep(.44, .56, n1), smoothstep(.56, .44, n1));
  Snow sn = snowAt(P.xz, mat2(T.xz, B.xz), vUv2, vUv2 + P.y*0., mix(.35, .85, worn)*mix(.5, 1., vDye.z)*(1. - .7*uWx.x), (1. - vDye.z)*.25 + smoothstep(.9, .6, Nm.y)*.06, .25 + .6*(1. - vDye.z), vec3(dot(uSun, T), dot(uSun, B), dot(uSun, Nm)), d, sel);
  vec2 sl = sn.s*1.35*smoothstep(260., 120., d) + vec2(cos(vUv2.x*2.*PI/.062 + wob*2.)*.24*smoothstep(.031, .008, fw)*(.7 + .5*wob), 0.)*vDye.z*(1. - worn*.8)*(1. - sn.pack)*(1. - sat(sn.dep*60.)); N = normalize(Nm - T*sl.x - B*sl.y); float ao = sn.ao, sp = .7*(1. - .5*sn.pack);
  float sv = sunVis(P, Nm)*sn.sh; vec4 gi = giAt(P); vec3 amb = gi.rgb*clamp(shAmb(N)/max(shAmb(vec3(0., 1., 0.)), vec3(1e-4)), vec3(.5), vec3(1.35)) + .86*(uSunCol*max(uSun.y, 0.)/PI*.7 + gi.rgb)*(1. - max(Nm.y, 0.))*.32;
  vec3 tint = mix(vec3(1.), vec3(.93, .97, 1.), (1. - Nm.y)*.8); vec3 c = snowLit(P, N, Nm, V, d, sv, amb, ao, sp, tint);
  if (min(abs(vDye.x), abs(vDye.y)) < .6){ // dye out of a garden sprayer: soft at the edge, thicker where the hand slowed down, drops beside the line
    float a = texture2D(uNoise, vUv2*.9).r - .5, b = texture2D(uNoise, vUv2*4.7 + .3).r, e = texture2D(uNoise, vUv2*vec2(.23, .23)).r - .5; vec2 q = abs(vDye.xy) + (a*.10 + e*.12), k = smoothstep(vec2(.15), vec2(.02), q)*(.62 + .5*b + e*.7) + smoothstep(vec2(.42), vec2(.10), q)*smoothstep(.60, .74, b)*.75; float dk = sat(max(k.x, k.y*.8)); c = mix(c, c*vec3(.05, .27, .86), dk*.92); }
  c = mix(c, vec3(1.2, 3.4, 5.), uGhost*(.35 + .35*step(.5, fract((P.x + P.y + P.z)*1.5)))); gl_FragColor = vec4(applyFog(c, P), 1.); }` };

export function shapedGeometry(list, ter, heaps = []) {
  const P = [], N = [], U = [], D = [], X = [];
  for (const { x, z, r, h, a = 0, l = 0 } of heaps) { // snow piled up at the foot of something: round, or drawn out along a for l metres
    const b = P.length / 3, n = 12, R = [0, .3, .55, .8, 1], ca = Math.cos(a), sa = Math.sin(a); for (const q of R) for (let k = 0; k < n; k++) { const t = k / n * 6.2832, w = q * r * (1 + .22 * noise(x * 3.1 + Math.cos(t) * 1.4, z * 2.7 + Math.sin(t) * 1.4)), c = Math.cos(t) * w, s = Math.sin(t) * (w + l * q * .5), px = x + c * ca + s * sa, pz = z + c * sa - s * ca, f = h * (1 - q * q) ** 1.6 * (1 + .5 * noise(px * 4.3, pz * 4.1)); P.push(px, ter.ground(px, pz) + (q === 1 ? -.03 : f + .004), pz); N.push(0, 1, 0); U.push(px, pz); D.push(9, 9, .35); } const at = X.length; for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) { const p = b + i * n + k, q = b + i * n + (k + 1) % n; X.push(p, q, p + n, q, q + n, p + n); }
    const g = V(0, 0, 0), e1 = V(0, 0, 0), e2 = V(0, 0, 0); for (let i = b; i < P.length / 3; i++) N[i * 3 + 1] = 1e-3; for (let i = at; i < X.length; i += 3) { const [p, q, s] = [X[i], X[i + 1], X[i + 2]]; e1.set(P[q * 3] - P[p * 3], P[q * 3 + 1] - P[p * 3 + 1], P[q * 3 + 2] - P[p * 3 + 2]); e2.set(P[s * 3] - P[p * 3], P[s * 3 + 1] - P[p * 3 + 1], P[s * 3 + 2] - P[p * 3 + 2]); g.crossVectors(e1, e2); if (g.y < 0) g.negate(); for (const v of [p, q, s]) { N[v * 3] += g.x; N[v * 3 + 1] += g.y; N[v * 3 + 2] += g.z; } } for (let i = b; i < P.length / 3; i++) { const m = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); N[i * 3] /= m; N[i * 3 + 1] /= m; N[i * 3 + 2] /= m; }
  }
  for (const o of list) {
    const S = o.d.sections(o.p); if (!S.length) continue; const m = S[0].pts.length, base = P.length / 3, lip = o.d.lip?.(o.p), pipe = o.d.pipe; const pos = [];
    for (const s of S) { let arc = 0; s.pts.forEach(([u, off, sv = s.v], i) => { const [x, z] = o.world(u, sv), y = ter.ground(x, z) + off; if (i) arc += Math.hypot(u - s.pts[i - 1][0], off - s.pts[i - 1][1]); pos.push(V(x, y, z)); const cl = q => clamp(q, -9, 9), ln = q => off > .02 ? cl(q) : q < 0 ? -9 : 9; /* the sides keep to one side of the line, or it would run down them */ let a0 = 9, b0 = 9; if (lip) { a0 = ln(s.v - lip.v + .16); if (lip.far && lip.far > lip.v + 2) b0 = ln(s.v - lip.far + 1.5); } if (pipe) a0 = off > .3 ? cl((Math.abs(u) - o.p.w / 2) * (Math.abs(u) < o.p.w / 2 ? 6 : 1) + .12) : 9; U.push(arc, s.v); D.push(a0, b0, o.d.soft ? 0 : 1); }); }
    const nor = pos.map(() => V(0, 0, 0)), idx = [], fl = []; const at = (i, j) => i * m + j;
    for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < m - 1; j++) for (const [a, b, c] of [[at(i, j), at(i, j + 1), at(i + 1, j)], [at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]]) { const n = pos[b].clone().sub(pos[a]).cross(pos[c].clone().sub(pos[a])); if (n.lengthSq() < 1e-12) continue; if (n.y < 0) n.negate(); fl.push([a, b, c, n]); }
    // smooth within 38 degrees, keep crisp lips
    const inc = pos.map(() => []); for (const f of fl) for (let k = 0; k < 3; k++) inc[f[k]].push(f[3]);
    for (const f of fl) { const fn = f[3].clone().normalize(); for (let k = 0; k < 3; k++) { const v = f[k], a = V(0, 0, 0); for (const q of inc[v]) if (q.clone().normalize().dot(fn) > .79) a.add(q); a.normalize(); X.push(P.length / 3); P.push(pos[v].x, pos[v].y, pos[v].z); N.push(a.x, a.y, a.z); idx.push(v + base); } }
    o._idx = idx; const u2 = U.splice(U.length - pos.length * 2), d2 = D.splice(D.length - pos.length * 3); for (const v of idx) { const k = v - base; U.push(u2[k * 2], u2[k * 2 + 1]); D.push(d2[k * 3], d2[k * 3 + 1], d2[k * 3 + 2]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('dye', new THREE.Float32BufferAttribute(D, 3)); g.setIndex(X); return g;
}

const STEEL = [.62, .64, .67], INK = [.02, .035, .06], HUE0 = [.86, .16, .05];
export function rockGeo(list, ter) { // a boulder split along flat faces, cut from the dome the rider collides with so the top is where it looks
  const P = [], X = [], nA = 84, nR = 40; for (const o of list) {
    if (!o.d.rock) continue; const base = P.length / 3, p = o.p, R = p.s * .787, H = p.s * p.flat * .8, rnd = rng(Math.round(p.seed * 97 + 13)), sd = p.seed * 7.7, F = [];
    for (let i = 0; i < 20; i++) { const a = rnd() * 6.2832, r = i < 3 ? .12 + rnd() * .3 : Math.sqrt(.22 + rnd() * .74), t = Math.sqrt(1 - r * r), c = Math.cos(a), s = Math.sin(a); const n = V(c * r / R, t / H, s * r / R).normalize(), q = V(c * r * R, t * H, s * r * R); F.push([n.x / n.y, n.z / n.y, n.dot(q) / n.y * (i < 3 ? .995 : lerp(.80, .97, rnd()))]); }
    const lump = (u, v) => { let h = H * 1.04 * Math.sqrt(Math.max(0, 1 - (u * u + v * v) / (R * R * 1.04))) + .02; for (const f of F) h = Math.min(h, f[2] - f[0] * u - f[1] * v); return h; };
    for (let j = 0; j <= nR; j++) for (let i = 0; i <= nA; i++) { const r = Math.pow(j / nR, .8), a = i / nA * 6.2832, cr = Math.cos(a), sr = Math.sin(a), k = 1 + .16 * noise(cr * 1.7 + sd, sr * 1.7) + .07 * noise(cr * 5 + sd, sr * 5), u = cr * r * R * k * 1.02, v = sr * r * R * k * 1.02, [x, z] = o.world(u, v), e = smooth(.30, .85, r);
      const cx = u + noise(u * 1.1 + sd, v * 1.1) * .3 * e, cz = v + noise(u * 1.1, v * 1.1 + sd) * .3 * e; let h = lump(cx, cz); const st = H * .24, q = h / st, f = Math.floor(q); h = lerp(h, (f + smooth(.25, .75, q - f)) * st, .75 * e); // breaks into ledges down the sides
      h += (noise(u * 1.9 + sd, v * 1.9) * .09 + noise(u * 4.7 + sd, v * 4.7) * .045) * Math.min(1.4, p.s * .28) * (.25 + e); P.push(x, ter.ground(x, z) + (j === nR ? -.7 : Math.max(-.2, h)), z); }
    for (let j = 0; j < nR; j++) for (let i = 0; i < nA; i++) { const a = base + j * (nA + 1) + i, b = a + nA + 1; X.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(X); g.computeVertexNormals(); return g;
}
const ROCK = { side: THREE.DoubleSide, vert: 'varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }', frag: `varying vec3 vP, vN; ${ROCKS} void main(){ vec3 V = normalize(uCam - vP), N = normalize(vN); if (N.y < -.2) N = -N; float sv = sunVis(vP, N); gl_FragColor = vec4(applyFog(rockLit(vP, N, V, distance(uCam, vP), sv, ambient(vP, N, sv), .06), vP), 1.); }` };

// A four-seat chair, hung from its grip on the cable at the origin and facing -z. `who`: where people sit across it
const COATS = [[.26, .045, .035], [.030, .065, .115], [.30, .20, .055], [.045, .075, .050], [.20, .19, .175]];
function chairGeo(who, id) {
  const g = new Geo(), M = new THREE.Matrix4(), at = (x, y, z, rx = 0) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(M.makeRotationX(rx)), pipe = [.42, .8], pad = [.035, .04, .05], F = [];
  g.box(at(0, .02, 0), .11, .16, .46, INK, [.5, .5]); g.tube([V(0, 0, 0), V(0, -.25, .12), V(0, -.7, .30), V(0, -1.3, .40), V(0, -1.8, .40)], .038, STEEL, pipe, 8, false);
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; F.push(V(.80 + .28 * Math.sin(a), -2.08 + .28 * Math.cos(a), .40)); } const half = [...F, V(1.08, -2.45, .36), V(1.07, -2.72, .26), V(1.04, -2.84, .05), V(1.0, -2.84, -.26)], full = [...half.map(p => V(-p.x, p.y, p.z)).reverse(), ...half]; g.tube(full, .030, STEEL, pipe, 8); g.tube([V(-1.0, -2.84, -.25), V(1.0, -2.84, -.25)], .022, STEEL, pipe, 6, false); g.tube([V(-1.06, -2.80, .22), V(1.06, -2.80, .22)], .022, STEEL, pipe, 6, false);
  for (let i = 0; i < 4; i++) { const x = -.765 + i * .51; g.box(at(x, -2.76, -.02, -.06), .47, .07, .50, pad, [.75, 0]); g.box(at(x, -2.40, .33, .14), .47, .56, .055, pad, [.75, 0]); if (!who.length) { const h = .05 + .05 * ((i * 5 + 2) % 3); g.box(at(x, -2.725 + h / 2, .02, -.06), .44, h, .42, [.86, .89, .93], [.9, 0]); } }
  if (!who.length) { g.tube([V(-1.04, -2.30, .30), V(-1.02, -1.62, .08), V(1.02, -1.62, .08), V(1.04, -2.30, .30)], .02, STEEL, pipe, 6, false); return g.build(); } // the bar is up
  g.tube([V(-1.04, -2.36, .30), V(-1.0, -2.42, -.30), V(1.0, -2.42, -.30), V(1.04, -2.36, .30)], .022, STEEL, pipe, 6, false); for (const x of [-.5, .5]) { g.tube([V(x, -2.42, -.30), V(x, -2.85, -.52), V(x, -3.16, -.50)], .018, STEEL, pipe, 6, false); g.tube([V(x - .24, -3.16, -.50), V(x + .24, -3.16, -.50)], .018, STEEL, pipe, 6, false); }
  who.forEach((x, i) => {
    const k = (i * 2 + id * 3) % 5, coat = COATS[k], pant = COATS[(k + 2) % 5].map(c => c * .35 + .02), cloth = [.9, 0], lean = .03 * ((i % 2) * 2 - 1), hat = i % 2 ? INK : COATS[(k + 1) % 5];
    g.tube([V(x, -2.70, .10), V(x, -2.55, .13), V(x + lean, -2.32, .15), V(x + lean, -2.18, .13), V(x + lean, -2.10, .11)], t => [.155, .165, .175, .13, .07][Math.round(t * 4)], coat, cloth, 10); const H = V(x + lean * 1.4, -1.98, .07); g.tube([-1, -.7, -.25, .25, .7, 1].map(q => H.clone().add(V(0, q * .135, 0))), t => .128 * Math.sqrt(Math.max(.02, 1 - (2 * t - 1) ** 2)) + .004, hat, [.35, 0], 12); g.box(at(H.x, H.y - .01, H.z - .10, .1), .17, .075, .07, INK, [.12, .2]);
    const board = (i + id) % 2; for (const s of [-1, 1]) { const f = x + s * .10; g.tube([V(f, -2.67, .06), V(f, -2.62, -.20), V(f + s * .02, -2.64, -.40)], t => .095 - t * .02, pant, cloth, 8); g.tube([V(f + s * .02, -2.62, -.40), V(f + s * .02, -2.90, -.44), V(f + s * .02, -3.08, -.42)], t => .078 + t * .012, pant, cloth, 8); g.box(at(f + s * .02, -3.14, -.47, .05), .11, .12, .29, INK, [.5, 0]); g.tube([V(x + lean + s * .17, -2.20, .13), V(x + s * .21, -2.42, .0), V(x + s * .13, -2.41, -.27)], t => .062 - t * .012, coat, cloth, 7); if (!board) g.box(at(f + s * .02, -3.215, -.50, .10), .095, .022, 1.72, COATS[(k + 3) % 5], [.35, 0]); }
    if (board) { const m = new THREE.Matrix4().makeTranslation(x - .08, -3.24, -.46).multiply(new THREE.Matrix4().makeRotationY(1.05)).multiply(new THREE.Matrix4().makeRotationX(.22)); g.box(m, .27, .02, 1.5, COATS[(k + 3) % 5], [.35, 0]); }
  }); return g.build();
}

// ---------------------------------------------------------------- static world built from the feature list
export class Props {
  constructor(engine) {
    this.e = engine; this.snowMat = material({ ...SHAPED, uniforms: { ...snowUniforms(), uGhost: { value: 0 } } }); this.ghostMat = material({ ...SHAPED, uniforms: { ...snowUniforms(), uGhost: { value: 1 } } }); this.pm = propMaterial(); this.rm = material({ ...ROCK, uniforms: use('uRock', 'uRockN', 'uRockTint') }); this.dep = plainDepth(); this.idep = plainDepth(); this.site = []; this.people = new People(engine, focusU);
    const mk = m => { const q = new THREE.Mesh(new THREE.BufferGeometry(), m); q.frustumCulled = false; engine.scene.add(q); q.cast = engine.caster(q, this.dep, 3); return q; }; this.snow = mk(this.snowMat); this.hard = mk(this.pm); this.rock = mk(this.rm); this.dug = mk(this.snowMat); this.lift = null;
  }
  set(mesh, g) { mesh.geometry.dispose(); mesh.geometry = g; mesh.cast.m.geometry = g; mesh.visible = !!(g.attributes.position?.count); }
  // the venue: one mesh for every 96 m square, left out when it is not in view
  dress(T, spec) {
    for (const q of this.site) { this.e.scene.remove(q.m); this.e.uncast(q.c); q.m.geometry.dispose(); } this.site = []; const S = new Site(T); if (T.lines?.length) contest(S, spec); else if (T.glade) wild(S, T.glade);
    else for (const o of T.features) if (o.f.t === 'gate') { const F = S.at(o.x, o.z, o.f.r || 0); S.arch(F, Math.max(6.4, o.p.w), F.snow(0, 0) + 4.1, SIGN.park, { tall: .8 }); }
    for (const g of S.cells.values()) { if (!g.count) continue; const b = g.build(); b.computeBoundingSphere(); b.boundingSphere.radius += 3; const m = new THREE.Mesh(b, this.pm); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; this.e.scene.add(m); const c = this.e.caster(m, this.dep, 3); c.m.frustumCulled = true; this.site.push({ m, c }); } this.people.load(S.people); return S.heaps;
  }
  rebuild(T, spec) {
    const g = new Geo(), heaps = buildProps(g, T.features, T).concat(this.dress(T, spec)); this.set(this.snow, shapedGeometry(T.features.filter(o => !o.f.dug), T, heaps)); this.dugSet(T); this.set(this.rock, rockGeo(T.features, T));
    if (spec.markers) for (let z = 960; z > -960; z -= 38) for (const k of [-1, 1]) { const x = T.pathX[Math.floor(z + 1024)] + k * ((spec.groom?.width ?? 34) / 2 + 1.2), b = V(x, T.ground(x, z), z); g.tube([b.clone().add(V(0, -.4, 0)), b.clone().add(V(0, 1.9, 0))], .02, k > 0 ? [.95, .4, .03] : [.05, .25, .75], [.5, 0], 6); }
    if (spec.lift) this.buildLift(g, T, spec); else this.clearLift(); this.set(this.hard, g.build());
  }
  dugSet(T) { this.set(this.dug, shapedGeometry(T.features.filter(o => o.f.dug), T)); } // jumps shovelled by hand change often, so they have their own mesh
  clearLift() { if (this.lift) { for (const q of this.lift.kinds) { this.e.scene.remove(q.mesh); this.e.uncast(q.c); q.mesh.geometry.dispose(); } this.lift = null; } }
  buildLift(g, T, spec) {
    this.clearLift(); const off = spec.lift.x, zs = []; for (let z = 940; z >= -960; z -= 95) zs.push(z); const x0 = clamp(T.pathX[1000] + off, -470, 470);
    const tw = zs.map(z => { const y = T.ground(x0, z), H = 11; g.tube([V(x0, y - 1, z), V(x0, y + H, z)], t => .38 - t * .12, [.55, .58, .6], [.45, .5], 14); g.box(new THREE.Matrix4().makeTranslation(x0, y + H, z), 6.4, .34, .34, [.55, .58, .6], [.45, .5]); for (const q of [-.17, .17]) g.tube([V(x0 + q, y + 1.6, z + .42), V(x0 + q, y + H, z + .42)], .018, STEEL, [.5, .6], 5, false); for (let r = 1.8; r < H; r += .42) g.tube([V(x0 - .17, y + r, z + .42), V(x0 + .17, y + r, z + .42)], .014, STEEL, [.5, .6], 4, false); g.box(new THREE.Matrix4().makeTranslation(x0, y + 1.3, z), 1.15, 2.6, 1.15, HUE0, [.9, 0]); for (const k of [-1, 1]) { const M4 = new THREE.Matrix4(); g.box(M4.makeTranslation(x0 + k * 2.9, y + H + .16, z), .10, .14, 2.7, STEEL, [.45, .6]); for (let w = 0; w < 6; w++) { const wz = z - 1.15 + w * .46; g.tube([V(x0 + k * 2.9 - .06, y + H + .25, wz), V(x0 + k * 2.9 + .06, y + H + .25, wz)], .19, INK, [.6, .1], 12); } g.box(M4.makeTranslation(x0 + k * 3.25, y + H + .28, z), .5, .04, 2.6, STEEL, [.6, .5]); } return V(x0, y + H + .45, z); });
    const at = (s, k) => { const n = tw.length - 1, f = clamp(s, 0, .99999) * n, i = Math.floor(f), t = f - i, a = tw[i], b = tw[i + 1]; return V(x0 + k * 2.9, lerp(a.y, b.y, t) - 2.2 * 4 * t * (1 - t) * .6, lerp(a.z, b.z, t)); };
    for (const k of [-1, 1]) g.tube(Array.from({ length: 161 }, (_, i) => at(i / 160, k)), .028, [.12, .12, .13], [.5, .6], 5, false);
    // three kinds of chair: empty with snow on the seat, two people, three people
    const n = 64, kinds = [[], [-.52, .5], [-.8, -.27, .78]].map((who, i) => { const m = new THREE.InstancedMesh(chairGeo(who, i), this.pm.clone(), n); m.material.uniforms = this.pm.uniforms; m.frustumCulled = false; this.e.scene.add(m); const c = this.e.caster(m, this.idep, 3, 1); this.e.shadowScene.remove(c.m); const im = new THREE.InstancedMesh(m.geometry, this.idep, n); im.instanceMatrix = m.instanceMatrix; im.frustumCulled = false; im.matrixAutoUpdate = false; c.m = im; this.e.shadowScene.add(im); return { mesh: m, c }; }); this.lift = { kinds, at, n };
  }
  update(t, game) {
    if (game) { const R = game.rider, e = this.e, dt = Math.min(.1, Math.max(0, t - (this.t0 ?? t))); this.t0 = t; liveBuild(e, game.focus); if (R && R.mode === 'air' && R.airT > .35) this.hung = R.airT; const joy = !R || game.mode !== 'ride' && game.mode !== 'replay' ? .3 : R.mode === 'bail' ? 0 : R.mode === 'air' && R.airT > .35 || R.mode === 'rail' ? 1 : R.landT < 2.2 && this.hung > .6 ? 1 : .15; if (R?.mode === 'ground' && R.landT > 2.2) this.hung = 0; this.people.update(e.cam, dt, joy); }
    this.chairs(t);
  }
  chairs(t) { // they circle: full ones go up facing the hill, empty ones come down, all swinging a little in the wind
    const L = this.lift; if (!L) return; const M = this.lm ||= new THREE.Matrix4(), R = this.lr ||= new THREE.Matrix4(), E = this.le ||= new THREE.Euler(), h = L.n / 2, w = Math.hypot(G.uWind.value.x, G.uWind.value.y), N = [0, 0, 0];
    for (let i = 0; i < L.n; i++) { const up = i < h, s = ((i % h) / h + t * .0011) % 1, p = L.at(up ? 1 - s : s, up ? 1 : -1), k = up ? 1 + (i * 7 + (i >> 2)) % 2 : 0, q = up && i % 5 === 3 ? 0 : k; E.set(.02 * Math.sin(t * .9 + i * 1.7) * (1 + w * .2), up ? Math.PI : 0, (.010 * w + .008 * w * Math.sin(t * 1.25 + i * 2.1)) * (up ? -1 : 1)); M.makeTranslation(p.x, p.y, p.z).multiply(R.makeRotationFromEuler(E)); L.kinds[q].mesh.setMatrixAt(N[q]++, M); }
    L.kinds.forEach((q, i) => { q.mesh.count = q.c.m.count = N[i]; q.mesh.instanceMatrix.needsUpdate = true; });
  }
}
