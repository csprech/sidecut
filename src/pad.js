// Where the helicopter sets down. A place says where the rider starts and which way he looks (`drops`: x, z and yaw in degrees, 0 is straight down the mountain, plus is to the right), this finds the ground for two skids beside him:
// the machine stands across the slope on the uphill side with its door to the valley, the tail clear of the hill and the disc clear of it all round. Where the slope asks for it the guides have
// dug and trodden a bench of six by four metres. Where that would be a hole deeper than a man's chest, nobody lands: the machine hovers and the rider jumps.
// A start with `foot: 1` is where a lift lets you off or a climb ends: no machine and no bench there.
import { clamp, lerp, smooth, noise, DEG } from './util.js'; import { liftsOf, theLift } from './liftline.js'; import { far } from './houses.js';
const PW = 1024, PH = 2048, OUT = 3.1, LONG = 3, WIDE = 2, SKIRT = 2.4, DEEP = 1.15;
export const across = (yaw, turn = 0) => yaw + Math.PI / 2 + turn;
// ground seen from a machine that stands at x, z with its nose along yaw: tilt along and across in degrees, bumps, room under the tail and under the disc
export function survey(H, x, z, yaw) {
  const s = Math.sin(yaw), c = Math.cos(yaw), at = (u, v) => H(x + c * u + s * v, z + s * u - c * v); let n = 0, a = 0, b = 0, m = 0, uu = 0, vv = 0; const P = []; // u to the right, v ahead
  for (let u = -1.5; u <= 1.5; u += .75) for (let v = -2.25; v <= 2.25; v += .75) { const h = at(u, v); P.push([u, v, h]); m += h; a += v * h; b += u * h; uu += u * u; vv += v * v; n++; } m /= n; a /= vv; b /= uu; let r = 0, top = -1e9, low = 1e9; for (const [u, v, h] of P) { r = Math.max(r, Math.abs(h - m - a * v - b * u)); top = Math.max(top, h); low = Math.min(low, h); }
  let tail = 9, disc = 9; for (const u of [-.6, .6]) for (const v of [-5, -6.3, -7.4]) tail = Math.min(tail, 1.15 - (at(u, v) - m)); for (let k = 0; k < 12; k++) { const q = k / 12 * Math.PI * 2; disc = Math.min(disc, 3.1 - (at(Math.sin(q) * 5.35, Math.cos(q) * 5.35) - m)); } return { y: m, pitch: Math.atan(a) / DEG, roll: Math.atan(b) / DEG, bumps: r, top, low, tail, disc };
}
export function findPad(T, d) {
  const F = [Math.sin(d.yaw), -Math.cos(d.yaw)], H = (x, z) => T.ground(x, z); let best = null;
  for (let out = OUT; out <= 4.4; out += .65) for (let side = -1.6; side <= 1.7; side += .8) for (let t = -30; t <= 30; t += 10) { const yaw = across(d.yaw, t * DEG), x = d.x - F[0] * out - F[1] * side, z = d.z - F[1] * out + F[0] * side, q = survey(H, x, z, yaw), cost = Math.abs(q.roll) * .12 + Math.abs(q.pitch) * .16 + q.bumps * 3 + Math.max(0, .8 - q.tail) * 3 + Math.max(0, 1.7 - q.disc) * 2 + (out - OUT) * .25 + Math.abs(side) * .12 + Math.abs(t) * .006; if (!best || cost < best.cost) best = { cost, x, z, yaw, ...q }; }
  const p = { x: best.x, z: best.z, yaw: best.yaw, y: best.y, level: false, hover: false, cut: 0, fall: Math.hypot(Math.tan(best.pitch * DEG), Math.tan(best.roll * DEG)) };
  if (Math.abs(best.roll) < 5 && Math.abs(best.pitch) < 4 && best.bumps < .12 && best.tail > .45 && best.disc > 1.5) return p;
  const cut = Math.max(best.top - best.y, best.y - best.low) * 1.12; p.cut = cut; p.need = best; if (cut > DEEP || best.tail < -.6 || best.disc < .4) p.hover = true; else p.level = true; return p;
}
// the bench: level along the machine, leaning at most two degrees to the valley so that water and people run off it, blended into the slope over a skirt
export function dig(T, p) {
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw), wide = (x, z) => T.wide(x, z), R = LONG + SKIRT + 2, i0 = Math.floor(p.x - R + PW / 2), j0 = Math.floor(p.z - R + PH / 2), n = Math.ceil(R * 2) + 1, New = []; const roll = clamp(p.need?.roll ?? 0, 0, 2) * DEG;
  for (let j = Math.max(1, j0); j < Math.min(PH - 1, j0 + n); j++) for (let i = Math.max(1, i0); i < Math.min(PW - 1, i0 + n); i++) { const x = i + .5 - PW / 2, z = j + .5 - PH / 2, dx = x - p.x, dz = z - p.z, u = dx * c + dz * s, v = dx * s - dz * c, e = Math.max(Math.abs(u) - WIDE, Math.abs(v) - LONG), q = Math.hypot(Math.max(0, Math.abs(u) - WIDE), Math.max(0, Math.abs(v) - LONG)), t = 1 - smooth(0, SKIRT, q + noise(x * .4, z * .4) * .3 * smooth(0, .6, q)), k = j * PW + i; if (t <= 0) continue;
    const g = Math.min(PW / 2 - Math.abs(x), PH / 2 - Math.abs(z)), w = smooth(2, 26, g); if (w < .12) continue; const want = p.y + Math.tan(roll) * u, now = T.ground(x, z), next = lerp(now, want, t); New.push([k, (next - now) / w]); const a = k * 4, S = T.surf, pack = t * (.86 + noise(x * .9, z * .9) * .14); S[a] = Math.max(S[a], pack * 120); S[a + 1] *= 1 - pack * .82; S[a + 2] *= 1 - pack * .5; if (T.rock && t > .5) T.rock[k] = 0; }
  for (const [k, d] of New) { T.play[k] += d; T.base[k] += d; } p.y = T.ground(p.x, p.z);
}
// A lift station stands on a bench too: some twenty metres of hill cut and filled until people can stand in a queue, with banks as steep as snow holds and out of the way of the runs. Works on T.base before the field is laid
export function benches(T, spec) {
  const B = T.base, S = T.surf, all = spec.lifts ? liftsOf(spec) : spec.lift ? [theLift(T, spec)] : []; for (const q of all) for (const top of [true, false]) {
    const k = top ? -1 : 1, [fx, fz] = q.f, [rx, rz] = q.r, X = top ? q.ax : q.bx, Z = top ? q.az : q.bz, W = Math.max(9, (q.house?.[0] || 0) / 2 + 2), v0 = q.chairs ? -11 : -6, v1 = q.house ? Math.max(8, q.house[1] - 4) : top ? 7 : q.chairs ? 17 : 8, vm = (v0 + v1) / 2, vl = (v1 - v0) / 2, at = (u, v) => B[clamp(Math.floor(Z + rz * u + fz * k * v + PH / 2), 0, PH - 1) * PW + clamp(Math.floor(X + rx * u + fx * k * v + PW / 2), 0, PW - 1)];
    let m = 0, a = 0, vv = 0, n = 0; for (let u = -W; u <= W; u += W / 4) for (let v = v0; v <= v1; v += vl / 5) { const h = at(u, v); m += h; a += h * (v - vm); vv += (v - vm) ** 2; n++; } m /= n; a = clamp(a / vv, -.07, .07); const R = W + vl + 34;
    for (let j = Math.max(1, Math.floor(Z - R + PH / 2)); j < Math.min(PH - 1, Z + R + PH / 2); j++) for (let i = Math.max(1, Math.floor(X - R + PW / 2)); i < Math.min(PW - 1, X + R + PW / 2); i++) {
      const x = i + .5 - PW / 2, z = j + .5 - PH / 2, dx = x - X, dz = z - Z, u = dx * rx + dz * rz, v = (dx * fx + dz * fz) * k - vm, d = Math.hypot(Math.max(0, Math.abs(u) - W), Math.max(0, Math.abs(v) - vl)) + noise(x * .13, z * .13) * .8, o = j * PW + i, want = m + a * v, dy = Math.abs(want - B[o]); let t = 1 - smooth(0, 3 + 2.1 * dy, d); if (t <= 0) continue;
      const path = Math.abs(x - T.pathX[j]) - (spec.groom?.width ?? 34) / 2; t *= smooth(2, 12, path); for (const w of T.ways || []) if (t > 0) t *= smooth(8, 18, far(w, x, z)); if (t <= 0) continue; B[o] = lerp(B[o], want, t); const g = smooth(.8, 1, t) * 215, s = o * 4; S[s] = Math.max(S[s], g); S[s + 1] *= 1 - g / 255; } } }
