// What stands on four far mountains: the contest under the Bec des Rosses, the station on the needle of the Aiguille du Midi, cabins on a shore in Lofoten, a hut above the Arctic Ocean.
// Places and sizes are those of the real buildings where there are any, shapes after photographs; no signs or emblems but the game's own.
import * as THREE from 'three';
import { K, SIGN } from './build.js';
import { POSE } from './people.js';
import { GALV, DARK, WOOD, STEELY } from './site.js';
import { groomer } from './resort.js';
import { face, wall, roof, pane, gabled, chimney, icicles, PAINT, PALE, ROCKS, TRIM } from './house.js';
import { lerp } from '../util.js';
const { pockets, easy, crossed, clap, cheer, wave, phone, photo, sit, board } = POSE, look = (x, z, a, b) => Math.atan2(a - x, z - b);
// people standing about in a ring round x, z, facing the place `to`
const group = (S, x, z, n, R, poses, to, keen = .3) => { const r = S.r; for (let i = 0; i < n; i++) { const a = r() * 6.28, d = R * Math.sqrt(r()), p = x + Math.cos(a) * d, q = z + Math.sin(a) * d; S.stand(p, q, to ? look(p, q, ...to) + (r() - .5) * .6 : r() * 6.28, poses[r() * poses.length | 0], keen * r()); } };
// rows of people behind a line of cloth, denser at the front
const crowd = (S, pts, n, rows, to) => { const r = S.r, L = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), sum = L.reduce((a, b) => a + b, 0); for (let i = 0; i < n; i++) { let s = r() * sum, k = 0; while (k < L.length - 1 && s > L[k]) s -= L[k++]; const [a, b] = pts[k], [c, d] = pts[k + 1], t = s / L[k], x = lerp(a, c, t), z = lerp(b, d, t), nx = (d - b) / L[k], nz = -(c - a) / L[k], side = (to[0] - x) * nx + (to[1] - z) * nz > 0 ? -1 : 1, row = .8 + Math.floor(r() * r() * rows) * .8 + r() * .3; const p = x + nx * side * row, q = z + nz * side * row; S.stand(p, q, look(p, q, ...to) + (r() - .5) * .5, [pockets, easy, crossed, clap, clap, phone, photo, wave, cheer, easy][r() * 10 | 0], .15 + .8 * r()); } };

