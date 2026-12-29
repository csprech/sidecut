// Famous street snowboarding and snow-covered skate spots. The location key carries day/night light to other riders.
import { rng, lerp } from './util.js';

export const PARKS = [
  { id: 'el-toro', name: 'El Toro 20-Stair', line: 'Lake Forest, CA', note: 'The legendary 20-stair with three black handrails and brick hubbas, flowing through a snow-covered SoCal campus.', seed: 41, night: false, street: 16, pitch: 10, theme: 'socal-school' },
  { id: 'brooklyn-banks', name: 'Brooklyn Banks', line: 'New York, NY', note: 'Sweeping red-brick banks under the vaulted Brooklyn Bridge arches, plus the 9-stair, wall-to-rail and Small Banks.', seed: 72, night: false, street: 18, pitch: 10, theme: 'manhattan-bridge' },
  { id: 'love-park', name: 'LOVE Park', line: 'Philadelphia, PA', note: 'Launch the LOVE Fountain Gap over frozen blue ice, grind sweeping granite fountain ledges and link the 4-block steps.', seed: 53, night: false, street: 20, pitch: 9.5, theme: 'philly-civic' },
  { id: 'macba', name: 'MACBA Plaza', line: 'Barcelona', note: 'Session the long low white-granite Big Ledge and MACBA 4-Block drop beside the bright modernist museum facade.', seed: 64, night: false, street: 22, pitch: 9, theme: 'barcelona-macba' },
  { id: 'hollywood-high', name: 'Hollywood High 16', line: 'Los Angeles, CA', note: 'Hit the iconic 16-stair handrails and wide square concrete hubbas, then link the 12-stair and campus quad.', seed: 85, night: false, street: 16, pitch: 10, theme: 'artdeco-school' },
  { id: 'carlsbad', name: 'Carlsbad Gap', line: 'Carlsbad, CA', note: 'Clear the classic wide 11-stair sidewalk gap between brick campus walls, or grind the flanking handrail and brick hubbas.', seed: 91, night: false, street: 16, pitch: 10, theme: 'carlsbad-campus' },
  { id: 'emb', name: 'Embarcadero (EMB)', line: 'San Francisco, CA', note: 'Link the stacked brick-and-concrete EMB manual blocks, Gonz Gap, C-Block ledge and 7-stair waterfront plaza.', seed: 37, night: false, street: 20, pitch: 9.5, theme: 'sf-emb' },
  { id: 'oslo-kink', name: 'Oslo Double-Kink', line: 'Oslo / Helsinki', note: 'Drop into a 3-flight Nordic granite staircase with a continuous double-kink iron handrail, painted gables and harbor quay.', seed: 21, night: true, street: 16, pitch: 11, theme: 'oslo-nordic' },
  { id: 'shibuya-battleship', name: 'Shibuya Battleship', line: 'Tokyo', note: 'Grind the brutalist concrete Battleship double-kink beside the neon metro stairset, Shibuya C-Rail and Yokocho alley.', seed: 48, night: true, street: 20, pitch: 10, theme: 'tokyo-shibuya' },
  { id: 'quebec-bridge', name: 'Quebec Bridge', line: 'Quebec City', note: 'Slide an arched stone footbridge rainbow rail into a steep brick wallride-to-downrail and festoon-lit old-town kinks.', seed: 29, night: true, street: 14, pitch: 11, theme: 'quebec-old' },
];
const key = (p, night) => 'park-' + p.id + (night ? '-night' : '-day');
export const parkKeys = new Map(PARKS.flatMap(p => [false, true].map(night => [key(p, night), { p, night }])));

