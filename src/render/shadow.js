// Sun shadows with the real width of the sun: sharp where a boot meets the snow, soft where a treetop's shadow lands 40 m away.
// Percentage-closer soft shadows after R. Fernando (2005): a small map of the nearest thing in the way gives the distance, the distance gives the blur.
import * as THREE from 'three';
import { G, fsq, pass, rt } from './shaders.js';
const SUN = Math.tan(.2665 * Math.PI / 180); // half the sun's 0.53 degrees

export class SoftShadow {
  constructor(r) {
    this.r = r; const gl = this.gl = r.getContext(), s = this.raw = gl.createSampler(); // reads the depth map as plain numbers, without the comparison it is set up for
    for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.NONE], [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.samplerParameteri(s, k, v);
    this.m = fsq('uniform highp sampler2D t; void main(){ ivec2 p = ivec2(gl_FragCoord.xy)*4; float z = 1.; for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) z = min(z, texelFetch(t, p + ivec2(i, j), 0).r); gl_FragColor = vec4(z); }', { t: { value: null } });
  }
  size(depth, s) { this.t?.dispose(); this.m.uniforms.t.value = depth; this.S = s; this.t = rt(s / 4, s / 4, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); G.uBlk.value = this.t.texture; }
  // c: which cascade was just drawn, with its half width and depth range in metres
  update(c, R, range) { const k = this.S / 8, t = this.t; G.uShK.value.setComponent(c, range * SUN / (4 * R)); G.uShG.value.setComponent(c, 8 * R * R / range); t.scissor.set((c & 1) * k, (c >> 1) * k, k, k); t.scissorTest = true; this.gl.bindSampler(0, this.raw); pass(this.r, this.m, t); this.gl.bindSampler(0, null); }
}
// uShK: blur per unit of depth, in the units of the map. uShG: turns the lie of the surface into a change of depth across the map
// (7 + min(uShN, 0) is 7. The compiler cannot tell, so it keeps the loop instead of writing it out seven times in every material, which would double the wait for the first picture)
export const PCSS = /* glsl */`
uniform highp sampler2D uBlk; uniform vec4 uShK, uShG;
vec2 vogel(int i, float n, float a){ float r = sqrt((float(i) + .5)/n), t = float(i)*2.3999632 + a; return r*vec2(cos(t), sin(t)); }
float soft(int c, vec3 s, vec3 N, float j){
  float px = uShRes, nl = max(dot(N, uSun), .13), a = j*6.2831853; mat4 M = uShM[c]; vec2 g = vec2(M[0][0]*N.x + M[1][0]*N.y + M[2][0]*N.z, M[0][1]*N.x + M[1][1]*N.y + M[2][1]*N.z)*uShG[c]/nl, uv = vec2(float(c & 1), float(c >> 1))*.5 + s.xy*.5;
  float sl = (abs(g.x) + abs(g.y))*px, bi = c == 0 ? .00006 : c == 1 ? .00016 : .0003*float(c), z = s.z - bi - sl*.75, zb = 0., nb = 0., R = c == 0 ? 15. : c == 1 ? 9. : 5.;
  for (int i = 0, m = 7 + min(uShN, 0); i < m; i++){ vec2 o = i == 0 ? vec2(0.) : vogel(i, 7., a)*R*px; float d = textureLod(uBlk, uv + o, 0.).r, q = z + dot(g, o) - sl*2.5; if (d < q){ zb += d; nb++; } }
  float mn = px*(c == 0 ? 2.2 : c == 1 ? 1.7 : 1.2), w = nb > 0. ? clamp((s.z - zb/nb)*uShK[c], mn, px*R*1.6) : mn, v = 0.; /* never sharper than the map can draw: at one texel a straight edge turns into stairs */ for (int i = 0; i < 4; i++){ float t = a + float(i)*1.5708; vec2 o = vec2(cos(t), sin(t))*w*(i < 2 ? .95 : .6); v += tap(vec3(uv + o, z + dot(g, o))); }
  if (nb == 0. || nb == 7. && v < .01 || v > 3.99 && w < px*3.) return v*.25;
  int n = w > px*4. ? SHADOW_TAPS*2 : SHADOW_TAPS; v = 0.; for (int i = 0; i < n; i++){ vec2 o = vogel(i, float(n), a)*w; v += tap(vec3(uv + o, z + dot(g, o))); } return v/float(n); }
`;
