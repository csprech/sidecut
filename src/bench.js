// RUN BENCHMARK: the same flight and the same ride every time, so that two machines, two quality levels or two versions of the game can be compared.
// The flight follows a fixed curve by the clock, not by the picture: a slow machine sees fewer pictures of the same film. The ride is a real one, with all the physics and all the snow it throws up. Its hands are written down beforehand, one line for every 64th of a second, and the physics gets whole steps of a 256th only, so it goes the same way to the last bit at 20 and at 240 pictures a second. (Such steps have no rounding: a fall more or less starts with one wrong digit at the far end.)
// Method after BlueprintBin's page on scripted flight benchmarks: a fixed route, warm-up apart, buffers that are there before the clock starts, every late picture with its place on the route.
import * as THREE from 'three'; import { GpuClock } from './gpuClock.js'; import { Rider, defaultSetup } from './physics.js'; import { CAMERA } from './camera.js'; import { locSpec } from './world.js'; import { clamp, lerp } from './util.js';

export const LATE = 1000 / 60, MAX = 65536, SECONDS = 18, WARM = 2.5, HZ = 256;
// fly: from which z on the hill to which. ride: where it starts, and how fast in m/s
export const COURSE = { mammoth: { fly: [900, -250], ride: { z: 520, v: 9 } }, aspen: { fly: [470, -260], ride: { z: 405, x: 10, v: 6 } }, thompson: { fly: [930, -250], ride: { z: 700, v: 9 } } };
const REST = () => ({ lx: 0, ly: 0, rx: 0, ry: 0, rt: 0, lt: 0, grab: false, alt: false, digital: false, sub: null });

// ---- numbers. a: times in ms, n: how many of them count
export function stats(a, n = a.length) {
  const s = []; for (let i = 0; i < n; i++) if (a[i] === a[i]) s.push(a[i]); n = s.length; if (!n) return null; s.sort((x, y) => x - y); let sum = 0, late = 0; for (const x of s) { sum += x; if (x > LATE + .05) late++; } const q = p => s[Math.min(n - 1, Math.floor(p * n))];
  return { n, fps: 1000 * n / sum, median: n & 1 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2, p95: q(.95), p99: q(.99), worst: s[n - 1], late };
}
// Two results of the same course. Each number has its own noise: what two runs of the same thing differ by, or 4 % if there is only one. Only what is clearly beyond that counts
export function compare(A, B) { // A, B: lists of results
  const mean = L => L.reduce((a, b) => a + b, 0) / L.length, get = (R, f) => R.map(f).filter(x => x !== null && x !== undefined), rows = [], add = (name, f, floor, share = .04) => { const a = get(A, f), b = get(B, f); if (!a.length || !b.length) return; const x = mean(a), y = mean(b), band = Math.max(floor, share * x, ...[a, b].map(L => L.length > 1 ? Math.max(...L) - Math.min(...L) : 0)), d = y - x; rows.push({ name, a: x, b: y, band, d, says: d > band ? 'worse' : d < -band ? 'better' : 'same' }); };
  add('time between pictures, median', r => r.all.pictures.median, .1); add('95 % are faster than', r => r.all.pictures.p95, .25); add('99 % are faster than', r => r.all.pictures.p99, .6, .08); add('graphics card, median', r => r.all.card?.median, .05); add('graphics card, 95 %', r => r.all.card?.p95, .15); add('main thread, median', r => r.all.main.median, .1); add('main thread, 95 %', r => r.all.main.p95, .25); add('pictures over 16.7 ms, per cent', r => r.all.pictures.late / r.all.pictures.n * 100, .3, .25);
  for (const id of Object.keys(A[0].places)) if (B[0].places[id]) for (const part of ['fly', 'ride']) add(`${id}, ${part === 'fly' ? 'flight' : 'ride'}, median`, r => r.places[id]?.[part]?.pictures.median, .15, .06);
  const main = rows.slice(0, 8), worse = main.filter(r => r.says === 'worse'), better = main.filter(r => r.says === 'better'), same = A[0].level === B[0].level && A[0].size === B[0].size && JSON.stringify(A[0].custom || {}) === JSON.stringify(B[0].custom || {});
  return { rows, verdict: worse.length && better.length ? 'MIXED' : worse.length ? 'SLOWER' : better.length ? 'FASTER' : 'NO DIFFERENCE', why: [...worse, ...better].map(r => `${r.name} ${r.a.toFixed(2)} to ${r.b.toFixed(2)}`).join(', '), warn: same ? '' : 'The two were not run at the same level and size.' };
}
// what each level would cost on this machine, told from the level that was run. whole: the prices in savings.js
export function advise(res, whole, levels, goal = LATE) {
  const [W, H] = (res.screen || '1920x1080').split('x'), px = W * H / 2073600, i = levels.indexOf(res.level), of = (w, j) => whole[w].fix[j] + whole[w].pix[j] * px, L = levels.map((level, j) => { const card = res.all.card ? res.all.card.p95 * of('card', j) / of('card', i) : null, main = res.all.main.p95 * of('main', j) / of('main', i); return { level, card, main, fits: Math.max(card ?? 0, main) < goal * .88 }; }), best = [...L].reverse().find(x => x.fits); return { levels: L, best: best?.level || levels[0], enough: !!best };
}

