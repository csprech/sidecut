// Snow particles: spray thrown by the edges, powder clouds, landing blasts, snow guns, wind drift and falling snow.
// Simulated on the CPU (gravity, drag toward the wind, settling on the terrain), drawn as soft sun-lit billboards.
import * as THREE from 'three';
import { G, material, use } from './shaders.js';
import { clamp, lerp, smooth } from '../util.js';
const MAX = 7000, Rn = Math.random, V = () => new THREE.Vector3();
const BLEND = { side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const SOFT = `uniform highp sampler2D uDepth; uniform vec2 uNF, uRes; float sceneZ(){ float z = textureLod(uDepth, gl_FragCoord.xy/uRes, 0.).r; return uNF.x*uNF.y/(uNF.y - z*(uNF.y - uNF.x)); }\n`;

export class Fx {
  constructor(engine) {
    this.e = engine; this.k = 1; this.n = 0; this.P = new Float32Array(MAX * 3); this.V = new Float32Array(MAX * 3); this.D = new Float32Array(MAX * 6); // age, life, size, alpha, kind, seed
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.a = at('iA'); this.b = at('iB'); this.c = at('iC');
    const du = this.du = { uDepth: engine.uDepth, uNF: engine.uNF, uRes: { value: new THREE.Vector2() }, uSee: { value: V() } };
    this.mat = material({ ...BLEND, uniforms: du, vert: `uniform vec3 uSee; attribute vec4 iA, iB, iC; varying vec2 q; varying vec3 vP; varying vec4 vB; varying float vZ;
      void main(){ q = position.xy; vB = iB; vec4 c = viewMatrix*vec4(iA.xyz, 1.); float s = iA.w; if (iB.w < .5){ vec3 e = uSee - cameraPosition, pc = iA.xyz - cameraPosition; float le = max(length(e), .01), k = dot(pc, e)/le; vB.x *= 1. - .72*smoothstep(1.5, .5, length(pc - e*(k/le)))*smoothstep(le + .1, le - .5, k); } vec2 o = q*s; if (iB.w > .5){ vec3 vv = mat3(viewMatrix)*iC.xyz*iC.w; vec2 d = vv.xy; float l = length(d); vec2 t = l > 1e-4 ? d/l : vec2(0., 1.); o = t*q.y*(s + min(l, .5)) + vec2(-t.y, t.x)*q.x*s; } else { float a = iB.y*6.28 + iB.z*.6; o = mat2(cos(a), sin(a), -sin(a), cos(a))*o; } c.xy += o; vZ = -c.z; vP = iA.xyz + (inverse(mat3(viewMatrix))*vec3(o, 0.)); gl_Position = projectionMatrix*c; }`,
      frag: SOFT + `varying vec2 q; varying vec3 vP; varying vec4 vB; varying float vZ; void main(){ float r = dot(q, q); if (r > 1.) discard; float a; vec3 n; if (vB.w > .5){ float an = atan(q.y, q.x) + vB.y*40., ed = .80 + .13*sin(an*3. + vB.y*91.) + .09*sin(an*5. + vB.y*37.); float l = sqrt(r); a = smoothstep(ed, ed - .28, l)*vB.x; if (a < .01) discard; float fc = floor(an*.95), hs = fract(sin(fc*12.9 + vB.y*78.2)*4375.5); vec3 nv = normalize(vec3(q + (vec2(hs, fract(hs*7.3)) - .5)*.9, sqrt(max(.05, 1. - r)))); n = normalize(inverse(mat3(viewMatrix))*nv); } else { vec2 u = q*.16 + vB.y*vec2(7.3, 3.1); float t = texture2D(uNoise, u).r*.62 + texture2D(uNoise, u*2.6 + .3).r*.38; a = smoothstep(.0, .62, (1. - r)*(.35 + t*1.25) - .16)*vB.x; }
      float dz = sceneZ() - vZ; a *= smoothstep(0., vB.w > .5 ? .03 : .35, dz)*(vB.w > .5 ? smoothstep(.25, .9, vZ) : smoothstep(.6, 2.6, vZ)); if (a < .004) discard; vec3 V = normalize(vP - uCam); float mu = max(dot(V, uSun), 0.); float sv = sunVis(vP, uSun); vec4 gi = giAt(vP);
      vec3 c = uSunCol*sv*(.20 + .10*(1. - r) + .55*pow(mu, 5.) + .9*pow(mu, 40.)*(1. - a)) + gi.rgb*.62 + shAmb(vec3(0., 1., 0.))*.22; if (vB.w > .5) c = vec3(.90, .92, .95)*(uSunCol*sv/PI*(sat(dot(n, uSun)*.8 + .2) + .35*pow(mu, 4.)) + shAmb(n)*.75 + gi.rgb*.25); c = applyFog(c, vP); gl_FragColor = vec4(c*a, a); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; engine.fxScene.add(this.mesh);
    // falling snow: three wrapped volumes of flakes around the lens, a near one you see tumble past, one round the rider, and a veil further out
    const N = this.FN = 34000, f = new THREE.InstancedBufferGeometry(), o = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) o[i] = Rn(); f.setAttribute('position', g.attributes.position); f.setIndex(g.index); f.setAttribute('iO', new THREE.InstancedBufferAttribute(o, 4)); this.fg = f;
    this.flakeMat = material({ ...BLEND, uniforms: { ...du, uOff: { value: V() }, uVel: { value: V() }, uGale: { value: 0 } }, vert: `attribute vec4 iO; uniform vec3 uOff, uVel, uCam; uniform vec2 uRes; uniform float uTime, uGale; varying vec2 q; varying float vZ, vA, vS; varying vec3 vP; void main(){ q = position.xy; float k = fract(iO.w*37.), S = k < .22 ? 9. : k < .60 ? 24. : 64., fat = fract(iO.w*911.);
        vec3 sw = vec3(sin(uTime*(1.1 + 1.7*fat) + iO.x*40.), 0., cos(uTime*(.9 + 1.4*iO.w) + iO.z*40.))*(.10 + .16*fat)*(1. - .6*uGale); vec3 p = mod(iO.xyz*S + uOff*(.78 + .44*iO.w) + sw - uCam, S) - S*.5; float d = length(p); vec3 w = p + uCam; vec4 c = viewMatrix*vec4(w, 1.); vec2 v = (mat3(viewMatrix)*uVel).xy*.0042; float l = length(v); vec2 t = l > 1e-4 ? v/l : vec2(0., 1.);
        float s0 = .0060 + .0145*fat*fat*fat, px = d/(projectionMatrix[1][1]*uRes.y*.5), s = max(s0, px*.8); c.xy += t*q.y*(s + l) + vec2(-t.y, t.x)*q.x*s; vZ = -c.z; vP = w; vS = iO.w*50.; vA = min(1., s0/s*2.2)*pow(s/(s + l*.5), .55)*smoothstep(S*.5, S*.36, d)*(S > 40. ? smoothstep(9., 16., d) : S > 20. ? smoothstep(3., 5.5, d) : smoothstep(.35, 1.1, d)); gl_Position = projectionMatrix*c; if (vA < .02) gl_Position = vec4(2., 2., 2., 1.); }`,
      frag: SOFT + `varying vec2 q; varying float vZ, vA, vS; varying vec3 vP; void main(){ float an = atan(q.y, q.x), r = length(q)*(1. + .16*sin(an*3. + vS) + .11*sin(an*5. + vS*1.7)); if (r > 1.) discard; float a = smoothstep(1., .25, r)*vA; a *= step(0., sceneZ() - vZ); if (a < .004) discard; float mu = max(dot(normalize(vP - uCam), uSun), 0.); vec3 c = uSunCol*(.22 + .8*pow(mu, 6.))*cloudShade(vP) + shAmb(vec3(0., 1., 0.))*1.45; c = applyFog(c, vP); gl_FragColor = vec4(c*a, a); }` });
    this.flakes = new THREE.Mesh(f, this.flakeMat); this.flakes.frustumCulled = false; engine.fxScene.add(this.flakes); this.snow = 0; this.wind = V(); this.lastCam = V(); this.acc = {}; this.tmp = [V(), V(), V(), V()];
  }
  add(x, y, z, vx, vy, vz, life, size, alpha, kind) {
    let i = this.n; if (i >= MAX * Math.min(1, this.k + .15)) { i = Rn() * this.n | 0; } else this.n++;
    const a = i * 3, d = i * 6; this.P[a] = x; this.P[a + 1] = y; this.P[a + 2] = z; this.V[a] = vx; this.V[a + 1] = vy; this.V[a + 2] = vz; this.D[d] = 0; this.D[d + 1] = life; this.D[d + 2] = size; this.D[d + 3] = alpha; this.D[d + 4] = kind; this.D[d + 5] = Rn();
  }
  rate(key, r, dt) { const a = (this.acc[key] || 0) + r * this.k * dt; const n = Math.floor(a); this.acc[key] = a - n; return Math.min(n, 90); }
  burst(p, n, v, k, pow = 0) { // n: surface normal, v: rider velocity
    const L = smooth(0, .45, pow), c = Math.round((14 + 62 * k) * this.k * lerp(.38, 1, L)); for (let i = 0; i < c; i++) { const a = Rn() * 6.283, s = (1 + Rn() * 4.2) * (.35 + k) * lerp(.6, 1, L), up = (Rn() * 2.1 * k + .2) * lerp(.5, 1, L), puff = Rn() < lerp(.22, .5, L); const cx = Math.cos(a), cz = Math.sin(a); this.add(p.x + cx * .4 * Rn(), p.y + .05, p.z + cz * .4 * Rn(), v.x * (.25 + Rn() * .45) + cx * s + n.x * up, v.y * .3 + up + n.y * .4, v.z * (.25 + Rn() * .45) + cz * s + n.z * up, puff ? (.5 + Rn() * (.6 + pow * .7)) * lerp(.5, 1, L) : .45 + Rn() * .6, puff ? (.11 + Rn() * .21) * lerp(.55, 1, L) : .005 + Rn() * .008 + Rn() ** 4 * .026, puff ? (.22 + .18 * pow) * lerp(.45, 1, L) : .9, puff ? 0 : 1); }
  }
  rider(R, dt) {
    this.du.uSee.value.copy(R.p).addScaledVector(R.n, .8); if (R.mode === 'rail') { const n = this.rate('rail', 14, dt); for (let i = 0; i < n; i++) this.add(R.p.x, R.p.y, R.p.z, R.v.x * .7 + Rn() - .5, Rn() * .8, R.v.z * .7 + Rn() - .5, .4, .02 + Rn() * .05, .25, 0); return; }
    if (R.mode !== 'ground' || R.speed < .6) return; const [f, r, vv] = this.tmp, sp = R.speed, sf = R.sf, soft = .45 + sf.powder * 1.1; f.copy(R.f); r.copy(R.r); const P = R.p, v = R.v, n = R.n;
    const side = Math.abs(R.edge) > .06 ? Math.sign(R.edge) : Math.sign(R.slip || 1); // engaged edge
    // L: how loose the snow is. Groomed snow is packed, so a clean ride leaves a line and only a hard edge or a skid throws chips off it
    const L = smooth(0, .45, sf.powder), slack = lerp(1.8, .5, L), skid = clamp((Math.abs(R.slip) - slack) / 7) * clamp(sp / 8), carve = clamp((R.carveG - lerp(1.05, .4, L)) * .6) * clamp((sp - 4) / 12);
    // plume thrown off the engaged edge: starts with the snow the board pushes, so it carries the rider's own velocity
    let c = this.rate('skid', (skid * lerp(240, 480, L) + carve * lerp(60, 330, L)) * soft * (1 - sf.ice * .6), dt); const out = R.slip ? Math.sign(R.slip) : side;
    for (let i = 0; i < c; i++) {
      const u = (Rn() * 2 - 1) * (skid > carve ? .68 : .5), jit = Rn(), k = Rn(), grain = Rn() < lerp(.86, .62, L), low = lerp(.45, .8, L); const thr = low * (skid > carve ? (1.2 + 3.4 * k) * (.3 + skid) : (.6 + 2.8 * k) * (.3 + carve)); const dir = skid > carve ? out : side, up = low * (skid > carve ? .5 + 2.3 * k * k : .7 + 2.5 * k * k) * (.35 + Math.max(skid, carve)), mv = lerp(.35, .86, jit);
      this.add(P.x + f.x * u + r.x * side * .13, P.y + f.y * u + .03, P.z + f.z * u + r.z * side * .13, v.x * mv + r.x * dir * thr + n.x * up + (Rn() - .5) * .7, v.y * mv + r.y * dir * thr + n.y * up, v.z * mv + r.z * dir * thr + n.z * up + (Rn() - .5) * .7, grain ? .5 + Rn() * .7 : (.4 + Rn() * (.45 + sf.powder * .7)) * lerp(.55, 1, L), grain ? .0045 + Rn() ** 4 * lerp(.024, .018, L) + Rn() * .006 : (.045 + Rn() * .115) * lerp(.6, 1, L), grain ? .85 : (.13 + .22 * Math.max(skid, carve)) * lerp(.5, 1, L), grain ? 1 : 0);
    }
    // a pressed tip drags: a thin curl of snow comes off it, more when it swings fast
    const pr = Math.abs(R.press); if (pr > .4) { const e = Math.sign(R.press) * .6 - R.sup, w = Math.abs(R.yawRate); c = this.rate('tip', (16 + 26 * w + 30 * L) * clamp(sp / 6) * pr, dt); for (let i = 0; i < c; i++) { const k = Rn(), s = (Rn() * 2 - 1) * .13, out = Math.sign(R.yawRate || 1) * -Math.sign(R.press) * (.3 + .5 * w) * k; this.add(P.x + f.x * e + r.x * s, P.y + f.y * e + .02, P.z + f.z * e + r.z * s, v.x * (.5 + .4 * k) + r.x * out + (Rn() - .5) * .5, v.y * .6 + .25 + k * lerp(.6, 1.4, L), v.z * (.5 + .4 * k) + r.z * out + (Rn() - .5) * .5, .3 + Rn() * .5, k < .6 ? .006 + Rn() * .012 : .04 + Rn() * .09, k < .6 ? .8 : .12 + .15 * L, k < .6 ? 1 : 0); } }
    // powder: a trench wake plus the cloud that hangs behind
    const pw = smooth(.2, .9, sf.powder) * clamp((sp - 4) / 14); c = this.rate('pow', pw * 62, dt);
    for (let i = 0; i < c; i++) { const u = -.5 * R.sw + (Rn() - .5) * .9, s = Rn() < .5 ? -1 : 1, k = Rn(); this.add(P.x + f.x * u + r.x * s * .15, P.y + .05, P.z + f.z * u + r.z * s * .15, v.x * .6 + r.x * s * (.4 + 1.1 * k), v.y * .6 + .25 + .9 * k * k, v.z * .6 + r.z * s * (.4 + 1.1 * k), .4 + Rn() * .9, .06 + Rn() * .13, .09 + .12 * pw, 0); }
    if (R.landT < dt * 1.5 && R.landImpact > .12) this.burst(P, n, v, clamp(R.landImpact * 1.3), sf.powder);
  }
  ambient(T, spec, focus, dt) {
    const env = spec.env, wx = this.wind.x, wz = this.wind.z, w = Math.hypot(wx, wz);
    for (const o of T.features) if (o.gun?.on && focus.distanceToSquared(o.gun.p) < 200 * 200) { const n = this.rate('gun' + o.id, 80, dt), { p, f } = o.gun; for (let i = 0; i < n; i++) { const s = 13 + Rn() * 6; this.add(p.x, p.y, p.z, f.x * s + (Rn() - .5) * 2.6, f.y * s + (Rn() - .5) * 2.4, f.z * s + (Rn() - .5) * 2.6, 2.5 + Rn() * 2.6, .28 + Rn() * .3, .16, 2); } }
    if (w > 3.2) { const n = this.rate('drift', (w - 3) * 9, dt); for (let i = 0; i < n; i++) { const a = Rn() * 6.28, d = 4 + Rn() * 38, x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d; if (Math.abs(x) > 505 || Math.abs(z) > 1015) continue; this.add(x, T.height(x, z) + .08 + Rn() * .3, z, wx * .8, .15, wz * .8, 1 + Rn() * 1.8, .25 + Rn() * .7, .05 + Rn() * .05, 3); } }
  }
  update(T, dt, cam) {
    const { P, V: Ve, D } = this, wx = this.wind.x, wz = this.wind.z, A = this.a.array, B = this.b.array, C = this.c.array; this.tick = (this.tick || 0) + 1; let n = this.n;
    for (let i = 0; i < n; i++) {
      const a = i * 3, d = i * 6; D[d] += dt; const k = D[d + 4]; let dead = D[d] >= D[d + 1];
      if (!dead) { const grain = k === 1, dr = 1 - Math.exp(-(grain ? .55 : k === 2 ? .9 : k === 3 ? .4 : 3.1) * dt), g = grain ? 9.81 : k === 2 ? 1.6 : k === 3 ? 0 : 1.5; Ve[a] += (wx - Ve[a]) * dr; Ve[a + 1] += -g * dt - Ve[a + 1] * dr; Ve[a + 2] += (wz - Ve[a + 2]) * dr; P[a] += Ve[a] * dt; P[a + 1] += Ve[a + 1] * dt; P[a + 2] += Ve[a + 2] * dt; if ((i + this.tick) % 3 === 0) { const h = T.height(P[a], P[a + 2]); if (P[a + 1] < h) { if (grain) { dead = true; if (D[d + 2] > .008) this.land?.(P[a], P[a + 2], D[d + 2]); } else { P[a + 1] = h + .02; Ve[a + 1] = Math.abs(Ve[a + 1]) * .1; Ve[a] *= .7; Ve[a + 2] *= .7; } } } }
      if (dead) { n--; if (i < n) { for (let q = 0; q < 3; q++) { P[a + q] = P[n * 3 + q]; Ve[a + q] = Ve[n * 3 + q]; } for (let q = 0; q < 6; q++) D[d + q] = D[n * 6 + q]; } i--; continue; }
      const t = D[d] / D[d + 1], j = i * 4, grain = k === 1; A[j] = P[a]; A[j + 1] = P[a + 1]; A[j + 2] = P[a + 2]; A[j + 3] = D[d + 2] * (grain ? 1 : 1 + t * (k === 2 ? 4.5 : 2.6)); B[j] = D[d + 3] * (grain ? 1 - t * t : (1 - t) * (1 - t) * Math.min(1, D[d] * (k === 3 ? 3 : 22))); B[j + 1] = D[d + 5]; B[j + 2] = D[d]; B[j + 3] = grain ? 1 : 0; C[j] = Ve[a]; C[j + 1] = Ve[a + 1]; C[j + 2] = Ve[a + 2]; C[j + 3] = .011;
    }
    this.n = n; this.geo.instanceCount = n; this.mesh.visible = n > 0; for (const b of [this.a, this.b, this.c]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * 4); b.needsUpdate = true; }
    this.du.uRes.value.set(this.e.w, this.e.h); const u = this.flakeMat.uniforms, vel = this.tmp[3].copy(this.wind); vel.y -= 1.2; u.uGale.value = smooth(3, 9, this.wind.length()); u.uOff.value.addScaledVector(vel, dt); u.uVel.value.copy(vel).addScaledVector(cam.position, -1 / Math.max(dt, .004)).addScaledVector(this.lastCam, 1 / Math.max(dt, .004)); if (u.uVel.value.length() > 60) u.uVel.value.setLength(60); this.lastCam.copy(cam.position);
    this.fg.instanceCount = Math.floor(this.FN * this.snow * Math.min(1, .2 + this.k * .8)); this.flakes.visible = this.snow > .02; if (this.warm > 0) { /* drawn once behind the loading screen, or the first spray stops the picture for a tenth of a second */ this.warm--; this.mesh.visible = true; if (!n) this.geo.instanceCount = 1; this.flakes.visible = true; this.fg.instanceCount = Math.max(3, this.fg.instanceCount); }
  }
  clear() { this.n = 0; }
}
