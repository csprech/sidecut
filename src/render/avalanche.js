// How sliding snow looks. The physics (../avalanche.js) knows a layer: how thick it is and how fast it goes, on every metre. Here that becomes a sheet of churning snow over the ground, drawn only where something moves.
//   its surface: two pictures of lumps, each carried along by the snow under it for a moment and faded while it jumps back (N. Max and B. Becker, Flow Visualization Using Moving Textures, 1995), drawn out along the way it goes
import * as THREE from 'three';
import { G, material, use, fsq, pass, rt } from './shaders.js'; import { GROUND_H, uWide } from './wide.js'; import { SNOWMAP, SNOWLOOK, TRACKS } from './snow.js';
import { TS, BX, MAXT } from '../avalanche.js'; import { Dust } from './dust.js'; import { Clods } from './clods.js'; import { PlateView } from './plates.js';
import { clamp } from '../util.js';
const PW = 1024, PH = 2048, N2 = TS * TS, RIM = 3, CELL = TS + 2 * RIM, COLS = 36, AW = COLS * CELL, AH = Math.ceil(MAXT / COLS) * CELL; // one picture holds all tiles that move, each with a rim of its neighbours so it can be read smoothly
export const LUMP = 6.4; // m, how wide the picture of lumps is
const SNOWY = 'vec2 gX, gY;\n' + /struct Snow \{[^}]*\};/.exec(SNOWMAP)[0] + SNOWLOOK; // the light on it is the light on any other snow

// heads of broken snow, in metres: x height, yz slope. First the heights, then how they slope
const BUMPS = `vec2 h2(vec2 p, float per, float s){ p = mod(p, per) + s; return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))))*43758.5453); }
  float balls(vec2 uv, float per, vec2 r, float fill, float s){ vec2 p = uv*per, i = floor(p), f = p - i; float h = 0.; for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++){ vec2 o = vec2(a, b), c = h2(i + o, per, s); if (fract(c.x*13.7 + c.y*5.1) > fill) continue; float R = mix(r.x, r.y, fract(c.x*7.3 + c.y*3.1)); vec2 d = o + .12 + .76*c - f; d *= vec2(1. + .35*(c.y - .5), 1. - .35*(c.y - .5)); float q = dot(d, d)/(R*R); if (q < 1.) h = max(h, sqrt(1. - q)*R); } return h*${LUMP.toFixed(1)}/per; }\n`;

// the layer over one point. p: metres, x and z. Answers thickness and, through o, momentum
const FLOW = `uniform highp sampler2D uFlow; vec3 flowAt(vec2 q){ return textureLod(uFlow, (iT.zw + ${RIM}. + q)/vec2(${AW}., ${AH}.), 0.).xyz; }
  float flowH(vec2 p){ p -= .5; vec2 i = floor(p), f = p - i, f2 = f*f, f3 = f2*f, w0 = (1. - 3.*f + 3.*f2 - f3)/6., w1 = (4. - 6.*f2 + 3.*f3)/6., w3 = f3/6., w2 = 1. - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, a = i - .5 + w1/g0, b = i + 1.5 + w3/g1; return g0.y*(g0.x*flowAt(a).x + g1.x*flowAt(vec2(b.x, a.y)).x) + g1.y*(g0.x*flowAt(vec2(a.x, b.y)).x + g1.x*flowAt(b).x); }\n`;
