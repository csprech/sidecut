// Which way the groomer drove. Every course, groomed run and ploughed road is laid out as straight pieces and arcs that run smoothly into one another, and the field is divided into squares of 8 m, each of which knows the pieces that pass there.
// So the snow (wayAt in render/snow.js) can measure every rib of the corduroy from the middle of its run. A rib is as wide on a run that goes across the hill as on one that goes straight down, and where two runs meet, the comb of one lies over that of the other with a clean edge.
// All of it is one picture of numbers, W wide with four to a point. First the squares of the field, row by row: up to four pieces, those of the run on top first, each as twice its number + 2, and 1 more if it belongs to the same run as the one before. Where a square has more, the last is under zero and says which point of the picture goes on with the list.
// Then the pieces, two points each: the middle (x, z) and the way down the run there (x, z); the bend, half the length, half the width at both ends (pack), and how far up the run the middle lies. x and z are metres from the middle of the place, as everywhere
import { clamp, lerp } from './util.js'; import { lane } from './pistes.js';
const PW = 1024, PH = 2048, CELL = 8, FAR = 6; // FAR: metres beyond its edge to which the comb of a run goes on, if no other is nearer. The shader says the same
export const W = PW / CELL, H = PH / CELL;

// half the width at both ends of a piece in one number
const pack = (a, b) => Math.floor(clamp(a, 0, 255) * 16) + clamp(b, 0, 255) / 256;
const O = { u: 0, v: 0, e: 0, h: 1, dx: 0, dz: 0 };
// where a place lies on piece o of E: u metres to the right of the middle, v metres up the run, e metres past the edge (under zero on it). The same sum as in the shader, and as exact on an arc as wide as the mountain as on a tight one
function lie(E, o, x, z) {
  const wx = x - E[o], wz = z - E[o + 1], dx = E[o + 2], dz = E[o + 3], b = E[o + 4], half = E[o + 5], q = E[o + 6], a = wx * dx + wz * dz, y = wz * dx - wx * dz, A = 1 - b * y, B = b * a, h = Math.sqrt(A * A + B * B), s = b ? Math.atan2(B, A) / b : a, w = lerp(Math.floor(q) / 16, (q % 1) * 256, clamp(s / (2 * half) + .5));
  O.u = (2 * y - b * (a * a + y * y)) / (1 + h); O.v = E[o + 7] - s; O.e = Math.max(Math.abs(O.u) - w, (Math.abs(s) - half - .1) * h) /* on the inside of a bend a metre along the run is less than one on the snow */; O.h = h; O.dx = h > 1e-6 ? (dx * A - dz * B) / h : dx; O.dz = h > 1e-6 ? (dz * A + dx * B) / h : dz; return O;
}

