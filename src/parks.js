// Famous street snowboarding and snow-covered skate spots.
// Each map recreates the real-world plaza, campus, or street location in 360 degrees
// with realistic flat/terraced topography and packed-snow drop-in ramps for speed.
import { rng } from './util.js';

export const PARKS = [
  { id: 'el-toro', name: 'El Toro 20-Stair', line: 'Lake Forest, CA', note: 'El Toro High School: drop off the upper-quad snow ramp into the iconic 20-stair handrails and brick cheek hubbas.', seed: 41, night: false, street: 24, elev: 115, horizon: 'coastal-hills', theme: 'socal-school' },
  { id: 'brooklyn-banks', name: 'Brooklyn Banks', line: 'New York, NY', note: 'The brick plaza beneath the vaulted Manhattan approach of the Brooklyn Bridge: Big Banks, 9-stair, and Small Banks.', seed: 72, night: false, street: 28, elev: 18, horizon: 'flat-city', theme: 'manhattan-bridge' },
  { id: 'love-park', name: 'LOVE Park', line: 'Philadelphia, PA', note: 'JFK Plaza in Center City: launch the frozen LOVE Fountain Gap, grind pink-grey granite ledges, and hit the 4-block facing City Hall.', seed: 53, night: false, street: 32, elev: 24, horizon: 'flat-city', theme: 'philly-civic' },
  { id: 'macba', name: 'MACBA Plaza', line: 'Barcelona', note: 'Plaça dels Àngels in El Raval: session the long white-granite Big Ledge and 4-Block right along the modernist MACBA museum.', seed: 64, night: false, street: 32, elev: 28, horizon: 'coastal-hills', theme: 'barcelona-macba' },
  { id: 'hollywood-high', name: 'Hollywood High 16', line: 'Los Angeles, CA', note: '1930s Art Deco campus at Highland & Sunset: drop into the 16-stair rails, chunky square concrete hubbas, and adjacent 12-stair.', seed: 85, night: false, street: 26, elev: 105, horizon: 'coastal-hills', theme: 'artdeco-school' },
  { id: 'carlsbad', name: 'Carlsbad Gap', line: 'Carlsbad, CA', note: 'Carlsbad High campus terrace: launch off the upper snow drop-in cleanly over the 11-stair sidewalk gap between tan-brick walls.', seed: 91, night: false, street: 26, elev: 32, horizon: 'coastal-hills', theme: 'carlsbad-campus' },
  { id: 'emb', name: 'Embarcadero (EMB)', line: 'San Francisco, CA', note: 'Justin Herman Plaza at the foot of Market St: stacked brick-and-concrete EMB blocks, Gonz Gap, C-Block, Vaillancourt Fountain and Ferry Building.', seed: 37, night: false, street: 32, elev: 12, horizon: 'bay-hills', theme: 'sf-emb' },
  { id: 'oslo-kink', name: 'Oslo Double-Kink', line: 'Oslo / Helsinki', note: 'Historic Nordic winter street terrace descending a 3-flight granite staircase with a continuous double-kink rail into a festoon-lit harbor square.', seed: 21, night: true, street: 24, elev: 36, horizon: 'nordic-hills', theme: 'oslo-nordic' },
  { id: 'shibuya-battleship', name: 'Shibuya Battleship', line: 'Tokyo', note: 'Neon Shibuya metro concourse dropping down the brutalist concrete Battleship double-kink into Scramble square and the curved Shibuya C-Rail.', seed: 48, night: true, street: 28, elev: 26, horizon: 'flat-city', theme: 'tokyo-shibuya' },
  { id: 'quebec-bridge', name: 'Quebec Bridge', line: 'Quebec City', note: 'Vieux-Québec rampart terrace crossing the arched stone footbridge rainbow into snow-packed Petit-Champlain beneath Château Frontenac.', seed: 29, night: true, street: 22, elev: 44, horizon: 'nordic-hills', theme: 'quebec-old' },
];
const key = (p, night) => 'park-' + p.id + (night ? '-night' : '-day');
export const parkKeys = new Map(PARKS.flatMap(p => [false, true].map(night => [key(p, night), { p, night }])));

const Q90 = Math.PI / 2;

function spotHelpers(s) {
  const add = (t, x, z, params, r = 0) => s.features.push({ t, x, z, p: params, r });
  const slide = (t, x, z, len, extra = {}, r = 0) => add(t, x, z, {
    len, h0: .52, h1: .52, w: t === 'box' ? .86 : .16, ramp: 1,
    entry: (extra.h0 ?? .52) + .16, ...extra
  }, r);
  const lip = (x, z, h, ang = 30, w = 5.6, r = 0) => add('lip', x, z, { h, ang, w }, r);
  const bench = (x, z, r = 0) => slide('box', x, z, 3.2, { bench: true, w: .58, h0: .44, h1: .44, entry: .52 }, r);
  const stairs = (x, z, dir = -1, len = 7, rise = .9, r = 0) => {
    slide('rail', x, z, len, { stairs: dir, h0: rise + .82, h1: .82, entry: rise + .96 }, r);
    slide('box', x + dir * 1.96 * Math.cos(r), z + dir * 1.96 * Math.sin(r), len, { coping: true, w: .36, h0: rise + .36, h1: .36, entry: rise + .50 }, r);
  };
  const planter = (x, z, len = 12, r = 0) => slide('box', x, z, len, { planterBox: true, w: 1.18, h0: .54, h1: .54, entry: .68 }, r);
  const guardrail = (t, x, z, len, extra = {}, r = 0) => slide(t, x, z, len, { guardrail: true, w: .14, h0: .66, h1: .66, entry: .80, ...extra }, r);
  const jersey = (t, x, z, len = 12, extra = {}, r = 0) => slide(t, x, z, len, { jersey: true, w: .34, h0: .72, h1: .72, entry: .84, ...extra }, r);
  const container = (x, z, len = 12, extra = {}, r = 0) => slide('box', x, z, len, { container: true, w: 2.38, h0: .82, h1: .82, entry: .96, ...extra }, r);
  const dock = (x, z, len = 16, dir = 1, r = 0) => slide('box', x, z, len, { dock: dir, w: 2.45, h0: .78, h1: .78, entry: .92 }, r);
  const dumpster = (x, z, r = 0) => slide('box', x, z, 5.0, { dumpster: true, w: 1.65, h0: .82, h1: .95, entry: .96 }, r);
  const stall = (x, z, len = 8.5, r = 0) => slide('box', x, z, len, { stall: true, w: 1.55, h0: .88, h1: .88, entry: 1.02 }, r);
  const quay = (x, z, len = 16, r = 0) => slide('box', x, z, len, { quay: true, w: .74, h0: .56, h1: .56, entry: .70 }, r);
  const wharfRail = (t, x, z, len = 14, extra = {}, r = 0) => slide(t, x, z, len, { wharfRail: true, w: .16, h0: .64, h1: .64, entry: .78, ...extra }, r);
  const loveLedge = (x, z, len = 20, r = 0) => slide('box', x, z, len, { loveLedge: true, w: .96, h0: .56, h1: .56, entry: .68 }, r);

  // Packed-snow drop-in ramp on scaffolding deck. Returns a helper that computes exact spawn coordinates at lateral offset `u`.
  const dropIn = (x, z, r = 0, opts = {}) => {
    const p = { h: 4.8, len: 16, w: 4.8, deck: 3.5, ...opts };
    add('dropin', x, z, p, r);
    const c = Math.cos(r), sn = Math.sin(r);
    return (u = 0, v = 2.0) => ({ x: +(x + u * c + v * sn).toFixed(2), z: +(z + u * sn - v * c).toFixed(2), h: r });
  };

  // Place a row of buildings along ANY line segment (from [x0,z0] to [x1,z1]), facing inward to the left or right of the line.
  // side = +1 -> building sits to the right of direction (x0->x1) and faces left (toward plaza).
  const wallRow = (x0, z0, x1, z1, depth, count, hFn, row, extra = {}) => {
    const dx = x1 - x0, dz = z1 - z0, span = Math.hypot(dx, dz);
    if (span < 4) return;
    // Site.at(x, z, yaw): local +v is (sin(yaw), -cos(yaw)), local +u is (cos(yaw), sin(yaw))
    const yaw = Math.atan2(dx, -dz);
    const ux = Math.cos(yaw), uz = Math.sin(yaw);
    const side = extra.side ?? 1; // +1 = building shifted +u, faces -u (face: -1); -1 = shifted -u, faces +u (face: +1)
    const step = span / count, rnd = extra.rnd;
    for (let i = 0; i < count; i++) {
      const t = (i + .5) / count;
      const w = depth - (extra.jitter || 0) * (rnd ? rnd() : 0);
      const bx = x0 + dx * t + ux * side * (w / 2);
      const bz = z0 + dz * t + uz * side * (w / 2);
      s.blocks.push({
        x: +bx.toFixed(2), z: +bz.toFixed(2), w: +w.toFixed(2), d: +(step - .65).toFixed(2),
        h: +hFn().toFixed(2), row, yaw: +yaw.toFixed(4), face: -side, ...(extra.props || {})
      });
    }
  };

  // Enclose a rectangular real-world plaza/campus [xMin..xMax, zMin..zMax] on ALL FOUR SIDES with multi-ring city architecture!
  const enclose = (rnd, box, hNear, hMid, hFar, opt = {}) => {
    const { x0, x1, z0, z1 } = box, w0 = opt.w0 || 16, d0 = opt.d0 || 16, gap = opt.streetGap || 14;
    const open = opt.open || {}, openAll = opt.openAll || {};
    const rings = [
      { pad: 0, w: w0, row: 0, h: hNear, pitch: d0 },
      { pad: w0 + gap, w: 22, row: 1, h: hMid, pitch: 22 },
      { pad: w0 + gap + 34, w: 26, row: 2, h: hFar, pitch: 28 },
    ];
    for (const rg of rings) {
      const a0 = x0 - rg.pad, a1 = x1 + rg.pad, b0 = z0 - rg.pad, b1 = z1 + rg.pad;
      const nx = Math.max(2, Math.round((a1 - a0) / rg.pitch));
      const nz = Math.max(2, Math.round((b1 - b0) / rg.pitch));
      if (!openAll.west && !(rg.row === 0 && open.west)) wallRow(a0, b1, a0, b0, rg.w, nz, rg.h, rg.row, { side: -1, jitter: 1.5, rnd, props: opt.props });
      if (!openAll.east && !(rg.row === 0 && open.east)) wallRow(a1, b1, a1, b0, rg.w, nz, rg.h, rg.row, { side: 1, jitter: 1.5, rnd, props: opt.props });
      if (!openAll.north && !(rg.row === 0 && open.north)) wallRow(a0 - rg.w * .4, b1, a1 + rg.w * .4, b1, rg.w, nx + 1, rg.h, rg.row, { side: 1, jitter: 1.5, rnd, props: opt.props });
      if (!openAll.south && !(rg.row === 0 && open.south)) wallRow(a0 - rg.w * .4, b0, a1 + rg.w * .4, b0, rg.w, nx + 1, rg.h, rg.row, { side: -1, jitter: 1.5, rnd, props: opt.props });
    }
  };

  // Place perimeter streetlamps & sidewalk trees/pedestrians cleanly around a plaza without touching any feature or drop-in.
  const clearOfFeatures = (x, z, pad = 4.2) => !s.features.some(f => {
    const dx = x - f.x, dz = z - f.z;
    const rad = Math.max((f.p.len || 10) + (f.p.deck || 0) + 4, (f.p.w || 4) + 3);
    if (dx * dx + dz * dz > (rad + pad) * (rad + pad)) return false;
    const c = Math.cos(f.r || 0), sn = Math.sin(f.r || 0);
    const u = dx * c + dz * sn, v = dx * sn - dz * c;
    const hw = ((f.p.w || 2) * .5) + (f.p.eltoro ? 4.8 : f.p.hollywood16 ? 4.8 : f.p.multiStair ? 3.2 : pad);
    return Math.abs(u) < hw + pad && v > -pad - 2 && v < (f.p.len || 10) + (f.p.deck || 0) + pad;
  });

  const perimeterDress = (rnd, box, step = 18, treeChance = .62) => {
    const { x0, x1, z0, z1 } = box;
    const putLamp = (x, z, yaw) => { if (clearOfFeatures(x, z, 3.8)) s.posts.push([+x.toFixed(1), +z.toFixed(1), 6, .088, null, yaw]); };
    const putItem = (x, z, side) => {
      if (!clearOfFeatures(x, z, 4.0)) return;
      if (s.posts.some(([px, pz]) => Math.hypot(x - px, z - pz) < 2.6)) return;
      const tree = rnd() < treeChance;
      s.sidewalk.push({ x: +x.toFixed(1), z: +z.toFixed(1), tree, side });
      if (tree) s.posts.push([+x.toFixed(1), +z.toFixed(1), 3, .36, 'planter']);
    };
    for (let z = z0 + 8; z <= z1 - 8; z += step) {
      putLamp(x0 + 1.5, z, Math.PI);
      putLamp(x1 - 1.5, z, 0);
      putItem(x0 + 3.2, z + step * .45, -1);
      putItem(x1 - 3.2, z + step * .45, 1);
    }
    for (let x = x0 + 10; x <= x1 - 10; x += step) {
      putLamp(x, z1 - 1.5, -Q90);
      putLamp(x, z0 + 1.5, Q90);
      putItem(x + step * .45, z1 - 3.2, 1);
      putItem(x + step * .45, z0 + 3.2, -1);
    }
  };

  return {
    add, slide, lip, bench, stairs, planter, guardrail, jersey, container, dock, dumpster, stall, quay, wharfRail, loveLedge,
    dropIn, wallRow, enclose, perimeterDress
  };
}

