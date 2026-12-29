// Riding a line on a big face: what was ridden, how steep, over what, and what a freeride judge makes of it. No interface code here.
// The judging follows the method in the public 2027 judging rulebook of the Freeride World Tour: one score from 0 to 100 for the whole impression. A judge starts at 50 and moves up or
// down with everything that happens, looking at five things: line, control, fluidity, air and style, technique. The points for jumps, tricks, landings and stops are of that size too.
// Everything is computed from what the rider really did. Only metres further down the hill than ever before count, so nothing is gained by riding to and fro.
import { clamp, lerp, smooth, DEG } from './util.js'; import { judge as trickOf } from './tricks.js';

const STEP = 3, FAR = 90, CLIFF = 1.35;
// how steep the hill is here, in degrees, over a board turn's worth of ground and not over every bump
export function steep(T, x, z, r = 6) { return Math.atan(Math.hypot(T.ground(x + r, z) - T.ground(x - r, z), T.ground(x, z + r) - T.ground(x, z - r)) / (2 * r)) / DEG; }
// What somebody who slips here goes over in the next ninety metres, 0 to 1: cliffs by their height, bare rock, and how far away it is
export function exposure(T, x, z) {
  let e = 0, vx = 0, vz = 0, h = T.ground(x, z), drop = 0, flat = 0; for (let d = 2; d <= FAR; d += 2) {
    const gx = T.ground(x + 2, z) - T.ground(x - 2, z), gz = T.ground(x, z + 2) - T.ground(x, z - 2), l = Math.hypot(gx, gz) || 1, k = d < 3 ? 1 : .35; vx += (-gx / l - vx) * k; vz += (-gz / l - vz) * k; const m = Math.hypot(vx, vz) || 1; x += vx / m * 2; z += vz / m * 2; const n = T.ground(x, z), s = (h - n) / 2; h = n;
    if (s > CLIFF * .9) drop += s * 2; else if (drop) { if (drop > 2.4) e += Math.min(drop, 16) / 13 * (1.1 - d / FAR); drop = 0; } if (T.rockAt(x, z) > .4) e += .022 * (1.1 - d / FAR); flat = s < .4 ? flat + 2 : 0; if (flat > 14) break;
  } return clamp(e + (drop > 2.4 ? .3 : 0));
}
// The rock step under a flight from a to b, in metres: the highest unbroken stretch steeper than 53 degrees. Same measure as tools/dem/lines.mjs
export function cliffUnder(T, a, b) {
  const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(l)); let best = 0, h = 0, was = T.ground(a.x, a.z); for (let i = 1; i <= n + 2; i++) { const k = i / n, y = T.ground(lerp(a.x, b.x, k), lerp(a.z, b.z, k)), s = (was - y) / Math.max(.5, l / n); was = y; if (s > (h ? 1.2 : CLIFF)) { h += s * l / n; best = Math.max(best, h); } else h = 0; } return best > 2 ? best : 0;
}
// taken off from something shovelled or shaped by hand? The judges came to see the mountain, such airs count for nothing
export const built = (T, x, z) => { for (const o of T.near(x, z) || []) if (o.f?.dug && Math.hypot(o.x - x, o.z - z) < (o.R || 4) + 1.5) return true; const k = (clamp(Math.floor(z + T.iz), 0, 2047)) * 1024 + clamp(Math.floor(x + T.ix), 0, 1023); return T.play[k] - T.base[k] > .35; };

