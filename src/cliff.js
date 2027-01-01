// Big mountain: what deep snow does to a hard landing, what an edge can hold where it is steep, where a rider can stand there, and how thin the air is.
// Deep snow stops a board like a crash barrier stops a car: it is pressed together under the base, layer after layer, and has to be brought up to speed as well. Plastic wave in snow after Wakahama and Sato (J. Glaciol. 1977), densities and
// strengths by hand hardness after the ICSSG classification (2009). Checked against what people did: 78 m head first left a hole of 3.7 m, 26 to 30 m on a board into very deep snow is ridden away, 10 m onto a hard flat is not.
import { clamp, lerp, smooth, wrap } from './util.js'; import { footprintDistance, solids } from './solid.js';
import { PLUNGE } from './powderData.js'; import { WIND_FIT } from './windData.js';

// Interpolate the 32-case coupled 76 kg MPM deep-snow landing plunge table.
export function interpolatePlunge(vn, vp, depth, dense, pitchDeg, o = {}) {
  const n = clamp((vn - 4) / 6), p = clamp((vp - 5) / 8), d = clamp((depth - .25) / .40), r = clamp(dense), a = clamp((pitchDeg + 8) / 16);
  o.peakG = o.dragG = o.torque = o.hole = o.exitRatio = 0;
  for (let i = 0; i < 32; i++) {
    const w = (i & 16 ? n : 1 - n) * (i & 8 ? p : 1 - p) * (i & 4 ? d : 1 - d) * (i & 2 ? r : 1 - r) * (i & 1 ? a : 1 - a);
    if (!w) continue;
    const row = PLUNGE[i];
    o.peakG += w * row[5]; o.dragG += w * row[6]; o.torque += w * row[7]; o.hole += w * row[8]; o.exitRatio += w * row[9];
  }
  return o;
}
// Bounded MPM pitching-torque nudge (rad/s^2) when diving into deep snow at pitchDeg (+ nose down).
export const plungePitch = (vn, vp, U, pitchDeg) => {
  if (!(U?.deep > .12 && U?.loose > .1)) return 0;
  const q = interpolatePlunge(vn, vp, U.deep, 1 - U.loose, pitchDeg);
  return clamp(-q.torque / 2200, -1.6, 1.6) * smooth(.12, .5, U.deep) * U.loose;
};