// where a corner of the sheet is, shared by the picture and by its motion. uAcc: time since the physics last moved
// ride(): the surface carried along by the snow. x: height, yz: slope, both in metres. READ is how the picture is read
const RIDE = READ => `vec3 ride(sampler2D t, vec2 p, vec2 v, float s, float T, vec2 a, vec2 c){ float f = uT/T + .12*sin(p.x*.21) + .12*sin(p.y*.17), x = fract(f), y = fract(f + .5), k = abs(2.*x - 1.); vec2 A = (p - v*(x - .5)*T)*s, B = (p - v*(y - .5)*T)*s + vec2(.37, .71); return (${READ('A')}.xyz*(1. - k) + ${READ('B')}.xyz*k)/sqrt(k*k + (1. - k)*(1. - k)); }\n`;
const HEAP = 'float heap(float big, float run){ return mix(.22, .62, big)*mix(.7, 1., run); }\n'; // how tall the lumps stand: more in a thick layer, more when it runs
const PLACE = `attribute vec4 iT; uniform float uAcc, uT; uniform sampler2D uLump; varying vec4 vF; varying vec2 vG; varying vec3 vP;
${GROUND_H}${FLOW}${RIDE(u => `textureLod(t, ${u}, 3.6)`)}${HEAP}
  vec3 place(){ vec2 q = position.xz*${TS}., w = iT.xy + q; vec3 f = flowAt(q); vec2 v = f.yz/max(f.x, .02); q = clamp(q - v*uAcc, -1., ${TS + 1}.); float h = flowH(q), e = .5; vG = vec2(flowH(q + vec2(e, 0.)) - flowH(q - vec2(e, 0.)), flowH(q + vec2(0., e)) - flowH(q - vec2(0., e)))/(2.*e); f = flowAt(q); v = f.yz/max(f.x, .02); vF = vec4(h, v, 0.);
  #ifdef NEAR
  if (h > .012) h = max(h*.4, h + (ride(uLump, w, v*1.2, 1./${LUMP.toFixed(1)}, .55, vec2(0.), vec2(0.)).x - .176)*heap(smoothstep(.03, .30, h), smoothstep(.6, 5., length(v)))*smoothstep(.02, .16, h));
  #endif
  return vec3(w.x, groundH(w) + h*mix(.25, 1., smoothstep(.0, .12, h)), w.y); }\n`;

