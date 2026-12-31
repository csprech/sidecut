// What comes through the hands. With closed eyes a rider should know four things.
// Where the weight sits: the heavy motor is the tail of the board, the light one the nose. Every joint of a rail knocks at the end that carries, and moving the weight swells up on that side.
// How fast it runs: posts, joints and knots go by as knocks a fixed distance apart, and each stuff knocks in its own way.
// What is about to go wrong: a pulse from the side it goes to, quicker and quicker, early enough to do something about it.
// When the rail ends: two even knocks, and the third beat is the moment to pop.
// Told by rhythm and by place, not by strength: people know nine rhythms out of ten apart, but few strengths (Brown, Brewster and Purchase 2005, on tactons). Hands get used to a steady hum within a second, and so does this one: what stays the same fades away, what changes comes through. In the air there is nothing, so that the landing counts.
// Every knock is a voice with its own length and fading. A motor with a weight on it needs 20 to 100 ms to get going, so no knock is shorter than that. Twenty-five times a second they are mixed with what the board is rubbing on, and sent.
import { clamp, smooth, lerp } from './util.js';
const STEP = .04, LAG = .035; // LAG: how much earlier a knock is sent, so that the motor is up when the thing is there
const BEAT = .27, COUNT = [2, 1].map(n => .10 + n * BEAT); // the count before the end of a rail, seconds. A finger meets the next of a row of even beats within a few hundredths, where an answer to a single knock takes a fifth of a second
// What a rail is made of. gap: metres between knocks, k: how hard, ms: how long, hum: the rubbing itself, rough: how uneven
const STUFF = { round: { gap: 1.2, k: .30, ms: 40, hum: .09, rough: .15 }, bar: { gap: 1.2, k: .30, ms: 45, hum: .08, rough: .12 }, tube: { gap: 1.3, k: .34, ms: 60, hum: .08, rough: .1 }, box: { gap: 1.2, k: .26, ms: 85, hum: .06, rough: .1 }, wood: { gap: .4, k: .34, ms: 45, hum: .12, rough: .5 }, log: { gap: .5, k: .46, ms: 60, hum: .15, rough: .95 } };
const odd = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); }; // the same knot in the same place every time
export class Haptics {
  constructor(input) { this.in = input; this.V = []; this.t = 0; this.next = 0; this.was = 0; this.ad = { s: 0, w: 0, l: 0, r: 0 }; this.ph = {}; this.near = new Map(); this.sent = null; this.log = null; this.rail = null; }
  get k() { const r = this.in.opt.rumble; return r === true || r === undefined ? 1 : +r || 0; }
  // s: heavy motor, w: light motor, l and r: the triggers, each 0 to 1. ms: how long. hold: how much of it stays level before it fades
  play(v) { if (!this.k || this.in.kind === 'key') return; this.V.push({ s: clamp(v.s || 0), w: clamp(v.w || 0), l: clamp(v.l || 0), r: clamp(v.r || 0), t: this.now() + (v.after || 0), d: Math.max(30, v.ms || 60) / 1000, hold: v.hold ?? .35 }); if (this.V.length > 14) this.V.shift(); if (!v.after) this.mix(0, 0, 0, 0, true); }
  now() { return performance.now() / 1000; }
  // a knock at the end that carries: at -1 all of it comes from the tail, at 1 from the nose
  knock(k, at, ms, hold = .3) { const n = clamp(.5 + at * .62); this.play({ s: k * Math.min(1, 2.1 * (1 - n)), w: k * Math.min(1, 2.1 * n), ms, hold }); }
  // a warning is a pulse that comes quicker the closer it gets
  warn(id, u, dt, v) { const P = this.ph; if (!(u > (P[id] === undefined ? .06 : 0))) { P[id] = undefined; return; } const T = lerp(.34, .125, u); P[id] = (P[id] ?? 1) + dt / T; if (P[id] < 1) return; P[id] %= 1; const a = lerp(.34, .95, u); this.play({ s: (v.s || 0) * a, w: (v.w || 0) * a, l: (v.l || 0) * a, r: (v.r || 0) * a, ms: T * 480, hold: .55 }); }
  event(e, R) {
    const pw = R.sf?.powder || 0, side = (e.beta || 0) * (R.setup?.goofy ? -1 : 1);
    if (e.type === 'pop') { const k = clamp(e.v / 3.2); this.play({ r: .25 + .5 * k, w: .12 + .25 * k, s: .06 + .14 * k, ms: 45 + 25 * k, hold: .2 }); }
    else if (e.type === 'land' && e.air > .15) { // hard snow is a crack, powder a push. A big one comes twice: the board, then the knees. And the end that comes down first is felt first
      const k = clamp(e.impact / 9), deep = clamp(e.hole || 0), hard = (1 - .75 * smooth(.1, .6, pw)) * (1 - .6 * deep), p = clamp((e.pitch || 0) / 16, -1, 1), a = (.12 + .88 * k) * lerp(.7, 1, hard), b = (.1 + .7 * k) * hard, ms = 70 + e.impact * 13 + pw * 90 + deep * 220 /* down in a hole the push goes on until you stop */; this.play({ s: a * (1 - .8 * clamp(-p)), w: b * (1 - .85 * clamp(p)), ms, hold: .3 }); if (Math.abs(p) > .3) this.play({ s: p < 0 ? a * .8 : 0, w: p > 0 ? b * .9 : 0, ms: 60, after: .05 + .05 * Math.abs(p), hold: .2 });
      if (e.impact > 4.5) this.play({ s: .18 + .3 * k, ms: 110, after: .11, hold: .1 }); if (e.sketchy || e.sketch) for (let i = 0; i < 3; i++) this.play({ [(i & 1) === (side > 0 ? 1 : 0) ? 'l' : 'r']: .4 - i * .1, w: .12, ms: 70, after: .12 + i * .1 });
    } else if (e.type === 'railOn') { const h = e.hit || 0, c = e.clip || 0, hum = { box: [.34, .12, 60], wood: [.3, .25, 80], log: [.4, .25, 90] }[e.kind] || [.16, .55, 42]; this.play({ s: hum[0] + .1 * h + .5 * c, w: hum[1] + .08 * h + .3 * c, ms: hum[2] + 14 * h + 70 * c, hold: .15 }); if (/box|wood|log/.test(e.kind || '') === false) this.play({ w: .28 + .05 * h, ms: 150, after: .045, hold: 0 }); this.quiet = this.now() + .12; } // steel rings on, a box is dull
    else if (e.type === 'clank') this.play({ s: clamp((e.v - 1.5) / 5) * .6, w: clamp(e.v / 5) * .6, ms: 45 + e.v * 11, hold: .2 });
    else if (e.type === 'slap') this.play({ w: clamp(e.v / 6) * .4, [e.end > 0 ? 'l' : 'r']: clamp(e.v / 8) * .3, ms: 40, hold: .1 });
    else if (e.type === 'grab') this.play({ s: .06, w: .34, ms: 45, hold: .15 }); // the glove meets the edge: from here the stick bones it
    else if (e.type === 'crack') this.play({ w: clamp(e.v * .3), ms: 40, hold: .1 });
    else if (e.type === 'fold') this.play({ s: clamp(e.v * .14), ms: 90, hold: .2 });
    else if (e.type === 'whumpf') this.play({ s: .65, w: .12, ms: 220, hold: .35 });
    else if (e.type === 'cracks') this.play({ s: .34, w: .3, ms: 130, hold: .3 });
    else if (e.type === 'slab') this.play({ s: .95, w: .55, ms: 380, hold: .45 });
    else if (e.type === 'airbag') this.play({ s: .55, w: .75, ms: 200, hold: .25 });
    else if (e.type === 'bail') { this.play({ s: 1, w: .8, ms: 260, hold: .4 }); this.tumble = 1.6; }
  }
  // Where along the rail are the things that knock: legs and joints as they are built, and every place where it changes direction
  survey(L) {
    const q = STUFF[L.kind] || STUFF.round, K = [], P = L.pts; if (q.rough > .4) for (let s = .15, i = 0; s < L.len - .1; i++, s += q.gap * lerp(1 - q.rough * .6, 1 + q.rough * .6, odd(i + L.len))) K.push({ s, k: q.k * lerp(1 - q.rough * .55, 1, odd(i * 3 + 7)) }); else { const m = Math.max(2, Math.round(L.len / (q.gap * 2))); for (let i = 0; i < m * 2; i++) K.push({ s: (i + .5) / (m * 2) * L.len + L.len / m / 4, k: q.k * (i & 1 ? .62 : 1) }); }
    for (let i = 1; i < P.length - 1; i++) { const a = P[i - 1], b = P[i], c = P[i + 1], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]], lu = Math.hypot(...u), lv = Math.hypot(...v), turn = Math.acos(clamp((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (lu * lv || 1), -1, 1)); if (turn > .07) K.push({ s: L.S[i], turn, up: v[1] / lv > u[1] / lu }); }
    return { rail: L, q, K };
  }
  steel(R, dt) {
    if (this.rail?.rail !== R.rail) { this.rail = this.survey(R.rail); this.at = R.rs; this.left = undefined; } const L = this.rail, v = Math.abs(R.rv), way = Math.sign(R.rv) || 1, on = R.ry < .02 && this.now() > (this.quiet || 0), W = this.weight(R), here = R.rs + R.rv * LAG, left = (way > 0 ? R.rail.len - R.rs : R.rs) / Math.max(.8, v) - LAG, end = R.popT > 0 ? 9 : left;
    for (const j of L.K) if (way > 0 ? j.s > this.at && j.s <= here : j.s < this.at && j.s >= here) { if (j.turn) { const h = clamp(v * Math.sin(j.turn) / 3), up = j.up === way > 0; this.play({ s: h * (up ? .95 : .55), w: h * (up ? .5 : .8), ms: 80, hold: .2 }); this.quiet = this.now() + .07; } else if (on && end > COUNT[0] + .16) this.knock(j.k * (.62 + .5 * clamp(v / 10)), W, L.q.ms); }
    this.at = here; if (this.left !== undefined && R.railT > .1) for (const [i, c] of COUNT.entries()) if (this.left > c && end <= c) this.play({ s: .42 + .14 * i, w: .46 + .16 * i, ms: 64, hold: .5 }); this.left = end;
    // Going over: not where the weight is but where it is heading, its place plus its speed over the rate a body falls at (the extrapolated centre of mass, Hof 2005). Too far out on one end: the same from that end
    const b = R.bal + R.balV / 3.2, u = smooth(.36, 1, Math.abs(b)); this.warn('side', u, dt, b > 0 ? { r: 1 } : { l: 1 }); const o = Math.max(clamp(R.over), smooth(.86, 1.12, Math.abs(R.press))) * (R.over > 0 || Math.abs(R.press) > .86 ? 1 : 0); this.warn('end', o, dt, R.press * R.sw > 0 ? { w: 1 } : { s: 1 }); return { on, W, v, end };
  }
  weight(R) { return clamp((Math.abs(R.press) > Math.abs(R.sup || 0) / .56 ? R.press : (R.sup || 0) / .56) * (R.sw || 1), -1, 1); } // -1: all of it on the tail, 1: on the nose
  // the surface under the board: the knocks when they are due, the rubbing twenty-five times a second
  update(R, dt, T, body) {
    if (!this.k || this.in.kind === 'key') return; this.t += dt; const mode = R?.mode, L = mode === 'rail' && R.rail ? this.steel(R, dt) : (this.rail = null); if (mode === 'ground') this.edge(R, dt); if (this.t < this.next) return; if (!R) { this.was = this.t; this.next = this.t + STEP - .004; this.mix(0, 0, 0, 0); return; } const step = Math.min(.1, this.t - this.was); this.was = this.t; this.next = this.t + STEP - .004; let s = 0, w = 0, l = 0, r = 0, fs = 0, fw = 0; const grain = .7 + .6 * Math.random(); this.flip = !this.flip;
    if (L) { const q = this.rail.q, k = L.on ? q.hum * (.35 + .65 * clamp(L.v / 9)) * lerp(.35, 1, smooth(COUNT[0], COUNT[0] + .3, L.end)) : 0, W = L.W, n = clamp(.5 + .62 * W); s = k * 2 * (1 - n) * lerp(1, grain, q.rough) + (L.on ? .40 * clamp(-W) ** 1.4 : 0); w = k * 2 * n * grain + (L.on ? .40 * clamp(W) ** 1.4 : 0); }
    else if (mode === 'ground') {
      const pw = R.sf?.powder || 0, ice = R.sf?.ice || 0, hard = clamp(.4 + ice - pw * 1.6), sp = clamp(R.speed / 14), E = smooth(.12, .55, Math.abs(R.edge)), skid = smooth(1.1, 4.5, Math.abs(R.slip)), g = clamp(((R.load || 1) - 1.4) / 1.6), W = this.weight(R), e = E * hard * sp * (1 - skid) * grain;
      w = hard * sp * (E * .17 * grain * (1 - skid) + skid * .12) * (1 + .5 * ice); s = g * E * sp * .16 * (1 - .6 * ice); if (R.edge > 0) r = e * .30; else l = e * .30; // the edge that holds is felt under the finger on its side, the pull of a turn in the heavy motor
      if (R.powder) {
        const q = R.powder, push = sp * q.gain * (.035 * q.flow + .085 * q.bank + .06 * skid * q.flow);
        s += push * (1 - .5 * W);
        w += push * (.55 + .5 * W) + .06 * sp * q.pack * grain;
      }
      if (skid > .15 && hard > .25) { const c = skid * hard * sp * (.35 + .4 * ice); if (this.flip) { fs = c * .55 * (1 - .7 * ice); fw = c * lerp(.3, .75, ice); } } // the edge lets go and bites again, over and over: chatter. On ice it is thin and high, on packed snow it comes from below
      if (Math.abs(R.press) > .4) { const a = .34 * clamp(Math.abs(W)) ** 1.4; if (W > 0) w = Math.max(w, a); else s = Math.max(s, a); }
      const fl = T?.slides?.feel; if (fl?.d > .02) { const k = clamp(fl.a * .55 + fl.d * .7); s = Math.max(s, k * .45); w = Math.max(w, k * .25 * grain); }
    } else if (mode === 'bail' && body && this.tumble > 0) { this.tumble -= step; const h = body.hit || 0; if (h > 2.2 && this.t > (this.bump || 0)) { this.bump = this.t + .13; this.play({ s: clamp(h / 11), w: clamp(h / 16), ms: 60 + h * 6, hold: .1 }); } }
    if ((mode === 'ground' || mode === 'rail') && R.speed > 5 && T?.treesNear) this.trees(R, T, this.t); // a trunk close by: a breath on that side as it goes past
    const A = this.ad, k = 1 - Math.exp(-step / 1.1), out = (n, x) => { A[n] += (x - A[n]) * k; return Math.max(0, x - A[n] * .72); }; this.mix(out('s', s) + fs, out('w', w) + fw, out('l', l), out('r', r));
  }
  // On snow: bare rock under the base, an end of the board pushed past what it bears, and an edge that is about to trip you, on the side where it digs in
  edge(R, dt) {
    if (R.sf?.rock) { this.stone = (this.stone || 0) - R.speed * dt; if (this.stone <= 0) { this.stone = .22 + .5 * Math.random(); const h = .35 + .5 * Math.random(), n = Math.random() * 2 - 1; this.knock(h * clamp(.3 + R.speed / 12), n, 50, .2); } }
    const c = R.assist?.catchV || 99, lead = R.edge * R.slip > 0 && c < 50 ? smooth(.5, 1, Math.abs(R.slip) / c) * smooth(.2, .42, Math.abs(R.edge)) : 0; this.warn('trip', lead, dt, R.edge > 0 ? { r: 1, w: .5 } : { l: 1, w: .5 }); this.warn('end', Math.abs(R.press) > .6 ? clamp(R.over) : 0, dt, R.press * R.sw > 0 ? { w: .9 } : { s: .9 });
  }
  trees(R, T, t) {
    const N = this.near; T.treesNear(R.p.x, R.p.z, e => { const dx = e.x - R.p.x, dz = e.z - R.p.z, d = Math.hypot(dx, dz); if (d > 2.6) return; const o = N.get(e) || { d: 9, t: -9 }; if (d < o.d) { o.d = d; N.set(e, o); } else if (t - o.t > 1.5 && o.d < 1.7) { o.t = t; const k = clamp((1.9 - o.d) / 1.4) * clamp(R.speed / 14), right = dx * -R.v.z + dz * R.v.x > 0; this.play({ [right ? 'r' : 'l']: .2 + .45 * k, w: .08 + .16 * k, ms: 90 + 60 * k, hold: .1 }); } }); if (N.size > 24) for (const [e] of N) if (Math.hypot(e.x - R.p.x, e.z - R.p.z) > 6) N.delete(e);
  }
  mix(s, w, l, r, now) {
    const t = this.now(), k = this.k; if (now) { const b = this.base || [0, 0, 0, 0]; [s, w, l, r] = b; } else this.base = [s, w, l, r]; let end = 0; this.V = this.V.filter(v => t < v.t + v.d); for (const v of this.V) { const q = (t - v.t) / v.d; if (q < 0) continue; const a = q < v.hold ? 1 : 1 - (q - v.hold) / Math.max(.05, 1 - v.hold); s = Math.max(s, v.s * a); w = Math.max(w, v.w * a); l = Math.max(l, v.l * a); r = Math.max(r, v.r * a); end = Math.max(end, v.t + v.d - t); }
    s = clamp(s * k); w = clamp(w * k); l = clamp(l * k); r = clamp(r * k); const quiet = s + w + l + r < .025, p = this.sent; if (quiet && (!p || p.quiet)) return; if (p && !now && !quiet && t - p.t < .09 && Math.abs(p.s - s) + Math.abs(p.w - w) + Math.abs(p.l - l) + Math.abs(p.r - r) < .04) return; this.sent = { s, w, l, r, t, quiet }; this.send(quiet ? 0 : s, quiet ? 0 : w, quiet ? 0 : l, quiet ? 0 : r, quiet ? 20 : Math.max(110, Math.min(end * 1000, 160)));
  }
  get trig() { return this.in.opt.trig !== false && !!this.in.pad?.vibrationActuator?.effects?.includes?.('trigger-rumble'); }
  send(s, w, l, r, ms) {
    const a = this.in.pad?.vibrationActuator; if (!a?.playEffect) return; const trig = this.trig; if (!trig) { s = clamp(Math.max(s, l * .7)); w = clamp(Math.max(w, r * .8)); } // PlayStation pads have no motors in the triggers, but the heavy one sits in the left grip and the light one in the right
    const o = { duration: ms, startDelay: 0, strongMagnitude: s, weakMagnitude: w }; if (trig) { o.leftTrigger = l; o.rightTrigger = r; } this.log?.push([this.now(), s, w, trig ? l : 0, trig ? r : 0, ms]); try { a.playEffect(trig ? 'trigger-rumble' : 'dual-rumble', o)?.catch?.(() => { }); } catch { }
  }
  stop() { this.V.length = 0; this.base = null; if (this.sent && !this.sent.quiet) { this.sent = { s: 0, w: 0, l: 0, r: 0, t: this.now(), quiet: true }; this.send(0, 0, 0, 0, 20); } }
}
