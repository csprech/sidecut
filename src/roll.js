// Riding over the shapes of a mountain. Whoever has learnt it looks at the ground ahead and lets it move the board, not the body: before the snow falls away the knees come up, and then the legs push the board down after it,
// so that body and board part only where the legs are too short. Skiers call it avalement (Joubert); what the legs have to give is known from drop jumps: some 45 cm between tall and folded, unloaded they stretch at about 3 m/s.
import { clamp, lerp, smooth } from './util.js';
const G = 9.81, N = 13, DT = .07, H = new Float64Array(N);
export const REACH = 3; // how fast the legs can push an unloaded board down after the snow, m/s

// Where people hit the same rail or jump all day, the way to it is a track, however much it has snowed
const shaped = o => !o.d.soft && !o.d.rock, packed = (T, p, v, sp) => { if (!T.near) return false; for (let k = -12; k <= 36; k += 12) if (T.near(p.x + v.x / (sp || 1) * k, p.z + v.z / (sp || 1) * k)?.some(shaped)) return true; return false; };

// Looks along the way the rider goes. S.need: how far the snow is about to fall away from under a board that is let go here, m. S.fold: how long the legs should be for what comes, m (0: nothing to do).
// Nothing of it on ground that was shaped for jumping: there the legs do what the player does. tall, low: the longest and the shortest the legs get
export function ahead(S, I, tall, low) {
  S.need = 0; S.fold = 0; const T = S.ter, { p, v, n } = S, sp = S.speed; S.snowD = !T.depthAt || packed(T, p, v, sp) ? 0 : T.depthAt(p.x, p.z); if (sp < 3 || I.rt > .12 || S.popT > 0 || Math.abs(S.press) > .3) return;
  for (let i = 0; i < N; i++) { H[i] = T.height(p.x + v.x * DT * i, p.z + v.z * DT * i); const d = T.hit?.d; if (d && !d.soft && !d.rock) return; }
  let fold = tall; for (let j = 0; j < 7; j++) { // let go at point j, a rider flies on the way the snow has sent him. How far under him is the snow before it comes back up?
    const y = H[j], w = j ? (H[j] - H[j - 1]) / DT : (v.y + (H[1] - H[0]) / DT) / 2; let gap = 0, back = false; for (let k = j + 1; k < N; k++) { const t = (k - j) * DT, g = (y + w * t - G * t * t / 2 - H[k]) * n.y; if (g > gap) gap = g; else if (gap > .03 && g < gap * .4) { back = true; break; } }
    if (!j) S.need = gap; if (!back && gap > 1.5) { if (j < 4) return; continue; } /* a drop: off it he goes, standing */ if (gap > .02) { const big = back ? smooth(1.3, 2.6, gap) : smooth(.7, 1.6, gap), l = tall - .03 - lerp(Math.min(gap * 1.1, .42), .14, big); fold = Math.min(fold, Math.max(low + .03, l) + 1.1 * j * DT); } }
  if (fold < tall - .04) S.fold = fold;
}
