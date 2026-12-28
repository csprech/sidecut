// What is drawn on the hill has to agree with what the rider meets: rails and boxes where he slides, no steel across a course, boulders inside the shape he hits, nobody standing in the way.
import { real } from './lib.mjs'; import { LOCATIONS, locSpec } from '../src/world.js'; import { Geo, K } from '../src/render/build.js'; import { buildProps } from '../src/render/parkBuild.js'; import { Site, contest, wild } from '../src/render/site.js'; import { resort } from '../src/render/resort.js'; import { rocks } from '../src/render/rocks.js';
import * as THREE from 'three'; import { join } from '../src/render/build.js'; import { runs, viewOf } from '../src/render/runs.js'; import { DRESS } from '../src/render/hood.js';
let bad = 0; const ok = (c, s) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + s); }, V = process.argv[2] === 'v', SOFT = new Set([K.net, K.pole, K.flag, K.snow, K.print]);
let rails = 0, off = 0, worst = 0, domes = 0, over = 0;
for (const id of Object.keys(LOCATIONS)) {
  const spec = locSpec(id), T = real(id, spec); for (const o of T.features) {
    for (const { pts } of o.rails) for (let j = 1; j < pts.length; j++) {
      const a = pts[j-1], b = pts[j], steps = Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])*2);
      for (let i = 0; i <= steps; i++) {
        const [x,y,z] = a.map((v,k) => v+(b[k]-v)*i/steps);
        if (y - T.height(x,z) < .05) throw Error(id + ' buried ' + o.f.t + ' at ' + x + ', ' + z);
      }
    }
    if (o.rails.length) { const g = new Geo(); buildProps(g, [o], T); for (const R of o.rails) for (let i = 1; i < R.pts.length; i++) for (const q of [.3, .7]) { const p = [0, 1, 2].map(k => R.pts[i - 1][k] + (R.pts[i][k] - R.pts[i - 1][k]) * q); let top = -1e9; // the highest triangle right over the line
        for (let n = 0; n < g.x.length; n += 3) { const [a, b, c] = [0, 1, 2].map(k => g.x[n + k] * 3), P = g.p, d = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2]); if (Math.abs(d) < 1e-9) continue; const u = ((P[b + 2] - P[c + 2]) * (p[0] - P[c]) + (P[c] - P[b]) * (p[2] - P[c + 2])) / d, v = ((P[c + 2] - P[a + 2]) * (p[0] - P[c]) + (P[a] - P[c]) * (p[2] - P[c + 2])) / d; if (u < 0 || v < 0 || u + v > 1) continue; const y = P[a + 1] * u + P[b + 1] * v + P[c + 1] * (1 - u - v); if (y < p[1] + .4) top = Math.max(top, y); }
        const e = top - p[1]; rails++; if (Math.abs(e) > .06) { off++; if (V) console.log(id, o.f.t, JSON.stringify(o.p), R.kind, R.r, e.toFixed(3)); } worst = Math.max(worst, Math.abs(e)); } }
    if (o.d.rock) { const r = rocks([o], T); for (const g of [r.rock, r.snow]) { const P = g.attributes.position.array; for (let i = 0; i < P.length; i += 3) { const e = Math.hypot(P[i] - o.x, P[i + 2] - o.z); if (e > o.p.s * .787 * .97) continue; domes++; if (P[i + 1] > T.height(P[i], P[i + 2]) + .09) over++; } } }
  }
  const S = new Site(T); if (DRESS[spec.dress]) DRESS[spec.dress](S, spec); else if (T.lines?.length) contest(S, spec); else if (T.glade) wild(S, T.glade); else if (spec.lift) resort(S, spec); else continue;
  let steel = 0, inside = 0; const lane = (x, z) => { if (T.lines?.length) return T.lines.some(l => { const [s, u] = l.local(x, z), W = l.w / 2; return s < l.L - 12 && Math.abs(u) < W - 2 && l.runs.some(q => s > (q.from ?? 9) + 3 && Math.abs(u - (q.u || 0)) < 2.8); }); return Math.abs(x - T.pathX[Math.max(0, Math.min(2047, Math.round(z + 1024)))]) < (T.glade ? 3 : 5) && z > -900; };
  for (const g of S.cells.values()) for (let i = 0; i < g.count; i++) { if (SOFT.has(g.t[i * 4])) continue; const x = g.p[i * 3], z = g.p[i * 3 + 2], h = g.p[i * 3 + 1] - T.height(x, z); if (h > .15 && h < 2.4 && lane(x, z)) { steel++; if (V && steel < 4) console.log(id, 'steel', x.toFixed(1), z.toFixed(1), h.toFixed(2), 'kind', g.t[i * 4]); } } for (const p of S.people) if (Math.abs(p.y - T.height(p.x, p.z)) < .5 && lane(p.x, p.z)) { inside++; if (V) console.log(id, 'person', T.lines?.length ? T.lines.map(l => l.local(p.x, p.z).map(v => v.toFixed(1)).join(',')).join(' ') : (p.x - T.pathX[Math.round(p.z + 1024)]).toFixed(1) + ' ' + p.z.toFixed(0)); }
  ok(!steel && !inside && S.people.length > 40, `${id}: the way down is free (${S.people.length} people, ${S.cells.size} squares built on${steel ? ', ' + steel + ' corners of steel in the way' : ''}${inside ? ', ' + inside + ' people in the way' : ''})`);
}
ok(!off, `${rails} places along rails, boxes and logs: drawn where they are ridden, at most ${(worst * 100).toFixed(1)} cm off${off ? ', ' + off + ' too far' : ''}`); ok(!over, `${domes} points of boulders and the snow on them: ${over} above the shape the rider hits`);
{ // few draw calls: whatever is in view lies inside a run that is drawn, and joined pieces keep their corners
  const cam = new THREE.PerspectiveCamera(62, 16 / 9, .1, 9000), tiles = []; let at = 0, seen = 0, lost = 0, drawn = 0; for (let i = 0; i < 40; i++) { const a = i / 40 * 6.28, x = Math.sin(a) * 1500, z = -Math.cos(a) * 1500, n = 100 + i * 37 % 900; tiles.push({ m: { visible: false, geometry: {} }, at, n, box: new THREE.Box3(new THREE.Vector3(x - 150, 0, z - 150), new THREE.Vector3(x + 150, 60, z + 150)) }); at += n; }
  for (let k = 0; k < 200; k++) { cam.position.set(Math.sin(k) * 400, 40, Math.cos(k * 1.7) * 900); cam.rotation.set(-.1, k * .37, 0); const v = viewOf(cam); runs(tiles, v); const R = tiles.filter(t => t.m.visible).map(t => [t.at, t.at + t.m.geometry.instanceCount]); drawn += R.length; for (const t of tiles) if (v.intersectsBox(t.box)) { seen++; if (!R.some(([a, b]) => a <= t.at && b >= t.at + t.n)) lost++; } }
  const a = new Geo(), b = new Geo(); a.box(new THREE.Matrix4(), 1, 2, 3, [1, 0, 0]); b.box(new THREE.Matrix4().makeTranslation(9, 0, 0), 1, 1, 1, [0, 1, 0]); const J = join([a, b]).parts[1], P = J.g.attributes.position, X = J.g.index; let wrong = 0; for (let i = 0; i < J.count; i++) for (let c = 0; c < 3; c++) if (Math.abs(P.array[X.array[J.start + i] * 3 + c] - b.p[b.x[i] * 3 + c]) > 1e-6) wrong++;
  ok(!lost && !wrong && drawn < seen / 3, `${seen} tiles in view, ${lost} missed, ${(drawn / 200).toFixed(1)} calls a frame for ${(seen / 200).toFixed(1)} tiles`); }
process.exit(bad ? 1 : 0);
