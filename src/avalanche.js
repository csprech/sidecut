// Snow that slides. Loose snow and broken slabs run down the hill as a layer: how thick it is and how fast it goes, averaged over its depth (Savage and Hutter 1989), on a grid of one metre that exists only where something moves.
// Friction after Voellmy: a rubbing part, a part that grows with the square of the speed, and a small stress that has to be overcome first. Values measured on small dry avalanches: Dreier et al. (ISSW 2014) .55, 1800 m/s2, 0 to 100 Pa;
// Neuhauser et al. (NHESS 25, 4185, 2025) .40 at the front and .50 to .55 behind it, 3000 to 5000 m/s2, 75 to 150 Pa. Everything steps at a fixed 60 Hz and draws its chances from the place, never from a dice: the same ride gives the same slide.
import { Vector3 as V3 } from 'three';
import { clamp, lerp, smooth, noise, damp } from './util.js'; import { Plates } from './slab.js'; import { WIND_FIT } from './windData.js'; import { SLAB_FIT } from './slabData.js';
export const TS = 16, BX = 64, BZ = 128, MAXT = 720, STEP = 1 / 60; // cells along a tile, tiles across and along the field, tiles that can be open at once, s
const G = 9.81, PW = 1024, PH = 2048, N2 = TS * TS, EPS = 2e-4, MASS = 76;
// RUB: friction at rest and at speed, and the speed by which most of it is gone. XI: m/s2. TAU: stress to overcome, Pa. RHO: density of the moving layer, kg/m3. BULK: a metre of moving snow was this much loose snow. PACK: and settles to this much
export const RUB = lerp(.56, clamp(SLAB_FIT.mu0, .50, .60), .35), RUN = .40, FLU = 2.5, XI = 3600, TAU = 9, RHO = 170, BULK = 1.7, PACK = .8;
const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const _w = new V3(), fround = Math.fround;
// How much snow each part of a body catches for its weight, m2/kg: hips, chest, head, arms, legs, and the board that is strapped to it
const CATCH = [.0070, .0080, .0110, .0150, .0210, .0150, .0210, .0080, .0160, .0080, .0160, .0220], HALF = [.15, .16, .12, .06, .05, .06, .05, .09, .07, .09, .07, .10];
const L = 20, lh = new Float64Array(L), lu = new Float64Array(L), lw = new Float64Array(L), ls = new Float64Array(L), fh = new Float64Array(L + 1), fu = new Float64Array(L + 1), fw = new Float64Array(L + 1);

// One direction at a time. Every cell hands on what it holds with its own speed (so nothing goes negative and a front into empty ground keeps its speed), second order inside the layer, limited after van Leer, or the grid itself would smear a narrow slide out
function sweep(n, live, lo, hi, step, line, h, u, w, h2, u2, w2, b, g, ny, dt) {
  for (let q = 0; q < n; q++) {
    const s = live[q], o = s * N2, a = lo[s], c = hi[s];
    for (let r = 0; r < TS; r++) {
      const p = o + r * line; let m = 0;
      for (let i = 2, k = p; i < 18; i++, k += step) { const H = h[k]; lh[i] = H; if (H > EPS) { m += H; const v = 1 / H; lu[i] = u[k] * v; lw[i] = w[k] * v; } else { lu[i] = 0; lw[i] = 0; } }
      for (let i = 0; i < 2; i++) { lh[i] = lh[i + 18] = lu[i] = lu[i + 18] = lw[i] = lw[i + 18] = 0; }
      if (a >= 0) for (let i = 0, k = a * N2 + r * line + 14 * step; i < 2; i++, k += step) { const H = h[k]; lh[i] = H; if (H > EPS) { m += H; const v = 1 / H; lu[i] = u[k] * v; lw[i] = w[k] * v; } }
      if (c >= 0) for (let i = 18, k = c * N2 + r * line; i < 20; i++, k += step) { const H = h[k]; lh[i] = H; if (H > EPS) { m += H; const v = 1 / H; lu[i] = u[k] * v; lw[i] = w[k] * v; } }
      if (m === 0) { for (let i = 0, k = p; i < TS; i++, k += step) { h2[k] = u2[k] = w2[k] = 0; } continue; }
      for (let i = 2, k = p; i < 18; i++, k += step) ls[i] = b[k] + lh[i];
      const e = p + 15 * step; ls[1] = a >= 0 ? b[a * N2 + r * line + 15 * step] + lh[1] : b[p] - g[p]; ls[18] = c >= 0 ? b[c * N2 + r * line] + lh[18] : b[e] + g[e];
      fh.fill(0); fu.fill(0); fw.fill(0);
      for (let i = 1; i < 19; i++) {
        const H = lh[i], U = lu[i]; if (H <= EPS || U === 0) continue; const W = lw[i], c0 = Math.abs(U) * dt, t = .5 * (1 - c0) * (U > 0 ? 1 : -1);
        let x = H - lh[i - 1], y = lh[i + 1] - H, hh = x * y > 0 ? H + t * 2 * x * y / (x + y) : H; x = U - lu[i - 1]; y = lu[i + 1] - U; let uu = x * y > 0 ? U + t * 2 * x * y / (x + y) : U; x = W - lw[i - 1]; y = lw[i + 1] - W; const ww = x * y > 0 ? W + t * 2 * x * y / (x + y) : W;
        if (U > 0) { if (uu < 0) uu = 0; const f = uu * hh; fh[i + 1] += f; fu[i + 1] += f * uu; fw[i + 1] += f * ww; } else { if (uu > 0) uu = 0; const f = uu * hh; fh[i] += f; fu[i] += f * uu; fw[i] += f * ww; }
      }
      for (let i = 2, k = p; i < 18; i++, k += step) {
        const H = lh[i], hn = H - dt * (fh[i + 1] - fh[i]); if (hn <= 1e-7) { h2[k] = u2[k] = w2[k] = 0; continue; }
        h2[k] = hn; u2[k] = H * lu[i] - dt * (fu[i + 1] - fu[i]) - dt * hn * G * ny[k] * .5 * (ls[i + 1] - ls[i - 1]); w2[k] = H * lw[i] - dt * (fw[i + 1] - fw[i]);
      }
    }
  }
}

