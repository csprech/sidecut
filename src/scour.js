// Where the wind has worked on the snow. `spec.scour`, 0 to 1: crests and slopes that face the storms (`spec.blow`: towards where they come from) carry firm, carved snow on which old tracks still show;
// hollows, the lee side and the ground between trees keep their powder. Both the look and the ride come out of the same number, the powder in `surf`.
import { clamp, lerp, smooth } from './util.js'; import { standAt } from './woods.js';
const PW = 1024, PH = 2048, C = 8, W = PW / C, H = PH / C;
// how much the wind takes at every 8 m: 0 in the lee and in the wood, 1 on a crest that faces it
export function hollowAt(T, spec) {
  const [bx, bz] = spec.blow || [1, 0], line = spec.trees?.line ?? 1e9, M = new Float32Array(W * H), at = (i, j) => T.midAt((i + .5) * C - PW / 2, (j + .5) * C - PH / 2), wood = T.own?.stand;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const h = at(i, j), a = at(i + 3, j), b = at(i - 3, j), c = at(i, j + 3), d = at(i, j - 3), bow = (4 * h - a - b - c - d) / 576, face = -((a - b) * bx + (c - d) * bz) / 48, x = (i + .5) * C - PW / 2, z = (j + .5) * C - PH / 2; // bow: how far the ground stands out, face: how steeply it looks into the wind
    M[j * W + i] = clamp(.30 + .75 * smooth(.0004, .004, bow) - .6 * smooth(.0005, .005, -bow) + .75 * smooth(.02, .30, face) - .95 * smooth(.05, .32, -face)) * lerp(.45, 1, smooth(line - 330, line - 60, h)) * (wood ? 1 - .8 * standAt(wood, x, z) : 1); }
  return M;
}
export function scour(T, spec) {
  const k = spec.scour, S = T.surf, M = hollowAt(T, spec);
  for (let j = 0; j < PH; j++) { const v = clamp((j + .5) / C - .5, 0, H - 1.001), b = Math.floor(v), f = v - b; for (let i = 0; i < PW; i++) { const u = clamp((i + .5) / C - .5, 0, W - 1.001), a = Math.floor(u), g = u - a, q = b * W + a, e = lerp(lerp(M[q], M[q + 1], g), lerp(M[q + W], M[q + W + 1], g), f); S[(j * PW + i) * 4 + 1] *= 1 - k * e; } }
}
