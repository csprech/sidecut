// All measurements are in metres, in the local frame of the facade or feature.
import * as THREE from 'three';
import { noise } from '../util.js';
import { K } from './build.js';
import { DARK, WHITE } from './site.js';
import { POSE } from './crowd.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const brass = [.32, .21, .095], wood = [.29, .122, .05], stone = [.76, .77, .79];
const warm = [1, .64, .32], iron = [.054, .056, .061], concrete = [.86, .87, .88];
const hazard = [.92, .62, .04], cyan = [.04, .72, 1], mint = [.06, .88, .54];
const brickCol = [1.05, .92, .84], macbaStone = [1.08, 1.09, 1.12], loveGranite = [.96, .88, .85];
const M_BRICK = [0, 1], M_CONC = [1, 1], M_GRAN = [0, 0], M_PAVE = [1, 0];
const boxColors = [[.42, .11, .065], [.075, .13, .22], [.14, .19, .11], [.46, .29, .07]];
const stallColors = [[.54, .09, .045], [.74, .44, .09], [.09, .24, .23], [.58, .50, .34]];

// Snow collects against the riser, dwindles to bare patches in the
// middle of a flight and banks up at both cheeks.
export function stepSnow(F, center, width, y, back, depth, seed) {
  const n = Math.ceil(width / .38), g = F.g;
  g.pen(K.snow);
  let prev;
  for (let j = 0; j <= n; j++) {
    const t = j / n * 2 - 1, u = center + t * (width / 2 - .025);
    const fill = Math.max(0, .32 + .56 * t ** 4 + .64 * noise(u * 1.3, seed * .71));
    const h = .065 * fill, run = depth * Math.min(.66, .54 * fill);
    const row = [F.p(u, y + h, back), F.p(u, y + h * .42, back + run * .47), F.p(u, y - .006, back + run)];
    if (prev) for (let k = 0; k < 2; k++) g.quad(prev[k], row[k], row[k + 1], prev[k + 1], WHITE, [.82, 0]);
    prev = row;
  }
}

