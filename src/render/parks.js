import { furniture, shops, sidewalk } from './street.js';
import { K, SHOP, SIGN } from './build.js';
import { DARK, WHITE } from './site.js';
import { rng } from '../util.js';

const steel = [.087, .113, .14], amber = [1, .48, .09], pink = [1, .024, .18], blue = [.015, .62, 1];
const paint = [[.57, .085, .035], [.08, .26, .25], [.83, .42, .08], [.68, .6, .42], [.26, .08, .06]];
const neon = [pink, blue, amber, [.65, .06, 1], [.055, 1, .65], [1, .11, .035]];
const rectangle = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
const warmGlass = [.35, .26, .15];
const copper = [.19, .39, .33], terracotta = [.58, .24, .13], slate = [.16, .18, .21];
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

// Helper: wrap a building's 4 walls with a procedural K.facade (brick/stucco/glass curtain wall).
function facadeShell(F, a, b, h, col, rm, pitch, floorH = 3.4) {
  const { g, p } = F, floors = Math.max(2, Math.round((h + 4) / floorH));
  const corners = [[-a, -b], [a, -b], [a, b], [-a, b]];
  g.pen(K.facade);
  corners.forEach(([u, v], i) => {
    const [l, r] = corners[(i + 1) % 4];
    const span = i % 2 ? 2 * b : 2 * a;
    g.quad(p(u, -4, v), p(l, -4, r), p(l, h, r), p(u, h, v), col, rm, null, rectangle(Math.max(2, Math.round(span / pitch)), floors));
  });
}

// ---- Regional Building Builders (each famous spot gets authentic local architecture!) ----