function spotHelpers(s, p) {
  const grade = Math.tan(p.pitch * Math.PI / 180);
  const add = (t, x, z, params, r = 0) => s.features.push({ t, x, z, p: params, r });
  const slide = (t, x, z, len, extra = {}, r = 0) => add(t, x, z, {
    len, h0: .48, h1: .48, w: t === 'box' ? .86 : .16, ramp: 1,
    entry: (extra.h0 ?? .48) + .16, ...extra
  }, r);
  const jump = (x, z, h, gap, ang = 28, w = 5, r = 0) => add('kicker', x, z, { h, gap, w, ang, land: 14 }, r);
  const lip = (x, z, h, ang = 31, w = 5.6, r = 0) => add('lip', x, z, { h, ang, w }, r);
  const bench = (x, start, r = 0) => slide('box', x, start, 3.2, { bench: true, w: .58, h0: .38, h1: .38 + 3.2 * grade, entry: .48 }, r);
  const stairs = (x, start, dir = Math.sign(x) || -1, len = 7, r = 0) => {
    const rise = .65 * (len / 7);
    slide('rail', x, start, len, { stairs: dir, h0: rise + .81, h1: .81, entry: rise + .96 }, r);
    slide('box', x + dir * 1.96, start, len, { coping: true, w: .32, h0: rise + .34, h1: .34, entry: rise + .48 }, r);
  };
  const subway = (x, start, dir = Math.sign(x) || 1, len = 11) => {
    slide('rail', x, start, len, { subway: dir, stairs: dir, h0: 1.55, h1: .82, entry: 1.70 });
    slide('box', x + dir * 2.1, start, len, { coping: true, w: .36, h0: 1.05, h1: .36, entry: 1.18 });
  };
  const planter = (x, start, len = 12, r = 0) => slide('box', x, start, len, { planterBox: true, w: 1.18, h0: .54, h1: .54, entry: .68 }, r);
  const guardrail = (t, x, start, len, extra = {}, r = 0) => slide(t, x, start, len, { guardrail: true, w: .14, h0: .68, h1: .68, entry: .82, ...extra }, r);
  const container = (x, start, len = 14, extra = {}, r = 0) => slide('box', x, start, len, { container: true, w: 2.38, h0: .82, h1: 1.04, entry: .98, ...extra }, r);
  const dock = (x, start, len = 18, dir = 1, r = 0) => slide('box', x, start, len, { dock: dir, w: 2.45, h0: .78, h1: .78, entry: .94 }, r);
  const jersey = (t, x, start, len = 14, extra = {}, r = 0) => slide(t, x, start, len, { jersey: true, w: .34, h0: .74, h1: .74, entry: .86, ...extra }, r);
  const dumpster = (x, start, r = 0) => slide('box', x, start, 5.2, { dumpster: true, w: 1.65, h0: .82, h1: 1.12, entry: .96 }, r);
  const stall = (x, start, len = 8.5, r = 0) => slide('box', x, start, len, { stall: true, w: 1.55, h0: .88, h1: .88, entry: 1.02 }, r);
  const quay = (x, start, len = 16, r = 0) => slide('box', x, start, len, { quay: true, w: .74, h0: .56, h1: .56, entry: .7 }, r);
  const wharfRail = (t, x, start, len = 14, extra = {}, r = 0) => slide(t, x, start, len, { wharfRail: true, w: .16, h0: .64, h1: .64, entry: .78, ...extra }, r);

  // ---- Signature Famous Spot Assemblies ----
  const elToro = (x, start) => {
    const len = 13, rise = 1.85;
    slide('rail', x, start, len, { eltoro: true, stairSpan: [-4.2, 4.2], w: .11, h0: rise + .82, h1: .82, entry: rise + .96 });
    for (const u of [-2.7, 2.7]) slide('rail', x + u, start, len, { eltoroRail: true, w: .11, h0: rise + .82, h1: .82, entry: rise + .96 });
    for (const u of [-4.6, 4.6]) slide('box', x + u, start, len, { coping: true, eltoroWall: true, w: .52, h0: rise + .42, h1: .42, entry: rise + .56 });
    s.landmarks.push({ kind: 'eltoro', x, z: start });
  };
  const hollywood16 = (x, start) => {
    // Legendary Hollywood High 16-Stair: twin handrails + twin wide square concrete hubbas!
    const len = 11.5, rise = 1.55;
    slide('rail', x - 1.5, start, len, { hollywood16: true, stairSpan: [-2.4, 5.4], w: .11, h0: rise + .78, h1: .78, entry: rise + .92 });
    slide('rail', x + 1.5, start, len, { eltoroRail: true, w: .11, h0: rise + .78, h1: .78, entry: rise + .92 });
    for (const u of [-4.3, 4.3]) slide('box', x + u, start, len, { coping: true, hollywoodHubba: true, w: .92, h0: rise + .46, h1: .46, entry: rise + .60 });
    s.landmarks.push({ kind: 'hollywoodWall', x, z: start });
  };
  const carlsbadGap = (x, start) => {
    // Classic Carlsbad Gap: wide snow terrace launching cleanly over an 11-stair sidewalk gap between tan-brick walls!
    lip(x, start + 14, 1.85, 30, 5.4);
    s.landmarks.push({ kind: 'carlsbadWalls', x, z: start });
    slide('rail', x - 4.6, start + 4, 9, { stairs: -1, h0: 1.55, h1: .76, entry: 1.66 });
    slide('box', x - 6.6, start + 4, 9, { coping: true, eltoroWall: true, w: .5, h0: 1.12, h1: .38, entry: 1.24 });
    slide('box', x + 5.2, start + 4, 10, { coping: true, eltoroWall: true, w: .55, h0: 1.05, h1: .38, entry: 1.18 });
  };
  const osloKink = (x, start) => {
    const len = 18, rise = 1.65;
    slide('kink', x, start, len, { multiStair: true, kinks: 2, stairSpan: [-2.4, 2.4], w: .11, h0: rise + .78, h1: .78, entry: rise + .92 });
    for (const u of [-2.85, 2.85]) slide('kink', x + u, start, len, { coping: true, kinks: 2, w: .44, h0: rise + .40, h1: .40, entry: rise + .54 });
  };
  const battleship = (x, start, dir = 1) => {
    const len = 16;
    slide('kink', x, start, len, { kinks: 2, subway: dir, stairs: dir, w: .12, h0: 1.55, h1: .78, entry: 1.68 });
    slide('kink', x + dir * 2.6, start, len, { kinks: 2, battleship: true, w: .92, h0: 1.38, h1: .42, entry: 1.50 });
  };
  const macba = (x, start, r = 0) => {
    slide('box', x - 3.6, start, 24, { macba: true, w: .88, h0: .52, h1: .52, entry: .64 }, r);
    slide('box', x + 4.4, start - 6, 9.5, { macba: true, macba4: true, w: 2.1, h0: 1.05, h1: .42, entry: 1.15 }, r);
  };
  const embBlocks = (x, start) => {
    slide('box', x - 3.2, start, 12, { emb: true, w: 1.65, h0: .48, h1: .48, entry: .58 });
    slide('box', x, start - 10, 13, { emb: true, w: 1.85, h0: .78, h1: .78, entry: .90 });
    slide('box', x + 3.2, start - 20, 12, { emb: true, w: 1.65, h0: .56, h1: .56, entry: .68 });
  };
  const loveLedge = (x, start, len = 22, r = 0) => slide('box', x, start, len, { loveLedge: true, w: .96, h0: .56, h1: .56, entry: .68 }, r);
  const bridgeArch = (x, start, len = 18) => slide('rainbow', x, start, len, { bridgeArch: true, w: .62, h0: .45, rise: 1.85, entry: .62 });

  const rowBlocks = (xEdge, dir, zTop, zBot, width, n, hFn, row, extra = {}) => {
    const span = zTop - zBot;
    if (span < 8) return;
    const count = Math.max(1, n), d = span / count;
    for (let j = 0; j < count; j++) {
      const w = width - (extra.jitter || 0) * (extra.rnd ? extra.rnd() : 0);
      const x = xEdge + dir * (w / 2);
      s.blocks.push({ x, z: zTop - d * (j + .5), w, d: d - .65, h: hFn(), row, ...extra.props });
    }
  };
  // Frame an open plaza/campus corridor along z ∈ [zEnd, 992] with surrounding buildings & street lamps.
  const frameDistrict = (rnd, zones, hNear, hBack, extra = {}) => {
    for (const z of zones) {
      const { top, bot, hw, gap = 18, yard, sideGable, wharf, noPosts } = z, end = bot + gap;
      for (const side of [-1, 1]) {
        rowBlocks(side * hw, side, top, end, extra.w0 || 18, Math.max(2, Math.round((top - end) / (extra.d0 || 16))), hNear, 0, { jitter: 1.8, rnd, props: { yard, sideGable, wharf } });
        rowBlocks(side * (hw + (extra.w0 || 18) + 14), side, top, end, 24, Math.max(2, Math.round((top - end) / 22)), hBack, 1, { jitter: 2.2, rnd });
        rowBlocks(side * (hw + (extra.w0 || 18) + 50), side, top, end, 26, Math.max(2, Math.round((top - end) / 26)), hBack, 2, { jitter: 2.4, rnd });
      }
      if (!noPosts) for (let q = top - 12; q > end + 8; q -= 28) for (const side of [-1, 1]) {
        const px = side * (hw - 1.1);
        if (!s.features.some(f => Math.abs(f.x - px) < 3.5 && q < f.z + 4 && q > f.z - (f.p.len || 10) - 4)) {
          s.posts.push([px, q, 6, .088]);
        }
      }
    }
  };
  return {
    grade, add, slide, jump, lip, bench, stairs, subway, planter, guardrail, container, dock, jersey, dumpster, stall, quay, wharfRail,
    elToro, hollywood16, carlsbadGap, osloKink, battleship, macba, embBlocks, loveLedge, bridgeArch, rowBlocks, frameDistrict
  };
}

