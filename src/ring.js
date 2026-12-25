// The land from 3.5 to 98 km around a place, written by tools/dem/ring.py: heights and what covers the ground, on a square net whose cells grow with distance.
// Once round is NU cells (behind you from left to right, right side, down the hill, left side), outward NV rows, each a fixed part further than the last. Elsewhere the coarse 128 m field has to do.
const A = [-1.586134342059924, -.052980118572961, .882911075530934, .443506852043971], K = 1.230174104914001;
// one step of the inverse 9/7 wavelet: four quarter pictures of w x h become one of 2w x 2h. Across it goes round, outward it ends at the edges
function join(ll, lh, hl, hh, w, h) {
  const W = 2 * w, half = (lo, hi) => { const o = new Float32Array(W * h); for (let j = 0; j < h; j++) { const s = j * w, d = j * W; for (let i = 0; i < w; i++) { o[d + 2 * i] = lo[s + i] / K; o[d + 2 * i + 1] = hi[s + i] * K; }
    let p = o[d + W - 1]; for (let i = 0; i < W; i += 2) { const q = o[d + i + 1]; o[d + i] -= A[3] * (q + p); p = q; } for (let i = 1; i < W; i += 2) o[d + i] -= A[2] * (o[d + i - 1] + o[d + (i + 1 === W ? 0 : i + 1)]); p = o[d + W - 1]; for (let i = 0; i < W; i += 2) { const q = o[d + i + 1]; o[d + i] -= A[1] * (q + p); p = q; } for (let i = 1; i < W; i += 2) o[d + i] -= A[0] * (o[d + i - 1] + o[d + (i + 1 === W ? 0 : i + 1)]); } return o; };
  const L = half(ll, lh), H = half(hl, hh), out = new Float32Array(W * 2 * h); for (let j = 0; j < h; j++) for (let i = 0; i < W; i++) { out[2 * j * W + i] = L[j * W + i] / K; out[(2 * j + 1) * W + i] = H[j * W + i] * K; }
  const go = (first, k) => { for (let j = first; j < 2 * h; j += 2) { const d = j * W, a = (j ? j - 1 : 1) * W, b = (j + 1 < 2 * h ? j + 1 : j - 1) * W; for (let i = 0; i < W; i++) out[d + i] -= k * (out[a + i] + out[b + i]); } }; go(0, A[3]); go(1, A[2]); go(0, A[1]); go(1, A[0]); return out;
}
export function ringOf(p) { // p: the picture as bytes
  const b = p.a, d = new DataView(b.buffer, b.byteOffset); if (String.fromCharCode(...b.subarray(0, 4)) !== 'RING') return null; const u = o => d.getUint32(o, true), f = o => d.getFloat32(o, true), NU = u(8), NV = u(12), C0 = f(16), C1 = f(20), Q = f(24), LV = u(28), nb = u(32), at = [d.getFloat64(36, true), d.getFloat64(44, true), d.getFloat64(52, true)]; let o = 60 + nb * 4, big = 60;
  const take = (n, q) => { const v = new Float32Array(n); for (let i = 0; i < n; i++) { let z = b[o++]; if (z === 255) { z = u(big); big += 4; } v[i] = (z & 1 ? -(z + 1) / 2 : z / 2) * q; } return v; }; let w = NU >> LV, h = NV >> LV, a = take(w * h, Q * .25);
  for (let l = LV - 1; l >= 0; l--) { const q = Math.max(.5 ** l, .25) * Q, n = w * h, lh = take(n, q), hl = take(n, q), hh = take(n, q * 1.4); a = join(a, lh, hl, hh, w, h); w *= 2; h *= 2; }
  for (let j = 0; j < NV; j++) { const c = C0 * (C1 / C0) ** ((j + .5) / NV); for (let i = 0; i < NU; i++) a[j * NU + i] *= c; }
  // cover as four shares of 255 in one texel: trees, bare rock, glacier, water. Under a closed wood the file says whatever lies beside it, which counts for nothing
  const cover = (W, H) => { const c = new Uint8Array(W * H * 4), k = o + W * H / 4; for (let i = 0; i < W * H; i++) { const s = b[k + i], t = b[o + (i >> 2)] >> (i & 3) * 2 & 3; c[i * 4] = t * 85; if (s > 0 && s < 4 && t < 3) c[i * 4 + s] = 255; } o = k + W * H; return c; };
  return { NU, NV, C0, C1, h: a, cover: cover(NU, NV), mid: cover(512, 512), at };
}
