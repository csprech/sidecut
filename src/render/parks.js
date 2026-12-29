import { furniture, shops, sidewalk } from './street.js';
import { K, SHOP, SIGN } from './build.js';
import { DARK, WHITE } from './site.js';
import { POSE } from './crowd.js';
import { rng } from '../util.js'; import { TILT, TURN } from '../parks.js';

const steel = [.087, .113, .14], amber = [1, .48, .09], pink = [1, .024, .18], blue = [.015, .62, 1];
const paint = [[.57, .085, .035], [.08, .26, .25], [.83, .42, .08], [.68, .6, .42], [.26, .08, .06]];
const neon = [pink, blue, amber, [.65, .06, 1], [.055, 1, .65], [1, .11, .035]];
const rectangle = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
const warmGlass = [.35, .26, .15];
const copper = [.19, .39, .33], terracotta = [.58, .24, .13], slate = [.16, .18, .21];
const M_BRICK = [0, 1], M_CONC = [1, 1], M_GRAN = [0, 0], M_PAVE = [1, 0];
const U_SOCAL = [0, 1], U_DECO = [1, 1], U_RAVAL = [0, 0], U_STONE = [1, 0];
const BIG_LANDMARKS = new Set([
  'macbaMuseum', 'conventArch', 'bridgeTower', 'phillyHall',
  'ferryTower', 'sfPyramid', 'shibuya109', 'chateauTurret'
]);

function lerp(a, b, t) { return a + (b - a) * t; }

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

// Helper: wrap a building's 4 walls with our photorealistic regional facade atlas (K.urban).
function urbanShell(F, a, b, h, col, tile, pitch = 3.2, floorH = 3.4) {
  const { g, p } = F, floors = Math.max(2, Math.round((h + 4) / floorH));
  const corners = [[-a, -b], [a, -b], [a, b], [-a, b]];
  g.pen(K.urban);
  corners.forEach(([u, v], i) => {
    const [l, r] = corners[(i + 1) % 4];
    const span = i % 2 ? 2 * b : 2 * a;
    g.quad(p(u, -4, v), p(l, -4, r), p(l, h, r), p(u, h, v), col, tile, null, rectangle(Math.max(2, Math.round(span / pitch)), floors));
  });
}

// ---- Regional Building Builders (each famous spot gets authentic local architecture!) ----

function buildSoCalSchool(F, a, b, h, edge, row, R) {
  // Lake Forest / El Toro suburban California high school: warm tan-brick & cream-stucco wings,
  // concrete breezeway overhangs, rows of blue/grey exterior lockers, flat roofs with HVAC units.
  const { g, p, box, bar } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const col = R() < .6 ? [.94, .86, .76] : [.98, .94, .86];
  const trim = [.92, .90, .86], lockerCol = R() < .5 ? [.19, .33, .48] : [.32, .39, .46];
  urbanShell(F, a, b, h, col, U_SOCAL, 3.6, 3.4);
  // Crisp flat concrete parapet coping + snow + rooftop HVAC
  g.pen(K.masonry);
  box(0, h + .18, 0, 2 * a + .45, .42, 2 * b + .45, trim, M_CONC);
  g.pen(K.snow);
  box(0, h + .44, 0, 2 * a + .35, .14, 2 * b + .35, WHITE);
  g.pen(K.frame);
  box(0, h + 1.05, -b * .2, Math.min(4.2, a), 1.15, Math.min(3.4, b * .5), [.62, .64, .66], [.5, .2]);
  if (row > 0) return;
  // Covered concrete school breezeway canopy + slender steel columns + exterior locker banks!
  const n = Math.max(2, Math.round(b / 3.4));
  const y0 = F.snow(edge, 0), canH = Math.min(h - 1.2, 3.55);
  g.pen(K.masonry);
  box(at(1.05), y0 + canH, 0, 2.25, .24, 2 * b + .2, trim, M_CONC);
  g.pen(K.snow);
  box(at(1.05), y0 + canH + .16, 0, 2.28, .10, 2 * b + .22, WHITE);
  g.pen(K.frame);
  for (let i = 0; i <= n; i++) {
    const v = lerp(-b + .5, b - .5, i / n), fy = F.snow(at(1.95), v);
    bar([at(1.95), fy - .3, v], [at(1.95), y0 + canH, v], .075, [.16, .24, .28]);
  }
  for (let i = 0; i < n; i++) {
    const v = lerp(-b + 2.0, b - 2.0, (i + .5) / n), fy = F.snow(edge, v);
    if (i % 2 === 0) {
      g.pen(K.frame);
      box(at(.26), fy + .98, v, .42, 1.92, 3.4, lockerCol, [.45, .25]);
      box(at(.48), fy + 1.98, v, .46, .08, 3.48, DARK);
      g.pen(K.neon);
      box(at(1.0), y0 + canH - .16, v, .32, .06, 1.4, [1, .92, .76]);
    } else {
      g.pen(K.frame);
      box(at(.14), fy + 1.2, v, .22, 2.4, 1.5, [.26, .24, .22]);
      g.pen(K.pane);
      const Q = (u, t) => p(at(.27), fy + t, v + dir * u);
      g.quad(Q(-.55, .9), Q(.55, .9), Q(.55, 2.25), Q(-.55, 2.25), warmGlass, [.35, 0], null, rectangle(2, 2));
    }
  }
}

function buildArtDecoSchool(F, a, b, h, edge, row, R) {
  // 1930s Los Angeles Art Deco / Streamline Moderne (Hollywood High): cream limestone & stucco,
  // fluted pilasters, oxidized teal-bronze spandrels, stepped ziggurat parapet, recessed grand portico.
  const { g, p, box } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const stucco = R() < .55 ? [.98, .95, .89] : [.92, .89, .82];
  const decoTeal = [.16, .34, .31];
  urbanShell(F, a, b, h, stucco, U_DECO, 3.6, 3.7);
  // Stepped Art Deco parapet crown + central ziggurat crest
  g.pen(K.masonry);
  box(0, h + .25, 0, 2 * a + .5, .6, 2 * b + .5, stucco, M_GRAN);
  box(at(-.2), h + 1.15, 0, 2.4, 1.4, b * .72, stucco, M_GRAN);
  g.pen(K.frame);
  box(at(-.2), h + 2.05, 0, 1.8, .75, b * .42, decoTeal, [.45, .3]);
  g.pen(K.snow);
  box(0, h + .62, 0, 2 * a + .42, .14, 2 * b + .42, WHITE);
  box(at(-.2), h + 2.5, 0, 1.85, .12, b * .44, WHITE);
  if (row > 0) return;
  // Tall fluted vertical Art Deco pilasters & teal-bronze spandrel ribbons
  const bays = Math.max(3, Math.round(b / 3.2));
  g.pen(K.masonry);
  for (let i = 0; i <= bays; i++) {
    const v = lerp(-b + .35, b - .35, i / bays);
    box(at(.20), h / 2, v, .48, h + .4, .56, stucco, M_GRAN);
  }
  g.pen(K.frame);
  for (let y = 4.2; y < h - 1.2; y += 3.7) {
    box(at(.12), y, 0, .28, .48, 2 * b - .4, decoTeal, [.42, .35]);
  }
  // Grand recessed Art Deco ground-floor limestone plinth & double-height portico entry
  const y0 = F.snow(edge, 0);
  g.pen(K.masonry);
  box(at(.16), y0 + .75, 0, .44, 2.4, 2 * b, [.90, .87, .82], M_GRAN);
  box(at(.55), y0 + 4.1, 0, 1.25, .42, 5.2, stucco, M_CONC);
  g.pen(K.frame);
  box(at(.55), y0 + 3.65, 0, 1.15, .14, 5.0, decoTeal);
  g.pen(K.pane);
  const Q = (u, t) => p(at(.22), y0 + t, dir * u);
  g.quad(Q(-1.8, .1), Q(1.8, .1), Q(1.8, 3.4), Q(-1.8, 3.4), warmGlass, [.32, 0], null, rectangle(3, 3));
  g.pen(K.neon);
  for (const k of [-1, 1]) box(at(.66), y0 + 2.8, k * 2.1, .16, .65, .18, [1, .88, .62]);
}

function buildCarlsbadCampus(F, a, b, h, edge, row, R) {
  // Carlsbad Gap coastal SoCal campus: low 1-story warm tan-brick & sun-bleached stucco wings,
  // deep sloped terracotta Spanish clay-tile overhanging eaves shading concrete breezeways!
  const { g, p, box, bar } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const col = R() < .55 ? [.98, .86, .74] : [.96, .91, .82];
  const fascia = [.28, .18, .11];
  urbanShell(F, a, b, h, col, U_SOCAL, 3.6, 3.2);
  // Sloped Spanish terracotta tile hipped roof overhang + snow crest
  const pk = h + 2.25, ov = 1.65;
  for (const k of [-1, 1]) {
    g.pen(K.shake);
    g.quad(p(k * (a + ov), h - .45, -b - .8), p(k * (a + ov), h - .45, b + .8), p(0, pk, b * .7), p(0, pk, -b * .7), terracotta, [.82, 0]);
    g.quad(p(-a - ov, h - .45, k * (b + .8)), p(a + ov, h - .45, k * (b + .8)), p(0, pk, k * b * .7), p(0, pk, k * b * .7), terracotta, [.82, 0]);
  }
  g.pen(K.frame);
  box(0, h - .48, 0, 2 * (a + ov), .22, 2 * b + 1.6, fascia, [.75, 0]);
  g.pen(K.snow);
  box(0, pk + .08, 0, .65, .18, 1.42 * b, WHITE);
  if (row > 0) return;
  const n = Math.max(2, Math.round(b / 3.4));
  g.pen(K.timber);
  for (let i = 0; i <= n; i++) {
    const v = lerp(-b + .6, b - .6, i / n), fy = F.snow(at(ov - .2), v);
    bar([at(ov - .2), fy - .3, v], [at(ov - .2), h - .45, v], .09, fascia);
  }
  const fy = F.snow(edge, 0);
  g.pen(K.pane);
  for (const v of [-b * .45, b * .45]) {
    const Q = (u, t) => p(at(.14), fy + t, v + dir * u);
    g.quad(Q(-1.1, .9), Q(1.1, .9), Q(1.1, 2.5), Q(-1.1, 2.5), warmGlass, [.35, 0], null, rectangle(3, 2));
    g.pen(K.neon); box(at(.22), fy + 2.65, v + 1.35, .14, .28, .18, amber); g.pen(K.pane);
  }
}

