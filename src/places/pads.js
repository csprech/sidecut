// Small platforms stamped into steep snow, as people do it with their boots and a shovel: where a line starts on a ridge, or where a helicopter sets down.
// Called from the layout of a place: layout: T => { pads(T, [[x, z, r], ...]); return []; }. r: half the width of the flat part in metres. [x, z, r, lean]: lean is the fall of the platform toward -Z (.03: a rider stands on it until he pushes off).
// Only the snow is moved, not the survey: around the flat part the ground runs back into the hill over the same distance again.
export function pads(T, list) {
  const { play: H, surf: S, rock: K } = T, W = 1024, D = 2048;
  for (const [x, z, r = 2.2, lean = .03, up = 0] of list) { const y = T.ground(x, z) + up, i0 = Math.max(2, Math.floor(x - 2 * r + W / 2 - 1)), i1 = Math.min(W - 3, Math.ceil(x + 2 * r + W / 2 + 1)), j0 = Math.max(2, Math.floor(z - 2 * r + D / 2 - 1)), j1 = Math.min(D - 3, Math.ceil(z + 2 * r + D / 2 + 1));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = i + .5 - W / 2 - x, dz = j + .5 - D / 2 - z, d = Math.hypot(dx, dz) / r; if (d >= 2) continue; const t = d <= 1 ? 1 : (1 + Math.cos((d - 1) * Math.PI)) / 2, k = j * W + i; H[k] += (y + dz * lean - H[k]) * t; if (K) K[k] *= 1 - t; S[k * 4 + 1] *= 1 - .7 * t; } }
}