function addSidewalk(s, rnd, halfAt) {
  s.sidewalk = [];
  const cali = s.theme === 'socal-school' || s.theme === 'artdeco-school' || s.theme === 'carlsbad-campus' || s.theme === 'sf-emb';
  for (const side of [-1, 1]) for (let z = 974; z > -860; z -= (cali ? 15 : 18) + rnd() * (cali ? 7 : 10)) {
    const hw = halfAt(z), x = (hw - 1.45) * side;
    if (s.posts.some(([u, v]) => Math.abs(x - u) < 1.5 && Math.abs(z - v) < 2.6)) continue;
    if (s.features.some(f => Math.abs(f.x - x) < 3.6 && z < f.z + 6 && z > f.z - (f.p.len || 12) - 5)) continue;
    if (s.blocks.some(b => Math.abs(b.x - x) < b.w / 2 + 1.2 && Math.abs(b.z - z) < b.d / 2 + 1.2)) continue;
    if (!s.blocks.some(b => b.row < 2 && Math.abs(b.z - z) < b.d * .55 && Math.abs(Math.abs(b.x - x) - b.w / 2) < 5)) continue;
    const tree = rnd() < (cali ? .74 : .52);
    s.sidewalk.push({ x, z, tree, side });
    if (tree) s.posts.push([x, z, 3, .37, 'planter']);
  }
}

// ------------------------------------------------------------------ 1. EL TORO 20-STAIR
function buildElToro(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s, p);
  const hSchool = () => 6.8 + rnd() * 2.8, hBack = () => 8.5 + rnd() * 3.8;
  const zones = [
    { top: 992, bot: 850, hw: 24, gap: 20 },
    { top: 850, bot: 690, hw: 28, gap: 22 },
    { top: 690, bot: 530, hw: 24, gap: 20 },
    { top: 530, bot: 360, hw: 30, gap: 22, yard: true },
    { top: 360, bot: 190, hw: 24, gap: 20 },
    { top: 190, bot: 20, hw: 28, gap: 22 },
    { top: 20, bot: -150, hw: 24, gap: 20 },
    { top: -150, bot: -330, hw: 28, gap: 22 },
    { top: -330, bot: -510, hw: 24, gap: 20 },
    { top: -510, bot: -700, hw: 28, gap: 22 },
    { top: -700, bot: -900, hw: 24, gap: 20 },
  ];
  H.frameDistrict(rnd, zones, hSchool, hBack, { w0: 16, d0: 22 });

  // Main feature right from spawn: El Toro 20-Stair!
  H.elToro(0, 944);
  H.bench(-14, 954); H.bench(14, 954);
  H.planter(-13, 922, 16); H.planter(13, 922, 16);
  // Lower campus quad flow
  H.stairs(-7, 892, -1, 10);
  H.stairs(7, 892, 1, 10);
  H.jersey('curve', 0, 840, 22, { bend: 18, h0: .68 });
  H.add('wallride', -20, 800, { h: 2.9, ang: 58, len: 12 }, Math.PI);
  H.dock(21, 792, 24, 1);
  H.elToro(0, 742);
  // Campus parking & repeating quad lines further down
  for (let z = 650, i = 0; z > -860; z -= 155, i++) {
    const flip = i % 2 ? -1 : 1;
    if (i % 3 === 0) {
      H.elToro(flip * 4, z);
      H.bench(-flip * 15, z + 6);
    } else if (i % 3 === 1) {
      H.dock(-flip * 18, z, 24, -flip);
      H.container(flip * 8, z - 8, 18, { h0: .88, h1: 1.1 }, -flip * .1);
      H.jersey('kink', -flip * 6, z - 46, 20, { h0: .84, h1: .44 });
    } else {
      H.stairs(-8, z, -1, 9);
      H.stairs(8, z - 12, 1, 9);
      H.planter(0, z - 36, 18);
      H.add('wallride', flip * 19, z - 48, { h: 2.8, ang: 60, len: 11 }, flip > 0 ? 0 : Math.PI);
    }
  }
  s.spots = [
    { name: 'El Toro Center Rail', x: 0, z: 978, h: 0 },
    { name: 'El Toro Left Rail', x: -2.7, z: 978, h: 0 },
    { name: 'El Toro Right Rail', x: 2.7, z: 978, h: 0 },
    { name: 'Brick Cheek Hubba', x: -4.6, z: 978, h: 0 },
    { name: 'Lower Campus Quad', x: 0, z: 866, h: 0 },
  ];
  addSidewalk(s, rnd, () => 24);
}