// ------------------------------------------------------------------ 1. EL TORO 20-STAIR (Lake Forest, CA)
function buildElToro(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s);
  // Real El Toro High School elevation: flat upper quad (+3.6m, z >= 14) -> 20-stair drop (z = 14..1) -> flat lower courtyard (0m, z <= 1)
  s.base.terraces = [
    { kind: 'slopeZ', x0: -56, x1: 56, z0: 1, z1: 14, z2: 68, h: 3.6, edge: 6 },
  ];
  // Main 11.5m wide snow drop-in ramp on the flat upper campus quad feeding ALL 3 handrails & both brick hubbas!
  const topRamp = H.dropIn(0, 44, 0, { h: 4.5, len: 16, w: 11.5, deck: 3.5 });
  // Signature El Toro 20-Stair (13m run, 3.6m real elevation drop! Handrails sit ~0.88m above the steps)
  const len = 13;
  H.slide('rail', 0, 14, len, { eltoro: true, stairSpan: [-4.2, 4.2], w: .11, h0: .90, h1: .86, ramp: 1, rampW: .95, entry: .94 });
  for (const u of [-2.7, 2.7]) H.slide('rail', u, 14, len, { eltoroRail: true, w: .11, h0: .90, h1: .86, ramp: 1, rampW: .9, entry: .94 });
  for (const u of [-4.6, 4.6]) H.slide('box', u, 14, len, { coping: true, eltoroWall: true, w: .54, h0: .54, h1: .46, ramp: 1, rampW: .9, entry: .60 });
  s.landmarks.push({ kind: 'eltoro', x: 0, z: 14 });

  // Lower campus quad (non-straight cross-courtyard line heading West -> East, clear of El Toro's landing run-out!)
  const quadRamp = H.dropIn(-36, -30, Q90, { h: 4.5, len: 15, w: 4.8, deck: 3.5 });
  H.planter(-6, -30, 14, Q90);
  H.add('table', 14, -30, { len: 3.4, w: .95, h0: .74, ramp: 1, entry: .86 }, Q90);
  H.add('wallride', 28, -36, { h: 2.9, ang: 58, len: 13 }, 0);
  // Campus benches & upper walkway rail
  H.bench(-16, 20, 0); H.bench(16, 20, 0);
  H.stairs(-18, 13, -1, 10, .1, 0);
  H.jersey('curve', 15, -10, 16, { bend: -24, h0: .64 }, .2);

  // Realistic campus paving, sidewalks, Toledo Way street & parking lot
  s.plates.push(
    { x: 0, z: 40, w: 84, d: 52, kind: 'conc', h: .04, col: [.90, .88, .84] }, // upper concrete campus quad
    { x: 0, z: -22, w: 86, d: 46, kind: 'conc', h: .04, col: [.86, .84, .80] }, // lower campus amphitheater courtyard
    { x: 0, z: -56, w: 120, d: 18, kind: 'asphalt', h: .02, stripe: true }, // Toledo Way street along south edge
    { x: -16, z: -56, w: 6, d: 14, kind: 'asphalt', h: .03, crosswalk: true },
    { x: 24, z: -56, w: 6, d: 14, kind: 'asphalt', h: .03, crosswalk: true },
  );
  // Chain-link SoCal high school perimeter fencing & parked cars along Toledo Way
  s.fences.push(
    { x: -24, z: -46, len: 36, yaw: Q90, kind: 'chainlink', h: 1.9 },
    { x: 24, z: -46, len: 36, yaw: Q90, kind: 'chainlink', h: 1.9 },
    { x: 42, z: -18, len: 52, yaw: 0, kind: 'chainlink', h: 1.9 },
  );
  s.cars.push(
    { x: -30, z: -52, yaw: Q90 }, { x: -22, z: -52, yaw: Q90 }, { x: -6, z: -52, yaw: Q90, van: true },
    { x: 10, z: -52, yaw: Q90 }, { x: 32, z: -52, yaw: Q90 }, { x: 42, z: -60, yaw: -Q90 },
  );
  // Real El Toro High School layout: open SoCal suburban campus with just 2 low flanking classroom wings (NO fake 360° fortress wall!)
  s.blocks.push(
    { x: -50, z: 34, w: 15, d: 34, h: 7.4, row: 0, yaw: 0, face: 1 },
    { x: 50, z: 34, w: 15, d: 34, h: 7.2, row: 0, yaw: 0, face: -1 },
    { x: -48, z: -18, w: 14, d: 24, h: 6.4, row: 0, yaw: 0, face: 1 },
  );
  H.perimeterDress(rnd, { x0: -43, x1: 43, z0: -46, z1: 60 }, 22, .80);

  s.spots = [
    { name: 'El Toro Center Rail', ...topRamp(0) },
    { name: 'El Toro Left Rail', ...topRamp(-2.7) },
    { name: 'El Toro Right Rail', ...topRamp(2.7) },
    { name: 'Brick Cheek Hubba', ...topRamp(-4.6) },
    { name: 'Lower Campus Quad (East)', ...quadRamp(0) },
  ];
  s.spawn = { ...s.spots[0] };
  s.menuSpot = { x: 6, z: -4, h: -.5 };
}

