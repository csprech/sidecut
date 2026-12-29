// The sound of the friends around you: the snow under their boards, their rails, landings and falls, each from where he is. Simpler than your own ride (two bands of noise and a hum instead of twenty bands and ringing steel), for you hear it from some metres away.
// The three nearest have a voice of their own that never stops; single blows come from four places of their own. Nobody around: nothing is worked out.
import { Place } from './place.js';
export const CO = 3, CN = 10; // per voice: how much he is there 0 to 1, what he does (M in dsp.js), metres right, up, ahead, metres around what stands between, speed, slip, powder, rail (0 none, 1 steel, 2 wood) or the motor's rpm
const BL = 32, TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, amp = d => Math.exp(d * .11512925464970229), loud = d => d > 6 ? Math.pow(6 / d, .95) : Math.pow(6 / Math.max(1.5, d), .5);
class Band { constructor() { this.x = this.y = 0; this.g = this.t = 0; } tune(f, q, sr) { const g = Math.tan(Math.PI * Math.min(f, sr * .45) / sr), k = 1 / q; this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2; this.n = Math.sqrt(1.5 * q * sr / (TAU / 4 * f)) * k; /* white noise comes out at a level of one */ } }

export class Company {
  constructor(sr) { this.sr = sr; this.v = Array.from({ length: CO }, () => ({ at: new Place(sr, 8), low: new Band(), hiss: new Band(), hum: new Band(), on: false, ph: 0, l: 0, m: 0, mt: 0, rpm: 0, ou: 0 })); this.blows = Array.from({ length: 4 }, () => new Place(sr, 8)); this.places = [...this.v.map(v => v.at), ...this.blows]; this.next = 0; }
  // once per picture. p: the parameters, i: where ours begin
  aim(p, i, h, live, look) {
    const a8 = h.a8; for (let n = 0; n < CO; n++, i += CN) {
      const v = this.v[n], here = clamp(p[i]) * live; if (!(here > .001)) { v.low.t = v.hiss.t = v.hum.t = v.mt = 0; continue; } const m = p[i + 1], x = p[i + 2], y = p[i + 3], z = p[i + 4], d = Math.max(.5, Math.hypot(x, y, z)), s = Math.max(0, p[i + 6]), slip = Math.abs(p[i + 7]), pw = clamp(p[i + 8]), K = .55 * here * loud(d), was = v.on; v.on = true; if (!was) { v.at.clear(); v.at.new = true; }
      h.g = 1; h.a8 = a8; h.o = p[i + 5] > 0 ? p[i + 5] - .15 : -9; h.lead = d; v.at.aim(x, y, z, d, h); const ground = m === 1, rail = m === 3, fall = m === 4, skid = ground ? clamp((slip - .35) / 4.65) : fall ? .5 : 0, go = ground || fall ? s / (s + 7) : 0; // faster is louder, a skid roars, powder only whispers
      v.low.tune(lerp(200, 580, clamp(s / 25)), .55, this.sr); v.hiss.tune(lerp(lerp(1650, 3100, clamp(s / 25)) + 800 * skid, 1250, pw), .52, this.sr); v.low.t = K * go * amp(-28.5 + 7 * pw + 5 * skid); v.hiss.t = K * go * amp(-34.5 + 14.5 * skid * (1 - .5 * pw) - 5.5 * pw);
      if (rail) { const w = p[i + 9] === 2; v.hum.tune((w ? 340 : 1180) * lerp(.85, 1.2, clamp(s / 14)), w ? 2 : 5, this.sr); v.hum.t = K * clamp(s / 9) * amp(w ? -28 : -27); v.hiss.t = K * clamp(s / 9) * amp(-42); } else v.hum.t = 0; if (m === 6) { v.mt = K * amp(-16); v.rpm = p[i + 9]; v.low.t = K * clamp(s / 12) * amp(-30); } else v.mt = 0;
    } h.a8 = a8; h.g = 1; for (const q of this.blows) if (q.life > 0) { q.life--; look(q); }
  }
  spot(x, y, z, o, look) { const q = this.blows[this.next = (this.next + 1) % this.blows.length]; q.clear(); q.quiet = 0; q.px = x; q.py = y; q.pz = z; q.o = o; q.new = true; q.life = 240; look(q); return q; }
  run(wn, y1, y2, send, dt, rnd) {
    for (const v of this.v) {
      if (!v.on) continue; const x = v.at.x, { low, hiss, hum } = v; let any = v.m + v.mt; v.ou += -v.ou * dt / .12 + Math.sqrt(2 * dt / .12) * (rnd() + rnd() + rnd() + rnd() - 2) * 1.732; const fl = Math.exp(.3 * clamp(v.ou, -2.5, 2.5) - .05);
      for (const b of [low, hiss, hum]) { const g0 = b.g, g1 = b.g += (b.t * (b === hum ? 1 : fl) - g0) * .035; any += g1 + b.t; if (g0 < 1e-6 && g1 < 1e-6 || !b.n) continue; const { a1, a2, a3 } = b, dg = (g1 - g0) / BL; let s1 = b.x, s2 = b.y, g = g0; for (let j = 0; j < BL; j++) { g += dg; const v3 = wn[b === hiss ? j : BL - 1 - j] * b.n - s2, w1 = a1 * s1 + a2 * v3, w2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * w1 - s1; s2 = 2 * w2 - s2; x[j] += w1 * g; } b.x = s1; b.y = s2; }
      v.m += (v.mt - v.m) * .02; if (v.m > 1e-5) { const f = Math.max(12, v.rpm / 30) * dt / BL; let ph = v.ph, l = v.l; for (let j = 0; j < BL; j++) { ph += f; if (ph >= 1) ph -= 1; const e = Math.exp(-ph * 5); l += ((e - .2) * (1 + .5 * wn[j]) - l) * .11; x[j] += l * v.m; } v.ph = ph; v.l = l; } // two cylinders, two strokes: one bang every half turn
      for (let j = 0; j < BL; j++) send[j] += x[j] * .4; if (any < 1e-5) v.on = false;
    } for (const q of this.places) q.run(y1, y2, dt);
  }
  reset() { for (const v of this.v) { v.l = 0; for (const b of [v.low, v.hiss, v.hum]) b.x = b.y = b.g = 0; } for (const q of this.places) q.clear(); }
}
// one blow: a what (0 pop, 1 landing, 2 rail, 3 fall, 4 step), b how hard, m/s, k powder 0 to 1, d metres away. S is the synthesizer
export function blow(S, a, b, k, at, d) {
  const w = d / S.c, K = .8 * loud(d), deep = clamp(k * 1.6); if (a === 0) { S.puff(1500, 420, .7, .05, K * amp(-35 + 1.5 * b) * (1 - .5 * deep), .002, at, w); S.tone(170, 90, .07, K * amp(-36 + b) * (1 - .6 * deep), 0, 0, at, w); }
  else if (a === 1) { const q = Math.pow(clamp(b, .3, 12) / 5, .9); S.tone(lerp(125, 80, deep), 42, .10 + .08 * deep, K * amp(-22) * q, 0, 0, at, w); S.puff(lerp(1500, 420, deep), lerp(420, 130, deep), .5, .10 + .16 * deep, K * amp(-26 - 3 * deep) * q, .004 + .018 * deep, at, w, .6); }
  else if (a === 2) { const q = clamp(b / 3, .3, 1.5), f = 820 + 260 * S.rnd(); S.tone(f, f * .99, .22, K * amp(-31) * q, 0, 0, at, w); S.tone(f * 2.62, f * 2.6, .12, K * amp(-36) * q, 0, 0, at, w); S.puff(3400, 1500, .8, .03, K * amp(-26) * q, .001, at, w); }
  else if (a === 3) { const q = clamp(b / 7, .3, 1.4); S.tone(82, 38, .16, K * amp(-21) * q, 0, 0, at, w); S.puff(600, 160, .5, .32, K * amp(-23) * q, .01, at, w, .5); }
  else { S.play('step', K * amp(-33) * Math.sqrt(1 - .8 * deep), { at, wait: w, lp: 8000 }); if (deep > .1) S.play('soft', K * amp(-32) * Math.sqrt(deep), { at, wait: w, lp: 6000 }); }
}