// ---- the line: written down while you ride, one point every three metres
// a point is [x, y, z, speed, steepness, exposure, new metres down, flags]; flags: 1 in the air, 2 sliding sideways, 4 switch, 8 on rock, 16 tumbling after a fall
export class Line {
  constructor(T, R) { Object.assign(this, { T, P: [], airs: [], slips: [], stops: [], turns: [], falls: [], lies: null, rest: 0, slows: 0, t: 0, path: 0, slid: 0, rock: 0, trav: 0, low: R.p.y, top: R.p.y, vmax: 0, over: null, at: [R.p.x, R.p.y, R.p.z], gone: 0, still: 0, crawl: 0, side: 0, sk: 0, turn: null, came: -9, hv: 0 }); this.put(R, 0); }
  put(R, k) { const { x, y, z } = R.p, T = this.T, air = k & 1; this.at = [x, y, z]; this.gone = 0; const a = air ? 0 : Math.min(65, steep(T, x, z)), e = air ? 0 : a > 27 ? exposure(T, x, z) * smooth(27, 38, a) : 0, d = air ? 0 : Math.max(0, this.low - y); if (!air) this.low = Math.min(this.low, y); this.P.push([x, y, z, R.speed, a, e, d, k]); return this.P.at(-1); }
  get last() { return this.P.length - 1; }
  // once a frame, with the events of the frame
  update(R, dt, ev = []) {
    if (this.over) return; const T = this.T, p = R.p, v = R.speed, air = R.mode === 'air', on = R.mode === 'ground'; this.t += dt; if (this.lies) return;
    { const d = Math.hypot(p.x - this.at[0], p.y - this.at[1], p.z - this.at[2]); if (d > 40) { this.over = { why: 'moved' }; return; } this.gone = d; }
    for (const e of ev) { if (e.type === 'land') this.landed(R, e); else if (e.type === 'shark') this.nick = { t: this.t, w: .1 + .35 * e.sev }; /* a stone under thin snow jolts the board, the rider stays on top of it */ else if (e.type === 'bail') { this.fell(R, e.why); return; } }
    if (R.mode === 'bail') { this.fell(R, R.why); return; }
    const across = on && v > 1.2 && Math.abs(R.slip) > .77 * v, k = (air ? 1 : 0) | (across && this.side > .8 ? 2 : 0) | (R.sw < 0 ? 4 : 0) | (on && R.sf?.rock > .5 ? 8 : 0);
    if (this.gone >= (air ? 2.2 : STEP)) { this.path += this.gone; const was = this.P.at(-1); this.put(R, k); if (on && !(was[7] & 1)) { const q = this.P.at(-1), l = Math.hypot(q[0] - was[0], q[2] - was[2]); if (q[4] > 24 && l > 1 && (was[1] - q[1]) / l < .13) this.trav += l; } }
    // top speed counts when it is held for half a second
    this.hv = v > this.hv ? Math.min(v, this.hv + dt * 30) : Math.max(v, this.hv - dt * 60); this.vmax = Math.max(this.vmax, this.hv); if (this.path < 10) return;
    // standing still, creeping, sliding down sideways, scraping over rock
    if (this.rest > 0) { this.rest -= dt; this.still = this.crawl = 0; } if (on && v < 1) { this.still += dt; if (this.still > .5) { if (!this.stop) this.stops.push(this.stop = { x: p.x, y: p.y, z: p.z, i: this.last, t: 0, e: this.P.at(-1)[5] }); this.stop.t = this.still; } } else { this.still = 0; this.stop = null; }
    if (on && v >= 1 && v < 3.4 && steep(T, p.x, p.z) > 24) { this.crawl += dt; if (this.crawl > .7 && !this.crept) { this.crept = true; this.slows++; } } else if (v > 5) { this.crawl = 0; this.crept = false; }
    if (across) { this.side += dt; if (this.side > .8) this.slid += dt; } else this.side = 0; if (on && v > 2 && R.sf?.rock > .5) this.rock += v * dt;
    // something went wrong and was saved: the board caught, the legs folded, an edge let go
    const s = R.sketch; if (s > this.sk + .12 && s > .22 && on && this.t - this.came > .3) this.slip(R, this.nick && this.t - this.nick.t < .25 ? Math.min(s, this.nick.w) : s); this.sk = s;
    // turns: from one edge to the other
    if (on) { const g = R.edge > .13 ? 1 : R.edge < -.13 ? -1 : 0, hd = Math.atan2(R.v.x, -R.v.z); let q = this.turn; if (g && g !== q?.g) { if (q) this.close(q, hd); q = this.turn = { g, h: hd, t: 0, G: 0, sk: 0, v: 0, a: this.P.at(-1)[4], i: this.last }; } if (q) { q.t += dt; q.G = Math.max(q.G, Math.abs(R.latG)); q.sk += Math.min(1, Math.abs(R.slip) / Math.max(1, v)) * dt; q.v += v * dt; } } else if (air && R.airT > .4) this.turn = null;
  }
  // a fall does not end the run: whoever gets up and rides on is judged on the rest, too. But it is dear, and the metres tumbled count for nothing
  fell(R, why) { const { x, y, z } = R.p, q = this.airs.at(-1); if (q && this.t - q.at < .7) q.lost = true; /* the jump that ended in it is worth nothing */ const e = this.P.at(-1)[5]; this.put(R, 0); this.falls.push(this.lies = { x, y, z, i: this.last, t: this.t, why, far: 0, e }); this.turn = this.stop = null; }
  rise(R) { const f = this.lies, { x, y, z } = R.p; if (!f) return; this.lies = null; f.far = Math.hypot(x - f.x, z - f.z); this.low = Math.min(this.low, y); const n = Math.floor(f.far / 5); for (let i = 1; i < n; i++) { const a = lerp(f.x, x, i / n), b = lerp(f.z, z, i / n); this.P.push([a, this.T.ground(a, b), b, 5, 0, 0, 0, 16]); } this.put(R, 0); this.came = this.t; this.sk = R.sketch; this.rest = 4; this.still = this.crawl = this.side = 0; }
  close(q, hd) { let d = hd - q.h; d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) / DEG; if (d > 24 && q.t > .3) this.turns.push({ G: q.G, sk: q.sk / q.t, v: q.v / q.t, a: q.a, d, i: q.i }); }
  slip(R, w) { const l = this.slips.at(-1), { x, y, z } = R.p; if (l && this.t - l.t < 1) l.w = Math.max(l.w, w); else this.slips.push({ x, y, z, i: this.last, t: this.t, w, e: this.P.at(-1)[5], v: R.speed }); }
  landed(R, e) {
    const A = R.tkP, B = R.p; this.came = this.t; if (e.air < .42 || e.height < .5 || e.fromRail) { this.put(R, 0); if (e.sketchy && e.air > .2 && R.speed > 4) this.slip(R, .16 + .34 * (1 - e.clean) * clamp(e.height)); /* a hop that came down badly is a small mistake */ return; } const a = steep(this.T, A.x, A.z), x = a > 24 ? exposure(this.T, A.x, A.z) : 0; this.put(R, 0);
    // metres passed in the air count for the line with the steepness and the exposure of the place you jumped from
    const q = this.P.at(-1); q[4] = clamp(Math.max(q[4], a), 0, 52); q[5] = Math.max(q[5], x);
    this.airs.push({ x: A.x, y: A.y, z: A.z, x1: B.x, y1: B.y, z1: B.z, i: this.last, t: e.air, h: e.height, drop: A.y - B.y, cliff: Math.min(cliffUnder(this.T, A, B), e.height), v: e.tkV || 0, a, e: x, clean: e.clean ?? 0, spin: e.spin, r: e, made: built(this.T, A.x, A.z), at: this.t, goofy: R.setup?.goofy });
  }
  get down() { return this.top - this.low; }
}