// leaves out the points a run can do without: those less than t metres beside the straight way between their neighbours
function thin(P, t) {
  const n = P.length, keep = new Uint8Array(n), S = [[0, n - 1]]; keep[0] = keep[n - 1] = 1;
  while (S.length) { const [a, b] = S.pop(), A = P[a], B = P[b], dx = B[0] - A[0], dz = B[1] - A[1], l = dx * dx + dz * dz || 1; let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const q = P[i], f = clamp(((q[0] - A[0]) * dx + (q[1] - A[1]) * dz) / l), d = Math.max(Math.hypot(A[0] + dx * f - q[0], A[1] + dz * f - q[1]), Math.abs(lerp(A[2], B[2], f) - q[2]) * .25); if (d > m) { m = d; k = i; } } if (m > t) { keep[k] = 1; S.push([a, k], [k, b]); } }
  return P.filter((q, i) => keep[i]);
}
// The pieces along a way through points [x, z, width]. At a bend the machine drives an arc: as wide as the way before and after it allows, and never more than CUT metres inside the corner
const WIDE = 30, CUT = 4;
function pieces(P, out) {
  const n = P.length - 1, D = [], L = [], F = [], B = [0]; for (let i = 0; i < n; i++) { const dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], l = L[i] = Math.hypot(dx, dz); D.push([dx / l, dz / l]); }
  for (let i = 1; i < n; i++) { const a = D[i - 1], b = D[i], th = B[i] = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]), q = Math.abs(th); F[i] = q < 1e-4 || q > 2.9 ? 0 : Math.min(WIDE, CUT / Math.tan(q / 4)); } F[0] = F[n] = 0;
  const f = F.slice(); for (let i = 1; i < n; i++) f[i] = F[i] * Math.min(1, L[i - 1] / (F[i - 1] + F[i] || 1), L[i] / (F[i] + F[i + 1] || 1));
  let v = P[0][1]; const wide = (i, t) => lerp(P[i][2], P[i + 1][2], t / L[i]) / 2, put = (x, z, dx, dz, b, half, w0, w1) => { out.push(x, z, dx, dz, b, half, pack(w0, w1), v - half); v -= half * 2; };
  for (let i = 0; i < n; i++) { const [dx, dz] = D[i], a = f[i], b = L[i] - f[i + 1] + (i < n - 1 && Math.abs(B[i + 1]) > 2.9 ? P[i + 1][2] / 2 : 0) /* it drives past a corner as sharp as that, and comes back */, half = (b - a) / 2; if (half > .02) put(P[i][0] + dx * (a + half), P[i][1] + dz * (a + half), dx, dz, 0, half, wide(i, a), wide(i, b));
    const t = f[i + 1]; if (i === n - 1 || t <= 0) continue; const th = B[i + 1], [ex, ez] = D[i + 1], q = Math.hypot(dx + ex, dz + ez), mx = (dx + ex) / q, mz = (dz + ez) / q, cut = t * Math.tan(th / 4), bend = Math.tan(th / 2) / t; put(P[i + 1][0] - mz * cut, P[i + 1][1] + mx * cut, mx, mz, bend, th / 2 / bend, wide(i, L[i] - t), wide(i + 1, t)); }
}

// Surveyed runs come in lengths: where one ends another begins. Those that go on into each other without a sharp corner are one, or there would be a seam across the snow
function join(R) {
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), way = (P, end) => { const a = P[end ? P.length - 1 : 0], n = P.length; let i = 1; while (i < n - 1 && far(P[end ? n - 1 - i : i], a) < 6) i++; const b = P[end ? n - 1 - i : i], l = far(a, b) || 1; return [(a[0] - b[0]) / l, (a[1] - b[1]) / l]; }, C = [];
  for (let i = 0; i < R.length; i++) for (let j = i; j < R.length; j++) for (const a of [1, 0]) for (const b of [0, 1]) { if (i === j && (a === b || a === 0)) continue; const P = R[i], Q = R[j]; if (far(P[a ? P.length - 1 : 0], Q[b ? Q.length - 1 : 0]) > 2.5) continue; const p = way(P, a), q = way(Q, b), c = -(p[0] * q[0] + p[1] * q[1]); if (c > .3) C.push([c + (a !== b ? .02 : 0), i, a, j, b]); }
  C.sort((a, b) => b[0] - a[0]); const next = new Map(), key = (i, a) => i * 2 + a, up = R.map((_, i) => i), root = i => up[i] === i ? i : up[i] = root(up[i]); for (const [, i, a, j, b] of C) { if (next.has(key(i, a)) || next.has(key(j, b)) || root(i) === root(j)) continue; next.set(key(i, a), key(j, b)); next.set(key(j, b), key(i, a)); up[root(i)] = root(j); }
  const out = [], done = new Set(); for (let i = 0; i < R.length; i++) for (const a of [0, 1]) { if (done.has(i) || next.has(key(i, a))) continue; const P = []; for (let k = key(i, a); k !== undefined; ) { const n = k >> 1, from = k & 1; done.add(n); const q = from ? R[n].slice().reverse() : R[n]; P.push(...P.length ? q.slice(1) : q); k = next.get(key(n, 1 - from)); } out.push(P); }
  return out;
}

