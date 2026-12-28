// Built-in free rides. The location key carries the light setting to other riders.
import { rng } from './util.js';

export const PARKS = [
  { id: 'tokyo', name: 'Tokyo', line: 'Neon crossing', note: 'Ride the shopping street under the signs. Grind the benches on the right or take the stairs on the left.', seed: 48, night: true, street: 8, pitch: 9, block: 112 },
  { id: 'brooklyn', name: 'Brooklyn', line: 'Steel & brick', note: 'Ride the freight boxes under the elevated tracks. Take the left street for a string of jumps.', seed: 72, street: 12, pitch: 10, block: 144 },
  { id: 'bergen', name: 'Bergen', line: 'Old town', note: 'Thread the narrow lanes between painted gables. Link the low rails and rollers down the square.', seed: 21, street: 9, pitch: 11, block: 88 },
  { id: 'orbit', name: 'Orbit Park', line: 'Launch complex', note: 'Grind a 240 m rail through the rings. Head left for the big air line or right for the halfpipes.', seed: 83, night: true, pitch: 13 },
  { id: 'prism', name: 'Prism Peaks', line: 'Crystal valley', note: 'Big tables down the middle, a 180 m rainbow on the right and a twisting rail line on the left.', seed: 32, pitch: 14 },
];
const key = (p, night) => 'park-' + p.id + (night ? '-night' : '-day');
export const parkKeys = new Map(PARKS.flatMap(p => [false, true].map(night => [key(p, night), { p, night }])));
export function parkSpec(p, night = !!p.night) {
  const loc = key(p, night), city = !!p.street;
  const s = { v: 1, id: 'park-' + p.id, park: p.id, street: p.street, name: p.name, base: { type: 'gen', loc, seed: p.seed, steep: p.pitch, grade: city ? 220 : 94, bumps: .25, bowl: 1.6 },
    rough: city ? 0 : .65, powder: .25, ice: .03, groom: { width: city ? 0 : 146, smooth: 2 }, trees: { density: 0 },
    env: { hour: night ? 22 : 10, night, cloud: city ? .87 : .16, haze: city ? 3.5 : .75, snow: city ? .63 : .03, wind: 1.6, seed: p.seed / 100 },
    spawn: { x: 0, z: 978, h: 0 }, features: [] };
  const add = (t, x, z, params, r = 0) => s.features.push({ t, x, z, p: params, r });
  const slide = (t, x, z, len, extra = {}) => add(t, x, z, { len, h0: .48, h1: .48, w: t === 'box' ? .86 : .18, ramp: 1, entry: (extra.h0 ?? .48) + .36, ...extra });
  const jump = (x, z, h, gap, ang = 32) => add('kicker', x, z, { h, gap, w: city ? 4 : 11, ang, land: city ? 14 : 11 });
  if (city) {
    const { street: w, block, id } = p, brook = id === 'brooklyn', fjord = id === 'bergen';
    // One broad avenue and two parallel back streets. Each block leaves a full-width crossing.
    const spacing = w + 31, rnd = rng(p.seed);
    const center = brook ? ['box', 'kink', 'rail'] : fjord ? ['rail', 'box', 'kink'] : ['rail', 'rainbow', 'kink', 'box'];
    s.blocks = []; s.crossings = []; s.posts = [];
    for (let z = 984; z > -990; z -= 24) for (const side of [-1, 1]) s.posts.push([side * (w - 1), z, 6, .088]);
    for (let i = 0, z = 992; z > -970; i++, z -= block) {
      const plaza = i % 5 === 3, end = z - block + (plaza ? 46 : 22);
      s.crossings.push(end - 10);
      for (const side of [-1, 1]) s.posts.push([side * w * 1.2, end - 10, brook ? 12 : 15, brook ? .55 : .12, 'support']);
      for (const side of [-1, 1]) for (const row of [0, 1, 2]) {
        const edge = row === 0 ? w : row === 1 ? spacing + 9 : spacing + 48;
        const n = Math.max(1, Math.round((z - end) / (fjord ? 10 : brook ? 19 : row ? 21 : 12)));
        for (let j = 0; j < n; j++) {
          const d = (z - end) / n, width = (row ? 26 : 22) - rnd() * 3;
          const h = fjord ? 7 + rnd() * 6 : brook ? 13 + rnd() * 16 : 9 + rnd() ** 2 * (row ? 68 : 16);
          s.blocks.push({ x: side * (edge + width / 2 + rnd() * 1.6), z: z - d * (j + .5), w: width, d: d - .65, h, row });
        }
      }
      if (z < -840) continue;
      const at = z - 43, side = i % 2 ? 1 : -1, span = block - 62;
      if (brook && i % 3 === 1 || fjord && i % 4 === 2) add('roller', 0, at, { h: .85, w: 5, len: 14, n: 2 });
      // The landing fans out across both side lanes. Put it past their last
      // rails on narrow streets, leaving room before the next block's ramps.
      else if (plaza) jump(0, at - (brook ? 0 : fjord ? 33 : 44), fjord ? 1.6 : 2.5, 12, 26);
      else slide(center[i % center.length], 0, at, span, { rise: 1.4, h0: i % 3 === 2 ? .85 : .48 });
      // Level slatted seats and flights with a steel handrail and a grindable stone coping.
      const grade = Math.tan(p.pitch * Math.PI / 180), lane = w - 4;
      const bench = (x, start) => slide('box', x, start, 3, { bench: true, w: .58, h0: .38, h1: .38 + 3*grade, entry: .48 });
      const stairs = (x, start) => {
        const len = 7, rise = .65, dir = Math.sign(x);
        slide('rail', x, start, len, { stairs: dir, h0: rise + .81, h1: .81, entry: 1.65 });
        slide('box', x + dir*1.96, start, len, { coping: true, w: .32, h0: rise + .34, h1: .34, entry: 1.13 });
      };
      bench(-side * lane, at + 14);
      stairs(side * lane, at + 8);
      if (i % 3 === 1) stairs(-side * lane, at - 14);
      else slide('kink', -side * lane, at - 10, Math.min(22, span*.52), { h0: .78, h1: .36 });
      if (brook || i % 2 === 0) bench(side * lane, at - 19);
      else slide('curve', side * lane, at - 19, Math.min(24, span*.45), { bend: -side * 12 });
      if (brook || i % 2) jump(-spacing, at, brook ? 3.5 : 1.8, brook ? 20 : 8, 28);
      else slide('rainbow', -spacing, at, span, { rise: 1.7 });
      slide(i % 3 ? 'kink' : 'box', spacing, at, span + 6, { h0: .7 });
    }
    s.sidewalk = [];
    for (const side of [-1,1]) for (let z=977; z>-955; z-=14+rnd()*9) {
      const x = (w-1.46)*side;
      if (s.posts.some(([u,v]) => Math.abs(x-u)<1 && Math.abs(z-v)<2)) continue;
      if (s.features.some(f => f.p.coping && Math.abs(f.x-x)<1 && z < f.z+4 && z>f.z-f.p.len-3)) continue;
      if (!s.blocks.some(b => !b.row && b.x*side>0 && Math.abs(z-b.z)<b.d*.5)) continue;
      const tree = rnd()<.56;
      s.sidewalk.push({x,z,tree});
      if (tree) s.posts.push([x,z,3,.37,'planter']);
    }
  } else if (p.id === 'orbit') {
    const height = rng(s.base.seed);
    s.posts = []; s.houses = [];
    for (let i = 0; i < 24; i++) for (const side of [-1, 1]) {
      const z = 940 - i * 82;
      s.houses.push({ x: side * 80, z, h: 22 + height()*44, w: 9, d: 10, low: 5 });
      s.posts.push([side * 15.7, z, 6, .95]);
    }
    for (const [i, z] of [943, 580, 175, -210, -604].entries()) {
      slide(['box', 'rainbow', 'kink', 'rail', 'box'][i], 0, z, 240, { rise: 5, h0: .52, h1: .52 });
      jump(0, z - 266, 5, 28, 30);
      add('pipe', 35, z, { w: 21, len: 210, h: 7 });
      jump(35, z - 248, 6, 34);
      // Keep the curve clear of the big air landing to its right.
      slide('curve', -54, z, 108, { bend: 11 });
      add('roller', -54, z - 154, { h: 2, len: 23, n: 5, w: 12 });
    }
    for (let i = 0; i < 10; i++) jump(-25, 870 - i * 184, i ? 8 : 5, i ? 36 : 22, 29);
  } else {
    const R = rng(p.seed);
    s.spire = []; s.posts = [];
    for (let i = 0; i < 58; i++) for (const k of [-1, 1]) {
      const z = 1000 - i * 35, x = k * (99 + R() * 50), h = 25 + R() * 90, r = 9 + R() * 13;
      s.spire.push({ x, z, h, r });
      s.posts.push([x, z, h, r * .91]);
    }
    for (let i = 0; i < 9; i++) {
      const z = 857 - i * 208;
      jump(0, z, i ? 7 + i % 3 : 5.5, i ? 38 : 24, 29);
      slide(i % 2 ? 'rainbow' : 'curve', -27, z + 75, 104, { bend: i % 4 ? 16 : -16, rise: 3 });
      add('hip', -28, z - 68, { h: 5, w: 9, len: 25 });
      if (i % 2) jump(28, z + 32, 7, 36);
      else slide('rainbow', 28, z + 74, 180, { rise: 5.5, w: .56 });
      slide(i % 2 ? 'kink' : 'box', 55, z + 45, 130, { h0: .7 });
    }
  }
  return s;
}
