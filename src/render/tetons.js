// What stands on Rendezvous Mountain, Wyoming: the dock of the cable car with its two bays, the old cabin beside it, the hut with the mast on the ridge, and a rope along the edge with a gap in it where Corbet's begins.
// Places and sizes are the footprints of OpenStreetMap; the shapes are plain ones of the same kind. No signs but the game's own.
import { K, SIGN } from './build.js';
import { POSE } from './people.js';
import { GALV, STEELY } from './site.js';
import { face, gabled, chimney, wall } from './house.js';
import { smooth, noise } from '../util.js';
const { pockets, easy, crossed, phone, photo, sit, board } = POSE, CONC = [.35, .34, .32], CLAD = [.125, .13, .137], STEEL = [.42, .43, .44], BROWN = [.13, .088, .058], scoured = q => smooth(.25, .85, .55 + .8 * noise(q.x * .35 + 3, q.z * .35) + .25 * noise(q.x * 1.3, q.z * 1.3));

// the dock: a block of concrete on the edge, a shed of sheet metal on it that is open to the valley, and the shoes the ropes run in on
function dock(S, yaw) {
  const F = S.at(-92, 908, yaw, 3176.2), g = F.g, W = 9.6, B = -17, E = 9, H = 12.4, slab = (u, v, w, d) => { g.pen(); F.box(u, -7, v, w, 14, d, CONC, [.9, 0]); };
  slab(0, (B + .6) / 2, 2 * W, .6 - B); slab(0, (E + .6) / 2, 4.4, E - .6); for (const k of [-1, 1]) slab(k * 8.15, (E + .6) / 2, 2.9, E - .6);
  g.pen(K.frame); for (const u of [-W, 0, W]) for (const v of [B, -8, .4, E - .3]) if (u || v < -5) F.box(u * .985, H / 2, v, .42, H, .42, STEEL, STEELY); // columns
  g.pen(); const sheet = (a, b, y0, y1) => { const d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...d), n = Math.round(L / .9), e = [d[0] / L, d[1] / L]; face(F, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], K.plain, CLAD, [.5, .25]); for (let i = 0; i <= n; i++) { const s = L * i / n; F.box(a[0] + e[0] * s + e[1] * .03, (y0 + y1) / 2, a[1] + e[1] * s - e[0] * .03, .07, y1 - y0, .07, CLAD, [.5, .25], Math.atan2(-e[1], e[0])); } };
  sheet([W, B], [W, E], .2, H); sheet([-W, E], [-W, B], .2, H); sheet([-W, B], [W, B], 2.6, H); sheet([W, E], [-W, E], H - 1.7, H); face(F, [[W, 0, .5], [-W, 0, .5], [-W, H, .5], [W, H, .5]], K.plain, [.030, .031, .033], [.9, 0]); // the hall behind the cabins is dark
  wall(F, [-W, B - .02], [W, B - .02], 0, 2.6, K.plain, [.05, .052, .055], [[3.2, .1, 2.2, 2.3, 2, 1], [9.6, .1, 2.2, 2.3, 2, 1], [16, .1, 2.2, 2.3, 2, 1]]); // doors to the snow
  F.box(0, H + .28, (B + E) / 2, 2 * W + 1.2, .5, E - B + 1.4, STEEL, [.5, .3]); S.cap(F, 0, H + .52, (B + E) / 2, 2 * W + 1.1, E - B + 1.3, .42); F.box(-5.2, H + 1.5, -12, 3.4, 2.2, 3, CLAD, [.5, .25]); S.cap(F, -5.2, H + 2.6, -12, 3.6, 3.2, .3);
  g.pen(K.frame); for (const k of [-1, 1]) { F.box(k * 4.4, 8.28, 3.6, .8, .34, 10.6, STEEL, STEELY); for (const v of [-1, 3.6, 8.3]) F.bar([k * 4.4, 8.4, v], [k * (v > 8 ? 2.2 : 4.4), H, v], .09, STEEL, STEELY, 6); for (const h of [.55, 1.05]) { F.bar([k * W, h, B - .6], [k * W, h, B - 4.6], .022); F.bar([k * 2.2, h, .8], [k * 2.2, h, E], .022); } for (const v of [B - .6, B - 2.6, B - 4.6]) F.bar([k * W, -.6, v], [k * W, 1.05, v], .022); }
  F.bar([6, H + .5, -13], [6, H + 7.6, -13], .05, STEEL, STEELY, 7); F.bar([5.4, H + 7.2, -13], [6.6, H + 7.2, -13], .02); for (const [u, h] of [[5.4, 7.45], [6.6, 7.35]]) F.box(u, H + h, -13, .12, .3, .12, STEEL, STEELY); F.bar([7.4, H + .5, -12], [7.4, H + 4.6, -12], .035, [.7, .7, .7]); g.pen(); // what measures the wind that stops the cable car
}

