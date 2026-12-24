// What the snow under the board does: how it slides, how hard an edge can push against it before it breaks, how deep the board goes in, what it takes out of a landing.
// The ground stores how groomed, how powdery and how icy each spot is. How cold it is decides the rest: the same groomed run is hard at minus fifteen, soft around zero and slush at plus five.
// Glide follows Wolfsperger, Meyer and Gilgien 2021 (Front. Mech. Eng. 7:728722, snowboards, set against winter snow at -6 = 1). Edge hold and penetration follow Moessner and Innerhofer (J. Glaciol.):
// what an edge can hold grows with how deep it is pressed in, so it needs weight on it and an angle, and the harder the snow the more of both.
import { clamp, lerp, smooth } from './util.js';
// air temperature at the time each place is ridden, degrees C
const TEMP = { mammoth: -2, laax: -5, whistler: -1, niseko: -9, thompson: -9, jackson: -8, baldface: -8, selector: -7, montana: -7, aspen: -6, livigno: -7, genting: -15, phoenix: -12, rosa: 4 };
export const tempOf = T => T.spec?.env?.temp ?? TEMP[T.spec?.base?.loc] ?? -6;

//          glide  hold  from   to   skid  brittle  deep  give  chatter
const ICE = [.80, .62, .10, .62, .42, .45, 0, .004, 1], HARD = [1.10, 1.62, .05, .40, .66, .9, 0, .018, .55], PACKED = [1, 1.67, .02, .30, .74, 1.15, 0, .035, .18], SOFT = [.86, 1.58, .02, .26, .80, 1.6, .012, .055, .05],
  LOOSE = [1.3, 1.45, .02, .24, .82, 1.7, .08, .11, 0], DEEP = [1.7, 1.28, .01, .20, .92, 2.4, .42, .34, 0], SLUSH = [1.12, 1.24, .02, .30, .88, 2.2, .015, .10, 0];
const KEYS = ['glide', 'hold', 'from', 'to', 'skid', 'brittle', 'deep', 'give', 'chatter'], mixed = new Float64Array(KEYS.length);
const mix = (B, k) => { if (k > 0) for (let i = 0; i < mixed.length; i++) mixed[i] += (B[i] - mixed[i]) * k; };

// glide: friction against winter snow. hold: the most an edge can push sideways, times the weight on it. from, to: how far the board has to be on edge before it starts to hold, and until it holds all it can, radians
// skid: what a board standing across the way it goes gives in friction. brittle: how fast it may slip (m/s) before the hold is gone for good: ice lets go at once, slush only slowly
// deep: loose snow to sink into, m. give: how far it lets a landing in, m. crust: 0-1, a skin that breaks when it is pushed. wet, hard: 0-1, for sound
export function snowAt(T, sf, o = {}) {
  if (T.packed !== T.spec) { T.packed = T.spec; T.pack = null; } const t = T.pack ??= tempOf(T), wet = smooth(0, 9, t) * (1 - .5 * (T.fresh || 0)), cold = smooth(-5, -16, t), mild = smooth(-6, -1, t), pw = clamp(sf.powder), ice = clamp(sf.ice), skin = smooth(.22, .6, ice) * smooth(.3, .6, pw);
  for (let i = 0; i < mixed.length; i++) mixed[i] = PACKED[i]; mix(HARD, cold); mix(SOFT, mild * (1 - wet)); mix(SLUSH, smooth(0, .8, wet)); mix(LOOSE, smooth(.05, .36, pw)); mix(DEEP, smooth(.36, .92, pw)); mix(ICE, ice * (1 - skin) * (1 - wet * .7) * (1 - .8 * smooth(.2, .7, pw)));
  KEYS.forEach((k, i) => { o[k] = mixed[i]; }); if (sf.rock) { o.hold *= .4; o.deep = 0; } o.crust = skin; o.wet = wet; o.hard = clamp(lerp(.55 + .25 * cold - .2 * mild, 1, ice) * (1 - .6 * wet) * (1 - .9 * smooth(.05, .8, pw)));
  o.kind = skin > .4 ? 'crust' : ice > .55 && pw < .4 ? 'ice' : pw > .7 ? 'deep powder' : pw > .22 ? 'packed powder' : wet > .35 ? 'slush' : cold > .5 ? 'hard groomed' : mild > .5 ? 'soft groomed' : 'groomed'; return o;
}
