// Weather that comes and goes. Nothing is drawn here: this decides how cloud, wind, fog and snowfall change, and how much new snow lies on the ground.
import { clamp, lerp, smooth } from './util.js';
// cloud 0-1, haze, snowfall 0-1, wind in m/s, fog as density per metre
export const KINDS = {
  clear: { name: 'Clear', cloud: .08, haze: .7, snow: 0, wind: 1.4, fog: 0 },
  broken: { name: 'Broken cloud', cloud: .47, haze: .9, snow: 0, wind: 2.8, fog: 0 },
  windy: { name: 'Windy', cloud: .2, haze: .8, snow: 0, wind: 8.5, fog: 0 },
  overcast: { name: 'Overcast', cloud: .82, haze: 1.8, snow: 0, wind: 2, fog: .00006 },
  light: { name: 'Light snow', cloud: .84, haze: 2.4, snow: .4, wind: 1.6, fog: .0007 },
  storm: { name: 'Storm', cloud: .95, haze: 4, snow: 1, wind: 7.5, fog: .0034 },
  fog: { name: 'Low cloud', cloud: .30, haze: 1.3, snow: 0, wind: 1.1, fog: .0052 },
};
// what tends to follow what: cloud thickens before it snows, and breaks up before it clears
const NEXT = { clear: { broken: 6, windy: 3, fog: 1 }, windy: { clear: 4, broken: 6 }, broken: { clear: 3, overcast: 6, windy: 2 }, overcast: { light: 6, broken: 2, fog: 2 }, light: { storm: 5, overcast: 2, broken: 2, fog: 1 }, storm: { light: 6, broken: 4 }, fog: { broken: 5, clear: 3, overcast: 2 } };
const KEYS = ['cloud', 'haze', 'snow', 'wind', 'fog', 'valley'], TURN = 48;
export const oldFog = E => { const s = (E.snow || 0) + Math.max(0, (E.haze ?? 1) - 2) * .12; return s * s * 1.1e-3; };
export const kindOf = E => (E.snow || 0) >= .3 ? 'light' : (E.cloud ?? .3) > .62 ? 'overcast' : (E.wind ?? 1.5) > 4 ? 'windy' : (E.cloud ?? .3) > .34 ? 'broken' : 'clear';

export class Weather {
  constructor(rnd = Math.random) { this.rnd = rnd; this.now = {}; this.fresh = 0; this.t = 0; this.begin({}, 'place'); }
  // mode: 'live' changes by itself, 'place' stays as the mountain was set up, or one of KINDS and stays there
  begin(env, mode) { const E = this.home = { cloud: env.cloud ?? .3, haze: env.haze ?? 1, snow: env.snow || 0, wind: env.wind ?? 1.5, fog: oldFog(env), valley: env.valley || 0 }; this.kind = this.base = kindOf(env); this.fresh = 0; this.k = 1; this.mode = 'place'; this.from = this.to = E; this.wait = 50 + this.rnd() * 50; this.mix(); this.set(mode, true); }
  set(mode, now) { if (!KINDS[mode] && mode !== 'live') mode = 'place'; if (mode === this.mode) return; this.mode = mode; if (mode === 'place') { this.turn(null, now); this.fresh = 0; } else if (mode !== 'live') this.turn(mode, now); else this.wait = Math.min(this.wait, 40); }
  // start changing to another kind. The place's own weather stands in for the kind it is nearest to
  turn(kind, now) { const own = !kind || this.mode === 'live' && kind === this.base; this.kind = kind || this.base; this.from = { ...this.now }; this.to = own ? this.home : { ...KINDS[kind], valley: kind === 'fog' ? Math.max(.5, this.home.valley) : KINDS[kind].cloud < .6 ? this.home.valley : 0 }; this.k = now ? 1 : 0; this.wait = (kind === 'storm' ? 80 : 110) + this.rnd() * 120; this.mix(); }
  next() { const L = Object.entries(NEXT[this.kind] || NEXT.clear).map(([k, w]) => [k, w * (k === this.base ? 2 : 1)]); let r = this.rnd() * L.reduce((s, x) => s + x[1], 0); for (const [k, w] of L) if ((r -= w) <= 0) return k; return L[0][0]; }
  mix() { // cloud arrives before the snow and leaves after it
    const { from: a, to: b, k, now } = this, soon = smooth(0, .62, k), late = smooth(.38, 1, k); for (const q of KEYS) { const x = a[q] ?? 0, y = b[q] ?? 0, up = y > x, first = q === 'cloud' || q === 'haze' ? up : q === 'wind' ? true : !up; now[q] = k >= 1 ? y : lerp(x, y, first ? soon : late); } return now;
  }
  get moving() { return this.mode !== 'place' || this.k < 1; }
  step(dt) {
    if (!this.moving) { this.gust = 1; return this.now; } this.t += dt; if (this.k < 1) this.k = Math.min(1, this.k + dt / TURN); else if (this.mode === 'live' && (this.wait -= dt) <= 0) this.turn(this.next()); const E = this.mix(), t = this.t;
    this.gust = 1 + smooth(2, 7, E.wind) * (.07 * Math.sin(t * .061) + .05 * Math.sin(t * .137 + 2)); /* it swells and drops over minutes. The gusts themselves travel: wind.js */ this.fresh = clamp(this.fresh + (E.snow > .04 ? E.snow * 9e-4 : -6e-5) * dt, 0, .32); return E;
  }
  // 0-1: how far new snow has covered what was there
  get cover() { return smooth(0, .2, this.fresh); }
  get text() { const E = this.now, p = [this.kind === this.base && this.mode !== this.kind && this.to === this.home ? (E.snow > .7 ? 'Heavy snow' : E.snow > .04 ? 'Light snow' : KINDS[this.base].name) : KINDS[this.kind].name, `wind ${Math.round(E.wind * 3.6)} km/h`]; if (this.fresh > .008) p.push(`${Math.round(this.fresh * 100)} cm of new snow`); return p.join(', '); }
}
