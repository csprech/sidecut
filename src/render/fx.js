// Snow in the air: pieces thrown by the edges, the mist that hangs behind them, landings, snow guns, and snow running before the wind. Falling snow is in snowfall.js.
// Every piece flies by its own weight: air holds a grain back far more than a clod. Clods that come down on firm snow roll until they lie still.
// The cloud of fine snow is in spray.js: parcels of grains and air. Here fly the pieces you can tell apart.
// Simulated on the CPU, drawn as sun-lit billboards.
import * as THREE from 'three';
import { G, material, use } from './shaders.js';
import { Snowfall } from './snowfall.js'; import { Drift } from './drift.js'; import { Spray } from './spray.js';
import { sprayOf, CALM } from '../spray.js'; import { snowAt } from '../snowpack.js';
import { clamp, lerp, smooth } from '../util.js';
const MAX = 7000, Rn = Math.random, V = () => new THREE.Vector3(), HOLD = r => Math.min(8, .00075 / Math.max(r, 5e-5)); // drag per metre for a ball of snow of this radius: 3/8 of air over snow density times 0.6 over r
// kinds: 0 mist, 1 a piece in the air, 2 snow gun, 3 breath, 4 a piece on the ground, 5 a handful of loose grains thrown together (one card with many grains on it that spread as they fly), 6 powder sifting down from a tree, 7 snow leaving an edge in the wind
const BLEND = { side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const SOFT = `uniform highp sampler2D uDepth; uniform vec2 uNF, uRes; float sceneZ(){ float z = textureLod(uDepth, gl_FragCoord.xy/uRes, 0.).r; return uNF.x*uNF.y/(uNF.y - z*(uNF.y - uNF.x)); }\n`;

export class Fx {
  constructor(engine) {
    this.e = engine; this.k = 1; this.n = 0; this.P = new Float32Array(MAX * 3); this.V = new Float32Array(MAX * 3); this.D = new Float32Array(MAX * 6); // age, life, size, alpha, kind, seed
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.a = at('iA'); this.b = at('iB'); this.c = at('iC');
    const du = this.du = { uDepth: engine.uDepth, uNF: engine.uNF, uRes: { value: new THREE.Vector2() }, uSee: { value: V() }, uMove: { value: V() } }; this.eye = V().set(NaN, 0, 0);
    this.mat = material({ ...BLEND, uniforms: du, vert: `uniform vec3 uSee, uMove; /* how fast the camera goes: a grain that flies along with it is a dot, and only one that is left behind is smeared, and the longer the fainter. Smeared by their speed over the ground, grains beside a fast rider were white needles */ uniform vec2 uRes; attribute vec4 iA, iB, iC; varying vec2 q; varying vec3 vP; varying vec4 vB; varying float vZ;
      void main(){ q = position.xy; vB = iB; vec4 c = viewMatrix*vec4(iA.xyz, 1.); float s = iA.w; if (iB.w < .8){ vec3 e = uSee - cameraPosition, pc = iA.xyz - cameraPosition; float le = max(length(e), .01), k = dot(pc, e)/le; vB.x *= 1. - .72*smoothstep(1.5, .5, length(pc - e*(k/le)))*smoothstep(le + .1, le - .5, k); } if (iB.w > .9){ float px = -c.z/(projectionMatrix[1][1]*uRes.y*.5)*.75; if (s < px){ vB.x *= pow(s/px, 1.4); s = px; } } vec2 o = q*s; if (iB.w > .9){ vec3 vv = mat3(viewMatrix)*(iC.xyz - uMove)*iC.w; vec2 d = vv.xy - c.xy*(vv.z/min(c.z, -.3)); float l = length(d); vec2 t = l > 1e-4 ? d/l : vec2(0., 1.); l = min(l, .3); vB.x *= s/(s + l); o = t*q.y*(s + l) + vec2(-t.y, t.x)*q.x*s; } else { float a = iB.y*6.28 + iB.z*.6; o = mat2(cos(a), sin(a), -sin(a), cos(a))*o; if (iC.w > .02){ vec2 d = (mat3(viewMatrix)*(iC.xyz - (iB.w > .45 ? uMove : vec3(0.)))).xy; float l = length(d); if (l > .01){ d /= l; o += d*dot(o, d)/s*min(l*iC.w, 2.*s); } } } c.xy += o; vZ = -c.z; vP = iA.xyz + (inverse(mat3(viewMatrix))*vec3(o, 0.)); gl_Position = projectionMatrix*c; }`,
      frag: SOFT + `varying vec2 q; varying vec3 vP; varying vec4 vB; varying float vZ; void main(){ float r = dot(q, q); if (r > 1.) discard; float a; vec3 n; if (vB.w > .45 && vB.w < .9){ // loose grains: three sizes of dots on jittered grids, thinning out as the handful spreads
        float old = (vB.w - .5)*2.5; a = 0.; n = vec3(0., 1., 0.); float cl = texture2D(uNoise, q*.17 + vB.y*vec2(3.3, 7.7)).r*.6 + texture2D(uNoise, q*.45 + vB.y*vec2(9.1, 2.3)).r*.4; cl = (1. - r)*smoothstep(.36, .66, cl)*(.62 - .45*old); for (int k = 0; k < 3; k++){ float m = k == 0 ? 8. : k == 1 ? 15. : 27.; vec2 u = q*m + vB.y*vec2(37., 91.)*float(k + 1), c = floor(u), f = fract(u) - .5; float h = fract(sin(dot(c, vec2(12.9898, 78.233)))*43758.5453), h2 = fract(h*91.7); vec2 o = (vec2(h2, fract(h2*57.3)) - .5)*.7; float R = .10 + .22*h2*h2, fine = fwidth(u.x) + fwidth(u.y); a = max(a, smoothstep(R + fine*.5, R - fine*.5, length(f - o))*step(h, cl)*min(1., .75/max(fine, .4))); } a *= vB.x; }
      else if (vB.w > .5){ float an = atan(q.y, q.x) + vB.y*40., ed = .80 + .13*sin(an*3. + vB.y*91.) + .09*sin(an*5. + vB.y*37.); float l = sqrt(r); a = smoothstep(ed, ed - .28, l)*vB.x; if (a < .01) discard; float fc = floor(an*.95), hs = fract(sin(fc*12.9 + vB.y*78.2)*4375.5); vec3 nv = normalize(vec3(q + (vec2(hs, fract(hs*7.3)) - .5)*.9, sqrt(max(.05, 1. - r)))); n = normalize(inverse(mat3(viewMatrix))*nv); } else { vec2 u = q*.16 + vB.y*vec2(7.3, 3.1); float t = texture2D(uNoise, u).r*.62 + texture2D(uNoise, u*2.6 + .3).r*.38; float old = vB.w*2.5; a = smoothstep(.22*old, .70 + .25*old, (1. - r)*(.30 + t*1.35) - .12)*vB.x; }
      float dz = sceneZ() - vZ; a *= vB.w > .45 ? smoothstep(-.008, .002, dz)*smoothstep(.8, 3., vZ) : smoothstep(0., .35, dz)*smoothstep(1., 4.5, vZ); if (a < .004) discard; vec3 V = normalize(vP - uCam); float mu = max(dot(V, uSun), 0.); float sv = sunVis(vP, uSun); vec4 gi = giAt(vP);
      vec3 c = uSunCol*sv*(.20 + .10*(1. - r) + .55*pow(mu, 5.) + .9*pow(mu, 40.)*(1. - a)) + gi.rgb*.62 + shAmb(vec3(0., 1., 0.))*.22; if (vB.w > .45 && vB.w < .9) c = vec3(.90, .92, .95)*(uSunCol*sv/PI*(.80 + .9*pow(mu, 4.)) + gi.rgb*.75 + shAmb(vec3(0., 1., 0.))*.45); else if (vB.w > .5) c = vec3(.90, .92, .95)*(uSunCol*sv/PI*(sat(dot(n, uSun)*.65 + .35) + .35*pow(mu, 4.)) + shAmb(n)*.6 + gi.rgb*.55); c = applyFog(c, vP); gl_FragColor = vec4(c*a, a); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; engine.fxScene.add(this.mesh);
    this.fall = new Snowfall(engine, engine.uDepth, engine.uNF); this.drift = new Drift(this); this.snow = 0; this.wind = V(); this.acc = {}; this.soft = 0; this.tmp = [V(), V(), V()];
    this.spray = new Spray(engine); this.spray.mat.uniforms.uSee = du.uSee; this.turn = { f: V(), on: false }; this.floor = (x, z) => this.T.height(x, z); this.blow = (x, y, z, o) => { const w = this.wind, h = this.wash; o.x = w.x; o.y = 0; o.z = w.z; if (h?.power > .02 && (x - h.c.x) ** 2 + (z - h.c.z) ** 2 < 1156) { const b = h.at(x, y, z, this.tmp[2]) || this.tmp[2]; o.x += b.x; o.y += b.y; o.z += b.z; } };
  }
  add(x, y, z, vx, vy, vz, life, size, alpha, kind) {
    let i = this.n; if (i >= MAX * Math.min(1, this.k + .15)) { i = Rn() * this.n | 0; } else this.n++;
    const a = i * 3, d = i * 6; this.P[a] = x; this.P[a + 1] = y; this.P[a + 2] = z; this.V[a] = vx; this.V[a + 1] = vy; this.V[a + 2] = vz; this.D[d] = 0; this.D[d + 1] = life; this.D[d + 2] = size; this.D[d + 3] = alpha; this.D[d + 4] = kind; this.D[d + 5] = Rn();
  }
  rate(key, r, dt) { const a = (this.acc[key] || 0) + r * this.k * dt; const n = Math.floor(a); this.acc[key] = a - n; return Math.min(n, 120); }
  // something heavy comes down: snow is squeezed out sideways, low and all round, and mostly carries on the way it was going. n: surface normal, v: velocity, k: how hard
  burst(p, n, v, k, pow = 0) {
    const L = smooth(0, .45, pow), c = Math.round((12 + 58 * k) * this.k * lerp(.36, 1, L)); for (let i = 0; i < c; i++) {
      const a = Rn() * 6.283, cx = Math.cos(a), cz = Math.sin(a), q = Rn(), s = (.6 + 3.6 * q) * (.3 + k) * lerp(.62, 1, L), up = (.15 + 1.9 * k * Rn() ** 2) * lerp(.55, 1, L), mist = Rn() < lerp(.12, .40, L), loose = !mist && Rn() < L * .45, mv = .25 + Rn() * .45;
      if (mist && pow > .15) { const h = (.4 + 3.4 * k * Rn()) * lerp(.4, 1, L); this.spray.add(p.x + cx * .4 * Rn(), p.y + .08, p.z + cz * .4 * Rn(), v.x * mv * .7 + cx * s + n.x * h, v.y * .2 + n.y * h, v.z * mv * .7 + cz * s + n.z * h, .10 + Rn() * .12, (.03 + .07 * k) * CALM.fine * L / Math.sqrt(Math.min(1, this.k))); continue; }
      this.add(p.x + cx * .4 * Rn(), p.y + .04, p.z + cz * .4 * Rn(), v.x * mv + cx * s + n.x * up, v.y * .3 + up + n.y * .3, v.z * mv + cz * s + n.z * up, mist ? .4 + Rn() * (.4 + pow * .7) : loose ? .4 + Rn() * .5 : .6 + Rn() * .8, mist ? (.09 + Rn() * .19) * lerp(.55, 1, L) : loose ? .07 + Rn() * .13 : .003 + Rn() ** 4 * lerp(.018, .034, L), mist ? (.13 + .16 * pow) * lerp(.45, 1, L) : .95, mist ? 0 : loose ? 5 : 1); }
  }
  rider(R, dt) {
    this.du.uSee.value.copy(R.p).addScaledVector(R.n, .8); if (R.mode === 'rail') { const n = this.rate('rail', 14, dt); for (let i = 0; i < n; i++) this.add(R.p.x, R.p.y, R.p.z, R.v.x * .7 + Rn() - .5, Rn() * .8, R.v.z * .7 + Rn() - .5, .4, .02 + Rn() * .05, .25, 0); return; }
    this.soft = R.sf.powder || 0; if (R.mode !== 'ground' || R.speed < .6) { this.turn.on = false; return; } const [f, r] = this.tmp, sp = R.speed, sf = R.sf, flow = R.powder?.flow ?? 1; f.copy(R.f); r.copy(R.r); const P = R.p, v = R.v, n = R.n, along = v.dot(f), slip = v.dot(r), as = Math.abs(slip);
    const L = smooth(0, .45, sf.powder), sn = R.snow || snowAt(this.T, sf, this.sn ||= {}), q = sprayOf(R, sn, flow, this.q ||= {}), few = 1 / Math.sqrt(clamp(this.k, .2, 1)); this.soft = Math.max(this.soft, sn.wet * .8); // wet lumps stay where they fall
    // the end that swings round in a slash goes faster than the middle, and throws higher
    const turn = this.turn, swing = turn.on && dt > 0 ? clamp(-turn.f.dot(r) / dt, -5, 5) : 0; turn.f.copy(f); turn.on = true; const put = this.put ||= {}, now = this.spray.time;
    // one piece of what is thrown: where it starts and how fast it leaves. k: 0-1, how much of the full speed it got
    const toss = (k, spread) => {
      const u = Rn() * 1.24 - .62, back = Rn() * dt, sl = slip + swing * u, part = q.skid > .5 ? clamp(Math.abs(sl) / Math.max(as, .5), .3, 1.5) : 1, gust = 1 + .16 * Math.sin(now * 17 + u * 4) * Math.sin(now * 7.1 + 2) + .08 * Math.sin(now * 41 + u * 9); // snow gives way in heaves, and those are the billows of the plume
      const m = .10 + .22 * Rn(), to = q.way * q.out * (.35 + .65 * k) * part, up = q.up * k * part * gust + .15, j = spread * (.25 + .05 * q.u), e = q.way * (.05 + .06 * Rn());
      put.vx = f.x * along * m + r.x * to + n.x * up + (Rn() - .5) * j; put.vy = f.y * along * m + r.y * to + n.y * up + (Rn() - .5) * j * .5; put.vz = f.z * along * m + r.z * to + n.z * up + (Rn() - .5) * j;
      put.x = P.x + f.x * u + r.x * e + (put.vx - v.x) * back; put.y = P.y + f.y * u + .03 + Math.max(0, put.vy - v.y) * back; put.z = P.z + f.z * u + r.z * e + (put.vz - v.z) * back; return put; // spread over the way since the last picture, or fast riders throw their snow in slices
    };
    let c = 0; if (q.amount > .01) {
      const go = Math.pow(q.amount, .8);
      c = this.rate('cloud', lerp(420, 360, q.loose) * go, dt); for (let i = 0; i < c; i++) { const t = toss(1 - .80 * Rn() ** 1.5, 1.2); this.spray.add(t.x, t.y, t.z, t.vx, t.vy, t.vz, (.035 + sn.layer * .50) * (.7 + .6 * Rn()) * Math.sqrt(few), .0085 * q.cloud * few * lerp(.62, 1, q.loose) * (.6 + .8 * Rn()), q.coarse); }
      c = this.rate('grain', (lerp(40, 65, q.loose) + 50 * sn.wet) * go * CALM.bits, dt); for (let i = 0; i < c; i++) { const t = toss(.25 + .85 * Rn(), 1.5); this.add(t.x, t.y, t.z, t.vx, t.vy, t.vz, .35 + Rn() * lerp(.4, .8, q.loose), (.05 + Rn() * .11) * lerp(.7, 1.3, q.loose), lerp(.7, .4, q.loose), 5); }
      // the lumps hold their speed better than anything else, so they fly out beyond the rim of the cloud
      c = this.rate('lump', (240 + 55 * Math.min(14, q.mass) * (1 - .55 * q.loose)) * go * CALM.bits, dt); for (let i = 0; i < c; i++) { const t = toss(.28 + .87 * Rn() ** .8, 1.8); this.add(t.x, t.y, t.z, t.vx, t.vy, t.vz, .8 + Rn() * 1.1, Math.max(.0020, q.lump * (.13 + 1.15 * Rn() ** lerp(4.5, 2, sn.wet))), .95, 1); }
      if (this.scatter) { c = this.rate('fallen', 13 * go * (1 - sf.ice), dt); for (let i = 0; i < c; i++) { const k = .3 + .7 * Rn(), t = q.up * k * .19 + .05, o = q.way * q.out * k * t; this.scatter(P.x + r.x * o + (Rn() - .5) * .6 + v.x * t * .2, P.z + r.z * o + (Rn() - .5) * .6 + v.z * t * .2, q); } }
    }
    // a pressed tip drags: a thin curl of snow comes off it, more when it swings fast
    const pr = Math.abs(R.press); if (pr > .4) { const e = Math.sign(R.press) * .6 - R.sup, w = Math.abs(R.yawRate); c = this.rate('tip', (14 + 24 * w + 28 * L) * clamp(sp / 6) * pr * flow, dt); for (let i = 0; i < c; i++) { const k = Rn(), s = (Rn() * 2 - 1) * .13, out = Math.sign(R.yawRate || 1) * -Math.sign(R.press) * (.3 + .5 * w) * k; this.add(P.x + f.x * e + r.x * s, P.y + f.y * e + .02, P.z + f.z * e + r.z * s, v.x * (.5 + .4 * k) + r.x * out + (Rn() - .5) * .5, v.y * .6 + .25 + k * lerp(.6, 1.4, L), v.z * (.5 + .4 * k) + r.z * out + (Rn() - .5) * .5, .3 + Rn() * .5, k < .75 ? .004 + Rn() ** 3 * .014 : .04 + Rn() * .09, k < .75 ? .9 : .10 + .12 * L, k < .75 ? 1 : 0); } }
    // deep snow opens in front of the board: pieces of the walls break off and tumble out to both sides, and a little fine snow hangs behind
    const pw = smooth(.2, .9, sf.powder) * clamp((sp - 4) / 14); c = this.rate('pow', pw * 62 * flow, dt);
    for (let i = 0; i < c; i++) { const u = -.5 * R.sw + (Rn() - .5) * .9, s = Rn() < .5 ? -1 : 1, k = Rn(), mist = Rn() < .55, m = mist ? .35 : .25 + .25 * k; if (mist) { this.spray.add(P.x + f.x * u + r.x * s * .15, P.y + .06, P.z + f.z * u + r.z * s * .15, v.x * m + r.x * s * (.3 + 1.1 * k), v.y * m + .3 + 1.5 * k * k, v.z * m + r.z * s * (.3 + 1.1 * k), .07 + Rn() * .09, .016 * CALM.fine * pw * few * (.5 + Rn())); continue; } this.add(P.x + f.x * u + r.x * s * .15, P.y + .05, P.z + f.z * u + r.z * s * .15, v.x * m + r.x * s * (.4 + 1.1 * k), v.y * m + .25 + .9 * k * k, v.z * m + r.z * s * (.4 + 1.1 * k), .4 + Rn() * .9, .005 + Rn() ** 3 * .026, .95, 1); }
    if (R.landT < dt * 1.5 && R.landImpact > .12) this.burst(P, n, v, clamp(R.landImpact * 1.3), sf.powder);
  }
  ambient(T, spec, focus, dt) {
    for (const o of T.features) if (o.gun?.on && focus.distanceToSquared(o.gun.p) < 200 * 200) { const n = this.rate('gun' + o.id, 80, dt), { p, f } = o.gun; for (let i = 0; i < n; i++) { const s = 13 + Rn() * 6; this.add(p.x, p.y, p.z, f.x * s + (Rn() - .5) * 2.6, f.y * s + (Rn() - .5) * 2.4, f.z * s + (Rn() - .5) * 2.6, 2.5 + Rn() * 2.6, .28 + Rn() * .3, .16, 2); } }
  }
  update(T, dt, cam) {
    if (dt > 0) { const m = this.tmp[0].copy(cam.position).sub(this.eye).divideScalar(dt), u = this.du.uMove.value; if (m.length() < 90) u.lerp(m, .5); else u.set(0, 0, 0); this.eye.copy(cam.position); } // after a cut the camera has not flown there
    const { P, V: Ve, D } = this, wx = this.wind.x, wz = this.wind.z, ws = this.wash?.power > .02 ? this.wash : null, wb = this.tmp[2]; this.T = T; const A = this.a.array, B = this.b.array, C = this.c.array; this.tick = (this.tick || 0) + 1; let n = this.n;
    for (let i = 0; i < n; i++) {
      const a = i * 3, d = i * 6; D[d] += dt; const k = D[d + 4]; let dead = D[d] >= D[d + 1];
      if (!dead && k === 4) { // on the ground: rolls down the slope, or rubs along until it lies still
        const v = Math.hypot(Ve[a], Ve[a + 2]); if (v > 0) { const e = .3, h = T.height(P[a], P[a + 2]), gx = (T.height(P[a] + e, P[a + 2]) - h) / e, gz = (T.height(P[a], P[a + 2] + e) - h) / e; Ve[a] -= 9.81 * gx * dt; Ve[a + 2] -= 9.81 * gz * dt; const s = Math.hypot(Ve[a], Ve[a + 2]), f = 5.2 * dt, m = s > f ? (s - f) / s : 0; Ve[a] *= m; Ve[a + 2] *= m; P[a] += Ve[a] * dt; P[a + 2] += Ve[a + 2] * dt; P[a + 1] = h + D[d + 2] * .5; Ve[a + 1] = 0; if (s * m < .12) Ve[a] = Ve[a + 2] = 0; }
      } else if (!dead) {
        let bx = wx, by = 0, bz = wz, step = dt; if (k > 5 && this.field) { if ((i + this.tick) & 7) step = 0; else { const o = this.field.at(P[a], P[a + 2], 2.5, this.fo ||= { x: 0, y: 0, z: 0 }); bx = o.x; by = k === 7 ? o.y : 0; bz = o.z; step = dt * 8; } } /* running snow feels the wind where it is, looked up every eighth picture */ if (ws && (P[a] - ws.c.x) ** 2 + (P[a + 2] - ws.c.z) ** 2 < 1156) { ws.at(P[a], P[a + 1], P[a + 2], wb); bx += wb.x; by += wb.y; bz += wb.z; }
        const piece = k === 1, rx = bx - Ve[a], ry = by - Ve[a + 1], rz = bz - Ve[a + 2], dr = 1 - Math.exp(-(piece ? HOLD(D[d + 2]) * Math.sqrt(rx * rx + ry * ry + rz * rz) : k === 2 ? .9 : k > 5 ? .9 : k === 3 ? .5 : k === 5 ? 1.1 : 3.1) * step), g = piece || k === 5 ? 9.81 : k === 2 ? 1.6 : k === 3 || k === 7 ? .7 : k === 6 ? 1 : 1.5; Ve[a] += rx * dr; Ve[a + 1] += -g * dt + ry * dr; Ve[a + 2] += rz * dr; P[a] += Ve[a] * dt; P[a + 1] += Ve[a + 1] * dt; P[a + 2] += Ve[a + 2] * dt;
        if (k > 5 ? !((i + this.tick) % 6) : (i + this.tick) % 3 === 0) { const h = T.height(P[a], P[a + 2]); if (P[a + 1] < h) {
          if (k === 5) dead = true; else if (!piece) { P[a + 1] = h + (k === 3 || k === 7 ? .05 : .02); Ve[a + 1] = Math.abs(Ve[a + 1]) * .1; if (k !== 3 && k < 6) { Ve[a] *= .7; Ve[a + 2] *= .7; } }
          else if (D[d + 2] < .006) dead = true; else if (this.soft > .4) { dead = true; if (D[d + 2] > .009) this.land?.(P[a], P[a + 2], D[d + 2]); } // it drops into soft snow and leaves a dimple
          else { D[d + 4] = 4; D[d + 1] = D[d] + 1.5 + Rn() * 4; P[a + 1] = h + D[d + 2] * .5; Ve[a] *= .55; Ve[a + 1] = 0; Ve[a + 2] *= .55; } } }
      }
      if (dead) { n--; if (i < n) { for (let q = 0; q < 3; q++) { P[a + q] = P[n * 3 + q]; Ve[a + q] = Ve[n * 3 + q]; } for (let q = 0; q < 6; q++) D[d + q] = D[n * 6 + q]; } i--; continue; }
      const t = D[d] / D[d + 1], j = i * 4, kind = D[d + 4], grain = kind === 1 || kind === 4; A[j] = P[a]; A[j + 1] = P[a + 1]; A[j + 2] = P[a + 2]; A[j + 3] = D[d + 2] * (kind === 4 ? 1 - Math.max(0, t - .8) * 5 : grain ? 1 : 1 + t * (k === 2 ? 4.5 : k === 5 ? 1.8 : 2.6)); B[j] = D[d + 3] * (grain ? 1 : kind === 5 ? 1 - t * t : (1 - t) * (1 - t) * Math.min(1, D[d] * (k === 3 ? 3 : k > 5 ? 3 * smooth(3, 15, Math.hypot(P[a] - cam.position.x, P[a + 2] - cam.position.z)) : 22))); /* banners off a ridge are something to look at, not a fog to ride in */ B[j + 1] = D[d + 5]; B[j + 2] = D[d]; B[j + 3] = grain ? 1 : kind === 5 ? .5 + t * .28 : t * .4; C[j] = Ve[a]; C[j + 1] = Ve[a + 1]; C[j + 2] = Ve[a + 2]; C[j + 3] = grain ? .011 : kind === 3 || kind === 7 ? .09 : kind === 6 ? .16 : kind === 5 ? .03 : 0;
    }
    this.n = n; this.geo.instanceCount = n; this.mesh.visible = n > 0; for (const b of [this.a, this.b, this.c]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * 4); b.needsUpdate = true; }
    this.spray.step(dt, this.floor, this.blow); this.spray.warm = this.warm; this.spray.view(cam);
    this.du.uRes.value.set(this.e.w, this.e.h); if (this.warm > 0) { /* drawn once behind the loading screen, or the first spray stops the picture for a tenth of a second */ this.warm--; this.mesh.visible = true; if (!n) this.geo.instanceCount = 1; }
  }
  // falling snow, seen from where the lens is
  flakes(game, dt, cam) { const a = this.lens ||= { x: 0, y: 0, z: 0 }; this.field = game.wind; game.wind.at(cam.position.x, cam.position.z, Math.max(1.5, Math.min(30, cam.position.y - game.T.ground(cam.position.x, cam.position.z))), a); this.fall.update(game, dt, cam, a, this.snow, this.e.wall || dt, this.warm > 0); }
  clear() { this.n = 0; this.turn.on = false; this.spray.clear(); this.fall.clear(); }
}
