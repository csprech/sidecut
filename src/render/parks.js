import { furniture, shops, sidewalk } from './street.js';
import { K, SHOP, SIGN } from './build.js';
import { DARK, WHITE } from './site.js';
import { rng } from '../util.js';

const steel = [.087, .113, .14], amber = [1, .48, .09], pink = [1, .024, .18], blue = [.015, .62, 1];
const paint = [[.57, .085, .035], [.08, .26, .25], [.83, .42, .08], [.68, .6, .42], [.26, .08, .06]];
const neon = [pink, blue, amber, [.65, .06, 1], [.055, 1, .65], [1, .11, .035]];
const rectangle = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
const warmGlass = [.35, .26, .15];

// Build the letters into the two faces of the light box. A dark quad behind
// the letters at almost the same depth used to win the depth test at a distance.
function blade(F, front, v, y, H, cell, tint) {
  const { g, p, box, bar } = F, dir = Math.sign(front) || 1, c = front + dir * 1.32;
  const w = H * .153, depth = .21, l = c - w, r = c + w;
  g.pen(K.frame);
  for (const t of [.21, .81]) bar([front, y + t * H, v], [c, y + t * H, v], .075, steel);
  for (const x of [l, r]) box(x, y + H / 2, v, .104, H + .1, depth * 2 + .06, DARK);
  for (const h of [y, y + H]) box(c, h, v, 2 * w, .1, depth * 2 + .06, DARK);
  g.pen(K.snow); box(c, y + H + .105, v, 2 * w + .18, .12, depth * 2 + .12, WHITE);
  const [u, t, du, dy] = cell, uv = rectangle(du, dy).map(([i, j]) => [u + i, t + j]);
  g.pen(K.marquee);
  for (const k of [-1, 1]) {
    const a = c + k * (w - .048), b = 2 * c - a, z = v + k * depth;
    g.quad(p(a, y + .045, z), p(b, y + .045, z), p(b, y + H - .045, z), p(a, y + H - .045, z), tint, [.52, 0], null, uv);
  }
}

function frontage(F, edge, b, h, town, brook, col, opt = {}) {
  const { g, p, box } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const trim = town ? [.88, .82, .69] : brook ? [.29, .22, .17] : [.19, .24, .29];
  if (town) {
    // Painted weatherboards, corner posts and projecting sash windows.
    g.pen(K.board); box(at(.12), (h + 3.7) / 2, 0, .34, h - 3.7, b * 2, col);
    for (const k of [-1, 1]) box(at(.32), h / 2, k * (b - .16), .28, h, .26, trim);
    for (let y = 5.65; y < h - .62; y += 2.85) for (const v of [-.59 * b, 0, .59 * b]) {
      box(at(.37), y, v, .26, 1.97, 1.62, trim);
      g.pen(K.pane);
      const pane = (u, t) => p(at(.54), y + t, v + dir * u);
      g.quad(pane(-.66, -.82), pane(.66, -.82), pane(.66, .82), pane(-.66, .82), warmGlass, [.33, 0], null, rectangle(2, 3));
      g.pen(K.board); box(at(.52), y - .98, v, .49, .15, 1.93, trim);
      box(at(.49), y + 1, v, .46, .13, 1.93, trim);
    }
    if (!opt.sideGable) {
      box(at(.27), h + 1.48, 0, .44, 1.24, 1.34, trim);
      box(at(.54), h + 1.48, 0, .14, 1.04, 1.12, DARK);
      for (const k of [-1, 1]) box(at(.66), h + 1.48, 0, .12, k < 0 ? .09 : 1.1, k < 0 ? 1.2 : .09, trim);
    }
    return;
  }
  // Piers and slab ends cast real shadows across the window bays.
  g.pen(K.frame);
  const bays = brook ? 4 : 3;
  for (let i = 0; i <= bays; i++) box(at(.17), (h + 3.9) / 2, (2 * i / bays - 1) * (b - .24), .55, h - 3.7, brook ? .56 : .31, trim);
  for (let y = h - .25, j = 0; y > 4.45; y -= brook ? 3.6 : 3.25, j++) {
    box(at(.21), y, 0, .68, brook ? .41 : .28, b * 2, trim);
    if (!brook && j % 2 === 1 && y < 14) {
      // Exterior Tokyo AC condenser units mounted along building flanks.
      box(at(.48), y + .55, -b * .7, .52, .66, .88, [.72, .74, .77]);
      box(at(.75), y + .55, -b * .7, .05, .44, .44, DARK);
    }
    if (brook || y < 7 || j % 2) continue;
    // Glazed corner balconies set back from the projecting shop signs.
    const v = b * .26, w = b * 1.16;
    box(at(.68), y, v, 1.49, .24, w, steel);
    for (const k of [-1, 1]) box(at(.7), y + .55, v + k * w / 2, 1.47, 1.1, .13, trim);
    box(at(1.38), y + 1.06, v, .15, .105, w, trim);
    g.pen(K.facade);
    const pane = (u, t) => p(at(1.35), y + t, v + dir * u);
    g.quad(pane(-w / 2, .1), pane(w / 2, .1), pane(w / 2, 1), pane(-w / 2, 1), steel, [.47, 1], null, rectangle(5, 1));
    g.pen(K.frame);
  }
  if (brook && opt.yard) {
    // Corrugated steel warehouse loading-bay roll-up doors with dock lights.
    const n = Math.max(1, Math.round(b / 5));
    for (let i = 0; i < n; i++) {
      const v = (i + .5) * (2 * b) / n - b, fy = F.snow(edge, v);
      g.pen(K.frame);
      box(at(.36), fy + 2.1, v, .42, 4.2, 3.6, [.20, .22, .25], [.55, .4]);
      box(at(.58), fy + 4.28, v, .35, .24, 3.9, DARK);
      g.pen(K.neon);
      box(at(.62), fy + 4.46, v, .14, .12, .38, amber);
    }
  }
}

