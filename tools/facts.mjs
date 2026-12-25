// Measures every run and landing in the finished terrain and writes src/profiles.js, which the mountain pages read. No browser needed.
//   node tools/facts.mjs [id,id,...]    without ids: every place. Run it again after a place, its runs or its survey changed. Prints what does not fit the heights a place gives in `elev`.
// Length is along the ground, drop from start to finish, mean the drop over the level distance, max the steepest 20 m of hillside the line crosses. xz: where the line lies in the field.
// A landing gets the line that a rider takes who lets the hill decide: down the slope, with a little of the way he was already going.
import fs from 'node:fs'; import { real } from '../test/lib.mjs'; import { LOCATIONS, locSpec, runsAt } from '../src/world.js';
const deg = v => Math.atan(v) * 180 / Math.PI, meta = JSON.parse(fs.readFileSync('assets/dem/meta.json')), at = id => { const f = `assets/dem/${id}.json`, m = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : meta[id]; return [+m.lat.toFixed(5), +m.lon.toFixed(5), +m.bearing.toFixed(1)]; };
export function measure(T, along) { // along: 0 to 1 gives [x, z]
  const P = []; let [x, z] = along(0); const [ex, ez] = along(1), n = Math.max(60, Math.ceil(Math.hypot(ex - x, ez - z) / 2)); let flat = 0, len = 0, y = T.ground(x, z), max = 0; const top = y, p = [];
  for (let i = 1; i <= n; i++) { const [a, b] = along(i / n), h = T.ground(a, b), d = Math.hypot(a - x, b - z); flat += d; len += Math.hypot(d, h - y); [x, z, y] = [a, b, h]; const S = (dx, dz) => T.ground(x + dx, z + dz); max = Math.max(max, Math.hypot(S(10, 0) + S(10, 6) + S(10, -6) - S(-10, 0) - S(-10, 6) - S(-10, -6), S(0, 10) + S(6, 10) + S(-6, 10) - S(0, -10) - S(6, -10) - S(-6, -10)) / 60); }
  for (let i = 0; i < 48; i++) p.push(Math.round(T.ground(...along(i / 47)))); const xz = []; for (let i = 0; i <= 20; i++) xz.push(...along(i / 20).map(Math.round)); return { len: Math.round(len), drop: Math.round(top - y), mean: Math.round(deg((top - y) / flat)), max: Math.round(deg(max)), top: Math.round(top), p, xz };
}
// where the hill leads from a spot: 0 to 1 gives [x, z]. Ends where it gets flat, at the water, or at the edge of the field
export function downhill(T, x, z, yaw = 0) {
  let vx = Math.sin(yaw), vz = -Math.cos(yaw), calm = 0; const P = [[x, z]], H = (a, b) => T.ground(a, b); for (let i = 0; i < 2000 && Math.abs(x) < 498 && z > -1000 && z < 1012 && calm < 40; i++) {
    const a = (H(x + 6, z) - H(x - 6, z)) / 12, b = (H(x, z + 6) - H(x, z - 6)) / 12, l = Math.hypot(a, b) || 1, k = Math.min(.14, l * .2); vx = vx * (1 - k) - a / l * k; vz = vz * (1 - k) - b / l * k; const m = Math.hypot(vx, vz) || 1; vx /= m; vz /= m; x += vx * 2; z += vz * 2; const h = H(x, z); if (T.water !== null && h < T.water + 1) break; calm = h > H(x - vx * 20, z - vz * 20) - 1.2 ? calm + 1 : 0; P.push([x, z]); }
  if (calm) P.length = Math.max(2, P.length - calm); return k => { const q = Math.min(P.length - 1.001, k * (P.length - 1)), i = Math.floor(q), t = q - i; return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t]; };
}
export const whole = T => { const a = Math.min(990, T.spec.spawn?.z ?? 990); return k => { const z = a - (a + 1000) * k; return [T.pathX[Math.max(0, Math.min(2047, z + 1024 | 0))], z]; }; };
export function factsOf(id) {
  const L = LOCATIONS[id], spec = locSpec(id), T = real(id, spec), R = runsAt(T, spec), runs = {}; for (const r of R.length ? R : [{ name: 'Top to bottom', along: whole(T) }]) runs[r.name] = measure(T, r.along);
  const drops = Object.fromEntries((L.drops || []).map(d => { const H = (a, b) => T.ground(d.x + a, d.z + b); return [d.id, { ...measure(T, downhill(T, d.x, d.z, (d.yaw || 0) * Math.PI / 180)), deg: Math.round(deg(Math.hypot(H(8, 0) - H(-8, 0), H(0, 8) - H(0, -8)) / 16)) }]; })); return { at: at(id), runs, ...(L.drops ? { drops } : {}) };
}
if (process.argv[1]?.replaceAll('\\', '/').endsWith('tools/facts.mjs')) {
  const only = process.argv[2]?.split(','), old = await import('../src/profiles.js').then(m => m.FACTS || {}, () => ({})), F = {};
  for (const id of Object.keys(LOCATIONS)) {
    if (only && !only.includes(id)) { if (old[id]) F[id] = old[id]; continue; } F[id] = factsOf(id); const L = LOCATIONS[id], all = Object.entries(F[id].runs), hi = Math.max(...all.map(q => q[1].top)), lo = Math.min(...all.map(q => q[1].top - q[1].drop)); console.log(`${id}: ${L.name}${Math.abs(hi - L.elev[0]) > 25 || Math.abs(lo - L.elev[1]) > 60 ? `   says ${L.elev[0]} to ${L.elev[1]} m, measured ${hi} to ${lo}` : ''}`);
    for (const [n, r] of [...all, ...Object.entries(F[id].drops || {}).map(([n, r]) => ['* ' + n, r])]) console.log(`   ${n.padEnd(24)} ${String(r.len).padStart(5)} m long  ${String(r.drop).padStart(5)} m down  mean ${r.mean}  max ${r.max}`);
  }
  fs.writeFileSync('src/profiles.js', `// Length, drop, steepness (degrees) and heights along each run, and the landings. Written by tools/facts.mjs, read by the mountain pages.\nexport const FACTS = {\n${Object.entries(F).map(([id, f]) => `  ${id}: ${JSON.stringify(f)}`).join(',\n')},\n};\n`);
}