// ---- the course
const at = (T, z) => T.pathX[clamp(Math.round(z + 1024), 0, 2047)];
// a point every fifteen metres, over a ground that is smoothed first: low over the snow, up, and down again
export function route(T, [a, b]) {
  const n = Math.round(Math.abs(a - b) / 15), X = [], Y = [], Z = []; for (let i = 0; i <= n; i++) { const k = i / n, z = lerp(a, b, k), x = clamp(at(T, z) + 13 * Math.sin(k * 11), -470, 470); X.push(x); Z.push(z); Y.push(T.height(x, z)); } const G = [...Y]; for (let r = 0; r < 4; r++) { const o = [...Y]; for (let i = 1; i < n; i++) Y[i] = (o[i - 1] + 2 * o[i] + o[i + 1]) / 4; }
  return new THREE.CatmullRomCurve3(X.map((x, i) => new THREE.Vector3(x, Math.max(Y[i], G[i]) + 4 + 4.5 * (1 - Math.cos(i / n * 14)), Z[i])));
}
// down the run in wide turns, a hop now and then, slowing when it gets fast
export function hands(R, T, t, I = REST()) {
  const z = R.p.z - 15, want = clamp(Math.atan2(at(T, z) + 6 * Math.sin(z / 17) - R.p.x, 15), -1, 1), a = R.speed > 1 ? Math.atan2(R.v.x, -R.v.z) : Math.atan2(R.f.x, -R.f.z), k = t % 4.6; I.lx = I.ly = I.rt = I.lt = 0;
  if (R.mode === 'ground') { I.lx = Math.round(clamp((want - a) * 1.8, -1, 1) * 200) / 200; if (R.speed > 13) I.lt = Math.round(clamp((R.speed - 13) * .3) * 200) / 200; if (R.speed < 1) I.ly = 1; if (k > 3.2 && k < 3.9) I.rt = .9; } else if (R.mode === 'air' && R.tLand < .15) I.rt = .6; return I;
}
// rides it once without pictures and writes the hands down. Beside a spot where that ends in a fall it takes the next one
export function rehearse(T, like, C, secs) {
  const n = Math.ceil(secs * HZ / 4); let best = null, tries = 0; for (const dx of [0, 3, -3, 6, -6, 10, -10, 15, -15]) { tries++; const R = new Rider(T); Object.assign(R.setup, like?.setup); if (like) R.assist = like.assist; const x = at(T, C.z) + (C.x || 0) + dx, H = new Float32Array(n * 4), P = new Float32Array(n * 2 + 2), I = REST(); R.reset(x, C.z); R.v.copy(R.f).multiplyScalar(C.v); let i = 0; for (; i < n && R.mode !== 'bail'; i++) { hands(R, T, i * 4 / HZ, I); H.set([I.lx, I.ly, I.rt, I.lt], i * 4); hold(I, H, i); P.set([R.p.x, R.p.z], i * 2); R.step(I, 4 / HZ); R.events.length = 0; } if (!best || i > best.n) { P.set([R.p.x, R.p.z], i * 2); best = { x, z: C.z, v: C.v, H, P, n: i, ok: i >= n, tries }; } if (best.ok) break; } return best;
}
// where the rehearsal was after so many steps of the physics
export const spot = (W, s) => { const i = Math.min(W.n, s >> 2), j = Math.min(W.n, i + 1), k = (s & 3) / 4; return [0, 1].map(q => lerp(W.P[i * 2 + q], W.P[j * 2 + q], k)); };
// the hands for the physics steps from a to b, in the form the game takes from a controller that is read more often than pictures are drawn
export function slice(H, a, b) { const L = [], n = b - a; for (let i = a; i < b;) { const c = Math.min(H.length / 4 - 1, i >> 2), e = Math.min(b, (c + 1) * 4 > i ? (c + 1) * 4 : b); L.push(hold({ k: share(e - i, n) }, H, c)); i = e; } return L; }
const hold = (I, H, c) => { I.lx = H[c * 4]; I.ly = H[c * 4 + 1]; I.rt = H[c * 4 + 2]; I.lt = H[c * 4 + 3]; return I; };
// m of n steps as a share that gives exactly m steps when it is multiplied with their time again
const share = (m, n) => { let k = m / n; for (const d of [0, 1, -1, 2, -2]) { const q = k * (1 + d * 2.3e-16); if (n / HZ * q === m / HZ) return q; } return k; };