// ------------------------------------------------------------------ 2. BROOKLYN BANKS
function buildBrooklynBanks(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s, p);
  const hLoft = () => 15 + rnd() * 18, hWare = () => 13 + rnd() * 14;
  const zones = [];
  for (let z = 992, i = 0; z > -900; z -= 140, i++) {
    zones.push({ top: z, bot: z - 140, hw: i % 2 === 0 ? 22 : 30, gap: 20, yard: i % 2 === 1 });
  }
  H.frameDistrict(rnd, zones, hLoft, hWare, { w0: 20, d0: 18 });
  // Monumental vaulted Brooklyn Bridge brick arches & iconic granite suspension tower over Big Banks!
  s.landmarks.push({ kind: 'bridgeTower', x: -34, z: 922 });
  s.landmarks.push({ kind: 'bridgeTower', x: 34, z: 644 });
  for (const az of [948, 904, 860, 670, 626, 390, 346, 110, -170, -450]) {
    s.landmarks.push({ kind: 'bridgeArches', x: 0, z: az, w: 26 });
  }
  s.crossings.push(840, 560, 280, 0, -280, -560);
  // Big Banks opening (right from spawn!)
  H.add('wallride', -12.5, 956, { h: 3.1, ang: 58, len: 14 }, Math.PI);
  H.add('wallride', 12.5, 956, { h: 3.1, ang: 58, len: 14 }, 0);
  H.stairs(0, 952, 1, 9);
  H.jersey('rail', -5.5, 926, 20, { h0: .58, h1: .58 });
  H.add('wallride', -12.5, 910, { h: 3.0, ang: 58, len: 13 }, Math.PI);
  H.add('wallride', 12.5, 910, { h: 3.0, ang: 58, len: 13 }, 0);
  H.add('hip', 0, 886, { h: 2.3, ang: 34, w: 6, len: 16, land: 26 });
  H.bench(-8, 868); H.bench(8, 868);
  // Small Banks + under-bridge yards continuing down
  for (let z = 824, i = 0; z > -860; z -= 140, i++) {
    const flip = i % 2 ? -1 : 1;
    if (i % 2 === 0) {
      // Open industrial under-bridge yard with shipping containers, docks & dumpsters
      H.container(-flip * 9, z, 18, { h0: .9, h1: 1.12 }, flip * .1);
      H.container(flip * 10, z - 12, 18, { h0: .86, h1: 1.06 }, -flip * .12);
      H.dock(-24, z - 8, 26, -1);
      H.dock(24, z - 14, 26, 1);
      H.dumpster(0, z - 44, flip * .15);
      H.jersey('kink', flip * 12, z - 56, 22, { h0: .85, h1: .45 });
      H.add('wallride', -flip * 22, z - 62, { h: 3.0, ang: 58, len: 12 }, flip < 0 ? 0 : Math.PI);
    } else {
      // Vaulted Brooklyn Banks brick section
      H.add('wallride', -12.5, z, { h: 3.1, ang: 58, len: 14 }, Math.PI);
      H.add('wallride', 12.5, z - 18, { h: 3.1, ang: 58, len: 14 }, 0);
      H.stairs(flip * 4, z - 4, flip, 9);
      H.jersey('curve', -flip * 4, z - 36, 20, { bend: flip * 20, h0: .66 });
      H.add('hip', 0, z - 68, { h: 2.3, ang: 34, w: 6, len: 16, land: 26 });
    }
  }
  s.spots = [
    { name: 'Big Banks & 9-Stair', x: 0, z: 978, h: 0 },
    { name: 'Left Brick Bank', x: -11.5, z: 978, h: 0 },
    { name: 'Right Brick Bank', x: 11.5, z: 978, h: 0 },
    { name: 'Under-Bridge Freight Yard', x: 0, z: 846, h: 0 },
    { name: 'Small Banks Arches', x: 0, z: 702, h: 0 },
  ];
  addSidewalk(s, rnd, () => 22);
}

