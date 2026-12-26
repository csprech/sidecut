// The plates of a broken slab (../slab.js). Their top is the snow that lay there: drawn with the ground's own shader, which is asked about the place where each point lay before anything moved, and only lit where it is now.
// So nothing changes in the picture when the ground under them is taken away; all one sees is the crack that opens, and then the pieces going apart. Their sides show the layers the wind has laid down.
import * as THREE from 'three';
import { material, use, fsq, pass, rt } from './shaders.js'; import { TRACKS } from './snow.js'; import { FRAG } from './ground.js';
import { MAXP, EDGE } from '../slab.js'; import { clamp, smooth, bspline } from '../util.js';
const PW = 1024, PH = 2048, V = EDGE * 5 + 1, TX = 5, F3 = 'vec3 rot(vec3 v, vec4 q){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }\n';
// one point of a piece. T: where the piece is, q: how it is turned, C: where its middle lay, s: how much of it is left
const VERT = `attribute vec3 aR, aN; attribute vec4 aE; uniform highp sampler2D uPc; varying vec3 vP, vW, vNs; varying float vD, vPath, vTk; varying vec4 vWood, vQ, vE; varying vec3 vV; ${F3}
  vec4 pc(int k){ return texelFetch(uPc, ivec2(int(aE.w + .5)*${TX} + k, 0), 0); }
  vec3 place(){ vec4 T = pc(0), C = pc(2), v = pc(3), w = pc(4); vQ = pc(1); vTk = w.w; vec3 l = aR - C.xyz; l.xz *= T.w; l = rot(l, vQ); vP = aR; vE = vec4(aE.xyz, C.w); vNs = rot(aN, vQ); vV = v.xyz + cross(w.xyz, l); return T.xyz + l; }\n`;
// the ground's shader, asked about the place of rest and lit at the place where the snow is now
const swap = (s, L) => L.reduce((s, [a, b, n = 1]) => { if (s.split(a).length - 1 < n) throw new Error('plates: the ground has changed: ' + a); return s.split(a).join(b); }, s);
const SKIN = () => swap(FRAG, [
  ['varying vec3 vP; varying float vD, vPath;', F3 + 'varying vec3 vP, vW, vNs; varying float vD, vPath, vTk; varying vec4 vQ, vE;'],
  ['float inMap(vec2 p, vec4 o){ vec2 a = abs(p - o.xy)/o.z; return ', 'float inMap(vec2 p, vec4 o){ vec2 a = abs(p - o.xy)/o.z; return vTk*'],
  ['V = normalize(uCam - P)', 'V = normalize(uCam - vW)'],
  ['applyFog(c, P)', 'applyFog(c, vW)'], ['sunVis(P, Nm)', 'sunVis(vW, Nm)'], ['snowAmb(P, Nm, N)', 'snowAmb(vW, Nm, N)'], ['snowShade(P, ', 'snowShade(vW, '],
  ['float ao = sn.ao*', 'Nm = rot(Nm, vQ); N = rot(N, vQ); Gn = rot(Gn, vQ); float ao = sn.ao*'],
  ['if (uWx.y > .01 && d < 520.){', '{ float e = vE.x + (ns(vP.xz*2.3) - .5)*.03 + (ns(vP.xz*.6) - .5)*.02, w = .016 + .0016*d; c *= mix(vec3(1.), vec3(.20, .24, .31), smoothstep(w*1.5 + .008, w*.4, e)*vE.w); } /* the crack: dark, a finger wide */ if (uWx.y > .01 && d < 520.){'],
  ['void main(){ if (uWater', `void side(){ vec3 P = vW, V = normalize(uCam - P), n0 = normalize(vNs); float d = distance(uCam, P), u = vE.z, fp = fwidth(vP.y) + fwidth(vP.x) + fwidth(vP.z); gX = dFdx(vP.xz); gY = dFdy(vP.xz); vec2 a = vec2(dot(vP.xz, vec2(.7, .7)), dot(vP.xz, vec2(-.7, .7)));
    float b = texture2D(uNoise, vec2(a.x*.021 + a.y*.017, u*.61 + .2)).r - .5, b2 = texture2D(uNoise, vec2(a.x*.05 + a.y*.03, u*2.3 + .6)).r - .5; vec3 q = vP*2.1, bump = vec3(texture2D(uNoise, q.yz).r, texture2D(uNoise, q.zx + .4).r, texture2D(uNoise, q.xy + .7).r) - .5; bump += (vec3(texture2D(uNoise, q.zy*3.7).r, texture2D(uNoise, q.xz*3.7 + .3).r, texture2D(uNoise, q.yx*3.7 + .6).r) - .5)*.7;
    vec3 up = normalize(rot(vec3(0., 1., 0.), vQ)), N = normalize(n0 + bump*.75*smoothstep(.09, .01, fp) + up*b2*.35), G0 = up; float sv = sunVis(P, n0); vec3 amb = snowAmb(P, G0, normalize(mix(G0, N, .55))); Snow k; k.s = k.g = vec2(0.); k.pack = k.dep = k.hard = 0.; k.grain = .5; k.fluff = k.dim = k.glaze = 1.; k.sh = vec3(1.); k.ao = mix(1., .52, smoothstep(.25, 1.05, u))*(1. + b*.25);
    vec3 H = normalize(V + uSun), t = vec3(.965, .975, .985)*(1. + b*.16 + b2*.10)*mix(vec3(1.), vec3(.86, .90, .95), smoothstep(.9, .99, u)); gl_FragColor = vec4(applyFog(snowShade(P, N, N, n0, V, d, sv, amb, k, t, 0., vP.xz, vec3(0., 0., 1.)), P), 1.); }
  void main(){ if (vE.y > .5){ side(); return; } if (uWater`],
]);

