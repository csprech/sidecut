// Diamond dust: on a clear, cold day the last damp in the air freezes into plates a tenth of a millimetre wide. They turn as they sink and each one flashes now and then, mostly towards the sun.
// The ring they draw round the sun, 22 degrees out, is in sky.js. Sizes and angles from W. Tape, "Atmospheric Halos" (1994).
import * as THREE from 'three';
import { G, material } from './shaders.js';
const N = 1500, BOX = 13;

export class Ice {
  constructor(scene, du) {
    const g = new THREE.BufferGeometry(), a = new Float32Array(N * 4); for (let i = 0; i < N; i++) { let h = i * .6180339887; a[i * 4] = i * .7548776662 % 1; a[i * 4 + 1] = i * .5698402910 % 1; a[i * 4 + 2] = h % 1; a[i * 4 + 3] = i * .3819660113 * 7.13 % 1; } g.setAttribute('position', new THREE.BufferAttribute(a, 4));
    this.mesh = new THREE.Points(g, material({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...du, uIce: G.uIce, uRes: { value: new THREE.Vector2(1, 1) } }, vert: `uniform float uTime, uIce; uniform vec3 uCam, uSun; uniform vec2 uWindO; varying float vI, vZ;
      void main(){ vec3 o = position.xyz*${BOX}. + vec3(uWindO.x, -uTime*.22, uWindO.y)*(.9 + .2*position.x); o.xz += vec2(sin(uTime*.7 + position.z*50.), cos(uTime*.6 + position.x*50.))*.12; vec3 p = mod(o - uCam, ${BOX}.) - ${BOX}.*.5; float d = length(p), f = fract(uTime*(.10 + .23*position.x) + position.z*17.)*40. - 20., mu = dot(p/d, uSun), an = acos(clamp(mu, -1., 1.))*57.3;
      vI = exp(-f*f*3.)*uIce*smoothstep(${BOX}.*.5, ${BOX}.*.32, d)*smoothstep(.8, 1.8, d)*(.10 + .9*exp(-an*.05) + 1.4*exp(-abs(an - 23.)*.5)); vec4 c = viewMatrix*vec4(p + uCam, 1.); vZ = -c.z; gl_Position = projectionMatrix*c; gl_PointSize = 2. + step(.8, position.z); if (vI < .01) gl_Position = vec4(2., 2., 2., 1.); }`.replace(/position\.(\w+)/g, 'aP.$1').replace('void main', 'attribute vec4 aP; void main'),
      frag: `varying float vI, vZ; uniform highp sampler2D uDepth; uniform vec2 uNF, uRes; void main(){ float z = textureLod(uDepth, gl_FragCoord.xy/uRes, 0.).r; if (uNF.x*uNF.y/(uNF.y - z*(uNF.y - uNF.x)) < vZ) discard; vec2 q = gl_PointCoord*2. - 1.; gl_FragColor = vec4(uSunCol*vI*.55*max(0., 1. - dot(q, q)*.6), 0.); }` }));
    g.setAttribute('aP', g.getAttribute('position')); this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
}
// how much of it there is: clear, clean, still air, on a cold morning or high up
export const iceIn = (E, hour, alt) => { const s = THREE.MathUtils.smoothstep; return (1 - s(E.cloud ?? .3, .10, .30)) * (1 - s(E.haze ?? 1, .75, 1.05)) * (1 - s(E.wind ?? 1.5, 4, 7)) * ((E.snow || 0) > .02 || (E.fog || 0) > 2e-4 ? 0 : 1) * Math.max(1 - s(hour, 9, 11), .4 * s(alt, 2300, 3100)); };
