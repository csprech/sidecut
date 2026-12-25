// The water close to the rider: a tank of small waves that moves along with whoever is in it. The board, the legs or a falling body press the surface down, the water swings back, and rings and a wake run out by themselves (the wave equation on a grid).
// Where water is torn open it turns white, and the white lives for a second or two. Costs nothing while nobody is in the water.
import * as THREE from 'three';
import { fsq, pass, rt } from './shaders.js';
import { clamp, lerp, smooth } from '../util.js';
const RATE = 120, C = 1.8, MAX = 6, Rn = Math.random; // steps per second, how fast the rings run (metres per second: waves two metres long), how many things can press at once
const TANK = `uniform highp sampler2D was; uniform vec4 at; uniform vec2 by; uniform float cell; uniform int count; uniform vec4 a[${MAX}], b[${MAX}];
void main(){ ivec2 N = textureSize(was, 0), p = ivec2(gl_FragCoord.xy) + ivec2(by), q; vec4 c = vec4(0.); vec3 e = vec3(0.), d = vec3(0.); if (all(greaterThanEqual(p, ivec2(1))) && all(lessThan(p, N - 1))){ c = texelFetch(was, p, 0); e = texelFetch(was, p + ivec2(1, 0), 0).rgb + texelFetch(was, p - ivec2(1, 0), 0).rgb + texelFetch(was, p + ivec2(0, 1), 0).rgb + texelFetch(was, p - ivec2(0, 1), 0).rgb; d = texelFetch(was, p + ivec2(1, 1), 0).rgb + texelFetch(was, p - ivec2(1, 1), 0).rgb + texelFetch(was, p + ivec2(1, -1), 0).rgb + texelFetch(was, p + ivec2(-1, 1), 0).rgb; }
  vec3 lap = (4.*e + d - 20.*c.rgb)/6.; const float h = ${(1 / RATE).toFixed(6)}; vec2 w = at.xy + gl_FragCoord.xy*cell, m = abs(gl_FragCoord.xy/vec2(N) - .5); c.g += (${(C * C).toFixed(3)}*lap.r/(cell*cell) - 1.1*c.g)*h + lap.g*.045; c.r += c.g*h; c.b = c.b*(1. - h*.62) - h*.06 + lap.b*.012;
  for (int i = 0; i < count; i++){ vec2 v = b[i].xy - a[i].xy, r = w - a[i].xy; float s = length(r - v*clamp(dot(r, v)/max(dot(v, v), 1e-5), 0., 1.)), k = 1. - smoothstep(b[i].z*.7, b[i].z*1.15, s); if (a[i].w > 0.){ c.r = mix(c.r, a[i].z, k*a[i].w); c.g *= 1. - k*a[i].w; } c.b = max(c.b, b[i].w*(1. - smoothstep(b[i].z*.6, b[i].z*1.9, s))); }
  c.b = max(c.b, clamp(abs(c.g)*.55 - .35, 0., .8)); gl_FragColor = vec4(c.rgb*(1. - smoothstep(.44, .5, max(m.x, m.y))), 1.); }`; // r height, g its speed, b foam