function buildSoCalSchool(F, a, b, h, edge, row, R) {
  // Lake Forest / El Toro suburban California high school: warm tan-brick & cream-stucco wings,
  // concrete breezeway overhangs, rows of blue/grey exterior lockers, flat roofs with HVAC units.
  const { g, p, box, bar } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const col = R() < .58 ? [.58, .38, .25] : [.74, .69, .60];
  const trim = [.76, .74, .69], lockerCol = R() < .5 ? [.19, .33, .48] : [.36, .42, .48];
  facadeShell(F, a, b, h, col, [.36, 0], 3.1, 3.3);
  // Crisp flat parapet coping + snow + rooftop HVAC
  g.pen(K.frame);
  box(0, h + .18, 0, 2 * a + .45, .42, 2 * b + .45, trim, [.78, 0]);
  g.pen(K.snow);
  box(0, h + .44, 0, 2 * a + .35, .14, 2 * b + .35, WHITE);
  g.pen(K.frame);
  box(0, h + 1.05, -b * .2, Math.min(4.2, a), 1.15, Math.min(3.4, b * .5), [.62, .64, .66], [.5, .2]);
  if (row > 0) return;
  // Covered concrete school breezeway canopy + slender steel columns + exterior locker banks!
  const n = Math.max(2, Math.round(b / 3.2));
  const y0 = F.snow(edge, 0), canH = Math.min(h - 1.2, 3.55);
  g.pen(K.frame);
  box(at(1.05), y0 + canH, 0, 2.25, .24, 2 * b + .2, trim, [.75, 0]);
  g.pen(K.snow);
  box(at(1.05), y0 + canH + .16, 0, 2.28, .10, 2 * b + .22, WHITE);
  g.pen(K.frame);
  for (let i = 0; i <= n; i++) {
    const v = lerp(-b + .5, b - .5, i / n), fy = F.snow(at(1.95), v);
    bar([at(1.95), fy - .3, v], [at(1.95), y0 + canH, v], .075, [.16, .24, .28]);
  }
  // Rows of classic outdoor California school lockers + classroom doorways under the overhang
  for (let i = 0; i < n; i++) {
    const v = lerp(-b + 2.0, b - 2.0, (i + .5) / n), fy = F.snow(edge, v);
    if (i % 2 === 0) {
      g.pen(K.frame);
      box(at(.26), fy + .98, v, .42, 1.92, 3.4, lockerCol, [.45, .25]);
      box(at(.48), fy + 1.98, v, .46, .08, 3.48, DARK);
      // Warm glowing breezeway ceiling strip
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
  // 1930s Los Angeles Art Deco / Streamline Moderne (Hollywood High): cream stucco, tall fluted pilasters,
  // oxidized teal-bronze spandrels, stepped ziggurat center parapet, grand recessed school entry.
  const { g, p, box } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const stucco = R() < .55 ? [.80, .77, .70] : [.73, .70, .63];
  const decoTeal = [.18, .35, .32], stoneBase = [.58, .56, .52];
  facadeShell(F, a, b, h, stucco, [.24, .6], 3.2, 3.6);
  // Stepped Art Deco parapet crown + central ziggurat crest
  g.pen(K.frame);
  box(0, h + .25, 0, 2 * a + .5, .6, 2 * b + .5, stucco, [.72, 0]);
  box(at(-.2), h + 1.15, 0, 2.4, 1.4, b * .72, stucco, [.72, 0]);
  box(at(-.2), h + 2.05, 0, 1.8, .75, b * .42, decoTeal, [.45, .3]);
  g.pen(K.snow);
  box(0, h + .62, 0, 2 * a + .42, .14, 2 * b + .42, WHITE);
  box(at(-.2), h + 2.5, 0, 1.85, .12, b * .44, WHITE);
  if (row > 0) return;
  // Tall fluted vertical Art Deco pilasters & teal-bronze spandrel ribbons
  const bays = Math.max(3, Math.round(b / 2.6));
  g.pen(K.frame);
  for (let i = 0; i <= bays; i++) {
    const v = lerp(-b + .35, b - .35, i / bays);
    box(at(.22), h / 2, v, .56, h + .4, .52, stucco, [.7, 0]);
    box(at(.48), h / 2, v, .18, h - .6, .22, [.86, .84, .78], [.65, 0]);
  }
  for (let y = 4.2; y < h - 1.2; y += 3.6) {
    box(at(.14), y, 0, .34, .68, 2 * b - .4, decoTeal, [.42, .35]);
  }
  // Grand recessed Art Deco ground-floor base & double-height portico entry
  const y0 = F.snow(edge, 0);
  g.pen(K.stone);
  box(at(.16), y0 + .75, 0, .44, 2.6, 2 * b, stoneBase);
  g.pen(K.frame);
  box(at(.55), y0 + 4.1, 0, 1.25, .42, 4.8, stucco);
  box(at(.55), y0 + 3.65, 0, 1.15, .14, 4.6, decoTeal);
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
  const col = R() < .55 ? [.64, .45, .30] : [.76, .69, .58];
  const fascia = [.28, .18, .11];
  facadeShell(F, a, b, h, col, [.32, 0], 3.4, 3.2);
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
  // Shaded walkway colonnade posts & low tan-brick planter knee wall
  const n = Math.max(2, Math.round(b / 3.4));
  g.pen(K.timber);
  for (let i = 0; i <= n; i++) {
    const v = lerp(-b + .6, b - .6, i / n), fy = F.snow(at(ov - .2), v);
    bar([at(ov - .2), fy - .3, v], [at(ov - .2), h - .45, v], .09, fascia);
  }
  // Recessed classroom doors & exterior warm sconce lamps
  const fy = F.snow(edge, 0);
  g.pen(K.pane);
  for (const v of [-b * .45, b * .45]) {
    const Q = (u, t) => p(at(.14), fy + t, v + dir * u);
    g.quad(Q(-1.1, .9), Q(1.1, .9), Q(1.1, 2.5), Q(-1.1, 2.5), warmGlass, [.35, 0], null, rectangle(3, 2));
    g.pen(K.neon); box(at(.22), fy + 2.65, v + 1.35, .14, .28, .18, amber); g.pen(K.pane);
  }
}

function buildPhillyCivic(F, a, b, h, edge, row, R) {
  // Center City Philadelphia around LOVE Park / JFK Plaza: tall mid-century modernist limestone,
  // pink-grey granite & bronze curtain-wall office towers with deep vertical limestone fins & civic colonnades.
  const { g, p, box } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const col = R() < .45 ? [.60, .58, .55] : R() < .75 ? [.46, .48, .51] : [.38, .36, .35];
  const finCol = col.map(c => Math.min(.86, c * 1.18)), gran = [.56, .52, .50];
  facadeShell(F, a, b, h, col, [.42, 1], 2.6, 3.6);
  // Clean modernist mechanical penthouse & limestone crown cornice
  g.pen(K.frame);
  box(0, h + .25, 0, 2 * a + .45, .65, 2 * b + .45, finCol, [.65, .1]);
  g.pen(K.snow); box(0, h + .64, 0, 2 * a + .35, .16, 2 * b + .35, WHITE);
  if (h > 22) {
    const pw = a * 1.32, pd = b * 1.32, ph = 3.8 + R() * 3.5;
    g.pen(K.frame); box(0, h + ph / 2, 0, pw, ph, pd, col, [.55, .15]);
    g.pen(K.snow); box(0, h + ph + .12, 0, pw + .1, .16, pd + .1, WHITE);
  }
  if (row > 0) return;
  // Strong vertical limestone fins & horizontal floor spandrels
  const bays = Math.max(4, Math.round(b / 2.2));
  g.pen(K.frame);
  for (let i = 0; i <= bays; i++) {
    const v = lerp(-b + .25, b - .25, i / bays);
    box(at(.26), (h + 4.4) / 2, v, .56, h - 4.2, .34, finCol, [.65, .05]);
  }
  for (let y = 4.6; y < h - 1; y += 3.6) box(at(.14), y, 0, .32, .26, 2 * b, col);
  // Ground-floor Philadelphia pink-grey granite civic colonnade & tall bronze-framed glass lobby
  const y0 = F.snow(edge, 0);
  g.pen(K.stone);
  box(at(.48), y0 + 4.5, 0, 1.15, .52, 2 * b + .2, gran);
  for (let i = 0; i <= 4; i++) {
    const v = lerp(-b + .4, b - .4, i / 4), fy = F.snow(at(.72), v);
    box(at(.72), (fy + y0 + 4.5) / 2, v, .66, y0 + 4.6 - fy + .6, .66, gran);
  }
  g.pen(K.pane);
  const Q = (u, t) => p(at(.18), y0 + t, dir * u);
  g.quad(Q(-b + .5, -.4), Q(b - .5, -.4), Q(b - .5, 4.15), Q(-b + .5, 4.15), [.52, .42, .26], [.28, 0], null, rectangle(Math.max(4, Math.round(b / 1.5)), 2));
  g.pen(K.neon);
  for (let i = 0; i < 4; i++) box(at(.62), y0 + 4.2, lerp(-b + 2, b - 2, (i + .5) / 4), .24, .08, .55, [1, .90, .70]);
}

function buildBarcelonaRaval(F, a, b, h, edge, row, R) {
  // Historic El Raval Mediterranean stucco apartments framing Plaça dels Àngels (MACBA):
  // warm ochre/terracotta/sandstone plaster, tall French doors with dark-green wooden shutters,
  // slender black wrought-iron Juliette balconies, stone ground-floor archways.
  const { g, p, box, bar } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const col = [[.78, .60, .38], [.70, .40, .26], [.76, .70, .60], [.80, .58, .44]][Math.floor(R() * 4)];
  const shutterCol = [.12, .24, .16], stoneCol = [.72, .68, .62];
  facadeShell(F, a, b, h, col, [.22, 0], 2.9, 3.3);
  // Catalan terracotta tile eaves cornice + flat parapet
  g.pen(K.frame);
  box(0, h + .22, 0, 2 * a + .7, .42, 2 * b + .7, terracotta, [.78, 0]);
  g.pen(K.snow);
  box(0, h + .48, 0, 2 * a + .6, .14, 2 * b + .6, WHITE);
  if (row > 0) return;
  // Ground-floor stone Raval shopfront plinth & recessed arched doors
  const y0 = F.snow(edge, 0);
  g.pen(K.stone);
  box(at(.14), y0 + 1.85, 0, .38, 4.5, 2 * b, stoneCol);
  g.pen(K.frame);
  box(at(.26), y0 + 4.15, 0, .52, .26, 2 * b + .1, stoneCol);
  const bays = Math.max(3, Math.round(b / 1.9));
  for (let i = 0; i < bays; i++) {
    const v = lerp(-b + 1.4, b - 1.4, (i + .5) / bays), fy = F.snow(edge, v);
    g.pen(K.pane);
    const Q = (u, t) => p(at(.36), fy + t, v + dir * u);
    g.quad(Q(-.95, -.2), Q(.95, -.2), Q(.95, 3.3), Q(-.95, 3.3), warmGlass, [.32, 0], null, rectangle(2, 3));
    g.pen(K.frame);
    box(at(.40), fy + 3.42, v, .24, .22, 2.2, stoneCol);
  }
  // Upper-floor Juliette balconies & dark-green Catalan wooden louvered shutters!
  for (let y = 5.4; y < h - 1.4; y += 3.3) {
    for (let i = 0; i < bays; i++) {
      const v = lerp(-b + 1.4, b - 1.4, (i + .5) / bays);
      // Dark green wooden shutters flanking each tall French door
      g.pen(K.board);
      for (const k of [-1, 1]) box(at(.16), y + .95, v + k * .82, .12, 2.1, .42, shutterCol);
      // Stone balcony slab + slender black wrought-iron railing
      g.pen(K.stone); box(at(.42), y - .12, v, .86, .16, 1.95, stoneCol);
      g.pen(K.frame);
      bar([at(.82), y + .78, v - .94], [at(.82), y + .78, v + .94], .032, DARK);
      for (const k of [-1, 1]) {
        bar([at(.1), y + .78, v + k * .94], [at(.82), y + .78, v + k * .94], .032, DARK);
        bar([at(.82), y - .06, v + k * .94], [at(.82), y + .78, v + k * .94], .028, DARK);
      }
      for (let m = -.6; m <= .61; m += .4) bar([at(.82), y - .06, v + m], [at(.82), y + .78, v + m], .018, DARK);
    }
  }
}

function buildSfEmb(F, a, b, h, edge, row, R) {
  // San Francisco Financial District / Embarcadero Center high-rises: tall travertine & precast concrete
  // ribbed towers with bold horizontal spandrel bands & red-brick/concrete waterfront plaza arcades!
  const { g, p, box } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const col = R() < .5 ? [.68, .64, .58] : R() < .8 ? [.52, .51, .49] : [.32, .37, .43];
  const spandrel = col.map(c => Math.min(.88, c * 1.14)), brick = [.42, .18, .12];
  facadeShell(F, a, b, h, col, [.38, 1], 2.8, 3.6);
  // Stepped SF high-rise crown & mechanical penthouse
  g.pen(K.frame);
  box(0, h + .3, 0, 2 * a + .4, .7, 2 * b + .4, spandrel, [.6, .1]);
  g.pen(K.snow); box(0, h + .72, 0, 2 * a + .32, .16, 2 * b + .32, WHITE);
  if (h > 26) {
    const pw = a * 1.4, pd = b * 1.4, ph = 4.5 + R() * 5;
    g.pen(K.frame); box(0, h + ph / 2, 0, pw, ph, pd, col, [.55, .15]);
    g.pen(K.snow); box(0, h + ph + .12, 0, pw + .1, .16, pd + .1, WHITE);
  }
  if (row > 0) return;
  // Embarcadero Center signature strong horizontal precast ledges & vertical concrete ribs!
  g.pen(K.frame);
  for (let y = 5.2; y < h - 1; y += 3.6) box(at(.30), y, 0, .64, .44, 2 * b + .2, spandrel, [.68, 0]);
  const bays = Math.max(3, Math.round(b / 3.0));
  for (let i = 0; i <= bays; i++) {
    const v = lerp(-b + .3, b - .3, i / bays);
    box(at(.22), (h + 4.4) / 2, v, .44, h - 4.4, .38, spandrel, [.68, 0]);
  }
  // Red-brick & concrete ground-floor Embarcadero waterfront arcade
  const y0 = F.snow(edge, 0);
  g.pen(K.stone);
  box(at(.48), y0 + 4.4, 0, 1.1, .52, 2 * b + .2, brick);
  for (let i = 0; i <= 4; i++) {
    const v = lerp(-b + .4, b - .4, i / 4), fy = F.snow(at(.72), v);
    box(at(.72), (fy + y0 + 4.4) / 2, v, .68, y0 + 4.5 - fy + .6, .68, brick);
  }
  g.pen(K.pane);
  const Q = (u, t) => p(at(.18), y0 + t, dir * u);
  g.quad(Q(-b + .5, -.4), Q(b - .5, -.4), Q(b - .5, 4.05), Q(-b + .5, 4.05), [.48, .40, .28], [.28, 0], null, rectangle(Math.max(4, Math.round(b / 1.6)), 2));
}

function buildOsloNordic(F, a, b, h, edge, row, R) {
  // Scandinavian neoclassical 4–5 story stone-and-plaster apartment blocks (Oslo / Helsinki):
  // muted ochre, terracotta, sage & slate-blue stucco, pale stone window trim, steep dark-slate
  // mansard roofs with projecting dormers, Scandinavian shops on the street level.
  const { g, p, box } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const col = [[.70, .54, .32], [.58, .28, .22], [.46, .52, .46], [.40, .46, .52], [.74, .69, .60]][Math.floor(R() * 5)];
  const trim = [.82, .80, .75], roofCol = R() < .65 ? slate : copper;
  facadeShell(F, a, b, h, col, [.23, 0], 2.7, 3.2);
  // Steep dark-slate/copper Nordic mansard roof + snow crest + projecting dormer!
  const pk = h + 3.2;
  for (const k of [-1, 1]) {
    g.pen(K.shake);
    g.quad(p(k * (a + .35), h, -b - .2), p(k * (a + .35), h, b + .2), p(k * a * .55, pk, b * .78), p(k * a * .55, pk, -b * .78), roofCol, [.72, .15]);
    g.quad(p(-a - .35, h, k * (b + .2)), p(a + .35, h, k * (b + .2)), p(a * .55, pk, k * b * .78), p(-a * .55, pk, k * b * .78), roofCol, [.72, .15]);
  }
  g.pen(K.snow); box(0, pk + .1, 0, a * 1.14, .22, b * 1.6, WHITE);
  g.pen(K.stone); box(-dir * a * .4, pk + 1.4, b * .3, 1.0, 2.8, .9, [.38, .18, .14]);
  if (row > 0) return;
  // Neoclassical pilasters, string courses & projecting mansard dormer facing the lane
  g.pen(K.frame);
  box(at(.22), h, 0, .55, .36, 2 * b + .4, trim);
  box(at(.18), 4.2, 0, .44, .28, 2 * b + .2, trim);
  for (const k of [-1, 1]) box(at(.18), (h + 4.2) / 2, k * (b - .25), .38, h - 4.2, .46, trim);
  // Projecting roof dormer
  g.pen(K.frame); box(at(-.55), h + 1.35, 0, 1.9, 1.7, 2.1, roofCol);
  g.pen(K.pane);
  const dp = (u, t) => p(at(.42), h + 1.35 + t, dir * u);
  g.quad(dp(-.65, -.55), dp(.65, -.55), dp(.65, .55), dp(-.65, .55), warmGlass, [.33, 0], null, rectangle(2, 2));
  g.pen(K.snow); box(at(-.55), h + 2.3, 0, 2.1, .22, 2.3, WHITE);
  shops(F, edge, 2 * b, 'bergen', R, false);
}

function buildQuebecOld(F, a, b, h, edge, row, R) {
  // Vieux-Québec 17th/18th-century French-colonial cut-stone & cream-stucco townhouses:
  // rough grey masonry walls (K.stone), steep oxidized green-copper & slate pitched roofs,
  // stone gabled dormers, warm mullioned sash windows with dark shutters & arched stone shopfronts!
  const { g, p, box } = F, dir = Math.sign(edge) || 1, at = x => edge + dir * x;
  const col = [[.42, .42, .41], [.50, .48, .45], [.62, .59, .53], [.46, .45, .44]][Math.floor(R() * 4)];
  const roofCol = R() < .55 ? copper : slate, shutter = R() < .5 ? [.38, .09, .07] : [.12, .22, .18];
  // Cut-stone walls (K.stone) — authentic Old Quebec fieldstone/limestone!
  const corners = [[-a, -b], [a, -b], [a, b], [-a, b]];
  g.pen(K.stone);
  corners.forEach(([u, v], i) => {
    const [l, r] = corners[(i + 1) % 4];
    g.quad(p(u, -4, v), p(l, -4, r), p(l, h, r), p(u, h, v), col, [.88, 0]);
  });
  // Steep Quebec pitched mansard/gable roof in oxidized verdigris copper or dark slate + snow
  const pk = h + 3.8;
  for (const k of [-1, 1]) {
    g.pen(K.stone);
    g.quad(p(-a, h, k * b), p(a, h, k * b), p(0, pk, k * b), p(0, pk, k * b), col, [.86, 0]);
    g.pen(K.shake);
    g.quad(p(k * (a + .4), h - .2, -b - .3), p(k * (a + .4), h - .2, b + .3), p(0, pk + .1, b + .3), p(0, pk + .1, -b - .3), roofCol, [.68, .18]);
    g.pen(K.snow);
    g.quad(p(k * (a * .75), h + 1.0, -b - .25), p(k * (a * .75), h + 1.0, b + .25), p(0, pk + .24, b + .25), p(0, pk + .24, -b - .25), WHITE, [.82, 0]);
  }
  g.pen(K.stone); box(-dir * a * .35, pk + 1.2, b * .35, 1.15, 3.0, 1.0, [.36, .35, .34]);
  if (row > 0) return;
  // Upper-story mullioned French-Canadian sash windows with painted shutters & warm glow
  const bays = Math.max(2, Math.round(b / 2.2));
  for (let y = 5.6; y < h - 1.1; y += 3.0) {
    for (let i = 0; i < bays; i++) {
      const v = lerp(-b + 1.6, b - 1.6, (i + .5) / bays);
      g.pen(K.frame); box(at(.14), y, v, .24, 1.9, 1.48, [.76, .74, .70]);
      g.pen(K.pane);
      const Q = (u, t) => p(at(.28), y + t, v + dir * u);
      g.quad(Q(-.62, -.82), Q(.62, -.82), Q(.62, .82), Q(-.62, .82), [.68, .48, .22], [.30, 0], null, rectangle(2, 3));
      g.pen(K.board);
      for (const k of [-1, 1]) box(at(.20), y, v + k * .88, .10, 1.85, .38, shutter);
    }
  }
  // Steep copper-capped gabled dormer window facing the street
  g.pen(K.stone); box(at(-.3), h + 1.45, 0, 2.2, 1.75, 2.1, col);
  g.pen(K.pane);
  const dp = (u, t) => p(at(.82), h + 1.45 + t, dir * u);
  g.quad(dp(-.65, -.6), dp(.65, -.6), dp(.65, .6), dp(-.65, .6), [.72, .52, .24], [.30, 0], null, rectangle(2, 2));
  g.pen(K.shake); box(at(-.3), h + 2.52, 0, 2.5, .42, 2.4, roofCol);
  g.pen(K.snow); box(at(-.3), h + 2.82, 0, 2.4, .18, 2.3, WHITE);
  // Historic Old Quebec stone ground-floor bistros/boutiques (NO Norwegian Bakeri signs!)
  const y0 = F.snow(edge, 0);
  g.pen(K.frame); box(at(.24), y0 + 3.9, 0, .52, .26, 2 * b + .1, [.30, .30, .30]);
  g.pen(K.snow); box(at(.24), y0 + 4.08, 0, .54, .10, 2 * b + .12, WHITE);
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
  for (const k of [-1, 1]) bar([k * hw, -.3, 0], [k * hw, 8.6, 0], .18, DARK);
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

function landmarks(S, list) {
  for (const L of list || []) {
    const yaw = L.kind === 'loveStatue' ? (L.x < 0 ? -.42 : .42) : 0;
    const F = S.at(L.x, L.z, yaw, S.T.ground(L.x, L.z)), { g, p, box, bar } = F;

    if (L.kind === 'bridgeArches') {
      // Monumental Brooklyn Bridge vaulted brick & granite arches spanning over the Brooklyn Banks plaza!
      const hw = (L.w || 22) / 2, brick = [.42, .15, .085], granite = [.54, .53, .50], lightGran = [.62, .61, .58];
      g.pen(K.frame);
      for (const k of [-1, 1]) {
        box(k * (hw + 1.4), 6.2, 0, 3.0, 14.0, 4.6, granite, [.82, 0]);
        box(k * (hw + 1.4), 12.6, 0, 3.4, .8, 5.0, lightGran, [.78, 0]);
        box(k * (hw + 1.4), 6.2, 0, 3.25, .45, 4.85, lightGran, [.78, 0]);
      }
      // Smooth vaulted brick arch curve with continuous front/back spandrel faces & soffit!
      const segs = 16;
      for (let i = 0; i < segs; i++) {
        const a0 = Math.PI * (1 - i / segs), a1 = Math.PI * (1 - (i + 1) / segs);
        const x0 = Math.cos(a0) * hw, x1 = Math.cos(a1) * hw;
        const y0 = 6.2 + Math.sin(a0) * 5.4, y1 = 6.2 + Math.sin(a1) * 5.4;
        g.quad(p(x0, y0, -1.9), p(x1, y1, -1.9), p(x1, 12.6, -1.9), p(x0, 12.6, -1.9), brick, [.84, 0]);
        g.quad(p(x1, y1, 1.9), p(x0, y0, 1.9), p(x0, 12.6, 1.9), p(x1, 12.6, 1.9), brick, [.84, 0]);
        g.quad(p(x0, y0, -1.9), p(x0, y0, 1.9), p(x1, y1, 1.9), p(x1, y1, -1.9), [.30, .11, .065], [.88, 0]);
        for (const zf of [-1.96, 1.96]) {
          bar([x0, y0 + .12, zf], [x1, y1 + .12, zf], .22, lightGran, [.78, 0], 6);
        }
      }
      box(0, 13.0, 0, L.w + 6.2, .92, 5.2, granite, [.8, 0]);
      g.pen(K.snow); box(0, 13.56, 0, L.w + 6.0, .24, 5.0, WHITE);
      g.pen(K.neon); for (const k of [-1, 1]) box(k * 5.5, 11.4, 0, 1.8, .16, .22, amber);

    } else if (L.kind === 'bridgeTower') {
      // Towering twin-pointed-arch dressed-granite Brooklyn Bridge suspension tower + sweeping steel cables!
      const gran = [.56, .54, .51], lightGran = [.66, .64, .61], recess = [.44, .42, .40];
      g.pen(K.frame);
      for (const u of [-5.8, 0, 5.8]) box(u, 18, 0, 3.1, 48, 6.2, gran, [.82, 0]);
      box(0, 4.0, 0, 15.2, 16, 6.6, gran, [.82, 0]);
      box(0, 37.5, 0, 15.0, 9.2, 6.2, gran, [.82, 0]);
      box(0, 42.6, 0, 16.2, 1.6, 7.2, lightGran, [.78, 0]);
      box(0, 33.4, 0, 15.6, .9, 6.8, lightGran, [.78, 0]);
      for (const cx of [-2.9, 2.9]) {
        for (const k of [-1, 1]) box(cx + k * .95, 31.2, 0, 1.35, 3.4, 5.6, recess, [.84, 0]);
        box(cx, 32.8, 0, 3.2, 1.4, 5.6, lightGran, [.8, 0]);
      }
      g.pen(K.snow); box(0, 43.65, 0, 15.8, .35, 6.8, WHITE);
      g.pen(K.frame);
      for (const u of [-5.2, 5.2]) {
        for (const dir of [-1, 1]) {
          bar([u, 42.2, 0], [u, 15.5, dir * 38], .18, steel);
          bar([u, 42.2, 0], [u, 22.0, dir * 24], .11, steel);
          for (let d = 6; d <= 32; d += 6.5) {
            const cy = lerp(42.2, 15.5, d / 38);
            bar([u, cy, dir * d], [u, 13.5, dir * d], .05, steel);
          }
        }
      }
      g.pen(K.neon);
      for (const u of [-6.8, 0, 6.8]) box(u, 44.1, 0, .38, .42, .38, amber);

    } else if (L.kind === 'loveFountain') {
      // Classic LOVE Park tiered dressed pink-grey granite fountain with a frozen cyan-blue ice pool beneath the gap!
      const gran = [.62, .58, .56], cap = [.70, .66, .64];
      g.pen(K.frame);
      box(0, .25, 0, 10.4, 1.35, 8.6, gran, [.68, 0]);
      box(0, .82, 0, 9.2, .75, 7.4, cap, [.64, 0]);
      for (const k of [-1, 1]) {
        box(k * 4.2, 1.24, 0, .75, .32, 7.4, cap, [.62, 0]);
        box(0, 1.24, k * 3.35, 9.1, .32, .75, cap, [.62, 0]);
      }
      g.pen(K.crystal);
      g.quad(p(-3.85, 1.22, -3.0), p(3.85, 1.22, -3.0), p(3.85, 1.22, 3.0), p(-3.85, 1.22, 3.0), [.18, .62, .92], [.12, .25]);
      g.pen(K.frame);
      box(0, 1.55, 0, 2.5, .75, 2.5, gran, [.66, 0]);
      box(0, 2.02, 0, 1.35, .45, 1.35, cap, [.62, 0]);
      g.pen(K.snow); box(0, 2.30, 0, 1.25, .12, 1.25, WHITE);

    } else if (L.kind === 'loveStatue') {
      // Iconic Philadelphia red 3D stacked LOVE sculpture (L + tilted O over V + E) on a dressed granite plinth!
      const gran = [.62, .58, .56], red = [.86, .065, .04], d = .78;
      g.pen(K.frame);
      box(0, -.3, 0, 4.8, 3.0, 3.0, gran, [.68, 0]);
      box(0, 1.32, 0, 5.1, .28, 3.25, [.70, .66, .64], [.62, 0]);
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
      const lime = [.74, .72, .67], darkLime = [.60, .58, .54];
      g.pen(K.frame);
      box(0, 12, 0, 18, 34, 18, lime, [.72, 0]);
      box(0, 29.4, 0, 19.2, 1.4, 19.2, darkLime, [.7, 0]);
      box(0, 38, 0, 12.6, 17, 12.6, lime, [.72, 0]);
      box(0, 46.8, 0, 13.6, 1.2, 13.6, darkLime, [.7, 0]);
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
      // Classic Southern California warm brick campus portal piers flanking the top of El Toro 20-Stair!
      const brick = [.50, .24, .15], trim = [.74, .70, .64];
      g.pen(K.frame);
      for (const k of [-1, 1]) {
        box(k * 5.8, 2.6, 0, 1.3, 5.6, 1.3, brick, [.82, 0]);
        box(k * 5.8, 5.45, 0, 1.52, .32, 1.52, trim, [.72, 0]);
        g.pen(K.snow); box(k * 5.8, 5.68, 0, 1.48, .16, 1.48, WHITE); g.pen(K.frame);
        g.pen(K.neon); box(k * 5.12, 4.4, 0, .14, .42, .42, amber); g.pen(K.frame);
      }

    } else if (L.kind === 'hollywoodWall') {
      // Iconic LA Art-Deco cream-stucco & teal-bronze campus portal piers flanking Hollywood High 16!
      const stucco = [.80, .77, .70], decoTeal = [.18, .35, .32];
      g.pen(K.frame);
      for (const k of [-1, 1]) {
        box(k * 5.8, 2.5, 0, 1.4, 5.4, 1.4, stucco, [.7, 0]);
        box(k * 5.8, 5.3, 0, 1.65, .36, 1.65, decoTeal, [.45, .3]);
        g.pen(K.snow); box(k * 5.8, 5.56, 0, 1.6, .16, 1.6, WHITE); g.pen(K.frame);
      }

    } else if (L.kind === 'carlsbadWalls') {
      // Classic Carlsbad Gap: 11 wide concrete steps & sidewalk beneath the open gap framed by tan-brick walls!
      const brick = [.54, .32, .20], slab = [.66, .65, .62];
      g.pen(K.frame);
      for (let i = 0; i < 11; i++) {
        const v = -2 + i * .72, sy = F.snow(0, v) + 1.05 * (1 - i / 11);
        box(0, sy - .48, v, 6.4, .92, .72, slab, [.75, 0]);
        g.pen(K.snow); box(0, sy - .01, v, 6.34, .05, .7, WHITE); g.pen(K.frame);
      }
      for (const k of [-1, 1]) {
        box(k * 3.55, .65, 2.2, .56, 1.9, 9.6, brick, [.82, 0]);
        box(k * 3.55, 1.64, 2.2, .68, .18, 9.7, slab, [.7, 0]);
      }

    } else if (L.kind === 'macbaMuseum') {
      // Crisp bright-white modernist Richard Meier MACBA museum wing with glazed ramp facade & white louvers!
      const whiteWall = [.86, .87, .89];
      g.pen(K.frame);
      box(5.0, 8.5, 0, 10, 21, 44, whiteWall, [.62, 0]);
      g.pen(K.facade);
      g.quad(p(-.05, 1.0, -19), p(-.05, 1.0, 19), p(-.05, 14.5, 19), p(-.05, 14.5, -19), [.72, .78, .85], [.32, .8], null, rectangle(14, 3));
      g.pen(K.frame);
      for (let v = -18; v <= 18; v += 4.5) box(-.24, 7.8, v, .58, 14.0, .22, whiteWall);
      for (const y of [4.8, 9.4, 14.2]) box(-.28, y, 0, .66, .28, 40, whiteWall);
      g.pen(K.snow); box(5.0, 19.15, 0, 10.2, .3, 44.2, WHITE);

    } else if (L.kind === 'conventArch') {
      // Historic Catalan Gothic honey-sandstone Convent dels Àngels wall & buttressed blind arches opposite MACBA!
      const sand = [.64, .56, .44], darkSand = [.50, .43, .34];
      g.pen(K.stone);
      box(-3.6, 6.4, 0, 7.2, 16.5, 36, sand);
      // Heavy stepped stone Gothic buttresses framing 5 arched cloister bays
      for (let i = 0; i <= 5; i++) {
        const v = lerp(-16.5, 16.5, i / 5);
        box(.35, 5.2, v, .95, 14.2, 1.15, darkSand);
        box(.52, 1.8, v, 1.28, 7.0, 1.35, darkSand);
      }
      // Tall recessed Gothic lancet windows & dark arched portals
      for (let i = 0; i < 5; i++) {
        const v = lerp(-13.2, 13.2, i / 4);
        g.pen(K.pane);
        const Q = (u, t) => p(.06, t, v + u);
        g.quad(Q(-1.1, 6.6), Q(1.1, 6.6), Q(1.1, 11.4), Q(-1.1, 11.4), [.55, .42, .25], [.32, 0], null, rectangle(2, 4));
        g.pen(K.frame);
        box(.08, 11.65, v, .35, .36, 2.5, darkSand);
      }
      g.pen(K.shake); box(-3.6, 14.85, 0, 7.8, .55, 36.6, terracotta);
      g.pen(K.snow); box(-3.6, 15.25, 0, 7.6, .22, 36.4, WHITE);

    } else if (L.kind === 'vaillancourt') {
      // Iconic San Francisco Embarcadero brutalist Vaillancourt Fountain: interlocking board-formed concrete box beams + frozen blue ice!
      const conc = [.58, .57, .54];
      g.pen(K.frame);
      box(0, -.2, 0, 11.4, 2.0, 9.6, [.52, .51, .49], [.78, 0]);
      g.pen(K.crystal);
      g.quad(p(-5.1, .84, -4.2), p(5.1, .84, -4.2), p(5.1, .84, 4.2), p(-5.1, .84, 4.2), [.16, .58, .88], [.14, .22]);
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
        g.pen(K.frame); box(u, y, v, sx, sy, sz, conc, [.76, 0], ry, rx);
        g.pen(K.snow); box(u, y + sy / 2 + .08, v, sx * .92, .12, sz * .92, WHITE, [.85, 0], ry, rx);
      }
      g.pen(K.crystal);
      for (const [u, y, v] of [[-2.6, 5.4, -1.6], [2.4, 7.0, .4], [-.8, 8.0, 2.2]]) {
        box(u, y / 2 + .4, v, .55, y - .8, .28, [.24, .68, .94], [.14, .22]);
      }

    } else if (L.kind === 'ferryTower') {
      // San Francisco Ferry Building pale-sandstone waterfront arcade + tall clocktower with 4 glowing clocks!
      const buff = [.78, .74, .66], trim = [.64, .61, .55];
      g.pen(K.frame);
      box(4.5, 5.5, 0, 12, 16, 40, buff, [.74, 0]);
      box(4.5, 13.8, 0, 12.6, .9, 40.6, trim, [.7, 0]);
      for (let v = -16; v <= 16; v += 4.0) {
        g.pen(K.pane);
        const Q = (u, t) => p(-1.55, t, v + u);
        g.quad(Q(-1.25, .6), Q(1.25, .6), Q(1.25, 5.2), Q(-1.25, 5.2), [.62, .48, .26], [.30, 0], null, rectangle(2, 3));
        g.quad(Q(-1.1, 7.2), Q(1.1, 7.2), Q(1.1, 11.4), Q(-1.1, 11.4), [.52, .42, .26], [.30, 0], null, rectangle(2, 3));
      }
      g.pen(K.frame);
      box(4.5, 30, 0, 7.4, 34, 7.4, buff, [.72, 0]);
      box(4.5, 47.4, 0, 8.4, 1.1, 8.4, trim, [.68, 0]);
      g.pen(K.neon);
      for (const k of [-1, 1]) {
        box(4.5 + k * 3.76, 39.2, 0, .14, 4.4, 4.4, [1, .95, .82]);
        box(4.5, 39.2, k * 3.76, 4.4, 4.4, .14, [1, .95, .82]);
      }
      g.pen(K.frame); box(4.5, 49.8, 0, 5.2, 4.2, 5.2, buff, [.72, 0]);
      g.pen(K.shake); g.tube([p(4.5, 51.8, 0), p(4.5, 57.5, 0)], t => 2.8 * (1 - t) + .1, copper, [.5, .25], 8);
      g.pen(K.snow); box(4.5, 14.4, 0, 12.4, .25, 40.4, WHITE);

    } else if (L.kind === 'sfPyramid') {
      // Unmistakable San Francisco Transamerica Pyramid skyscraper rising in the Financial District skyline!
      const quartz = [.80, .81, .82];
      // Tapered 4-sided pyramid built in crisp stepped glass-and-quartz tiers from y = -6 to 76 m
      const tiers = 11;
      for (let i = 0; i < tiers; i++) {
        const y0 = -6 + i * 7.4, y1 = y0 + 7.4, t0 = i / tiers, t1 = (i + 1) / tiers;
        const r0 = lerp(12.0, 1.6, t0), r1 = lerp(12.0, 1.6, t1);
        g.pen(K.facade);
        const C0 = [[-r0, -r0], [r0, -r0], [r0, r0], [-r0, r0]];
        const C1 = [[-r1, -r1], [r1, -r1], [r1, r1], [-r1, r1]];
        for (let k = 0; k < 4; k++) {
          const n = (k + 1) % 4;
          g.quad(p(C0[k][0], y0, C0[k][1]), p(C0[n][0], y0, C0[n][1]), p(C1[n][0], y1, C1[n][1]), p(C1[k][0], y1, C1[k][1]),
            quartz, [.34, 1], null, rectangle(Math.max(2, Math.round(r0 * .8)), 2));
        }
        g.pen(K.frame); box(0, y1, 0, r1 * 2.04, .28, r1 * 2.04, quartz, [.55, .1]);
      }
      // Signature twin rectangular elevator wing fins flanking the mid-shaft!
      g.pen(K.frame);
      for (const k of [-1, 1]) box(0, 38, k * 6.8, 3.8, 36, 4.4, quartz, [.58, .1]);
      // Gleaming luminous crown spire (y = 75..88 m)
      g.pen(K.neon);
      g.tube([p(0, 75.4, 0), p(0, 87.5, 0)], t => 1.65 * (1 - t) + .08, [.92, .95, 1], [.3, .4], 4);

    } else if (L.kind === 'shibuya109') {
      // Iconic curved cylindrical Shibuya-109-style Tokyo neon corner tower!
      const silver = [.58, .61, .66], rad = 7.6, H = 34;
      const segs = 16;
      for (let i = 0; i < segs; i++) {
        const a0 = i / segs * Math.PI * 2, a1 = (i + 1) / segs * Math.PI * 2;
        const x0 = Math.cos(a0) * rad, z0 = Math.sin(a0) * rad;
        const x1 = Math.cos(a1) * rad, z1 = Math.sin(a1) * rad;
        g.pen(K.facade);
        g.quad(p(x0, -5, z0), p(x1, -5, z1), p(x1, H, z1), p(x0, H, z0), silver, [.44, 1], null, rectangle(1, 10));
      }
      // Curved glowing neon rings wrapping the cylindrical tower!
      const rings = [[5.5, pink], [12.0, blue], [18.5, amber], [25.0, pink], [31.5, blue]];
      for (const [ry, col] of rings) {
        const pts = Array.from({ length: 21 }, (_, j) => {
          const a = j / 20 * Math.PI * 2;
          return p(Math.cos(a) * (rad + .24), ry, Math.sin(a) * (rad + .24));
        });
        g.pen(K.neon); g.tube(pts, .28, col, [.35, 0], 6);
      }
      // Dramatic rooftop illuminated cylinder crown & snow cap
      g.pen(K.frame); g.tube([p(0, H, 0), p(0, H + 5.2, 0)], 5.6, DARK, [.4, .5], 16);
      g.pen(K.neon); g.tube([p(0, H + 1.2, 0), p(0, H + 4.4, 0)], 5.75, pink, [.4, 0], 16);
      g.pen(K.snow); g.tube([p(0, H + 5.2, 0), p(0, H + 5.6, 0)], 5.7, WHITE, [.82, 0], 16);

    } else if (L.kind === 'chateauTurret') {
      // Château Frontenac-inspired Old Quebec brick-and-stone keep crowned with oxidized green-copper conical turrets!
      const brick = [.56, .34, .22], stoneBase = [.44, .44, .43];
      g.pen(K.stone);
      box(0, 3, 0, 15.5, 18, 15.5, stoneBase);
      facadeShell(F, 7.2, 7.2, 24, brick, [.24, 0], 2.8, 3.2);
      // Steep oxidized verdigris-green copper hipped château roof
      g.pen(K.shake);
      g.tube([p(0, 24, 0), p(0, 33, 0)], t => lerp(8.4, 1.4, t), copper, [.58, .22], 4);
      // Twin cylindrical Château corner turrets with steep needle-pointed copper cones!
      const side = -Math.sign(L.x) || 1;
      for (const v of [-5.8, 5.8]) {
        const tx = side * 6.4;
        g.pen(K.stone); g.tube([p(tx, -4, v), p(tx, 25.5, v)], 2.35, brick, [.78, 0], 12);
        g.pen(K.frame); g.tube([p(tx, 24.8, v), p(tx, 25.8, v)], 2.65, stoneBase, [.7, 0], 12);
        g.pen(K.shake); g.tube([p(tx, 25.8, v), p(tx, 37.5, v)], t => 2.7 * (1 - t) + .08, copper, [.52, .25], 12);
        g.pen(K.neon); box(tx + side * 2.3, 21.5, v, .22, 1.8, .9, [1, .84, .48]);
      }
      // Gilded rooftop crest finial + warm turret glow
      g.pen(K.neon); bar([0, 32.8, 0], [0, 36.2, 0], .14, amber);
      g.pen(K.snow); box(0, 24.3, 0, 14.8, .25, 14.8, WHITE);
    }
  }
}

function streetLamp(S, x, z, h, r, theme) {
  const side = Math.sign(x) || 1, F = S.at(x, z), { g, bar, box } = F;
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

function city(S, s) {
  const raw = s.theme || s.park;
  const theme = raw === 'tokyo' ? 'tokyo-shibuya' : raw === 'brooklyn' ? 'manhattan-bridge' : raw;
  const tokyo = theme === 'tokyo-shibuya', brook = theme === 'manhattan-bridge', bergen = theme === 'bergen';
  const R = rng(s.base.seed * 37), pick = a => a[Math.floor(R() * a.length)];

  for (const bObj of s.blocks) {
    const { x, z, w, d, h, row, both, yard, sideGable, wharf } = bObj;
    // Skip building blocks where a bespoke regional landmark occupies the lot (prevents Z-fighting/clipping!)
    if ((s.landmarks || []).some(L => BIG_LANDMARKS.has(L.kind) &&
      Math.abs(x - L.x) < w / 2 + 9 &&
      Math.abs(z - L.z) < d / 2 + (L.kind === 'macbaMuseum' || L.kind === 'conventArch' || L.kind === 'ferryTower' ? 20 : 8))) {
      continue;
    }
    const F = S.at(x, z, 0, S.T.ground(x, z)), { g, p, box, bar } = F;
    const a = w / 2, b = d / 2, side = -Math.sign(x) || 1, edge = a * side;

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
  sidewalk(S, s); landmarks(S, s.landmarks);
  const w = s.street;
  if (brook) elevated(S, s.tracks);
  if (tokyo) {
    for (const sw of s.skywalks || []) skywalk(S, sw.z, sw.x, sw.span);
    for (const ar of s.arches || []) alleyArch(S, ar);
  }
  for (const [x, z, h, r, kind] of s.posts) {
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
    streetLamp(S, x, z, h, r, theme);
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
    for (const { x, z, w: span } of s.garlands || []) {
      const F = S.at(x, z), { g, p, bar } = F, hw = span / 2;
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
