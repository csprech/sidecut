// The snow surface up close. Three generated, seamless height tiles (grain, broken chunks, old ski and board tracks), a 1 cm track map that
// scrolls with the rider on top of the wide one, and the shader code that adds them up into slope, shade and cavity for terrain and jumps alike.
import * as THREE from 'three';
import { G, fsq, pass, rt } from './shaders.js';

const TILE = { grain: 2, crumb: 3.2, lines: 26 }, MAXS = 420, CELLS = 16; export const FINE = 20.48;
const NOISE = /* glsl */`
uvec2 pcg(uvec2 v){ v = v*1664525u + 1013904223u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v >> 16u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v >> 16u; return v; }
vec2 rnd(ivec2 c, int per, int s){ c = ((c % per) + per) % per; return vec2(pcg(uvec2(c.x + s*977, c.y + s*3313)))/4294967295.; }
float gr(ivec2 c, vec2 f, int per, int s){ float a = rnd(c, per, s).x*6.2831853; return dot(vec2(cos(a), sin(a)), f); }
float gn(vec2 p, int per, int s){ p *= float(per); ivec2 i = ivec2(floor(p)); vec2 f = p - vec2(i), u = f*f*f*(f*(f*6. - 15.) + 10.); return 1.5*mix(mix(gr(i, f, per, s), gr(i + ivec2(1, 0), f - vec2(1., 0.), per, s), u.x), mix(gr(i + ivec2(0, 1), f - vec2(0., 1.), per, s), gr(i + ivec2(1, 1), f - 1., per, s), u.x), u.y); }
`;
// broken pieces: worn blocks of many sizes, tallest wins. y carries how much loose snow it takes before this one shows
const CHUNK = /* glsl */`
vec2 chunks(vec2 p, int per, float size, float big, int s){ vec2 q = p*float(per); ivec2 i = ivec2(floor(q)); vec2 f = q - vec2(i), best = vec2(0., 1.); float cell = TS/float(per);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ ivec2 c = i + ivec2(x, y); vec2 r = rnd(c, per, s), r2 = rnd(c, per, s + 7), r3 = rnd(c, per, s + 13); vec2 d = (f - vec2(x, y) - .15 - .7*r)*cell; float R = size*(.35 + .65*r2.x*r2.x);
    float a = r3.x*6.2832, m = -9., l = length(d*vec2(1. + .5*r3.y, 1.)); for (int k = 0; k < 5; k++){ float b = a + float(k)*1.2566 + (fract(r3.y*float(k + 3)*7.31) - .5)*.8; m = max(m, dot(d, vec2(cos(b), sin(b)))); }
    float dome = sqrt(max(0., R*R - l*l)), block = min(R*.8, max(0., R*.95 - m)*1.5), h = mix(dome, block, .35 + .5*r2.y); float t = clamp(mix(r2.y, 1., big), 0.02, 1.); if (h > best.x) best = vec2(h, t); }
  return best; }
`;
const HEIGHTS = {
  // sintered crystals and soft wind-packed lumps
  grain: `float n = gn(p, 5, 1)*.0075 + gn(p, 11, 2)*.0062 + gn(p, 23, 3)*.0042 + gn(p, 52, 4)*.0026 + gn(p, 118, 5)*.0013 + gn(p, 240, 6)*.0006; vec2 k = p + vec2(gn(p, 17, 8), gn(p, 17, 9))*.012; float r = 1. - abs(gn(k, 9, 10)); n += .005*r*r*r; vec2 c = chunks(p, 70, .011, 0., 21); n += c.x*.45*step(c.y, .62); return vec4(n, 0., 0., 1.);`,
  crumb: `vec2 b = vec2(0., 1.); vec2 c = chunks(p, 11, .062, .72, 31); if (c.x > b.x) b = c; c = chunks(p, 23, .034, .42, 32); if (c.x > b.x) b = c; c = chunks(p, 47, .019, .14, 33); if (c.x > b.x) b = c; c = chunks(p, 101, .0095, 0., 34); if (c.x > b.x) b = c; float n = gn(p, 40, 41)*.4 + gn(p, 95, 42)*.35 + gn(p, 190, 43)*.25; return vec4(b.x*(1. + n*.22), b.y, 0., 1.);`,
  // a season of other people: paired skis, carved lines and wide scrapes, the newest cutting the older ones
  lines: `float h = gn(p, 13, 50)*.006 + gn(p, 37, 51)*.004, deb = .10 + .1*gn(p, 19, 52); float x = p.x*TS, z = p.y;
    for (int i = 0; i < 54; i++){ vec2 a = rnd(ivec2(i, 1), 997, 60), b = rnd(ivec2(i, 2), 997, 61), c = rnd(ivec2(i, 3), 997, 62), e = rnd(ivec2(i, 4), 997, 63); float m = a.y < .10 ? 1. : a.y < .20 ? -1. : 0., A = .5 + 2.6*b.x*b.x, B = (c.x < .5 ? .7 : .15)*b.y, w = 6.2831853;
      float xc = a.x*TS + m*z*TS + A*sin(w*z + c.y*w) + B*sin(w*(c.x < .5 ? 3. : 2.)*z + e.x*w), dx = m*TS + A*w*cos(w*z + c.y*w) + B*w*(c.x < .5 ? 3. : 2.)*cos(w*(c.x < .5 ? 3. : 2.)*z + e.x*w); float s = x - xc; s -= TS*floor(s/TS + .5); s /= sqrt(1. + dx*dx/(TS*TS)); if (abs(s) > 1.3) continue;
      float on = smoothstep(-.35, -.05, gn(vec2(.37 + float(i)*.0137, z), 4, 70 + i) + e.y*.35); if (on <= 0.) continue; float n = gn(p, 60, 53), n2 = gn(p, 150, 54), str = gn(vec2(s*.11 + a.x, z*.02), 128, 55); float kind = e.x;
      if (kind < .56){ float sep = .09 + .16*b.y*b.y + .05*gn(vec2(a.x, z), 6, 80), lean = (e.y - .5)*2.; for (int k = -1; k <= 1; k += 2){ float u = abs(s - float(k)*sep) + n*.004, dp = (.006 + .009*a.x)*on; float in_ = smoothstep(.046, .032, u); h = mix(h, -dp*(1. - .35*lean*(s - float(k)*sep)/.04) + str*.0016, in_*.92*on); h += .0055*on*smoothstep(.034, .05, u)*smoothstep(.10, .05, u)*(.4 + n + .3); deb = mix(deb, .06, in_*on); deb += .18*on*smoothstep(.04, .06, u)*smoothstep(.2, .06, u); } }
      else if (kind < .80){ float wd = .035 + .05*b.y, u = s/wd, sg = sign(dx + .001), dp = (.014 + .018*a.x)*on, in_ = smoothstep(1.12, .9, abs(u) + n*.1); h = mix(h, -dp*(.55 + .45*u*sg), in_); float o = s*sg - wd; h += dp*.8*on*smoothstep(0., .015, o)*exp(-max(o, 0.)/.045)*(.6 + 1.2*n); deb = mix(deb, .1, in_); deb += .55*on*step(0., o)*exp(-max(o, 0.)/.11); }
      else { float wd = .16 + .5*b.y*smoothstep(-.4, .7, gn(vec2(a.x + .2, z), 9, 90 + i)), sg = b.x < .5 ? -1. : 1., in_ = smoothstep(.02, -.03, abs(s) - wd + n*.03)*on; h = mix(h, -.010 + str*.0035 + .0028*sin(z*TS*78. + s*26. + n*5.) + n2*.001, in_*.9); float o = s*sg - wd; h += .021*on*smoothstep(-.01, .03, o)*exp(-max(o, 0.)/.10)*(.55 + 1.5*n); deb = mix(deb, .12 + .1*n, in_); deb += .9*on*step(-.02, o)*exp(-max(o, 0.)/.20); } }
    return vec4(h, clamp(deb, 0., 1.), 0., 1.);`,
};
// how each tile is packed into 8 bits: slope range, height range, height offset
const PACK = { grain: [1, .05, .5], crumb: [2.4, .07, 0], lines: [.8, .12, .55] };

