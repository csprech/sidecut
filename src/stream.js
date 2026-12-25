// One rider who comes in over the net: pictures that arrive unevenly, late or not at all become a movement that is even and never jumps.
// He is shown a little in the past, just far enough that the next picture has nearly always arrived. Between two pictures runs a smooth curve; where one is missing he goes on as a body would; and when they come again he glides back.
import { PN, RS, LOOK, ROW, TICK, KIND } from './wire.js';
const S = PN, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, G = 9.81, KEEP = 40, STEP = new Set([S, S + 19, S + 20, S + 21, S + 22, S + 23, S + 31, S + 33, S + 34, S + 44]); // these do not glide from one value to the next
export const AIR = 1, RAIL = 2, BAIL = 3, FOOT = 4, SLED = 5;

// The room has one clock, the server's. What it shows here: the quickest answers know best, so a slow one is not listened to
export class Clock {
  constructor() { this.L = []; this.off = 0; this.rtt = 0; this.ok = false; this.jit = 0; }
  // sent, got: seconds on this machine; there: seconds on the server when it answered
  answer(sent, got, there) { const rtt = got - sent; if (!(rtt >= 0) || rtt > 8 || !Number.isFinite(there)) return; this.L.push({ rtt, off: there - (sent + got) / 2 }); if (this.L.length > 12) this.L.shift(); const s = this.L.slice().sort((a, b) => a.rtt - b.rtt), q = s.slice(0, Math.max(1, s.length >> 2)), to = q.reduce((a, x) => a + x.off, 0) / q.length; this.goal = to; if (!this.ok || Math.abs(to - this.off) > .25) this.off = to; this.ok = true; this.rtt = s[s.length >> 1].rtt; this.jit = s[s.length - 1].rtt - s[0].rtt; }
  tick(dt) { if (this.ok) { const d = this.goal - this.off; this.off += clamp(d, -.02 * dt, .02 * dt); } } // set right slowly: nobody jumps because a clock was corrected
  at(now) { return now + this.off; }
}

