// Light that has already bounced. Field: for every 2 m of the mountain, how bright the world is from each side, traced a few rays at a time
// through the shape of the land, the jumps and the forest, and read back as the light that falls on the snow for the next bounce.
import * as THREE from 'three';
import { G, AT, use, fsq, pass, rt, CLOUDSHADE } from './shaders.js';

const RAYS = 6; export const FW = 512, FH = 1024; // cells across and down, 2 m each
const HF = AT + `// here everything is measured from the middle of the field
uniform bool uCity; uniform highp sampler2D uComp, uMidH; uniform sampler2D uTree; float H(vec2 p){ vec2 a = abs(p); if (a.x < 510. && a.y < 1022.) return textureLod(uComp, vec2((p.x + 512.)/1024., (p.y + 1024.)/2048.), 0.).r; return textureLod(uMidH, p/8192. + .5, 0.).r; }
  vec4 T(vec2 p){ vec2 a = abs(p); return a.x < 510. && a.y < 1022. ? textureLod(uTree, vec2((p.x + 512.)/1024., (p.y + 1024.)/2048.), 0.) : vec4(0.); } // forest height, foliage density, building height and shop emission
  vec3 NN(vec2 p, float e){ return normalize(vec3(H(p - vec2(e, 0.)) - H(p + vec2(e, 0.)), 2.*e, H(p - vec2(0., e)) - H(p + vec2(0., e)))); }\n`;

