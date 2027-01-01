// What the snow, the legs and the air do to a rider, held against rough real figures (tools/figures.mjs prints the full table). Part of: npm test
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { slope, I0 } from './lib.mjs'; import { Rider, ASSIST } from '../src/physics.js'; import { CATALOG } from '../src/features.js'; import { airDensity } from '../src/cliff.js'; import { baseMu, snowAt, tempOf } from '../src/snowpack.js';
// groomed, powder, ice as the ground stores them, and the air temperature
const SNOW = { ice: [1, 0, 1, -8], hard: [1, 0, .12, -14], groomed: [1, 0, 0, -6], packed: [.15, .35, 0, -6], deep: [0, .97, 0, -9], slush: [1, 0, 0, 7], crust: [0, .75, .7, -6] }, G = 9.81, AS = ['chill', 'standard', 'sim'], wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), dir = v => Math.atan2(v.x, -v.z), S = {};
const hill = (deg, k = 'groomed') => { const T = S[deg] ||= (() => { const T = slope(deg), old = T.surface.bind(T); T.surface = (x, z, o) => { old(x, z, o); [o.groom, o.powder, o.ice] = SNOW[T.lies]; return o; }; return T; })(); T.lies = k; T.spec.env = { ...T.spec.env, temp: SNOW[k][3] }; T.pack = null; return T; };
const go = (T, v, plan, secs, as = 'standard', o = {}) => { const R = new Rider(T); R.assist = ASSIST[as]; R.setup.goofy = !!o.goofy; R.reset(0, 700, o.h || 0); R.v.copy(R.f).multiplyScalar(v * (o.sw || 1)); for (let i = 0; i < secs * 240; i++) { const I = I0(); if (plan(I, R, i / 240) === false || R.mode === 'bail') break; R.sub(I); R.events.length = 0; } return R; };
const side = (k, lx = .7) => { let last, g = 0, n = 0; go(hill(13, k), 12, (I, R, t) => { I.lx = t > .5 ? lx : 0; const d = dir(R.v); if (t > .9 && t < 1.9) { g += Math.abs(wrap(d - last)) * 240 * R.speed / G; n++; } last = d; }, 2); return g / n; };
const brake = k => { let a, b; go(hill(8, k), 11.5, (I, R) => { I.lt = I.lx = 1; const s = R.v.length(); if (!a && s < 11.1) a = R.p.clone(); b = R.p.clone(); if (s < .6) return false; }, 15); return a.distanceTo(b); };
const glide = (k, v = 8) => { let a, b, y, z; go(hill(0, k), v, (I, R, t) => { if (t < .4) { a = R.speed; y = R.p.y; } b = R.speed; z = R.p.y; }, .9); const u = (a + b) / 2; return ((a - b) / .5 - .5 * .6 * u * u / 76) / G + (y - z) / (u * .5); };