// ------------------------------------------------------------------ 2. BROOKLYN BANKS (New York, NY)
function buildBrooklynBanks(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s);
  // Real Brooklyn Banks: upper viaduct terrace (+1.5m, z >= 14) stepping down the iconic 9-stair (z = 14..5) to the flat lower brick plaza (0m)!
  s.base.terraces = [
    { kind: 'slopeZ', x0: -18, x1: 18, z0: 5, z1: 14, z2: 52, h: 1.5, edge: 5 },
  ];
  // Monumental vaulted Brooklyn Bridge approach arches joining end-to-end East–West along the North half of the plaza (z = +20)!
  for (const ax of [-28, -4, 20, 44]) {
    s.landmarks.push({ kind: 'bridgeArches', x: ax, z: 20, w: 21, yaw: 0 });
  }
  // Soaring Brooklyn Bridge granite suspension tower & cables rising to the East toward the East River!
  s.landmarks.push({ kind: 'bridgeTower', x: 66, z: 20, yaw: Q90 });

  // Continuous red-brick Big Banks flanking the viaduct piers (leaving the central 9-stair lane x∈[-12,+12] wide open!)
  H.add('wallride', -12, 22, { h: 3.2, ang: 54, len: 16 }, -Q90);
  H.add('wallride', 28, 22, { h: 3.2, ang: 54, len: 16 }, -Q90);
  // Opposite south brick banks (Small Banks)
  H.add('wallride', -26, -24, { h: 2.7, ang: 52, len: 14 }, Q90);
  H.add('wallride', 12, -24, { h: 2.7, ang: 52, len: 14 }, Q90);

  // Drop-in #1 (North -> South): iconic Brooklyn Banks 9-Stair & Brick Wallie Hip!
  const mainRamp = H.dropIn(0, 44, 0, { h: 4.4, len: 15, w: 6.4, deck: 3.5 });
  H.slide('rail', 0, 14, 9, { stairs: 1, h0: .88, h1: .82, ramp: 1, rampW: .95, entry: .94 }, 0);
  H.slide('box', 1.96, 14, 9, { coping: true, eltoroWall: true, w: .44, h0: .48, h1: .40, ramp: 1, rampW: .9, entry: .54 }, 0);
  H.add('hip', 0, -10, { h: 2.0, ang: 32, w: 5.8, len: 11, land: 28 }, 0);

  // Drop-in #2 (West -> East): classic Big Banks line carving straight along the brick banks beneath the arches!
  const banksRamp = H.dropIn(-44, 2, Q90, { h: 4.8, len: 16, w: 5.0, deck: 3.5 });
  H.jersey('rail', -16, 2, 12, { h0: .62, h1: .62 }, Q90);
  H.bench(14, 2, Q90);
  H.dumpster(26, 4, Q90 + .12);

  // Drop-in #3 (East -> West): Small Banks & under-bridge freight/dock line!
  const smallRamp = H.dropIn(42, -33, -Q90, { h: 4.8, len: 16, w: 4.8, deck: 3.5 });
  H.jersey('curve', 14, -33, 16, { bend: 20, h0: .66 }, -Q90);
  H.container(-12, -34, 13, { h0: .84, h1: .84 }, -Q90);
  H.dock(-32, -24, 16, -1, 0);

  // Classic NYC red-brick plaza floor + Frankfort St / Rose St asphalt & crosswalks
  s.plates.push(
    { x: 0, z: 4, w: 94, d: 62, kind: 'brick', h: .04, curb: true, col: [1.02, .88, .78] },
    { x: 0, z: -38, w: 124, d: 16, kind: 'asphalt', h: .02, stripe: true },
    { x: 0, z: 54, w: 124, d: 16, kind: 'asphalt', h: .02, stripe: true },
    { x: -16, z: -38, w: 6, d: 13, kind: 'asphalt', h: .03, crosswalk: true },
    { x: 22, z: -38, w: 6, d: 13, kind: 'asphalt', h: .03, crosswalk: true },
  );
  // Iconic black wrought-iron Brooklyn Banks park fencing & yellow NYC cabs on Frankfort St
  s.fences.push(
    { x: -28, z: -28, len: 34, yaw: Q90, kind: 'iron', h: 1.8 },
    { x: 26, z: -28, len: 34, yaw: Q90, kind: 'iron', h: 1.8 },
    { x: -46, z: 2, len: 48, yaw: 0, kind: 'iron', h: 1.8 },
  );
  s.cars.push(
    { x: -32, z: -43, yaw: Q90, taxi: true }, { x: -24, z: -43, yaw: Q90 },
    { x: 8, z: -43, yaw: Q90, taxi: true }, { x: 28, z: -43, yaw: Q90, van: true },
    { x: -18, z: 50, yaw: -Q90, taxi: true }, { x: 18, z: 50, yaw: -Q90 },
  );
  // Real Brooklyn Banks setting: dominated by the Brooklyn Bridge brick viaduct arches, with just 3 spaced Lower Manhattan buildings on the west (Pace Univ / Park Row)
  s.blocks.push(
    { x: -60, z: 28, w: 20, d: 26, h: 28, row: 0, yaw: 0, face: 1 },
    { x: -70, z: -6, w: 20, d: 24, h: 22, row: 0, yaw: 0, face: 1 },
    { x: 60, z: 34, w: 18, d: 22, h: 19, row: 0, yaw: 0, face: -1 },
  );
  H.perimeterDress(rnd, { x0: -49, x1: 50, z0: -32, z1: 48 }, 24, .55);

  s.spots = [
    { name: 'Brooklyn Banks 9-Stair', ...mainRamp(0) },
    { name: 'Big Banks Arches (East)', ...banksRamp(0) },
    { name: 'Small Banks & Docks (West)', ...smallRamp(0) },
    { name: 'Brick Hip Line', ...mainRamp(2.2) },
  ];
  s.spawn = { ...s.spots[0] };
  s.menuSpot = { x: -10, z: -4, h: .4 };
}

