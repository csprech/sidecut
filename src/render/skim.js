// Snow that runs along the ground before the wind. From some way off it is a film: snakes at first, in a gust a closed sheet. The ground paints that itself (ground.js). Down by the snow you see what the film is made of:
// grains that hop, a hand high at most, bunched into the same strands and just as fast. This file has both, the strands that the two share and the grains, so that a grain always runs where the snake is drawn.
// Nothing is kept of a grain but its number. Where it started, and how far the wind has come since then, say where it is now, wrapped round in a square that goes along with the camera. That a loose grain can be as cheap as that is seen in
// the snow of wobble-fx by wobsobby (github.com/dxu/wobble-fx), and so is that each one hops in its own time and is there or not by chance, the more of them the harder it blows.
import * as THREE from 'three';
import { G, use, material, lightUniforms, COMMON } from './shaders.js';
import { GROUND_H, uWide } from './wide.js'; import { TRACKS } from './snow.js'; import { LIGHT_V } from './treeLight.js'; import { SUN_AT } from './grains.js';
import { smooth } from '../util.js';

// what the land makes of the wind, and the forest: from the map of ../wind.js, whose squares are 8 m wide. So it is enough to ask at the corners of the ground
export const LAND_WIND = `vec2 landWind(vec2 p){ return textureLod(uWindM, (p - uAt)/vec2(1536., 2560.) + .5, 0.).ra; }\n`;
// needs WIND, the turn that lays x along the usual wind, and ns, a look at the noise
export const SNAKES = /* glsl */`
// long wavering strands, the fine ones faster. p: downwind and across, go: how far the wind has come, w: how they waver
float strands(vec2 p, vec2 go, vec2 w){ vec2 a = p - go*.8, b = p - go*1.15; return (1. - abs(ns(vec2(a.x*.0042, (a.y + w.x)*.058)) - .5)*5.)*.60 + (1. - abs(ns(vec2(b.x*.015 + .3, (b.y + w.y)*.21 + .7)) - .5)*4.5)*.5; }
vec2 waver(vec2 q, vec2 go){ return vec2((ns((q - go*.8)*vec2(.003, .006)) - .5)*6., (ns((q - go*1.15)*vec2(.008, .014) + .4) - .5)*1.8); }
// how much runs at a place, 0 to 1. g: how the ground slopes there, bulge: bent outward it is blown harder, groom: a groomed run gives less away, land: landWind there. Under about 7 m/s nothing moves
float running(vec2 P, vec2 g, float bulge, float groom, vec2 land){ vec2 gq = WIND*P/640.; float wx = max(0., (land.x*2.4 - .2)*(1. - .82*land.y)*(1. + clamp(bulge, -.5, .8))*(1. - .85*smoothstep(.24, .5, -dot(g, vec2(.8, .6)))));
  float gu = textureLod(uGustT, gq - uGust.xy, 0.).r + .35*textureLod(uGustT, gq*3.7 - uGust.zw, 0.).r; return smoothstep(0., 5.5, length(uWind)*wx*(1. + .23*gu) - mix(7., 8.6, groom*(1. - uWx.x)))*uWx.y; }
`;
export const NEAR = 12, FAR = 36, PACE = [.72, .78, .83, .9, 1.04, 1.12, 1.2, 1.3]; // two squares, in metres: most grains are close by. How fast they go, in wind speeds: four round the slow strands and four round the quick ones, or all of them would move like one printed cloth

