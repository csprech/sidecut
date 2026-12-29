// Crevasses: where a glacier is stretched it tears open across the way it flows. src/places/slots.js holds them place by place, written by tools/dem/crevasses.mjs, which knows the ground and keeps them off the lines people ride.
// They are cut into the one metre field, so board, body, shadows and picture all meet the same hole. Shapes and sizes after S. Colgan and others, Glacier crevasses: Observations, models and mass balance implications (2016).
// One slot: [x, z, yaw of its length in degrees (0 across the hill), length, width, depth, bend, then for each snow bridge: metres from the middle, width]. T.crevasses holds them ready for use, for anyone who wants to know where they are:
//   { x, z, c, s: unit vector along it, L: half the length, w: half the width, D: depth, bend, bridges: [{ s, w, x, z, whole }] }
import { clamp, lerp, smooth, noise as wave } from './util.js';
import { SLOTS } from './places/slots.js';
const PW = 1024, PH = 2048, noise = (x, y) => .5 + .5 * wave(x, y);

export function compile(a, i = 0) { const [x, z, yaw, len, wide, D, bend = 0, ...b] = a, q = yaw * Math.PI / 180, o = { x, z, c: Math.cos(q), s: Math.sin(q), L: len / 2, w: wide / 2, D, bend, id: i, bridges: [] }; for (let k = 0; k + 1 < b.length; k += 2) { const u = middle(o, b[k]); o.bridges.push({ s: b[k], w: b[k + 1], x: x + b[k] * o.c - u * o.s, z: z + b[k] * o.s + u * o.c, whole: true }); } return o; }
// how far the middle of the slot swings to the side, s metres along it
const middle = (o, s) => o.bend * ((s / o.L) ** 2 - .33) + (noise(s * .055 + o.id * 7.3, o.id * 3.1) - .5) * o.w * 2.2;
// at a spot: s along, u across from its middle, k: 1 in the middle to 0 on the rim and below 0 beyond, open: 0 on a bridge
export function inSlot(o, x, z, out = {}) {
  const dx = x - o.x, dz = z - o.z, s = dx * o.c + dz * o.s, e = 1 - (s / o.L) ** 2; out.k = -9; if (e <= 0) return out; const u = -dx * o.s + dz * o.c - middle(o, s), w = o.w * Math.sqrt(e) * (.72 + .56 * noise(s * .16 + o.id, 4.7)); out.s = s; out.u = u; out.w = w; out.k = 1 - Math.abs(u) / Math.max(w, .05);
  let open = 1; for (const b of o.bridges) if (b.whole) open = Math.min(open, smooth(b.w * .5, b.w * .5 + .9, Math.abs(s - b.s) + noise(u * .4, s * .3 + 9) * .8)); out.open = open; return out;
}
const Q = {};
// metres to take off at a spot. The wall is as steep as a grid of one metre can stand up, the rim a little rounded, a bridge sags
export function dig(o, x, z) { const q = inSlot(o, x, z, Q); if (q.k < -3) return 0; const D = o.D * Math.min(1, 1.5 * (1 - (q.s / o.L) ** 2)) * (.75 + .5 * noise(q.s * .11, o.id * 1.7)), rim = q.w > .3 ? .10 * smooth(-1.5 / q.w, 0, q.k) : 0, hole = D * smooth(-.05, Math.min(.72, 1.35 / Math.max(q.w, .6)), q.k); return rim + lerp(Math.min(.12 * q.w + .05, .5) * smooth(-.1, .7, q.k), hole, q.open); }
const box = (T, o) => { const r = Math.abs(o.bend) + o.w * 2.5 + 3, ex = Math.abs(o.c) * o.L + r, ez = Math.abs(o.s) * o.L + r; return [clamp(Math.floor(o.x - ex + T.ix), 1, PW - 2), clamp(Math.floor(o.z - ez + T.iz), 1, PH - 2), clamp(Math.ceil(o.x + ex + T.ix), 1, PW - 2), clamp(Math.ceil(o.z + ez + T.iz), 1, PH - 2)]; };
const deepOf = d => d > .7 ? 40 + 215 * clamp(d / 14) : 0; // what the picture reads: 0 outside, 40 at the rim, 255 fourteen metres down
// called while the terrain is built, after the shore. A list in spec.crevasses goes before the one in slots.js; an empty one means none
export function crevasses(T, spec) {
  T.crevasses = []; T.abyss = null; let list = spec.crevasses ?? (spec.base?.type === 'real' ? SLOTS[spec.base.loc] : null); if (!list?.length) return; if (spec.part) list = list.filter(([x, z]) => Math.abs(x - T.ox) < 505 && Math.abs(z - T.oz) < 1015); T.abyss = new Map(); T.crevasses = list.map(compile); const N = T.base, P = T.play, S = T.surf;
  for (const o of T.crevasses) { const [i0, j0, i1, j1] = box(T, o), L = []; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = dig(o, i + .5 - T.ix, j + .5 - T.iz); if (d >= .02) L.push(j * PW + i, d); } for (let i = 0; i < L.length; i += 2) { const k = L[i], d = L[i + 1]; N[k] = P[k] -= d; if (d > .7) { S[k * 4 + 1] *= .15; S[k * 4 + 2] = 235; T.abyss.set(k, Math.max(T.abyss.get(k) || 0, deepOf(d))); } } }
}
// A bridge gives way. Returns what it takes for the ground to be drawn anew
function fall(T, o, b) {
  const [i0, j0, i1, j1] = box(T, o), was = [], S = T.surf, r = b.w * .5 + 3; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i + .5 - T.ix, z = j + .5 - T.iz; if ((x - b.x) ** 2 + (z - b.z) ** 2 < (r + o.w * 1.6) ** 2) was.push(j * PW + i, x, z, dig(o, x, z)); }
  b.whole = false; for (let i = 0; i < was.length; i += 4) { const k = was[i], d = dig(o, was[i + 1], was[i + 2]), e = d - was[i + 3]; if (e < .02) continue; T.play[k] -= e; T.base[k] -= e; if (d > .7) { S[k * 4 + 1] *= .15; S[k * 4 + 2] = 235; T.abyss.set(k, deepOf(d)); S[k * 4 + 3] = deepOf(d); } } T.holed?.(o, b);
}
// the slot somebody is over or in, within r metres of its rim, or null
export function slotAt(T, x, z, r = 0) { for (const o of T.crevasses || []) { const R = o.L + r + 2, dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz > R * R) continue; const q = inSlot(o, x, z, Q); if (q.k > -9 && Math.abs(q.u) < q.w + r) return o; } return null; }
// height of the snow that would lie here if nothing had torn open: from rim to rim
export function rimAt(T, o, x, z) { const q = inSlot(o, x, z, Q); if (q.k < -8) return T.ground(x, z); const r = q.w + 1.6, a = q.u - r, b = q.u + r, t = clamp(-a / (b - a) || .5), h = d => T.ground(x + o.s * d, z - o.c * d); return lerp(h(a), h(b), 1 - t); }

