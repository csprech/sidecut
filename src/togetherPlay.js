// A jam and a race for a room. A jam: everybody rides the same line for as long or as often as agreed, and the game's own judges count. A race: one start, first across the line.
// The host starts it; the server fixes the moment, keeps the table and looks whether a result can be true (server/rooms.mjs). Both only use what the line is for riding alone, too: its start, its finish and how far along it you are.
import { h, pick } from './ui.js'; import { clamp } from './util.js';
const GATES = 8, mmss = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, secs = v => { const m = Math.floor(v / 60); return (m ? m + ':' + (v % 60).toFixed(2).padStart(5, '0') : v.toFixed(2)); };
export const LONG = [['5m', '5 minutes', 300, 0], ['10m', '10 minutes', 600, 0], ['20m', '20 minutes', 1200, 0], ['3r', 'Three runs', 0, 3], ['5r', 'Five runs', 0, 5]];

export class Play {
  constructor(room, ui) { this.r = room; this.ui = ui; this.app = room.app; this.o = { kind: 'jam', run: 0, long: '5m' }; this.gates = new Map(); this.gapT = 0; }
  build(el) { this.box = h('.jam', { hidden: true }); this.big = h('.count', { hidden: true }); this.gap = h('.gap', { hidden: true }); el.prepend(h('.jw', {}, this.box, this.big), this.gap); }
  get p() { return this.r.play; } get now() { return this.r.time(); }
  // the line it is about: one of the place, or the whole mountain from top to bottom
  line(i) {
    const g = this.app.game, T = g.T, r = g.runs[i]; if (r) return r; const a = g.top.z - 6, b = -970; return this.all?.T === T && this.all.wn === this.r.wn ? this.all : this.all = { T, wn: this.r.wn, name: 'The whole mountain', whole: true, hits: 6, start: g.top, along: k => { const z = a + (b - a) * k; return [T.pathX[clamp(z + 1024 | 0, 0, 2047)], z]; }, k: (x, z) => clamp((a - z) / (a - b)), done: (x, z) => z < b }; }
  title(p) { return this.r.same ? this.line(p.run).name : ''; } // on the way to the room's mountain its lines are not known yet
  long(r) { if (r.len) return r.len; let n = 0, p = r.along(0); for (let i = 1; i <= 100; i++) { const q = r.along(i / 100); n += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } return n; }
  get shape() { const p = this.p; return p ? p.n + p.kind + p.over + (p.table || []).map(e => [e.id, e.best, e.n, e.done]).join() : ''; }
  start() { const g = this.app.game, i = this.o.run, r = this.line(i), L = LONG.find(l => l[0] === this.o.long); this.r.say({ k: 'play', p: { kind: this.o.kind, run: r.whole ? 99 : i, len: Math.round(clamp(this.long(r), 40, 6000)), secs: this.o.kind === 'race' ? 0 : L[2], runs: this.o.kind === 'race' ? 0 : L[3], wait: 10 } }); }
  on(what, v) { if (what === 'play') { if (v?.n !== this.n) this.begin(v); this.draw(); } else if (what === 'arrived' && this.p) { /* whoever came in while it was on: only now is its line there */ this.begin(this.p); this.draw(); } else if (what === 'state' && !this.r.on) { this.n = 0; this.hold(null); this.draw(); } }
  // ---- the same moment for everybody
  begin(p) {
    this.n = p?.n; this.gates.clear(); this.g0 = 0; this.t0 = null; this.mine = null; this.shown = 0; this.hold(null); if (!p || p.over || this.now > p.start + 2) return; const A = this.app, g = A.game; if (!this.r.same || !g.ready || A.loading) return; if (g.mode === 'replay') A.endReplay(); if (g.mode === 'map') A.map.close?.(); if (g.mode !== 'ride' && g.mode !== 'pause') return; this.place(p, true);
  }
  place(p, wait) { // side by side at the start of the line
    const A = this.app, g = A.game, r = this.line(p.run), T = g.T; if (!r.whole) A.setRun(p.run); g.activate(null); g.land.seat(r.start); /* whoever comes from far down the mountain */ const [ax, az] = r.along(0), [bx, bz] = r.along(.03), s = r.start, h = s.h ?? Math.atan2(bx - ax, az - bz), L = [...this.r.R.keys()].sort((a, b) => a - b), i = L.indexOf(this.r.me) - (L.length - 1) / 2, q = g.clearSpot(s.x + Math.cos(h) * i * 1.7, s.z + Math.sin(h) * i * 1.7, .8, true); this.r.watch(0); A.ride({ x: q.x, z: q.z, h: s.h, v: 0 }); g.fromTop = true; if (wait) this.hold({ x: q.x, z: q.z });
  }
  hold(at) { this.r.hold = at ? 1 : 0; this.at = at; if (at) { const p = this.app.game.rider.p; at.p = p.clone(); } }
  get waiting() { return this.r.hold; }
  // a run that the game has judged
  ran(score, run) { const p = this.p; if (!p || p.over || p.kind !== 'jam' || this.now < p.start || !this.r.same) return; const r = this.line(p.run); if (!r.whole && run !== r) return; this.r.say({ k: 'mark', n: p.n, v: clamp(score, 0, 100) }); }
  flash(t, s = 2.6) { this.gap.textContent = t; this.gap.hidden = false; this.gapT = s; }
  gate(id, i, v) { // somebody passed a mark on the way
    let G = this.gates.get(i); if (!G) this.gates.set(i, G = new Map()); G.set(id, v); const mine = G.get(this.r.me); if (id !== this.r.me) { if (mine !== undefined && [...G].filter(([k]) => k !== this.r.me).length === 1 && v > mine) this.flash(`+${(v - mine).toFixed(2)} ${this.r.R.get(id)?.name || ''}`); return; } const first = [...G].filter(([k]) => k !== this.r.me).sort((a, b) => a[1] - b[1])[0]; if (first) this.flash(v > first[1] ? `${(v - first[1]).toFixed(2)} behind ${this.r.R.get(first[0])?.name || ''}` : `${(first[1] - v).toFixed(2)} ahead of ${this.r.R.get(first[0])?.name || ''}`);
  }
  frame(dt) {
    if (this.gapT > 0 && (this.gapT -= dt) <= 0) this.gap.hidden = true; const p = this.p, A = this.app, g = A.game; if (!p) { if (!this.big.hidden) this.big.hidden = true; return; } const t = this.now, left = p.start - t;
    if (this.at) { const R = g.rider; if (g.on !== 'board' || R.mode !== 'ground' || g.mode !== 'ride' && g.mode !== 'pause') this.hold(null); else { R.p.copy(this.at.p); R.v.set(0, 0, 0); g.fromTop = true; if (left <= 0) this.hold(null); } }
    const s = left > 0 && left < 10 ? String(Math.ceil(left)) : left > -1 && left <= 0 && this.n === p.n ? 'Go' : ''; if (s !== this.sb) { this.sb = s; this.big.textContent = s; this.big.hidden = !s; if (s && +s <= 3 || s === 'Go') if (A.audio.on) A.audio.ring(s === 'Go' ? 1320 : 660, .3, .08); }
    if (this.r.same && p.kind === 'race' && !p.over && left <= 0 && g.mode === 'ride' && g.on === 'board' && this.mine === null) { const r = this.line(p.run), P = g.rider.p, v = -left, k = Math.floor(r.k(P.x, P.z) * GATES); if (k > this.g0 && k < GATES && k <= this.g0 + 2) { this.g0 = k; this.r.say({ k: 'gate', n: p.n, g: k, v: +v.toFixed(3) }); this.gate(this.r.me, k, v); } if (r.done(P.x, P.z) && this.g0 >= GATES - 3) { this.mine = v; this.r.say({ k: 'mark', n: p.n, v: +v.toFixed(3) }); this.flash(`Finish  ${secs(v)}`, 6); } }
    if (this.r.same && p.kind === 'jam' && !p.over && !A.finished && g.mode === 'ride' && g.on === 'board' && !g.run) { const r = this.line(p.run); if (r.done(g.rider.p.x, g.rider.p.z)) { A.finished = true; const s = A.tally(r).s; this.ran(s, r); this.flash(`This run: ${s}`, 5); } }
    if ((this.dt = (this.dt || 0) - dt) < 0) { this.dt = .2; this.clock(); if (p.over && (this.shown += .2) > 20) this.box.hidden = true; }
  }
  clock() { if (this.ck && this.p) { const p = this.p, t = this.now; this.ck.textContent = p.over ? 'Final' : t < p.start ? 'Get ready' : p.kind === 'race' ? secs(t - p.start).replace(/\d$/, '') : p.secs ? mmss(p.end - t) : `${p.runs} runs`; } }
  order(p) { const race = p.kind === 'race'; return (p.table || []).slice().sort((a, b) => (a.best === null) - (b.best === null) || (race ? a.best - b.best : b.best - a.best) || a.id - b.id); }
  val(p, e) { return e.best === null ? '' : p.kind === 'race' ? secs(e.best) : String(e.best); }
  draw() { const p = this.p; this.box.hidden = !p; if (!p) return; if (!p.over) this.shown = 0; this.box.replaceChildren(h('h3', {}, p.kind === 'race' ? 'Race' : 'Jam', this.ck = h('span')), ...this.order(p).slice(0, 8).map((e, i) => h('.e' + (e.id === this.r.me ? '.me' : ''), {}, h('i', {}, String(i + 1)), h('b', {}, e.name), h('span', {}, this.val(p, e), p.runs && !e.done ? ` ${e.n}/${p.runs}` : ''))), h('p', {}, this.title(p))); this.clock(); }
  // the part of the room's page about it
  section() {
    const r = this.r, p = this.p, A = this.app, runs = A.game.runs, L = []; if (p) L.push(h('.rh', {}, `${p.kind === 'race' ? 'Race' : 'Jam'}${p.over ? ', final' : ''}${this.r.same ? ': ' + this.title(p) : ''}`), h('.tb2', {}, this.order(p).map((e, i) => h('.e', {}, h('span', {}, String(i + 1)), h('b', {}, e.name), h('span', {}, p.kind === 'jam' && e.n ? `${e.n} ${e.n === 1 ? 'run' : 'runs'}` : ''), h('b', {}, this.val(p, e) || 'No result')))));
    if (!r.hosting) { L.push(...p ? [] : [h('.rh', {}, 'Jam or race'), h('p', {}, 'The host starts one for everybody.')]); return L; } if (p && !p.over) { L.push(h('.row', { style: { marginTop: '.7rem' } }, h('button.btn', { onclick: () => r.say({ k: 'stop' }) }, 'End it now'))); return L; }
    const o = this.o, set = (k, l, ctl) => h('.set', {}, h('b', {}, l), h('small'), ctl), lines = runs.length ? runs.map((q, i) => [i, q.name]) : [[0, 'The whole mountain']]; if (o.run >= lines.length) o.run = 0; if (!o.seen) { o.seen = 1; o.run = Math.min(lines.length - 1, A.game.runI || 0); } const len = set('long', 'Length', pick(() => o.long, v => { o.long = v; }, LONG.map(l => [l[0], l[1]]))), show = () => { len.hidden = o.kind === 'race'; }; show();
    L.push(h('.rh', {}, 'Ride against each other'), set('kind', 'What', pick(() => o.kind, v => { o.kind = v; show(); }, [['jam', 'Jam: the best run counts'], ['race', 'Race: first at the bottom']])), set('run', 'Line', pick(() => o.run, v => { o.run = v; }, lines)), len, h('.row', { style: { marginTop: '.7rem' } }, h('button.btn.go', { onclick: () => { this.start(); if (A.game.mode === 'menu') A.ride(); A.ui.clear(); if (A.game.mode === 'pause') A.resume(); } }, 'Start'))); return L;
  }
}
