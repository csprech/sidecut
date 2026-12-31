// Rides every jump of every graded course at the speed the course itself gives you, and prints drops against published figures.
import { real, I0 } from './lib.mjs'; import { Rider, ASSIST } from '../src/physics.js'; import { LOCATIONS, locSpec } from '../src/world.js';
let bad = 0; const only = process.argv[2]?.split(','), V = process.argv[3] === 'v';
export function ride(T, l, o, u, s0, v0, pop, assist = 'standard') { // from s0 along lane u until it lands from feature o
  const lip = o.d.lip(o.p), [os] = l.local(o.x, o.z), [x, z] = l.at(s0, u), R = new Rider(T), I = I0(); R.assist = ASSIST[assist]; R.reset(x, z, l.h); R.v.copy(R.f).multiplyScalar(v0); let v = 0, h = 0;
  for (let i = 0; i < 60 * 16; i++) { const s = l.local(R.p.x, R.p.z)[0], d = (os + lip.v - s) / Math.max(3, R.speed); I.rt = R.mode === 'ground' && d < 1 && d > .13 ? pop : 0; R.step(I, 1 / 60); h = Math.max(h, R.mode === 'air' ? R.airH || 0 : 0);
    for (const e of R.events) { if (e.type === 'takeoff' && s > os + lip.v - 3) v = R.v.length(); if (v && e.type === 'land') { const at = l.local(R.p.x, R.p.z); return { v, d: e.dist, want: lip.far - lip.v, end: lip.end - lip.v, vn: e.impact, h, s: at[0], u: at[1], out: R.v.length() }; } if (e.type === 'bail') return { v, bail: e.why, vn: e.res?.impact ?? 99, d: e.dist || 0, h, want: lip.far - lip.v, s, u, out: 12 }; } R.events.length = 0; if (s > l.L - 2) break; } return { v, bail: 'never landed', vn: 99, d: 0, h, want: 0, s: s0, u, out: 12 };
}
export const jumps = (T, l) => T.features.filter(o => /kicker|lip|gapjump|stepup|volcano|pyramid|hip/.test(o.f.t)).map(o => { const [s, u] = l.local(o.x, o.z); return { o, s, u }; }).filter(q => Math.abs(q.u) < l.w / 2 && q.s > 0 && q.s < l.L).sort((a, b) => a.s - b.s);
if (process.argv[1].endsWith('venues.mjs')) for (const id in LOCATIONS) {
  const L = LOCATIONS[id]; if (!L.lines || only && !only.includes(id)) continue; const T = real(id, locSpec(id)); console.log(`\n${id}: ${T.features.length} features, ${T.trees.length} trees`);
  for (const l of L.lines) {
    const len = Math.hypot(l.L, l.drop); let cut = 0, fill = 0; for (let s = 0; s < l.L; s += 5) { const [x, z] = l.at(s), q = l.y(s) - T.midAt(x, z); cut = Math.min(cut, q); fill = Math.max(fill, q); } console.log(`  ${l.runs.map(r => r.name)}: ${len.toFixed(0)} m, drop ${l.drop.toFixed(0)} m, ${l.y(0).toFixed(0)} to ${l.y(l.L).toFixed(0)} m, cut ${(-cut).toFixed(0)} fill ${fill.toFixed(0)}`);
    for (const pop of [0, .7]) { let carry = 11, from = 0, next = 11, nf = l.gate - 45, last = -99; for (const { o, s, u } of jumps(T, l)) { const big = !l.gate; if (s - last > 25) { carry = next; from = nf; last = s; next = 0; } const r = ride(T, l, o, u, big ? 5 : Math.min(from, s - 12), big ? 1 : carry, pop); console.log(`    ${o.f.t} ${o.p.h} m${o.p.skew ? ' skew' : ''} pop ${pop}: lip ${(r.v * 3.6).toFixed(0)} km/h, ${r.d.toFixed(0)}/${r.want.toFixed(0)} m, high ${r.h.toFixed(1)}, hit ${r.vn.toFixed(1)}, off ${(r.u - u).toFixed(1)}${r.bail ? ' BAIL ' + r.bail : ''}`); if (r.bail) bad++; if (!next) { next = Math.min(r.out, 22); nf = r.s + 20; } } }
  }
}
if (bad) console.log(`\n${bad} falls`);
