// Depth of field of a real lens, for replays and menus. How wide a point is smeared follows from the lens opening and the distances alone; the paused photograph uses the same lens, so nothing changes when it takes over.
// Every pixel looks around as far as the smear can reach and takes what would have spread onto it (after J. Demers, GPU Gems 23, 2004, and J. Jimenez, SIGGRAPH 2014).
import * as THREE from 'three';
import { fsq, pass, rt } from './shaders.js';

export class Lens {
  constructor() {
    this.m = fsq(`uniform sampler2D t, a; uniform vec4 uOut; uniform vec2 uLens; // uLens: smear of something infinitely far away in pixels, and the distance in focus
      float smear(vec2 u){ return clamp(uLens.x*(1. - uLens.y/max(abs(textureLod(a, u, 0.).z), .05)), -uLens.x*1.5, uLens.x); } // below zero: nearer than the focus
      void main(){ vec4 c = textureLod(t, vUv, 0.); float s = smear(vUv), R = abs(s); for (int i = 0; i < 8; i++){ float w = float(i)*.7854; R = max(R, -smear(vUv + vec2(cos(w), sin(w))*uLens.x*.75*uOut.zw)); } if (R < .6){ gl_FragColor = c; return; }
        float n = 1./max(s*s, .3); vec3 sum = c.rgb*n; for (int i = 0; i < 32; i++){ float r = sqrt((float(i) + .5)/32.)*R, w = float(i)*2.399963; vec2 u = vUv + vec2(cos(w), sin(w))*r*uOut.zw; float k = smear(u); if (k > s) k = min(k, abs(s)); /* what lies behind stays behind */ k = abs(k); float g = smoothstep(-.6, .6, k - r)/max(k*k, .3); sum += textureLod(t, u, 0.).rgb*g; n += g; } gl_FragColor = vec4(sum/n, c.a); }`,
      { t: { value: null }, a: { value: null }, uOut: { value: new THREE.Vector4() }, uLens: { value: new THREE.Vector2() } });
  }
  // px: smear for the far distance. Returns the picture to go on with; the two buffers trade places
  draw(e, px, focus) { if (px < .7) return e.out; if (!this.b || this.b.width !== e.W || this.b.height !== e.H) { this.free(); this.b = rt(e.W, e.H); } const u = this.m.uniforms; u.t.value = e.out.texture; u.a.value = e.aux[1].texture; u.uOut.value.set(e.W, e.H, 1 / e.W, 1 / e.H); u.uLens.value.set(Math.min(px, 24), focus); pass(e.r, this.m, this.b); return this.b; }
  free() { this.b?.dispose(); this.b = null; }
}
