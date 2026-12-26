// What the mountains of a place are made of, and how high its winter reaches. A place may say so itself: spec.rock is the name of a kind or { kind, ...own values }, spec.far { bare, ice, land, hold }. hold: how much steeper than usual snow stays on far faces, as rise per metre (0; .3 where wet sea storms plaster the walls, -.1 in a dry climate).
// col, col2: the dry stone in sunlight, light and dark, between which beds and patches change (weathered faces reflect less than a fresh break: granite .2 to .35, gneiss and schist .1 to .2, limestone .25 to .4, basalt .06 to .12).
// ribs: how deep gullies cut the faces. beds: how strongly layers step them, thick: metres from one ledge to the next (far), step: metres between ledges up close, dip: metres a bed rises per metre along, to: toward which side of the compass. joint: metres between the cracks that part the blocks. cleave: foliation/sheet sharpness. streak: wet/ice streak strength. rough: dry stone roughness. columns: 1 where a thick flow of lava cooled slowly and parted into upright columns.
export const KINDS = {
  granite: { col: [.350, .322, .290], col2: [.195, .186, .178], ribs: 1.1, beds: .10, thick: 70, step: 9.0, dip: .20, to: 40, joint: 2.6, cleave: .15, streak: .38, rough: .74 },
  gneiss: { col: [.225, .208, .190], col2: [.125, .120, .117], ribs: 1, beds: .32, thick: 55, step: 4.5, dip: .35, to: 70, joint: 1.7, cleave: .55, streak: .52, rough: .72 },
  schist: { col: [.175, .168, .160], col2: [.098, .098, .100], ribs: 1, beds: .35, thick: 36, step: 2.8, dip: .60, to: 30, joint: .9, cleave: .85, streak: .58, rough: .62 },
  slate: { col: [.165, .174, .188], col2: [.082, .088, .098], ribs: .95, beds: .70, thick: 32, step: 1.8, dip: .65, to: 45, joint: .75, cleave: .95, streak: .62, rough: .56 },
  greywacke: { col: [.205, .197, .185], col2: [.125, .122, .120], ribs: 1.15, beds: .26, thick: 40, step: 4.0, dip: 1.1, to: 290, joint: .8, cleave: .50, streak: .48, rough: .78 },
  limestone: { col: [.330, .306, .270], col2: [.200, .188, .170], ribs: .75, beds: 1, thick: 85, step: 5.5, dip: .12, to: 160, joint: 1.9, cleave: .25, streak: .32, rough: .78 },
  sandstone: { col: [.285, .180, .130], col2: [.165, .108, .084], ribs: .6, beds: 1, thick: 45, step: 3.6, dip: .18, to: 230, joint: 2.4, cleave: .20, streak: .22, rough: .84 },
  basalt: { col: [.118, .104, .094], col2: [.062, .058, .056], ribs: .8, beds: .9, thick: 28, step: 4.2, dip: .05, to: 90, joint: 1.1, cleave: .70, streak: .55, rough: .76, columns: 1 },
  andesite: { col: [.182, .150, .128], col2: [.100, .086, .078], ribs: .9, beds: .5, thick: 60, step: 5.5, dip: .25, to: 120, joint: 1.5, cleave: .40, streak: .42, rough: .82 },
  volcanic: { col: [.148, .124, .112], col2: [.072, .064, .060], ribs: .85, beds: .65, thick: 42, step: 3.8, dip: .18, to: 110, joint: 1.2, cleave: .55, streak: .48, rough: .84 },
  scree: { col: [.150, .120, .102], col2: [.084, .070, .062], ribs: .7, beds: .25, thick: 40, step: 3.5, dip: .30, to: 180, joint: .7, cleave: .30, streak: .26, rough: .86 },
};
// bare: below this height the ground shows, in brown and grey (metres above the sea). ice: lakes above this height are frozen over
const AT = {
  mammoth: ['andesite', 1650, 2400, { col: [.27, .235, .205] }], laax: ['limestone', 620, 900], whistler: ['granite', 120, 500], niseko: ['andesite', -99, 600], thompson: ['schist', -99, 30], jackson: ['limestone', -99, 0, { dip: .25 }], selector: ['limestone', -99, 0, { dip: .25 }], corbets: ['limestone', -99, 0, { dip: .25 }],
  baldface: ['granite', 300, 900], aspen: ['sandstone', 1900, 2000], montana: ['gneiss', 300, 700], livigno: ['gneiss', 700, 900], genting: ['granite', 1650, 0, { col: [.29, .25, .21] }], phoenix: ['granite', 700, 150], rosa: ['schist', 620, 900], haines: ['gneiss', -99, 60], palisades: ['granite', 1400, 1950], timberline: ['scree', 650, 1100], meadows: ['scree', 650, 1100],
  portillo: ['andesite', 1900, 2500, { col: [.205, .155, .125] }], verbier: ['gneiss', 720, 1000], chamonix: ['granite', 600, 1000, { col: [.360, .315, .265] }], lofoten: ['gneiss', -99, 40], iceland: ['basalt', -99, 30], greenland: ['gneiss', -99, 20], toubkal: ['andesite', 2100, 2600, { col: [.225, .155, .120] }], kamchatka: ['scree', -99, 10], annapurna: ['limestone', 2900, 3500, { dip: .45 }], rishiri: ['andesite', -99, 100], aoraki: ['greywacke', 950, 1500], antarctica: ['gneiss', -999, 1, { col: [.165, .150, .140] }],
};
export function stoneOf(T) { // T: terrain. Everything the pictures need, with directions turned into x and z of the place
  const s = T.spec || {}, a = AT[s.base?.loc] || ['gneiss', -999, 900], r = s.rock, o = typeof r === 'string' ? { kind: r } : r || {}, kind = o.kind in KINDS ? o.kind : a[0], k = { kind, ...KINDS[kind], ...(o.kind && o.kind !== a[0] ? {} : a[3]), ...o }, w = (k.to - (T.bearing ?? 150)) * Math.PI / 180;
  return { ...k, lean: [-Math.sin(w) * k.dip, Math.cos(w) * k.dip], bare: a[1], ice: a[2], land: [.150, .118, .078], ...(s.far || {}) };
}
