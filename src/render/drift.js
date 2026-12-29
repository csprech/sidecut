// Snow the wind takes with it: over lips and ridges, where the ground falls away under it, off the jumps, and out of the crowns of trees when a gust hits them.
// The snakes and sheets that run along the ground itself are drawn by the ground (ground.js). All of it asks wind.js how hard it blows right there: under about 7 m/s nothing moves (Li and Pomeroy 1997).
import { G } from './shaders.js';
import { Plumes } from './plumes.js';
import { clamp, smooth } from '../util.js';
const W = 1024, H = 2048, CELL = 64, Rn = Math.random, key = (x, z) => (Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512, FROM = 7.2;

export class Drift {
  constructor(fx) { this.fx = fx; this.cells = new Map(); this.o = { x: 0, y: 0, z: 0 }; this.t = 0; this.pour = []; this.plumes = fx.e ? new Plumes(fx.e) : null; }
  // where the ground bulges along the usual wind and falls away behind. l: how sharp, 0 to 1
  load(T) {
    this.plumes?.load(T); this.pour.length = 0; const P = T.play, ix = T.ix ?? 512, iz = T.iz ?? 1024, C = this.cells = new Map(), put = (x, y, z, l) => { const k = key(x, z); let c = C.get(k); if (!c) C.set(k, c = []); c.push(x, y, z, l); }, up = 4 * W + 5; // 6.4 m along the wind
    for (let j = 10; j < H - 10; j += 3) for (let i = 12; i < W - 12; i += 3) { const k = j * W + i, h = P[k], r = h - (P[k - up] + P[k + up]) * .5; if (r < .35) continue; const l = smooth(.3, 1.6, r) * smooth(1.2, 6, h - P[k + 2 * up]); if (l > .12) put(i + .5 - ix, h, j + .5 - iz, l); }
    for (const o of T.features) if (o.off && !o.rails?.length) for (let i = 0; i < 90; i++) { const a = Rn() * 6.283, d = Math.sqrt(Rn()) * o.R, x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d, h = T.height(x, z); if (h < T.ground(x, z) + .5) continue; const f = h - T.height(x + 1.6, z + 1.2), r = h - (T.height(x - 1.6, z - 1.2) + T.height(x + 1.6, z + 1.2)) * .5; if (r > .3 && f > .8) put(x, h, z, .45); }
  }
  update(game, dt, cam) {
    this.plumes?.update(dt, this.fx.warm > 0); const w = game.wind, u = G.uWind.value, U = Math.hypot(u.x, u.y); if (U < 2.4 || !(dt > 0) || !w) return; const F = this.fx, T = game.T, c = cam.position, o = this.o, f = this.dir ||= c.clone(); cam.getWorldDirection(f); this.t += dt; const q = clamp(F.k, .3, 1.4);
    if (!(F.n > 2000 * q)) for (let n = Math.round(20 * q); n > 0; n--) { // lips and ridges near the way you look. The longer the edge, the more comes off it
      const a = Rn() < .75 ? 24 + Rn() * 100 : 0, L = this.cells.get(key(c.x + f.x * a + (Rn() - .5) * 110, c.z + f.z * a + (Rn() - .5) * 110)); if (!L || Rn() * 40 > L.length) continue; const k = (Rn() * L.length >> 2) << 2, x = L[k], y = L[k + 1], z = L[k + 2], l = L[k + 3]; w.at(x, z, 1.5, o); const v = Math.hypot(o.x, o.z), s = clamp((v * 1.3 - FROM) / 6) * Math.sqrt(l) * (1 - T.rockAt(x, z) * .7); if (Rn() > s * 1.7) continue;
      for (let i = 0; i < 2; i++) { const m = .75 + Rn() * .35; F.add(x + (Rn() - .5) * 3, y + .05 + Rn() * .25, z + (Rn() - .5) * 3, o.x * m, Math.max(0, o.y) * .8 + .15 + v * .05 * Rn(), o.z * m, 1.1 + Rn() * (1.2 + 2.2 * s), .22 + Rn() * .45 + s * .5, .07 + Rn() * .07 + s * .15, 7); }
    }
    for (let i = this.pour.length; i--;) { // a load of snow comes down through the branches and leaves a curtain of powder hanging behind it, which the wind leans over and carries off
      const p = this.pour[i]; if ((p.wait -= dt) > 0) continue; p.v = Math.min(5.5, p.v + 7 * dt); p.y -= p.v * dt; p.x += p.vx * .3 * dt; p.z += p.vz * .3 * dt; if (p.y < p.low) { this.pour.splice(i, 1); continue; } if (Rn() > dt * 30 * q) continue;
      const m = .5 + Rn() * .5; F.add(p.x + (Rn() - .5) * p.w, p.y + Rn() * .6, p.z + (Rn() - .5) * p.w, p.vx * m, -.3 - Rn() * .5, p.vz * m, 1.6 + Rn() * 2.4, .16 + Rn() * .26, (.11 + Rn() * .13) * p.s, 6); if (Rn() < .16) F.add(p.x + (Rn() - .5) * p.w, p.y, p.z + (Rn() - .5) * p.w, p.vx * .3, -p.v * .8, p.vz * .3, 1.6, .005 + Rn() * .012, .9, 1);
    }
    const S = G.uSnowLoad.value; if (S < .3 || U < 4) return; for (let n = Math.round(9 * q); n > 0; n--) { // a gust empties the crowns it reaches; it takes a while until there is snow to lose again
      const a = Rn() * 70, L = game.forest.cells?.get((Math.floor((c.x + f.x * a + (Rn() - .5) * 90) / 32) + 512) * 1024 + Math.floor((c.z + f.z * a + (Rn() - .5) * 90) / 32) + 512); if (!L) continue; const t = L.t[Rn() * L.t.length | 0]; if (t.shed > this.t || t.s < 3) continue; w.at(t.x, t.z, t.s * .7, o); const v = Math.hypot(o.x, o.z), g = w.gust(t.x, t.z); if (g < 1 || v < 4.6) continue; t.shed = this.t + 25 + Rn() * 50; if (Rn() < .55) continue; const s = .5 + .5 * clamp((v - 4) / 7) * smooth(.15, .6, S);
      for (let i = 1 + (Rn() < s ? 1 : 0); i > 0 && this.pour.length < 14; i--) { const e = .4 + Rn() * .45, r = (1 - e) * .17 * t.s * (.4 + .5 * Rn()), b = Rn() * 6.283; this.pour.push({ x: t.x + Math.cos(b) * r, y: t.y + e * t.s, z: t.z + Math.sin(b) * r, vx: o.x * .6, vz: o.z * .6, v: .5, w: .35 + r * .4, low: t.y + .3 + Rn() * .2 * t.s, wait: Rn() * .8, s }); }
    }
  }
}
