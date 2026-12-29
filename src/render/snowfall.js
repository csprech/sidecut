// Falling snow. Real flakes are 2 to 5 mm across, so a few metres away each is less than a pixel. What the eye gets is a few soft blurs right at the lens,
// streaks as long as the shutter was open, behind them a fine grain that comes in curtains, and then only a veil, which is the fog. So: many small flakes in three boxes
// that wrap round the view, each as large as it is, never smaller than a pixel but then as faint as its share of that pixel. They go with the wind of wind.js where the lens is,
// and they stop at whatever is in the way: now and then the surroundings are drawn as seen by the falling snow, and nothing falls behind what that picture shows
// (a height picture from above is the way of the weather effects page on blueprintbin.com; here it looks along the snow, because in a storm that comes in from the side).
import * as THREE from 'three';
import { G, material, use, COMMON, CLOUDSHADE } from './shaders.js';
import { WIND } from '../wind.js';
import { clamp, lerp, smooth, damp } from '../util.js';
const V = () => new THREE.Vector3(), R = 24, NEAR = 50, FAR = 90;

export class Snowfall {
  constructor(engine, uDepth, uNF) {
    this.e = engine; this.off = V(); this.vel = V(); this.air = V(); this.cv = V(); this.last = V(); this.n = 0; this.max = 0; this.roofAt = V().set(1e9, 0, 0); this.age = 1e9; this.shut = 1 / 120;
    const u = this.u = { uDepth, uNF, uRes: { value: new THREE.Vector2() }, uOff: { value: this.off }, uVel: { value: this.vel }, uFwd: { value: V() }, uGale: { value: 0 }, uShut: { value: 1 / 120 }, uBig: { value: 1 }, uRoof: { value: null }, uRoofM: { value: new THREE.Matrix4() }, uRoofD: { value: 0 }, ...use('uStreet', 'uSpotP', 'uSpotC', 'uSpotN', 'uSun', 'uSunCol', 'uCam', 'uFogTint', 'uSH', 'uUp', 'uFog', 'uTime', 'uCloud', 'uCloudO', 'uWindO', 'uWx', 'uSky', 'uNoise', 'uWind', 'uWindM', 'uGust', 'uGustT') };
    this.mat = material({ light: false, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u,
      vert: `attribute vec4 iO; uniform vec2 uWind; ${COMMON}${CLOUDSHADE}${WIND} uniform vec3 uOff, uVel, uFwd; uniform vec2 uRes; uniform float uGale, uShut, uBig, uRoofD; uniform highp sampler2D uRoof; uniform mat4 uRoofM; varying vec2 q; varying vec3 vC; varying vec4 vS;
      void main(){ gl_Position = vec4(2., 2., 2., 1.); q = position.xy; vC = vec3(0.); vS = vec4(1., 1., 0., 1.); float k = fract(iO.w*37.), S = k < .20 ? 5. : k < .60 ? 14. : 40., h = fract(iO.w*911.), h2 = fract(iO.w*5471.); vec3 X = iO.xyz*S, C = uCam + uFwd*S*.30;
        // flakes close to each other are carried round by the same eddies, and each one sways a little by itself
        vec3 e = (sin(vec3(X.z*1.1 + X.y*.7, X.x*.9 + 1.7, X.x*1.2 + X.y*.9 + 4.) + uTime*vec3(.9, 1.1, .8))*(.10 + .42*uGale) + sin(vec3(X.y*2.9 + X.z, X.z*2.6, X.x*3.1) + uTime*vec3(2.3, 2.7, 2.5))*(.03 + .13*uGale) + sin(iO.xyz*40. + uTime*(1.6 + 2.6*h2))*.045)*vec3(1., .5, 1.);
        vec3 p = mod(X + uOff*(.82 + .36*h2) + e - C, S) - S*.5, w = C + p, v = w - uCam, b = abs(p)/(S*.5); float d = length(v), a = smoothstep(1., .8, max(b.x, max(b.y, b.z)))*smoothstep(.16, .45, d); if (a <= 0.) return;
        vec4 m = windMap(w.xz); if (iO.w*1.02 > (.18 + .82*smoothstep(-.15, .55, m.x))*(1. - .3*m.w)) return; // fewer in the lee and between trees
        a *= mix(1., .35 + 1.3*smoothstep(.34, .66, textureLod(uNoise, (w.xz + vec2(w.y*.5, w.y*.3) - uWindO*1.05)*.023, 3.).r), .35 + .55*uGale);
        if (uRoofD > 0.){ vec3 r = (uRoofM*vec4(w, 1.)).xyz; if (all(greaterThan(r, vec3(0.))) && all(lessThan(r, vec3(1.)))){ float z = (r.z - textureLod(uRoof, r.xy, 0.).r)*uRoofD; a *= 1. - smoothstep(0., .3, z)*(1. - smoothstep(9., 18., z)); } } if (a < .02) return;
        vec3 c = (viewMatrix*vec4(w, 1.)).xyz; if (c.z > -.1) return; float D = (1.2 + 1.9*-log(1. - .985*h))*.0005*uBig, f = projectionMatrix[1][1]*uRes.y*.5, z = -c.z, bl = .0024*max(0., 1. - d/4.), hw = max(sqrt(D*D + bl*bl)*f/z, .8), s = hw*z/f; // D: radius, bl: out of focus right at the lens, hw: half the width in pixels
        a *= min(1., D*D/(s*s)*(S < 6. ? 2. : S < 20. ? 15. : 60.)); // one that is drawn stands for the many that are not
        vec3 g = mat3(viewMatrix)*uVel*uShut*.5, c0 = c - g, c1 = c + g; c0.z = min(c0.z, -.08); c1.z = min(c1.z, -.08); vec2 P = vec2(projectionMatrix[0][0]*uRes.x, projectionMatrix[1][1]*uRes.y)*.5, s0 = c0.xy*P/-c0.z, s1 = c1.xy*P/-c1.z, t = s1 - s0; float l = length(t), L = min(l, uRes.y*.13); vec2 n = l > .01 ? t/l : vec2(0., 1.);
        a *= pow(hw/(hw + L*.4), .55); if (a < .012) return; float mu = max(dot(v/d, uSun), 0.); vec3 col = uUp*1.3 + uSunCol*(.18 + .8*pow(mu, 6.))*cloudShade(w); // Flakes catch the lamps too, even under a dark cloud deck.
        if (uSpotN > .5) {
          col *= .16;
          for (int i = 0; i < MAX_SPOTS; i++) {
            if (float(i) >= uSpotN) break;
            vec4 lp = uSpotP[i], lc = uSpotC[i];
            vec3 L = lp.xyz - w; float d2 = dot(L, L), r2 = d2 * lp.w;
            if (r2 < 1.5) col += lc.rgb * (.14 / (2.2 + d2 * .14)) * smoothstep(1.5, .08, r2);
          }
        } else if (uStreet.y > .5) {
          col += vec3(.115,.15,.22);
          if (uStreet.z > .5) col += ringLight(w);
          if (uStreet.x > 0.) {
            vec2 lamp = vec2(abs(w.x)-uStreet.x+2.,mod(w.z+12.,24.)-12.);
            col += vec3(.62,.39,.20)*exp(-.035*dot(lamp,lamp));
          }
        }
        vC = applyFog(col, w); vS = vec4(hw, hw + L*.5, a, z);
        vec2 at = (s0 + s1)*.5 + n*q.y*vS.y + vec2(-n.y, n.x)*q.x*hw; gl_Position = vec4(at/(uRes*.5) - vec2(projectionMatrix[2][0], projectionMatrix[2][1]), 0., 1.); }`,
      frag: `uniform highp sampler2D uDepth; uniform sampler2D uNoise; uniform vec2 uNF, uRes; varying vec2 q; varying vec3 vC; varying vec4 vS; void main(){ float r = length(vec2(q.x*vS.x, max(0., abs(q.y)*vS.y - vS.y + vS.x)))/vS.x; if (vS.x > 3.) r *= .86 + .5*textureLod(uNoise, q*.11 + vS.zw*7., 0.).r; if (r > 1.) discard; float a = smoothstep(1., .1, r)*vS.z; if (a < .003) discard;
        float z = textureLod(uDepth, gl_FragCoord.xy/uRes, 0.).r; if (uNF.x*uNF.y/(uNF.y - z*(uNF.y - uNF.x)) < vS.w) discard; gl_FragColor = vec4(vC*a, a); }` });
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; engine.fxScene.add(this.mesh);
  }
  // how many flakes at most, and how fine the picture of what is in the way (0: none)
  quality(q) {
    const n = q.flakes ?? 30000; if (n !== this.max) { this.max = n; this.geo.dispose(); const o = new Float32Array(n * 4); for (let i = 0; i < o.length; i++) o[i] = Math.random(); this.geo.setAttribute('iO', new THREE.InstancedBufferAttribute(o, 4)); this.geo._maxInstanceCount = undefined; }
    const s = q.roof || 0; if ((this.t?.width || 0) !== s) { this.t?.depthTexture.dispose(); this.t?.dispose(); this.t = null; if (s) { const d = new THREE.DepthTexture(s, s, THREE.UnsignedIntType); d.minFilter = d.magFilter = THREE.NearestFilter; this.t = new THREE.WebGLRenderTarget(s, s, { depthTexture: d, depthBuffer: true, type: THREE.UnsignedByteType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); } this.u.uRoof.value = this.t?.depthTexture || null; this.u.uRoofD.value = 0; this.age = 1e9; }
  }
  // the surroundings as the falling snow sees them. The ground is left out (behind a ridge the wind itself drops), and so are the rider and the people
  look(game, cam) {
    const e = this.e, r = e.r, f = this.fall ||= V(), v = this.vv ||= V(); v.copy(this.air); const w = Math.hypot(v.x, v.z), s = clamp(w / Math.max(.8, -v.y), .5, 2); if (w > .05) f.set(v.x / w * s, -1, v.z / w * s).normalize(); else f.set(.4, -1, .3).normalize(); // never flatter than 63 degrees: the rest is stirred in from the sides
    const was = this.was ||= f.clone(); if (++this.age < 45 && this.roofAt.distanceTo(cam.position) < 5 && f.dot(was) > .995) return; this.age = 0; was.copy(f); this.roofAt.copy(cam.position); const c = this.oc ||= new THREE.OrthographicCamera(-R, R, R, -R, 0, FAR), F = game.forest;
    c.position.copy(cam.position).addScaledVector(this.u.uFwd.value, 8).addScaledVector(f, -NEAR); c.up.set(0, 1, 0); c.lookAt(v.copy(c.position).add(f)); c.updateMatrixWorld(); const no = this.skip ||= new Set([game.ground.mesh, ...F.lods.map(l => l.m), game.mesh.body, game.mesh.board, ...(game.props.people?.lods || []).map(l => l.m)]); for (const k of e.casters) k.m.visible = k.mesh.visible && k.maxC > 1 && !no.has(k.mesh);
    const sun = this.sun ||= V(), band = this.band ||= new THREE.Vector4(); sun.copy(G.uSun.value); band.copy(F.band.value); G.uSun.value.copy(f).negate(); F.band.value.set(0, .001, 0, .001); r.setRenderTarget(this.t); r.clear(true, true, false); r.render(e.shadowScene, c); r.setRenderTarget(null); G.uSun.value.copy(sun); F.band.value.copy(band); // every tree as a card that turns towards the snow
    this.u.uRoofM.value.makeTranslation(.5, .5, .5).multiply(this.sm ||= new THREE.Matrix4().makeScale(.5, .5, .5)).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); this.u.uRoofD.value = FAR;
  }
  // air: the wind at the lens (m/s, with what the slope does to it), snow: 0 to 1, dt: how much time has passed in the game, wall: and in the room
  update(game, dt, cam, air, snow, wall, warm) {
    const u = this.u, on = snow > .02; this.mesh.visible = on || warm; if (!on && !warm) { this.last.copy(cam.position); return; } const w = Math.hypot(air.x, air.z), gale = smooth(2, 9, w);
    this.air.set(air.x, Math.min(.2, air.y * .8 - 1.1), air.z); this.off.addScaledVector(this.air, dt); u.uGale.value = gale; u.uBig.value = lerp(1.45, .95, gale); cam.getWorldDirection(u.uFwd.value);
    if (dt > 1e-4) { const c = this.cc ||= V(); c.copy(cam.position).sub(this.last).divideScalar(dt); if (c.length() > 70) c.copy(this.cv); this.cv.lerp(c, .6); this.vel.copy(this.air).sub(this.cv); this.shut = this.e.blurK === 0 ? .0022 : .5 * Math.max(wall, 1 / 60) * Math.min(1, dt / Math.max(wall, 1e-4)); } this.last.copy(cam.position); u.uShut.value = this.shut;
    this.geo.instanceCount = Math.max(warm ? 3 : 0, Math.floor(this.max * clamp(snow))); if (this.t && game?.ready) this.look(game, cam);
  }
  clear() { this.off.set(0, 0, 0); this.age = 1e9; }
}
