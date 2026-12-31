// Marks pressed into the snow by boards, bodies, boots and machines. Every contact is one stamp, and every stamp is kept in a list for the whole
// session. Three maps show that list around the rider: 20 m at 1 cm, 82 m at 4 cm and 328 m at 16 cm per pixel (half of that on lower settings).
// They wrap round, so nothing is copied when they move: squares that come into range are emptied and drawn again from the list, however old the marks are.
import * as THREE from 'three';
import { G, fsq, pass, rt } from './shaders.js';
import { toLayer } from './snowTiles.js';

const MAXS = 1024, CELLS = 16, LOG = 100000, BIN = 8; export const W = 18; export const FINE = 20.48, WIDE = 81.92, FAR = 327.68;
G.uTrkF = { value: new THREE.Vector4(0, 0, FAR, 1) };
const stale = l => { l.ids.fill(NaN); l.cx = NaN; }, quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setIndex([0, 1, 2, 0, 2, 3]); return g; }, MAXB = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };

export class Marks {
  constructor(renderer) {
    this.r = renderer; this.L = []; this.log = new Float32Array(LOG * W); this.n = 0; this.bins = new Map(); this.F = 1; this.tick = 0; this.seen = new Uint32Array(LOG); this.token = 0;
    // one instance per stamp. a: place and direction, b: half length, half width, depth, rim, c: tilt, berm, chunks, packed, d: travel direction, skid, how much of it is left, e: shift to the wrapped copy, and where the scratches start: metres along the way and to its side
    const g = this.g = quad(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); const at = (k, n) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(n * MAXS), n); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); return t; }; this.at = ['a', 'b', 'c', 'd'].map(k => at(k, 4)); this.ae = at('e', 4); this.k = 0; this.uO = { value: new THREE.Vector4() };
    this.m = new THREE.ShaderMaterial({ uniforms: { uO: this.uO, uNoise: G.uNoise }, depthTest: false, depthWrite: false, ...MAXB, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 a, b, c, d, e; uniform vec4 uO; varying vec2 q, w, l; varying vec4 vb, vc, vd; void main(){ float px = uO.w; vb = b; vc = c; vd = d; vb.zw *= d.w; vc.zw *= d.w; vb.y = max(b.y, px*.55); float k = b.y/vb.y; vb.z *= k; vb.w *= mix(1., k, .5); float m = .04 + px + b.w*2.8 + c.z*.42; q = position.xy*(vb.yx + m); vec2 f = a.zw, r = vec2(-f.y, f.x); vec2 o = f*q.y + r*q.x; w = a.xy + o; l = e.zw + vec2(dot(o, d.xy), dot(o, vec2(-d.y, d.x))); gl_Position = vec4((w + e.xy)/uO.z*2. - 1., 0., 1.); }`,
      fragmentShader: `precision highp float; varying vec2 q, w, l; varying vec4 vb, vc, vd; uniform sampler2D uNoise; uniform vec4 uO;
        // the back of a snowmobile's track: a tilt of 10 and more is where on the belt this place is. Rows of paddles, the outer ones and the middle ones in turn
        void paddles(){ float x = abs(q.x), y = (vc.x - 10. + q.y/.1778)*2., k = floor(y), odd = mod(k, 2.), n = textureLod(uNoise, w*3.1, 0.).r - .5, f = (fract(y) - .5)*.0889 + n*.018, a = odd < .5 ? smoothstep(.178, .168, x)*smoothstep(.062, .072, x) : max(smoothstep(.084, .074, x), smoothstep(.122, .132, x)*smoothstep(.184, .174, x)), e = smoothstep(vb.x, vb.x - .03, abs(q.y)); gl_FragColor = vec4(vb.z*a*smoothstep(.024, .008, abs(f + .006))*(1. + n)*e*smoothstep(.030, .012, uO.w), 0., 0., vc.w*e*step(x, .18)); }
        void main(){ if (any(greaterThan(abs(w - uO.xy), vec2(uO.z*.5)))) discard; if (vc.x > 5.) { paddles(); return; }
        float px = uO.w, n1 = textureLod(uNoise, w*.55, 0.).r - .5, n2 = textureLod(uNoise, w*2.3 + .37, 0.).r - .5, n3 = textureLod(uNoise, w*7.1 + .7, 0.).r - .5, deep = smoothstep(.05, .14, vb.z);
        float wide = smoothstep(.35, .8, vb.y), rr = min(vb.y, min(vb.x, .12)); vec2 k = abs(q) - vb.yx + rr; float sb = length(max(k, 0.)) + min(max(k.x, k.y), 0.) - rr, se = (length(q/(vb.yx*.58)) - 1. + n1*.38 + n2*.16)*vb.y*.58; float s = mix(sb, se, wide); s += (1. - wide)*((n2*.045 + n3*.022)*min(1., vb.z*7.) + n1*.07*deep); float soft = max(max(.010 + vb.z*.34, px*1.1), wide*vb.y*.26);
        // the floor: deepest under the edge that carries the weight, combed along the way the board slid, and where it slid sideways in low waves across it, no two alike: at one even distance they made a waffle with the scratches
        float al = l.x, ac = l.y, e = clamp((vb.y - sign(vc.x)*q.x)/(2.*vb.y), 0., 1.), prof = mix(1., 1. - mix(.85, .55, deep)*e, abs(vc.x));
        float line = (textureLod(uNoise, vec2(ac*7.3, al*.31 + n1*.09), 0.).r - .5)*.52 + (textureLod(uNoise, vec2(ac*2.1 + .4, al*.13 + n1*.04), 0.).r - .5)*.40, wall = smoothstep(soft*.35, -soft, s), dep = vb.z*prof*wall*mix(1., .62, smoothstep(.55, 1., q.y/vb.x)*step(.2, vb.x)); dep *= 1. + (line*(.6 + .7*vd.z) + vd.z*(.34*(textureLod(uNoise, vec2(al*1.7 + n1*.3, ac*.27), 0.).r - .5) + .24*n2))*mix(1., .30, deep)*(1. - .9*wide) /* the comb is a board's: over a slide's scar, metres wide, it stood as hard stripes down the whole path, two-coloured in the shade */ + n3*.25*(1. - .6*vc.w);
        // walls of deep snow crumble: pieces have come out of them at every height
        if (deep > 0.){ float m = wall, n4 = textureLod(uNoise, w*15.3 + .21, 0.).r - .5; dep = max(0., dep + min(vb.z, .12)*deep*4.*m*(1. - m)*(n3*.9 + n4*.8)); }
        // the bank beside it: a smooth low mound. What makes it look broken are the pieces lying on it, not spikes in its height
        float o = max(s, 0.), pile = step(vb.z, .001), side = clamp(1. + vc.y*sign(q.x)*smoothstep(0., .5, abs(q.x)/vb.y), 0., 2.), rh = vb.w*mix(1., .42, deep), wd = .014 + vb.w*mix(1., 1.5, deep), lump = clamp(.8 + n1*1.1 + n2*1.5*(1. - .55*deep) + n3*.5, .1, 1.5); float rim = rh*lump*side*mix(smoothstep(-soft*.4, max(.01, px), s), smoothstep(soft, -soft, s), pile)*(1. + o/wd)*exp(-o/wd*1.5);
        float deb = vc.z*side*exp(-o/(.05 + vc.z*.13))*clamp(.75 + n1*2.2 + n2*1.4, 0., 1.3)*mix(smoothstep(-soft, .0, s), smoothstep(soft, -soft, s), pile); deb = max(deb, deep*vc.z*.55*smoothstep(-soft*1.6, -soft*.4, s)*smoothstep(.02, -.02, s)*clamp(.5 + n2*3., 0., 1.)); gl_FragColor = vec4(dep, rim, deb, vc.w*smoothstep(.004, -.02, s)); }` });
    const o = this.mesh = new THREE.Mesh(g, this.m); o.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(o); this.cam = new THREE.Camera();
    // empties squares of a map
    const h = quad(); h.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); this.ca = new THREE.InstancedBufferAttribute(new Float32Array(2 * CELLS * CELLS), 2); h.setAttribute('a', this.ca);
    this.wipe = new THREE.Mesh(h, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NoBlending, vertexShader: `attribute vec2 a; void main(){ gl_Position = vec4((a + position.xy)/${CELLS}.*2. - 1., 0., 1.); }`, fragmentShader: 'void main(){ gl_FragColor = vec4(0.); }' })); this.wipe.frustumCulled = false; this.wScene = new THREE.Scene(); this.wScene.add(this.wipe);
    // how often each map is brought up to date, in frames: the two wide ones only matter ten metres and more from the rider
    const lv = (S, layer, u, every) => ({ S, layer, u, every, ids: new Float64Array(CELLS * CELLS).fill(NaN), at: 0, t: null }); this.lv = [lv(FINE, 0, G.uFineO, 1), lv(WIDE, 0, G.uTrackO, 5), lv(FAR, 1, G.uTrkF, 30)];
  }
  size(fine, wide) {
    const [f, a, b] = this.lv, o = { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping };
    if (fine && fine !== this.fN) { f.t?.dispose(); this.fN = fine; f.t = rt(fine, fine, { ...o, anisotropy: 4 }); f.t.texture.mipmapsAutoUpdate = false; G.uFine.value = f.t.texture; f.u.value.set(0, 0, FINE, 1 / fine); stale(f); }
    if (wide && wide !== this.wN) { a.t?.dispose(); this.wN = wide; a.every = wide > 512 ? 5 : 12; b.every = wide > 512 ? 30 : 60; a.t = b.t = new THREE.WebGLArrayRenderTarget(wide, wide, 2, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, ...o, anisotropy: 4 }); a.t.texture.mipmapsAutoUpdate = false; G.uTrack.value = a.t.texture; a.u.value.set(0, 0, WIDE, 1 / wide); b.u.value.set(0, 0, FAR, 1 / wide); stale(a); stale(b); }
  }
  // x z, forward; half length, half width, depth, rim; tilt (-1..1, + means the right edge is the deep one), berm (-1..1, which side the snow goes), loose chunks 0..1, packed 0..1; travel direction, skid 0..1; al and ac: metres along the way of the board and to its side, for one that slides on and on (see ../trail.js). Anything else has its scratches lie still on the mountain
  add(x, z, fx, fz, len, wid, dep, rim, tilt = 0, berm = 0, deb = 0, pack = 1, dx = fx, dz = fz, skid = 0, al = x * dx + z * dz, ac = z * dx - x * dz) { if (this.L.length < MAXS) this.L.push([x, z, fx, fz, len, wid, dep, rim, tilt, berm, deb, pack, dx, dz, skid, al, ac]); }
  keep(s) { const i = this.n % LOG, o = i * W, A = this.log; if (this.n >= LOG) this.unbin(i); for (let k = 0; k < 15; k++) A[o + k] = s[k]; A[o + 15] = this.F; A[o + 16] = s[15]; A[o + 17] = s[16]; const key = Math.floor(s[0] / BIN) * 65536 + Math.floor(s[1] / BIN); let b = this.bins.get(key); if (!b) this.bins.set(key, b = []); b.push(i); this.n++; }
  unbin(i) { const A = this.log, o = i * W, key = Math.floor(A[o] / BIN) * 65536 + Math.floor(A[o + 1] / BIN), b = this.bins.get(key), k = b?.indexOf(i) ?? -1; if (k >= 0) { b.splice(k, 1); if (!b.length) this.bins.delete(key); } }
  put(i, lv) { // one stamp into one map, with a copy where it hangs over the seam
    const A = this.log, o = i * W, S = lv.S, x = A[o], z = A[o + 1], u = lv.u.value, R = Math.max(A[o + 4], A[o + 5]) + .12 + A[o + 7] * 2.8 + A[o + 10] * .42 + lv.u.value.w * S * 2; if (Math.abs(x - u.x) > S / 2 + R || Math.abs(z - u.y) > S / 2 + R) return; const left = this.F / A[o + 15]; if (left < .02) return; const px = x - Math.floor(x / S) * S, pz = z - Math.floor(z / S) * S;
    for (let a = -1; a <= 1; a++) { const X = px + a * S; if (X < -R || X > S + R) continue; for (let b = -1; b <= 1; b++) { const Z = pz + b * S; if (Z < -R || Z > S + R) continue; if (this.k >= MAXS) this.draw(lv); const j = this.k++; for (let q = 0; q < 4; q++) { const T = this.at[q].array; for (let p = 0; p < 4; p++) T[j * 4 + p] = A[o + q * 4 + p]; } this.at[3].array[j * 4 + 3] = Math.min(1, left); const E = this.ae.array; E[j * 4] = X - x; E[j * 4 + 1] = Z - z; E[j * 4 + 2] = A[o + 16]; E[j * 4 + 3] = A[o + 17]; } }
  }
  draw(lv) { if (!this.k) return; const u = lv.u.value; this.uO.value.set(u.x, u.y, lv.S, lv.S / lv.t.width); for (const t of [...this.at, this.ae]) { t.clearUpdateRanges(); t.addUpdateRange(0, this.k * t.itemSize); t.needsUpdate = true; } this.g.instanceCount = this.k; this.r.setRenderTarget(lv.t, lv.layer); this.r.render(this.scene, this.cam); this.k = 0; }
  // bring one map to where the rider is
  scroll(lv, focus) {
    const c = lv.S / CELLS, cx = Math.round(focus.x / c), cz = Math.round(focus.z / c); if (lv.cx === cx && lv.cz === cz) return false; lv.cx = cx; lv.cz = cz; const h = CELLS / 2, A = this.ca.array, u = lv.u.value; let n = 0; u.x = cx * c; u.y = cz * c; const put = [], T = ++this.token;
    for (let j = cz - h; j < cz + h; j++) for (let i = cx - h; i < cx + h; i++) { const a = ((i % CELLS) + CELLS) % CELLS, b = ((j % CELLS) + CELLS) % CELLS, id = i * 65536 + j, k = b * CELLS + a; if (lv.ids[k] === id) continue; lv.ids[k] = id; A[n * 2] = a; A[n * 2 + 1] = b; n++;
      const m = 2.4; for (let p = Math.floor((i * c - m) / BIN); p <= Math.floor(((i + 1) * c + m) / BIN); p++) for (let q = Math.floor((j * c - m) / BIN); q <= Math.floor(((j + 1) * c + m) / BIN); q++) { const key = p * 65536 + q; if (this.bins.size && !put.includes(key)) put.push(key); } }
    if (!n) return false; this.ca.needsUpdate = true; this.wipe.geometry.instanceCount = n; this.r.setRenderTarget(lv.t, lv.layer); this.r.render(this.wScene, this.cam); for (const key of put) for (const i of this.bins.get(key) || []) if (this.seen[i] !== T) { this.seen[i] = T; this.put(i, lv); } return true;
  }
  update(focus) {
    for (const s of this.L) this.keep(s); this.L.length = 0; const t = this.tick++; const go = []; if (this.buried && t % 12 === 0) { this.buried = false; for (const l of this.lv) stale(l); }
    for (const lv of this.lv) { let hit = this.scroll(lv, focus); if (hit || (t + lv.layer) % lv.every === 0) { for (let i = Math.max(lv.at, this.n - LOG); i < this.n; i++) { this.put(i % LOG, lv); hit = true; } lv.at = this.n; } if (hit) go.push(lv); this.draw(lv); }
    // smaller copies for the distance, once, after the last change
    for (const x of new Set(go.map(l => l.t))) this.mips(x);
  }
  mips(t) { const r = this.r, gl = r.getContext(), kind = t.isWebGLArrayRenderTarget ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D; r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(kind, r.properties.get(t.texture).__webglTexture); gl.generateMipmap(kind); r.state.unbindTexture(); }
  // falling snow fills old marks in: k is how much of them is left
  fade(k) { this.F *= k; const m = this.fd ||= fsq('uniform float k; void main(){ gl_FragColor = vec4(k); }', { k: { value: 1 } }, {}, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor }), r = this.r, ac = r.autoClear; r.autoClear = false; m.uniforms.k.value = k; pass(r, m, this.lv[0].t); for (const l of [0, 1]) toLayer(r, m, this.lv[1].t, l); r.autoClear = ac; if (this.F < 1e-3) { for (let i = 0; i < Math.min(this.n, LOG); i++) this.log[i * W + 15] /= this.F; this.F = 1; } }
  // snow sliding over old board or boot tracks wipes them out (wide slide scars themselves stay)
  bury(x, z, r) {
    if (!this.bins.size) return; const A = this.log, r2 = r * r, x0 = Math.floor((x - r) / BIN), x1 = Math.floor((x + r) / BIN), z0 = Math.floor((z - r) / BIN), z1 = Math.floor((z + r) / BIN);
    for (let p = x0; p <= x1; p++) for (let q = z0; q <= z1; q++) { const b = this.bins.get(p * 65536 + q); if (!b) continue; for (let k = b.length - 1; k >= 0; k--) { const i = b[k], o = i * W; if (A[o + 5] > .8 || A[o + 15] > 1e8) continue; const dx = A[o] - x, dz = A[o + 1] - z; if (dx * dx + dz * dz < r2) { A[o + 15] = 1e9; b.splice(k, 1); this.buried = true; } } if (!b.length) this.bins.delete(p * 65536 + q); }
  }
  // back at the top: your last lines are still there, a little softer each time
  redraw(k = 1) { this.F *= k; for (const l of this.lv) stale(l); }
  forget() { this.bins.clear(); this.n = 0; this.F = 1; this.L.length = 0; for (const l of this.lv) { l.at = 0; stale(l); } }
}