function buildPhillyCivic(F, a, b, h, edge, row, R) {
  // Center City Philadelphia around LOVE Park / JFK Plaza: tall modernist limestone,
  // pink-grey granite & bronze curtain-wall office towers with vertical limestone fins & granite colonnades.
  const { g, p, box } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const glassTower = R() < .32;
  const col = glassTower ? [.70, .74, .80] : R() < .65 ? [.96, .93, .89] : [.86, .84, .82];
  const gran = [.96, .88, .85];
  if (glassTower) {
    const corners = [[-a, -b], [a, -b], [a, b], [-a, b]];
    g.pen(K.upper);
    corners.forEach(([u, v], i) => {
      const [l, r] = corners[(i + 1) % 4];
      g.quad(p(u, -4, v), p(l, -4, r), p(l, h, r), p(u, h, v), col, [1, 1], null, rectangle(Math.max(2, Math.round((i % 2 ? 2 * b : 2 * a) / 2.6)), Math.round(h / 3.5) + 1));
    });
  } else {
    urbanShell(F, a, b, h, col, U_DECO, 3.2, 3.6);
  }
  g.pen(K.masonry);
  box(0, h + .25, 0, 2 * a + .45, .65, 2 * b + .45, col, M_GRAN);
  g.pen(K.snow); box(0, h + .64, 0, 2 * a + .35, .16, 2 * b + .35, WHITE);
  if (h > 22) {
    const pw = a * 1.32, pd = b * 1.32, ph = 3.8 + R() * 3.5;
    g.pen(K.masonry); box(0, h + ph / 2, 0, pw, ph, pd, col, M_CONC);
    g.pen(K.snow); box(0, h + ph + .12, 0, pw + .1, .16, pd + .1, WHITE);
  }
  if (row > 0) return;
  const y0 = F.snow(edge, 0);
  g.pen(K.masonry);
  box(at(.48), y0 + 4.5, 0, 1.15, .52, 2 * b + .2, gran, M_GRAN);
  for (let i = 0; i <= 4; i++) {
    const v = lerp(-b + .4, b - .4, i / 4), fy = F.snow(at(.72), v);
    box(at(.72), (fy + y0 + 4.5) / 2, v, .66, y0 + 4.6 - fy + .6, .66, gran, M_GRAN);
  }
  g.pen(K.pane);
  const Q = (u, t) => p(at(.18), y0 + t, dir * u);
  g.quad(Q(-b + .5, -.4), Q(b - .5, -.4), Q(b - .5, 4.15), Q(-b + .5, 4.15), [.52, .42, .26], [.28, 0], null, rectangle(Math.max(4, Math.round(b / 1.5)), 2));
  g.pen(K.neon);
  for (let i = 0; i < 4; i++) box(at(.62), y0 + 4.2, lerp(-b + 2, b - 2, (i + .5) / 4), .24, .08, .55, [1, .90, .70]);
}

function buildBarcelonaRaval(F, a, b, h, edge, row, R) {
  // Historic El Raval Mediterranean stucco apartments framing Plaça dels Àngels (MACBA):
  // photorealistic ochre/terracotta plaster, dark-green louvered shutters, wrought-iron Juliette balconies, stone ground plinth.
  const { g, p, box } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const col = [[1.04, .96, .84], [1.02, .82, .68], [.98, .96, .90], [1.04, .88, .76]][Math.floor(R() * 4)];
  const stoneCol = [.94, .90, .84];
  urbanShell(F, a, b, h, col, U_RAVAL, 3.4, 3.4);
  g.pen(K.frame);
  box(0, h + .22, 0, 2 * a + .7, .42, 2 * b + .7, terracotta, [.78, 0]);
  g.pen(K.snow);
  box(0, h + .48, 0, 2 * a + .6, .14, 2 * b + .6, WHITE);
  if (row > 0) return;
  const y0 = F.snow(edge, 0);
  g.pen(K.masonry);
  box(at(.14), y0 + 1.85, 0, .38, 4.5, 2 * b, stoneCol, M_GRAN);
  box(at(.26), y0 + 4.15, 0, .52, .26, 2 * b + .1, stoneCol, M_GRAN);
  const bays = Math.max(3, Math.round(b / 2.2));
  for (let i = 0; i < bays; i++) {
    const v = lerp(-b + 1.5, b - 1.5, (i + .5) / bays), fy = F.snow(edge, v);
    g.pen(K.pane);
    const Q = (u, t) => p(at(.36), fy + t, v + dir * u);
    g.quad(Q(-.95, -.2), Q(.95, -.2), Q(.95, 3.3), Q(-.95, 3.3), warmGlass, [.32, 0], null, rectangle(2, 3));
    g.pen(K.masonry);
    box(at(.40), fy + 3.42, v, .24, .22, 2.2, stoneCol, M_GRAN);
  }
}

function buildSfEmb(F, a, b, h, edge, row, R) {
  // San Francisco Financial District / Embarcadero Center high-rises: travertine & glass office towers
  // with strong horizontal precast concrete spandrel bands & red-brick Embarcadero ground-floor arcades!
  const { g, p, box } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const glassTower = R() < .36;
  const col = glassTower ? [.76, .82, .88] : R() < .65 ? [.96, .92, .85] : [.86, .84, .80];
  if (glassTower) {
    const corners = [[-a, -b], [a, -b], [a, b], [-a, b]];
    g.pen(K.upper);
    corners.forEach(([u, v], i) => {
      const [l, r] = corners[(i + 1) % 4];
      g.quad(p(u, -4, v), p(l, -4, r), p(l, h, r), p(u, h, v), col, [1, 1], null, rectangle(Math.max(2, Math.round((i % 2 ? 2 * b : 2 * a) / 2.6)), Math.round(h / 3.5) + 1));
    });
  } else {
    urbanShell(F, a, b, h, col, U_DECO, 3.4, 3.6);
  }
  g.pen(K.masonry);
  box(0, h + .3, 0, 2 * a + .4, .7, 2 * b + .4, col, M_CONC);
  g.pen(K.snow); box(0, h + .72, 0, 2 * a + .32, .16, 2 * b + .32, WHITE);
  if (h > 26) {
    const pw = a * 1.4, pd = b * 1.4, ph = 4.5 + R() * 5;
    g.pen(K.masonry); box(0, h + ph / 2, 0, pw, ph, pd, col, M_CONC);
    g.pen(K.snow); box(0, h + ph + .12, 0, pw + .1, .16, pd + .1, WHITE);
  }
  if (row > 0) return;
  g.pen(K.masonry);
  for (let y = 5.2; y < h - 1; y += 3.6) box(at(.26), y, 0, .56, .38, 2 * b + .2, col, M_CONC);
  const y0 = F.snow(edge, 0);
  g.pen(K.masonry);
  box(at(.48), y0 + 4.4, 0, 1.1, .52, 2 * b + .2, [1.02, .88, .80], M_BRICK);
  for (let i = 0; i <= 4; i++) {
    const v = lerp(-b + .4, b - .4, i / 4), fy = F.snow(at(.72), v);
    box(at(.72), (fy + y0 + 4.4) / 2, v, .68, y0 + 4.5 - fy + .6, .68, [1.02, .88, .80], M_BRICK);
  }
  g.pen(K.pane);
  const Q = (u, t) => p(at(.18), y0 + t, dir * u);
  g.quad(Q(-b + .5, -.4), Q(b - .5, -.4), Q(b - .5, 4.05), Q(-b + .5, 4.05), [.48, .40, .28], [.28, 0], null, rectangle(Math.max(4, Math.round(b / 1.6)), 2));
}

