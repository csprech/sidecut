// Groomed runs that follow the hill. A place names them in its spec: pistes: [{ pts: [[x, z], ...] from the top down, w: 45 }, ...].
// The snow cat takes out the bumps, packs the snow, leaves corduroy along the way it drives and a low ridge of loose snow at the edge.
import { clamp, lerp, smooth, noise } from './util.js';
const PW = 1024, PH = 2048, COLS = 64;

// the middle of the run at every metre of z, through its points as one smooth curve; which way it heads; and where it begins and ends
export function lane(p) {
  const P = p.pts, n = P.length, X = new Float32Array(PH).fill(NaN), top = P[0][1], end = P[n - 1][1], m = P.map((q, i) => i && i < n - 1 ? (P[i + 1][0] - P[i - 1][0]) / (P[i + 1][1] - P[i - 1][1]) : i ? (P[i][0] - P[i - 1][0]) / (P[i][1] - P[i - 1][1]) : (P[1][0] - P[0][0]) / (P[1][1] - P[0][1]));
  let i = 0; for (let j = PH - 1; j >= 0; j--) { const z = j + .5 - PH / 2; if (z > top || z < end) continue; while (i < n - 2 && z < P[i + 1][1]) i++; const a = P[i], b = P[i + 1], h = b[1] - a[1], t = (z - a[1]) / h, u = t * t * (3 - 2 * t), e = h * t * (1 - t); X[j] = lerp(a[0], b[0], u) + e * ((1 - t) * m[i] - t * m[i + 1]); }
  return { X, top, end, w: p.w || 45, x: z => X[clamp(Math.floor(z + PH / 2), 0, PH - 1)], dir: z => { const j = clamp(Math.floor(z + PH / 2), 0, PH - 1), a = X[Math.min(PH - 1, j + 5)], b = X[Math.max(0, j - 5)]; return Number.isFinite(a - b) ? Math.atan2(b - a, 10) : 0; } };
}

export function pistes(T, spec) {
  const N = T.base, S = T.surf, L = T.pistes = spec.pistes.map(lane), F = T.pathF = new Float32Array(PH * COLS);
  for (let j = 0; j < PH; j++) { const z = j + .5 - PH / 2; for (const l of L) {
    const c = l.X[j]; if (!Number.isFinite(c)) continue; const a = l.dir(z), cs = Math.cos(a), W = l.w / 2, ends = Math.min(smooth(0, 14, l.top - z), l.open ? 1 : smooth(0, 14, z - l.end)), i0 = Math.max(1, Math.floor(c + 512 - (W + 12) / cs)), i1 = Math.min(PW - 2, Math.ceil(c + 512 + (W + 12) / cs));
    for (let i = i0; i <= i1; i++) { const x = i + .5 - PW / 2, d = Math.abs(x - c) * cs - W, k = j * PW + i, q = k * 4, t = (1 - smooth(-3, 9, d)) * ends; if (t <= 0) continue; const h = T.midAt(x, z), ridge = .10 * Math.exp(-(((d - .8) / .9) ** 2)) * ends * (.6 + noise(x * .13, z * .13) * .6);
      N[k] = Math.max(lerp(N[k], h, t), 0) + ridge; const g = (1 - smooth(-1.2, .6, d + noise(x * .05, z * .05) * 1.1)) * smooth(.35, .75, ends + noise(x * .11, z * .11) * .2); S[q] = Math.max(S[q], g * 255); S[q + 1] = Math.max(S[q + 1] * (1 - g), Math.exp(-(((d - .8) / .9) ** 2)) * 120); if (T.rock) T.rock[k] *= 1 - Math.max(g, t); } } }
  // which run the corduroy follows, for every strip of 16 m across the hill
  for (let j = 0; j < PH; j++) { const z = j + .5 - PH / 2; for (let c = 0; c < COLS; c++) { const x = (c + .5) * 16 - 512; let b = 1e9, v = T.pathX[j]; for (const l of L) { const m = l.X[j]; if (!Number.isFinite(m)) continue; const d = Math.abs(x - m) - l.w / 2; if (d < b) { b = d; v = m; } } for (const l of T.lines) { const m = l.x + Math.tan(l.h) * (l.z - z), d = Math.abs(x - m) - l.w / 2, s = (z - l.z) * l.sz + (x - l.x) * l.sx; if (s > -10 && s < l.L + 10 && d < Math.min(b, 8)) { b = d - 20; v = m; } } F[c * PH + j] = v; } }
}
// metres from the edge of the nearest groomed run, under zero on it
export function offPiste(T, x, z) { let e = 1e9; const j = clamp(Math.floor(z + PH / 2), 0, PH - 1); for (const l of T.pistes) { const m = l.X[j]; if (Number.isFinite(m)) e = Math.min(e, Math.abs(x - m) * Math.cos(l.dir(z)) - l.w / 2); } return e; }
// a course through given points instead of down the fall line: it is where the bot, the menu and everything set beside the run look for the middle
export function follow(T, pts) { const l = lane({ pts }), X = T.pathX; for (let j = 0; j < PH; j++) { const z = j + .5 - PH / 2; X[j] = z > l.top ? pts[0][0] : z < l.end ? pts[pts.length - 1][0] : l.X[j]; } }
