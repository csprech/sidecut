// How fast is this machine? Found out once, behind the first loading screen and before any of the game's own shaders is built, in about half a second. The name of the card is not asked: a new one is on no list, and the same name is a different card in a thin laptop on battery.
// Three small jobs stand in for a picture. One is all pixels (many looks into a texture and some arithmetic, like the snow), one is all triangles, one is the main thread's own (turning and multiplying matrices, looking things up, comparing).
// Each is compared with what it takes on the machine that the prices in savings.js come from. So the answer is "so many times slower than that one", and savings.js tells what each level would cost here.
import * as THREE from 'three'; import { rt, FRAG_HEAD } from './render/shaders.js'; import { WHOLE, LEVELS, LITE } from './savings.js';

export const REF = { pix: .0208, geo: .0104, main: .033 }; // ms for one unit of each job on that machine (RTX 4070 SUPER, one core of an i7-14700F)
const now = () => performance.now(), nap = () => new Promise(r => setTimeout(r)), low = a => [...a].sort((x, y) => x - y)[a.length >> 2]; // the fast quarter: whatever else the machine is busy with only ever adds

// What the card needs for one unit of each job. jobs: [{ draw(n), worth }], a draw of n units in one go, and the ms that make a number worth reading.
// A card that had nothing to do for a few seconds sleeps, and then runs at a tenth of its speed. It takes a quarter to half a second of steady work to wake it (8 ms of work took 34 to 100 ms until then). So the card gets `busy` ms of work in one go, which it does while the rest of the loading goes on, and the best counts.
// meanwhile(): called once the card has its work. A browser that has no clock for the card waits for one pixel after each job instead, which behind a loading screen nobody notices
async function timed(gl, x, jobs, meanwhile = () => {}, busy = 450) {
  const L = jobs.map(j => ({ ...j, n: 1, best: Infinity, rough: Infinity, same: 0, seen: 0 })), open = [], t0 = now(), px = new Uint8Array(4), wait = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; let sum = 0;
  const took = (j, n, ms) => { sum += ms; if (ms < j.worth && n < 4096) { j.rough = Math.min(j.rough, ms / n); if (n === j.n) j.n = Math.min(4096, Math.ceil(n * Math.min(12, Math.max(2, j.worth * 1.4 / Math.max(ms, .02))))); return; } const u = ms / n; j.seen++; if (u < j.best * .96) j.same = 0; j.best = Math.min(j.best, u); if (u < j.best * 1.04) j.same++; };
  let sent = false; for (; now() - t0 < 6000;) {
    const known = L.every(j => j.seen), k = known && x ? Math.max(6, Math.min(80, Math.ceil((busy - sum) / L.reduce((a, j) => a + j.best * j.n, 0)))) : 1;
    for (let i = 0; i < k; i++) for (const j of L) if (x) { const q = gl.createQuery(); gl.beginQuery(x.TIME_ELAPSED_EXT, q); j.draw(j.n); gl.endQuery(x.TIME_ELAPSED_EXT); open.push({ q, j, n: j.n }); } else { wait(); const t = now(); j.draw(j.n); wait(); took(j, j.n, now() - t); }
    gl.flush(); if (known && !sent) { sent = true; await meanwhile(); } do { await nap(); if (open.length && gl.getQueryParameter(open[0].q, gl.QUERY_RESULT_AVAILABLE)) { const lost = gl.getParameter(x.GPU_DISJOINT_EXT); while (open.length && gl.getQueryParameter(open[0].q, gl.QUERY_RESULT_AVAILABLE)) { const o = open.shift(), ms = gl.getQueryParameter(o.q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(o.q); if (!lost) took(o.j, o.n, ms); } } } while (open.length && now() - t0 < 6000);
    if (sum > busy && L.every(j => j.same > 4)) break;
  }
  for (const o of open) gl.deleteQuery(o.q); if (!sent) await meanwhile(); return L.map(j => Math.min(j.best, j.rough));
}
// the main thread's share in small. ms for one round of 256 things, n rounds at once
function chores() {
  const N = 256, L = Array.from({ length: N }, (_, i) => ({ x: i * .7, y: i * .3, z: -i, on: i % 3 > 0, id: i % 29, m: new Float32Array(16), w: new Float32Array(16) })), V = new Float32Array(16).map((_, i) => Math.sin(i + 1)), seen = new Map(); let sum = 0;
  const round = r => { for (let i = 0; i < N; i++) { const o = L[i], a = o.x * .01 + r * .1, c = Math.cos(a), d = Math.sin(a), m = o.m, w = o.w; m[0] = m[10] = c; m[2] = -d; m[8] = d; m[5] = m[15] = 1; m[12] = o.x; m[13] = o.y; m[14] = o.z; for (let k = 0; k < 16; k += 4) for (let j = 0; j < 4; j++) w[k + j] = V[j] * m[k] + V[4 + j] * m[k + 1] + V[8 + j] * m[k + 2] + V[12 + j] * m[k + 3]; if (o.on && w[15] > -50) sum += w[12]; seen.set(o.id, (seen.get(o.id) || 0) + 1); } };
  return n => { const t = now(); for (let i = 0; i < n; i++) round(i); return sum === 1 ? 0 : (now() - t) / n; };
}
export async function probe(r) {
  const gl = r.getContext(), x = gl.getExtension('EXT_disjoint_timer_query_webgl2'), t0 = now(), was = r.getRenderTarget(), N = 256, d = new Uint8Array(N * N * 4); for (let i = 0, s = 7; i < d.length; i++) { s = Math.imul(s, 1103515245) + 12345 >>> 0; d[i] = s >>> 16; } const tex = new THREE.DataTexture(d, N, N); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  const T = { t: { value: tex } }, A = rt(640, 400), B = rt(1024, 1024, { depthBuffer: true, type: THREE.UnsignedByteType }), cam = new THREE.OrthographicCamera(), many = (geo, mat) => { const m = new THREE.Mesh(new THREE.InstancedBufferGeometry().copy(geo), mat), s = new THREE.Scene(); m.frustumCulled = false; s.add(m); return { s, g: m.geometry, m: mat }; };
  // sheets as large as the picture, added up so that no card can leave the lower ones out
  const paint = many(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: T, depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 v; void main(){ v = vec3(uv*vec2(9., 5.), float(gl_InstanceID)*.37); gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FRAG_HEAD + 'uniform sampler2D t; varying vec3 v; void main(){ vec2 u = v.xy + v.z; vec3 s = vec3(0.); for (int i = 0; i < 24; i++){ vec4 c = texture(t, u); s = s*.93 + c.rgb*(.5 + .5*sin(c.a*6. + s.yzx)); u = u*1.09 + c.xy*.004; } gl_FragColor = vec4(sqrt(max(s, 0.))*.001, 1.); }' }));
  // hills of 64 800 triangles each
  const hill = many(new THREE.PlaneGeometry(2, 2, 180, 180), new THREE.ShaderMaterial({ uniforms: T, vertexShader: 'uniform sampler2D t; varying float v; void main(){ float h = textureLod(t, uv*3. + float(gl_InstanceID)*.13, 0.).r; v = h; gl_Position = vec4(position.xy, h*.5 + .1 - float(gl_InstanceID)*1e-5, 1.); }', fragmentShader: FRAG_HEAD + 'varying float v; void main(){ gl_FragColor = vec4(v); }' }));
  const draw = (o, t) => n => { o.g.instanceCount = n; r.setRenderTarget(t); r.clear(); r.render(o.s, cam); }, work = [], think = chores(); let out;
  try {
    await Promise.all([paint, hill].map(o => r.compileAsync(o.s, cam)));
    const [p, g] = await timed(gl, x, [{ draw: draw(paint, A), worth: x ? 4 : 14 }, { draw: draw(hill, B), worth: x ? 3 : 12 }], async () => { for (let k = 0; k < 14; k++) { const t = think(k < 4 ? 40 : 120); if (k > 3) work.push(t); if (k % 3 === 2) await nap(); } }); // the browser translates what runs often into faster code only after a while, so the first rounds of the chores do not count
    out = { pix: p / REF.pix, geo: g / REF.geo, main: Math.max(.3, low(work) / REF.main) };
  } finally { r.setRenderTarget(was); for (const o of [tex, A, B, paint.g, paint.m, hill.g, hill.m]) o.dispose(); }
  return { ...out, clock: !!x, took: Math.round(now() - t0) };
}

