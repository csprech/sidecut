import { AVENUE, COMBED } from './urban.js';
import { parkSpec, parkKeys } from './parks.js';
// Locations and mountain specs. A spec is plain JSON; `layout` places a park once the real slope is known.
import { clamp } from './util.js'; import { unpack } from './unpack.js'; import { ringOf } from './ring.js'; import { VENUES, J, runsOf } from './venues.js'; import { PLACES } from './places/index.js'; import { standOf } from './woods.js';
export const heading = (T, z) => { const j = clamp(Math.round(z + 1024), 7, 2040), X = T.pathX; return Math.atan2(X[j - 6] - X[j + 6], 12); };
// place([type, z, offset from centre line, params, extra turn in degrees])
const place = list => T => list.map(([t, z, u, p = {}, turn = 0]) => { const a = heading(T, z), x = T.pathX[clamp(Math.round(z + 1024), 0, 2047)]; return { t, x: +(x + u * Math.cos(a)).toFixed(2), z: +(z + u * Math.sin(a)).toFixed(2), r: +(a + turn * Math.PI / 180).toFixed(4), p }; });

export const LOCATIONS = {
  mammoth: {
    name: 'Mammoth Mountain', own: true, region: 'California, USA', elev: [3149, 2713], level: 1, blurb: 'Sierra sun and a long, sculpted park. The place to learn the sticks: rollers, small tables, then the pro line.',
    lat: 37.64, spec: {
      groom: { width: 58, smooth: 46, x0: 0 }, rough: .9, powder: .45, ice: .1, trees: { density: .32, line: 2960, size: 1.05 }, markers: false, lift: { x: 76 }, spawn: { z: 992 },
      env: { hour: 9.3, cloud: .12, haze: .7, wind: 1.5, snow: 0, seed: .13 },
      layout: place([
        ['gate', 984, 0, { w: 6 }], ['roller', 940, 0, { h: .8, len: 13, n: 3, w: 16 }], ['kicker', 868, -13, J(.8, 16, 7, 15, 5)], ['box', 866, 6, { len: 6, w: .7, h0: .35, h1: .35 }], ['bank', 872, 19, { h: 2, ang: 46, len: 26 }],
        ['kicker', 790, -13, J(1.2, 19, 12, 15, 6)], ['flatbar', 792, 4, { len: 9, h0: .45, h1: .45 }], ['funbox', 784, 14, { len: 7, rise: .9, h0: .25, w: .6 }],
        ['kicker', 690, -13, J(1.8, 24, 14, 17, 6)], ['updown', 703, 4, { len: 11, h0: .4, rise: .8, flat: 4, w: .3 }], ['culvert', 698, 14, { len: 8, w: .8, h0: .5, h1: .5 }],
        ['sign', 632, 24, { d: 2 }], ['kicker', 560, -10, J(2.4, 23, 27, 22, 7)], ['stairset', 584, 13, { len: 9, w: 5, rise: .9, h0: .35 }], ['hip', 470, 14, { h: 2.4, ang: 25, len: 28 }],
        ['gapjump', 400, -13, { h: 2.2, ang: 23, w: 7, gap: 12, top: 1.6, land: 16 }], ['kicker', 398, 4, J(1, 16, 10, 16, 6)], ['stepup', 300, 13, { h: 2.2, ang: 32, gap: 7, top: 2.8, land: 10, w: 7 }], ['kicker', 215, -9, J(2.7, 32, 8, 23, 8)], ['quarter', 120, 16, { h: 3.4, ang: 74, w: 11 }],
        ['berm', 52, -6, { h: 2, ang: 48, rad: 20, turn: 50 }], ['berm', 32, 3, { h: 2.2, ang: 50, rad: 16, turn: -100 }, 50], ['berm', 6, 3, { h: 2.2, ang: 50, rad: 16, turn: 100 }, -50],
        ['spine', -90, -8, { h: 2.2, ang: 52, len: 26 }], ['wallride', -100, 12, { h: 2.6, ang: 58, len: 8 }], ['kicker', -230, 12, J(3.6, 30, 19, 24, 8)], ['rainbow', -224, -7, { len: 11, h0: .4, rise: 1.5, w: .3 }],
        ['volcano', -330, -9, { h: 1.5, ang: 22, top: 3 }], ['log', -330, 10, { len: 10, h0: .4, h1: .7 }], ['gapjump', -425, -10, { h: 2.2, ang: 27, w: 7, gap: 11, top: 1.8, land: 18 }], ['hip', -420, 10, { h: 2.2, ang: 26, len: 26 }], ['kicker', -540, -6, J(3.6, 35, 13, 23, 8)], ['quarter', -700, 0, { h: 5, ang: 80, w: 20 }],
      ]),
    },
  },
  laax: {
    name: 'Laax', own: true, region: 'Graubünden, Switzerland', elev: [2245, 1704], level: 2, blurb: 'A 180 m superpipe cut into the Crap Sogn Gion side, then a freestyle line to the valley.',
    lat: 46.83, spec: {
      groom: { width: 62, smooth: 60, x0: 0 }, rough: .8, powder: .35, ice: .22, trees: { density: .5, line: 1960, size: 1 }, markers: true, lift: { x: -84 }, spawn: { z: 992 },
      env: { hour: 15, cloud: .3, haze: .9, wind: 1, snow: 0, seed: .52 },
      layout: place([
        ['gate', 984, 0, { w: 8 }], ['pipe', 950, 0, { h: 6.7, w: 20, len: 190, ang: 82, flat: 5 }], ['cannonball', 960, 30, { on: 0 }], ['flatbar', 722, -9, { len: 12, h0: .9, h1: .5 }], ['rainbow', 720, 4, { len: 9, h0: .4, rise: 1.2, w: .1 }],
        ['kicker', 655, -8, J(1.7, 22, 15, 18, 6)], ['culvert', 652, 5.5, { len: 12, w: 1, h0: .7, h1: .7 }], ['floor', 648, 18, { len: 7, w: 3, h0: .3, h1: .3 }],
        ['gapjump', 545, -7, { h: 2.4, ang: 26, w: 8, gap: 12, top: 1.8, land: 18 }], ['twin', 548, 9, { len: 18, h0: 1.2, h1: .5 }], ['bonk', 540, 19, { look: 3, h0: .8 }], ['kicker', 420, -12, J(4, 34, 21, 19, 8)], ['pyramid', 415, 14, { h: 1.7, ang: 23, top: 5 }],
        ['kicker', 285, -10, J(4.4, 35, 21, 24, 8)], ['wallride', 300, 16, { h: 3, ang: 62, len: 9 }], ['funbox', 232, 12, { len: 9, rise: 1.3, h0: .25, w: .1 }], ['stepup', 150, -8, { h: 2.2, ang: 26, gap: 12, top: 2.8, land: 16, w: 8 }], ['stairset', 152, 14, { len: 13, w: 6, rise: 1.4, h0: .4 }],
        ['pipe', 40, 0, { h: 3.6, w: 16, len: 130, ang: 74, flat: 4 }], ['kicker', -220, -14.5, { ...J(3, 22, 23, 26, 8), skew: -8 }], ['kicker', -220, 8.5, { ...J(3, 22, 23, 26, 8), skew: 8 }],
        ['snake', -335, 13, { len: 20, bend: 2.5, h0: .6, w: .1 }], ['fin', -335, -10, { h: 1.8, ang: 50, len: 18 }], ['fin', -362, -2, { h: 1.8, ang: 50, len: 18 }], ['fin', -389, -10, { h: 1.8, ang: 50, len: 18 }], ['kicker', -540, 0, J(3, 20, 28, 24, 9)],
      ]),
    },
  },
  whistler: {
    name: 'Whistler Blackcomb', own: true, region: 'British Columbia, Canada', elev: [2000, 1475], level: 2, blurb: 'Late-day light over the Coast Range, cedar-dark trees and a park that keeps getting bigger.',
    lat: 50.1, spec: {
      groom: { width: 48, smooth: 54, x0: 0 }, rough: 1, powder: .6, ice: .08, trees: { density: .85, line: 2050, size: 1.25 }, lift: { x: 66 }, spawn: { z: 880 },
      env: { hour: 15.4, cloud: .42, haze: 1.3, wind: 1.5, snow: 0, valley: .55, seed: .77 },
      layout: place([
        ['floor', 806, -9, { len: 6, w: 2.4, h0: .3, h1: .3 }], ['box', 800, -1, { len: 8, w: .5, h0: .4, h1: .4 }], ['kicker', 720, -9, J(1.4, 20, 12, 18, 6)], ['aframe', 727, 8, { len: 11, h0: .35, rise: .9, w: .38 }], ['bonk', 645, 5, { look: 1, h0: .7 }], ['log', 640, 14, { len: 12, h0: .5, h1: .9 }],
        ['gapjump', 610, -9, { h: 2.1, ang: 24, w: 7, gap: 12.5, top: 1.6, land: 17 }], ['battle', 545, 10, { len: 14, w: .5, h0: .45, rise: .75 }], ['kicker', 490, -9, J(3, 27, 24, 23, 8)], ['hip', 370, 9, { h: 2.8, ang: 28, len: 28 }], ['deck', 385, -10, { h: 1.6, w: 5, len: 9 }],
        ['kicker', 250, -7, J(4.2, 35, 18, 21, 8)], ['wave', 262, 8, { len: 15, h0: .5, rise: .6, n: 2, w: .3 }], ['quarter', 160, 14, { h: 4, ang: 78, w: 10 }], ['fin', 25, -8, { h: 2.2, ang: 52, len: 20 }], ['fin', 0, 4, { h: 2.2, ang: 52, len: 20 }],
        ['kicker', -90, -6, J(4, 24, 35, 27, 10)], ['kink', -80, 12, { kinks: 2, len: 18, h0: 1.9, h1: .5, w: .1 }], ['berm', -215, -4, { h: 2, ang: 48, rad: 20, turn: 50 }], ['berm', -235, 5, { h: 2.2, ang: 50, rad: 17, turn: -100 }, 50], ['berm', -262, 5, { h: 2.2, ang: 50, rad: 17, turn: 100 }, -50],
        ['stepup', -400, -4, { h: 2.4, ang: 26, gap: 13, top: 3.2, land: 15, w: 8 }], ['twin', -394, 13, { len: 14, h0: .9, h1: .6 }], ['lip', -560, 0, { h: 1.4, ang: 18, w: 12 }],
      ]),
    },
  },
  niseko: {
    name: 'Niseko', own: true, region: 'Hokkaido, Japan', elev: [978, 437], level: 1, blurb: 'Storm-day birch and bottomless powder. Slash, butter and find pillows between the trees.',
    lat: 42.87, spec: {
      groom: { width: 0, smooth: 60, x0: 0 }, rough: 1.5, powder: .98, ice: 0, trees: { density: .62, line: 1400, size: .85 }, spawn: { z: 1000 },
      env: { hour: 11.5, cloud: .84, haze: 6, wind: 2.2, snow: .85, seed: .35 },
      layout: place([['log', 860, 4, { len: 9, h0: .4, h1: .9 }], ['lip', 780, -4, { h: 1, ang: 20, w: 6 }], ['bank', 690, 7, { h: 2.4, ang: 50, len: 22 }], ['rock', 610, 0, { s: 4, flat: .7, seed: 4 }], ['lip', 540, 5, { h: 1.4, ang: 24, w: 7 }], ['log', 440, -3, { len: 12, h0: .5, h1: 1.2 }], ['bank', 350, -9, { h: 2.8, ang: 52, len: 26 }, 0], ['lip', 260, 0, { h: 1.6, ang: 25, w: 8 }], ['spine', 130, 0, { h: 2, ang: 48, len: 30 }], ['rock', 20, 3, { s: 5, flat: .75, seed: 9 }], ['lip', -90, -4, { h: 1.7, ang: 24, w: 9 }], ['log', -200, 4, { len: 14, h0: .5, h1: 1 }], ['roller', -330, 0, { h: 1.6, len: 15, n: 5, w: 14 }], ['lip', -520, 0, { h: 1.8, ang: 26, w: 8 }]]),
    },
  },
  thompson: {
    name: 'Thompson Pass', own: true, region: 'Chugach, Alaska', elev: [1583, 692], level: 3, blurb: 'No groomers, no lifts, no signs. A heli drop onto a 900 m Chugach face. Read the terrain.',
    drops: [{ id: 'summit', name: 'Summit', x: -2.2, z: 1004, yaw: 0, note: 'A dug bench under the top. The whole face lies below.' }, { id: 'knob', name: 'The Knob', x: 223, z: 716, yaw: -34, note: 'A lone knob on the right-hand rib, steep on three sides.' }, { id: 'balcony', name: 'Balcony', x: 112, z: 689, yaw: 11, note: 'A flat shoulder over the steepest wall.' }],
    lat: 61.14, spec: {
      groom: { width: 0, smooth: 40, x0: 0 }, rough: 2.3, powder: .85, ice: .04, trees: { density: 0, line: 300, size: 1 }, spawn: { z: 1004 },
      env: { hour: 13.4, cloud: .1, haze: .55, wind: 4.6, snow: 0, seed: .64 },
      layout: place([['rock', 760, 9, { s: 5.5, flat: .8, seed: 2 }], ['rock', 752, 1, { s: 3.4, flat: .6, seed: 5 }], ['lip', 640, -8, { h: 1.5, ang: 20, w: 12 }], ['rock', 520, -12, { s: 6, flat: .85, seed: 7 }], ['bank', 470, 10, { h: 3.6, ang: 48, len: 34 }], ['spine', 330, 0, { h: 3.2, ang: 50, len: 46 }], ['spine', 325, 17, { h: 2.6, ang: 48, len: 40 }], ['lip', 170, -4, { h: 1.7, ang: 19, w: 14 }], ['rock', 40, 6, { s: 6.5, flat: .8, seed: 11 }], ['lip', -120, 0, { h: 2.1, ang: 23, w: 14 }], ['bank', -260, 6, { h: 3.4, ang: 50, len: 34 }], ['lip', -480, 0, { h: 1.8, ang: 22, w: 12 }]]),
    },
  },
  jackson: {
    name: 'Jackson Hole', own: true, region: 'Wyoming, USA', elev: [2897, 2074], level: 3, blurb: 'Steep Teton fall line with rock drops, glades and very little room for hesitation.',
    lat: 43.6, spec: {
      groom: { width: 0, smooth: 44, x0: 0 }, rough: 1.9, powder: .72, ice: .08, trees: { density: .4, line: 2900, size: 1.1 }, spawn: { z: 1004 },
      env: { hour: 14.9, cloud: .2, haze: .8, wind: 2, snow: 0, valley: .35, seed: .21 },
      layout: place([['rock', 820, 4, { s: 4.5, flat: .8, seed: 3 }], ['lip', 720, -6, { h: 1.3, ang: 21, w: 8 }], ['rock', 610, -4, { s: 6, flat: .85, seed: 12 }], ['rock', 600, 7, { s: 4, flat: .7, seed: 6 }], ['log', 500, 4, { len: 12, h0: .6, h1: 1 }], ['lip', 390, 0, { h: 1.6, ang: 20, w: 10 }], ['bank', 280, 8, { h: 3, ang: 50, len: 28 }], ['rock', 170, 0, { s: 6.5, flat: .9, seed: 8 }], ['spine', 20, 0, { h: 2.6, ang: 50, len: 34 }], ['lip', -150, 0, { h: 1.7, ang: 21, w: 10 }], ['log', -300, -4, { len: 14, h0: .6, h1: 1.2 }], ['lip', -470, 0, { h: 1.8, ang: 24, w: 10 }]]),
    },
  },
  ...VENUES(place),
  ...PLACES(place),
};
export const locSpec = id => { const park = parkKeys.get(id); if (park) return parkSpec(park.p, park.night); const s = structuredClone({ ...LOCATIONS[id].spec, layout: null }); return { v: 1, id: 'loc-' + id, name: LOCATIONS[id].name, base: { type: 'real', loc: id }, ...s, layout: LOCATIONS[id].spec.layout }; };
export const runsAt = (T, spec) => spec.custom || spec.base.type !== 'real' ? [] : runsOf(LOCATIONS[spec.base.loc], T.pathX);
export { SETS } from './venues.js';
export const LEVELS = ['Beginner', 'Easy', 'Advanced', 'Expert only'];

