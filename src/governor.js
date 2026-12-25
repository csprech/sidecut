// Holds the frame rate the player asked for. It first finds out what the pictures wait for, and only then leaves something out:
//   the graphics card      -> costly passes where they show least, then pixels
//   the main thread        -> work of the main thread. Fewer pixels would only look worse
//   neither of the two     -> nothing: a slow display, a frame cap or a power saver cannot be bought off with picture quality
// Every step down is a trial: change, throw away the pictures drawn while things settle, compare two windows of equal length, keep it only if pictures really came faster.
// What did not help is put back and remembered. The idea of one bounded trial with equal windows is from BlueprintBin's page on adaptive render quality; the rest is our own.
// This file knows nothing of the browser or the renderer: times go in, a state comes out through `act`. So test/governor.mjs can run it against made-up machines.
const HZ = [24, 25, 30, 40, 45, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 180, 200, 240, 280, 300, 360, 480], LATE = 1.07;
const mid = a => { if (!a.length) return null; const s = Float64Array.from(a).sort(), h = s.length >> 1; return s.length & 1 ? s[h] : (s[h - 1] + s[h]) / 2; };
// the time between pictures: a mean, because a display hands out 16.7 and 33.3 in turn, but without the odd long one
const pace = a => { const m = mid(a) * 2.6 + 4; let s = 0, n = 0; for (const x of a) if (x < m) { s += x; n++; } return s / n; };

// How often the screen shows a new picture, told from the times at which the browser asks for one. Only the shortest steps count: a slow game skips some.
export class Refresh {
  constructor() { this.L = []; this.ms = 0; }
  forget() { this.L.length = 0; this.ms = 0; }
  add(el) { if (!(el > 1.5 && el < 120)) return; const L = this.L; L.push(el); if (L.length < 48) return; const s = L.sort((a, b) => a - b), p = (s[4] + s[5] + s[6] + s[7]) / 4; L.length = 0; if (this.ms && p > this.ms * .97) return; this.ms = 1000 / HZ.reduce((a, h) => Math.abs(Math.log(h * p / 1000)) < Math.abs(Math.log(a * p / 1000)) ? h : a); if (Math.abs(this.ms / p - 1) > .06) this.ms = p; }
  get hz() { return this.ms ? Math.round(1000 / this.ms) : 0; }
  // pictures held to a rate must come evenly, so the nearest whole number of screen refreshes is taken: 60 on a 144 Hz screen is every second one
  every(fps) { if (!this.ms) return 1; const r = 1000 / fps / this.ms, a = Math.max(1, Math.floor(r + .02)), b = a + 1; return Math.log(b / r) < Math.log(r / a) - 1e-6 ? b : a; }
}

// The order in which things are left out for one bottleneck at one quality level: least missed for the time it frees comes first. `left` is the share of the cost that remains after each notch.
// L: the list from savings.js, base: { fix, pix } ms at full size, floor: smallest scale of the resolution, step: how much of it goes at a time
export function ladder(L, who, level, base, floor = .5) {
  const N = []; let whole = base.fix + base.pix; for (const x of L) { const ms = x.free ? 0 : x[who]?.[level] || 0; if (ms > whole * .012) N.push({ id: x.id, ms, seen: x.seen }); }
  if (base.pix) for (let s = 1; s > floor + .001; s -= .05) { const to = Math.max(floor, s - .05); N.push({ s: Math.round(to * 100) / 100, ms: base.pix * (s * s - to * to), seen: .22 + .9 * (1 - to) ** 2 }); } // each twentieth of the width is missed about as much as the one before, and frees less
  N.sort((a, b) => a.seen / a.ms - b.seen / b.ms || (b.s || 0) - (a.s || 0)); let ms = whole; const left = [1]; for (const n of N) { ms -= n.ms; left.push(Math.max(.02, ms / whole)); } return { N, left };
}

