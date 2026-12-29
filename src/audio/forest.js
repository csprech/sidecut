// Where the forest is, as it is heard. The wind hisses in the needles of every tree out to some 130 m, and what the board does comes back scattered from the trunks close by.
// Needles: many small sources, so they are counted by ring: crowns per square metre times ln(r2 / r1), less what the air and the trees in front swallow.
// Trunks: a cylinder sends back half its radius over the distance, so against the plain sound at 3 m a trunk of 15 cm at r metres is as strong as .34 / r^3 (Morse and Ingard, Theoretical Acoustics, chapter 8, for sound much shorter than the trunk is thick). Only the near ones count: riding past them, your own sound flickers on that side.
import { clamp } from '../util.js';
const N = 12, DIR = Array.from({ length: N }, (_, i) => [Math.sin(i / N * 6.28318531), -Math.cos(i / N * 6.28318531)]), RING = [[12, 1], [26, .45], [46, .27], [74, .13], [110, .06]];
export class Forest {
  constructor() { this.g = new Float32Array(64 * 128); this.of = null; this.s = new Float32Array(N); this.i = 0; this.fresh = true; this.e = 0; /* how much of it, 0.7 in the middle of a thick one */ this.x = this.z = 0; /* where most of it is: a vector shorter than one, zero if it stands all around */ this.l = this.r = 0; this.el = this.er = 0; }
  count(T) { this.of = T.trees; this.g.fill(0); for (const t of T.trees || []) { const i = t.x + 512 >> 4, j = t.z + 1024 >> 4; if (i >= 0 && i < 64 && j >= 0 && j < 128) this.g[j * 64 + i] += (t.s / 9) ** 2 / 256; } } // squares of 16 m, each tree by the size of its crown
  side(k, x, z) { const [a, b] = DIR[k]; let s = 0; for (const [r, w] of RING) { const i = x + a * r + 512 >> 4, j = z + b * r + 1024 >> 4; if (i >= 0 && i < 64 && j >= 0 && j < 128) s += this.g[j * 64 + i] * w; } this.s[k] = s * 6.28318531 / N; }
  look(T, x, z, dt) {
    if (T.trees !== this.of) { this.count(T); this.fresh = true; } if (this.fresh) for (let k = 0; k < N; k++) this.side(k, x, z); else { this.side(this.i, x, z); this.i = (this.i + 5) % N; }
    let e = 0, a = 0, b = 0; for (let k = 0; k < N; k++) { const s = this.s[k]; e += s; a += s * DIR[k][0]; b += s * DIR[k][1]; } const q = this.fresh ? 1 : 1 - Math.exp(-dt / .25); this.fresh = false; if (e > 1e-5) { this.x += (a / e - this.x) * q; this.z += (b / e - this.z) * q; } this.e += (e - this.e) * q;
  }
  // one trunk near by: d metres away, s how far to the right (-1 to 1), size metres
  trunk(d, s, size) { const q = .34 * size / 9 / Math.max(3.4, d * d * d); this.el += q * (1 - .8 * s); this.er += q * (1 + .8 * s); }
  // what comes back at each ear, against the sound itself. Kept subtle and damped so snow-covered trunks add close directional presence without sounding like a hall
  scatter(dt) { const q = 1 - Math.exp(-dt / .03), s = this.el + this.er, a = s > 1e-9 ? Math.min(.14, .30 * Math.pow(s / 2, .42)) * Math.sqrt(2 / s) : 0; this.l += (a * Math.sqrt(this.el) - this.l) * q; this.r += (a * Math.sqrt(this.er) - this.r) * q; this.el = this.er = 0; }
}