export class SnowMaps {
  constructor(r) { this.r = r; this.t = {}; this.ids = new Float64Array(CELLS * CELLS).fill(NaN); this.fN = 0; G.uFineO.value.set(0, 0, FINE, 1); }
  // the tiles are drawn once by the graphics card, in the size the quality setting allows
  bake(size) {
    if (this.size === size) return; this.size = size; const px = { grain: Math.min(1024, size), crumb: Math.min(1024, size), lines: size }, r = this.r, aniso = r.capabilities.getMaxAnisotropy();
    for (const k of ['grain', 'crumb', 'lines']) {
      this.t[k]?.dispose(); const n = px[k], def = `#define TS ${TILE[k].toFixed(2)}\n`, a = rt(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), o = this.t[k] = rt(n, n, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: k === 'lines' ? aniso : Math.min(8, aniso) }), [S, H, O] = PACK[k];
      const m1 = fsq(def + NOISE + CHUNK + `vec4 field(vec2 p){ ${HEIGHTS[k]} } void main(){ gl_FragColor = field(vUv); }`, {}), m2 = fsq(`uniform sampler2D t;
#define A(x, y) texelFetch(t, ((p + ivec2(x, y)) + s) % s, 0)
        void main(){ ivec2 s = textureSize(t, 0), p = ivec2(gl_FragCoord.xy); vec4 c = A(0, 0); vec2 g = vec2(A(1, 0).r - A(-1, 0).r, A(0, 1).r - A(0, -1).r)*float(s.x)/(2.*${TILE[k].toFixed(2)}); gl_FragColor = vec4(clamp(g/${S.toFixed(2)}, -1., 1.)*.5 + .5, clamp(c.r/${H.toFixed(3)} + ${O.toFixed(3)}, 0., 1.), c.g); }`, { t: { value: a.texture } });
      pass(r, m1, a); pass(r, m2, o); m1.dispose(); m2.dispose(); a.dispose(); G['u' + k[0].toUpperCase() + k.slice(1)].value = o.texture;
    }
    r.setRenderTarget(null);
  }
  // ---- the fine track map: a wrapped window, so nothing is copied when it moves; cells that come into range are filled from the wide map
  fine(n) {
    if (this.fN === n) return; this.f?.dispose(); this.fN = n; this.f = rt(n, n, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 }); G.uFine.value = this.f.texture; G.uFineO.value.w = 1 / n; this.ids.fill(NaN);
    if (this.fill) return; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.fA = new THREE.InstancedBufferAttribute(new Float32Array(4 * CELLS * CELLS), 4); g.setAttribute('a', this.fA);
    const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTrack: G.uTrack, uTrackO: G.uTrackO }, vertexShader: `attribute vec4 a; varying vec2 w; void main(){ gl_Position = vec4((a.xy + position.xy)/${CELLS}.*2. - 1., 0., 1.); w = (a.zw + position.xy)*${(FINE / CELLS).toFixed(4)}; }`,
      fragmentShader: `varying vec2 w; uniform sampler2D uTrack; uniform vec4 uTrackO; void main(){ vec2 t = (w - uTrackO.xy)/uTrackO.z + .5; gl_FragColor = all(lessThan(abs(t - .5), vec2(.497))) ? textureLod(uTrack, t, 0.) : vec4(0.); }` });
    this.fill = new THREE.Mesh(g, m); this.fill.frustumCulled = false; this.fScene = new THREE.Scene(); this.fScene.add(this.fill); this.fCam = new THREE.Camera();
  }
  scroll(focus) {
    const c = FINE / CELLS, cx = Math.round(focus.x / c), cz = Math.round(focus.z / c), h = CELLS / 2, A = this.fA.array; let n = 0; G.uFineO.value.x = cx * c; G.uFineO.value.y = cz * c;
    for (let j = cz - h; j < cz + h; j++) for (let i = cx - h; i < cx + h; i++) { const u = ((i % CELLS) + CELLS) % CELLS, v = ((j % CELLS) + CELLS) % CELLS, id = i * 65536 + j, k = v * CELLS + u; if (this.ids[k] !== id) { this.ids[k] = id; A.set([u, v, i, j], n++ * 4); } }
    if (!n) return; this.fA.needsUpdate = true; this.fill.geometry.instanceCount = n; this.r.setRenderTarget(this.f); this.r.render(this.fScene, this.fCam);
  }
  clear() { this.ids.fill(NaN); }
  // falling snow fills old marks in: k is how much of them is left
  fade(k, wide) { const m = this.fd ||= fsq('uniform float k; void main(){ gl_FragColor = vec4(k); }', { k: { value: 1 } }, {}, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor }), r = this.r, ac = r.autoClear; r.autoClear = false; m.uniforms.k.value = k; pass(r, m, this.f); pass(r, m, wide); r.autoClear = ac; }
}

