// Wind lips, and the hits riders pack at the edge of a run. They are part of the ground: the snow on them is the snow around them, only firmer.
// layout: T => { lips(T, [[x, z, heading, h, len, w], ...]); return []; }. The edge lies at x, z. heading: where it throws you, in degrees, 0 is straight down the field, + to the right. h: how far the edge stands out of the slope, len: how long the rise to it is (the last bit is 2h/len steeper than the slope), w: how wide.
import { clamp, lerp, noise, smooth } from '../util.js';
export function lips(T, list) {
  const { play: H, surf: S } = T, W = 1024, D = 2048;
  for (const [x, z, deg, h, len, w] of list) { const a = deg * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), fall = 1.4 + h * .7, R = Math.hypot(len, w / 2) + 3, n0 = x * .37 + z * .11;
    for (let j = Math.max(1, Math.floor(z - R + D / 2)); j < Math.min(D - 1, z + R + D / 2); j++) for (let i = Math.max(1, Math.floor(x - R + W / 2)); i < Math.min(W - 1, x + R + W / 2); i++) {
      const dx = i + .5 - W / 2 - x, dz = j + .5 - D / 2 - z, u = dx * c + dz * s, q = 2 * u / w, side = 1 - smooth(.5, 1.05, Math.abs(q) + (noise(n0 + dx * .19, dz * .19) - .5) * .35); if (side <= 0) continue;
      const v = dx * s - dz * c + q * q * 1.3 + (noise(n0 + u * .21, 3.7) - .5) * 1.5, p = v <= -len || v >= fall ? 0 : v <= 0 ? ((v + len) / len) ** 2 : 1 - smooth(0, fall, v), k = j * W + i; if (p <= 0) continue; H[k] += h * p * side; S[k * 4 + 1] = clamp(S[k * 4 + 1] * lerp(1, .55, p * side), 0, 255); } }
}