export class Ripples {
  constructor(r) { this.r = r; this.list = []; this.n = 0; this.live = 0; this.acc = 0; this.x = this.z = 0; this.tex = { value: null }; this.at = { value: new THREE.Vector4() }; }
  // n: cells across, wide: metres across
  size(n, wide) { if (this.n === n) return; this.n = n; this.cell = wide / n; this.wide = wide; this.t?.forEach(t => t.dispose()); this.t = null; }
  make() { const v = () => Array.from({ length: MAX }, () => new THREE.Vector4()), o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.t = [0, 1].map(() => rt(this.n, this.n, o)); this.m ||= fsq(TANK, { was: { value: null }, at: this.at, by: { value: new THREE.Vector2() }, cell: { value: 1 }, count: { value: 0 }, a: { value: v() }, b: { value: v() } }); this.clear(); }
  clear() { if (!this.t) return; const was = this.r.getRenderTarget(); for (const t of this.t) { this.r.setRenderTarget(t); this.r.setClearColor(0, 0); this.r.clear(true, false, false); } this.r.setRenderTarget(was); }
  // something from (x, z) to (X, Z), wide metres to each side, that holds the surface down to y, or only stirs it (hold 0). foam: how white it makes the water
  press(x, z, X, Z, wide, y, hold, foam) { if (this.list.length < MAX) this.list.push([x, z, X, Z, Math.max(wide, (this.cell || .05) * 1.2), y, hold, foam]); }
  tick(dt, x, z) {
    const L = this.list; if (L.length) { if (!(this.live > 0) || Math.hypot(L[0][0] - this.x, L[0][1] - this.z) > this.wide) { this.x = L[0][0]; this.z = L[0][1]; if (!this.t) this.make(); else this.clear(); this.ox = null; } this.live = 11; this.x = L[0][0]; this.z = L[0][1]; } if (!(this.live > 0)) { this.at.value.w = 0; return; }
    this.live -= dt; this.acc = Math.min(this.acc + dt * RATE, 5); const n = Math.floor(this.acc); this.acc -= n; const u = this.m.uniforms, s = this.cell, ox = Math.round(this.x / s - this.n / 2), oz = Math.round(this.z / s - this.n / 2), ac = this.r.autoClear; u.cell.value = s; u.count.value = L.length; L.forEach((q, i) => { u.a.value[i].set(q[0], q[1], q[5], q[6]); u.b.value[i].set(q[2], q[3], q[4], q[7]); });
    this.r.autoClear = false; for (let i = 0; i < n; i++) { u.by.value.set(this.ox === null ? 0 : ox - this.ox, this.ox === null ? 0 : oz - this.oz); this.ox = ox; this.oz = oz; this.at.value.set(ox * s, oz * s, 1 / this.wide, 1); u.was.value = this.t[0].texture; pass(this.r, this.m, this.t[1]); this.t.reverse(); } this.r.autoClear = ac; if (n) L.length = 0; this.tex.value = this.t[0].texture; if (this.ox !== null) this.at.value.set(this.ox * s, this.oz * s, 1 / this.wide, this.live > 0 ? smooth(0, 2, this.live) : 0);
  }
}

// ---- drops and spray. fx: the particles of the game, k: how hard, 0 to 1
// something heavy comes down on the water: a crown of drops, higher in the middle, that mostly carries on the way it was going
export function splash(fx, x, y, z, v, k) {
  const n = Math.round((20 + 130 * k) * fx.k); for (let i = 0; i < n; i++) { const a = Rn() * 6.2832, q = Math.sqrt(Rn()), t = Rn(), out = (.5 + 2.9 * q) * (.35 + .8 * k), up = (1.1 + 3.9 * Rn() * (1 - q * .55)) * (.35 + .85 * k), fw = .18 + .42 * Rn(), sheet = t < .5, mist = t > .93;
    fx.add(x + Math.cos(a) * .3 * q, y + .02, z + Math.sin(a) * .3 * q, v.x * fw + Math.cos(a) * out, up, v.z * fw + Math.sin(a) * out, mist ? .5 + Rn() * .6 : .5 + Rn() * .7, mist ? .10 + Rn() * .20 : sheet ? .05 + Rn() * .11 : .0022 + Rn() ** 3 * .0036, mist ? .10 : .9, mist ? 0 : sheet ? 5 : 1); }
}
// what a board throws up while it runs over water: two flat sheets to the sides from where its front meets the surface, a little behind the tail. s: how deep it is, lam: metres of it that are wet
export function spray(fx, p, f, r, v, y, s, wet, dt) {
  const V = Math.hypot(v.x, v.z), k = clamp((V - 1.2) / 8), n = fx.rate('wake', lerp(26, 150, k) * clamp(s * 7, .25, 1.6), dt); for (let i = 0; i < n; i++) { const sd = Rn() < .5 ? -1 : 1, t = Rn(), e = wet - .74 - Rn() * wet * .5, q = Rn(), out = V * (.10 + .24 * q), up = V * (.03 + .13 * Rn() * Rn()) + .35, fw = .45 + .35 * Rn(), sheet = t < .62;
    fx.add(p.x + f.x * e + r.x * sd * .13, y + .015, p.z + f.z * e + r.z * sd * .13, v.x * fw + r.x * sd * out, up, v.z * fw + r.z * sd * out, .25 + Rn() * .45, sheet ? .035 + Rn() * .09 : t > .95 ? .06 + Rn() * .12 : .002 + Rn() ** 3 * .0035, t > .95 ? .09 : .85, sheet ? 5 : t > .95 ? 0 : 1); }
}