export class Skim {
  constructor(engine, see) {
    this.max = 0; const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 2, 0, -1.7321, -1, 0, 1.7321, -1, 0], 3)); g.instanceCount = 0;
    const u = this.u = { uDepth: engine.uDepth, uNF: engine.uNF, uRes: { value: new THREE.Vector2(1, 1) }, uMove: see.uMove, uShut: { value: 1 / 300 }, uFwd: { value: new THREE.Vector3() }, uRun: { value: PACE.map(() => new THREE.Vector2()) } };
    this.mat = material({ light: false, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...lightUniforms(), ...use('uPlayH', 'uPlayN', 'uMidH', 'uSkirt', 'uSurf', 'uWater', 'uTrack', 'uTrackO', 'uTrkF', 'uFine', 'uFineO', 'uWind', 'uWindM', 'uGust', 'uGustT'), uWideH: uWide.uWideH, ...u },
      vert: `attribute vec4 iA; ${COMMON}${LIGHT_V}${SUN_AT}${GROUND_H}${TRACKS} // iA: where in the square, and two numbers of its own
      uniform highp sampler2D uDepth; uniform sampler2D uPlayN, uSurf, uWindM, uGustT; uniform vec4 uWater, uGust; uniform vec3 uMove, uFwd; uniform vec2 uRes, uNF, uWind, uRun[${PACE.length}]; uniform float uShut; varying vec2 q; varying vec4 vC; const mat2 WIND = mat2(.8, -.6, .6, .8);
      float ns(vec2 p){ return textureLod(uNoise, p, 0.).r; }
      ${LAND_WIND}${SNAKES}
      void main(){ gl_Position = vec4(2., 2., 2., 1.); q = position.xy; vC = vec4(0.); float S = fract(iA.z*7.) < .62 ? ${NEAR}. : ${FAR}., h1 = fract(iA.w*37.), h2 = fract(iA.w*911.), h3 = fract(iA.w*5471.); int c = int(iA.z*${PACE.length}.);
        float pace = ${PACE.map((p, i) => i < PACE.length - 1 ? `c == ${i} ? ${p.toFixed(2)} : ` : p.toFixed(2)).join('')}; vec2 C = uCam.xz + uFwd.xz*S*.34, l = mod(iA.xy*S + uRun[c] - C, S) - S*.5, w = C + l, o = abs(l)/(S*.5); float a = smoothstep(1., .75, max(o.x, o.y)); if (a <= 0. || dot(w - uCam.xz, uFwd.xz) < -2.) return;
        vec2 gr = vec2(0.); float groom = 0., bare = 0.; if (inPlay(w)){ vec2 u = playUV(w); vec4 n = textureLod(uPlayN, u, 0.); gr = n.rg; bare = n.b; groom = textureLod(uSurf, u, 0.).r; } if (bare > .4) return;
        float k = running(w, gr, 0., groom, landWind(w)); if (k < .01) return; vec2 p = WIND*w, go = WIND*uWindO; float lo = .78 - .78*k, m = smoothstep(lo, lo + .42 + .5*k, strands(p, go, waver(p, go))); if (m <= h3) return; a *= smoothstep(0., .12, m - h3); // there or not, by chance
        w += vec2(-.6, .8)*(.05*sin(uTime*(2. + 3.*h1) + h2*40.)); float t = uTime*(5. + 7.*h1) + h2*6.2832, hop = abs(sin(t)), top = -log(1. - .94*h2)*(.008 + .020*k), y = groundH(w); if (uWater.w > .5 && y < uWater.x) return; // most skip along the snow and only a few fly high
        vec3 P = vec3(w.x, y + .003 + top*(.25 + hop), w.y); float d = distance(P, uCam); if (d < 25.) P.y += trkH(trkL(w, .1))*smoothstep(25., 15., d);
        vec4 mv = viewMatrix*vec4(P, 1.); float z = -mv.z; if (z < .25) return; vec4 e = projectionMatrix*mv; vec2 at = e.xy/e.w; if (max(abs(at.x), abs(at.y)) > 1.04) return; float dz = textureLod(uDepth, at*.5 + .5, 0.).r; if (uNF.x*uNF.y/(uNF.y - dz*(uNF.y - uNF.x)) < z - .04) return;
        vec2 F = vec2(projectionMatrix[0][0]*uRes.x, projectionMatrix[1][1]*uRes.y)*.5/z; float far = smoothstep(4., 20., z), r = .0013*(.6 + .7*h1 + 1.6*pow(h3, 12.)), px = r*F.y, hw = max(px + .4, .85); a *= min(1., 3.2*px/hw)*(.12 + .88*h1*h1)*smoothstep(.3, 1.6, z)*mix(1., .2, far); if (a < .012) return; // smaller than a pixel it is fainter, but it stands for many that are not drawn
        vec2 v = uWind*pace; vec3 sp = vec3(v.x, dot(gr, v) + top*cos(t)*sign(sin(t))*(5. + 7.*h1), v.y), vv = mat3(viewMatrix)*(sp - uMove)*uShut*1.6; vec2 j = (vv.xy - mv.xy*(vv.z/mv.z))*F; float s = length(j), hl = hw + .5*min(s, 16.); vec2 ax = s > .01 ? j/s : vec2(1., 0.); a *= pow(hw/hl, .35); gl_Position = vec4(at + (ax*q.y*hl + vec2(-ax.y, ax.x)*q.x*hw)*2./uRes, 0., 1.);
        // a crumb with a bright and a dark side, which flashes as it turns over, as in the spray of a board (grains.js)
        vec3 V = normalize(P - uCam), n = normalize(vec3(h1, h2, h3)*2. - 1. - V*.75), L; float mu = max(dot(V, uSun), 0.), sv = sunAt(P), lit = sat(dot(n, uSun)*.34 + .66), wink = pow(.5 + .5*sin(uTime*mix(9., 46., h1) + h2*60.), 20.)*step(.6, h3*1.7 - floor(h3*1.7))*(1. - .7*far); vec4 gi = giAt(P);
        L = uSunCol*gRed*sv/PI*(lit*1.2 + .15 + .9*mu*mu*mu + 2.*pow(mu, 12.) + 2.2*wink) + (gi.rgb*.62 + shAmb(n)*.42)*(.84 + .16*n.y);
        if (uSpotN > .5){ L *= vec3(.20, .24, .34); for (int i = 0; i < MAX_SPOTS; i++){ if (float(i) >= uSpotN) break; vec3 b, E = spotAt(i, P, b); float f = max(dot(V, b), 0.); L += E/PI*(sat(dot(n, b)*.34 + .66)*1.05 + .1 + .45*f*f*f + 1.5*pow(f, 12.) + 2.2*wink); } }
        vC = vec4(applyFog(vec3(.93, .95, .98)*L, P), a); }`,
      frag: `varying vec2 q; varying vec4 vC; void main(){ float r = length(q); if (r > 1.) discard; float a = vC.a*smoothstep(1., .1, r); if (a < .003) discard; gl_FragColor = vec4(vC.rgb*a, a); }` });
    const m = this.mesh = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.visible = false; engine.fxScene.add(m); this.e = engine;
  }
  quality(q) { const n = q.skim ?? 0; this.full = q.particles || 1; if (n === this.max) return; this.max = n; this.geo.dispose(); const a = new Float32Array(Math.max(1, n) * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); this.geo.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); this.geo._maxInstanceCount = undefined; }
  // k: how much snow the air may hold now (Fx.k), less than usual on a machine that cannot keep up
  update(cam, k, shut, warm) {
    const u = this.u, U = G.uWind.value.length(), O = G.uWindO.value, on = this.max > 0 && G.uWx.value.y > .01 && U > 2.4; this.mesh.visible = on || warm; if (!on && !warm) return; this.geo.instanceCount = Math.max(1, Math.floor(this.max * Math.min(1, k / this.full) * smooth(2.4, 5, U)));
    PACE.forEach((p, i) => u.uRun.value[i].set(O.x * p % FAR, O.y * p % FAR)); /* both squares fit into the large one, so nothing jumps, however far the wind has come */ u.uShut.value = shut; cam.getWorldDirection(u.uFwd.value); const f = u.uFwd.value, l = Math.hypot(f.x, f.z) || 1; f.set(f.x / l, 0, f.z / l);
  }
}