export function furniture(S, list = S.T.features) {
  for (const o of list) {
    const p = o.p, { stairs, subway, eltoro, hollywood16, multiStair, bench, coping, planterBox, container, dock, jersey, dumpster, stall, quay, battleship, macba, emb, loveLedge, bridgeArch, len, h0, h1, w } = p;
    if (!stairs && !subway && !eltoro && !hollywood16 && !multiStair && !bench && !coping && !planterBox && !container && !dock && !jersey && !dumpster && !stall && !quay && !battleship && !macba && !emb && !loveLedge && !bridgeArch) continue;
    const F = S.at(o.x, o.z, o.f?.r || 0, S.T.ground(o.x, o.z)), { g, box, bar } = F;
    const groundAt = (u, v) => { const q = F.p(u, 0, v); return S.T.ground(q.x, q.z) - F.m.elements[13]; };
    const rail = o.rails[0];
    const drop = rail ? rail.pts.at(-1)[1] - rail.pts[0][1] : 0;
    const top = v => h0 + drop * v / len;
    const seed = Math.abs(Math.round(o.x * 13 + o.z * 7)) | 0;

    if (bench) {
      g.pen(K.frame);
      for (const v of [.28, len - .28]) {
        const foot = groundAt(0, v);
        box(0, (foot + h0) / 2 - .09, v, w - .08, h0 - foot + .06, .115, iron);
        box(0, foot + .04, v, w + .05, .085, .27, iron);
      }
      box(0, h0 - .115, len / 2, w, .095, len, iron);
      g.pen(K.plank);
      for (let i = 0; i < 5; i++) box((i - 2) * w / 5, h0 - .036, len / 2, w / 5 - .008, .072, len, wood);
      g.pen(K.rail);
      for (const k of [-1, 1]) box(k * w / 2, h0 - .036, len / 2, .022, .07, len, brass);
    } else if (hollywood16) {
      // Iconic Hollywood High 16-Stair: exposed weathered cream-concrete steps with windblown snow tucked only into inner riser corners.
      const steps = 16, depth = len / steps;
      for (let i = 0; i < steps; i++) {
        const v = (i + .5) * depth, y = top(v) - h1;
        g.pen(K.masonry); box(1.5, y - .55, v, 7.8, 1.1, depth, [.84, .81, .76], M_CONC);
        stepSnow(F, 1.5, 7.6, y, v - depth / 2, depth, seed + i);
        g.pen(K.frame); box(1.5, y - .032, v + depth * .5, 7.8, .036, .024, iron);
      }
    } else if (eltoro) {
      // Iconic El Toro 20-Stair: exposed weathered poured-concrete 20-step staircase with patchy drifted snow tucked against step risers.
      const steps = 20, depth = len / steps;
      for (let i = 0; i < steps; i++) {
        const v = (i + .5) * depth, y = top(v) - h1;
        g.pen(K.masonry); box(0, y - .55, v, 8.4, 1.1, depth, [.74, .71, .67], M_CONC);
        stepSnow(F, 0, 8.2, y, v - depth / 2, depth, seed + i);
        g.pen(K.frame); box(0, y - .032, v + depth * .5, 8.4, .036, .024, iron);
      }
    } else if (multiStair && rail) {
      // Famous Nordic 3-flight dressed granite hillside staircase with exposed dark granite treads & thin snow tucked against risers.
      const pts = rail.pts, nSteps = 22, depth = len / nSteps;
      const sampleH = v => {
        const s = v / len * rail.len;
        let k = 0; while (k < pts.length - 2 && s > rail.S[k + 1]) k++;
        const t = (s - rail.S[k]) / (rail.S[k + 1] - rail.S[k] || 1);
        return (pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t) - F.m.elements[13] - h1;
      };
      for (let i = 0; i < nSteps; i++) {
        const v = (i + .5) * depth, y = sampleH(v);
        g.pen(K.masonry); box(0, y - .6, v, 4.8, 1.2, depth, [.62, .64, .68], M_GRAN);
        stepSnow(F, 0, 4.68, y, v - depth / 2, depth, seed + i);
        g.pen(K.frame); box(0, y - .032, v + depth * .5, 4.8, .034, .022, iron);
      }
    } else if (stairs || subway) {
      // A flight follows the same descent as the handrail. Exposed steps use real weathered poured concrete / granite masonry.
      const dir = stairs || subway;
      const steps = Math.max(4, Math.round(-drop / .165)), depth = len / steps;
      for (let i = 0; i < steps; i++) {
        const v = (i + .5) * depth, y = top(v) - h1;
        g.pen(K.masonry); box(dir * .98, y - .47, v, 1.96, .9, depth, [.74, .72, .69], subway ? M_CONC : M_GRAN);
        stepSnow(F, dir * .98, 1.88, y, v - depth / 2, depth, seed + i);
        g.pen(K.frame); box(dir * .98, y - .034, v + depth * .5, 1.96, .036, .02, iron);
      }
      if (subway) {
        // Tokyo Metro entrance shelter: high glass-and-steel canopy over the
        // lower steps with an illuminated station fascia sign clear of the rider.
        const v0 = len * .42, v1 = len + .6, yTop = top(v0) + 2.45, yEnd = top(v1) + 2.65;
        const ym = (yTop + yEnd) / 2, sl = Math.atan2(yEnd - yTop, v1 - v0), cLen = Math.hypot(v1 - v0, yEnd - yTop);
        const outer = dir * 2.18, inner = -dir * .18, midU = (outer + inner) / 2, cw = Math.abs(outer - inner) + .35;
        g.pen(K.frame);
        for (const v of [v0 + .3, v1 - .3]) {
          const fy = groundAt(outer, v), hy = v < len * .7 ? yTop : yEnd;
          bar([outer, fy - .2, v], [outer, hy, v], .07, [.18, .21, .24]);
        }
        box(midU, ym, (v0 + v1) / 2, cw, .14, cLen, [.15, .18, .22], [.4, .5], 0, sl);
        g.pen(K.snow);
        box(midU, ym + .11, (v0 + v1) / 2, cw + .08, .09, cLen + .08, WHITE, [.85, 0], 0, sl);
        // Illuminated Tokyo Metro header fascia facing uphill toward approaching riders.
        g.pen(K.frame);
        box(midU, yTop - .22, v0, cw + .1, .52, .22, DARK);
        g.pen(K.neon);
        box(midU, yTop - .22, v0 - .12, cw - .18, .28, .05, seed % 2 ? cyan : mint);
        box(outer - dir * .08, ym - .1, (v0 + v1) / 2, .06, .08, cLen - .4, warm, [.5, 0], 0, sl);
      }
    } else if (coping) {
      const wallCol = p.eltoroWall ? brickCol : p.hollywoodHubba ? [.94, .91, .86] : stone;
      const wallTile = p.eltoroWall ? M_BRICK : p.hollywoodHubba ? M_CONC : M_GRAN;
      const capCol = p.eltoroWall ? [.88, .86, .82] : p.hollywoodHubba ? [.96, .94, .90] : [.82, .84, .88];
      if (rail && p.kinks) {
        // Multi-segment kinked hubba wall (e.g. Oslo 3-flight flanking dressed granite hubbas)
        const pts = rail.pts;
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], segL = Math.hypot(dx, dz) || 1;
          const sx = -dz / segL, sz = dx / segL, hw = w / 2;
          const ga = S.T.ground(a[0], a[2]) - .35, gb = S.T.ground(b[0], b[2]) - .35;
          const P = (pt, u, y) => V(pt[0] + sx * u, y, pt[2] + sz * u);
          g.pen(K.masonry);
          g.quad(P(a, hw, a[1] - .01), P(a, -hw, a[1] - .01), P(b, -hw, b[1] - .01), P(b, hw, b[1] - .01), capCol, M_GRAN);
          for (const k of [-1, 1]) {
            const q0 = P(a, k * hw, a[1] - .01), q1 = P(b, k * hw, b[1] - .01), q2 = P(b, k * hw, gb), q3 = P(a, k * hw, ga);
            if (k > 0) g.quad(q0, q1, q2, q3, wallCol, wallTile); else g.quad(q1, q0, q3, q2, wallCol, wallTile);
          }
          g.pen(K.rail);
          for (const k of [-1, 1]) g.tube([P(a, k * hw, a[1] - .02), P(b, k * hw, b[1] - .02)], .02, iron, [.35, .6], 6, false);
        }
      } else {
        g.pen(K.masonry);
        // One continuous wall follows the rake of the cap. Stacked
        // upright boxes used to leave triangular gaps under the coping.
        const face = (u, v, inset) => F.p(u, top(v) - inset, v);
        const hw = w / 2;
        for (const k of [-hw, hw]) {
          g.quad(face(k, 0, .12), face(k, len, .12), face(k, len, 1.2), face(k, 0, 1.2), wallCol, wallTile);
        }
        for (const v of [0, len]) {
          g.quad(face(-hw, v, .12), face(hw, v, .12), face(hw, v, 1.2), face(-hw, v, 1.2), wallCol, wallTile);
        }
        box(0, top(len / 2) - .076, len / 2, w + .02, .15, Math.hypot(len, drop), capCol, M_CONC, 0, Math.atan2(drop, len));
        g.pen(K.rail);
        for (const k of [-1, 1]) bar([k * w / 2, h0 - .02, 0], [k * w / 2, top(len) - .02, len], .02, iron);
      }
    } else if (battleship && rail) {
      // Iconic snowboard-video Battleship bevelled board-formed brutalist concrete double-kink hubba!
      const pts = rail.pts, hw = w / 2, baseW = hw + .22;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], segL = Math.hypot(dx, dz) || 1;
        const sx = -dz / segL, sz = dx / segL;
        const ga = S.T.ground(a[0], a[2]) - .35, gb = S.T.ground(b[0], b[2]) - .35;
        const P = (pt, u, y) => V(pt[0] + sx * u, y, pt[2] + sz * u);
        g.pen(K.masonry);
        g.quad(P(a, hw, a[1] - .012), P(a, -hw, a[1] - .012), P(b, -hw, b[1] - .012), P(b, hw, b[1] - .012), [.82, .84, .88], M_CONC);
        for (const k of [-1, 1]) {
          const a0 = P(a, k * hw, a[1] - .012), b0 = P(b, k * hw, b[1] - .012);
          const a1 = P(a, k * baseW, ga), b1 = P(b, k * baseW, gb);
          if (k > 0) g.quad(a0, b0, b1, a1, [.66, .68, .72], M_CONC);
          else g.quad(b0, a0, a1, b1, [.66, .68, .72], M_CONC);
        }
        g.pen(K.rail);
        for (const k of [-1, 1]) g.tube([P(a, k * (hw - .01), a[1] - .02), P(b, k * (hw - .01), b[1] - .02)], .028, [.62, .64, .67], [.3, .8], 8, false);
      }
    } else if (macba) {
      // World-famous MACBA crisp sleek white-granite Big Ledge & 4-Block drop!
      const sl = Math.atan2(drop, len), full = Math.hypot(len, drop), ym = top(len / 2);
      const foot = Math.min(groundAt(0, 0), groundAt(0, len)) - .45;
      const bodyH = Math.max(.5, ym - foot - .04);
      g.pen(K.masonry);
      box(0, ym - bodyH / 2 - .02, len / 2, w - .04, bodyH, full, [1.06, 1.07, 1.09], M_GRAN, 0, sl);
      box(0, ym - .05, len / 2, w + .04, .1, full + .04, [1.12, 1.13, 1.15], M_GRAN, 0, sl);
      if (p.macba4) {
        for (let s = 0; s < 4; s++) {
          const sv = (s + .5) * len / 4, sy = top(sv) - .06 - s * .14;
          box(w / 2 + 1.1, sy - .4, sv, 2.1, .8, len / 4 - .02, [1.06, 1.07, 1.09], M_GRAN);
          g.pen(K.snow); box(w / 2 + 1.1, sy + .01, sv, 2.04, .035, len / 4 - .08, WHITE); g.pen(K.masonry);
        }
      }
      g.pen(K.rail);
      for (const k of [-1, 1]) bar([k * (w / 2 + .01), h0 - .02, 0], [k * (w / 2 + .01), top(len) - .02, len], .022, [.58, .60, .63]);
    } else if (emb) {
      // Classic Embarcadero ("EMB") stacked running-bond brick risers & overhanging concrete slab manual pads!
      if (rail && rail.pts.length > 3) {
        const pts = rail.pts, hw = w / 2;
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], segL = Math.hypot(dx, dz) || 1;
          const sx = -dz / segL, sz = dx / segL;
          const ga = S.T.ground(a[0], a[2]) - .35, gb = S.T.ground(b[0], b[2]) - .35;
          const P = (pt, u, y) => V(pt[0] + sx * u, y, pt[2] + sz * u);
          g.pen(K.masonry);
          g.quad(P(a, hw, a[1] - .012), P(a, -hw, a[1] - .012), P(b, -hw, b[1] - .012), P(b, hw, b[1] - .012), [.92, .90, .86], M_CONC);
          for (const k of [-1, 1]) {
            const a0 = P(a, k * hw, a[1] - .012), b0 = P(b, k * hw, b[1] - .012);
            const a1 = P(a, k * (hw - .04), ga), b1 = P(b, k * (hw - .04), gb);
            if (k > 0) g.quad(a0, b0, b1, a1, [1.02, .88, .80], M_BRICK); else g.quad(b0, a0, a1, b1, [1.02, .88, .80], M_BRICK);
          }
          g.pen(K.rail);
          for (const k of [-1, 1]) g.tube([P(a, k * hw, a[1] - .02), P(b, k * hw, b[1] - .02)], .022, [.56, .58, .60], [.35, .6], 6, false);
        }
      } else {
        const sl = Math.atan2(drop, len), full = Math.hypot(len, drop), ym = top(len / 2);
        const foot = Math.min(groundAt(0, 0), groundAt(0, len)) - .45;
        const bodyH = Math.max(.45, ym - foot - .12);
        g.pen(K.masonry);
        box(0, ym - bodyH / 2 - .1, len / 2, w - .16, bodyH, full - .14, [1.02, .88, .80], M_BRICK, 0, sl);
        box(0, ym - .06, len / 2, w + .04, .12, full + .06, [.94, .92, .88], M_CONC, 0, sl);
        g.pen(K.rail);
        for (const k of [-1, 1]) bar([k * (w / 2 + .01), h0 - .02, 0], [k * (w / 2 + .01), top(len) - .02, len], .024, [.56, .58, .60]);
      }
    } else if (loveLedge) {
      // Classic LOVE Park dressed pale pink-grey Philadelphia granite fountain ledges!
      const sl = Math.atan2(drop, len), full = Math.hypot(len, drop), ym = top(len / 2);
      const segs = Math.max(4, Math.round(len / 2.2));
      g.pen(K.masonry);
      for (let i = 0; i < segs; i++) {
        const v = len * (i + .5) / segs, y = top(v), fy = groundAt(0, v) - .4, bh = Math.max(.45, y - fy - .12);
        box(0, fy + bh / 2, v, w - .08, bh, len / segs - .03, loveGranite, M_GRAN);
      }
      box(0, ym - .065, len / 2, w + .06, .13, full, [1.02, .95, .92], M_GRAN, 0, sl);
      g.pen(K.rail);
      for (const k of [-1, 1]) bar([k * (w / 2 + .02), h0 - .02, 0], [k * (w / 2 + .02), top(len) - .02, len], .024, [.54, .56, .58]);
    } else if (bridgeArch && rail) {
      // Famous Old Quebec Arched Dressed-Stone Footbridge Rainbow!
      const pts = rail.pts, hw = w / 2;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], segL = Math.hypot(dx, dz) || 1;
        const sx = -dz / segL, sz = dx / segL;
        const t = (i + .5) / (pts.length - 1), archCut = Math.sin(t * Math.PI);
        const ga = S.T.ground(a[0], a[2]), gb = S.T.ground(b[0], b[2]);
        // Hollow stone arch cutout under the middle of the bridge span!
        const yaBot = archCut > .28 ? Math.max(ga - .3, a[1] - .78) : ga - .4;
        const ybBot = archCut > .28 ? Math.max(gb - .3, b[1] - .78) : gb - .4;
        const P = (pt, u, y) => V(pt[0] + sx * u, y, pt[2] + sz * u);
        g.pen(K.masonry);
        g.quad(P(a, hw, a[1] - .015), P(a, -hw, a[1] - .015), P(b, -hw, b[1] - .015), P(b, hw, b[1] - .015), [.80, .78, .75], M_GRAN);
        for (const k of [-1, 1]) {
          const a0 = P(a, k * hw, a[1] - .015), b0 = P(b, k * hw, b[1] - .015);
          const a1 = P(a, k * (hw + .08), yaBot), b1 = P(b, k * (hw + .08), ybBot);
          if (k > 0) g.quad(a0, b0, b1, a1, [.66, .64, .61], M_GRAN);
          else g.quad(b0, a0, a1, b1, [.66, .64, .61], M_GRAN);
        }
        g.pen(K.rail);
        for (const k of [-1, 1]) g.tube([P(a, k * hw, a[1] - .02), P(b, k * hw, b[1] - .02)], .026, iron, [.35, .7], 8, false);
      }
    } else if (planterBox) {
      // Modern Tokyo dressed granite plaza planter with brushed steel grind coping and warm recessed toe-kick LED glow.
      const sl = Math.atan2(drop, len), full = Math.hypot(len, drop), ym = top(len / 2);
      const segs = Math.max(3, Math.round(len / 3));
      g.pen(K.masonry);
      for (let i = 0; i < segs; i++) {
        const v = len * (i + .5) / segs, y = top(v), f = groundAt(0, v) - .35, bh = Math.max(.4, y - f - .1);
        box(0, f + bh / 2, v, w - .1, bh, len / segs - .03, [.68, .70, .74], M_GRAN);
      }
      box(0, ym - .055, len / 2, w + .04, .11, full, [.84, .86, .90], M_GRAN, 0, sl);
      g.pen(K.snow);
      box(0, ym + .005, len / 2, w - .26, .04, full - .35, WHITE, [.85, 0], 0, sl);
      g.pen(K.rail);
      for (const k of [-1, 1]) bar([k * (w / 2 + .01), h0 - .02, 0], [k * (w / 2 + .01), top(len) - .02, len], .022, [.58, .60, .63]);
      g.pen(K.neon);
      for (const k of [-1, 1]) box(k * (w / 2 - .03), ym - .14, len / 2, .035, .045, full - .3, warm, [.5, 0], 0, sl);
    } else if (container) {
      // Brooklyn corrugated steel ISO shipping container resting solidly in the snow.
      const col = boxColors[seed % boxColors.length];
      const darkCol = col.map(c => c * .58);
      const sl = Math.atan2(drop, len), full = Math.hypot(len, drop), ym = top(len / 2);
      const foot = Math.min(groundAt(0, 0), groundAt(0, len)) - .55;
      const bodyH = Math.max(.9, ym - foot - .04);
      g.pen(K.frame);
      // Main steel shell
      box(0, ym - bodyH / 2 - .02, len / 2, w - .08, bodyH, full - .06, col, [.58, .35], 0, sl);
      // Vertical corrugated side ribs
      const ribs = Math.max(6, Math.round(len / .68));
      for (let i = 1; i < ribs; i++) {
        const v = len * i / ribs, y = top(v), fy = groundAt(0, v) - .4, rh = Math.max(.5, y - fy - .12);
        for (const k of [-1, 1]) box(k * (w / 2 - .03), fy + rh / 2, v, .055, rh, .24, darkCol, [.55, .4]);
      }
      // Corner steel posts, end cargo door bars & top/bottom frame rails
      for (const v of [.1, len - .1]) {
        const y = top(v), fy = groundAt(0, v) - .45, ph = Math.max(.6, y - fy);
        for (const k of [-1, 1]) box(k * (w / 2 - .06), fy + ph / 2, v, .14, ph, .16, darkCol, [.45, .5]);
        // Cargo door lock rods on both ends
        for (const u of [-.38, -.16, .16, .38]) bar([u, fy + .15, v + (v < 1 ? -.06 : .06)], [u, y - .12, v + (v < 1 ? -.06 : .06)], .022, [.48, .50, .52]);
      }
      // Roof panel & grindable top edge rails
      box(0, ym - .03, len / 2, w - .04, .06, full, darkCol, [.46, .42], 0, sl);
      g.pen(K.snow);
      box(0, ym + .004, len / 2, w - .34, .03, full - .4, WHITE, [.86, 0], 0, sl);
      g.pen(K.rail);
      for (const k of [-1, 1]) bar([k * (w / 2 - .015), h0 - .02, 0], [k * (w / 2 - .015), top(len) - .02, len], .026, [.52, .54, .56]);
    } else if (dock) {
      // Brooklyn poured-concrete warehouse loading dock with black rubber bumpers & yellow hazard stripe.
      const sl = Math.atan2(drop, len), full = Math.hypot(len, drop), ym = top(len / 2);
      const foot = Math.min(groundAt(0, 0), groundAt(0, len)) - .5;
      const bodyH = Math.max(.8, ym - foot - .04);
      g.pen(K.masonry);
      box(0, ym - bodyH / 2 - .02, len / 2, w - .06, bodyH, full, concrete, M_CONC, 0, sl);
      // Hazard stripe & steel coping along outer side
      const edgeSide = Math.sign(dock) || 1;
      g.pen(K.frame);
      box(edgeSide * (w / 2 - .01), ym - .11, len / 2, .05, .14, full, hazard, [.55, .1], 0, sl);
      const nb = Math.max(3, Math.round(len / 2.8));
      for (let i = 0; i < nb; i++) {
        const v = len * (i + .5) / nb, y = top(v);
        box(edgeSide * (w / 2 + .04), y - .36, v, .12, .44, .22, DARK, [.85, 0]);
        box(edgeSide * (w / 2 - .01), y - .11, v, .058, .145, .42, DARK, [.6, .1]);
      }
      g.pen(K.rail);
      for (const k of [-1, 1]) bar([k * (w / 2 - .01), h0 - .02, 0], [k * (w / 2 - .01), top(len) - .02, len], .024, [.56, .58, .60]);
    } else if (jersey && rail) {
      // Precast concrete NYC Jersey barrier rendered along the exact rail polyline with poured concrete texture.
      const pts = rail.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], segL = Math.hypot(dx, dz) || 1;
        const sx = -dz / segL, sz = dx / segL;
        const ga = S.T.ground(a[0], a[2]) - .28, gb = S.T.ground(b[0], b[2]) - .28;
        const P = (pt, u, y) => V(pt[0] + sx * u, y, pt[2] + sz * u);
        const wt = .13, wm = .21, wb = .34;
        const yaT = a[1] - .015, ybT = b[1] - .015;
        const yaM = Math.max(ga + .16, yaT - .46), ybM = Math.max(gb + .16, ybT - .46);
        g.pen(K.masonry);
        g.quad(P(a, wt, yaT), P(a, -wt, yaT), P(b, -wt, ybT), P(b, wt, ybT), [.92, .92, .94], M_CONC);
        for (const k of [-1, 1]) {
          const a0 = P(a, k * wt, yaT), b0 = P(b, k * wt, ybT);
          const a1 = P(a, k * wm, yaM), b1 = P(b, k * wm, ybM);
          const a2 = P(a, k * wb, ga), b2 = P(b, k * wb, gb);
          if (k > 0) {
            g.quad(a0, b0, b1, a1, concrete, M_CONC);
            g.quad(a1, b1, b2, a2, [.72, .73, .75], M_CONC);
          } else {
            g.quad(b0, a0, a1, b1, concrete, M_CONC);
            g.quad(b1, a1, a2, b2, [.72, .73, .75], M_CONC);
          }
        }
        g.pen(K.rail);
        g.tube([V(a[0], yaT, a[2]), V(b[0], ybT, b[2])], .032, [.52, .53, .55], [.4, .5], 6, false);
        if (i === 0) {
          g.pen(K.masonry);
          g.quad(P(a, -wt, yaT), P(a, wt, yaT), P(a, wb, ga), P(a, -wb, ga), [.76, .76, .78], M_CONC);
        }
        if (i === pts.length - 2) {
          g.pen(K.masonry);
          g.quad(P(b, wt, ybT), P(b, -wt, ybT), P(b, -wb, gb), P(b, wb, gb), [.76, .76, .78], M_CONC);
        }
      }
    } else if (dumpster) {
      // Brooklyn steel roll-off dumpster with sloped lid & side forklift pockets.
      const col = seed % 2 ? [.075, .20, .12] : [.08, .15, .26];
      const sl = Math.atan2(drop, len), full = Math.hypot(len, drop), ym = top(len / 2);
      const foot = Math.min(groundAt(0, 0), groundAt(0, len)) - .35;
      const bodyH = Math.max(.75, ym - foot - .06);
      g.pen(K.frame);
      box(0, ym - bodyH / 2 - .05, len / 2, w - .08, bodyH, full - .08, col, [.62, .3], 0, sl);
      // Heavy sloped lid + forklift sleeves
      box(0, ym - .035, len / 2, w + .04, .07, full + .04, DARK, [.55, .15], 0, sl);
      for (const k of [-1, 1]) {
        box(k * (w / 2), ym - bodyH * .45, len / 2, .12, .22, full * .72, col.map(c => c * .65), [.55, .35], 0, sl);
        box(k * (w / 2 - .02), ym - .14, len / 2, .05, .07, full, hazard, [.55, .1], 0, sl);
      }
      g.pen(K.rail);
      for (const k of [-1, 1]) bar([k * (w / 2 + .01), h0 - .02, 0], [k * (w / 2 + .01), top(len) - .02, len], .022, iron);
    } else if (stall) {
      // Bergen painted Nordic timber market stall / wharf booth with warm window & snow roof.
      const col = stallColors[seed % stallColors.length];
      const sl = Math.atan2(drop, len), full = Math.hypot(len, drop), ym = top(len / 2);
      const foot = Math.min(groundAt(0, 0), groundAt(0, len)) - .4;
      const bodyH = Math.max(.9, ym - foot - .14);
      g.pen(K.board);
      box(0, ym - bodyH / 2 - .12, len / 2, w - .24, bodyH, full - .24, col, [.72, 0], 0, sl);
      // Warm glowing market counter windows along both sides
      g.pen(K.neon);
      for (const k of [-1, 1]) box(k * (w / 2 - .11), ym - .48, len / 2, .04, .42, full - .9, warm, [.5, 0], 0, sl);
      // White painted timber corner posts & counter shelf
      g.pen(K.plank);
      for (const v of [.18, len - .18]) {
        const y = top(v), fy = groundAt(0, v) - .35;
        for (const k of [-1, 1]) box(k * (w / 2 - .1), (y + fy) / 2, v, .14, y - fy, .14, [.86, .81, .70]);
      }
      for (const k of [-1, 1]) box(k * (w / 2 - .02), ym - .72, len / 2, .22, .07, full - .4, wood, [.78, 0], 0, sl);
      // Overhanging timber roof slab + iron roof flashing
      g.pen(K.frame);
      box(0, ym - .06, len / 2, w + .08, .12, full + .24, [.16, .17, .19], [.62, .15], 0, sl);
      g.pen(K.snow);
      box(0, ym + .01, len / 2, w - .12, .05, full + .08, WHITE, [.86, 0], 0, sl);
      g.pen(K.rail);
      for (const k of [-1, 1]) bar([k * (w / 2 + .03), h0 - .02, 0], [k * (w / 2 + .03), top(len) - .02, len], .022, iron);
    } else if (quay) {
      // Bergen / Nordic dressed granite harbor / terrace retaining wall with capstones & iron edge.
      const sl = Math.atan2(drop, len), full = Math.hypot(len, drop), ym = top(len / 2);
      const segs = Math.max(4, Math.round(len / 1.8));
      g.pen(K.masonry);
      for (let i = 0; i < segs; i++) {
        const v = len * (i + .5) / segs, y = top(v), fy = groundAt(0, v) - .4, bh = Math.max(.45, y - fy - .12);
        const shade = .74 + (i % 3) * .05;
        box(0, fy + bh / 2, v, w - .06, bh, len / segs - .03, [shade, shade * 1.02, shade * 1.06], M_GRAN);
      }
      box(0, ym - .065, len / 2, w + .04, .13, full, [.84, .86, .90], M_GRAN, 0, sl);
      g.pen(K.rail);
      for (const k of [-1, 1]) bar([k * (w / 2 + .01), h0 - .02, 0], [k * (w / 2 + .01), top(len) - .02, len], .022, iron);
    }
  }
}

