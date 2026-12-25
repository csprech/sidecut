// One sharp, calm picture out of many: every frame is drawn from a camera shifted by a fraction of a pixel, and the frames are added up along the way things moved.
// Drawn at full size this is anti-aliasing. Drawn smaller, the same samples rebuild the full size. The parts, each from published work:
//   motion of things that move by themselves: their vertex shader run twice, with this frame's and last frame's values
//   history kept inside the colours around a pixel: B. Karis, High Quality Temporal Supersampling (2014); M. Salvi, An Excursion in Temporal Supersampling (2016)
//   sharp history lookup: J. Jimenez, Filmic SMAA (2016). Sample counts and disocclusion by depth: in the spirit of AMD FSR 2 (2022)
import * as THREE from 'three';
import { fsq, pass, rt } from './shaders.js';

// colours are averaged the way they will be seen, so one very bright sample does not win over seven dark ones. y: brightness, then two colour differences
export const SPACE = `const float KT = .15; vec3 enc(vec3 c){ c = clamp(c, 0., 900.); c /= 1. + KT*max(c.r, max(c.g, c.b)); return vec3(dot(c, vec3(.25, .5, .25)), .5*(c.r - c.b), dot(c, vec3(-.25, .5, -.25))); }
  vec3 dec(vec3 y){ float t = y.x - y.z; vec3 c = max(vec3(t + y.y, y.x + y.z, t - y.y), 0.); return c/max(1. - KT*max(c.r, max(c.g, c.b)), .0075); }\n`;
const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
const FIXED = /^(uEye|uCam|uFoc|uLod|uSun|uRes)/; // these follow the camera or the light: a card that turns to face you has not moved

