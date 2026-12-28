// The replay as a film. Where every picture is taken from is worked out once from the recorded ride and written down, so slow motion, scrubbing and single pictures always show the same film, and the camera moves as slowly as the rider does.
import { obscured } from './solid.js';
import { Vector3 as V3, Quaternion, PerspectiveCamera } from 'three';
import { clamp, lerp, smooth, noise } from './util.js'; import { FollowCam, VIEWS } from './camera.js'; import { at } from './pose.js';
export const SHOTS = ['Tripod', 'Follow', 'Filmer', 'Drone', 'Heli', 'Helmet', 'Orbit'];
const a = new V3(), b = new V3(), UP = new V3(0, 1, 0);
// weights of four recorded pictures at tau, tb, tc, td for a moment k of the way from b to c: a smooth curve through all of them, whatever the frame rate they were recorded at. Straight lines between them turn corners you can see in slow motion.
export function weights(ta, tb, tc, td, k, w) {
  const h = tc - tb, h1 = tb - ta, h3 = td - tc, u = k * k, v = u * k, p = h1 > 1e-6 ? h / h1 : 0, q = h3 > 1e-6 ? h / h3 : 0, r = h1 > 1e-6 ? h1 / (h1 + h) : 1, s = h3 > 1e-6 ? h3 / (h3 + h) : 1, m = v - 2 * u + k, n = v - u, hb = 2 * v - 3 * u + 1, i = p * (1 - r), j = q * (1 - s);
  w[0] = -m * i; w[1] = hb + m * (i - r) - n * s; w[2] = 1 - hb + m * r + n * (s - j); w[3] = n * j; return w;
}
export class Film {
  // clip: { n, t(i) seconds, row(i) the pose with the state of the ride behind it, s where that begins, modes, wall(i) }
  constructor(T, clip, o = {}) {
    this.T = T; this.clip = clip; this.o = o; const n = this.n = clip.n, F = k => new Float32Array(n * k); this.t = new Float64Array(n); this.c = F(3); this.v = F(3); this.camF = F(3); this.airH = F(1); this.mode = []; this.cut = new Uint8Array(n); this.end = 0; this.w = [0, 1, 0, 0]; this.i = 0; this.views = {}; this.live = null;
    const s = clip.s, off = new V3(), t0 = clip.t(0); for (let i = 0; i < n; i++) {
      const r = clip.row(i), m = this.mode[i] = clip.modes[r[s]]; this.t[i] = clip.t(i) - t0; this.airH[i] = r[s + 30]; const P = at(r, 'pelvis', a); // the camera films the body, not the board: in a turn the board goes out from under it
      if (m === 'ground') off.lerp(b.set(P.x - r[s + 1], 0, P.z - r[s + 3]), .2); else off.multiplyScalar(.9); const c = m === 'bail' ? P : b.set(r[s + 1] + off.x * .8, r[s + 2], r[s + 3] + off.z * .8); this.c.set([c.x, c.y, c.z], i * 3); this.v.set([r[s + 4], r[s + 5], r[s + 6]], i * 3); this.camF.set([r[s + 27], r[s + 28], r[s + 29]], i * 3);
      if (i) { const j = i * 3, dt = Math.max(1e-3, this.t[i] - this.t[i - 1]), d = Math.hypot(this.c[j] - this.c[j - 3], this.c[j + 1] - this.c[j - 2], this.c[j + 2] - this.c[j - 1]); if (d > 1.2 + dt * 45) { this.cut[i] = 1; } else if (m === 'bail') for (let k = 0; k < 3; k++) this.v[j + k] = (this.c[j + k] - this.c[j + k - 3]) / dt; } else this.cut[0] = 1;
    }
    for (let q = 0; q < 2; q++) { const H = this.airH.slice(); for (let i = 0; i < n; i++) { let s = H[i], w = 1; for (const d of [-1, 1]) for (let k = 1, j = i; k < 6 && j + d >= 0 && j + d < n && !this.cut[d > 0 ? j + 1 : j]; k++) { j += d; s += H[j]; w++; } this.airH[i] = s / w; } } // the height over the snow jumps at a lip, the hands on the camera do not
    this.end = this.t[n - 1]; this.cuts();
  }
  // the picture before moment t, and the weights of the four round it
  seek(t) { const T = this.t; let i = this.i; if (!(T[i] <= t) || !(T[i + 8] > t)) { let lo = 0, hi = this.n - 1; while (hi - lo > 1) { const m = lo + hi >> 1; if (T[m] <= t) lo = m; else hi = m; } i = lo; } while (i < this.n - 2 && T[i + 1] <= t) i++; this.i = i; let k = clamp((t - T[i]) / Math.max(1e-6, T[i + 1] - T[i])); const e = this.at = [i && !this.cut[i] ? i - 1 : i, i, i + 1, i + 2 < this.n && !this.cut[i + 2] ? i + 2 : i + 1]; if (this.cut[i + 1]) { k = 0; e[2] = e[3] = i; } this.k = k; weights(T[e[0]], T[i], T[e[2]] || T[i + 1], T[e[3]], k, this.w); return this; }
  mix(A, m, out, o = 0) { const [p, q, r, s] = this.at, w = this.w; for (let k = 0; k < m; k++) out[k] = A[p * m + k] * w[0] + A[q * m + k] * w[1] + A[r * m + k] * w[2] + A[s * m + k] * w[3]; return out; }
  blend(len, out) {
    const [p, q, r, s] = this.at.map(this.clip.row), w = this.w;
    for (let k = 0; k < len; k++) out[k] = p[k]*w[0] + q[k]*w[1] + r[k]*w[2] + s[k]*w[3];
    // A hand can change direction twice during a grab. Estimate each Hermite
    // tangent over five frames when the whole interval is evenly sampled air.
    // Keep the four-frame curve across cuts, landings and dropped frames.
    const i = this.i, t = this.k, dt = this.t[i+1] - this.t[i];
    if (!t || i < 2 || i+3 >= this.n || dt < 1e-6) return out;
    for (let j = i-2; j <= i+3; j++) {
      if (this.mode[j] !== 'air' || j > i-2 && (this.cut[j] || Math.abs(this.t[j]-this.t[j-1]-dt) > .001*dt)) return out;
    }
    const before = this.clip.row(i-2), after = this.clip.row(i+3);
    const left = t*(1-t)*(1-t)/12, right = t*t*(1-t)/12;
    for (let k = 0; k < len; k++) {
      out[k] += left*(before[k]-2*p[k]+2*r[k]-s[k]) + right*(after[k]-2*s[k]+2*q[k]-p[k]);
    }
    return out;
  }
  pos(t, out) { const T = this.t; let lo = 0, hi = this.n - 1; t = clamp(t, 0, this.end); while (hi - lo > 1) { const m = lo + hi >> 1; if (T[m] <= t) lo = m; else hi = m; } const k = this.cut[hi] ? 0 : clamp((t - T[lo]) / Math.max(1e-6, T[hi] - T[lo])), C = this.c; this.pi = lo; this.ph = lerp(this.airH[lo], this.airH[hi], k); return out.set(lerp(C[lo * 3], C[hi * 3], k), lerp(C[lo * 3 + 1], C[hi * 3 + 1], k), lerp(C[lo * 3 + 2], C[hi * 3 + 2], k)); }