// ------------------------------------------------------------------ 3. LOVE PARK
function buildLovePark(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s, p);
  const hCity = () => 18 + rnd() * 24, hBack = () => 24 + rnd() * 34;
  const zones = [];
  for (let z = 992, i = 0; z > -900; z -= 148, i++) {
    zones.push({ top: z, bot: z - 148, hw: i % 2 === 0 ? 28 : 22, gap: 22 });
  }
  H.frameDistrict(rnd, zones, hCity, hBack, { w0: 20, d0: 20 });
  // Iconic red LOVE sculpture & Philadelphia City Hall clocktower flanking JFK Plaza!
  s.landmarks.push({ kind: 'loveStatue', x: -16.5, z: 944 });
  s.landmarks.push({ kind: 'phillyHall', x: 38, z: 860 });
  s.landmarks.push({ kind: 'loveStatue', x: 16.5, z: 642 });

  // Opening right at spawn: LOVE Park Frozen Fountain Gap + sweeping granite ledges!
  H.lip(0, 956, 1.85, 31, 5.8);
  s.landmarks.push({ kind: 'loveFountain', x: 0, z: 942 });
  H.loveLedge(-10.5, 958, 24, -.06);
  H.loveLedge(10.5, 958, 24, .06);
  H.loveLedge(-18, 922, 18);
  H.loveLedge(18, 922, 18);
  // Lower LOVE 4-block steps & terraced granite plaza
  H.stairs(-5, 902, -1, 8);
  H.stairs(5, 902, 1, 8);
  H.loveLedge(0, 872, 22);
  for (let z = 816, i = 0; z > -860; z -= 148, i++) {
    const flip = i % 2 ? -1 : 1;
    if (i % 2 === 0) {
      H.loveLedge(-11, z, 22, -.05);
      H.loveLedge(11, z - 8, 22, .05);
      H.guardrail('kink', 0, z - 24, 22, { h0: .82, h1: .44 });
      H.stairs(flip * 9, z - 60, flip, 8);
      H.bench(-flip * 9, z - 66);
      H.loveLedge(0, z - 82, 20);
    } else {
      // Repeat lower frozen fountain terrace!
      H.lip(0, z - 12, 1.85, 31, 5.8);
      s.landmarks.push({ kind: 'loveFountain', x: 0, z: z - 26 });
      H.loveLedge(-10.5, z - 10, 22, -.06);
      H.loveLedge(10.5, z - 10, 22, .06);
      H.stairs(-7, z - 66, -1, 8);
      H.stairs(7, z - 66, 1, 8);
    }
  }
  s.spots = [
    { name: 'LOVE Fountain Gap', x: 0, z: 978, h: 0 },
    { name: 'Left Granite Ledge', x: -10.5, z: 978, h: 0 },
    { name: 'Right Granite Ledge', x: 10.5, z: 978, h: 0 },
    { name: 'Fountain Steps', x: -5, z: 924, h: 0 },
    { name: 'Lower Granite Plaza', x: 0, z: 834, h: 0 },
  ];
  addSidewalk(s, rnd, () => 26);
}

// ------------------------------------------------------------------ 4. MACBA PLAZA
function buildMacba(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s, p);
  const hOld = () => 13 + rnd() * 5, hBack = () => 15 + rnd() * 6;
  const zones = [];
  for (let z = 992, i = 0; z > -900; z -= 136, i++) {
    zones.push({ top: z, bot: z - 136, hw: i % 2 === 0 ? 28 : 22, gap: 18 });
  }
  H.frameDistrict(rnd, zones, hOld, hBack, { w0: 18, d0: 15 });
  for (let z = 948; z > -860; z -= 272) {
    s.landmarks.push({ kind: 'macbaMuseum', x: 26, z });
    s.landmarks.push({ kind: 'conventArch', x: -27, z: z - 10 });
  }

  // Opening right at spawn: MACBA Big Ledge + MACBA 4-Block + Museum Flat-Bar!
  H.macba(0, 954);
  H.guardrail('rail', -12, 952, 20, { h0: .52, h1: .52 });
  H.bench(14, 948);
  H.slide('box', 0, 916, 18, { macba: true, w: 1.1, h0: .62, h1: .62, entry: .74 });
  H.guardrail('curve', -11, 902, 20, { bend: 24, h0: .54 });
  H.slide('box', 11, 896, 18, { macba: true, w: .9, h0: .55, h1: .55, entry: .68 });

  for (let z = 836, i = 0; z > -860; z -= 136, i++) {
    const flip = i % 2 ? -1 : 1;
    if (i % 2 === 0) {
      H.slide('box', -flip * 8, z, 20, { macba: true, w: .9, h0: .52, h1: .52, entry: .64 });
      H.guardrail('kink', flip * 6, z - 8, 22, { h0: .78, h1: .40 });
      H.stairs(-flip * 10, z - 44, -flip, 8);
      H.add('roller', 0, z - 56, { h: .85, w: 6, len: 11, n: 3 });
      H.slide('box', flip * 10, z - 66, 18, { macba: true, w: .9, h0: .54, h1: .54, entry: .66 });
    } else {
      H.macba(0, z - 8);
      H.guardrail('curve', -13, z - 20, 20, { bend: 26, h0: .54 });
      H.slide('box', 0, z - 56, 20, { macba: true, w: 1.0, h0: .60, h1: .60, entry: .72 });
    }
  }
  s.spots = [
    { name: 'MACBA Big Ledge', x: -3.6, z: 978, h: 0 },
    { name: 'MACBA 4-Block', x: 4.4, z: 978, h: 0 },
    { name: 'Museum Flat-Bar', x: -12, z: 978, h: 0 },
    { name: 'Plaza Curve & Ledge', x: 0, z: 932, h: 0 },
    { name: 'Lower Museum Square', x: 0, z: 716, h: 0 },
  ];
  addSidewalk(s, rnd, () => 24);
}