export class PlateView {
  constructor(e, ground) {
    this.e = e; this.r = e.r; this.g = ground; this.ver = -1; this.areas = 0; const N = MAXP * V, g = this.geo = new THREE.BufferGeometry(), at = (k, n) => { const a = new THREE.BufferAttribute(new Float32Array(N * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.at = [at('aR', 3), at('aN', 3), at('aE', 4)]; g.setAttribute('position', this.at[0]);
    const ix = new Uint32Array(MAXP * EDGE * 7 * 3); let k = 0; for (let p = 0; p < MAXP; p++) { const o = p * V, E = EDGE; for (let i = 0; i < E; i++) { const j = (i + 1) % E, q = (a, b, c, d) => { ix[k++] = o + a; ix[k++] = o + b; ix[k++] = o + c; ix[k++] = o + b; ix[k++] = o + d; ix[k++] = o + c; }; q(i, E + i, j, E + j); q(E + i, 2 * E + i, E + j, 2 * E + j); ix[k++] = o + 2 * E + i; ix[k++] = o + 5 * E; ix[k++] = o + 2 * E + j; q(4 * E + i, 3 * E + i, 4 * E + j, 3 * E + j); } } g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setDrawRange(0, 0);
    this.D = new Float32Array(MAXP * TX * 4); const t = this.tex = new THREE.DataTexture(this.D, MAXP * TX, 1, THREE.RGBAFormat, THREE.FloatType); t.internalFormat = 'RGBA32F'; t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; this.u = { uPc: { value: t } };
    // the slopes and the kinds of snow as they were before it broke
    const mip = { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4 }; this.nWas = rt(PW, PH, mip); this.sWas = rt(PW, PH, { ...mip, type: THREE.UnsignedByteType }); this.copy = fsq('uniform sampler2D t; void main(){ gl_FragColor = texelFetch(t, ivec2(gl_FragCoord.xy), 0); }', { t: { value: null } });
    const m = this.mat = material({ side: THREE.DoubleSide, uniforms: { ...ground.mat.uniforms, uPlayN: { value: this.nWas.texture }, uSurf: { value: this.sWas.texture }, ...this.u }, vert: 'uniform sampler2D uPath;' + VERT + 'void main(){ vW = place(); vD = distance(vW, cameraPosition); vWood = vec4(0.); vPath = textureLod(uPath, vec2((aR.z + 1024.)/2048., (aR.x + 512.)/1024.), 0.).r; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }', frag: SKIN() });
    const dep = new THREE.ShaderMaterial({ vertexShader: 'precision highp float;\n' + VERT + 'void main(){ gl_Position = projectionMatrix*viewMatrix*vec4(place(), 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }', uniforms: this.u, side: THREE.DoubleSide }), tm = e.tm;
    const mot = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...tm.du, uKind: { value: 1 }, P_view: tm.uView, P_proj: tm.uProj, P_jit: tm.uJit, uDt: this.uDt = { value: 0 }, ...this.u }, vertexShader: 'precision highp float; uniform mat4 P_view, P_proj; uniform vec2 P_jit; uniform float uDt; varying vec4 vNow, vWas;\n' + VERT + 'void main(){ vec3 P = place(); vWas = P_proj*(P_view*vec4(P - vV*uDt, 1.)); gl_Position = projectionMatrix*viewMatrix*vec4(P, 1.); vNow = gl_Position; vNow.xy -= P_jit*vNow.w; }', fragmentShader: 'precision highp float; precision highp int;\n' + tm.frag });
    this.mesh = new THREE.Mesh(g, m); this.mo = new THREE.Mesh(g, mot); for (const q of [this.mesh, this.mo]) { q.frustumCulled = false; q.visible = false; } this.mesh.renderOrder = -6; this.mesh.userData.still = true; e.scene.add(this.mesh); tm.scene.add(this.mo); e.caster(this.mesh, dep, 1);
  }
  // keeps how the ground looks round a slab, before it is taken away. A: the snow it was cut from
  keep(A) { const r = this.r, c = this.copy, x = A.x + PW / 2, z = A.z + PH / 2; for (const [t, to] of [[this.g.nPlay.texture, this.nWas], [this.g.tSurf, this.sWas]]) { c.uniforms.t.value = t; to.scissor.set(x, z, A.w, A.d); to.scissorTest = true; pass(r, c, to); to.scissorTest = false; to.scissor.set(0, 0, PW, PH); } }
  // the shape of one piece, once
  shape(p) {
    const [R, N, E] = this.at.map(a => a.array), o = p.id * V, P = p.poly, n = P.length / 2, A = p.A, H = (x, z) => bspline(A.h, A.w, A.d, x - A.x, z - A.z), low = p.fixed ? (x, z) => .03 * (1 - smooth(.02, .2, bspline(A.bed, A.w, A.d, x - A.x, z - A.z))) : () => 0, put = (k, x, y, z, e, s, u) => { const i = (o + k) * 3, j = (o + k) * 4; R[i] = x; R[i + 1] = y; R[i + 2] = z; E[j] = e; E[j + 1] = s; E[j + 2] = u; E[j + 3] = p.id; }, cx = p.cx, cz = p.cz;
    for (let k = 0; k < EDGE; k++) {
      const i = Math.min(k, n - 1), x = P[i * 2], z = P[i * 2 + 1], a = (i + n - 1) % n, b = (i + 1) % n; let nx = P[b * 2 + 1] - P[a * 2 + 1], nz = -(P[b * 2] - P[a * 2]); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const y = H(x, z) - low(x, z), r = Math.hypot(x - cx, z - cz) || 1, t1 = Math.max(.5, 1 - .16 / r), x1 = cx + (x - cx) * t1, z1 = cz + (z - cz) * t1, x2 = cx + (x - cx) * .5, z2 = cz + (z - cz) * .5, far = p.fixed ? 9 : 0;
      put(k, x, y, z, far, 0, 0); put(EDGE + k, x1, H(x1, z1) - low(x1, z1), z1, far + .15, 0, 0); put(2 * EDGE + k, x2, H(x2, z2) - low(x2, z2), z2, far + .15 + r * .4, 0, 0); put(3 * EDGE + k, x, y, z, 1, 1, 0); const q = .05 * Math.sin(x * 5.1 + z * 3.7); put(4 * EDGE + k, x - nx * q, y - p.D * 1.06, z - nz * q, 1, 1, 1);
      for (const s of [3, 4]) { const i = (o + s * EDGE + k) * 3; N[i] = nx; N[i + 1] = 0; N[i + 2] = nz; }
    } put(5 * EDGE, cx, H(cx, cz) - low(cx, cz), cz, 9, 0, 0);
  }
  frame(S, dt) {
    const W = S.plates, on = W.n > 0; this.mesh.visible = this.mo.visible = on; if (!on) { this.areas = 0; W.fresh.length = 0; return; } if (W.areas.length < this.areas) this.areas = 0; for (; this.areas < W.areas.length; this.areas++) this.keep(W.areas[this.areas]);
    if (W.fresh.length) { const ids = []; for (const p of W.fresh) if (!p.dead) { this.shape(p); ids.push(p.id); } W.fresh.length = 0; ids.sort((a, b) => a - b); for (const a of this.at) { a.clearUpdateRanges(); for (let i = 0; i < ids.length;) { let j = i; while (j + 1 < ids.length && ids[j + 1] - ids[j] < 4) j++; a.addUpdateRange(ids[i] * V * a.itemSize, (ids[j] - ids[i] + 1) * V * a.itemSize); i = j + 1; } a.needsUpdate = true; } }
    const D = this.D, ac = Math.min(S.acc, 1 / 60); D.fill(0); for (const p of W.P) { const o = p.id * TX * 4, m = !p.fixed && p.still < .6 && W.moving && W.t >= p.go, a = m ? ac : 0; D[o] = p.x + p.vx * a; D[o + 1] = p.y + p.vy * a; D[o + 2] = p.z + p.vz * a; D[o + 3] = p.s; D[o + 4] = p.q[0]; D[o + 5] = p.q[1]; D[o + 6] = p.q[2]; D[o + 7] = p.q[3]; D[o + 8] = p.cx; D[o + 9] = p.cy; D[o + 10] = p.cz; D[o + 11] = p.crack; if (m) { D[o + 12] = p.vx; D[o + 13] = p.vy; D[o + 14] = p.vz; D[o + 16] = p.w[0]; D[o + 17] = p.w[1]; D[o + 18] = p.w[2]; } D[o + 19] = 1 - smooth(.15, 1.1, p.disp); }
    this.tex.needsUpdate = true; this.geo.setDrawRange(0, W.top * EDGE * 21); this.uDt.value = dt;
  }
}
