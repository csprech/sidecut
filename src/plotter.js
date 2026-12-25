// The drawing table for maps: one canvas with its own worker, so that a map can move while the game is busy building a mountain. Pages take the canvas along and send one message per picture.
class Plotter {
  start() { // made on first use, or early when the menu has nothing to do
    if (this.canvas) return this; this.canvas = document.createElement('canvas'); this.canvas.className = 'earth'; this.canvas.setAttribute('aria-hidden', 'true'); const base = new URL('../assets/', import.meta.url).href;
    try { const w = new Worker(new URL('./plotterWork.js', import.meta.url), { type: 'module' }), c = this.canvas.transferControlToOffscreen(); w.onmessage = e => this.on?.(e.data); w.onerror = e => console.error('map worker: ' + e.message); w.postMessage({ t: 'start', canvas: c, base }, [c]); this.w = w; }
    catch { this.wait = import('./plotterWork.js').then(m => { this.here = new m.Work(d => this.on?.(d)); this.here.take({ t: 'start', canvas: this.canvas, base }); }).catch(console.error); } // no canvas in a worker: draw here
    return this;
  }
  post(m, give) { if (this.w) this.w.postMessage(m, give || []); else if (this.here) this.here.take(m); else this.wait?.then(() => this.here?.take(m)); }
}
export const plotter = new Plotter();