function buildOsloNordic(F, a, b, h, edge, row, R) {
  // Scandinavian neoclassical 4–5 story stone-and-plaster apartment blocks (Oslo / Helsinki):
  // muted ochre, terracotta, sage & stone masonry, steep dark-slate mansard roofs with dormers, Scandinavian shops.
  const { g, p, box } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const col = [[1.02, .86, .66], [.96, .68, .58], [.78, .84, .78], [.76, .82, .88], [.98, .95, .88]][Math.floor(R() * 5)];
  const trim = [.94, .92, .88], roofCol = R() < .65 ? slate : copper;
  urbanShell(F, a, b, h, col, U_STONE, 3.2, 3.3);
  const pk = h + 3.2;
  for (const k of [-1, 1]) {
    g.pen(K.shake);
    g.quad(p(k * (a + .35), h, -b - .2), p(k * (a + .35), h, b + .2), p(k * a * .55, pk, b * .78), p(k * a * .55, pk, -b * .78), roofCol, [.72, .15]);
    g.quad(p(-a - .35, h, k * (b + .2)), p(a + .35, h, k * (b + .2)), p(a * .55, pk, k * b * .78), p(-a * .55, pk, k * b * .78), roofCol, [.72, .15]);
  }
  g.pen(K.snow); box(0, pk + .1, 0, a * 1.14, .22, b * 1.6, WHITE);
  g.pen(K.masonry); box(-dir * a * .4, pk + 1.4, b * .3, 1.0, 2.8, .9, [1.0, .86, .78], M_BRICK);
  if (row > 0) return;
  g.pen(K.masonry);
  box(at(.22), h, 0, .55, .36, 2 * b + .4, trim, M_GRAN);
  box(at(.18), 4.2, 0, .44, .28, 2 * b + .2, trim, M_GRAN);
  g.pen(K.frame); box(at(-.55), h + 1.35, 0, 1.9, 1.7, 2.1, roofCol);
  g.pen(K.pane);
  const dp = (u, t) => p(at(.42), h + 1.35 + t, dir * u);
  g.quad(dp(-.65, -.55), dp(.65, -.55), dp(.65, .55), dp(-.65, .55), warmGlass, [.33, 0], null, rectangle(2, 2));
  g.pen(K.snow); box(at(-.55), h + 2.3, 0, 2.1, .22, 2.3, WHITE);
  shops(F, edge, 2 * b, 'bergen', R, false);
}

