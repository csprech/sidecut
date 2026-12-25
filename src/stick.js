// Sticks, triggers and keys, worked out without a browser so that they can be tested: dead zones, response curves, worn sticks, and what happened between two pictures.
import { clamp, lerp } from './util.js';
// What a stick may be told. dead: inner ring. edge: where full travel is reached. curve: 0 straight, above 0 finer round the middle, below 0 quicker. gain: how much a push gives
export const FEET = { curve: .2, gain: 1 }, ARMS = { curve: 0, gain: 1 };
export const bend = (m, c = 0) => c >= 0 ? m * (1 - c) + c * m * m * m : m * (1 + c) - c * (1 - (1 - m) ** 3);
// less than full gain softens the middle, but the rim is still the rim: an edge to edge throw must stay one
export const answer = (m, s = {}) => { const g = s.gain ?? 1, v = bend(clamp(m), s.curve ?? 0); return clamp(g >= 1 ? v * g : v * lerp(g, 1, m ** 4)); };
// Scaled radial dead zone. The direction is never touched, only how far. cal: where the stick really rests {x, y} and how far it really goes {r}
export function radial(x, y, s = {}, cal, out = []) {
  const cx = cal?.x || 0, cy = cal?.y || 0, r = cal?.r || 1; x -= cx; y -= cy; const m = Math.hypot(x, y), d = s.dead ?? .12; if (m <= d) { out[0] = out[1] = 0; return out; }
  const ux = x / m, uy = y / m, b = cx * ux + cy * uy, rim = Math.max(d + .2, -b + Math.sqrt(Math.max(0, r * r - cx * cx - cy * cy + b * b))) * (s.edge ?? .96), v = answer((m - d) / Math.max(.05, rim - d), s); out[0] = ux * v; out[1] = uy * v; return out;
}
export const trigger = (v, cal) => { const a = Math.max(.04, (cal?.a || 0) + .03), b = Math.max(a + .3, (cal?.b || 1) * .96); return clamp((v - a) / (b - a)); };
// A stick that is let go should come back to the middle. A worn one stops somewhere else, and always in about the same place: that place is the new middle. Only a stick that sprang back from a real push and then lay dead still counts, three times and more
export class Drift {
  constructor() { this.L = []; this.far = 9; this.quiet = 0; this.x = this.y = 0; this.done = true; }
  add(x, y, dt) {
    const m = Math.hypot(x, y); this.far = m > .55 ? 0 : this.far + dt; if (Math.hypot(x - this.x, y - this.y) > .006) { this.x = x; this.y = y; this.quiet = 0; if (m > .3) this.done = false; return null; } this.quiet += dt;
    if (this.done || this.quiet < .5 || m > .2 || this.far > 1.2) return null; this.done = true; this.L.push([x, y]); if (this.L.length > 7) this.L.shift(); return this.middle();
  }
  middle() { const L = this.L; if (L.length < 3) return null; const mid = k => { const a = L.map(p => p[k]).sort((p, q) => p - q); return a[a.length >> 1]; }, x = mid(0), y = mid(1), wide = L.filter(p => Math.hypot(p[0] - x, p[1] - y) > .035).length; return wide > L.length * .3 ? null : { x, y }; }
}
// Calibration by hand: let go of both sticks, then roll them round the rim a few times
export class Calibrate {
  constructor() { this.rest = [[], []]; this.rim = [new Array(16).fill(0), new Array(16).fill(0)]; this.tr = [[1, 0], [1, 0]]; this.t = 0; this.step = 0; }
  add(axes, lt, rt, dt) {
    this.t += dt; [lt, rt].forEach((v, i) => { const q = this.tr[i]; q[0] = Math.min(q[0], v); q[1] = Math.max(q[1], v); });
    if (this.step === 0) { const calm = [0, 1].every(i => Math.hypot(axes[i * 2], axes[i * 2 + 1]) < .35); if (!calm) { this.t = 0; this.rest = [[], []]; return this; } [0, 1].forEach(i => this.rest[i].push([axes[i * 2], axes[i * 2 + 1]])); if (this.t > 1.2) { this.step = 1; this.mid = this.rest.map(L => { L = L.slice(L.length >> 1); return { x: L.reduce((a, p) => a + p[0], 0) / L.length, y: L.reduce((a, p) => a + p[1], 0) / L.length, n: Math.max(...L.map(p => Math.hypot(p[0], p[1]))) }; }); } return this; }
    [0, 1].forEach(i => { const x = axes[i * 2], y = axes[i * 2 + 1], m = Math.hypot(x, y), a = Math.floor((Math.atan2(y, x) / (2 * Math.PI) + 1) * 16) % 16; if (m > .5) this.rim[i][a] = Math.max(this.rim[i][a], m); }); if (this.done) this.step = 2; return this;
  }
  round(i) { return this.rim[i].filter(Boolean).length / 16; }
  get done() { return this.step > 0 && this.round(0) === 1 && this.round(1) === 1; }
  result() { return { s: [0, 1].map(i => { const r = [...this.rim[i]].filter(Boolean).sort((a, b) => a - b); return { x: +this.mid[i].x.toFixed(4), y: +this.mid[i].y.toFixed(4), r: +clamp(r.length ? r[Math.floor(r.length * .25)] : 1, .6, 1.2).toFixed(3) }; }), t: this.tr.map(q => ({ a: +Math.min(.4, q[0]).toFixed(3), b: +(q[1] > .6 ? q[1] : 1).toFixed(3) })) }; }
}
// Between two pictures the thumb goes on moving, and a fast throw can turn round in there. The sampler keeps what the pad said in the meantime, and slices() lays it out over the steps of the physics: the shoulders and the legs' jump get every sample at its own time, the feet always the newest one, so nothing is later than before
export class Sampler {
  constructor() { this.L = []; this.t = 0; }
  put(t, s) { const L = this.L, p = L[L.length - 1] || this.last; if (p && p.rx === s.rx && p.ry === s.ry && p.rt === s.rt && p.b === s.b) return; L.push({ t, rx: s.rx, ry: s.ry, rt: s.rt, b: s.b }); if (L.length > 64) L.shift(); }
  // the samples of the frame that ended at `now`, laid over n equal steps; the last step is always the newest sample
  slices(now, newest, n) {
    const t0 = this.t, L = this.L, out = []; this.t = now; const span = now - t0; let last = this.last || newest; this.last = newest; if (!(span > 0) || span > 150 || !L.length) { L.length = 0; return null; }
    const pick = []; let j = 0; for (let i = 0; i < n - 1; i++) { const a = t0 + span * i / n, b = t0 + span * (i + 1) / n; let best = null, w = -1; while (j < L.length && L[j].t <= b) { const s = L[j++]; if (s.t > a - 1e-6 || !best) { const q = turn(last, s, L[j] || newest); if (q >= w) { w = q; best = s; } } } if (best) last = best; pick.push(last); } pick.push(newest); L.length = 0;
    for (const s of pick) { const o = out[out.length - 1]; if (o && o.s.rx === s.rx && o.s.ry === s.ry && o.s.rt === s.rt && o.s.b === s.b) o.n++; else out.push({ s, n: 1 }); } return out.length > 1 ? out : null;
  }
}
// how much a sample stands out from its neighbours: the furthest point of a throw must not be dropped when two samples fall into one step
const turn = (a, s, b) => Math.hypot(2 * s.rx - a.rx - b.rx, 2 * s.ry - a.ry - b.ry) + Math.abs(2 * s.rt - a.rt - b.rt);
// A leg on a key: it builds up pressure and lets it go again, without a corner in it
export const leg = (o, x, v, to, w, dt) => { const e = o[x] - to, q = (o[v] + w * e) * dt, k = Math.exp(-w * dt); o[x] = to + (e + q) * k; o[v] = (o[v] - w * q) * k; if (Math.abs(o[x] - to) < .004 && Math.abs(o[v]) < .05) { o[x] = to; o[v] = 0; } return o[x]; };