export class Field {
  constructor(renderer) {
    this.r = renderer; this.frame = 0; this.round = 0; this.strip = 0; /* frame: how far the average has settled, held back while the weather moves. round: which rays are next. It only ever counts up, or the same few would be traced for ever and their noise would stay in the shade */ const o = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.sum = rt(FW, FH, { ...o, count: 3 }); this.sv = rt(FW, FH); this.atlas = rt(FW * 2, FH * 2); G.uGI.value = this.atlas.texture;
    this.comp = new Float32Array(FW * FH); this.compTex = new THREE.DataTexture(this.comp, FW, FH, THREE.RedFormat, THREE.FloatType); this.compTex.internalFormat = 'R32F'; this.compTex.minFilter = this.compTex.magFilter = THREE.LinearFilter; this.compTex.needsUpdate = true;
    this.tree = new Uint8Array(FW * FH * 4); this.treeTex = new THREE.DataTexture(this.tree, FW, FH, THREE.RGBAFormat, THREE.UnsignedByteType); this.treeTex.minFilter = this.treeTex.magFilter = THREE.LinearFilter; this.treeTex.needsUpdate = true;
    const hu = { uCity: { value: false }, uComp: { value: this.compTex }, uTree: { value: this.treeTex }, uMidH: G.uMidH, uSun: G.uSun };
    // which cells the sun reaches past the land near by (r) and far off (g), what the trees let through (b), and how much sky each one sees (a)
    this.svPass = fsq(HF + `uniform vec3 uSun; uniform vec4 uArea; void main(){ vec2 p = (vUv - .5)*uArea.xy; vec3 o = vec3(p.x, H(p) + uArea.z, p.y); float a = 1., b = 1., t = uArea.w, sky = 0., tr = 1.; bool wide = uArea.x > 4000.;
      for (int i = 0; i < 96; i++){ vec3 q = o + uSun*t; /* 96 steps reach 5.9 km: with 72 a peak further than 1.3 km shaded the land round the field, but not the field */ float h = H(q.xz), k = .5 + (q.y - h)/t*55.; a = min(a, k); if (t > 64.) b = min(b, k); /* the shadow maps see things up to 70 m off for certain */ float d = t*.065 + uArea.w*.35; if (!wide && t < 160.){ vec4 occ = T(q.xz); vec2 f = occ.rg*vec2(40., 1.); a = min(a, .5 + (q.y-h-occ.b*127.5)/t*55.); tr *= 1. - f.g*smoothstep(0., 1.5, h + f.r - q.y)*min(1., d*.4); } t += d; if (max(abs(q.x), abs(q.z)) > 4000.) break; }
      for (int k = 0; k < 12; k++){ float an = (float(k) + .5)/12.*6.2832; vec2 d = vec2(cos(an), sin(an)); float hz = 0., s = wide ? 12. : 3.; for (int i = 0; i < 14; i++){ hz = max(hz, (H(p + d*s) + (wide || !uCity ? 0. : T(p+d*s).b*127.5) - o.y)/s); s *= wide ? 1.45 : 1.6; } sky += 1./(1. + hz*hz); } sky /= 12.;
      vec2 r = smoothstep(0., 1., vec2(a, b)); vec3 n = NN(p, 8.); gl_FragColor = wide ? vec4(n.xz/-n.y, r.x, sky) : vec4(r, tr, sky); }`, { ...hu, uArea: { value: new THREE.Vector4() } });
    // even rays over the whole sphere from just above the snow. The sum of what they see, and of what they see times where they looked, is the first two bands of the light there
    this.giPass = fsq(`#define PI 3.14159265\nlayout(location = 0) out vec4 oR; layout(location = 1) out vec4 oG; layout(location = 2) out vec4 oB;\n` + HF + `uniform sampler2D uGI, uSV, uSky, uNoise; uniform vec3 uSun, uSunCol, uCloudO; uniform float uFrame, uCloud, uSnowLoad; uniform int uRays; uniform vec4 uFog, uWx;
      ${CLOUDSHADE}
      float hs(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y)*p.z); } vec3 sky(vec3 d){ return textureLod(uSky, vec2(atan(d.z, d.x)/(2.*PI) + .5, asin(clamp(d.y, -1., 1.))/PI + .5), 3.).rgb; }
      vec3 gath(vec2 u, vec3 n){ u = clamp(u, vec2(.001), vec2(.999))*.5; vec4 k = vec4(1., 2.*n); return max(vec3(dot(textureLod(uGI, u, 0.), k), dot(textureLod(uGI, u + vec2(.5, 0.), 0.), k), dot(textureLod(uGI, u + vec2(0., .5), 0.), k)), 0.); }
      void main(){ vec2 p = (vUv - .5)*vec2(1024., 2048.); vec3 n = NN(p, 2.), o = vec3(p.x, H(p), p.y) + n*.35; float cs = cloudShade(o + vec3(uAt.x, 0., uAt.y)); vec2 j0 = vec2(hs(vec3(gl_FragCoord.xy, 3.)), hs(vec3(gl_FragCoord.yx + 17., 9.))); oR = oG = oB = vec4(0.);
      for (int k = 0; k < uRays; k++){ vec2 u = fract(j0 + (uFrame*float(uRays) + float(k))*vec2(.7548776662, .5698402910)); float y = 1. - 2.*u.x, s = sqrt(1. - y*y), a = 6.2831853*u.y, t = 1.2; vec3 d = vec3(s*cos(a), y, s*sin(a)), L; int hit = 0; vec2 q; float windowLight = 0.;
        for (int i = 0; i < 20; i++){ vec3 w = o + d*t; q = w.xz; float h = H(q); if (w.y < h){ hit = 1; break; } vec4 occ = T(q);
          if (occ.b > .015 && w.y < h + occ.b*127.5) {
            hit = 3; windowLight = occ.a*smoothstep(0., 1., w.y-h)*(1. - smoothstep(3.,5.,w.y-h)); break;
          }
          vec2 f = occ.rg*vec2(40., 1.); if (w.y < h + f.r && fract(u.x*91.7 + float(i)*.618) < f.g*min(1., t*.22)){ hit = 2; break; } t *= 1.36; }
        if (hit > 0){ vec2 uv = vec2((q.x + 512.)/1024., (q.y + 1024.)/2048.); bool in_ = all(lessThan(abs(uv - .5), vec2(.498))); vec4 sv = in_ ? textureLod(uSV, uv, 0.) : vec4(1.); vec3 m = hit == 1 ? NN(q, 3.) : -d, e = in_ ? gath(uv, m) : sky(vec3(0., 1., 0.)), sun = uSunCol*sv.r*cs/PI;
          L = hit == 1 ? vec3(.88, .895, .91)*(sun*sv.b*max(dot(m, uSun), 0.) + e) : mix(vec3(.045, .06, .045), vec3(.80, .83, .87), .10 + .34*uSnowLoad)*(sun*max(dot(m, uSun)*.5 + .1, 0.)*mix(sv.b, 1., .25) + e);
          if (hit == 3) {
            vec3 wall = vec3(.21,.19,.17)*(e + sun*max(dot(m,uSun),0.));
            L = wall + vec3(1.,.49,.19)*windowLight*(.074 + .035*length(uSunCol));
          }
        }
        else L = min(sky(d), vec3(30.)) + uWx.w*uSunCol*max(uSun.y, .05)/PI;
        vec4 b = vec4(1., d)/float(uRays); oR += L.r*b; oG += L.g*b; oB += L.b*b; } }`, { ...hu, ...use('uSky', 'uSunCol', 'uCloud', 'uCloudO', 'uFog', 'uNoise', 'uWx', 'uGI', 'uSnowLoad'), uSV: { value: this.sv.texture }, uFrame: { value: 0 }, uRays: { value: RAYS } }, {},
      { glslVersion: THREE.GLSL3, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor });
    // the four parts side by side in one picture, because a snow shader has no texture slot to spare: red, green and blue light from each side, then sun, sky and height
    const soft = f => HF + `uniform sampler2D t; uniform vec4 uFog, uQ; void main(){ ivec2 p = ivec2(gl_FragCoord.xy - uQ.xy), s = ivec2(${FW - 1}, ${FH - 1}); vec4 v = (texelFetch(t, p, 0)*2. + texelFetch(t, max(p - ivec2(1, 0), ivec2(0)), 0) + texelFetch(t, min(p + ivec2(1, 0), s), 0) + texelFetch(t, max(p - ivec2(0, 1), ivec2(0)), 0) + texelFetch(t, min(p + ivec2(0, 1), s), 0))/6.; gl_FragColor = ${f}; }`;
    this.quad = this.sum.textures.map((t, i) => [t, i & 1, i >> 1, 'v']).concat([[this.sv.texture, 1, 1, 'vec4(v.rg, v.a, texelFetch(uComp, p, 0).r - uFog.z)']]).map(([t, x, y, f]) => { const m = fsq(soft(f), { uComp: hu.uComp, uFog: G.uFog, t: { value: t }, uQ: { value: new THREE.Vector4(x * FW, y * FH, 0, 0) } }); m.at = [x * FW, y * FH]; return m; });
  }
  // the forest as a low hill: how high, and how closed
  // what the trees hide of the sky, on a grid of 2 m
  crowns(T, A = new Uint8Array(this.tree.length)) { const X0 = T.ix, Z0 = T.iz; for (const t of T.trees) { const R = 1.2 + t.s * .16, x0 = Math.max(0, (t.x + X0 - R) / 2 | 0), x1 = Math.min(FW - 1, (t.x + X0 + R) / 2 | 0), z0 = Math.max(0, (t.z + Z0 - R) / 2 | 0), z1 = Math.min(FH - 1, (t.z + Z0 + R) / 2 | 0); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const d = Math.hypot(i * 2 + 1 - X0 - t.x, j * 2 + 1 - Z0 - t.z) / (R + .8), k = (j * FW + i) * 4; if (d < 1) { A[k] = Math.max(A[k], t.s * (1 - d * .8) / 40 * 255); A[k + 1] = Math.min(235, A[k + 1] + (1 - d) * 230); } } } return A; }
  plant(T, blocks, made) { const A = this.tree, X0 = T.ix, Z0 = T.iz; if (made) A.set(made); else this.crowns(T, A.fill(0));
    this.svPass.uniforms.uCity.value = !!blocks;
    // Keep snow elevation intact. Only visibility and bounce rays intersect the city volume.
    for (const b of blocks || []) {
      const yaw = b.yaw || 0, s = Math.sin(yaw), c = Math.cos(yaw), hw = b.w / 2, hd = b.d / 2;
      const rx = Math.abs(c) * hw + Math.abs(s) * hd, rz = Math.abs(s) * hw + Math.abs(c) * hd;
      const x0 = Math.max(0, Math.floor((b.x + X0 - rx) / 2)), x1 = Math.min(FW, Math.ceil((b.x + X0 + rx) / 2));
      const z0 = Math.max(0, Math.floor((b.z + Z0 - rz) / 2)), z1 = Math.min(FH, Math.ceil((b.z + Z0 + rz) / 2));
      for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) {
        if (yaw) {
          const dx = i * 2 + 1 - X0 - b.x, dz = j * 2 + 1 - Z0 - b.z;
          if (Math.abs(dx * c + dz * s) > hw || Math.abs(-dx * s + dz * c) > hd) continue;
        }
        const k = 4 * (j * FW + i);
        A[k + 2] = Math.min(255, Math.round(b.h * 2));
        A[k + 3] = b.row < 2 ? 200 : 0;
      }
    }
    this.treeTex.needsUpdate = true;
  }
  relight(mid) { this.compTex.needsUpdate = true; const a = this.svPass.uniforms.uArea.value; a.set(1024, 2048, .35, 2.2); pass(this.r, this.svPass, this.sv); if (mid) { a.set(8192, 8192, 4, 10); pass(this.r, this.svPass, mid); } this.frame = mid ? 0 : Math.min(this.frame, 4); this.strip = 0; }
  // the field has moved by so many cells: the light that was gathered goes with it, so nothing flickers while the new rounds come in
  move(dx, dz) {
    const S = this.sum, r = this.r, n = S.textures.length, u = this.mMove ||= fsq(`${S.textures.map((_, i) => `layout(location = ${i}) out highp vec4 o${i}; uniform highp sampler2D t${i};`).join(' ')} uniform vec2 d; void main(){ ivec2 p = clamp(ivec2(gl_FragCoord.xy + d), ivec2(0), ivec2(${FW - 1}, ${FH - 1})); ${S.textures.map((_, i) => `o${i} = texelFetch(t${i}, p, 0);`).join(' ')} }`, { d: { value: new THREE.Vector2() }, ...Object.fromEntries(S.textures.map((_, i) => ['t' + i, { value: null }])) }, {}, { glslVersion: THREE.GLSL3 });
    const to = S.clone(); to.scissorTest = false; const set = (T, x, y) => { T.textures.forEach((t, i) => { u.uniforms['t' + i].value = t; }); u.uniforms.d.value.set(x, y); }, ac = r.autoClear; r.autoClear = false; S.scissorTest = false; set(S, dx, dz); pass(r, u, to); set(to, 0, 0); pass(r, u, S); r.autoClear = ac; to.dispose(); this.frame = 6;
  }
  // part `i` of `n` of one more round of rays
  trace(i, n) {
    const r = this.r, u = this.giPass, ac = r.autoClear, y = Math.round(i * FH / n), h = Math.round((i + 1) * FH / n) - y, f = this.frame; u.uniforms.uFrame.value = this.round % 4096; u.blendAlpha = 1 / (f < 16 ? Math.min(f, 5) + 1 : f - 12); r.autoClear = false; const S = this.sum, A = this.atlas;
    S.scissor.set(0, y, FW, h); S.scissorTest = A.scissorTest = true; pass(r, u, S); for (const m of this.quad) { A.scissor.set(m.at[0], m.at[1] + y, FW, h); pass(r, m, A); } r.autoClear = ac;
  }
  // whole rounds while the picture is still settling, then a strip a frame; `rest` strips to a round. Once it has settled it costs nothing, unless the weather is moving
  update(per, live, rest = 3, max = 150) {
    if (this.frame < 24) { for (let k = 0; k < per; k++) { this.trace(0, 1); this.frame++; this.round++; } return; } if (live) this.frame = Math.min(this.frame, rest > 11 ? 36 : 76); /* where a round is quick, more of them are averaged */ else if (this.frame >= max) return;
    if (rest > 11) { if ((this.tick = (this.tick || 0) + 1) % 4) return; rest = Math.round(rest / 4); } // few and wide costs less than many and narrow
    this.trace(this.strip, rest); if (++this.strip >= rest) { this.strip = 0; this.frame++; this.round++; }
  }
}
