// The lines you rode, kept in this browser: for every place the best score, the three best lines and three true numbers. No interface code here.
import { clamp, b64enc, b64dec } from './util.js';
const KEY = 'sidecut.freeride', num = (v, d = 0) => typeof v === 'number' && Number.isFinite(v) ? v : d; let all = null, timer = 0;
const read = () => { if (!all) { try { all = JSON.parse(localStorage.getItem(KEY)); } catch { } if (!all || typeof all !== 'object') all = {}; } return all; };
export const book = {
  // { best, n: runs that got a score, lines: [sheet, ...], rec: { vert, cliff, v }, plan: [[x, z], ...], flags }
  of(id) { const A = read(), o = A[id] && typeof A[id] === 'object' ? A[id] : {}, r = o.rec || {}; return A[id] = Object.assign(o, { best: num(o.best), n: num(o.n), lines: (Array.isArray(o.lines) ? o.lines : []).filter(q => q && typeof q.p === 'string' && q.s >= 0).slice(0, 3), rec: { vert: num(r.vert), cliff: num(r.cliff), v: num(r.v) }, plan: (Array.isArray(o.plan) ? o.plan : []).filter(q => Array.isArray(q) && q.every(Number.isFinite)).slice(0, 12), flags: o.flags !== false }); },
  save() { clearTimeout(timer); timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { } }, 400); },
  // puts a judged line in the book. The three that are kept are different lines: a better ride down the same way takes the place of the old one
  add(id, S) {
    const B = this.of(id), was = B.best, L = B.lines, twin = L.findIndex(q => apart(open(q), open(S)) < 14); B.n++; if (S.s > was) B.best = S.s; let kept = true; if (twin >= 0) { if (S.s > L[twin].s) L[twin] = S; else kept = false; } else L.push(S); L.sort((a, b) => b.s - a.s); L.length = Math.min(3, L.length); this.save(); return { was, best: S.s > was, no: kept ? L.indexOf(S) + 1 : 0 };
  },
  // a record is only written when it is broken; returns the names of those that were
  record(id, r) { const B = this.of(id), out = []; for (const k in r) if (r[k] > B.rec[k] + (k === 'v' ? .1 : .5)) { B.rec[k] = Math.round(r[k] * 10) / 10; out.push(k); } if (out.length) this.save(); return out; },
};
// ---- one ridden line as it is kept: a point every five metres, five bytes each: steps in quarter metres, speed, height over the snow, flags
export function pack(T, P) {
  let x = Math.round(P[0][0] * 4), z = Math.round(P[0][2] * 4), gone = 0; const at = [x, z], o = []; P.forEach((p, i) => { const q = P[i - 1]; if (q) gone += Math.hypot(p[0] - q[0], p[2] - q[2]); if (i && i < P.length - 1 && gone < (p[7] & 1 ? 2 : 5) && !((p[7] ^ q[7]) & 1)) return; gone = 0; const a = clamp(Math.round(p[0] * 4) - x, -127, 127), b = clamp(Math.round(p[2] * 4) - z, -127, 127); x += a; z += b; o.push(a & 255, b & 255, clamp(Math.round(p[3] * 4), 0, 255), clamp(Math.round((p[1] - T.ground(p[0], p[2])) * 4), 0, 255), p[7]); }); return { at, p: b64enc(new Uint8Array(o)) };
}
// back to points [x, y, z, flags, speed]. Without a terrain the heights are missing
export function open(S, T) { let u; try { u = b64dec(S.p); } catch { u = []; } let [x, z] = S.at || [0, 0]; const o = []; for (let i = 0; i + 4 < u.length; i += 5) { x += u[i] << 24 >> 24; z += u[i + 1] << 24 >> 24; const X = x / 4, Z = z / 4; o.push([X, T ? T.ground(X, Z) + u[i + 3] / 4 : 0, Z, u[i + 4], u[i + 2] / 4]); } return o; }
// how far two lines lie from each other on average, in metres
export function apart(A, B) { if (A.length < 2 || B.length < 2) return 1e9; const one = (P, Q) => { let s = 0, n = 0; for (let i = 0; i < P.length; i += 4) { let b = 1e9; for (const q of Q) b = Math.min(b, Math.hypot(q[0] - P[i][0], q[2] - P[i][2])); s += b; n++; } return s / n; }; return Math.max(one(A, B), one(B, A)); }
// how far a ridden line lies from the ones that have a name here: judges like to see somebody find a way of their own
export function offPath(P, runs) { let s = 0, w = 0; for (const p of P) { if (!p[6]) continue; let b = 1e9; for (const r of runs) { const d = r.pts || []; for (let i = 1; i < d.length; i++) { const [ax, az] = d[i - 1], dx = d[i][0] - ax, dz = d[i][1] - az, t = clamp(((p[0] - ax) * dx + (p[2] - az) * dz) / (dx * dx + dz * dz || 1)); b = Math.min(b, Math.hypot(ax + dx * t - p[0], az + dz * t - p[2])); } } s += b * p[6]; w += p[6]; } return w ? s / w : 0; }
// everything the judges' sheet and the drawing need, small enough to be kept: score, line, airs, what cost points, the steepest place, the fastest one, five gauges, the words
export function sheet(T, L, J, run) {
  const r1 = v => Math.round(v * 10) / 10, p3 = q => [r1(q[0]), r1(q[1]), r1(q[2])], P = L.P, why = { slip: 'Nearly down', stop: 'Stopped', rock: 'On rock', slide: 'Side slipping', trav: 'Traversing' }, { at, p } = pack(T, P);
  return { s: J.valid ? r1(J.score) : null, short: !J.valid && !J.fell, run, at, p, down: Math.round(J.down), t: Math.round(L.t), air: J.airs.filter(q => q.m.plus > 1 || q.h > 1.5).slice(0, 6).map(q => ({ a: p3([q.x, q.y, q.z]), b: p3([q.x1, q.y1, q.z1]), h: r1(q.h), c: r1(q.cliff), n: q.m.rot >= 180 || q.m.inv || q.m.grab > .8 ? q.m.name : '', p: r1(q.pts), ok: q.clean > .5 })), minus: J.act.filter(q => q.p < -1.4 && why[q.w] && q.i > 0).sort((a, b) => a.p - b.p).slice(0, 4).map(q => ({ a: p3(P[Math.min(q.i, P.length - 1)]), p: r1(q.p), n: why[q.w] })),
    steep: J.si ? { a: p3(P[J.si]), d: Math.round(J.steepest) } : null, fast: { a: p3(P[J.vi]), v: r1(J.vmax) }, g: ['line', 'ctrl', 'flow', 'air', 'tech'].map(k => Math.round(J.gauge[k] * 100)), w: J.words || [], fell: J.fell ? { a: p3([J.fell.x, J.fell.y, J.fell.z]), n: J.fell.why, s: Math.round(J.score) } : null };
}
