// Everything standing on the snow: shaped features, rails, lifts, markers, rocks and the forest.
import * as THREE from 'three';
import { G, use, material, ROCKS, snowUniforms } from './shaders.js';
import { SNOWMAP } from './snow.js';
export { Forest } from './forest.js';
import { rng, lerp, clamp, fbm, noise, smooth } from '../util.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- mesh scribble pad for hard props
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.x = []; }
  get count() { return this.p.length / 3; }
  quad(a, b, c, d, col, rm, n) { const k = this.count; n ||= V(0, 0, 0).crossVectors(b.clone().sub(a), d.clone().sub(a)).normalize(); for (const v of [a, b, c, d]) { this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.c.push(...col); this.m.push(...rm); } this.x.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  box(M, sx, sy, sz, col, rm = [.6, 0]) { const c = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => V(x * sx / 2, y * sy / 2, z * sz / 2).applyMatrix4(M)))); const f = [[4, 6, 7, 5], [0, 1, 3, 2], [2, 3, 7, 6], [0, 4, 5, 1], [1, 5, 7, 3], [0, 2, 6, 4]]; for (const q of f) this.quad(c[q[0]], c[q[1]], c[q[2]], c[q[3]], col, rm); }
  tube(pts, r, col, rm = [.35, 1], seg = 10, cap = true) { // pts: Vector3[]
    const base = this.count; let up = V(0, 1, 0); const rad = i => typeof r === 'function' ? r(i / (pts.length - 1)) : r;
    pts.forEach((p, i) => { const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize(); if (Math.abs(t.y) > .95) up = V(1, 0, 0); const s = V().crossVectors(t, up).normalize(), u = V().crossVectors(s, t); for (let k = 0; k <= seg; k++) { const a = k / seg * 6.28318, n = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a)); this.p.push(p.x + n.x * rad(i), p.y + n.y * rad(i), p.z + n.z * rad(i)); this.n.push(n.x, n.y, n.z); this.c.push(...(typeof col === 'function' ? col(i, k) : col)); this.m.push(...rm); } });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < seg; k++) { const a = base + i * (seg + 1) + k, b = a + seg + 1; this.x.push(a, a + 1, b, a + 1, b + 1, b); }
    if (cap) for (const e of [0, pts.length - 1]) { const k = this.count, n = pts[e].clone().sub(pts[e ? e - 1 : 1]).normalize(); this.p.push(pts[e].x, pts[e].y, pts[e].z); this.n.push(n.x, n.y, n.z); this.c.push(...(typeof col === 'function' ? col(e, 0) : col)); this.m.push(...rm); for (let j = 0; j <= seg; j++) { const s = (base + e * (seg + 1) + j) * 3; this.p.push(this.p[s], this.p[s + 1], this.p[s + 2]); this.n.push(n.x, n.y, n.z); this.c.push(...(typeof col === 'function' ? col(e, 0) : col)); this.m.push(...rm); if (j) e ? this.x.push(k, k + j, k + j + 1) : this.x.push(k, k + j + 1, k + j); } }
  }
  build() { const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('rm', this.m, 2); g.setIndex(this.x); return g; }
}
const PROP_V = `attribute vec3 color; attribute vec2 rm; varying vec3 vP, vN, vC; varying vec2 vR; void main(){ mat4 M = modelMatrix;
 #ifdef USE_INSTANCING
 M = M*instanceMatrix;
 #endif
 vec4 w = M*vec4(position, 1.); vP = w.xyz; vN = mat3(M)*normal; vC = color; vR = rm; gl_Position = projectionMatrix*viewMatrix*w; }`;