const M = 76, G = 9.81, BODY = .86, PACK = 430, BASE = .34; // rider with gear, kg. PACK: what the snow under the board is pressed to, kg/m3. BASE: the board's base that lies on it, m2
// What snow z metres in does to a board that goes down at v, m/s2 on the whole rider. loose: 1 fresh and light, 0 packed by the wind
export const resist = (z, v, loose) => { const r = Math.min(360, lerp(240, 90, loose) * (1 + .7 * z)), a = 1 + 2 * z; return BASE * (r * PACK / (PACK - r) * v * v + lerp(9000, 1500, loose) * a * a) / M; };
// How far the board can go into the snow of this place, measured straight into the slope, m, and how loose that snow is. Places with a survey know how much snow lies there, elsewhere only how powdery it is
export function under(T, x, z, sf, ny, o = {}) {
  const d = T.hit?.d, p = clamp(sf.powder), i = Math.floor(x + (T.ix ?? 512)), j = Math.floor(z + (T.iz ?? 1024)); o.loose = d ? d.soft ? .7 : 0 : sf.rock ? 0 : smooth(.28, .85, p);
  const q = d ? d.soft ? 1.1 : 0 : T.depthAt ? T.depthAt(x, z) : T.own && i >= 0 && j >= 0 && i < 1024 && j < 2048 ? T.own.snow[j * 1024 + i] * .02 : 1.3 * smooth(.25, 1, p); o.deep = o.loose > 0 ? Math.max(0, q - .04) * ny * smooth(0, .15, o.loose) : 0; return o;
}
// What a rider can still take once the legs are used up, as a part of what goes on a hard slope: down in a hole the board cannot slide away under the knock
export const bear = U => lerp(1.1, .85, smooth(.15, .7, U.deep));
// What ploughing through deep snow costs along the slope, m/s2: legs and board push through it, across the way they go twice as wide
export const slog = (z, sp, side) => .13 * z * sp * sp * (1 + 2.2 * side * side);
// How deep a board runs in loose snow at speed sp, as a part of what it would sink in: it planes, but only as far as the snow gives lift. Snow that is packed underneath (d: metres of it) carries sooner than a metre of cold powder.
// Wu et al. 2006 (planing on compressible snow): fresh powder lets the air out and gives little lift. In a metre of it a board here runs 17 cm deep, on 40 cm over a packed bed 6 to 10
export const run = (sp, d) => lerp(lerp(.24, .15, smooth(7, 19, sp)), lerp(.44, .39, smooth(7, 24, sp)), smooth(.35, 1.3, d));
// What the depth costs a slow board is eased, or everybody would be stuck in every dip and on every run-out: the part of the drag that is there at any speed
export const ease = (sp, d) => 1 - .45 * smooth(.35, 1.3, d) * smooth(13, 5, sp);
// A turn in loose snow is made by throwing snow aside, and the board has to meet it at an angle to do so: some of that push holds the rider back. deep: how loose (0 to .42), lat: push to the side, m/s2
export const plough = (deep, lat, sp) => .22 * smooth(.02, .4, deep) * Math.abs(lat) * smooth(2, 6, sp);
// After a hard landing the legs stay deep for a while: how much of them is still gone, 0 to 1, for a speed of vn into the slope
export const spent = vn => clamp((vn - 4.2) / 7.5);
// One landing worked out beforehand. vn: speed into the slope, sp: along it, arm: how far the legs still bend, m, legs: their push in body weights. left: speed they could not take, hole: how deep the board goes, m,
// lost: what it costs along the slope, m/s, back: how far to lean back for it, radians
export function plunge(vn, sp, U, arm, legs, gn = 7) {
  let v = vn, b = vn, z = 0, top = 0, s = 0, left = 0, sum = 0, w = sp, out = false; const h = 1 / 480;
  for (let t = 0; t < .6; t += h) { const F = out || b <= v && s <= 0 ? 0 : Math.min(legs * G, Math.max(0, 34 + 12.5 * (b - v))), a = Math.max(0, (resist(z, v, U.loose) - BODY * F) / (out ? 1.1 : .24)), d = slog(z, w, 0);
    if (z >= U.deep) { if (out) left = Math.max(left, v); v = 0; } else v = Math.max(0, v + (gn - a) * h); if (!out && b > 0) { b += (gn - F) * h; s += (b - v) * h; if (s >= arm) { left = Math.max(0, b - v); out = true; } } /* legs used up: from here on the whole weight sits on the board */ z = Math.min(U.deep, z + v * h); top = Math.max(top, z); if (v <= 0) z = Math.max(0, z - Math.min(3, Math.max(.35, w * .13)) * h); w = Math.max(0, w - d * h); if (t < .3) sum += d * h; }
  const mpm = interpolatePlunge(vn, sp, U.deep, 1 - U.loose, -4);
  const backScale = clamp(1 + .18 * (1 - mpm.exitRatio), .9, 1.15);
  return { left, hole: top, lost: sp - w, back: clamp(sum * .045 * backScale, 0, .38) };
}
// On steep snow (30-55 degrees) a rider tips the board further into the hill and cuts a shelf with the uphill edge; on glare ice there is nothing to cut into.
// Moessner & Innerhofer (J. Glaciol.): lateral edge resistance has a cohesive snow-penetration term alongside normal load. Below ~24 degrees steep is 0, so flat-run braking is untouched.
export const edgeLim = ny => lerp(.42, .96, smooth(.95, .60, ny));
// Up to some 58 degrees that shelf carries a rider. From there on it breaks out under him, and on a wall of 65 nobody stands, brake or not: the board comes back down
const shelf = ny => smooth(.40, .54, ny);
export function steepCap(sn, hold, kin, cap, ny, slide, vl, eng, Nf) {
  // Braking. What a sliding edge gives rests on the weight that is on it, and on a steep face little is left of that. What stops a rider there is the snow the edge cuts away, and it does not ask how heavy they stand on it:
  // the steeper the hill pulls, the further they tip the board into it, up to what the snow bears. So a stop takes a little longer with every degree and hardly ends on a hard board of wind at 55
  if (slide > .05) { const dig = smooth(.45, .95, slide); return (kin + (Math.max(cap, kin) - kin) * Math.exp(-Math.max(0, Math.abs(vl) - .25) / sn.brittle) * dig) * Nf + shelf(ny) * G * clamp((Math.sqrt(1 - ny * ny) - .17) / .58) * eng * Math.max(dig * (.68 * smooth(.62, 1.6, hold / G) + .6 * sn.deep), Math.min(.9, sn.deep * (.36 + .035 * vl * vl))); } /* a board pushed sideways through deep snow has to throw it aside, on its edge or not */
  const steep = smooth(.965, .74, ny), soft = clamp(1 - sn.chatter * .75) * smooth(.72, 1.15, sn.hold); // ice (hold .62) gives no shelf to cut into
  return cap * Nf + shelf(ny) * steep * eng * soft * (sn.deep * (3.6 + .16 * vl * vl) + lerp(.64, 2, smooth(.84, .58, ny))); // snow shelf & wedge ploughed under the edge, independent of cos(slope)
}
// Air density, kg/m3: the pressure of the standard atmosphere at this height, and the air as cold as it is there (t, degrees C). Twenty degrees of frost make it 7% heavier. Without t the air of the standard atmosphere: 1.225 at sea level, 1.007 at 2000 m, 0.819 at 4000 m
export const airDensity = (y, t) => { const k = Math.max(.2, 1 - 2.25577e-5 * Math.max(0, y)); return t === undefined ? 1.225 * Math.pow(k, 4.25588) : 352.98 / (273.15 + t) * Math.pow(k, 5.25588); };
// Topographic ridge speed-up and gully shelter (Liston & Sturm 1998, calibrated by warp.fem WIND_FIT): 1.0 on a uniform plane, ~1.59 on an exposed ridge, ~0.36 in a deep gully
export function windExposure(T, x, z) {
  const d = 28, c = T.ground(x, z) - (T.ground(x + d, z) + T.ground(x - d, z) + T.ground(x, z + d) + T.ground(x, z - d)) * .25;
  const up = 1 + (WIND_FIT.ridgeExp - 1) * 1.9, dn = 1 - (1 - WIND_FIT.gullyExp) * 1.9;
  return c >= 0 ? lerp(1, up, smooth(0, 9, c)) : lerp(1, dn, smooth(0, 9, -c));
}
// Bare rock grinds P-tex and dulls steel edges; thin survey snowpack hides submerged rock tips ("sharks")
export const rockWear = (sp, load, rock, dt) => rock > .3 && sp > .5 ? clamp(rock) * sp * clamp(load, .3, 3) * .038 * dt : 0;
// is there a stone under d metres of snow in this square of 1.6 m? They are drawn too (render/tips.js)
export const hidden = (cx, cz, d) => { if (d <= .04 || d >= .45) return false; const q = Math.sin(cx * 127.1 + cz * 311.7) * 43758.5453; return q - Math.floor(q) < smooth(.45, .14, d) * .32; };
export function sharkAt(T, x, z, sf, sink, load, sp) {
  if (sp < 2.5 || sf.rock || sf.groom > .25 || T.hit || !(T.own || T.depthAt)) return null;
  const i = Math.floor(x + (T.ix ?? 512)), j = Math.floor(z + (T.iz ?? 1024)), d = T.depthAt ? T.depthAt(x, z) : i >= 0 && j >= 0 && i < 1024 && j < 2048 ? T.own.snow[j * 1024 + i] * .02 : 2;
  if (d <= .04 || d >= .45) return null;
  const cx = Math.floor(x / 1.6), cz = Math.floor(z / 1.6); if (!hidden(cx, cz, d)) return null; // deterministic rock distribution in thin snowpack
  if (d - (.20 + sink + .10 * clamp(load, .5, 2.5)) > .05) return null; // riding light clears deeper tips
  return { key: cx * 4096 + cz, sev: clamp((.42 - d) / .28 + clamp(load - 1) * .25, .25, 1), wear: clamp(.08 + (.42 - d) * .42, .08, .22) };
}
const BY = [];
// How far somebody gets who sets off from here this way, before rock, a trunk, a house, a step down or a bank, m
export function openWay(T, x, z, a, far = 14) {
  const s = Math.sin(a), c = Math.cos(a); let y = T.height(x, z);
  for (let d = 1; d <= far; d++) { const X = x + s * d, Z = z - c * d, q = T.height(X, Z), hit = T.hit?.d; if (hit?.rock || !hit && (y - q > 1.8 || q - y > .7 || T.rockAt(X, Z) > .4)) return d - 1; for (const b of solids(T, X, Z, .9, BY)) if ((b.k === 'house' || b.k === 'tower' || b.k === 'tree' || (T.spec?.park || T.district) && b.k === 'post') && footprintDistance(b, X, Z) < .9) return d - 1; y = q; } return far;
}
// Which way a rider looks who is put down somewhere. Up to 28 degrees the board points down the hill, or where it was told to (h), and past what is in the way. From 40 on nobody lets go like that, and nobody does above a step or a rock:
// you stand on the edge across the slope, look down, and leave when you are ready, with the chest to the valley unless there is no room on that side. In between it is something of both
const LOOK = [0, .35, -.35, .7, -.7, 1.1, -1.1];
export function wayOff(T, x, z, h, goofy, stand) { // stand: across the slope however gentle it is, unless it is as good as flat
  const gx = (T.height(x + 1, z) - T.height(x - 1, z)) / 2, gz = (T.height(x, z + 1) - T.height(x, z - 1)) / 2, g = Math.hypot(gx, gz), s = stand && g > .09 ? 1 : smooth(.53, .84, g), down = Math.atan2(-gx, gz), Q = Math.PI / 2; if (s < .02 && (h !== undefined || g < .03)) return h;
  if (s < .02) { let best = down, top = -1; for (const o of LOOK) { const q = openWay(T, x, z, down + o); if (q > top) { top = q; best = down + o; } if (q >= 14) return best; } if (top > 9 || g < .2) return best; }
  const to = h ?? down, own = wrap(to - down), at = side => to + wrap(down + side * Q - to) * s; let side = Math.abs(own) > .3 ? Math.sign(own) : goofy ? 1 : -1, o = openWay(T, x, z, at(side)); if (Math.abs(own) <= .3 && o < 11) { const q = openWay(T, x, z, at(-side)); if (q > o + 3) { side = -side; o = q; } }
  return o < 14 && h === undefined ? down + side * Q : at(side);
}
// After sliding over a cliff or into bare rock, restart uphill and clear of the drop rather than on the cliff edge or boulders below
export function cliffRecover(T, p, bailP, find, assist) {
  const rock = T.rockAt(p.x, p.z) > .45, sl = Math.hypot(T.height(p.x + 1, p.z) - T.height(p.x - 1, p.z), T.height(p.x, p.z + 1) - T.height(p.x, p.z - 1)) * .5;
  const fellCliff = bailP && (bailP.y - p.y > 10 || bailP.tk && bailP.tk.y - p.y > 6);
  if (fellCliff || rock || sl > 1.35) {
    const up = bailP?.tk || bailP;
    if (up) { const q = find(T, up.x, up.z + 4, assist); if (T.rockAt(q.x, q.z) <= .45) return q; }
    return find(T, p.x, p.z + 8, assist);
  }
  return find(T, p.x, p.z, assist);
}