// ------------------------------------------------------------------ 3. LOVE PARK (Philadelphia, PA)
function buildLovePark(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s);
  // Real LOVE Park (JFK Plaza): flat sunken square granite plaza surrounded by slightly raised (+1.4m) street-level perimeter terrace!
  s.base.terraces = [
    { kind: 'slopeZ', x0: -58, x1: 58, z0: 26, z1: 36, z2: 64, h: 1.4, edge: 5 },
  ];
  // Centerpiece: Iconic tiered pink-grey granite LOVE Fountain with frozen cyan ice pool!
  s.landmarks.push({ kind: 'loveFountain', x: 0, z: 4 });
  // Iconic red LOVE Sculpture positioned authentically on the east focal terrace facing cleanly back into JFK Plaza!
  s.landmarks.push({ kind: 'loveStatue', x: 24, z: -18, yaw: -2.25 });
  // Philadelphia City Hall clocktower rising directly across 15th Street to the East!
  s.landmarks.push({ kind: 'phillyHall', x: 70, z: -10 });

  // Drop-in #1 (North terrace -> South): launches cleanly across the LOVE Fountain Gap AND serves both flanking granite ledges!
  const mainRamp = H.dropIn(0, 44, 0, { h: 5.2, len: 16, w: 12.0, deck: 3.5 });
  H.lip(0, 15, 1.85, 31, 5.8, 0); // LOVE Fountain Gap!
  H.loveLedge(-11, 16, 24, 0);
  H.loveLedge(11, 16, 24, 0);

  // Drop-in #2 (West plaza -> East toward LOVE Sculpture & City Hall!): cross-plaza ledges & 4-block steps!
  const eastRamp = H.dropIn(-42, -26, Q90, { h: 4.8, len: 16, w: 6.0, deck: 3.5 });
  H.loveLedge(-14, -26, 22, Q90);
  H.stairs(-12, -34, -1, 8, .9, Q90);
  H.guardrail('kink', 16, -24, 16, { h0: .82, h1: .44 }, 0);
  H.bench(-22, 4, 0); H.bench(22, 4, 0);

  // Dressed pink-grey granite plaza paving + surrounding Arch St, JFK Blvd, 15th & 16th St asphalt + crosswalks
  s.plates.push(
    { x: 0, z: 0, w: 86, d: 80, kind: 'gran', h: .04, curb: true, col: [.96, .90, .87] },
    { x: 0, z: -48, w: 124, d: 16, kind: 'asphalt', h: .02, stripe: true },
    { x: 0, z: 54, w: 124, d: 16, kind: 'asphalt', h: .02, stripe: true },
    { x: 52, z: 0, w: 16, d: 112, kind: 'asphalt', h: .02, stripe: true },
    { x: -52, z: 0, w: 16, d: 112, kind: 'asphalt', h: .02, stripe: true },
    { x: 52, z: -18, w: 13, d: 6, kind: 'asphalt', h: .03, crosswalk: true },
    { x: 0, z: -48, w: 6, d: 13, kind: 'asphalt', h: .03, crosswalk: true },
  );
  s.cars.push(
    { x: 48, z: -32, yaw: 0 }, { x: 48, z: -6, yaw: 0, taxi: true }, { x: 48, z: 18, yaw: 0 },
    { x: -22, z: -44, yaw: Q90 }, { x: 16, z: -44, yaw: Q90, van: true },
    { x: -48, z: 12, yaw: Math.PI }, { x: -48, z: -16, yaw: Math.PI, taxi: true },
  );
  // Real LOVE Park setting: open JFK Plaza & Benjamin Franklin Parkway sightline, with City Hall on east and 4 spaced Center City office towers across the boulevards
  s.blocks.push(
    { x: 64, z: -32, w: 20, d: 24, h: 34, row: 0, yaw: 0, face: -1 },
    { x: -64, z: -24, w: 20, d: 24, h: 28, row: 0, yaw: 0, face: 1 },
    { x: 24, z: -66, w: 22, d: 20, h: 38, row: 0, yaw: Q90, face: 1 },
    { x: -24, z: -66, w: 22, d: 20, h: 32, row: 0, yaw: Q90, face: 1 },
  );
  H.perimeterDress(rnd, { x0: -42, x1: 42, z0: -38, z1: 38 }, 22, .65);

  s.spots = [
    { name: 'LOVE Fountain Gap', ...mainRamp(0) },
    { name: 'Left Granite Ledge', ...mainRamp(-10.5) },
    { name: 'Right Granite Ledge', ...mainRamp(10.5) },
    { name: 'Plaza Ledges to City Hall (East)', ...eastRamp(0) },
  ];
  // Widen the north drop-in slightly or place dedicated side spawns: wait, mainRamp has w = 12 ([-6..+6]), so let's add dedicated side snow roll-ins for Left & Right ledges!
  const leftRamp = H.dropIn(-11, 44, 0, { h: 4.5, len: 16, w: 4.2, deck: 3.5 });
  const rightRamp = H.dropIn(11, 44, 0, { h: 4.5, len: 16, w: 4.2, deck: 3.5 });
  s.spots[1] = { name: 'Left Granite Ledge', ...leftRamp(0) };
  s.spots[2] = { name: 'Right Granite Ledge', ...rightRamp(0) };
  s.spawn = { ...s.spots[0] };
  s.menuSpot = { x: -16, z: -10, h: -.7 };
}

// ------------------------------------------------------------------ 4. MACBA PLAZA (Plaça dels Àngels, Barcelona)
function buildMacba(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s);
  // Real Plaça dels Àngels: completely FLAT wide bright-granite rectangular plaza!
  s.base.terraces = [];
  // Along the ENTIRE North edge: Richard Meier's bright white modernist MACBA Museum facing South into the plaza!
  s.landmarks.push({ kind: 'macbaMuseum', x: 0, z: 36, yaw: Q90 });
  // Directly opposite along the South edge: historic honey-sandstone Gothic Convent dels Àngels facing North!
  s.landmarks.push({ kind: 'conventArch', x: 0, z: -34, yaw: Q90 });

  // Main Drop-in (West -> East, parallel to the white MACBA Museum facade!):
  // Hits the legendary long low white-granite MACBA Big Ledge, MACBA 4-Block, and Museum Flat-Bar!
  const westRamp = H.dropIn(-44, 12, Q90, { h: 4.8, len: 16, w: 10.5, deck: 3.5 });
  // Legendary MACBA Big Ledge (~26m long!) running East-West right in front of the museum!
  H.slide('box', -14, 15.5, 26, { macba: true, w: .92, h0: .50, h1: .50, entry: .62 }, Q90);
  // Iconic MACBA 4-Block drop right alongside the Big Ledge!
  H.slide('box', -8, 8.5, 11, { macba: true, macba4: true, w: 2.1, h0: 1.02, h1: .44, entry: 1.14 }, Q90);
  // Museum Flat-Bar & mid-plaza granite bench
  H.guardrail('rail', 14, 10, 14, { h0: .50, h1: .50 }, Q90);

  // Drop-in #2 (East -> West across the open plaza opposite the Convent!)
  const eastRamp = H.dropIn(42, -10, -Q90, { h: 4.6, len: 16, w: 5.5, deck: 3.5 });
  H.guardrail('curve', 14, -10, 18, { bend: 24, h0: .54 }, -Q90);
  H.slide('box', -8, -10, 18, { macba: true, w: 1.05, h0: .58, h1: .58, entry: .70 }, -Q90);
  H.bench(0, -22, Q90); H.bench(-18, -22, Q90);

  // Wide pale-granite Plaça dels Àngels paving + narrow cobblestone El Raval alleys
  s.plates.push(
    { x: 0, z: 0, w: 98, d: 62, kind: 'gran', h: .04, col: [1.06, 1.05, 1.02] },
    { x: -56, z: 0, w: 14, d: 86, kind: 'pave', h: .02 },
    { x: 56, z: 0, w: 14, d: 86, kind: 'pave', h: .02 },
  );
  // Real Plaça dels Àngels: MACBA museum on west, Convent dels Àngels on east, and El Raval apartment blocks framing the north/south with open street alleys
  s.blocks.push(
    { x: 26, z: 46, w: 16, d: 18, h: 15, row: 0, yaw: Q90, face: -1 },
    { x: 2, z: 48, w: 16, d: 18, h: 14.5, row: 0, yaw: Q90, face: -1 },
    { x: -24, z: 48, w: 16, d: 18, h: 14, row: 0, yaw: Q90, face: -1 },
    { x: -58, z: -26, w: 16, d: 22, h: 15.5, row: 0, yaw: 0, face: 1 },
    { x: 24, z: -46, w: 16, d: 20, h: 14.5, row: 0, yaw: Q90, face: 1 },
  );
  H.perimeterDress(rnd, { x0: -48, x1: 48, z0: -28, z1: 28 }, 22, .45);

  s.spots = [
    { name: 'MACBA Big Ledge (East)', ...westRamp(3.5) },
    { name: 'MACBA 4-Block (East)', ...westRamp(-3.5) },
    { name: 'Museum Flat-Bar Line', ...westRamp(-2.0) },
    { name: 'Convent Plaza Curve (West)', ...eastRamp(0) },
  ];
  s.spawn = { ...s.spots[0] };
  s.menuSpot = { x: -16, z: -2, h: 1.1 };
}