// Times are looked at in slices of two thirds of a second. A landing in deep snow makes one or two of them late; three late ones in a row are no accident.
const SLICE = 650;
export class Governor {
  // act({ scale, on }): puts a state into effect. calm(): false while a change could be noticed
  constructor(act, calm = () => true) { this.act = act; this.calm = calm; this.refresh = new Refresh(); this.book = new Map(); this.goal = 1000 / 60; this.t = 0; this.card = this.main = { N: [], left: [1] }; this.key = this.home = ''; this.on = true; this.log = []; this.fresh(); }
  // where we stand: how many notches of each ladder are taken, what was tried in vain, and what the pictures wait for
  fresh() { this.at = { card: 0, main: 0 }; this.dead = { card: null, main: null }; this.up = { card: 0, main: 0 }; this.held = { card: 0, main: 0 }; this.peak = { card: 0, main: 0 }; this.lim = ''; this.spent = this.lates = 0; this.trial = this.risen = null; this.wipe(1200); }
  // The list's prices come from one machine. law: a trial here freed this power of what the list foretold; 0 until one has been measured
  law = { card: 0, main: 0 };
  left(k, i, j) { return (this[k].left[j] / this[k].left[i]) ** (this.law[k] || 1); }
  learn(T, own) { if (own === null || !(T.r0 < .97)) return; const e = Math.min(2.5, Math.max(.4, Math.log(Math.min(.999, own)) / Math.log(T.r0))); this.law[T.k] = this.law[T.k] ? this.law[T.k] * .5 + e * .5 : e; }
  // forget the pictures seen so far: after a change, a pause, a tab switch, a loading screen
  wipe(warm = 400) { this.clear(); this.H = []; this.warm = Math.max(this.warm || 0, warm); this.skipN = 6; if (!this.trial) { this.lates = 0; this.sus = { card: 0, main: 0 }; } }
  clear() { this.I = []; this.C = []; this.G = []; this.B = [0, 0]; this.w = 0; }
  // a mountain, a quality level and a size: each has its own memory. A new mountain on the same machine starts from where the last one ended
  scene(key, home, ladders) {
    if (key === this.key) return; if (this.trial) this.undo(this.trial); if (this.key) this.book.set(this.key, { at: { ...this.at }, dead: { ...this.dead }, held: { ...this.held } }); const old = this.book.get(key), at = old ? old.at : home === this.home ? { ...this.at } : { card: 0, main: 0 }; this.key = key; this.home = home; this.card = ladders.card; this.main = ladders.main; this.fresh(); if (old) { this.dead = { ...old.dead }; this.held = { ...old.held }; }
    for (const k of ['card', 'main']) this.at[k] = Math.min(at[k], this[k].N.length); this.put('scene');
  }
  want(fps) { if (fps === this.fps) return; this.fps = fps; this.goal = 1000 / fps; this.dead = { card: null, main: null }; this.wipe(); }
  state() { let scale = 1; const on = new Set(); for (const k of ['card', 'main']) for (let i = 0; i < this.at[k]; i++) { const n = this[k].N[i]; if (n.id) on.add(n.id); else scale = Math.min(scale, n.s); } return { scale, on }; }
  put(why) { const s = this.state(); this.note(why, s.scale, [...s.on].join(' ')); this.act(s); }
  note(...a) { this.log.push([Math.round(this.t), ...a]); if (this.log.length > 200) this.log.shift(); }
  // the card's clock answered: ms for one whole picture
  gpu(ms) { if (this.warm <= 0) this.G.push(ms); }
  // one picture. el: ms since the last one, cpu: ms the main thread worked on it, idle: the card had finished the last picture before this one began (true, false, or null for not known)
  frame(el, cpu, idle = null) {
    this.t += el; if (el > 250) { this.wipe(); return; } if (this.warm > 0 || this.skipN > 0) { this.warm -= el; this.skipN--; if (this.warm <= 0 && this.skipN <= 0) { this.warm = 0; this.clear(); } return; }
    this.I.push(el); this.C.push(cpu); this.w += el; if (idle !== null) this.B[idle ? 0 : 1]++; if (this.w < SLICE || this.I.length < 5) return; this.H.push({ I: this.I, C: this.C, G: this.G, B: this.B }); if (this.H.length > 3) this.H.shift(); this.clear(); if (this.on) this.judge();
  }
  // the last n slices as one window
  read(n) { const H = this.H.slice(-n), all = k => [].concat(...H.map(h => h[k])), G = all('G'), b = H.reduce((a, h) => [a[0] + h.B[0], a[1] + h.B[1]], [0, 0]), k = b[0] + b[1], C = all('C'), P = this.refresh.ms; let own = 0; for (const c of C) own += P ? Math.ceil((c + .3) / P) * P : c; return this.m = { I: pace(all('I')), C: mid(C), own: own / C.length, G: G.length > 2 ? mid(G) : null, busy: k > 4 ? b[1] / k : null }; }
  // the time a picture may take: what the player asked for, or the screen's own pace if that is slower
  get due() { return Math.max(this.goal, this.refresh.ms || 0, this.capped || 0); }
  // What the pictures wait for, likeliest first, with how sure that is: 2 told by the clocks, 1 possible. `own` is the pace the main thread would keep with no card at all: when that explains the pictures, the card is not asked, because its clock also runs while it waits for commands
  who({ I, C, G, busy, own }) {
    const due = this.due, sure = x => x >= I * .78 || x >= due * .92 ? 2 : x >= I * .38 ? 1 : 0; let a = sure(C), b = G !== null ? sure(G) : busy === null ? 1.5 : busy > .5 ? 2 : busy > .25 ? 1 : 0; if ((a > 1 || own > due * LATE) && I <= own * 1.1) { a = 2; b = 0; } else if (a > 1 && G !== null && G < C * 1.15) b = Math.min(b, 1); const L = []; if (a) L.push(['main', a]); if (b) L.push(['card', b]); return b > a || a === b && G > C ? L.reverse() : L;
  }
  // the last slice is as late as the ones before it, so this is not something that is passing already
  steady() { const I = this.H.map(h => pace(h.I)); return I.at(-1) > Math.max(...I) * .9; }
  shut(k, bad) { const D = this.dead[k]; return D && this.t < D.till && bad < D.bad * 1.25; }
  judge() {
    if (this.trial) { if (this.H.length > 1) this.verdict(this.read(2)); return; } const due = this.due, late = this.read(1).I > due * LATE; if (!late) { this.lates = 0; this.lim = ''; this.spent = 0; return this.rise(this.m); }
    this.lates++; const m = this.read(2), bad = m.I / due, W = this.who(m), R = this.risen; this.lim = W[0]?.[1] > 1 ? W[0][0] : 'cap'; for (const k of ['card', 'main']) this.sus[k] = W.some(w => w[0] === k) ? this.sus[k] + 1 : 0; if (this.lates < 2) return;
    if (R) { this.risen = null; if (this.t - R.t < 25000) return this.fall(R); }
    if (this.dead.main && this.lim === 'main') this.spent++;
    for (const [k, sure] of W) { if (this.shut(k, bad)) continue; if (this.at[k] >= this[k].N.length) { if (sure > 1) this.spent++; continue; } if (Math.min(this.lates, this.sus[k]) < (sure < 1.5 ? 8 : bad > 2.3 ? 2 : 3) || this.lates < 6 && !this.steady() || bad < 1.5 && !this.calm() && this.lates < 9) return; this.sink(k, m, sure < 1.5 ? .82 : sure < 2 || k === 'card' && m.G === null ? .74 : 0); return; }
  }
  // take as many notches as it needs to be on time again, a little in hand
  sink(k, m, guess) {
    const L = this[k], i = this.at[k], end = L.N.length, now = guess ? m.I : k === 'card' ? m.G : Math.max(m.C, m.I * .8), weak = guess > .8 && k === 'card', f = weak ? guess : Math.max(this.law[k] ? 0 : .62, Math.min(this.due * .9 / now, guess && k === 'card' ? guess : .97)); let j = i + 1; while (j < end && this.left(k, i, j) > f) j++;
    this.trial = { k, i, j, m, r: this.left(k, i, j), r0: L.left[j] / L.left[i], guess, weak }; this.at[k] = j; this.put('try'); this.wipe(350);
  }
  undo(T) { for (let q = T; q; q = q.prev) this.at[q.k] = q.i; this.trial = null; }
  fall(R) { this.at[R.k] = R.i; this.held[R.k] = Math.min(900000, Math.max(20000, this.held[R.k] * 2.5)); this.up[R.k] = this.t; this.put('too much'); this.wipe(350); }
  verdict(m) {
    const T = this.trial, a = T.m, due = this.due, late = m.I > due * LATE; this.trial = null; if (T.rise) { if (late) return this.fall(T); this.lates = 0; this.up[T.k] = this.t; this.risen = { ...T, t: this.t }; this.note('holds'); return; }
    const own = T.k === 'card' ? (a.G && m.G ? m.G / a.G : null) : m.C / a.C, gI = m.I / a.I / (T.k === 'card' && a.C > a.I * .55 ? Math.min(1, m.C / a.C) : 1), part = 1 - T.r, did = own !== null && own < 1 - part * .4; // pictures that come faster because the main thread had less to do just then are not the card's doing
    if (!late && !T.weak || gI < Math.min(.97, 1 - part * .35) || did && !T.weak && gI < .965) { if (!T.weak) this.learn(T, own); this.up[T.k] = this.t; this.peak[T.k] = 0; this.note('kept', +gI.toFixed(2)); this.lates = late ? 3 : 0; this.sus = { card: 3, main: 3 }; if (late) this.judge(); return; }
    const o = T.k === 'card' ? 'main' : 'card'; if (!T.prev && did && this.at[o] < this[o].N.length && !this.shut(o, m.I / due) && this.who(m).some(([k, s]) => k === o && s > 1)) { this.sink(o, m, 0); this.trial.prev = T; this.trial.m = { ...m, I: a.I }; return; } // its own work shrank, but now the other one is what the pictures wait for: the two are tried together
    for (let q = T; q; q = q.prev) { const n = (this.dead[q.k]?.n || 0) + 1; this.dead[q.k] = { n, bad: a.I / due, till: this.t + Math.min(900000, (q.guess ? 45000 : q.k === 'card' ? 15000 : 30000) * 2 ** (n - 1)) }; } this.undo(T); this.put('no gain'); this.wipe(350); // it did not help: everything back, and leave it alone for a while
  }
  // On time. Give back what is missed most, as soon as it fits with room to spare for the next steep forest or squall
  rise(m) {
    const due = this.due; for (const k of ['card', 'main']) { const i = this.at[k]; if (!i) continue; const c = k === 'card' ? m.G : m.C, room = k === 'card' ? .84 : .74, wait = Math.max(c === null ? 14000 : 7000, this.held[k]), n = this.up[k]; if (c !== null) { const p = c / this.left(k, 0, i); this.peak[k] = Math.max(p, this.peak[k] - (this.peak[k] - p) * .05); } if (this.t - n < wait || !this.calm()) continue;
      let j = i; if (c === null) j = i - 1; else { const full = this.peak[k]; while (j > 0 && full * this.left(k, 0, j - 1) <= due * room) j--; } if (j === i) { if (this.t - n < Math.max(45000, this.held[k] * 2) || this.peak[k] * this.left(k, 0, i - 1) > due * 1.02) continue; j = i - 1; } // a card with little to do runs slow and looks busier than it is: now and then one notch is tried all the same
      const s0 = this.state().scale; for (; j < i - 1; j++) { this.at[k] = j; if (this.state().scale - s0 < .151) break; } this.trial = { k, i, j, m, r: 1, rise: true }; this.at[k] = j; this.put('back'); this.wipe(350); return; }
  }
  // everything this list can leave out is left out and it is still not enough: the next loading screen may take a lower quality level
  get over() { return this.spent > 6 ? this.lim : ''; }
}
