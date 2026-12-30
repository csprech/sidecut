// The mountain pages: the globe with every place on it, the same places as a table, and the page of one place. The maps themselves are drawn by the plotter (plotter.js), which gets one message per picture.
import { LOCATIONS, LEVELS, locSpec } from './world.js'; import { runsOf } from './venues.js'; import { FACTS } from './profiles.js'; import { h, svg, fit } from './ui.js'; import { RAD, unit, frame, project, dot } from './globe.js';
import { KINDS3, kindOf, climateOf, whereIs, sunAt, sunLine, clockAt, coords, compass, dark, far } from './geo.js'; import { plotter } from './plotter.js'; import { contourLevel } from './mapFit.js';

export const LETTERS = 'ABCDEFGHJKLM'; const metres = v => v.toLocaleString('en') + ' m', deg = v => v + '°', INK = [.039, .039, .039], PAPER = [.957, .957, .957], NS = 'http://www.w3.org/2000/svg';
// the hill from the side, as high as it is long: what looks steep is steep. f: a run from profiles.js
const ruler = new ResizeObserver(L => { for (const { target: e, contentRect: r } of L) e.style.setProperty('--px', Math.min(r.width / e.flat, r.height / e.high) || 0); });
export const section = f => {
  const e = h('.sec'); if (!f) return e; const n = f.p.length - 1, lo = Math.min(...f.p); e.flat = Math.sqrt(Math.max(1, f.len ** 2 - f.drop ** 2)); e.high = Math.max(...f.p) - lo || 1; const bar = [500, 200, 100, 50, 20].find(q => q < e.flat * .42) || 10;
  e.append(svg(`<svg viewBox="0 0 ${e.flat.toFixed(0)} ${e.high}" preserveAspectRatio="xMinYMax meet" aria-hidden="true"><polygon points="0,${e.high} ${f.p.map((v, i) => `${(i / n * e.flat).toFixed(0)},${e.high - v + lo}`).join(' ')} ${e.flat.toFixed(0)},${e.high}" fill="currentColor"/></svg>`), h('span.num', { style: { '--m': bar } }, bar + ' m')); ruler.observe(e); return e;
};
export const pic = id => `url("./assets/img/${id}.webp")`;
// everything the pages say about a place, worked out once
export function about(id) {
  const L = LOCATIONS[id], F = FACTS[id] || {}, W = whereIs(id, L), [name, sub] = L.name.split(/, (.*)/), kind = kindOf(L), R = runsOf(L), runs = (R.length ? R.map((r, i) => ({ i, name: r.name, sub: r.sub })) : [{ i: 0, name: 'Top to bottom', sub: 'One long run down the fall line' }]).map(r => ({ ...r, no: String(r.i + 1), f: F.runs?.[r.name] || null })), f = runs.map(r => r.f).filter(Boolean);
  return { id, L, name, sub: sub || '', kind, k: KINDS3.findIndex(q => q[0] === kind), ...W, at: unit(W.lat, W.lon), climate: climateOf(id, L), runs, drops: (L.drops || []).map((d, i) => ({ d, name: d.name, sub: d.note, no: LETTERS[i], f: F.drops?.[d.id] || null })), top: L.elev[0], drop: L.elev[0] - L.elev[1], mean: f.length ? Math.max(...f.map(q => q.mean)) : null, max: f.length ? Math.max(...f.map(q => q.max)) : null, west: W.lon / RAD < -25 && W.lon / RAD > -170 };
}
const glyph = k => h('i.kd.k' + k, { 'aria-hidden': 'true' }), fact = (a, ...b) => h('div', {}, h('span', {}, a), h('b', {}, ...b)), parts = r => { const R = r.split(', '); return [r, R.slice(1).join(', '), R.at(-1), /Antarctic/.test(r) && 'Antarctica'].filter(Boolean); };
// of several wordings the first one that is not cut off, each tried once more with tighter letters. L: [element, wordings, 0]
const squeeze = L => { const set = q => { q[0].textContent = q[1][q[2] >> 1]; q[0].style.letterSpacing = q[2] & 1 ? '-.03em' : ''; }; for (const q of L) { q[2] = 0; set(q); } for (let k = 0; k < 8; k++) { const over = L.filter(([e, w, i]) => i < w.length * 2 - 1 && e.scrollWidth > e.clientWidth); if (!over.length) return; for (const q of over) { q[2]++; set(q); } } };

