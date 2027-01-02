// A small picture brought back from the card without the game waiting for it.
// The usual way, gl.getBufferSubData, does wait in Chrome, even for a picture that has long been finished: until the graphics process has worked off everything else it was given since. That was 7 ms at 165 pictures a second and 22 ms in 4K, several times a second.
// So the small picture is drawn into a corner of the canvas instead, where the finished one covers it a moment later. A snapshot of that corner goes to a worker (readWork.js), and the worker is the one who waits. The answer is there two or three frames later.
// The snapshot is taken at the start of the next frame, before anything is drawn. In the middle of one it would cut it in two, and the browser puts its own work into the gap
// A snapshot costs the card the same whatever is in it. So there is one beat for everybody who asks, seven or eight a second however fast the screen is, and what was asked in the same frame travels together, side by side
// A canvas keeps three bytes of a dot. So two dots carry one: its first three bytes, then the fourth, with a sum over all four. Where a browser mixes noise into what is read from a canvas, or takes long over a snapshot, the sum or the clock tells, and the usual way is taken from then on
import * as THREE from 'three';
import { fsq, pass } from './shaders.js';
const BEAT = 8; // frames from one beat to the next, at 60 a second
let mail = null, no = 0, since = 0, bad = 0, slow = 0, last = 0, pace = 16.7, m = null; const open = new Map(), due = [];
const lost = () => { if (++bad > 2) mail = false; };
function office() {
  if (mail === null) try { mail = typeof OffscreenCanvas === 'undefined' || !globalThis.createImageBitmap ? false : new Worker(new URL('./readWork.js', import.meta.url), { type: 'module' }); if (mail) { mail.onmessage = ({ data }) => { if (data.every(q => q[1])) bad = 0; else lost(); for (const [id, px] of data) { const f = open.get(id); open.delete(id); f?.(px); } }; mail.onerror = () => { mail = false; for (const f of open.values()) f(null); open.clear(); }; } } catch { mail = false; } return mail;
}
function snap(L, w, h) { // all of them in a row in the corner of the canvas, with their tops on one line
  const r = L[0].F.r, gl = r.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, t0 = performance.now(), old = r.autoClear, V = THREE.Vector4;
  m ||= fsq(`uniform sampler2D t; uniform vec4 s; void main(){ ivec2 p = ivec2(gl_FragCoord.xy - s.xy), e = ivec2(s.zw) - 1; ivec4 c = ivec4(texelFetch(t, clamp(ivec2(p.x/2, e.y - p.y), ivec2(0), e), 0)*255. + .5); gl_FragColor = vec4(p.x % 2 == 0 ? vec3(c.rgb) : vec3(c.a, c.r ^ c.g ^ c.b ^ c.a ^ 165, 170), 255.)/255.; }`, { t: { value: null }, s: { value: new V() }, k: { value: new V() } }, {}, { vertexShader: 'uniform vec4 k; void main(){ gl_Position = vec4((position.xy + 1.)*k.zw + k.xy - 1., 0., 1.); }' });
  const u = m.uniforms; r.autoClear = false; for (const q of L) { u.t.value = q.t.texture; u.s.value.set(q.x, h - q.h, q.w, q.h); u.k.value.set(2 * q.x / W, 2 * (h - q.h) / H, q.w * 2 / W, q.h / H); pass(r, m, null); } r.autoClear = old; // from left to right: what one draws too much, the next one covers
  for (const { F, id } of L) open.set(id, px => { if (F.sent !== id) return; F.sent = 0; if (px) { F.px = px; F.got = true; } });
  const drop = q => { open.delete(q.id); if (q.F.sent === q.id) q.F.sent = 0; };
  createImageBitmap(r.domElement, 0, H - h, w, h).then(b => {
    const N = L.filter(q => mail && q.F.sent === q.id || drop(q)); if (!N.length) return b.close(); // given up in the meantime, and the next question may have sent the bytes off already
    const P = N.map(({ F, id, x, w, h }) => [id, x, w, h, F.got || !F.px.length ? null : F.px.buffer]); mail.postMessage([b, w, h, P], [b, ...P.map(q => q[4]).filter(Boolean)]);
  }, () => { L.forEach(drop); lost(); });
  slow = slow * .8 + .2 * Math.min(20, performance.now() - t0); if (slow > 4) mail = false;
}
export class Fetch {
  constructor(r) { this.r = r; this.gl = r.getContext(); this.wait = null; this.sent = 0; this.got = false; }
  static get way() { return mail ? 'snapshot' : mail === false ? 'buffer' : ''; }
  static get often() { return 16.7 / pace; } // how many pictures there are in the time of one at 60 a second, three at most. On a fast screen each has less room for anything else, so what need not be done in every one is done in fewer of them: in a second it comes to the same
  static usual() { mail = false; } // for the tests
  get busy() { return !!this.wait || !!this.sent; } // one is on the way at most
  ask(target, w, h) { // what is in the picture has to stay there until the next frame begins
    const gl = this.gl, n = w * h * 4; if (this.px?.length !== n) this.px = new Uint8Array(n); if (w * 2 <= gl.drawingBufferWidth && h <= gl.drawingBufferHeight && office()) { this.sent = ++no; this.at = performance.now(); due.push({ F: this, id: this.sent, t: target, w, h }); return; }
    this.pbo ||= gl.createBuffer(); this.r.setRenderTarget(target); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, n, gl.STREAM_READ); /* new memory each time: then the browser has no older copy to keep in step */ gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); this.wait = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  }
  // post: once a frame, before anything is drawn. The finished picture has to cover the whole canvas later in the same frame
  static beat = 0; static now = false; // how many beats there were, and whether this frame is one
  static get every() { return Math.round(BEAT * Fetch.often); } // frames between two
  static post() {
    const t = performance.now(); pace += (Math.min(16.7, Math.max(5.5, t - last)) - pace) * .1; last = t; if (Fetch.now = ++since >= Fetch.every) { since = 0; Fetch.beat++; } if (!due.length) return;
    const L = []; let w = 0, h = 0; for (const q of due.splice(0)) { if (q.F.sent !== q.id) continue; if (!mail) { q.F.sent = 0; continue; } if (L.length && w + q.w * 2 > q.F.gl.drawingBufferWidth) { due.push(q); continue; } /* no room beside the others: with the next frame */ q.x = w; L.push(q); w += q.w * 2; h = Math.max(h, q.h); } if (L.length) snap(L, w, h);
  }
  take() { // four bytes for every dot, or nothing yet. They are good until the next question
    const gl = this.gl; if (this.got) { this.got = false; return this.px; } if (this.sent && performance.now() - this.at > 4000) { open.delete(this.sent); this.sent = 0; lost(); }
    if (!this.wait || gl.getSyncParameter(this.wait, gl.SYNC_STATUS) !== gl.SIGNALED) return null; gl.deleteSync(this.wait); this.wait = null; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); return this.px;
  }
}