// ------------------------------------------------------------------ 5. HOLLYWOOD HIGH 16
function buildHollywoodHigh(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s, p);
  const hSchool = () => 9.5 + rnd() * 3.5, hBack = () => 12 + rnd() * 6;
  const zones = [];
  for (let z = 992, i = 0; z > -900; z -= 142, i++) {
    zones.push({ top: z, bot: z - 142, hw: i % 2 === 0 ? 24 : 28, gap: 20 });
  }
  H.frameDistrict(rnd, zones, hSchool, hBack, { w0: 18, d0: 20 });

  // Opening right at spawn: Hollywood High 16-Stair (twin handrails + twin chunky square concrete hubbas!)
  H.hollywood16(0, 946);
  H.bench(-14, 954); H.bench(14, 954);
  // Iconic Hollywood High 12-Stair & campus locker-wall bank right below!
  H.stairs(-6, 902, -1, 9);
  H.stairs(6, 902, 1, 9);
  H.add('wallride', -16, 872, { h: 2.8, ang: 60, len: 12 }, Math.PI);
  H.planter(12, 870, 18);

  for (let z = 820, i = 0; z > -860; z -= 142, i++) {
    const flip = i % 2 ? -1 : 1;
    if (i % 3 === 0) {
      H.add('table', -8, z, { len: 3.4, w: .95, h0: .75, ramp: 1, entry: .86 });
      H.add('table', 8, z - 12, { len: 3.4, w: .95, h0: .75, ramp: 1, entry: .86 });
      H.jersey('kink', 0, z - 32, 22, { h0: .82, h1: .44 });
      H.stairs(flip * 10, z - 66, flip, 9);
      H.add('wallride', -flip * 18, z - 70, { h: 2.9, ang: 58, len: 12 }, flip < 0 ? 0 : Math.PI);
    } else if (i % 3 === 1) {
      H.hollywood16(0, z - 24);
      H.planter(-15, z - 12, 16);
      H.planter(15, z - 12, 16);
    } else {
      H.planter(-10, z, 20);
      H.planter(10, z, 20);
      H.guardrail('curve', 0, z - 22, 20, { bend: flip * 24, h0: .58 });
      H.stairs(-8, z - 60, -1, 8);
      H.stairs(8, z - 60, 1, 8);
    }
  }
  s.spots = [
    { name: 'Hollywood 16 Rail', x: -1.5, z: 978, h: 0 },
    { name: 'Left Square Hubba', x: -4.3, z: 978, h: 0 },
    { name: 'Right Square Hubba', x: 4.3, z: 978, h: 0 },
    { name: 'Hollywood 12-Stair', x: -6, z: 924, h: 0 },
    { name: 'Campus Quad', x: 0, z: 842, h: 0 },
  ];
  addSidewalk(s, rnd, () => 24);
}

// ------------------------------------------------------------------ 6. CARLSBAD GAP
function buildCarlsbad(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s, p);
  const hSchool = () => 5.8 + rnd() * 2.2, hBack = () => 7 + rnd() * 3;
  const zones = [];
  for (let z = 992, i = 0; z > -900; z -= 142, i++) {
    zones.push({ top: z, bot: z - 142, hw: i % 2 === 0 ? 24 : 28, gap: 24 });
  }
  H.frameDistrict(rnd, zones, hSchool, hBack, { w0: 16, d0: 22 });

  // Opening right at spawn: The legendary Carlsbad Gap (wide 11-stair sidewalk gap between tan-brick walls!)
  H.carlsbadGap(0, 944);
  // Campus brick banks, lunch tables & stair kinks below
  H.add('wallride', -15, 906, { h: 2.8, ang: 58, len: 12 }, Math.PI);
  H.add('wallride', 15, 906, { h: 2.8, ang: 58, len: 12 }, 0);
  H.embBlocks(0, 902);

  for (let z = 820, i = 0; z > -860; z -= 142, i++) {
    const flip = i % 2 ? -1 : 1;
    if (i % 2 === 0) {
      H.stairs(-9, z, -1, 9);
      H.planter(9, z - 4, 20);
      H.jersey('curve', 0, z - 36, 20, { bend: flip * 22, h0: .66 });
      H.add('table', -flip * 10, z - 66, { len: 3.4, w: .95, h0: .74, ramp: 1, entry: .86 });
      H.guardrail('kink', flip * 8, z - 66, 22, { h0: .82, h1: .44 });
    } else {
      H.carlsbadGap(0, z - 18);
      H.planter(-16, z - 56, 18);
      H.planter(16, z - 56, 18);
    }
  }
  s.spots = [
    { name: 'The Carlsbad Gap', x: 0, z: 978, h: 0 },
    { name: 'Carlsbad 11-Stair Rail', x: -4.6, z: 978, h: 0 },
    { name: 'Left Brick Hubba', x: -6.6, z: 978, h: 0 },
    { name: 'Right Brick Hubba', x: 5.2, z: 978, h: 0 },
    { name: 'Lower Brick Banks', x: 0, z: 924, h: 0 },
  ];
  addSidewalk(s, rnd, () => 24);
}