export class Bench {
  constructor(app) { this.app = app; this.g = app.game; const e = this.g.e; this.clock = e.clock || new GpuClock(e.r.getContext()); for (const k of ['I', 'C', 'S', 'G']) this[k] = new Float32Array(MAX); this.n = 0; this.stopped = false; this.look = new THREE.Vector3(); this.tasks = []; }
  stop() { this.stopped = true; }
  // places: which mountains, secs: of each flight and each ride. say(text): once a second
  async run({ places = Object.keys(COURSE), secs = SECONDS, say = () => {} } = {}) {
    const { app, g } = this, o = app.opt, e = g.e, keep = { assist: o.assist, help: o.help, slides: o.slides, weather: o.weather, view: o.view, setup: o.setup }, eyes = g.cam.set, hide = () => { if (document.hidden) this.hidden = true; }, eye = typeof PerformanceObserver === 'undefined' ? null : new PerformanceObserver(l => { if (this.on) for (const t of l.getEntries()) this.tasks.push(t.duration); }), out = { v: 1, at: new Date().toISOString(), level: o.gfx.preset, custom: { ...(o.gfx.custom || {}) }, seconds: secs, places: {}, curve: [] }, all = { I: [], C: [], G: [] };
    try { eye?.observe({ type: 'longtask' }); } catch { } document.addEventListener('visibilitychange', hide); const got = this.clock.got, every = this.clock.every; this.clock.every = 1;
    try {
      // everybody rides with the same board, the same help, the same camera and the weather the place is known for
      Object.assign(o, { assist: 'chill', help: { spin: 'same', rail: 'same' }, slides: 'off', weather: 'place', view: 0, setup: { ...o.setup } }); g.cam.set = { ...CAMERA }; for (const k of ['goofy', 'flex', 'sidecut', 'edge', 'wax', 'angF', 'angB']) o.setup[k] = defaultSetup[k];
      for (const id of places) {
        const t0 = performance.now(); await app.load(locSpec(id)); if (this.stopped) break; const P = out.places[id] = { load: Math.round(performance.now() - t0) }; app.pace?.rest(); g.cam.view = 0; const T = g.T, C = COURSE[id] || { fly: [900, -250], ride: { z: 520, v: 9 } }, curve = route(T, C.fly), len = Math.abs(C.fly[0] - C.fly[1]), I = REST(), name = g.spec.name;
        // the flight. The first seconds go over the start of it and do not count; meanwhile the light from the snow settles, which otherwise takes a quarter of a minute
        const cam = e.cam, A = new THREE.Vector3(), fly = (t, dt) => { const k = clamp(t / secs), q = Math.max(0, k); curve.getPoint(q, cam.position); curve.getPoint(Math.min(1, q + .02), A); if (q > .97) { A.copy(cam.position); A.z += Math.sign(C.fly[1] - C.fly[0]); } const yaw = Math.atan2(A.x - cam.position.x, cam.position.z - A.z) + .5 * Math.sin(q * 15), pitch = -.16 - .10 * Math.sin(q * 9); cam.up.set(0, 1, 0); this.look.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).add(cam.position); cam.lookAt(this.look); g.focus.copy(cam.position).addScaledVector(A.copy(this.look).sub(cam.position), 6); g.frame(dt, I); return q * len; };
        app.hud.show(false); g.mode = 'bench'; cam.fov = 62; cam.near = .12; cam.updateProjectionMatrix(); e.cut = true; const rest = g.ground.rest; g.ground.rest = 1; const F = await this.part(secs, fly, t => say(name, 'Flight', t), () => { g.ground.rest = rest; }, () => g.ground.field ? g.ground.field.frame > 150 : true); if (!F) break;
        // the ride
        g.mode = 'ride'; app.hud.show(true); g.drop({ x: at(T, C.ride.z), z: C.ride.z, v: C.ride.v }); const W = rehearse(T, g.rider, C.ride, secs); g.drop(W); let done = 0; const still = 1e-7, ride = (t, dt) => { const b = Math.min(W.n * 4, Math.floor(Math.max(0, t) * HZ)), n = b - done; g.late = 0; I.sub = n > 0 ? slice(W.H, done, b) : null; if (n > 0) Object.assign(I, { lx: I.sub.at(-1).lx, rt: I.sub.at(-1).rt }); g.frame(n > 0 ? n / HZ : still, I); done = b; app.hud.update(dt, I); return C.ride.z - g.rider.p.z; }; // before the clock starts the rider stands at the top as if time had stopped
        const D = await this.part(secs, ride, t => say(name, 'Ride', t)); if (!D) break; { const q = spot(W, done); P.drift = +Math.hypot(g.rider.p.x - q[0], g.rider.p.z - q[1]).toFixed(3); } P.clean = W.ok && g.rider.mode !== 'bail'; for (const [k, p] of [['fly', F], ['ride', D]]) { P[k] = p.sum; out.curve.push(...p.curve.map(c => [id, k, ...c])); for (const x of ['I', 'C', 'G']) all[x].push(...p[x]); }
      }
    } finally { Object.assign(o, keep); g.cam.set = eyes; this.clock.every = every; this.clock.got = got; eye?.disconnect(); document.removeEventListener('visibilitychange', hide); app.hud.show(false); }
    if (this.stopped) return null; const t = this.tasks; Object.assign(out, { size: `${e.w}x${e.h}`, screen: `${e.W}x${e.H}`, card: app.gpuName, hz: app.pace?.gov.refresh.hz || 0, hidden: !!this.hidden, full: !!this.full, tasks: { n: t.length, ms: Math.round(t.reduce((a, b) => a + b, 0)), worst: Math.round(Math.max(0, ...t)) }, all: { pictures: stats(all.I), card: stats(all.G), main: stats(all.C) } }); return out;
  }
  // one flight or one ride: warm-up, then `secs` seconds in which nothing is written but numbers
  part(secs, draw, say, begin, ready = () => true) {
    const c = this.clock, { I, C, S, G } = this; this.n = 0; G.fill(NaN); let base = 0; c.got = (ms, n) => { const i = n - base; if (base && i >= 0 && i < MAX) G[i] = ms; };
    return new Promise((done, fail) => {
      let last = 0, t = -WARM, sec = -9, extra = 0; const loop = now => {
        if (this.stopped) { done(null); return; } try {
          const el = last ? now - last : 0; last = now; t += el / 1000; if (!this.on && t >= 0) { if (!ready() && (extra += el) < 6000) t = -1e-3; else { begin?.(); begin = null; this.on = true; t = 0; base = c.n + 1; } } else if (this.on) { I[this.n - 1] = el; if (this.n >= MAX) this.full = true; } // an interval belongs to the picture that filled it
          if (this.on && (t >= secs || this.n >= MAX)) { this.on = false; const n = this.n; let k = 0; const end = () => { c.read(); if (c.open.length && k++ < 40) setTimeout(end, 12); else done(this.sum(n, secs)); }; end(); return; } // the last answers of the card's clock are still on their way
          const a = performance.now(); c.begin(); const s = draw(t, el / 1000); c.end(); if (this.on) { const i = this.n++; C[i] = performance.now() - a; S[i] = s; I[i] = NaN; } if (Math.floor(t) !== sec) { sec = Math.floor(t); say(Math.max(0, Math.ceil(secs - t))); } if (this.app.input?.poll) { const p = this.app.input; p.poll(el / 1000); if (p.take('menu') || p.take('b')) this.stop(); } requestAnimationFrame(loop); } catch (e) { this.on = false; fail(e); }
      }; requestAnimationFrame(loop);
    });
  }
  sum(n, secs) {
    const { I, C, S, G } = this, late = [], curve = [], B = 60; let t = 0, b = []; for (let i = 0; i < n; i++) { if (I[i] > LATE + .05) late.push([+S[i].toFixed(1), +I[i].toFixed(1), +C[i].toFixed(1), G[i] === G[i] ? +G[i].toFixed(1) : null]); if (I[i] === I[i]) { t += I[i]; b.push(I[i]); } if (t > (curve.length + 1) * secs * 1000 / B || i === n - 1) { const q = stats(b); if (q) curve.push([+S[i].toFixed(0), +q.median.toFixed(2), +q.worst.toFixed(1)]); b = []; } }
    const total = late.length; late.sort((x, y) => y[1] - x[1]); const cut = a => Array.from(a.subarray(0, n)).filter(x => x === x); return { sum: { pictures: stats(I, n), main: stats(C, n), card: stats(G, n), lateAt: late.slice(0, 40).sort((x, y) => x[0] - y[0]), lateMore: Math.max(0, total - 40) }, curve, I: cut(I), C: cut(C), G: cut(G) };
  }
}
