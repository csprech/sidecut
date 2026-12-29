// What the mountain answers. From the ear, rays go out over the height map in 24 directions, two of them per picture, and step from 5 m to 1.5 km. Every piece of ground that is seen, that is not hidden by a nearer one, throws back a share of the sound: how much depends on how large it looks, how squarely it is hit, how far it is, and what lies on it.
// Diffuse reflection after Lambert, as used in room acoustics (Kuttruff, Room Acoustics): share = r cos(i) dO / (pi d^2), d from the source, dO as seen from the ear. Snow swallows: fresh snow 90 to 95 percent over 500 Hz, wind-packed snow half, rock next to nothing.
// Eight echoes are kept, one for each eighth of the horizon. As the rest of the mix, their loudness is squeezed (dB x .62): otherwise the wind in your ears would hide all of them.
import { clamp, lerp, smooth, damp } from '../util.js'; import { housesOf } from '../houses.js';
const N = 24, K = 25, STEP = Array.from({ length: K }, (_, k) => 5 * 1.27 ** k), DIR = Array.from({ length: N }, (_, i) => [Math.sin((i + .5) / N * 6.28318531), -Math.cos((i + .5) / N * 6.28318531)]), DA = 6.28318531 / N;
// the slope of the plain hill from its two halves: a wall that stands on one side only does not tilt it (the limiter of van Leer, 1977)
const lean = (a, b) => a * b <= 0 ? 0 : Math.sign(a) * Math.min(1.2, 2 * Math.abs(a), 2 * Math.abs(b), Math.abs(a + b) / 2);
export const TAPS = 8;
export class Echoes {
  constructor() { this.e = Array.from({ length: N }, () => new Float32Array(K)); this.d = Array.from({ length: N }, () => new Float32Array(K)); this.up = Array.from({ length: N }, () => new Float32Array(K)); this.hz = Array.from({ length: N }, () => new Float32Array(K)); this.sky = new Float32Array(N); this.near = new Float32Array(N).fill(1e9); this.sea = { e: 0, x: 0, z: 0 }; this.i = 0; this.taps = Array.from({ length: TAPS }, () => ({ k: -1, d: 0, a: 0, x: 0, y: 0, z: 1, hz: 1000, r: 0 })); this.fresh = true; this.q = { px: 0, py: 0, pz: 0, d: 0 }; this.town = []; this.all = []; this.of = null; this.wall = false; }
  // the height of the ground, or of the roof of a house that stands there
  tall(T, x, z, far) { let h = far ? T.ground(x, z) : T.height(x, z); this.wall = false; for (const o of this.town) { const a = x - o.x, b = z - o.z; if (a * a + b * b < o.R * o.R && Math.abs(a * o.rx + b * o.rz) < o.w / 2 && Math.abs(a * o.fx + b * o.fz) < o.d / 2 && o.top > h) { h = o.top; this.wall = true; } } return h; }
  // the houses of this place that are near. True if the ear is inside one of them
  houses(T, x, y, z) { if (this.of !== T.spec) { this.of = T.spec; this.all = T.spec?.base ? housesOf(T.spec).map(o => ({ ...o, top: T.ground(o.x, o.z) + o.h })) : []; } let inn = false; this.town.length = 0; for (const o of this.all) { const a = x - o.x, b = z - o.z; if (a * a + b * b > 250 * 250) continue; if (y < o.top && Math.abs(a * o.rx + b * o.rz) < o.w / 2 && Math.abs(a * o.fx + b * o.fz) < o.d / 2) inn = true; else this.town.push(o); } return inn; }
  // one direction. T the terrain, x y z the ear, S the source, o what the snow is like: o.soft 0-1 how fresh, o.line the height where the trees end, o.wood 0-1 how thick the forest is
  // What is back within some 20 ms melts into the sound itself, and so does all that the plain slope around throws back. An echo needs something that stands up out of it
  ray(i, T, x, y, z, S, o) {
    const [dx, dz] = DIR[i], E = this.e[i], D = this.d[i], U = this.up[i], F = this.hz[i], h = r => r < 75 || r < 300 && this.town.length ? this.tall(T, x + dx * r, z + dz * r, r >= 75) : T.ground(x + dx * r, z + dz * r), sn = (r, v) => (v - y) / Math.hypot(r, v - y), far0 = Math.hypot(x - S.x, y - S.y, z - S.z), plane = Math.sin(Math.atan(this.gx * dx + this.gz * dz)); let r0 = 1.5, h0 = h(r0), top = sn(r0, h0), L = T.frozen ? NaN : T.water ?? NaN, sea = h0 === L ? r0 : 1e9, best = 0, at = -1, b0 = 0, b1 = 0, s0 = 0;
    // what comes back from a piece of ground at r that rises to v and is seen from the sine of elevation t up to s
    const back = (r, v, slope, t, s, k) => {
      const X = x + dx * r, Z = z + dz * r, lo = y + r * t / Math.sqrt(Math.max(1e-4, 1 - t * t)), mid = (lo + v) / 2, el = sn(r, mid), c = clamp((y + S.y) / 2, Math.min(lo, v), v), q = (X - S.x) ** 2 + (Z - S.z) ** 2, u = lo - S.y, w = v - S.y, a2 = q + (u * u + u * w + w * w) / 3, feat = r < 75 ? (this.tall(T, X, Z), T.hit) : null, house = r < 75 ? this.wall : this.town.length && r < 300 ? (this.tall(T, X, Z, 1), this.wall) : false, built = house || feat && (feat.d?.wall || feat.d?.plate || feat.f?.t === 'wall') ? 1 : 0, bare = built ? 0 : feat?.d?.rock ? 1 : Math.max(smooth(1.05, 1.9, slope), T.rockAt(X, Z)), wood = v < o.line && slope > -.6 && slope < 1.05 ? o.wood * smooth(60, 160, r) : 0, hit = Math.max(.03, Math.sin(Math.atan(slope) - Math.asin(clamp(el, -1, 1)))), give = built ? .45 : lerp(lerp(lerp(.16, .035, o.soft), .05, wood), .85, bare);
      D[k] = Math.sqrt(q + (c - S.y) ** 2) + Math.hypot(r, c - y); E[k] = smooth(10, 24, D[k] - far0) * smooth(plane + .06, plane + .24, el) * give * hit * (s - t) * DA / (Math.PI * Math.max(9, a2)); U[k] = el; F[k] = built ? 2600 : lerp(lerp(900, 420, o.soft), 4800, bare);
    };
    for (let k = 0; k < K; k++) { const r = STEP[k], v = h(r), s = sn(r, v); if (v === L && sea > r) sea = Math.sqrt(r * r0); if (s > top + 1e-4) { back((r + r0) / 2, v, (v - h0) / (r - r0), top, s, k); if (E[k] > best) { best = E[k]; at = k; b0 = r0; b1 = r; s0 = top; } top = s; } else E[k] = 0; r0 = r; h0 = v; }
    this.near[i] = sea; this.sky[i] = Math.asin(clamp(top, -1, 1)); if (at < 0 || best < 1e-10) return;
    // where exactly the strongest one stands: halve the step five times, always keeping the half in which it rises more
    let a = b0, b = b1, ha = h(a), hb = h(b); const s1 = sn(b1, hb), v1 = hb; for (let q = 0; q < 5; q++) { const m = (a + b) / 2, v = h(m); if (sn(m, v) - sn(a, ha) > sn(b, hb) - sn(m, v)) { b = m; hb = v; } else { a = m; ha = v; } } back((a + b) / 2, Math.max(hb, v1), (hb - ha) / (b - a), s0, s1, at); E[at] = Math.max(E[at], best);
  }
  // S the source, c the speed of sound. After a cut everything is looked at anew
  look(T, x, y, z, S, o, dt) {
    this.inside = this.houses(T, x, y, z);
    { const h = T.ground(x, z); this.gx = lean((T.ground(x + 14, z) - h) / 14, (h - T.ground(x - 14, z)) / 14); this.gz = lean((T.ground(x, z + 14) - h) / 14, (h - T.ground(x, z - 14)) / 14); }
    if (this.fresh) { for (let i = 0; i < N; i++) this.ray(i, T, x, y, z, S, o); for (const q of this.taps) q.k = -1; for (let k = 0; k < TAPS; k++) this.pick(k, 1); this.shore(); this.fresh = false; return; }
    for (let n = 0; n < 2; n++) { this.ray(this.i, T, x, y, z, S, o); this.i = (this.i + 7) % N; } this.shore(); this.oct = ((this.oct || 0) + 1) % TAPS; this.pick(this.oct, 1 - Math.exp(-dt * TAPS / .25)); this.pick((this.oct + 4) % TAPS, 1 - Math.exp(-dt * TAPS / .25));
  }
  // where the shore is: every direction in which there is water counts by how near it begins. e: how much of it, 1 / metres; x, z: from the ear to the middle of what counts
  shore() { let e = 0, x = 0, z = 0, d = 0; for (let i = 0; i < N; i++) { const r = this.near[i]; if (r > 900) continue; const w = DA / Math.max(3, r); e += w; x += w * DIR[i][0] * r; z += w * DIR[i][1] * r; } const q = this.sea, k = this.fresh ? 1 : .04; if (!(e > 0)) { q.e -= q.e * k; return; } q.x += (x / e - q.x) * (q.e ? k : 1); q.z += (z / e - q.z) * (q.e ? k : 1); q.e += (e - q.e) * k; }
  // the strongest wall in one eighth of the horizon. It keeps the one it has until another is clearly stronger
  pick(k, m) {
    const q = this.taps[k], n = N / TAPS, i0 = k * n; let best = 0, at = -1; for (let j = 0; j < K; j++) { let s = 0; for (let i = i0; i < i0 + n; i++) s += this.e[i][j] + (j + 1 < K ? this.e[i][j + 1] : 0); if (Math.abs(j - q.k) <= 1 && q.k >= 0) s *= 1.5; if (s > best) { best = s; at = j; } }
    if (at < 0) { q.a = 0; q.k = -1; return; } let e = 0, m0 = 0, d = 1e9, x = 0, y = 0, z = 0, f = 0; for (let i = i0; i < i0 + n; i++) for (let j = at; j < Math.min(K, at + 2); j++) m0 = Math.max(m0, this.e[i][j]); for (let i = i0; i < i0 + n; i++) for (let j = at; j < Math.min(K, at + 2); j++) { const w = this.e[i][j]; if (!w) continue; e += w; if (w > m0 * .4) d = Math.min(d, this.d[i][j]); /* it begins where the wall is nearest */ const u = this.up[i][j], c = Math.sqrt(1 - u * u); x += w * DIR[i][0] * c; y += w * u; z += w * DIR[i][1] * c; f += w * this.hz[i][j]; }
    if (!(e > 0)) { q.a = 0; return; } const a = Math.sqrt(e), jump = q.k < 0 || Math.abs(d - q.d) > Math.max(6, q.d * .2), t = jump ? 1 : m; q.k = at; q.d += (d - q.d) * t; q.a += (a - q.a) * (jump ? 1 : m); q.x += (x / e - q.x) * t; q.y += (y / e - q.y) * t; q.z += (z / e - q.z) * t; q.hz += (f / e - q.hz) * t;
  }
  // how high the ground stands against the sky on that side, radians, below zero where it falls away. (x, z) any vector
  rim(x, z) { const a = ((Math.atan2(x, -z) / DA - .5) % N + N) % N, i = Math.floor(a), f = a - i; return this.sky[i] * (1 - f) + this.sky[(i + 1) % N] * f; }
  // From a to b: how much further it is around the ground between them, metres, 0 for a clear view. q.px, q.py, q.pz: the edge it comes over
  detour(T, ax, ay, az, bx, by, bz) {
    const q = this.q, dx = bx - ax, dy = by - ay, dz = bz - az, D = Math.hypot(dx, dz), L = Math.hypot(D, dy), n = Math.min(28, Math.ceil(D / 4)); let w = -9; q.d = 0; if (n < 3) return 0;
    for (let i = 1; i < n; i++) { const t = .5 - .5 * Math.cos(Math.PI * i / n) /* closer steps near both ends, where a low edge matters most */, X = ax + dx * t, Z = az + dz * t, h = this.town.length ? this.tall(T, X, Z) : T.height(X, Z), v = h - (ay + dy * t); if (v < -4) continue; const a = Math.hypot(X - ax, h - ay, Z - az), b = Math.hypot(X - bx, h - by, Z - bz), d = (a + b - L) * (v > 0 ? 1 : -1); if (d > w) { w = d; q.px = X; q.py = h; q.pz = Z; } }
    return q.d = w > -.15 ? w + .15 : 0;
  }
}
