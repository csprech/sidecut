// Gamepad (Xbox, PlayStation, Switch) and keyboard. Both feed the same twin-stick model: the left stick is the feet, the right stick the shoulders.
import { clamp } from './util.js'; import { FEET, ARMS, radial, trigger, leg, Drift, Sampler } from './stick.js'; import { Haptics } from './haptics.js';
export const BTN = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'view', 'menu', 'l3', 'r3', 'up', 'down', 'left', 'right'];
const KEYS = { KeyR: 'y', KeyT: 'down', KeyG: 'up', KeyC: 'right', KeyV: 'view', Escape: 'menu', KeyP: 'menu', Enter: 'a', Backspace: 'b', KeyB: 'b' }; // what keys do in the menus and the editor
const FIXED = { Escape: 'menu', KeyP: 'menu', Enter: 'a', Backspace: 'b', KeyB: 'b', KeyG: 'up' }; // and these always work while riding, unless you put something else on them
export const KEYB = { fu: 'KeyW', fd: 'KeyS', fl: 'KeyA', fr: 'KeyD', su: 'ArrowUp', sd: 'ArrowDown', sl: 'ArrowLeft', sr: 'ArrowRight', rt: 'Space', lt: 'ShiftLeft', rb: 'KeyE', lb: 'KeyQ', a: 'KeyF', x: 'KeyX', y: 'KeyR', up: 'KeyM', down: 'KeyT', right: 'KeyC', view: 'KeyV' };
const ACT = new Set(['a', 'x', 'y', 'up', 'down', 'right', 'view']);
export const LEFTY = { lt: 7, rt: 6, lb: 5, rb: 4 }; // left-handed: the sticks change places, and so do the triggers and bumpers
export const GLYPH = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', view: 'View', menu: 'Menu', ls: 'LS', rs: 'RS', up: 'D-pad up', down: 'D-pad down', left: 'D-pad left', right: 'D-pad right', l3: 'LS press', r3: 'RS press' },
  ps: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', view: 'Create', menu: 'Options', ls: 'LS', rs: 'RS', up: 'D-pad up', down: 'D-pad down', left: 'D-pad left', right: 'D-pad right', l3: 'L3', r3: 'R3' },
  switch: { a: 'B', b: 'A', x: 'Y', y: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', view: '−', menu: '+', ls: 'LS', rs: 'RS', up: 'D-pad up', down: 'D-pad down', left: 'D-pad left', right: 'D-pad right', l3: 'LS press', r3: 'RS press' },
  key: { a: 'Enter', b: 'B', x: 'X', y: 'R', lb: 'Q', rb: 'E', lt: 'Shift', rt: 'Space', view: 'V', menu: 'Esc', ls: 'W A S D', rs: 'Arrow keys', up: 'M', down: 'T', left: 'C', right: 'C', l3: 'F', r3: 'F' },
};
// put action n on a button or a key. If something else sat there, the two change places
export const bindPad = (o, n, i) => { const at = q => o.map[q] ?? BTN.indexOf(q), was = at(n), other = BTN.find(q => q !== n && at(q) === i), m = { ...o.map, [n]: i }; if (other) m[other] = was; for (const q in m) if (m[q] === BTN.indexOf(q)) delete m[q]; o.map = m; };
export const bindKey = (o, n, c) => { const at = q => o.keys[q] || KEYB[q], was = at(n), other = Object.keys(KEYB).find(q => q !== n && at(q) === c), m = { ...o.keys, [n]: c }; if (other) m[other] = was; for (const q in m) if (m[q] === KEYB[q]) delete m[q]; o.keys = m; };
// saving a spawn point was D-pad up and the map was down. They changed places: whoever had put either somewhere else finds it where they left it
export const turnDpad = o => {
  const m = { ...o.map }, k = { ...o.keys }, own = 'up' in m || 'down' in m, was = [m.up ?? 12, m.down ?? 13], K = [k.up, k.down]; delete k.up; delete k.down; if (K[0]) k.down = K[0]; if (K[1]) k.up = K[1];
  if (own) { delete m.up; delete m.down; if (was[1] !== 12) m.up = was[1]; if (was[0] !== 13) m.down = was[0]; } o.map = m; o.keys = k; o.dpad = 1;
};
const KEYN = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right shift', ControlLeft: 'Ctrl', ControlRight: 'Right ctrl', AltLeft: 'Alt', AltRight: 'Right alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Tab: 'Tab', CapsLock: 'Caps', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`' };
export const keyName = c => KEYN[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
export const padKind = id => /057e|nintendo|joy-?con|(switch )?pro controller/i.test(id) && !/xbox|045e/i.test(id) ? 'switch' : /054c|playstation|dualsense|dualshock|wireless controller/i.test(id) && !/xbox|045e/i.test(id) ? 'ps' : 'xbox';
export class Input {
  constructor(opt) {
    this.opt = opt; this.I = { lx: 0, ly: 0, rx: 0, ry: 0, rt: 0, lt: 0, grab: false, alt: false, digital: true, sub: null }; this.k = new Set(); this.tap = new Set(); this.hit = {}; this.held = {}; this.kind = 'key'; this.pad = null; this.rep = {}; this.raw = { lx: 0, ly: 0, rx: 0, ry: 0 }; this.ks = { lx: 0, lxv: 0, ly: 0, lyv: 0, rx: 0, ry: 0, rt: 0, lt: 0, ltv: 0 }; this.typing = false; this.onKind = null; this.blocked = false; this.sm = new Sampler(); this.hx = new Haptics(this); this.drift = [new Drift(), new Drift()]; this.riding = false;
    addEventListener('keydown', e => { if (this.isTyping(e.target)) return; if (this.catch && !e.repeat) { e.preventDefault(); const f = this.catch; if (e.code !== 'Escape' && !/^(Enter|NumpadEnter|Backspace|Meta|F\d)/.test(e.code)) { this.catch = null; f(e.code); } else if (e.code === 'Escape') { this.catch = null; f(null); } return; } const n = this.capture ? this.bound(e.code) : KEYS[e.code]; if (!e.repeat && n) this.hit[n] = true; this.k.add(e.code); if (!e.repeat) this.tap.add(e.code); if (this.capture && /^(Space|Arrow|Tab$|Slash$|Quote$)/.test(e.code)) e.preventDefault(); if (e.code !== 'Escape') this.setKind('key'); });
    addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') this.setKind('key'); }); addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => { this.k.clear(); this.tap.clear(); }); addEventListener('gamepaddisconnected', () => { if (this.kind !== 'key') { this.lost = true; this.setKind('key'); } });
    setInterval(() => { if (this.capture && this.kind !== 'key') this.sample(); }, 4); // a browser hears from the pad about every 4 ms, whether a picture is drawn or not
  }
  isTyping(t) { return t && (t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'); }
  setKind(k) { if (k !== this.kind) { this.kind = k; this.onKind?.(k); } }
  // ---- what sits where. Remapping only counts while you ride: in the menus every button does what is printed on it
  key(n) { return this.opt.keys?.[n] || KEYB[n]; }
  bound(code) { for (const n in KEYB) if (this.key(n) === code) return ACT.has(n) ? n : null; return FIXED[code]; }
  phys(n) { return this.opt.map?.[n] ?? BTN.indexOf(n); }
  glyph(n, plain) { // plain: what is printed on it, which is what counts in the menus
    const G = GLYPH[this.kind]; if (n === 'back') return this.kind === 'key' ? G.menu : G.b; if (n === 'lr') return '← →'; if (n === 'act') { if (this.kind === 'key') return keyName(this.key('a')); n = 'a'; } if (plain) return G[n]; const sw = this.opt.swap;
    if (this.kind === 'key') { if (n === 'ls' || n === 'rs') { const f = n === 'ls' !== !!sw ? 'f' : 's', q = ['u', 'l', 'd', 'r'].map(d => f + d); return q.every(c => this.key(c) === KEYB[c]) ? G[f === 'f' ? 'ls' : 'rs'] : q.map(c => keyName(this.key(c))).join(' '); } return KEYB[n] && this.key(n) !== KEYB[n] ? keyName(this.key(n)) : G[n]; }
    if (n === 'ls' || n === 'rs') return sw ? G[n === 'ls' ? 'rs' : 'ls'] : G[n]; const i = this.phys(n); return i === BTN.indexOf(n) ? G[n] : G[BTN[i]] || G[n];
  }
  get shape() { const o = this.opt; return [{ dead: o.deadzone ?? .12, edge: .96, curve: o.feet?.curve ?? FEET.curve, gain: o.feet?.gain ?? FEET.gain }, { dead: o.deadzone ?? .12, edge: .96, curve: o.arms?.curve ?? ARMS.curve, gain: o.arms?.gain ?? ARMS.gain }]; }
  cal(id) { return this.opt.pads?.[id] || null; }
  // the pad that was used last
  find() { const pads = (() => { try { return navigator.getGamepads?.() || []; } catch { return []; } })(); let p = null; for (const g of pads) if (g && g.connected && g.axes.length >= 4 && (!p || g.timestamp > p.timestamp)) p = g; return p; }
  // one look at the pad: what every button and stick says, worked out to feet, shoulders and triggers
  read(p) {
    const b = i => p.buttons[i]?.value ?? 0, C = this.cal(p.id), c = i => C?.s?.[i] || (this.worn?.id === p.id && this.worn.c[i]) || null, own = this.capture, sw = own && this.opt.swap ? 1 : 0, S = this.shape, H = {}, o = this.o ||= { L: [], R: [] };
    radial(p.axes[sw * 2], -p.axes[sw * 2 + 1], S[0], turnY(c(sw)), o.L); radial(p.axes[2 - sw * 2], -p.axes[3 - sw * 2], S[1], turnY(c(1 - sw)), o.R); for (const n of BTN) H[n] = b(own ? this.phys(n) : BTN.indexOf(n)) > .5;
    const t = n => { const i = own ? this.phys(n) : BTN.indexOf(n); return trigger(b(i), i === 6 || i === 7 ? C?.t?.[i - 6] : null); }; return { lx: o.L[0], ly: o.L[1], rx: o.R[0], ry: o.R[1], lt: t('lt'), rt: t('rt'), H, b: (H.rb ? 1 : 0) | (H.lb ? 2 : 0) };
  }
  press(H) { for (const n of BTN) { if (H[n] && !this.held[n]) { this.hit[n] = true; if (n === 'rb') this.grabs = (this.grabs || 0) + 1; } this.held[n] = H[n]; } }
  sample() { const p = this.find(); if (!p) return; const s = this.read(p), now = performance.now(), age = now - p.timestamp; this.press(s.H); this.sm.put(age > 0 && age < 30 ? p.timestamp : now, s); }
  // hands off after a real push, again and again in the same wrong place: that is where this stick rests now
  wear(p, dt) { if (this.cal(p.id)) return; const D = (this.opt.deadzone ?? .12) * .6; [0, 1].forEach(i => { const m = this.drift[i].add(p.axes[i * 2], p.axes[i * 2 + 1], dt); if (!m) return; const w = this.worn?.id === p.id ? this.worn : this.worn = { id: p.id, c: [null, null] }; w.c[i] = Math.hypot(m.x, m.y) > D ? { ...m, r: 1 } : null; }); }
  poll(dt) {
    const I = this.I, p = this.find(); let s = null; I.sub = null;
    if (p) { s = this.read(p); this.wear(p, dt); const H = s.H; if (Math.hypot(s.lx, s.ly) > .3 || Math.hypot(s.rx, s.ry) > .3 || s.lt > .2 || s.rt > .2 || Object.values(H).some(Boolean)) this.setKind(padKind(p.id)); this.press(H); } else if (Object.values(this.held).some(Boolean)) this.press({});
    this.pad = p; const k = c => this.k.has(c) || this.tap.has(c) ? 1 : 0, usePad = this.kind !== 'key', now = performance.now(); let grab, alt;
    if (usePad) { const { lx, ly, rx, ry, rt, lt } = s || {}, v = s ? { lx, ly, rx, ry, rt, lt } : { lx: 0, ly: 0, rx: 0, ry: 0, rt: 0, lt: 0 }; Object.assign(this.raw, { lx: v.lx, ly: v.ly, rx: v.rx, ry: v.ry }); Object.assign(I, v); grab = !!s?.H.rb; alt = !!s?.H.lb; I.digital = false; const n = Math.max(1, Math.round(dt * 240)), L = s && this.capture ? this.sm.slices(now, s, n) : null; if (L) { I.sub = L.map(q => ({ rx: q.s.rx, ry: q.s.ry, rt: q.s.rt, grab: !!(q.s.b & 1), alt: !!(q.s.b & 2), k: q.n / n })); } }
    else { // keys build up like the muscle behind them: a tap is a small input, a key held for a moment is a carve, held longer it digs in and turns hard
      const K = this.ks, own = this.capture, q = n => k(own ? this.key(n) : KEYB[n]); let a = q('fr') - q('fl'), b = q('fu') - q('fd'), c = q('sr') - q('sl'), d = q('su') - q('sd'); if (a && b) { a *= .75; b *= .75; } if (c && d) { c *= .75; d *= .75; } if (own && this.opt.swap) [a, b, c, d] = [c, d, a, b]; const brake = q('lt') || this.key('lt') === KEYB.lt && k('ShiftRight');
      const to = (n, t, up) => { const v = K[n], s = (Math.abs(t) > Math.abs(v) && t * v >= 0 ? up : up * 1.4) * dt; return K[n] = Math.abs(t - v) < s ? t : v + Math.sign(t - v) * s; }, press = (n, t, w) => leg(K, n, n + 'v', t, Math.abs(t) > Math.abs(K[n]) && t * K[n] >= 0 ? w : 26, dt);
      { const s = Math.sign(a); this.lean = s && s === this.side ? (this.lean || 0) + dt : 0; this.side = s; const w = s && !b && !brake && this.lean < .45 ? s * .78 : a; I.lx = press('lx', w, 18); } I.ly = press('ly', b, 17); I.rx = to('rx', c, 9); I.ry = to('ry', d, 9); { const t = q('rt'); K.rt = t ? Math.min(1, K.rt + dt * 7) : Math.max(0, K.rt - dt * 22); I.rt = K.rt; } /* the legs load slowly and let go at once */ I.lt = press('lt', brake, 16); grab = !!q('rb'); alt = !!q('lb'); I.digital = true; Object.assign(this.raw, { lx: I.lx, ly: I.ly, rx: I.rx, ry: I.ry }); this.sm.t = now; this.sm.L.length = 0; this.sm.last = null;
    }
    if (this.opt.hold === 'toggle' && this.riding) { const n = usePad ? this.grabs || 0 : (this.grabK || 0) + (grab && !this.grab0 ? 1 : 0); if (!usePad) this.grabK = n; if (this.grabN !== undefined && usePad === this.grabP && (n - this.grabN) % 2) this.stay = !this.stay; /* counted, so that a press shorter than a picture is not lost */ this.grabN = n; this.grabP = usePad; this.grab0 = grab; if (I.sub) for (const q of I.sub) q.grab = this.stay; grab = !!this.stay; } else { this.stay = false; this.grabN = this.grabs || 0; this.grabP = usePad; if (!usePad) this.grabN = this.grabK || 0; this.grab0 = grab; } I.grab = grab; I.alt = alt; if (this.opt.invert) I.ly = -I.ly;
    // menu navigation with key repeat
    const N = this.navv = {}, H = s?.H || {}, lx = this.still?.() ? 0 : s?.lx || 0, ly = this.still?.() ? 0 : s?.ly || 0; const dir = { up: H.up || ly > .6 || k('ArrowUp'), down: H.down || ly < -.6 || k('ArrowDown'), left: H.left || lx < -.6 || k('ArrowLeft'), right: H.right || lx > .6 || k('ArrowRight') };
    for (const n in dir) { if (!dir[n]) this.rep[n] = 0; else { const o = this.rep[n] || 0; this.rep[n] = o + dt; if (o === 0 || this.rep[n] > .42) { N[n] = true; if (o) this.rep[n] = .32; } } } this.tap.clear();
    if (this.catch && s && usePad) { for (let i = 0; i < 16; i++) if ((p.buttons[i]?.value ?? 0) > .6 && !(this.was0?.[i] > .4)) { if (i === 9) { const f = this.catch; this.catch = null; f(null); } else { const f = this.catch; this.catch = null; f(i); } this.hit = {}; this.navv = {}; break; } } this.was0 = p ? p.buttons.map(b => b.value) : null;
    return I;
  }
  letGo() { this.stay = false; } // a grab that was switched on ends when the board is back on something
  busy() { const I = this.I; return Math.hypot(I.lx, I.ly) > .15 || Math.hypot(I.rx, I.ry) > .15 || I.lt > .1 || I.rt > .1 || this.k.size > 0 || Object.values(this.held).some(Boolean); }
  take(n) { const h = this.hit[n]; this.hit[n] = false; return !!h; }
  flush() { this.hit = {}; this.tap.clear(); this.sm.L.length = 0; for (const n in this.rep) this.rep[n] ||= .001; }
  feel(R, dt, T, body) { this.hx.update(R, dt, T, body); }
  rumble(strong, weak, ms, soft) { this.hx.play({ s: strong, w: weak, ms, soft }); }
}
const turnY = c => c && { x: c.x, y: -c.y, r: c.r };
