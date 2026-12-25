// Menus. Plain DOM over the live scene, fully usable with a controller, a keyboard or a mouse.
import { KINDS } from './weather.js'; import { LOCATIONS, LEVELS, TEMPLATES, SETS, locSpec } from './world.js'; import { runsOf } from './venues.js'; import { PRESETS } from './render/engine.js'; import { BOARDS } from './render/riderMesh.js'; import { OUTFITS, PACKS, TOPS, HEADS, HANDS, PATS, MASKS, SIZES, CUTS, sizes, wearing } from './render/clothes.js'; import { GRABS, GRABS2, defaultSetup } from './physics.js';
import { LESSONS } from './lessons.js'; import { PROFILES } from './profiles.js'; import { mountains, decode, copy, saveOpt } from './store.js'; import { controlsPage } from './controls.js'; import { VIEWS } from './camera.js';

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
export function rich(input, text) { return text.split(/(\{\w+\})/).filter(Boolean).map(s => { const m = /^\{(\w+)\}$/.exec(s); return m ? h('kbd', { 'data-g': m[1] }, input.glyph(m[1]) || m[1]) : s; }); }
export const relabel = input => { for (const k of document.querySelectorAll('[data-g]')) k.textContent = input.glyph(k.dataset.g); };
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
const strip = p => { const lo = Math.min(...p), hi = Math.max(...p), pts = p.map((v, i) => `${(i / (p.length - 1) * 100).toFixed(1)},${(50 - (v - lo) / (hi - lo) * 44).toFixed(1)}`).join(' '); return svg(`<svg viewBox="0 0 100 54" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`); };
const metres = v => v.toLocaleString('en') + ' m';

export class UI {
  constructor(app) {
    this.app = app; this.root = document.getElementById('ui'); this.stack = []; this.modal = null; const inp = app.input;
    addEventListener('keydown', e => { if ((this.active || app.editor?.uiFocus) && /^Arrow/.test(e.code) && !inp.isTyping(e.target)) e.preventDefault(); if (/^(Arrow|Tab|Enter)/.test(e.code) && (this.active || app.editor?.uiFocus)) document.body.classList.add('nav-on'); });
    addEventListener('mousedown', () => document.body.classList.remove('nav-on'));
    inp.still = () => { const s = this.stack.at(-1); return s?.name === 'settings' && s.arg === 'Controls'; }; // where the sticks are being tried they do not move the menu
    inp.onKind = k => { relabel(inp); if (k !== 'key') { document.body.classList.add('nav-on'); if (this.active) this.ensure(); } };
  }
  get active() { return this.modal || this.stack.at(-1)?.el; }

