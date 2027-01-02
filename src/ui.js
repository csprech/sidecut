import { PARKS, parkSpec } from './parks.js';
// Menus. Plain DOM over the live scene, fully usable with a controller, a keyboard or a mouse.
import { colorLink, gearEditor } from './gearColors.js';
import { boardStudio } from './boardStudio.js';
import { equip } from './boardArt.js';
import { KINDS } from './weather.js'; import { LOCATIONS, TEMPLATES, locSpec } from './world.js'; import { runsOf } from './venues.js'; import { PRESETS } from './render/engine.js'; import { BOARDS } from './render/riderMesh.js'; import { OUTFITS, BODIES, HAIRS, PACKS, TOPS, HEADS, STRAPS, HANDS, PATS, MASKS, HELMS, HATS, GOGS, LENSES, AUDIOS, CAMS, CLIPS, HIPS, CARRIES, KIT, hardware, SIZES, CUTS, sizes, wearing } from './render/clothes.js'; import { GRABS, GRABS2, defaultSetup } from './physics.js';
import { LESSONS } from './lessons.js'; import { Atlas } from './atlas.js'; import { mountains, decode, copy, saveOpt } from './store.js'; import { controlsPage } from './controls.js'; import { VIEWS, quiet } from './camera.js'; import { advise } from './bench.js'; import { tourPage } from './tourpage.js'; import { STOPS } from './tour.js'; import { WHOLE, LEVELS as LEVEL } from './savings.js';

export function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const k in props || {}) {
    const v = props[k]; if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') { for (const s in v) s.startsWith('--') ? e.style.setProperty(s, v[s]) : e.style[s] = v[s]; } else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat(9).filter(k => k != null && k !== false)); return e;
}
export const svg = s => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstChild; };
// "Hold {rt}" becomes text with controller glyphs that follow whichever device is in use
export function rich(input, text, plain) { return text.split(/(\{\w+\})/).filter(Boolean).map(s => { const m = /^\{(\w+)\}$/.exec(s); return m ? h('kbd', { 'data-g': m[1], 'data-plain': plain ? '' : null }, input.glyph(m[1], plain) || m[1]) : s; }); }
export const relabel = input => { for (const k of document.querySelectorAll('[data-g]')) k.textContent = input.glyph(k.dataset.g, 'plain' in k.dataset); };
// a line of capitals set so its ink runs the exact width of its box, at any window size (see .fit in style.css)
const cx = document.createElement('canvas').getContext('2d'), TRACK = -.032, ink = t => { cx.font = '700 200px Heros, "Helvetica Neue", Helvetica, Arial, sans-serif'; const u = t.toUpperCase(), m = cx.measureText(u); return { w: (m.actualBoundingBoxRight + m.actualBoundingBoxLeft) / 200 + TRACK * (u.length - 1), l: m.actualBoundingBoxLeft / 200, r: (m.actualBoundingBoxRight - m.width) / 200 - TRACK }; };
const size = e => { if (e.halves) { const [a, b] = e.halves.map(q => ink(q.textContent)); e.style.setProperty('--w', (a.w + b.w + e.gap).toFixed(4)); e.halves.forEach((q, i) => { const k = i ? b : a; q.style.setProperty('--l', k.l.toFixed(4)); q.style.setProperty('--r', k.r.toFixed(4)); }); return; } const k = ink(e.textContent); e.style.setProperty('--w', k.w.toFixed(4)); e.style.setProperty('--l', k.l.toFixed(4)); };
export const fit = (e, text) => { if (text !== undefined) e.textContent = text; e.classList.add('fit'); size(e); return e; };
const big = (text, tag = 'h1') => h('.fitbox', {}, fit(h(tag), text)), split = (a, mid, b, gap) => { const e = h('.split', {}, h('span.half', {}, a), mid, h('span.half', {}, b)); e.halves = [e.children[0], e.children[2]]; e.gap = gap; size(e); return h('.fitbox', { role: 'heading', 'aria-level': 1, 'aria-label': a + b }, e); };
Promise.all([document.fonts?.load('700 20px Heros'), document.fonts?.load('400 20px Heros')]).then(() => { for (const e of document.querySelectorAll('.fit, .split')) size(e); }, () => { });
export const slider = (get, set, min, max, step, fmt = v => v, done) => {
  const out = h('output'), r = h('input', { type: 'range', min, max, step, value: get(), oninput: () => { set(+r.value); show(); }, onchange: () => done?.() });
  const show = () => { out.textContent = fmt(+r.value); r.style.setProperty('--v', (r.value - min) / (max - min) * 100 + '%'); }; show();
  const el = h('.sl', {}, r, out); el.sync = () => { r.value = get(); show(); }; return el;
};
export const pick = (get, set, opts) => {
  const val = h('span'), el = h('.pick', { tabIndex: 0, role: 'group' }, val, h('button', { tabIndex: -1, 'aria-label': 'Previous', onclick: () => el.go(-1) }, '←'), h('button', { tabIndex: -1, 'aria-label': 'Next', onclick: () => el.go(1) }, '→')), idx = () => opts.findIndex(o => o[0] === get());
  const show = () => { const o = opts[idx()]; val.replaceChildren(...(o ? [o[1]].flat().map(n => n.cloneNode ? n.cloneNode(true) : n) : ['Custom'])); };
  el.go = d => { const i = idx(); set(opts[i < 0 ? 0 : (i + d + opts.length) % opts.length][0]); show(); }; el.sync = show; show(); return el;
};
const ONOFF = [[false, 'Off'], [true, 'On']], row = (label, small, ctl) => h('.set', { 'data-tip': small || null }, h('b', {}, label), h('small', {}, small || ''), ctl), sec = (t, ...rows) => [h('.rh', {}, t), rows], sw = c => h('i.sw', { style: { background: c } });
const metres = v => v.toLocaleString('en') + ' m';
const CAN = 'button:not([disabled]):not([tabindex="-1"]), input, textarea, .pick'; // what can be picked

export class UI {
  constructor(app) {
    this.app = app; this.root = document.getElementById('ui'); this.stack = []; this.modal = null; const inp = app.input;
    addEventListener('keydown', e => { if ((this.active || app.editor?.uiFocus) && /^Arrow/.test(e.code) && !inp.isTyping(e.target)) e.preventDefault(); if (/^(Arrow|Tab|Enter)/.test(e.code) && (this.active || app.editor?.uiFocus)) this.nav(true); if (e.defaultPrevented) return;
      if (e.code === 'Escape' && this.active && inp.isTyping(e.target)) { if (this.modal) this.back(); else e.target.blur(); return; } const d = { KeyQ: -1, KeyE: 1 }[e.code]; if (d && !e.repeat && !inp.isTyping(e.target)) this.turn(d); });
    addEventListener('mousedown', () => this.nav(false)); addEventListener('mousemove', e => { if (!document.body.classList.contains('nav-on')) return; const p = this.px ||= [e.screenX, e.screenY]; if (Math.hypot(e.screenX - p[0], e.screenY - p[1]) > 8) this.nav(false); }); // the mark follows the last thing you touched: a mouse that really moves takes over, a knock against the table does not
    this.root.addEventListener('focusin', e => { const t = e.target.closest('.pick') || e.target; if (t !== this.f && t.matches(CAN)) { this.f?.classList?.remove('f'); this.f = t; t.classList.add('f'); } }); // the tab key and the mouse move it too: there is never more than one
    inp.still = () => { const s = this.stack.at(-1); return s?.name === 'settings' && s.arg === 'Controls'; }; // where the sticks are being tried they do not move the menu
    inp.onKind = k => { relabel(inp); document.body.classList.toggle('on-pad', k !== 'key'); if (k !== 'key') { this.nav(true); if (this.active) this.ensure(); } };
  }
  nav(on) { this.px = null; document.body.classList.toggle('nav-on', on); } // is something other than the mouse choosing? Then focus.css marks what it is on
  get active() { return this.modal || this.stack.at(-1)?.el; }
  get solid() { const s = this.stack.at(-1)?.name; return s === 'parks' || s === 'studio' || s === 'locations' || s === 'place'; } // nothing of the mountain can be seen behind these pages, so it is not drawn

