// The other side of plotter.js: gets messages, draws. Runs in a worker where the browser can do that.
import { Globe, begin, canvasGL } from './globe.js'; import { Chart } from './chart.js';
const next = f => typeof requestAnimationFrame === 'function' ? requestAnimationFrame(f) : setTimeout(() => f(performance.now()), 16);
export class Work {
  constructor(say) { this.say = say; }
  take(m) { if (!this.g && m.t !== 'start') { this.first = m; return; } /* drawn as soon as the table stands */ try { this[m.t]?.(m); } catch (e) { console.error(e); } }
  async start({ canvas, base }) {
    try { const gl = canvasGL(canvas); if (gl) await begin(gl, Globe.shaders); this.g = new Globe(canvas, gl); this.base = base; if (this.first) this.take(this.first); await this.g.load(base + 'world/'); this.again(); this.say({ t: 'ready' }); if (!this.m) { await begin(gl, Chart.shaders); this.map; } } catch (e) { console.error(e); }
  }
  get map() { return this.m ||= new Chart(this.g.gl); } // its shader takes a while to build: after the globe, unless a map is asked for first
  again() { const m = this.now; if (m) this.take(m); }
  clear(m) { const gl = this.g.gl; this.g.size(m.w, m.h); gl.viewport(0, 0, m.w, m.h); gl.clearColor(...m.v.back, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  up(m) { const k = m.t + (m.id || ''); if (k !== this.last) { this.last = k; next(() => next(() => { if (this.last === k) this.say({ t: 'up', k }); })); } } // another picture than the last one stands on the table
  globe(m) { this.now = m; this.g.size(m.w, m.h); this.g.draw(m.v); this.up(m); }
  // a map that stands still. It is drawn once more for a moment while its lines come in, from the top down
  chart(m) {
    const fresh = this.now?.id !== m.id; this.now = m; if (fresh) { this.k0 = 0; this.map.load(m.id, m.own, this.base).then(() => { if (this.now?.id !== m.id) return; this.k0 = performance.now(); this.edge(this.now); this.again(); }, e => console.error(e)); }
    const k = m.calm ? 1 : this.k0 ? Math.min(1, (performance.now() - this.k0) / 420) : 0; this.clear(m); const gl = this.g.gl, v = m.v, y = m.h - v.y - v.h; gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.round(v.x), Math.round(y), Math.round(v.w), Math.round(v.h)); gl.clearColor(...v.ink, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST); this.up(m);
    if (this.k0) { this.map.draw(m.id, { ...v, k }); if (k < 1 && !this.wait) { this.wait = true; next(() => { this.wait = false; if (this.now?.t === 'chart') this.chart(this.now); }); } }
  }
  edge(m) { const P = this.map.P.get(m.id), v = m.v, L = new Float32Array(257); for (let i = 0; i <= 256; i++) L[i] = this.map.at(P, v.w / 2 * v.mpp, (.5 - i / 256) * v.h * v.mpp); this.say({ t: 'edge', id: m.id, L, water: P.water !== null }); }
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) { const w = new Work(m => postMessage(m)); onmessage = e => w.take(e.data); }
