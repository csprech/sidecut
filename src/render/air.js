// Clear air: how sunlight gets through it and how it scatters. Two small tables, then a picture of the upper half of the sky.
// After S. Hillaire, "A Scalable and Production Ready Sky and Atmosphere Rendering Technique" (2020), with the Earth's figures from Bruneton and Neyret (2008).
import * as THREE from 'three';
import { fsq, pass, rt } from './shaders.js';
const Re = 6360e3, Ra = 6460e3, bR = [5.802e-6, 13.558e-6, 33.1e-6], bO = [.65e-6, 1.881e-6, .085e-6], bM = 4.44e-6;
export const SUN = 22; // sunlight above the air, in the game's own unit

// Desert dust (env.dust, 0 to 1) turns the haze into something else: it reaches three times as high, takes a little more blue than red, and gives back most of the red and only half of the blue (scattering share of Saharan dust .97, .90, .74 at 620, 550 and 460 nm, a strong case)
const DUST = [1, 1.02, 1.07];
// what is left of white sunlight at `alt` metres when the sun stands at height sin = y (without the shadow of the ground)
export function sunThrough(y, alt, haze, dust = 0) {
  const r = Re + alt, b = r * y, L = -b + Math.sqrt(b * b + (Ra - r) * (Ra + r)), od = [0, 0, 0], n = 48; let t = 0;
  for (let i = 0; i < n; i++) { const t1 = L * ((i + 1) / n) ** 2, s = t1 - t, m = (t + t1) / 2, h = Math.max(0, Math.sqrt(r * r + m * m + 2 * b * m) - Re); t = t1; od[0] += Math.exp(-h / 8000) * s; od[1] += Math.exp(-h / (1200 + 2400 * dust)) * haze * s; od[2] += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * s; }
  return bR.map((k, i) => Math.exp(-(k * od[0] + bM * (1 + (DUST[i] - 1) * dust) * od[1] + bO[i] * od[2])));
}
// The fog on the land takes the colour of the low sky and makes it redder, because clean air is still thin in red there (applyFog). Dust is thick in every colour: this takes that back, so land and sky meet without an edge
export function fogTint(alt, haze, dust = 0) { if (!dust) return [1, 1, 1]; const H = 1200 + 2400 * dust, q = bM * haze * Math.sqrt(Math.PI / 2 * Re * H) * Math.exp(-alt / H); return [.715, 1.67, 4.08].map(v => { const f = v * Math.exp(alt * -1.25e-4); return ((1 - Math.exp(-f)) / (1 - Math.exp(-f - q))) ** .55; }); }
// pictures of the upper sky are squeezed towards the horizon, where all the detail is
export const UP = /* glsl */`vec2 upUV(vec3 d){ return vec2(atan(d.z, d.x)/6.2831853 + .5, sqrt(max(asin(clamp(d.y, 0., 1.)), 0.)/1.5707963)); } vec3 upDir(vec2 uv){ float ph = (uv.x - .5)*6.2831853, th = uv.y*uv.y*1.5707963; return vec3(cos(th)*cos(ph), sin(th), cos(th)*sin(ph)); }\n`;
const BASE = /* glsl */`
uniform float uHaze, uDust; const float Re = 6360e3, Ra = 6460e3; const vec3 bR = vec3(5.802e-6, 13.558e-6, 33.1e-6), bO = vec3(.65e-6, 1.881e-6, .085e-6);
#define bS (3.996e-6*mix(vec3(1.), vec3(1.078, 1.020, .880), uDust))
#define bM (4.44e-6*mix(vec3(1.), vec3(1., 1.02, 1.07), uDust))
vec3 dens(float h){ return vec3(exp(-h/8000.), exp(-h/(1200. + 2400.*uDust))*uHaze, max(0., 1. - abs(h - 25000.)/15000.)); } vec3 ext(vec3 k){ return bR*k.x + bM*k.y + bO*k.z; }
float far(float r, float mu){ float b = r*mu; return -b + sqrt(max(0., b*b + (Ra - r)*(Ra + r))); }
float ground(float r, float mu){ float b = r*mu, d = b*b - (r - Re)*(r + Re); return d < 0. || mu > 0. ? -1. : -b - sqrt(d); }\n`;
const LOOK = /* glsl */`
uniform sampler2D uTr, uMs; vec3 trans(float h, float mu){ float r = Re + h, H = sqrt((Ra - Re)*(Ra + Re)), p = sqrt(max(0., h*(r + Re))), d = far(r, mu), a = Ra - r; return textureLod(uTr, (vec2((d - a)/max(p + H - a, 1.), p/H)*vec2(255., 63.) + .5)/vec2(256., 64.), 0.).rgb; }
vec3 toSun(float h, float mu){ float c = Re/(Re + h), k = -sqrt(max(0., 1. - c*c)); return trans(h, mu)*smoothstep(k - .005, k + .005, mu); }\n`;

