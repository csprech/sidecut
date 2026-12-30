// What hangs in clear air over snow. Diamond dust: on a clear, cold day the last damp in the air freezes into plates a tenth of a millimetre wide. They turn as they sink and each one flashes now and then, mostly towards the sun.
// And motes: on any other dry day there are still a few grains of old snow afloat, off the trees and the ground. Most are only a hint, a few catch the sun, and one that drifts past the lens is a soft disc.
// The ring that ice draws round the sun, 22 degrees out, is in sky.js. Sizes and angles from W. Tape, "Atmospheric Halos" (1994).
import * as THREE from 'three';
import { G, material, use, COMMON, CLOUDSHADE } from './shaders.js';
const N = 1500, BOX = 13, SHUT = .004;

export class Ice {
  constructor(scene, du) {
    const g = new THREE.BufferGeometry(), a = new Float32Array(N * 4); for (let i = 0; i < N; i++) { let h = i * .6180339887; a[i * 4] = i * .7548776662 % 1; a[i * 4 + 1] = i * .5698402910 % 1; a[i * 4 + 2] = h % 1; a[i * 4 + 3] = i * .3819660113 * 7.13 % 1; } g.setAttribute('position', new THREE.BufferAttribute(a, 4));
    this.shade = 0; this.last = new THREE.Vector3(1e9, 0, 0); this.t = 0; const go = new THREE.Vector3(), mote = { value: 0 }; this.mote = mote;
    const u = { ...du, ...use('uSun', 'uSunCol', 'uCam', 'uTime', 'uWindO', 'uCloud', 'uCloudO', 'uFog', 'uNoise', 'uIce', 'uUp'), uMote: mote, uLit: { value: 1 }, uGo: { value: go }, uRes: { value: new THREE.Vector2(1, 1) } }; // uGo: how far the air goes past the lens while the shutter is open, uLit: 0 where the rider stands in the shade of a mountain
    this.mesh = new THREE.Points(g, material({ light: false, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: u, vert: `${COMMON}${CLOUDSHADE} uniform float uIce, uMote, uLit; uniform vec3 uGo; uniform vec2 uRes; varying vec4 vS; varying vec3 vC; varying vec2 vD;
      void main(){ vec3 o = position.xyz*${BOX}. + vec3(uWindO.x, -uTime*.22, uWindO.y)*(.9 + .2*position.x); o.xz += vec2(sin(uTime*.7 + position.z*50.), cos(uTime*.6 + position.x*50.))*.12; vec3 p = mod(o - uCam, ${BOX}.) - ${BOX}.*.5; float d = length(p), f = fract(uTime*(.10 + .23*position.x) + position.z*17.)*40. - 20., mu = dot(p/d, uSun), an = acos(clamp(mu, -1., 1.))*57.3, rim = smoothstep(${BOX}.*.5, ${BOX}.*.32, d), flash = exp(-f*f*3.);
        float ice = flash*uIce*rim*smoothstep(.8, 1.8, d)*(.10 + .9*exp(-an*.05) + 1.4*exp(-abs(an - 23.)*.5))*.55, big = position.w*position.w*position.w, near = smoothstep(2.4, .7, d), slow = .5 + .5*sin(uTime*(1.1 + 2.*position.x) + position.y*40.);
        float mote = uMote*rim*smoothstep(.4, .8, d)*(.10 + .90*big)*(.35 + .65*slow + 2.2*flash)*(.25 + 1.6*pow(max(mu, 0.), 3.))*mix(.17, .034, near); // light goes through a grain more than it comes back, so they are brightest towards the sun. Out of focus the same light covers more of the picture
        gl_Position = vec4(2., 2., 2., 1.); vS = vec4(1., 0., 1., 0.); vD = vec2(1., 0.); vC = vec3(0.); float I = max(ice, mote); if (I < .0015) return;
        vec3 c = (viewMatrix*vec4(p + uCam, 1.)).xyz, g = mat3(viewMatrix)*uGo; if (c.z > -.2) return; vec4 q = projectionMatrix*vec4(c, 1.); vec2 m = vec2(projectionMatrix[0][0]*uRes.x, projectionMatrix[1][1]*uRes.y)*.5*(g.xy*-c.z + c.xy*g.z)/(c.z*c.z); float k = uRes.y/1080., r = max(mix(.8 + .8*big, 7.*(.4 + .6*position.z), near*step(ice, mote))*k, .8), l = min(length(m), 60.*k);
        vS = vec4(r, l*.5, -c.z, near); vD = l > .01 ? m/length(m) : vD; vC = (uSunCol*uLit*cloudShade(uCam) + uUp*.05)*I*min(1., r/(r + l*.7)); gl_Position = q; gl_PointSize = 2.*(r + l*.5) + 1.; }`.replace(/position\.(\w+)/g, 'aP.$1').replace('void main', 'attribute vec4 aP; void main'),
      frag: `varying vec4 vS; varying vec3 vC; varying vec2 vD; uniform highp sampler2D uDepth; uniform vec2 uNF, uRes; void main(){ vec2 q = (gl_PointCoord*2. - 1.)*vec2(1., -1.)*(vS.x + vS.y + .5); float r = length(vec2(dot(q, vec2(-vD.y, vD.x)), max(0., abs(dot(q, vD)) - vS.y)))/vS.x; if (r > 1.) discard; float z = textureLod(uDepth, gl_FragCoord.xy/uRes, 0.).r; if (uNF.x*uNF.y/(uNF.y - z*(uNF.y - uNF.x)) < vS.z) discard; gl_FragColor = vec4(vC*mix(1. - r*r*.6, smoothstep(1., .72, r)*(.7 + .3*r*r), vS.w), 0.); }` }));
    this.mesh.onBeforeRender = (r, s, cam) => { const t = G.uTime.value, dt = t - this.t; if (dt > 1e-4) { go.copy(this.last).sub(cam.position).multiplyScalar(SHUT / dt); if (go.length() > SHUT * 70) go.set(0, 0, 0); this.last.copy(cam.position); this.t = t; } u.uLit.value = 1 - this.shade; };
    g.setAttribute('aP', g.getAttribute('position')); this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  show(ice, motes) { this.mote.value = motes; this.mesh.visible = ice > .02 || motes > .02; }
}
// how much of it there is: clear, clean, still air, on a cold morning or high up
export const iceIn = (E, hour, alt) => { const s = THREE.MathUtils.smoothstep; return (1 - s(E.cloud ?? .3, .10, .30)) * (1 - s(E.haze ?? 1, .75, 1.05)) * (1 - s(E.wind ?? 1.5, 4, 7)) * ((E.snow || 0) > .02 || (E.fog || 0) > 2e-4 ? 0 : 1) * Math.max(1 - s(hour, 9, 11), .4 * s(alt, 2300, 3100)); };
// motes need the sun and dry air, and there are more of them in a wind
export const motesIn = E => { const s = THREE.MathUtils.smoothstep; return (1 - s(E.cloud ?? .3, .55, .72)) * ((E.snow || 0) > .02 || (E.fog || 0) > 2e-4 ? 0 : 1) * (.8 + .4 * s(E.wind ?? 1.5, 2, 6)); };