// ------------------------------------------------------------------ 5. HOLLYWOOD HIGH 16 (Los Angeles, CA)
function buildHollywoodHigh(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s);
  // Real Hollywood High campus: flat upper terrace (+2.9m, z >= 12) dropping down the 16-stair (z = 12..0.5) to flat lower quad (0m)
  s.base.terraces = [
    { kind: 'slopeZ', x0: -52, x1: 52, z0: .5, z1: 12, z2: 64, h: 2.9, edge: 6 },
  ];
  // Main wide snow drop-in ramp on the upper Art Deco terrace serving both 16-stair handrails & both chunky square hubbas!
  const topRamp = H.dropIn(0, 42, 0, { h: 4.5, len: 16, w: 11.0, deck: 3.5 });
  // Signature Hollywood High 16-Stair (11.5m run, 2.9m real elevation drop! Twin handrails + twin wide square concrete hubbas!)
  const len = 11.5;
  H.slide('rail', -1.5, 12, len, { hollywood16: true, stairSpan: [-2.4, 5.4], w: .11, h0: .86, h1: .82, ramp: 1, rampW: .9, entry: .90 });
  H.slide('rail', 1.5, 12, len, { eltoroRail: true, w: .11, h0: .86, h1: .82, ramp: 1, rampW: .9, entry: .90 });
  for (const u of [-4.3, 4.3]) H.slide('box', u, 12, len, { coping: true, hollywoodHubba: true, w: .96, h0: .54, h1: .46, ramp: 1, rampW: .95, entry: .60 });
  s.landmarks.push({ kind: 'hollywoodWall', x: 0, z: 12 });

  // Adjacent Hollywood High 12-Stair on the east side of the campus!
  const ramp12 = H.dropIn(18, 40, 0, { h: 4.3, len: 15, w: 4.4, deck: 3.5 });
  H.stairs(18, 12, 1, 10, .1, 0);

  // Lower campus quad cross-line (West -> East) with lunch tables, planter ledge & Art Deco locker wallride!
  const quadRamp = H.dropIn(-34, -20, Q90, { h: 4.5, len: 15, w: 4.8, deck: 3.5 });
  H.add('table', -6, -20, { len: 3.4, w: .95, h0: .74, ramp: 1, entry: .86 }, Q90);
  H.planter(6, -20, 16, Q90);
  H.add('wallride', 28, -26, { h: 2.8, ang: 60, len: 12 }, 0);
  H.bench(-16, 18, 0); H.bench(-16, -6, Q90);

  // Concrete LA campus paving + Highland Ave & Sunset Blvd asphalt + crosswalks + wrought-iron fence + parked cars
  s.plates.push(
    { x: 0, z: 36, w: 80, d: 48, kind: 'conc', h: .04, col: [.92, .90, .86] },
    { x: 0, z: -20, w: 84, d: 42, kind: 'conc', h: .04, col: [.88, .86, .82] },
    { x: 0, z: -50, w: 120, d: 18, kind: 'asphalt', h: .02, stripe: true },
    { x: 10, z: -50, w: 6, d: 14, kind: 'asphalt', h: .03, crosswalk: true },
  );
  s.fences.push(
    { x: -22, z: -41, len: 36, yaw: Q90, kind: 'iron', h: 1.9 },
    { x: 24, z: -41, len: 32, yaw: Q90, kind: 'iron', h: 1.9 },
  );
  s.cars.push(
    { x: -28, z: -46, yaw: Q90 }, { x: -16, z: -46, yaw: Q90 }, { x: 2, z: -46, yaw: Q90, van: true },
    { x: 22, z: -46, yaw: Q90 }, { x: 34, z: -54, yaw: -Q90 },
  );
  // Real Hollywood High campus: iconic Art Deco limestone main school building on the west & a flanking wing on the east, with open campus quad, athletic field, and Hollywood sky
  s.blocks.push(
    { x: -50, z: 22, w: 16, d: 44, h: 12.2, row: 0, yaw: 0, face: 1 },
    { x: 50, z: 32, w: 15, d: 30, h: 10.6, row: 0, yaw: 0, face: -1 },
  );
  H.perimeterDress(rnd, { x0: -42, x1: 42, z0: -40, z1: 56 }, 20, .78);

  s.spots = [
    { name: 'Hollywood 16 Rail', ...topRamp(-1.5) },
    { name: 'Left Square Hubba', ...topRamp(-4.3) },
    { name: 'Right Square Hubba', ...topRamp(4.3) },
    { name: 'Hollywood 12-Stair', ...ramp12(0) },
    { name: 'Lower Campus Quad (East)', ...quadRamp(0) },
  ];
  s.spawn = { ...s.spots[0] };
  s.menuSpot = { x: 8, z: -4, h: -.5 };
}

// ------------------------------------------------------------------ 6. CARLSBAD GAP (Carlsbad, CA)
function buildCarlsbad(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s);
  // Real Carlsbad High School: flat upper lawn/patio (+2.4m, z >= 10) dropping across the 11-stair sidewalk gap (z = 10..2) to flat lower courtyard (0m)
  s.base.terraces = [
    { kind: 'slopeZ', x0: -50, x1: 50, z0: 2, z1: 10, z2: 64, h: 2.4, edge: 5 },
  ];
  // Tall wide snow drop-in ramp on the flat upper campus patio to launch CLEANLY over the entire 11-stair Carlsbad Gap!
  const gapRamp = H.dropIn(0, 44, 0, { h: 5.4, len: 17, w: 13.0, deck: 3.5 });
  // Signature Carlsbad Gap: crisp snow kicker launching over the 11-step concrete stairs between tan-brick campus walls!
  H.lip(0, 16, 1.75, 29, 5.4, 0);
  s.landmarks.push({ kind: 'carlsbadWalls', x: 0, z: 4 });
  // Flanking 11-stair handrail & both tan-brick cheek hubbas
  H.slide('rail', -4.6, 10, 8.5, { stairs: -1, h0: .88, h1: .80, ramp: 1, rampW: .9, entry: .94 });
  H.slide('box', -6.6, 10, 8.5, { coping: true, eltoroWall: true, w: .52, h0: .56, h1: .44, ramp: 1, rampW: .9, entry: .62 });
  H.slide('box', 5.2, 10, 9.5, { coping: true, eltoroWall: true, w: .56, h0: .54, h1: .44, ramp: 1, rampW: .9, entry: .60 });

  // Lower campus quad cross-line (West -> East) with brick banks, campus tables & curved bench!
  const lowerRamp = H.dropIn(-32, -20, Q90, { h: 4.5, len: 15, w: 4.8, deck: 3.5 });
  H.add('table', -4, -20, { len: 3.4, w: .95, h0: .74, ramp: 1, entry: .86 }, Q90);
  H.planter(8, -20, 16, Q90);
  H.add('wallride', 28, -26, { h: 2.8, ang: 58, len: 12 }, 0);
  H.add('wallride', -18, -6, { h: 2.7, ang: 56, len: 11 }, Math.PI);

  // Coastal SoCal campus concrete walkways, parking street & chain-link fencing
  s.plates.push(
    { x: 0, z: 36, w: 78, d: 46, kind: 'conc', h: .04, col: [.92, .89, .83] },
    { x: 0, z: -20, w: 82, d: 42, kind: 'conc', h: .04, col: [.88, .85, .80] },
    { x: 0, z: -50, w: 120, d: 18, kind: 'asphalt', h: .02, stripe: true },
  );
  s.fences.push(
    { x: -24, z: -41, len: 34, yaw: Q90, kind: 'chainlink', h: 1.8 },
    { x: 24, z: -41, len: 34, yaw: Q90, kind: 'chainlink', h: 1.8 },
  );
  s.cars.push({ x: -26, z: -46, yaw: Q90 }, { x: -12, z: -46, yaw: Q90, van: true }, { x: 14, z: -46, yaw: Q90 }, { x: 28, z: -54, yaw: -Q90 });
  // Real Carlsbad High School campus: open coastal suburban quad with just 2 low single-story terracotta-roofed classroom wings & wide open sky/hills
  s.blocks.push(
    { x: -48, z: 30, w: 15, d: 34, h: 6.0, row: 0, yaw: 0, face: 1 },
    { x: 48, z: 30, w: 15, d: 30, h: 5.8, row: 0, yaw: 0, face: -1 },
  );
  H.perimeterDress(rnd, { x0: -40, x1: 40, z0: -40, z1: 56 }, 20, .82);

  s.spots = [
    { name: 'The Carlsbad Gap', ...gapRamp(0) },
    { name: 'Carlsbad 11-Stair Rail', ...gapRamp(-4.6) },
    { name: 'Right Brick Hubba', ...gapRamp(5.2) },
    { name: 'Lower Brick Quad (East)', ...lowerRamp(0) },
  ];
  s.spawn = { ...s.spots[0] };
  s.menuSpot = { x: 8, z: -6, h: -.5 };
}