function fireEscape(F, front, h) {
  const { g, box, bar } = F, out = Math.sign(front) || 1;
  g.pen(K.frame);
  for (let y = 5; y < h - 2; y += 3.6) {
    box(front + out * .7, y, 0, 1.5, .16, 6, DARK);
    bar([front + out * 1.4, y + 1, -3], [front + out * 1.4, y + 1, 3], .06, DARK);
    for (const v of [-3, 0, 3]) bar([front + out * 1.4, y, v], [front + out * 1.4, y + 1, v], .05, DARK);
    for (let i = -2.5; i <= 2.5; i += 1) bar([front + out * 1.4, y, i], [front + out * 1.4, y + 1, i], .023, DARK);
    if (y > 5) {
      for (const k of [.6, 1.34]) bar([front + out * k, y - 3.6, -2], [front + out * k, y, 2], .066, DARK);
      for (let j = 0; j < 14; j++) box(front + out, y - 3.6 + j * 3.6 / 14, -2 + j * 4 / 14, .88, .062, .32, steel);
    }
  }
}

function elevated(S, tracks) {
  for (const { x: tx = 0, start, end } of tracks) {
    const F = S.at(tx, start), { g, box, bar } = F, L = start - end;
    const at = (x, v, y) => [x, F.snow(0, v) + y, v];
    const beam = (x, y, w, h, col) => {
      const drop = F.snow(0, L);
      box(x, y + drop / 2, L / 2, w, h, Math.hypot(L, drop), col, [.52, .4], 0, Math.atan2(drop, L));
    };
    g.pen(K.frame);
    for (const side of [-1, 1]) {
      for (const x of [2.1, 6.2]) {
        beam(side * x, 9.4, .28, 1.48, steel);
        for (const y of [8.7, 10.1]) beam(side * x, y, .67, .14, DARK);
      }
      for (const x of [3.4, 4.94]) beam(side * x, 10.52, .16, .25, steel);
      beam(side * 6.44, 11.2, .14, .15, steel);
      for (let v = 0; v < L - 3; v += 3) bar(at(side * 6.44, v, 10), at(side * 6.44, v, 11.2), .064);
    }
    for (let v = 1; v < L; v += 1.6) {
      g.pen(K.timber); box(0, F.snow(0, v) + 10.24, v, 13.45, .24, .56, [.14, .085, .056]);
    }
    for (let v = 8; v < L; v += 24) {
      const y = F.snow(0, v);
      g.pen(K.frame); box(0, y + 8.72, v, 13.6, .65, .59, steel);
      for (const k of [-1, 1]) {
        bar([k * 6.2, y + 5.8, v], [k * 3.1, y + 8.6, v], .19, steel);
        g.pen(K.neon); box(k * 3.15, y + 8.32, v, 2.4, .18, .31, amber); g.pen(K.frame);
      }
    }
  }
}

