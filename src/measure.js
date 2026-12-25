// How fast is this machine? Found out once, behind the first loading screen and before any of the game's own shaders is built, in about half a second. The name of the card is not asked: a new one is on no list, and the same name is a different card in a thin laptop on battery.
// Three small jobs stand in for a picture. One is all pixels (many looks into a texture and some arithmetic, like the snow), one is all triangles, one is the main thread's own (three.js walking through a list of things and handing them to the card).
// Each is compared with what it takes on the machine that the prices in savings.js come from. So the answer is "so many times slower than that one", and savings.js tells what each level would cost here.
import * as THREE from 'three'; import { fsq, pass, rt, FRAG_HEAD } from './render/shaders.js'; import { WHOLE, LEVELS, LITE } from './savings.js';

export const REF = { pix: .0222, geo: .0116, main: .075 }; // ms for one unit of each job on that machine (RTX 4070 SUPER, one core of an i7-14700F)
const now = () => performance.now(), nap = () => new Promise(r => setTimeout(r)), low = a => [...a].sort((x, y) => x - y)[a.length >> 2]; // the fast quarter: whatever else the machine is busy with only ever adds

// ms the card needs for `draw`. Asked without holding anything up; a browser that has no clock for the card waits for one pixel instead, which behind a loading screen nobody notices
async function clocked(gl, x, draw) {
  if (!x) { const px = new Uint8Array(4), wait = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; wait(); const t = now(); draw(); wait(); return now() - t; }
  const q = gl.createQuery(), t = now(); gl.beginQuery(x.TIME_ELAPSED_EXT, q); draw(); gl.endQuery(x.TIME_ELAPSED_EXT); gl.flush(); await nap(); while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { if (now() - t > 1500) { gl.deleteQuery(q); return null; } await nap(); }
  const ms = gl.getParameter(x.GPU_DISJOINT_EXT) ? null : gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); return ms;
}
// ms for one unit: as many at once as give a number worth reading, and the best of several, because a card that was asleep needs a moment to wake up and another program may have it just then. ask(n): ms for n units
async function unit(ask, ms, worth) {
  const end = now() + ms; let n = 1, best = Infinity, same = 0, seen = 0;
  for (let k = 0; k < 60; k++) { const t = await ask(n), late = now() - end; if (t !== null) { best = Math.min(best, t / n); if (t < worth && n < 2048) n = Math.min(2048, Math.ceil(n * Math.min(12, Math.max(2, worth * 1.4 / Math.max(t, .02))))); else { seen++; same = t / n > best * 1.04 ? same : same + 1; if (same > 4) break; } } if (late > 0 && (seen > 3 || late > ms * 2) && best < Infinity) break; }
  return best;
}
export async function probe(r, ms = 560) {
  const gl = r.getContext(), x = gl.getExtension('EXT_disjoint_timer_query_webgl2'), t0 = now(), was = r.getRenderTarget(), N = 256, d = new Uint8Array(N * N * 4); for (let i = 0, s = 7; i < d.length; i++) { s = Math.imul(s, 1103515245) + 12345 >>> 0; d[i] = s >>> 16; } const tex = new THREE.DataTexture(d, N, N); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  const paint = fsq('uniform sampler2D t; uniform float k; void main(){ vec2 u = vUv*vec2(9., 5.) + k; vec3 s = vec3(0.); for (int i = 0; i < 24; i++){ vec4 c = texture(t, u); s = s*.93 + c.rgb*(.5 + .5*sin(c.a*6. + s.yzx)); u = u*1.09 + c.xy*.004; } gl_FragColor = vec4(sqrt(max(s, 0.))/3., 1.); }', { t: { value: tex }, k: { value: 0 } }), A = rt(640, 400), B = rt(1024, 1024, { depthBuffer: true, type: THREE.UnsignedByteType });
  const grid = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2, 180, 180)), hill = new THREE.ShaderMaterial({ uniforms: { t: { value: tex } }, vertexShader: 'uniform sampler2D t; varying float v; void main(){ float h = textureLod(t, uv*3. + float(gl_InstanceID)*.13, 0.).r; v = h; gl_Position = vec4(position.xy, h*.5 + .1 - float(gl_InstanceID)*1e-5, 1.); }', fragmentShader: FRAG_HEAD + 'varying float v; void main(){ gl_FragColor = vec4(v); }' }), hills = new THREE.Mesh(grid, hill), S = new THREE.Scene(), cam = new THREE.OrthographicCamera(); hills.frustumCulled = false; S.add(hills); // 64 800 triangles
  const draw = (s, t) => { r.setRenderTarget(t); r.render(s, cam); }, pix = n => clocked(gl, x, () => { for (let i = 0; i < n; i++) { paint.uniforms.k.value = i * .37; pass(r, paint, A); } }), geo = n => clocked(gl, x, () => { r.setRenderTarget(B); r.clear(); grid.instanceCount = n; draw(S, B); });
  const few = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, .01, 0, 0, 0, .01, 0], 3)), L = new THREE.Scene(), M = [0, 1, 2, 3].map(i => new THREE.MeshBasicMaterial({ color: i * 4e5 })); for (let i = 0; i < 160; i++) { const m = new THREE.Mesh(few, M[i & 3]); m.position.set(Math.sin(i) * .9, Math.cos(i * 1.7) * .9, -.5); L.add(m); }
  const work = [], think = n => { const t = now(); for (let i = 0; i < n; i++) { for (const m of L.children) m.rotation.z += .1; draw(L, B); } return (now() - t) / n; }; let out;
  try { think(1); const p = await unit(pix, ms * .5, x ? 4 : 14), g = await unit(geo, ms * .3, x ? 3 : 12), t = now(); think(2); await nap(); /* the browser translates what runs often into faster code only after a while, so the first rounds do not count */ for (let k = 0; k < 12 && (k < 6 || now() - t < 60); k++) { work.push(think(8)); if (k % 3 === 2) await nap(); } out = { pix: p / REF.pix, geo: g / REF.geo, main: Math.max(.3, low(work) / REF.main) }; } finally { r.setRenderTarget(was); for (const o of [tex, paint, A, B, grid, hill, few, ...M]) o.dispose(); }
  return { ...out, clock: !!x, took: Math.round(now() - t0) };
}

