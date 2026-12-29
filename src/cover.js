// What lies on the ground: bare rock or snow, and how deep. One answer for the physics, the picture, the marks and the spray.
// Places with a real survey know the depth of their snow. Everywhere else it follows from the steepness, by the rule the ground shader used to keep to itself.
import { clamp, lerp, smooth } from './util.js'; import { bareIn } from './blocks.js'; import { stoneOf } from './render/stone.js';
const PW = 1024, PH = 2048, N = 512;

// tileable fractal noise, 512 x 512, around one half. The shaders read the same numbers as a texture (uNoise)
let field = null;
export function noiseField() {
  if (field) return field; const g = field = new Float32Array(N * N);
  for (let o = 0, p = 8, a = 1; o < 6; o++, p *= 2, a *= .54) {
    const cs = new Float64Array(p * p), sn = new Float64Array(p * p); for (let y = 0; y < p; y++) for (let x = 0; x < p; x++) { let h = Math.imul(x + o * 57, 374761393) + Math.imul(y + o * 131, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); h = ((h ^ h >>> 16) >>> 0) / 4294967295 * 6.2831853; cs[y * p + x] = Math.cos(h); sn[y * p + x] = Math.sin(h); }
    const F = new Float64Array(N), U = new Float64Array(N), X = new Int32Array(N); for (let i = 0; i < N; i++) { const x = i / N * p, f = x - Math.floor(x); X[i] = Math.floor(x); F[i] = f; U[i] = f * f * f * (f * (f * 6 - 15) + 10); }
    for (let j = 0; j < N; j++) { const y0 = X[j] * p, y1 = (X[j] + 1) % p * p, fy = F[j], v = U[j]; for (let i = 0; i < N; i++) { const x0 = X[i], x1 = (x0 + 1) % p, fx = F[i], a0 = cs[y0 + x0] * fx + sn[y0 + x0] * fy, b0 = cs[y0 + x1] * (fx - 1) + sn[y0 + x1] * fy, c0 = cs[y1 + x0] * fx + sn[y1 + x0] * (fy - 1), d0 = cs[y1 + x1] * (fx - 1) + sn[y1 + x1] * (fy - 1), u = U[i], q = a0 + (b0 - a0) * u; g[j * N + i] += a * (q + (c0 + (d0 - c0) * u - q) * v); } }
  }
  let s = 0; for (let i = 0; i < g.length; i++) s += g[i] * g[i]; s = Math.sqrt(s / g.length); for (let i = 0; i < g.length; i++) g[i] = clamp(.5 + g[i] / s * .165); return g;
}
// the same as texture2D(uNoise, vec2(u, v)).r seen from close by
export function ns(u, v) { const g = field || noiseField(); u = u * N - .5; v = v * N - .5; const X = Math.floor(u), Y = Math.floor(v), x = u - X, y = v - Y, a = (Y & 511) * N, b = (Y + 1 & 511) * N, c = X & 511, d = X + 1 & 511, p = g[a + c] + (g[a + d] - g[a + c]) * x; return p + (g[b + c] + (g[b + d] - g[b + c]) * x - p) * y; }