function skywalk(S, z, x, span) {
  const { g, p, box, bar } = S.at(x, z);
  g.pen(K.frame);
  for (const y of [10, 13]) box(0, y, 0, 2 * span, .42, 3.65, steel);
  g.pen(K.snow); box(0, 13.32, 0, 2 * span, .26, 3.75, WHITE);
  const segs = Math.max(8, Math.round(span / 2.6));
  for (const k of [-1, 1]) {
    const v = k * 1.6;
    g.pen(K.facade);
    g.quad(p(-span, 10, v), p(span, 10, v), p(span, 13, v), p(-span, 13, v), steel, [.46, 1], null, rectangle(segs * 2, 1));
    g.pen(K.frame);
    for (let j = -segs / 2; j < segs / 2; j++) {
      const u0 = j * 2 * span / segs, u1 = (j + 1) * 2 * span / segs;
      bar([u0, j & 1 ? 13 : 10, v * 1.1], [u1, j & 1 ? 10 : 13, v * 1.1], .1, DARK);
    }
    g.pen(K.neon); box(0, 9.76, v, 2 * span, .12, .12, k > 0 ? blue : pink);
  }
}

function alleyArch(S, { x, z, w, col }) {
  const { g, p, box, bar } = S.at(x, z), hw = w / 2, tint = neon[col % neon.length];
  g.pen(K.frame);
  for (const k of [-1, 1]) {
    bar([k * hw, -.3, 0], [k * hw, 8.6, 0], .18, DARK);
  }
  box(0, 8.2, 0, w + .6, 1.35, .52, DARK);
  g.pen(K.snow); box(0, 8.95, 0, w + .65, .14, .56, WHITE);
  g.pen(K.neon);
  for (const k of [-1, 1]) box(0, 8.2, k * .28, w - .8, .58, .06, tint);
  // Hanging warm izakaya lanterns beneath the neon arch!
  const n = Math.max(5, Math.round(w / 2.2));
  for (let i = 0; i < n; i++) {
    const u = lerp(-hw + 1.4, hw - 1.4, i / (n - 1));
    g.pen(K.frame); bar([u, 7.55, 0], [u, 6.95, 0], .02, DARK);
    g.pen(K.neon);
    g.tube([p(u, 6.45, 0), p(u, 6.55, 0), p(u, 6.85, 0), p(u, 6.95, 0)],
      q => .14 + .09 * Math.sin(q * Math.PI), i % 2 ? [.95, .15, .04] : amber, [.6, 0], 8);
  }
}

function lerp(a, b, t) { return a + (b - a) * t; }

