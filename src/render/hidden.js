// Leaves out what stands behind something else: squares of the ground beyond a ridge, trees behind a house, houses behind a hill.
// The card itself finds that out. Of the finished depth it makes two small pictures that hold the furthest point of every eight by eight and every 64 by 64 dots, and holds a box round each thing against them, up to 2048 in one draw
// (N. Greene et al., Hierarchical Z-Buffer Visibility, 1993; as in the GPU-driven pipelines of U. Haar and S. Aaltonen, 2015). A browser has no draw calls that the card writes for itself, so the answers come back, a frame or two later, and the lists are written from them.
// So that nothing shows up late, a box is as much too large as the camera moves in that time, what has just come into view counts as seen, and only what was behind something twice in a row is left out.
// It looks with every beat of fetch.js. On an open slope there is next to nothing behind anything: then only with every third, and costs as good as nothing, until that changes
import * as THREE from 'three';
import { fsq, pass, rt } from './shaders.js'; import { Fetch } from './fetch.js';
const W = 64, H = 32, MOST = W * H, LINE = 1024, LATE = 3, PAYS = .04; // PAYS: the part that has to be behind something for the lists to be worth it. LATE: frames until an answer is there. A box is larger by as much as the camera moves until then and on to the next one
export class Hidden {
  constructor(e) {
    this.e = e; this.r = e.r; this.on = false; this.ok = !!e.r.getContext().getExtension('EXT_color_buffer_float'); this.fetch = new Fetch(e.r); this.list = []; this.sent = []; this.taking = false; this.round = 0; this.masked = new Set(); this.was = new THREE.Vector3(); this.fast = 0; this.part = 0; this.anew = true; /* nothing is known of this view */ this.stats = { asked: 0, behind: 0 };
    const t = this.tex = new THREE.DataTexture(new Float32Array(MOST * 2 * 4), LINE, MOST * 2 / LINE, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; this.out = rt(W, H, { type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const far = n => `uniform highp sampler2D t; void main(){ ivec2 p = ivec2(gl_FragCoord.xy)*8, s = textureSize(t, 0) - 1; float z = 0.; for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) z = max(z, texelFetch(t, min(p + ivec2(x, y), s), 0).r); gl_FragColor = vec4(z, 0., 0., 1.); }`;
    this.mFar = fsq(far(), { t: { value: null } }); this.mTest = fsq(`uniform highp sampler2D b, z1, z2; uniform mat4 vp; uniform vec2 px; uniform float grow, n;
      bool open(highp sampler2D z, ivec2 a, ivec2 b, float m){ for (int y = a.y; y <= b.y; y++) for (int x = a.x; x <= b.x; x++) if (texelFetch(z, ivec2(x, y), 0).r > m) return true; return false; }
      void main(){ ivec2 p = ivec2(gl_FragCoord.xy); gl_FragColor = vec4(1.); int i = (p.y*${W} + p.x)*2; if (float(i) >= n*2.) return; vec3 lo = texelFetch(b, ivec2(i % ${LINE}, i/${LINE}), 0).xyz - grow, hi = texelFetch(b, ivec2(i % ${LINE} + 1, i/${LINE}), 0).xyz + grow; vec2 a = vec2(1e9), c = vec2(-1e9); float m = 1.;
        for (int k = 0; k < 8; k++){ vec4 q = vp*vec4(k % 2 == 0 ? lo.x : hi.x, k/2 % 2 == 0 ? lo.y : hi.y, k < 4 ? lo.z : hi.z, 1.); if (q.w < .3) return; vec3 s = q.xyz/q.w*.5 + .5; a = min(a, s.xy); c = max(c, s.xy); m = min(m, s.z); }
        a = clamp(a, 0., 1.)*px/8.; c = clamp(c, 0., 1.)*px/8.; if (c.x - a.x < .01 || c.y - a.y < .01) return; m -= 2e-7; ivec2 e = textureSize(z1, 0) - 1; vec2 s = c - a; bool seen = true; if (max(s.x, s.y) < 6.) seen = open(z1, ivec2(a), min(ivec2(c), e), m); else if (max(s.x, s.y) < 96.) seen = open(z2, ivec2(a/8.), min(ivec2(c/8.), textureSize(z2, 0) - 1), m); gl_FragColor = vec4(seen ? 1. : 0.); }`, { b: { value: t }, z1: { value: null }, z2: { value: null }, vp: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, grow: { value: 1 }, n: { value: 0 } });
  }
  // is this behind something? o: an object that stays the same from frame to frame and keeps the answer. The box is in metres on the mountain
  behind(o, x0, y0, z0, x1, y1, z1) {
    if (!this.on) return false; if (this.taking && this.list.length < MOST) { const k = this.list.length * 8, a = this.tex.image.data; this.list.push(o); a[k] = x0; a[k + 1] = y0; a[k + 2] = z0; a[k + 4] = x1; a[k + 5] = y1; a[k + 6] = z1; }
    return this.part > PAYS && o.hn > 1 && o.ha === this.round;
  }
  // whatever stands still and is a mesh of its own
  things(scene, view) {
    if (!this.on) { if (this.masked.size) { for (const o of this.masked) o.layers.mask = 1; this.masked.clear(); } return; }
    for (const o of scene.children) { if (!o.visible || !o.isMesh || !o.frustumCulled || !o.userData.still || o.isInstancedMesh) continue; const g = o.geometry; if (!(g.index ? g.index.count > 900 : g.attributes.position?.count > 900) || !g.boundingSphere) continue; if (!view.intersectsSphere(g.boundingSphere)) continue; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, h = this.behind(o, b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z); if (h !== this.masked.has(o)) { o.layers.mask = h ? 0 : 1; if (h) this.masked.add(o); else this.masked.delete(o); } }
  }
  answer() { // before anything is chosen for this frame
    const a = this.fetch.take(); this.taking = this.on && Fetch.now && !(this.part > PAYS || this.anew ? 0 : Fetch.beat % 3) && !this.fetch.busy; if (!a) return; const L = this.sent; if (!this.void) { const last = this.round++; let n = 0, m = 0; for (let i = 0; i < L.length; i++) { const o = L[i]; if (!a[i * 4]) m++; o.hn = a[i * 4] ? 0 : o.ha === last ? o.hn + 1 : 1; o.ha = this.round; if (o.hn > 1) n++; } this.stats.asked = L.length; this.stats.behind = n; this.part = this.part > PAYS && !this.anew ? this.part * .9 + .1 * m / L.length : m / L.length; this.anew = false; } this.void = false; L.length = 0;
  }
  ask(cam, depth, w, h) { // after the picture
    const p = cam.position, v = p.distanceTo(this.was); this.was.copy(p); this.fast = Math.max(v, this.fast * .9); if (this.e.cut || v > 8) { this.round += 2; this.anew = true; this.void = this.fetch.busy; this.list.length = 0; } // somewhere else: all that is known is worth nothing
    const L = this.list, n = L.length; if (this.taking && n && this.on) {
      if (this.z1?.width !== Math.ceil(w / 8) || this.z1.height !== Math.ceil(h / 8)) { this.z1?.dispose(); this.z2?.dispose(); const mk = (a, b) => rt(a, b, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.z1 = mk(Math.ceil(w / 8), Math.ceil(h / 8)); this.z2 = mk(Math.ceil(w / 64), Math.ceil(h / 64)); }
      const u = this.mTest.uniforms, f = this.mFar.uniforms; f.t.value = depth; pass(this.r, this.mFar, this.z1); f.t.value = this.z1.texture; pass(this.r, this.mFar, this.z2); const t = this.tex; t.needsUpdate = true; /* all 64 kB of it. To send a part three.js asks the card how it is set, and that waits for everything the card still has to do */
      u.z1.value = this.z1.texture; u.z2.value = this.z2.texture; u.vp.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.px.value.set(w, h); u.grow.value = .5 + this.fast * (Fetch.every + LATE); u.n.value = n; pass(this.r, this.mTest, this.out); this.fetch.ask(this.out, W, H); const s = this.sent; this.sent = L; this.list = s;
    }
    this.list.length = 0; this.taking = false;
  }
}
