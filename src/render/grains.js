// The grains a board throws, tens of thousands at a time. What leaves the edge is not smoke but broken snow: crumbs as small as sugar, each on a way of its own, and between them a haze of what is finer still (spray.js).
// The processor only says where and when a jet of them leaves the board and how fast. Where each grain of it is by now follows from that alone, so the graphics card works it out in every picture and nothing has to be kept or moved:
// a grain slows down in the air and sinks, and both have an exact answer for any moment. That is also why a replay can stand still, run slowly or be photographed 256 times with every grain in its place.
// The grains of a jet leave together but not equally fast. The quick ones pull ahead, and what you see is a thread that tears; hundreds of threads side by side are the fan of a turn.
import * as THREE from 'three';
import { material, lightUniforms, COMMON } from './shaders.js';
import { LIGHT_V } from './treeLight.js';
import { SHADE } from './spray.js';
import { CALM } from '../spray.js';
export const EACH = 32, JETS = 8192; // grains to a jet, and jets in the air at most
export const FLY = { hold: [1.1, 4.6], sink: .4 }; // hold: what the air takes of a grain's speed, per second, for a coarse one and for one as fine as flour. sink: how fast flour comes down, m/s. A coarse grain simply falls

// where a grain is t seconds after it left, and how fast: the same sum as in the shader. fine: 0-1
export function flown(vx, vy, t, fine, o = {}) { const [a, b] = FLY.hold, k = a + (b - a) * fine, e = Math.exp(-k * t), w = -(9.81 / k + (FLY.sink - 9.81 / k) * fine * fine); o.x = vx * (1 - e) / k; o.y = w * t + (vy - w) * (1 - e) / k; o.vy = w + (vy - w) * e; return o; }

// how much sun reaches a grain, per corner. Needs LIGHT_V
export const SUN_AT = /* glsl */`
float tapAt(vec3 P, inout float ins){ for (int i = 0; i < 4; i++){ if (i >= uShN) break; vec3 s = (uShM[i]*vec4(P, 1.)).xyz; vec2 b = abs(s.xy - .5); if (max(b.x, b.y) < .485 && s.z < 1. && s.z > 0.){ ins = 1.; return tap(vec3(vec2(float(i & 1), float(i >> 1))*.5 + s.xy*.5, s.z - .0004*float(i + 1))); } } return 1.; }
float sunAt(vec3 P){ float ins = 0., far, c = tapAt(P, ins); if (c < .95){ vec3 u = normalize(vec3(uSun.z, 1e-4, -uSun.x))*.3, w = cross(uSun, u); c += (1. - c)*.28*(tapAt(P + u, ins) + tapAt(P - u, ins) + tapAt(P + w, ins)); } // a narrow shadow runs through a cloud that shines into it from both sides. Without that, the grains behind a boot were dark specks in bright snow. In the wide shade of a tree nothing shines
  if (inPlay(P.xz)){ vec4 f = fieldQ(playUV(P.xz), vec2(1.)); far = mix(min(f.r, f.g), f.g, ins); } else far = textureLod(uMidN, (P.xz - uAt)/8192. + .5, 0.).b; if (uSun.y < .3) gRed = exp(uLow*clamp(P.y - uFog.z, -2500., 2500.)); return mix(.18, 1., c)*far*cloudShade(P); }
`;

