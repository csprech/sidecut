// Locations and mountain specs. A spec is plain JSON; `layout` places a park once the real slope is known.
import { clamp } from './util.js'; import { ringOf } from './ring.js'; import { VENUES, J, runsOf } from './venues.js'; import { PLACES } from './places/index.js';
export const heading = (T, z) => { const j = clamp(Math.round(z + 1024), 7, 2040), X = T.pathX; return Math.atan2(X[j - 6] - X[j + 6], 12); };
// place([type, z, offset from centre line, params, extra turn in degrees])
const place = list => T => list.map(([t, z, u, p = {}, turn = 0]) => { const a = heading(T, z), x = T.pathX[clamp(Math.round(z + 1024), 0, 2047)]; return { t, x: +(x + u * Math.cos(a)).toFixed(2), z: +(z + u * Math.sin(a)).toFixed(2), r: +(a + turn * Math.PI / 180).toFixed(4), p }; });

export const LOCATIONS = {
  mammoth: {
    name: 'Mammoth Mountain', region: 'California, USA', elev: [3149, 2713], level: 1, blurb: 'Sierra sun and a long, sculpted park. The place to learn the sticks: rollers, small tables, then the pro line.',
    lat: 37.64, spec: {
      groom: { width: 58, smooth: 46, x0: 0 }, rough: .9, powder: .45, ice: .1, trees: { density: .32, line: 2960, size: 1.05 }, markers: false, lift: { x: 76 }, spawn: { z: 992 },
      env: { hour: 9.3, cloud: .12, haze: .7, wind: 1.5, snow: 0, seed: .13 },
      layout: place([
        ['gate', 984, 0, { w: 6 }], ['roller', 940, 0, { h: .8, len: 13, n: 3, w: 16 }], ['kicker', 868, -13, J(.8, 16, 7, 15, 5)], ['box', 866, 6, { len: 6, w: .7, h0: .35, h1: .35 }], ['bank', 872, 19, { h: 2, ang: 46, len: 26 }],
        ['kicker', 790, -13, J(1.2, 19, 12, 15, 6)], ['rail', 792, 5, { len: 8, h0: .5, h1: .5 }], ['rainbow', 790, 13, { len: 7, h0: .35, rise: .8, w: .3 }],
        ['kicker', 690, -13, J(1.8, 24, 14, 17, 6)], ['kink', 700, 6, { len: 12, h0: 1.3, h1: .4, w: .3 }], ['cannon', 694, 15, { len: 6, h0: .3, h1: 1.6 }],
        ['sign', 632, 24, { d: 2 }], ['kicker', 560, -10, J(2.4, 23, 27, 22, 7)], ['curve', 580, 13, { len: 12, bend: 21, h0: .5, w: .3 }], ['hip', 470, 14, { h: 2.6, ang: 36, len: 22 }],
        ['kicker', 400, -10, J(3, 28, 19, 22, 8)], ['stepup', 300, 13, { h: 2.4, ang: 40, gap: 6, top: 3, w: 6 }], ['kicker', 215, -9, J(3.6, 34, 9.5, 23, 8)], ['quarter', 120, 16, { h: 3.4, ang: 74, w: 11 }],
        ['roller', 40, 0, { h: 1.3, len: 17, n: 4, w: 22 }], ['spine', -90, -8, { h: 2.2, ang: 52, len: 26 }], ['wallride', -100, 12, { h: 2.6, ang: 58, len: 8 }], ['kicker', -230, -8, J(3.6, 30, 19, 24, 8)], ['table', -230, 12, {}],
        ['log', -330, 10, { len: 10, h0: .4, h1: .7 }], ['kicker', -420, -6, J(2.6, 27, 21, 23, 7)], ['kicker', -540, -6, J(3.6, 35, 13, 23, 8)], ['quarter', -700, 0, { h: 5, ang: 80, w: 20 }],
      ]),
    },
  },
  laax: {
    name: 'Laax', region: 'Graubünden, Switzerland', elev: [2245, 1704], level: 2, blurb: 'A 180 m superpipe cut into the Crap Sogn Gion side, then a freestyle line to the valley.',
    lat: 46.83, spec: {
      groom: { width: 62, smooth: 60, x0: 0 }, rough: .8, powder: .35, ice: .22, trees: { density: .5, line: 1960, size: 1 }, markers: true, lift: { x: -84 }, spawn: { z: 992 },
      env: { hour: 15, cloud: .3, haze: .9, wind: 1, snow: 0, seed: .52 },
      layout: place([
        ['gate', 984, 0, { w: 8 }], ['pipe', 950, 0, { h: 6.7, w: 20, len: 190, ang: 82, flat: 5 }], ['cannonball', 960, 30, { on: 0 }], ['kicker', 655, -12, J(1.7, 22, 15, 18, 6)], ['rail', 650, 8, { len: 10, h0: .6, h1: .6 }], ['box', 648, 17, { len: 8, w: .5 }],
        ['kicker', 545, -12, J(2.6, 26, 18, 20, 7)], ['kink', 545, 10, { len: 14, h0: 1.5, h1: .45, w: .1 }], ['kicker', 420, -12, J(4, 34, 21, 19, 8)], ['hip', 415, 14, { h: 3, ang: 38, len: 24 }], ['kicker', 285, -10, J(4.4, 35, 21, 24, 8)],
        ['wallride', 300, 16, { h: 3, ang: 62, len: 9 }], ['stepup', 150, -8, { h: 2.4, ang: 28, gap: 21, top: 3, land: 25, w: 8 }], ['cannon', 150, 14, { len: 7, h0: .4, h1: 2 }], ['pipe', 40, 0, { h: 3.6, w: 16, len: 130, ang: 74, flat: 4 }], ['kicker', -220, -8, J(4.2, 27, 27, 26, 10)], ['curve', -200, 14, { len: 16, bend: -24, h0: .6 }], ['roller', -360, 0, { h: 1.2, len: 16, n: 5, w: 24 }], ['kicker', -540, 0, J(3, 20, 28, 24, 9)],
      ]),
    },
  },
  whistler: {
    name: 'Whistler Blackcomb', region: 'British Columbia, Canada', elev: [2000, 1475], level: 2, blurb: 'Late-day light over the Coast Range, cedar-dark trees and a park that keeps getting bigger.',
    lat: 50.1, spec: {
      groom: { width: 48, smooth: 54, x0: 0 }, rough: 1, powder: .6, ice: .08, trees: { density: .85, line: 2050, size: 1.25 }, lift: { x: 66 }, spawn: { z: 880 },
      env: { hour: 15.4, cloud: .42, haze: 1.3, wind: 1.5, snow: 0, valley: .55, seed: .77 },
      layout: place([
        ['kicker', 720, -9, J(1.4, 20, 12, 18, 6)], ['box', 725, 8, { len: 8, w: .6, h0: .4, h1: .4 }], ['log', 640, 14, { len: 12, h0: .5, h1: .9 }], ['kicker', 610, -9, J(2.3, 25, 19, 21, 7)], ['rail', 540, 10, { len: 11, h0: .9, h1: .5 }], ['kicker', 490, -9, J(3, 27, 24, 23, 8)], ['hip', 370, 9, { h: 3.2, ang: 40, len: 26 }],
        ['rainbow', 380, -10, { len: 9, rise: 1.3, h0: .4 }], ['kicker', 250, -7, J(4.2, 35, 18, 21, 8)], ['quarter', 160, 14, { h: 4, ang: 78, w: 10 }], ['spine', 60, 0, { h: 2.6, ang: 56, len: 30 }], ['kicker', -90, -6, J(4, 24, 35, 27, 10)], ['kink', -80, 12, { len: 16, h0: 1.9, h1: .5, w: .1 }], ['roller', -240, 0, { h: 1.4, len: 18, n: 4, w: 24 }], ['stepup', -400, 0, { h: 2.9, ang: 29, gap: 15, top: 3.8, land: 23, w: 8 }], ['kicker', -560, 0, J(3, 23, 30, 24, 8)],
      ]),
    },
  },
  niseko: {
    name: 'Niseko', region: 'Hokkaido, Japan', elev: [978, 437], level: 1, blurb: 'Storm-day birch and bottomless powder. Slash, butter and find pillows between the trees.',
    lat: 42.87, spec: {
      groom: { width: 0, smooth: 60, x0: 0 }, rough: 1.5, powder: .98, ice: 0, trees: { density: .62, line: 1400, size: .85 }, spawn: { z: 1000 },
      env: { hour: 11.5, cloud: .84, haze: 6, wind: 2.2, snow: .85, seed: .35 },
      layout: place([['log', 860, 4, { len: 9, h0: .4, h1: .9 }], ['lip', 780, -4, { h: 1, ang: 20, w: 6 }], ['bank', 690, 7, { h: 2.4, ang: 50, len: 22 }], ['rock', 610, 0, { s: 4, flat: .7, seed: 4 }], ['lip', 540, 5, { h: 1.4, ang: 24, w: 7 }], ['log', 440, -3, { len: 12, h0: .5, h1: 1.2 }], ['bank', 350, -9, { h: 2.8, ang: 52, len: 26 }, 0], ['lip', 260, 0, { h: 1.6, ang: 25, w: 8 }], ['spine', 130, 0, { h: 2, ang: 48, len: 30 }], ['rock', 20, 3, { s: 5, flat: .75, seed: 9 }], ['lip', -90, -4, { h: 1.7, ang: 24, w: 9 }], ['log', -200, 4, { len: 14, h0: .5, h1: 1 }], ['roller', -330, 0, { h: 1.6, len: 15, n: 5, w: 14 }], ['lip', -520, 0, { h: 1.8, ang: 26, w: 8 }]]),
    },
  },
  thompson: {
    name: 'Thompson Pass', region: 'Chugach, Alaska', elev: [1583, 692], level: 3, blurb: 'No groomers, no lifts, no signs. A heli drop onto a 900 m Chugach face. Read the terrain.',
    lat: 61.14, spec: {
      groom: { width: 0, smooth: 40, x0: 0 }, rough: 2.3, powder: .85, ice: .04, trees: { density: 0, line: 300, size: 1 }, spawn: { z: 1004 },
      env: { hour: 13.4, cloud: .1, haze: .55, wind: 4.6, snow: 0, seed: .64 },
      layout: place([['rock', 760, 9, { s: 5.5, flat: .8, seed: 2 }], ['rock', 752, 1, { s: 3.4, flat: .6, seed: 5 }], ['lip', 640, -8, { h: 1.5, ang: 20, w: 12 }], ['rock', 520, -12, { s: 6, flat: .85, seed: 7 }], ['bank', 470, 10, { h: 3.6, ang: 48, len: 34 }], ['spine', 330, 0, { h: 3.2, ang: 50, len: 46 }], ['spine', 325, 17, { h: 2.6, ang: 48, len: 40 }], ['lip', 170, -4, { h: 1.7, ang: 19, w: 14 }], ['rock', 40, 6, { s: 6.5, flat: .8, seed: 11 }], ['lip', -120, 0, { h: 2.1, ang: 23, w: 14 }], ['bank', -260, 6, { h: 3.4, ang: 50, len: 34 }], ['lip', -480, 0, { h: 1.8, ang: 22, w: 12 }]]),
    },
  },
  jackson: {
    name: 'Jackson Hole', region: 'Wyoming, USA', elev: [2897, 2074], level: 3, blurb: 'Steep Teton fall line with rock drops, glades and very little room for hesitation.',
    lat: 43.6, spec: {
      groom: { width: 0, smooth: 44, x0: 0 }, rough: 1.9, powder: .72, ice: .08, trees: { density: .4, line: 2900, size: 1.1 }, spawn: { z: 1004 },
      env: { hour: 14.9, cloud: .2, haze: .8, wind: 2, snow: 0, valley: .35, seed: .21 },
      layout: place([['rock', 820, 4, { s: 4.5, flat: .8, seed: 3 }], ['lip', 720, -6, { h: 1.3, ang: 21, w: 8 }], ['rock', 610, -4, { s: 6, flat: .85, seed: 12 }], ['rock', 600, 7, { s: 4, flat: .7, seed: 6 }], ['log', 500, 4, { len: 12, h0: .6, h1: 1 }], ['lip', 390, 0, { h: 1.6, ang: 20, w: 10 }], ['bank', 280, 8, { h: 3, ang: 50, len: 28 }], ['rock', 170, 0, { s: 6.5, flat: .9, seed: 8 }], ['spine', 20, 0, { h: 2.6, ang: 50, len: 34 }], ['lip', -150, 0, { h: 1.7, ang: 21, w: 10 }], ['log', -300, -4, { len: 14, h0: .6, h1: 1.2 }], ['lip', -470, 0, { h: 1.8, ang: 24, w: 10 }]]),
    },
  },
  ...VENUES(place),
  ...PLACES(place),
};
export const locSpec = id => { const s = structuredClone({ ...LOCATIONS[id].spec, layout: null }); return { v: 1, id: 'loc-' + id, name: LOCATIONS[id].name, base: { type: 'real', loc: id }, ...s, layout: LOCATIONS[id].spec.layout }; };
export const runsAt = (T, spec) => spec.custom || spec.base.type !== 'real' ? [] : runsOf(LOCATIONS[spec.base.loc], T.pathX);
export { SETS } from './venues.js';
export const LEVELS = ['Beginner', 'Easy', 'Advanced', 'Expert only'];