// Fills T.rock (0 to 255) and T.snow (steps of 2 cm) for a rectangle of cells. Snow that was piled up or shovelled away since the mountain was built counts too
export function cover(T, r) {
  const [i0, j0, i1, j1] = r || [0, 0, PW - 1, PH - 1], h = T.play, S = T.surf, R = T.rock ||= new Uint8Array(PW * PH), D = T.snow ||= new Uint8Array(PW * PH), own = T.spec?.base.type === 'real' && T.own?.snow, B = T.base, most = lerp(1, 2.8, clamp(T.spec?.powder ?? .6)); noiseField();
  for (let j = Math.max(0, j0); j <= j1 && j < PH; j++) {
    const z = j + .5 - T.iz, o = j * PW, u = j ? o - PW : o, d = j < PH - 1 ? o + PW : o, U = j > 7 ? o - 8 * PW : o, W = j < PH - 8 ? o + 8 * PW : o, px = T.spec?.part ? 1e6 : T.pathX[j], ez = PH / 2 - Math.abs(z - T.oz);
    for (let i = Math.max(0, i0); i <= i1 && i < PW; i++) {
      const k = o + i, a = i ? i - 1 : i, b = i < PW - 1 ? i + 1 : i, x = i + .5 - T.ix, e = Math.min(ez, PW / 2 - Math.abs(x - T.ox)), g = S[k * 4] / 255; let q = 0, r = 0, t = 0;
      if (own) { q = Math.max(0, own[k] * .02 + h[k] - B[k]); r = 1 - smooth(.04, .3, q); t = smooth(6, 40, e); }
      if (t < 1) { // too steep to hold snow
        const gx = (h[u + b] - h[u + a] + 4 * (h[o + b] - h[o + a]) + h[d + b] - h[d + a]) / 12, gz = (h[d + a] - h[u + a] + 4 * (h[d + i] - h[u + i]) + h[d + b] - h[u + b]) / 12, st = Math.sqrt(gx * gx + gz * gz) + (ns(x * .0031, z * .0031) - .5) * .5 - .5 * smooth(75, 22, Math.abs(x - px)), n2 = ns(x * .021 + .3, z * .021 + .3) - .5;
        const full = most * (1 + n2 * .6) * (1 - smooth(.5, 1.42, st + n2 * .283)), hollow = clamp(((h[o + (i > 7 ? i - 8 : i)] + h[o + (i < PW - 8 ? i + 8 : i)] + h[U + i] + h[W + i]) / 4 - h[k]) * .7, -.5, .6); // thin where the ground bends out, deep where it bends in
        r = lerp(clamp(.5 + (st + n2 * .283 - 1.08) * 1.2), r, t); q = lerp(Math.max(full * .2, full * (1 + hollow) + h[k] - B[k]), q, t);
      }
      R[k] = 255 * r * (1 - g) + .5; D[k] = Math.min(255, Math.max(q, g * .6) * 50 + .5);
    }
  }
  T.stone = stoneOf(T); const M = T.rockW ||= new Float32Array(128 * 256); for (let j = Math.max(0, j0 >> 3); j < 256 && j * 8 <= j1; j++) for (let i = Math.max(0, i0 >> 3); i < 128 && i * 8 <= i1; i++) { let s = 0; for (let v = 0; v < 8; v++) for (let u = 0, k = (j * 8 + v) * PW + i * 8; u < 8; u++) s += R[k + u]; M[j * 128 + i] = s / 16320; } // the same, evened out over eight metres
}
// how bare the rock is at one spot, 0 to 1: the same lines as in the ground shader, so the edge the eye sees is the edge the board meets
export function bareAt(T, x, z) {
  const R = T.rock, u = x + T.ix - .5, v = z + T.iz - .5, X = Math.floor(u), Y = Math.floor(v); if (!R || X < -1 || Y < -1 || X >= PW || Y >= PH) return 0; const a = Math.max(0, Y) * PW, b = Math.min(PH - 1, Y + 1) * PW, c = Math.max(0, X), d = Math.min(PW - 1, X + 1), p = R[a + c], q = R[a + d], r = R[b + c], s = R[b + d]; if (p + q + r + s < 40 && wideAt(T, T.rockW, x, z) < .03) return 0; const m = p + (q - p) * (u - X), rock = (m + (r + (s - r) * (u - X) - m) * (v - Y)) / 255, w = wideAt(T, T.rockW, x, z); return bareIn(T.stone, rock, w, x, T.ground(x, z), z, ns);
}
function wideAt(T, M, x, z) { const u = clamp((x + T.ix) / 8 - .5, 0, 126.999), v = clamp((z + T.iz) / 8 - .5, 0, 254.999), X = Math.floor(u), Y = Math.floor(v), k = Y * 128 + X, m = M[k] + (M[k + 1] - M[k]) * (u - X); return m + (M[k + 128] + (M[k + 129] - M[k + 128]) * (u - X) - m) * (v - Y); }
// metres of snow straight down
export function deepAt(T, x, z) { const D = T.snow, u = clamp(x + T.ix - .5, 0, PW - 1.001), v = clamp(z + T.iz - .5, 0, PH - 1.001), X = Math.floor(u), Y = Math.floor(v), k = Y * PW + X; if (!D) return 1.5; const m = D[k] + (D[k + 1] - D[k]) * (u - X); return (m + (D[k + PW] + (D[k + PW + 1] - D[k + PW]) * (u - X) - m) * (v - Y)) * .02; }
