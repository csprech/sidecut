// Frozen lakes, sea ice floes and icebergs, worked out on numbers alone so physics, collision and tests can share them with the picture.
import { clamp, lerp, smooth, noise as wave, rng } from './util.js'; import { ns } from './cover.js';
const noise = (x, y) => .5 + .5 * wave(x, y);

// Snow blown over a frozen lake: 0 bare black ice, 1 a hard drift. The same numbers as in the picture (render/icefield.js), so the board slides where the ice looks bare
export function frozenSnow(x, z, seed = 0) { const u = x * .8 - z * .6, v = x * .6 + z * .8, s = (seed || .2) * .17; return smooth(.505, .565, ns(u * .0013 + s, v * .0036 + s) * .55 + ns(u * .0057 + v * .0016 + .41, v * .0171 - u * .0009 + .41) * .29 + ns(u * .042 + .73, v * .11 + .73) * .16); }

// Deterministic placement of icebergs (tabular slabs, sculpted spires, growlers) and sea-ice floes in open water.
// Never puts ice on dry land, never overlaps shore or spawn, and respects lake masks (T.pool).
export function placeIce(T, spec) {
  T.bergs = []; T.floes = []; if (spec.part) return; // those of the place stand where they stand, whatever field you see them from
  const W = spec.water; if (!W || T.water === null || T.water === undefined || T.frozen) return;
  const ice = clamp(W.ice || 0, 0, 1); if (!(ice > .02)) return;
  const L = T.water, kind = W.kind || 'sea', lake = kind === 'lake';
  const R = rng(Math.round(((spec.base?.seed || 3) * 97 + L * 1.3 + ice * 503 + (lake ? 19 : kind === 'fjord' ? 7 : 1)) * 100));
  const sp = spec.spawn || { x: 0, z: 980 }, spx = sp.x ?? 0, spz = sp.z ?? 980;
  const dep = (x, z) => T.deep(x, z, T.bed(x, z));
  // verify centre and 4 perimeter points all sit in sufficiently deep water
  const clearWater = (x, z, rad, minC, minE) => {
    if (dep(x, z) < minC) return false;
    const o = rad + (lake ? 3 : 5);
    return dep(x + o, z) >= minE && dep(x - o, z) >= minE && dep(x, z + o) >= minE && dep(x, z - o) >= minE;
  };
  const bergs = T.bergs, floes = T.floes;
  const hitBerg = (x, z, r, pad) => bergs.some(b => (b.x - x) ** 2 + (b.z - z) ** 2 < (b.r + r + pad) ** 2);
  // search bounds: pond box for lakes, playable + mid fjord/sea vista otherwise
  const bx = T.pond ? T.pond[0] : 0, bz = T.pond ? T.pond[1] : -600;
  const hx = T.pond ? Math.min(3600, T.pond[2]) : 3200, hz = T.pond ? Math.min(3600, T.pond[3]) : 3200;

  // 1. Icebergs: hero bergs near playable shore + larger vista bergs out in the fjord/sea/lake
  const wantNear = Math.round((lake ? 5 : 8) * (.35 + .65 * ice));
  const wantFar = Math.round((lake ? 8 : 44) * (.25 + .75 * ice));
  const tryBerg = (x, z, near) => {
    if ((x - spx) ** 2 + (z - spz) ** 2 < 26 * 26) return false;
    const q = R();
    // tabular slabs appear in sea/icy fjords; lakes get sculpted calved bergs & growlers
    const bKind = !lake && !near && q < (kind === 'sea' ? .46 : ice > .35 ? .26 : .08) ? 'tab' : q < (near ? .45 : .78) ? 'spire' : 'growler';
    const sc = lake ? .58 : kind === 'fjord' ? .85 : 1.05;
    const huge = near || lake ? 1 : 1 + 1.5 * R() ** 3; // most are small, a few are not
    let rx, rz, h;
    if (bKind === 'tab') { rx = lerp(14, 42, R()) * sc; rz = rx * lerp(.55, .92, R()); h = lerp(5.5, 14, R()) * sc; }
    else if (bKind === 'spire') { rx = lerp(near ? 4.5 : 8, near ? 12 : 24, R()) * sc; rz = rx * lerp(.65, 1.0, R()); h = lerp(near ? 2.4 : 4.5, near ? 7 : 15, R()) * sc; }
    else { rx = lerp(2.2, 5.5, R()) * sc; rz = rx * lerp(.65, 1.0, R()); h = lerp(.9, 2.4, R()) * sc; }
    rx *= huge; rz *= huge; h *= Math.sqrt(huge);
    const r = Math.max(rx, rz), minC = bKind === 'growler' ? 1.8 : near ? 3.0 : 3.4, minE = bKind === 'growler' ? 1.0 : 1.8;
    if (!clearWater(x, z, r, minC, minE) || hitBerg(x, z, r, near ? 6 : 12)) return false;
    bergs.push({ x, z, r, rx, rz, h, yaw: R() * 6.2832, kind: bKind, seed: R(), mass: rx * rz * h });
    return true;
  };
  for (let t = 0; t < wantNear * 45 && bergs.length < wantNear; t++) {
    const x = lake ? bx + (R() * 2 - 1) * Math.min(hx, 490) : (R() * 2 - 1) * 485;
    const z = lake ? bz + (R() * 2 - 1) * Math.min(hz, 980) : -990 + R() * 1960;
    tryBerg(x, z, true);
  }
  const target = bergs.length + wantFar;
  for (let t = 0; t < wantFar * 28 && bergs.length < target; t++) {
    const x = bx + (R() * 2 - 1) * hx, z = bz + (R() * 2 - 1) * hz;
    if (!lake && Math.abs(x) < 470 && Math.abs(z) < 960) continue;
    tryBerg(x, z, false);
  }

  // 2. Sea ice floes & pancake ice: wind-herded into natural drift bands with open dark-water leads
  const wantFloes = Math.round((lake ? 24 : 50) + (lake ? 90 : 210) * ice);
  const fSeed = (spec.base?.seed || 1) * 13.7, thresh = lerp(.62, .26, ice);
  for (let t = 0; t < wantFloes * 18 && floes.length < wantFloes; t++) {
    const near = floes.length < wantFloes * .45;
    const x = near ? (lake ? bx + (R() * 2 - 1) * Math.min(hx, 500) : (R() * 2 - 1) * 520) : bx + (R() * 2 - 1) * Math.min(hx, 2200);
    const z = near ? (lake ? bz + (R() * 2 - 1) * Math.min(hz, 990) : -1050 + R() * 2050) : bz + (R() * 2 - 1) * Math.min(hz, 2200);
    // drift-band clustering: higher ice fills more leads
    const band = noise(x * .0036 + fSeed, z * .0052) * .65 + noise(x * .014 + 3, z * .014 + fSeed) * .35;
    if (band < thresh) continue;
    const rx = lerp(1.3, lake ? 4.8 : 8.5, R() * R()), rz = rx * lerp(.58, 1.0, R()), r = Math.max(rx, rz);
    if (!clearWater(x, z, r * .8, .85, .35) || hitBerg(x, z, r, 2.2)) continue;
    let overlap = false;
    for (let i = floes.length - 1; i >= Math.max(0, floes.length - 48); i--) {
      const f = floes[i]; if ((f.x - x) ** 2 + (f.z - z) ** 2 < (f.r + r + .45) ** 2) { overlap = true; break; }
    }
    if (overlap) continue;
    floes.push({ x, z, r, rx, rz, h: lerp(.14, .48, clamp(r / 7)), yaw: R() * 6.2832, seed: R() });
  }
}

// Solid collision shapes for nearby icebergs, in the bar/slab format of solid.js.
export function iceShapes(T, x, z, reach, out) {
  const B = T.bergs; if (!B?.length) return;
  const L = T.water;
  for (let i = 0; i < B.length; i++) {
    const b = B[i], dx = b.x - x, dz = b.z - z, lim = reach + b.r + 1;
    if (dx * dx + dz * dz > lim * lim) continue;
    if (b.kind === 'tab') {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), half = b.rx * .86;
      const ax = b.x - c * half, az = b.z - s * half, vx = c * half * 2, vz = s * half * 2;
      out.push({ x: ax, y: L + b.h, z: az, vx, vy: 0, vz, r: 0, w: b.rz * .84, h: b.h + 2.5, k: 'ice', R: null, mx: b.x, mz: b.z, far: b.r });
    } else {
      const rad = b.r * .76;
      out.push({ x: b.x, y: L - 2, z: b.z, vx: 0, vy: b.h * .9 + 2, vz: 0, r: rad, w: 0, h: 0, k: 'ice', R: null, mx: b.x, mz: b.z, far: rad });
    }
  }
}
