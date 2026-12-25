// What comes through the hands. Every knock is a voice with its own length and fading; twenty-five times a second they are mixed with what the board is rubbing on, and sent. Hands get used to a steady hum within a second, and so does this one: what stays the same fades away, what changes comes through.
import { clamp, smooth, lerp } from './util.js';
const STEP = .04;
export class Haptics {
  constructor(input) { this.in = input; this.V = []; this.t = 0; this.next = 0; this.was = 0; this.ad = { s: 0, w: 0 }; this.near = new Map(); this.sent = null; this.log = null; }
  get k() { const r = this.in.opt.rumble; return r === true || r === undefined ? 1 : +r || 0; }
  // s: heavy motor, w: light motor, l and r: the triggers, each 0 to 1. ms: how long. hold: how much of it stays level before it fades
  play(v) { if (!this.k || this.in.kind === 'key') return; this.V.push({ s: clamp(v.s || 0), w: clamp(v.w || 0), l: clamp(v.l || 0), r: clamp(v.r || 0), t: this.now() + (v.after || 0), d: Math.max(30, v.ms || 60) / 1000, hold: v.hold ?? .35 }); if (this.V.length > 12) this.V.shift(); if (!v.after) this.mix(0, 0, 0, 0, true); }
  now() { return performance.now() / 1000; }
  event(e, R) {
    const pw = R.sf?.powder || 0, side = (e.beta || 0) * (R.setup?.goofy ? -1 : 1);
    if (e.type === 'pop') { const k = clamp(e.v / 3.2); this.play({ r: .25 + .5 * k, w: .12 + .25 * k, s: .06 + .14 * k, ms: 45 + 25 * k, hold: .2 }); }
    else if (e.type === 'land' && e.air > .15) { // hard snow is a crack, powder a push. A big one comes twice: the board, then the knees
      const k = clamp(e.impact / 9), hard = 1 - .75 * smooth(.1, .6, pw); this.play({ s: (.12 + .88 * k) * lerp(.7, 1, hard), w: (.1 + .7 * k) * hard, ms: 70 + e.impact * 13 + pw * 90, hold: .3 }); if (e.impact > 4.5) this.play({ s: .18 + .3 * k, ms: 110, after: .11, hold: .1 }); if (e.sketchy || e.sketch) for (let i = 0; i < 3; i++) this.play({ [(i & 1) === (side > 0 ? 1 : 0) ? 'l' : 'r']: .4 - i * .1, w: .12, ms: 70, after: .12 + i * .1 });
    } else if (e.type === 'railOn') { const h = e.hit || 0, c = e.clip || 0, hum = { box: [.34, .12, 60], wood: [.3, .25, 80], log: [.4, .25, 90] }[e.kind] || [.16, .55, 42]; this.play({ s: hum[0] + .1 * h + .5 * c, w: hum[1] + .08 * h + .3 * c, ms: hum[2] + 14 * h + 70 * c, hold: .15 }); if (/box|wood|log/.test(e.kind || '') === false) this.play({ w: .28 + .05 * h, ms: 150, after: .045, hold: 0 }); } // steel rings on, a box is dull
    else if (e.type === 'clank') this.play({ s: clamp((e.v - 1.5) / 5) * .6, w: clamp(e.v / 5) * .6, ms: 45 + e.v * 11, hold: .2 });
    else if (e.type === 'slap') this.play({ w: clamp(e.v / 6) * .4, [e.end > 0 ? 'l' : 'r']: clamp(e.v / 8) * .3, ms: 40, hold: .1 });
    else if (e.type === 'grab') this.play({ s: .06, w: .34, ms: 45, hold: .15 }); // the glove meets the edge: from here the stick bones it
    else if (e.type === 'crack') this.play({ w: clamp(e.v * .3), ms: 40, hold: .1 });
    else if (e.type === 'fold') this.play({ s: clamp(e.v * .14), ms: 90, hold: .2 });
    else if (e.type === 'whumpf') this.play({ s: .65, w: .12, ms: 220, hold: .35 });
    else if (e.type === 'slab') this.play({ s: .95, w: .55, ms: 380, hold: .45 });
    else if (e.type === 'airbag') this.play({ s: .55, w: .75, ms: 200, hold: .25 });
    else if (e.type === 'bail') { this.play({ s: 1, w: .8, ms: 260, hold: .4 }); this.tumble = 1.6; }
  }
  // the surface under the board, one look per frame
  update(R, dt, T, body) {
    if (!this.k || this.in.kind === 'key') return; this.t += dt; if (this.t < this.next) return; if (!R) { this.was = this.t; this.next = this.t + STEP - .004; this.mix(0, 0, 0, 0); return; } const step = Math.min(.1, this.t - this.was); this.was = this.t; this.next = this.t + STEP - .004; let s = 0, w = 0, l = 0, r = 0, fs = 0, fw = 0; const grain = .7 + .6 * Math.random(), tick = Math.floor(this.t * 21) & 1;
    if (R.mode === 'rail') { const k = clamp(Math.abs(R.rv) / 10), q = { box: [.07, .03], wood: [.16, .12], log: [.22, .14] }[R.rail?.kind] || [.02, .17], t = clamp((Math.abs(R.bal) - .35) / .5); s = q[0] * (.4 + k) * (/wood|log/.test(R.rail?.kind) ? .5 + grain * .6 : 1); w = q[1] * (.35 + k) * grain; { const a = t * t * .75; if (R.bal > 0) r = a; else l = a; if (!this.trig) fs = a * .5; } /* starting to tip: on the side you are falling to */ if (Math.abs(R.press) > .4) fw = clamp(R.over) * .4; }
    else if (R.mode === 'ground') {
      const pw = R.sf?.powder || 0, ice = R.sf?.ice || 0, hard = clamp(.4 + ice - pw * 1.6), sp = clamp(R.speed / 14), E = smooth(.12, .55, Math.abs(R.edge)), skid = smooth(1.1, 4.5, Math.abs(R.slip)), g = clamp(((R.load || 1) - 1.4) / 1.6);
      w = hard * sp * (E * .20 * grain * (1 - skid) + skid * .12); s = g * E * sp * .16; if (skid > .15 && hard > .25) { const c = skid * hard * sp * (.35 + .4 * ice); if (tick) { fs = c * .55; fw = c * .3; } } /* the edge lets go and bites again, over and over: chatter */ if (Math.abs(R.press) > .4) { const a = clamp(R.over) * .6; if (R.press * R.sw > 0) r = Math.max(r, a); else l = Math.max(l, a); if (!this.trig) fs = Math.max(fs, a * .5); }
      const fl = T?.slides?.feel; if (fl?.d > .02) { const k = clamp(fl.a * .55 + fl.d * .7); s = Math.max(s, k * .45); w = Math.max(w, k * .25 * grain); }
    } else if (R.mode === 'bail' && body && this.tumble > 0) { this.tumble -= step; const h = body.hit || 0; if (h > 2.2 && this.t > (this.bump || 0)) { this.bump = this.t + .13; this.play({ s: clamp(h / 11), w: clamp(h / 16), ms: 60 + h * 6, hold: .1 }); } }
    if (R.mode !== 'bail' && R.speed > 5 && T?.treesNear) this.trees(R, T, this.t); // a trunk close by: a breath on that side as it goes past
    const A = this.ad, k = 1 - Math.exp(-step / 1.1); A.s += (s - A.s) * k; A.w += (w - A.w) * k; this.mix(Math.max(0, s - A.s * .72) + fs, Math.max(0, w - A.w * .72) + fw, l, r);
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
    const a = this.in.pad?.vibrationActuator; if (!a?.playEffect) return; const trig = this.trig; if (!trig) { w = clamp(Math.max(w, (l + r) * .45)); } // pads without motors in the triggers feel it in the light motor
    const o = { duration: ms, startDelay: 0, strongMagnitude: s, weakMagnitude: w }; if (trig) { o.leftTrigger = l; o.rightTrigger = r; } this.log?.push([this.now(), s, w, l, r]); try { a.playEffect(trig ? 'trigger-rumble' : 'dual-rumble', o)?.catch?.(() => { }); } catch { }
  }
  stop() { this.V.length = 0; this.base = null; if (this.sent && !this.sent.quiet) { this.sent = { s: 0, w: 0, l: 0, r: 0, t: this.now(), quiet: true }; this.send(0, 0, 0, 0, 20); } }
}
