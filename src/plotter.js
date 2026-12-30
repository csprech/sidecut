// The drawing table for maps: one canvas with its own worker, so that a map can move while the game is busy building a mountain. Pages take the canvas along and send one message per picture.
class Plotter {
  start() { // made on first use, or early when the menu has nothing to do
    if (this.canvas) return this; this.canvas = document.createElement('canvas'); this.canvas.className = 'earth'; this.canvas.setAttribute('aria-hidden', 'true'); const base = new URL('../assets/', import.meta.url).href;
    try { const w = new Worker(new URL('./plotterWork.js', import.meta.url), { type: 'module' }), c = this.canvas.transferControlToOffscreen(); w.onmessage = e => this.hear(e.data); w.onerror = e => console.error('map worker: ' + e.message); w.postMessage({ t: 'start', canvas: c, base }, [c]); this.w = w; }
    catch { this.wait = import('./plotterWork.js').then(m => { this.here = new m.Work(d => this.hear(d)); this.here.take({ t: 'start', canvas: this.canvas, base }); }).catch(console.error); } // no canvas in a worker: draw here
    return this;
  }
  hear(m) { if (m.t === 'up') { this.shown = m.k; requestAnimationFrame(() => this.look()); } else this.on?.(m); }
  // the page that comes next, and the picture it will want: until that is drawn the canvas stays out of sight, or the last page's picture would lie under this one
  want(k) { this.wanted = k; this.look(); }
  look() { const ok = this.shown === this.wanted; this.canvas.style.opacity = ok ? '' : 0; clearTimeout(this.late); if (!ok) this.late = setTimeout(() => { this.canvas.style.opacity = ''; }, 6000); } // and if the word never comes, it is shown all the same
  post(m, give) { if (this.w) this.w.postMessage(m, give || []); else if (this.here) this.here.take(m); else this.wait?.then(() => this.here?.take(m)); }
}
export const plotter = new Plotter();