// ---- the judge
// what this face has to offer: judges agree on that before the first rider goes. T, start height and finish height in metres
export function scaleFace(T, top, bottom, box) { // box: x0, x1, z0 (top), z1
  const A = []; if (box) for (let z = box[2]; z > box[3]; z -= 16) for (let x = box[0]; x <= box[1]; x += 16) { const y = T.ground(x, z); if (y < top && y > bottom && T.rockAt(x, z) < .4) { const a = steep(T, x, z); if (a < 56) A.push(a); } } A.sort((a, b) => a - b); const at = k => A.length ? A[Math.min(A.length - 1, A.length * k | 0)] : 38;
  return { top, bottom, H: Math.max(30, top - bottom), mid: at(.5), hard: at(.92), shift: clamp(Math.max((47 - at(.92)) * .6, 33 - at(.5) + .4 * Math.max(0, 24 - at(.5))), -4, 23) }; // judges mark a line against what else this face has: where everything is steep, steep is nothing special, and a canyon of thirty degrees is ridden as one
}
const hard = a => a < 28 ? 0 : a < 38 ? (a - 28) * .04 : a < 48 ? .4 + (a - 38) * .042 : Math.min(1, .82 + (a - 48) * .036); // degrees to difficulty: 28 is a piste, 38 a black run, 48 is where most people turn round
const pace = (a, e) => lerp(8, lerp(12.5, 10.5, smooth(30, 50, a)), smooth(8, 28, a)) * (1 - .22 * e); // m/s: the speed at which a good rider takes ground like this, turns included. 600 m of a 45 degree face in about 80 seconds
const size = h => 25 * (1 - Math.exp(-h / 7.5)) * smooth(.3, 2.2, h); // points for a clean straight air this high over the snow: 3 m is 8, 5 m is 12, 10 m is 18, nothing is worth more than 25
export const WEIGHT = [1, .6, .35, .2, .1]; // the best air counts in full, each further one for less: a few big ones beat a long row of small ones