// ------------------------------------------------------------------ 7. EMBARCADERO (EMB)
function buildEmb(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s, p);
  const hPlaza = () => 22 + rnd() * 30, hBack = () => 34 + rnd() * 44;
  const zones = [];
  for (let z = 992, i = 0; z > -900; z -= 144, i++) {
    zones.push({ top: z, bot: z - 144, hw: i % 2 === 0 ? 26 : 22, gap: 20 });
  }
  H.frameDistrict(rnd, zones, hPlaza, hBack, { w0: 20, d0: 20 });
  // San Francisco Embarcadero landmarks: Vaillancourt concrete fountain, Ferry Building clocktower & Transamerica Pyramid!
  s.landmarks.push({ kind: 'vaillancourt', x: -19.5, z: 940 });
  s.landmarks.push({ kind: 'ferryTower', x: 34, z: 890 });
  s.landmarks.push({ kind: 'sfPyramid', x: -46, z: 830 });
  s.landmarks.push({ kind: 'vaillancourt', x: 19.5, z: 654 });

  // Opening right at spawn: 3-tier EMB brick-and-concrete blocks + Gonz Gap + C-Block + 7-Stair!
  H.embBlocks(0, 958);
  H.lip(-12, 956, 1.65, 30, 4.8); // Gonz Gap!
  H.slide('curve', 12, 956, 18, { emb: true, w: 1.0, h0: .54, h1: .54, bend: -28, entry: .68 }); // C-Block!
  H.stairs(-10, 916, -1, 7); // EMB 7-Stair!
  H.stairs(10, 916, 1, 7);
  H.slide('box', 0, 892, 20, { emb: true, w: 1.75, h0: .64, h1: .64, entry: .76 });

  for (let z = 824, i = 0; z > -860; z -= 144, i++) {
    const flip = i % 2 ? -1 : 1;
    if (i % 2 === 0) {
      H.slide('box', -11, z, 20, { emb: true, w: 1.5, h0: .54, h1: .54, entry: .66 });
      H.slide('box', 11, z - 8, 20, { emb: true, w: 1.5, h0: .68, h1: .68, entry: .80 });
      H.guardrail('kink', 0, z - 24, 22, { h0: .82, h1: .44 });
      H.add('wallride', flip * 19, z - 54, { h: 2.9, ang: 58, len: 12 }, flip > 0 ? 0 : Math.PI);
      H.stairs(-flip * 8, z - 62, -flip, 8);
    } else {
      H.embBlocks(0, z - 6);
      H.lip(-12, z - 12, 1.7, 30, 4.8);
      H.guardrail('curve', 12, z - 14, 18, { bend: -26, h0: .58 });
      H.stairs(-9, z - 60, -1, 7);
    }
  }
  s.spots = [
    { name: 'EMB Stacked Blocks', x: -3.2, z: 978, h: 0 },
    { name: 'Gonz Gap', x: -12, z: 978, h: 0 },
    { name: 'C-Block Ledge', x: 12, z: 978, h: 0 },
    { name: 'EMB 7-Stair', x: -10, z: 936, h: 0 },
    { name: 'Lower Waterfront', x: 0, z: 846, h: 0 },
  ];
  addSidewalk(s, rnd, () => 24);
}

// ------------------------------------------------------------------ 8. OSLO DOUBLE-KINK
function buildOsloKink(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s, p);
  const hTown = () => 11 + rnd() * 5, hBack = () => 13 + rnd() * 6;
  const zones = [];
  for (let z = 992, i = 0; z > -900; z -= 130, i++) {
    zones.push({ top: z, bot: z - 130, hw: i % 2 === 0 ? 20 : 24, gap: 18, sideGable: i % 2 === 1 });
  }
  H.frameDistrict(rnd, zones, hTown, hBack, { w0: 16, d0: 13 });
  for (let z = 964; z > -860; z -= 65) s.garlands.push({ x: 0, z, w: 38 });

  // Opening right at spawn: Iconic Nordic 3-Flight Stone Hillside Staircase with Double-Kink Iron Handrail!
  H.osloKink(0, 944);
  H.stall(-12, 948, 9);
  H.quay(12, 946, 18);
  // Lower Nordic old-town double-kink & harbor quay line
  H.wharfRail('curve', -7, 898, 18, { bend: 22, h0: .54 });
  H.quay(8, 896, 20);
  H.bench(-12, 876);

  for (let z = 836, i = 0; z > -860; z -= 130, i++) {
    const flip = i % 2 ? -1 : 1;
    if (i % 2 === 0) {
      H.quay(-flip * 9, z, 20);
      H.stall(flip * 10, z - 8, 9.5);
      H.wharfRail('kink', 0, z - 24, 22, { kinks: 2, h0: 1.25, h1: .45 });
      H.add('wallride', -flip * 16, z - 56, { h: 2.8, ang: 58, len: 11 }, flip < 0 ? 0 : Math.PI);
      H.add('roof', flip * 10, z - 62, { len: 11, h0: 1.45, w: .65, ramp: 1, entry: 1.6 });
    } else {
      H.osloKink(0, z - 24);
      H.stall(-13, z - 16, 9);
      H.quay(13, z - 18, 18);
    }
  }
  s.spots = [
    { name: 'Oslo Double-Kink Rail', x: 0, z: 978, h: 0 },
    { name: 'Left Granite Hubba', x: -2.85, z: 978, h: 0 },
    { name: 'Right Granite Hubba', x: 2.85, z: 978, h: 0 },
    { name: 'Nordic Market Quay', x: 12, z: 974, h: 0 },
    { name: 'Lower Triple-Kink', x: 0, z: 730, h: 0 },
  ];
  addSidewalk(s, rnd, () => 20);
}