// ------------------------------------------------------------------ 7. EMBARCADERO / EMB (San Francisco, CA)
function buildEmb(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s);
  // Real Justin Herman Plaza: completely FLAT red-brick paved waterfront plaza at the foot of Market St!
  s.base.terraces = [];
  // Iconic San Francisco Embarcadero landmarks in their real-world relative positions!
  s.landmarks.push({ kind: 'vaillancourt', x: -22, z: 24 }); // Brutalist concrete Vaillancourt Fountain on north edge!
  s.landmarks.push({ kind: 'ferryTower', x: 64, z: 0 }); // Ferry Building clocktower directly East across Embarcadero Blvd!
  s.landmarks.push({ kind: 'sfPyramid', x: -78, z: 54 }); // Transamerica Pyramid rising in the NW Financial District skyline!

  // Drop-in #1 (North -> South): classic EMB Stacked Brick Blocks + Gonz Gap + Curved C-Block Ledge!
  const mainRamp = H.dropIn(0, 44, 0, { h: 5.2, len: 16, w: 6.8, deck: 3.5 });
  H.slide('box', -2.6, 16, 11, { emb: true, w: 1.65, h0: .48, h1: .48, entry: .58 }, 0);
  H.slide('box', 0, 4, 12, { emb: true, w: 1.85, h0: .76, h1: .76, entry: .88 }, 0);
  H.slide('box', 2.8, -9, 11, { emb: true, w: 1.65, h0: .56, h1: .56, entry: .68 }, 0);

  // Drop-in #2 (North-East -> South): iconic Curved EMB C-Block Ledge!
  const cRamp = H.dropIn(16, 44, 0, { h: 4.6, len: 16, w: 4.4, deck: 3.5 });
  H.slide('curve', 16, 16, 18, { emb: true, w: 1.0, h0: .54, h1: .54, bend: -28, entry: .66 }, 0);

  // Drop-in #3 (West -> East facing the Ferry Building clocktower!): Gonz Gap & EMB 7-Stair waterfront line!
  const eastRamp = H.dropIn(-42, -28, Q90, { h: 5.0, len: 16, w: 6.0, deck: 3.5 });
  H.lip(-14, -28, 1.65, 30, 4.8, Q90); // Gonz Gap!
  H.stairs(10, -28, -1, 7, 1.05, Q90); // EMB 7-Stair!
  H.slide('box', 24, -22, 12, { emb: true, w: 1.5, h0: .58, h1: .58, entry: .70 }, Q90);

  // Red-brick Justin Herman Plaza + wide Embarcadero Blvd & Market St asphalt with crosswalks
  s.plates.push(
    { x: 0, z: 2, w: 84, d: 76, kind: 'brick', h: .04, curb: true, col: [1.02, .88, .78] },
    { x: 50, z: 0, w: 18, d: 120, kind: 'asphalt', h: .02, stripe: true }, // The Embarcadero Blvd
    { x: 0, z: -48, w: 120, d: 18, kind: 'asphalt', h: .02, stripe: true }, // Market Street
    { x: 50, z: -20, w: 14, d: 6, kind: 'asphalt', h: .03, crosswalk: true },
    { x: -12, z: -48, w: 6, d: 14, kind: 'asphalt', h: .03, crosswalk: true },
  );
  s.cars.push(
    { x: 46, z: -34, yaw: 0 }, { x: 46, z: -6, yaw: 0, taxi: true }, { x: 46, z: 22, yaw: 0, van: true },
    { x: -24, z: -44, yaw: Q90 }, { x: 14, z: -44, yaw: Q90, taxi: true },
  );
  // Real EMB (Justin Herman Plaza): open bayfront behind Ferry Building to the east, with 4 distinct spaced Financial District towers ONLY across Market St to the west/south
  s.blocks.push(
    { x: -62, z: 24, w: 20, d: 24, h: 38, row: 0, yaw: 0, face: 1 },
    { x: -62, z: -12, w: 20, d: 24, h: 46, row: 0, yaw: 0, face: 1 },
    { x: -26, z: -64, w: 22, d: 20, h: 32, row: 0, yaw: Q90, face: 1 },
    { x: 18, z: -64, w: 22, d: 20, h: 28, row: 0, yaw: Q90, face: 1 },
  );
  H.perimeterDress(rnd, { x0: -41, x1: 40, z0: -35, z1: 38 }, 22, .70);

  s.spots = [
    { name: 'EMB Stacked Blocks', ...mainRamp(-2.6) },
    { name: 'C-Block Curved Ledge', ...cRamp(0) },
    { name: 'Gonz Gap to Ferry Building (East)', ...eastRamp(0) },
    { name: 'Center Block Manual Pad', ...mainRamp(0) },
  ];
  s.spawn = { ...s.spots[0] };
  s.menuSpot = { x: 10, z: -12, h: -.8 };
}

// ------------------------------------------------------------------ 8. OSLO DOUBLE-KINK (Oslo / Helsinki)
function buildOsloKink(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s);
  // Real Nordic hillside winter street spot: flat upper residential street (+4.2m, z >= 18) -> 3-flight stone stairs (z = 18..0) -> flat harbor square (0m)
  s.base.terraces = [
    { kind: 'slopeZ', x0: -48, x1: 48, z0: 0, z1: 18, z2: 64, h: 4.2, edge: 5 },
  ];
  // Compact snow roll-in ramp on the upper Nordic street feeding the iconic 3-flight double-kink!
  const topRamp = H.dropIn(0, 44, 0, { h: 3.4, len: 14, w: 8.6, deck: 3.5 });
  // Signature 3-Flight Nordic Granite Staircase (18m run, 4.2m real drop!) + Double-Kink Iron Handrail + Flanking Granite Hubbas!
  H.slide('kink', 0, 18, 18, { multiStair: true, kinks: 2, stairSpan: [-2.4, 2.4], w: .11, h0: .88, h1: .82, ramp: 1, rampW: .95, entry: .94 });
  for (const u of [-2.85, 2.85]) H.slide('kink', u, 18, 18, { coping: true, kinks: 2, w: .46, h0: .54, h1: .44, ramp: 1, rampW: .9, entry: .60 });

  // Lower harbor square cross-line (East -> West under glowing festoon lights, clear of the double-kink run-out!)
  const quayRamp = H.dropIn(34, -28, -Q90, { h: 4.6, len: 15, w: 4.8, deck: 3.5 });
  H.quay(10, -28, 12, -Q90);
  H.wharfRail('curve', -12, -28, 13, { bend: 24, h0: .56, ramp: 1, entry: .68 }, -Q90);
  H.stall(-16, -6, 9, 0);
  H.stall(16, -6, 9, 0);
  H.add('wallride', -30, -34, { h: 2.8, ang: 58, len: 11 }, Math.PI);
  H.bench(-12, 22, 0); H.bench(12, 22, 0);

  // Festoon string light anchored cleanly between the two upper Nordic stone buildings (no floating wires over open air)
  s.garlands.push({ x: 0, z: 35, w: 77, yaw: 0 });
  // Dark winter Scandinavian cobblestone street & harbor square paving
  s.plates.push(
    { x: 0, z: 38, w: 62, d: 38, kind: 'pave', h: .04 },
    { x: 0, z: -18, w: 72, d: 38, kind: 'pave', h: .04, curb: true },
    { x: 0, z: -46, w: 96, d: 14, kind: 'asphalt', h: .02 },
  );
  s.cars.push({ x: -24, z: -44, yaw: Q90 }, { x: 18, z: -44, yaw: -Q90, van: true });
  // Real Oslo winter hillside stairs: open snow-covered embankments & winter trees flanking the kinked stairs, with just 2 spaced Nordic stone apartment buildings along the upper street
  s.blocks.push(
    { x: -46, z: 34, w: 15, d: 22, h: 13.5, row: 0, yaw: 0, face: 1, sideGable: true },
    { x: 46, z: 36, w: 15, d: 20, h: 12.8, row: 0, yaw: 0, face: -1, sideGable: true },
  );
  H.perimeterDress(rnd, { x0: -36, x1: 36, z0: -36, z1: 54 }, 20, .72);

  s.spots = [
    { name: 'Oslo Double-Kink Rail', ...topRamp(0) },
    { name: 'Left Granite Hubba', ...topRamp(-2.85) },
    { name: 'Right Granite Hubba', ...topRamp(2.85) },
    { name: 'Harbor Quay Line (West)', ...quayRamp(0) },
  ];
  s.spawn = { ...s.spots[0] };
  s.menuSpot = { x: 7, z: -6, h: -.5 };
}

// ------------------------------------------------------------------ 9. SHIBUYA BATTLESHIP (Tokyo, Japan)
function buildShibuyaBattleship(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s);
  // Real sunken Tokyo urban plaza: upper metro concourse (+3.0m, z >= 16) -> Battleship & Metro stairs (z = 16..0) -> flat Shibuya Scramble square (0m)
  s.base.terraces = [
    { kind: 'slopeZ', x0: -52, x1: 52, z0: 0, z1: 16, z2: 64, h: 3.0, edge: 5 },
  ];
  // Iconic Shibuya 109 curved cylindrical neon corner tower + glazed pedestrian skywalk + glowing Yokocho izakaya alley arch!
  s.landmarks.push({ kind: 'shibuya109', x: -48, z: -46 });
  s.skywalks.push({ x: 0, z: -4, span: 44, yaw: 0 });
  s.arches.push({ x: 34, z: -18, w: 16, col: 0, yaw: Q90 });
  s.arches.push({ x: -34, z: 22, w: 16, col: 1, yaw: Q90 });

  // Drop-in #1 (Upper Metro Concourse -> South): launches right onto Battleship brutalist concrete double-kink & Metro rail!
  const topRamp = H.dropIn(-1.2, 42, 0, { h: 3.6, len: 15, w: 7.2, deck: 3.5 });
  H.slide('kink', -2.6, 16, 16, { kinks: 2, subway: 1, stairs: 1, w: .12, h0: .92, h1: .82, ramp: 1, rampW: .95, entry: .98 });
  H.slide('kink', 0, 16, 16, { kinks: 2, battleship: true, w: .96, h0: .72, h1: .46, ramp: 1, rampW: 1.0, entry: .78 });

  // Drop-in #2 (West Shibuya Scramble Square -> East): launches across the zebra crosswalks onto the iconic Shibuya C-Rail & LED Planter!
  const cRamp = H.dropIn(-38, -24, Q90, { h: 4.8, len: 16, w: 5.2, deck: 3.5 });
  H.guardrail('curve', -10, -24, 19, { bend: -62, h0: .60, entry: .74 }, Q90); // Shibuya C-Rail!
  H.planter(-12, -33, 16, Q90);
  H.add('wallride', 24, -30, { h: 2.9, ang: 60, len: 12 }, 0);
  H.planter(14, 34, 14, 0);
  H.bench(-16, 22, 0);

  // Shibuya Scramble wet asphalt intersection + iconic multi-direction white zebra crosswalks + granite station concourse
  s.plates.push(
    { x: 0, z: 38, w: 80, d: 44, kind: 'gran', h: .04, col: [.78, .80, .84] },
    { x: 0, z: -20, w: 86, d: 44, kind: 'asphalt', h: .03 },
    { x: -16, z: -20, w: 12, d: 7, kind: 'asphalt', h: .035, crosswalk: true },
    { x: 14, z: -20, w: 12, d: 7, kind: 'asphalt', h: .035, crosswalk: true },
    { x: 0, z: -34, w: 16, d: 7, kind: 'asphalt', h: .035, crosswalk: true, yaw: .35 },
  );
  s.cars.push(
    { x: -24, z: -38, yaw: Q90, taxi: true }, { x: -12, z: -38, yaw: Q90, van: true },
    { x: 18, z: -38, yaw: -Q90 }, { x: 28, z: -38, yaw: -Q90, van: true },
  );
  // Real Shibuya deck & stair plaza: overhead skywalk, Shibuya 109 tower, and 5 varied-height spaced Tokyo buildings with open intersection street gaps
  s.blocks.push(
    { x: -50, z: 32, w: 17, d: 22, h: 32, row: 0, yaw: 0, face: 1 },
    { x: 50, z: 34, w: 17, d: 22, h: 26, row: 0, yaw: 0, face: -1 },
    { x: 50, z: -12, w: 17, d: 20, h: 36, row: 0, yaw: 0, face: -1 },
    { x: -18, z: 66, w: 18, d: 20, h: 38, row: 0, yaw: Q90, face: -1 },
    { x: 24, z: 66, w: 18, d: 20, h: 28, row: 0, yaw: Q90, face: -1 },
  );
  H.perimeterDress(rnd, { x0: -42, x1: 42, z0: -40, z1: 54 }, 22, .48);

  s.spots = [
    { name: 'Battleship Hubba', ...topRamp(1.2) },
    { name: 'Metro Double-Kink', ...topRamp(-1.4) },
    { name: 'Shibuya C-Rail', ...cRamp(0) },
    { name: 'LED Granite Planter', ...cRamp(-9.5) },
  ];
  // Give LED Granite Planter its own aligned roll-in spot on the wide C-Rail ramp? Better: widen cRamp or place dedicated ramp at z = -10!
  const planRamp = H.dropIn(-38, -33, Q90, { h: 4.5, len: 15, w: 4.2, deck: 3.5 });
  s.spots[3] = { name: 'LED Granite Planter', ...planRamp(0) };
  s.spawn = { ...s.spots[0] };
  s.menuSpot = { x: 9, z: -8, h: -.5 };
}