  // ---- somebody rides along with the camera: the whole clip is filmed once with the same follow camera as in the game
  ride(name) {
    const K = this.views[name]; if (K) return K; const n = this.n, o = this.o, cam = new PerspectiveCamera(60, 16 / 9, .1, 100), C = new FollowCam(cam), L = this.views[name] = { p: new Float32Array(n * 3), q: new Float32Array(n * 4), f: new Float32Array(n) }, S = { c: new V3(), v: new V3(), camF: new V3(), headP: new V3(), headF: new V3(), headU: new V3() }, s = this.clip.s, T = this.t, neck = new V3(); C.view = Math.max(0, VIEWS.findIndex(v => v.name === name)); if (o.cam) C.set = o.cam; C.fovK = o.fov || 1; C.t = 40; let q0 = null;
    for (let i = 0; i < n; i++) {
      const r = this.clip.row(i), m = this.mode[i], j = i * 3, dt = i ? T[i] - T[i - 1] : 1 / 60; if (this.cut[i]) C.snap = true; S.c.fromArray(this.c, j); S.v.fromArray(this.v, j); S.camF.fromArray(this.camF, j); at(r, 'neck', neck); at(r, 'crown', S.headP); at(r, 'headF', S.headF); S.headU.copy(S.headP).sub(neck).normalize(); S.headP.lerp(neck, .45);
      Object.assign(S, { mode: m === 'bail' ? 'ground' : m === 'sled' && r[s + 30] > .15 ? 'air' : m, airH: r[s + 30], speed: m === 'bail' ? S.v.length() : r[s + 26], sideK: m === 'sled' ? 0 : o.goofy ? -1 : 1, far: m === 'sled' ? 1.3 : m === 'foot' ? .8 : 1, wall: m === 'air' && !!this.clip.wall?.(i) }); if (i && r[s + 22] < this.clip.row(i - 1)[s + 22] && !this.cut[i]) C.hit(r[s + 23] * 9);
      C.update(S, this.T, dt); L.p.set([cam.position.x, cam.position.y, cam.position.z], j); const q = cam.quaternion; if (q0 && q0.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); q0 = (q0 || new Quaternion()).copy(q); L.q.set([q.x, q.y, q.z, q.w], i * 4); L.f[i] = cam.fov;
    } return L;
  }
  // ---- long-lens camera from a helicopter paralleling the face: heavy, gyro-stabilised, 120 to 160 m out on a telephoto lens
  aerial() {
    const K = this.views.Heli; if (K) return K; const n = this.n, T = this.t, L = this.views.Heli = { p: new Float32Array(n * 3), q: new Float32Array(n * 4), f: new Float32Array(n) };
    const cam = new PerspectiveCamera(12, 16 / 9, .1, 4000), P = new V3(), A = new V3(), D = new V3(), S = new Float32Array(n * 3), W = new Float32Array(n * 3);
    // heavy low-pass of the rider's path so the machine flies a broad, inertial arc rather than mirroring turns
    for (let i = 0; i < n; i++) {
      let sx = 0, sy = 0, sz = 0, sw = 0, dx = 0, dz = 0;
      for (let j = Math.max(0, i - 70); j <= Math.min(n - 1, i + 70); j++) {
        if (Math.abs(T[j] - T[i]) > 1.4) continue; const dt0 = (T[j] - T[i]) / .75, w = Math.exp(-dt0 * dt0);
        sx += this.c[j * 3] * w; sy += this.c[j * 3 + 1] * w; sz += this.c[j * 3 + 2] * w; sw += w;
        dx += this.camF[j * 3] * w; dz += this.camF[j * 3 + 2] * w;
      }
      S[i * 3] = sx / sw; S[i * 3 + 1] = sy / sw; S[i * 3 + 2] = sz / sw;
      const dl = Math.hypot(dx, dz) || 1; W[i * 3] = dx / dl; W[i * 3 + 2] = dz / dl;
    }
    // pick the open, sunlit side across the clip so the mountain wall sits behind the rider
    let bestSd = 1, bestScore = -1e9; const sun = this.o.sun;
    for (const sd of [-1, 1]) {
      let sc = 0; for (let i = 0; i < n; i += Math.max(1, n >> 4)) {
        const rx = -W[i * 3 + 2] * sd, rz = W[i * 3] * sd, px = S[i * 3] + rx * 125 + W[i * 3] * 38, pz = S[i * 3 + 2] + rz * 125 + W[i * 3 + 2] * 38;
        const g = this.T.height(px, pz), y = Math.max(g + 26, S[i * 3 + 1] + 42);
        sc += (y - g) * .04 + (this.clear(P.set(px, y, pz), A.set(this.c[i * 3], this.c[i * 3 + 1], this.c[i * 3 + 2])) ? 3 : -4);
        if (sun) sc -= Math.max(0, -(rx * sun.x + rz * sun.z)) * 1.5;
      }
      if (sc > bestScore) { bestScore = sc; bestSd = sd; }
    }
    let q0 = null, curP = null, curA = null, curF = 11;
    for (let i = 0; i < n; i++) {
      const dt = i ? Math.max(.001, T[i] - T[i - 1]) : 1 / 60, u = n > 1 ? i / (n - 1) : 0, t = T[i];
      const fx = W[i * 3], fz = W[i * 3 + 2], rx = -fz * bestSd, rz = fx * bestSd;
      const sweep = lerp(46, -24, u), out = lerp(122, 146, Math.sin(u * Math.PI)), px = S[i * 3] + rx * out + fx * sweep, pz = S[i * 3 + 2] + rz * out + fz * sweep;
      const g = this.T.height(px, pz), py = Math.max(g + 24, S[i * 3 + 1] + lerp(48, 34, u));
      P.set(px, py, pz); A.set(lerp(this.c[i * 3], S[i * 3], .18), lerp(this.c[i * 3 + 1], S[i * 3 + 1], .18) + .08, lerp(this.c[i * 3 + 2], S[i * 3 + 2], .18));
      if (!curP || this.cut[i]) { curP = P.clone(); curA = A.clone(); } else { const kp = 1 - Math.exp(-dt * 1.6), ka = 1 - Math.exp(-dt * 7.5); curP.lerp(P, kp); curA.lerp(A, ka); }
      curP.y = Math.max(curP.y, this.T.height(curP.x, curP.z) + 18);
      const dist = Math.max(25, curP.distanceTo(curA)), span = 9.5 + Math.min(8, this.airH[i]) * .55, wantF = clamp(2 * Math.atan(span / (2 * dist)) * 57.3, 6.2, 18);
      curF = !i || this.cut[i] ? wantF : lerp(curF, wantF, 1 - Math.exp(-dt * 2.2));
      const dr = dist * .0006 * (this.o.cam?.shake ?? 1);
      D.set(curA.x + noise(t * .37, 4.1) * dr, curA.y + noise(t * .41, 9.7) * dr, curA.z + noise(t * .33, 15.3) * dr);
      cam.position.copy(curP); cam.up.copy(UP); cam.lookAt(D);
      L.p.set([curP.x, curP.y, curP.z], i * 3); const q = cam.quaternion; if (q0 && q0.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); q0 = (q0 || new Quaternion()).copy(q);
      L.q.set([q.x, q.y, q.z, q.w], i * 4); L.f[i] = curF;
    } return L;
  }