function landmarks(S, list) {
  for (const L of list || []) {
    const F = S.at(L.x, L.z, 0, S.T.ground(L.x, L.z)), { g, p, box, bar } = F;
    if (L.kind === 'bridgeArches') {
      // Monumental Brooklyn Bridge vaulted brick & granite arches spanning over the Brooklyn Banks plaza!
      const hw = (L.w || 22) / 2, brick = [.36, .13, .075], granite = [.38, .37, .35];
      g.pen(K.stone);
      for (const k of [-1, 1]) {
        box(k * (hw + 1.2), 6.2, 0, 2.8, 13.6, 4.6, granite);
        box(k * (hw + 1.2), 12.6, 0, 3.2, .75, 5.0, [.44, .43, .41]);
      }
      // Segmented gothic brick arch ribs & overhead masonry deck
      const segs = 12;
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs, t1 = (i + 1) / segs, a0 = Math.PI * (1 - t0), a1 = Math.PI * (1 - t1);
        const x0 = Math.cos(a0) * hw, x1 = Math.cos(a1) * hw;
        const y0 = 6.2 + Math.sin(a0) * 5.2, y1 = 6.2 + Math.sin(a1) * 5.2;
        const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2, sl = Math.hypot(x1 - x0, y1 - y0);
        // Arch soffit & spandrel masonry wall up to bridge deck y = 12.8
        const spH = Math.max(.8, 12.6 - ym);
        box(xm, ym + spH / 2, 0, sl + .22, spH, 3.8, brick);
      }
      box(0, 13.0, 0, L.w + 5.8, .9, 5.2, granite);
      g.pen(K.snow); box(0, 13.55, 0, L.w + 5.6, .24, 5.0, WHITE);
      g.pen(K.neon); for (const k of [-1, 1]) box(k * 5.5, 11.1, 0, 1.8, .16, .22, amber);
    } else if (L.kind === 'loveFountain') {
      // Classic LOVE Park tiered pale-granite fountain with a frozen cyan-blue ice pool beneath the gap!
      const gran = [.56, .52, .50];
      g.pen(K.stone);
      box(0, .25, 0, 10.4, 1.35, 8.6, gran);
      box(0, .82, 0, 9.2, .75, 7.4, [.63, .59, .57]);
      // Rim coping around the frozen blue-ice pool
      for (const k of [-1, 1]) {
        box(k * 4.2, 1.24, 0, .75, .32, 7.4, [.66, .62, .60]);
        box(0, 1.24, k * 3.35, 9.1, .32, .75, [.66, .62, .60]);
      }
      // Shimmering frozen blue-ice pool surface + tiered central fountain pedestal
      g.pen(K.crystal);
      g.quad(p(-3.85, 1.22, -3.0), p(3.85, 1.22, -3.0), p(3.85, 1.22, 3.0), p(-3.85, 1.22, 3.0), [.18, .62, .92], [.12, .25]);
      g.pen(K.stone);
      box(0, 1.55, 0, 2.5, .75, 2.5, gran);
      box(0, 2.02, 0, 1.35, .45, 1.35, [.64, .60, .58]);
      g.pen(K.snow); box(0, 2.30, 0, 1.25, .12, 1.25, WHITE);
    } else if (L.kind === 'eltoro') {
      // Classic Southern California warm brick campus portal piers flanking the top of El Toro 20-Stair!
      const brick = [.46, .22, .14], trim = [.68, .64, .58];
      g.pen(K.stone);
      for (const k of [-1, 1]) {
        box(k * 5.8, 2.6, 0, 1.3, 5.6, 1.3, brick);
        box(k * 5.8, 5.45, 0, 1.52, .32, 1.52, trim);
        g.pen(K.snow); box(k * 5.8, 5.68, 0, 1.48, .16, 1.48, WHITE); g.pen(K.stone);
        g.pen(K.neon); box(k * 5.12, 4.4, 0, .14, .42, .42, amber); g.pen(K.stone);
      }
    } else if (L.kind === 'hollywoodWall') {
      // Iconic LA Art-Deco cream-stucco & pale-concrete campus portal piers flanking Hollywood High 16!
      const stucco = [.76, .72, .64], trim = [.62, .60, .56];
      g.pen(K.stone);
      for (const k of [-1, 1]) {
        box(k * 5.8, 2.5, 0, 1.4, 5.4, 1.4, stucco);
        box(k * 5.8, 5.3, 0, 1.65, .36, 1.65, trim);
        g.pen(K.snow); box(k * 5.8, 5.56, 0, 1.6, .16, 1.6, WHITE); g.pen(K.stone);
      }
    } else if (L.kind === 'carlsbadWalls') {
      // Classic Carlsbad Gap: 11 wide concrete steps & sidewalk beneath the open gap framed by low tan-brick retaining walls!
      const brick = [.50, .30, .20], slab = [.56, .55, .52];
      g.pen(K.stone);
      for (let i = 0; i < 11; i++) {
        const v = -2 + i * .72, sy = F.snow(0, v) + 1.05 * (1 - i / 11);
        box(0, sy - .48, v, 6.4, .92, .72, slab);
        g.pen(K.snow); box(0, sy - .01, v, 6.34, .05, .7, WHITE); g.pen(K.stone);
      }
      for (const k of [-1, 1]) {
        box(k * 3.55, .65, 2.2, .56, 1.9, 9.6, brick);
        box(k * 3.55, 1.64, 2.2, .68, .18, 9.7, slab);
      }
    } else if (L.kind === 'macbaMuseum') {
      // Crisp bright-white modernist MACBA museum wing with glazed gallery facade & white brise-soleil fins!
      const whiteWall = [.84, .85, .87];
      g.pen(K.frame);
      box(4.5, 8.5, 0, 9, 18, 44, whiteWall, [.65, 0]);
      g.pen(K.facade);
      g.quad(p(-.05, 1.2, -19), p(-.05, 1.2, 19), p(-.05, 13.5, 19), p(-.05, 13.5, -19), [.72, .78, .85], [.32, .8], null, rectangle(14, 3));
      g.pen(K.frame);
      for (let v = -18; v <= 18; v += 4.5) box(-.22, 7.6, v, .55, 13.2, .22, whiteWall);
      for (const y of [4.8, 9.2, 13.6]) box(-.25, y, 0, .62, .26, 40, whiteWall);
      g.pen(K.snow); box(4.5, 17.65, 0, 9.2, .3, 44.2, WHITE);
    }
  }
}