function buildQuebecOld(F, a, b, h, edge, row, R) {
  // Vieux-Québec 17th/18th-century French-colonial dressed cut-stone townhouses:
  // photorealistic ashlar limestone walls (U_STONE) with snow-dusted mullioned sash windows,
  // steep oxidized green-copper & slate pitched roofs, gabled dormers & warm Old-Quebec stone bistros!
  const { g, p, box } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const col = [[.94, .92, .88], [.98, .95, .89], [.86, .85, .83], [.92, .88, .82]][Math.floor(R() * 4)];
  const roofCol = R() < .55 ? copper : slate, shutter = R() < .5 ? [.38, .09, .07] : [.12, .22, .18];
  urbanShell(F, a, b, h, col, U_STONE, 3.2, 3.2);
  const pk = h + 3.8;
  for (const k of [-1, 1]) {
    g.pen(K.masonry);
    g.quad(p(-a, h, k * b), p(a, h, k * b), p(0, pk, k * b), p(0, pk, k * b), col, M_GRAN);
    g.pen(K.shake);
    g.quad(p(k * (a + .4), h - .2, -b - .3), p(k * (a + .4), h - .2, b + .3), p(0, pk + .1, b + .3), p(0, pk + .1, -b - .3), roofCol, [.68, .18]);
    g.pen(K.snow);
    g.quad(p(k * (a * .75), h + 1.0, -b - .25), p(k * (a * .75), h + 1.0, b + .25), p(0, pk + .24, b + .25), p(0, pk + .24, -b - .25), WHITE, [.82, 0]);
  }
  g.pen(K.masonry); box(-dir * a * .35, pk + 1.2, b * .35, 1.15, 3.0, 1.0, [.86, .84, .80], M_GRAN);
  if (row > 0) return;
  g.pen(K.masonry); box(at(-.3), h + 1.45, 0, 2.2, 1.75, 2.1, col, M_GRAN);
  g.pen(K.pane);
  const dp = (u, t) => p(at(.82), h + 1.45 + t, dir * u);
  g.quad(dp(-.65, -.6), dp(.65, -.6), dp(.65, .6), dp(-.65, .6), [.72, .52, .24], [.30, 0], null, rectangle(2, 2));
  g.pen(K.shake); box(at(-.3), h + 2.52, 0, 2.5, .42, 2.4, roofCol);
  g.pen(K.snow); box(at(-.3), h + 2.82, 0, 2.4, .18, 2.3, WHITE);
  const y0 = F.snow(edge, 0);
  g.pen(K.frame); box(at(.24), y0 + 3.9, 0, .52, .26, 2 * b + .1, [.30, .30, .30]);
  g.pen(K.snow); box(at(.24), y0 + 4.08, 0, .54, .10, 2 * b + .12, WHITE);
  const bays = Math.max(2, Math.round(b / 2.4));
  for (let i = 0; i < bays; i++) {
    const v = lerp(-b + 1.6, b - 1.6, (i + .5) / bays), fy = F.snow(edge, v);
    g.pen(K.frame); box(at(.20), fy + 1.7, v, .34, 3.6, 2.6, shutter);
    g.pen(K.pane);
    const Q = (u, t) => p(at(.39), fy + t, v + dir * u);
    g.quad(Q(-1.1, .15), Q(1.1, .15), Q(1.1, 3.1), Q(-1.1, 3.1), [.82, .58, .26], [.28, 0], null, rectangle(3, 3));
    g.pen(K.neon); box(at(.44), fy + 3.45, v, .18, .22, .24, amber);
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

function skywalk(S, z, x, span, yaw = 0) {
  const { g, p, box, bar } = S.at(x, z, yaw);
  g.pen(K.frame);
  for (const y of [10, 13]) box(0, y, 0, 2 * span, .42, 3.65, steel);
  g.pen(K.snow); box(0, 13.32, 0, 2 * span, .26, 3.75, WHITE);
  const segs = Math.max(8, Math.round(span / 2.6));
  for (const k of [-1, 1]) {
    const v = k * 1.6;
    g.pen(K.upper);
    g.quad(p(-span, 10, v), p(span, 10, v), p(span, 13, v), p(-span, 13, v), steel, [1, 1], null, rectangle(segs * 2, 1));
    g.pen(K.frame);
    for (let j = -segs / 2; j < segs / 2; j++) {
      const u0 = j * 2 * span / segs, u1 = (j + 1) * 2 * span / segs;
      bar([u0, j & 1 ? 13 : 10, v * 1.1], [u1, j & 1 ? 10 : 13, v * 1.1], .1, DARK);
    }
    g.pen(K.neon); box(0, 9.76, v, 2 * span, .12, .12, k > 0 ? blue : pink);
  }
}

function alleyArch(S, { x, z, w, col, yaw = 0 }) {
  const { g, p, box, bar } = S.at(x, z, yaw), hw = w / 2, tint = neon[col % neon.length];
  g.pen(K.frame);
  for (const k of [-1, 1]) bar([k * hw, -.3, 0], [k * hw, 8.6, 0], .18, DARK);
  box(0, 8.2, 0, w + .6, 1.35, .52, DARK);
  g.pen(K.snow); box(0, 8.95, 0, w + .65, .14, .56, WHITE);
  g.pen(K.neon);
  for (const k of [-1, 1]) box(0, 8.2, k * .28, w - .8, .58, .06, tint);
  const n = Math.max(5, Math.round(w / 2.2));
  for (let i = 0; i < n; i++) {
    const u = lerp(-hw + 1.4, hw - 1.4, i / (n - 1));
    g.pen(K.frame); bar([u, 7.55, 0], [u, 6.95, 0], .02, DARK);
    g.pen(K.neon);
    g.tube([p(u, 6.45, 0), p(u, 6.55, 0), p(u, 6.85, 0), p(u, 6.95, 0)],
      q => .14 + .09 * Math.sin(q * Math.PI), i % 2 ? [.95, .15, .04] : amber, [.6, 0], 8);
  }
}

function urbanPlates(S, list) {
  // Architectural ground surfaces: raised sidewalks with curbs, brick/granite plaza decks, and asphalt streets with crosswalks!
  for (const pl of list || []) {
    const { x, z, w, d, yaw = 0, kind = 'pave', h = .04, curb = false, crosswalk = false, stripe = false, col } = pl;
    const F = S.at(x, z, yaw, S.T.ground(x, z)), { g, box } = F;
    const tile = kind === 'brick' ? M_BRICK : kind === 'conc' ? M_CONC : kind === 'gran' ? M_GRAN : M_PAVE;
    const tint = col || (kind === 'brick' ? [1.02, .90, .82] : kind === 'conc' ? [.86, .85, .82] : kind === 'gran' ? [.98, .96, .93] : kind === 'asphalt' ? [.42, .44, .47] : [.76, .78, .82]);
    g.pen(kind === 'asphalt' ? K.asphalt : K.masonry);
    box(0, h / 2 - .12, 0, w, h + .24, d, tint, tile);
    if (curb) {
      // Crisp dressed granite curb edging along the perimeter of the raised sidewalk/plaza
      const cCol = [.88, .88, .86];
      box(0, h + .01, d / 2, w + .2, .16, .24, cCol, M_GRAN);
      box(0, h + .01, -d / 2, w + .2, .16, .24, cCol, M_GRAN);
      box(w / 2, h + .01, 0, .24, .16, d + .2, cCol, M_GRAN);
      box(-w / 2, h + .01, 0, .24, .16, d + .2, cCol, M_GRAN);
    }
    if (crosswalk) {
      g.pen(K.plain);
      const count = Math.max(4, Math.round(w / 1.4));
      for (let i = 0; i < count; i++) {
        const u = lerp(-w * .44, w * .44, i / (count - 1));
        box(u, h + .018, 0, .62, .016, Math.min(3.8, d * .7), [.82, .83, .84], [.75, 0]);
      }
    }
    if (stripe) {
      g.pen(K.plain);
      const alongX = w > d, span = alongX ? w : d, n = Math.max(3, Math.round(span / 6));
      for (let i = 0; i < n; i++) {
        const q = lerp(-span * .44, span * .44, (i + .5) / n);
        if (alongX) box(q, h + .018, 0, 2.8, .016, .16, [.88, .66, .12], [.72, 0]);
        else box(0, h + .018, q, .16, .016, 2.8, [.88, .66, .12], [.72, 0]);
      }
    }
  }
}

function urbanFences(S, list) {
  // Authentic wrought-iron park/school picket fences or galvanized chain-link campus fences.
  for (const fn of list || []) {
    const { x, z, len, yaw = 0, kind = 'iron', h = 1.6 } = fn;
    const F = S.at(x, z, yaw, S.T.ground(x, z)), { g, box, bar } = F;
    const posts = Math.max(2, Math.round(len / 3.0));
    g.pen(K.frame);
    if (kind === 'chainlink') {
      const galv = [.56, .58, .60];
      for (let i = 0; i <= posts; i++) {
        const v = lerp(-len / 2, len / 2, i / posts);
        bar([0, -.2, v], [0, h, v], .038, galv);
      }
      bar([0, h, -len / 2], [0, h, len / 2], .028, galv);
      bar([0, h * .5, -len / 2], [0, h * .5, len / 2], .02, galv);
      bar([0, .14, -len / 2], [0, .14, len / 2], .02, galv);
      g.pen(K.net);
      g.quad(F.p(0, .12, -len / 2), F.p(0, .12, len / 2), F.p(0, h, len / 2), F.p(0, h, -len / 2), [.55, .58, .60], [.7, 0]);
    } else {
      // Classic wrought-iron NYC / Philly / LA / Old Quebec spearhead picket fence with stone plinth
      g.pen(K.masonry);
      box(0, .18, 0, .28, .55, len + .2, [.82, .80, .78], M_GRAN);
      g.pen(K.frame);
      for (let i = 0; i <= posts; i++) {
        const v = lerp(-len / 2, len / 2, i / posts);
        box(0, h / 2 + .2, v, .12, h, .12, DARK);
      }
      bar([0, h + .1, -len / 2], [0, h + .1, len / 2], .026, DARK);
      bar([0, .55, -len / 2], [0, .55, len / 2], .024, DARK);
      const pickets = Math.min(80, Math.round(len / .34));
      for (let i = 0; i <= pickets; i++) {
        const v = lerp(-len / 2, len / 2, i / pickets);
        bar([0, .48, v], [0, h + .18, v], .012, DARK, [.4, .5], 4);
      }
    }
  }
}

function parkedCars(S, list) {
  // Realistic snow-dusted sedans, yellow NYC cabs & compact vans parked along perimeter streets.
  const paints = [[.14, .16, .20], [.44, .11, .09], [.18, .28, .42], [.58, .59, .62], [.12, .24, .18], [.84, .64, .06]];
  for (const car of list || []) {
    const { x, z, yaw = 0, taxi = false, van = false, col } = car;
    const F = S.at(x, z, yaw, S.T.ground(x, z)), { g, box } = F;
    const seed = Math.abs(Math.round(x * 7 + z * 13)) % 5;
    const paintC = col || (taxi ? [.88, .64, .04] : paints[seed]);
    const L = van ? 4.6 : 4.35, W = van ? 1.88 : 1.78, bodyH = van ? .92 : .68, cabH = van ? .88 : .56;
    // Tires
    g.pen(K.frame);
    for (const u of [-W / 2 + .06, W / 2 - .06]) for (const v of [-L * .32, L * .32]) {
      box(u, .32, v, .24, .64, .64, DARK, [.88, 0]);
    }
    // Lower body + bumpers
    box(0, .28 + bodyH / 2, 0, W, bodyH, L, paintC, [.26, .45]);
    box(0, .34, L / 2 + .04, W * .96, .26, .14, DARK, [.65, .1]);
    box(0, .34, -L / 2 - .04, W * .96, .26, .14, DARK, [.65, .1]);
    // Cabin greenhouse + dark tinted windows
    const cabL = van ? L * .72 : L * .48, cabV = van ? -.15 : -.22;
    box(0, .28 + bodyH + cabH / 2, cabV, W * .84, cabH, cabL, paintC, [.26, .45]);
    g.pen(K.glass);
    box(0, .28 + bodyH + cabH * .52, cabV, W * .86, cabH * .72, cabL * .86, [.04, .06, .08], [.08, 0]);
    // Headlights & taillights
    g.pen(K.neon);
    for (const k of [-1, 1]) {
      box(k * (W * .34), .68, L / 2 + .02, .32, .16, .05, [1, .94, .82]);
      box(k * (W * .34), .68, -L / 2 - .02, .34, .16, .05, [.92, .08, .04]);
    }
    if (taxi) box(0, .28 + bodyH + cabH + .14, cabV + .1, .56, .22, .22, [1, .86, .24]);
    // Realistic snow blanket resting on hood, roof & trunk!
    g.pen(K.snow);
    box(0, .28 + bodyH + cabH + .05, cabV, W * .78, .12, cabL * .94, WHITE);
    box(0, .28 + bodyH + .05, L * .32, W * .86, .10, L * .28, WHITE);
  }
}

function landmarks(S, list) {
  for (const L of list || []) {
    const yaw = L.yaw ?? (L.kind === 'loveStatue' ? (L.x < 0 ? -.42 : .42) : 0);
    const F = S.at(L.x, L.z, yaw, S.T.ground(L.x, L.z)), { g, p, box, bar } = F;

    if (L.kind === 'bridgeArches') {
      // Monumental Brooklyn Bridge vaulted brick & dressed-granite arches spanning over the Brooklyn Banks plaza!
      const hw = (L.w || 22) / 2, brick = [1.04, .92, .84], granite = [.84, .82, .78], lightGran = [.96, .94, .90];
      g.pen(K.masonry);
      for (const k of [-1, 1]) {
        box(k * (hw + 1.5), 6.2, 0, 3.2, 14.0, 5.4, granite, M_GRAN);
        box(k * (hw + 1.5), 12.6, 0, 3.6, .8, 5.8, lightGran, M_GRAN);
        box(k * (hw + 1.5), 6.2, 0, 3.45, .45, 5.6, lightGran, M_GRAN);
      }
      const segs = 16;
      for (let i = 0; i < segs; i++) {
        const a0 = Math.PI * (1 - i / segs), a1 = Math.PI * (1 - (i + 1) / segs);
        const x0 = Math.cos(a0) * hw, x1 = Math.cos(a1) * hw;
        const y0 = 6.2 + Math.sin(a0) * 5.4, y1 = 6.2 + Math.sin(a1) * 5.4;
        g.quad(p(x0, y0, -2.2), p(x1, y1, -2.2), p(x1, 12.6, -2.2), p(x0, 12.6, -2.2), brick, M_BRICK);
        g.quad(p(x1, y1, 2.2), p(x0, y0, 2.2), p(x0, 12.6, 2.2), p(x1, 12.6, 2.2), brick, M_BRICK);
        g.quad(p(x0, y0, -2.2), p(x0, y0, 2.2), p(x1, y1, 2.2), p(x1, y1, -2.2), [.70, .60, .54], M_BRICK);
        g.pen(K.frame);
        for (const zf of [-2.26, 2.26]) bar([x0, y0 + .12, zf], [x1, y1 + .12, zf], .22, [.72, .70, .66], [.78, 0], 6);
        g.pen(K.masonry);
      }
      box(0, 13.0, 0, L.w + 6.4, .92, 6.0, granite, M_GRAN);
      g.pen(K.snow); box(0, 13.56, 0, L.w + 6.2, .24, 5.8, WHITE);
      g.pen(K.neon); for (const k of [-1, 1]) box(k * 5.5, 11.4, 0, 1.8, .16, .22, amber);

    } else if (L.kind === 'bridgeTower') {
      // Towering twin-pointed-arch dressed-granite Brooklyn Bridge suspension tower + sweeping steel cables!
      const gran = [.88, .85, .81], lightGran = [.98, .96, .92], recess = [.68, .66, .63];
      g.pen(K.masonry);
      for (const u of [-5.8, 0, 5.8]) box(u, 18, 0, 3.1, 48, 6.2, gran, M_GRAN);
      box(0, 4.0, 0, 15.2, 16, 6.6, gran, M_GRAN);
      box(0, 37.5, 0, 15.0, 9.2, 6.2, gran, M_GRAN);
      box(0, 42.6, 0, 16.2, 1.6, 7.2, lightGran, M_GRAN);
      box(0, 33.4, 0, 15.6, .9, 6.8, lightGran, M_GRAN);
      for (const cx of [-2.9, 2.9]) {
        for (const k of [-1, 1]) box(cx + k * .95, 31.2, 0, 1.35, 3.4, 5.6, recess, M_GRAN);
        box(cx, 32.8, 0, 3.2, 1.4, 5.6, lightGran, M_GRAN);
      }
      g.pen(K.snow); box(0, 43.65, 0, 15.8, .35, 6.8, WHITE);
      g.pen(K.frame);
      for (const u of [-5.2, 5.2]) {
        for (const dir of [-1, 1]) {
          bar([u, 42.2, 0], [u, 15.5, dir * 48], .18, steel);
          bar([u, 42.2, 0], [u, 22.0, dir * 32], .11, steel);
          for (let d = 6; d <= 40; d += 6.5) {
            const cy = lerp(42.2, 15.5, d / 48);
            bar([u, cy, dir * d], [u, 13.5, dir * d], .05, steel);
          }
        }
      }
      g.pen(K.neon);
      for (const u of [-6.8, 0, 6.8]) box(u, 44.1, 0, .38, .42, .38, amber);

    } else if (L.kind === 'loveFountain') {
      // Classic LOVE Park tiered dressed pink-grey granite fountain with a frozen cyan-blue ice pool beneath the gap!
      const gran = [.96, .88, .85], cap = [1.04, .96, .93];
      g.pen(K.masonry);
      box(0, .25, 0, 11.2, 1.35, 9.2, gran, M_GRAN);
      box(0, .82, 0, 9.8, .75, 7.8, cap, M_GRAN);
      for (const k of [-1, 1]) {
        box(k * 4.5, 1.24, 0, .75, .32, 7.8, cap, M_GRAN);
        box(0, 1.24, k * 3.55, 9.7, .32, .75, cap, M_GRAN);
      }
      g.pen(K.crystal);
      g.quad(p(-4.15, 1.22, -3.2), p(4.15, 1.22, -3.2), p(4.15, 1.22, 3.2), p(-4.15, 1.22, 3.2), [.18, .62, .92], [.12, .25]);
      g.pen(K.masonry);
      box(0, 1.55, 0, 2.6, .75, 2.6, gran, M_GRAN);
      box(0, 2.02, 0, 1.4, .45, 1.4, cap, M_GRAN);
      g.pen(K.snow); box(0, 2.30, 0, 1.3, .12, 1.3, WHITE);

    } else if (L.kind === 'loveStatue') {
      // Iconic Philadelphia red 3D stacked LOVE sculpture (L + tilted O over V + E) on a dressed granite plinth!
      const gran = [.96, .88, .85], red = [.86, .065, .04], d = .78;
      g.pen(K.masonry);
      box(0, -.3, 0, 4.8, 3.0, 3.0, gran, M_GRAN);
      box(0, 1.32, 0, 5.1, .28, 3.25, [1.04, .96, .93], M_GRAN);
      g.pen(K.snow); box(0, 1.50, 0, 5.0, .08, 3.15, WHITE);
      g.pen(K.frame);
      bar([-1.58, 3.55, 0], [-.98, 1.68, 0], .30, red, [.35, .15], 6);
      bar([-.38, 3.55, 0], [-.98, 1.68, 0], .30, red, [.35, .15], 6);
      box(-1.58, 3.45, 0, .55, .28, d, red, [.35, .15]);
      box(-.38, 3.45, 0, .55, .28, d, red, [.35, .15]);
      box(.42, 2.58, 0, .46, 2.05, d, red, [.35, .15]);
      box(1.02, 3.42, 0, 1.48, .38, d, red, [.35, .15]);
      box(.94, 2.58, 0, 1.28, .36, d, red, [.35, .15]);
      box(1.02, 1.74, 0, 1.48, .38, d, red, [.35, .15]);
      box(-1.52, 4.66, 0, .48, 2.05, d, red, [.35, .15]);
      box(-.96, 3.82, 0, 1.56, .40, d, red, [.35, .15]);
      const oRing = Array.from({ length: 17 }, (_, i) => {
        const a = i / 16 * Math.PI * 2, rx = .66 * Math.cos(a), ry = .82 * Math.sin(a);
        const c = Math.cos(-.46), s = Math.sin(-.46);
        return p(1.02 + rx * c - ry * s, 4.68 + rx * s + ry * c, 0);
      });
      g.tube(oRing, .29, red, [.35, .15], 10);
      g.pen(K.snow);
      box(-1.52, 5.73, 0, .52, .10, d * .9, WHITE);
      box(1.02, 5.66, 0, .95, .10, .42, WHITE);

    } else if (L.kind === 'phillyHall') {
      // Neoclassical limestone Philadelphia City Hall clocktower with 4 glowing clock faces & oxidized-copper cupola!
      const lime = [.96, .93, .87], darkLime = [.84, .81, .76];
      urbanShell(F, 9, 9, 29, lime, U_DECO, 3.2, 3.6);
      g.pen(K.masonry);
      box(0, 29.4, 0, 19.2, 1.4, 19.2, darkLime, M_GRAN);
      box(0, 38, 0, 12.6, 17, 12.6, lime, M_GRAN);
      box(0, 46.8, 0, 13.6, 1.2, 13.6, darkLime, M_GRAN);
      const clockPts = (face) => Array.from({ length: 13 }, (_, i) => {
        const a = i / 12 * Math.PI * 2, r = 3.2;
        if (face === 0) return p(Math.cos(a) * r, 41.2 + Math.sin(a) * r, -6.42);
        if (face === 1) return p(Math.cos(a) * r, 41.2 + Math.sin(a) * r, 6.42);
        if (face === 2) return p(-6.42, 41.2 + Math.sin(a) * r, Math.cos(a) * r);
        return p(6.42, 41.2 + Math.sin(a) * r, Math.cos(a) * r);
      });
      for (let f = 0; f < 4; f++) {
        g.pen(K.frame); g.tube(clockPts(f), .22, DARK, [.5, .3], 6);
        g.pen(K.neon);
        if (f < 2) box(0, 41.2, (f ? 6.38 : -6.38), 5.6, 5.6, .14, [1, .92, .72]);
        else box((f === 2 ? -6.38 : 6.38), 41.2, 0, .14, 5.6, 5.6, [1, .92, .72]);
      }
      g.pen(K.shake);
      g.tube([p(0, 47.2, 0), p(0, 56.5, 0), p(0, 62.0, 0)], t => lerp(6.6, .4, t * t), copper, [.55, .25], 8);
      g.pen(K.frame);
      bar([0, 61.5, 0], [0, 67.5, 0], .55, [.14, .22, .19], [.4, .5], 8);
      g.pen(K.snow); box(0, 47.6, 0, 13.4, .28, 13.4, WHITE);

    } else if (L.kind === 'eltoro') {
      // Classic Southern California warm brick campus portal piers & low campus planter wing walls flanking the top of El Toro 20-Stair!
      const brick = [1.06, .92, .82], trim = [.92, .90, .86];
      g.pen(K.masonry);
      for (const k of [-1, 1]) {
        box(k * 5.8, 2.6, 0, 1.4, 5.6, 1.4, brick, M_BRICK);
        box(k * 5.8, 5.45, 0, 1.62, .32, 1.62, trim, M_CONC);
        box(k * 10.5, .7, 0, 8.2, 1.8, .75, brick, M_BRICK);
        box(k * 10.5, 1.66, 0, 8.4, .18, .9, trim, M_CONC);
        g.pen(K.snow); box(k * 5.8, 5.68, 0, 1.56, .16, 1.56, WHITE); g.pen(K.masonry);
        g.pen(K.neon); box(k * 5.06, 4.4, 0, .14, .42, .42, amber); g.pen(K.masonry);
      }

    } else if (L.kind === 'hollywoodWall') {
      // Iconic LA Art-Deco cream-limestone & teal-bronze campus portal piers & wing walls flanking Hollywood High 16!
      const stucco = [.98, .95, .89], decoTeal = [.16, .34, .31];
      g.pen(K.masonry);
      for (const k of [-1, 1]) {
        box(k * 5.8, 2.5, 0, 1.5, 5.4, 1.5, stucco, M_GRAN);
        box(k * 10.2, .75, 0, 7.6, 1.8, .75, stucco, M_CONC);
        g.pen(K.frame); box(k * 5.8, 5.3, 0, 1.72, .36, 1.72, decoTeal, [.45, .3]);
        g.pen(K.snow); box(k * 5.8, 5.56, 0, 1.65, .16, 1.65, WHITE); g.pen(K.masonry);
      }

    } else if (L.kind === 'carlsbadWalls') {
      // Classic Carlsbad Gap: 11 wide concrete steps & sidewalk beneath the open gap framed by authentic running-bond tan-brick walls!
      const brick = [1.08, .92, .78], slab = [.90, .88, .84];
      g.pen(K.masonry);
      for (let i = 0; i < 11; i++) {
        const v = -2 + i * .72, sy = F.snow(0, v) + 1.05 * (1 - i / 11);
        box(0, sy - .48, v, 6.4, .92, .72, slab, M_CONC);
        g.pen(K.snow); box(0, sy - .01, v, 6.32, .04, .68, WHITE); g.pen(K.masonry);
      }
      for (const k of [-1, 1]) {
        box(k * 3.55, .65, 2.2, .56, 1.9, 9.6, brick, M_BRICK);
        box(k * 3.55, 1.64, 2.2, .68, .18, 9.7, slab, M_CONC);
      }

    } else if (L.kind === 'macbaMuseum') {
      // Crisp bright-white modernist Richard Meier MACBA museum wing with glazed atrium, white louvers & signature entrance ramp!
      const whiteWall = [1.14, 1.15, 1.17];
      g.pen(K.masonry);
      box(6.0, 8.8, 0, 12, 21.5, 58, whiteWall, M_GRAN);
      // Glazed full-height glass curtain wall facing Plaça dels Àngels
      g.pen(K.upper);
      g.quad(p(-.05, 1.0, -25), p(-.05, 1.0, 25), p(-.05, 15.0, 25), p(-.05, 15.0, -25), [.86, .92, .98], [1, 1], null, rectangle(16, 4));
      // Signature white architectural sun-louver frame & protruding cantilevered atrium cylinder
      g.pen(K.masonry);
      for (let v = -24; v <= 24; v += 4.8) box(-.26, 8.0, v, .62, 14.4, .26, whiteWall, M_CONC);
      for (const y of [4.8, 9.6, 14.6]) box(-.30, y, 0, .72, .30, 52, whiteWall, M_CONC);
      box(-1.6, 8.2, -16, 3.6, 17.5, 10, whiteWall, M_GRAN);
      g.pen(K.snow); box(6.0, 19.65, 0, 12.2, .3, 58.2, WHITE);

    } else if (L.kind === 'conventArch') {
      // Historic Catalan Gothic honey-sandstone Convent dels Àngels wall & buttressed blind arches opposite MACBA!
      const sand = [1.02, .91, .76], darkSand = [.86, .75, .62];
      g.pen(K.masonry);
      box(-3.6, 6.4, 0, 7.2, 16.5, 44, sand, M_GRAN);
      for (let i = 0; i <= 6; i++) {
        const v = lerp(-20, 20, i / 6);
        box(.35, 5.2, v, .95, 14.2, 1.15, darkSand, M_GRAN);
        box(.52, 1.8, v, 1.28, 7.0, 1.35, darkSand, M_GRAN);
      }
      for (let i = 0; i < 6; i++) {
        const v = lerp(-16.5, 16.5, i / 5);
        g.pen(K.pane);
        const Q = (u, t) => p(.06, t, v + u);
        g.quad(Q(-1.1, 6.6), Q(1.1, 6.6), Q(1.1, 11.4), Q(-1.1, 11.4), [.55, .42, .25], [.32, 0], null, rectangle(2, 4));
        g.pen(K.masonry);
        box(.08, 11.65, v, .35, .36, 2.5, darkSand, M_GRAN);
      }
      g.pen(K.shake); box(-3.6, 14.85, 0, 7.8, .55, 44.6, terracotta);
      g.pen(K.snow); box(-3.6, 15.25, 0, 7.6, .22, 44.4, WHITE);

    } else if (L.kind === 'vaillancourt') {
      // Iconic San Francisco Embarcadero brutalist Vaillancourt Fountain: board-formed poured concrete box beams + frozen blue ice!
      const conc = [.88, .86, .82];
      g.pen(K.masonry);
      box(0, -.2, 0, 12.2, 2.0, 10.2, [.80, .78, .75], M_CONC);
      g.pen(K.crystal);
      g.quad(p(-5.5, .84, -4.5), p(5.5, .84, -4.5), p(5.5, .84, 4.5), p(-5.5, .84, 4.5), [.16, .58, .88], [.14, .22]);
      const beams = [
        [-2.8, 3.2, -1.5, 1.4, 6.2, 1.4, 0, 0],
        [2.6, 3.8, 1.2, 1.4, 7.4, 1.4, 0, 0],
        [0, 5.2, -2.0, 1.35, 8.8, 1.35, 0, 0],
        [-1.0, 5.8, -1.6, 6.8, 1.35, 1.35, .15, 0],
        [1.4, 7.4, .4, 6.2, 1.35, 1.35, -.22, 0],
        [-.8, 8.6, 1.2, 1.35, 1.35, 6.4, 0, .18],
        [2.2, 4.2, -1.8, 4.8, 1.25, 1.25, .42, 0],
        [-2.4, 6.8, 1.8, 1.25, 4.4, 1.25, 0, -.28],
        [.2, 9.8, -.4, 5.2, 1.25, 1.25, -.12, .12],
      ];
      for (const [u, y, v, sx, sy, sz, ry, rx] of beams) {
        g.pen(K.masonry); box(u, y, v, sx, sy, sz, conc, M_CONC, ry, rx);
        g.pen(K.snow); box(u, y + sy / 2 + .08, v, sx * .92, .12, sz * .92, WHITE, [.85, 0], ry, rx);
      }
      g.pen(K.crystal);
      for (const [u, y, v] of [[-2.6, 5.4, -1.6], [2.4, 7.0, .4], [-.8, 8.0, 2.2]]) {
        box(u, y / 2 + .4, v, .55, y - .8, .28, [.24, .68, .94], [.14, .22]);
      }

    } else if (L.kind === 'ferryTower') {
      // San Francisco Ferry Building pale-sandstone waterfront arcade + tall clocktower with 4 glowing clocks!
      const buff = [.98, .93, .84], trim = [.86, .82, .74];
      g.pen(K.masonry);
      box(4.5, 5.5, 0, 12, 16, 48, buff, M_GRAN);
      box(4.5, 13.8, 0, 12.6, .9, 48.6, trim, M_GRAN);
      for (let v = -20; v <= 20; v += 4.0) {
        g.pen(K.pane);
        const Q = (u, t) => p(-1.55, t, v + u);
        g.quad(Q(-1.25, .6), Q(1.25, .6), Q(1.25, 5.2), Q(-1.25, 5.2), [.62, .48, .26], [.30, 0], null, rectangle(2, 3));
        g.quad(Q(-1.1, 7.2), Q(1.1, 7.2), Q(1.1, 11.4), Q(-1.1, 11.4), [.52, .42, .26], [.30, 0], null, rectangle(2, 3));
      }
      g.pen(K.masonry);
      box(4.5, 30, 0, 7.4, 34, 7.4, buff, M_GRAN);
      box(4.5, 47.4, 0, 8.4, 1.1, 8.4, trim, M_GRAN);
      g.pen(K.neon);
      for (const k of [-1, 1]) {
        box(4.5 + k * 3.76, 39.2, 0, .14, 4.4, 4.4, [1, .95, .82]);
        box(4.5, 39.2, k * 3.76, 4.4, 4.4, .14, [1, .95, .82]);
      }
      g.pen(K.masonry); box(4.5, 49.8, 0, 5.2, 4.2, 5.2, buff, M_GRAN);
      g.pen(K.shake); g.tube([p(4.5, 51.8, 0), p(4.5, 57.5, 0)], t => 2.8 * (1 - t) + .1, copper, [.5, .25], 8);
      g.pen(K.snow); box(4.5, 14.4, 0, 12.4, .25, 48.4, WHITE);

    } else if (L.kind === 'sfPyramid') {
      // Unmistakable San Francisco Transamerica Pyramid skyscraper rising in the Financial District skyline!
      const quartz = [.96, .96, .94];
      const tiers = 11;
      for (let i = 0; i < tiers; i++) {
        const y0 = -6 + i * 7.4, y1 = y0 + 7.4, t0 = i / tiers, t1 = (i + 1) / tiers;
        const r0 = lerp(12.0, 1.6, t0), r1 = lerp(12.0, 1.6, t1);
        g.pen(K.urban);
        const C0 = [[-r0, -r0], [r0, -r0], [r0, r0], [-r0, r0]];
        const C1 = [[-r1, -r1], [r1, -r1], [r1, r1], [-r1, r1]];
        for (let k = 0; k < 4; k++) {
          const n = (k + 1) % 4;
          g.quad(p(C0[k][0], y0, C0[k][1]), p(C0[n][0], y0, C0[n][1]), p(C1[n][0], y1, C1[n][1]), p(C1[k][0], y1, C1[k][1]),
            quartz, U_DECO, null, rectangle(Math.max(2, Math.round(r0 * .6)), 2));
        }
        g.pen(K.masonry); box(0, y1, 0, r1 * 2.04, .28, r1 * 2.04, quartz, M_CONC);
      }
      g.pen(K.masonry);
      for (const k of [-1, 1]) box(0, 38, k * 6.8, 3.8, 36, 4.4, quartz, M_CONC);
      g.pen(K.neon);
      g.tube([p(0, 75.4, 0), p(0, 87.5, 0)], t => 1.65 * (1 - t) + .08, [.92, .95, 1], [.3, .4], 4);

    } else if (L.kind === 'shibuya109') {
      // Iconic curved cylindrical Shibuya-109-style Tokyo neon corner tower!
      const silver = [.74, .78, .84], rad = 7.8, H = 36;
      const segs = 16;
      for (let i = 0; i < segs; i++) {
        const a0 = i / segs * Math.PI * 2, a1 = (i + 1) / segs * Math.PI * 2;
        const x0 = Math.cos(a0) * rad, z0 = Math.sin(a0) * rad;
        const x1 = Math.cos(a1) * rad, z1 = Math.sin(a1) * rad;
        g.pen(K.upper);
        g.quad(p(x0, -5, z0), p(x1, -5, z1), p(x1, H, z1), p(x0, H, z0), silver, [1, 1], null, rectangle(1, 10));
      }
      const rings = [[5.5, pink], [12.0, blue], [18.5, amber], [25.0, pink], [31.5, blue]];
      for (const [ry, col] of rings) {
        const pts = Array.from({ length: 21 }, (_, j) => {
          const a = j / 20 * Math.PI * 2;
          return p(Math.cos(a) * (rad + .24), ry, Math.sin(a) * (rad + .24));
        });
        g.pen(K.neon); g.tube(pts, .28, col, [.35, 0], 6);
      }
      g.pen(K.frame); g.tube([p(0, H, 0), p(0, H + 5.2, 0)], 5.6, DARK, [.4, .5], 16);
      g.pen(K.neon); g.tube([p(0, H + 1.2, 0), p(0, H + 4.4, 0)], 5.75, pink, [.4, 0], 16);
      g.pen(K.snow); g.tube([p(0, H + 5.2, 0), p(0, H + 5.6, 0)], 5.7, WHITE, [.82, 0], 16);

    } else if (L.kind === 'chateauTurret') {
      // Château Frontenac-inspired Old Quebec brick-and-stone keep crowned with oxidized green-copper conical turrets!
      const brick = [1.02, .84, .72], stoneBase = [.84, .82, .78];
      g.pen(K.masonry);
      box(0, 3, 0, 15.5, 18, 15.5, stoneBase, M_GRAN);
      urbanShell(F, 7.2, 7.2, 24, brick, U_STONE, 3.0, 3.2);
      g.pen(K.shake);
      g.tube([p(0, 24, 0), p(0, 33, 0)], t => lerp(8.4, 1.4, t), copper, [.58, .22], 4);
      const side = -Math.sign(L.x) || 1;
      for (const v of [-5.8, 5.8]) {
        const tx = side * 6.4;
        g.pen(K.masonry); g.tube([p(tx, -4, v), p(tx, 25.5, v)], 2.35, brick, M_BRICK, 12);
        g.pen(K.masonry); g.tube([p(tx, 24.8, v), p(tx, 25.8, v)], 2.65, stoneBase, M_GRAN, 12);
        g.pen(K.shake); g.tube([p(tx, 25.8, v), p(tx, 37.5, v)], t => 2.7 * (1 - t) + .08, copper, [.52, .25], 12);
        g.pen(K.neon); box(tx + side * 2.3, 21.5, v, .22, 1.8, .9, [1, .84, .48]);
      }
      g.pen(K.neon); bar([0, 32.8, 0], [0, 36.2, 0], .14, amber);
      g.pen(K.snow); box(0, 24.3, 0, 14.8, .25, 14.8, WHITE);
    }
  }
}

// Where the light of each kind sits is told to the lighting by HEADS in src/parks.js: move both together
function streetLamp(S, x, z, h, r, theme, yaw = 0) {
  const side = yaw ? 1 : (Math.sign(x) || 1), F = S.at(x, z, yaw), { g, bar, box } = F;
  if (theme === 'tokyo-shibuya') {
    g.pen(K.frame); bar([0, -.4, 0], [0, h, 0], r, steel);
    g.pen(K.neon);
    g.tube(Array.from({ length: 21 }, (_, i) => F.p(.48 * Math.sin(i * Math.PI / 10), 5.1 + .48 * Math.cos(i * Math.PI / 10))), .071, [1, .85, .6], [.5, 0], 6);
    g.pen(K.frame); box(0, 3.19, 0, .42, .86, .31, steel);
    g.pen(K.neon); box(0, 3.14, 0, .44, .66, .33, [1, .64, .26]);
    g.pen(K.snow); box(0, 3.66, 0, .55, .09, .39, WHITE);
    return;
  }
  if (theme === 'quebec-old' || theme === 'oslo-nordic') {
    // Historic black wrought-iron European lantern pole with warm glowing hexagonal glass lantern!
    g.pen(K.frame);
    g.tube([F.p(0, -.4), F.p(0, 1.2)], .16, DARK, [.5, .4], 8);
    bar([0, 1.0, 0], [0, 5.4, 0], .068, DARK);
    bar([0, 5.1, 0], [-side * .95, 5.55, 0], .055, DARK);
    box(-side * .95, 5.25, 0, .44, .10, .44, DARK);
    g.pen(K.neon); box(-side * .95, 4.92, 0, .34, .54, .34, [1, .76, .36]);
    g.pen(K.frame); box(-side * .95, 4.62, 0, .28, .08, .28, DARK);
    S.heap(x, z, .95, .42);
    return;
  }
  if (theme === 'artdeco-school' || theme === 'philly-civic' || theme === 'sf-emb') {
    // Classic American civic fluted cast-iron twin-globe / acorn streetlamp!
    const poleCol = theme === 'philly-civic' ? [.10, .16, .13] : [.14, .16, .18];
    g.pen(K.frame);
    g.tube([F.p(0, -.4), F.p(0, 1.3)], .18, poleCol, [.45, .45], 8);
    bar([0, 1.1, 0], [0, 5.4, 0], .085, poleCol);
    bar([-side * .55, 5.25, 0], [side * .55, 5.25, 0], .055, poleCol);
    g.pen(K.neon);
    for (const k of [-1, 1]) {
      g.tube([F.p(k * .55, 5.32), F.p(k * .55, 5.52), F.p(k * .55, 5.78), F.p(k * .55, 5.92)],
        q => .08 + .17 * Math.sin(q * Math.PI), [1, .90, .68], [.3, 0], 8);
    }
    S.heap(x, z, .95, .42);
    return;
  }
  if (theme === 'barcelona-macba' || theme === 'socal-school' || theme === 'carlsbad-campus') {
    // Sleek minimalist modern architectural twin-arm / campus shoebox LED pole!
    const col = theme === 'barcelona-macba' ? [.14, .15, .17] : [.22, .20, .18];
    g.pen(K.frame);
    bar([0, -.4, 0], [0, 5.8, 0], .075, col);
    bar([0, 5.75, 0], [-side * 1.45, 5.9, 0], .055, col);
    box(-side * 1.45, 5.9, 0, .82, .12, .38, col);
    g.pen(K.neon); box(-side * 1.45, 5.82, 0, .74, .06, .32, [1, .94, .82]);
    S.heap(x, z, .9, .38);
    return;
  }
  // Default (manhattan-bridge / bergen): classic cobra-head streetlight
  g.pen(K.frame);
  bar([0, -.4, 0], [0, h, 0], r, steel);
  bar([0, 5.7, 0], [-side * 2.4, 6.2, 0], .072, steel);
  box(-side * 2.3, 6.18, 0, 1.2, .16, .52, DARK);
  g.pen(K.neon); box(-side * 2.3, 6.07, 0, 1.13, .08, .47, amber);
  S.heap(x, z, 1.1, .54);
}

function workLights(S, list, night) {
  if (!night || !list?.length) return;
  for (const L of list) {
    if (L.kind === 'deck') {
      const { g, bar, box } = S.at(L.x, L.z, L.yaw, S.T.ground(L.x, L.z));
      const h = L.h;
      g.pen(K.frame);
      bar([0, h - 1.65, 0], [0, h, 0], .031, steel);
      box(0, h, 0, .36, .21, .11, DARK, [.42, .3], TURN.deck, -TILT.deck);
      g.pen(K.neon);
      box(-.045, h - .02, .05, .31, .16, .025, [5.4, 5.7, 6.3], [.3, 0], TURN.deck, -TILT.deck);
      continue;
    }
    if (L.kind !== 'flood') continue;
    const F = S.at(L.x, L.z, L.yaw || 0, S.T.ground(L.x, L.z)), { g, box, bar } = F;
    const h = L.h ?? 3.4;
    // Portable matte-black telescoping tripod work-light (classic street-snowboarding generator setup!)
    g.pen(K.frame);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.0944 + .4;
      bar([0, .95, 0], [Math.cos(a) * .72, -.08, Math.sin(a) * .72], .028, DARK);
    }
    bar([0, .35, 0], [0, h, 0], .032, DARK);
    box(0, h, 0, .96, .08, .08, [.86, .58, .05]); // yellow cross-bar
    // Twin halogen/LED floodlight housings angled toward the spot
    for (const u of [-.34, .34]) {
      box(u, h + .16, -.04, .34, .24, .18, [.14, .15, .17], undefined, 0, -TILT.flood);
      g.pen(K.neon);
      box(u, h + .13, .055, .30, .20, .04, [10.5, 10.9, 11.8], undefined, 0, -TILT.flood);
      g.pen(K.frame);
    }
    // Compact red Honda-style portable generator beside the tripod
    box(.95, .24, -.35, .52, .44, .34, [.68, .07, .06]);
    box(.95, .48, -.35, .46, .06, .28, DARK);
    S.heap(L.x, L.z, .85, .22);
  }
}

function crewProps(S, s) {
  // Subtle street-snowboarding crew touches: snow shovels stuck upright in the snowbank near drop-ins & a filmer/spotter off to the side
  for (const c of s.crew || []) {
    if (c.kind === 'shovel') {
      const F = S.at(c.x, c.z, c.yaw || 0, S.T.ground(c.x, c.z)), { g, box, bar } = F;
      g.pen(K.frame);
      bar([0, .18, 0], [.08, 1.28, .05], .022, [.72, .74, .78]);
      box(.08, 1.30, .05, .16, .05, .04, [.86, .16, .06]);
      box(-.02, .16, -.02, .30, .34, .035, [.14, .16, .20]);
    } else if (c.kind === 'filmer') {
      S.stand(c.x, c.z, c.yaw || 0, POSE.photo, .95);
    }
  }
}

function city(S, s) {
  const raw = s.theme || s.park;
  const theme = raw === 'tokyo' ? 'tokyo-shibuya' : raw === 'brooklyn' ? 'manhattan-bridge' : raw;
  const tokyo = theme === 'tokyo-shibuya', brook = theme === 'manhattan-bridge', bergen = theme === 'bergen';
  const R = rng(s.base.seed * 37), pick = a => a[Math.floor(R() * a.length)];

  for (const bObj of s.blocks) {
    const { x, z, w, d, h, row, both, yard, sideGable, wharf, yaw = 0, face } = bObj;
    // Skip building blocks where a bespoke regional landmark occupies the lot (prevents Z-fighting/clipping!)
    if ((s.landmarks || []).some(L => BIG_LANDMARKS.has(L.kind) &&
      Math.hypot(x - L.x, z - L.z) < Math.max(w, d) / 2 + 6)) {
      continue;
    }
    const F = S.at(x, z, yaw, S.T.ground(x, z)), { g, p, box, bar } = F;
    const a = w / 2, b = d / 2, side = face ?? (-Math.sign(x) || 1), edge = a * side;

    if (theme === 'socal-school') { buildSoCalSchool(F, a, b, h, edge, row, R); continue; }
    if (theme === 'artdeco-school') { buildArtDecoSchool(F, a, b, h, edge, row, R); continue; }
    if (theme === 'carlsbad-campus') { buildCarlsbadCampus(F, a, b, h, edge, row, R); continue; }
    if (theme === 'philly-civic') { buildPhillyCivic(F, a, b, h, edge, row, R); continue; }
    if (theme === 'barcelona-macba') { buildBarcelonaRaval(F, a, b, h, edge, row, R); continue; }
    if (theme === 'sf-emb') { buildSfEmb(F, a, b, h, edge, row, R); continue; }
    if (theme === 'oslo-nordic') { buildOsloNordic(F, a, b, h, edge, row, R); continue; }
    if (theme === 'quebec-old') { buildQuebecOld(F, a, b, h, edge, row, R); continue; }

    // Classic Tokyo, Brooklyn/Manhattan Bridge, and urban.js Bergen
    const col = bergen ? pick(paint) : brook ? pick([[.35, .1, .048], [.19, .067, .044], [.31, .195, .11]]) : pick([steel, [.29, .3, .33], [.075, .135, .19], [.21, .19, .22]]);
    const floors = Math.round(h / 3.5) + 1, pitch = bergen ? 3.1 : brook ? 2.8 : 2.2;
    const tile = bergen ? 3 : brook ? 2 : R() < .48 ? 0 : 1;
    g.pen(K.upper);
    const corners = [[-a, -b], [a, -b], [a, b], [-a, b]];
    corners.forEach(([u, v], i) => {
      const [l, r] = corners[(i + 1) % 4];
      g.quad(p(u, -4, v), p(l, -4, r), p(l, h, r), p(u, h, v), col, [tile % 2, 1 - Math.floor(tile / 2)], null, rectangle(Math.round((i % 2 ? d : w) / pitch), floors));
    });
    g.pen(K.frame); box(0, h, 0, w + .55, .46, d + .55, DARK);
    if (bergen) {
      if (sideGable) {
        const pk = h + 3.4;
        for (const k of [-1, 1]) {
          g.pen(K.board); g.quad(p(-a, h, k * b), p(a, h, k * b), p(0, pk, k * b), p(0, pk, k * b), col, [.65, 0]);
          g.pen(K.snow); g.quad(p(k * (a + .45), h, -b - .4), p(k * (a + .45), h, b + .4), p(0, pk + .25, b + .4), p(0, pk + .25, -b - .4), WHITE, [.8, 0]);
        }
        g.pen(K.board); box(edge * .72, h + 1.35, 0, 2.2, 1.65, 2.2, col);
        g.pen(K.pane);
        const dp = (u, t) => p(edge * .72 + side * 1.13, h + 1.35 + t, side * u);
        g.quad(dp(-.65, -.55), dp(.65, -.55), dp(.65, .55), dp(-.65, .55), warmGlass, [.33, 0], null, rectangle(2, 2));
        g.pen(K.snow); box(edge * .72, h + 2.28, 0, 2.5, .24, 2.5, WHITE);
      } else {
        for (const k of [-1, 1]) {
          g.pen(K.board); g.quad(p(k * a, h, -b), p(k * a, h, b), p(k * a, h + 3.7, 0), p(k * a, h + 3.7, 0), col, [.65, 0]);
          g.pen(K.snow); g.quad(p(-a - .48, h, k * (b + .5)), p(a + .48, h, k * (b + .5)), p(a + .48, h + 4, 0), p(-a - .48, h + 4, 0), WHITE, [.8, 0]);
        }
        g.pen(K.frame); for (const k of [-1, 1]) bar([edge, h, b * k], [edge, h + 3.7, 0], .17, WHITE);
      }
      g.pen(K.stone); box(3 * -side, h + 3, 2, 1, 3, .86, [.36, .16, .12]);
      if (wharf) {
        g.pen(K.timber);
        for (const v of [-b + 1, 0, b - 1]) box(edge + side * .55, 3.8, v, 1.2, .32, .34, [.24, .15, .09]);
        box(edge + side * .62, 4.1, 0, 1.3, .28, d, [.28, .17, .10]);
      }
    } else {
      g.pen(K.snow); box(0, h + .3, 0, w + .48, .17, d + .48, WHITE);
      g.pen(K.frame); box(1, h + 1.3, -1, Math.min(6, w * .5), 2, Math.min(4, d * .4), steel);
      if (tokyo && h > 26) {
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
        g.pen(K.stone);
        for (const k of [-1, 1]) box(k * (a + .12), h + .55, 0, .42, .85, d + .5, [.32, .25, .20]);
        if (R() < .42) {
          g.pen(K.frame);
          for (const u of [-2, 2]) for (const v of [-2, 2]) bar([u, h, v], [u * .7, h + 4, v * .7], .15, DARK);
          g.pen(K.batten); g.tube([p(0, h + 3), p(0, h + 8)], 2.45, [.24, .15, .095], [.7, 0], 12);
          g.pen(K.frame); for (const y of [3.2, 5.6, 7.8]) g.tube([p(0, h + y), p(0, h + y + .14)], 2.49, DARK, [.45, .5], 12);
          g.pen(K.snow); g.tube([p(0, h + 8), p(0, h + 9.6)], t => .02 + 2.8 * (1 - t), WHITE, [.8, 0], 12);
        }
      }
    }
    if (row > 1) continue;
    const shopKind = tokyo ? 'tokyo' : brook ? 'brooklyn' : 'bergen';
    const faces = both ? [-a, a] : [edge];
    for (const front of faces) {
      if (!row) frontage(F, front, b, h, bergen, brook, col, { yard, sideGable });
      shops(F, front, d, shopKind, R, row > 0 || yard);
      if (tokyo && R() < .84) {
        blade(F, front, -b + 1.18, 5.75, 3.8 + R() * 2.45, pick(SHOP), pick(neon).map(v => .075 + .49 * v));
      } else if (brook && !yard) {
        fireEscape(F, front, h);
      }
    }
    if (row === 0 && !both) shops(F, -edge, d, shopKind, R, true);
  }
  if (!s.base.urban) furniture(S);
  urbanPlates(S, s.plates);
  urbanFences(S, s.fences);
  parkedCars(S, s.cars);
  workLights(S, s.lights, s.env?.night);
  crewProps(S, s);
  sidewalk(S, s); landmarks(S, s.landmarks);
  const w = s.street;
  if (brook) elevated(S, s.tracks);
  if (tokyo) {
    for (const sw of s.skywalks || []) skywalk(S, sw.z, sw.x, sw.span, sw.yaw || 0);
    for (const ar of s.arches || []) alleyArch(S, ar);
  }
  for (const [x, z, h, r, kind, yaw] of s.posts) {
    if (kind === 'planter') continue;
    if (kind === 'trestle') {
      const F = S.at(x, z), { g, bar, box } = F;
      g.pen(K.frame); bar([0, -.4, 0], [0, h, 0], r, steel);
      box(0, .5, 0, .92, 1.4, .94, DARK);
      for (const y of [.85, 1.45]) box(0, y, 0, .97, .19, .98, [.94, .46, .03]);
      continue;
    }
    if (kind === 'support') {
      const F = S.at(x, z), { g, bar, box } = F;
      g.pen(K.frame); bar([0, -.4, 0], [0, h, 0], r, steel);
      if (brook) {
        box(0, 11, 0, 1.4, 1.1, 6, steel);
        for (const k of [-1, 1]) bar([0, 7.5, 0], [k * 4, 11.75, 0], .32, steel);
      }
      continue;
    }
    streetLamp(S, x, z, h, r, theme, yaw || 0);
  }
  for (const [i, z] of s.crossings.entries()) {
    const F = S.at(0, z), { g, box, bar, p } = F;
    if (brook) {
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
  // Festoon string lights ONLY for Oslo, Old Quebec, and urban.js Bergen!
  if (bergen || theme === 'oslo-nordic' || theme === 'quebec-old') {
    for (const { x, z, w: span, yaw = 0 } of s.garlands || []) {
      const F = S.at(x, z, yaw), { g, p, bar } = F, hw = span / 2;
      const y = u => 7.6 + 2.8 * (u / hw) ** 2;
      g.pen(K.frame); g.tube(Array.from({ length: 21 }, (_, j) => p((j - 10) * hw * .1, y((j - 10) * hw * .1))), .034, DARK, [.6, 0], 5);
      g.pen(K.neon); for (let u = -hw + 1; u <= hw - 1; u += 1.65) bar([u, y(u), 0], [u, y(u) - .26, 0], .105, amber);
    }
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