  // ---- cameras on a tripod beside the run
  // cut the clip into shots: one for every jump and rail, with the run-in and the way out, and the riding between them in pieces
  cuts() {
    const { t: T, mode: M, n } = this, keys = []; this.keys = keys; const seg = []; let s0 = 0; for (let i = 1; i <= n; i++) if (i === n || this.cut[i]) { seg.push([T[s0], T[i - 1], keys.length]); for (let j = s0; j < i;) { let e = j; while (e + 1 < i && M[e + 1] === M[j]) e++; const d = T[e] - T[j], m = M[j]; if (m === 'rail' && d > .12 || m === 'air' && d > .38) { const p = keys.at(-1); if (p && p.seg === seg.length - 1 && T[j] - p.b < .8) { p.b = T[e]; if (m === 'rail') p.rail = true; } else keys.push({ a: T[j], b: T[e], rail: m === 'rail', seg: seg.length - 1 }); } j = e + 1; } s0 = i; }
    const out = this.shots = []; seg.forEach(([t0, t1], g) => {
      const W = keys.filter(k => k.seg === g).map(k => ({ a: Math.max(t0, k.a - (k.rail ? 1.1 : lerp(1.1, 1.7, clamp(k.b - k.a)))), b: Math.min(t1, k.b + (k.rail ? .8 : 1.1)), key: k })); for (let i = 1; i < W.length; i++) if (W[i].a < W[i - 1].b + .01) { const m = (W[i - 1].key.b + W[i].key.a) / 2; W[i - 1].b = Math.min(W[i - 1].b, m); W[i].a = Math.max(W[i].a, W[i - 1].b); }
      const fill = (x, y, p, q) => { const d = y - x; if (d < 1e-3) return; if (d < 2 && (p || q)) { if (p && (!q || p.b - p.a < q.b - q.a)) p.b = y; else if (q) q.a = x; return; } const c = Math.max(1, Math.round(d / 4.6)); for (let i = 0; i < c; i++) L.push({ a: x + d * i / c, b: x + d * (i + 1) / c }); }, L = []; let x = t0; W.forEach((w, i) => { fill(x, w.a, W[i - 1], w); L.push(w); x = w.b; }); fill(x, t1, W.at(-1), null); L.sort((p, q) => p.a - q.a); out.push(...L);
    }); if (!out.length) out.push({ a: 0, b: this.end }); const near = i => [i + 1, i - 1].map(j => out[j]).find(s => s?.p)?.side || 0;
    out.forEach((s, i) => { if (s.key) this.place(s, near(i)); }); const lost = (s, u) => !this.clear(s.p, this.pos(u, a));
    for (let i = 0; i < out.length; i++) { // two cameras see more than one: hand over just before a jump, a roll or a tree gets in between, and as soon as he comes out
      const s = out[i], q = out[i - 1]; if (!s.p) this.place(s, near(i)); if (s.key || i) { let u = s.a; const e = s.key ? s.key.a - .1 : s.b - 1; while (u < e && lost(s, u)) u += .1; if (u > s.a + .15 && q && Math.abs(q.b - s.a) < .01 && !lost(q, s.a + .1)) s.a = q.b = u; }
      let g = 0; for (let u = Math.max(s.a + .9, s.key && !s.key.rail ? s.key.a + .3 : 0); u < s.b; u += .1) { g = lost(s, u) ? g + 1 : 0; if (g < 3) continue; const n = out[i + 1], v = u - .3; if (n && !n.key && n.a - v < 1.2 && Math.abs(n.a - s.b) < .01) n.a = v; else if (s.b - v > .8) out.splice(i + 1, 0, { a: v, b: s.b }); else break; s.b = v; if (!s.key) this.place(s, s.side); break; }
    }
  }
  shot(t) { const S = this.shots; let i = S.length - 1; while (i > 0 && S[i].a > t) i--; return S[i]; }
  way(t, out) { this.pos(t + .15, out); const x = out.x, z = out.z; this.pos(t - .15, out); out.set(x - out.x, 0, z - out.z); if (out.length() < .25) { const j = this.pi * 3; out.set(this.camF[j], 0, this.camF[j + 2]); } return out.normalize(); }
  // nothing between the lens and the rider: snow, a kicker, or a tree
  clear(p, c) { const T = this.T, d = Math.hypot(c.x - p.x, c.z - p.z), n = clamp(Math.ceil(d / 1.8), 3, 14); for (let i = 1; i < n; i++) { const k = i / n, x = lerp(p.x, c.x, k), y = lerp(p.y, c.y + .1, k), z = lerp(p.z, c.z, k); if (y < T.height(x, z) + .1) return false; } if (obscured(T,p,c)) return false; if (!T.treesNear) return true; let ok = true; const m = Math.max(1, Math.ceil(d / 6)); for (let i = 0; i <= m && ok; i++) { const k = i / m, x = lerp(p.x, c.x, k), z = lerp(p.z, c.z, k); T.treesNear(x, z, e => { if (!ok) return; const u = clamp(((e.x - p.x) * (c.x - p.x) + (e.z - p.z) * (c.z - p.z)) / (d * d || 1)), y = lerp(p.y, c.y, u), r = Math.min(3, .3 + e.s * .2) * clamp((e.y + e.s - y) / (e.s * .7)); if (r > 0 && Math.hypot(lerp(p.x, c.x, u) - e.x, lerp(p.z, c.z, u) - e.z) < r) ok = false; }); } return ok; }
  // where would somebody stand who knows this jump? Try the places beside it and take the one that sees the whole thing: the lip, the flight from the side and a little from below, and the landing
  place(s, side0) {
    const T = this.T, key = s.key, L = s.b - s.a, A = new V3(), B = new V3(), P = new V3(), W = new V3(), N = Math.round(clamp(L / .22, 6, 24)), S = []; for (let i = 0; i <= N; i++) { const t = lerp(s.a, s.b, i / N), c = this.pos(t, new V3()), j = this.pi * 3; S.push({ t, c, v: new V3().fromArray(this.v, j), d: this.way(t, new V3()), k: key ? t > key.a - .35 && t < key.b + .35 ? 1.8 : .8 : 1 }); }
    const face = (this.o.goofy ? -1 : 1) * (this.clip.row(this.pos(key ? key.a : lerp(s.a, s.b, .6), A) && this.pi)[this.clip.s + 31] < 0 ? -1 : 1), sun = this.o.sun; // the side his chest is turned to
    const span = key ? this.pos(key.a, A).distanceTo(this.pos(key.b, B)) : 0, big = clamp(span / 22), refs = key ? [key.a - .1, lerp(key.a, key.b, .45), lerp(key.a, key.b, .8), key.b + .35] : [.45, .62, .8].map(k => lerp(s.a, s.b, k)), offs = key ? key.rail ? [3.4, 4.6, 6.5] : [lerp(3.6, 7, big), lerp(5, 11, big), lerp(7, 16, big), lerp(10, 22, big)] : [3.4, 5, 7.5, 11]; let best = null;
    for (const t of refs) { this.pos(t, A); this.way(t, W); for (const sd of [-1, 1]) for (const o of offs) for (const h of [.55, 1.5, 3.6]) {
      P.set(A.x - W.z * sd * o, 0, A.z + W.x * sd * o); const g = T.height(P.x, P.z); P.y = g + h; if (Math.abs(T.height(P.x + 1, P.z) - g) > 1.3 || Math.abs(T.height(P.x, P.z + 1) - g) > 1.3) continue; let c = (h > 3 ? key ? .3 : .5 /* a scaffold, where the ground shows too little */ : h > 1 ? .06 : 0) + (sd === side0 ? 0 : .10) + (sd === face ? 0 : .26) + Math.abs(noise(P.x * 3.7, P.z * 3.7)) * .1, wt = 0, bad = 0;
      if (T.railNear && T.railNear(P.x, P.z) < 1.4) c += 1; T.treesNear?.(P.x, P.z, e => { if (Math.hypot(e.x - P.x, e.z - P.z) < Math.min(3.4, .7 + e.s * .2)) c += 3; }); for (const q of S) { const x = q.c.x - P.x, z = q.c.z - P.z, d = Math.hypot(x, z) || .1, D = Math.hypot(d, q.c.y - P.y); if (d < 2.3) c += 4; const ahead = -(x * q.d.x + z * q.d.z) / d, pan = Math.abs(q.v.x * z - q.v.z * x) / (D * D); wt += q.k; let e = sun ? Math.max(0, (x * sun.x + z * sun.z) / d) * .28 : 0; e += Math.max(0, pan - 1.5) * .5 + Math.max(0, D - 17) * .035; if (!this.clear(P, q.c)) { e += key && (q.t > key.a - .8 && q.t < key.a + .2 || q.t > key.b - .5 && q.t < key.b + .5) ? 6 : 2.6; bad += q.k; } e += key && !key.rail ? (q.k > 1 ? ahead * ahead * .5 + Math.max(0, P.y - q.c.y) * .22 : 0) : Math.max(0, .25 - ahead) * .5; c += e * q.k / S.length; }
      if (!best || c < best.c) best = { c, p: P.clone(), side: sd, seen: 1 - bad / wt, h };
    } }
    if (!best || best.seen < .3) { this.pos(lerp(s.a, s.b, .6), A); this.way(lerp(s.a, s.b, .6), W); P.set(A.x + W.x * 4 - W.z * 3, 0, A.z + W.z * 4 + W.x * 3); P.y = Math.max(T.height(P.x, P.z) + 3.2, A.y + 1.8); if (!best || this.clear(P, A)) best = { p: P.clone(), side: side0 || 1, seen: 0, h: 3.2, c: 9 }; } // in the thick of it: a pole over the line
    Object.assign(s, best);
  }
  // the hands on the tripod: they know where he is going, turn smoothly, are a touch late when something sudden happens, and zoom so that he keeps his size
  tripod(t, cam, zoom, shake) {
    const s = this.shot(t), P = s.p; let x = 0, y = 0, z = 0, w = 0, f = 0, g = 0; for (let i = -5; i <= 6; i++) { const u = clamp(t + i * .045, s.a, s.b), k = 1 - Math.abs(i - .5) / 7; this.pos(u, a); x += a.x * k; y += (a.y - Math.min(1.1, this.ph * .16)) * k; z += a.z * k; w += k; } a.set(x / w, y / w + .06, z / w);
    for (let i = -4; i <= 4; i++) { const u = clamp(t + i * .16, s.a, s.b), k = 1 - Math.abs(i) / 6; this.pos(u, b); f += Math.max(1.5, b.distanceTo(P)) / ((this.mode[this.pi] === 'sled' ? 6.4 : 4.5) + Math.min(9, this.ph) * .42) * k; g += k; } const v = 2 * Math.atan(.5 / (f / g)), e = v * .0022 * shake; cam.position.copy(P); cam.up.copy(UP); b.copy(a).sub(P); const m = b.length(); a.x += noise(t * .7, 3.3) * e * m; a.y += noise(t * .9, 8.1) * e * m; a.z += noise(t * .6, 17.7) * e * m; cam.lookAt(a); this.lens(cam, clamp(v * 57.3, 5.5, 64), zoom); return s;
  }
  lens(cam, f, zoom = 1) { f = clamp(2 * Math.atan(Math.tan(f * .00873) / zoom) * 57.3, 4, 118); if (Math.abs(cam.fov - f) > .01) { cam.fov = f; cam.updateProjectionMatrix(); } }
  // set the camera for the moment seek() found. Says whether the picture is cut
  take(name, t, cam, zoom = 1) {
    let id = name; if (name === 'Tripod') id += this.shots.indexOf(this.tripod(t, cam, zoom, this.o.cam?.shake ?? 1)); else { const L = name === 'Heli' ? this.aerial() : this.ride(name), m = this.tmp ||= [0, 0, 0, 0]; this.mix(L.p, 3, m); cam.position.set(m[0], m[1], m[2]); this.mix(L.q, 4, m); cam.quaternion.set(m[0], m[1], m[2], m[3]).normalize(); cam.up.copy(UP); this.lens(cam, this.mix(L.f, 1, m)[0], zoom); } const jump = this.live !== id || Math.abs(t - (this.tl ?? t)) > .3; this.live = id; this.tl = t; return jump;
  }
}
