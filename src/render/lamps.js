// What a lamp does to the air at night, and to the eye. Snow and frost in the air light up in the beam of a work light, and whoever stands in the beam throws a shadow through it; a lamp that shines into the lens spreads a soft glare round itself.
// The beam is sampled evenly in the angle seen from the lamp, so that the bright part next to the lens needs no more points than the rest (C. Kulla and M. Fajardo, "Importance Sampling Techniques for Path Tracing in Participating Media", 2012).
import * as THREE from 'three';
import { G, MAX_LAMPS as MAX, MAX_SPOTS, fsq, material, pass, rt } from './shaders.js';
import { LAY } from './wash.js'; import { SPACE } from './temporal.js';
const V = () => new THREE.Vector3();

// How much of a lamp the lens can see is asked once per lamp, at the corners of the picture: a few points of the depth round the lamp
const VERT = /* glsl */`uniform vec4 uLampP[${MAX}], uSpotP[${MAX_SPOTS}], uSpotD[${MAX_SPOTS}]; uniform float uLampN, uSpotN; uniform mat4 uVP; uniform vec2 uLens; uniform vec3 uCam; uniform highp sampler2D uDepth; uniform vec2 uNF; varying vec2 vUv; varying vec4 vA[2], vB[3];
float lin(float z){ return uNF.x*uNF.y/(uNF.y - z*(uNF.y - uNF.x)); }
float seen(vec3 P, float r){ vec4 q = uVP*vec4(P, 1.); if (q.w < .15) return 0.; vec2 u = q.xy/q.w*.5 + .5, e = uLens*r/q.w; float s = 0.;
  for (int k = 0; k < 8; k++){ float a = float(k)*2.399963, b = sqrt((float(k) + .5)/8.); vec2 v = u + e*b*vec2(cos(a), sin(a)); if (v.x < 0. || v.y < 0. || v.x > 1. || v.y > 1.) continue; s += step(q.w - .55, lin(textureLod(uDepth, v, 0.).r)); } return s/8.; }
void main(){ vUv = position.xy*.5 + .5; gl_Position = vec4(position.xy, 0., 1.); float a[8], b[12]; for (int i = 0; i < 8; i++) a[i] = 0.; for (int i = 0; i < 12; i++) b[i] = 0.;
  for (int i = 0; i < ${MAX}; i++) if (float(i) < uLampN) a[i] = seen(uLampP[i].xyz, .10);
  for (int i = 0; i < 12; i++) if (float(i) < uSpotN && dot(uSpotD[i].xyz, uSpotD[i].xyz) > .5 && dot(uCam - uSpotP[i].xyz, uSpotD[i].xyz) > 0.) b[i] = seen(uSpotP[i].xyz, .12);
  vA[0] = vec4(a[0], a[1], a[2], a[3]); vA[1] = vec4(a[4], a[5], a[6], a[7]); vB[0] = vec4(b[0], b[1], b[2], b[3]); vB[1] = vec4(b[4], b[5], b[6], b[7]); vB[2] = vec4(b[8], b[9], b[10], b[11]); }`;
const AIR = /* glsl */`varying vec2 vUv; varying vec4 vA[2], vB[3]; uniform vec4 uLampP[${MAX}], uAir; uniform vec3 uLampC[${MAX}]; uniform float uLampN, uT; uniform mat4 uInv; uniform highp sampler2D uDepth; // uAir: how much light a metre of air scatters, how much it takes away, glare, height of the ground here
float phase(float c){ return .0796*(.35 + .65*.64/pow(1.36 - 1.2*c, 1.5)); } // mostly onward, a little to all sides
float open(int i, vec3 P){ int k = int(uSpotD[i].w + .5) - 1; if (k < 0) return 1.; vec4 q = uSpotM[k]*vec4(P, 1.); if (q.w <= 0.) return 1.; vec3 s = q.xyz/q.w; if (any(greaterThan(abs(s.xy - .5), vec2(.49))) || s.z >= 1.) return 1.; return tap(vec3((s.xy + vec2(float(k & 3), float(k >> 2)))*.25 + vec2(0., .5), s.z)); }
float veil(vec3 r, vec3 to){ float a = max(2. - 2.*dot(r, to), 0.)*3282.8; return 1./(a + .5) + .012/(1. + a*.004); } // glare falls with the square of the angle, in degrees (CIE 146, the plain form)
void main(){ vec4 q = uInv*vec4(vUv*2. - 1., min(textureLod(uDepth, vUv, 0.).r, .9999999)*2. - 1., 1.); vec3 e = q.xyz/q.w - uCam; float Z = length(e), j = fract(52.9829189*fract(dot(gl_FragCoord.xy + uT, vec2(.06711056, .00583715)))); vec3 r = e/Z, c = vec3(0.); Z = min(Z, 120.);
  for (int i = 0; i < MAX_SPOTS; i++){ if (float(i) >= uSpotN) break; if (dot(uSpotD[i].xyz, uSpotD[i].xyz) < .5) continue; vec3 o = uCam - uSpotP[i].xyz; float b = dot(o, r), h2 = max(dot(o, o) - b*b, 0.), R2 = 1.6/uSpotP[i].w;
    if (h2 < R2){ float s = sqrt(R2 - h2), t0 = max(-b - s, .25), t1 = min(-b + s, Z); if (t1 > t0){ float D = sqrt(h2 + 15.7), a = atan((t0 + b)/D), w = atan((t1 + b)/D) - a; vec3 I = vec3(0.);
      for (int k = 0; k < STEPS; k++){ float u = tan(a + w*(float(k) + j)/float(STEPS))*D, t = u - b; vec3 P = uCam + r*t, L, E = spotAt(i, P, L); if (E.g < 1e-3) continue; float puff = .55 + .9*textureLod(uNoise, P.xz*.021 + P.y*vec2(.013, .017) + uTime*vec2(.006, .004), 2.).r; I += E*(h2 + 15.7 + u*u)*phase(dot(L, r))*open(i, P)*puff*exp(-uAir.y*(t + length(uSpotP[i].xyz - P))); }
      c += I*w/D/float(STEPS)*uAir.x; } }
    float v = vB[i >> 2][i & 3]; if (v > 0.){ vec3 L, E = spotAt(i, uCam, L); c += E*v*uAir.z*veil(r, L); } }
  for (int i = 0; i < ${MAX}; i++){ if (float(i) >= uLampN) break; vec3 o = uCam - uLampP[i].xyz; float b = dot(o, r), oo = dot(o, o), h2 = max(oo - b*b, 0.), D = sqrt(h2 + 1.2), w = atan((Z + b)/D) - atan(b/D), m = clamp(-b, 0., Z); vec3 to = normalize(-o - r*max(m - D, 0.)), E = uLampC[i]*uLampP[i].w; // street lamps have no maps: their light fills the air evenly, which can be summed exactly
    c += E*7.*w/D*phase(dot(to, r))*uAir.x*exp(-uAir.y*m) + E*vA[i >> 2][i & 3]*uAir.z*veil(r, -o*inversesqrt(oo))*5./(oo*.14 + 2.2); }
  gl_FragColor = vec4(min(c, vec3(60.)), 1.); }`;