  // ---- navigation
  open(name, arg) { const el = this[name](arg); el.classList.add('screen'); if (this.stack.length) this.stack.at(-1).el.hidden = true; this.stack.push({ name, arg, el }); this.root.append(el); this.focus(null); this.app.screen?.(name); return el; }
  refresh() { const s = this.stack.at(-1); if (!s) return; const top = s.el.scrollTop, i = this.items().indexOf(this.f), el = this[s.name](s.arg); el.classList.add('screen'); s.el.replaceWith(el); s.el = el; el.scrollTop = top; const it = this.items(); this.focus(it[Math.min(Math.max(0, i), it.length - 1)] || null, true); }
  back() {
    if (this.modal) { this.modal.remove(); this.modal = null; this.app.audio.tick(); this.focus(this.prevF?.isConnected ? this.prevF : null, true); return; }
    const s = this.stack.at(-1); if (!s) return; if (this.stack.length === 1) { this.app.backFrom(s.name); return; }
    this.stack.pop(); s.el.remove(); const t = this.stack.at(-1); t.el.hidden = false; this.fpsTick = this.late = null; this.app.audio.tick(); this.refresh(); this.app.screen?.(t.name);
  }
  clear() { for (const s of this.stack) s.el.remove(); this.stack = []; this.modal?.remove(); this.modal = null; this.f = null; this.fpsTick = this.late = null; document.activeElement?.blur?.(); }
  items(root = this.active) { return root ? [...root.querySelectorAll('button:not([disabled]):not([tabindex="-1"]), input, textarea, .pick')].filter(e => e.getClientRects().length) : []; }
  focus(el, quiet) { this.f?.classList?.remove('f'); this.f = el; if (!el) { if (document.body.classList.contains('nav-on') && this.active) this.ensure(); return; } el.classList.add('f'); el.focus({ preventScroll: true }); if (document.body.classList.contains('nav-on')) el.scrollIntoView({ block: 'nearest' }); if (!quiet) this.app.audio.tick(); }
  ensure() { if (this.f?.isConnected && this.active?.contains(this.f)) return; const el = this.active?.querySelector('[data-first]') || this.items()[0]; if (el) this.focus(el, true); }
  move(dir, root) {
    const L = this.items(root); if (!L.length) return; const cur = L.includes(document.activeElement) ? document.activeElement : this.f; if (!L.includes(cur)) { this.focus(L[0]); return; } if (this.f !== cur) { this.f?.classList.remove('f'); this.f = cur; } const horiz = dir === 'left' || dir === 'right', sg = dir === 'right' || dir === 'down' ? 1 : -1;
    if (horiz && cur.classList.contains('pick')) { cur.go(sg); this.app.audio.tick(); return; }
    if (horiz && cur.type === 'range') { const st = +cur.step || 1, n = Math.max(1, Math.round((cur.max - cur.min) / st / 24)); cur.value = +cur.value + sg * st * n; cur.dispatchEvent(new Event('input')); cur.dispatchEvent(new Event('change')); return; }
    const a = cur.getBoundingClientRect(); let best = null, bs = 1e9;
    for (const e of L) {
      if (e === cur) continue; const b = e.getBoundingClientRect(), d = horiz ? (sg > 0 ? b.left - a.right : a.left - b.right) : (sg > 0 ? b.top - a.bottom : a.top - b.bottom); if (d < -8) continue;
      const o = horiz ? Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)) : Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)), c = horiz ? Math.abs(a.top - b.top) : Math.abs(a.left - b.left), s = Math.max(0, d) + o * (horiz ? 4 : 1.6) + c * .08; if (s < bs) { bs = s; best = e; }
    }
    if (best) this.focus(best);
  }
  update(dt) { // every frame while a screen or dialog is open
    const inp = this.app.input, N = inp.navv; for (const d of ['up', 'down', 'left', 'right']) if (N[d] && !inp.isTyping(document.activeElement)) { document.body.classList.add('nav-on'); this.move(d); }
    const a = inp.take('a'), b = inp.take('b'), m = inp.take('menu'); if (a && inp.kind !== 'key') { const e = document.activeElement; if (this.active?.contains(e) && e !== this.active) { if (e.classList.contains('pick')) e.go(1); else e.click(); } else this.ensure(); }
    if (b || m) { if (this.stack.at(-1)?.name === 'home' && !this.modal) return; this.back(); } this.fpsTick?.(dt);
  }

  // ---- small pieces
  toast(t, ms = 2800) { this.tst?.remove(); this.tst = h('.toast', { role: 'status' }, t); this.root.append(this.tst); clearTimeout(this.tt); this.tt = setTimeout(() => this.tst.remove(), ms); }
  dialog(title, body, buttons) {
    if (this.modal) this.modal.remove(); else this.prevF = this.f; let m; const d = h('div', {}, h('h3', {}, title), body, h('.row', {}, buttons.map(([t, f, c], i) => h('button.btn' + (c ? '.' + c : ''), { onclick: async () => { if (await f?.() !== false && this.modal === m) this.back(); }, 'data-first': i ? null : '' }, t))));
    m = h('.modal', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, d); this.modal = m; this.root.append(m); this.f = null; this.focus(body?.querySelector?.('input,textarea') || d.querySelector('[data-first]'), true); return m;
  }
  hint(list) { return h('.hint', {}, list.map(([g, t]) => h('span', {}, rich(this.app.input, `{${g}} `), t))); }
  header(title, sub) { return [big(title), h('.bar', {}, h('div', {}, sub && (typeof sub === 'string' ? h('p', {}, sub) : sub)), h('button.btn', { onclick: () => this.back() }, 'Back'))]; }
  list(items) { return h('.menu', {}, items.filter(Boolean).map(([t, s, f], i) => h('button', { onclick: () => { this.app.audio.start(); f(); }, 'data-first': i ? null : '', 'data-n': i + 1, 'data-tip': s || null }, t, s && h('small', {}, s)))); }
  page(...kids) { return h('.page', {}, h('.in', {}, kids)); }
  tabs(names, cur) { return h('.tabs', { role: 'tablist' }, names.map(t => h('button', { role: 'tab', className: t === cur ? 'on' : '', 'aria-selected': String(t === cur), onclick: () => this.swap(t) }, t))); }
  swap(arg) { const s = this.stack.at(-1); s.arg = arg; const tab = this.f?.getAttribute?.('role') === 'tab' || document.activeElement?.getAttribute('role') === 'tab'; this.refresh(); if (tab) this.focus(this.active.querySelector('[role=tab][aria-selected=true]'), true); }

  // ---- screens
  // a line at the foot of the column that explains whatever is in focus or under the pointer
  tip(root, rest = '') { const p = h('p', { 'aria-live': 'polite' }, rest), on = e => { const t = e.target.closest?.('[data-tip]')?.dataset.tip; p.textContent = t || rest; }; root.addEventListener('focusin', on); root.addEventListener('mouseover', on); return p; }
  home() {
    const A = this.app, S = A.game.spec, cur = S?.custom ? null : A.opt.last, n = Object.values(A.opt.lessons).filter(Boolean).length, cap = h('.cap'), index = h('.index');
    const say = id => { const L = LOCATIONS[id]; cap.replaceChildren(...L ? [h('b', {}, L.name), h('span', {}, L.region), h('span.num', {}, `${metres(L.elev[0])} to ${metres(L.elev[1])}`)] : [h('b', {}, S.name), h('span', {}, 'Your mountain')]); }; say(cur);
    index.append(this.list([
      ['Drop in', S?.custom ? S.name : `${LOCATIONS[cur].name}, ${LOCATIONS[cur].region}`, () => A.ride()],
      ['Choose a mountain', `${Object.keys(LOCATIONS).length} real places, from park laps to Olympic courses`, () => this.open('locations')],
      ['Build a mountain', 'Shape terrain, place jumps and rails, share it', () => this.open('build')],
      ['Learn to ride', n ? `${n} of ${LESSONS.length} lessons done` : `${LESSONS.length} short lessons, the controls and the trick book`, () => this.open('learn')],
      ['Rider and board', 'Clothes, fit, stance and how the board feels', () => this.open('rider')], ['Settings', 'Graphics, weather, controls and sound', () => this.open('settings')]]), h('.note', {}, this.tip(index, 'Real mountains, real weight. Two sticks: one leans, one winds up the spin.'), this.hint([['a', 'Select']])));
    const stage = h('.stage', {}, split('Side', cap, 'cut', 1.55), h('.thumbs', {}, Object.entries(LOCATIONS).map(([id, L]) => h('button' + (id === cur ? '.on' : ''), { 'aria-label': L.name, style: { backgroundImage: `url("./assets/img/${id}.webp")` }, onclick: () => { A.audio.start(); this.events(id); }, onfocus: () => say(id), onmouseenter: () => say(id), onblur: () => say(cur), onmouseleave: () => say(cur) }))));
    // the title is white on a dark sky and black on a bright one, so look at the picture now and then
    let next = 0; this.late = () => { const t = performance.now(); if (t < next || !stage.isConnected || !stage.clientWidth) return; next = t + 300; const s = A.game.e.luma(stage.getBoundingClientRect().left / innerWidth, 0, 1, stage.firstChild.offsetHeight * 1.2 / innerHeight); if (s >= 0) stage.classList.toggle('day', s > (stage.classList.contains('day') ? .5 : .57)); };
    return h('.home', {}, index, stage);
  }
  locations() {
    const A = this.app, pv = h('.pv'), first = A.game.spec?.custom ? 'mammoth' : A.opt.last; let shown = null, n = 0;
    const show = id => { if (id === shown) return; shown = id; const L = LOCATIONS[id]; pv.replaceChildren(h('.pic', { style: { backgroundImage: `url("./assets/img/${id}.webp")` } }), big(L.name, 'h2'), h('p', {}, L.blurb), runsOf(L).length > 1 && h('p.evs', {}, runsOf(L).map(r => r.name).join(', ')) || '', PROFILES[id] || L.profile ? strip(PROFILES[id] || L.profile) : ''); }; show(first);
    return this.page(this.header('Mountains', 'The terrain comes from survey elevation data of each place. Contest courses follow published sizes and layouts where we could find them.'), h('.places', {}, h('.tb', {}, SETS.map(([set, title], i) => [h('.lset', {}, h('span', {}, title), ...(i ? [] : ['Top', 'Drop', 'Events']).map(t => h('span', {}, t))), Object.entries(LOCATIONS).filter(q => q[1].set === set).map(([id, L]) => h('button.loc', { onclick: () => this.events(id), onfocus: () => show(id), onmouseenter: () => show(id), 'aria-label': L.name, 'data-first': id === first ? '' : null }, h('span.no.num', {}, String(++n)), h('b', {}, L.name), h('span', {}, L.region), h('span.gr', {}, h('i.pist.p' + L.level), LEVELS[L.level]), h('span.num', {}, metres(L.elev[0])), h('span.num', {}, metres(L.elev[0] - L.elev[1])), h('span.num', {}, String(runsOf(L).length || ''))))])), pv));
  }
  // pick an event at a venue; places with a single run start straight away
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
      sec('Templates', TEMPLATES.map(t => item(t.name, t.blurb, b('Build', () => A.edit({ ...t.spec(), name: t.name === 'Blank slope' ? 'My mountain' : 'My ' + t.name.toLowerCase(), custom: true }))))),
      h('.rh', {}, 'Real terrain, your own copy'), h('.list.two', {}, Object.entries(LOCATIONS).map(([id, L]) => item(L.name, L.region, b('Build here', () => A.edit(A.fork(locSpec(id))))))),
      h('.rh', {}, 'Got a code from someone?'), h('div', { style: { display: 'grid', gap: '1rem', marginTop: '1rem', maxWidth: '56rem' } }, code, h('.row', {}, h('button.btn', { onclick: act(async () => { const s = await decode(code.value); if (!await mountains.save(s)) throw new Error('There is no room left in this browser. Delete a mountain and try again.'); this.refresh(); this.toast(s.name + ' added to your mountains.'); }) }, 'Add to my mountains'))));
  }
  showCode(c) { this.dialog('Mountain code', h('textarea', { value: c, readOnly: true, onfocus: e => e.target.select() }), [['Close']]); }
  rider() {
    const A = this.app, o = A.opt.setup, sync = () => { A.game.setup(); saveOpt(A.opt); }, set = k => v => { o[k] = v; sync(); }, S = (k, label, small, min, max, step, fmt) => row(label, small, slider(() => o[k] ?? defaultSetup[k], set(k), min, max, step, fmt)), pct = v => Math.round(v * 100) + '%';
    const PAL = [null, '#b8321d', '#c98a1e', '#d6c23a', '#3f6b2f', '#1f4a40', '#2c6f8f', '#24405f', '#5b3a8c', '#a8456b', '#e4e1d8', '#7a7f86', '#3b2d24', '#17181b'], NM = ['From outfit', 'Rust', 'Ochre', 'Yellow', 'Moss', 'Spruce', 'Lake', 'Navy', 'Purple', 'Berry', 'Off-white', 'Grey', 'Brown', 'Black'];
    const tint = i => pick(() => o.tint?.[i] ?? null, v => { o.tint = { ...(o.tint || {}), [i]: v }; const c = [...OUTFITS[o.outfit].c]; for (const k in o.tint) if (o.tint[k]) c[k] = o.tint[k]; o.colors = Object.values(o.tint).some(Boolean) ? c : null; sync(); }, PAL.map((c, i) => [c, c ? [sw(c), ' ' + NM[i]] : NM[0]])), jacket = tint(0), pants = tint(1), part = (k, names) => pick(() => wearing(o)[k], v => { o.wear = { ...(o.wear || {}), [k]: v }; sync(); }, names.map((n, i) => [i, n])), top = part('top', TOPS), head = part('head', HEADS), hands = part('hands', HANDS), pat = part('pat', PATS), pack = part('pack', PACKS), mask = part('mask', MASKS);
    const same = c => SIZES.every(([k]) => Math.abs(sizes(o)[k] - c[k]) < .005), cut = pick(() => CUTS.findIndex(c => same(c[1])), i => { o.size = { ...CUTS[i][1] }; sync(); for (const b of bars) b.sync(); }, CUTS.map((c, i) => [i, c[0]])), bars = SIZES.map(([k, , a, b]) => slider(() => sizes(o)[k], v => { o.size = { ...sizes(o), [k]: v }; cut.sync(); clearTimeout(this.szT); this.szT = setTimeout(sync, 40); }, 0, 1, .01, v => v < .04 ? a : v > .96 ? b : Math.round(v * 100) + '%'));
    const box = h('.index'); box.append(...this.header('Rider', null), h('div', {},
      sec('Fit', row('Outfit', null, pick(() => o.outfit, v => { o.colors = null; o.tint = null; o.wear = null; o.outfit = v; sync(); for (const c of [jacket, pants, top, head, hands, pat, pack, mask]) c.sync(); }, OUTFITS.map((f, i) => [i, [sw(f.c[0]), sw(f.c[1]), ' ' + f.name]]))), row('Cut', 'Sets the four sliders below', cut), ...SIZES.map(([, name], i) => row(name, null, bars[i]))), sec('Clothes', row('Top', null, top), row('Pattern', null, pat), row('Jacket', null, jacket), row('Pants', null, pants), row('Head', 'Contests always use a helmet', head), row('Neck warmer', null, mask), row('Hands', null, hands), row('Pack', 'Left at the start in contests', pack)),
      sec('Board', row('Stance', 'Regular leads with the left foot, goofy with the right', pick(() => o.goofy, set('goofy'), [[false, 'Regular'], [true, 'Goofy']])), row('Style', 'How the rider stands. Rides the same', pick(() => o.style || 0, set('style'), [[0, 'Relaxed'], [1, 'Aggressive'], [2, 'Technical']])), row('Graphic', null, pick(() => o.boardGfx, set('boardGfx'), BOARDS.map((b, i) => [i, [sw(b.a), sw(b.b), ' ' + b.name]]))),
      S('flex', 'Flex', 'Soft presses easily. Stiff pops harder.', 0, 1, .05, v => v < .3 ? 'Soft' : v < .65 ? 'Medium' : 'Stiff'), S('sidecut', 'Sidecut radius', 'Shorter turns tighter', 6, 11, .1, v => v.toFixed(1) + ' m'), S('edge', 'Edge sharpness', 'Holds better on ice', 0, 1, .05, pct), S('wax', 'Wax', 'More glide', 0, 1, .05, pct), S('angF', 'Front binding', null, -6, 30, 1, v => v + '°'), S('angB', 'Back binding', null, -24, 15, 1, v => v + '°')))); box.querySelector('.bar > div').append(this.tip(box, 'Clothes do not change how the board rides.')); return h('.home.rd', {}, box, h('.stage'));
  }
  weather(done) {
    const A = this.app, g = A.game, o = A.opt, now = h('p.dim.num', { style: { padding: '0 0 .5em' } }), tell = () => { now.textContent = `Now: ${g.wx.text}.`; };
    const p = pick(() => o.weather, v => { g.setWeather(v); saveOpt(o); tell(); }, [['live', 'Changes by itself'], ['place', 'Typical for the place'], ...Object.entries(KINDS).map(([k, w]) => [k, w.name])]); tell(); return h('div', {}, p, now);
  }
  settings(tab = 'Graphics') {
    const A = this.app, o = A.opt, gx = o.gfx, syncs = [], q = k => gx.custom[k] ?? PRESETS[gx.preset][k], put = (ob, k, f) => v => { ob[k] = v; f?.(); saveOpt(o); }, gq = () => { A.game.quality(); saveOpt(o); for (const s of syncs) s.sync(); }, pct = v => Math.round(v * 100) + '%', hud = () => A.hud.apply();
    const cust = (label, small, k, opts) => { const c = pick(() => q(k[0]), v => { const m = opts.find(x => x[0] === v)[2]; k.forEach((n, i) => { gx.custom[n] = m ? m[i] : v; }); gq(); }, opts); syncs.push(c); return row(label, small, c); };
    let info = null; const T = {
      Graphics: () => {
        const live = h('p.num', {}, A.gpuName); this.fpsTick = () => { const n = performance.now(); if (n - (this.ft0 || 0) < 400 || !live.isConnected) return; this.ft0 = n; const e = A.game.e; live.textContent = `${Math.round(1000 / Math.max(1, A.frameMs))} fps at ${e.w} × ${e.h}. ${A.gpuName}`; }; info = live;
        const pr = pick(() => gx.preset, v => { gx.preset = v; gx.custom = {}; gx.tuned = true; gq(); }, Object.entries(PRESETS).map(([k, p]) => [k, p.label])); syncs.push(pr);
        return [row('Quality', 'Low suits integrated graphics. Ultra wants a recent gaming card.', pr), row('Dynamic resolution', 'Lowers resolution briefly when the frame rate drops', pick(() => gx.dynamic, v => { gx.dynamic = v; if (!v) A.game.e.dyn = 1; gq(); }, ONOFF)),
          row('Target frame rate', null, pick(() => gx.target, put(gx, 'target'), [30, 60, 90, 120, 144, 165, 240].map(n => [n, n + ' fps']))), row('Limit to target', 'Saves power and heat', pick(() => gx.cap, put(gx, 'cap'), ONOFF)),
          cust('Resolution', null, ['scale'], [[.5, '50%'], [.6, '60%'], [.7, '70%'], [.85, '85%'], [1, '100%']]), cust('Shadows', null, ['shadow', 'cascades', 'taps'], [[1024, 'Low', [1024, 2, 4]], [1536, 'Medium', [1536, 3, 4]], [2048, 'High', [2048, 3, 8]], [3072, 'Ultra', [3072, 4, 8]]]),
          cust('Indirect light detail', 'Fine bounce light and contact shading. Bounce light from the snow itself is always on.', ['ssgi'], [[0, 'Off'], [8, 'High'], [14, 'Ultra']]), cust('Terrain detail', null, ['lod', 'leaf'], [[1.7, 'Low', [1.7, 16]], [2.1, 'Medium', [2.1, 16]], [2.6, 'High', [2.6, 16]], [3.4, 'Ultra', [3.4, 8]]]),
          cust('Trees', 'How far away trees keep full detail', ['trees'], [[.45, 'Low'], [.7, 'Medium'], [1, 'High'], [1.5, 'Ultra']]), cust('Snow particles', null, ['particles'], [[0, 'Off'], [.3, 'Low'], [.6, 'Medium'], [1, 'High'], [1.6, 'Ultra']]), cust('Anti-aliasing', 'MSAA keeps fast outlines clean, with or without upscaling', ['msaa'], [[0, 'Basic'], [4, 'MSAA 4×']]), cust('Snow sparkle', null, ['glints'], ONOFF.map(([v, l]) => [+v, l])),
          cust('Upscaling', 'Draws fewer pixels and rebuilds the full picture. Native draws them all.', ['up'], [[0, 'Off'], [1, 'Native'], [.77, 'Ultra quality'], [.67, 'Quality'], [.58, 'Balanced'], [.5, 'Performance']]), /* image settings go on this line */
          /* light settings go on this line */
          /* snow settings go on this line */
          /* world settings go on this line */
          /* rider settings go on this line */
          row('Motion blur', null, pick(() => gx.blur, put(gx, 'blur', () => A.game.quality()), ONOFF)), row('Brightness', null, slider(() => gx.exposure, put(gx, 'exposure', () => { A.game.e.expBias = gx.exposure; }), -1, 1, .05, v => (v > 0 ? '+' : '') + v.toFixed(2)))];
      },
      Riding: () => [row('Weather', 'Clouds, wind, fog and snowfall. New snow slows you a little and softens landings.', this.weather()), row('Assists', { chill: 'Your throw picks the trick, and the rider finishes it. Bad edges and rough timing are forgiven.', standard: 'Your throw picks the trick, and the rider helps it land. Edges can catch at speed.', sim: 'What you throw is what you get. Timing, tucking and landing straight are up to you.' }[o.assist], pick(() => o.assist, v => { o.assist = v; A.game.setup(); saveOpt(o); setTimeout(() => this.refresh()); }, [['chill', 'Chill'], ['standard', 'Standard'], ['sim', 'Simulation']])),
        row('Snow slides', { auto: 'Sluffs on chill and standard, slabs on simulation.', off: 'Snow stays put.', loose: 'Steep turns shed loose snow.', real: 'Loose sluffs and wind slabs can break on steep faces.' }[o.slides || 'auto'], pick(() => o.slides || 'auto', v => { o.slides = v; A.game.setup(); saveOpt(o); setTimeout(() => this.refresh()); }, [['auto', 'Follow assists'], ['off', 'Off'], ['loose', 'Sluffs only'], ['real', 'Avalanches']])),
        ...[['spin', 'Spins and flips', 'How exact the throw and its timing have to be'], ['rail', 'Rails', 'How much the jump aims for the rail, and how hard it is to stay on']].map(([k, n, t]) => row(n, t, pick(() => o.help[k], v => { o.help[k] = v; A.game.setup(); saveOpt(o); }, [['same', 'Same as assists'], ['chill', 'Chill'], ['standard', 'Standard'], ['sim', 'Simulation']]))),
        row('Trick readout', null, pick(() => o.hud.trick, put(o.hud, 'trick', hud), [['full', 'Name and breakdown'], ['name', 'Name only'], ['off', 'Off']])), row('Stick review', 'What your sticks did beside a clean version, after a jump or a rail', pick(() => o.hud.review, put(o.hud, 'review', hud), [['always', 'After every try'], ['faults', 'When something was off'], ['lessons', 'In lessons only'], ['off', 'Off']])), row('Stick display', 'Shows what each stick is doing and the current grab', pick(() => o.hud.sticks, put(o.hud, 'sticks', hud), ONOFF)), row('Speed', null, pick(() => o.hud.speed, put(o.hud, 'speed', hud), ONOFF)), row('Run profile', 'The line that shows where you are on the mountain', pick(() => o.hud.map, put(o.hud, 'map', hud), ONOFF))],
      Controls: () => [...controlsPage(this), h('.sect', {}, this.controls())],
      Camera: () => { const c = o.cam, times = v => v ? pct(v) : 'Off'; return [row('Camera', 'You can change it while you ride, too', pick(() => o.view, v => { o.view = A.game.cam.view = v; A.game.cam.snap = true; saveOpt(o); }, VIEWS.map((v, i) => [i, v.name]))), row('Distance', 'How far behind you it rides', slider(() => c.dist, put(c, 'dist'), .8, 1.7, .05, pct)), row('Height', null, slider(() => c.height, put(c, 'height'), -.3, 1, .05, v => Math.abs(v) < .01 ? 'Normal' : (v > 0 ? '+' : '') + v.toFixed(2) + ' m')), row('Shake', 'Hand movement, rough snow and landings. Turn it down if the picture makes you uneasy.', slider(() => c.shake, put(c, 'shake'), 0, 1.5, .05, times)), row('Lean in turns', 'How much the horizon tips with you', slider(() => c.roll, put(c, 'roll'), 0, 2, .05, times)), row('Field of view', null, slider(() => gx.fov, put(gx, 'fov', () => { A.game.cam.fovK = gx.fov; }), .8, 1.3, .01, pct))]; },
      Sound: () => [['volume', 'Volume'], ['board', 'Board', 'Snow, rails, landings and the snowmobile'], ['wind', 'Wind', 'The air in your ears'], ['around', 'Surroundings', 'Trees, birds, lifts and the crowd'], ['ui', 'Interface', 'Clicks in the menus']].map(([k, n, t]) => row(n, t || null, slider(() => o.audio[k] ?? .8, put(o.audio, k, () => A.audio.volume()), 0, 1, .02, pct))),
      Credits: () => [h('.sect', { style: { display: 'grid', gap: '1em' } }, ['Elevation: Terrain Tiles on AWS (Mapzen), with data from USGS 3DEP and SRTM, NRCan CDEM, EU-DEM and others. The terrain was resampled for this game and fine detail was added.', 'Rock, snow and branch textures: Poly Haven, CC0.', 'Rider head and body: Microsoft Rocketbox, MIT licence. The clothes were cut and draped for this game.', 'Rendering library: three.js, MIT licence. Typeface: TeX Gyre Heros by GUST, GUST Font Licence.', 'Sound: made while you ride. Its textures and small noises were measured and cut from field recordings that their makers gave to the public domain (CC0) on Freesound. They are listed in assets/sound/README.txt.', 'Mountain names describe the places the elevation data covers. This game is not affiliated with or endorsed by any resort.', 'Contest courses are our own reconstructions. Lengths, drops and pipe sizes follow published figures where we found them. Feature positions, and the exact lines at Baldface, Jackson Hole and Revelstoke, are approximate. Not affiliated with or endorsed by Red Bull, the Natural Selection Tour, X Games, the IOC or any organising committee.'].map(t => h('p', {}, t)))],
    };
    this.fpsTick = null; const rows = T[tab](); return this.page(this.header('Settings', info), this.tabs(Object.keys(T), tab), h('.cols', {}, rows));
  }
  controls() {
    const R = [['ls', 'Your feet and the board. Lean and carve. Forward or back presses the nose or tail; throw your shoulders as you press to butter round. Forward from a standstill pushes along. On a rail, left and right lean and balance your weight (or lean off early), and up or down presses and shifts contact between nose and tail.', 'Leans a spin or flip that is already turning. Above a rail, tilts the board across if you did not throw a spin, and up or down places nose or tail contact.'], ['rs', 'Your shoulders. Wind up to one side, then throw to the other as you leave the lip or jump onto a rail. Sideways spins. Up then down is a backflip, down then up is a frontflip, and a diagonal goes off axis. On a rail, rotates your shoulders for style or winds up to spin off when you pop.', 'A throw just after the lip still counts. After that it only twists you a little. With a grab button held it picks the grab. Once the hand is on the board it bones it out: up for the front leg, down for the back leg, sideways to turn the board across.'], ['rt', 'Compress, then let go to ollie or pop off a rail. Let go out of a nose press to nollie. The deeper you load, the higher you go. You have to pop to get onto a rail.', 'Tuck to turn faster. A full flip held in a tuck goes round twice. Let go to open up and land.'], ['lt', 'Slide sideways to brake. Lean chooses the side.', ''], ['rb', '', 'Grab. The right stick picks which one.'], ['lb', '', 'Second set of eight grabs.']];
    return h('div', {}, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'On snow and rails'), h('th', {}, 'In the air'))), h('tbody', {}, R.map(([g, a, b]) => h('tr', {}, h('td', {}, rich(this.app.input, `{${g}}`)), h('td', {}, a), h('td', {}, b))))), h('div', { style: { marginTop: '1.4rem' } }, this.hint([['y', 'Back to spawn point'], ['up', 'Save spawn point'], ['down', 'Mountain map'], ['right', 'Change camera'], ['x', 'Step off or strap in'], ['view', 'Replay'], ['menu', 'Pause']])),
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
      ['Resume', null, () => A.resume()], A.testing && ['Back to the editor', null, () => A.edit(null)], A.les && ['Leave lesson', null, () => { A.endLesson(); A.resume(); }], !A.les && ['Mountain map', 'Pick a spawn point or start anywhere', () => { A.resume(); A.map.open(); }],
      A.scout.can && !A.les && ['Look at the face', 'From below or from the air. Mark your line, see the ones you rode', () => { A.resume(); A.scout.open(); }], !A.les && ['Save spawn point here', null, () => { A.resume(); A.spawnHere(); }], !A.les && !A.testing && g.runs.length > 1 && ['Switch event', g.run.name, () => this.events(g.spec.base.loc, true)], [g.run ? 'Go to the start' : 'Go to the top', null, () => { A.resume(); g.drop(g.spawn); }], g.repLen > .6 && ['Watch replay', null, () => A.replay()],
      !A.testing && ['Edit this mountain', null, () => A.edit(g.spec.custom ? g.spec : A.fork(g.spec))], A.worked && ['Clear my digging', null, () => this.dialog('Remove everything you shovelled here?', h('p', {}, 'The snow goes back to how it was. Your spawn points stay.'), [['Keep it'], ['Remove', () => { A.clearWork(); }, 'danger']])], ['Weather', g.wx.text, () => this.dialog('Weather', this.weather(), [['Done']])], ['Learn to ride', null, () => this.open('learn')], ['Rider and board', null, () => this.open('rider')], ['Settings', null, () => this.open('settings')], ['Quit to menu', null, () => A.quit()]]), h('.facts', {}, L && fact('Region', L.region.split(',')[0]), g.run && fact('Event', g.run.name), fact('Height', metres(Math.round(g.T.height(at.x, at.z)))), L && fact('Below you', metres(Math.max(0, Math.round(g.T.height(at.x, at.z) - L.elev[1])))), g.spawns.length > 0 && fact('Spawn points', String(g.spawns.length)), A.scout.facts(fact))));
  }
}
