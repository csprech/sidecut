// The things a park crew builds, as they are built: welded rails on splayed legs, boxes with a screwed-down plastic top, peeled logs on
// stumps, a wallride on a timber frame. The riding surfaces lie exactly where the physics has them; everything else is below or behind.
// Returns the places where the crew has shovelled snow against the feet.
import * as THREE from 'three';
import { K, SIGN } from './build.js';
import { furniture } from './street.js';
import { Site } from './site.js';
import { rng, lerp, clamp } from '../util.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), T4 = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), RY = a => new THREE.Matrix4().makeRotationY(a);
const STEEL = [.60, .61, .62], INK = [.022, .024, .028], LUMBER = [.42, .30, .185];
const PAINT = [[.028, .030, .035], [.52, .040, .025], [.025, .10, .30], [.70, .44, .025]], TOPS = [[.52, .040, .025], [.025, .125, .34], [.70, .44, .030], [.035, .037, .042]], HUE = [[.86, .16, .05], [.03, .23, .55], [.93, .62, .04], [.04, .42, .36]];

export function buildProps(g, list, ter) {
  const heaps = [], M = new THREE.Matrix4(), S = { T: ter, geo: () => g, at: Site.prototype.at }, G = (x, z) => ter.ground(x, z), heap = (x, z, r, h, a = 0, l = 0) => heaps.push({ x, z, r, h, a, l });
  const place = (o, u, v, y, ry = 0) => { const [x, z] = o.world(u, v); return T4(x, (y ?? 0) + G(x, z), z).multiply(M.makeRotationY(-(o.f.r || 0) + ry)).clone(); };
  // two splayed legs on foot plates, with a bar between them near the snow
  const legs = (q, s, w, splay, col, r = .024) => { const [a, b] = [-1, 1].map(k => { const x = q.x + s.x * (w + splay) * k, z = q.z + s.z * (w + splay) * k, y = G(x, z); const top = V(q.x + s.x * w * k, q.y, q.z + s.z * w * k), foot = V(x, y - .12, z), d = foot.clone().sub(top).normalize(); g.tube([top, foot], r, col, [.45, .35], 6, false); g.tube([top.clone().addScaledVector(d, -.004), top.clone().addScaledVector(d, .010), top.clone().addScaledVector(d, .024)], t => r * (1.55 - .55 * t), [.30, .27, .25], [.55, .5], 7, false); /* the weld */ if (q.y - y > .10) g.box(T4(x, y + .028, z).multiply(RY(Math.atan2(-s.z, s.x))), .17, .010, .12, col, [.5, .35]); const wind = (Math.sin(x * 7.1 + z * 3.3) + 1) * .5; heap(x + .05 * wind, z + .10 * wind, .25 + .11 * wind, .045 + .035 * wind, .4, .22 + .3 * wind); return V(x, y + .13, z); }); if (q.y - Math.min(a.y, b.y) > .22) g.tube([a, b], r * .8, col, [.45, .35], 6, false); };
  for (const o of list) {
    // Locations can load in any order, including on another player's machine.
    // Anchor paint, decals and wood knots to the feature instead of the global ID.
    const p = o.p, seed = Math.imul(Math.round(o.x*100), 73856093) ^ Math.imul(Math.round(o.z*100), 19349663);
    const id = (seed ^ (seed >>> 13)) >>> 0, variant = id & 3;
    const paint = ter.spec?.street ? [.086,.093,.1] : PAINT[variant];
    const topc = p.freight ? [.64,.15,.033] : ter.spec?.park === 'orbit' ? [.025,.12,.19] : ter.spec?.park === 'prism' ? [.23,.055,.32] : TOPS[variant];
    // Editable pieces share the feature mesh with their placement preview.
    if (o.d.cat === 'Street') { furniture(S, [o]); g.pen(); }
    // Street furniture and urban boxes/barriers are detailed in the same site cells as the surrounding buildings.
    if (p.bench || p.coping || p.planterBox || p.container || p.dock || p.jersey || p.dumpster || p.stall || p.quay || p.battleship || p.macba || p.emb || p.loveLedge || p.bridgeArch) continue;
    for (const R of o.rails) {
      const pts = R.pts.map(q => V(q[0], q[1], q[2])), n = pts.length - 1, along = i => pts[Math.min(i + 1, n)].clone().sub(pts[Math.max(i - 1, 0)]).normalize(), at = s => { let k = 0; while (k < R.pts.length - 2 && s > R.S[k + 1]) k++; const t = (s - R.S[k]) / (R.S[k + 1] - R.S[k]), d = pts[k + 1].clone().sub(pts[k]).normalize(); return { q: pts[k].clone().lerp(pts[k + 1], t), s: V(-d.z, 0, d.x).normalize(), d }; };
      if (R.kind === 'round') { // the tube turns down at both ends and goes into the snow
        const railCol = p.eltoro || p.eltoroRail || p.hollywood16 || p.multiStair ? [.032, .034, .038] : p.guardrail ? (o.d.cat === 'Street' ? [.085, .12, .16] : [.76, .79, .83]) : p.wharfRail ? [.14, .13, .12] : paint;
        const c = pts.map(q => q.clone().add(V(0, -R.r, 0))), bend = e => { const d = along(e ? n : 0).multiplyScalar(e ? 1 : -1), q = c[e ? n : 0], y = G(q.x, q.z); return [[.10, -.012], [.19, -.055], [.25, -.13], [.27, -.24]].map(([a, h]) => q.clone().addScaledVector(d, a).add(V(0, h, 0))).concat([q.clone().addScaledVector(d, .27).setY(y - .3)]); };
        g.pen(K.rail); g.tube([...bend(0).reverse(), ...c, ...bend(1)], R.r, railCol, p.guardrail ? [.34, .35] : [.42, .1], 14, false);
        if (p.guardrail) {
          // Japanese pedestrian guardrail: twin horizontal pipes on straight vertical posts.
          g.pen(K.frame);
          const low = c.map(q => q.clone().add(V(0, -.34, 0)));
          g.tube(low, R.r * .78, railCol, [.4, .25], 10, false);
        }
        if (p.wharfRail) {
          g.pen(K.timber);
          const low = c.map(q => q.clone().add(V(0, -.34, 0)));
          g.tube(low, .048, [.24, .17, .11], [.84, 0], 6, false);
        }
        g.pen(p.wharfRail ? K.timber : K.frame);
        const step = p.guardrail ? 2.1 : p.wharfRail ? 2.3 : 2.4;
        const m = Math.max(2, Math.round(R.len / step));
        for (let i = 0; i < m; i++) {
          const { q, s, d } = at((i + .5) / m * R.len); if (q.y - G(q.x, q.z) < .14) continue;
          const foot = G(q.x, q.z); q.y -= R.r * 2 + .02;
          if (p.stairs || p.guardrail || p.wharfRail || ter.spec?.street) {
            if (p.wharfRail) {
              g.box(T4(q.x, (foot + q.y) / 2, q.z).multiply(RY(Math.atan2(-d.z, d.x))), .13, q.y - foot + .25, .13, [.22, .15, .10], [.85, 0]);
            } else {
              // Weld the upright into the underside of the tube. Unlike a
              // park rail, there is no mounting plate between the two.
              q.y += .02 + R.r * .6;
              g.tube([V(q.x, foot - .18, q.z), q], p.guardrail ? .036 : .038, railCol, [.35, .5], 8);
              g.box(T4(q.x, foot + .02, q.z).multiply(RY(Math.atan2(-d.z, d.x))), .16, .03, .16, [.18, .20, .22], [.45, .4]);
            }
            continue;
          }
          g.box(T4(q.x, q.y + .012, q.z).multiply(RY(Math.atan2(-d.z, d.x))), .22, .012, .13, paint, [.45, .3]); legs(q, s, .03, .10 + .30 * clamp(q.y - foot), paint);
        }
        for (const e of [0, n]) { const d = along(e).multiplyScalar(e ? .27 : -.27); heap(c[e].x + d.x, c[e].z + d.z, .34, .08); } g.pen();
      } else if (R.kind === 'tube') { // a rolled pipe, open at the high end
        const c = pts.map(q => q.clone().add(V(0, -R.r, 0))), d = along(0), L = c[0].clone(), H = c[n].clone(); g.pen(K.rail); const P = Array.from({ length: 13 }, (_, i) => L.clone().lerp(H, i / 12)); g.tube(P, R.r, HUE[(id * 3) % 4], [.40, .06], 28, false); g.pen(); for (const [e, k] of [[L, -1], [H, 1]]) { const a = e.clone(), b = e.clone().addScaledVector(d, -k * .9); g.tube([a, b], R.r - .014, [.05, .05, .052], [.8, .2], 24); g.tube([e.clone().addScaledVector(d, -k * .035), e.clone().addScaledVector(d, k * .002)], R.r + .006, STEEL, [.3, 1], 28, false); }
        g.pen(K.frame); const m = Math.max(2, Math.round(R.len / 2.6)); for (let i = 0; i < m; i++) { const { q, s, d } = at((i + .5) / m * R.len); q.y -= R.r * 2; const y = q.y - G(q.x, q.z); if (y < .05) { heap(q.x, q.z, R.r * 1.5, .09); continue; } const w = R.r * .8; g.box(T4(q.x, q.y + .02, q.z).multiply(RY(Math.atan2(-d.z, d.x))), .10, .05, w * 2.2, INK, [.45, .3]); legs(q, s, w, .06 + .25 * clamp(y), INK, .03); } g.pen();
        const low = L.y < H.y ? L : H; heap(low.x, low.z, R.r * 2, .10);
      } else if (R.kind === 'log') { // a peeled trunk with the stubs of its branches, on stumps
        const ax = pts[n].clone().sub(pts[0]).normalize(), dn = V(0, -1, 0).addScaledVector(ax, ax.y).normalize().multiplyScalar(R.r) /* square to the trunk: straight down it would stand proud on a steep slope */, c = pts.map(q => q.clone().add(dn)), A = c[0], B = c[n], P = Array.from({ length: 15 }, (_, i) => A.clone().lerp(B, i / 14)), r = rng((id ^ 77) >>> 0), d = B.clone().sub(A).normalize(), s = V(-d.z, 0, d.x).normalize(); g.pen(K.log); g.tube(P, t => R.r * (1.06 - .13 * t + .025 * Math.sin(t * 23 + id) + .018 * Math.sin(t * 51)), [.3, .2, .12], [.9, 0], 18, false); g.pen(K.end); for (const [e, k] of [[A, -1], [B, 1]]) { const w = V(0, 0, 0).crossVectors(s, d), N = 18, q = R.r * (k < 0 ? 1.06 : .93) * 1.01, b = g.count; for (let i = 0; i <= N; i++) { const t = i / N * 6.2832; const x = e.clone().addScaledVector(d, k * .004).addScaledVector(s, Math.cos(t) * q).addScaledVector(w, Math.sin(t) * q); g.p.push(x.x, x.y, x.z); g.n.push(d.x * k, d.y * k, d.z * k); g.c.push(.50, .36, .22); g.m.push(.8, 0); g.t.push(K.end, t, q, 0); } g.p.push(e.x + d.x * k * .004, e.y + d.y * k * .004, e.z + d.z * k * .004); g.n.push(d.x * k, d.y * k, d.z * k); g.c.push(.50, .36, .22); g.m.push(.8, 0); g.t.push(K.end, 3.14, 0, 0); for (let i = 0; i < N; i++) g.x.push(b + N + 1, b + i, b + i + 1); }
        g.pen(K.bark); for (let i = 0; i < 9; i++) { const t = .06 + .88 * r(), a = (r() < .5 ? -1 : 1) * (1.75 + r() * 1.2), q = A.clone().lerp(B, t), w = s.clone().multiplyScalar(Math.sin(a)).add(V(0, Math.cos(a), 0)).addScaledVector(d, .25); g.tube([q.clone().addScaledVector(w, R.r * .85), q.clone().addScaledVector(w, R.r * 1.0 + .05 + r() * .12)], .016 + r() * .014, [.2, .14, .09], [.9, 0], 6); }
        const m = Math.max(2, Math.round(R.len / 3.4)); for (let i = 0; i < m; i++) { const { q } = at((i + .5) / m * R.len), y = G(q.x, q.z); q.y -= R.r * 1.85; if (q.y - y < .04) { heap(q.x, q.z, R.r * 2, .12); continue; } g.tube([V(q.x, y - .3, q.z), V(q.x, q.y + R.r * .25, q.z)], t => .19 - t * .03, [.2, .14, .09], [.9, 0], 10); heap(q.x, q.z, .42, .13); } g.pen();
      } else if (R.kind === 'wood') { // a picnic table
        const a = pts[0], b = pts[n], d = b.clone().sub(a), L = d.length(); d.normalize(); const s = V(-d.z, 0, d.x).normalize(), rot = Math.atan2(-d.z, d.x), slope = Math.asin(clamp(d.y, -1, 1)), m = a.clone().lerp(b, .5), put = (u, y, l, w, h, dl = 0) => { const q = m.clone().addScaledVector(s, u).addScaledVector(d, dl).add(V(0, y, 0)); g.box(T4(q.x, q.y, q.z).multiply(RY(rot)).multiply(new THREE.Matrix4().makeRotationZ(slope)), l, h, w, LUMBER, [.8, 0]); }; g.pen(K.plank); const np = Math.max(3, Math.round(R.r * 2 / .15)); for (let i = 0; i < np; i++) put((i + .5) / np * R.r * 2 - R.r, -.021, L, R.r * 2 / np - .012, .042); g.pen(K.timber);
        for (const k of [-1, 1]) for (const e of [.10, .24]) put(k * (R.r + e + .06), -.34, L, .13, .04); for (const e of [-1, 1]) { const q = m.clone().addScaledVector(d, e * (L / 2 - .32)), y = G(q.x, q.z); g.tube([q.clone().addScaledVector(s, -(R.r + .34)).add(V(0, -.375, 0)), q.clone().addScaledVector(s, R.r + .34).add(V(0, -.375, 0))], .038, LUMBER, [.8, 0], 4); for (const k of [-1, 1]) { const f = q.clone().addScaledVector(s, k * (R.r + .22)); g.tube([q.clone().addScaledVector(s, k * R.r * .55).add(V(0, -.05, 0)), V(f.x, G(f.x, f.z) - .15, f.z)], .042, LUMBER, [.8, 0], 4); heap(f.x, f.z, .3, .10); } } g.pen();
      } else { // a box: plastic on a steel frame, a steel edge to slide on, skirts along the sides
        const high = Math.max(...pts.map(q => q.y - G(q.x, q.z))), skirt = clamp(high * .55, .16, .34), w = R.r, name = pts.map((q, i) => i ? q.distanceTo(pts[i - 1]) : 0), big = name.indexOf(Math.max(...name)); let run = 0;
        for (let i = 0; i < n; i++) {
          const a = pts[i], b = pts[i + 1], d = b.clone().sub(a), L = d.length(); d.normalize(); const s = V(-d.z, 0, d.x).normalize(), q = (e, side, y) => e.clone().addScaledVector(s, side).add(V(0, y, 0)), tp = V(0, 1, 0); g.pen(K.plastic); g.quad(q(a, w - .03, 0), q(a, -w + .03, 0), q(b, -w + .03, 0), q(b, w - .03, 0), topc, [.28, w * 2 - .06], tp, [[run, w * 2 - .06], [run, 0], [run + L, 0], [run + L, w * 2 - .06]]); run += L;
          for (const k of [-1, 1]) { g.pen(K.rail); g.tube([q(a, k * (w - .015), -.02), q(b, k * (w - .015), -.02)], .022, STEEL, [.3, .8], 10, false); g.pen(K.frame); const e = k * (w - .012); g.quad(q(a, e, -.03), q(b, e, -.03), q(b, e, -skirt), q(a, e, -skirt), INK, [.5, .1]); g.quad(q(a, e * .96, -.03), q(b, e * .96, -.03), q(b, e * .96, -skirt), q(a, e * .96, -skirt), [.05, .05, .05], [.8, 0]); g.tube([q(a, e, -skirt), q(b, e, -skirt)], .016, INK, [.45, .4], 6, false);
            if (i + 1 === big && L > 2.2) { const h = Math.min(skirt - .075, .24), l = h * 6.4 / 2, c = a.clone().lerp(b, .5), y0 = -.045 - h, z0 = c.clone().addScaledVector(d, -l * k), z1 = c.clone().addScaledVector(d, l * k), f = k * (w - .012 + .004); g.sign(q(z0, f, y0), q(z1, f, y0), q(z1, f, y0 + h), q(z0, f, y0 + h), SIGN.black, .5); } }
        }
        g.pen(K.frame); for (const [e, k] of [[pts[0], 0], [pts[n], 1]]) { const d = along(k ? n : 0), s = V(-d.z, 0, d.x).normalize(), q = (u, y) => e.clone().addScaledVector(s, u).add(V(0, y, 0)); g.quad(q(w - .012, -.012), q(-w + .012, -.012), q(-w + .012, -skirt), q(w - .012, -skirt), INK, [.5, .1]); g.tube([q(-w, -.02), q(w, -.02)], .022, STEEL, [.3, .8], 8, false); }
        const m = Math.max(2, Math.round(R.len / 2.4)); for (let i = 0; i <= m; i++) { const { q, s, d } = at(clamp(i / m, .02, .98) * R.len); const y = q.y - skirt - G(q.x, q.z); if (y < .03) { for (const k of [-1, 1]) heap(q.x + s.x * w * k, q.z + s.z * w * k, .26, .06, Math.atan2(d.x, -d.z), R.len / m); continue; } q.y -= skirt; legs(q, s, w - .03, .05 + .16 * clamp(y), INK, .026); if (i && y > .35) { const h = at((i - .5) / m * R.len).q; for (const k of [-1, 1]) g.tube([V(q.x + s.x * (w - .03) * k, q.y - y * .75, q.z + s.z * (w - .03) * k), V(h.x + s.x * (w - .03) * k, h.y - skirt, h.z + s.z * (w - .03) * k)], .014, INK, [.45, .35], 5, false); } } g.pen();
      }
    }
    const t = o.f.t;
    if (t === 'wallride') {
      const run = o.d.geo(p).run, n = 9, at = (i, v, dy = .01) => { const u = lerp(-.8, run, i / n), [x, z] = o.world(u, v); return V(x, G(x, z) + o.d.h(p, { run }, u) + dy, z); };
      if (ter.spec?.street) {
        // Urban retaining bank matched to each famous spot's regional masonry using real PBR textures.
        const pk = ter.spec.theme || ter.spec.base?.urban || ter.spec.park;
        const bricky = pk === 'brooklyn' || pk === 'manhattan-bridge' || pk === 'sf-emb' || pk === 'socal-school' || pk === 'carlsbad-campus';
        const bright = pk === 'tokyo' || pk === 'tokyo-shibuya' || pk === 'artdeco-school' || pk === 'barcelona-macba' || pk === 'philly-civic';
        const tile = bricky ? [0, 1] : bright ? [1, 1] : [0, 0];
        const faceCol = bricky ? [1.05, .96, .92] : bright ? [.92, .93, .95] : [.76, .78, .82];
        const capCol = [.88, .88, .86];
        const back = (v, u, y) => { const [x, z] = o.world(u, v); return V(x, G(x, z) + y, z); };
        g.pen(K.masonry);
        for (let i = 0; i < n; i++) g.quad(at(i, 0), at(i, p.len), at(i + 1, p.len), at(i + 1, 0), i === n - 1 ? capCol : faceCol, i === n - 1 ? [0, 0] : tile);
        // Solid masonry retaining back & end walls
        const backU = run + .9;
        g.quad(at(n, 0), at(n, p.len), back(p.len, backU, p.h), back(0, backU, p.h), capCol, [0, 0]);
        g.quad(back(0, backU, p.h), back(p.len, backU, p.h), back(p.len, backU, -.4), back(0, backU, -.4), faceCol.map(c => c * .82), tile);
        for (const v of [0, p.len]) {
          for (let i = 0; i < n; i++) {
            const a = at(i, v), b = at(i + 1, v), c = back(v, backU, -.4);
            if (v === 0) g.quad(a, b, back(v, backU, p.h), c, faceCol.map(k => k * .85), tile);
            else g.quad(b, a, c, back(v, backU, p.h), faceCol.map(k => k * .85), tile);
          }
        }
        g.pen(K.rail); g.tube([at(n, 0, -.02), at(n, p.len, -.02)], .048, STEEL, [.32, .85], 12);
        if (pk === 'tokyo' || pk === 'tokyo-shibuya') { g.pen(K.neon); g.tube([at(n, 0, -.26), at(n, p.len, -.26)], .035, [.04, .74, 1], [.4, 0], 6); }
        for (let v = .5; v < p.len; v += 2.2) { const [x, z] = o.world(backU + .2, v); heap(x, z, .55, .14); }
        g.pen();
      } else {
        const m = p.len / 2, W = Math.min(m - .4, 2.1), dark = [.035, .037, .042], bands = [[0, m - W], [m - W, m + W], [m + W, p.len]];
        for (let i = 0; i < n; i++) for (const [j, [a, b]] of bands.entries()) { if (j === 1 && (i === 5 || i === 6)) { const [x, y, w, h] = SIGN.black, k = i - 5; g.sign(at(i, b), at(i, a), at(i + 1, a), at(i + 1, b), [x, y + h * k / 2, w, h / 2], .45); } else { g.pen(K.plastic); g.quad(at(i, a), at(i, b), at(i + 1, b), at(i + 1, a), i === n - 1 ? [.62, .63, .62] : dark, [.32, 0]); } }
        g.pen(K.timber); { const [bx, bz] = o.world(.022, 0), bk = V(bx - o.x, -.008, bz - o.z); for (let i = 0; i < n; i++) g.quad(at(i, 0).add(bk), at(i, p.len).add(bk), at(i + 1, p.len).add(bk), at(i + 1, 0).add(bk), [.40, .29, .18], [.85, 0]); } // plywood on the back
        g.pen(K.rail); g.tube([at(n, 0, -.02), at(n, p.len, -.02)], .05, STEEL, [.3, .9], 12); g.pen(K.timber); const back = (v, u, y) => { const [x, z] = o.world(u, v); return V(x, G(x, z) + y, z); }, np = Math.max(3, Math.round(p.len / 1.5) + 1); for (let i = 0; i < np; i++) { const v = .08 + (p.len - .16) * i / (np - 1), rib = [3, 4, 5, 6, 7, 8, 9].map(k => { const q = at(k, v), [x, z] = o.world(.09, 0); return q.add(V(x - o.x, -.03, z - o.z)); }); g.tube(rib, .05, LUMBER, [.85, 0], 4, false); g.tube([back(v, run + .10, p.h - .08), back(v, run + .10, -.3)], .055, LUMBER, [.85, 0], 4, false); g.tube([back(v, run + .12, p.h * .72), back(v, run + 1.25, -.2)], .05, LUMBER, [.85, 0], 4, false); g.tube([back(v, run + .10, p.h * .35), back(v, run * .38, p.h * .30)], .045, LUMBER, [.85, 0], 4, false); const [x, z] = o.world(run + 1.2, v); heap(x, z, .4, .14); const [x1, z1] = o.world(run + .1, v); heap(x1, z1, .45, .12); } for (const y of [.3, .66, .95]) g.tube([back(.02, run + .16, p.h * y), back(p.len - .02, run + .16, p.h * y)], .042, LUMBER, [.85, 0], 4); g.pen();
      }
    }
    else if (t === 'roof') { const e = (v, k, y) => { const [x, z] = o.world(k, v); return V(x, y + lerp(G(...o.world(0, 0)), G(...o.world(0, p.len)), clamp(v / p.len)), z); }, a = -.35, b = p.len + .35, tile = [.075, .082, .09], brick = [.36, .33, .30], ey = p.h0 - .95; g.pen(K.frame); for (const k of [-1, 1]) { for (let i = 0; i < 5; i++) { const f = i / 5, f1 = (i + 1.12) / 5, hh = q => p.h0 - .1 - .95 * Math.pow(q, .8), w = q => k * (p.w / 2 + q * 1.35); g.quad(e(a, w(f), hh(f) + .05), e(b, w(f), hh(f) + .05), e(b, w(f1), hh(f1)), e(a, w(f1), hh(f1)), tile, [.7, .1]); } g.pen(K.timber); g.quad(e(.15, k * 1.25, ey + .1), e(p.len - .15, k * 1.25, ey + .1), e(p.len - .15, k * 1.25, -.6), e(.15, k * 1.25, -.6), brick, [.85, 0]); g.pen(K.frame); } g.pen(K.timber); for (const v of [.15, p.len - .15]) { g.quad(e(v, -1.25, -.6), e(v, 1.25, -.6), e(v, 1.25, ey + .1), e(v, -1.25, ey + .1), brick, [.85, 0]); g.quad(e(v, -1.25, ey + .1), e(v, 1.25, ey + .1), e(v, .1, p.h0 - .15), e(v, -.1, p.h0 - .15), [.10, .105, .11], [.6, 0]); } g.pen(); for (let v = .4; v < p.len; v += 1.3) for (const k of [-1, 1]) { const [x, z] = o.world(k * 1.35, v); heap(x, z, .5, .2, o.f.r || 0, 1.3); } }
    else if (t === 'dropin') {
      // Real street-snowboarding scaffolding & plywood snow drop-in ramp tower!
      const D = p.deck || 3.5, L = p.len || 16, hw = p.w / 2, H = v => o.d.h(p, v);
      const P = (u, v, y) => { const [x, z] = o.world(u, v); return V(x, G(x, z) + y, z); };
      const galv = [.54, .56, .58], ply = [.48, .35, .21], plyDark = [.34, .24, .14];
      // Galvanized steel scaffold bays supporting the deck & upper half of the snow transition
      const vs = [0, D * .55, D, D + L * .22, D + L * .45, D + L * .68];
      const scafCol = [.26, .28, .31], accentCol = [.78, .22, .05];
      g.pen(K.frame);
      for (const k of [-1, 1]) {
        const uOut = k * (hw + .26);
        for (let i = 0; i < vs.length; i++) {
          const v = vs[i], hv = H(v);
          if (hv < .45) continue;
          const topY = v <= D + .1 ? hv + 1.09 : hv + .18;
          g.tube([P(uOut, v, -.25), P(uOut, v, topY)], .048, scafCol, [.42, .55], 6);
          // Clamp collars at the handrail joints and a capped tube end.
          if (v <= D) for (const h of [.52, 1.02]) {
            g.tube([P(uOut, v, hv + h - .06), P(uOut, v, hv + h + .06)], .065, galv, [.38, .62], 8);
          }
          g.tube([P(uOut, v, topY), P(uOut, v, topY + .045)], .052, INK, [.65, 0], 8);
          if (i > 0) {
            const vp = vs[i - 1], hp = H(vp);
            for (const level of [1.2, 2.6, 4.0]) {
              if (level < Math.min(hv, hp) - .15) {
                g.tube([P(uOut, vp, level), P(uOut, v, level)], .036, scafCol, [.42, .55], 5, false);
              }
            }
            const hiA = Math.max(.35, hp - .25), hiB = Math.max(.35, hv - .25);
            g.tube([P(uOut, vp, .25), P(uOut, v, hiB)], .028, scafCol, [.42, .55], 4, false);
            g.tube([P(uOut, vp, hiA), P(uOut, v, .25)], .028, scafCol, [.42, .55], 4, false);
            if (v <= D + .1) {
              g.tube([P(uOut, vp, hp + .52), P(uOut, v, hv + .52)], .032, scafCol, [.42, .55], 5, false);
              g.tube([P(uOut, vp, hp + 1.02), P(uOut, v, hv + 1.02)], .038, accentCol, [.42, .35], 5, false);
            }
          }
        }
      }
      // Back scaffold cross-frame & safety handrail behind the rider
      g.tube([P(-hw - .26, 0, p.h + .52), P(hw + .26, 0, p.h + .52)], .034, scafCol, [.42, .55], 5, false);
      g.tube([P(-hw - .26, 0, p.h + 1.02), P(hw + .26, 0, p.h + 1.02)], .042, accentCol, [.42, .35], 5, false);
      g.tube([P(-hw - .26, 0, .3), P(hw + .26, 0, p.h - .3)], .028, scafCol, [.42, .55], 5, false);
      g.tube([P(hw + .26, 0, .3), P(-hw - .26, 0, p.h - .3)], .028, scafCol, [.42, .55], 5, false);
      // Weathered plywood retaining side-boards along the upper ramp.
      for (const k of [-1, 1]) {
        const uPly = k * (hw + .14);
        for (let i = 0; i < vs.length - 1; i++) {
          const v0 = vs[i], v1 = vs[i + 1], h0 = H(v0), h1 = H(v1);
          if (h0 < .35) continue;
          const a = P(uPly, v0, Math.max(0, h0 - .95)), b = P(uPly, v1, Math.max(0, h1 - .95));
          const c = P(uPly, v1, h1 + .05), d = P(uPly, v0, h0 + .05);
          // The exposed plywood edge has thickness and a steel fixing
          // strap at each upright, tying it back to the scaffold.
          const outside = uPly + k * .045;
          g.pen(K.timber);
          g.quad(a, b, c, d, ply, [.84, 0]);
          g.quad(d, c, P(outside, v1, h1 + .05), P(outside, v0, h0 + .05), ply, [.77, 0]);
          g.quad(P(outside, v0, h0 + .05), P(outside, v1, h1 + .05),
            P(outside, v1, Math.max(0, h1 - .95)), P(outside, v0, Math.max(0, h0 - .95)), plyDark, [.85, 0]);
          g.pen(K.frame);
          g.box(place(o, k * (hw + .2), v0, h0 - .085), .16, .30, .075, galv, [.45, .55]);
          g.tube([P(uPly, v0, h0 - .04), P(uPly - k * .04, v0, h0 - .04)], .019, INK, [.38, .42], 6);
        }
      }
      g.pen(K.timber);
      // Back plywood retaining panel + timber climb ladder on the left rear corner
      g.quad(P(-hw - .14, -.08, 0), P(hw + .14, -.08, 0), P(hw + .14, -.08, p.h + .05), P(-hw - .14, -.08, p.h + .05), plyDark, [.86, 0]);
      const lx = -hw - .55;
      g.tube([P(lx - .24, -.45, -.2), P(lx - .24, -.12, p.h + .2)], .036, LUMBER, [.85, 0], 5);
      g.tube([P(lx + .24, -.45, -.2), P(lx + .24, -.12, p.h + .2)], .036, LUMBER, [.85, 0], 5);
      const rungs = Math.max(4, Math.round(p.h / .36));
      for (let r = 1; r <= rungs; r++) {
        const t = r / rungs, ry = t * p.h, rv = lerp(-.45, -.12, t);
        g.tube([P(lx - .24, rv, ry), P(lx + .24, rv, ry)], .02, LUMBER, [.85, 0], 4, false);
      }
      // Shoveled snow mounds piled around the base of the drop-in flanks
      for (let v = D; v <= D + L; v += 3.2) for (const k of [-1, 1]) {
        const [hx, hz] = o.world(k * (hw + .65), v);
        heap(hx, hz, .75, .18);
      }
      g.pen();
    }
    else if (t === 'deck') { g.pen(K.bark); const bark = i => { const s = .75 + .5 * ((i * 7 + id * 3) % 5) / 5; return [.20 * s, .14 * s, .09 * s]; }, n = Math.max(2, Math.ceil(p.h / .3)), P = (u, v, y) => { const [x, z] = o.world(u, v); return V(x, G(x, z) + y, z); }, H = v => o.d.h(p, v); for (let i = 0; i <= n; i++) { const y = -.25 + (p.h + .1) * i / n; g.tube([P(-p.w / 2 - .35, p.len + .06, y), P(p.w / 2 + .35, p.len + .06, y)], .15, bark(i), [.95, 0], 9); } for (const k of [-1, 1]) for (let i = 0; i < n; i++) { const y = p.h * (i + .7) / n - .12; let v0 = p.len; while (v0 > 0 && H(v0) > y + .1) v0 -= .2; if (p.len - v0 > .6) g.tube([P(k * (p.w / 2 + .2), v0, y), P(k * (p.w / 2 + .2), p.len + .3, y)], .13, bark(i + 3), [.95, 0], 9); } for (const k of [-1, 1]) g.tube([P(k * (p.w / 2 + .1), p.len + .26, -.5), P(k * (p.w / 2 + .1), p.len + .26, p.h + .15)], .11, bark(k + 5), [.95, 0], 9); g.pen(); for (let u = -p.w / 2; u <= p.w / 2; u += 1.1) { const [x, z] = o.world(u, p.len + .35); heap(x, z, .8, .3); } }
    else if (t === 'wall') { const n = Math.floor(p.len / 2.4); for (let i = 0; i < n; i++) for (const k of [-1, 1]) g.box(place(o, k * .85, 1.2 + i * 2.4, p.h + .3), .42, .85, 1.35, [.8, .84, .88], [.8, 0]); const jt = [.5, .57, .66], fs = (k, v, y) => { const [x, z] = o.world(k * (1.13 + (p.h - y) / 4), v); return V(x, G(x, z) + y, z); }, bar = (k, a, b, y, t) => g.quad(fs(k, a, y + t), fs(k, b, y + t), fs(k, b, y), fs(k, a, y), jt, [.9, 0]); for (const k of [-1, 1]) for (let y = p.h - .5, r = 0; y > .1; y -= .55, r++) for (let v = .6; v < p.len - 1.9; v += 1.4) { bar(k, v, v + 1.4, y, .035); const q = v + (r % 2) * .7; g.quad(fs(k, q, y + .55), fs(k, q + .035, y + .55), fs(k, q + .035, y), fs(k, q, y), jt, [.9, 0]); } }
    else if (t === 'flags') { for (const k of [-1, 1]) { const m = place(o, k * p.w / 2, 0, 0), b = V(0, 0, 0).applyMatrix4(m); g.pen(K.pole, G); g.tube([b.clone().add(V(0, -.3, 0)), b.clone().add(V(0, 1.75, 0))], .014, [.55, .40, .20], [.6, 0], 6); g.flag(b.clone().add(V(0, 1.05, 0)), V(0, 1, 0), .66, .5, id & 1 ? SIGN.dark : SIGN.red, .55, 5, 3); g.pen(); heap(b.x, b.z, .2, .05); } }
    else if (t === 'fence') Site.prototype.net.call(S, Array.from({ length: Math.max(2, Math.round(p.len / 10) + 1) }, (_, i, a) => o.world(0, p.len * i / (Math.max(2, Math.round(p.len / 10) + 1) - 1))), 1.45);
    else if (t === 'sign') { g.pen(K.timber); const m = place(o, 0, 0), q = (u, y, v) => V(u, y, v).applyMatrix4(m); g.tube([q(0, -.4, 0), q(0, 2.35, 0)], .05, [.34, .25, .16], [.8, 0], 8); g.box(m.clone().multiply(T4(0, 1.98, .05)), .74, .74, .03, [.70, .70, .69], [.6, 0]); g.sign(q(-.35, 1.63, .07), q(.35, 1.63, .07), q(.35, 2.33, .07), q(-.35, 2.33, .07), [SIGN.green, SIGN.blue, SIGN.red, SIGN.diamond][p.d], .5); g.pen(); const [x, z] = o.world(0, 0); heap(x, z, .4, .14); }
    else if (t === 'cannonball') o.gun = Site.prototype.gun.call(S, o.x, o.z, V(o.s, .35, -o.c).normalize(), g, heaps, p.on);
  }
  return heaps;
}