// ---------------------------------------------------------------- the Bec des Rosses: a start on the summit, a finish on the flat, everybody else on the ridge across
function bec(S) {
  const T = S.T, r = S.r, FACE = [70, 740];
  { // the summit: one gate, the next riders, the rest still walking up the ridge
    const F = S.at(52.4, 918.6, .28); S.arch(F, 4.6, F.snow(0, 0) + 3.3, SIGN.start, { tall: .62, s: .24, side: 0, flags: false }); S.mast(62.5, 929.2, SIGN.flagB, 4.2); S.feather(47.2, 925.4, SIGN.vblack, 3.4); S.feather(56.8, 922.6, SIGN.vwhite, 3.4);
    for (const [x, z, yaw, pose] of [[55.6, 924.6, -1.0, crossed], [58.2, 926.3, -.5, board], [60.8, 926.0, .3, sit], [63.4, 927.2, -.2, board], [66.6, 926.6, 1.2, pockets], [70.4, 926.9, -1.3, board], [47.6, 923.6, .9, photo]]) S.stand(x, z, yaw, pose, .2, T.height(x, z)); for (const [x, z] of [[84, 928.5], [92, 928.4], [99, 929], [107, 929.5]]) S.stand(x, z, -1.45, board, .1, T.height(x, z)); S.rope([[74, 929.5], [90, 930.5], [104, 931], [112, 930]], 6);
  }
  { // the finish: riders come out of the bowl from the right or straight down from the Petit Bec
    const yaw = -.30, c = Math.cos(yaw), s = Math.sin(yaw), at = (v, u) => [-100 + u * c + v * s, 240 + u * s - v * c], P = l => l.map(([v, u]) => at(v, u)); /* v metres past the line, u to the right */
    { const [x, z] = at(1, 0), F = S.at(x, z, yaw); S.arch(F, 15, Math.max(F.snow(-7, 0), F.snow(7, 0), F.snow(0, 0)) + 5.2, SIGN.finish, { tall: 1.2, s: .38 }); }
    for (const k of [-1, 1]) { S.boards(P([[3, k * 12.5], [26, k * 13], [44, k * 11.5], [54, k * 7.5]]), .9); S.net(P([[-26, k * 15], [-1, k * 12.6]]), 1.6); crowd(S, P([[5, k * 12.8], [26, k * 13.3], [44, k * 11.8], [53, k * 7.8]]), 30, 4, at(-40, 0)); for (let i = 0; i < 3; i++) S.mast(...at(58 + i * .6, k * (7 + i * 4.6)), (i + (k > 0)) & 1 ? SIGN.flagW : SIGN.flagB, 7); S.feather(...at(-30, k * 15.4), k > 0 ? SIGN.vwhite : SIGN.vblack); }
    for (const [v, u, cell] of [[34, 21, SIGN.black], [38, 21.5, SIGN.white], [32, -21, SIGN.black]]) { const [x, z] = at(v, u); if (S.clear(x, z, 1.4)) { S.tent(S.at(x, z, yaw), cell); group(S, x, z, 4, 1.6, [pockets, easy, crossed, phone], at(-40, 0)); } }
    group(S, ...at(30, 0), 7, 5, [board, board, clap, easy, cheer], at(-60, 0), .9); { const [x, z] = at(14, 17.5); S.camera(S.at(x, z, look(x, z, ...at(-160, 30)) + Math.PI)); } { const [x, z] = at(48, -23); if (S.clear(x, z, 2)) groomer(S, S.at(x, z, yaw + 2.5)); }
    for (const [v, u] of [[-52, 15], [-55, 16.2], [-90, -19]]) { const [x, z] = at(v, u); S.stand(x, z, look(x, z, 20, 560), photo, .1); }
  }
  { // the Col des Gentianes: the judges with their glasses, a screen, tents and everybody who came up with the cable car
    const J = S.at(413, -374, look(413, -374, ...FACE) + Math.PI), hj = Math.max(3.2, J.snow(-2.7, -1.5) + 2.6, J.snow(2.7, -1.5) + 2.6); S.judges(J, 5); J.box(0, hj - .82, -1.52, 5.4, .86, .04, DARK, [.6, .1]); const front = [[394, -402], [395.5, -380], [402, -364], [416, -356], [434, -350], [449, -338]]; S.boards(front, .9); crowd(S, front, 120, 6, FACE); { const F = S.at(441, -359, look(441, -359, 414, -388) + Math.PI); S.screen(F, 7.2); F.box(0, 2.08, .05, 7.2, .9, .05, DARK, [.6, .1]); } S.camera(S.at(401.5, -376, look(401, -376, ...FACE) + Math.PI));
    for (const [i, [x, z]] of [[408, -404], [412.5, -406], [417, -408], [434, -398], [438.5, -400]].entries()) { S.tent(S.at(x, z, .3), i & 1 ? SIGN.white : SIGN.black, 3.4); group(S, x, z + 1, 6, 3.4, [pockets, easy, phone, crossed, board], i & 1 ? FACE : null); } group(S, 419, -389, 40, 12, [pockets, easy, clap, phone, photo, crossed, wave], FACE, .7); group(S, 432, -418, 18, 12, [pockets, easy, board, phone], null);
    for (const [i, [x, z]] of [[391.5, -400], [393, -381], [399.5, -362], [415, -353], [434, -347], [451, -335]].entries()) S.mast(x, z, i & 1 ? SIGN.flagW : SIGN.flagB, 7.5); for (const [x, z] of [[402, -412], [424, -424], [446, -410]]) S.feather(x, z, SIGN.vblack);
    gentianes(S);
  }
}
// the station of the cable car on the col: a long box of concrete and sheet metal, a taller hall for the cabins at its north end, the terrace on the side of the glacier
function gentianes(S) {
  const F = S.at(425, -434, .06), g = F.g, y = F.snow(0, 6), y0 = y - 9, grey = [.36, .365, .37], conc = [.31, .305, .29], W = (s, h, w = 1.9, t = 1.5) => [s, y + h, w, t, 3, 2], row = Array.from({ length: 11 }, (_, i) => W(4 + i * 3.4, 4.2));
  gabled(S, F, { w: 17, l: 44, y0, eave: y + 7.2, ridge: y + 9.6, k: K.batten, col: grey, base: y - y0 + 2.4, basecol: conc, over: .7, win: [row, row], front: [W(4.2, 4.0, 3), W(8.5, 4.0, 3), W(12.8, 4.0, 3)], snow: .75, ice: .6 });
  const q = F.p(0, 0, 44.2), H = S.at(q.x, q.z, .06, F.m.elements[13]); gabled(S, H, { w: 21, l: 19, y0: y0 - 4, eave: y + 11.5, ridge: y + 12.6, k: K.batten, col: [.30, .31, .32], base: y - y0 + 5, basecol: conc, over: .5, snow: .6, ice: .4 });
  g.pen(K.timber); F.box(-11.6, y + 2.1, 16, 6, .16, 26, [.30, .22, .15], [.85, 0]); g.pen(K.frame); for (let v = 4; v <= 28; v += 3) { F.bar([-14.5, y + 2.1, v], [-14.5, y + 3.2, v], .025, GALV, STEELY); F.bar([-14.4, y - 5, v], [-14.4, y + 2.1, v], .07, GALV, STEELY); } for (const h of [2.65, 3.2]) F.bar([-14.5, y + h, 3.4], [-14.5, y + h, 28.6], .025, GALV, STEELY); g.pen();
  for (let i = 0; i < 9; i++) { const p = F.p(-9.6 - 4 * S.r(), 0, 5 + 22 * S.r()); S.stand(p.x, p.z, -1.3 + S.r(), [photo, easy, pockets, phone][i & 3], .3, F.m.elements[13] + y + 2.19); }
}
export const ALPS = { bec };