  // ---- navigation
  open(name, arg) { const inp = this.app.input; if (inp.kind !== 'key') this.nav(true); inp.take('lb'); inp.take('rb'); const el = this[name](arg); el.classList.add('screen'); if (this.stack.length) this.stack.at(-1).el.hidden = true; this.stack.push({ name, arg, el }); this.root.append(el); this.focus(null); this.app.screen?.(name); return el; }
  refresh() { const s = this.stack.at(-1); if (!s) return; const top = s.el.scrollTop, i = this.items().indexOf(this.f), el = this[s.name](s.arg); el.classList.add('screen'); s.el.replaceWith(el); s.el = el; el.scrollTop = top; const it = this.items(); this.focus(it[Math.min(Math.max(0, i), it.length - 1)] || null, true); }
  back() {
    if (this.modal) { this.modal.remove(); this.modal = null; this.app.audio.tick(); this.focus(this.prevF?.isConnected ? this.prevF : null, true); return; }
    const s = this.stack.at(-1); if (!s || s.el.beforeBack?.() === false) return; if (this.stack.length === 1) { this.app.backFrom(s.name); return; }
    this.stack.pop(); s.el.remove(); const t = this.stack.at(-1); t.el.hidden = false; this.fpsTick = this.late = null; this.app.audio.tick(); this.refresh(); this.app.screen?.(t.name);
  }
  clear() { for (const s of this.stack) s.el.remove(); this.stack = []; this.modal?.remove(); this.modal = null; this.f = null; this.fpsTick = this.late = null; document.activeElement?.blur?.(); }
  items(root = this.active) { return root ? [...root.querySelectorAll(CAN)].filter(e => e.getClientRects().length) : []; }
  focus(el, quiet) { this.f?.classList?.remove('f'); this.f = el; if (!el) { if (document.body.classList.contains('nav-on') && this.active) this.ensure(); return; } el.classList.add('f'); el.focus({ preventScroll: true }); if (document.body.classList.contains('nav-on')) this.reveal(el); if (!quiet) this.app.audio.tick(); }
  ensure() { if (this.f?.isConnected && this.active?.contains(this.f)) return; const L = this.items(), el = this.active?.querySelector('[data-first]') || L.find(e => !e.closest('.bar, .bsHeader, [role=tablist]')) || L.find(e => e.getAttribute('aria-selected') === 'true') || L[0]; if (el) this.focus(el, true); }
  // what scrolls: the page, the dialog, or the column beside the mountain
  get sheet() { const a = this.modal ? this.modal.firstChild : this.active; return !a ? null : a.scrollHeight > a.clientHeight + 1 ? a : a.querySelector('.index, .boardStudio > section'); }
  reveal(el) { el.scrollIntoView({ block: 'nearest' }); const s = this.sheet; if (s?.contains(el) && s.scrollTop > 0 && el.getBoundingClientRect().bottom - s.getBoundingClientRect().top + s.scrollTop < s.clientHeight * .45) s.scrollTop = 0; } // near the top the title comes back too
  scroll(d) { this.sheet?.scrollBy({ top: d * this.sheet.clientHeight * .5, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  // the bumpers, or Q and E, go through the tabs of a page
  turn(d) { const T = this.modal ? [] : [...this.active?.querySelectorAll('[role=tab]') || []], i = T.findIndex(t => t.getAttribute('aria-selected') === 'true'); if (i < 0) return; this.nav(true); T[(i + d + T.length) % T.length].click(); this.active.scrollTop = 0; this.f?.classList?.remove('f'); this.f = null; this.ensure(); this.app.audio.tick(); }
  move(dir, root) {
    const L = this.items(root); if (!L.length) return; const cur = L.includes(document.activeElement) ? document.activeElement : this.f; if (!L.includes(cur)) { this.focus(L[0]); return; } if (this.f !== cur) { this.f?.classList.remove('f'); this.f = cur; } const horiz = dir === 'left' || dir === 'right', sg = dir === 'right' || dir === 'down' ? 1 : -1;
    if (horiz && cur.classList.contains('pick')) { cur.go(sg); this.app.audio.tick(); return; }
    if (horiz && cur.type === 'range') { const st = +cur.step || 1, n = Math.max(1, Math.round((cur.max - cur.min) / st / 24)); cur.value = +cur.value + sg * st * n; cur.dispatchEvent(new Event('input')); cur.dispatchEvent(new Event('change')); return; }
    const a = cur.getBoundingClientRect(), S = root || horiz ? null : this.sheet; let best = null, bs = 1e9;
    if (S?.contains(cur)) { // it was scrolled out of sight: go on from what can be seen
      const w = S.getBoundingClientRect(), out = r => r.bottom <= w.top + 1 || r.top >= w.bottom - 1; if (out(a)) { const V = L.filter(e => S.contains(e) && !out(e.getBoundingClientRect())); if (V.length) this.focus(sg > 0 ? V[0] : V.at(-1)); else this.scroll(sg); return; }
    }
    for (const e of L) {
      if (e === cur) continue; const b = e.getBoundingClientRect(), d = horiz ? (sg > 0 ? b.left - a.right : a.left - b.right) : (sg > 0 ? b.top - a.bottom : a.top - b.bottom); if (d < -8) continue;
      const o = horiz ? Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)) : Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)), c = horiz ? Math.abs(a.top - b.top) : Math.abs(a.left - b.left), s = Math.max(0, d) + o * (horiz ? 4 : 1.6) + c * .08; if (s < bs) { bs = s; best = e; }
    }
    if (best) this.focus(best); else if (S) this.scroll(sg); // text with nothing to pick in it can still be read to its end
  }
  update(dt) { // every frame while a screen or dialog is open
    const inp = this.app.input, N = inp.navv; for (const d of ['up', 'down', 'left', 'right']) if (N[d] && (inp.kind !== 'key' || !inp.isTyping(document.activeElement))) { this.nav(true); this.move(d); }
    if (inp.kind !== 'key' && !this.atl?.live) { const d = (inp.take('rb') ? 1 : 0) - (inp.take('lb') ? 1 : 0); if (d) this.turn(d); const y = inp.I.ry; if (Math.abs(y) > .15 && !inp.still()) { const s = this.sheet; if (s) s.scrollTop -= y * Math.min(dt, .05) * 1500; } }
    const a = inp.take('a'), b = inp.take('b'), m = inp.take('menu'); if (a && inp.kind !== 'key') { this.nav(true); const e = document.activeElement; if (this.active?.contains(e) && e !== this.active) { if (e.classList.contains('pick')) e.go(1); else e.click(); } else this.ensure(); }
    if (b || m) { if (this.stack.at(-1)?.name === 'home' && !this.modal) return; this.back(); } this.fpsTick?.(dt);
  }

  // ---- small pieces
  toast(t, ms = 2800) { this.tst?.remove(); this.tst = h('.toast', { role: 'status' }, t); this.root.append(this.tst); clearTimeout(this.tt); this.tt = setTimeout(() => this.tst.remove(), ms); }
  dialog(title, body, buttons) {
    if (this.app.input.kind !== 'key') this.nav(true); if (this.modal) this.modal.remove(); else this.prevF = this.f; this.f?.classList?.remove('f'); let m; const d = h('div', {}, h('h3', {}, title), body, h('.row', {}, buttons.map(([t, f, c], i) => h('button.btn' + (c ? '.' + c : ''), { onclick: async () => { if (await f?.() !== false && this.modal === m) this.back(); }, 'data-first': i ? null : '' }, t))), this.hint([['a', 'Select'], ['back', 'Close']], true));
    m = h('.modal', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, d); this.modal = m; this.root.append(m); this.f = null; this.focus(body?.querySelector?.('input,textarea') || d.querySelector('[data-first]'), true); return m;
  }
  hint(list, plain) { return h('.hint', {}, list.map(([g, t]) => h('span', { 'data-pad': plain && g === 'rs' ? '' : null }, rich(this.app.input, `{${g}} `, plain), t))); } // plain: in a menu, where every button does what is printed on it
  // the line at the foot of a page: which button does what here
  foot(el) { const has = q => el.querySelector(q), long = !has('.stx'); return h('.foot', {}, this.hint([['a', 'Select'], has('.pick, input[type=range]') && ['lr', 'Change'], has('[role=tablist]') && ['lb} {rb', 'Section'], long && ['rs', 'Scroll'], ['back', 'Back']].filter(Boolean), true)); }
  header(title, sub) { return [big(title), h('.bar', {}, h('div', {}, sub && (typeof sub === 'string' ? h('p', {}, sub) : sub)), h('button.btn', { onclick: () => this.back() }, 'Back'))]; }
  list(items) { return h('.menu', {}, items.filter(Boolean).map(([t, s, f], i) => h('button', { onclick: () => { this.app.audio.start(); f(); }, 'data-first': i ? null : '', 'data-n': i + 1, 'data-tip': s || null }, t, s && h('small', {}, s)))); }
  page(...kids) { const el = h('.page', {}, h('.in', {}, kids)); el.append(this.foot(el)); return el; }
  tabs(names, cur) { return h('.tabs', { role: 'tablist' }, names.map(t => h('button', { role: 'tab', className: t === cur ? 'on' : '', 'aria-selected': String(t === cur), onclick: () => this.swap(t) }, t))); }
  swap(arg) { const s = this.stack.at(-1); s.arg = arg; const tab = this.f?.getAttribute?.('role') === 'tab' || document.activeElement?.getAttribute('role') === 'tab'; this.refresh(); if (tab) this.focus(this.active.querySelector('[role=tab][aria-selected=true]'), true); }

  // ---- screens
  // a line at the foot of the column that explains whatever is in focus or under the pointer
  tip(root, rest = '') { const p = h('p', { 'aria-live': 'polite' }, rest), on = e => { const t = e.target.closest?.('[data-tip]')?.dataset.tip; if (e.type === 'mouseover' && document.body.classList.contains('nav-on')) return; p.textContent = t || rest; }; root.addEventListener('focusin', on); root.addEventListener('mouseover', on); return p; }
  home() {
    this.atlas.soon(); const A = this.app, S = A.game.spec, cur = S?.custom || S?.park ? null : A.opt.last, n = Object.values(A.opt.lessons).filter(Boolean).length, cap = h('.cap'), index = h('.index');
    const say = id => { const L = LOCATIONS[id]; cap.replaceChildren(...L ? [h('b', {}, L.name), h('span', {}, L.region), h('span.num', {}, `${metres(L.elev[0])} to ${metres(L.elev[1])}`)] : [h('b', {}, S.name), h('span', {}, S.park ? S.env.night ? 'Night' : 'Day' : 'Your mountain')]); }; say(cur);
    index.append(this.list([
      ['Drop in', S?.custom || S?.park ? S.name : `${LOCATIONS[cur].name}, ${LOCATIONS[cur].region}`, () => A.ride()],
      ['Choose a mountain', `${Object.keys(LOCATIONS).length} real places, from park laps to Olympic courses`, () => this.open('locations')],
      ['Famous spots', `${PARKS.length} legendary street snowboarding and skate spots in snow, by day or night`, () => this.open('parks')],
      A.room.entry(), ['Freeride tour', `${A.tour.over ? 'The season is over' : `Stop ${A.tour.at + 1} of ${STOPS.length}`}. Six big faces, seven others, one table`, () => this.open('tour')],
      ['Build a mountain', 'Build a mountain or a street line and share it', () => this.open('build')],
      ['Learn to ride', n ? `${n} of ${LESSONS.length} lessons done` : `${LESSONS.length} short lessons, the controls and the trick book`, () => this.open('learn')],
      ['Rider and board', 'Clothes, fit, stance and how the board feels', () => this.open('rider')], ['Settings', 'Graphics, weather, controls and sound', () => this.open('settings')]]), h('.note', {}, this.tip(index, 'Real mountains, real weight. Two sticks: one leans, one winds up the spin.'), this.hint([['a', 'Select']], true)));
    const stage = h('.stage', {}, split('Side', cap, 'cut', 1.55), h('.thumbs', {}, Object.entries(LOCATIONS).map(([id, L]) => h('button' + (id === cur ? '.on' : ''), { 'aria-label': L.name, style: { backgroundImage: `url("./assets/img/${id}.webp")` }, onclick: () => this.atlas.open(id), onfocus: () => say(id), onmouseenter: () => say(id), onblur: () => say(cur), onmouseleave: () => say(cur) }))));
    // the title is white on a dark sky and black on a bright one, so look at the picture now and then
    let next = 0; this.late = () => { const t = performance.now(); if (t < next || !stage.isConnected || !stage.clientWidth) return; next = t + 300; const s = A.game.e.luma(stage.getBoundingClientRect().left / innerWidth, 0, 1, stage.firstChild.offsetHeight * 1.2 / innerHeight); if (s >= 0) stage.classList.toggle('day', s > (stage.classList.contains('day') ? .5 : .57)); };
    return h('.home', {}, index, stage);
  }
  parks() {
    const card = p => {
      const drop = night => h('button.btn' + (night === !!p.night ? '.go' : ''), {
        'aria-label': p.name + (night ? ' at night' : ' by day'), onclick: () => this.app.go(parkSpec(p, night))
      }, night ? 'Night' : 'Day');
      return h('article.park', {}, h('img', { src: './assets/img/spot-' + p.id + '.webp', alt: '' }),
        h('h2', {}, p.name), h('b', {}, p.line), h('p', {}, p.note), h('.row', {}, drop(false), drop(true)));
    };
    return this.page(this.header('Famous spots', 'Pick day or night to drop in. Pause to switch lines or jump to another hit.'),
      h('.parkGrid', {}, PARKS.map(card)));
  }
  parkLines() {
    const A = this.app, g = A.game, s = g.spec;
    const lines = (s.spots || []).map(q => [q.name, q.x, q.z ?? s.spawn.z, q.h ?? 0]);
    this.dialog('Start a line', h('.evl', {}, lines.map(([name, x, z, face], i) => h('button.ev', { 'data-first': i ? null : '', onclick: () => {
      this.back(); g.spawn = { ...s.spawn, x, z, h: face };
      g.activate(null);
      A.resume(); g.drop();
    } }, h('b', {}, name)))), [['Cancel']]);
  }
  // the mountain pages are in atlas.js
  get atlas() { return this.atl ||= new Atlas(this); }
  locations() { return this.atlas.world(); }
  tour() { return tourPage(this); }
  place(id) { return this.atlas.place(id); }
  // pick another event at the venue you are in
  events(id, here) {
    const A = this.app, L = LOCATIONS[id], R = runsOf(L, A.game.T.pathX); if (R.length < 2) { A.go(locSpec(id)); return; }
    this.dialog(L.name, h('.evl', {}, R.map((r, i) => h('button.ev', { 'data-first': i ? null : '', onclick: () => { this.back(); here ? A.switchTo(i) : A.go(locSpec(id), i); } }, h('b', {}, r.name), h('span', {}, r.sub), A.best(id, r) && h('span.pb.num', {}, `Your best: ${A.best(id, r)}`)))), [['Back']]);
  }
  build() {
    const A = this.app, saved = mountains.list(), act = f => async () => { try { await f(); } catch (e) { this.toast(e.message); } }, code = h('textarea', { placeholder: 'PASTE A MOUNTAIN CODE HERE', 'aria-label': 'Mountain code', spellcheck: false });
    const item = (t, sub, ...btns) => h('.item', {}, h('.t', {}, t), h('.dim', {}, sub), h('.row', {}, btns)), b = (t, f, c = '') => h('button.btn.sm' + c, { onclick: act(f) }, t);
    return this.page(this.header('Build a mountain', 'Start from a template or a real place, or open one you made before.'),
      saved.length > 0 && sec('Your mountains', saved.map(m => item(m.name, `${m.base}. ${m.n} ${m.n === 1 ? 'feature' : 'features'}. Saved ${new Date(m.t).toLocaleDateString()}`, b('Ride', async () => A.go(await mountains.load(m.id)), '.go'), b('Edit', async () => A.edit(await mountains.load(m.id))),
        b('Copy code', async () => { const c = mountains.code(m.id); await copy(c) ? this.toast('Code copied. Paste it anywhere to share.') : this.showCode(c); }), b('Delete', () => { this.dialog(`Delete ${m.name}?`, h('p', {}, 'This removes it from this browser. Copies you shared keep working.'), [['Keep it'], ['Delete', () => { mountains.remove(m.id); setTimeout(() => this.refresh()); }]]); })))),
      sec('Templates', TEMPLATES.map(t => {
        const build = (empty = false) => A.edit({ ...t.spec(), name: t.name === 'Blank slope' ? 'My mountain' : 'My ' + t.name.toLowerCase(), custom: true, ...(empty ? { features: [] } : {}) });
        return item(t.name, t.blurb, b('Build', () => build()), t.empty && b('Start empty', () => build(true)));
      })),
      h('.rh', {}, 'Real terrain, your own copy'), h('.list.two', {}, Object.entries(LOCATIONS).map(([id, L]) => item(L.name, L.region, b('Build here', () => A.edit(A.fork(locSpec(id))))))),
      h('.rh', {}, 'Got a code from someone?'), h('div', { style: { display: 'grid', gap: '1rem', marginTop: '1rem', maxWidth: '56rem' } }, code, h('.row', {}, h('button.btn', { onclick: act(async () => { const s = await decode(code.value); if (!await mountains.save(s)) throw new Error('There is no room left in this browser. Delete a mountain and try again.'); this.refresh(); this.toast(s.name + ' added to your mountains.'); }) }, 'Add to my mountains'))));
  }
  showCode(c) { this.dialog('Mountain code', h('textarea', { value: c, readOnly: true, onfocus: e => e.target.select() }), [['Close']]); }
  studio() { return boardStudio(this); }
  colors() { return gearEditor(this); }
  rider() {
    const A = this.app, o = A.opt.setup, sync = () => { show(); colors.sync(); A.game.setup(); saveOpt(A.opt); }, set = k => v => { o[k] = v; sync(); }, S = (k, label, small, min, max, step, fmt) => row(label, small, slider(() => o[k] ?? defaultSetup[k], set(k), min, max, step, fmt)), pct = v => Math.round(v * 100) + '%';
    const colors = colorLink(this), body = pick(() => wearing(o).body, v => { o.body = v; sync(); }, BODIES.map((n, i) => [i, n])), part = (k, names) => pick(() => wearing(o)[k], v => { o.wear = { ...(o.wear || {}), [k]: v }; sync(); }, names.map((n, i) => [i, n])), top = part('top', TOPS), head = part('head', HEADS), hair = part('hair', HAIRS), hands = part('hands', HANDS), pat = part('pat', PATS), pack = part('pack', PACKS), mask = part('mask', MASKS);
    const strap = part('strap', STRAPS), strapRow = row('Goggle strap', null, strap), hairRow = row('Hair', null, hair);
    const more = { helm: HELMS, hat: HATS, gog: GOGS, lens: LENSES, audio: AUDIOS, cam: CAMS, clip: CLIPS, hip: HIPS, carry: CARRIES }, extra = Object.fromEntries(Object.entries(more).map(([k, names]) => [k, part(k, names)])), num = slider(() => wearing(o).num, v => { o.wear = { ...(o.wear || {}), num: v }; sync(); }, 0, 99, 1, String);
    const R = { helm: row('Helmet', null, extra.helm), hat: row('Beanie', null, extra.hat), gog: row('Goggles', null, extra.gog), lens: row('Lens', null, extra.lens), audio: row('Music', 'Over a beanie, or round the neck. Off in contests', extra.audio), cam: row('Action camera', null, extra.cam), clip: row('On the jacket', null, extra.clip), num: row('Bib number', null, num), hip: row('Waist', 'Off in contests', extra.hip), carry: row('On the backpack', null, extra.carry) };
    const kit = (k, label, small) => row(label, small, pick(() => hardware(o)[k], v => { o.kit = { ...(o.kit || {}), [k]: v }; sync(); }, KIT[k].map((n, i) => [i, n])));
    const show = () => { const w = wearing(o); strapRow.hidden = w.head !== 0; hairRow.hidden = w.body !== 1; R.helm.hidden = w.head !== 0; R.hat.hidden = w.head !== 1; R.num.hidden = w.clip !== 3; R.carry.hidden = !w.pack; };
    show();
    const same = c => SIZES.every(([k]) => Math.abs(sizes(o)[k] - c[k]) < .005), cut = pick(() => CUTS.findIndex(c => same(c[1])), i => { o.size = { ...CUTS[i][1] }; sync(); for (const b of bars) b.sync(); }, CUTS.map((c, i) => [i, c[0]])), bars = SIZES.map(([k, , a, b]) => slider(() => sizes(o)[k], v => { o.size = { ...sizes(o), [k]: v }; cut.sync(); clearTimeout(this.szT); this.szT = setTimeout(sync, 40); }, 0, 1, .01, v => v < .04 ? a : v > .96 ? b : Math.round(v * 100) + '%'));
    const views = h('.row.gearViews', {}, ['Full rider', 'Goggles', 'Chest', 'Hips', 'Backpack', 'Boots', 'Bindings', 'Board'].map((name, i) =>
      h('button.btn.sm', { 'aria-pressed': String(i === 0), onclick: e => {
        A.game.inspectGear = i ? name : null;
        for (const b of views.children) b.setAttribute('aria-pressed', b === e.currentTarget);
      } }, name)));
    const artLabel = h('span', {}, A.game.mesh.design?.name || 'Add your artwork');
    const stock = v => {
      if (A.game.mesh.design) { equip(A.game.mesh, null); artLabel.textContent = 'Add your artwork'; }
      set('boardGfx')(v);
    };
    const box = h('.index'); box.append(...this.header('Rider', null), h('button.studioLink', { onclick: () => this.open('studio') }, 'Board studio', artLabel, '↗'), colors, views, h('div', {},
      sec('Fit', row('Rider', null, body), row('Outfit', null, pick(() => o.outfit, v => { o.colors = null; o.tint = null; o.wear = null; o.outfit = v; sync(); for (const c of [colors, top, head, hair, strap, hands, pat, pack, mask, num, ...Object.values(extra)]) c.sync(); }, OUTFITS.map((f, i) => [i, [sw(f.c[0]), sw(f.c[1]), ' ' + f.name]]))), row('Cut', 'Sets the four sliders below', cut), ...SIZES.map(([, name], i) => row(name, null, bars[i]))), sec('Clothes', row('Top', null, top), row('Pattern', null, pat), row('Head', 'Contests always use a helmet', head), hairRow, row('Neck warmer', null, mask), strapRow, row('Hands', null, hands), row('Pack', 'Left at the start in contests', pack)),
      sec('Accessories', ...Object.values(R)),
      sec('Hardware', kit('bind', 'Bindings'), kit('back', 'Highback'), kit('metal', 'Metal finish', 'Buckles, clips and hoops'), kit('lace', 'Boot closure'), kit('stomp', 'Stomp pad'), kit('nose', 'Nose mount'), kit('leash', 'Leash')),
      sec('Board', row('Stance', 'Regular leads with the left foot, goofy with the right', pick(() => o.goofy, set('goofy'), [[false, 'Regular'], [true, 'Goofy']])), row('Style', 'How the rider stands. Rides the same', pick(() => o.style || 0, set('style'), [[0, 'Relaxed'], [1, 'Aggressive'], [2, 'Technical']])), row('Graphic', null, pick(() => A.game.mesh.design ? -1 : o.boardGfx, stock, BOARDS.map((b, i) => [i, [sw(b.a), sw(b.b), ' ' + b.name]]))),
      S('flex', 'Flex', 'Soft presses easily. Stiff pops harder.', 0, 1, .05, v => v < .3 ? 'Soft' : v < .65 ? 'Medium' : 'Stiff'), S('sidecut', 'Sidecut radius', 'Shorter turns tighter', 6, 11, .1, v => v.toFixed(1) + ' m'), S('edge', 'Edge sharpness', 'Holds better on ice', 0, 1, .05, pct), S('wax', 'Wax', 'More glide', 0, 1, .05, pct), S('angF', 'Front binding', null, -6, 30, 1, v => v + '°'), S('angB', 'Back binding', null, -24, 15, 1, v => v + '°')))); box.querySelector('.bar > div').append(this.tip(box, 'Clothes, accessories and hardware do not change how the board rides.')); box.append(this.foot(box)); return h('.home.rd', {}, box, h('.stage'));
  }
  weather(done) {
    const A = this.app, g = A.game, o = A.opt, now = h('p.dim.num', { style: { padding: '0 0 .5em' } }), tell = () => { now.textContent = `Now: ${g.wx.text}.`; };
    const p = pick(() => o.weather, v => { g.setWeather(v); saveOpt(o); tell(); }, [['live', 'Changes by itself'], ['place', 'Typical for the place'], ...Object.entries(KINDS).map(([k, w]) => [k, w.name])]); tell(); return h('div', {}, p, now);
  }
  settings(tab = 'Graphics') {
    const A = this.app, o = A.opt, gx = o.gfx, syncs = [], q = k => gx.custom[k] ?? PRESETS[gx.preset][k], put = (ob, k, f) => v => { ob[k] = v; f?.(); saveOpt(o); }, gq = () => { A.game.quality(); saveOpt(o); for (const s of syncs) s.sync(); }, pct = v => Math.round(v * 100) + '%', hud = () => A.hud.apply();
    const cust = (label, small, k, opts) => { const c = pick(() => q(k[0]), v => { const m = opts.find(x => x[0] === v)[2]; k.forEach((n, i) => { gx.custom[n] = m ? m[i] : v; }); gx.auto = false; gq(); }, opts); syncs.push(c); return row(label, small, c); };
    let info = null; const T = {
      Graphics: () => {
        const live = h('p.num', {}, A.gpuName); this.fpsTick = () => { const n = performance.now(); if (n - (this.ft0 || 0) < 400 || !live.isConnected) return; this.ft0 = n; const e = A.game.e; const s = A.pace.says, why = { card: 'The graphics card sets the pace.', main: 'The processor sets the pace.', cap: 'The screen or a power saver sets the pace.' }[s.limit]; live.textContent = [`${Math.round(1000 / Math.max(1, A.pace.ms))} fps at ${e.w} × ${e.h}.`, why, A.gpuName].filter(Boolean).join(' '); }; info = live;
        const pr = pick(() => gx.auto ? 'auto' : gx.preset, async v => { if (v === 'auto') { await A.auto(); if (live.isConnected) this.refresh(); return; } gx.preset = v; gx.custom = {}; gx.tuned = true; gx.auto = gx.lite = false; gq(); }, [['auto', gx.auto ? `Auto: ${gx.lite ? 'Lowest' : PRESETS[gx.preset].label}` : 'Auto'], ...Object.entries(PRESETS).map(([k, p]) => [k, p.label])]); syncs.push(pr);
        return [row('Quality', 'Auto measures this machine and picks the level that fits.', pr), row('Adaptive quality', 'Finds out what slows the game down, then leaves out what you miss least.', pick(() => gx.dynamic, v => { gx.dynamic = v; gq(); }, ONOFF)),
          row('Benchmark', 'The same flight and ride on three mountains. Two minutes, and your run ends.', h('.row', {}, h('button.btn.sm', { onclick: () => A.benchmark() }, 'Run benchmark'), A.result && h('button.btn.sm', { onclick: () => this.open('bench', A.result) }, 'Last result'))),
          row('Target frame rate', null, pick(() => gx.target, put(gx, 'target'), [30, 60, 90, 120, 144, 165, 240].map(n => [n, n + ' fps']))), row('Limit to target', 'Saves power and heat', pick(() => gx.cap, put(gx, 'cap'), ONOFF)),
          cust('Resolution', null, ['scale'], [[.5, '50%'], [.6, '60%'], [.7, '70%'], [.85, '85%'], [1, '100%']]), cust('Shadows', null, ['shadow', 'cascades', 'taps'], [[1024, 'Low', [1024, 2, 4]], [1536, 'Medium', [1536, 3, 4]], [2048, 'High', [2048, 3, 8]], [3072, 'Ultra', [3072, 4, 8]]]),
          cust('Indirect light detail', 'Fine bounce light and contact shading. Bounce light from the snow itself is always on.', ['ssgi'], [[0, 'Off'], [8, 'High'], [14, 'Ultra']]), cust('Terrain detail', null, ['lod', 'leaf'], [[1.7, 'Low', [1.7, 16]], [2.1, 'Medium', [2.1, 16]], [2.6, 'High', [2.6, 16]], [3.4, 'Ultra', [3.4, 8]]]),
          cust('Trees', 'How far away trees keep full detail', ['trees'], [[.45, 'Low'], [.7, 'Medium'], [1, 'High'], [1.5, 'Ultra']]), cust('Snow particles', null, ['particles'], [[0, 'Off'], [.3, 'Low'], [.6, 'Medium'], [1, 'High'], [1.6, 'Ultra']]), cust('Anti-aliasing', 'MSAA keeps fast outlines clean, with or without upscaling', ['msaa'], [[0, 'Basic'], [2, 'MSAA 2×'], [4, 'MSAA 4×']]), cust('Snow sparkle', null, ['glints'], ONOFF.map(([v, l]) => [+v, l])), cust('Scanned surfaces', 'Real rock, bark, wood, brick and steel. They load as you come near, a few megabytes at a time.', ['scan'], [[0, 'Off'], [1, 'Low'], [2, 'Medium'], [3, 'High'], [4, 'Ultra']]),
          cust('Upscaling', 'Draws fewer pixels and rebuilds the full picture. Native draws them all.', ['up'], [[0, 'Off'], [1, 'Native'], [.77, 'Ultra quality'], [.67, 'Quality'], [.58, 'Balanced'], [.5, 'Performance']]), /* image settings go on this line */
          row('Camera grain', 'The faint noise of a small camera. It grows as the light fades.', pick(() => gx.grain !== false, put(gx, 'grain', () => A.game.quality()), ONOFF)), /* light settings go on this line */
          /* snow settings go on this line */
          /* world settings go on this line */
          /* rider settings go on this line */
          row('Motion blur', null, pick(() => gx.blur, put(gx, 'blur', () => A.game.quality()), ONOFF)), row('Brightness', null, slider(() => gx.exposure, put(gx, 'exposure', () => { A.game.e.expBias = gx.exposure; }), -1, 1, .05, v => (v > 0 ? '+' : '') + v.toFixed(2)))];
      },
      Riding: () => [row('Weather', 'Clouds, wind, fog and snowfall. New snow slows you a little and softens landings.', this.weather()), row('Assists', { chill: 'Your throw picks the trick, and the rider finishes it. Bad edges and rough timing are forgiven.', standard: 'Your throw picks the trick, and the rider helps it land. Edges can catch at speed.', sim: 'What you throw is what you get. Timing, tucking and landing straight are up to you.' }[o.assist], pick(() => o.assist, v => { o.assist = v; A.game.setup(); saveOpt(o); setTimeout(() => this.refresh()); }, [['chill', 'Chill'], ['standard', 'Standard'], ['sim', 'Simulation']])),
        row('Snow slides', { auto: 'Sluffs on chill and standard, slabs on simulation.', off: 'Snow stays put.', loose: 'Steep turns shed loose snow.', real: 'Loose sluffs. A wind slab can break after a hard landing or slash.' }[o.slides || 'auto'], pick(() => o.slides || 'auto', v => { o.slides = v; A.game.setup(); saveOpt(o); setTimeout(() => this.refresh()); }, [['auto', 'Follow assists'], ['off', 'Off'], ['loose', 'Sluffs only'], ['real', 'Avalanches']])),
        ...[['spin', 'Spins and flips', 'How exact the throw and its timing have to be'], ['rail', 'Rails', 'How much the jump aims for the rail, and how hard it is to stay on']].map(([k, n, t]) => row(n, t, pick(() => o.help[k], v => { o.help[k] = v; A.game.setup(); saveOpt(o); }, [['same', 'Same as assists'], ['chill', 'Chill'], ['standard', 'Standard'], ['sim', 'Simulation']]))),
        row('Trick readout', null, pick(() => o.hud.trick, put(o.hud, 'trick', hud), [['full', 'Name and breakdown'], ['name', 'Name only'], ['off', 'Off']])), row('Stick review', 'What your sticks did beside a clean version, after a jump or a rail', pick(() => o.hud.review, put(o.hud, 'review', hud), [['always', 'After every try'], ['faults', 'When something was off'], ['lessons', 'In lessons only'], ['off', 'Off']])), row('Stick display', 'Shows what each stick is doing and the current grab', pick(() => o.hud.sticks, put(o.hud, 'sticks', hud), ONOFF)), row('Speed', null, pick(() => o.hud.speed, put(o.hud, 'speed', hud), ONOFF)), ...A.room?.can ? [row('Names of friends', 'Over their heads, and at the edge of the picture when you cannot see them', pick(() => o.hud.names !== false, put(o.hud, 'names', hud), ONOFF))] : [], row('Run profile', 'The line that shows where you are on the mountain', pick(() => o.hud.map, put(o.hud, 'map', hud), ONOFF))],
      Controls: () => [...controlsPage(this), h('.sect', {}, this.controls())],
      Camera: () => { const c = o.cam, times = v => v ? pct(v) : 'Off', own = k => { if (quiet(c)) { c[k] = 0; c.own = true; } }; return [row('Camera', 'You can change it while you ride, too', pick(() => o.view, v => { o.view = A.game.cam.view = v; A.game.cam.snap = true; saveOpt(o); }, VIEWS.map((v, i) => [i, v.name]))), row('Distance', 'How far behind you it rides', slider(() => c.dist, put(c, 'dist'), .8, 1.7, .05, pct)), row('Height', null, slider(() => c.height, put(c, 'height'), -.3, 1, .05, v => Math.abs(v) < .01 ? 'Normal' : (v > 0 ? '+' : '') + v.toFixed(2) + ' m')), row('Shake', 'Landings, knocks and rough snow, 0 to 100. Off is off: turn it down if the picture makes you uneasy.', slider(() => quiet(c) ? 0 : c.shake, put(c, 'shake', () => own('roll')), 0, 2, .1, v => v ? Math.round(v * 50) + '' : 'Off')), row('Lean in turns', 'How much the horizon tips with you, and on a rail with your weight', slider(() => quiet(c) ? 0 : c.roll, put(c, 'roll', () => own('shake')), 0, 2, .05, times)), row('Field of view', null, slider(() => gx.fov, put(gx, 'fov', () => { A.game.cam.fovK = gx.fov; }), .8, 1.3, .01, pct))]; },
      Sound: () => [row('Listening on', 'With headphones you hear what is ahead, behind, above and below you.', pick(() => o.audio.ears || 'phones', put(o.audio, 'ears', () => A.audio.volume()), [['phones', 'Headphones'], ['speakers', 'Speakers']])), ...[['volume', 'Volume'], ['board', 'Board', 'Snow, rails, landings and the snowmobile'], ['wind', 'Wind', 'The air in your ears'], ['around', 'Surroundings', 'Trees, birds, lifts and the crowd'], ['ui', 'Interface', 'Clicks in the menus']].map(([k, n, t]) => row(n, t || null, slider(() => o.audio[k] ?? .8, put(o.audio, k, () => A.audio.volume()), 0, 1, .02, pct)))],
      Credits: () => [h('.sect', { style: { display: 'grid', gap: '1em' } }, ['Elevation: Terrain Tiles on AWS (Mapzen), with data from USGS 3DEP and SRTM, NRCan CDEM, EU-DEM and others. The terrain was resampled for this game and fine detail was added.', 'Rock, snow and branch textures: Poly Haven, CC0.', 'Rider head and body: Microsoft Rocketbox, MIT licence. The clothes were cut and draped for this game.', 'Rendering library: three.js, MIT licence. Typeface: TeX Gyre Heros by GUST, GUST Font Licence.', 'Sound: made while you ride. Its textures and small noises were measured and cut from field recordings that their makers gave to the public domain (CC0) on Freesound. They are listed in assets/sound/README.txt.', 'Mountain names describe the places the elevation data covers. This game is not affiliated with or endorsed by any resort.', 'Contest courses are our own reconstructions. Lengths, drops and pipe sizes follow published figures where we found them. Feature positions, and the exact lines at Baldface, Jackson Hole and Revelstoke, are approximate. Not affiliated with or endorsed by Red Bull, the Natural Selection Tour, X Games, the IOC or any organising committee.'].map(t => h('p', {}, t)))],
    };
    this.fpsTick = null; const rows = T[tab](); return this.page(this.header('Settings', info), this.tabs(Object.keys(T), tab), h('.cols', {}, rows));
  }
  // what the benchmark found: every number in the same place each time, the curve of all pictures over the whole route, and which level fits
  bench(r) {
    const A = this.app, all = r.all, ms = v => v === null || v === undefined ? '' : v < 10 ? v.toFixed(1) : v.toFixed(0), adv = advise(r, WHOLE, LEVEL), name = k => PRESETS[k].label, now = r.level, NAMES = { fly: 'flight', ride: 'ride' }, cells = s => [Math.round(s.pictures.fps), ms(s.pictures.median), ms(s.pictures.p95), ms(s.pictures.p99), ms(s.pictures.worst), s.pictures.late, s.card ? ms(s.card.median) : 'Unknown', ms(s.main.median)], tr = (t, s, tag = 'td') => h('tr.num', {}, h(tag, {}, t), cells(s).map(c => h(tag, {}, String(c))));
    const W = 1000, H = 100, C = r.curve, top = Math.max(20, Math.min(50, Math.max(...C.map(c => c[4])) * 1.05)), x = i => (i / C.length * W).toFixed(1), y = v => (H - Math.min(v, top) / top * H).toFixed(1), path = k => C.map((c, i) => `${x(i + .5)},${y(c[k])}`).join(' '), Pl = Object.keys(r.places).filter(k => r.places[k].ride), part = W / Pl.length;
    const say = !adv.enough ? 'Even Low is a lot for this machine. Keep adaptive quality on, and ride in a smaller window.' : adv.best === now ? `${name(now)} fits this machine.` : LEVEL.indexOf(adv.best) > LEVEL.indexOf(now) ? `This machine has room for ${name(adv.best)}.` : `${name(now)} is a lot for this machine. ${name(adv.best)} fits.`;
    const curve = svg(`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Time between pictures along the route"><g fill="none" stroke="currentColor" vector-effect="non-scaling-stroke">${Pl.map((k, i) => i ? `<path d="M${part * i} 0V${H}" stroke-width="1" vector-effect="non-scaling-stroke"/>` : '').join('')}<path d="M0 ${H}H${W}" stroke-width="1" vector-effect="non-scaling-stroke"/><path d="M0 ${y(1000 / 60)}H${W}" stroke-width="1" stroke-dasharray="2 4" vector-effect="non-scaling-stroke"/><polyline points="${path(4)}" stroke-width="1" opacity=".45" vector-effect="non-scaling-stroke"/><polyline points="${path(3)}" stroke-width="2" vector-effect="non-scaling-stroke"/></g></svg>`);
    return this.page(this.header('Benchmark', `${name(now)} at ${r.size.replace('x', ' × ')}. ${r.card}`), h('.bres', {}, h('p.big', {}, say), h('.row', {}, adv.enough && adv.best !== now ? h('button.btn.go', { onclick: () => { const gx = A.opt.gfx; gx.preset = adv.best; gx.custom = {}; gx.tuned = true; gx.auto = gx.lite = false; A.game.quality(); saveOpt(A.opt); this.back(); } }, `Use ${name(adv.best)}`) : null, h('button.btn', { onclick: () => A.benchmark() }, 'Run again'), h('button.btn', { onclick: async () => this.toast(await copy(JSON.stringify(r)) ? 'Result copied' : 'This browser does not allow copying') }, 'Copy result'))),
      h('.rh', {}, 'Time between pictures along the route'), h('.bcurve', {}, curve, h('span.num', { style: { top: y(1000 / 60) + '%' } }, '16.7 ms')), h('.blab', { style: { gridTemplateColumns: `repeat(${Pl.length}, 1fr)` } }, Pl.map(k => h('span', {}, `${LOCATIONS[k]?.name || k}, flight and ride`))),
      h('table.bench', {}, h('thead', {}, h('tr', {}, ['', 'Pictures a second', 'Median ms', '95 % within', '99 % within', 'Longest', 'Over 16.7 ms', 'Graphics card', 'Processor'].map(t => h('th', {}, t)))), h('tbody', {}, Pl.flatMap(k => ['fly', 'ride'].map(q => tr(`${LOCATIONS[k]?.name || k}, ${NAMES[q]}`, r.places[k][q]))), tr('All', all, 'th'))),
      h('p.dim', { style: { marginTop: '1rem' } }, [`${all.pictures.n.toLocaleString('en')} pictures.`, r.tasks.n ? `The processor was blocked ${r.tasks.n} ${r.tasks.n > 1 ? 'times' : 'time'} for longer than 50 ms, at most ${r.tasks.worst} ms.` : 'The processor was never blocked for longer than 50 ms.', !all.card && 'This browser does not tell how long the graphics card works.', r.hidden && 'The window was covered for a while, so run it again for a fair result.'].filter(Boolean).join(' ')));
  }
  controls() {
    const R = [['ls', 'Your feet and the board. Lean and carve. Forward or back presses the nose or tail; throw your shoulders as you press to butter round. Forward from a standstill pushes along. On a rail nothing holds you up but you: left and right push your weight that way, so push against the tipping, a little and early. All the way over steps off. Up or down presses and moves the contact to the nose or tail.', 'Leans a spin or flip that is already turning. Above a rail, tilts the board across if you did not throw a spin, and up or down places nose or tail contact.'], ['rs', 'Your shoulders. Wind up to one side, then throw to the other as you leave the lip or jump onto a rail. Sideways spins. Up then down is a backflip, down then up is a frontflip, and a diagonal goes off axis. On a rail, a short push winds up for the spin off, and holding it all the way over brings the board round after your shoulders.', 'A throw just after the lip still counts. After that it only twists you a little. With a grab button held it picks the grab. Once the hand is on the board it bones it out: up for the front leg, down for the back leg, sideways to turn the board across.'], ['rt', 'Compress, then let go to ollie or pop off a rail. Let go out of a nose press to nollie. The deeper you load, the higher you go. You have to pop to get onto a rail.', 'Tuck to turn faster. A full flip held in a tuck goes round twice. Let go to open up and land.'], ['lt', 'Slide sideways to brake. Lean chooses the side.', ''], ['rb', '', 'Grab. The right stick picks which one.'], ['lb', '', 'Second set of eight grabs.']];
    return h('div', {}, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'On snow and rails'), h('th', {}, 'In the air'))), h('tbody', {}, R.map(([g, a, b]) => h('tr', {}, h('td', {}, rich(this.app.input, `{${g}}`)), h('td', {}, a), h('td', {}, b))))), h('div', { style: { marginTop: '1.4rem' } }, this.hint([['y', 'Back to spawn point'], ['down', 'Save spawn point'], ['up', 'Mountain map'], ['right', 'Change camera'], ['x', 'Step off or strap in'], ['view', 'Replay'], ['menu', 'Pause']])),
      h('h3', { style: { margin: '2.4rem 0 .6rem' } }, 'Off the board'), h('table', {}, h('thead', {}, h('tr', {}, ['', 'On foot', 'With the shovel', 'On the snowmobile'].map(t => h('th', {}, t)))), h('tbody', {}, [['ls', 'Walk', 'Walk', 'Steer. In the air, tip it forward or back.'], ['rs', 'Look around', 'Look around and aim', 'Look around'], ['rt', '', 'Hold to shovel', 'Drive'], ['lt', 'Run', 'Pack the snow smooth', 'Brake, then reverse'], ['lb', 'Call a snowmobile, or get on it', 'Hold and move the right stick to shape the jump', ''], ['act', 'Take out the shovel', 'Put it away', ''], ['right', '', 'Next tool', 'Change camera'], ['x', 'Strap in', 'Strap in', 'Get off']].map(([g, ...c]) => h('tr', {}, h('td', {}, rich(this.app.input, `{${g}}`)), c.map(t => h('td', {}, t)))))));
  }
  wheel(set, title) {
    const D = { r: 0, ur: 45, u: 90, ul: 135, l: 180, dl: 225, d: 270, dr: 315 };
    return h('.wheel', {}, h('h3', {}, rich(this.app.input, title)), svg(`<svg viewBox="-190 -125 380 250" role="img" aria-label="Grab wheel"><circle r="58" fill="none" stroke="currentColor"/><circle r="13" fill="currentColor"/>${Object.entries(D).map(([k, a]) => { const c = Math.cos(a * Math.PI / 180), s = -Math.sin(a * Math.PI / 180); return `<line x1="${c * 20}" y1="${s * 20}" x2="${c * 58}" y2="${s * 58}" stroke="currentColor"/><text x="${c * 74}" y="${s * 84 + 5}" fill="currentColor" font-size="14" font-weight="700" text-anchor="${c > .3 ? 'start' : c < -.3 ? 'end' : 'middle'}">${set[k][0]}</text>`; }).join('')}</svg>`));
  }
  learn(tab = 'Lessons') {
    const A = this.app, o = A.opt, T = {
      Lessons: () => h('.list', {}, LESSONS.map((L, i) => { const next = !o.lessons[L.id] && LESSONS.slice(0, i).every(p => o.lessons[p.id]); return h('.item.les', {}, h('.dim.num', {}, String(i + 1)), h('.t', {}, L.name), h('.dim', {}, L.goal), h('b', {}, o.lessons[L.id] ? 'Done' : ''), h('button.btn.sm' + (next ? '.go' : ''), { onclick: () => A.lesson(i), 'data-first': next ? '' : null }, o.lessons[L.id] ? 'Ride again' : 'Start')); })),
      Controls: () => this.controls(),
      Grabs: () => h('div', {}, h('p', { style: { marginBottom: '1.6rem' } }, rich(this.app.input, 'Hold the grab button and point {rs}. Goofy riders get the same grabs mirrored. A tap in the pad tells you the hand is on the board, and the grab is locked. Now {rs} is for style. Let it go for a plain grab, or keep pushing the same way for that grab’s own tweak. Up straightens the front leg for a nosebone, down the back leg for a tailbone, and sideways turns the board across. Bring it back before you land. Longer holds and harder tweaks score more for style.')), h('.duo', {}, this.wheel(GRABS, 'Hold {rb}'), this.wheel(GRABS2, 'Hold {lb}'))),
      'Trick book': () => {
        const B = Object.entries(o.book).sort((a, b) => b[1].best - a[1].best), S = o.style, W = [['Spins', S.spin], ['Flips and corks', S.flip], ['Grabs', S.grab], ['Butters', S.butter], ['Rails', S.rail], ['Switch', S.switch]], mx = Math.max(1, ...W.map(w => w[1])); if (!B.length) return h('p', {}, 'Every trick you land is written down here with your best score. Nothing yet.');
        return h('div', {}, h('h3', {}, 'How you ride'), h('.ways', {}, W.flatMap(([n, v]) => [h('span', {}, n), h('.prog', {}, h('i', { style: { width: v / mx * 100 + '%' } }))])), h('table.book', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Trick'), h('th', {}, 'Landed'), h('th', {}, 'Best'))), h('tbody', {}, B.slice(0, 150).map(([n, v]) => h('tr.num', {}, h('td', {}, n), h('td', {}, String(v.n)), h('td', {}, String(Math.round(v.best))))))));
      },
    };
    return this.page(this.header('Learn to ride', `${LESSONS.filter(L => o.lessons[L.id]).length} of ${LESSONS.length} lessons done. Every trick you land goes in the trick book.`), this.tabs(Object.keys(T), tab), T[tab]());
  }
  pause() {
    const A = this.app, g = A.game; const L = LOCATIONS[g.spec.custom ? '' : g.spec.base.loc], fact = (a, b) => h('div', {}, h('span', {}, a), h('b.num', {}, b)), at = g.here; return h('.pause.ink', {}, big(g.spec.name), h('.bar', {}, this.list([
      ['Resume', null, () => A.resume()], A.room.entry(), A.testing && ['Back to the editor', null, () => A.edit(null)], A.les && ['Leave lesson', null, () => { A.endLesson(); A.resume(); }], !A.les && ['Mountain map', 'Pick a spawn point or start anywhere', () => { A.resume(); A.map.open(); }],
      A.scout.can && !g.T.ox && !g.T.oz && !A.les && ['Look at the face', 'From below or from the air. Mark your line, see the ones you rode', () => { A.resume(); A.scout.open(); }], A.scout.tr && ['Freeride tour', 'The stops and the table', () => this.open('tour')], !A.les && ['Save spawn point here', null, () => { A.resume(); A.spawnHere(); }], !A.les && !A.testing && g.runs.length > 1 && ['Switch event', g.run.name, () => this.events(g.spec.base.loc, true)], [g.run ? 'Go to the start' : 'Go to the top', null, () => { A.resume(); g.drop(g.spawn); }], g.repLen > .6 && ['Watch replay', null, () => A.replay()],
      g.spec.park && ['Start a line', 'Pick a spot or rail line', () => this.parkLines()],
      g.spec.park && (!A.room.on || A.room.hosting) && ['Famous spots', 'Change spot or time of day', () => this.open('parks')],
      !A.testing && !g.spec.park && ['Edit this mountain', null, () => A.edit(g.spec.custom ? g.spec : A.fork(g.spec))], A.worked && ['Clear my digging', null, () => this.dialog('Remove everything you shovelled here?', h('p', {}, 'The snow goes back to how it was. Your spawn points stay.'), [['Keep it'], ['Remove', () => { A.clearWork(); }, 'danger']])], ['Weather', g.wx.text, () => this.dialog('Weather', this.weather(), [['Done']])], ['Learn to ride', null, () => this.open('learn')], ['Rider and board', null, () => this.open('rider')], ['Settings', null, () => this.open('settings')], ['Quit to menu', null, () => A.quit()]]), h('.facts', {}, L && fact('Region', L.region.split(',')[0]), g.run && fact('Event', g.run.name), fact('Height', metres(Math.round(g.T.height(at.x, at.z)))), L && fact('Below you', metres(Math.max(0, Math.round(g.T.height(at.x, at.z) - L.elev[1])))), g.spawns.length > 0 && fact('Spawn points', String(g.spawns.length)), A.scout.facts(fact))), h('.foot', {}, this.hint([['a', 'Select'], ['back', 'Resume']], true)));
  }
}