// ms a picture would take on a machine v times slower, at a level and a size: px is the number of pixels, 1 for 1920x1080. What does not grow with the pixels is shared between triangles and passes that always cover the screen
export function foresee(level, v, px = 1, lite = false) { const i = LEVELS.indexOf(level), c = WHOLE.card, k = lite ? LITE.part : { fix: 1, pix: 1 }; return { card: c.fix[i] * k.fix * (.55 * v.geo + .45 * v.pix) + c.pix[i] * k.pix * px * v.pix, main: WHOLE.main.fix[i] * v.main * (lite ? .85 : 1) }; }
// The best level with room to spare: riding through a forest in a storm costs more than the slope the prices come from. goal: ms for a picture
export const ROOM = { card: .62, main: .6 };
export function choose(v, px = 1, goal = 1000 / 60) {
  for (const level of [...LEVELS].reverse()) { const c = foresee(level, v, px); if (c.card <= goal * ROOM.card && c.main <= goal * ROOM.main) return { preset: level, lite: false, ...c }; }
  const c = foresee('low', v, px); return c.card > goal * .9 ? { preset: 'low', lite: true, ...foresee('low', v, px, true) } : { preset: 'low', lite: false, ...c };
}
// Real pictures of a real mountain say how good the guess was. m: { card, main } in ms at the level drawn now. Answers with the step to take: -1, 0 or 1
export function correct(m, level, goal = 1000 / 60) {
  const i = LEVELS.indexOf(level), over = m.card > goal * .85 || m.main > goal * .85 && i > 1; if (over) return -1; if (i >= LEVELS.length - 1) return 0; const w = k => WHOLE[k].fix[i] + WHOLE[k].pix[i], n = k => WHOLE[k].fix[i + 1] + WHOLE[k].pix[i + 1]; return m.card * n('card') / w('card') < goal * ROOM.card * .85 && m.main * n('main') / w('main') < goal * ROOM.main ? 1 : 0;
}
// draws pictures of the game for up to `ms` and tells what one takes. The first few still build up light and history and do not count
export async function look(g, I, ms = 420) {
  const c = g.e.clock, gl = g.e.r.getContext(), got = c.got, every = c.every, G = [], C = [], t0 = now(), n0 = c.n, px = new Uint8Array(4), wait = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; c.every = 1; c.got = (t, n) => { if (n > n0 + 3) G.push(t); };
  for (let i = 0; i < 40 && (now() - t0 < ms || i < 9); i++) { if (!c.known) wait(); const t = now(); c.begin(); g.frame(1 / 60, I); c.end(); const e = now(); if (i > 2) C.push(e - t); if (!c.known) { wait(); if (i > 2) G.push(now() - t); } await nap(); }
  for (let k = 0; k < 80 && c.open.length; k++) { await nap(); c.read(); } c.every = every; c.got = got; return { card: G.length ? low(G) : 0, main: low(C), n: C.length };
}