function city(S, s) {
  const theme = s.theme || s.park, tokyo = theme === 'tokyo', brook = theme === 'brooklyn', town = !brook && !tokyo;
  const R = rng(s.base.seed * 37), pick = a => a[Math.floor(R() * a.length)];
  for (const bObj of s.blocks) {
    const { x, z, w, d, h, row, both, yard, sideGable, wharf } = bObj;
    const F = S.at(x, z, 0, S.T.ground(x, z)), { g, p, box, bar } = F;
    const a = w / 2, b = d / 2, side = -Math.sign(x) || 1, edge = a * side;
    const col = town ? pick(paint) : brook ? pick([[.35, .1, .048], [.19, .067, .044], [.31, .195, .11]]) : pick([steel, [.29, .3, .33], [.075, .135, .19], [.21, .19, .22]]);
    const floors = Math.round(h / 3.5) + 1, pitch = town ? 3.1 : brook ? 2.8 : 2.2;
    const tile = town ? 3 : brook ? 2 : R() < .48 ? 0 : 1;
    g.pen(K.upper);
    const corners = [[-a, -b], [a, -b], [a, b], [-a, b]];
    corners.forEach(([u, v], i) => {
      const [l, r] = corners[(i + 1) % 4];
      g.quad(p(u, -4, v), p(l, -4, r), p(l, h, r), p(u, h, v), col, [tile % 2, 1 - Math.floor(tile / 2)], null, rectangle(Math.round((i % 2 ? d : w) / pitch), floors));
    });
    g.pen(K.frame); box(0, h, 0, w + .55, .46, d + .55, DARK);
    if (town) {
      if (sideGable) {
        // Side-gabled Nordic pitched roof with snow-capped roof dormers!
        const pk = h + 3.4;
        for (const k of [-1, 1]) {
          g.pen(K.board);
          g.quad(p(-a, h, k * b), p(a, h, k * b), p(0, pk, k * b), p(0, pk, k * b), col, [.65, 0]);
          g.pen(K.snow);
          g.quad(p(k * (a + .45), h, -b - .4), p(k * (a + .45), h, b + .4), p(0, pk + .25, b + .4), p(0, pk + .25, -b - .4), WHITE, [.8, 0]);
        }
        // Projecting roof dormer facing the lane
        g.pen(K.board);
        box(edge * .72, h + 1.35, 0, 2.2, 1.65, 2.2, col);
        g.pen(K.pane);
        const dp = (u, t) => p(edge * .72 + side * 1.13, h + 1.35 + t, side * u);
        g.quad(dp(-.65, -.55), dp(.65, -.55), dp(.65, .55), dp(-.65, .55), warmGlass, [.33, 0], null, rectangle(2, 2));
        g.pen(K.snow);
        box(edge * .72, h + 2.28, 0, 2.5, .24, 2.5, WHITE);
      } else {
        for (const k of [-1, 1]) {
          g.pen(K.board);
          g.quad(p(k * a, h, -b), p(k * a, h, b), p(k * a, h + 3.7, 0), p(k * a, h + 3.7, 0), col, [.65, 0]);
          g.pen(K.snow);
          g.quad(p(-a - .48, h, k * (b + .5)), p(a + .48, h, k * (b + .5)), p(a + .48, h + 4, 0), p(-a - .48, h + 4, 0), WHITE, [.8, 0]);
        }
        g.pen(K.frame);
        for (const k of [-1, 1]) bar([edge, h, b * k], [edge, h + 3.7, 0], .17, WHITE);
      }
      g.pen(K.stone); box(3 * -side, h + 3, 2, 1, 3, .86, [.36, .16, .12]);
      if (wharf) {
        // Bryggen wooden wharf jetty beam & overhanging upper timber arcade!
        g.pen(K.timber);
        for (const v of [-b + 1, 0, b - 1]) box(edge + side * .55, 3.8, v, 1.2, .32, .34, [.24, .15, .09]);
        box(edge + side * .62, 4.1, 0, 1.3, .28, d, [.28, .17, .10]);
      }
    } else {
      g.pen(K.snow); box(0, h + .3, 0, w + .48, .17, d + .48, WHITE);
      g.pen(K.frame); box(1, h + 1.3, -1, Math.min(6, w * .5), 2, Math.min(4, d * .4), steel);
      if (tokyo && h > 26) {
        // Stepped upper penthouse setback + glowing rooftop neon crown trim!
        const pw = w * .66, pd = d * .64, ph = 5 + R() * 5;
        g.pen(K.upper);
        const pc = [[-pw / 2, -pd / 2], [pw / 2, -pd / 2], [pw / 2, pd / 2], [-pw / 2, pd / 2]];
        pc.forEach(([u, v], i) => {
          const [l, r] = pc[(i + 1) % 4];
          g.quad(p(u, h, v), p(l, h, r), p(l, h + ph, r), p(u, h + ph, v), col, [tile % 2, 1 - Math.floor(tile / 2)], null, rectangle(Math.max(2, Math.round((i % 2 ? pd : pw) / pitch)), 2));
        });
        g.pen(K.snow); box(0, h + ph + .2, 0, pw + .3, .2, pd + .3, WHITE);
        if (R() < .55) {
          const crown = pick(neon);
          g.pen(K.neon);
          for (const k of [-1, 1]) box(k * (pw / 2 + .06), h + ph - .25, 0, .08, .22, pd, crown);
        }
      }
      if (brook) {
        // Brick warehouse stepped parapet cornice
        g.pen(K.stone);
        for (const k of [-1, 1]) box(k * (a + .12), h + .55, 0, .42, .85, d + .5, [.32, .25, .20]);
        if (R() < .42) { // rooftop water tank and its trestle
          g.pen(K.frame);
          for (const u of [-2, 2]) for (const v of [-2, 2]) bar([u, h, v], [u * .7, h + 4, v * .7], .15, DARK);
          g.pen(K.batten); g.tube([p(0, h + 3), p(0, h + 8)], 2.45, [.24, .15, .095], [.7, 0], 12);
          g.pen(K.frame); for (const y of [3.2, 5.6, 7.8]) g.tube([p(0, h + y), p(0, h + y + .14)], 2.49, DARK, [.45, .5], 12);
          g.pen(K.snow); g.tube([p(0, h + 8), p(0, h + 9.6)], t => .02 + 2.8 * (1 - t), WHITE, [.8, 0], 12);
        }
      }
    }
    if (row > 1) continue;
    const faces = both ? [-a, a] : [edge];
    for (const front of faces) {
      if (!row) frontage(F, front, b, h, town, brook, col, { yard, sideGable });
      shops(F, front, d, theme, R, row > 0 || yard);
      if (tokyo && R() < .84) {
        blade(F, front, -b + 1.18, 5.75, 3.8 + R() * 2.45, pick(SHOP), pick(neon).map(v => .075 + .49 * v));
      } else if (brook && !yard) {
        fireEscape(F, front, h);
      }
    }
    if (row === 0 && !both) shops(F, -edge, d, theme, R, true);
  }
  if (!s.base.urban) furniture(S);
  sidewalk(S, s); landmarks(S, s.landmarks);
  const w = s.street;
  if (brook) elevated(S, s.tracks);
  if (tokyo) {
    for (const sw of s.skywalks || []) skywalk(S, sw.z, sw.x, sw.span);
    for (const ar of s.arches || []) alleyArch(S, ar);
  }
  for (const [x, z, h, r, kind] of s.posts) {
    if (kind === 'planter') continue;
    const side = Math.sign(x) || 1, F = S.at(x, z), { g, bar, box } = F;
    g.pen(K.frame); bar([0, -.4, 0], [0, h, 0], r, steel);
    if (kind === 'trestle') {
      box(0, .5, 0, .92, 1.4, .94, DARK);
      for (const y of [.85, 1.45]) box(0, y, 0, .97, .19, .98, [.94, .46, .03]);
      continue;
    }
    if (kind === 'support') {
      if (brook) {
        box(0, 11, 0, 1.4, 1.1, 6, steel);
        for (const k of [-1, 1]) bar([0, 7.5, 0], [k * 4, 11.75, 0], .32, steel);
      }
      continue;
    }
    if (tokyo) {
      g.pen(K.neon);
      g.tube(Array.from({ length: 21 }, (_, i) => F.p(.48 * Math.sin(i * Math.PI / 10), 5.1 + .48 * Math.cos(i * Math.PI / 10))), .071, [1, .85, .6], [.5, 0], 6);
      g.pen(K.frame); box(0, 3.19, 0, .42, .86, .31, steel);
      g.pen(K.neon); box(0, 3.14, 0, .44, .66, .33, [1, .64, .26]);
      g.pen(K.snow); box(0, 3.66, 0, .55, .09, .39, WHITE);
      continue;
    }
    bar([0, 5.7, 0], [-side * 2.4, 6.2, 0], .072, steel);
    box(-side * 2.3, 6.18, 0, 1.2, .16, .52, DARK);
    g.pen(K.neon); box(-side * 2.3, 6.07, 0, 1.13, .08, .47, amber);
    S.heap(x, z, 1.1, .54);
  }
  for (const [i, z] of s.crossings.entries()) {
    const F = S.at(0, z), { g, box, bar, p } = F;
    if (brook) { // Elevated steel viaduct across the avenue / freight yard.
      g.pen(K.frame); box(0, 12, 0, 77, 1.2, 6, steel);
      for (const k of [-1, 1]) {
        for (const y of [11.4, 14.8]) box(0, y, k * 3, 77, .32, .34, DARK);
        for (let j = -12; j < 12; j++) bar([j * 3, j % 2 ? 14.8 : 11.4, k * 3], [(j + 1) * 3, j % 2 ? 11.4 : 14.8, k * 3], .16, steel);
        box(0, 11.35, k * 2.8, 74, .14, .18, amber);
      }
      g.pen(K.snow); box(0, 12.7, 0, 77, .22, 6, WHITE);
      g.pen(K.frame);
      for (const k of [-1, 1]) box(0, 12.9, k * .78, 77, .16, .12, DARK);
      if (i % 2 === 0) for (const x of [-21, 0, 21]) {
        box(x, 15, 0, 20.5, 3.4, 3.1, [.46, .49, .51]);
        box(x, 14, 0, 20.6, .22, 3.18, [.12, .22, .51]);
        g.pen(K.facade);
        for (const k of [-1, 1]) g.quad(p(x - 10, 14.25, k * 1.56), p(x + 10, 14.25, k * 1.56), p(x + 10, 16.45, k * 1.56), p(x - 10, 16.45, k * 1.56), WHITE, [.38, 0], null, rectangle(12, 1));
        g.pen(K.snow); box(x, 16.82, 0, 20.45, .24, 3, WHITE);
        g.pen(K.frame);
        for (const axle of [-7, 7]) box(x + axle, 13.14, 0, 2.7, .43, 2.45, DARK);
      }
    } else if (tokyo) {
      const span = i === 0 ? w : 31;
      const y = u => 9 + 4 * (u / span) ** 2;
      g.pen(K.frame); g.tube(Array.from({ length: 21 }, (_, j) => p((j - 10) * span * .11, y((j - 10) * span * .11))), .038, DARK, [.6, 0], 5);
      for (const side of [-1, 1]) {
        const sx = side * Math.min(12, span * .72); g.pen(K.frame); box(sx, y(sx) - .62, 0, 2.3, 1.1, .55, DARK);
        for (let j = -1; j <= 1; j++) {
          g.pen(j === (i % 4 ? 1 : -1) ? K.neon : K.frame);
          bar([sx + .65 * j, y(sx) - .6, -.23], [sx + .65 * j, y(sx) - .6, -.39], .24, j === 1 ? [.01, 1, .48] : j ? pink : amber, [.6, 0], 10);
        }
      }
    }
  }
  // Bergen festoon string lights across streets & open cobble market squares!
  if (town) {
    for (const { x, z, w: span } of s.garlands || []) {
      const F = S.at(x, z), { g, p, bar } = F, hw = span / 2;
      const y = u => 7.6 + 2.8 * (u / hw) ** 2;
      g.pen(K.frame); g.tube(Array.from({ length: 21 }, (_, j) => p((j - 10) * hw * .1, y((j - 10) * hw * .1))), .034, DARK, [.6, 0], 5);
      g.pen(K.neon); for (let u = -hw + 1; u <= hw - 1; u += 1.65) bar([u, y(u), 0], [u, y(u) - .26, 0], .105, amber);
    }
    // Also string warm festoon lights across opening street & regular crossings
    for (const z of s.crossings) {
      const F = S.at(0, z), { g, p, bar } = F;
      const y = u => 8.2 + 3.2 * (u / 14) ** 2;
      g.pen(K.frame); g.tube(Array.from({ length: 17 }, (_, j) => p((j - 8) * 1.75, y((j - 8) * 1.75))), .032, DARK, [.6, 0], 5);
      g.pen(K.neon); for (let u = -12; u <= 12; u += 1.5) bar([u, y(u), 0], [u, y(u) - .25, 0], .10, amber);
    }
  }
}

