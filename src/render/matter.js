// Keeps the scanned materials (matterGlsl.js) on the card, and only what is being looked at of them: 560 million texels of eight channels in a cache of 140 to 1120 pages.
//   1. a few times a second the surfaces that use them are drawn once more, very small, and each dot says which page of which material it would read. What something else hides says nothing
//   2. that little picture comes back without anybody waiting for it, and the pages nobody has yet are put in a row, coarse ones first
//   3. their latents are fetched from the server, in squares of eight by eight pages, and wait in main memory
//   4. a small network on the card turns the latents of one page into its eight channels (tools/matter/train.py), straight into the place of the page that was not asked for the longest
// The card never holds a latent longer than the frame that needs it. What is not there yet is read one size coarser; the coarsest sizes never leave
import * as THREE from 'three';
import { G, rt } from './shaders.js'; import { Fetch } from './fetch.js'; import { SCANS } from './presets.js'; import { MATTERS, METRES, SHEET, PAGE, RIM, CELL, ROW, TABLE, FINEST, TAIL, SQUARE } from './matterGlsl.js';
const DIR = './assets/matter/', BATCH = 12, NEED = 8, HOLD = 32e6, W1 = 168, W2 = 144, W3 = 24; // NEED: the small picture is an eighth as wide as the real one
const VERT = '#version 300 es\nvoid main(){ gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }';
export const DECODE = /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp usampler2DArray;
layout(std140) uniform NetA { mat4 W1[${W1}]; vec4 B1[12]; }; layout(std140) uniform NetB { mat4 W2[${W2}]; vec4 B2[12]; mat4 W3[${W3}]; vec4 B3[2]; };
uniform usampler2DArray uHi, uLo; uniform ivec4 uAt; uniform ivec2 uGrid, uLen; uniform float uSize; // uAt: where in the cache the page begins, which layer of the latents, how wide a cell of the fine grid is. uGrid: how many cells the latents reach beyond the page. uLen: always 12 and 14. Written as numbers, the driver unrolls the loops into thousands of lines: 2.6 s to build instead of .6, and a page takes 165 microseconds instead of 37
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
vec4 act(vec4 x){ return x*clamp(x/3. + .5, 0., 1.); }
vec4[2] un(uvec4 t){ return vec4[2](vec4(t & 15u)/15., vec4(t >> 4u)/15.); }
void main(){ ivec2 p = ivec2(gl_FragCoord.xy) - uAt.xy - ${RIM}; int d = uAt.w, z = uAt.z; ivec2 c = (2*p - d + 1 + 2*d*uGrid.x)/(2*d); vec4 x[14];
  for (int k = 0; k < 4; k++){ vec4[2] a = un(texelFetch(uHi, ivec3(c + ivec2(k & 1, k >> 1), z), 0)); x[2*k] = a[0]; x[2*k + 1] = a[1]; }
  vec2 u = (vec2(p) + .5)/float(2*d) - .5 + float(uGrid.y), f = fract(u); ivec2 q = ivec2(u); vec4[2] a = un(texelFetch(uLo, ivec3(q, z), 0)), b = un(texelFetch(uLo, ivec3(q + ivec2(1, 0), z), 0)), e = un(texelFetch(uLo, ivec3(q + ivec2(0, 1), z), 0)), g = un(texelFetch(uLo, ivec3(q + 1, z), 0));
  x[8] = mix(mix(a[0], b[0], f.x), mix(e[0], g[0], f.x), f.y); x[9] = mix(mix(a[1], b[1], f.x), mix(e[1], g[1], f.x), f.y);
  vec2 h = vec2(p & 7) + .5; for (int k = 0; k < 3; k++){ vec2 w = h*(.78539816*float(1 << k)); x[10 + k] = vec4(sin(w.x), cos(w.x), sin(w.y), cos(w.y)); } x[13] = vec4(uSize, 0., 0., 0.);
  vec4 y[12], v[12]; for (int j = 0; j < uLen.x; j++){ vec4 s = B1[j]; for (int i = 0; i < uLen.y; i++) s += W1[j*14 + i]*x[i]; y[j] = act(s); }
  for (int j = 0; j < uLen.x; j++){ vec4 s = B2[j]; for (int i = 0; i < uLen.x; i++) s += W2[j*12 + i]*y[i]; v[j] = act(s); }
  o0 = B3[0]; o1 = B3[1]; for (int i = 0; i < uLen.x; i++){ o0 += W3[i]*v[i]; o1 += W3[12 + i]*v[i]; } }`;
const inflate = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
const key = (i, l, x, y) => i << 15 | l << 12 | y << 6 | x;
export class Matter {
  constructor(e) {
    this.e = e; this.r = e.r; this.gl = e.r.getContext(); this.on = false; this.list = []; this.chunks = new Map(); this.pages = new Map(); this.want = new Map(); this.frame = 0; this.slots = []; this.dirty = new Set(); this.rare = new Set(); this.seen = 0; this.fetch = new Fetch(e.r); this.stats = { pages: 0, decoded: 0, bytes: 0, asked: 0, held: 0, missing: 0 };
    this.uMx = G.uMx; this.uK = G.uMtK.value; this.uMt = G.uMt.value; this.table = new Uint8Array(64 * MATTERS.length * 96 * 4); this.need = new Map(); this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; METRES.forEach((m, i) => this.uMt[i].set(1 / m, 0, 0, 1)); this.empty();
  }
  // a cache with nothing in it, so that every shader has something to read before the real one is there. With `gone` the files are not to be had, and the game goes on as if scans were switched off
  empty() { const t = new THREE.DataArrayTexture(new Uint8Array(4 * 2).fill(128), 1, 1, 2); t.needsUpdate = true; this.blank = this.uMx.value = t; }
  // progress of the very first step: the networks, and every material 128 dots wide. 1.6 MB
  load() {
    return this.ready ||= Promise.all([fetch(DIR + 'index.json').then(r => r.ok ? r.json() : null), fetch(DIR + 'base.bin').then(r => r.ok ? r.arrayBuffer() : null).then(b => b && inflate(b))]).then(([index, base]) => {
      if (!index || !base) return !(this.gone = true); this.base = base; this.list = index.list; this.list.forEach((m, i) => this.uMt[i].set(1 / m.metres, m.relief, m.first, MATTERS[i] === 'enamel' ? 1 : Math.max(.3, base[m.at.tail[0] + m.at.tail[1] - 1] / 255))); return true;
    }).catch(() => !(this.gone = true));
  }
  program() {
    const gl = this.gl, sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = this.prog = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, DECODE)); gl.linkProgram(p); this.par = gl.getExtension('KHR_parallel_shader_compile');
  }
  linked() { // true once the driver is done with it. Nobody waits
    const gl = this.gl, p = this.prog; if (this.U) return true; if (this.par && !gl.getProgramParameter(p, this.par.COMPLETION_STATUS_KHR)) return false; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('matter: ' + gl.getProgramInfoLog(p)); this.broken = true; return false; }
    this.U = Object.fromEntries(['uHi', 'uLo', 'uAt', 'uGrid', 'uSize', 'uLen'].map(n => [n, gl.getUniformLocation(p, n)])); gl.uniformBlockBinding(p, gl.getUniformBlockIndex(p, 'NetA'), 0); gl.uniformBlockBinding(p, gl.getUniformBlockIndex(p, 'NetB'), 1); return true;
  }
  // sheets: how many pairs of 2048 x 2048 the cache may have, 196 pages and 32 MB each. It starts with half of them, which is enough nearly everywhere, and takes another one when what is in sight no longer fits
  quality(q) {
    this.q = SCANS[q.scan ?? 0] || {}; const s = this.q.sheets || 0; this.uK.z = this.q.deep ? 1 / this.q.deep : 99; if (this.most === s) return; this.most = s; this.begin(true);
  }
  // another place, or another setting: with as little as will do
  begin(anew) {
    const s = Math.ceil(this.most / 2); if (!anew && (!this.tex || this.sheets === s)) return; this.free(); if (!s) return; if (!this.prog) this.program(); this.tight = 0; this.make(s); this.cold = true; const gl = this.gl;
    const lat = n => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, x); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8UI, n, n, BATCH); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST); return x; };
    this.hi ||= lat(74); this.lo ||= lat(38); this.vao ||= gl.createVertexArray(); this.ubo ||= new Map(); this.r.resetState();
  }
  // one pair more. What is in the others moves over on the card, and stays where it was
  grow() {
    const gl = this.gl, old = this.tex, from = this.fbo; this.make(this.sheets + 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex); from.forEach((f, k) => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); for (const a of [0, 1]) { gl.readBuffer(gl.COLOR_ATTACHMENT0 + a); gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 2 * k + a, 0, 0, SHEET, SHEET); } }); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); for (const f of from) gl.deleteFramebuffer(f); gl.deleteTexture(old); this.uMx.value = this.view; this.r.resetState();
  }
  make(s) {
    this.sheets = s; const gl = this.gl, t = this.tex = gl.createTexture(), st = this.r.state; st.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, SHEET, SHEET, 2 * s); for (const [k, v] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl['TEXTURE_' + k], v);
    const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameterf(gl.TEXTURE_2D_ARRAY, a.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, this.r.capabilities.getMaxAnisotropy()) /* remembered by three.js: to ask the card means to wait for it */);
    this.fbo = Array.from({ length: s }, (_, k) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, 2 * k); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, t, 0, 2 * k + 1); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); return f; });
    this.view = new THREE.ExternalTexture(t); this.view.isDataArrayTexture = true;
    const keep = Math.ceil(MATTERS.length * 2 / ROW); for (let k = this.slots.length ? s - 1 : 0; k < s; k++) for (let n = 0; n < ROW * ROW; n++) { const x = n % ROW, y = n / ROW | 0; if (!k && (y < keep || (y + 1) * CELL > TABLE)) continue; this.slots.push({ k, x, y, key: -1, at: 0 }); } this.stats.held = this.slots.length;
  }
  free() { const gl = this.gl; if (this.tex) { for (const f of this.fbo) gl.deleteFramebuffer(f); gl.deleteTexture(this.tex); this.tex = null; } this.uMx.value = this.blank; this.pages.clear(); this.slots = []; this.want.clear(); this.on = false; }
  // ---------------------------------------------------------------- where things are
  entry(i, l) { return [64 * i + (l ? 64 - (128 >> l) : 0), l ? 64 : 0]; }
  // what page (x, y) of size l is read from, and all finer ones that have nothing better. v: [x, y, pair, size] in the cache
  point(i, l, x, y, v, old = -1) { const T = this.table, W = 64 * MATTERS.length, first = this.list[i].first; for (let m = l; m >= first; m--) { const [ox, oy] = this.entry(i, m), n = 1 << l - m; for (let b = y * n; b < (y + 1) * n; b++) for (let a = x * n; a < (x + 1) * n; a++) { const k = ((oy + b) * W + ox + a) * 4; if (old < 0 ? T[k + 3] > l || m === l : T[k + 3] === old) { T[k] = v[0]; T[k + 1] = v[1]; T[k + 2] = v[2]; T[k + 3] = v[3]; } } } this.dirty.add(i); }
  above(i, l, x, y) { for (let m = l + 1; m < FINEST; m++) { const s = this.pages.get(key(i, m, x >> m - l, y >> m - l)); if (s) return [s.x, s.y, s.k, m]; } return [0, 0, 0, FINEST]; }
  clear() { this.table.fill(0); for (let k = 3; k < this.table.length; k += 4) this.table[k] = FINEST; this.list.forEach((_, i) => this.dirty.add(i)); }
  // ---------------------------------------------------------------- latents
  grade(i, l) { const f = this.list[i].first; return l === f ? 'top' : l < 3 ? 'mid' : 'low'; }
  chunk(i, l, x, y) { // the eight by eight pages around this one: there, on their way, or sent for now
    const cx = x / SQUARE | 0, cy = y / SQUARE | 0, k = key(i, l, cx, cy), c = this.chunks.get(k); if (c) { c.at = this.frame; return c; } if (this.loading >= 8) return null;
    const q = { at: this.frame, data: null }; this.chunks.set(k, q); this.loading = (this.loading || 0) + 1;
    fetch(`${DIR}${MATTERS[i]}-${l}-${cx}${cy}.bin`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => { this.stats.bytes += b.byteLength; return inflate(b); }).then(d => { q.data = d; }, () => { q.bad = true; setTimeout(() => this.chunks.delete(k), 4000); }).then(() => { this.loading--; }); return q;
  }
  // the part of a square's latents that one page needs, as four bytes a cell
  cut(d, at, planes, side, x, y, n, out, o) { const s = side * side; for (let p = 0; p < 4; p++) for (let b = 0; b < n; b++) { let t = o + b * n * 4 + p, f = at + p * s + (y + b) * side + x; if (p < planes) for (let a = 0; a < n; a++, t += 4) out[t] = d[f + a]; else for (let a = 0; a < n; a++, t += 4) out[t] = 0; } }
  net(i, g) { const k = i + g, gl = this.gl; let u = this.ubo.get(k); if (u) return u; const [o, n] = this.list[i].at['net ' + g], h = new Uint16Array(this.base.slice(o, o + n).buffer), f = new Float32Array(h.length); for (let a = 0; a < f.length; a++) f[a] = THREE.DataUtils.fromHalfFloat(h[a]); const cut = W1 * 16 + 48; u = [f.subarray(0, cut), f.subarray(cut)].map(a => { const b = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferData(gl.UNIFORM_BUFFER, a, gl.STATIC_DRAW); return b; }); this.ubo.set(k, u); return u; }
  // jobs: { i, l, x, y, k, px, py }: page (x, y) of size l goes into pair k at place px, py
  decode(jobs) {
    const gl = this.gl, U = this.U; gl.useProgram(this.prog); gl.bindVertexArray(this.vao); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.colorMask(true, true, true, true); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); for (const k of [gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL]) gl.pixelStorei(k, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const k of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_ROWS, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_IMAGE_HEIGHT, gl.UNPACK_SKIP_IMAGES]) gl.pixelStorei(k, 0);
    const bufA = this.bufA ||= new Uint8Array(74 * 74 * 4), bufB = this.bufB ||= new Uint8Array(38 * 38 * 4), two = jobs.map((j, z) => {
      const g = this.grade(j.i, j.l), d = g === 'low' ? 2 : 4, mh = d === 2 ? 5 : 3, ml = d === 2 ? 3 : 2, pages = Math.min(SQUARE, 64 >> j.l), fixed = j.l === FINEST, n = fixed ? 1 : pages, h = n * 128 / d, H = h + 2 * mh, K = h / 2 + 2 * ml, planes = g === 'top' ? 2 : 4, src = fixed ? this.base : j.data, at = fixed ? this.list[j.i].at['128'][0] : 0, a = 128 / d + 2 * mh, b = 64 / d + 2 * ml, x = fixed ? 0 : j.x % SQUARE, y = fixed ? 0 : j.y % SQUARE;
      this.cut(src, at, planes, H, x * 128 / d, y * 128 / d, a, bufA, 0); this.cut(src, at + planes * H * H, 4, K, x * 64 / d, y * 64 / d, b, bufB, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.lo); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, z, b, b, 1, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, bufB, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.hi); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, z, a, a, 1, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, bufA, 0); return [d, mh, ml, g];
    });
    gl.uniform1i(U.uHi, 0); gl.uniform1i(U.uLo, 1); gl.uniform2i(U.uLen, 12, 14); let last = -1; jobs.forEach((j, z) => { const [d, mh, ml, g] = two[z], u = this.net(j.i, g), X = j.px * CELL, Y = j.py * CELL; if (j.k !== last) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[j.k]); last = j.k; } gl.viewport(X, Y, CELL, CELL); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, u[0]); gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, u[1]); gl.uniform4i(U.uAt, X, Y, z, d); gl.uniform2i(U.uGrid, mh, ml); gl.uniform1f(U.uSize, j.l / 8); gl.drawArrays(gl.TRIANGLES, 0, 3); });
    this.stats.decoded += jobs.length;
  }
  // 64 dots and less: straight from the file, with a border of their own other side
  tails() {
    const gl = this.gl, B = new Uint8Array(CELL * CELL * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    this.list.forEach((m, i) => { let o = m.at.tail[0]; const px = (2 * i + 1) % ROW * CELL, py = (2 * i / ROW | 0) * CELL; for (let t = 1; t < 8; t++) { const n = PAGE >> t, w = n + 2 * RIM; for (let c = 0; c < 2; c++) { for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const f = o + (((y - RIM) % n + n) % n * n + ((x - RIM) % n + n) % n) * 8 + c * 4, k = (y * w + x) * 4; for (let q = 0; q < 4; q++) B[k + q] = this.base[f + q]; } gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, px + TAIL[t][0], py + TAIL[t][1], c, w, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, B, 0); } o += n * n * 8; } });
  }
  upload() { // the page table of every material that has changed
    if (!this.dirty.size) return; const gl = this.gl, W = 64 * MATTERS.length; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, W); for (const i of this.dirty) { gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 64 * i); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 64 * i, TABLE, 0, 64, 96, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.table, 0); } gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); this.dirty.clear();
  }
  // ---------------------------------------------------------------- once a frame, before anything is drawn
  update() {
    this.frame++; if (!this.tex || this.broken || !this.base || !this.linked()) return; if (this.r.getContext().isContextLost()) return;
    if (this.cold) { this.cold = false; this.clear(); const L = this.list.map((_, i) => ({ i, l: FINEST, x: 0, y: 0, k: 0, px: 2 * i % ROW, py: 2 * i / ROW | 0 })); for (let a = 0; a < L.length; a += BATCH) this.decode(L.slice(a, a + BATCH)); this.tails(); this.upload(); this.r.resetState(); this.uMx.value = this.view; this.on = true; return; }
    { const b = this.fetch.take(); if (b) this.read(b); }
    if (!this.want.size) return; const jobs = [], most = Math.min(BATCH, Math.max(2, Math.ceil((this.q.pages || 6) / Fetch.often))), W = [...this.want.values()].sort((a, b) => b.l - a.l || b.n - a.n); this.stats.missing = W.length; // coarse ones first: they stand in for the finer ones
    for (const w of W) { if (jobs.length >= most) break; const k = key(w.i, w.l, w.x, w.y); if (this.pages.has(k)) { this.want.delete(k); continue; } const c = this.chunk(w.i, w.l, w.x, w.y); if (!c?.data) { if (c?.bad) this.want.delete(k); continue; } const s = this.place(); if (!s) { this.full = this.frame; break; }
      if (s.key >= 0) { const o = s.key, i = o >> 15, l = o >> 12 & 7, y = o >> 6 & 63, x = o & 63; this.pages.delete(o); this.point(i, l, x, y, this.above(i, l, x, y), l); } s.key = k; s.at = this.seen; this.pages.set(k, s); this.point(w.i, w.l, w.x, w.y, [s.x, s.y, s.k, w.l]); jobs.push({ ...w, data: c.data, k: s.k, px: s.x, py: s.y }); this.want.delete(k); }
    if (jobs.length) { this.decode(jobs); this.upload(); this.r.resetState(); } this.stats.pages = this.pages.size;
  }
  place() { let b = null; for (const s of this.slots) if (s.key < 0) return s; else if (s.at < this.seen - 2 && (!b || s.at < b.at)) b = s; return b; } // nothing that was asked for in the last three pictures is thrown out. When all of it is, the cache is too small for what there is to see: then everything is read coarser
  // ---------------------------------------------------------------- what is being looked at
  // after the picture: every surface made of a scan is drawn again into a small one. Its own shader, built to name a page instead of a colour
  ask(scene, cam) {
    if (!this.on || !Fetch.now || this.fetch.busy || Fetch.beat % (this.q.every || 1)) return; const e = this.e, r = this.r, w = Math.max(16, Math.ceil(e.w / NEED)), h = Math.max(9, Math.ceil(e.h / NEED)); if (this.small?.width !== w || this.small?.height !== h) { this.small?.dispose(); this.small = rt(w, h, { type: THREE.UnsignedByteType, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
    const L = this.L ||= []; L.length = 0; scene.traverseVisible(o => { const a = o.material?.userData?.need; if (a && o.layers.mask & cam.layers.mask && this.built(a, o, scene, cam)) L.push(o); }); if (!L.length) return; const was = L.map(o => o.material), masks = L.map(o => o.layers.mask); L.forEach((o, n) => { o.material = was[n].userData.need; o.layers.mask |= 1 << 20; });
    const P = cam.projectionMatrix.elements, j = this.seen * .618034 % 1, i = this.seen * .754878 % 1, p8 = P[8], p9 = P[9], lay = cam.layers.mask, auto = scene.matrixWorldAutoUpdate, K = this.uK.x, c = r.getClearColor(this.col ||= new THREE.Color()), ca = r.getClearAlpha(); P[8] += (i - .5) * 2 / w; P[9] += (j - .5) * 2 / h; cam.layers.mask = 1 << 20; scene.matrixWorldAutoUpdate = false; this.uK.x = K - Math.log2(e.w / w); // every time from another corner of the big dots
    G.uMtD.value = e.uDepth.value; G.uMtS.value.set(1 / w, 1 / h, i - .5, j - .5); r.setRenderTarget(this.small); r.setClearColor(0, 0); r.clear(true, true, false); r.render(scene, cam); r.setClearColor(c, ca); P[8] = p8; P[9] = p9; cam.layers.mask = lay; scene.matrixWorldAutoUpdate = auto; this.uK.x = K; L.forEach((o, n) => { o.material = was[n]; o.layers.mask = masks[n]; });
    this.fetch.ask(this.small, w, h); this.stats.asked++;
  }
  // The driver builds such a shader beside the game, from the first time its surface comes into view. Until then the surface is not asked about: it stays a little coarser for a moment, but the picture never stops
  built(a, o, scene, cam) { const p = this.r.properties.get(a).currentProgram; if (p) return p.isReady(); const r = this.r, m = o.material, t = r.getRenderTarget(); o.material = a; r.setRenderTarget(this.small); r.compile(o, cam, scene); r.setRenderTarget(t); o.material = m; return false; }
  read(b) {
    const M = this.tally ||= new Map(); M.clear(); this.seen++; let last = -1, n = 0; for (let k = 0; k < b.length; k += 4) { const i = b[k]; if (!i) continue; const q = key(i - 1, b[k + 1], b[k + 2], b[k + 3]); if (q === last) { n++; continue; } if (last >= 0) M.set(last, (M.get(last) || 0) + n); last = q; n = 1; } if (last >= 0) M.set(last, (M.get(last) || 0) + n);
    this.want.clear(); let need = 0; const rare = new Set(); /* a page that a single dot asks for has to be asked for twice */ for (const [q, c] of M) { if (c < 2 && !this.rare.has(q)) { rare.add(q); continue; } const i = q >> 15, y = q >> 6 & 63, x = q & 63; let l = q >> 12 & 7; const f = this.list[i]?.first ?? 9; for (let m = l; m < FINEST; m++) { if (m < f) continue; const a = x >> m - l, d = y >> m - l, k = key(i, m, a, d), s = this.pages.get(k); if (s) { if (s.at < this.seen) { s.at = this.seen; need++; } } else { const w = this.want.get(k); if (w) w.n += c; else { this.want.set(k, { i, l: m, x: a, y: d, n: c }); need++; } } } }
    this.rare = rare; this.quiet = this.want.size ? 0 : (this.quiet || 0) + 1;
    // the cache too small for everything in sight: all of it a little coarser, until it fits. And back, slowly, when there is room again
    const room = this.slots.length; this.stats.need = need; if (need > room * .9 && this.sheets < this.most) this.grow(); else this.tight = THREE.MathUtils.clamp((this.tight || 0) + (need > room * .95 ? .25 : need < room * .7 ? -.05 : 0), 0, 3); this.bias();
    if (this.seen % 16 === 0) { let n = 0; for (const c of this.chunks.values()) n += c.data?.length || 0; this.stats.waiting = n; for (const [k, c] of this.chunks) if (c.data && this.frame - c.at > (n > HOLD ? 120 : 1800)) { n -= c.data.length; this.chunks.delete(k); } } // not needed for half a minute, or for two seconds when there is a lot: main memory gets it back, and the browser still has the file
  }
  bias() { const e = this.e, up = e.q.up; this.uK.x = (up ? Math.log2(up) - .3 : 0) + (this.q.bias || 0) + (this.tight || 0); }
  tick(n) { this.uK.y = n; } // another noise for every frame
  get still() { return this.quiet > 3; } // everything in sight is there: several answers in a row that asked for nothing new
}