// ---- marks pressed into the snow. Every stamp is one contact patch: r depth, g thrown-up rim, b loose chunks, a packed floor. Drawn with "keep the larger value"
export class Stamps {
  constructor() {
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.at = ['a', 'b', 'c', 'd'].map(k => { const t = new THREE.InstancedBufferAttribute(new Float32Array(4 * MAXS), 4); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); return t; }); this.n = 0; this.uO = { value: new THREE.Vector4() };
    this.m = new THREE.ShaderMaterial({ uniforms: { uO: this.uO, uNoise: G.uNoise }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 a, b, c, d; uniform vec4 uO; varying vec2 q, w; varying vec4 vb, vc, vd; void main(){ vb = b; vc = c; vd = d; float m = .03 + b.w*2.6 + c.z*.42; q = position.xy*(b.yx + m); vec2 f = a.zw, r = vec2(-f.y, f.x); w = a.xy + f*q.y + r*q.x; gl_Position = vec4((w - uO.xy)/uO.z*2., 0., 1.); }`,
      fragmentShader: `precision highp float; varying vec2 q, w; varying vec4 vb, vc, vd; uniform sampler2D uNoise; uniform vec4 uO; void main(){ float px = uO.w, n1 = textureLod(uNoise, w*.55, 0.).r - .5, n2 = textureLod(uNoise, w*2.3 + .37, 0.).r - .5, n3 = textureLod(uNoise, w*7.1 + .7, 0.).r - .5;
        float rr = min(vb.y, min(vb.x, .12)); vec2 k = abs(q) - vb.xy*1. ; k = abs(q) - vec2(vb.y, vb.x) + rr; float s = length(max(k, 0.)) + min(max(k.x, k.y), 0.) - rr; s += (n2*.05 + n3*.03)*min(1., vb.z*9.); float soft = max(.012 + vb.z*.35, px*1.1);
        vec2 dir = vd.xy, pr = vec2(-dir.y, dir.x); float al = dot(w, dir), ac = dot(w, pr), e = clamp((vb.y - sign(vc.x)*q.x)/(2.*vb.y), 0., 1.), prof = mix(1., 1. - .85*e, abs(vc.x));
        float line = textureLod(uNoise, vec2(ac*2.1, al*.03), 0.).r - .5, dep = vb.z*prof*smoothstep(soft*.35, -soft, s)*mix(1., .62, smoothstep(.55, 1., q.y/vb.x)*step(.2, vb.x)); dep *= 1. + line*.75 + n3*.3 + vd.z*(.30*sin(al*78. + n1*9.) + .3*n2);
        float o = max(s, 0.), side = clamp(1. + vc.y*sign(q.x)*smoothstep(0., .5, abs(q.x)/vb.y), 0., 2.), wd = .016 + vb.w*.95, lump = clamp(.55 + n2*2.6 + n3*1.7, 0., 1.6); float rim = vb.w*lump*side*smoothstep(-soft*.4, max(.01, px), s)*(1. + o/wd)*exp(-o/wd*1.5);
        float deb = vc.z*side*exp(-o/(.05 + vc.z*.13))*clamp(.75 + n1*2.2 + n2*1.4, 0., 1.3)*smoothstep(-soft, .0, s); gl_FragColor = vec4(dep, rim, deb, vc.w*smoothstep(.004, -.02, s)); }` });
    const o = this.mesh = new THREE.Mesh(g, this.m); o.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(o); this.cam = new THREE.Camera(); this.L = [];
  }
  // x z, forward; half length, half width, depth, rim; tilt (-1..1, + means the right edge is the deep one), berm (-1..1, which side the snow goes), loose chunks 0..1, packed 0..1; travel direction, skid 0..1
  add(x, z, fx, fz, len, wid, dep, rim, tilt = 0, berm = 0, deb = 0, pack = 1, dx = fx, dz = fz, skid = 0) { if (this.L.length < MAXS / 2) this.L.push([x, z, fx, fz, len, wid, dep, rim, tilt, berm, deb, pack, dx, dz, skid]); }
  put(s, ox = 0, oz = 0) { if (this.n >= MAXS) return; const i = this.n++ * 4, [a, b, c, d] = this.at.map(t => t.array); a[i] = s[0] + ox; a[i + 1] = s[1] + oz; a[i + 2] = s[2]; a[i + 3] = s[3]; for (let k = 0; k < 4; k++) { b[i + k] = s[4 + k]; c[i + k] = s[8 + k]; } d[i] = s[12]; d[i + 1] = s[13]; d[i + 2] = s[14]; }
  draw(r, target, x, z, size) { if (!this.n) return; this.uO.value.set(x, z, size, size / target.width); for (const t of this.at) { t.clearUpdateRanges(); t.addUpdateRange(0, this.n * 4); t.needsUpdate = true; } this.g.instanceCount = this.n; r.setRenderTarget(target); r.render(this.scene, this.cam); this.n = 0; }
  flush(r, wide, wx, wz, ws, fine) {
    if (!this.L.length) return; for (const s of this.L) this.put(s); this.draw(r, wide, wx, wz, ws); const h = FINE / 2, o = G.uFineO.value;
    for (const s of this.L) { if (Math.abs(s[0] - o.x) > h || Math.abs(s[1] - o.y) > h) continue; const x = s[0] - Math.floor(s[0] / FINE) * FINE, z = s[1] - Math.floor(s[1] / FINE) * FINE, R = Math.max(s[4], s[5]) + .5; for (const a of [0, -1, 1]) for (const b of [0, -1, 1]) { const X = x + a * FINE, Z = z + b * FINE; if (X > -R && X < FINE + R && Z > -R && Z < FINE + R) this.put(s, X - s[0], Z - s[1]); } }
    this.draw(r, fine, h, h, FINE); this.L.length = 0;
  }
}

// ---------------------------------------------------------------- shader side
export const TRACKS = /* glsl */`
uniform sampler2D uTrack, uFine; uniform vec4 uTrackO, uFineO;
float fineW(vec2 p){ vec2 a = abs(p - uFineO.xy)/uFineO.z; return smoothstep(.49, .44, max(a.x, a.y)); }
float wideW(vec2 p){ vec2 a = abs(p - uTrackO.xy)/uTrackO.z; return smoothstep(.495, .46, max(a.x, a.y)); }
float trkH(vec4 s){ return s.g*(1. - smoothstep(.0, .010, s.r)) - s.r; }
`;
export const SNOWMAP = TRACKS + /* glsl */`
uniform sampler2D uGrain, uCrumb, uLines;
vec4 trk(vec2 p){ float f = fineW(p); vec4 c = vec4(0.); if (f > 0.) c = texture2D(uFine, p/uFineO.z)*f; if (f < 1.) c += textureLod(uTrack, (p - uTrackO.xy)/uTrackO.z + .5, 0.)*wideW(p)*(1. - f); return c; }
vec4 unG(vec4 t){ return vec4((t.rg*2. - 1.)*${PACK.grain[0].toFixed(1)}, (t.b - ${PACK.grain[2]})*${PACK.grain[1]}, 0.); }
vec4 unC(vec4 t){ return vec4((t.rg*2. - 1.)*${PACK.crumb[0].toFixed(1)}, t.b*${PACK.crumb[1]}, t.a); }
vec4 unL(vec4 t){ return vec4((t.rg*2. - 1.)*${PACK.lines[0].toFixed(1)}, (t.b - ${PACK.lines[2]})*${PACK.lines[1]}, t.a); }
const mat2 RA = mat2(.8253, .5646, -.5646, .8253), RB = mat2(-.9553, .2955, -.2955, -.9553); // turns that hide the repeat
struct Snow { vec2 s; float ao, sh, pack, dep; };
vec4 trkL(vec2 p, float l){ float f = fineW(p); vec4 c = vec4(0.); if (f > 0.) c = textureLod(uFine, p/uFineO.z, l)*f; if (f < 1.) c += textureLod(uTrack, (p - uTrackO.xy)/uTrackO.z + .5, max(0., l - 2.))*wideW(p)*(1. - f); return c; }
// w: position on the map and M: how a step over the surface moves on it. p: metres over the surface, q: the same measured along the piste
// wl: how skied-out, loose: chunks lying about, soft: unpacked texture (below zero: fresh powder, the same lumps with less grain), L: the sun over the surface (xy) and above it (z)
Snow snowAt(vec2 w, mat2 M, vec2 p, vec2 q, float wl, float loose, float soft, vec3 L, float d, vec2 sel){
  Snow o; float near = smoothstep(36., 12., d), mid = smoothstep(170., 40., d); vec4 T0 = trk(w); { float e = max(uFineO.w*uFineO.z, mix(uTrackO.w*uTrackO.z, 0., fineW(w))); vec4 a = trk(w + vec2(e, 0.)), b = trk(w - vec2(e, 0.)), c = trk(w + vec2(0., e)), f = trk(w - vec2(0., e)); o.s = (vec2(trkH(a) - trkH(b), trkH(c) - trkH(f))/(2.*e))*M; }
  vec2 qb = RB*q*.79 + 11.3; vec4 la = unL(texture2D(uLines, q/${TILE.lines}.)), lb = unL(texture2D(uLines, qb/${TILE.lines}.)); lb.xy = (lb.xy*RB)*.79; float lk = wl*(1. - T0.a*.85); vec4 l = la*sel.x + lb*sel.y; o.s += l.xy*lk;
  float deb = clamp(max(l.w*lk*1.05, T0.b)*(1. - T0.a*.75) + loose, 0., 1.), cav = 0., h0 = trkH(T0) + la.z*lk*sel.x;
  if (mid > 0.){ vec4 g = unG(texture2D(uGrain, RA*p*.093 + .31)); o.s += (g.xy*RA)*(.42 + .75*abs(soft))*(1. - T0.a*.8)*mid; }
  if (near > 0.){ vec4 g = unG(texture2D(uGrain, p/${TILE.grain}.)); float k = (.50 + .30*soft)*(1. - T0.a*.55)*near; o.s += g.xy*k; h0 += g.z*k; vec4 c = unC(texture2D(uCrumb, RA*p/${TILE.crumb})); float v = smoothstep(c.w - .05, c.w + .05, deb*.92)*near; o.s += (c.xy*RA)*v; h0 += c.z*v; cav = sat((unC(textureLod(uCrumb, RA*p/${TILE.crumb}, 4.5)).z - c.z*v)*60.)*deb*near; }
  // hollows see less sky: compare each height with the average around it
  float lh = l.z - unL(textureLod(uLines, q/${TILE.lines}., 5.)).z*sel.x - unL(textureLod(uLines, qb/${TILE.lines}., 5.)).z*sel.y, th = trkH(T0) - trkH(trkL(w, 4.)); o.pack = T0.a; o.dep = T0.r; o.ao = (1. - .5*cav)*(1. - sat(T0.r*3.2)*.30)*clamp(1. + (lh*lk*34. + clamp(th, -.05, .03)*16.)*smoothstep(90., 20., d), .45, 1.12); o.sh = 1.;
  #if SNOW_MARCH > 0
  float hl = length(L.xy); if (d < 26. && hl > .02){ vec2 dv = L.xy/hl; float tn = max(L.z, .05)/hl, dk = 0., j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), t = .007 + d*.0012, fp = d*.0012, k = (.50 + .30*soft)*(1. - T0.a*.55)*near, lc = max(0., log2(fp/.0031)), lt = max(0., log2(fp/.0100));
    for (int i = 0; i < SNOW_MARCH; i++){ float r = t*(.75 + .5*j); vec2 e = dv*r; vec4 c = unC(textureLod(uCrumb, RA*(p + e)/${TILE.crumb}, lc)); float h = trkH(trkL(w + M*e, lt)) + unL(textureLod(uLines, (q + e)/${TILE.lines}., lt)).z*lk*sel.x + c.z*smoothstep(c.w - .05, c.w + .05, deb*.92)*near + unG(textureLod(uGrain, (p + e)/${TILE.grain}., lc + .6)).z*k; dk = max(dk, (h - h0 - r*tn)/(.003 + r*.20)); t *= 1.75; }
    o.sh = 1. - sat(dk)*smoothstep(26., 14., d); }
  #endif
  return o; }
`;