// One step of a rider near crevasses. Below the rim there is no riding on. A narrow bridge carries somebody who crosses it quickly; it does not carry a landing, or a rider who stands about on it
const WEAK = 7; // metres: bridges wider than this lie on the lines and hold
export function plummet(S, dt) {
  const T = S.ter, p = S.p; if (S.brinkT > 0) { S.brinkT -= dt; return; } const o = slotAt(T, p.x, p.z); if (!o) { S.onSpan = 0; S.brinkT = S.speed > 0 ? .012 : 0; return; } // nothing near: look again three steps later
  const q = inSlot(o, p.x, p.z, Q), open = q.open, s = q.s, k = q.k; if (open > .5) { const y = rimAt(T, o, p.x, p.z); if (p.y < y - 2.1 && k > .05) S.bail(S.brokeT > S.t - 3 ? 'The snow bridge broke' : 'Fell into a crevasse', { crevasse: true }); return; }
  if (!S.slides || S.mode !== 'ground' || k < .1) return; const b = o.bridges.find(e => e.whole && Math.abs(e.s - s) < e.w * .5 + 1); if (!b || b.w > WEAK) return; S.onSpan = (S.onSpan || 0) + dt; if (S.onSpan > 1.1 || S.landT < .05 && S.landImpact > .3) { fall(T, o, b); S.brokeT = S.t; S.emit('crack', { v: 1.4 }); }
}
// Somebody on foot stops at the rim
export function brink(W, T) { if (!T.crevasses?.length) return; const p = W.p, o = slotAt(T, p.x, p.z), q = o && inSlot(o, p.x, p.z, Q); if (q && q.open > .4 && q.k > .02 && W.firm && Math.hypot(p.x - W.firm[0], p.z - W.firm[1]) < 3) { p.x = W.firm[0]; p.z = W.firm[1]; W.v.multiplyScalar(0); } else if (!q || q.open <= .4 || q.k < -.1) { (W.firm ||= [0, 0])[0] = p.x; W.firm[1] = p.z; } }
// A snowmobile that goes in stays there
export function pit(S, T) { if (!T.crevasses?.length) return; const o = slotAt(T, S.p.x, S.p.z); if (o && inSlot(o, S.p.x, S.p.z, Q).open > .5 && S.p.y < rimAt(T, o, S.p.x, S.p.z) - 1.1) S.crash = 'Fell into a crevasse'; }
