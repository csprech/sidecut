// Everything standing on the snow: shaped features, rails, lifts, markers, rocks and the forest.
import * as THREE from 'three';
import { G, use, material, ROCKS, snowUniforms } from './shaders.js';
import { SNOWMAP } from './snow.js';
import { Geo, K, SIGN, propMaterial, plainDepth, liveBuild, focusU } from './build.js';
import { buildProps } from './parkBuild.js';
import { People } from './people.js';
import { Site, contest, wild } from './site.js';
import { resort, poles } from './resort.js';
import { Lift } from './lift.js';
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

// ---------------------------------------------------------------- static world built from the feature list
export class Props {
  constructor(engine) {
    this.e = engine; this.snowMat = material({ ...SHAPED, uniforms: { ...snowUniforms(), uGhost: { value: 0 } } }); this.ghostMat = material({ ...SHAPED, uniforms: { ...snowUniforms(), uGhost: { value: 1 } } }); this.pm = propMaterial(); this.rm = material({ ...ROCK, uniforms: use('uRock', 'uRockN', 'uRockTint') }); this.dep = plainDepth(); this.site = []; this.people = new People(engine, focusU);
    const mk = m => { const q = new THREE.Mesh(new THREE.BufferGeometry(), m); q.frustumCulled = false; engine.scene.add(q); q.cast = engine.caster(q, this.dep, 3); return q; }; this.snow = mk(this.snowMat); this.hard = mk(this.pm); this.rock = mk(this.rm); this.dug = mk(this.snowMat); this.lift = new Lift(engine);
  }
  set(mesh, g) { mesh.geometry.dispose(); mesh.geometry = g; mesh.cast.m.geometry = g; mesh.visible = !!(g.attributes.position?.count); }
  // the venue: one mesh for every 96 m square, left out when it is not in view
  dress(T, spec) {
    for (const q of this.site) { this.e.scene.remove(q.m); this.e.uncast(q.c); q.m.geometry.dispose(); } this.site = []; const S = new Site(T); if (T.lines?.length) contest(S, spec); else if (T.glade) wild(S, T.glade);
    else { if (spec.lift) resort(S, spec); for (const o of T.features) if (o.f.t === 'gate') { const F = S.at(o.x, o.z, o.f.r || 0); S.arch(F, Math.max(6.4, o.p.w), F.snow(0, 0) + 4.1, SIGN.park, { tall: .8 }); } }
    if (spec.markers) poles(S, spec); if (spec.lift) this.lift.build(S, T, spec); else this.lift.clear();
    for (const g of S.cells.values()) { if (!g.count) continue; const b = g.build(); b.computeBoundingSphere(); b.boundingSphere.radius += 3; const m = new THREE.Mesh(b, this.pm); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; this.e.scene.add(m); const c = this.e.caster(m, this.dep, 3); c.m.frustumCulled = true; this.site.push({ m, c }); } this.people.load(S.people); return S.heaps;
  }
  rebuild(T, spec) {
    const g = new Geo(), heaps = buildProps(g, T.features, T).concat(this.dress(T, spec)); this.set(this.snow, shapedGeometry(T.features.filter(o => !o.f.dug), T, heaps)); this.dugSet(T); this.set(this.rock, rockGeo(T.features, T));
    this.set(this.hard, g.build());
  }
  dugSet(T) { this.set(this.dug, shapedGeometry(T.features.filter(o => o.f.dug), T)); } // jumps shovelled by hand change often, so they have their own mesh
  update(t, game) {
    if (game) { const R = game.rider, e = this.e, dt = Math.min(.1, Math.max(0, t - (this.t0 ?? t))); this.t0 = t; liveBuild(e, game.focus); if (R && R.mode === 'air' && R.airT > .35) this.hung = R.airT; const joy = !R || game.mode !== 'ride' && game.mode !== 'replay' ? .3 : R.mode === 'bail' ? 0 : R.mode === 'air' && R.airT > .35 || R.mode === 'rail' ? 1 : R.landT < 2.2 && this.hung > .6 ? 1 : .15; if (R?.mode === 'ground' && R.landT > 2.2) this.hung = 0; this.people.share = e.q?.crowd ?? 1; this.people.near = e.q?.crowdNear ?? 26; this.people.update(e.cam, dt, joy); }
    this.lift.update(t, this.e.cam);
  }
}
