// Looks for places where a helicopter can stand: node tools/heli/spots.mjs <place> [from z] [to z] [how many]
// A spot is good when 6 by 4 m of snow lie nearly level, nothing around reaches the rotor, the ground falls away in front, and it stands out as a ridge or a shoulder.
import { pathToFileURL } from 'node:url';
export function look(T, x, z, yaw) { // the pad: fall, tilt to the side, roughness; then what stands around it
  const s = Math.sin(yaw), c = Math.cos(yaw), P = []; for (let v = -3; v <= 3; v += .75) for (let u = -2; u <= 2; u += .5) P.push([u, v, T.height(x + s * v + c * u, z - c * v + s * u)]); let m = 0, a = 0, b = 0, uu = 0, vv = 0; for (const p of P) m += p[2] / P.length; for (const [u, v, h] of P) { a += u * (h - m); b += v * (h - m); uu += u * u; vv += v * v; } a /= uu; b /= vv; let r = 0; for (const [u, v, h] of P) r = Math.max(r, Math.abs(h - m - a * u - b * v));
  let top = 0; for (let i = 0; i < 24; i++) for (const R of [3.5, 5.6]) top = Math.max(top, T.height(x + Math.sin(i / 24 * 6.283) * R, z - Math.cos(i / 24 * 6.283) * R) - m); return { m, side: a, fall: b, r, top };
}
export function fall(T, x, z, yaw) { // where a line straight down from there ends, how far below, and how steep it gets
  let vx = Math.sin(yaw), vz = -Math.cos(yaw), st = 0; const h0 = T.height(x, z); for (let i = 0; i < 3000 && Math.abs(x) < 500 && z > -1000; i++) { const a = (T.height(x + 1, z) - T.height(x - 1, z)) / 2, b = (T.height(x, z + 1) - T.height(x, z - 1)) / 2, l = Math.hypot(a, b) || 1, k = l > .1 ? .04 : .012; vx = vx * .96 - a / l * k; vz = vz * .96 - b / l * k; const m = Math.hypot(vx, vz); vx /= m; vz /= m; st = Math.max(st, Math.atan(l) * 57.3); x += vx; z += vz; } return { x, z, drop: h0 - T.height(x, z), steep: st };
}
export function search(T, z0 = 380, z1 = 1000, N = 14, tilt = .5) {
  const H = (x, z) => T.height(x, z), out = [];
  for (let z = z0; z <= z1; z += 3) for (let x = -470; x <= 470; x += 3) {
    const h = H(x, z); let ring = 0, low = 0; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; ring += H(x + Math.sin(a) * 25, z - Math.cos(a) * 25) / 16; low += H(x + Math.sin(a) * 60, z - Math.cos(a) * 60) / 16; } const tpi = h - ring, big = h - low; if (tpi < -.5) continue;
    let best = null; for (let k = -7; k <= 7; k++) { const yaw = k * .2, q = look(T, x, z, yaw); if (q.top > 2.4 || q.r > .6 || Math.abs(q.side) > tilt || Math.abs(q.fall) > tilt) continue; const ahead = h - H(x + Math.sin(yaw) * 40, z - Math.cos(yaw) * 40), cost = Math.abs(q.side) * 3 + Math.abs(q.fall) * 2 + q.r - ahead * .02; if (!best || cost < best.cost) best = { ...q, yaw, ahead, cost }; } if (!best) continue;
    out.push({ x, z, h, tpi, big, ...best, score: tpi * .25 + big * .12 + Math.min(best.ahead, 35) * .06 - Math.abs(best.side) * 7 - Math.abs(best.fall) * 4 - best.r * 2 - best.top * .5 }); }
  out.sort((a, b) => b.score - a.score); const pick = []; for (const q of out) { if (pick.some(p => Math.hypot(p.x - q.x, p.z - q.z) < 45)) continue; pick.push(q); if (pick.length >= N) break; } return pick;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { real } = await import('../../test/lib.mjs'), { locSpec } = await import('../../src/world.js'), [, , id = 'thompson', z0 = 380, z1 = 1000, n = 14] = process.argv, T = real(id, locSpec(id));
  for (const q of search(T, +z0, +z1, +n)) { const f = fall(T, q.x, q.z, q.yaw); console.log(`x ${q.x} z ${q.z} yaw ${q.yaw.toFixed(1)}  ${q.h.toFixed(0)} m  ridge +${q.tpi.toFixed(1)} at 25 m, +${q.big.toFixed(1)} at 60 m  fall ${(Math.atan(q.fall) * 57.3).toFixed(0)} side ${(Math.atan(q.side) * 57.3).toFixed(0)} deg, rough ${q.r.toFixed(2)}, around +${q.top.toFixed(1)}, 40 m ahead -${q.ahead.toFixed(0)}  | line ends ${f.x.toFixed(0)},${f.z.toFixed(0)}, ${f.drop.toFixed(0)} m below, up to ${f.steep.toFixed(0)} deg  score ${q.score.toFixed(1)}`); }
}