export function airMark(q) { // one jump: how big, over what, with what trick, and how it came down
  const r = q.r || {}, j = trickOf({ flip: 0, roll: 0, inv: 0, minUp: 1, tkSw: 1, spin: 0, grabs: null, air: q.t, clean: q.clean, ...r }, q.goofy), base = size(q.h) * (.74 + .26 * clamp(.6 * q.e + .6 * hard(q.a)));
  const n = Math.max(Math.abs(j.rot || 0) / 360, 0) + (j.rot >= 360 && r.inv ? .5 * r.inv : r.inv || 0), st = clamp((j.style || 0) / 16), good = .55 * clamp((q.clean - .3) / .6) + .45 * st; let up = n < .4 ? 0 : n < .9 ? lerp(.25, .8, good) : n < 1.4 ? lerp(.45, 1, good) : n < 1.9 ? lerp(.6, 1.5, good) : lerp(.8, 2, good); up = Math.min(base * up, n < 1.4 ? 15 : 30);
  const grab = q.h > .8 ? 3 * st + (n < .4 ? .35 * base * st * st : 0) : 0, foul = q.clean > .88 ? 0 : 14 * Math.pow(1 - q.clean, 1.3) * lerp(.45, 1, smooth(.5, 3.5, q.h)), old = q.made ? 0 : 1; return { base: base * old, trick: up * old, grab: grab * old, foul, plus: (base + up + grab) * old, name: j.name, rot: j.rot, inv: r.inv || 0 };
}
const lapse = q => (.6 + 9.4 * Math.pow(clamp(q.w), 1.5)) * (1 + .35 * (q.e || 0));
export function judgeLine(L, F) {
  const P = L.P, act = [], add = (p, i, w) => { if (Math.abs(p) >= .5) act.push({ p, i, w }); return p; }; let sum = 0, down = 0, sp = 0, sw = 0, sv = 0, slow = 0, ex = 0; const ease = clamp(F.shift - 4, 0, 14);
  const Q = P.map(q => { const a = q[4] + F.shift, d = q[6], l = clamp(hard(a) * (.8 + .34 * q[5]) + .1 * q[5]) * (q[7] & 2 ? .35 : 1) * (q[7] & 8 ? .7 : 1); down += d; sum += l * d; ex += q[5] * d; const r = clamp(q[3] / pace(q[4], q[5]), 0, 2.6); if (q[4] > 26 - ease) { sp += r * d; slow += d; } if (q[7] & 4) { sw += d; sv += r * d; } return [l, d, r]; });
  // the hardest sixty metres in one piece, and the fastest
  let crux = 0, ci = 0, rush = 0, w = 0, s = 0, rs = 0, j = 0; for (let i = 0; i < Q.length; i++) { w += Q[i][1]; s += Q[i][0] * Q[i][1]; rs += Q[i][2] * Q[i][1]; while (j < i && w - Q[j][1] >= 60) { w -= Q[j][1]; s -= Q[j][0] * Q[j][1]; rs -= Q[j][2] * Q[j][1]; j++; } if (w > 40) { if (s / Math.max(60, w) > crux) { crux = s / Math.max(60, w); ci = i + j >> 1; } if (P[i][4] > 30 - ease) rush = Math.max(rush, rs / Math.max(60, w)); } }
  const mean = sum / Math.max(F.H, down), own = L.off ? clamp((L.off - 18) / 40) * 3.5 * smooth(.25, .6, crux) : 0, line = add(-14 + 38 * (.5 * mean / .75 + .5 * crux) + own, ci, 'line'); // 'own' is how far this line lies from the ones everybody knows
  // air and style
  const airs = L.airs.filter(q => q.h > .7 && !q.lost).map(q => ({ ...q, m: airMark(q) })).sort((a, b) => b.m.plus - a.m.plus); let air = -8, link = 0; airs.forEach((q, k) => { q.pts = q.m.plus * (WEIGHT[k] || 0) - q.m.foul; air += add(q.pts, q.i, 'air'); }); { const t = airs.filter(q => q.h > 2 && q.clean > .5).sort((a, b) => a.at - b.at); for (let i = 1; i < t.length; i++) if (t[i].at - t[i].t - t[i - 1].at < 3.5) link++; air += Math.min(6, link * 3); }
  // fluidity: speed for the ground it was ridden on, and nothing that breaks the run up
  const rate = slow ? sp / slow : .5; let flow = clamp((rate - 1) * 11, -9, 7) + clamp((rush - 1.6) * 7, 0, 6) * smooth(.3, .7, crux), stopT = 0; for (const q of L.stops) { stopT += q.t; flow += add(-Math.min(10, 1 + q.t), q.i, 'stop'); } flow -= Math.min(6, L.slows * 1.6); { const t = L.trav - .10 * F.H - 25; if (t > 0) flow += add(-Math.min(10, t / 14), 0, 'trav'); }
  // control: every save costs, and more where a fall would have had consequences
  /* the worst count in full, the small ones after them less and less: it is one impression, not a bill */
  let ctrl = 0; L.slips.map(q => [lapse(q), q.i]).sort((a, b) => b[0] - a[0]).forEach(([p, i], k) => { ctrl += add(-p * Math.max(.2, 1 - .18 * k), i, 'slip'); }); if (L.rock > 4) ctrl += add(-Math.min(7, (L.rock - 2) * .15), P.findIndex(q => q[7] & 8), 'rock'); const bad = airs.filter(q => q.clean < .5).length; ctrl += 6 * clamp(.35 * mean + .75 * crux) * (L.slips.length + bad + (L.falls?.length || 0) ? .35 : 1) * clamp(down / F.H * 1.3);
  // technique: strong turns on steep ground, riding switch, no sliding down sideways
  const good = L.turns.filter(q => q.a > 30 - ease && q.G > .5 && q.sk < .5 && q.v > 6), all = L.turns.length; let tech = Math.min(6, good.reduce((a, q) => a + .35 + .55 * clamp((q.a + ease - 32) / 14) * clamp(q.G), 0)); if (all > 3) tech -= 5 * clamp((L.turns.reduce((a, q) => a + q.sk, 0) / all - .5) / .3); { const n = L.turns.filter(q => q.a > 24 - ease).length / Math.max(1, slow / 70); if (slow > 60) tech -= 4 * clamp(1 - n * 1.6); } /* one turn in seventy metres of height is not much */ if (L.slid > 2) tech += add(-Math.min(14, L.slid - 1.5), P.findIndex(q => q[7] & 2), 'slide'); if (sw > 40 && sv / sw > .75) tech += add(lerp(2, 5, clamp(sw / F.H * 1.6)), P.findIndex(q => q[7] & 4), 'switch'); if (L.sluff) tech += add(-clamp(L.sluff, 0, 15), 0, 'sluff');
  // a crash is twenty points and more, taken from the finished score: a great run with one can still beat a tame one without
  let cost = 0; for (const f of L.falls || []) cost += f.cost = -add(-(20 + 6 * smooth(8, 70, f.far) + 4 * (f.e || 0)), f.i, 'fall');
  const pts = { line, ctrl, flow, air, tech }, x = line + ctrl + flow + air + tech, score = Math.max(0, (x < 0 ? Math.max(0, 50 + x) : 50 + 50 * (1 - Math.exp(-x / 45))) - cost), part = down / F.H;
  // the steepest forty metres in one piece on the snow; rock faces are cliffs and do not count
  let st = null, sx = 0; { const W = []; let s = 0; for (let i = 1; i < P.length; i++) { if (P[i][7] & 17 || P[i][4] >= 60) continue; W.push(i); s += P[i][4]; if (W.length > 13) s -= P[W.shift()][4]; if (W.length > 10 && s / W.length > sx) { sx = s / W.length; st = W[W.length >> 1]; } } } let vi = 0; P.forEach((q, i) => { if (q[3] > P[vi][3]) vi = i; });
  const J = { score, x, pts, gauge: { line: clamp((line + 14) / 34), ctrl: clamp((ctrl - cost * .6 + 16) / 22), flow: clamp((flow + 12) / 22), air: clamp((air + 8) / 42), tech: clamp((tech + 12) / 20) }, act, airs, crux, mean, rate, rush, down, part, stopT, link, steepest: sx, si: st, vi, vmax: L.vmax, falls: L.falls || [], cost, exposed: ex / Math.max(1, down), rel: crux / Math.max(.2, hard(F.hard + F.shift)) };
  J.valid = part >= .5; J.words = words(J, L); return J;
}
// ---- in the words of a judge: the line, the best thing in the air, and what cost most. Three short sentences, all of them true
const N = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], num = n => N[n] || String(n), Up = s => s[0].toUpperCase() + s.slice(1), M = v => `${Math.round(v)} m`;
export function words(J, L) {
  const deg = Math.round(J.steepest) + '°', g = J.pts, out = [], best = J.airs[0], over = J.exposed > .22 || J.crux > .8 && J.exposed > .14, rel = J.rel ?? J.crux;
  out.push(rel > 1.02 && J.steepest > 39 ? `Right through the hardest of it, ${deg}${over ? ' with rock below you' : ''}.` : rel > .76 && J.steepest > 39 ? `A serious line, ${deg} at its steepest${over ? ', over rock' : ''}.` : rel > .46 ? `A sound line with some ${deg} in it.` : J.steepest > 42 ? `The mild side of a steep face, ${deg} at most.` : `The easy way down, never over ${deg}.`);
  if (best && best.m.plus > 2.5) { const c = best.clean, n = best.m.rot >= 180 || best.m.inv || best.m.grab > .8 ? best.m.name : ''; out.push(`${n ? `${n}, ${M(best.h)} up` : best.cliff > 2.5 ? `The ${M(best.cliff)} cliff` : `${Up(M(best.h))} of air`}${c > .88 ? ', stomped' : c > .62 ? ', landed clean' : c > .42 ? ', but only just ridden away' : ', and the landing cost you'}${J.link ? ', and straight into the next one' : ''}.`); } else out.push(J.airs.length > 2 ? 'Only small airs. One big one is worth more than all of them.' : 'You left the snow nowhere that counts.');
  // the dearest mistake, or if there was none, what would have made it better
  const neg = []; if (J.cost) neg.push([J.cost, J.falls.length > 1 ? `${Up(num(J.falls.length))} falls took ${Math.round(J.cost)} points.` : `The fall took ${Math.round(J.cost)} points.`]); if (J.stopT > .5) neg.push([Math.min(10, 1 + J.stopT), `You stood still for ${Math.max(1, Math.round(J.stopT))} s.`]); if (L.slips.length) { const bad = L.slips.filter(q => q.w > .45).length; neg.push([L.slips.map(lapse).sort((a, b) => b - a).reduce((a, p, k) => a + p * Math.max(.2, 1 - .18 * k), 0), bad > 1 ? `${Up(num(bad))} times close to going down.` : bad ? 'Once you nearly went down.' : L.slips.length > 1 ? 'Small wobbles all the way.' : 'One small wobble.']); } if (L.rock > 4) neg.push([Math.min(7, (L.rock - 2) * .15), 'You rode over bare rock.']); if (L.slid > 4) neg.push([Math.min(14, L.slid - 1.5), 'Too much side slipping where turns would go.']); { const t = L.trav - .1 * J.down - 25; if (t > 20) neg.push([Math.min(10, t / 14), `${Math.round(L.trav / 10) * 10} m went on traversing.`]); } if (J.rate < .7) neg.push([(.95 - J.rate) * 16, 'Slow for ground like this.']); if (L.sluff) neg.push([L.sluff, 'Your own sluff caught up with you.']); neg.sort((a, b) => b[0] - a[0]);
  if (neg.length && neg[0][0] > 1.5) out.push(neg[0][1]); else if (g.line < 2) out.push('Look for something steeper.'); else if (g.air > 4 && g.flow > 3) out.push('Fast, and nothing broke it up.'); else if (J.rate > 1.12) out.push('Fast for ground like this.'); else if (g.tech > 3) out.push('Strong turns all the way.'); else if (g.air < 0) out.push('It needs something in the air.'); else out.push('Clean from top to bottom.');
  return out;
}
