// The storm a rotor makes over snow. The stream comes down through the disc, turns on the ground and runs outward in a layer less than a metre thick, about twice as fast as it came down; at its front it rolls up and throws the snow it carries into the air.
// Speeds and heights of that layer after the outwash measurements collected in NASA/TM 2016-0006428: strongest between 1.5 and 1.8 rotor radii, fast layer .15 radii thick, dying out beyond 2.6 radii.
// The cloud is a real volume, marched at a fraction of the picture's size and laid over it by depth, so that it hides what stands in it, lets the sun through where it is thin and carries the shadow of the machine. The noise in it is that of the clouds in the sky,
// carried along by the flow in two copies that take turns (flow maps, A. Vlachos, "Water Flow in Portal 2", 2010).
import * as THREE from 'three';
import { G, material, pass, rt } from './shaders.js';
import { clamp, lerp, smooth, damp, noise } from '../util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PN = 48, STEP = 1.5, R0 = 5.345, Rn = Math.random, VERT = 'varying vec2 vUv; void main(){ vUv = position.xy*.5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

const MARCH = /* glsl */`varying vec2 vUv; uniform highp sampler2D uDepth, uPatch; uniform highp sampler3D uVol; uniform mat4 uInv; uniform vec2 uNF; uniform vec4 uRing, uForm, uTwo; uniform vec3 uSeedA, uSeedB, uBox, uPatchO, uDrift;
// uRing: middle and how much snow is in the air. uForm: how far out the front is, how high it stands, metres the snow travels in one turn of the noise, how much is still being torn up
float lin(float z){ return uNF.x*uNF.y/(uNF.y - z*(uNF.y - uNF.x)); }
float oneTap(vec3 P){ for (int c = 0; c < 4; c++){ if (c >= uShN) break; vec3 s = (uShM[c]*vec4(P, 1.)).xyz; vec2 q = abs(s.xy - .5); if (max(q.x, q.y) < .485 && s.z < 1. && s.z > 0.) return tap(vec3(vec2(float(c & 1), float(c >> 1))*.5 + s.xy*.5, s.z - .0004*float(c + 1))); } return 1.; }
float R1; // front of the cloud in this direction
float form(vec3 p, out float h, out float r, out vec2 u){ vec2 d = p.xz - uRing.xz; r = length(d) + 1e-3; u = d/r; h = p.y - uPatchO.z - textureLod(uPatch, (p.xz - uPatchO.xy)*${(1 / PN / STEP).toFixed(6)} + .5, 0.).r;
  float R = R1, H = uForm.y, a = max(h, 0.), sheet = smoothstep(1.2, 4.2, r)*smoothstep(R + 5., R*.68, r)*exp(-a/(.18 + .042*r)), q = (r - R)/(2.6 + .16*R), y = (h - H*.28)/(H*.48), roll = exp(-q*q*1.8 - y*y*2.2)*smoothstep(2.2, 5.5, r); return (sheet*uForm.w*.72 + roll*.58)*(h < 0. ? exp(h*1.2) : 1.); }
vec3 flow(float h, float r, vec2 u){ float a = (r - R1)/5., b = (h - uForm.y*.38)/(uForm.y*.55), k = 1./(1. + a*a + b*b); return vec3(u.x, 0., u.y)*(mix(-b*.9*k, 1., exp(-max(h, 0.)*.55)) + .15) + vec3(0., a*k*1.1 + .10*k, 0.); } // along the ground outward, up at the front, back in over the top
float grain(vec3 p, vec3 f, float fine){ vec3 a = p - f*(uTwo.x - .5) + uSeedA, b = p - f*(uTwo.z - .5) + uSeedB; vec3 s = vec3(1., 1.25, 1.);
  float n = uTwo.y*textureLod(uVol, a*s/11., 0.).r + uTwo.w*textureLod(uVol, b*s/11., 0.).r; if (fine > 0.) n = n*.62 + .38*(uTwo.y*textureLod(uVol, a*s/3.7, 0.).g + uTwo.w*textureLod(uVol, b*s/3.7, 0.).g)*1.25; return n; }
void main(){ vec4 q = uInv*vec4(vUv*2. - 1., 1., 1.); vec3 D = q.xyz/q.w - uCam; vec4 m = uInv*vec4(0., 0., 1., 1.); vec3 ax = normalize(m.xyz/m.w - uCam); D = normalize(D); float z = lin(min(textureLod(uDepth, vUv, 0.).r, .999999))/max(dot(D, ax), .05); gl_FragColor = vec4(0.);
  vec2 o = uCam.xz - uRing.xz; float A = max(dot(D.xz, D.xz), 1e-6), B = dot(o, D.xz), C = dot(o, o) - uBox.x*uBox.x, E = B*B - A*C; if (E <= 0.) return; E = sqrt(E); float t0 = max((-B - E)/A, .05), t1 = min((-B + E)/A, z), top = uRing.y + uBox.y, e = (top - uCam.y)/(abs(D.y) < 1e-4 ? 1e-4 : D.y);
  if (D.y < 0.) t0 = max(t0, uCam.y > top ? e : 0.); else { if (uCam.y > top) return; t1 = min(t1, e); } if (t1 <= t0) return;
  vec3 mid = vec3(uRing.x, uRing.y + 1.5, uRing.z); float far = 1.; if (inPlay(mid.xz)){ vec4 g = fieldQ(playUV(mid.xz), vec2(1.)); far = min(g.r, g.g); } else far = textureLod(uMidN, (mid.xz - uAt)/8192. + .5, 0.).b; if (uSun.y < .3) gRed = exp(uLow*clamp(mid.y - uFog.z, -2500., 2500.)); far *= cloudShade(mid);
  float mu = dot(D, uSun), ph = .30 + .10*mu*mu + 1.05*pow(sat(mu), 6.) + 2.2*pow(sat(mu), 40.), back = .42; vec3 up = shAmb(vec3(0., 1., 0.)), sun = uSunCol*gRed*far, low = giAt(mid).rgb;
  float st = (t1 - t0)/float(STEPS), j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), T = 1., tz = 0., tw = 0.; vec3 c = vec3(0.);
  for (int i = 0; i < STEPS; i++){ float t = t0 + st*(float(i) + j); vec3 p = uCam + D*t; float h, r; vec2 u = normalize(p.xz - uRing.xz); R1 = uForm.x*(.80 + .55*textureLod(uVol, vec3(u*.31, uDrift.y), 0.).r); float b = form(p, h, r, u); if (b < .015) continue;
    vec3 s = p - uDrift, f = flow(h, r, u)*uForm.z; float n = grain(s, f, 1.), d = b*smoothstep(.64 - .48*b, 1.02 - .45*b, n); d *= smoothstep(1.3, 3.6, t); if (d < .004) continue;
    float h1, r1; vec2 u1; vec3 p1 = p + uSun*1.1; float d1 = form(p1, h1, r1, u1)*smoothstep(.20, .75, grain(p1 - uDrift, f, 0.)), d2 = form(p + uSun*3.4, h1, r1, u1), k = (d*.45 + d1*1.5 + d2*2.6)*uRing.w, shade = .62*exp(-k*1.25) + .38*exp(-k*.30);
    float sv = oneTap(p); vec3 L = sun*sv*shade*(ph*mix(1., .75, shade) + back*.5) + (up*(.42 + .38*sat(h/uForm.y)) + low*.40)*(.72 + .28*exp(-k)); float a = 1. - exp(-d*uRing.w*st); c += T*a*L; tz += T*a*t; tw += T*a; T *= 1. - a; if (T < .02) break; }
  if (tw < .003) return; c = applyFog(c/tw, uCam + D*(tz/tw))*tw; gl_FragColor = vec4(c, 1. - T); }`;
// lays a small picture over the big one: of the points round about, those count that are as far away as what is drawn here
export const LAY = /* glsl */`uniform sampler2D t; uniform highp sampler2D uDepth; uniform vec2 uNF, uRes, uSmall; float lin(float z){ return uNF.x*uNF.y/(uNF.y - z*(uNF.y - uNF.x)); }
void main(){ vec2 uv = gl_FragCoord.xy/uRes, p = uv*uSmall - .5, i = floor(p), f = p - i; float z = lin(textureLod(uDepth, uv, 0.).r), w = 0.; vec4 s = vec4(0.);
  for (int k = -1; k < 3; k++) for (int l = -1; l < 3; l++){ vec2 o = vec2(float(l), float(k)), q = clamp(i + o, vec2(0.), uSmall - 1.), e = abs(o - f); float g = max(0., 1. - e.x*.5)*max(0., 1. - e.y*.5), y = lin(textureLod(uDepth, (q + .5)/uSmall, 0.).r); g *= 1./(.03 + abs(y - z)/min(y, z)); s += texelFetch(t, ivec2(q), 0)*g; w += g; }
  s /= w; if (s.a < .002) discard; gl_FragColor = s; }`;

export class Wash {
  constructor(engine, sky) {
    this.e = engine; this.sky = sky; const U = v => ({ value: v }), W4 = () => new THREE.Vector4(); this.amt = 0; this.loose = 1; this.R = 7; this.H = 2; this.U = 0; this.power = 0; this.c = V(); this.ph = 0; this.cyc = 0; this.half = 0; this.tmp = V(); this.dir = V(); this.t = 0;
    const d = this.patch = new THREE.DataTexture(new Uint16Array(PN * PN), PN, PN, THREE.RedFormat, THREE.HalfFloatType); d.minFilter = d.magFilter = THREE.LinearFilter; this.row = PN; this.at0 = V(1e9); this.low = null;
    const u = this.u = { uDepth: engine.uDepth, uNF: engine.uNF, uPatch: U(d), uVol: U(null), uInv: U(new THREE.Matrix4()), uRing: U(W4()), uForm: U(W4()), uTwo: U(W4()), uSeedA: U(V()), uSeedB: U(V(3, 1, 5)), uBox: U(V()), uPatchO: U(V()), uDrift: U(V()) }; this.march = {}; this.steps = 0;
    this.lay = material({ light: false, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vert: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', frag: LAY, uniforms: { t: U(null), uDepth: engine.uDepth, uNF: engine.uNF, uRes: U(new THREE.Vector2(1, 1)), uSmall: U(new THREE.Vector2(1, 1)) } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const m = this.mesh = new THREE.Mesh(g, this.lay); m.frustumCulled = false; m.visible = false; m.renderOrder = -1; m.onBeforeRender = (r, s, cam) => this.draw(r, cam); engine.fxScene.add(m);
  }
  // heights under the cloud, relative to the middle: where the ground falls away steeply the snow shoots out over the edge before it sinks. A few rows a picture
  survey(T, all) {
    const a = this.patch.image.data, o = this.at0, c = this.c; if (Math.hypot(o.x - c.x, o.z - c.z) > 7 && this.row >= PN) { this.next = { x: c.x, z: c.z, y: T.height(c.x, c.z) }; this.row = 0; this.buf ||= new Uint16Array(PN * PN); } if (this.row >= PN) return; const n = this.next, to = all ? PN : Math.min(PN, this.row + 4);
    for (; this.row < to; this.row++) for (let i = 0; i < PN; i++) { const x = (i + .5 - PN / 2) * STEP, z = (this.row + .5 - PN / 2) * STEP, r = Math.hypot(x, z), h = T.height(n.x + x, n.z + z) - n.y; this.buf[this.row * PN + i] = THREE.DataUtils.toHalfFloat(Math.max(h, -.42 * Math.max(0, r - 5))); }
    if (this.row >= PN) { a.set(this.buf); this.patch.needsUpdate = true; o.set(n.x, n.y, n.z); this.u.uPatchO.value.set(n.x, n.z, n.y); }
  }
  // h: the machine (heli.js). What the rotor does to the snow now, and what of it still hangs in the air
  step(dt, T, h, wind, powder = .8) {
    this.t += dt; const on = h?.live, v = on ? Math.hypot(h.v.x - wind.x, h.v.z - wind.z) : 0, k = on ? Math.sqrt(Math.max(0, h.T / 19620)) * h.spin * (1 - smooth(5, 26, h.agl)) * (1 - smooth(5, 15, v)) : 0; this.power = damp(this.power, k, 5, dt); this.heli = on ? h : null; if (on) this.dir.copy(h.p);
    if (on && k > .02) { const f = 1 - Math.exp(-dt * 1.6), lag = clamp(h.agl * .05, 0, .8), x = h.p.x - h.v.x * lag, z = h.p.z - h.v.z * lag; if (this.amt < .01 || Math.hypot(x - this.c.x, z - this.c.z) > 40) this.c.set(x, 0, z); this.c.x += (x - this.c.x) * f; this.c.z += (z - this.c.z) * f; } else { this.c.x += wind.x * dt * .55; this.c.z += wind.z * dt * .55; }
    if (this.amt < .004 && k < .02) { this.amt = 0; this.mesh.visible = false; return; } this.c.y = T.height(this.c.x, this.c.z); this.survey(T, this.at0.x > 1e8);
    // the loose snow is soon gone: what flies depends on how much is left and on how hard it blows
    const blow = smooth(.30, 1.05, this.power), want = blow * (.22 + .78 * this.loose) * lerp(.35, 1, powder); this.loose = clamp(this.loose - blow * dt * .075 + (1 - blow) * dt * .005, .10, 1); this.amt += (want - this.amt) * (1 - Math.exp(-dt / (want > this.amt ? .45 : 1.05)));
    this.U = damp(this.U, 19 * this.power, this.power * 19 > this.U ? 4 : 1.3, dt); this.R = Math.min(13, this.R + (lerp(6.2, 10.2, this.power) - this.R) * (1 - Math.exp(-dt * 1.2)) * (k > .15 ? 1 : 0) + (k > .15 ? 0 : this.U * .10 * dt)); this.H = damp(this.H, k > .15 ? lerp(.95, 1.85, blow) : 2.1, k > .15 ? 1.8 : .8, dt);
    this.ph += dt / lerp(1.5, .62, smooth(0, 8, this.U)); const a = this.ph % 1, b = (this.ph + .5) % 1, u = this.u, ca = Math.floor(this.ph), cb = Math.floor(this.ph + .5); if (ca !== this.cyc) { this.cyc = ca; u.uSeedA.value.set(Rn() * 11, Rn() * 11, Rn() * 11); } if (cb !== this.half) { this.half = cb; u.uSeedB.value.set(Rn() * 11, Rn() * 11, Rn() * 11); }
    u.uTwo.value.set(a, 1 - Math.abs(2 * a - 1), b, 1 - Math.abs(2 * b - 1)); u.uDrift.value.x += wind.x * dt * .5; u.uDrift.value.z += wind.z * dt * .5; u.uDrift.value.y += dt * .05; u.uRing.value.set(this.c.x, this.c.y, this.c.z, this.amt * .26); u.uForm.value.set(this.R, this.H, this.U * .62, smooth(.1, .8, this.power)); u.uBox.value.set(Math.min(26, this.R * 1.3 + 6), this.H * 1.8 + .8, 0); this.mesh.visible = this.amt > .006 && (this.e.q.wash ?? 14) > 0;
  }
  // grains and tufts that race past the lens
  grains(dt, T, fx, near) {
    if (this.power < .2 || this.amt < .05) return; const n = fx.rate('wash', 115 * this.amt, dt), c = this.c, o = this.tmp; for (let i = 0; i < n; i++) { const a = Rn() * 6.283, r = 2.2 + 8.5 * Math.sqrt(Rn()), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, y = T.height(x, z), k = Rn(); if (near && (x - near.x) ** 2 + (z - near.z) ** 2 > 900) continue; this.at(x, y + .25, z, o); const s = .45 + .5 * Rn(); if (k < .65) fx.add(x, y + .04 + Rn() * .20, z, o.x * s, .15 + Rn() * 1.1, o.z * s, .45 + Rn() * .6, .003 + Rn() ** 4 * .010, .9, 1); else if (k < .88) fx.add(x, y + .05, z, o.x * s, .08 + Rn() * .65, o.z * s, .45 + Rn() * .45, .07 + Rn() * .13, .75, 5); else fx.add(x, y + .08, z, o.x * .75, .08, o.z * .75, .55 + Rn() * .5, .18 + Rn() * .28, .08, 3); }
  }
  // the air's speed at a place because of the rotor, without the wind of the day
  at(x, y, z, out) {
    const p = this.power; out.set(0, 0, 0); if (p < .02) return out; const h = this.heli, cx = h ? h.p.x : this.c.x, cz = h ? h.p.z : this.c.z, dx = x - cx, dz = z - cz, r = Math.hypot(dx, dz) + 1e-3, q = r / R0; if (q > 6) return out; const hh = Math.max(0, y - this.c.y - (h ? h.p.y - this.c.y - h.agl : 0)), un = q < 1.6 ? q / 1.6 : q < 2 ? 1 : Math.pow(2 / q, 1.7), lay = Math.exp(-Math.max(0, hh - .5) / (.9 + .25 * r)), s = 18.5 * p * un * lay * (.72 + .56 * (.5 + .5 * noise(this.t * 3.1 + dx * .4, dz * .4)) + .18 * noise(this.t * 9.7, r * .8)), w = -9.9 * p * (1 - smooth(.8, 1.15, q)) * smooth(.2, 2.2, hh);
    return out.set(dx / r * s, w, dz / r * s);
  }
  mat(N) { return this.march[N] ||= material({ vert: VERT, frag: MARCH, defines: { STEPS: N }, uniforms: this.u, depthTest: false, depthWrite: false }); }
  // rendered from inside the pass that draws the snow in the air, when the depth of this picture is known
  draw(r, cam) {
    const q = this.e.q, N = q.wash ?? 14; if (!N || !this.sky.vol?.texture) return; const div = q.washRes || 3, src = r.getRenderTarget(), w = Math.max(8, Math.round(src.width / div)), h = Math.max(8, Math.round(src.height / div)), u = this.u; if (!this.low || this.low.width !== w || this.low.height !== h) { this.low?.dispose(); this.low = rt(w, h); this.lay.uniforms.t.value = this.low.texture; this.lay.uniforms.uSmall.value.set(w, h); }
    const m = this.mat(N); u.uVol.value = this.sky.vol.texture; u.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); pass(r, m, this.low); r.setRenderTarget(src);
  }
  clear() { this.amt = this.power = this.U = 0; this.loose = 1; this.mesh.visible = false; }
}
