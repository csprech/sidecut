// The snow a board throws: how much, how fast, how high and what it is made of. No pictures here, those are in render/spray.js and render/grains.js.
//
// A board that stands across its way is a plough. Snow runs up its base and leaves it with a share of the speed the two met with, turned upward by the tilt of the base and by the snow that is
// already piled up in front. Cold loose snow is pushed off in a thick layer and keeps nearly all of its speed. Firm snow breaks into chips that lose theirs in breaking, and ice is only shaved.
// Wet snow is as thick as loose snow but sticks together: heavy lumps, and nothing that hangs in the air. The figures for each kind of snow are in snowpack.js.
//
// What is fine enough to hang flies in parcels: a handful of grains with the air between them. A parcel swallows the air it flies through (Morton, Taylor and Turner 1956), so it slows down and swells
// at the same time, while its own weight counts for less and less: first it flies like a snowball, then it stands in the air as a cloud, and then the grains rain out of it.
import { clamp, lerp, smooth } from './util.js';
const G = 9.81, AIR = 1.2 * 4.18879; // the air in a ball of radius 1, kg
// How much of it there is to see. At 1 every slash looks like the one picture in a hundred that gets printed; an ordinary turn is quieter. throw: speed it leaves with (height goes with the square), fine: snow in the cloud, bits: loose grains, lumps: pieces large enough to be seen as such, fade: how fast the grains rain out
export const CALM = { throw: .78, fine: .45, bits: .75, lumps: .22, fade: 1.6 };
const FROST = .65; // how coarse the haze of loose dry snow is, where 1 is as coarse as grains of a fifth of a millimetre: it is rime, ground fine by the edge. That of a firm run is at 1, so that it stays about the shins. Fine grains hide more for their weight and hang longer, so it is a mist and not a shower. Wet snow has none of it, and neither has ice, which is only shaved

// R: the rider (anything with v, f, r, edge, slip, carveG, speed, sf). sn: the snow under the board. flow: less where a track is packed already
// Answers u: speed against the base, m/s. up, out: how fast the fastest snow leaves, upward and to the outside. way: +1 to the right of the board, -1 to the left. top: how high that carries without air, m
// dust: 0-1, how fine the grains are that fly in the haze, crumb: their radius, m
// amount: 0-1, how much of what this snow can give. cloud, mass: fine and coarse snow set free on each square metre, kg
export function sprayOf(R, sn, flow = 1, o = {}) {
  const sp = R.speed, as = Math.abs(R.slip), E = Math.abs(R.edge), loose = smooth(.010, .12, sn.layer - .022 * (1 + sn.wet));
  // Sliding sideways, the whole base goes against the snow; the first bit only smears it. On a clean edge the snow is pressed away to the outside as the board sinks in, the more the deeper it lies
  const skid = Math.max(0, as - lerp(1.2, .4, loose)) * smooth(.4, 2.5, sp), g = clamp(((R.carveG || 0) - lerp(.95, .35, loose)) / 1.1), carve = sp * lerp(.16, .52, loose) * smooth(.08, .45, E) * g * (1 - smooth(.3, .8, as / Math.max(sp, 1)));
  const u = o.u = Math.hypot(skid, carve), w = sn.toss * u * CALM.throw, a = clamp(sn.rise + .35 * E, .1, 1.35);
  o.way = skid > carve ? Math.sign(R.slip) || 1 : -Math.sign(R.edge) || 1; o.skid = u > 0 ? skid / u : 0;
  o.up = w * Math.sin(a); o.out = u * .42 + w * Math.cos(a); o.top = o.up * o.up / (2 * G);
  o.amount = clamp((u - .5) / 6) * clamp(flow, .15, 1.6); const swept = sn.layer * sn.heft * clamp(flow, .15, 1.6); const rime = (1 - sn.wet) * (1 - smooth(.8, 1, sn.hard)); o.dust = lerp(sn.fine, 1, .25 * rime); o.cloud = swept * o.dust * CALM.fine * lerp(1, .55, loose); o.mass = swept * (1 - sn.fine); o.lump = sn.lump; o.coarse = lerp(1 + .7 * (1 - loose), lerp(1, FROST, loose), rime) + 3.5 * sn.wet * (1 - .5 * loose); o.crumb = lerp(.0005, .0008, sn.wet) + lerp(.013, .035, sn.wet) * sn.lump; o.loose = loose; o.wet = sn.wet; o.hard = sn.hard;
  return o;
}