// Each frontage is stepped into the hillside at the height of its own entrance.
export function shops(F, face, d, type, R, secondary) {
  const { g, p, box, bar, snow } = F, dir = Math.sign(face), n = Math.max(1, Math.round(d / 8));
  for (let i = 0; i < n; i++) {
    const v = (i + .5) * d / n - d / 2, y = snow(face, v), a = d / n / 2 - .09;
    const tile = (type === 'tokyo' ? R() * 4 : (type === 'brooklyn' ? 4 : 6) + R() * 2) | 0;
    const tx = (tile % 2) * .5 + .005, ty = .75 - Math.floor(tile / 2) * .25 + .003;
    const height = 3.72 + R() * .55, roof = y + height, lip = face + dir * .45;
    g.pen(K.frame);
    box(face, y + 1.32, v, .78, 5.1, 2 * a + .14, iron);
    g.pen(K.shop);
    const Q = (x, h) => p(lip, h, v + dir * x);
    g.quad(Q(-a, y - .18), Q(a, y - .18), Q(a, roof), Q(-a, roof), [1, .96, .9], [.4, 0], null,
      [[tx, ty], [tx + .49, ty], [tx + .49, ty + .244], [tx, ty + .244]]);
    g.pen(K.frame);
    for (const k of [-1, 1]) box(lip, y + 1.5, v + k * a, .32, 5, .16, iron);
    box(lip, roof - .03, v, .8, .16, 2 * a + .12, iron);
    g.pen(K.snow); box(lip, roof + .08, v, .82, .115, 2 * a + .14, WHITE);
    if (secondary) continue;
    g.pen(K.frame);
    const awning = tile === 2 || tile === 5 || R() < .3, depth = awning ? 1.22 : .38;
    const beam = lip + dir * depth;
    box(lip + dir * depth / 2, roof - 1.15, v, depth, .085, 2 * a, iron);
    box(beam, roof - 1.215, v, .09, .19, 2 * a, awning ? [wood, iron, [.28, .035, .025]][tile % 3] : iron);
    g.pen(K.snow); box(lip + dir * depth / 2, roof - 1.08, v, depth + .045, .085, 2 * a, WHITE);
    g.pen(K.neon);
    for (const j of [-.66, 0, .66]) box(beam - dir * .12, roof - 1.205, v + j * a, .13, .035, .22, warm);
    g.pen(K.frame);
    bar([lip + dir * .18, y - .6, v + a - .12], [lip + dir * .18, roof + 2, v + a - .12], .06, iron);
    if (tile === 2 || tile === 3) {
      const u = lip + dir * .84;
      for (let j = -1; j <= 1; j++) {
        const t = v + j * a * .61;
        bar([u, roof - 1, t], [u, roof - 1.45, t], .025, iron);
        g.pen(K.neon);
        g.tube([p(u, roof - 1.63, t), p(u, roof - 1.56, t), p(u, roof - 1.3, t), p(u, roof - 1.23, t)],
          q => .105 + .07 * Math.sin(q * Math.PI), tile === 2 ? [.92, .12, .035] : warm, [.66, 0], 8);
        g.pen(K.frame);
      }
    }
  }
}

