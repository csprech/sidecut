// How long the graphics card works on a picture. The question travels with the drawing commands and the answer is picked up a few pictures later, so nobody ever waits for it.
// Where a browser has no such clock the answer stays null, never 0: "not known" must not look like "fast". (The idea of a small ring of open questions: the timer query chapter of the WebGL best practices on MDN.)
export class GpuClock {
  constructor(gl) { this.gl = gl; this.x = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.idle = []; this.open = []; this.now = null; this.on = true; this.split = false; this.every = 3; this.n = 0; this.lost = 0; this.got = () => {}; }
  get known() { return !!this.x; }
  start(tag) { const w = this.idle.pop() || { q: this.gl.createQuery(), n: 0, tag: '' }; w.n = this.n; w.tag = tag; this.gl.beginQuery(this.x.TIME_ELAPSED_EXT, w.q); this.now = w; }
  stop() { this.gl.endQuery(this.x.TIME_ELAPSED_EXT); this.open.push(this.now); this.now = null; }
  // around everything that is drawn for one picture. While `open` is long the card is far behind, and more questions would only add to it
  begin() { this.n++; if (!this.x) return; this.read(); if (this.on && !this.now && this.open.length < (this.split ? 120 : 8) && this.n % this.every === 0) this.start('start'); }
  end() { if (this.now) this.stop(); }
  // with `split` on, the time is told apart by what is being drawn: from here on it counts for `tag`
  mark(tag) { if (this.split && this.now) { this.stop(); this.start(tag); } }
  // hands every finished answer to got(ms, picture, tag), in order. After a change of clock speed or a power event the card says that what is on its way is worthless
  read() {
    const gl = this.gl, L = this.open; if (!L.length || !gl.getQueryParameter(L[0].q, gl.QUERY_RESULT_AVAILABLE)) return; if (gl.getParameter(this.x.GPU_DISJOINT_EXT)) { this.lost += L.length; for (const w of L) { gl.deleteQuery(w.q); } L.length = 0; return; }
    while (L.length && gl.getQueryParameter(L[0].q, gl.QUERY_RESULT_AVAILABLE)) { const w = L.shift(), ns = gl.getQueryParameter(w.q, gl.QUERY_RESULT); this.idle.push(w); this.got(ns / 1e6, w.n, w.tag); }
  }
}
