// Steam over volcanoes: a plume that rises from the vent, bends over in the wind and dries up on the way.
// A place asks for it with spec.steam: [{ x, z, y, w, h, l, k }]: the vent in the coordinates of the slopes and its height above the sea, then in metres how wide the cloud is there, how high it climbs and how far it drifts; k: how thick (0 to 1).
// The middle line of a bent plume climbs with the two thirds power of the distance: G. A. Briggs, Plume Rise (1969). One card per plume, always square to the camera. A dozen puffs along that line give the body, the noise of the land the billows,
// carried along in two copies that take turns (flow maps, A. Vlachos, Water Flow in Portal 2, 2010).
import * as THREE from 'three';
import { use, material } from './shaders.js';

const VERT = /* glsl */`attribute vec4 iA, iB; attribute float iK; uniform vec2 uWind; uniform vec3 uCam; varying vec2 vQ; varying vec4 vI; varying vec3 vP, vR; varying vec3 vS;
void main(){ vec3 C = iA.xyz; float far = max(length(C.xz) - 30000., 0.); C.y -= far*far/1.486e7; vec2 to = C.xz - uCam.xz; vR = normalize(vec3(-to.y, 0., to.x)); float s = dot(normalize(uWind + vec2(1e-3, 0.)), vR.xz), H = iB.x, x0 = min(s, 0.)*iB.y - H*.55, x1 = max(s, 0.)*iB.y + H*.55; // far: the Earth is round (wide.js). s: how much of the drift is seen from the side
  vQ = vec2(mix(x0, x1, position.x), mix(-.10*H, 1.5*H, position.y)); vP = C + vR*vQ.x + vec3(0., vQ.y, 0.); vI = vec4(iA.w, iB.x, iB.y, iB.z); vec3 v = vP - uCam; v *= min(.98, 43500./length(v)); vec4 q = viewMatrix*vec4(uCam + v, 1.); vS = vec3(s, -q.z, iK); gl_Position = projectionMatrix*q; }`;
const FRAG = /* glsl */`varying vec2 vQ; varying vec4 vI; varying vec3 vP, vR; varying vec3 vS; uniform highp sampler2D uDepth; uniform vec2 uNF, uRes;
float bil(vec2 p){ return textureLod(uNoise, p, 0.).r*.62 + textureLod(uNoise, p*3.1 + .37, 0.).r*.38; }
void main(){ float z = textureLod(uDepth, gl_FragCoord.xy/uRes, 0.).r; if (uNF.x*uNF.y/(uNF.y - z*(uNF.y - uNF.x)) < vS.y) discard; float a = 0., tm = 0.; vec2 o = vec2(0.);
  for (int i = 0; i < 14; i++){ float t = (float(i) + .3)/14., y = vI.y*pow(t, 1.3333), r = vI.x*.5 + y*.36; vec2 d = (vQ - vec2(t*t*vI.z*vS.x, y))/r; float k = exp(-dot(d, d)*1.9); a += k; tm += k*t; o += k*d; }
  if (a < .02) discard; tm /= a; o /= a; vec2 v = mix(vec2(vS.x*1.5, 7.), vec2(vS.x*11., 1.6), smoothstep(.05, .45, tm)); float f = fract(uTime*.0125), g = fract(f + .5), sc = 1./(vI.x*4.5 + vI.y*1.6), n = mix(bil((vQ - v*(f - .5)*80.)*sc + vI.w), bil((vQ - v*(g - .5)*80.)*sc + vI.w + .43), abs(2.*f - 1.));
  float al = smoothstep(.30, .82, min(a, 1.15)*.86 + (n - .5)*(1.1 + tm))*(1. - smoothstep(.35, .98, tm))*vS.z; if (al < .004) discard;
  vec3 to = normalize(uCam - vP), N = normalize(vR*(o.x + (n - .5)*1.6) + vec3(0., o.y + (n - .5)*1.2, 0.) + to*.55); if (uSun.y < .3) gRed = exp(uLow*clamp(vP.y - uFog.z, -2500., 2500.)); float mu = sat(dot(-to, uSun));
  vec3 c = uSunCol*gRed/PI*(.22 + .74*sat(dot(N, uSun)*.62 + .38) + pow(mu, 10.)*(1. - al)*1.4) + shAmb(N)*.82; gl_FragColor = vec4(applyFog(c, vP)*al, al); }`;

export class Steam {
  constructor(engine) {
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.mesh = new THREE.Mesh(g, material({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vert: VERT, frag: FRAG, uniforms: { ...use('uWind'), uDepth: engine.uDepth, uNF: engine.uNF, uRes: { value: new THREE.Vector2(1, 1) } } }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = -2; engine.fxScene.add(this.mesh);
  }
  load(spec) {
    const L = spec.steam || [], n = L.length, g = this.g; this.mesh.visible = n > 0; if (!n) return; const put = (k, s, f) => g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap(f)), s));
    put('iA', 4, p => [p.x, p.y, p.z, p.w ?? 150]); put('iB', 4, (p, i) => [p.h ?? 700, p.l ?? 3000, i * .317 + .11, 0]); put('iK', 1, p => [p.k ?? .9]); g.instanceCount = n;
  }
}