test('every kind of snow rides its own way: how hard an edge holds, how far a stop takes, how well the base glides', () => {
  const h = {}, b = {}, g = {}; for (const k in SNOW) { h[k] = side(k); b[k] = brake(k); g[k] = glide(k); }
  assert.ok(h.ice < h.crust && h.crust < h.slush && h.slush < h.hard && h.hard < h.groomed && h.deep < h.packed && h.packed < h.groomed, 'side hold ' + JSON.stringify(h)); assert.ok(h.ice < .5 && h.groomed > 1, 'ice against groomed ' + h.ice + ' ' + h.groomed);
  assert.ok(b.ice > 20 && b.ice < 35, 'stopping on ice ' + b.ice); assert.ok(b.groomed > 9 && b.groomed < 16, 'stopping on groomed ' + b.groomed); assert.ok(b.deep < b.packed && b.packed < b.groomed && b.groomed < b.hard, 'stops ' + JSON.stringify(b));
  assert.ok(g.ice > .015 && g.ice < .04 && g.groomed > .025 && g.groomed < .055 && g.packed > g.groomed && g.deep > 1.6 * g.packed, 'glide ' + JSON.stringify(g));
});
test('a turn loads the legs, going over to the other edge takes the load off', () => {
  let mx = 0, mn = 9; go(hill(13), 13, (I, R, t) => { I.lx = t < .5 ? 0 : t < 1.7 ? .75 : t < 1.85 ? 0 : -.75; if (t > .9 && t < 1.7) mx = Math.max(mx, R.load); if (t > 1.7 && t < 2.3) mn = Math.min(mn, R.load); }, 2.3); assert.ok(mx > 1.5 && mx < 2.4, 'in the turn ' + mx); assert.ok(mn < .5, 'between ' + mn);
});
test('a small shift onto the leading foot tightens a carve without lifting the tail, including switch', () => {
  for (const sw of [1, -1]) for (const lx of [.55, -.55]) {
    const turns = [-.35, 0, .35].map(ly => {
      const R = go(hill(13), 12, (I, R, t) => {
        if (t > .3) I.lx = lx;
        if (t > .6) I.ly = ly;
      }, 1.8, 'standard', { sw, h: sw < 0 ? Math.PI : 0 });
      assert.equal(R.mode, 'ground');
      assert.equal(R.press, 0);
      assert.ok(Math.abs(R.pit) < .01 && Math.abs(R.slip) < .5);
      if (ly) {
        assert.ok(R.fore * sw * Math.sign(ly) > .04);
        assert.ok(Math.min(R.bn, R.bt) > 0 && (R.bn - R.bt) * sw * Math.sign(ly) > .004,
          'both tips should still bend, more at the loaded end');
      }
      return Math.abs(dir(R.v)) * 180 / Math.PI;
    });
    const [back, neutral, front] = turns;
    assert.ok(front > neutral + 3 && neutral > back + 3, 'turn in degrees ' + turns);
  }
});
test('carve pressure builds and releases gradually and clears on takeoff', () => {
  const R = go(hill(13), 12, I => { I.lx = .55; }, 1);
  const I = { ...I0(), lx: .55, ly: .35 };
  R.sub(I);
  assert.ok(R.trim > 0 && R.trim < .005);
  for (let i = 0; i < 100; i++) R.sub(I);
  assert.ok(R.trim > .06);
  I.ly = 0;
  R.sub(I);
  assert.ok(R.trim > .05);
  for (let i = 0; i < 120; i++) R.sub(I);
  assert.ok(Math.abs(R.trim) < .002);
  I.ly = -.35;
  for (let i = 0; i < 100; i++) R.sub(I);
  assert.ok(R.trim < -.06);
  R.v.y += 6;
  R.takeoff(I);
  R.sub(I);
  assert.equal(R.mode, 'air');
  assert.equal(R.trim, 0);
});
test('a touch of the brake costs speed, not the line: let go and the board swings back under you, steer with the nose and it carves out of the slide', () => {
  const check = (v, lt, secs, o = {}) => { let slip = 0; const R = go(hill(o.deg || 9), v, (I, R, t) => { I.lt = t > .3 && t < .3 + secs ? lt : 0; if (o.lx && t > .3 + secs) I.lx = o.lx; if (t > .8 + secs) slip = Math.max(slip, Math.abs(Math.atan2(R.v.dot(R.r), Math.abs(R.v.dot(R.f))))); }, secs + 1.6, 'standard', o); return { way: wrap(dir(R.v) - (o.h || 0)) * 57.3, slip: slip * 57.3, v: R.speed }; };
  for (const v of [8, 11, 15, 20]) for (const lt of [.3, .5, .75, 1]) for (const s of [.4, .8]) for (const goofy of [false, true]) { const q = check(v, lt, s, { goofy }); assert.ok(Math.abs(q.way) < 11 && q.slip < 9, `${v} m/s, trigger ${lt} for ${s} s: ${q.way.toFixed(0)} degrees off the line, board ${q.slip.toFixed(0)} across`); }
  const off = check(12, .6, .5, { lx: -.6 }); assert.ok(off.way < -25, 'carves out of it ' + off.way);
});
test('regular, goofy, switch, left and right turn alike', () => {
  const one = (lx, o) => { let d0; const R = go(hill(13), 12, (I, R, t) => { I.lx = t > .3 ? lx : 0; if (t <= .3) d0 = dir(R.v); }, 2, 'standard', o); return Math.abs(wrap(dir(R.v) - d0)) * 57.3; }, a = [one(.7), one(-.7), one(.7, { goofy: true }), one(.7, { h: Math.PI, sw: -1 })]; assert.ok(Math.max(...a) - Math.min(...a) < 2 && a[0] > 60, a.join(' '));
});
test('the further the stick, the tighter the way round, with no hole anywhere, and the edge comes back when you ease off', () => {
  const round = (k, v, lx) => { let d0, a = 9; go(hill(13, k), v, (I, R, t) => { I.lx = t > .3 ? lx : 0; const d = dir(R.v); if (t <= .3) d0 = d; else if (Math.abs(wrap(d - d0)) > 1.57) { a = t - .3; return false; } }, 9); return a; };
  for (const k of ['hard', 'groomed', 'packed', 'slush']) for (const v of [8, 14]) { let was = 9; for (const lx of [.4, .5, .6, .7, .75, .8, .85, .9, .95, 1]) { const t = round(k, v, lx); assert.ok(t < was + .3, `${k}, ${v} m/s: stick ${lx} takes ${t.toFixed(2)} s for a quarter turn, less stick took ${was.toFixed(2)}`); was = Math.min(was, t); } }
  for (const k of ['hard', 'groomed']) { const R = go(hill(13, k), 13, (I, R, t) => { I.lx = t < .3 ? 0 : t < 1.5 ? 1 : .6; }, 2.4); assert.ok(Math.abs(R.slip) < .5, `${k}: still slides at ${R.slip} m/s`); }
  for (const k of ['hard', 'groomed', 'packed']) { const s = [.1, .2, .3].map(x => side(k, x)); assert.ok(s[0] > .05 && s[1] > 1.6 * s[0] && s[2] > 1.3 * s[1], `${k}: small stick ${s}`); }
});
test('rollers: legs that work with the ground gain speed, against it they lose it', () => {
  const T = slope(4, [{ t: 'roller', x: 0, z: 660, r: 0, p: { h: .6, len: 11, n: 6, w: 14 } }]), v = p => { const R = new Rider(T); R.assist = ASSIST.standard; R.reset(0, 667, 0); R.v.copy(R.f).multiplyScalar(8); for (let i = 0; i < 7200 && R.p.z > 594; i++) { const I = I0(), d = 660 - R.p.z; I.rt = p === null || d < 0 ? 0 : .35 + .35 * Math.sin(2 * Math.PI * (d / 11 + p)); R.sub(I); R.events.length = 0; } return R.speed; }, still = v(null), well = v(.55), badly = v(.05); assert.ok(well > still + .5 && badly < still + .05, `${well} ${still} ${badly}`);
});
test('in deep snow weight on the tail keeps you up, weight on the nose digs you in', () => {
  const v = ly => go(hill(10, 'deep'), 11, (I) => { I.ly = ly; }, 4).speed; assert.ok(v(-.5) >= v(0) - .05 && v(0) > v(.5) + .8, [v(-.5), v(0), v(.5)].join(' ')); let s0, s1; go(hill(20, 'deep'), 3, (I, R, t) => { if (t < .8) s0 = R.sink; s1 = R.sink; }, 7); assert.ok(s1 < s0 * .7, `sinks ${s0} slow, ${s1} fast`);
});
test('nothing in the air changes how much you turn: the momentum at the lip is the momentum at the landing', () => {
  const T = slope(16, [{ t: 'kicker', x: 0, z: 600, r: 0, p: { h: 4.2, ang: 33, gap: 23, w: 8, land: 24 } }]), q = T.features[0], lip = CATALOG.kicker.lip(q.p);
  for (const as of AS) for (const w of [[0, 0], [-1, 0], [0, 1], [-.7, .7]]) { const R = new Rider(T); R.assist = ASSIST[as]; const [x, z] = q.world(0, lip.v - 26); R.reset(x, z, 0); R.v.copy(R.f).multiplyScalar(18.4); let L, d = 0, n = 0;
    for (let i = 0; i < 1600 && !(n && R.mode !== 'air'); i++) { const t = (lip.v + (R.p.z - q.z)) / Math.max(3, R.speed), I = I0(); if (R.mode === 'ground') { I.rt = t < 1 && t > .12 ? 1 : 0; const s = t < 1 && t > .06 ? 1 : t <= .06 ? -1 : 0; I.rx = w[0] * s; I.ry = w[1] * s; } else if (R.mode === 'air') { if (R.airT < .1) { I.rx = -w[0]; I.ry = -w[1]; } else { I.lx = Math.sin(i / 40); I.ly = Math.cos(i / 55); I.rx = Math.sin(i / 70); I.rt = i & 64 ? 1 : 0; } if (R.tail <= 0 && R.airT > .3) { if (L) d = Math.max(d, R.L.distanceTo(L)); else L = R.L.clone(); n++; } } R.sub(I); R.events.length = 0; }
    assert.ok(n > 200 && d < 1e-6, `${as} ${w}: ${n} steps, changed by ${d}`); }
});
test('legs soak up so much and no more: easier assists more, powder more, and a hard one costs speed and style before it is a fall', () => {
  const drop = (as, vn, k = 'groomed') => { const R = new Rider(hill(13, k)); let r; R.assist = ASSIST[as]; R.reset(0, 700, 0); R.v.copy(R.f).multiplyScalar(12); R.mode = 'air'; R.leg = .93; R.c.copy(R.p).addScaledVector(R.n, .95); R.u.copy(R.n); R.v.addScaledVector(R.n, -vn); R.airT = .8; R.predict(); for (let i = 0; i < 200 && R.mode !== 'bail'; i++) { R.sub(I0()); for (const e of R.events) if (e.type === 'land') r = e; R.events.length = 0; } return R.mode === 'bail' ? null : { c: r.clean, v: R.speed }; }, lim = (as, k) => { let v = 3; while (v < 20 && drop(as, v, k)) v += .25; return v; };
  const [a, b, c] = AS.map(x => lim(x)); assert.ok(a > b + 1 && b > c + 1 && c > 7 && a < 14, `hardest landing ${a} ${b} ${c}`); assert.ok(lim('standard', 'deep') > b * 1.2, 'powder helps'); const s = drop('standard', 4), h = drop('standard', b - .5); assert.ok(s.c > .95 && h.c < .5 && h.v < s.v - 1, `soft ${s.c} ${s.v}, hard ${h.c} ${h.v}`);
});
test('leftover spin: a soft landing on a flat base lets it run on, a hit with the edge set stops it', () => {
  const on = (as, vn) => { const R = new Rider(hill(18)); R.assist = ASSIST[as]; R.reset(0, 700, 0); R.v.copy(R.f).multiplyScalar(13); R.takeoff(I0()); R.tail = 0; R.c.addScaledVector(R.n, .1); R.p.addScaledVector(R.n, .1); R.v.addScaledVector(R.n, -R.v.dot(R.n) - vn); R.L.copy(R.u).multiplyScalar(15); R.B.copy(R.L); R.arms.set(0, 0, 0); R.airT = .8; for (let i = 0; i < 60 && R.mode === 'air'; i++) R.sub(I0()); return Math.abs(R.yawRate); }; assert.ok(on('sim', 2.5) > 1.5 && on('sim', 6) < 1, `sim ${on('sim', 2.5)} ${on('sim', 6)}`); assert.ok(on('chill', 5) < .3, 'chill ' + on('chill', 5));
});
test('wind pushes a rider in the air about as far as the drag of a body says', () => {
  const T = hill(16), fly = w => { T.wind = w; const R = new Rider(T); R.assist = ASSIST.standard; R.reset(0, 700, 0); R.v.copy(R.f).multiplyScalar(17); R.v.y += 9; R.takeoff(I0()); const x = R.p.x; let t = 0; while (R.mode === 'air' && t < 5) { R.sub(I0()); t += 1 / 240; } T.wind = 0; return [R.p.x - x, t]; }, [a] = fly(0), [b, t] = fly(8.5); assert.ok(t > 1.5 && b - a > .4 && b - a < 3, `${b - a} m in ${t} s`);
});
// The figures below were measured on real snow, rails and air. The sources stand at the end of tools/figures.mjs.
test('the base glides like a real one: .04 to .06 on groomed snow, least at middling speed', () => {
  const at = v => baseMu(snowAt(hill(0), { groom: 1, powder: 0, ice: 0 }), v), [a, b, c, d] = [1, 4, 8, 16].map(at); assert.ok(b > .04 && c > .04 && d < .06, `${a} ${b} ${c} ${d}`); assert.ok(a > b && b >= c && d > c, `slow and fast both drag more: ${a} ${b} ${c} ${d}`);
});
test('a turn costs more than going straight, and the more the faster: the sidecut is too short for it', () => {
  const cost = (v, lx) => { let a, b, h, y, d = 0, w = 0, n = 0, air = 0; go(hill(0), v, (I, R, t) => { I.lx = lx; if (t < .83) return; const sp = R.speed; if (a === undefined) { a = sp; h = R.p.y; } d += sp / 240; w += R.load; n++; air += .5 * airDensity(R.p.y, tempOf(R.ter)) * (.6 - .27 * Math.min(1, R.crouch * 1.1)) * sp ** 3 / 76 / 240; b = sp; y = R.p.y; }, 1.33); return ((a * a - b * b) / 2 + G * (h - y) - air) / d / G / (w / n); };
  const [s, a, b, c] = [cost(16, 0), cost(8, .6), cost(14, .6), cost(22, .6)]; assert.ok(a > s && b > a && c > b * 1.03 && c < .2, `straight ${s}, in the turn ${a} ${b} ${c}`);
});
test('steel, box and wood drag like base plastic on them: .07 to .12 on steel and boxes, more on a log', () => {
  const on = k => { const T = slope(8, [{ t: k, x: 0, z: 0, r: 0, p: { len: 20 } }]), R = new Rider(T); let a, b, d = 0, air = 0; R.assist = ASSIST.chill; R.reset(0, 16, 0); R.v.copy(R.f).multiplyScalar(9);
    for (let i = 0; i < 1440 && R.mode !== 'bail'; i++) { const I = I0(), z = R.p.z; if (R.mode === 'ground' && !a) { I.rt = z < 9 && z > 4.2 ? 1 : 0; I.lx = Math.max(-1, Math.min(1, -R.p.x * .35 - R.v.x * .35)); } if (R.mode === 'rail') { I.lx = Math.max(-.45, Math.min(.45, -R.bal * 1.2 - R.balV * .3)); if (R.railT > .3) { const v = Math.abs(R.rv), s = [v * v / 2, R.p.y]; if (a) { d += v / 240; air += .5 * airDensity(R.p.y, tempOf(T)) * .5 * v ** 3 / 76 / 240; } a ??= s; b = s; } } else if (a) break; R.sub(I); R.events.length = 0; } return (a[0] - b[0] + G * (a[1] - b[1]) - air) / d / G; };
  const r = on('rail'), b = on('box'), l = on('log'); assert.ok(r > .07 && r < .12 && b > r && b < .14 && l > b && l < .25, `steel ${r}, box ${b}, log ${l}`);
});
test('the air gets thinner with height and warmth', () => {
  for (const [y, t, real] of [[0, 15, 1.225], [0, -10, 1.341], [2000, -5, 1.033], [3500, -15, .886]]) { const a = airDensity(y, t); assert.ok(Math.abs(a / real - 1) < .02, `${y} m, ${t} C: ${a} for ${real}`); }
});
test('without help the legs take a fall of three to four metres, no more', () => {
  const ok = vn => { const R = new Rider(hill(13)); R.assist = ASSIST.sim; R.reset(0, 700, 0); R.v.copy(R.f).multiplyScalar(12); R.mode = 'air'; R.leg = .93; R.c.copy(R.p).addScaledVector(R.n, .95); R.u.copy(R.n); R.v.addScaledVector(R.n, -vn); R.airT = .8; R.predict(); for (let i = 0; i < 200 && R.mode !== 'bail'; i++) { R.sub(I0()); R.events.length = 0; } return R.mode !== 'bail'; }; let v = 3; while (v < 20 && ok(v)) v += .1; const h = v * v / 2 / G; assert.ok(h > 2.5 && h < 4.5, `hardest landing ${v} m/s, a fall of ${h} m`);
});