const G0 = (o = {}) => ({ v: 1, groom: { width: 60, smooth: 40, x0: 0 }, rough: .8, powder: .5, ice: .06, trees: { density: .35, line: 2300, size: 1 }, spawn: { z: 992 }, env: { hour: 14.8, cloud: .22, haze: .9, wind: 1.5, snow: 0, seed: .4 }, ...o });
// what the editor sets down in one go: [type, metres down the hill, to the side, params, extra turn in degrees]
export const LINES = [
  { name: 'Three-jump line', list: [['kicker', 0, 0, J(2.3, 32, 9, 15, 7)], ['kicker', 82, 0, J(3, 35, 13, 16, 7)], ['kicker', 178, 0, J(3.8, 37, 16, 17, 8)]] },
  { name: 'Mixed jumps', list: [['stepup', 0, 0, { h: 2, ang: 27, w: 7, gap: 8, top: 2.4, land: 16 }], ['gapjump', 78, 0, { h: 2.1, ang: 21, w: 7, gap: 13, top: 1.5, land: 22 }], ['hip', 160, 0, { h: 2.1, ang: 21, w: 6, len: 26, land: 26 }], ['volcano', 236, 0, { h: 1.3, ang: 20, top: 3 }]] },
  { name: 'Rail garden', list: [['box', 0, -6, { len: 7 }], ['rail', 0, 0, { len: 9 }], ['rainbow', 0, 6, {}], ['kink', 30, -5, { w: .3 }], ['curve', 30, 5, { bend: 30, w: .3 }], ['cannon', 60, 0, {}]] },
  { name: 'Rail row', list: [['updown', 0, -7, { w: .3 }], ['twin', 0, 0, {}], ['battle', 0, 7, {}], ['wave', 38, -7, { w: .3 }], ['gaprail', 38, 0, { w: .3 }], ['snake', 38, 7, { w: .3 }]] },
  { name: 'Stairs and bonks', list: [['stairset', 0, -6, {}], ['funbox', 0, 5, {}], ['bonk', 34, -8, { look: 0 }], ['bonk', 38, 0, { look: 2, h0: .6 }], ['bonk', 34, 8, { look: 3, h0: .7 }], ['culvert', 66, -5, {}], ['floor', 66, 5, {}]] },
  { name: 'Wood line', list: [['aframe', 0, -4, {}], ['log', 0, 4, {}], ['bonk', 30, 0, { look: 1 }], ['table', 48, -5, {}], ['deck', 50, 5, { h: 1.7 }]] },
  { name: 'Banked turns', list: [['roller', 0, -6, { h: .7, len: 12, n: 3, w: 10 }], ['berm', 52, -6, { h: 2, ang: 48, rad: 20, turn: 50 }], ['berm', 72, 3, { h: 2.2, ang: 50, rad: 16, turn: -100 }, 50], ['berm', 98, 3, { h: 2.2, ang: 50, rad: 16, turn: 100 }, -50]] },
  { name: 'Pipe and quarter', list: [['pipe', 0, 0, { len: 140 }], ['quarter', 175, 0, { h: 4.4, ang: 78, w: 16 }]] },
  { name: 'Pillow line', list: [['rock', 0, -3, { s: 4, flat: .7, seed: 2 }], ['rock', 13, 2, { s: 5, flat: .75, seed: 6 }], ['rock', 27, -2, { s: 4.6, flat: .7, seed: 9 }], ['log', 45, 4, { len: 10 }], ['lip', 62, 0, { h: 1.8, ang: 32, w: 7 }]] },
];
export const TEMPLATES = [
  { name: 'Blank slope', blurb: 'One long groomer. All yours.', spec: () => G0({ base: { type: 'gen', seed: 3, steep: 15, ridges: .4, bumps: .2, bowl: .4 } }) },
  { name: 'Slopestyle starter', blurb: 'Three jumps and three rail sections to rearrange.', spec: () => G0({ base: { type: 'gen', seed: 8, steep: 14, ridges: .6, bumps: .2, bowl: .6 }, layout: place([['gate', 984, 0], ['box', 900, 8, { len: 7 }], ['updown', 900, -6, { len: 11, h0: .4, rise: .7, flat: 4, w: .3 }], ['kicker', 780, 0, J(2.2, 32, 9, 15, 7)], ['battle', 650, 8], ['twin', 650, -8, { len: 11 }], ['gapjump', 520, 0, { h: 2.4, ang: 26, w: 8, gap: 12, top: 1.8, land: 18 }], ['stairset', 390, -8], ['snake', 390, 7, { len: 17, w: .3 }], ['kicker', 250, 0, J(4.6, 38, 20, 17, 9)]]) }) },
  { name: 'Urban sandbox', empty: true, blurb: 'Build a street line between storefronts. Switch districts, ride the stairs or film under the lights.', spec: () => G0({
    base: { type: 'gen', urban: 'brooklyn', seed: 72, steep: 10, ridges: .4, bumps: .25, bowl: 1 },
    v: 2, street: AVENUE, groom: { width: COMBED, smooth: 40, x0: 0 }, rough: 0, powder: .25, ice: .03,
    trees: { density: 0, line: 2300, size: 1 }, spawn: { x: 0, z: 978, h: 0 },
    env: { hour: 15, cloud: .54, haze: 1.6, snow: .18, wind: 1, valley: 0, seed: .72 },
    features: [
      { t: 'guardrail', x: 0, z: 956, r: 0, p: { len: 16 } },
      { t: 'stairs', x: -5, z: 958, r: 0, p: { left: 1 } },
      { t: 'bench', x: 5, z: 964, r: 0, p: {} },
      { t: 'ledge', x: 5, z: 935, r: 0, p: {} },
      { t: 'barrier', x: 0, z: 909, r: 0, p: {} },
      { t: 'container', x: -6, z: 914, r: 0, p: {} },
    ],
  }) },
  { name: 'Backcountry bowl', blurb: 'Deep snow, wild terrain, nothing groomed.', spec: () => G0({ groom: { width: 0, smooth: 40, x0: 0 }, rough: 2, powder: .95, trees: { density: .3, line: 2050, size: 1 }, base: { type: 'gen', seed: 21, steep: 21, ridges: 1, bumps: .9, bowl: 1 }, env: { hour: 15.2, cloud: .3, haze: 1, wind: 3, snow: 0, seed: .9 } }) },
  { name: 'Pipe yard', blurb: 'Two halfpipes side by side for long sessions.', spec: () => G0({ base: { type: 'gen', seed: 14, steep: 17, ridges: .5, bumps: .1, bowl: .3 }, groom: { width: 110, smooth: 40, x0: 0 }, layout: place([['pipe', 940, -24, { h: 6.7, w: 20, len: 200 }], ['pipe', 940, 24, { h: 4, w: 16, len: 200, ang: 74 }]]) }) },
];

