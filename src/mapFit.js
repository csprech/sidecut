// The sums behind the mountain map: how far away the eye has to be to see the whole field, how long the bar of the scale is, how many metres lie between two lines. No drawing here, so tests can use it without a browser.
const DEG = Math.PI / 180;
// ground(x, z): height. S: { w, h: the window, x0, x1, y0, y1: the part of it that is free }, all in pixels. The lens is fov degrees high and looks down at pitch degrees, uphill is up. Gives { d, x, z }: how far away, and what lies in the middle of the window
export function fitDistance(ground, S, fov, pitch, field = [512, 1024]) {
  const P = []; for (const x of [-field[0], 0, field[0]]) for (let i = -4; i <= 4; i++) { const z = field[1] * i / 4; P.push([x, ground(x, z), z]); }
  const f = S.h / 2 / Math.tan(fov / 2 * DEG), sp = Math.sin(pitch * DEG), cp = Math.cos(pitch * DEG), see = (d, x, z) => { const y = ground(x, z); let a = 1e9, b = -1e9, u = 1e9, v = -1e9; for (const p of P) { const X = x - p[0], Y = p[1] - y, Z = p[2] - z, up = Y * cp + Z * sp, far = d + Z * cp - Y * sp, k = far > 1 ? f / far : 1e6; a = Math.min(a, X * k); b = Math.max(b, X * k); u = Math.min(u, -up * k); v = Math.max(v, -up * k); } return [a + S.w / 2, b + S.w / 2, u + S.h / 2, v + S.h / 2]; };
  let lo = 600, hi = 14000, best = null; for (let n = 0; n < 16; n++) {
    const d = Math.sqrt(lo * hi); let x = 0, z = 0, q; for (let i = 0; i < 6; i++) { q = see(d, x, z); x += ((S.x0 + S.x1) / 2 - (q[0] + q[1]) / 2) * d / f; z += ((S.y0 + S.y1) / 2 - (q[2] + q[3]) / 2) * d / f / sp * .8; z = Math.max(-field[1], Math.min(field[1], z)); x = Math.max(-field[0], Math.min(field[0], x)); }
    q = see(d, x, z); if (q[0] >= S.x0 - 1 && q[1] <= S.x1 + 1 && q[2] >= S.y0 - 1 && q[3] <= S.y1 + 1) { hi = d; best = { d, x, z }; } else lo = d;
  }
  return best || { d: hi, x: 0, z: 0 };
}
const ROUND = [1000, 500, 200, 100, 50, 20, 10, 5]; export const bar = (mpp, most) => { const m = ROUND.find(r => r / mpp <= most) || 2; return { m, px: m / mpp }; }; // the longest round length that is not longer than that many pixels
export const interval = (mpp, steep, gap = 7.5) => [1, 2, 5, 10, 20, 50, 100].find(i => i / (steep * mpp) >= gap) || 200; // metres between two lines so that they lie at least that many pixels apart on a slope that rises steep metres per metre

// Ignore rounding noise when adjacent samples both lie on a level terrace.
// Zero metres is a valid contour, so use null for no crossing.
export function contourLevel(a, b, interval) {
  if (Math.abs(a - b) <= 1e-5) return null;
  const level = Math.floor(Math.max(a, b) / interval) * interval;
  return level >= Math.min(a, b) ? level : null;
}