// what the patterns of the map mean. The dots are those of steps() in chart.js
const SCREEN = [[30, .8], [35, 1.3], [40, 1.8], [45, 2.3], [50, 9]], swatch = (id, inner) => svg(`<svg viewBox="0 0 24 14" width="24" height="14" preserveAspectRatio="xMinYMid slice" aria-hidden="true"><rect width="24" height="14"/>${inner(id)}</svg>`), fill = (id, w, h, turn, s) => `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse" patternTransform="rotate(${turn})">${s}</pattern><rect class="p" width="24" height="14" fill="url(#${id})"/>`;
const LEGEND = { line: ['Line', () => '<path d="M0 7H24"/>'], drop: ['Landing', () => '<path d="M0 7H24" stroke-dasharray="4 4"/>'], wood: ['Trees', id => fill(id, 4, 4, 45, '<circle cx="2" cy="2" r="1"/>')], rock: ['Rock', id => fill(id, 4.2, 4.2, 45, '<path d="M1 0V4.2" style="stroke-width:1.1"/>')], water: ['Water', id => fill(id, 5, 5, 0, '<path d="M0 2.5H5" style="stroke-width:.8"/>')] };
export const legend = (steep, L) => steep ? SCREEN.map(([d, r]) => h('span.num', {}, swatch('scr' + d, r > 5 ? () => '<rect class="p" x=".5" y=".5" width="23" height="13" fill="var(--paper)" stroke="var(--ink)"/>' : id => fill(id, 5, 5, 45, `<circle cx="2.5" cy="2.5" r="${r}"/>`)), d + '°')) : L.map(k => h('span', {}, swatch('leg' + k, LEGEND[k][1]), LEGEND[k][0]));

// marks and small print in pictures grow with the type: 1 up to a window of about 1650 px
const zoomed = () => Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / 14);

export class Atlas {
  constructor(ui) {
    this.ui = ui; this.all = Object.keys(LOCATIONS).map(about); this.by = Object.fromEntries(this.all.map(q => [q.id, q])); this.kind = this.level = null; this.view = 'globe'; this.sort = 'name'; this.sel = null; this.zoom = 1; this.lat = 45 * RAD; this.lon = -110 * RAD; this.to = null; this.steep = false;
    addEventListener('keydown', e => { const n = { KeyX: 'x', KeyQ: 'lb', KeyE: 'rb' }[e.code]; if (n && !e.repeat && this.live) this.app.input.hit[n] = true; }); // buttons that have no key in the other menus
    this.sized = new ResizeObserver(() => { this.lay = null; });
  }
  get app() { return this.ui.app; }
  soon() { this.t0 ||= setTimeout(() => { this.t0 = 0; if (this.ui.active && !this.app.loading) plotter.start(); }, 1400); } // the menu is there and has nothing to do: the globe gets ready for the first time it is wanted
  get live() { const s = this.ui.stack.at(-1); return !this.ui.modal && !!s && (s.name === 'locations' || s.name === 'place'); }
  get own() { const s = this.app.game.spec; return s && !s.custom && s.base.type === 'real' ? s.base.loc : null; } // where the rider is
  best(q) { let b = null; for (const r of q.runs) { const v = this.app.best(q.id, r); if (v && (!b || v > b[0])) b = [v, r.name]; } return b; }
  get list() { return this.all.filter(q => (!this.kind || q.kind === this.kind) && (this.level === null || q.L.level === this.level)); }
  get order() { return this.list.sort((a, b) => b.west - a.west || b.lat - a.lat); } // as the names stand beside the globe
  begin(tick, picture) { plotter.start().want(picture); for (const k of ['x', 'y', 'lb', 'rb']) this.app.input.take(k); this.lay = null; this.shown = null; this.dirty = true; this.sized.disconnect(); this.ui.fpsTick = tick; }
  // the pointer takes the focus along, but only when it really moved: rows sliding under a resting pointer do not count
  hover() { return e => { const was = this.px; this.px = [e.screenX, e.screenY]; if (!was || was[0] === e.screenX && was[1] === e.screenY || this.ui.f === e.currentTarget) return; this.mouse = true; this.ui.focus(e.currentTarget, true); this.mouse = false; }; }