export const png16 = url => unpack(String(url));
let meta, rings; const cache = new Map();
// the real land out to 98 km, for places that have the file (tools/dem/ring.py), if it was made for this very spot
const ringAt = async (id, m) => { const r = ringOf(await png16(`./assets/dem/${id}_ring.png`)); return r && Math.abs(r.at[0] - m.lat) + Math.abs(r.at[1] - m.lon) < 1e-4 && Math.abs(r.at[2] - m.bearing) < .1 ? r : null; };
// asked for twice it is fetched once: the start of the game asks early, while it is still building everything else
export function loadBase(id) { if (!cache.has(id)) { if (cache.size > 2) cache.delete(cache.keys().next().value); const p = fetchBase(id); cache.set(id, p); p.catch(() => { cache.delete(id); meta = null; }); } return cache.get(id); }
async function fetchBase(id) {
  const own = LOCATIONS[id]?.own, [m, ringed] = await Promise.all([own ? fetch(`./assets/dem/${id}.json`).then(r => r.json()) : (meta ||= fetch('./assets/dem/meta.json').then(r => r.json())).then(q => q[id]), rings ||= fetch('./assets/dem/rings.json').then(r => r.json()).catch(() => [])]);
  const f = k => unpack(`./assets/dem/${id}_${k}.png`, m[k]), [mid, far, play, ring, wood, skirt] = await Promise.all([f('mid'), f('far'), m.play ? f('play') : null, ringed.includes(id) ? ringAt(id, m) : null, m.trees ? png16(`./assets/dem/${id}_trees.png`) : null, m.skirt ? f('skirt') : null]), r = { skirt, mid: mid.h, far: far.h, ring, wood, lat: m.lat, bearing: m.bearing, own: play, cornices: m.cornices || [] }; if (play && m.stand) play.stand = standOf(m.stand); return r;
}