function palmTree(g, p, box, side, R, planterCol) {
  // Tall snow-dusted Southern California / San Francisco Mexican fan palm!
  g.pen(K.stone); box(0, .24, 0, .96, .62, .96, planterCol);
  g.pen(K.snow); box(0, .58, 0, 1.0, .1, 1.0, WHITE);
  const H = 7.4 + R() * 4.2, lean = -side * (.45 + R() * .65), sway = (R() - .5) * .6;
  const trunk = Array.from({ length: 6 }, (_, i) => {
    const t = i / 5, bend = Math.sin(t * Math.PI * .75);
    return p(lean * t + .22 * bend * -side, .45 + H * t, sway * t);
  });
  g.pen(K.bark);
  g.tube(trunk, t => .21 - .08 * t, [.29, .23, .17], [.9, 0], 7);
  const tx = lean + .22 * Math.sin(.75 * Math.PI) * -side, ty = .45 + H, tz = sway;
  // Dried palm frond skirt just beneath the green crown
  g.pen(K.bark);
  g.tube([p(tx, ty - .75, tz), p(tx, ty - .05, tz)], t => .34 - .12 * t, [.34, .24, .15], [.92, 0], 7);
  // Fan palms have upright new growth above a skirt of drooping leaves.
  // Divide each pleated blade into fingers with uneven, split tips.
  g.pen(K.plain);
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4 + sway, dx = Math.cos(a), dz = Math.sin(a);
    const age = i / 17, pitch = 1.1 - age * 1.75, len = 2.15 + .45 * Math.sin(i * 13 + H);
    const point = (t, w, fall) => {
      const r = len * t * Math.cos(pitch);
      return p(tx + dx * r - dz * w, ty + len * t * Math.sin(pitch) - fall, tz + dz * r + dx * w);
    };
    const leaf = age > .86 ? [.20, .145, .064] : [.064 + age*.03, .19 - age*.07, .064];
    g.quad(point(0, -.04, 0), point(0, .04, 0), point(.5, .12, .03), point(.5, -.12, .03), leaf, [.78, 0]);
    const fold = j => point(.72 - .09 * j*j, j * .62, .07 + .2 * j*j);
    const tip = j => point(1 - .17 * j*j, j * .86, .22 + age*.46 + .12*Math.sin(j*16 + i));
    for (let j = -4; j < 4; j++) {
      const l = j / 4, r = l + .25;
      const col = j % 2 ? leaf : leaf.map(c => c * 1.26);
      g.quad(point(.5, .12*l, .03), point(.5, .12*r, .03), fold(r), fold(l), col, [.78, 0]);
      g.quad(fold(l), fold(r), tip(r - .10), tip(l + .10), col, [.78, 0]);
    }
  }
}