export const propMaterial = () => material({ side: THREE.DoubleSide, vert: PROP_V, frag: `varying vec3 vP, vN, vC; varying vec2 vR; void main(){ vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N; float n = texture2D(uNoise, vP.xz*.35 + vP.y*.2).r; float sv = sunVis(vP, N); vec3 alb = vC*(.86 + .28*n); float fr = smoothstep(.72, .95, N.y + (n - .5)*.5)*step(.3, vR.x)*(1. - vR.y)*.0; alb = mix(alb, vec3(.9), fr); vec3 c = lit(vP, N, V, alb*(1. - vR.y), clamp(vR.x + (n - .5)*.16, .08, 1.), mix(vec3(.04), vC, vR.y), 1., sv, ambient(vP, N, sv), 0.); gl_FragColor = vec4(applyFog(c, vP), 1.); }` });
export const plainDepth = side => new THREE.ShaderMaterial({ side: side ?? THREE.DoubleSide, vertexShader: `void main(){ mat4 M = modelMatrix;
 #ifdef USE_INSTANCING
 M = M*instanceMatrix;
 #endif
 gl_Position = projectionMatrix*viewMatrix*M*vec4(position, 1.); }`, fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }' });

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
  float dn = .7 + .3*smoothstep(.3, .6, texture2D(uNoise, vUv2*1.7).r), d1 = smoothstep(.13, .07, abs(vDye.x))*dn, d2 = smoothstep(.16, .08, abs(vDye.y))*dn; c = mix(c, c*vec3(.05, .3, .85), d1*.8); c = mix(c, c*vec3(1., .12, .3), d2*.75);
  c = mix(c, vec3(1.2, 3.4, 5.), uGhost*(.35 + .35*step(.5, fract((P.x + P.y + P.z)*1.5)))); gl_FragColor = vec4(applyFog(c, P), 1.); }` };

export function shapedGeometry(list, ter) {
  const P = [], N = [], U = [], D = [], X = [];
  for (const o of list) {
    const S = o.d.sections(o.p); if (!S.length) continue; const m = S[0].pts.length, base = P.length / 3, lip = o.d.lip?.(o.p), pipe = o.d.pipe; const pos = [];
    for (const s of S) { let arc = 0; s.pts.forEach(([u, off, sv = s.v], i) => { const [x, z] = o.world(u, sv), y = ter.ground(x, z) + off; if (i) arc += Math.hypot(u - s.pts[i - 1][0], off - s.pts[i - 1][1]); pos.push(V(x, y, z)); const cl = q => clamp(q, -9, 9); let a0 = 9, b0 = 9; if (lip) { a0 = off > .02 ? cl(s.v - lip.v + .16) : 9; if (lip.far && lip.far > lip.v + 2) b0 = off > .02 ? cl(s.v - lip.far + 1.5) : 9; } if (pipe) a0 = off > .3 ? cl((Math.abs(u) - o.p.w / 2) * (Math.abs(u) < o.p.w / 2 ? 6 : 1) + .12) : 9; U.push(arc, s.v); D.push(a0, b0, o.d.soft ? 0 : 1); }); }
    const nor = pos.map(() => V(0, 0, 0)), idx = [], fl = []; const at = (i, j) => i * m + j;
    for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < m - 1; j++) for (const [a, b, c] of [[at(i, j), at(i, j + 1), at(i + 1, j)], [at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]]) { const n = pos[b].clone().sub(pos[a]).cross(pos[c].clone().sub(pos[a])); if (n.lengthSq() < 1e-12) continue; if (n.y < 0) n.negate(); fl.push([a, b, c, n]); }
    // smooth within 38 degrees, keep crisp lips
    const inc = pos.map(() => []); for (const f of fl) for (let k = 0; k < 3; k++) inc[f[k]].push(f[3]);
    for (const f of fl) { const fn = f[3].clone().normalize(); for (let k = 0; k < 3; k++) { const v = f[k], a = V(0, 0, 0); for (const q of inc[v]) if (q.clone().normalize().dot(fn) > .79) a.add(q); a.normalize(); X.push(P.length / 3); P.push(pos[v].x, pos[v].y, pos[v].z); N.push(a.x, a.y, a.z); idx.push(v + base); } }
    o._idx = idx; const u2 = U.splice(U.length - pos.length * 2), d2 = D.splice(D.length - pos.length * 3); for (const v of idx) { const k = v - base; U.push(u2[k * 2], u2[k * 2 + 1]); D.push(d2[k * 3], d2[k * 3 + 1], d2[k * 3 + 2]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('dye', new THREE.Float32BufferAttribute(D, 3)); g.setIndex(X); return g;
}

const STEEL = [.62, .64, .67], RED = [.72, .05, .04], INK = [.02, .035, .06];
const HUE = [[.86, .16, .05], [.03, .23, .55], [.93, .62, .04], [.04, .42, .36]];
export function buildProps(g, list, ter) {
  const M = new THREE.Matrix4();
  const place = (o, u, v, y, ry = 0) => { const [x, z] = o.world(u, v); return new THREE.Matrix4().makeTranslation(x, (y ?? 0) + ter.ground(x, z), z).multiply(M.makeRotationY(-(o.f.r || 0) + ry)).clone(); };
  for (const o of list) {
    const p = o.p, hue = HUE[o.id % 4];
    for (const R of o.rails) {
      const pts = R.pts.map(q => V(q[0], q[1], q[2])), dir = i => pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize();
      if (R.kind === 'round') { const c = pts.map(q => q.clone().add(V(0, -R.r, 0))); g.tube(c, R.r, HUE[o.id % 4], [.3, .25], 12); const e = [c[0], c[c.length - 1]]; for (const [k, q] of e.entries()) g.tube([q.clone(), q.clone().addScaledVector(dir(k ? c.length - 1 : 0), k ? .22 : -.22).add(V(0, -.18, 0)), q.clone().addScaledVector(dir(k ? c.length - 1 : 0), k ? .24 : -.24).add(V(0, -1.4, 0))], R.r, hue, [.3, .25], 10); }
      else if (R.kind === 'tube' || R.kind === 'log') { const c = pts.map(q => q.clone().add(V(0, -R.r, 0))); if (c.length === 2) c.splice(1, 0, ...[.2, .4, .6, .8].map(t => c[0].clone().lerp(c[1], t))); if (R.kind === 'log') { const r = rng(o.id); g.tube(c, t => R.r * (1.05 - .12 * t), (i, k) => { const s = .7 + .6 * r(); return [.13 * s, .085 * s, .055 * s]; }, [.95, 0], 14); } else g.tube(c, R.r, hue, [.38, .1], 20); }
      else { // flat box: plastic top, steel coping, dark sides
        for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], t = b.clone().sub(a), L = t.length(); t.normalize(); const s = V(-t.z, 0, t.x).normalize(), w = R.r, u = V(0, 1, 0); const q = (p, side, y) => p.clone().addScaledVector(s, side).addScaledVector(u, y); const top = R.kind === 'wood' ? [.34, .22, .12] : hue, tr = R.kind === 'wood' ? [.8, 0] : [.28, 0]; g.quad(q(a, w - .03, 0), q(a, -w + .03, 0), q(b, -w + .03, 0), q(b, w - .03, 0), top, tr, V(0, 1, 0)); const hgt = R.kind === 'wood' ? .06 : .3; for (const k of [-1, 1]) { g.tube([q(a, k * (w - .015), -.02), q(b, k * (w - .015), -.02)], .022, STEEL, [.3, 1], 8, false); g.quad(q(a, k * (w - .01), -.02), q(b, k * (w - .01), -.02), q(b, k * (w - .03), -hgt), q(a, k * (w - .03), -hgt), INK, [.6, 0]); } g.quad(q(a, w, 0), q(a, w, -hgt), q(a, -w, -hgt), q(a, -w, 0), INK, [.6, 0]); g.quad(q(b, w, 0), q(b, w, -hgt), q(b, -w, -hgt), q(b, -w, 0), INK, [.6, 0]); }
        if (R.kind === 'wood') { const a = pts[0], b = pts[1], t = b.clone().sub(a).normalize(), s = V(-t.z, 0, t.x), rot = Math.atan2(-t.z, t.x); for (const k of [-1, 1]) { const m = a.clone().lerp(b, .5).addScaledVector(s, k * (R.r + .35)).add(V(0, -.32, 0)); g.box(new THREE.Matrix4().makeTranslation(m.x, m.y, m.z).multiply(new THREE.Matrix4().makeRotationY(rot)), a.distanceTo(b), .05, .26, [.34, .22, .12], [.8, 0]); } }
      }
      const n = Math.max(2, Math.round(R.len / 2.6)); if (!(R.kind === 'box' && p.h0 < .35)) for (let i = 0; i < n; i++) { const s = (i + .5) / n * R.len; let k = 0; while (k < R.pts.length - 2 && s > R.S[k + 1]) k++; const t = (s - R.S[k]) / (R.S[k + 1] - R.S[k]), q = pts[k].clone().lerp(pts[k + 1], t), gy = ter.ground(q.x, q.z), off = R.kind === 'round' ? R.r * 2 : R.kind === 'box' ? .28 : R.r * 1.8; if (q.y - off - gy > .05) g.tube([V(q.x, q.y - off, q.z), V(q.x, gy - .3, q.z)], R.kind === 'log' ? .07 : .035, R.kind === 'log' || R.kind === 'wood' ? [.16, .1, .06] : INK, [.5, .3], 8, false); }
    }
    const t = o.f.t;
    if (t === 'wallride') { const run = o.d.geo(p).run, n = 9; const at = (i, v) => { const u = lerp(-.8, run, i / n), [x, z] = o.world(u, v); return V(x, ter.ground(x, z) + o.d.h(p, { run }, u) + .01, z); }; for (let i = 0; i < n; i++) g.quad(at(i, 0), at(i + 1, 0), at(i + 1, p.len), at(i, p.len), i === n - 1 ? [.9, .9, .88] : hue, [.35, 0]); for (const v of [.2, p.len / 2, p.len - .2]) { const a = at(n, v), [x, z] = o.world(run + 1.2, v); g.tube([a, V(x, ter.ground(x, z) - .2, z)], .06, INK, [.6, .2], 8, false); } g.tube([at(n, 0), at(n, p.len)], .05, STEEL, [.3, 1], 10); }
    else if (t === 'roof') { const T = .85, e = (v, k, y) => { const [x, z] = o.world(k, v); return V(x, y + lerp(ter.ground(...o.world(0, 0)), ter.ground(...o.world(0, p.len)), clamp(v / p.len)), z); }, a = -.35, b = p.len + .35, tile = [.10, .12, .13], brick = [.42, .39, .35], ey = p.h0 - .95; for (const k of [-1, 1]) { for (let i = 0; i < 5; i++) { const f = i / 5, f1 = (i + 1.12) / 5, hh = q => p.h0 - .1 - .95 * Math.pow(q, .8), w = q => k * (p.w / 2 + q * 1.35); g.quad(e(a, w(f), hh(f) + .05), e(b, w(f), hh(f) + .05), e(b, w(f1), hh(f1)), e(a, w(f1), hh(f1)), tile, [.6, .1]); } g.quad(e(.15, k * 1.25, ey + .1), e(p.len - .15, k * 1.25, ey + .1), e(p.len - .15, k * 1.25, -.6), e(.15, k * 1.25, -.6), brick, [.85, 0]); } for (const v of [.15, p.len - .15]) { g.quad(e(v, -1.25, -.6), e(v, 1.25, -.6), e(v, 1.25, ey + .1), e(v, -1.25, ey + .1), brick, [.85, 0]); g.quad(e(v, -1.25, ey + .1), e(v, 1.25, ey + .1), e(v, .1, p.h0 - .15), e(v, -.1, p.h0 - .15), HUE[0], [.6, 0]); } }
    else if (t === 'deck') { const bark = i => { const s = .75 + .5 * ((i * 7 + o.id * 3) % 5) / 5; return [.15 * s, .098 * s, .062 * s]; }, n = Math.max(2, Math.ceil(p.h / .3)), P = (u, v, y) => { const [x, z] = o.world(u, v); return V(x, ter.ground(x, z) + y, z); }, H = v => o.d.h(p, v); for (let i = 0; i <= n; i++) { const y = -.25 + (p.h + .1) * i / n; g.tube([P(-p.w / 2 - .35, p.len + .06, y), P(p.w / 2 + .35, p.len + .06, y)], .15, bark(i), [.95, 0], 9); } for (const k of [-1, 1]) for (let i = 0; i < n; i++) { const y = p.h * (i + .7) / n - .12; let v0 = p.len; while (v0 > 0 && H(v0) > y + .1) v0 -= .2; if (p.len - v0 > .6) g.tube([P(k * (p.w / 2 + .2), v0, y), P(k * (p.w / 2 + .2), p.len + .3, y)], .13, bark(i + 3), [.95, 0], 9); } for (const k of [-1, 1]) g.tube([P(k * (p.w / 2 + .1), p.len + .26, -.5), P(k * (p.w / 2 + .1), p.len + .26, p.h + .15)], .11, bark(k + 5), [.95, 0], 9); }
    else if (t === 'wall') { const n = Math.floor(p.len / 2.4); for (let i = 0; i < n; i++) for (const k of [-1, 1]) g.box(place(o, k * .85, 1.2 + i * 2.4, p.h + .3), .42, .85, 1.35, [.8, .84, .88], [.8, 0]); const jt = [.5, .57, .66], fs = (k, v, y) => { const [x, z] = o.world(k * (1.13 + (p.h - y) / 4), v); return V(x, ter.ground(x, z) + y, z); }, bar = (k, a, b, y, t) => g.quad(fs(k, a, y + t), fs(k, b, y + t), fs(k, b, y), fs(k, a, y), jt, [.9, 0]); for (const k of [-1, 1]) for (let y = p.h - .5, r = 0; y > .1; y -= .55, r++) for (let v = .6; v < p.len - 1.9; v += 1.4) { bar(k, v, v + 1.4, y, .035); const q = v + (r % 2) * .7; g.quad(fs(k, q, y + .55), fs(k, q + .035, y + .55), fs(k, q + .035, y), fs(k, q, y), jt, [.9, 0]); } }
    else if (t === 'gate') { for (const k of [-1, 1]) g.box(place(o, k * p.w / 2, 0, 1.6), .22, 3.6, .22, INK, [.5, .2]); g.box(place(o, 0, 0, 3.3), p.w + .3, .7, .12, HUE[0], [.6, 0]); g.box(place(o, 0, 0, 3.3), p.w - 1, .34, .13, [.95, .95, .93], [.6, 0]); }
    else if (t === 'flags') { for (const k of [-1, 1]) { const m = place(o, k * p.w / 2, 0, 0), b = V(0, 0, 0).applyMatrix4(m); g.tube([b.clone().add(V(0, -.3, 0)), b.clone().add(V(0, 1.5, 0))], .018, HUE[(o.id + 1) % 4], [.5, 0], 6); g.quad(...[[0, 1.5], [0, .75], [.5, .8], [.5, 1.42]].map(q => V(q[0] * k, q[1], 0).applyMatrix4(m)), hue, [.8, 0]); } }
    else if (t === 'fence') { const n = Math.round(p.len / 2.5); for (let i = 0; i <= n; i++) { const b = V(0, 0, 0).applyMatrix4(place(o, 0, i * p.len / n, 0)); g.tube([b.clone().add(V(0, -.4, 0)), b.clone().add(V(0, 1.45, 0))], .03, [.9, .5, .04], [.5, 0], 6); if (i < n) { const c = V(0, 0, 0).applyMatrix4(place(o, 0, (i + 1) * p.len / n, 0)); for (let j = 0; j < 9; j++) { const y = .25 + j * .13; g.quad(b.clone().add(V(0, y, 0)), b.clone().add(V(0, y + .035, 0)), c.clone().add(V(0, y + .035, 0)), c.clone().add(V(0, y, 0)), [.95, .28, .04], [.7, 0]); } for (let j = 0; j < 14; j++) { const a = b.clone().lerp(c, j / 14), e = b.clone().lerp(c, (j + .2) / 14); g.quad(a.clone().add(V(0, .25, 0)), a.clone().add(V(0, 1.32, 0)), e.clone().add(V(0, 1.32, 0)), e.clone().add(V(0, .25, 0)), [.95, .28, .04], [.7, 0]); } } } }
    else if (t === 'sign') { const c = [[.05, .45, .12], [.04, .2, .62], [.7, .04, .04], [.015, .015, .02]][p.d]; g.tube([V(0, -.4, 0).applyMatrix4(place(o, 0, 0)), V(0, 2, 0).applyMatrix4(place(o, 0, 0))], .04, [.35, .3, .25], [.8, 0], 8); const n = 28, m = place(o, 0, 0, 2); const cc = V(0, 0, .05).applyMatrix4(m); for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283; const q = (a, r, z) => V(Math.cos(a) * r, Math.sin(a) * r, z).applyMatrix4(m); g.quad(cc, q(a, .36, .05), q(b, .36, .05), cc, c, [.45, 0]); g.quad(q(a, .36, .049), q(a, .42, .049), q(b, .42, .049), q(b, .36, .049), [.93, .93, .93], [.45, 0]); } }
    else if (t === 'cannonball') { const b = V(0, 0, 0).applyMatrix4(place(o, 0, 0)); g.tube([b.clone().add(V(0, -.3, 0)), b.clone().add(V(0, 2.1, 0))], .09, [.8, .8, .8], [.4, .4], 10); const f = V(o.s, .35, -o.c).normalize(); const c = b.clone().add(V(0, 2.4, 0)); g.tube([c.clone().addScaledVector(f, -.55), c.clone().addScaledVector(f, -.4), c.clone().addScaledVector(f, .5), c.clone().addScaledVector(f, .62)], t => .42 + .06 * Math.sin(t * 3), [.93, .62, .04], [.45, 0], 22); o.gun = { p: c.addScaledVector(f, .7), f, on: p.on }; }
  }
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
    this.e = engine; this.snowMat = material({ ...SHAPED, uniforms: { ...snowUniforms(), uGhost: { value: 0 } } }); this.ghostMat = material({ ...SHAPED, uniforms: { ...snowUniforms(), uGhost: { value: 1 } } }); this.pm = propMaterial(); this.rm = material({ ...ROCK, uniforms: use('uRock', 'uRockN', 'uRockTint') }); this.dep = plainDepth(); this.idep = plainDepth();
    const mk = m => { const q = new THREE.Mesh(new THREE.BufferGeometry(), m); q.frustumCulled = false; engine.scene.add(q); q.cast = engine.caster(q, this.dep, 3); return q; }; this.snow = mk(this.snowMat); this.hard = mk(this.pm); this.rock = mk(this.rm); this.dug = mk(this.snowMat); this.lift = null;
  }
  set(mesh, g) { mesh.geometry.dispose(); mesh.geometry = g; mesh.cast.m.geometry = g; mesh.visible = !!(g.attributes.position?.count); }
  rebuild(T, spec) {
    this.set(this.snow, shapedGeometry(T.features.filter(o => !o.f.dug), T)); this.dugSet(T); this.set(this.rock, rockGeo(T.features, T)); const g = new Geo(); buildProps(g, T.features, T);
    if (spec.markers) for (let z = 960; z > -960; z -= 38) for (const k of [-1, 1]) { const x = T.pathX[Math.floor(z + 1024)] + k * ((spec.groom?.width ?? 34) / 2 + 1.2), b = V(x, T.ground(x, z), z); g.tube([b.clone().add(V(0, -.4, 0)), b.clone().add(V(0, 1.9, 0))], .02, k > 0 ? [.95, .4, .03] : [.05, .25, .75], [.5, 0], 6); }
    if (spec.lift) this.buildLift(g, T, spec); else this.clearLift(); this.set(this.hard, g.build());
  }
  dugSet(T) { this.set(this.dug, shapedGeometry(T.features.filter(o => o.f.dug), T)); } // jumps shovelled by hand change often, so they have their own mesh
  clearLift() { if (this.lift) { for (const q of this.lift.kinds) { this.e.scene.remove(q.mesh); this.e.uncast(q.c); q.mesh.geometry.dispose(); } this.lift = null; } }
  buildLift(g, T, spec) {
    this.clearLift(); const off = spec.lift.x, zs = []; for (let z = 940; z >= -960; z -= 95) zs.push(z); const x0 = clamp(T.pathX[1000] + off, -470, 470);
    const tw = zs.map(z => { const y = T.ground(x0, z), H = 11; g.tube([V(x0, y - 1, z), V(x0, y + H, z)], t => .38 - t * .12, [.55, .58, .6], [.45, .5], 14); g.box(new THREE.Matrix4().makeTranslation(x0, y + H, z), 6.4, .34, .34, [.55, .58, .6], [.45, .5]); for (const q of [-.17, .17]) g.tube([V(x0 + q, y + 1.6, z + .42), V(x0 + q, y + H, z + .42)], .018, STEEL, [.5, .6], 5, false); for (let r = 1.8; r < H; r += .42) g.tube([V(x0 - .17, y + r, z + .42), V(x0 + .17, y + r, z + .42)], .014, STEEL, [.5, .6], 4, false); g.box(new THREE.Matrix4().makeTranslation(x0, y + 1.3, z), 1.15, 2.6, 1.15, HUE[0], [.9, 0]); for (const k of [-1, 1]) { const M4 = new THREE.Matrix4(); g.box(M4.makeTranslation(x0 + k * 2.9, y + H + .16, z), .10, .14, 2.7, STEEL, [.45, .6]); for (let w = 0; w < 6; w++) { const wz = z - 1.15 + w * .46; g.tube([V(x0 + k * 2.9 - .06, y + H + .25, wz), V(x0 + k * 2.9 + .06, y + H + .25, wz)], .19, INK, [.6, .1], 12); } g.box(M4.makeTranslation(x0 + k * 3.25, y + H + .28, z), .5, .04, 2.6, STEEL, [.6, .5]); } return V(x0, y + H + .45, z); });
    const at = (s, k) => { const n = tw.length - 1, f = clamp(s, 0, .99999) * n, i = Math.floor(f), t = f - i, a = tw[i], b = tw[i + 1]; return V(x0 + k * 2.9, lerp(a.y, b.y, t) - 2.2 * 4 * t * (1 - t) * .6, lerp(a.z, b.z, t)); };
    for (const k of [-1, 1]) g.tube(Array.from({ length: 161 }, (_, i) => at(i / 160, k)), .028, [.12, .12, .13], [.5, .6], 5, false);
    // three kinds of chair: empty with snow on the seat, two people, three people
    const n = 64, kinds = [[], [-.52, .5], [-.8, -.27, .78]].map((who, i) => { const m = new THREE.InstancedMesh(chairGeo(who, i), this.pm.clone(), n); m.material.uniforms = this.pm.uniforms; m.frustumCulled = false; this.e.scene.add(m); const c = this.e.caster(m, this.idep, 3, 1); this.e.shadowScene.remove(c.m); const im = new THREE.InstancedMesh(m.geometry, this.idep, n); im.instanceMatrix = m.instanceMatrix; im.frustumCulled = false; im.matrixAutoUpdate = false; c.m = im; this.e.shadowScene.add(im); return { mesh: m, c }; }); this.lift = { kinds, at, n };
  }
  update(t) { // chairs circle: full ones go up facing the hill, empty ones come down, all swinging a little in the wind
    const L = this.lift; if (!L) return; const M = this.lm ||= new THREE.Matrix4(), R = this.lr ||= new THREE.Matrix4(), E = this.le ||= new THREE.Euler(), h = L.n / 2, w = Math.hypot(G.uWind.value.x, G.uWind.value.y), N = [0, 0, 0];
    for (let i = 0; i < L.n; i++) { const up = i < h, s = ((i % h) / h + t * .0011) % 1, p = L.at(up ? 1 - s : s, up ? 1 : -1), k = up ? 1 + (i * 7 + (i >> 2)) % 2 : 0, q = up && i % 5 === 3 ? 0 : k; E.set(.02 * Math.sin(t * .9 + i * 1.7) * (1 + w * .2), up ? Math.PI : 0, (.010 * w + .008 * w * Math.sin(t * 1.25 + i * 2.1)) * (up ? -1 : 1)); M.makeTranslation(p.x, p.y, p.z).multiply(R.makeRotationFromEuler(E)); L.kinds[q].mesh.setMatrixAt(N[q]++, M); }
    L.kinds.forEach((q, i) => { q.mesh.count = q.c.m.count = N[i]; q.mesh.instanceMatrix.needsUpdate = true; });
  }
}
