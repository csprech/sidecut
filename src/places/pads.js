// Small platforms stamped into steep snow, as people do it with their boots and a shovel: where a line starts on a ridge, or where a helicopter sets down.
// Called from the layout of a place: layout: T => { pads(T, [[x, z, r], ...]); return []; }. r: half the width of the flat part in metres. [x, z, r, lean]: lean is the fall of the platform toward -Z (.03: a rider stands on it until he pushes off).
// Only the snow is moved, not the survey: around the flat part the ground runs back into the hill over the same distance again.
export function pads(T, list) {
  const { play: H, surf: S, rock: K } = T, W = 1024, D = 2048;
  for (const [x, z, r = 2.2, lean = .03, up = 0] of list) { const y = T.ground(x, z) + up, i0 = Math.max(2, Math.floor(x - 2 * r + W / 2 - 1)), i1 = Math.min(W - 3, Math.ceil(x + 2 * r + W / 2 + 1)), j0 = Math.max(2, Math.floor(z - 2 * r + D / 2 - 1)), j1 = Math.min(D - 3, Math.ceil(z + 2 * r + D / 2 + 1));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = i + .5 - W / 2 - x, dz = j + .5 - D / 2 - z, d = Math.hypot(dx, dz) / r; if (d >= 2) continue; const t = d <= 1 ? 1 : (1 + Math.cos((d - 1) * Math.PI)) / 2, k = j * W + i; H[k] += (y + dz * lean - H[k]) * t; if (K) K[k] *= 1 - t; S[k * 4 + 1] *= 1 - .7 * t; } }
}
// The cone of sluffed snow at the mouth of a couloir, which closes the gap between the wall and the glacier in winter. From a (inside the couloir) to b (the toe on the flat), [x, z] each; w0 and w1: half its width at either end. Snow is only added, never taken away.
export function cone(T, a, b, w0 = 5, w1 = 26) {
  const { play: H, surf: S, rock: K } = T, W = 1024, D = 2048, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ya = T.ground(...a), yb = T.ground(...b), r = w1 + 6;
  for (let j = Math.floor(Math.min(a[1], b[1]) - r + D / 2); j <= Math.max(a[1], b[1]) + r + D / 2; j++) for (let i = Math.floor(Math.min(a[0], b[0]) - r + W / 2); i <= Math.max(a[0], b[0]) + r + W / 2; i++) {
    if (i < 2 || j < 2 || i > W - 3 || j > D - 3) continue; const x = i + .5 - W / 2 - a[0], z = j + .5 - D / 2 - a[1], s = (x * dx + z * dz) / L / L, u = (x * dz - z * dx) / L; if (s < 0 || s > 1) continue;
    const w = w0 + (w1 - w0) * s, q = Math.abs(u) / w; if (q > 1.5) continue; const y = ya + (yb - ya) * (1.25 * s - .25 * s * s) - q * q * (1.2 + 3 * s) * (1 - s * .6), k = j * W + i, e = y - H[k]; if (e < -.8) continue;
    const add = e > .8 ? e : (e + .8) ** 2 / 3.2, t = Math.min(1, add / 1.5); H[k] += add; if (K) K[k] *= 1 - t; S[k * 4 + 1] *= 1 - .5 * t;
  }
}
// The snow under the lines of a steep place. Sluff and wind fill the runnels between the ribs, and that is why people ride there: at least `deep` metres within w metres of a line, tapering off over the same distance again. The surface stays where the survey and the winter put it, and real rock stays bare.
export function fill(T, w = 6, deep = .8, ways = T.ways || []) {
  const { surf: S, rock: K, snow: D } = T, W = 1024, H = 2048, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; if (!D) return;
  for (const L of ways) for (let n = 1; n < L.length; n++) { const [ax, az] = L[n - 1], [bx, bz] = L[n], dx = bx - ax, dz = bz - az, q = dx * dx + dz * dz || 1;
    for (let j = Math.max(1, Math.floor(Math.min(az, bz) - 2 * w + H / 2)); j <= Math.min(H - 2, Math.max(az, bz) + 2 * w + H / 2); j++) for (let i = Math.max(1, Math.floor(Math.min(ax, bx) - 2 * w + W / 2)); i <= Math.min(W - 2, Math.max(ax, bx) + 2 * w + W / 2); i++) {
      const x = i + .5 - W / 2 - ax, z = j + .5 - H / 2 - az, u = Math.max(0, Math.min(1, (x * dx + z * dz) / q)), t = 1 - sm(w, 2 * w, Math.hypot(x - u * dx, z - u * dz)), k = j * W + i; if (t <= 0 || K && K[k] > 128) continue; const want = deep * 50 * t; if (K) K[k] *= 1 - t; if (D[k] >= want) continue;
      S[k * 4 + 1] = Math.min(255, S[k * 4 + 1] * sm(.05, .9, want * .02) / Math.max(.1, sm(.05, .9, D[k] * .02))); D[k] = want; } }
}