// ms a picture would take on a machine v times slower, at a level and a size: px is the number of pixels, 1 for 1920x1080. What does not grow with the pixels is shared between triangles and passes that always cover the screen
export function foresee(level, v, px = 1, lite = false) { const i = LEVELS.indexOf(level), c = WHOLE.card, k = lite ? LITE.part : { fix: 1, pix: 1 }; return { card: c.fix[i] * k.fix * (.55 * v.geo + .45 * v.pix) + c.pix[i] * k.pix * px * v.pix, main: WHOLE.main.fix[i] * v.main * (lite ? .85 : 1) }; }
// The best level with room to spare: riding through a forest in a storm costs more than the slope the prices come from. goal: ms for a picture
export const ROOM = { card: .62, main: .5 };
export function choose(v, px = 1, goal = 1000 / 60) {
  for (const level of [...LEVELS].reverse()) { const c = foresee(level, v, px); if (c.card <= goal * ROOM.card && c.main <= goal * ROOM.main) return { preset: level, lite: false, ...c }; }
  const c = foresee('low', v, px); return c.card > goal * .9 ? { preset: 'low', lite: true, ...foresee('low', v, px, true) } : { preset: 'low', lite: false, ...c };
}
// Real pictures of a real mountain say how good the guess was. m: { card, main } in ms at the level drawn now, cold: what the main thread needed for the very pictures the card was timed with, if that is something else. Answers with the step to take: -1, 0 or 1. The card's clock runs on while it waits for a slow main thread, so then its time proves nothing against it
export function correct(m, level, goal = 1000 / 60, px = 1) {
  const i = LEVELS.indexOf(level), over = m.card > goal * .85 && m.card > (m.cold ?? m.main) * 1.15 || m.main > goal * .85 && i > 1; if (over) return -1; if (i >= LEVELS.length - 1) return 0; const w = k => WHOLE[k].fix[i] + WHOLE[k].pix[i] * px, n = k => WHOLE[k].fix[i + 1] + WHOLE[k].pix[i + 1] * px; return m.card * n('card') / w('card') < goal * ROOM.card * .85 && m.main * n('main') / w('main') < goal * ROOM.main ? 1 : 0;
}
// draws pictures of the game for up to `ms` and tells what one takes. The first few still build up light and history and do not count
export async function look(g, I, ms = 420) {
  const c = g.e.clock, gl = g.e.r.getContext(), got = c.got, every = c.every, G = [], C = [], t0 = now(), n0 = c.n, px = new Uint8Array(4), wait = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; c.every = 1; c.got = (t, n) => { if (n > n0 + 3) G.push(t); };
  for (let i = 0; i < 40 && (now() - t0 < ms || i < 9); i++) { if (!c.known) wait(); const t = now(); c.begin(); g.frame(1 / 60, I); c.end(); const e = now(); if (i > 2) C.push(e - t); if (!c.known) { wait(); if (i > 2) G.push(now() - t); } await nap(); }
  for (let k = 0; k < 80 && c.open.length; k++) { await nap(); c.read(); } c.every = every; c.got = got; return { card: G.length ? low(G) : 0, main: low(C), n: C.length };
}
