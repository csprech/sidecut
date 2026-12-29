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
import { resort, poles } from './resort.js';
import { DRESS } from './hood.js'; import { ALPS } from './alps.js'; Object.assign(DRESS, ALPS); import { HIGH } from './high.js'; Object.assign(DRESS, HIGH); import { corbets } from './tetons.js'; DRESS.corbets = corbets;
import { viewOf } from './runs.js';
import { Lift } from './lift.js'; import { Built } from './built.js'; import { Tram } from './tram.js'; import { pillow } from './pillows.js';
export { Forest } from './forest.js';
import { rng, lerp, clamp, fbm, noise, smooth } from '../util.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export { Geo, propMaterial, plainDepth, buildProps, rockGeo };

const SHAPED = { side: THREE.DoubleSide, vert: `attribute vec3 dye; varying vec3 vP, vN, vDye; varying vec2 vUv2; void main(){ vP = position; vN = normal; vUv2 = uv; vDye = dye; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`,
  frag: `varying vec3 vP, vN, vDye; varying vec2 vUv2; uniform float uGhost; uniform sampler2D uPath;
` + SNOWMAP + SNOWLOOK + `
  void main(){ vec3 P = vP, V = normalize(uCam - P), Nm = normalize(vN), N = Nm; float d = distance(P, uCam), mic = smoothstep(80., 8., d); vec3 T = normalize(cross(Nm, vec3(0., 0., 1.)) + 1e-4), B = cross(T, Nm);
  { vec3 p1 = dFdx(P), p2 = dFdy(P); vec2 u1 = dFdx(vUv2), u2 = dFdy(vUv2); vec3 a2 = cross(p2, Nm), a1 = cross(Nm, p1), t = a2*u1.x + a1*u2.x, b = a2*u1.y + a1*u2.y; if (dot(t, t) > 1e-14 && dot(b, b) > 1e-14){ T = normalize(t); B = normalize(b); } }
  gX = dFdx(vUv2); gY = dFdy(vUv2); float n1 = texture2D(uNoise, vUv2*.013 + .2).r, n3 = texture2D(uNoise, vUv2*.13).r, fresh = uWx.x, shaped = vDye.z; vec2 qw = vec2(P.x - textureLod(uPath, vec2((P.z - uAt.y + 1024.)/2048., (P.x - uAt.x + 512.)/1024.), 0.).r, P.z); float worn = wornAt(qw).x;
  if (shaped < .5 && d < 900.){ vec2 wp = RW*P.xz*vec2(.009, .0034) + 2.; float h0 = textureLod(uNoise, wp, 3.2).r; vec2 dr = vec2(textureLod(uNoise, wp + vec2(.016, 0.), 3.2).r - h0, textureLod(uNoise, wp + vec2(0., .016), 3.2).r - h0)/.016*vec2(.009, .0034); Nm = normalize(Nm - vec3(dr*RW, 0.).xzy*.65*smoothstep(900., 200., d)*(.35 + .65*smoothstep(6., 45., d))*smoothstep(.45, .75, Nm.y)); N = Nm; } /* loose snow lies in the same low drifts as the ground beside it, so no edge shows */
  // the last steps before a lip are raked and shaved by hand and stay hard; past the knuckle the landing is chewed up and soft
  float wall = shaped*smoothstep(.93, .72, Nm.y), shave = shaped*smoothstep(4.5, 1.5, abs(vDye.x))*(1. - .6*wall), chewed = shaped*smoothstep(-1., 4., vDye.y)*step(vDye.y, 8.99); Kind k; k.lane = 0.; k.ice = 0.; k.cord = shaped*(1. - worn*.94)*(1. - wall*.8)*(1. - shave*.7)*(1. - chewed)*(1. - fresh*.85); k.tracks = shaped*mix(.22, .85, worn)*(1. - shave*.8)*(1. - .7*fresh); k.skied = sat(shaped*worn*.55 + chewed*.6 + wall*.8)*(1. - shave)*(1. - fresh); k.loose = chewed*.38*smoothstep(.3, .6, n3) + (1. - shaped)*.03; k.wind = 0.; k.crust = 0.; k.sluff = 0.; k.pow = max(1. - shaped, fresh*.8); k.sel = vec2(smoothstep(.44, .56, n1), smoothstep(.56, .44, n1)); k.sel /= max(max(k.sel.x, k.sel.y), .5);
  // Hand-packed street snow has shovel marks and crushed ice. Leave the
  // long grooves to the player's board, with loose crumbs on the banks.
  if (uStreet.x > 0. && shaped > .5) {
    float churn = smoothstep(.32, .70, n3*.62 + n1*.38);
    k.cord = 0.;
    k.tracks = 0.;
    k.skied = (.19 + .32*churn)*(1. - fresh);
    k.loose = (.05 + .22*churn + .32*wall)*(1. - fresh);
    k.pow = max(k.pow, .15 + .28*wall);
    k.crust = .14*(1. - churn);
  }
  Snow sn = snowAt(P.xz, mat2(T.xz, B.xz), vUv2, vUv2, k, vec3(dot(uSun, T), dot(uSun, B), dot(uSun, Nm)), d); sn.hard = max(sn.hard, max(shave*.45, wall*.35)*(1. - fresh));
  vec2 sl = sn.s*smoothstep(260., 120., d); N = normalize(Nm - T*sl.x - B*sl.y); vec3 Gn = normalize(Nm - T*(sl.x + sn.g.x) - B*(sl.y + sn.g.y)), Hh = normalize(V + uSun);
  float sv = sunVis(P, Nm)*turn(Nm)*sn.dim; vec3 amb = snowAmb(P, Nm, N);
  vec3 tint = mix(vec3(1.), vec3(.965, .985, 1.), (1. - Nm.y)*.8*shaped)*mix(vec3(1.), vec3(.955, .975, .99), sn.hard)*mix(.985 + .03*n3, 1., shaped); vec3 c = snowShade(P, N, Gn, Nm, V, d, sv, amb, sn, tint, 0., vUv2, vec3(vec2(dot(Hh, T), dot(Hh, B))/max(dot(Hh, Nm), .05) + sl, 1.));
  if (min(abs(vDye.x), abs(vDye.y)) < .6){ // dye out of a garden sprayer: soft at the edge, thicker where the hand slowed down, drops beside the line
    float a = texture2D(uNoise, vUv2*.9).r - .5, b = texture2D(uNoise, vUv2*4.7 + .3).r, e = texture2D(uNoise, vUv2*vec2(.23, .23)).r - .5; vec2 q = abs(vDye.xy) + (a*.10 + e*.12), dv = smoothstep(vec2(.15), vec2(.02), q)*(.62 + .5*b + e*.7) + smoothstep(vec2(.42), vec2(.10), q)*smoothstep(.60, .74, b)*.75; float dk = sat(max(dv.x, dv.y*.8)); c = mix(c, c*vec3(.05, .27, .86), dk*.92); }
  c = mix(c, vec3(1.2, 3.4, 5.), uGhost*(.35 + .35*step(.5, fract((P.x + P.y + P.z)*1.5)))); gl_FragColor = vec4(applyFog(c, P), 1.); }` };

