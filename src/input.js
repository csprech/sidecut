// Gamepad (Xbox / PlayStation) and keyboard. Both feed the same twin-stick model.
import { clamp } from './util.js';
const BTN = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'view', 'menu', 'l3', 'r3', 'up', 'down', 'left', 'right'];
const KEYS = { KeyR: 'y', KeyT: 'up', KeyG: 'down', KeyC: 'right', KeyV: 'view', Escape: 'menu', KeyP: 'menu', Enter: 'a', Backspace: 'b' }, WALK = { KeyX: 'x', KeyM: 'down', KeyF: 'a' }; // extra keys, live outside the menus and the editor
export const GLYPH = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', view: 'View', menu: 'Menu', ls: 'LS', rs: 'RS', up: 'D-pad up', down: 'D-pad down', left: 'D-pad left', right: 'D-pad right', l3: 'LS press', r3: 'RS press', act: 'A' },
  ps: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', view: 'Create', menu: 'Options', ls: 'LS', rs: 'RS', up: 'D-pad up', down: 'D-pad down', left: 'D-pad left', right: 'D-pad right', l3: 'L3', r3: 'R3', act: '✕' },
  key: { a: 'Enter', b: 'Backspace', x: 'X', y: 'R', lb: 'Q', rb: 'E', lt: 'Shift', rt: 'Space', view: 'V', menu: 'Esc', ls: 'W A S D', rs: 'Arrow keys', up: 'T', down: 'M', left: 'C', right: 'C', l3: 'F', r3: 'F', act: 'F' },
};
export class Input {
  constructor(opt) {
    this.opt = opt; this.I = { lx: 0, ly: 0, rx: 0, ry: 0, rt: 0, lt: 0, grab: false, alt: false, digital: true }; this.k = new Set(); this.hit = {}; this.held = {}; this.kind = 'key'; this.pad = null; this.rep = {}; this.raw = { lx: 0, ly: 0, rx: 0, ry: 0 }; this.typing = false; this.onKind = null; this.blocked = false;
    addEventListener('keydown', e => { if (this.isTyping(e.target)) return; if (!e.repeat && KEYS[e.code]) this.hit[KEYS[e.code]] = true; if (!e.repeat && this.capture && WALK[e.code]) this.hit[WALK[e.code]] = true; this.k.add(e.code); if (this.capture && /^(Space|Arrow|Tab$)/.test(e.code)) e.preventDefault(); if (e.code !== 'Escape') this.setKind('key'); });
    addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') this.setKind('key'); }); addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => { this.k.clear(); }); addEventListener('gamepaddisconnected', () => { if (this.kind !== 'key') { this.lost = true; this.setKind('key'); } });
  }
  isTyping(t) { return t && (t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'); }
  setKind(k) { if (k !== this.kind) { this.kind = k; this.onKind?.(k); } }
  glyph(n) { return GLYPH[this.kind][n]; }
  dead(x, y) { const d = this.opt.deadzone ?? .12, m = Math.hypot(x, y); if (m < d) return [0, 0]; const s = Math.min(1, (m - d) / (.96 - d)) / m; return [x * s, y * s]; }
  poll(dt) {
    const I = this.I, pads = (() => { try { return navigator.getGamepads?.() || []; } catch { return []; } })(); let p = null; for (const g of pads) if (g && g.connected && g.axes.length >= 4 && (!p || g.timestamp > p.timestamp)) p = g;
    const H = {}; let lx = 0, ly = 0, rx = 0, ry = 0, rt = 0, lt = 0, active = false;
    if (p) {
      const b = i => p.buttons[i]?.value ?? 0; [lx, ly] = this.dead(p.axes[0], -p.axes[1]);[rx, ry] = this.dead(p.axes[2], -p.axes[3]); lt = clamp((b(6) - .04) / .92); rt = clamp((b(7) - .04) / .92); BTN.forEach((n, i) => { H[n] = b(i) > .5; }); active = Math.hypot(lx, ly) > .3 || Math.hypot(rx, ry) > .3 || lt > .2 || rt > .2 || Object.values(H).some(Boolean);
      if (active) this.setKind(/054c|playstation|dualsense|dualshock|wireless controller/i.test(p.id) && !/xbox|045e/i.test(p.id) ? 'ps' : 'xbox');
    }
    this.pad = p; const k = c => this.k.has(c) ? 1 : 0, usePad = this.kind !== 'key';
    if (usePad) { if (this.opt.swap) [lx, ly, rx, ry] = [rx, ry, lx, ly]; Object.assign(this.raw, { lx, ly, rx, ry }); Object.assign(I, { lx, ly, rx, ry, rt, lt, grab: !!H.rb, alt: !!H.lb, digital: false }); }
    else { // keys ease in so taps are small inputs and holds are full stick
      let a = k('KeyD') - k('KeyA'), b = k('KeyW') - k('KeyS'), c = k('ArrowRight') - k('ArrowLeft'), d = k('ArrowUp') - k('ArrowDown'); if (a && b) { a *= .75; b *= .75; } if (c && d) { c *= .75; d *= .75; } if (this.opt.swap) [a, b, c, d] = [c, d, a, b];
      const to = (v, t, up) => { const s = (Math.abs(t) > Math.abs(v) && t * v >= 0 ? up : 11) * dt; return Math.abs(t - v) < s ? t : v + Math.sign(t - v) * s; }; { const s = Math.sign(a); this.lean = s && s === this.side ? (this.lean || 0) + dt : 0; this.side = s; const w = s && !b && !k('ShiftLeft') && !k('ShiftRight') && this.lean < .45 ? s * .78 : a; I.lx = to(I.lx, w, 4.5); } /* a key held for a moment is a carve, held longer it digs in and turns hard */ I.ly = to(I.ly, b, 6); I.rx = to(I.rx, c, 9); I.ry = to(I.ry, d, 9); I.rt = to(I.rt, k('Space'), 7); I.lt = to(I.lt, k('ShiftLeft') || k('ShiftRight'), 6); I.grab = !!k('KeyE'); I.alt = !!k('KeyQ'); I.digital = true; Object.assign(this.raw, { lx: I.lx, ly: I.ly, rx: I.rx, ry: I.ry });
    }
    if (this.opt.invert) I.ly = -I.ly; for (const n of BTN) { if (H[n] && !this.held[n]) this.hit[n] = true; this.held[n] = H[n]; }
    // menu navigation with key repeat
    const N = this.navv = {}; const dir = { up: H.up || ly > .6 || k('ArrowUp'), down: H.down || ly < -.6 || k('ArrowDown'), left: H.left || lx < -.6 || k('ArrowLeft'), right: H.right || lx > .6 || k('ArrowRight') };
    for (const n in dir) { if (!dir[n]) this.rep[n] = 0; else { const o = this.rep[n] || 0; this.rep[n] = o + dt; if (o === 0 || this.rep[n] > .42) { N[n] = true; if (o) this.rep[n] = .32; } } }
    return I;
  }
  take(n) { const h = this.hit[n]; this.hit[n] = false; return !!h; }
  flush() { this.hit = {}; for (const n in this.rep) this.rep[n] ||= .001; }
  // what comes through the boots all the time: steel humming under the base, the board starting to tip, an edge that is loaded hard. A knock always goes first
  feel(R, dt) {
    this.ft = (this.ft || 0) - dt; if (this.ft > 0 || performance.now() < (this.busy || 0) || !R) return; let a = 0, b = 0;
    if (R.mode === 'rail') { const k = clamp(Math.abs(R.rv) / 11), t = clamp((Math.abs(R.bal) - .35) / .5); b = ({ box: .10, wood: .22, log: .26 }[R.rail?.kind] || .16) * (.4 + k); a = .5 * t * t; }
    else if (R.mode === 'ground') { const c = clamp(((R.load || 1) - 1.5) / 1.6) * clamp(R.speed / 9), i = R.sf?.ice || 0; a = c * .16; b = c * .12 + i * clamp(Math.abs(R.slip) / 5) * .22; if (Math.abs(R.press) > .4) a = Math.max(a, clamp(R.over) * .5); }
    if (a + b < .03) return; this.ft = .1; this.rumble(a, b, 130, true);
  }
  rumble(strong, weak, ms, soft) { if (this.opt.rumble === false || this.kind === 'key') return; if (!soft) this.busy = performance.now() + ms; try { this.pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strong), weakMagnitude: clamp(weak) })?.catch?.(() => { }); } catch { } }
}
