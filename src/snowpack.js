// What the snow under the board does: how it slides, how hard an edge can push against it before it breaks, how deep the board goes in, what it takes out of a landing.
// The ground stores how groomed, how powdery and how icy each spot is. How cold it is decides the rest: the same groomed run is hard at minus fifteen, soft around zero and slush at plus five.
// Glide follows Wolfsperger, Meyer and Gilgien 2021 (Front. Mech. Eng. 7:728722, table 5, waxed snowboards, set against winter snow at -6 = 1): what it is at the speed where it is least, see baseMu below. Edge hold and penetration follow Moessner and Innerhofer (J. Glaciol.):
// what an edge can hold grows with how deep it is pressed in, so it needs weight on it and an angle, and the harder the snow the more of both.
import { clamp, lerp, smooth } from './util.js';
// air temperature at the time each place is ridden, degrees C
const TEMP = { mammoth: -2, laax: -5, whistler: -1, niseko: -9, thompson: -9, jackson: -8, baldface: -8, selector: -7, montana: -7, aspen: -6, livigno: -7, genting: -15, phoenix: -12, rosa: 4 };
export const tempOf = T => T.spec?.env?.temp ?? TEMP[T.spec?.base?.loc] ?? -6;

//          glide  hold  from   to   skid  brittle  deep  give  chatter   toss  rise  layer  heft  fine  lump
const ICE = [.65, .62, .10, .62, .42, .45, 0, .004, 1, .34, .26, .002, 880, .50, .0035], HARD = [1.15, 1.62, .05, .40, .66, .9, 0, .018, .55, .42, .44, .011, 480, .36, .007],
  PACKED = [1, 1.67, .02, .30, .74, 1.15, 0, .035, .18, .50, .60, .024, 400, .30, .011], SOFT = [.74, 1.58, .02, .26, .80, 1.6, .012, .055, .05, .55, .68, .034, 350, .22, .016],
  LOOSE = [1.12, 1.45, .02, .24, .82, 1.7, .08, .11, 0, .68, .90, .07, 180, .45, .018], DEEP = [1.47, 1.28, .01, .20, .92, 2.4, .42, .34, 0, .92, 1.08, .20, 90, .80, .022],
  SLUSH = [1.15, 1.24, .02, .30, .88, 2.2, .015, .10, 0, .58, .74, .036, 550, .20, .024];
const KEYS = ['glide', 'hold', 'from', 'to', 'skid', 'brittle', 'deep', 'give', 'chatter', 'toss', 'rise', 'layer', 'heft', 'fine', 'lump'], mixed = new Float64Array(KEYS.length);
const mix = (B, k) => { if (k > 0) for (let i = 0; i < mixed.length; i++) mixed[i] += (B[i] - mixed[i]) * k; };

// glide: friction against winter snow. hold: the most an edge can push sideways, times the weight on it. from, to: how far the board has to be on edge before it starts to hold, and until it holds all it can, radians
// skid: what a board standing across the way it goes gives in friction. brittle: how fast it may slip (m/s) before the hold is gone for good: ice lets go at once, slush only slowly
// toss, rise, layer, heft, fine, lump: what flies when the board is thrown across (spray.js). toss: share of the speed against the base a piece leaves with. rise: how far the snow turns that speed upward, radians, besides the tilt of the board
// layer: how thick a layer is pushed off, m. heft: kg in a cubic metre of it. fine: share of it that is fine enough to hang in the air. lump: how large the big pieces are, m (radius)
// deep: loose snow to sink into, m. give: how far it lets a landing in, m. crust: 0-1, a skin that breaks when it is pushed. wet, hard: 0-1, for sound
// Friction of the base over the weight on it, for a base with the wax of everyday. At a walk the film of water under the board is not there yet, and it drags nearly twice as hard: that is why one stands still on a road of four degrees.
// Least at about 7 m/s, .043-.048 on winter snow; from there it rises again, by .001-.002 for every m/s on dry snow and up to .004 on wet snow, where the water hangs on to the base. Nobody has measured beyond 16 m/s, so there it stays. What loose snow takes away on top of this has its own speeds (cliff.js)
export const baseMu = (sn, v, wax = .8) => .046 * lerp(1.884, .779, wax) * sn.glide * (1 + .8 * Math.exp(-v * v / 9) + (.028 + .017 * sn.wet) * clamp(v - 7, 0, 9) * (1 - clamp(sn.deep / .08)));
// What holds back a rider who only glides, m/s2: snow and air. For the drawn paths of the builder and the shovel
const gl = {}; export const coasting = (T, sf, v) => { const pw = clamp(sf.powder); return 9.81 * baseMu(snowAt(T, sf, gl), v) + .0036 * v * v + pw * (.32 + .0048 * v * v); };
export function snowAt(T, sf, o = {}) {
  if (T.packed !== T.spec) { T.packed = T.spec; T.pack = null; } const t = T.pack ??= tempOf(T), wet = smooth(0, 9, t) * (1 - .5 * (T.fresh || 0)), cold = smooth(-5, -16, t), mild = smooth(-6, -1, t), pw = clamp(sf.powder), ice = clamp(sf.ice), skin = smooth(.22, .6, ice) * smooth(.3, .6, pw);
  for (let i = 0; i < mixed.length; i++) mixed[i] = PACKED[i]; mix(HARD, cold); mix(SOFT, mild * (1 - wet)); mix(SLUSH, smooth(0, .8, wet)); mix(LOOSE, smooth(.05, .36, pw)); mix(DEEP, smooth(.36, .92, pw)); mix(ICE, ice * (1 - skin) * (1 - wet * .7) * (1 - .8 * smooth(.2, .7, pw)));
  KEYS.forEach((k, i) => { o[k] = mixed[i]; }); if (sf.rock) { o.hold *= .4; o.deep = 0; } o.toss *= 1 - .3 * skin; o.fine *= 1 - .45 * skin; o.lump *= 1 + .9 * skin; /* a skin breaks into plates */ o.crust = skin; o.wet = wet; o.hard = clamp(lerp(.55 + .25 * cold - .2 * mild, 1, ice) * (1 - .6 * wet) * (1 - .9 * smooth(.05, .8, pw)));
  o.kind = skin > .4 ? 'crust' : ice > .55 && pw < .4 ? 'ice' : pw > .7 ? 'deep powder' : pw > .22 ? 'packed powder' : wet > .35 ? 'slush' : cold > .5 ? 'hard groomed' : mild > .5 ? 'soft groomed' : 'groomed'; return o;
}