// The parcels. P: place, V: speed, r: radius, m: snow in it (kg), t: age, s: a number of its own, 0-1, g: how coarse the grains are, 1 for dry powder: coarse and wet ones rain out sooner, and the same weight of them hides less
export class Parcels {
  constructor(max) { this.max = max; this.most = max; this.n = 0; this.P = new Float32Array(max * 3); this.V = new Float32Array(max * 3); this.r = new Float32Array(max); this.m = new Float32Array(max); this.t = new Float32Array(max); this.s = new Float32Array(max); this.g = new Float32Array(max); this.h = new Float32Array(max).fill(-1e9); this.tick = 0; this.time = 0; }
  add(x, y, z, vx, vy, vz, r, m, g = 1, t = 0) {
    let i = this.n; if (i >= this.most) { if (!this.most) return; i = 0; let w = 1e9; for (let k = 0; k < 6; k++) { const j = Math.random() * this.n | 0, q = this.thick(j); if (q < w) { w = q; i = j; } } } else this.n++; // full: the thinnest of a few makes room
    this.P[i * 3] = x; this.P[i * 3 + 1] = y; this.P[i * 3 + 2] = z; this.V[i * 3] = vx; this.V[i * 3 + 1] = vy; this.V[i * 3 + 2] = vz; this.r[i] = r; this.m[i] = m; this.t[i] = t; this.s[i] = Math.random(); this.g[i] = g; this.h[i] = -1e9;
  }
  thick(i) { return 1.25 * this.m[i] / (this.r[i] * this.r[i] * Math.sqrt(this.g[i])); } // how much light it takes away through its middle (optical depth), for grains of a fifth of a millimetre
  top(i) { return this.P[i * 3 + 1] + this.r[i] * .55; }
  drop(i) { const n = --this.n; if (i === n) return; for (let q = 0; q < 3; q++) { this.P[i * 3 + q] = this.P[n * 3 + q]; this.V[i * 3 + q] = this.V[n * 3 + q]; } for (const a of [this.r, this.m, this.t, this.s, this.g, this.h]) a[i] = a[n]; }
  // ground: (x, z) => height. blow: { x, y, z } or a function (x, y, z, out) for wind that differs from place to place
  step(dt, ground, blow) {
    if (!(dt > 0)) return; const { P, V, r, m, t } = this, at = this.at ||= { x: 0, y: 0, z: 0 }, fn = typeof blow === 'function'; this.tick++; this.time += dt; const T = this.time;
    for (let i = this.n - 1; i >= 0; i--) {
      const a = i * 3, age = t[i] += dt; let R = r[i], M = m[i]; if (this.thick(i) < .012 || age > 6) { this.drop(i); continue; }
      if (fn) blow(P[a], P[a + 1], P[a + 2], at); else { at.x = blow.x; at.y = blow.y; at.z = blow.z; }
      if (this.h[i] < -1e8 || (i + this.tick) % 3 === 0) this.h[i] = ground(P[a], P[a + 2]); const low = P[a + 1] - this.h[i], lee = smooth(-.1, 1.6, low) * .85 + .1; // close to the snow there is hardly any wind
      // eddies: neighbours turn together, that is what makes a cloud billow instead of going to dust
      const q = 2.6 / Math.max(.3, R + .15), stir = (.16 + .55 * Math.exp(-age * 1.6)) * smooth(.05, .35, age), x = P[a] * q * .5, y = P[a + 1] * q * .5 - T * .5, z = P[a + 2] * q * .5;
      const ax = at.x * lee + stir * (Math.sin(z + T) + Math.cos(y * 1.3)), ay = at.y + stir * (Math.sin(x * 1.1) + Math.cos(z * .9 - T)) * .8, az = at.z * lee + stir * (Math.sin(y * 1.2) + Math.cos(x + T * .7));
      const rx = ax - V[a], ry = ay - V[a + 1], rz = az - V[a + 2], s = Math.sqrt(rx * rx + ry * ry + rz * rz), air = AIR * R * R * R;
      R += (.17 * s * lerp(.45, 1, clamp(age * 4)) + .07) * dt; const more = AIR * R * R * R - air, f = more / (M + air + more); V[a] += rx * f; V[a + 1] += ry * f - G * M / (M + air) * dt; V[a + 2] += rz * f; r[i] = R;
      m[i] = M * Math.exp(-dt * CALM.fade * this.g[i] * lerp(.10, 1.0, smooth(.3, 1.6, age)) / Math.max(.3, 1.4 * R)); // the grains sink about half a metre in a second
      P[a] += V[a] * dt; P[a + 1] += (V[a + 1] - .12 * this.g[i] * smooth(.2, 1, age)) * dt; P[a + 2] += V[a + 2] * dt;
      const floor = this.h[i] + R * .30; if (P[a + 1] < floor) { P[a + 1] = floor; if (V[a + 1] < 0) V[a + 1] *= -.05; const k = Math.exp(-dt * 2.5); V[a] *= k; V[a + 2] *= k; m[i] *= Math.exp(-dt * 1.1); } // it runs out along the ground, and some of it stays there
    }
  }
}