export class Grains {
  constructor(engine, lit, see) {
    this.e = engine; this.most = JETS; this.film = 0; this.shut = 1 / 450; const g = this.geo = new THREE.InstancedBufferGeometry(), P = []; for (let i = 0; i < EACH; i++) P.push(0, 2, i, -1.7321, -1, i, 1.7321, -1, i); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); // one triangle round each grain: they are so small that a second one would only be more corners
    const at = k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(JETS * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.a = at('iA'); this.b = at('iB'); this.c = at('iC'); g.instanceCount = 0; this.free = new Int16Array(JETS);
    const u = this.u = { uDepth: engine.uDepth, uNF: engine.uNF, uRes: { value: new THREE.Vector2(1, 1) }, uSee: see.uSee, uMove: see.uMove, uAir: { value: new THREE.Vector3() }, uT: { value: 0 }, uShut: { value: 1 / 450 }, uFilm: { value: 0 }, ...lit };
    this.mat = material({ light: false, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...lightUniforms(), ...u },
      vert: `attribute vec4 iA, iB, iC; ${COMMON}${LIGHT_V}${SHADE}${SUN_AT} // iA: where a jet leaves, and when. iB: how fast its quickest grains are, and how far the others stray, m/s. iC: how large a grain is (radius, m), how fine the snow, how long you can see it (s), a number of its own
      uniform highp sampler2D uDepth; uniform vec3 uSee, uMove, uAir; uniform vec2 uRes, uNF; uniform float uT, uShut, uFilm; varying vec2 q; varying vec4 vC; varying vec3 vS;
      uvec4 stir(uvec4 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.w; v.y += v.z*v.x; v.z += v.x*v.y; v.w += v.y*v.z; v ^= v >> 16u; v.x += v.y*v.w; v.y += v.z*v.x; v.z += v.x*v.y; v.w += v.y*v.z; return v; } // four new numbers out of four (pcg4d, M. Jarzynski and M. Olano 2020)
      void main(){ gl_Position = vec4(2., 2., 2., 1.); q = position.xy; vC = vec4(0.); vS = vec3(1., 0., 0.); float t = uT - iA.w; if (t < 0. || t > iC.z) return;
        uvec4 h = stir(uvec4(uint(position.z), uint(iC.w*16777216.), 7u, 11u)); vec4 a = vec4(h)/4294967296.; h = stir(h); vec4 b = vec4(h)/4294967296.; h = stir(h); vec4 c = vec4(h)/4294967296.; float life = iC.z*(.55 + .45*a.w); if (t > life) return;
        float big = pow(a.x, 16.), r = iC.x*(.55 + .65*a.y + 2.2*big), fine = clamp(iC.y + (a.y - .5)*.8 - big*.6, 0., 1.); // most are small, a few are not, and those fly furthest
        vec3 v = iB.xyz*mix(.30, 1.05, pow(a.z, .8)) + (b.xyz + c.xyz - 1.)*iB.w; float k = mix(${FLY.hold[0].toFixed(2)}, ${FLY.hold[1].toFixed(2)}, fine), e = exp(-k*t); vec3 w = vec3(uAir.x, 0., uAir.z)*mix(.15, .5, fine) - vec3(0., mix(9.81/k, ${FLY.sink.toFixed(2)}, fine*fine), 0.), p = iA.xyz + w*t + (v - w)*(1. - e)/k, s = w + (v - w)*e;
        p += fine*min(t*1.4, 1.)*.13*(sin(p.zxy*2.7 + vec3(0., 2., 4.) + uT*1.7) + .5*sin(p.yzx*6.1 + vec3(1., 3., 5.) - uT*2.9)); // eddies take the fine ones along: neighbours together
        vec4 m = viewMatrix*vec4(p, 1.); float z = -m.z; if (z < .2) return; vec4 g = projectionMatrix*m; vec2 at = g.xy/g.w; if (max(abs(at.x), abs(at.y)) > 1.06) return; float d = textureLod(uDepth, at*.5 + .5, 0.).r; if (uNF.x*uNF.y/(uNF.y - d*(uNF.y - uNF.x)) < z - .02) return;
        vec2 F = vec2(projectionMatrix[0][0]*uRes.x, projectionMatrix[1][1]*uRes.y)*.5/z; float px = r*F.y, hw = max(px + .5, 1.05), A = min(1., 1.5*px/hw)*smoothstep(1., .6, t/life)*mix(.3, 1., smoothstep(0., .22, t))*smoothstep(.6, 3.2, z); // F: pixels to a metre at that distance. A grain smaller than a pixel is fainter than one that fills it, but it stands for all those that are not drawn. Fresh off the edge they are too close together to be told apart, and the haze shows them all: one by one they were white specks round the boots
        { vec3 y = uSee - uCam, o = p - uCam; float l = max(length(y), .01), f = dot(o, y)/l; A *= 1. - mix(.65, .25, uFilm)*smoothstep(1.1, .3, length(o - y*(f/l)))*smoothstep(l + .1, l - .6, f); } if (A < .012) return; // the rider stays visible in it
        vec3 vv = mat3(viewMatrix)*(s - uMove)*uShut; vec2 j = (vv.xy - m.xy*(vv.z/m.z))*F; float l = length(j), hl = hw + .5*min(l, 7.); vec2 ax = l > .01 ? j/l : vec2(0., 1.), o = ax*q.y*hl + vec2(-ax.y, ax.x)*q.x*hw; A *= pow(hw/hl, .55); gl_Position = vec4(at + o*2./uRes, 0., 1.); // drawn out by the way it goes while the shutter is open, against the camera and not against the snow
        // a crumb with one side to the sun and one to the sky, turning over. Which side you see is chance, and that is what makes a spray look like grains
        vec3 V = normalize(p - uCam), n = normalize(b.wxy*2. - 1. - V*.75), L; float mu = max(dot(V, uSun), 0.), tau = inFront(p)*.7, lit = sat(dot(n, uSun)*.34 + .66), thr = .50*exp(-tau*1.1) + .32*exp(-tau*.32) + .18*exp(-tau*.07), dull = smoothstep(.5, .8, uCloud), sv = sunAt(p); vec4 gi = giAt(p);
        float wink = pow(.5 + .5*sin(t*mix(9., 46., c.w) + b.w*6.28), 20.)*step(.55, a.w); // ice is all small mirrors: as a grain turns over, it flashes
        L = uSunCol*gRed*sv/PI*(lit*1.12*thr + (fine*(.12 + .45*mu*mu*mu + 1.5*pow(mu, 12.)) + 2.2*wink)*exp(-tau*.9)) + (gi.rgb*.62 + shAmb(n)*.42)*mix(mix(.62, 1.12, dull), 1. + .24*dull, exp(-tau*.22))*(.84 + .16*n.y);
        if (uSpotN > .5){ L *= vec3(.20, .24, .34); for (int i = 0; i < MAX_SPOTS; i++){ if (float(i) >= uSpotN) break; vec3 l, E = spotAt(i, p, l); float m = max(dot(V, l), 0.); L += E/PI*(sat(dot(n, l)*.34 + .66)*1.12 + fine*(.12 + .45*m*m*m + 1.5*pow(m, 12.)) + 2.2*wink); } } // at night the lamps are the sun
        vC = vec4(applyFog(vec3(.93, .95, .98)*L, p), A); vec2 sd = (mat3(viewMatrix)*uSun).xy; vS = vec3(hw, a.y, dot(o/hw, sd)); }`,
      frag: `uniform sampler2D uNoise; varying vec2 q; varying vec4 vC; varying vec3 vS; void main(){ float r = length(q); if (vS.x > 1.8){ float w = atan(q.y, q.x) + vS.y*40.; r *= 1.12 + .16*sin(w*3.) + .12*sin(w*5. + vS.y*90.); } if (r > 1.) discard; float a = vC.a*smoothstep(1., max(0., 1. - max(1.6, vS.x*.6)/vS.x), r); if (a < .003) discard; gl_FragColor = vec4(vC.rgb*(1. + .30*vS.z*smoothstep(1.5, 4., vS.x))*a, a); }` });
    const m = this.mesh = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.visible = false; engine.fxScene.add(m); this.clear();
  }
  // as many jets as last from one end of their life to the other when the board throws all it can (Fx.rider)
  quality(q) { const k = q.particles ?? 1, n = Math.max(64, Math.min(JETS, Math.ceil(9000 * CALM.bits * Math.max(k, k ** .7)))); if (n !== this.most) { this.most = n; this.clear(); } }
  clear() { this.time = this.n = this.gaps = 0; this.lo = JETS; this.hi = -1; } // n: how many places the card goes through. gaps: how many of them are free. lo, hi: between which ones something is new
  // at: when it left, on this clock. open: m/s, fine: 0-1, life: s
  add(x, y, z, vx, vy, vz, at, open, size, fine, life) {
    if (!this.gaps && this.n >= this.most) return; // rather a few less than one that goes out like a light
    const A = this.a.array, B = this.b.array, C = this.c.array, i = this.gaps ? this.free[--this.gaps] : this.n++, j = i * 4;
    A[j] = x; A[j + 1] = y; A[j + 2] = z; A[j + 3] = at; B[j] = vx; B[j + 1] = vy; B[j + 2] = vz; B[j + 3] = open; C[j] = size; C[j + 1] = fine; C[j + 2] = life; C[j + 3] = Math.random(); this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i);
  }
  step(dt, wind) {
    const A = this.a.array, C = this.c.array, t = this.time += dt; this.gaps = 0; for (let i = this.n - 1; i >= 0; i--) if (A[i * 4 + 3] + C[i * 4 + 2] <= t) { if (i === this.n - 1) this.n--; else this.free[this.gaps++] = i; } // from the top down, so that the lowest place is taken first and the card has no more to go through than there is
    if (!this.n) this.clear(); this.u.uAir.value.copy(wind); if (dt > 0) this.u.uShut.value = this.shut * Math.min(1, dt / (this.e.wall || dt)); // the clock starts again whenever the air is clear, so its numbers stay small and exact. In slow motion the shutter is open for a shorter time, as it is in a camera that takes more pictures
  }
  view(warm) {
    if (this.hi >= 0) { for (const b of [this.a, this.b, this.c]) { b.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); b.needsUpdate = true; } this.lo = JETS; this.hi = -1; }
    const u = this.u; this.mesh.visible = this.n > 0 || warm; this.geo.instanceCount = Math.max(warm ? 1 : 0, this.n); u.uT.value = this.time; u.uFilm.value = this.film;
  }
}