export const pads = (T, drops) => drops.filter(d => !d.foot).map(d => { const q = { ...d, yaw: (d.yaw || 0) * DEG }, p = findPad(T, q); if (p.level) dig(T, p); return { ...d, h: q.yaw, pad: p }; }); // h: the same way in radians, as the rider counts it
// the way out over the edge, or in from the valley: of all headings within `most` of the one asked for the one where the ground falls away soonest and stays low, looked at as wide as the machine is. `climb`: how steeply the line itself rises
const FAR = [14, 22, 32, 45, 60, 80, 105, 140, 180, 230, 300, 380, 480, 600];
export function clearWay(T, x, z, y, want, most = 1.3, climb = 0, from = 0) {
  let best = null; for (let k = -Math.floor(most * 10); k <= most * 10; k++) { const a = want + k * .1, s = Math.sin(a), c = Math.cos(a); let room = 2.2; for (const r of FAR) { if (r < from) continue; const w = r < 100 ? 7 : 14, u = r * climb; for (const o of [-w, 0, w]) room = Math.min(room, (y + u - T.height(x + s * r + c * o, z - c * r + s * o)) / (3 + r * .1)); } const q = room - Math.abs(k) * .03; if (!best || q > best.q) best = { q, a, room }; } return best;
}
// for a machine that leaves the pad of `d`: first off the edge, then the lower side of the valley
export function wayOut(T, d) { const P = d.pad, a = clearWay(T, P.x, P.z, P.y + 3, d.h, 1.3).a, s = Math.sin(a) * 260, c = Math.cos(a) * 260; return { dir: a, out: clearWay(T, P.x + s, P.z - c, Math.max(P.y - 60, T.height(P.x + s, P.z - c) + 20), a + .4, .8, 0, 100).a, face: a }; }