// every way a machine has gone here: 0 the courses, which are built last, 1 the runs, 2 the roads
function ways(T, spec) {
  const R = [], add = (cls, L) => { for (let P of L) { P = P.filter((q, i) => !i || Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1]) > .5); if (P.length > 1) R.push({ cls, P: thin(P, .5) }); } }, along = (X, top, end, w) => { const P = []; for (let j = PH - 1; j >= 0; j--) { const z = j + .5 - T.iz; if (z > top || z < end || !Number.isFinite(X[j])) continue; if (!P.length || j % 4 === 0) P.push([X[j], z, w]); } return P; };
  for (const l of T.lines || []) R.push({ cls: 0, P: [[l.x, l.z, l.w], [...l.at(l.L), l.w]] });
  const run = [], w = spec.groom?.width ?? 34; if (w > 0) run.push(along(T.pathX, 1e9, -1e9, w)); for (const p of spec.pistes || []) { const l = lane(p); run.push(along(l.X, l.top, l.end, l.w)); } const S = q => q.pts.map(p => [p[0], p[1], p[2] || 24]);
  add(1, run); add(1, join((spec.trails || []).filter(q => q.g && !q.road && q.pts.length > 1).map(S))); add(2, join((spec.trails || []).filter(q => q.road && q.pts.length > 1).map(S))); return R;
}

// Which lies on top: a run that goes on over one that ends in it, then the wider, then the longer
function order(R) {
  const E = R.map(r => r.E), on = (E, [x, z]) => { for (let o = 0; o < E.length; o += 8) if (lie(E, o, x, z).e < 0) return true; return false; }, n = R.length, ends = R.map((r, i) => R.map((q, j) => i !== j && r.cls === q.cls && r.cls > 0 && r.ends.some(p => on(q.E, p)))), left = new Set(R.keys()), out = [];
  const before = (a, b) => (R[a].cls ? Math.round(R[b].w - R[a].w) || R[b].l - R[a].l : 0) || a - b; while (left.size) { const c = Math.min(...[...left].map(i => R[i].cls)), same = [...left].filter(i => R[i].cls === c), free = same.filter(i => !same.some(j => ends[i][j] && !ends[j][i])), b = (free.length ? free : same).sort(before)[0]; left.delete(b); out.push(R[b]); }
  return out;
}

// A course often ends on a run that goes the same way. The machine does not stop there: its passes run on, and those of the run close in on them from both sides. Cut off straight, all of them would jump aside in one line across the run
function runOut(R) {
  for (const r of R) { if (r.cls) continue; const P = r.P.slice(); for (const [a, b, out] of [[P[0], P[1], q => r.P.unshift(q)], [P[P.length - 1], P[P.length - 2], q => r.P.push(q)]]) {
    const l = Math.hypot(a[0] - b[0], a[1] - b[1]), dx = (a[0] - b[0]) / l, dz = (a[1] - b[1]) / l; let on = false; for (let u = 1 - a[2] / 2; u < a[2] / 2 && !on; u += 2) on = R.some(q => { if (q.cls) for (let o = 0; o < q.E.length; o += 8) { const p = lie(q.E, o, a[0] + dx * 6 - dz * u, a[1] + dz * 6 + dx * u); if (p.e < 0 && Math.abs(p.dx * dx + p.dz * dz) > .966) return true; } return false; });
    if (on) out([a[0] + dx * a[2] * 1.5, a[1] + dz * a[2] * 1.5, 0]); }
    if (r.P.length > P.length) pieces(r.P, r.E = []); }
}