  // ---- the world
  world() {
    const ui = this.ui, A = this.app; this.begin(dt => this.tick(dt), 'globe'); this.own0 = this.own; if (!this.sel || !this.by[this.sel]) this.sel = this.own0 || 'mammoth'; { const q = this.by[this.sel], at = { lat: this.see(q.lat), lon: q.lon }; if (!this.to) { this.lat = at.lat; this.lon = at.lon; } this.to = at; }
    const seg = (name, list, get, set) => { const el = h('.tabs.seg', { role: 'group', 'aria-label': name }, list.map(([v, t, k]) => h('button', { 'data-v': String(v), 'aria-pressed': String(get() === v), className: get() === v ? 'on' : '', onclick: () => { set(v); show(); this.fill(); A.audio.tick(); } }, k !== undefined && glyph(k), t))), show = () => { for (const b of el.children) { const on = b.dataset.v === String(get()); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } }; el.show = show; return el; };
    this.segs = [seg('Kind', [[null, 'All'], ...KINDS3.map(([k, t], i) => [k, t, i])], () => this.kind, v => { this.kind = v; }), seg('Level', [[null, 'Any level'], ...LEVELS.map((t, i) => [i, t])], () => this.level, v => { this.level = v; })];
    this.pv = h('.pv'); this.west = h('nav.wl.w', { 'aria-label': 'West' }); this.east = h('nav.wl.e', { 'aria-label': 'East' }); this.tab = h('.wx'); this.ball = h('.ball'); this.count = h('span.num');
    const el = h('.page.world', { 'data-v': this.view }, h('.wg', {}, h('.wt', {}, h('.fitbox', {}, fit(h('h1'), 'Mountains'))), h('.wf', {}, this.segs), h('.wb', {}, h('.tabs.seg', {}, [['globe', 'Globe'], ['index', 'Index']].map(([v, t]) => h('button', { className: this.view === v ? 'on' : '', 'aria-pressed': String(this.view === v), 'data-view': v, onclick: () => { this.view = v; ui.refresh(); ui.focus(ui.active.querySelector(`[data-view=${v}]`), true); } }, t)), h('button', { onclick: () => ui.back() }, 'Back')), h('p.wn', {}, this.count)),
      this.west, this.ball, this.east, this.tab, this.pv, h('.wh', {}, ui.hint([['a', 'Opens it'], ['x', 'Drops in'], ['lb} {rb', 'Kind'], ...this.view === 'globe' ? [['rs', 'Turns the globe']] : [], ['back', 'Back']], true))));
    el.prepend(plotter.canvas); this.el = el; this.fill(); if (this.view === 'globe') this.grab(el); this.sun = sunAt(); this.sunT = performance.now(); this.sized.observe(el); return el;
  }
  see(lat) { return Math.max(-1.05, Math.min(1.05, lat * .82)); } // the globe tips less than the place asks for, so that north stays up there
  keys(q) { return { 'data-id': q.id, 'data-first': q.id === this.sel ? '' : null, 'aria-label': `${q.name} ${q.sub}, ${q.L.region}`, onclick: () => this.open(q.id), onfocus: () => this.pick(q.id), onpointermove: this.hover() }; }
  // the rows that pass the filters
  fill() {
    const L = this.list, S = Math.max(...[1, 0].map(w => this.all.filter(q => q.west == w).length), 12), globe = this.view === 'globe'; if (L.length && !L.some(q => q.id === this.sel)) { const c = this.by[this.sel], q = L.reduce((a, b) => far(b, c) < far(a, c) ? b : a); this.sel = q.id; this.to = { lat: this.see(q.lat), lon: q.lon }; }
    if (globe) for (const [box, w, t] of [[this.west, true, 'West'], [this.east, false, 'East']]) { box.style.setProperty('--rows', S); box.replaceChildren(h('.wr0', {}, h('b', {}, t), h('span.num', {}, 'Drop')), ...this.order.filter(q => q.west === w).map(q => { const s = h('span.rg'), e = h('button.wr', this.keys(q), glyph(q.k), h('b', {}, q.name), s, h('span.num', {}, metres(q.drop))); e.words = [s, [...q.sub ? [q.sub] : [], ...parts(q.L.region)], 0]; return e; })); }
    else this.table(L); if (!L.length) (globe ? this.west : this.tab).append(h('p.none', {}, 'No place is like that. Take a filter away.')); this.count.textContent = L.length === this.all.length ? `${L.length} places` : `${L.length} of ${this.all.length} places`; this.show(this.sel); this.lay = null; this.dirty = true;
  }
  // the index: every place as a line of figures, sorted by whichever column was chosen
  table(L) {
    const C = [['name', 'Place', q => q.name + q.sub], ['region', 'Region', q => q.L.region], ['k', 'Kind', q => q.k], ['level', 'Level', q => q.L.level], ['top', 'Top', q => -q.top], ['drop', 'Drop', q => -q.drop], ['mean', 'Mean', q => -q.mean], ['max', 'Max', q => -q.max], ['climate', 'Snow', q => q.climate[0]], ['time', 'Time', q => q.lon]], key = C.find(c => c[0] === this.sort) || C[0];
    const R = [...L].sort((a, b) => { const x = key[2](a), y = key[2](b); return (typeof x === 'string' ? x.localeCompare(y) : x - y) || a.name.localeCompare(b.name); }), num = t => h('span.num', {}, t);
    this.tab.replaceChildren(h('.xr.xr0', {}, C.map(([k, t]) => h('button' + (k === key[0] ? '.on' : ''), { 'aria-pressed': String(k === key[0]), 'data-s': k, onclick: () => { this.sort = k; this.fill(); this.ui.focus(this.tab.querySelector(`[data-s=${k}]`), true); } }, t))),
      ...R.map(q => { const r = h('span'), e = h('button.xr', this.keys(q), h('b', {}, glyph(q.k), q.name, q.sub && h('span.dim', {}, ' ' + q.sub)), r, h('span', {}, KINDS3[q.k][1]), h('span', {}, LEVELS[q.L.level]), num(metres(q.top)), num(metres(q.drop)), num(q.mean === null ? '' : deg(q.mean)), num(q.max === null ? '' : deg(q.max)), h('span', {}, q.climate[0]), num(clockAt(q.id, q.L))); e.words = [r, parts(q.L.region), 0]; return e; }));
  }
  pick(id) { if (id === this.sel && this.shown === id) return; this.sel = id; const q = this.by[id]; this.to = this.mouse && this.near(q) ? { lat: this.lat, lon: this.lon } : { lat: this.see(q.lat), lon: q.lon }; this.show(id); this.dirty = true; } // under the pointer the globe stays still while the place can be seen
  near(q) { return dot(frame(this.lat, this.lon)[2], q.at) > .5; }
  open(id) { this.app.audio.start(); this.sel = id; this.ui.open('place', id); }
  go(id, run = 0, drop = null) { this.app.audio.start(); this.app.go(locSpec(id), run, drop); }
  last(id) { return id === this.app.opt.last ? Math.min(this.app.opt.run || 0, this.by[id].runs.length - 1) : 0; }
  // the panel beside the globe
  show(id) {
    for (const b of this.el.querySelectorAll('.wl .sel, .wx .sel')) b.classList.remove('sel'); for (const b of this.el.querySelectorAll('.wl > button, .wx > button')) if (b.dataset.id === id) b.classList.add('sel'); if (this.shown === id) return; this.shown = id;
    const q = this.by[id]; this.pv.replaceChildren(h('.pic', { style: { backgroundImage: pic(id) } }), h('.fitbox', {}, fit(h('h2'), q.name)), h('p.rg', {}, q.sub ? `${q.sub}, ${q.L.region}` : q.L.region), h('p.bl', {}, q.L.blurb), this.facts(q), section(q.runs[this.last(id)].f), h('.row', {}, h('button.btn', { onclick: () => this.open(id) }, 'Open'), h('button.btn.go', { onclick: () => this.go(id, this.last(id)) }, 'Drop in')));
  }
  facts(q, page) {
    const b = this.best(q), t = clockAt(q.id, q.L); return h('.fx', {}, fact(KINDS3[q.k][1], page && h('i.pist.p' + q.L.level), LEVELS[q.L.level]), fact('Elevation', `${metres(q.top)} to ${metres(q.L.elev[1])}`), fact('Vertical drop', metres(q.drop)), !page && q.mean !== null && fact('Steepness', `${deg(q.mean)} mean, ${deg(q.max)} max`), page && fact('Faces', compass(q.bearing / RAD)), fact('Snow climate', q.climate[0]),
      fact('Local time', page ? t : `${t}, ${dark(q) ? 'dark' : 'daylight'}`), page && fact('Sun', sunLine(q.id, q.L)), page && fact('Position', coords(q.lat, q.lon)), !page && b && fact('Your best', `${b[0]}${q.runs.length > 1 ? ', ' + b[1] : ''}`));
  }