export function shapedGeometry(list, ter, heaps = []) {
  const P = [], N = [], U = [], D = [], X = [];
  for (const { x, z, r, h, a = 0, l = 0 } of heaps) { // snow piled up at the foot of something: round, or drawn out along a for l metres
    const b = P.length / 3, n = 12, R = [0, .3, .55, .8, 1], ca = Math.cos(a), sa = Math.sin(a); for (const q of R) for (let k = 0; k < n; k++) { const t = k / n * 6.2832, w = q * r * (1 + .22 * noise(x * 3.1 + Math.cos(t) * 1.4, z * 2.7 + Math.sin(t) * 1.4)), c = Math.cos(t) * w, s = Math.sin(t) * (w + l * q * .5), px = x + c * ca + s * sa, pz = z + c * sa - s * ca, f = h * (1 - q * q) ** 1.6 * (1 + .5 * noise(px * 4.3, pz * 4.1)); P.push(px, ter.ground(px, pz) + (q === 1 ? -.03 : f + .004), pz); N.push(0, 1, 0); U.push(px, pz); D.push(9, 9, .35); } const at = X.length; for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) { const p = b + i * n + k, q = b + i * n + (k + 1) % n; X.push(p, q, p + n, q, q + n, p + n); }
    const g = V(0, 0, 0), e1 = V(0, 0, 0), e2 = V(0, 0, 0); for (let i = b; i < P.length / 3; i++) N[i * 3 + 1] = 1e-3; for (let i = at; i < X.length; i += 3) { const [p, q, s] = [X[i], X[i + 1], X[i + 2]]; e1.set(P[q * 3] - P[p * 3], P[q * 3 + 1] - P[p * 3 + 1], P[q * 3 + 2] - P[p * 3 + 2]); e2.set(P[s * 3] - P[p * 3], P[s * 3 + 1] - P[p * 3 + 1], P[s * 3 + 2] - P[p * 3 + 2]); g.crossVectors(e1, e2); if (g.y < 0) g.negate(); for (const v of [p, q, s]) { N[v * 3] += g.x; N[v * 3 + 1] += g.y; N[v * 3 + 2] += g.z; } } for (let i = b; i < P.length / 3; i++) { const m = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); N[i * 3] /= m; N[i * 3 + 1] /= m; N[i * 3 + 2] /= m; }
  }
  for (const o of list) {
    if (o.d.round) { pillow(o, ter, P, N, U, D, X); continue; } const S = o.d.sections(o.p); if (!S.length) continue; const m = S[0].pts.length, base = P.length / 3, lip = o.d.lip?.(o.p), pipe = o.d.pipe; const pos = [];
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

// ---------------------------------------------------------------- static world built from the feature list
export class Props {
  constructor(engine) {
    this.e = engine; this.snowMat = material({ ...SHAPED, uniforms: { ...snowMaps(), uPath: G.uPath, uGhost: { value: 0 } } }); this.ghostMat = material({ ...SHAPED, uniforms: { ...snowMaps(), uPath: G.uPath, uGhost: { value: 1 } } }); this.pm = propMaterial(); this.rm = material({ ...ROCK, uniforms: use('uRock', 'uRockN', 'uRockTint', 'uRockA', 'uRockB', 'uRockP', 'uRockS', 'uRockW') }); this.dep = plainDepth(); this.site = []; this.people = new People(engine, focusU); early.lit.push(this.snowMat, this.pm);
    const mk = m => { const q = new THREE.Mesh(new THREE.BufferGeometry(), m); q.frustumCulled = false; engine.scene.add(q); q.cast = engine.caster(q, this.dep, 3); return q; }; this.snow = mk(this.snowMat); this.hard = mk(this.pm); this.rock = mk(this.rm); this.caps = mk(this.snowMat); this.dug = mk(this.snowMat); this.bounds = new Bounds(engine, this.pm, this.dep); this.lift = new Lift(engine); this.tram = new Tram(engine, this.pm, this.dep); this.built = new Built(engine, this.pm, this.dep, this.lift);
    const still = new THREE.Matrix4(), cast = (geometry, minC) => { const mesh = { geometry, matrixWorld: still, visible: false }, c = engine.caster(mesh, this.dep, 3, minC); return { mesh, c }; }; this.cast = cast; this.strips = [cast(new THREE.BufferGeometry(), 2), cast(new THREE.BufferGeometry(), 2)]; this.runs = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.BufferGeometry(), this.pm); m.frustumCulled = false; m.visible = false; engine.scene.add(m); return m; }); this.ball = new THREE.Sphere();
  }
  set(mesh, g) { mesh.geometry.dispose(); mesh.geometry = g; mesh.cast.m.geometry = g; mesh.visible = !!(g.attributes.position?.count); }
  // the venue: a part for every 96 m square, sorted down the hill (see `strip`)
  dress(T, spec) {
    // Moving a rail or changing its height shouldn't rebuild every city block.
    const cacheable = T.district && !spec.lift && !spec.markers && !T.features.some(o => o.f.t === 'gate');
    if (cacheable && this.district === T.district) return this.districtHeaps;
    this.district = cacheable ? T.district : null;
    for (const q of this.site) { this.e.uncast(q.c); q.c.m.geometry.dispose(); } this.site = []; const S = new Site(T); if (spec.park) dressPark(S, spec); else if (DRESS[spec.dress]) DRESS[spec.dress](S, spec); else if (T.lines?.length) contest(S, spec); else if (T.glade) wild(S, T.glade);
    else { if (T.district) dressPark(S, T.district); else if (spec.lift) resort(S, spec); for (const o of T.features) if (o.f.t === 'gate') { const F = S.at(o.x, o.z, o.f.r || 0); S.arch(F, Math.max(6.4, o.p.w), F.snow(0, 0) + 4.1, SIGN.park, { tall: .8 }); } }
    if (spec.markers) poles(S, spec); if (spec.lift || spec.lifts) this.lift.build(S, T, spec); else this.lift.clear(); if (spec.tram) this.tram.build(S, T, spec); else this.tram.clear();
    const cells = [...S.cells.values()].filter(g => g.count).sort((a, b) => a.row - b.row || a.col - b.col), J = join(cells); J.parts.forEach((q, i) => { const ball = q.g.boundingSphere, { mesh, c } = this.cast(q.g, 0); ball.radius += 3; c.m.frustumCulled = true; this.site.push({ mesh, c, ball, row: cells[i].row, start: q.start, end: q.start + q.count }); }); for (const s of this.strips) { s.mesh.geometry.dispose(); s.mesh.geometry = s.c.m.geometry = J.part(); s.mesh.visible = false; } for (const m of this.runs) { m.geometry.dispose(); m.geometry = J.part(); m.visible = false; } this.people.load(S.people, 5, T); this.districtHeaps = S.heaps; return S.heaps;
  }
  // What is in view is drawn in one to three runs of squares. For shadows the squares near the camera count one by one, all further down the hill as one, all further up as another
  strip(cam) {
    const view = viewOf(cam), z = cam.position.z / 96, lo = [1e9, 1e9], hi = [0, 0], b = this.ball, R = this.runs; let k = -1, from = 0, to = 0; const put = () => { if (k < 0) return; R[k].geometry.setDrawRange(from, to - from); R[k].visible = true; }; for (const m of R) m.visible = false;
    for (const q of this.site) { const d = q.row + .5 - z, near = Math.abs(d) < 1.6; q.mesh.visible = near; b.copy(q.ball); if (view.intersectsSphere(b)) { if (k < 0 || q.start - to > 9000 && k < 2) { put(); k++; from = q.start; } to = q.end; } if (near) continue; b.radius += 25; if (view.intersectsSphere(b)) { const i = d < 0 ? 0 : 1; lo[i] = Math.min(lo[i], q.start); hi[i] = Math.max(hi[i], q.end); } }
    put(); this.strips.forEach((s, i) => { s.mesh.visible = hi[i] > lo[i]; if (s.mesh.visible) s.mesh.geometry.setDrawRange(lo[i], hi[i] - lo[i]); });
  }
  rebuild(T, spec) {
    this.bounds.load(T, spec); const g = new Geo(), heaps = buildProps(g, T.features, T).concat(this.dress(T, spec)); this.set(this.snow, shapedGeometry(T.features.filter(o => !o.f.dug), T, heaps)); this.dugSet(T); { const r = rocks(T.features, T); this.set(this.rock, r.rock); this.set(this.caps, r.snow); }
    this.set(this.hard, g.build());
  }
  dugSet(T) { this.set(this.dug, shapedGeometry(T.features.filter(o => o.f.dug), T)); } // jumps shovelled by hand change often, so they have their own mesh
  update(t, game) {
    if (game) { const R = game.rider, e = this.e, dt = Math.min(.1, Math.max(0, t - (this.t0 ?? t))); this.t0 = t; liveBuild(e, game.focus); if (R && R.mode === 'air' && R.airT > .35) this.hung = R.airT; const joy = !R || game.mode !== 'ride' && game.mode !== 'replay' ? .3 : R.mode === 'bail' ? 0 : R.mode === 'air' && R.airT > .35 || R.mode === 'rail' ? 1 : R.landT < 2.2 && this.hung > .6 ? 1 : .15; if (R?.mode === 'ground' && R.landT > 2.2) this.hung = 0; this.people.share = e.q?.crowd ?? 1; this.people.near = e.q?.crowdNear ?? 26; this.people.update(e.cam, dt, joy); }
    this.bounds.update(this.e.cam.position); this.lift.update(t, this.e.cam, game?.wind); this.tram.update(t, this.e.cam); this.built.update(t, this.e.cam); this.strip(this.e.cam);
    if (this.seen !== this.e.q) { this.seen = this.e.q; this.warm = 3; } if (this.warm > 0) { this.warm--; for (const L of this.people.lods) if (!L.m.visible) { L.m.visible = true; L.g.instanceCount = 1; } for (const s of this.lift.sets) for (const q of s) { q.m.visible = true; q.m.count = q.c.m.count = Math.max(1, q.m.count); } this.people.last.set(1e9, 0, 0); } else if (this.warm === 0) { this.warm = -1; for (const L of this.people.lods) L.m.visible = L.g.instanceCount > 0 && this.people.list.length > 0; if (!this.lift.on && !this.lift.more.length) this.lift.clear(); } // everything that can come into view is drawn once before the ride
  }
}