// the old cabin beside it: boards on a base of boulders, a low roof that the wind keeps half bare
function hut(S) {
  const a = -.416, F = S.at(-61.6, 945.1, a, 3176.7), w = 10.5, l = 22, W = (s, y = 1.05, b = 1.15, h = 1.25, i = 3, j = 3) => [s, y, b, h, i, j];
  gabled(S, F, { w, l, y0: -3.2, base: 3.9, eave: 3.0, ridge: 5.7, k: K.board, col: BROWN, over: .8, win: [[W(4), W(7), W(13), W(16), W(19)], [W(3.5), W(9), W(12), W(18.5)]], front: [W(2.4), [5.2, .75, 1.1, 2.05, 1, 2], W(8.1)], back: [W(3.2, 1.05, 1.9, 1.35, 4, 3), W(7.3, 1.05, 1.9, 1.35, 4, 3)], snow: .42, thin: scoured, ice: .7 }); chimney(S, F, 1.9, 14, 1.2, .9, 3.4, 7.3);
}

// the hut on the ridge with the mast: everything that talks by radio up here talks through it
function mast(S) {
  const F = S.at(-14, 843, -.62), g = F.g, w = 7, d = 9, y = Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => F.snow(a * w / 2, b * d / 2))) - .8, C = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]; for (let i = 0; i < 4; i++) wall(F, C[i], C[(i + 1) % 4], y, 3.1, K.batten, [.30, .29, .27], i === 0 ? [[2, .9, .95, 2, 1, 1], [4.8, 1.3, 1.1, 1, 2, 2]] : i === 1 ? [[4.5, 1.4, 1.4, .9, 3, 1]] : []); g.pen(); F.box(0, 3.22, 0, w + .7, .24, d + .7, STEEL, [.6, .2]); S.cap(F, 0, 3.33, 0, w + .6, d + .6, .34);
  const M = S.at(-22.5, 846.5, .4), y0 = M.snow(0, 0), N = 13; M.g.pen(K.frame); S.truss(M, [0, y0 - .4, 0], [0, y0 + N, 0], .42, STEEL); for (const a of [.3, 2.4, 4.5]) { const u = Math.sin(a) * 6.5, v = Math.cos(a) * 6.5, h = M.snow(u, v); for (const q of [.55, .92]) M.bar([u, h - .1, v], [0, y0 + N * q, 0], .006, [.35, .36, .37], STEELY, 4); } for (const [h, a, r] of [[N - 1.6, .4, .55], [N - 3.4, 2.7, .42], [N - 5.2, 5.0, .55]]) { const c = [Math.sin(a) * .55, y0 + h, Math.cos(a) * .55], e = [Math.sin(a) * .95, y0 + h, Math.cos(a) * .95]; M.g.pen(); M.bar(c, e, r, [.62, .62, .61], [.5, 0], 18); M.bar([e[0] * .999, e[1], e[2] * .999], [e[0] * 1.002, e[1], e[2] * 1.002], r, [.62, .62, .61], [.5, 0], 18); face(M, Array.from({ length: 18 }, (_, i) => { const t = i / 18 * 6.2832; return [e[0] + Math.cos(a) * Math.cos(t) * r, e[1] + Math.sin(t) * r, e[2] - Math.sin(a) * Math.cos(t) * r]; }), K.plain, [.66, .66, .65], [.5, 0]); M.g.pen(K.frame); } M.bar([0, y0 + N, 0], [0, y0 + N + 2.6, 0], .02, STEEL, STEELY, 5); M.g.pen(); S.heap(-22.5, 846.5, 1.5, .4);
}

export function corbets(S, spec) {
  const T = S.T, r = S.r, look = (x, z, a, b) => Math.atan2(a - x, -(b - z)), who = (x, z, at, pose, keen = .2) => S.stand(x, z, look(x, z, ...at), pose, keen); dock(S, .2147); hut(S); mast(S);
  S.rope([[19, 762], [16, 752], [8, 741], [-4, 737], [-18, 744], [-34, 749], [-46, 754]], 5); S.rope([[-66, 884], [-74, 868], [-80, 852]], 6); // the edge is roped off, but for the way in
  for (const [x, z, a] of [[18.2, 765.5, .5], [42.5, 757, -.4]]) { const F = S.at(x, z, a), y = F.snow(0, 0); F.g.pen(K.timber); F.box(0, y + .8, .03, .09, 2.4, .09, [.36, .26, .16], [.85, 0]); F.g.pen(); F.sign([.42, y + 1.15, -.03], [-.42, y + 1.15, -.03], [-.42, y + 1.99, -.03], [.42, y + 1.99, -.03], SIGN.diamond, .7); }
  for (const [x, z, p] of [[14.2, 755, photo], [12.6, 752.6, easy], [11, 749.6, crossed], [6, 757, phone]]) who(x, z, [30, 726], p, .3); for (const [x, z, p] of [[10, 781, sit], [8.2, 784, board], [6.5, 779.5, sit]]) who(x, z, [30, 750], p); // who is about to go, and who is only looking
  for (let i = 0; i < 13; i++) { const x = -76 + r() * 14, z = 890 + r() * 15; S.stand(x, z, r() * 6.28, [sit, board, easy, sit, pockets, phone, crossed][i % 7], .2 * r()); }
}