// ------------------------------------------------------------------ 10. QUEBEC BRIDGE (Vieux-Québec, Canada)
function buildQuebecBridge(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s);
  // Real Vieux-Québec winter street spot: upper rampart cobblestone terrace (+3.4m, z >= 14) -> sunken stone passage -> flat Petit-Champlain square (0m, z <= -2)
  s.base.terraces = [
    { kind: 'slopeZ', x0: -46, x1: 46, z0: -2, z1: 14, z2: 60, h: 3.4, edge: 5 },
  ];
  // Towering Château Frontenac rising dramatically above the upper rampart terrace!
  s.landmarks.push({ kind: 'chateauTurret', x: 34, z: 30 });

  // Drop-in #1 (Upper Rampart Street -> South): drops across the iconic Arched Stone Footbridge Rainbow into Petit-Champlain!
  const topRamp = H.dropIn(0, 42, 0, { h: 3.8, len: 15, w: 5.2, deck: 3.5 });
  H.slide('rainbow', 0, 14, 18, { bridgeArch: true, w: .66, h0: .46, rise: 1.85, ramp: 1, rampW: 1.0, entry: .62 }, 0);

  // Drop-in #2 (Lower Petit-Champlain Square, East -> West, clear of the Stone Bridge landing run-out!)
  const sqRamp = H.dropIn(30, -28, -Q90, { h: 4.6, len: 15, w: 5.4, deck: 3.5 });
  H.quay(10, -28, 12, -Q90);
  H.wharfRail('kink', -14, -28, 13, { kinks: 2, h0: 1.05, h1: .44, ramp: 1, entry: 1.15 }, -Q90);
  H.add('wallride', -31, -36, { h: 3.0, ang: 58, len: 12 }, Math.PI);
  H.add('roof', 12, 18, { len: 10, h0: 1.45, w: .62, ramp: 1, entry: 1.6 }, 0);
  H.stairs(-12, 14, -1, 10, .1, 0);
  H.stall(-16, -6, 9, 0);
  H.stall(18, -6, 9, 0);

  // Warm Old Quebec festoon string lights crisscrossing the historic square
  // Historic winter festoon string light anchored along the upper stone townhouse lane
  s.garlands.push({ x: 0, z: 52, w: 42, yaw: 0 });
  // Historic Old Quebec winter cobblestone terraces & iron rampart fencing
  s.plates.push(
    { x: 0, z: 36, w: 56, d: 36, kind: 'pave', h: .04 },
    { x: 0, z: -20, w: 68, d: 38, kind: 'pave', h: .04, curb: true },
  );
  s.fences.push(
    { x: -14, z: 15, len: 14, yaw: Q90, kind: 'iron', h: 1.4 },
    { x: 14, z: 15, len: 14, yaw: Q90, kind: 'iron', h: 1.4 },
  );
  // Real Old Quebec cliff rampart: Château Frontenac on the west cliff, 3 historic stone townhouses hugging the upper lane, and open St. Lawrence winter valley to the east/south
  s.blocks.push(
    { x: -44, z: 36, w: 14, d: 18, h: 11.5, row: 0, yaw: 0, face: 1 },
    { x: -20, z: 60, w: 14, d: 16, h: 12.2, row: 0, yaw: Q90, face: -1 },
    { x: 22, z: 60, w: 14, d: 16, h: 11.0, row: 0, yaw: Q90, face: -1 },
  );
  H.perimeterDress(rnd, { x0: -34, x1: 34, z0: -38, z1: 50 }, 22, .52);

  // Dedicated secondary drop-ins on the upper terrace for the Old-Town Stairset & Bistro Roof!
  const stRamp = H.dropIn(-12, 40, 0, { h: 3.4, len: 14, w: 4.2, deck: 3.5 });
  const roofRamp = H.dropIn(12, 44, 0, { h: 4.2, len: 15, w: 4.2, deck: 3.5 });
  s.spots = [
    { name: 'Stone Bridge Rainbow', ...topRamp(0) },
    { name: 'Granite Quay & Kinks (West)', ...sqRamp(0) },
    { name: 'Old-Town Stairset', ...stRamp(0) },
    { name: 'Bistro Roof Ridge', ...roofRamp(0) },
  ];
  s.spawn = { ...s.spots[0] };
  s.menuSpot = { x: 8, z: -8, h: -.5 };
}

const BUILDERS = {
  'el-toro': buildElToro,
  'brooklyn-banks': buildBrooklynBanks,
  'love-park': buildLovePark,
  'macba': buildMacba,
  'hollywood-high': buildHollywoodHigh,
  'carlsbad': buildCarlsbad,
  'emb': buildEmb,
  'oslo-kink': buildOsloKink,
  'shibuya-battleship': buildShibuyaBattleship,
  'quebec-bridge': buildQuebecBridge,
};

// Lay hand-shovelled packed-snow landing pads and run-in snow carpets across every urban spot's features
// so riders take off from and land on bright packed snow above the concrete/brick/granite plazas.
function dressSnowLandings(s) {
  const src = s.features.slice();
  const fountains = (s.landmarks || []).filter(L => L.kind === 'loveFountain' || L.kind === 'vaillancourt');
  const worldOf = (f, u, v) => {
    const c = Math.cos(f.r || 0), sn = Math.sin(f.r || 0);
    return [f.x + u * c + v * sn, f.z + u * sn - v * c];
  };
  const nearFountain = (x, z, r) => fountains.some(L => Math.hypot(x - L.x, z - L.z) < (L.kind === 'loveFountain' ? 7.2 : 6.2) + r);
  const addPad = (x, z, r, w, len, h = .18) => {
    const c = Math.cos(r || 0), sn = Math.sin(r || 0);
    // Trim start forward if it would overlap a fountain basin (e.g. LOVE Park fountain gap launches over (0,0))
    let vStart = 0;
    while (vStart < len - 5 && nearFountain(x + (vStart + 2.5) * sn, z - (vStart + 2.5) * c, w * .28)) vStart += 2.5;
    const rem = len - vStart;
    if (rem < 5) return;
    const px = x + vStart * sn, pz = z - vStart * c;
    // Also trim end if the far end reaches into a fountain
    let keep = rem;
    while (keep > 5 && nearFountain(px + (keep - 2) * sn, pz - (keep - 2) * c, w * .28)) keep -= 2.5;
    if (keep < 5) return;
    s.features.push({ t: 'snowpad', x: +px.toFixed(2), z: +pz.toFixed(2), r: r || 0, p: { w: +w.toFixed(1), len: +keep.toFixed(1), h } });
  };

  for (const f of src) {
    const p = f.p || {}, r = f.r || 0;
    if (f.t === 'dropin') {
      // Overlap the transition before it sinks below the pavement and
      // leave room for the feathered leading edge of the snow.
      const v0 = (p.deck || 3.5) + (p.len || 16) - 4.2;
      const [x, z] = worldOf(f, 0, v0);
      addPad(x, z, r, Math.max(5.2, (p.w || 4.6) + 1.4), 12.9, .15);
    } else if (f.t === 'curve') {
      const n = 20, a = (p.bend || 45) * Math.PI / 180;
      let u = 0, v = 0;
      for (let i = 1; i <= n; i++) {
        const t = ((i - .5) / n) ** 1.5 * a;
        u += Math.sin(t) * (p.len || 12) / n;
        v += Math.cos(t) * (p.len || 12) / n;
      }
      const er = r + a;
      const [x, z] = worldOf(f, u, v);
      addPad(x + .4 * Math.sin(er), z - .4 * Math.cos(er), er, 7.6, 14, .18);
    } else if (f.t === 'lip' || f.t === 'kicker' || f.t === 'stepup' || f.t === 'hip') {
      const th = (p.ang || 32) * Math.PI / 180;
      const lipL = (p.h || 1.4) / Math.max(.08, 1 - Math.cos(th)) * Math.sin(th);
      const startV = f.t === 'lip' ? lipL + 3.0 : lipL + (p.gap || p.len || 8) + 2.0;
      const [x, z] = worldOf(f, 0, startV);
      addPad(x, z, r, Math.max(9.5, (p.w || 4) + 5.5), 18, .20);
    } else if (f.t === 'wallride') {
      const [x, z] = worldOf(f, -3.5, -4);
      addPad(x, z, r, 6.4, (p.len || 10) + 9, .16);
    } else if (f.t === 'rail' || f.t === 'box' || f.t === 'kink' || f.t === 'rainbow' || f.t === 'cannon' || f.t === 'roof' || f.t === 'table') {
      const len = p.len || 6;
      const bigStair = !!(p.eltoro || p.hollywood16 || p.multiStair || p.battleship);
      const w = bigStair ? 13.5 : Math.max(6.8, (p.w || .8) + 5.8);
      const padLen = bigStair ? 19 : 14.5;
      const [x, z] = worldOf(f, 0, len + .4);
      addPad(x, z, r, w, padLen, bigStair ? .20 : .18);
    }
  }
}

