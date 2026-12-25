// Snow pillows as they are drawn: rings from the middle out, closer together where the shape bends. Where several lie against each other all of them are drawn on the one
// surface they make together, which is also the one the rider stands on (Terrain.height), and whatever is buried inside a neighbour is left out.
const N = 40, IN = [0, .3, .5, .66, .78, .87, .93, .965, .99, 1.01], OUT = [.15, .35, .65, 1, 1.12];

export function pillow(o, T, P, Nr, U, D, X) {
  const { p, d } = o, rw = p.w / 2, rl = p.len / 2, e = d.foot(p), R = [...IN, ...OUT.map(q => 1 + e * q)], m = R.length, base = P.length / 3, pos = [], buried = [], shared = [], [cx, cz] = o.world(0, rl);
  const put = (u, v, last, r, px, pz, s) => {
    const [x, z] = o.world(u, v), g = T.ground(x, z), own = o.off(u, v), all = T.height(x, z) - g, h = last ? -.1 : all - own < .5 ? Math.max(own, all) : own, y = g + h; pos.push([x, y, z]); buried.push(all - own > .2); shared.push(all - own > .001 && !last);
    // the pattern of the snow is laid over the shape instead of being projected from above, or it would run down the steep sides in streaks
    const q = r ? pos[r === 1 ? 0 : pos.length - 1 - N] : null, t = q ? s + Math.hypot(x - q[0], y - q[1], z - q[2]) : 0; P.push(x, y, z); U.push(cx + px * t, cz + pz * t); D.push(9, 9, 0); return t;
  };
  put(0, rl, false, 0, 0, 0, 0); const S = new Float64Array(N);
  for (let r = 1; r < m; r++) for (let k = 0; k < N; k++) { const t = k / N * Math.PI * 2, c = Math.cos(t), q = Math.sin(t), w = R[r] * d.edge(p, c, q), u = c * w * rw, v = rl + q * w * rl, [x, z] = o.world(u, v), l = Math.hypot(x - cx, z - cz) || 1; S[k] = put(u, v, r === m - 1, r, (x - cx) / l, (z - cz) / l, S[k]); }
  const nor = pos.map(() => [0, 0, 0]), at = (r, k) => r ? 1 + (r - 1) * N + k % N : 0;
  const tri = (a, b, c, last) => {
    const A = pos[a], B = pos[b], C = pos[c], x1 = B[0] - A[0], y1 = B[1] - A[1], z1 = B[2] - A[2], x2 = C[0] - A[0], y2 = C[1] - A[1], z2 = C[2] - A[2]; let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    if (!last) for (const i of [a, b, c]) { const n = nor[i]; n[0] += nx; n[1] += ny; n[2] += nz; } if (!(buried[a] && buried[b] && buried[c])) X.push(base + a, base + b, base + c);
  };
  for (let r = 0; r < m - 1; r++) for (let k = 0; k < N; k++) { const last = r === m - 2; if (r) tri(at(r, k), at(r, k + 1), at(r + 1, k), last); tri(at(r, k + 1), at(r + 1, k + 1), at(r + 1, k), last); }
  nor.forEach((n, i) => { if (shared[i]) { /* where two run together both take the slope of the common surface, so that it does not matter which one is seen */ const [x, , z] = pos[i], q = .15; n[0] = T.height(x - q, z) - T.height(x + q, z); n[1] = 2 * q; n[2] = T.height(x, z - q) - T.height(x, z + q); } if (i > (m - 2) * N) n = nor[i - N]; const l = Math.hypot(...n) || 1; Nr.push(n[0] / l, n[1] / l, n[2] / l); });
}