  // ---- the globe: turning it, and what is drawn on it
  grab(el) {
    let drag = null, moved = 0; const at = e => { let b = null, m = 20; for (const [q, x, y] of this.marks || []) { const d = Math.hypot(e.clientX - x, e.clientY - y); if (d < m) { m = d; b = q; } } return b; }, B = this.ball;
    B.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; moved = 0; B.setPointerCapture(e.pointerId); });
    B.addEventListener('pointermove', e => { if (drag) { const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; moved += Math.abs(dx) + Math.abs(dy); drag = [e.clientX, e.clientY]; if (moved > 4) this.turn(-dx / this.R, dy / this.R); return; } const q = at(e); B.classList.toggle('hit', !!q); if (q && q.id !== this.sel) { this.mouse = true; this.ui.focus(el.querySelector(`[data-id=${q.id}]`), true); this.mouse = false; } });
    B.addEventListener('pointerup', e => { const q = moved < 5 && at(e); drag = null; if (q) this.open(q.id); }); B.addEventListener('pointercancel', () => { drag = null; });
    B.addEventListener('wheel', e => { this.zoom = Math.max(1, Math.min(9, this.zoom * Math.exp(-e.deltaY * .0012))); this.dirty = true; }, { passive: true });
  }
  turn(x, y) { this.lon += x / Math.max(.3, Math.cos(this.lat)); this.lat = Math.max(-1.35, Math.min(1.35, this.lat + y)); this.to = { lat: this.lat, lon: this.lon }; this.dirty = true; }
  tick(dt) {
    const A = this.app, inp = A.input, now = performance.now(); if (!this.el?.isConnected || this.el.hidden || this.ui.modal) return; if (inp.take('x')) { this.go(this.sel, this.last(this.sel)); return; } inp.take('y');
    { const d = (inp.take('rb') ? 1 : 0) - (inp.take('lb') ? 1 : 0); if (d) { const K = [null, ...KINDS3.map(q => q[0])]; this.kind = K[(K.indexOf(this.kind) + d + K.length) % K.length]; this.segs[0].show(); this.fill(); this.ui.focus(this.el.querySelector(`[data-id=${this.sel}]`), true); A.audio.tick(); } }
    if (!this.lay) this.measure(); if (this.view === 'index' || !this.lay) return; const I = inp.I; if (inp.kind !== 'key') { if (Math.hypot(I.rx, I.ry) > .12) this.turn(I.rx * dt * 1.9 / this.zoom, I.ry * dt * 1.5 / this.zoom); const z = I.rt - I.lt; if (Math.abs(z) > .08) { this.zoom = Math.max(1, Math.min(9, this.zoom * Math.exp(z * dt * 1.8))); this.dirty = true; } }
    if (now - this.sunT > 3e4) { this.sunT = now; this.sun = sunAt(); this.dirty = true; }
    let dl = (this.to.lon - this.lon) % (2 * Math.PI); if (dl > Math.PI) dl -= 2 * Math.PI; if (dl < -Math.PI) dl += 2 * Math.PI; const db = this.to.lat - this.lat; if (Math.abs(dl) + Math.abs(db) > 2e-4) { const k = 1 - Math.exp(-dt * 11); this.lon += dl * k; this.lat += db * k; this.dirty = true; } if (this.dirty) this.draw();
  }
  measure() {
    for (const w of [this.west, this.east]) { w.classList.remove('snug', 'one'); const e = w.querySelector('.wr'); if (!e) continue; const n = +w.style.getPropertyValue('--rows'), f = parseFloat(getComputedStyle(e).fontSize), r = (w.clientHeight - w.firstChild.offsetHeight) / n; if (r < f * 2.24 + 1) w.classList.add(r < f * 1.8 ? 'one' : 'snug'); } // the more places there are, the closer they stand: smaller letters first, then one line each
    squeeze([...this.el.querySelectorAll('.wr, button.xr')].map(e => e.words)); const b = this.ball.getBoundingClientRect(), L = this.lay = { row: {} }; if (this.view === 'index') return; if (!b.width) { this.lay = null; return; }
    L.cx = b.left + b.width / 2; L.cy = b.top + b.height / 2; L.r = Math.min(b.width, b.height) / 2 - 1; for (const e of this.el.querySelectorAll('.wr')) { const r = e.getBoundingClientRect(), w = this.by[e.dataset.id].west; L.row[e.dataset.id] = [w ? r.right : r.left, r.bottom - .5]; } L.k = zoomed(); L.pad = parseFloat(getComputedStyle(document.documentElement).fontSize) * .45; this.dirty = true;
  }
  draw() {
    const L = this.lay, D = Math.min(devicePixelRatio || 1, 2), v = { cx: L.cx, cy: L.cy, r: this.R = L.r * this.zoom }, F = frame(this.lat, this.lon), S = [], M = [], M2 = [], seen = this.marks = []; this.dirty = false;
    for (const id in L.row) {
      const q = this.by[id], [x, y, z] = project(F, v, q.at), on = id === this.sel, mine = id === this.own0, a = Math.max(0, Math.min(1, (z - .04) * 5)); if (a <= 0 || Math.hypot(x - L.cx, y - L.cy) > L.r) continue; seen.push([q, x, y]); const e = on && !q.west ? [L.row[id][0] - L.pad, L.row[id][1]] : L.row[id], away = on ? 1 : Math.max(0, Math.min(1, 1.25 - Math.max(0, (q.west ? x - L.cx : L.cx - x) / L.r) * 3)), s = (on ? 6.2 : 4.1) * L.k, d = Math.hypot(e[0] - x, e[1] - y), k = Math.max(0, 1 - (s + (on ? 8 : 2) * L.k) / d);
      S.push(e[0] * D, e[1] * D, (e[0] + (x - e[0]) * k) * D, (e[1] + (y - e[1]) * k) * D, (on ? 1.6 : .8) * L.k * D, (on ? 1 : .36 * away * Math.min(1, z * 1.8)) * a, 0, 0); (on ? M2 : M).push(x * D, y * D, s * D, q.k, mine ? 2 : on ? 1 : 0, on ? 2 : a);
    }
    plotter.post({ t: 'globe', w: Math.round(innerWidth * D), h: Math.round(innerHeight * D), v: { cx: v.cx * D, cy: v.cy * D, r: v.r * D, clip: L.r * D, lat: this.lat, lon: this.lon, sun: this.sun, dpr: D, ink: INK, back: PAPER, strokes: S, marks: [...M, ...M2] } });
  }

  // ---- the page of one place: picture, its lines or events, landings, a map of the field, facts
  place(id) {
    const q = this.by[id], ui = this.ui, A = this.app, O = this.order, n = O.findIndex(o => o.id === id); this.begin(dt => this.stand(dt), 'chart' + id); this.sel = id; this.cur = null; const first = this.last(id), cells = f => f ? [metres(f.len), metres(f.drop), deg(f.mean), deg(f.max)] : ['', '', '', ''];
    const row = (o, go, best) => { const e = o.el = h('button.lr', { 'data-first': o === q.runs[first] ? '' : null, onclick: go, onfocus: () => this.line(o), onpointermove: this.hover() }, h('span.no', {}, o.no), h('b', {}, o.name), h('span.nt', {}, o.sub), cells(o.f).map(t => h('span.num', {}, t)), h('span.num', {}, best ? String(best) : '')); e.words = [e.children[2], [o.sub || '', ''], 0]; return e; }, head = (t, ...c) => h('.lr.lr0', {}, h('b', {}, t), c.map(t => h('span.num', {}, t)));
    const el = this.el = h('.page.place', {}, h('.wg', {}, h('.wt', {}, h('.fitbox', {}, fit(h('h1'), q.name))), h('.pm', {}, h('.tabs.seg', { role: 'group', 'aria-label': 'Map' }, [[false, 'Contours'], [true, 'Steepness']].map(([v, t]) => h('button', { 'data-steep': String(v), className: this.steep === v ? 'on' : '', 'aria-pressed': String(this.steep === v), onclick: () => this.shade(v) }, t))), this.key = h('.key5')),
      h('.wb', {}, h('.tabs.seg', {}, [['Previous', -1], ['Next', 1]].map(([t, d]) => h('button', { onclick: () => this.step(d, t), 'data-step': d, disabled: O.length < 2 }, t)), h('button', { onclick: () => ui.back() }, 'Back')), h('p.wn.num', {}, n < 0 ? '' : `${n + 1} of ${O.length}`)),
      h('.pl', {}, h('.pic', { style: { backgroundImage: pic(id) } }), h('.lt', {}, head(q.k === 1 ? 'Events' : 'Lines', 'Length', 'Drop', 'Mean', 'Max', 'Best'), q.runs.map(r => row(r, () => this.go(id, r.i), A.best(id, r))), q.drops.length > 0 && [head(q.drops.some(d => d.d.foot) ? 'Starts' : 'Helicopter landings', 'Length', 'Drop', 'Mean', 'Max', ''), q.drops.map(d => row(d, () => this.go(id, 0, d.d)))])),
      this.ch = h('.ch', { role: 'img', 'aria-label': `Map of ${q.name}` }), h('.pi', {}, h('p.rg', {}, q.sub ? `${q.sub}, ${q.L.region}` : q.L.region), h('p.bl', {}, q.L.blurb), this.facts(q, true), this.ln = h('.ln'), h('button.btn.go', { onclick: () => this.start() }, 'Drop in')), h('.wh', {}, ui.hint([['a', 'Drops in'], ['lb} {rb', 'Other places'], ['y', 'Steepness'], ['back', 'Back']], true))));
    el.prepend(plotter.canvas); this.sized.observe(el); this.line(q.runs[first]); return el;
  }
  start() { const o = this.cur, id = this.sel; if (o.d) this.go(id, 0, o.d); else this.go(id, o.i); }
  // the line in focus: its text beside the map, and strong on the map
  line(o) { if (this.cur === o) return; this.cur = o; for (const e of this.el.querySelectorAll('.lr.sel')) e.classList.remove('sel'); o.el.classList.add('sel'); this.ln.replaceChildren(h('h3', {}, o.name), h('p', {}, o.sub || ''), section(o.f)); this.strong(); }
  strong() { for (const g of this.ch.querySelectorAll('g[data-no]')) g.classList.toggle('on', g.dataset.no === this.cur?.no); for (const g of this.ch.querySelectorAll('g.on')) g.parentNode.append(g); }
  step(d, name) { const O = this.order, i = O.findIndex(q => q.id === this.sel), q = O[(i + d + O.length) % O.length]; if (!q || q.id === this.sel) return; const s = this.ui.stack.at(-1); s.arg = q.id; this.ui.f = null; this.ui.refresh(); this.ui.focus(name ? this.el.querySelector(`[data-step="${d}"]`) : this.el.querySelector('[data-first]'), true); this.app.audio.tick(); }
  shade(v) { this.steep = v; for (const b of this.el.querySelectorAll('[data-steep]')) { const on = b.dataset.steep === String(v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } this.explain(); this.dirty = true; this.app.audio.tick(); }
  explain() { const q = this.by[this.sel]; this.key.replaceChildren(...legend(this.steep, ['line', q.drops.length && 'drop', 'rock', this.edge?.id === q.id && this.edge.water && 'water'].filter(Boolean))); }
  stand() {
    const inp = this.app.input; if (!this.el?.isConnected || this.el.hidden || this.ui.modal) return; if (inp.take('x')) { this.start(); return; } if (inp.take('y')) this.shade(!this.steep); const d = (inp.take('rb') ? 1 : 0) - (inp.take('lb') ? 1 : 0); if (d) { this.step(d); return; }
    if (!this.lay) { this.lay = {}; squeeze([...this.el.querySelectorAll('button.lr')].map(e => e.words)); this.explain(); this.sketch(); this.dirty = true; } if (this.dirty) this.chart();
  }
  // lines, landings, north and scale over the map. The top of the hill is at the top of the map
  sketch() {
    const q = this.by[this.sel], c = this.ch, u = zoomed(), W = c.clientWidth / u, H = c.clientHeight / u, m = Math.max(2048 / (H - 2), 1024 / (W - 2)), X = x => (W / 2 - x / m).toFixed(1), Y = z => (H / 2 - z / m).toFixed(1), way = f => { const o = []; for (let i = 0; i < f.xz.length; i += 2) o.push(X(f.xz[i]) + ',' + Y(f.xz[i + 1])); return o; }; if (!W || !H) return; this.mpp = m / u;
    const put = [[W - 16, 16], [W - 38, 16], [W - 16, 38], [W - 38, 38]], pin = o => { const [x, y] = way(o.f)[0].split(',').map(Number), t = Math.max(11, Math.min(H - 11, y)); for (const [a, b] of [[0, 0], [21, 0], [-21, 0], [42, 0], [-42, 0], [0, 21], [21, 21], [-21, 21]]) if (x + a > 10 && x + a < W - 10 && !put.some(p => Math.abs(p[0] - x - a) < 20 && Math.abs(p[1] - t - b) < 20)) { put.push([x + a, t + b]); return [x + a, t + b]; } return [x, t]; }, at = new Map([...q.runs, ...q.drops].filter(o => o.f?.xz).map(o => [o, pin(o)])); // the squares with the numbers do not cover each other
    const L = [...q.drops, ...q.runs].filter(o => at.has(o)).map(o => { const P = way(o.f), [x, t] = at.get(o), [ex, ey] = P.at(-1).split(',').map(Number); const g = `<g data-no="${o.no}" class="${o.d ? 'dr' : 'ru'}">`; return [`${g}<polyline class="cs" points="${P.join(' ')}"/><polyline class="wy" points="${P.join(' ')}"/>${o.d ? '' : `<circle cx="${ex}" cy="${ey}" r="3.4"/>`}</g>`, `${g}<rect x="${x - 9}" y="${t - 9}" width="18" height="18"/><text x="${x}" y="${t + 4.4}">${o.no}</text></g>`]; });
    const bar = [1000, 500, 200].find(b => b / m < W * .4) || 100, tan = Math.tan((q.mean ?? 25) * RAD); this.iv = [10, 20, 50].find(i => i / (tan * this.mpp) >= 7.5) || 50; const up = -(q.bearing / RAD + 180), fr = 512 / m; c.replaceChildren(svg(`<svg viewBox="0 0 ${W} ${H}" width="${W * u}" height="${H * u}">${fr < W / 2 - 2 ? `<path class="fd" d="M${(W / 2 - fr).toFixed(1)} 0V${H}M${(W / 2 + fr).toFixed(1)} 0V${H}"/>` : ''}<g>${L.map(q => q[0]).join('')}</g><g class="el"></g><rect class="bk" x="${W - 54}" width="54" height="54"/><g>${L.map(q => q[1]).join('')}</g><g class="nt" transform="translate(${W - 27} 27) rotate(${up.toFixed(1)})"><path d="M0 9V-9M-3.6 -3L0 -9L3.6 -3"/><text y="-12" transform="rotate(${-up.toFixed(1)} 0 -16.3)">N</text></g><rect class="bk" x="${W - Math.max(132, bar / m + 24)}" y="${H - 50}" width="${Math.max(132, bar / m + 24)}" height="50"/><g class="sb"><path d="M${W - 12 - bar / m} ${H - 12}H${W - 12}"/><text x="${W - 12}" y="${H - 18}">${bar} m</text><text x="${W - 12}" y="${H - 34}">Lines every ${this.iv} m</text></g></svg>`));
    this.strong(); this.heights();
  }
  // heights at the left edge, where the strong lines leave the map
  heights() {
    const g = this.ch?.querySelector('.el'), e = this.edge, H = this.ch?.clientHeight / zoomed(), I = this.iv * 5; if (!g || e?.id !== this.sel || !H) return; const n = e.L.length - 1, out = []; let last = -99;
    for (let i = 1; i <= n; i++) { const a = e.L[i - 1], b = e.L[i], c = contourLevel(a, b, I); if (c === null) continue; const y = (i - 1 + (c - a) / (b - a)) / n * H; if (y - last < 17 || y < 9 || y > H - 9) continue; last = y; out.push(`<rect x="0" y="${(y - 8).toFixed(1)}" width="${String(c).length * 6.9 + (c > 999 ? 3 : 0) + 12}" height="16"/><text x="7" y="${(y + 4.3).toFixed(1)}">${c.toLocaleString('en')}</text>`); } g.replaceChildren(...svg(`<svg xmlns="${NS}">${out.join('')}</svg>`).children);
  }
  chart() {
    this.dirty = false; const r = this.ch.getBoundingClientRect(), D = Math.min(devicePixelRatio || 1, 2), q = this.by[this.sel]; if (!r.width) return; plotter.on = m => { if (m.t === 'edge') { this.edge = m; this.heights(); if (this.key) this.explain(); } };
    plotter.post({ t: 'chart', id: this.sel, own: !!q.L.own, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, w: Math.round(innerWidth * D), h: Math.round(innerHeight * D), v: { x: r.left * D, y: r.top * D, w: r.width * D, h: r.height * D, mpp: this.mpp / D, iv: [[this.iv, 1, .5], [this.iv * 5, 1.7, .95]], steep: this.steep, dpr: D, ink: INK, back: PAPER } });
  }
}