// Where the street lamps of a spot have their light: [out along the arm, height, colour]. The lamps themselves are built in src/render/parks.js (streetLamp).
const LANTERN = [-.95, 4.92, [9.4, 5.6, 2.2]], GLOBES = [0, 5.62, [9.2, 6.6, 3.7]], SHOEBOX = [-1.45, 5.80, [8.8, 7.7, 6.0]], COBRA = [-2.3, 6.02, [9.2, 4.6, 1.5]];
const HEADS = { 'tokyo-shibuya': [0, 5.10, [9.2, 6.4, 3.6]], 'quebec-old': LANTERN, 'oslo-nordic': LANTERN, 'artdeco-school': GLOBES, 'philly-civic': GLOBES, 'sf-emb': GLOBES, 'barcelona-macba': SHOEBOX, 'socal-school': SHOEBOX, 'carlsbad-campus': SHOEBOX };
export function lampHeads(s) {
  const [out, h, col] = HEADS[s.theme] || COBRA;
  return (s.posts || []).filter(p => !['planter', 'trestle', 'support'].includes(p[4])).map(([x, z, , , , yaw]) => {
    const u = out * (yaw ? 1 : Math.sign(x) || 1), a = yaw || 0;
    return { x: x + u * Math.cos(a), z: z + u * Math.sin(a), h, col };
  });
}
// The way a work light shines: level and forward along its yaw, tipped down on to the snow. Street lamps shine all round.
export const TILT = { flood: .30, deck: .32 }, TURN = { flood: 0, deck: -.72 };
export function aimOf(L) {
  if (!(L.kind in TILT)) return null;
  const a = (L.yaw || 0) + TURN[L.kind], p = TILT[L.kind];
  return [Math.sin(a) * Math.cos(p), -Math.sin(p), -Math.cos(a) * Math.cos(p)];
}

// Build realistic street-snowboarding night lighting (portable halogen tripod work-lights raking across the signature stairs/landing + warm amber perimeter streetlights) and crew props.
function buildSpotLights(s, night) {
  const sp0 = s.spots[0] || { x: 0, z: 32, h: 0 };
  const fx = Math.sin(sp0.h || 0), fz = -Math.cos(sp0.h || 0);
  const rx = -fz, rz = fx;
  const ramp = s.features.find(f => f.t === 'dropin');
  const shovelOffset = ramp.p.w * .5 + 1.2;
  // Crew touches (snow shovel stuck in snowbank + filmer standing cleanly off to the side of the landing)
  s.crew.push(
    { kind: 'shovel', x: +(ramp.x + rx * shovelOffset + fx * 17).toFixed(1), z: +(ramp.z + rz * shovelOffset + fz * 17).toFixed(1), yaw: .4 },
    { kind: 'filmer', x: +(rx * 11.5 - fx * 4).toFixed(1), z: +(rz * 11.5 - fz * 4).toFixed(1), yaw: Math.atan2(-rx, rz) },
  );
  if (!night) return;
  // 3 blazing portable halogen/LED generator tripod work-lights raking across the main stairs/rail, landing snowpad, and run-in!
  const cool = [18.5, 19.2, 21.0], neutral = [17.5, 17.0, 15.8], amber = [9.2, 4.6, 1.5];
  const safeSpot = (x, z, dx, dz) => {
    const blocked = (px, pz) => s.features.some(f => {
      if (f.t === 'snowpad') return false;
      const c = Math.cos(f.r || 0), sn = Math.sin(f.r || 0);
      const u = (px - f.x) * c + (pz - f.z) * sn, v = (px - f.x) * sn - (pz - f.z) * c;
      const hw = ((f.p?.w || 2) * .5) + 2.4, len = (f.p?.len || 10) + (f.p?.deck || 0) + 2.2;
      return Math.abs(u) < hw && v > -2.4 && v < len;
    });
    for (let k = 0; k < 5; k++) {
      const px = x + dx * k * 2.5, pz = z + dz * k * 2.5;
      if (!blocked(px, pz)) return [+px.toFixed(1), +pz.toFixed(1)];
    }
    return [+x.toFixed(1), +z.toFixed(1)];
  };
  const [f1x, f1z] = safeSpot(rx * 10.5 + fx * 2, rz * 10.5 + fz * 2, rx, rz);
  const [f2x, f2z] = safeSpot(-rx * 11.5 - fx * 9, -rz * 11.5 - fz * 9, -rx, -rz);
  const [f3x, f3z] = safeSpot(sp0.x + rx * 9.0 + fx * 12, sp0.z + rz * 9.0 + fz * 12, rx, rz);
  s.lights.push(
    { kind: 'flood', x: f1x, z: f1z, h: 3.5, r: 25, col: cool,    yaw: Math.atan2(-rx, rz) },
    { kind: 'flood', x: f2x, z: f2z, h: 3.6, r: 27, col: neutral, yaw: Math.atan2(rx, -rz) },
    { kind: 'flood', x: f3x, z: f3z, h: 3.4, r: 23, col: cool,    yaw: Math.atan2(-rx, rz) },
  );
  // The street lamps round the place light its edges (lampHeads). Where a corner has none, a glow comes from out of sight.
  const heads = lampHeads(s);
  for (const [x, z, r] of [[-30, 26, 30], [30, 24, 30], [0, -32, 32]])
    if (!heads.some(q => Math.hypot(q.x - x, q.z - z) < 24)) s.lights.push({ kind: 'pole', x, z, h: 6.2, r, col: amber });
  // A small lamp on each rear scaffold upright picks up the jacket and
  // board at the start, including the lines away from the main floods.
  for (const f of s.features) if (f.t === 'dropin') {
    const u = f.p.w / 2 + .26, yaw = f.r || 0;
    s.lights.push({ kind: 'deck', x: f.x + u * Math.cos(yaw), z: f.z + u * Math.sin(yaw),
      h: f.p.h + 2.65, r: 19, col: [3.6, 3.85, 4.2], yaw });
  }
}

export function parkSpec(p, night = !!p.night) {
  const loc = key(p, night);
  const s = {
    v: 1, id: 'park-' + p.id, park: p.id, theme: p.theme, street: p.street, name: p.name,
    base: { type: 'gen', loc, seed: p.seed, spot: true, elev: p.elev ?? 30, horizon: p.horizon || 'flat-city', terraces: [], steep: 0, grade: 0, bumps: 0, bowl: 0 },
    rough: 0, powder: .22, ice: .03, groom: { width: 0, smooth: 2 }, trees: { density: 0 },
    env: { hour: night ? 22 : 15.2, night, cloud: night ? .12 : .34, haze: night ? .60 : 1.0, snow: night ? .08 : .06, wind: 1.0, seed: p.seed / 100 },
    spawn: { x: 0, z: 42, h: 0 }, menuSpot: { x: 8, z: -6, h: -.5 }, features: [],
    blocks: [], crossings: [], posts: [], tracks: [], skywalks: [], arches: [], garlands: [], landmarks: [],
    plates: [], fences: [], cars: [], sidewalk: [], spots: [], lights: [], crew: []
  };
  BUILDERS[p.id](s, p);
  dressSnowLandings(s);
  buildSpotLights(s, night);
  return s;
}