// A run that was there on the first field as well has been laid through other points here, and lies up to half a metre beside itself. So the first field's comb gives way to this one's where the two lie closest (that many metres from its rim), and the metres along the run are counted on from there: ribs, passes and tracks go over the seam as if there were none
const SEAM = 54; // where there is no such run
function meet(R, comb) {
  const H = { ox: 0, oz: 0, comb }, at = new Map(); for (const r of R) { const E = r.E, C = []; let last = -1;
    for (let o = 0; o < E.length; o += 8) for (let n = Math.ceil(E[o + 5] * 2), i = 0; i <= n; i++) { const b = E[o + 4], q = E[o + 5] * (2 * i / n - 1), a = b ? Math.sin(b * q) / b : q, y = b ? (1 - Math.cos(b * q)) / b : 0, x = E[o] + E[o + 2] * a - E[o + 3] * y, z = E[o + 1] + E[o + 3] * a + E[o + 2] * y, k = Math.floor(Math.min(PW / 2 - Math.abs(x), PH / 2 - Math.abs(z)) / CELL), was = last; last = k; if (was < 0 || k === was || Math.max(k, was) < 3 || Math.max(k, was) > 10) continue;
      const h = combAt(H, x, z); if (h && h.e < 0 && Math.abs(h.u) < 1.5) { const p = lie(E, o, x, z), c = p.dx * h.dx + p.dz * h.dz; if (Math.abs(c) > .99) C.push({ d: Math.max(k, was) * CELL, u: Math.abs(h.u), back: c < 0, h, x, z }); } }
    if (!C.length) continue; const D = [...new Set(C.map(c => c.d))].map(d => { const L = C.filter(c => c.d === d).sort((a, b) => a.u - b.u); return { L, cost: L.at(-1).u - L.length }; }).sort((a, b) => a.cost - b.cost)[0].L[0]; if (D.back) pieces(r.P.reverse(), r.E = []);
    let near = 1e9, more = 0; for (let o = 0; o < r.E.length; o += 8) { const p = lie(r.E, o, D.x, D.z); if (p.e < 0 && Math.abs(p.u) < near) { near = Math.abs(p.u); more = D.h.v - p.v; } } for (let o = 7; o < r.E.length; o += 8) r.E[o] += more; at.set(r.E, D.d); }
  return at;
}

