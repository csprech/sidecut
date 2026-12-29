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
      N[k] = Math.max(lerp(N[k], h, t), 0) + ridge; const g = (1 - smooth(-1.2, .6, d + noise(x * .05, z * .05) * 1.1)) * smooth(.35, .75, ends + noise(x * .11, z * .11) * .2); S[q] = Math.max(S[q], g * 255); S[q + 1] = Math.max(S[q + 1] * (1 - g), Math.exp(-(((d - .8) / .9) ** 2)) * 120); } } }
  // which run the corduroy follows, for every strip of 16 m across the hill
  for (let j = 0; j < PH; j++) { const z = j + .5 - PH / 2; for (let c = 0; c < COLS; c++) { const x = (c + .5) * 16 - 512; let b = 1e9, v = T.pathX[j]; for (const l of L) { const m = l.X[j]; if (!Number.isFinite(m)) continue; const d = Math.abs(x - m) - l.w / 2; if (d < b) { b = d; v = m; } } for (const l of T.lines) { const m = l.x + Math.tan(l.h) * (l.z - z), d = Math.abs(x - m) - l.w / 2, s = (z - l.z) * l.sz + (x - l.x) * l.sx; if (s > -10 && s < l.L + 10 && d < Math.min(b, 8)) { b = d - 20; v = m; } } F[c * PH + j] = v; } }
}
// metres from the edge of the nearest groomed run, under zero on it
export function offPiste(T, x, z) { let e = 1e9; const j = clamp(Math.floor(z + PH / 2), 0, PH - 1); for (const l of T.pistes) { const m = l.X[j]; if (Number.isFinite(m)) e = Math.min(e, Math.abs(x - m) * Math.cos(l.dir(z)) - l.w / 2); } return e; }
// a course through given points instead of down the fall line: it is where the bot, the menu and everything set beside the run look for the middle
export function follow(T, pts) { const l = lane({ pts }), X = T.pathX; for (let j = 0; j < PH; j++) { const z = j + .5 - PH / 2; X[j] = z > l.top ? pts[0][0] : z < l.end ? pts[pts.length - 1][0] : l.X[j]; } }

// The runs and roads of the whole mountain (field.js): `trails: [{ pts: [[x, z, w], ...], g: 1 groomed, road: 1 }, ...]`, any way they like to wind. x and z in metres from the middle of the place. Leaves T.trail8, how far it is to the edge of the nearest, in cells of 8 m over the field and its belt
export function* trails(T, spec) {
  const N = T.base, S = T.surf, W8 = 224, H8 = 352, E8 = T.trail8 = new Float32Array(W8 * H8).fill(60), E = new Float32Array(PW * PH).fill(99), kind = new Uint8Array(PW * PH), F = T.pathF = new Float32Array(PH * COLS), B = new Float32Array(PH * COLS).fill(1e9); let any = false;
  const { ox, oz } = T, each = (A, B, r, cell, w, h, f) => { const a = [A[0] - ox, A[1] - oz, A[2]], b = [B[0] - ox, B[1] - oz, B[2]], x0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r) / cell + w / 2)), x1 = Math.min(w - 1, Math.ceil((Math.max(a[0], b[0]) + r) / cell + w / 2)), z0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r) / cell + h / 2)), z1 = Math.min(h - 1, Math.ceil((Math.max(a[1], b[1]) + r) / cell + h / 2)), dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1; for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const x = (i + .5 - w / 2) * cell, z = (j + .5 - h / 2) * cell, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l); f(j * w + i, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) - lerp(a[2], b[2], t) / 2, j, i); } };
  let n = 0; for (const q of spec.trails) for (let i = 1; i < q.pts.length; i++) { const a = q.pts[i - 1], b = q.pts[i], w = Math.max(a[2], b[2]) / 2; each(a, b, w + 60, 8, W8, H8, (k, d) => { if (d < E8[k]) E8[k] = d; }); if (++n % 40 === 0) yield; if (!q.g && !q.road) continue; const m = q.road ? 3 : 2; each(a, b, w + 11, 1, PW, PH, (k, d) => { if (d < E[k] && !(kind[k] === 3 && m === 2 && E[k] < 0)) { E[k] = d; kind[k] = m; any = true; } }); if (q.road) continue;
    // which way the snow cat drove, for every strip of 16 m across the field
    const dz = b[1] - a[1], s = clamp((b[0] - a[0]) / (Math.abs(dz) < 1 ? Math.sign(dz) || 1 : dz), -3, 3), j0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - w - 20 + T.iz)), j1 = Math.min(PH - 1, Math.ceil(Math.max(a[1], b[1]) + w + 20 + T.iz)), c0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - w + T.ix - 16) / 16)), c1 = Math.min(COLS - 1, Math.ceil((Math.max(a[0], b[0]) + w + T.ix + 16) / 16)), l = (b[0] - a[0]) ** 2 + dz * dz || 1; for (let c = c0; c <= c1; c++) { const x = (c + .5) * 16 - T.ix; for (let j = j0; j <= j1; j++) { const z = j + .5 - T.iz, t = clamp(((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * dz) / l), px = a[0] + (b[0] - a[0]) * t, pz = a[1] + dz * t, d = Math.hypot(px - x, pz - z), k = c * PH + j; if (d < B[k]) { B[k] = d; F[k] = px + (z - pz) * s; } } } }
  yield; if (!any) { T.pathF = null; return; }
  for (let j = 1; j < PH - 1; j++) { if ((j & 63) === 63) yield; const z = j + .5 - T.iz; for (let i = 1; i < PW - 1; i++) { const k = j * PW + i, d = E[k]; if (d > 9) continue; const x = i + .5 - T.ix, q = k * 4, road = kind[k] === 3, h = T.midAt(x, z), bank = Math.exp(-(((d - (road ? 1.7 : .8)) / (road ? 1.1 : .9)) ** 2));
    if (road) { const t = 1 - smooth(-1, 2.4, d), g = 1 - smooth(-.8, .5, d + noise(x * .07, z * .07) * .6); N[k] = lerp(N[k], h - .75, t) + bank * .7 * (.8 + noise(x * .19, z * .19) * .5); S[q] = Math.max(S[q], g * 205); S[q + 1] *= 1 - g; S[q + 2] = Math.max(S[q + 2], g * 60); continue; } // ploughed: a packed way between two banks
    N[k] = lerp(N[k], h, 1 - smooth(-3, 9, d)) + .10 * bank * (.6 + noise(x * .13, z * .13) * .6); const g = 1 - smooth(-1.2, .6, d + noise(x * .05, z * .05) * 1.1); S[q] = Math.max(S[q], g * 255); S[q + 1] = Math.max(S[q + 1] * (1 - g), bank * 120); } }
}
