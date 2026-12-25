// Between the browser's clock and the game: which pictures are drawn, what each one costs, and what the governor makes of it.
import { Governor, ladder } from './governor.js'; import { SAVINGS, WHOLE, LEVELS } from './savings.js'; import { correct } from './measure.js';

export class Pace {
  constructor(game, gfx) {
    this.g = game; this.gfx = gfx; this.ms = 16; this.last = this.seen = 0; this.skip = 0; this.off = false; this.tail = 0; this.rode = []; const e = game.e, gl = e.r.getContext(); this.gl = gl; this.clock = e.clock; this.clock.got = ms => this.gov.gpu(ms); this.sync = null;
    this.gov = new Governor(s => this.apply(s), () => this.calm()); const ch = this.ch = new MessageChannel(); ch.port1.onmessage = () => { this.tail += (performance.now() - this.done - this.tail) * .2; }; // comes in as soon as the browser has laid out and handed over the page: the part of a picture's work that is not ours
  }
  // the time since the last picture in ms, or 0 when this call of the browser is not a picture: nothing to draw, or held to a lower rate. A held rate comes evenly, every second or third refresh of the screen
  due(t, idle) {
    const G = this.gov, gx = this.gfx, step = t - this.seen; this.seen = t; if (idle) { this.last = 0; if (!document.hidden && step < 120) G.refresh.add(step); return 0; } const n = gx.cap ? G.refresh.every(gx.target) : 1; G.capped = n > 1 ? n * G.refresh.ms : 0; if (n > 1) G.refresh.add(step); G.want(gx.target);
    if (!this.last) { this.last = t; G.wipe(); return 0; } const el = t - this.last; if (gx.cap && el < (n > 1 ? (n - .5) * G.refresh.ms : 1000 / gx.target - 1.3)) return 0; this.last = t; return el;
  }
  begin() { this.clock.begin(); this.t0 = performance.now(); if (this.sync) { this.idle = this.gl.getSyncParameter(this.sync, this.gl.SYNC_STATUS) === this.gl.SIGNALED; this.gl.deleteSync(this.sync); this.sync = null; } else this.idle = null; }
  end(el) {
    this.clock.end(); const g = this.g, e = g.e, gl = this.gl; this.done = performance.now(); const cpu = this.done - this.t0; if (!this.clock.known) this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); this.ch.port2.postMessage(0); if (el < 250) this.ms += (el - this.ms) * .08; if (this.off) return;
    if (g.spec !== this.spec || g.q !== this.q || e.W !== this.W || e.H !== this.H) this.scene(); if (e.photo || g.mode === 'edit' || e.cut && el > 40) { this.gov.wipe(200); return; } if (this.clock.known && this.gov.G.length && this.tail < 1 && cpu < el * .5) this.gov.refresh.add(el); const m = this.gov.m; this.gov.frame(el, cpu + Math.min(this.tail, 8), this.idle); if (this.gov.m !== m && g.mode === 'ride' && !this.gov.at.card && !this.gov.at.main && this.rode.length < 600) this.rode.push([this.gov.m.G ?? this.gov.m.I, this.gov.m.C]);
  }
  // what the rides so far say about the quality level, for the next loading screen: -1 too much for this machine even with everything left out, 1 room for the next one, 0 stay
  advice() { const L = this.rode, G = this.gov; this.rode = []; if (G.over) return -1; if (L.length < 60) return 0; const at = k => L.map(x => x[k]).sort((a, b) => a - b)[L.length * .9 | 0]; return Math.max(0, correct({ card: at(0), main: at(1) }, this.gfx.preset, G.goal, this.W * this.H / 2073600)); }
  // another mountain, quality level or window size: the governor has a memory for each
  scene() {
    const g = this.g, e = g.e, gx = this.gfx, lv = Math.max(0, LEVELS.indexOf(gx.preset)), q = this.q = g.q; this.spec = g.spec; this.W = e.W; this.H = e.H; const home = [gx.preset, JSON.stringify(gx.custom || {}), e.W, e.H].join(), key = (g.spec?.id || g.spec?.name) + '/' + home, floor = Math.min(.9, Math.max(.5, q.up ? .35 / q.up : 0, 360 / (e.H * (q.up || q.scale)))), px = e.W * e.H / 2073600, make = who => ladder(SAVINGS, who, lv, { fix: WHOLE[who].fix[lv], pix: WHOLE[who].pix[lv] * (who === 'card' ? px : 1) }, floor);
    this.gov.on = q.dynamic !== false; if (this.gov.home === home && this.gov.key === key) this.gov.key = ''; this.gov.scene(key, home, { card: make('card'), main: make('main') }); if (!this.gov.on) { this.gov.fresh(); this.gov.put('off'); }
  }
  apply({ scale, on }) { const g = this.g; if (!g.q || !g.ground) return; const any = on.size > 0 || scale < 1; for (const s of SAVINGS) s.set(g, s.free ? any : on.has(s.id), g.q); g.e.resolve(scale); }
  // everything back on at full size, for the benchmark
  rest() { for (const s of SAVINGS) s.set(this.g, false, this.g.q); this.g.e.resolve(1); this.spec = null; }
  // a change may fall anywhere but into a jump, a landing or a rail
  calm() { const g = this.g, R = g.rider; return g.mode !== 'ride' || g.on !== 'board' || !R || g.e.cut || R.mode === 'bail' || R.mode === 'ground' && R.landT > 1.2; }
  // for the settings page
  get says() { const G = this.gov, s = G.state(); return { limit: G.lim, scale: s.scale, on: [...s.on], card: G.m?.G ?? null, main: G.m?.C ?? null, hz: G.refresh.hz }; }
}