export class SlideView {
  constructor(e, ground, sky) {
    this.dust = new Dust(e, sky); this.clods = new Clods(e); this.plates = new PlateView(e, ground); this.e = e; this.r = e.r; this.g = ground; this.n = 0; this.tick = 0; this.last = -1;
    this.A = new Float32Array(AW * AH * 4); const tex = this.tex = new THREE.DataTexture(this.A, AW, AH, THREE.RGBAFormat, THREE.FloatType); tex.internalFormat = 'RGBA32F'; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    const U = this.u = { uFlow: { value: tex }, uAcc: { value: 0 }, uLump: { value: null }, uClod: { value: null }, uT: { value: 0 } };
    // two sheets of the same tiles, fine near the lens and coarse far away
    this.sets = [64, 16].map((N, far) => {
      const g = new THREE.InstancedBufferGeometry(), v = [], ix = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) v.push(i / N, 0, j / N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; (i + j) & 1 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); const at = new THREE.InstancedBufferAttribute(new Float32Array(MAXT * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iT', at); g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, this.sheet(far ? {} : { NEAR: 1 })); mesh.frustumCulled = false; mesh.renderOrder = -6; mesh.visible = false; mesh.userData.still = true; e.scene.add(mesh); // drawn before the ground, so the ground under it costs nothing
      const mo = new THREE.Mesh(g, this.motion(far ? {} : { NEAR: 1 })); mo.frustumCulled = false; mo.visible = false; e.tm.scene.add(mo); return { g, at, mesh, mo, n: 0 };
    });
    // the same tiles from above, for the map the dust lives in
    const g = new THREE.InstancedBufferGeometry(), at = new THREE.InstancedBufferAttribute(new Float32Array(MAXT * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iT', at); g.instanceCount = 0; this.uO = { value: new THREE.Vector4() };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, uO: this.uO }, vertexShader: `attribute vec4 iT; uniform vec4 uO; varying vec2 q; void main(){ vec2 k = position.xz*${TS}.; q = (iT.zw + ${RIM}. + k)/vec2(${AW}., ${AH}.); gl_Position = vec4((iT.xy + k - uO.xy)*uO.w*2. - 1., 0., 1.); }`, fragmentShader: 'precision highp float; uniform highp sampler2D uFlow; varying vec2 q; void main(){ gl_FragColor = vec4(textureLod(uFlow, q, 0.).xyz, 1.); }' })); m.frustumCulled = false; this.top = new THREE.Scene(); this.top.add(m); this.flat = { g, at }; this.eye = new THREE.Camera();
    // avalanche airbag: continuous U-shaped ripstop-nylon collar pillow emerging from the pack over the shoulders and behind the neck, hidden until pulled
    const bg = new THREE.Group(), bm = material({ uniforms: {}, vert: 'varying vec3 vP, vN, vL; void main(){ vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; vL = position; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*(viewMatrix*w); }', frag: 'varying vec3 vP, vN, vL; void main(){ vec3 n0 = normalize(vN), V = normalize(uCam - vP); float cr = texture2D(uNoise, vL.xy*3.2 + .1).r - .5, cr2 = texture2D(uNoise, vL.yz*6.5 + .4).r - .5; vec3 N = normalize(n0 + vec3(cr*.14, cr2*.12, (cr - cr2)*.10)); float seam = smoothstep(.045, .0, abs(vL.z + .19)), rib = .94 + .06*sin(atan(vL.y, vL.x)*10. + cr*2.), sv = sunVis(vP, n0); vec3 alb = mix(vec3(.88, .18, .04), vec3(.68, .11, .02), seam*.55)*rib; float snow = smoothstep(.62, .92, n0.y)*smoothstep(.45, .75, texture2D(uNoise, vP.xz*4.5 + .2).r)*.25; alb = mix(alb, vec3(.93, .95, .97), snow); vec3 amb = giAt(vP).rgb*.72 + shAmb(N)*.45; vec3 c = alb*(uSunCol*max(dot(N, uSun), 0.)*sv/PI + amb) + vec3(.022)*pow(max(dot(N, normalize(V + uSun)), 0.), 9.)*sv*uSunCol; gl_FragColor = vec4(applyFog(c, vP), 1.); }' });
    const arc = new THREE.CatmullRomCurve3([new THREE.Vector3(-.22, -.20, -.18), new THREE.Vector3(-.25, .04, -.19), new THREE.Vector3(-.15, .21, -.19), new THREE.Vector3(0, .26, -.19), new THREE.Vector3(.15, .21, -.19), new THREE.Vector3(.25, .04, -.19), new THREE.Vector3(.22, -.20, -.18)]);
    const tg = new THREE.TubeGeometry(arc, 24, .145, 14, false); { const p = tg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -.19 + (p.getZ(i) + .19) * .72); tg.computeVertexNormals(); } bg.add(new THREE.Mesh(tg, bm));
    const cap = new THREE.SphereGeometry(.145, 12, 10); for (const s of [-1, 1]) { const m = new THREE.Mesh(cap, bm); m.position.set(s * .22, -.20, -.18); m.scale.set(1, 1, .72); bg.add(m); }
    bg.visible = false; bg.frustumCulled = false; e.scene.add(bg); this.bag = bg; this._bm = new THREE.Matrix4(); this._br = new THREE.Vector3(); this._bf = new THREE.Vector3(); this._bu = new THREE.Vector3();
  }
  splat(t, O) { const r = this.r, c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); this.uO.value.copy(O); r.setClearColor(0, 0); r.setRenderTarget(t); r.clear(true, false, false); r.setClearColor(c, a); if (this.flat.g.instanceCount) r.render(this.top, this.eye); }
  quality(q) { this.dust.size(q.dust ?? 0); this.clods.cap = q.clods ?? 200; this.most = q.plates ?? 508; }
  get parts() { return [[this.top, this.eye, this.dust.src]]; }
  sheet(defines) {
    return material({ defines, alphaToCoverage: true, uniforms: { ...use('uPlayH', 'uPlayN', 'uFine', 'uFineO', 'uTrack', 'uTrackO', 'uTrkF', 'uMidH', 'uSkirt'), uWideH: uWide.uWideH, ...this.u }, vert: PLACE + `void main(){ vP = place(); gl_Position = projectionMatrix*(viewMatrix*vec4(vP, 1.)); }`,
      frag: SNOWY + TRACKS + `varying vec4 vF; varying vec2 vG; varying vec3 vP; uniform sampler2D uPlayN, uLump, uClod; uniform float uT;
      ` + RIDE(u => `textureGrad(t, ${u}, a*s, c*s)`) + HEAP + `
      vec3 deep(vec2 p, vec2 v, float big, float run, vec2 a, vec2 c){ return ride(uLump, p, v*1.2, 1./${LUMP.toFixed(1)}, .55, a, c)*heap(big, run) + ride(uClod, p, v*1.1, 1./3.1, .45, a, c)*vec3(.48, 1., 1.)*mix(1.25, .9, run); }
      void main(){ vec3 P = vP, V = normalize(uCam - P); float d = distance(uCam, P), h = vF.x; vec2 v = vF.yz; float sp = length(v); if (h < .002) discard;
        vec2 dir = sp > .05 ? v/sp : vec2(0., 1.), cr = vec2(-dir.y, dir.x), dx = dFdx(P.xz), dy = dFdy(P.xz); float fa = max(abs(dot(dx, dir)), abs(dot(dy, dir))), fc = max(max(abs(dot(dx, cr)), abs(dot(dy, cr))), .004), run = smoothstep(.6, 5., sp);
        vec2 a = dir*max(fa, .008*sp), c = cr*max(fc, .0014*sp); float big = smoothstep(.03, .30, h); gX = dx; gY = dy;
        vec3 D = deep(P.xz, v, big, run, a, c); D.yz *= mix(.42, .80, big); float top = h*2.2 + D.x - mix(.07, .02, big); float al = smoothstep(0., .045, top)*(1. - smoothstep(.05, .13, -trkH(trkL(P.xz, max(fa, fc))) - h)); /* the board cuts through a thin slide: his trench stays open, and his legs are seen in it */ if (al < .03){ gl_FragColor = vec4(0.); return; }
        vec2 g = texture2D(uPlayN, playUV(P.xz)).rg + vG; vec3 Nm = normalize(vec3(-g.x, 1., -g.y)), N = normalize(vec3(-g.x - D.y, 1., -g.y - D.z));
        float sv = sunVis(P, Nm)*turn(Nm); vec3 amb = snowAmb(P, Nm, N); Snow s; s.s = D.yz; s.g = vec2(0.); s.pack = s.dep = s.hard = 0.; s.grain = .5; s.fluff = s.dim = s.glaze = 1.; float low = smoothstep(.0, .13, D.x); s.ao = mix(mix(.95, .84, big), 1.04, low); s.sh = mix(mix(vec3(.95, .96, .97), vec3(.83, .85, .88), big), vec3(1.), low); // between the lumps of a deep slide it is dim. A thin one is the colour of the snow it runs over
        #if SNOW_MARCH > 3
        if (d < 60.){ vec3 L = vec3(uSun.xz - Nm.xz*dot(uSun, Nm)/max(Nm.y, .3), dot(uSun, Nm)); float hl = length(L.xy), tn = max(L.z, .05)/max(hl, .02), thick = 0., j = ign(); if (hl > .02) for (int i = 0; i < 3; i++){ float r = (float(i) + j)*.09 + .02; thick += .09*sat((deep(P.xz + L.xy/hl*r, v, big, run, a, c).x - D.x - r*tn)/(.02 + .35*r)); } float T = 1./(1. + thick/mix(.12, .045, big)); T = mix(1., T, smoothstep(60., 30., d)); s.sh *= T + (1. - T)*mix(vec3(.68, .71, .75), vec3(.52, .54, .58), big); }
        #endif
        vec3 Hh = normalize(V + uSun), col = snowShade(P, N, N, Nm, V, d, sv, amb, s, vec3(.972, .980, .988), 0., P.xz, vec3(Hh.xz/max(Hh.y, .05) - N.xz/max(N.y, .2), 1.)); gl_FragColor = vec4(applyFog(col, P), al); }` });
  }
  // how far each point of it has moved across the picture since the last frame, so the frames can be added up along the way it goes
  motion(defines) { const t = this.e.tm; return new THREE.ShaderMaterial({ defines, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...use('uPlayH', 'uMidH', 'uSkirt'), uWideH: uWide.uWideH, ...this.u, ...t.du, uKind: { value: 1 }, P_view: t.uView, P_proj: t.uProj, P_jit: t.uJit, uDt: this.uDt ||= { value: 0 } }, vertexShader: 'precision highp float; uniform mat4 P_view, P_proj; uniform vec2 P_jit; uniform float uDt; varying vec4 vNow, vWas;\n' + PLACE + `void main(){ vec3 P = place(); vec2 v = vF.yz*1.2*step(.004, vF.x), g = vec2(groundH(P.xz + vec2(.5, 0.)) - groundH(P.xz - vec2(.5, 0.)), groundH(P.xz + vec2(0., .5)) - groundH(P.xz - vec2(0., .5))) + vG; vWas = P_proj*(P_view*vec4(P - vec3(v.x, dot(v, g), v.y)*uDt, 1.)); gl_Position = projectionMatrix*(viewMatrix*vec4(P, 1.)); vNow = gl_Position; vNow.xy -= P_jit*vNow.w; }`, fragmentShader: 'precision highp float; precision highp int;\n' + t.frag }); }
  bake() { // the pictures of broken snow, once
    const o = { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 16 }, r = this.r, W = 512, hi = rt(W, W, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    const make = body => { const a = fsq(BUMPS + `uniform sampler2D uNoise; void main(){ vec2 u = vUv + (vec2(textureLod(uNoise, vUv*2., 0.).r, textureLod(uNoise, vUv*2. + .5, 0.).r) - .5)*.022 + (vec2(textureLod(uNoise, vUv*6., 0.).r, textureLod(uNoise, vUv*6. + .5, 0.).r) - .5)*.006; float n = textureLod(uNoise, vUv*3., 0.).r - .5, n2 = textureLod(uNoise, vUv*9. + .3, 0.).r - .5; gl_FragColor = vec4(${body}, 0., 0., 1.); }`, { uNoise: G.uNoise }), b = fsq(`uniform sampler2D t; uniform float k; float a(ivec2 p){ return texelFetch(t, p & ${W - 1}, 0).r; } void main(){ ivec2 p = ivec2(gl_FragCoord.xy); gl_FragColor = vec4(a(p), (a(p + ivec2(1, 0)) - a(p - ivec2(1, 0)))*k, (a(p + ivec2(0, 1)) - a(p - ivec2(0, 1)))*k, 1.); }`, { t: { value: hi.texture }, k: { value: W / LUMP / 2 } }), t = rt(W, W, o); pass(r, a, hi); pass(r, b, t); a.dispose(); b.dispose(); return t.texture; };
    this.u.uLump.value = make('balls(u, 7., vec2(.42, .72), .95, 0.)*.40 + balls(u, 17., vec2(.36, .66), .9, 31.)*.42 + balls(u, 43., vec2(.3, .6), .8, 57.)*.45 + n*.07 + n2*.02'); this.u.uClod.value = make('max(balls(u, 26., vec2(.16, .46), .55, 11.)*.8, max(balls(u, 52., vec2(.18, .5), .7, 77.)*.85, balls(u, 96., vec2(.2, .5), .7, 91.)*.8)) + n*.03 + n2*.02'); hi.dispose();
  }
  // the thickness and the speed of every tile that moves, side by side in one picture
  pack(S) {
    const A = this.A, { h, u, w, live, bx, bz } = S, n = S.n;
    for (let q = 0; q < n; q++) {
      const s = live[q], X = bx[s], Z = bz[s], x0 = (q % COLS) * CELL + RIM, y0 = (q / COLS | 0) * CELL + RIM;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const t = a || b ? S.slot(X + a, Z + b) : s, i0 = a < 0 ? -RIM : a ? TS : 0, i1 = a < 0 ? 0 : a ? TS + RIM : TS, j0 = b < 0 ? -RIM : b ? TS : 0, j1 = b < 0 ? 0 : b ? TS + RIM : TS;
        for (let j = j0; j < j1; j++) { let d = ((y0 + j) * AW + x0 + i0) * 4; if (t < 0) { A.fill(0, d, d + (i1 - i0) * 4); continue; } for (let i = i0, k = t * N2 + (j - b * TS) * TS + i0 - a * TS; i < i1; i++, k++, d += 4) { A[d] = h[k]; A[d + 1] = u[k]; A[d + 2] = w[k]; } }
      }
    }
    const r = this.r, gl = r.getContext(), st = r.state; if (!this.made) { this.made = true; r.initTexture(this.tex); } st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, r.properties.get(this.tex).__webglTexture); this.plain(4); st.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, AW, Math.ceil(n / COLS) * CELL, gl.RGBA, gl.FLOAT, A); st.unbindTexture();
  }
  plain(a) { const gl = this.r.getContext(), st = this.r.state; st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); st.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); st.pixelStorei(gl.UNPACK_ALIGNMENT, a); }
  // The ground that slid away or piled up, in blocks of 16 m: the whole field is eight megabytes, one block is one kilobyte
  push(S) {
    const g = this.g, T = g.T, r = this.r, gl = r.getContext(), st = r.state; if (!S.mods.size || !g.tPlay) return; let x0 = 1e9, z0 = 1e9, x1 = 0, z1 = 0; r.initTexture(g.tPlay); r.initTexture(g.tSurf); st.activeTexture(gl.TEXTURE0); st.pixelStorei(gl.UNPACK_ROW_LENGTH, PW);
    const put = (t, f, y, D, a) => { st.bindTexture(gl.TEXTURE_2D, r.properties.get(t).__webglTexture); this.plain(a); for (const key of S.mods) { const x = key % BX * TS, z = Math.floor(key / BX) * TS; st.pixelStorei(gl.UNPACK_SKIP_PIXELS, x); st.pixelStorei(gl.UNPACK_SKIP_ROWS, z); st.texSubImage2D(gl.TEXTURE_2D, 0, x, z, TS, TS, f, y, D); if (x < x0) x0 = x; if (z < z0) z0 = z; if (x + TS > x1) x1 = x + TS; if (z + TS > z1) z1 = z + TS; } };
    put(g.tPlay, gl.RED, gl.FLOAT, T.play, 4); put(g.tSurf, gl.RGBA, gl.UNSIGNED_BYTE, T.surf, 4); st.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); st.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); st.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); st.unbindTexture(); S.mods.clear();
    const t = g.nPlay, u = g.nm.uniforms; u.h.value = g.tPlay; u.rk.value = g.tRock; u.on.value = T.rock ? 1 : 0; u.s.value.set(PW, PH); u.c.value = 1; t.scissor.set(x0 - 1, z0 - 1, x1 - x0 + 2, z1 - z0 + 2); t.scissorTest = true; pass(r, g.nm, t); t.scissorTest = false; t.scissor.set(0, 0, PW, PH);
  }
  // once per picture, before anything is drawn. S: what slides now, or what slid then in a replay. dt: time that passed. wind, see: how it blows and where the rider is
  frame(S, dt, wind, see, body, bag = 0) {
    this.tick++; S.plates.most = this.most; this.plates.frame(S, dt); if (S.mods.size && (this.tick % 6 === 0 || !S.n || S.sudden)) { S.sudden = false; this.push(S); }
    if (S.scars.length) { for (const q of S.scars) { this.g.stamps.bury(q.x, q.z, q.r); this.g.addStamp(q.x, q.z, q.dx, q.dz, q.r, q.r * .85, q.dep, q.rim, 0, 0, q.deb, q.pack, q.dx, q.dz, q.skid); } S.scars.length = 0; }
    if (S.blocks.length) { for (const b of S.blocks) this.clods.add(b.x, b.y, b.z, b.vx, b.vy, b.vz, b.r, b.kind || 2, 1.25, .7 + .3 * (b.r * 97 % 1), 1); S.blocks.length = 0; }
    if (S.lines.length) { let k = 0; for (const q of S.lines) if (S.now >= q.t) this.g.addStamp(q.x, q.z, q.dx, q.dz, q.l, .011, .055, 0, 0, 0, 0, 0); else S.lines[k++] = q; S.lines.length = k; } // small cracks that run out from the board
    if (bag > .01 && body?.P?.neck) { const P = body.P, u = this._bu.copy(P.chestU).normalize(), f = this._bf.copy(P.chestF).normalize(), r = this._br.crossVectors(u, f).normalize(); f.crossVectors(r, u).normalize(); this._bm.makeBasis(r, u, f); this.bag.position.copy(P.neck).addScaledVector(u, -.12); this.bag.quaternion.setFromRotationMatrix(this._bm); const s = .25 + .75 * clamp(bag); this.bag.scale.setScalar(s); this.bag.visible = true; } else this.bag.visible = false;
    const n = S.n, F = this.flat, B = F.at.array; for (const q of this.sets) q.n = 0; if (n) {
      if (S.ver !== this.last) { this.last = S.ver; this.pack(S); } this.u.uAcc.value = Math.min(S.acc, 1 / 60); this.u.uT.value = (this.u.uT.value + dt) % 1e4; this.uDt.value = dt; const c = this.e.cam.position, T = this.g.T;
      for (let q = 0; q < n; q++) { const s = S.live[q]; if (!(S.hm[s] > 0)) continue; const x = S.bx[s] * TS - S.T.ix, z = S.bz[s] * TS - S.T.iz, y = S.b[s * N2 + 136], d = Math.hypot(Math.max(x - c.x, 0, c.x - x - TS), y - c.y, Math.max(z - c.z, 0, c.z - z - TS)), o = this.sets[d < 42 ? 0 : 1], A = o.at.array, k = o.n++ * 4; A[k] = x; A[k + 1] = z; A[k + 2] = q % COLS * CELL; A[k + 3] = (q / COLS | 0) * CELL; }
      let m = 0; for (const q of this.sets) { B.set(q.at.array.subarray(0, q.n * 4), m * 4); m += q.n; } F.at.clearUpdateRanges(); F.at.addUpdateRange(0, m * 4); F.at.needsUpdate = true; F.g.instanceCount = m;
    } else F.g.instanceCount = 0;
    for (const q of this.sets) { q.g.instanceCount = q.n; q.mesh.visible = q.mo.visible = q.n > 0; if (q.n) { q.at.clearUpdateRanges(); q.at.addUpdateRange(0, q.n * 4); q.at.needsUpdate = true; } }
    if (n || this.clods.n) this.clods.frame(S, this.g.T, dt); if (n || this.dust.live) this.dust.frame(S, dt, (t, O) => this.splat(t, O), wind, see);
  }
  clear() { this.clods.clear(); this.plates.mesh.visible = this.plates.mo.visible = false; this.dust.off(); this.bag.visible = false; }
}