// ------------------------------------------------------------------ 9. SHIBUYA BATTLESHIP
function buildShibuyaBattleship(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s, p);
  const hMain = () => 18 + rnd() ** 1.6 * 38, hBack = () => 28 + rnd() ** 1.4 * 58;
  const zones = [];
  for (let z = 992, i = 0; z > -900; z -= 136, i++) {
    zones.push({ top: z, bot: z - 136, hw: i % 2 === 0 ? 28 : 22, gap: 20 });
  }
  H.frameDistrict(rnd, zones, hMain, hBack, { w0: 18, d0: 14 });
  for (let z = 924; z > -840; z -= 136) s.skywalks.push({ z, x: 0, span: 28 });
  s.landmarks.push({ kind: 'shibuya109', x: -34, z: 912 });
  s.landmarks.push({ kind: 'shibuya109', x: 34, z: 640 });
  for (let z = 846, i = 0; z > -860; z -= 272, i++) {
    s.arches.push({ x: i % 2 ? 12 : -12, z, w: 18, col: i % 6 });
    s.crossings.push(z + 10);
  }

  // Opening right at spawn: Battleship double-kink hubba & Tokyo Metro double-kink rail!
  H.battleship(-2.6, 954, 1);
  H.planter(-14, 956, 18, .12);
  H.guardrail('curve', 14, 954, 19, { bend: -68, h0: .60, entry: .76 }); // Shibuya C-Rail!
  H.add('wallride', -21, 910, { h: 2.9, ang: 60, len: 12 }, Math.PI);
  H.planter(10, 906, 18, -.14);
  H.bench(-12, 886);

  for (let z = 830, i = 0; z > -860; z -= 136, i++) {
    const flip = i % 2 ? -1 : 1;
    if (i % 2 === 0) {
      H.guardrail('curve', -flip * 10, z, 19, { bend: flip * 70, h0: .62, entry: .78 });
      H.planter(flip * 10, z - 4, 18);
      H.add('wallride', -flip * 16, z - 36, { h: 2.9, ang: 60, len: 12 }, flip < 0 ? 0 : Math.PI);
      H.guardrail('kink', flip * 4, z - 46, 22, { kinks: 2, h0: 1.25, h1: .44 });
      H.bench(-flip * 8, z - 74);
    } else {
      H.battleship(-2.6, z - 8, 1);
      H.planter(-14, z - 10, 18);
      H.guardrail('rainbow', 14, z - 16, 18, { rise: 1.3, h0: .46 });
      H.add('wallride', 21, z - 56, { h: 2.9, ang: 60, len: 12 }, 0);
    }
  }
  s.spots = [
    { name: 'Battleship Hubba', x: 0, z: 978, h: 0 },
    { name: 'Metro Double-Kink', x: -2.6, z: 978, h: 0 },
    { name: 'Shibuya C-Rail', x: 14, z: 978, h: 0 },
    { name: 'Overpass Wallride', x: -19, z: 936, h: 0 },
    { name: 'Lower Scramble Plaza', x: 0, z: 716, h: 0 },
  ];
  addSidewalk(s, rnd, () => 24);
}

// ------------------------------------------------------------------ 10. QUEBEC BRIDGE
function buildQuebecBridge(s, p) {
  const rnd = rng(p.seed), H = spotHelpers(s, p);
  const hTown = () => 10 + rnd() * 4.5, hBack = () => 12 + rnd() * 6;
  const zones = [];
  for (let z = 992, i = 0; z > -900; z -= 130, i++) {
    zones.push({ top: z, bot: z - 130, hw: i % 2 === 0 ? 18 : 22, gap: 18 });
  }
  H.frameDistrict(rnd, zones, hTown, hBack, { w0: 15, d0: 13 });
  s.landmarks.push({ kind: 'chateauTurret', x: 30, z: 904 });
  s.landmarks.push({ kind: 'chateauTurret', x: -30, z: 644 });
  for (let z = 964; z > -860; z -= 65) s.garlands.push({ x: 0, z, w: 36 });

  // Opening right at spawn: Iconic Arched Stone Footbridge Rainbow -> Stone Wallride-to-Downrail -> Old-Town Kinks!
  H.bridgeArch(0, 956, 18);
  H.quay(-10, 956, 20);
  H.stall(10, 954, 9);
  H.add('wallride', -12.5, 916, { h: 3.0, ang: 58, len: 12 }, Math.PI);
  H.wharfRail('kink', -6.5, 902, 20, { kinks: 2, h0: 1.18, h1: .44 });
  H.stairs(8, 912, 1, 9);

  for (let z = 836, i = 0; z > -860; z -= 130, i++) {
    const flip = i % 2 ? -1 : 1;
    if (i % 2 === 0) {
      H.add('roof', -flip * 9, z, { len: 11, h0: 1.5, w: .65, ramp: 1, entry: 1.66 });
      H.quay(flip * 9, z - 4, 22);
      H.add('wallride', -flip * 15, z - 44, { h: 3.0, ang: 58, len: 12 }, flip < 0 ? 0 : Math.PI);
      H.wharfRail('kink', flip * 4, z - 50, 20, { kinks: 2, h0: 1.25, h1: .45 });
    } else {
      H.bridgeArch(0, z - 6, 18);
      H.quay(-10.5, z - 8, 20);
      H.stall(10.5, z - 10, 9);
      H.stairs(-7, z - 54, -1, 9);
      H.wharfRail('curve', 7, z - 54, 18, { bend: -20, h0: .54 });
    }
  }
  s.spots = [
    { name: 'Stone Bridge Rainbow', x: 0, z: 978, h: 0 },
    { name: 'Wallride to Downrail', x: -10.5, z: 942, h: 0 },
    { name: 'Granite Quay Ledge', x: -10, z: 978, h: 0 },
    { name: 'Old-Town Stairset', x: 8, z: 936, h: 0 },
    { name: 'Lower Bridge Span', x: 0, z: 726, h: 0 },
  ];
  addSidewalk(s, rnd, () => 18);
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

export function parkSpec(p, night = !!p.night) {
  const loc = key(p, night);
  const s = {
    v: 1, id: 'park-' + p.id, park: p.id, theme: p.theme, street: p.street, name: p.name,
    base: { type: 'gen', loc, seed: p.seed, steep: p.pitch, grade: 220, bumps: .25, bowl: 1.6 },
    rough: 0, powder: .25, ice: .03, groom: { width: 0, smooth: 2 }, trees: { density: 0 },
    env: { hour: night ? 22 : 10, night, cloud: night ? .86 : .72, haze: night ? 3.2 : 2.2, snow: night ? .55 : .38, wind: 1.5, seed: p.seed / 100 },
    spawn: { x: 0, z: 978, h: 0 }, features: [],
    blocks: [], crossings: [], posts: [], tracks: [], skywalks: [], arches: [], garlands: [], landmarks: [], spots: []
  };
  BUILDERS[p.id](s, p);
  return s;
}