export function sidewalk(S, s) {
  const R = S.r, raw = s.theme || s.park;
  const theme = raw === 'tokyo' ? 'tokyo-shibuya' : raw === 'brooklyn' ? 'manhattan-bridge' : raw;
  const tokyo = theme === 'tokyo-shibuya', brook = theme === 'manhattan-bridge';
  const cali = theme === 'socal-school' || theme === 'artdeco-school' || theme === 'carlsbad-campus' || theme === 'sf-emb';
  for (const item of s.sidewalk) {
    const { x, z, tree } = item, side = item.side ?? (Math.sign(x) || 1);
    const { g, p, box, bar } = S.at(x, z);
    // Small drifts, planters, city-specific street props and regional street trees.
    S.heap(x + .45 * side, z, .67, .22);
    if (tree) {
      if (tokyo && R() < .35) {
        // Glowing Japanese street vending machine tucked beside the sidewalk!
        const col = R() < .5 ? [.78, .80, .84] : [.68, .10, .07];
        g.pen(K.frame); box(0, .92, 0, .74, 1.84, 1.12, col, [.38, .1]);
        g.pen(K.neon); box(-side * .38, 1.24, 0, .04, .78, .92, [.85, .94, 1]);
        g.pen(K.frame); box(-side * .38, .52, 0, .05, .36, .76, DARK);
        g.pen(K.snow); box(0, 1.89, 0, .78, .1, 1.16, WHITE);
        continue;
      }
      if (brook && R() < .34) {
        // Classic NYC cast-iron fire hydrant
        g.pen(K.frame);
        g.tube([p(0, -.1), p(0, .76)], .13, [.62, .08, .05], [.45, .3], 8);
        g.tube([p(0, .76), p(0, .9)], t => .15 * (1 - t * .6), [.62, .08, .05], [.45, .3], 8);
        bar([-.19, .54, 0], [.19, .54, 0], .065, [.62, .08, .05]);
        g.pen(K.snow); box(0, .91, 0, .24, .06, .24, WHITE);
        continue;
      }
      if (cali) {
        const planterCol = theme === 'artdeco-school' ? [.68, .66, .62] : [.50, .28, .18];
        if (R() < .16) {
          g.pen(K.frame); box(0, .48, 0, .68, 1.05, .68, planterCol, [.8, 0]);
          g.pen(K.frame); box(0, 1.05, 0, .74, .10, .74, DARK);
          g.pen(K.snow); box(0, 1.14, 0, .70, .08, .70, WHITE);
          continue;
        }
        palmTree(g, p, box, side, R, planterCol);
        continue;
      }
      if ((theme === 'philly-civic' || theme === 'barcelona-macba' || theme === 'quebec-old') && R() < .35) {
        // Civic granite / Catalan stone / Old Quebec wrought-iron bollard
        const bCol = theme === 'philly-civic' ? loveGranite : theme === 'barcelona-macba' ? [.22, .23, .25] : [.14, .15, .17];
        g.pen(K.stone);
        g.tube([p(0, -.1), p(0, .86)], t => .16 - .03 * t, bCol, [.72, .1], 8);
        g.pen(K.snow); box(0, .90, 0, .26, .08, .26, WHITE);
        continue;
      }
      if ((theme === 'bergen' || theme === 'oslo-nordic') && R() < .34) {
        // Nordic harbor wooden barrel planter
        g.pen(K.plank);
        g.tube([p(0, -.1), p(0, .72)], t => .32 + .05 * Math.sin(t * Math.PI), wood, [.82, 0], 10);
        g.pen(K.frame);
        for (const y of [.18, .54]) g.tube([p(0, y), p(0, y + .05)], .375, iron, [.45, .5], 10);
        g.pen(K.snow); box(0, .76, 0, .64, .12, .64, WHITE);
        continue;
      }
      const boxCol = theme === 'philly-civic' ? loveGranite : theme === 'barcelona-macba' ? macbaStone : iron;
      g.pen(theme === 'philly-civic' || theme === 'barcelona-macba' ? K.stone : K.frame);
      box(0, .18, 0, .78, .65, .94, boxCol);
      g.pen(K.snow); box(0, .55, 0, .82, .12, .98, WHITE);
      const root = p(0, .46), trunk = p(-.24 * side, 2.45);
      g.pen(K.bark); g.tube([root, trunk], t => .11 - .055 * t, [.088, .063, .044], [.88, 0], 6);
      for (let j = 0; j < 8; j++) {
        const a = R() * 6.28, r = .65 + R() * 1.35;
        const u = Math.cos(a) * r - side * .82, v = Math.sin(a) * r, h = 4.1 + R() * 2.7;
        const fork = [u * .55, h * .68 + .84, v * .48], tip = [u, h, v];
        g.pen(K.bark); bar([-.24 * side, 2.44, 0], fork, .038, iron); bar(fork, tip, .023, iron);
        for (const k of [-1, 1]) {
          const end = [u + k * .64, h + .24 * R(), v + k * .55];
          bar(fork, end, .018, iron);
          for (let t = 0; t < 3; t++) {
            const start = fork.map((value, i) => value + (end[i] - value) * (.45 + t * .18));
            bar(start, [start[0] + k * .43, start[1] + .32, start[2] + (t - 1) * .4], .009, iron);
          }
        }
        g.pen(K.snow); bar([-.24 * side, 2.49, 0], [fork[0], fork[1] + .04, fork[2]], .026, WHITE);
      }
    } else {
      const yaw = -side * 1.57 + R() - .5;
      S.stand(x, z, yaw, R() < .45 ? POSE.phone : POSE.pockets, .2, S.T.ground(x, z));
      if (tokyo) {
        const col = R() < .6 ? [.48, .48, .46] : iron;
        g.pen(K.frame); bar([-.22 * side, 1.08, 0], [-.22 * side, 2.22, 0], .013, DARK);
        for (let i = 0; i < 10; i++) {
          const q = j => p(-side * .22 + .65 * Math.cos(j * Math.PI / 5), 1.89, .65 * Math.sin(j * Math.PI / 5));
          const cap = p(-side * .22, 2.21);
          g.quad(q(i), q(i + 1), cap, cap, col, [.85, 0]);
        }
      }
    }
  }
}