// Works it out for a field: T.comb. In slices, like the rest of the mountain
const STEP = 2, NS = CELL / STEP + 1, NEAR = STEP * .7072; // a square is looked at in 25 places: none in it is further than NEAR from one of them
export function* comb(T, spec) {
  const all = ways(T, spec); for (const r of all) { const P = r.P, n = P.length - 1; r.ends = [P[0], P[n]].map(q => [q[0], q[1]]); r.w = P.reduce((a, q) => a + q[2], 0) / P.length; r.l = P.reduce((a, q, i) => i ? a + Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1]) : 0, 0); if (r.cls) for (const [i, k] of [[0, 1], [n, n - 1]]) { const a = P[i], b = P[k], l = Math.hypot(a[0] - b[0], a[1] - b[1]), m = a[2] / 2 / l; P[i] = [a[0] + (a[0] - b[0]) * m, a[1] + (a[1] - b[1]) * m, a[2]]; } /* snow is groomed round the end as well */ pieces(P, r.E = []); } runOut(all); const Q = spec.part && spec.home?.comb, seam = Q && meet(all, Q);
  yield; const L = Array.from({ length: W * H }, () => null), open = new Uint32Array(W * H).fill(2 ** (NS * NS) - 1), X0 = T.ox - PW / 2, Z0 = T.oz - PH / 2; let n = 0;
  for (const r of order(all)) {
    const E = r.E, at = new Map(); for (let o = 0; o < E.length; o += 8) { const q = E[o + 6], m = Math.max(Math.floor(q) / 16, q % 1 * 256) + FAR + NEAR, bx = (E[o + 4] ? 1 : Math.abs(E[o + 2])) * E[o + 5] + m, bz = (E[o + 4] ? 1 : Math.abs(E[o + 3])) * E[o + 5] + m, i0 = Math.max(0, Math.floor((E[o] - bx - X0) / CELL)), i1 = Math.min(W - 1, Math.floor((E[o] + bx - X0) / CELL)), j0 = Math.max(0, Math.floor((E[o + 1] - bz - Z0) / CELL)), j1 = Math.min(H - 1, Math.floor((E[o + 1] + bz - Z0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * W + i; if (!open[c]) continue; const p = lie(E, o, X0 + (i + .5) * CELL, Z0 + (j + .5) * CELL); if ((E[o + 4] ? Math.abs(p.u) - m : p.e - FAR - NEAR) > CELL * .7072) continue; const a = at.get(c); if (a) a.push(o); else at.set(c, [o]); } }
    for (const [c, A] of at) { if ((++n & 511) === 0) yield; const m = A.length, use = new Uint8Array(m), e = new Float64Array(m), u = new Float64Array(m), x0 = X0 + c % W * CELL, z0 = Z0 + Math.floor(c / W) * CELL; let left = open[c];
      for (let k = 0; k < NS * NS; k++) { if (!(left >>> k & 1)) continue; let on = 1e9, by = 1e9; for (let i = 0; i < m; i++) { const q = lie(E, A[i], x0 + k % NS * STEP, z0 + Math.floor(k / NS) * STEP); e[i] = q.e; u[i] = Math.abs(q.u); if (q.e < -NEAR) on = Math.min(on, u[i]); by = Math.min(by, q.e); } if (on < 1e9) left -= 2 ** k; for (let i = 0; i < m; i++) if (on < 1e9 ? e[i] < NEAR && u[i] < on + NEAR * 2 : e[i] < by + NEAR * 2 && e[i] < FAR + NEAR) use[i] = 1; }
      let same = 0; for (let i = 0; i < m; i++) if (use[i]) { (L[c] ||= []).push([E, A[i], same]); same = 1; } open[c] = left; } }
  // where the field lies over the one of the place itself, the comb is the one that was drawn there. Near the rim of that one the snow of the two is mixed (homely in terrain.js), and there the runs of both lie over each other
  yield; if (Q) { const di = T.ox / CELL, dj = T.oz / CELL; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const I = i + di, J = j + dj, c = j * W + i, d = Math.min(I, W - 1 - I, J, H - 1 - J) * CELL; if (d < 24) continue; const A = listed(Q, J * W + I) || [], own = L[c] || [], over = ([E]) => d < (seam.get(E) ?? SEAM); L[c] = d >= 84 ? A : [...own.filter(over), ...A, ...own.filter(q => !over(q))]; } }
  // numbers for the pieces that are used, and the picture
  const no = new Map(), P = [], id = (E, o) => { let m = no.get(E); if (!m) no.set(E, m = new Map()); let i = m.get(o); if (i === undefined) { m.set(o, i = P.length / 8); for (let q = 0; q < 8; q++) P.push(E[o + q]); } return i; };
  const V = L.map(A => A && A.map(([E, o, same], k) => id(E, o) * 2 + 2 + (k ? same : 0))), C = Array(W * H * 4).fill(0).concat(P);
  V.forEach((v, c) => { for (let o = c * 4; v; o = C.length - 4) { const more = v.length > 4; v.splice(0, more ? 3 : 4).forEach((q, i) => C[o + i] = q); if (!more) break; C[o + 3] = -C.length / 4; C.push(0, 0, 0, 0); } });
  T.comb = new Float32Array(W * 4 * Math.ceil(C.length / 4 / W)); T.comb.set(C);
}
// the pieces of square c of a finished picture
function listed(C, c) { const A = []; for (let k = 0, v = C[c *= 4]; v; v = ++k < 4 ? C[c + k] : 0) { if (v < 0) { c = -v * 4; k = 0; v = C[c]; } A.push([C, W * H * 4 + ((v >> 1) - 1) * 8, v & 1]); } return A.length ? A : null; }
// the piece a place lies on: the first run in the list that covers it, on that run the piece whose middle is nearest, and where none covers it the one whose edge is. top: metres to the edge of the runs that lie over it
const B = { b: -1, top: FAR }; function best(A, x, z) { let m = FAR; B.b = -1; for (let i = 0; i < A.length; i++) { const [E, o, same] = A[i]; if (!same) { if (m < 0) break; B.top = m; } const q = lie(E, o, x, z), d = q.e < 0 ? Math.abs(q.u) - 1000 : q.e; if (d < m) { m = d; B.b = i; } } return B; }
// the comb at a place, as the shader reads it: u metres to the right of the middle of its run, v up along it, e past its edge, dx and dz the way down it, top: metres to the edge of a run whose comb lies over this one (FAR: there is none). Null where no machine has been
export function combAt(T, x, z) {
  const i = Math.floor((x - T.ox) / CELL + W / 2), j = Math.floor((z - T.oz) / CELL + H / 2), A = T.comb && i >= 0 && j >= 0 && i < W && j < H ? listed(T.comb, j * W + i) : null; if (!A || best(A, x, z).b < 0) return null; const [E, o] = A[B.b]; return { ...lie(E, o, x, z), of: o, top: B.top };
}