export class Slides {
  constructor(T) {
    this.T = T; this.mode = 'loose'; this.live = new Int16Array(MAXT); this.n = 0; this.used = 0; this.acc = 0; this.t = 0; this.map = new Int16Array(BX * BZ).fill(-1); this.undo = new Map(); this.fresh = 0; this.mods = new Set(); this.ver = 0; this.got = { h: 0, u: 0, w: 0, gx: 0, gz: 0, y: 0 }; this.stat = { v: 0, vol: 0, area: 0 }; this.feel = { d: 0, v: 0, a: 0, swept: 0, x: 0, z: 0, slab: 0 }; this.was = 9; this.why = 'Swept away by the sluff';
    this.scars = []; this.blocks = []; this.events = []; this.lines = []; this.broken = new Set(); this.whumpfT = this.slabAtT = -99; this.told = this.felt = 0; this.plates = new Plates(this); this.now = 0; this.carry = new V3(); this.on_ = false; this.raw = false; this.d_ = { h: 0, u: 0, w: 0, gx: 0, gz: 0, y: 0 };
  }
  get busy() { return this.n > 0 || this.plates.busy; }
  // is there anything above the ground to stand on. raw: ask for the ground alone
  get raised() { return !this.raw && (this.plates.n > 0 || this.n > 0); }
  // What the mountain may do: as set in the riding settings (off, loose, real), or left to the assists. Slopes where contests are held have been made safe, so no slab breaks there, and none for somebody who asked for all the help there is
  rule(o, run) { const s = o.slides && o.slides !== 'auto' ? o.slides : o.assist === 'sim' ? 'real' : 'loose'; this.mode = s === 'real' && (run && !run.pts || o.assist === 'chill') ? 'loose' : s; }
  slot(bx, bz) { return bx < 0 || bz < 0 || bx >= BX || bz >= BZ ? -1 : this.map[bz * BX + bx]; }
  alloc() {
    const F = () => new Float32Array(MAXT * N2); for (const k of ['h', 'u', 'w', 'h2', 'u2', 'w2', 'b', 'gx', 'gz', 'ny', 'kxx', 'kxz', 'kzz', 'er', 'dz', 'dp', 'still']) this[k] = F();
    this.bx = new Int16Array(MAXT); this.bz = new Int16Array(MAXT); for (const k of ['xl', 'xh', 'zl', 'zh']) this[k] = new Int16Array(MAXT).fill(-1); this.on = new Uint8Array(MAXT); this.rest = new Uint16Array(MAXT); this.edge = new Uint8Array(MAXT); this.vm = new Float32Array(MAXT); this.hm = new Float32Array(MAXT); this.dirty = new Uint8Array(MAXT); this.mark = new Uint8Array(MAXT * N2); this.slabT = new Uint8Array(MAXT);
  }
  // Nothing moves any more. For a new mountain, whose ground is not the one that was changed
  reset() { this.undo.clear(); this.map.fill(-1); this.n = this.used = 0; this.acc = this.t = 0; this.stat.v = this.stat.vol = this.stat.area = 0; Object.assign(this.feel, { d: 0, v: 0, a: 0, swept: 0, slab: 0 }); this.scars.length = this.blocks.length = this.events.length = this.lines.length = 0; this.broken.clear(); this.plates.clear(); this.whumpfT = this.slabAtT = -99; this.now = this.told = 0; this.on_ = false; this.ver++; }
  // What slid stays as it lies. A new start softens it, like the old tracks, until fresh snow has covered it. k: how much of it is left, 0 brings the untouched mountain back
  soften(k = 0) {
    const T = this.T, gone = []; for (const [key, o] of this.undo) { let most = 0; this.each(key, (c, q) => { const d = o.dz[q] * k; most = Math.max(most, Math.abs(d)); this.lay(o, c, q, Math.abs(d) < .012 ? 0 : d); }); this.mods.add(key); if (most < .012) gone.push(key); }
    const keep = this.undo, broke = k > .1 ? new Set(this.broken) : null; this.undo = new Map(); this.reset(); for (const [key, o] of keep) if (!gone.includes(key)) this.undo.set(key, o); if (broke) this.broken = broke;
  }
  clear() { this.soften(0); }
  each(key, f) { const x0 = (key % BX) * TS, z0 = Math.floor(key / BX) * TS; for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) f((z0 + j) * PW + x0 + i, j * TS + i); }
  // the ground at one survey point, moved by d from how it was built. Whatever somebody dug there in the meantime stays
  lay(o, c, q, d) { const T = this.T, P = T.play, own = P[c] === fround(o.play[q] + o.dz[q]); P[c] = own ? o.play[q] + d : P[c] - o.dz[q] + d; o.dz[q] = d; T.surf[c * 4 + 1] = o.pw[q] * (d < 0 ? 1 - .82 * clamp(-d * 6) : 1 - .35 * clamp(d * 5)); T.surf[c * 4 + 2] = d < -.03 ? Math.min(255, o.ic[q] + clamp(-d * 2.5) * 95) : o.ic[q]; }
  // for saving a mountain: the ground without what slid (off), and with it again (on)
  hide(off) { for (const [key, o] of this.undo) { if (off) { o.held = o.dz.slice(); this.each(key, (c, q) => this.lay(o, c, q, 0)); } else if (o.held) { this.each(key, (c, q) => this.lay(o, c, q, o.held[q])); o.held = null; } } }
  // loose snow lying here that a slide can take along, m measured straight down
  loose(c, s) { const S = this.T.surf, k = c * 4, p = S[k + 1] / 255, g = S[k] / 255; if (this.T.rock && this.T.rock[c] > 140) return 0; const x = c % PW, z = c / PW | 0; return ((.02 + .19 * smooth(.2, .9, p)) * (1 - g) * smooth(.12, .4, p) + this.fresh * .7) * clamp(.95 + .8 * noise(x * .07 + 9, z * .05), .35, 1.6) * (1 - .7 * smooth(1.25, 2.2, s)) * Math.sqrt(1 + s * s) / BULK; }
  // a new tile: the bed, how steep it is and how it bends, all from the nine survey points round each cell (the ground is a cubic B-spline over them)
  open(bx, bz) {
    if (bx < 1 || bz < 1 || bx > BX - 2 || bz > BZ - 2) return -1; const key = bz * BX + bx, was = this.map[key]; if (was >= 0) return was; if (!this.h) this.alloc(); if (this.used >= MAXT) return -1;
    const s = this.used++, o = s * N2, T = this.T, P = T.play, x0 = bx * TS, z0 = bz * TS, near = T.near(x0 + 8 - T.ix, z0 + 8 - T.iz), { b, gx, gz, ny, kxx, kxz, kzz, er, h, u, w, h2, u2, w2, dz, dp, still } = this; this.map[key] = s; this.bx[s] = bx; this.bz[s] = bz; this.on[s] = 0; this.rest[s] = 0; this.edge[s] = 0; this.vm[s] = this.hm[s] = 0; this.dirty[s] = 0; this.slabT[s] = 0; this.mark.fill(0, o, o + N2);
    let save = this.undo.get(key); const old = !!save; if (!old) this.undo.set(key, save = { play: new Float32Array(N2), pw: new Uint8Array(N2), ic: new Uint8Array(N2), dz: new Float32Array(N2) }); const bumpy = near && near.some(f => f.off);
    for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) {
      const c = (z0 + j) * PW + x0 + i, k = o + j * TS + i, a = P[c - PW - 1], d = P[c - PW], e = P[c - PW + 1], f = P[c - 1], g = P[c], m = P[c + 1], n = P[c + PW - 1], q = P[c + PW], r = P[c + PW + 1]; if (!old) { save.play[j * TS + i] = g; save.pw[j * TS + i] = T.surf[c * 4 + 1]; save.ic[j * TS + i] = T.surf[c * 4 + 2]; } h[k] = u[k] = w[k] = h2[k] = u2[k] = w2[k] = dp[k] = still[k] = 0; dz[k] = save.dz[j * TS + i];
      let y = (a + e + n + r + 4 * (d + f + m + q) + 16 * g) / 36, sx = (e - a + 4 * (m - f) + r - n) / 12, sz = (n - a + 4 * (q - d) + r - e) / 12, xx = (a + e - 2 * d + 4 * (f + m - 2 * g) + n + r - 2 * q) / 6, zz = (a + n - 2 * f + 4 * (d + q - 2 * g) + e + r - 2 * m) / 6, xz = (r - n - e + a) / 4;
      if (bumpy) { const x = x0 + i + .5 - T.ix, z = z0 + j + .5 - T.iz, H = (p, t) => this.bare(p, t), hx = H(x + 1, z), lx = H(x - 1, z), hz = H(x, z + 1), lz = H(x, z - 1); y = H(x, z); sx = (hx - lx) / 2; sz = (hz - lz) / 2; xx = clamp(hx + lx - 2 * y, -1, 1); zz = clamp(hz + lz - 2 * y, -1, 1); }
      b[k] = y; gx[k] = sx; gz[k] = sz; ny[k] = 1 / (1 + sx * sx + sz * sz); kxx[k] = xx; kxz[k] = xz; kzz[k] = zz; er[k] = this.loose(c, Math.hypot(sx, sz)) * clamp(1 - Math.abs(dz[k]) * 6);
    }
    const M = this.map, l = M[key - 1], c = M[key + 1], d = M[key - BX], e = M[key + BX]; this.xl[s] = l; this.xh[s] = c; this.zl[s] = d; this.zh[s] = e; if (l >= 0) this.xh[l] = s; if (c >= 0) this.xl[c] = s; if (d >= 0) this.zh[d] = s; if (e >= 0) this.zl[e] = s; return s;
  }
  wake(bx, bz) { const s = this.open(bx, bz); if (s < 0) return s; this.rest[s] = 0; if (!this.on[s]) { this.on[s] = 1; this.live[this.n++] = s; } return s; }
  // put moving snow down at a point, m3, with a speed. take: out of the loose snow lying there
  add(x, z, vol, vx, vz, take) {
    const fx = x + this.T.ix - .5, fz = z + this.T.iz - .5, i0 = Math.floor(fx), j0 = Math.floor(fz), ax = fx - i0, az = fz - j0; let got = 0;
    for (let q = 0; q < 4; q++) {
      const i = i0 + (q & 1), j = j0 + (q >> 1), f = (q & 1 ? ax : 1 - ax) * (q >> 1 ? az : 1 - az), s = this.wake(i >> 4, j >> 4); if (s < 0 || f <= 0) continue; const k = s * N2 + (j & 15) * TS + (i & 15); let m = vol * f; if (take) { m = Math.min(m, this.er[k]); this.er[k] -= m; this.lower(k, s, m * BULK); }
      this.h[k] += m; this.u[k] += m * vx; this.w[k] += m * vz; this.still[k] = 0; got += m;
    } return got;
  }
  lower(k, s, d) { this.b[k] -= d; this.dz[k] -= d; this.dirty[s] = 1; }
  // Time goes on. R: the rider whose board sets snow going
  tick(dt, R) { if (this.mode === 'off') return; this.now += dt; if (!this.plates.busy) this.feel.plate = -1; if (R) { if (R.mode === 'ground') this.board(R, dt); else { this.feel.d = damp(this.feel.d, 0, 10, dt); this.feel.swept = Math.max(0, this.feel.swept - dt * (this.plates.busy ? .2 : 1)); } } if (!this.busy) { this.acc = 0; return; } this.acc += dt; for (let k = 0; this.acc >= STEP - 1e-9; k++) { this.acc -= STEP; if (k < 4) this.step(); } }
  // Can the snow of this survey cell be part of a slab: soft snow the wind has packed, off the runs, between 27 and 53 degrees, not on rock, not held by a tree, and not gone already
  binds(i, j) {
    if (i < 40 || j < 40 || i > PW - 40 || j > PH - 40) return false; const c = j * PW + i, T = this.T, S = T.surf, P = T.play; if (this.broken.has(c) || S[c * 4] > 70 || T.rock && (T.rock[c] > 90 || T.rock[c + 1] > 140 || T.rock[c - 1] > 140 || T.rock[c + PW] > 140 || T.rock[c - PW] > 140) || S[c * 4 + 1] / 255 + this.fresh * .45 < .18) return false;
    const gx = (P[c + 2] - P[c - 2]) * .25, gz = (P[c + 2 * PW] - P[c - 2 * PW]) * .25, sl = Math.hypot(gx, gz); if (sl < .51 || sl > 1.33) return false; const x = i + .5 - T.ix, z = j + .5 - T.iz, near = T.near(x, z); if (near && near.some(f => f.off && Math.hypot(f.x - x, f.z - z) < f.R + 1)) return false; let tree = false; T.treesNear?.(x, z, t => { if (Math.hypot(t.x - x, t.z - z) < 1.6) tree = true; }); return !tree;
  }
  // How near the snow is to breaking at a place, by what somebody who knows would look at: 35 to 45 degrees, the side the wind has loaded, a roll that bulges out (there the slab is stretched), thin snow by the rocks (there a board reaches down to the weak layer).
  // And whether there is a weak layer at all, which nobody can see: it lies in pockets some tens of metres wide. No dice in it
  slabAt(i, j) {
    if (!this.binds(i, j)) return null; const c = j * PW + i, T = this.T, P = T.play, R = 5, W = R * PW, gx = (P[c + R] - P[c - R]) / 2 / R, gz = (P[c + W] - P[c - W]) / 2 / R, sl = Math.hypot(gx, gz) || 1e-3, pw = T.surf[c * 4 + 1] / 255 + this.fresh * .45;
    const wx = T.wind || 0, wz = T.windZ || 0, wl = Math.hypot(wx, wz), ux = wl > .4 ? wx / wl : .78, uz = wl > .4 ? wz / wl : .62, lee = clamp(.5 + .5 * (-gx * ux - gz * uz) / sl), patch = noise(i * .017 + 3.1, j * .017 + 7.7) * .75 + noise(i * .05 + 11.4, j * .05 + 2.3) * .25; // the lee slope looks the way the wind blows
    const di = Math.round(-gx / sl * 6), dj = Math.round(-gz / sl * 6), bulge = clamp((2 * P[c] - P[c + dj * PW + di] - P[c - dj * PW - di]) / 36 * 10, -1, 1); let thin = 0; if (T.rock) for (const [a, b] of [[5, 0], [-5, 0], [0, 5], [0, -5], [3, 3], [-3, 3], [3, -3], [-3, -3]]) if (T.rock[c + b * PW + a] > 128) thin += .25;
    const angle = smooth(.62, .74, sl) * (1 - smooth(1.02, 1.28, sl)), windK = clamp(WIND_FIT.ridgeSlope / .95, .9, 1.1), load = .5 + .45 * windK * smooth(.35, .85, lee) + this.fresh * .5, form = 1 + .35 * bulge + .25 * Math.min(1, thin), thick = clamp((.24 + .42 * windK * smooth(.3, .9, lee) + .34 * this.fresh) * (.7 + .6 * patch) * clamp(.6 + .5 * pw, .6, 1.1), .22, .8);
    return { c, gx, gz, sl, lee, bulge, thin, thick, patch, layer: smooth(.24, .46, patch), weak: angle * load * form * smooth(.24, .46, patch) * smooth(.18, .5, pw) };
  }
  // Lets a slab go at a place. o: half, up, down: how far it reaches, m
  triggerSlab(x, z, o = {}) {
    const i = Math.floor(x + this.T.ix), j = Math.floor(z + this.T.iz), h = this.slabAt(i, j), thick = o.thick ?? h?.thick; if (!thick) return false;
    if (!this.plates.cut(x, z, thick, (a, b) => this.binds(a, b), o)) return false; this.slabAtT = this.now; this.sudden = true; this.events.push({ type: 'slab', x, z, crown: thick, by: o.by || '' }); return true;
  }
  // Snow under tension cracks under the board before it goes: thin lines that shoot a metre or two across the slope
  shoot(x, z, h, k) {
    const l = h.sl || 1, dx = -h.gx / l, dz = -h.gz / l; for (let q = 0; q < 3; q++) { const s = q & 1 ? 1 : -1, u = hash(x * 31 + q | 0, z * 17 | 0); let a = Math.atan2(-dx * s, dz * s) + (u - .5) * .7, px = x + dx * (q - 1) * .5, pz = z + dz * (q - 1) * .5, len = (1.1 + 1.5 * u) * k; for (let i = 0; len > 0; i++) { const e = .16 + .14 * hash(i + q * 9, x * 13 | 0), cx = Math.cos(a), cz = Math.sin(a); this.lines.push({ x: px + cx * e / 2, z: pz + cz * e / 2, dx: cx, dz: cz, l: e / 2 + .02, t: this.now + i * .008 }); px += cx * e; pz += cz * e; len -= e; a += (hash(i * 7 + q, z * 19 | 0) - .5) * .7; } }
  }
  // What the board pushes out of the way. On a gentle slope it stays where it lands. Where the snow lies steeper than it can stand, that is how a sluff begins
  board(R, dt) {
    const sp = R.speed, sk = R.sink, land = R.landT < this.was && R.landT < .1; this.was = R.landT; if (this.mode === 'real' && sp > 2 && this.now - this.slabAtT > 20 && !this.plates.busy) this.feels(R, land ? clamp(R.landImpact, 0, 1.4) : 0); if (sp < 1.5 || !(sk > .02) && !land || R.n.y > .866) return; const p = R.p, i = Math.floor(p.x + this.T.ix), j = Math.floor(p.z + this.T.iz), sf = R.sf; if (i < 20 || j < 20 || i > PW - 20 || j > PH - 20 || sf.wall || sf.rock || sf.groom > .5 || sf.powder < .15) return;
    if (R.n.y > .845) return;
    if (land && R.landImpact > .1) this.add(p.x + R.v.x / sp * .8, p.z + R.v.z / sp * .8, 2.4 * clamp(R.landImpact) * sf.powder / BULK, R.v.x * .5, R.v.z * .5, true); // a landing knocks a whole crater loose
    // a board going across its own length moves a furrow as long as itself, one running straight only as wide as it is
    const vl = R.v.dot(R.r), vf = R.v.dot(R.f), wide = (1.35 * Math.abs(vl) + .24 * Math.abs(vf)) / sp, vol = wide * sp * dt * sk * .85 / BULK, k = .75 * vl, q = .45 * vf, sx = R.r.x * k + R.f.x * q, sz = R.r.z * k + R.f.z * q, l = 1.3 / Math.max(1, Math.hypot(sx, sz)); this.add(p.x + sx * l + R.n.x * .5, p.z + sz * l + R.n.z * .5, vol, sx, sz, true); // it lands beside the board, on the side it was thrown to
    // Loose snow stands no steeper than about forty degrees by itself. Close to that, a loaded edge brings down the soft layer around it as well as its own furrow. The harder the turn, the more
    const steep = smooth(.806, .735, R.n.y), load = clamp(Math.max((R.carveG - .25) / 1., Math.abs(vl) / 3)); if (steep * load > .02) this.shake(p.x + sx * l * .8 + R.n.x * .7, p.z + sz * l * .8 + R.n.z * .7, 1.5 + load, 14 * steep * load * dt, sx * .4 + R.n.x * 1.5, sz * .4 + R.n.z * 1.5);
  }
  // What the board does to the layer under the slab. Riding quietly presses little of it through. A hard slash or a landing reaches it: first it only cracks and sounds hollow, which is the warning, and whoever goes on like that sets it off. Only a really hard landing breaks it at once
  feels(R, land) {
    const p = R.p, i = Math.floor(p.x + this.T.ix), j = Math.floor(p.z + this.T.iz), slash = clamp((R.carveG - .35) * .75 + Math.abs(R.slip) * .07, 0, 1); if (land < .15 && (slash < .15 || this.now - this.felt < .08)) return; this.felt = this.now;
    const flat = R.n.y > .891; if (flat) { // up to 27 degrees nothing can slide, but the same layer can settle with a thump
      if (this.now - this.whumpfT < 25 || land < .3 && slash < .5 || R.sf.groom > .3 || R.sf.powder < .3 || R.sf.rock) return; if (noise(i * .017 + 3.1, j * .017 + 7.7) * .75 + noise(i * .05 + 11.4, j * .05 + 2.3) * .25 < .58) return; this.whumpfT = this.now; this.events.push({ type: 'whumpf', x: p.x, z: p.z, crown: .4 }); return; }
    const h = this.slabAt(i, j); if (!h) return; const push = Math.max(land * 1.15, slash * .72) * h.weak; if (push > (this.told && this.now - this.told > 1.2 ? .32 : .66)) { if (this.triggerSlab(p.x, p.z, { by: land * 1.15 > slash * .72 ? 'landing' : 'slash' })) return; }
    if (push > .20 && this.now - this.whumpfT > 5) { this.whumpfT = this.told = this.now; this.shoot(p.x, p.z, h, .7 + push); this.events.push({ type: 'cracks', x: p.x, z: p.z, crown: h.thick }); }
  }
  // the loose layer lets go within r metres of a point. k: how much of it
  shake(x, z, r, k, vx, vz) {
    const X = x + this.T.ix - .5, Z = z + this.T.iz - .5; let got = 0; for (let j = Math.ceil(Z - r); j <= Z + r; j++) for (let i = Math.ceil(X - r); i <= X + r; i++) {
      const d = Math.hypot(i - X, j - Z) / r; if (d >= 1) continue; const s = this.wake(i >> 4, j >> 4); if (s < 0) continue; const q = s * N2 + (j & 15) * TS + (i & 15), m = this.er[q] * Math.min(1, k * (1 - d * d) * 2); if (m <= 0) continue; this.er[q] -= m; this.lower(q, s, m * BULK); this.h[q] += m; this.u[q] += m * vx; this.w[q] += m * vz; this.still[q] = 0; got += m;
    } return got;
  }
  step() {
    const dt = STEP; this.t += dt; if (this.plates.busy) this.plates.step(dt); if (!this.n) { this.ver++; return; }
    const { live, h, u, w, h2, u2, w2, b, gx, gz, ny } = this;
    for (let q = 0, n = this.n; q < n; q++) { const s = live[q], e = this.edge[s]; if (!e) continue; const x = this.bx[s], z = this.bz[s]; const sl = this.slabT[s]; if (e & 1) { const t = this.wake(x - 1, z); if (t >= 0 && sl) this.slabT[t] = 1; } if (e & 2) { const t = this.wake(x + 1, z); if (t >= 0 && sl) this.slabT[t] = 1; } if (e & 4) { const t = this.wake(x, z - 1); if (t >= 0 && sl) this.slabT[t] = 1; } if (e & 8) { const t = this.wake(x, z + 1); if (t >= 0 && sl) this.slabT[t] = 1; } }
    sweep(this.n, live, this.xl, this.xh, 1, TS, h, u, w, h2, u2, w2, b, gx, ny, dt); sweep(this.n, live, this.zl, this.zh, TS, 1, h2, w2, u2, h, w, u, b, gz, ny, dt); this.rub(dt);
    let m = 0; for (let q = 0; q < this.n; q++) { const s = live[q]; if (this.rest[s] > 20) { this.on[s] = 0; this.edge[s] = 0; if (this.dirty[s]) this.commit(s); } else live[m++] = s; } this.n = m; const c = Math.round(this.t / STEP) % 6; for (let q = 0; q < m; q++) { const s = live[q]; if (this.dirty[s] && (s % 6) === c) this.commit(s); } this.ver++;
  }
  // friction, what the layer digs out of the ground, and what it leaves behind
  rub(dt) {
    const { live, h, u, w, b, gx, gz, ny, kxx, kxz, kzz, er, dz, dp, still, mark, scars } = this, jig = (a, b) => hash(a * 13 + 5, b * 7 + 3) - .5; let top = 0, vol = 0, area = 0;
    for (let q = 0; q < this.n; q++) {
      const s = live[q], o = s * N2, x0 = this.bx[s] * TS - this.T.ix, z0 = this.bz[s] * TS - this.T.iz; let vm = 0, hm = 0, edge = 0, moved = false;
      for (let k = o, e = o + N2; k < e; k++) {
        let H = h[k]; if (H <= EPS) { if (H > 0) { h[k] = u[k] = w[k] = 0; } continue; }
        const N = ny[k], c = Math.sqrt(N), X = gx[k], Z = gz[k], hn = H * c; let U = u[k] / H, W = w[k] / H; const bend = kxx[k] * U * U + 2 * kxz[k] * U * W + kzz[k] * W * W, pull = Math.max(-G, bend) * N * dt; U -= pull * X; W -= pull * Z; // thrown outward over a bulge, pressed into a hollow
        const y = U * X + W * Z; let V = Math.sqrt(U * U + W * W + y * y); const press = Math.max(0, G + bend) * c, grip = press * (RUN + (RUB - RUN) * Math.exp(-V / FLU)) + TAU / (RHO * hn);
        if (V > 1e-4) { let v = (V - grip * dt) / (1 + dt * G * V / (XI * hn)); if (v < 0) v = 0; else if (v > 42) v = 42; const f = v / V; U *= f; W *= f; V = v; } else { U = W = V = 0; }
        const i = k & 15, j = (k - o) >> 4, even = (i & 1) === 0 && (j & 1) === 0;
        if (V > .8) { // it eats into the loose snow under it, the faster the more, and has to carry that along
          const e0 = er[k]; if (e0 > 0) { const sl = Math.sqrt(1 / N - 1), d = Math.min(e0, .020 * (V - .8) * dt * smooth(.52, .84, sl) * smooth(.0, .08, hn)); if (d > 0) { er[k] = e0 - d; b[k] -= d * BULK; dz[k] -= d * BULK; const n = H + d, f = H / n; U *= f; W *= f; H = n; moved = true; } }
          if (even && dz[k] < -.022 && dz[k] > -.2 && !(mark[k] & 1) && scars.length < 400) { mark[k] |= 1; const l = Math.hypot(U, W) || 1; scars.push({ x: x0 + i + .5 + jig(i, j) * 1.2, z: z0 + j + .5 + jig(j, i + 9) * 1.2, dx: U / l, dz: W / l, r: 1.5, dep: clamp(-dz[k] * .35, .016, .085), rim: 0, deb: .18, pack: .9, skid: .72 }); }
          still[k] = 0;
        } else if (V < .25) { // it has stopped: the pile settles and becomes ground
          const a = still[k] += dt; if (a > .25) { const d = Math.min(H, .7 * dt + H * dt * 2); H -= d; b[k] += d * PACK; dz[k] += d * PACK; dp[k] += d * PACK; er[k] += d * .2; moved = true; if (H < .004) { b[k] += H * PACK; dz[k] += H * PACK; dp[k] += H * PACK; H = 0; still[k] = 0; }
            if (even && dp[k] > .032 && !(mark[k] & 2) && scars.length < 400) { mark[k] |= 2; const gl = Math.hypot(X, Z) || 1; scars.push({ x: x0 + i + .5 + jig(i, j) * 1.2, z: z0 + j + .5 + jig(j, i + 9) * 1.2, dx: -X / gl, dz: -Z / gl, r: 1.65, dep: 0, rim: clamp(dp[k] * .32, .024, .13), deb: clamp(.55 + dp[k] * 1.4, .55, 1), pack: .45, skid: .2 }); } }
        }
        h[k] = H; u[k] = U * H; w[k] = W * H; if (H <= 0) continue; vol += H; area++; if (V > vm) vm = V; if (H > hm) hm = H; if (i < 2) edge |= 1; if (i > 13) edge |= 2; if (j < 2) edge |= 4; if (j > 13) edge |= 8;
      }
      this.vm[s] = vm; this.hm[s] = hm; this.edge[s] = edge; if (moved) this.dirty[s] = 1; if (hm > 0) this.rest[s] = 0; else this.rest[s]++; if (vm > top) top = vm;
    }
    this.stat.v = top; this.stat.vol = vol; this.stat.area = area;
  }
  // write the new bed into the ground everybody rides on
  commit(s) {
    const key = this.bz[s] * BX + this.bx[s], o = this.undo.get(key), q0 = s * N2; this.dirty[s] = 0; this.mods.add(key); this.each(key, (c, q) => { const d = this.dz[q0 + q]; if (d !== o.dz[q]) this.lay(o, c, q, d); });
  }
  // the moving layer at a point: how thick (straight down) and how fast. The answer is shared, copy what you keep
  at(x, z, o = this.got) {
     o.h = o.u = o.w = 0; if (!this.n) return o; const fx = x + this.T.ix - .5, fz = z + this.T.iz - .5, i0 = Math.floor(fx), j0 = Math.floor(fz), ax = fx - i0, az = fz - j0; let hu = 0, hw = 0, H = 0, X = 0, Z = 0, y = 0, on = 0;
    for (let q = 0; q < 4; q++) { const i = i0 + (q & 1), j = j0 + (q >> 1); if (i < 0 || j < 0 || i >= PW || j >= PH) continue; const s = this.map[(j >> 4) * BX + (i >> 4)]; if (s < 0 || !this.on[s]) continue; const f = (q & 1 ? ax : 1 - ax) * (q >> 1 ? az : 1 - az), k = s * N2 + (j & 15) * TS + (i & 15); H += f * this.h[k]; hu += f * this.u[k]; hw += f * this.w[k]; X += f * this.gx[k]; Z += f * this.gz[k]; y += f * this.b[k]; on += f; }
    if (H > EPS) { o.h = H; o.u = hu / H; o.w = hw / H; o.gx = X / on; o.gz = Z / on; o.y = y / on; } return o;
  }
  // how much of the pile at a point has come down since somebody was caught in it, m
  piled(x, z) { if (!this.used) return 0; const fx = x + this.T.ix - .5, fz = z + this.T.iz - .5, i0 = Math.floor(fx), j0 = Math.floor(fz), ax = fx - i0, az = fz - j0; let d = 0; for (let q = 0; q < 4; q++) { const i = i0 + (q & 1), j = j0 + (q >> 1); if (i < 0 || j < 0 || i >= PW || j >= PH) continue; const s = this.map[(j >> 4) * BX + (i >> 4)]; if (s >= 0) d += (q & 1 ? ax : 1 - ax) * (q >> 1 ? az : 1 - az) * this.dp[s * N2 + (j & 15) * TS + (i & 15)]; } return d; }
  // what there is to stand on at a place where the ground is h: the plates of a slab, and thick moving snow, which carries a board on its top
  deck(x, z, h) { const P = this.plates; if (P.n) h = P.height(x, z, h); if (this.n) { const o = this.at(x, z, this.d_); if (o.h > .05) h = Math.max(h, o.y + o.h * .92 * smooth(.05, .22, o.h)); } return h; }
  // which snow it is, on a plate: the same as before it broke
  lies(x, z, out) { const P = this.plates; if (!P.n) return; P.height(x, z, 0); const p = P.hit; if (!p) return; const A = p.A, k = (clamp(Math.floor(p.cz + z - p.z - A.z), 0, A.d - 1) * A.w + clamp(Math.floor(p.cx + x - p.x - A.x), 0, A.w - 1)) * 4; out.powder = A.sf[k + 1] / 255; out.ice = A.sf[k + 2] / 255; out.groom = A.sf[k] / 255; out.rock = false; }
  // The rider standing on it or in it. A plate and a thick stream carry him: he rides on moving ground, so his edges and his speed count against that (see carried). It rocks, and sooner or later it takes the legs away. True when that is the end of standing up
  push(S, dt) {
    const f = this.feel, P = this.plates, C = this.carry, n = S.n, sn = S.snow; if (S.t < .1) f.swept = 0; this.on_ = false; let o = this.at(S.p.x, S.p.z, this.p_ ||= { h: 0, u: 0, w: 0, gx: 0, gz: 0, y: 0 }), pl = null; if (P.n) { P.height(S.p.x, S.p.z, -1e9); pl = P.hit; } if (pl && (pl.fixed || this.plates.t < pl.go)) pl = null;
    if (pl && pl.id !== f.plate) { if (f.plate >= 0 && pl.disp > .5) { const j = clamp(Math.hypot(pl.lx, pl.lz) * 1.6 + pl.up, 0, .5); S.sketch = Math.max(S.sketch, .12 + j * .7); f.swept += j * .22; } f.plate = pl.id; } else if (!pl) f.plate = -1; if (pl && S.landT < dt * 1.5) pl.dmg += .45 * clamp(S.landImpact, 0, 1.4);
    const d = pl ? 0 : (o.h - .03) * n.y, vp = pl ? Math.hypot(pl.vx, pl.vz) : 0; if (!(d > 0) && !(vp > .02)) { f.d = damp(f.d, 0, 10, dt); f.v = f.a = 0; if (f.slab && !this.plates.busy) f.slab = 0; f.swept = Math.max(0, f.swept - dt * .7); if (f.in_ && (f.in_ -= dt) <= 0) { f.in_ = 0; if (f.v0 > 2.5) this.events.push({ type: 'slabOut', x: S.p.x, z: S.p.z }); f.v0 = 0; } return false; }
    const most = .55 + .75 * S.assist.lvl;
    if (pl) { // on a plate
      f.slab = 1; f.in_ = 1.6; f.v0 = Math.max(f.v0 || 0, vp); this.why = 'The slab took your feet away'; const dx = S.p.x - pl.x, dz = S.p.z - pl.z; C.set(pl.vx + pl.wy * dz, pl.vy, pl.vz - pl.wy * dx); this.on_ = true; f.d = damp(f.d, .06, 10, dt); f.v = vp; f.x = pl.vx; f.z = pl.vz; S.v.sub(C); const rel = Math.hypot(S.v.x, S.v.z), rock = Math.hypot(pl.lvx, pl.lvz) + Math.hypot(pl.lx, pl.lz) * 1.5; f.a = clamp(rock * .5);
      sn.deep *= .3; sn.hold *= 1 - .35 * smooth(.5, 4, vp); S.sketch = Math.max(S.sketch, clamp(.05 * smooth(.4, 3, vp) + rock * .16, 0, .3)); f.swept = Math.max(0, f.swept + (smooth(2.5, 9, vp) * (rel > 4 ? .12 : .34) + smooth(2.2, 1.1, pl.size) * smooth(2, 7, vp) * (rel > 6 ? .16 : .4) + rock * .22 - .12) / most * dt); return f.swept > 1; }
    const s = this.slot(Math.floor(S.p.x + this.T.ix) >> 4, Math.floor(S.p.z + this.T.iz) >> 4), slab = s >= 0 && this.slabT[s]; if (slab) { f.slab = 1; if (o.h > .12) { f.in_ = 1.6; f.v0 = Math.max(f.v0 || 0, Math.hypot(o.u, o.w)); } } else f.slab = 0; this.why = slab ? 'Caught in the avalanche' : 'Swept away by the sluff';
    _w.set(o.u, -(n.x * o.u + n.z * o.w) / Math.max(.2, n.y), o.w); f.v = _w.length(); f.x = o.u; f.z = o.w; f.d = damp(f.d, d, 25, dt); const deep = smooth(.10, .30, d); if (deep > 0) { C.copy(_w).multiplyScalar(deep * .8); this.on_ = true; S.v.sub(C); _w.sub(C); } _w.sub(S.v); _w.addScaledVector(n, -_w.dot(n)); const rel = _w.length(), al = rel > .01 ? Math.abs(_w.dot(S.r)) / rel : 0, ln = rel > .01 ? Math.abs(_w.dot(S.f)) / rel : 0;
    const area = (1.5 * al + .28 * ln) * Math.min(d, .12) * (1 - .6 * deep), a = Math.min((.5 * RHO * 1.2 * rel * rel + 3 * RHO * G * Math.min(d, .2)) * area / MASS, rel / dt * .8, 90); // m/s2. In a thick stream the board lies on top and only its edge is caught
    if (rel > .01) { _w.multiplyScalar(a * dt / rel); S.v.add(_w); S.lfv -= _w.dot(S.f) / .9; S.lrv -= _w.dot(S.r) / .9; } f.a = a / G;
    const k = smooth(.0, .14, d); sn.hold *= 1 - .85 * k; sn.brittle *= 1 - .6 * k; sn.skid *= 1 - .5 * k; S.sketch = Math.max(S.sketch, .32 * clamp(f.a + deep * .5 * smooth(2, 8, f.v)) * k);
    // Standing on it is like standing on a moving carpet of marbles. Who is clearly faster than it planes over the top and gets away. Who only goes along with it goes down within a second or two
    const fast = smooth(2.5, 7, Math.hypot(S.v.x, S.v.z)), over = (f.a + 1.25 * smooth(.12, .4, d) * smooth(2.5, 8, f.v) * (1 - .55 * fast)) * (slab ? 1 : .7) / most; f.swept = Math.max(0, f.swept + (over > .5 ? (over - .5) * 1.5 : (over - .5) * .9) * dt); return f.swept > 1;
  }
  // after the step on moving ground: what the ground did meanwhile
  carried(S, dt) { if (!this.on_) return; this.on_ = false; const C = this.carry; S.v.add(C); if (S.mode !== 'bail') { S.p.x += C.x * dt; S.p.z += C.z * dt; S.p.y += C.y * dt; } S.speed = S.v.length(); }
  // The ground for somebody lying in it: what has settled on top of them since does not lift them up, it buries them
  floor() { const S = this, T = this.T; if (this.dp) this.dp.fill(0); return this.under ||= Object.assign(Object.create(T), { height(x, z) { const y = S.bare(x, z); this.hit = T.hit; const b = y - S.piled(x, z); return S.plates.n ? S.plates.height(x, z, b, 1.5) : b; } }); }
  bare(x, z) { this.raw = true; const y = this.T.height(x, z); this.raw = false; return y; }
  // A body in the flow, h: time step. Each part is dragged along with the layer, which runs faster on top than at the bottom and so rolls it over. Big things work their way up in moving grains, bags the more so. When it stops it sets like concrete
  soak(rag, h) {
    const { X, V, nb } = rag, bag = rag.bag || 0, P = this.plates; if (P.n) for (let i = 0; i < nb; i++) { const k = i * 3, y = P.height(X[k], X[k + 2], -1e9, 1.5), p = P.hit; if (!p || p.fixed || X[k + 1] - HALF[i] > y + .12) continue; const g = 1 - Math.exp(-7 * h); V[k] += (p.vx - V[k]) * g; V[k + 2] += (p.vz - V[k + 2]) * g; rag.wet = Math.max(rag.wet || 0, .3); } // lying on a plate, it goes where the plate goes
    if (!this.n && !this.used) return;
    for (let i = 0; i < nb; i++) {
      const k = i * 3, o = this.at(X[k], X[k + 2]); if (P.n) { const y = P.height(X[k], X[k + 2], -1e9), q = P.hit; if (q && !q.fixed && q.size <= 1.5) { const b = this.bare(X[k], X[k + 2]); if (y - b > o.h) { o.h = y - b; o.u = q.vx; o.w = q.vz; o.y = b; o.gx = q.gx || 0; o.gz = q.gz || 0; } } } /* among small blocks one sinks as in the rest of it */ const pile = o.h > 0 ? 0 : this.piled(X[k], X[k + 2]); if (!(o.h > .02) && pile < .02) continue; const r = HALF[i];
      if (!(o.h > .02)) { const y = this.bare(X[k], X[k + 2]) + r - X[k + 1]; if (y > 0) { V[k + 1] += G * h * clamp(y / Math.max(r, .06)); const f = Math.exp(-45 * h); V[k] *= f; V[k + 1] *= f; V[k + 2] *= f; rag.W[k] *= f; rag.W[k + 1] *= f; rag.W[k + 2] *= f; } continue; }
      const up = X[k + 1] - o.y, in_ = clamp((o.h - up + r) / (2 * r)); if (in_ <= 0) continue; const sh = .55 + .9 * clamp(up / o.h), fx = o.u * sh, fz = o.w * sh, fy = (o.u * o.gx + o.w * o.gz) * sh, dx = fx - V[k], dy = fy - V[k + 1], dz = fz - V[k + 2], rel = Math.sqrt(dx * dx + dy * dy + dz * dz), sp = Math.hypot(o.u, o.w), g = 1 - Math.exp(-(.5 * RHO * 1.2 * CATCH[i] * rel + 2.2 + (sp < .6 ? 14 : 0)) * in_ * h);
      V[k] += dx * g; V[k + 1] += dy * g * .8; V[k + 2] += dz * g; V[k + 1] += G * in_ * h * (.2 + .38 * smooth(1, 5, sp) + (i < 3 ? 1.05 : .25) * bag * smooth(.1, 1.5, sp)); rag.wet = Math.max(rag.wet || 0, in_);
    }
  }
}