// runs a vertex shader twice in one: once as it is, once with every uniform and matrix it had a frame ago
export function twice(src, inst) {
  src = src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, ''); const own = [], names = new Set(['main']), T = '(?:void|float|int|uint|bool|[iu]?vec[234]|mat[234])';
  for (const m of src.matchAll(/uniform\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+([^;]+);/g)) if (!/sampler/.test(m[1])) for (const d of m[2].split(',')) { const [, n, a = ''] = /(\w+)\s*(\[[^\]]*\])?/.exec(d.trim()); own.push([m[1], n, a]); names.add(n); }
  src = src.replace(/\bflat\s+(?=varying\b)/g, ''); for (const m of src.matchAll(/varying\s+(?:(?:highp|mediump|lowp)\s+)?\w+\s+([^;]+);/g)) for (const d of m[1].split(',')) names.add(d.trim().replace(/\[.*/, ''));
  let depth = 0, top = '', from = 0; const fixed = []; for (let i = 0; i < src.length; i++) { const c = src[i]; if (c === '{') { if (!depth) top += '{}'; depth++; } else if (c === '}') { if (!--depth) from = i + 1; } else if (!depth) { top += c; if (c === ';') { const s = src.slice(from, i + 1).replace(/^(\s*#[^\n]*\n)*\s*/, ''); if (/^const\s/.test(s)) fixed.push(s); else { const v = new RegExp(`^(?:(?:highp|mediump|lowp)\\s+)?${T}\\s+([\\s\\S]*);$`).exec(s); let k = 0; if (v) for (const d of [...v[1]].map(x => (k += x === '(' || x === '[' ? 1 : x === ')' || x === ']' ? -1 : 0, x === ',' && k ? ' ' : x)).join('').split(',')) names.add(/\w+/.exec(d)[0]); } from = i + 1; } } } for (const m of top.matchAll(new RegExp(`${T}\\s+(\\w+)\\s*\\(`, 'g'))) names.add(m[1]);
  const flat = src.replace(/varying\s+/g, ''), now = flat.replace(/\bvoid\s+main\s*\(/, 'void N_main('); let was = fixed.reduce((a, s) => a.replace(s, ''), flat).replace(/attribute\s+[^;]+;/g, '').replace(/uniform\s+(?:(?:highp|mediump|lowp)\s+)?\w*sampler\w*\s+[^;]+;/g, '');
  was = was.replace(new RegExp(`\\b(${[...names].join('|')})\\b`, 'g'), 'P_$1').replace(/\bmodelViewMatrix\b/g, '(P_view*P_model)').replace(/\bmodelMatrix\b/g, 'P_model').replace(/\bviewMatrix\b/g, 'P_view').replace(/\bprojectionMatrix\b/g, 'P_proj').replace(/\bcameraPosition\b/g, 'P_eye').replace(/\binstanceMatrix\b/g, 'P_inst');
  return { own, vert: `${inst ? 'attribute mat4 P_inst;\n' : ''}uniform mat4 P_model, P_view, P_proj; uniform vec3 P_eye; uniform vec2 P_jit; varying vec4 vNow, vWas;\n${now}\n${was}\nvoid main(){ P_main(); vWas = gl_Position; N_main(); vNow = gl_Position; vNow.xy -= P_jit*vNow.w; }` };
}
const copyOf = v => v?.isTexture || v === null || typeof v !== 'object' ? v : Array.isArray(v) || ArrayBuffer.isView(v) ? v.map(copyOf) : v.clone?.() ?? v;
const store = (to, v) => { if (v === null || typeof v !== 'object' || v.isTexture) return v; if (Array.isArray(v) || ArrayBuffer.isView(v)) { for (let i = 0; i < v.length; i++) to[i] = store(to[i], v[i]); return to; } return to.copy?.(v) ?? v; };
const same = (a, b) => { if (a === b) return true; if (a === null || b === null || typeof a !== 'object') return false; if (Array.isArray(a) || ArrayBuffer.isView(a)) { for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false; return true; } return a.equals?.(b) ?? false; };

export class Temporal {
  constructor(e) {
    this.e = e; this.M = new Map(); this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.n = 0; this.jit = new THREE.Vector2(); this.was = new THREE.Vector2(); this.uJit = { value: new THREE.Vector2() }; this.uView = { value: new THREE.Matrix4() }; this.uProj = { value: new THREE.Matrix4() }; this.uEye = { value: new THREE.Vector3() }; this.proj = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.dir = new THREE.Vector3(); this.pv = new THREE.Matrix4(); this.fr = new THREE.Frustum(); this.ball = new THREE.Sphere(); this.seen = false;
    const D = e.depthLib, du = { uDepth: e.uDepth, uNF: e.uNF, uProjI: e.uProjI }, T = () => ({ value: null }), V2 = () => ({ value: new THREE.Vector2() }), V4 = () => ({ value: new THREE.Vector4() });
    this.frag = D + `varying vec4 vNow, vWas; uniform float uKind; void main(){ float a = lin(texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r), b = lin(gl_FragCoord.z); if (abs(a - b) > .012*b + 2.*fwidth(b) + .004) discard; vec2 p = vNow.xy/vNow.w, q = vWas.xy/vWas.w; gl_FragColor = vec4((p - q)*.5, vWas.w, uKind); }`; this.du = du;
    // per pixel: how far it moved across the picture, how far away it is (negative: the rider, whom the camera follows) and how far away it was. Beside an edge the nearer side counts, so an outline moves with what is in front; depth is straight along a plane, so a slope is no edge
    this.mAux = fsq(D + `uniform sampler2D v, t; uniform mat4 uRe; uniform vec2 uJit, px; void main(){ ivec2 p = ivec2(gl_FragCoord.xy), hi = textureSize(uDepth, 0) - 1, b = p; float y = texelFetch(uDepth, p, 0).r, z = y; for (int i = 0; i < 4; i++){ ivec2 o = ivec2(i < 2 ? -1 : 1, (i & 1) == 0 ? -1 : 1), s = clamp(p + o, ivec2(0), hi); float k = texelFetch(uDepth, s, 0).r; if (k < z && k < y - 3.*abs(texelFetch(uDepth, clamp(p - o, ivec2(0), hi), 0).r - y) - .015*(1. - y)){ z = k; b = s; } }
      vec2 uv = (vec2(b) + .5)*px - uJit*.5; vec4 q = uRe*vec4(uv*2. - 1., z*2. - 1., 1.), m = texelFetch(v, b, 0); float L = lin(z), W = q.w*L; vec2 u = uv - (q.xy/q.w*.5 + .5);
        if (m.a < .5) for (int i = 0; i < 9; i++){ ivec2 s = b + ivec2(i % 3, i/3) - 1; vec4 k = texelFetch(v, clamp(s, ivec2(0), hi), 0); if (k.a > .5 && abs(k.z - W) < .06*W + .06 && abs(lin(texelFetch(uDepth, clamp(s, ivec2(0), hi), 0).r) - L) < .04*L + .1){ m = k; break; } } // an outline has pixels that only some of the samples hit
        if (m.a > .5){ u = m.xy; W = m.z; } gl_FragColor = vec4(u, m.a > 1.5 && texelFetch(t, b, 0).a < .5 ? -L : L, W); }`, { ...du, v: T(), t: T(), uRe: { value: new THREE.Matrix4() }, uJit: this.uJit, px: V2() });
    // Each step the old picture is moved it loses some detail, so the faster it moves the less of it is kept. Drawn smaller, the fresh samples are spread with a Lanczos filter, which keeps detail (after FSR 2). The rider moves too fast to add up many of them, so there the filter is soft and hides the steps
    this.mRes = fsq(SPACE + `const float RING = .2; uniform sampler2D c, a, h, w; uniform vec4 uIn, uOut, uK, uJ; uniform vec2 uS; // uS: memory for a rider who moves fast across the picture, and how wide a fresh pixel looks around.
      // uJ: where in the pixel this frame and the last one looked. uIn, uOut: size and one pixel. uK: longest memory of what moves, 1 to forget everything, 1 if last frame's distances are known, how much larger the picture is than what was drawn
      vec3 at(ivec2 p){ vec3 k = texelFetch(c, clamp(p, ivec2(0), ivec2(uIn.xy) - 1), 0).rgb;
      #ifdef DONE
        return k;
      #else
        return enc(k);
      #endif
      }
      vec4 old(vec2 uv){ vec2 s = uv*uOut.xy, i = floor(s - .5) + .5, f = s - i, w0 = f*(-.75 + f*(1.5 - .75*f)), w1 = 1. + f*f*(-2.25 + 1.25*f), w2 = f*(.75 + f*(1.5 - 1.25*f)), w3 = f*f*(-.75 + .75*f), w12 = w1 + w2, t0 = (i - 1.)*uOut.zw, t3 = (i + 2.)*uOut.zw, t12 = (i + w2/w12)*uOut.zw;
        vec3 m = textureLod(h, t12, 0.).rgb, a = textureLod(h, vec2(t12.x, t0.y), 0.).rgb, b = textureLod(h, vec2(t0.x, t12.y), 0.).rgb, c = textureLod(h, vec2(t3.x, t12.y), 0.).rgb, d = textureLod(h, vec2(t12.x, t3.y), 0.).rgb, r = m*w12.x*w12.y + a*w12.x*w0.y + b*w0.x*w12.y + c*w3.x*w12.y + d*w12.x*w3.y;
        vec3 lo = min(m, min(min(a, b), min(c, d))), hi = max(m, max(max(a, b), max(c, d))), g = (hi - lo)*RING; return vec4(clamp(r/(w12.x*w12.y + w12.x*(w0.y + w3.y) + w12.y*(w0.x + w3.x)), lo - g, hi + g), abs(texelFetch(h, ivec2(uv*uOut.xy), 0).a)); }
      void main(){ vec2 rp = vUv*uIn.xy + uJ.xy; ivec2 i = ivec2(floor(rp)); vec2 f = rp - vec2(i) - .5; vec4 A = texelFetch(a, clamp(i, ivec2(0), ivec2(uIn.xy) - 1), 0); vec2 hu = vUv - A.xy; float mv = length(A.xy*uOut.xy), rider = step(A.z, 0.);
        bool gone = uK.y > .5 || A.w <= 0. || any(greaterThan(abs(hu - .5), vec2(.5))); float seen = 1.; if (!gone && uK.z > .5){ vec2 g = hu*uIn.xy + uJ.zw - .5, q = fract(g); ivec2 b = ivec2(floor(g)), m = ivec2(uIn.xy) - 1; seen = 0.; for (int k = 0; k < 4; k++){ ivec2 o = ivec2(k & 1, k >> 1); if (abs(texelFetch(w, clamp(b + o, ivec2(0), m), 0).z) > A.w*.94 - .05) seen += (o.x == 1 ? q.x : 1. - q.x)*(o.y == 1 ? q.y : 1. - q.y); } gone = seen < .04; } // what stood nearer a frame ago hid this place
        vec4 H = gone ? vec4(0.) : old(hu); float N = gone ? 0. : seen*min(H.a, mix(mix(16., uK.x, smoothstep(.02, .6, mv)), 2., smoothstep(2., 8., mv))), kn = mix(uS.y, 5.*uK.w, smoothstep(1., 6., N)), sw = 0., sb = 0.; bool fine = uK.w > 1.15 && rider < .5 && N > .9; if (uK.w > 1.15 && rider > .5) kn = mix(kn, 1.7, smoothstep(.4, 2.5, mv)); vec3 s = vec3(0.), m1 = s, m2 = s, lo = vec3(1e3), hi = -lo;
        vec3 ox = vec3(-1., 0., 1.) - f.x, oy = vec3(-1., 0., 1.) - f.y, gx = exp(-kn*ox*ox), gy = exp(-kn*oy*oy), bx = exp(-.6*ox*ox), by = exp(-.6*oy*oy);
        for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++){ vec3 k = at(i + ivec2(x, y) - 1); float g = gx[x]*gy[y], b = bx[x]*by[y]; if (fine){ float q = min(ox[x]*ox[x] + oy[y]*oy[y], 4.), u = .4*q - 1., v = .25*q - 1.; g = (1.5625*u*u - .5625)*v*v; } s += k*g; sw += g; m1 += k*b; m2 += k*k*b; sb += b; lo = min(lo, k); hi = max(hi, k); }
        s = clamp(s/sw, lo, hi); m1 /= sb; vec3 sd = sqrt(max(m2/sb - m1*m1, 0.)); float ga = mix(1.35, 1., clamp(mv*.5, 0., 1.)); vec3 e = max(sd*ga, vec3(.0015)), bl = max(lo, m1 - e), bh = min(hi, m1 + e); float conf = exp(-1.6*uK.w*uK.w*dot(f, f));
        if (!gone){ vec3 ce = (bl + bh)*.5, ex = (bh - bl)*.5 + 1e-4, d = H.rgb - ce, u = abs(d/ex); float k = max(u.x, max(u.y, u.z)); if (k > 1.) H.rgb = ce + d/k; if (rider > .5) N = min(N, mix(5., uS.x, smoothstep(.4, 2.5, mv))); }
        float al = conf/(N + conf); vec3 r = mix(H.rgb, s, gone ? 1. : al); if (!(r.x >= 0.)) r = vec3(0.); N = min(N + conf, 16.); gl_FragColor = vec4(r, max(N, .01)*(rider > .5 ? -1. : 1.)); }`,
      { c: T(), a: T(), h: T(), w: T(), uIn: V4(), uOut: V4(), uK: V4(), uJ: V4(), uS: V2() });
    this.mEnc = fsq(SPACE + 'uniform sampler2D t; void main(){ gl_FragColor = vec4(enc(texelFetch(t, ivec2(gl_FragCoord.xy), 0).rgb), 1.); }', { t: T() }); // where nothing is laid over the frame, its colours are turned once instead of nine times
    // back to light, with the smear a shutter leaves. The rider is held by the camera, so nothing of them is smeared and nothing of them bleeds into the snow behind
    this.mOut = fsq(SPACE + `uniform sampler2D t, a; uniform float uBlur; uniform vec4 uOut; void main(){ vec4 c = textureLod(t, vUv, 0.); vec3 s = c.rgb;
      #ifdef EDGE
      if (c.a < 0. && c.a > -5.){ vec2 p = uOut.zw; float a1 = textureLod(t, vUv - p, 0.).x, a2 = textureLod(t, vUv + vec2(p.x, -p.y), 0.).x, a3 = textureLod(t, vUv + vec2(-p.x, p.y), 0.).x, a4 = textureLod(t, vUv + p, 0.).x, lo = min(c.x, min(min(a1, a2), min(a3, a4))), hi = max(c.x, max(max(a1, a2), max(a3, a4))); if (hi - lo > (EDGE > 1 ? .08 : .03)){ vec2 d = vec2(a3 + a4 - a1 - a2, a1 + a3 - a2 - a4); d = clamp(d/(min(abs(d.x), abs(d.y)) + max((a1 + a2 + a3 + a4)*.03, .008)), -6., 6.)*p; vec3 u = .5*(textureLod(t, vUv - d/6., 0.).rgb + textureLod(t, vUv + d/6., 0.).rgb), v = .5*u + .25*(textureLod(t, vUv - d*.5, 0.).rgb + textureLod(t, vUv + d*.5, 0.).rgb); s = mix(s, EDGE > 1 ? mix(s, u, .6) : v.x < lo || v.x > hi ? u : v, smoothstep(-5., -4., c.a)); } } // the outline of a rider who spins has too few frames to be smooth: it is smoothed along its edge (after T. Lottes, FXAA), a little less where the drawing had four samples a pixel
      #endif
      #ifdef BLUR
      if (c.a > 0. && uBlur > 0.){ vec2 v = textureLod(a, vUv, 0.).xy*uBlur; float l = length(v); v *= min(1., .045/max(l, 1e-6)); l = length(v*uOut.xy); if (l > .8){ float j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5, n = clamp(ceil(l*.5), 3., 8.), w = 1.; for (float i = -n; i <= n; i++){ if (i == 0.) continue; vec4 k = textureLod(t, vUv + v*(i + j)/(2.*n + 1.), 0.); float g = smoothstep(-.2, .6, k.a); s += k.rgb*g; w += g; } s /= w; } }
      #endif
      gl_FragColor = vec4(dec(s), 1.); }`, { t: T(), a: T(), uBlur: { value: 0 }, uOut: V4() });
  }
  // ---- what moves by itself: found by looking at what changed since the last frame, so new things in the scene need no list
  scan(ground) {
    const r = this.e.r; for (const [o, m] of this.M) if (o.parent !== this.e.scene || o.material !== m.src || m.im && m.im !== o.instanceMatrix) { this.scene.remove(m.o); m.o.material.dispose(); this.M.delete(o); }
    for (const o of this.e.scene.children) {
      if (!o.isMesh || this.M.has(o) || o === ground?.mesh || o.userData.still || ![o.material].flat()[0].isShaderMaterial) continue; const all = [o.material].flat(), s = all[0]; if (s.glslVersion) { this.M.set(o, { src: o.material, o: new THREE.Object3D(), idle: true }); continue; } const { own, vert } = twice(s.vertexShader, o.isInstancedMesh), U = own.filter(([, n]) => !FIXED.test(n) && s.uniforms[n]), drive = U.length > 0; if (!drive && o.matrixAutoUpdate && !o.isInstancedMesh) { this.M.set(o, { src: o.material, o: new THREE.Object3D(), idle: true }); continue; }
      const u = { ...s.uniforms, ...this.du, uKind: { value: /gl_FragColor = vec4\([^;]*, 0\.\)/.test(s.fragmentShader) ? 2 : 1 }, P_jit: this.uJit, P_view: this.uView, P_proj: this.uProj, P_eye: this.uEye, P_model: { value: new THREE.Matrix4() } }; for (const [, n] of own) u['P_' + n] = { value: copyOf(s.uniforms[n]?.value) };
      const m = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: 'precision highp float;\n' + this.frag, uniforms: u, defines: Object.assign({}, ...all.map(a => a.defines)), side: THREE.DoubleSide, depthTest: false, depthWrite: false }); let q; if (o.isInstancedMesh) { q = new THREE.InstancedMesh(o.geometry, m, 1); q.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(o.instanceMatrix.array.length), 16); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); } else q = new THREE.Mesh(o.geometry, m); q.frustumCulled = false; q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false;
      const e = { src: o.material, o: q, U: U.map(([, n]) => [s.uniforms[n], u['P_' + n]]), all: own.filter(([, n]) => s.uniforms[n]).map(([, n]) => [s.uniforms[n], u['P_' + n]]), P: u.P_model.value, fresh: true, v: -1 }; if (o.isInstancedMesh) { e.im = o.instanceMatrix; e.old = new Float32Array(e.im.array); e.pi = new THREE.InstancedBufferAttribute(new Float32Array(e.old.length), 16); e.pi.setUsage(THREE.DynamicDrawUsage); o.geometry.setAttribute('P_inst', e.pi); }
      this.M.set(o, e); this.scene.add(q); r.compile(q, this.e.cam, this.scene);
    }
  }
  warm(ground) { this.scan(ground); const s = this.quad ||= new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); for (const m of [this.mAux, this.mRes, this.mOut, ...(this.e.plain ? [this.mEnc] : [])]) { s.material = m; this.e.r.compile(s, this.e.cam, this.e.lum ||= new THREE.Scene()); } } // asks for its shaders before the first picture is drawn, so the driver builds them on the side
  motion(ground, vel, cut) { // draws the motion of whatever moved, on top of nothing: the rest follows from the camera
    this.scan(ground); if (!this.hot) { this.hot = true; for (const m of this.M.values()) m.o.visible = !m.idle; this.e.r.setRenderTarget(vel); this.e.r.render(this.scene, this.e.cam); } /* once while loading: the driver finishes a shader only at its first draw, 0.13 s for the clothes */ let any = 0; this.fr.setFromProjectionMatrix(this.pv.multiplyMatrices(this.proj, this.e.cam.matrixWorldInverse)); for (const [o, m] of this.M) { if (m.idle) continue; const q = m.o; q.visible = false; if (!o.visible || m.fresh || cut) { m.fresh = !o.visible; continue; } if (o.isInstancedMesh ? m.v === o.instanceMatrix.version : same(m.P, o.matrixWorld) && m.U.every(([a, b]) => same(a.value, b.value))) continue; q.geometry = o.geometry; q.matrixWorld.copy(o.matrixWorld); if (o.isInstancedMesh && !(q.count = this.seenOf(o, m))) continue; if (!(q.geometry.index?.count || q.geometry.attributes.position?.count)) continue; q.visible = true; any++; }
    const r = this.e.r; r.setRenderTarget(vel); r.setClearColor(0, 0); r.clear(true, false, false); this.uDraw = any; if (any) r.render(this.scene, this.e.cam);
  }
  seenOf(o, m) { // of many copies only those in view that moved by more than a third of a pixel are drawn: where each is now, and where it was
    const G = o.geometry; if (!G.boundingSphere) G.computeBoundingSphere(); const a = m.im.array, to = m.o.instanceMatrix, S = this.ball, c = G.boundingSphere, E = this.e, px = E.cam.projectionMatrix.elements[5] * E.h * .5 / .33; let n = 0;
    for (let i = 0; i < o.count * 16; i += 16) { S.center.set(a[i + 12], a[i + 13], a[i + 14]).applyMatrix4(o.matrixWorld); S.radius = (c.radius + c.center.length()) * Math.hypot(a[i], a[i + 1], a[i + 2]); if (Math.hypot(a[i + 12] - m.old[i + 12], a[i + 13] - m.old[i + 13], a[i + 14] - m.old[i + 14]) * px < S.center.distanceTo(E.cam.position) - S.radius || !this.fr.intersectsSphere(S)) continue; for (let k = 0; k < 16; k++) { to.array[n + k] = a[i + k]; m.pi.array[n + k] = m.old[i + k]; } n += 16; }
    if (n) for (const x of [to, m.pi]) { x.clearUpdateRanges(); x.addUpdateRange(0, n); x.needsUpdate = true; } return n / 16;
  }
  keep(cam) { // remember this frame for the next one
    for (const [o, m] of this.M) { if (m.idle) continue; m.P.copy(o.matrixWorld); for (const [a, b] of m.all) b.value = store(b.value, a.value); if (m.pi && m.v !== m.im.version) { m.old.set(m.im.array); m.v = m.im.version; } }
    this.uView.value.copy(cam.matrixWorldInverse); this.uProj.value.copy(this.proj); this.uEye.value.copy(cam.position); this.vp.multiplyMatrices(this.proj, cam.matrixWorldInverse);
  }
  // where in the pixel this frame looks: a sequence that covers the pixel evenly after any number of frames, longer when fewer pixels are drawn
  shift(cam, w, h, ratio) { const n = Math.ceil(8 * ratio * ratio), i = this.n++ % n + 1, x = halton(i, 2) - .5, y = halton(i, 3) - .5; this.was.copy(this.jit); this.jit.set(x, y); this.uJit.value.set(2 * x / w, 2 * y / h); this.proj.copy(cam.projectionMatrix); const m = cam.projectionMatrix.elements; m[8] -= this.uJit.value.x; m[9] -= this.uJit.value.y; }
  unshift(cam) { cam.projectionMatrix.copy(this.proj); }
}