export class Lamps {
  constructor(e) {
    this.e = e; this.heads = []; this.fixed = 0; /* lights before them in the list */ this.snow = 0; const U = v => ({ value: v }), vert = VERT; this.vp = new THREE.Matrix4(); this.mats = {}; this.vert = vert;
    this.u = { uDepth: e.uDepth, uNF: e.uNF, uInv: U(new THREE.Matrix4()), uVP: U(this.vp), uT: U(0), uLens: U(new THREE.Vector2()), uAir: U(new THREE.Vector4()), uLampN: U(0), uLampP: U(Array.from({ length: MAX }, () => new THREE.Vector4())), uLampC: U(Array.from({ length: MAX }, V)) };
    const small = { t: U(null), uDepth: e.uDepth, uNF: e.uNF, uRes: U(new THREE.Vector2(1, 1)), uSmall: U(new THREE.Vector2(1, 1)) }, end = 'if (s.a < .002) discard; gl_FragColor = s; }'; if (!LAY.includes(end)) throw Error('LAY has changed: look at lamps.js');
    this.enc = fsq(SPACE + LAY.replace('uniform', 'uniform sampler2D m; uniform').replace(end, 'vec4 k = texelFetch(m, ivec2(gl_FragCoord.xy), 0); gl_FragColor = vec4(enc(k.rgb + s.rgb), k.a); }'), { ...small, m: U(null) }); // where nothing else is laid over the frame (Medium), its colours are turned for the gathering in the same step (mEnc in temporal.js)
    this.lay = material({ light: false, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vert: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', frag: LAY, uniforms: small });
  }
  mat(n) { return this.mats[n] ||= material({ vert: this.vert, frag: AIR, defines: { STEPS: n }, uniforms: this.u, depthTest: false, depthWrite: false }); }
  // Which street lamps shine: the nearest. The one that is next in line fades as another comes closer, so none is seen to switch. They stand in the list of lights after the lamps that are always there
  pick(cam) {
    const H = this.heads, a = this.fixed, u = this.u, eye = cam.position; if (!H.length) { u.uLampN.value = 0; return; } for (const h of H) h.d = h.p.distanceTo(eye); H.sort((p, q) => p.d - q.d); const n = Math.min(this.e.q.heads ?? MAX, H.length, MAX_SPOTS - a), far = Math.min(H[n]?.d ?? 1e9, 110);
    for (let i = 0; i < n; i++) { const h = H[i], k = 1 - THREE.MathUtils.smoothstep(h.d, far * .72, far); u.uLampP.value[i].set(h.p.x, h.p.y, h.p.z, k); u.uLampC.value[i].copy(h.c); G.uSpotP.value[a + i].set(h.p.x, h.p.y, h.p.z, 1 / 2000); G.uSpotC.value[a + i].set(h.c.x, h.c.y, h.c.z, 0).multiplyScalar(2 * k); G.uSpotD.value[a + i].set(0, 0, 0, 0); } u.uLampN.value = n; G.uSpotN.value = a + n;
  }
  // the light in the air, drawn small, for a picture as big as `to`. False if there is none. spin: the frame's own noise
  draw(r, cam, to, spin) {
    const n = this.e.q.beamAir ?? 4, u = this.u, S = G.uSpotN.value; if (!n || !S) return false;
    const fog = G.uFog.value.x; u.uAir.value.set(.0024 + fog * .7 + this.snow * .012, fog + this.snow * .004, .23, 0); u.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.uT.value = spin; u.uLens.value.set(cam.projectionMatrix.elements[0], cam.projectionMatrix.elements[5]).multiplyScalar(.5);
    const w = Math.max(8, to.width >> 2), h = Math.max(8, to.height >> 2), l = this.lay.uniforms; if (this.low?.width !== w || this.low.height !== h) { this.low?.dispose(); this.low = rt(w, h); l.t.value = this.low.texture; l.uSmall.value.set(w, h); } l.uRes.value.set(to.width, to.height);
    pass(r, this.mat(n), this.low); return true;
  }
  // adds it to the picture, before the frames are gathered
  add(r, to) { const ac = r.autoClear; r.autoClear = false; pass(r, this.lay, to); r.autoClear = ac; }
}