const G0 = (o = {}) => ({ v: 1, groom: { width: 60, smooth: 40, x0: 0 }, rough: .8, powder: .5, ice: .06, trees: { density: .35, line: 2300, size: 1 }, spawn: { z: 992 }, env: { hour: 14.8, cloud: .22, haze: .9, wind: 1.5, snow: 0, seed: .4 }, ...o });
export const TEMPLATES = [
  { name: 'Blank slope', blurb: 'One long groomer. All yours.', spec: () => G0({ base: { type: 'gen', seed: 3, steep: 15, ridges: .4, bumps: .2, bowl: .4 } }) },
  { name: 'Slopestyle starter', blurb: 'Three jumps and three rail sections to rearrange.', spec: () => G0({ base: { type: 'gen', seed: 8, steep: 14, ridges: .6, bumps: .2, bowl: .6 }, layout: place([['gate', 984, 0], ['box', 900, 8, { len: 7 }], ['rail', 900, -6], ['kicker', 780, 0, J(2.2, 32, 9, 15, 7)], ['kink', 650, 8], ['rainbow', 650, -8], ['kicker', 520, 0, J(3.2, 36, 14, 16, 8)], ['curve', 390, 6, { bend: 18, w: .3 }], ['kicker', 250, 0, J(4.6, 38, 20, 17, 9)]]) }) },
  { name: 'Backcountry bowl', blurb: 'Deep snow, wild terrain, nothing groomed.', spec: () => G0({ groom: { width: 0, smooth: 40, x0: 0 }, rough: 2, powder: .95, trees: { density: .3, line: 2050, size: 1 }, base: { type: 'gen', seed: 21, steep: 21, ridges: 1, bumps: .9, bowl: 1 }, env: { hour: 15.2, cloud: .3, haze: 1, wind: 3, snow: 0, seed: .9 } }) },
  { name: 'Pipe yard', blurb: 'Two halfpipes side by side for long sessions.', spec: () => G0({ base: { type: 'gen', seed: 14, steep: 17, ridges: .5, bumps: .1, bowl: .3 }, groom: { width: 110, smooth: 40, x0: 0 }, layout: place([['pipe', 940, -24, { h: 6.7, w: 20, len: 200 }], ['pipe', 940, 24, { h: 4, w: 16, len: 200, ang: 74 }]]) }) },
];

