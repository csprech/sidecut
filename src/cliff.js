// Big mountain: what deep snow does to a hard landing, what an edge can hold where it is steep, where a rider can stand there, and how thin the air is.
// Deep snow stops a board like a crash barrier stops a car: it is pressed together under the base, layer after layer, and has to be brought up to speed as well. Plastic wave in snow after Wakahama and Sato (J. Glaciol. 1977), densities and
// strengths by hand hardness after the ICSSG classification (2009). Checked against what people did: 78 m head first left a hole of 3.7 m, 26 to 30 m on a board into very deep snow is ridden away, 10 m onto a hard flat is not.
import { clamp, lerp, smooth } from './util.js';

const M = 76, G = 9.81, BODY = .86, PACK = 430, BASE = .34; // rider with gear, kg. PACK: what the snow under the board is pressed to, kg/m3. BASE: the board's base that lies on it, m2
// What snow z metres in does to a board that goes down at v, m/s2 on the whole rider. loose: 1 fresh and light, 0 packed by the wind
export const resist = (z, v, loose) => { const r = Math.min(360, lerp(240, 90, loose) * (1 + .7 * z)), a = 1 + 2 * z; return BASE * (r * PACK / (PACK - r) * v * v + lerp(9000, 1500, loose) * a * a) / M; };
// How far the board can go into the snow of this place, measured straight into the slope, m, and how loose that snow is. Places with a survey know how much snow lies there, elsewhere only how powdery it is
export function under(T, x, z, sf, ny, o = {}) {
  const d = T.hit?.d, p = clamp(sf.powder), i = Math.floor(x + 512), j = Math.floor(z + 1024); o.loose = d ? d.soft ? .7 : 0 : sf.rock ? 0 : smooth(.28, .85, p);
  const q = d ? d.soft ? 1.1 : 0 : T.depthAt ? T.depthAt(x, z) : T.own && i >= 0 && j >= 0 && i < 1024 && j < 2048 ? T.own.snow[j * 1024 + i] * .02 : 1.3 * smooth(.25, 1, p); o.deep = o.loose > 0 ? Math.max(0, q - .04) * ny * smooth(0, .15, o.loose) : 0; return o;
}
// What a rider can still take once the legs are used up, as a part of what goes on a hard slope: down in a hole the board cannot slide away under the knock
export const bear = U => lerp(1.1, .85, smooth(.15, .7, U.deep));
// What ploughing through deep snow costs along the slope, m/s2: legs and board push through it, across the way they go twice as wide
export const wade = (z, sp, side) => .13 * z * sp * sp * (1 + 2.2 * side * side);
// One landing worked out beforehand. vn: speed into the slope, sp: along it, arm: how far the legs still bend, m, legs: their push in body weights. left: speed they could not take, hole: how deep the board goes, m,
// lost: what it costs along the slope, m/s, back: how far to lean back for it, radians
export function plunge(vn, sp, U, arm, legs, gn = 7) {
  let v = vn, b = vn, z = 0, top = 0, s = 0, left = 0, sum = 0, w = sp, out = false; const h = 1 / 480;
  for (let t = 0; t < .6; t += h) { const F = out || b <= v && s <= 0 ? 0 : Math.min(legs * G, Math.max(0, 34 + 12.5 * (b - v))), a = Math.max(0, (resist(z, v, U.loose) - BODY * F) / (out ? 1.1 : .24)), d = wade(z, w, 0);
    if (z >= U.deep) { if (out) left = Math.max(left, v); v = 0; } else v = Math.max(0, v + (gn - a) * h); if (!out && b > 0) { b += (gn - F) * h; s += (b - v) * h; if (s >= arm) { left = Math.max(0, b - v); out = true; } } /* legs used up: from here on the whole weight sits on the board */ z = Math.min(U.deep, z + v * h); top = Math.max(top, z); if (v <= 0) z = Math.max(0, z - Math.min(3, Math.max(.35, w * .13)) * h); w = Math.max(0, w - d * h); if (t < .3) sum += d * h; }
  return { left, hole: top, lost: sp - w, back: clamp(sum * .045, 0, .38) };
}
