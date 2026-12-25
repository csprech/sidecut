// A photograph of a moment that stands still: a paused replay is drawn again and again, each time from another point of the pixel, of the lens and of the sun, and all of it is added up.
// That gives clean edges, shadows that soften with distance and the depth of field of a real lens, without a single trick (after P. Haeberli and K. Akeley, The Accumulation Buffer, 1990).
import * as THREE from 'three';
import { G, fsq, pass, rt } from './shaders.js'; import { SPACE } from './temporal.js';

export const SHOTS = 256; const PHI = (() => { let x = 1.1; for (let i = 0; i < 40; i++) x = Math.pow(1 + x, 1 / 7); return x; })(), A = [1, 2, 3, 4, 5, 6].map(k => Math.pow(PHI, -k)); // six numbers per frame that fill their space evenly after any number of frames (M. Roberts, 2018)
const tent = u => u < .5 ? Math.sqrt(2 * u) - 1 : 1 - Math.sqrt(2 - 2 * u), disc = (a, b, o) => { const r = Math.sqrt(a), t = b * Math.PI * 2; o[0] = r * Math.cos(t); o[1] = r * Math.sin(t); return o; };
// a lens as on a 24 mm high sensor: how far from the axis light still enters, in metres, for a field of view and an f-number
export const aperture = (fov, stop) => .012 / Math.tan(fov * Math.PI / 360) / stop / 2;

export class Photo {
  constructor(e) {
    this.e = e; this.n = 0; this.still = 0; this.on = false; this.M = new THREE.Matrix4(); this.P = new THREE.Matrix4(); this.sun = new THREE.Vector3(); this.pos = new THREE.Vector3(); this.o = [0, 0]; this.disc = .00465; /* the sun is half a degree wide */
    this.mAdd = fsq(SPACE + 'uniform sampler2D c, a; uniform float n; void main(){ vec3 k = enc(texelFetch(c, ivec2(gl_FragCoord.xy), 0).rgb); gl_FragColor = vec4(n < 1.5 ? k : mix(texelFetch(a, ivec2(gl_FragCoord.xy), 0).rgb, k, 1./n), 1.); }', { c: { value: null }, a: { value: null }, n: { value: 1 } });
    this.mShow = fsq(SPACE + 'uniform sampler2D a, b; uniform float k; void main(){ vec3 p = dec(textureLod(a, vUv, 0.).rgb); gl_FragColor = vec4(mix(textureLod(b, vUv, 0.).rgb, p, k), 1.); }', { a: { value: null }, b: { value: null }, k: { value: 1 } });
  }
  // true while a photograph is being taken. The view has to stand still for a few frames first
  ask(want, dt, cam) {
    const same = want && !dt && this.M.equals(cam.matrixWorld) && this.P.equals(cam.projectionMatrix); this.M.copy(cam.matrixWorld); this.P.copy(cam.projectionMatrix); this.still = same ? this.still + 1 : 0; const on = this.still > 5; if (on !== this.on) { this.on = on; this.n = 0; if (on) this.e.targets(true); else { this.free(); this.e.targets(true); } } return on;
  }
  get done() { return this.n >= SHOTS; }
  // moves pixel, lens and sun for the next frame; undo() puts them back
  aim(cam, w, h, focus, lens) {
    const i = ++this.n, u = A.map(a => (.5 + a * i) % 1), m = cam.projectionMatrix.elements, o = this.o; this.pos.copy(cam.position); this.sun.copy(G.uSun.value); m[8] -= tent(u[0]) * 2 / w; m[9] -= tent(u[1]) * 2 / h;
    if (lens > 0) { disc(u[2], u[3], o); const x = o[0] * lens, y = o[1] * lens, e = cam.matrixWorld.elements; m[8] -= m[0] * x / focus; m[9] -= m[5] * y / focus; cam.position.x += e[0] * x + e[4] * y; cam.position.y += e[1] * x + e[5] * y; cam.position.z += e[2] * x + e[6] * y; cam.updateMatrixWorld(); }
    disc(u[4], u[5], o); const s = G.uSun.value, t = new THREE.Vector3(-s.z, 0, s.x).normalize(), b = new THREE.Vector3().crossVectors(s, t); s.addScaledVector(t, o[0] * this.disc).addScaledVector(b, o[1] * this.disc).normalize();
  }
  undo(cam) { cam.projectionMatrix.copy(this.P); cam.position.copy(this.pos); cam.updateMatrixWorld(); G.uSun.value.copy(this.sun); }
  add(r, tex, W, H) { // sixteen bits are too few to add up hundreds of frames
    if (!this.acc) { const f = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }; this.acc = [rt(W, H, f), rt(W, H, f)]; this.out = rt(W, H); } const a = this.mAdd.uniforms; a.c.value = tex; a.a.value = this.acc[0].texture; a.n.value = this.n; pass(r, this.mAdd, this.acc[1]); this.acc.reverse();
  }
  show(r, before) { const s = this.mShow.uniforms; s.a.value = this.acc[0].texture; s.b.value = before; s.k.value = before ? Math.min(1, this.n / 24) : 1; pass(r, this.mShow, this.out); return this.out; } // fades over from the picture that was there
  free() { this.acc?.forEach(t => t.dispose()); this.out?.dispose(); this.acc = this.out = null; }
}