export class Air {
  constructor(r, uSun, uHaze, uDust = { value: 0 }) {
    this.r = r; const o = { type: THREE.HalfFloatType }; this.tr = rt(256, 64, o); this.ms = rt(32, 32, o); this.map = rt(512, 192, { wrapS: THREE.RepeatWrapping }); const u = this.u = { uSun, uHaze, uDust, uAlt: { value: 2200 }, uNight: { value: 0 }, uGain: { value: 1 }, uTr: { value: this.tr.texture }, uMs: { value: this.ms.texture }, uDirs: { value: 64 } };
    this.mTr = fsq(BASE + `void main(){ vec2 q = (vUv*vec2(256., 64.) - .5)/vec2(255., 63.); float H = sqrt((Ra - Re)*(Ra + Re)), p = H*q.y, r = sqrt(p*p + Re*Re), h = p*p/(r + Re), a = Ra - r, d = a + q.x*(p + H - a), mu = d < 1. ? 1. : clamp((H*H - p*p - d*d)/(2.*r*d), -1., 1.); vec3 s = vec3(0.); float t = 0.; for (int i = 0; i < 40; i++){ float t1 = d*pow((float(i) + 1.)/40., 1.6), m = (t + t1)*.5; s += dens(max(0., h + (m*m + 2.*r*mu*m)/(sqrt(r*r + m*m + 2.*r*mu*m) + r)))*(t1 - t); t = t1; } gl_FragColor = vec4(exp(-ext(s)), 1.); }`, u);
    // light that has scattered more than once, assumed to come evenly from all sides. The ground is half snow, half forest; under dust it is desert
    this.mMs = fsq(BASE + LOOK + `uniform int uDirs; void main(){ vec2 q = (vUv*32. - .5)/31.; float ms = q.x*2. - 1., h = max(q.y*(Ra - Re), 5.), r = Re + h; vec3 S = vec3(0., sqrt(1. - ms*ms), ms), L2 = vec3(0.), f = vec3(0.);
      for (int a = 0; a < uDirs; a++){ float z = 1. - 2.*(float(a/8) + .5)/8., p = (float(a % 8) + .5)*.7853982, c = sqrt(1. - z*z); vec3 d = vec3(c*cos(p), c*sin(p), z); float g = ground(r, z), D = g > 0. ? g : far(r, z), s = D/20.; vec3 T = vec3(1.);
        for (int i = 0; i < 20; i++){ float t = (float(i) + .3)*s; vec3 P = vec3(0., 0., r) + d*t; float R = length(P), H = max(0., R - Re); vec3 k = dens(H), e = ext(k), sc = bR*k.x + bS*k.y, st = exp(-e*s), w = T*(1. - st)/max(e, 1e-12); L2 += w*sc*toSun(H, dot(P/R, S))/12.566371; f += w*sc; T *= st; }
        if (g > 0.){ vec3 P = normalize(vec3(0., 0., r) + d*D); L2 += T*toSun(0., dot(P, S))*max(dot(P, S), 0.)*mix(vec3(.45), vec3(.42, .32, .21), uDust)/3.14159265; } }
      gl_FragColor = vec4(L2/64./(1. - min(f/64., vec3(.98))), 1.); }`, u);
    this.mMap = fsq(BASE + LOOK + UP + `uniform vec3 uSun; uniform float uAlt, uNight, uGain; void main(){ vec3 d = upDir(vUv); float r = Re + uAlt, L = far(r, d.y), mu = dot(d, uSun), g = .8 - .12*uDust, pR = .0596831*(1. + mu*mu), pM = .1193662*((1. - g*g)*(1. + mu*mu))/((2. + g*g)*pow(1. + g*g - 2.*g*mu, 1.5)), t = 0.; vec3 S = vec3(0.), T = vec3(1.);
      for (int i = 0; i < 32; i++){ float t1 = L*pow((float(i) + 1.)/32., 1.8), s = t1 - t; vec3 P = vec3(0., r, 0.) + d*(t + s*.4); t = t1; float R = length(P), h = max(0., R - Re), ms = dot(P/R, uSun); vec3 k = dens(h), e = ext(k), st = exp(-e*s), a = bR*k.x, m = toSun(h, ms)*(a*pR + bS*k.y*pM) + textureLod(uMs, (vec2(ms*.5 + .5, h/(Ra - Re))*31. + .5)/32., 0.).rgb*(a + bS*k.y); S += T*m*(1. - st)/max(e, vec3(1e-12)); T *= st; }
      gl_FragColor = vec4(S*${SUN}.*uGain*mix(vec3(1.), vec3(.50, .92, 1.16), smoothstep(0., .08, -uSun.y)) + uNight*vec3(.004, .007, .016)*(1. - .5*d.y + 1.6*pow(1. - d.y, 7.)) /* moonlight in the thick air over the horizon */, 1.); }`, u);
  }
  draw() { pass(this.r, this.mTr, this.tr); pass(this.r, this.mMs, this.ms); pass(this.r, this.mMap, this.map); }
}
