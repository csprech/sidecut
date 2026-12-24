// What your sticks really did. The tape runs along while you ride. After a jump or a rail it is held against a clean version of the same try: when the throw came, how much it was, when you let go to pop, and how you came down.
import { clamp } from './util.js'; import { nextLip } from './camera.js';
const KEEP = 900, ms = t => Math.round(Math.abs(t) * 100) * 10, side = (t, a, b) => ms(t) ? `${ms(t)} ms ${t < 0 ? a : b}` : null;
export const POP = -.25; // legs need about a quarter of a second to stretch: let go this long before the lip and all of it goes into the jump
export class Tape {
  constructor() { this.t = new Float64Array(KEEP); this.d = new Float32Array(KEEP * 4); this.reset(); }
  reset() { this.n = 0; this.air = this.rail = null; }
  // one slice of input and the time in the ride at which it counted. Holding a grab the right stick is a hand, not the shoulders
  put(t, I) { const last = this.n ? this.t[(this.n - 1) % KEEP] : -1; if (t <= last) { if (t > last - .5) return; this.reset(); } const i = this.n++ % KEEP, o = i * 4, g = I.grab || I.alt; this.t[i] = t; this.d[o] = g ? NaN : I.rx; this.d[o + 1] = g ? NaN : I.ry; this.d[o + 2] = I.rt; this.d[o + 3] = I.lx; }
  // seconds a to b as a list of [time, value]
  part(a, b, f) { const out = []; for (let k = Math.max(0, this.n - KEEP); k < this.n; k++) { const i = k % KEEP, t = this.t[i]; if (t < a || t > b) continue; const v = f(this.d, i * 4); if (v === v) out.push([t, v]); } return out; }
  // the last time the trigger was let go in that stretch, after it had really been held
  letGo(a, b) { const L = this.part(a - 1, b, (d, o) => d[o + 2]); let hi = 0, at = null; for (const [t, v] of L) { if (v > hi) hi = v; if (hi > .3 && v < hi * .5) { at = t; hi = v; } } return { at: at !== null && at >= a ? at : null, held: hi > .3 }; }
  // look through the events of one frame. Gives a report when a try is over
  watch(R) {
    let rep = null; for (const e of R.events) {
      if (e.type === 'takeoff') { const l = e.rail || R.wallAir ? null : nextLip(R.ter, R.tkP, R.v); this.air = { lip: R.tk0, ahead: l && l.t < .5 ? l.t : 0, rail: e.rail }; } // popped too soon and you are off the snow before the lip
      else if (e.type === 'railOn') { this.rail = { t: R.t - (R.railT || 0), clip: e.clip, across: e.across, bal: 0, lip: this.air ? this.air.lip : null }; this.air = null; }
      else if (e.type === 'railOff') { if (this.rail && e.time > .12) rep = this.slide(R, e); this.rail = null; }
      else if (e.type === 'land') { if (this.air && !this.air.rail && e.air > .45) rep = this.jump(R, e, null); this.air = null; }
      else if (e.type === 'bail') { const r = e.res; if (this.rail) rep = this.slide(R, { fell: true }); else if (this.air && !this.air.rail && R.t - this.air.lip > .3) rep = this.jump(R, r && r.tilt !== undefined ? r : null, e.why); this.air = this.rail = null; }
    }
    if (this.rail && R.mode === 'rail') this.rail.bal = Math.max(this.rail.bal, Math.abs(R.bal)); return rep;
  }
  jump(R, e, why) {
    const lip = this.air.lip, w = R.thr, S = R.assist, cells = [], from = lip - 1.2, to = lip + .4, wall = e ? e.wall : R.wallAir, turn = e ? Math.abs(e.spin) : 0, off = e?.off || 0;
    // the line along which the shoulders were thrown: how far along it the stick was, wound up below, thrown above
    let ux = 0, uy = 0, far = .3; if (w) { ux = -Math.sign(w.spin) * Math.cos(w.a); uy = -Math.sign(w.flip) * Math.sin(w.a); } else this.part(from, lip, (d, o) => { const m = Math.hypot(d[o], d[o + 1]); if (m > far) { far = m; ux = -d[o] / m; uy = -d[o + 1] / m; } return NaN; });
    const arms = this.part(from, to, (d, o) => clamp(d[o] * ux + d[o + 1] * uy, -1, 1)), wound = Math.min(0, ...arms.filter(p => p[0] < lip - .04).map(p => p[1])), tried = !!w || !!R.missed || R.short, at = w ? (w.t0 + w.t) / 2 - lip : null; let clean = 0;
    if (tried) {
      const ok = !!w && !R.short && w.t > lip - S.early - .02; cells.push({ n: 'Throw', v: R.short ? 'Too little air' : w ? side(at, 'early', 'late') || 'At the lip' : { early: 'Too early', late: 'Too late' }[R.missed] || 'Not thrown', c: 'At the lip', ok, x: ok ? 0 : 3 });
      if (w && !R.short) { const f = w.fix || 1, k = Math.abs(w.spin) > .1 ? Math.abs(w.flip) > .1 ? .9 : 1.15 : .7; clean = clamp(w.p * Math.pow(f, 1 / k), .1, 1.4); const d = Math.abs(w.p - clean); cells.push({ n: 'Amount', v: Math.round(w.p * 100) + ' %', c: clean > 1.02 ? 'Over 100 %' : Math.round(clean * 100) + ' %', ok: d < .06, x: d / .08, soft: true }); }
    }
    const end = lip + this.air.ahead, go = this.letGo(lip - 1.2, lip + .25); if (!wall && (go.at !== null || go.held)) { const t = go.at === null ? 0 : go.at - end; cells.push({ n: 'Release', v: go.at === null ? 'Never let go' : side(t, 'early', 'late') || 'At the lip', c: `${ms(POP)} ms early`, ok: go.at !== null && t > -.38 && t < -.12, x: go.at === null ? 1.6 : Math.abs(t - POP) / .2 }); }
    if (e) { const a = Math.abs(off) / 25, b = e.tilt / 30; cells.push({ n: 'Landing', v: b > a && e.tilt > 14 ? `${Math.round(e.tilt)}° tipped` : Math.abs(off) >= 6 ? `${Math.round(Math.abs(off))}° ${turn > 100 ? off > 0 ? 'short' : 'past it' : 'across'}` : 'Straight', c: 'Under 15°', ok: Math.max(a, b) < .6, x: Math.max(a, b) }); }
    if (cells.length < 2) return null; const m = clean || 1, up = Math.min(1, wound + m * 2);
    return { kind: 'jump', lip, from, to, win: tried ? [lip - S.early, lip + S.late] : null, arms: tried ? arms : null, armsClean: tried ? [[from, wound * .4], [lip - .7, wound], [lip - .08, wound], [lip + .01, up], [to, up]] : null, legs: this.part(from, to, (d, o) => d[o + 2]), legsClean: wall ? null : [[from, .5], [lip - .95, .95], [end + POP, .95], [end + POP + .04, 0], [to, 0]], names: ['Shoulders', 'Legs', wall ? 'Wall' : 'Lip'], throwAt: w ? at + lip : null, cells: mark(cells), fell: !!why, throw: at, amount: w ? w.p : 0, clean, release: go.at === null ? null : go.at - end };
  }
  slide(R, e) {
    const L = this.rail, on = L.t, a = L.lip ?? on, from = on - .9, way = Math.sign(this.part(on - .1, on + .3, (d, o) => d[o + 3]).reduce((s, q) => s + q[1], 0)) || 1, to = Math.max(on + .5, Math.min(R.t, on + 1.6)), go = this.letGo(on - 1.4, on), t = go.at === null ? 0 : go.at - on, cells = [];
    cells.push({ n: 'Release', v: go.at === null ? go.held ? 'Never let go' : 'No pop' : `${ms(t)} ms early`, c: '400 ms early', ok: t < -.2 && t > -.65, x: go.at === null ? 1.4 : Math.abs(t + .4) / .3 }, { n: 'Contact', v: L.clip > .15 ? 'Clipped it' : L.across ? 'Across' : 'Along', c: 'On top', ok: !(L.clip > .15), x: (L.clip || 0) * 4 });
    cells.push({ n: 'Balance', v: `${Math.min(100, Math.round(L.bal * 100))} % off`, c: 'Under 45 %', ok: L.bal < .45, x: L.bal / .7 }, { n: 'Ending', v: e.fell ? 'Fell off' : e.full ? 'To the end' : 'Off early', c: 'To the end', ok: !e.fell && !!e.full, x: e.fell ? 1.1 : .7 });
    return { kind: 'rail', lip: on, from, to, win: null, arms: this.part(from, to, (d, o) => clamp(d[o + 3], -1, 1)), armsClean: L.across ? [[from, 0], [a + .02, 0], [a + .12, way], [to, way]] : [[from, 0], [to, 0]], legs: this.part(from, to, (d, o) => d[o + 2]), legsClean: [[from, .95], [on - .4, .95], [on - .36, 0], [to, 0]], names: ['Feet', 'Legs', 'On'], throwAt: null, cells: mark(cells), fell: !!e.fell, release: go.at === null ? null : t };
  }
}
// at most one of them is marked: the one that cost the most
const mark = L => { let k = null; const down = L.at(-1).ok; /* it came round anyway: then the amount was good enough */ for (const c of L) if (!c.ok && !(c.soft && down) && (!k || c.x > k.x)) k = c; for (const c of L) c.bad = c === k; return L; };
// the drawing: shoulders (or feet) above, legs below, time running to the right. Yours thick, the clean version thin
export function draw(r, W = 336, A = 44, B = 24, M = 80) {
  const X = t => (M + clamp((t - r.from) / (r.to - r.from)) * (W - M)).toFixed(1), Y = v => (A / 2 - v * (A / 2 - 3)).toFixed(1), Z = v => (A + 6 + B - 2 - v * (B - 4)).toFixed(1), H = A + 6 + B, line = (L, y) => { let s = '', was = ''; for (const [t, v] of L) { const q = X(t) + ' ' + y(v); if (q !== was) s += (s ? 'L' : 'M') + (was = q); } return s; };
  const thin = (L, y) => L ? `<path d="${line(L, y)}" fill="none" stroke="#fff" stroke-opacity=".55"/>` : '', thick = (L, y) => L ? `<path d="${line(L, y)}" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>` : '', x = X(r.lip), p = r.throwAt && r.arms.length ? r.arms.reduce((a, q) => Math.abs(q[0] - r.throwAt) < Math.abs(a[0] - r.throwAt) ? q : a) : null, word = (n, y) => `<text x="0" y="${y}" fill="#fff" font-size="12">${n}</text>`;
  return `<svg viewBox="0 0 ${W} ${H + 14}" role="img" aria-label="Your sticks against a clean try">${r.win ? `<path d="M${X(r.win[0])} ${A}V0H${X(r.win[1])}V${A}" fill="#fff" fill-opacity=".14"/>` : ''}<path d="M0 ${A + 3}H${W}M${M} ${H + 1}H${W}" stroke="#fff" stroke-opacity=".4"/><path d="M${x} 0V${H + 1}" stroke="#fff"/>${thin(r.armsClean, Y)}${thick(r.arms, Y)}${thin(r.legsClean, Z)}${thick(r.legs, Z)}${p ? `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="4" fill="#fff"/>` : ''}${r.arms ? word(r.names[0], A / 2 + 4) : ''}${word(r.names[1], A + 6 + B / 2 + 4)}<text x="${x}" y="${H + 13}" fill="#fff" font-size="12" text-anchor="middle">${r.names[2]}</text></svg>`;
}