export class Stream {
  // ground(x, z): height of the snow there
  constructor(ground = () => 0) { this.ground = ground; this.L = []; this.wait = []; this.D = .1; this.row = new Float32Array(ROW); this.m0 = new Float64Array(ROW); this.m1 = new Float64Array(ROW); this.off = new Float64Array(ROW); this.v = new Float64Array(ROW); this.last = new Float32Array(ROW); this.offK = 0; this.a = this.b = null; this.T = null; this.on = false; this.gone = 0; this.got = 0; this.lost = 0; this.mode = 0; this.landAt = -9; this.land = 0; this.cut = false; this.wall = 0; this.bytes = 0; }
  // o: what unpack() gave back; row: its numbers; now: seconds on the room's clock
  add(o, row, now, size = 0) {
    const t = o.t / 1e3 / TICK, L = this.L; this.bytes += size; if (L.length && t <= L[0].t || t > now + 1.5) return; let i = L.length; while (i && L[i - 1].t > t) i--; if (i && L[i - 1].t === t) return; if (this.T !== null && t < this.T && i < L.length) return; /* too late to be of any use */ const n = { t, o, r: row.slice(), at: now }; if (o.sled === 1) { const p = i ? L[i - 1] : null; if (p && p.o.sled) { n.r.set(p.r.subarray(S + 34, S + 46), S + 34); n.r.set(p.r.subarray(PN + RS), PN + RS); } }
    const p = i ? L[i - 1] : null; L.splice(i, 0, n); if (L.length > KEEP) L.shift(); this.got = now; if (!p || o.still) return;
    // how long after its moment the next picture is here: that is how far back in time he has to be shown
    const W = this.wait, gap = clamp(t - p.t, 0, .2); W.push(now - t + (p.o.still ? .04 : gap)); if (W.length > 90) W.shift();
  }
  get want() { const W = this.wait; if (W.length < 4) return clamp((W.length ? Math.max(...W) : .1) + .03, .05, 1); const s = W.slice().sort((a, b) => a - b), q = k => s[Math.floor((s.length - 1) * k)], usual = q(.5); return clamp(Math.min(q(.985), usual + (q(.9) - usual) * 4 + .06) + .004, .045, 1.2); } // a single long pause over there, when a page stutters, is no reason to show him late for seconds after
  tangent(i, m) { // how fast every number changes at picture i, from the pictures beside it; with none after it yet, from the one before
    const L = this.L, c = L[i], a = L[i - 1], d = L[i + 1], bad = (x, y) => !x || !y || x.o.cut !== y.o.cut || x.o.world !== y.o.world; if (bad(a, c) && bad(c, d)) { m.fill(0); return; }
    if (bad(c, d) || d.t - c.t > .25) { if (bad(a, c)) m.fill(0); else { const k = 1 / (c.t - a.t); for (let j = 0; j < ROW; j++) m[j] = (c.r[j] - a.r[j]) * k; } return; } if (bad(a, c) || c.t - a.t > .25) { const k = 1 / (d.t - c.t); for (let j = 0; j < ROW; j++) m[j] = (d.r[j] - c.r[j]) * k; return; }
    const h0 = c.t - a.t, h1 = d.t - c.t, k0 = h1 / (h0 * (h0 + h1)), k1 = h0 / (h1 * (h0 + h1)); for (let j = 0; j < ROW; j++) m[j] = (c.r[j] - a.r[j]) * k0 + (d.r[j] - c.r[j]) * k1;
  }
  // now: the room's time. Fills this.row; true while there is somebody to show
  seek(now, dt) {
    const L = this.L; this.cut = false; this.landed = 0; if (!L.length) return false; const want = this.want, e = want - this.D; this.D += Math.abs(e) > .6 ? e : clamp(e, (e < -.2 ? -.15 : -.03) * dt, (e > .08 ? .25 : .1) * dt); if (this.T === null) this.D = want; let T = now - this.D; if (this.T !== null && T < this.T) T = this.T; // time never runs backwards
    if (this.T === null || T - this.T > 2) { this.jump(L[0]); if (T < L[0].t) { this.T = L[0].t; this.show(L[0]); return true; } } const was = this.T ?? T; this.T = T; const run = Math.max(0, T - was);
    let i = L.length - 1; while (i > 0 && L[i].t > T) i--; const b = L[i], c = L[i + 1]; if (this.a && this.a.o.cut !== b.o.cut) this.jump(b); if (T < b.t) { this.show(b); return true; }
    if (!c) { this.beyond(b, i, run, T); return true; }
    if (b.o.cut !== c.o.cut || b.o.world !== c.o.world) { this.a = b; this.b = null; this.offK = this.lost = 0; this.back = false; this.show(b); this.v.fill(0); return true; } // put somewhere else in between: he stands until then, and is there at once
    if (this.a !== b || this.b !== c) { const next = this.b === b && !this.lost; if (this.lost) this.back = true; if (next) this.m0.set(this.m1); else this.tangent(i, this.m0); this.a = b; this.b = c; this.tangent(i + 1, this.m1); if (b.o.mode === AIR && c.o.mode !== AIR) this.landAt = c.t - Math.min(c.t - b.t, c.r[S + 22]); else if (c.r[S + 22] < c.t - b.t && c.r[S + 23] > 0) this.landAt = c.t - c.r[S + 22]; else this.landAt = b.t - b.r[S + 22]; this.land = c.r[S + 23]; }
    const h = c.t - b.t, k = (T - b.t) / h, k2 = k * k, k3 = k2 * k, w0 = 2 * k3 - 3 * k2 + 1, w1 = 1 - w0, n0 = (k3 - 2 * k2 + k) * h, n1 = (k3 - k2) * h, d0 = (6 * k2 - 6 * k) / h, d1 = 3 * k2 - 4 * k + 1, d2 = 3 * k2 - 2 * k, R = this.row, A = b.r, B = c.r, m0 = this.m0, m1 = this.m1, V = this.v;
    if (this.back) { this.beyond(b, i, run, T); /* where he would have been by now */ this.back = false; this.lost = 0; for (let j = 0; j < ROW; j++) this.off[j] = this.last[j] - (w0 * A[j] + w1 * B[j] + n0 * m0[j] + n1 * m1[j]); this.offK = 1; if (Math.hypot(this.off[0], this.off[1], this.off[2]) > 25) { this.offK = 0; this.cut = true; } } if (this.offK > 0) this.offK = Math.max(0, this.offK - run / .32); const o = this.offK * this.offK * (3 - 2 * this.offK);
    for (let j = 0; j < ROW; j++) { if (STEP.has(j)) { R[j] = k < .5 ? A[j] : B[j]; continue; } R[j] = w0 * A[j] + w1 * B[j] + n0 * m0[j] + n1 * m1[j] + (o ? this.off[j] * o : 0); V[j] = d0 * (A[j] - B[j]) + d1 * m0[j] + d2 * m1[j]; }
    const land = T >= this.landAt; this.mode = b.o.mode === AIR && c.o.mode !== AIR ? land ? c.o.mode : AIR : k < .5 ? b.o.mode : c.o.mode; R[S] = this.mode; R[S + 22] = Math.min(2.54, Math.max(0, T - this.landAt)); R[S + 23] = this.land; if (land && was < this.landAt && this.land > .02) this.landed = this.land; this.wall = (k < .5 ? b : c).o.wall; this.sled = (k < .5 ? b : c).o.sled; this.still = b.o.still && c.o.still; this.world = b.o.world; this.gone = 0; this.unit(R); this.last.set(R); return true;
  }
  unit(R) { for (let j = 63; j < 96; j += 3) one(R, j); one(R, S + 7); one(R, S + 10); one(R, S + 13); one(R, S + 27); const q = S + 38, l = Math.hypot(R[q], R[q + 1], R[q + 2], R[q + 3]); if (l > .1) for (let j = 0; j < 4; j++) R[q + j] /= l; }
  jump(b) { this.cut = true; this.offK = 0; this.lost = 0; this.back = false; this.a = this.b = null; this.v.fill(0); this.landAt = b.t - b.r[S + 22]; }
  show(b) { this.row.set(b.r); this.last.set(b.r); this.mode = b.o.mode; this.wall = b.o.wall; this.sled = b.o.sled; this.still = b.o.still; this.world = b.o.world; }
  // nothing newer has come: what has mass goes on moving. In the air it falls, on the ground it follows the snow, on a rail it slides on; the body keeps turning, and after a moment everything runs out
  beyond(b, i, dt, T) {
    const R = this.row, V = this.v; if (!this.lost) { if (!this.a) { this.show(b); this.tangent(i, V); } this.a = b; this.b = null; this.lost = 1e-6; this.t0 = T; this.x = R.slice(); if (b.o.still) V.fill(0); const w = this.w = turn(R, V), u = this.u ||= new Float64Array(63); for (let j = 3; j < 63; j += 3) { const px = R[j] - R[0], py = R[j + 1] - R[1], pz = R[j + 2] - R[2]; u[j] = V[j] - V[0] - (w[1] * pz - w[2] * py); u[j + 1] = V[j + 1] - V[1] - (w[2] * px - w[0] * pz); u[j + 2] = V[j + 2] - V[2] - (w[0] * py - w[1] * px); } this.vy = V[1]; this.high = R[1] - this.ground(R[0], R[2]); this.gone = 0; this.back = false; }
    this.lost += dt; this.gone = Math.max(0, T - b.t); this.back = true; if (!(dt > 0)) return; if (b.o.still) { const k = 1 - Math.exp(-14 * dt); for (let j = 0; j < ROW; j++) R[j] += (b.r[j] - R[j]) * k; this.unit(R); this.mode = R[S] = b.o.mode; this.last.set(R); return; } const t = this.lost, live = t < .35 ? 1 : Math.exp(-(t - .35) / .35), m = this.mode, x = R[0] + V[0] * live * dt, z = R[2] + V[2] * live * dt, g = this.ground(x, z); let y;
    if (m === AIR || m === BAIL) { this.vy -= G * dt; y = R[1] + this.vy * dt; const low = g + (m === BAIL ? Math.min(.35, Math.max(.12, this.high)) : .72); if (y < low) { y = low; this.vy = 0; } } else if (m === RAIL) y = R[1] + V[1] * live * dt; else y = g + this.high;
    const dx = x - R[0], dy = y - R[1], dz = z - R[2], w = this.w, sp = Math.hypot(...w), a = sp * live * dt * (t < .2 ? 1 : Math.exp(-(t - .2) / .2)), soft = Math.exp(-t / .07) * dt; if (a > 1e-6) spin(R, w[0] / sp, w[1] / sp, w[2] / sp, a); for (let j = 3; j < 63; j++) R[j] += this.u[j] * soft; for (const o of [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45, 48, 51, 54, 57, 60, S + 1, S + 16]) { R[o] += dx; R[o + 1] += dy; R[o + 2] += dz; } if (m === SLED) { R[S + 35] += dx; R[S + 36] += dy; R[S + 37] += dz; }
    this.unit(R); R[S + 22] = Math.min(2.54, R[S + 22] + dt); this.last.set(R);
  }
}
const one = (R, j) => { const l = Math.sqrt(R[j] ** 2 + R[j + 1] ** 2 + R[j + 2] ** 2); if (l > 1e-6) { R[j] /= l; R[j + 1] /= l; R[j + 2] /= l; } };
// how a body turns as a whole, from how its joints move against the hips: turning momentum over inertia. What is left over is each joint's own movement
function turn(R, V) {
  let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, x = 0, y = 0, z = 0; for (let j = 3; j < 60; j += 3) { const px = R[j] - R[0], py = R[j + 1] - R[1], pz = R[j + 2] - R[2], vx = V[j] - V[0], vy = V[j + 1] - V[1], vz = V[j + 2] - V[2]; a += py * py + pz * pz; b += px * px + pz * pz; c += px * px + py * py; d -= px * py; e -= px * pz; f -= py * pz; x += py * vz - pz * vy; y += pz * vx - px * vz; z += px * vy - py * vx; }
  const D = a * (b * c - f * f) - d * (d * c - f * e) + e * (d * f - b * e); if (!(Math.abs(D) > 1e-6)) return [0, 0, 0]; const w = [(x * (b * c - f * f) - d * (y * c - f * z) + e * (y * f - b * z)) / D, (a * (y * c - f * z) - x * (d * c - f * e) + e * (d * z - y * e)) / D, (a * (b * z - y * f) - d * (d * z - y * e) + x * (d * f - b * e)) / D], l = Math.hypot(...w); if (l > 18) for (let i = 0; i < 3; i++) w[i] *= 18 / l; return w;
}
const PTS = []; for (let j = 3; j < 63; j += 3) PTS.push(j); PTS.push(S + 1, S + 16); const DRS = []; for (let j = 63; j < 96; j += 3) DRS.push(j); DRS.push(S + 7, S + 10, S + 13);
function spin(R, x, y, z, a) { const c = Math.cos(a), s = Math.sin(a), k = 1 - c, go = (j, X, Y, Z) => { const px = R[j] - X, py = R[j + 1] - Y, pz = R[j + 2] - Z, d = (px * x + py * y + pz * z) * k; R[j] = X + px * c + (y * pz - z * py) * s + x * d; R[j + 1] = Y + py * c + (z * px - x * pz) * s + y * d; R[j + 2] = Z + pz * c + (x * py - y * px) * s + z * d; }; for (const j of PTS) go(j, R[0], R[1], R[2]); for (const j of DRS) go(j, 0, 0, 0); }