// PNG decoding without canvas, so privacy settings that add noise to canvas reads cannot disturb the terrain
export async function png16(url) {
  const b = new Uint8Array(await (await fetch(url)).arrayBuffer()), dv = new DataView(b.buffer); let o = 8, w = 0, h = 0, ch = 3; const parts = [];
  while (o < b.length) { const n = dv.getUint32(o), t = String.fromCharCode(...b.subarray(o + 4, o + 8)); if (t === 'IHDR') { w = dv.getUint32(o + 8); h = dv.getUint32(o + 12); ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[b[o + 17]]; } else if (t === 'IDAT') parts.push(b.subarray(o + 8, o + 8 + n)); o += 12 + n; }
  const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), st = w * ch, a = new Uint8Array(st * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (st + 1)], s = y * (st + 1) + 1, d = y * st; for (let x = 0; x < st; x++) { const l = x >= ch ? a[d + x - ch] : 0, u = y ? a[d + x - st] : 0, c = x >= ch && y ? a[d + x - st - ch] : 0; let p = 0; if (f === 1) p = l; else if (f === 2) p = u; else if (f === 3) p = (l + u) >> 1; else if (f === 4) { const q = l + u - c, pa = Math.abs(q - l), pb = Math.abs(q - u), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? l : pb <= pc ? u : c; } a[d + x] = raw[s + x] + p; } }
  return { w, h, ch, a };
}
// one metre survey of the playable field: heights, and the depth of snow in steps of 2 cm (0 is bare rock)
export function survey(p, m) { const n = p.w * p.h, h = new Float32Array(n), snow = new Uint8Array(n); for (let i = 0, k = 0; i < n; i++, k += p.ch) { h[i] = m.min + (p.a[k] * 256 + p.a[k + 1]) * m.scale; snow[i] = p.a[k + 2]; } return { h, snow }; }
let meta, rings; const cache = new Map();
// the real land out to 98 km, for places that have the file (tools/dem/ring.py), if it was made for this very spot
const ringAt = async (id, m) => { rings ||= await (await fetch('./assets/dem/rings.json')).json().catch(() => []); if (!rings.includes(id)) return null; const r = ringOf(await png16(`./assets/dem/${id}_ring.png`)); return r && Math.abs(r.at[0] - m.lat) + Math.abs(r.at[1] - m.lon) < 1e-4 && Math.abs(r.at[2] - m.bearing) < .1 ? r : null; };
export async function loadBase(id) {
  if (cache.has(id)) return cache.get(id); const own = LOCATIONS[id]?.own, m = own ? await (await fetch(`./assets/dem/${id}.json`)).json() : (meta ||= await (await fetch('./assets/dem/meta.json')).json())[id];
  const f = async k => { const p = await png16(`./assets/dem/${id}_${k}.png`), n = p.w * p.h, o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = m[k].min + (p.a[i * p.ch] * 256 + p.a[i * p.ch + 1]) * m[k].scale; return o; };
  const [mid, far, play, ring] = await Promise.all([f('mid'), f('far'), m.play && png16(`./assets/dem/${id}_play.png`), ringAt(id, m)]); const r = { mid, far, ring, lat: m.lat, bearing: m.bearing, own: play ? survey(play, m.play) : null, cornices: m.cornices || [] }; if (cache.size > 2) cache.delete(cache.keys().next().value); cache.set(id, r); return r;
}