function fantasy(S, s) {
  const R = rng(s.base.seed), orbit = s.park === 'orbit';
  for (const o of S.T.features) {
    const f = o.f;
    if (f.t === 'kicker') for (const side of [-1, 1]) S.feather(f.x + side * 7.5, f.z - 7, side > 0 ? SIGN.vwhite : SIGN.vblack, 5);
    if (o.rails[0]?.len > 90) {
      const rail = o.rails[0];
      const { g, p } = S.at(f.x, f.z, 0, 0);
      g.pen(K.neon);
      for (const side of [-1, 1]) g.tube(rail.pts.map(([x, y, z]) => p(x - f.x + side * rail.r, y - .105, f.z - z)), .038, orbit ? blue : pink, [.4, 0], 5);
    }
  }
  if (orbit) {
    for (let i = 0; i < 24; i++) {
      const z = 940 - i * 82, { g, p } = S.at(0, z), col = i % 3 ? blue : pink;
      const arc = (j, r, d) => p(Math.sin(j * Math.PI / 32) * r, 7 + Math.cos(j * Math.PI / 32) * r, d);
      const loop = (r, d) => Array.from({ length: 65 }, (_, j) => arc(j, r, d));
      g.pen(K.frame); g.tube(loop(17, 0), .82, steel, [.31, .65], 8);
      for (let j = -20; j <= 20; j += 4) {
        g.tube([arc(j - .19, 17, 0), arc(j + .19, 17, 0)], .94, DARK, [.36, .8], 8);
      }
      g.pen(K.neon); for (const d of [-.63, .63]) g.tube(loop(16.6, d), .24, col, [.4, 0], 6);
      for (const side of [-1, 1]) {
        const tower = s.houses?.[2 * i + (side + 1) / 2], x = side * 80;
        const F = S.at(x, z, 0, S.T.ground(x, z)), h = tower?.h ?? 22 + R() * 44;
        F.g.pen(K.frame); F.box(0, h / 2 - 2.5, 0, 9, h + 5, 10, steel);
        // Recessed service decks and diagonal braces on the face toward the run.
        const edge = -side * 4.55;
        for (let y = h - 3; y > 5; y -= 8) {
          F.box(edge, y, 0, .24, 1.55, 9, DARK);
          F.bar([edge, y - .8, -4], [edge, y - 7, 4], .21, steel);
          F.bar([edge, y - .8, 4], [edge, y - 7, -4], .21, steel);
          F.g.pen(K.neon); F.box(edge * 1.04, y, 0, .12, .32, 7.4, col); F.g.pen(K.frame);
        }
        F.bar([0, h, 0], [0, h + 5, 0], .14, steel);
        F.g.pen(K.neon); F.box(0, h + 5, 0, .48, .64, .48, amber);
        F.box(0, h, 0, 10, 1, 11, col); F.box(0, h / 2, -5, 1, h, 1, col);
        F.g.pen(K.snow); F.box(0, h + .8, 0, 10, .6, 11, WHITE);
      }
    }
  } else for (const { x, z, h, r } of s.spire) {
    const { g, p } = S.at(x, z);
    const lean = -Math.sign(x) * R() * 32, twist = R() * Math.PI, tilt = (R() - .5) * 28;
    const tint = R() > .5 ? [.04, .52, .94] : [.44, .085, .86];
    const vertex = (j, t) => {
      const a = j * Math.PI / 3 + twist, rad = r * (1 - .42 * t), v = t * (.65 + .12 * Math.sin(a));
      return p(lean * v + rad * Math.sin(a), h * v - 6, tilt * v + rad * Math.cos(a));
    };
    for (let j = 0; j < 6; j++) {
      const a = vertex(j, 0), b = vertex(j + 1, 0), c = vertex(j + 1, 1), d = vertex(j, 1), top = p(lean, h, tilt);
      const facet = tint.map(v => v * (.3 + .65 * R()));
      g.pen(K.crystal); g.quad(a, b, c, d, facet, [.18, .35]); g.quad(d, c, top, top, tint, [.12, .45]);
      if (!(j % 2)) { g.pen(K.neon); g.tube([a, d, top], .13, tint, [.3, 0], 4); }
      // Short shards radiate from each cluster at the edge of the snow.
      const u = Math.sin(j * 2.094 + twist), v = Math.cos(j * 2.094 + twist), t = p(u * r * 1.9, h * .33, v * r * 1.9);
      if (j < 3) for (let k = 0; k < 4; k++) {
        const foot = i => p(r * (u + .46 * Math.sin(i * Math.PI / 2)), -6, r * (v + .46 * Math.cos(i * Math.PI / 2)));
        g.pen(K.crystal); g.quad(foot(k), foot(k + 1), t, t, facet, [.16, .36]);
      }
    }
  }
}

export function dressPark(S, s) {
  if (s.blocks) city(S, s); else fantasy(S, s);
}
