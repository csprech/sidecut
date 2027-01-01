// Rails have to feel like steel under a base: nothing pulls you to the middle, and nothing spins you once you stand on it.
import { slope, I0 } from './lib.mjs'; import { Rider, ASSIST, rollIn } from '../src/physics.js'; import { Body, boardY } from '../src/pose.js'; import { Terrain } from '../src/terrain.js'; import { PARKS, parkSpec } from '../src/parks.js';
const D = 180 / Math.PI, clamp = (x, a, b) => Math.max(a, Math.min(b, x)); let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
export function ride(as, plan, { len = 16, kind = 'rail', x = 0, v0 = 8, wind = 0, pop = 4.2, steep = 14, p = {} } = {}) { // straight at the rail, one ollie on; `wind` is how hard the shoulders are wound up and thrown
  const T = slope(steep, [{ t: kind, x: 0, z: 0, r: 0, p: { len, ...p } }]), R = new Rider(T), tr = [], ev = []; R.assist = ASSIST[as]; R.reset(x, 24, 0); R.v.copy(R.f).multiplyScalar(v0); let on = false;
  for (let i = 0; i < 60 * 8; i++) {
    const I = I0(), z = R.p.z; if (R.mode === 'ground' && !on && z > 0) { if (z < pop + 4.2 && z > pop) I.rt = 1; I.rx = z < pop + 5 && z > pop ? -wind : z >= pop + 5 && z < pop + 9 ? wind : 0; if (!x) I.lx = clamp(-R.p.x * .35 - R.v.x * .35, -1, 1); }
    if (R.mode === 'air' && !on && R.airT < .12) I.rx = -wind; if (R.mode === 'rail') { on = true; I.lx = clamp(-R.bal * 1.2 - R.balV * .3, -.38, .38); } plan(I, R); R.step(I, 1 / 60);
    if (R.mode === 'rail') tr.push({ t: R.railT, y: R.ryw * D, chest: (R.ryw + R.twist) * D, tw: R.twist * D, rate: R.yawRate * D, off: R.rl, bal: R.bal, up: R.ry }); for (const e of R.events) ev.push(e); R.events.length = 0; if (R.mode === 'bail' || on && R.mode === 'ground' && R.landT > .35) break;
  }
  return { tr, ev, R, off: ev.find(e => e.type === 'railOff'), land: ev.filter(e => e.type === 'land').pop(), bail: ev.find(e => e.type === 'bail') };
}
if (process.argv[1].endsWith('rail.mjs')) {
  const long = { len: 34, v0: 9 }, A = ['chill', 'standard', 'sim'], after = (q, t) => q.tr.filter(r => r.t > t), max = (a, f) => a.reduce((m, r) => Math.max(m, Math.abs(f(r))), 0), span = (a, f) => a.length ? Math.max(...a.map(f)) - Math.min(...a.map(f)) : 0;
  for (const as of A) { const q = ride(as, (I, R) => { if (R.mode === 'air') I.lx = 1; }, long); ok(`${as}: landing across holds the boardslide without snapping back`, max(q.tr, r => r.y) < 115 && max(q.tr, r => r.y) > 70, max(q.tr, r => r.y).toFixed(0) + ' degrees'); const s = after(q, .5); ok(`${as}: hands-off it holds its angle all the way to the end`, s.length > 10 && span(s, r => r.y) < 14 && Math.abs(s.at(-1).y) > 65, `span ${span(s, r => r.y).toFixed(0)}°, end ${s.at(-1)?.y.toFixed(0)}°`); ok(`${as}: the chest stays open toward the end`, s.every(r => r.tw * r.y <= 1)); }
  for (const as of A) { const q = ride(as, (I, R) => { if (R.mode === 'rail' && R.railT > .35) I.lx = 1; }, long); ok(`${as}: holding the left stick all the way leans cleanly off the rail`, q.off?.cleanOff && !q.off?.fell && !q.bail, `cleanOff=${q.off?.cleanOff}, t=${q.off?.time?.toFixed(2)} s`); }
  { const q = ride('standard', (I, R) => { if (R.mode === 'rail') I.rx = R.railT < .7 ? -1 : 0; }, long); ok('winding up the shoulders does not turn the board', max(q.tr, r => r.y) < 16 && max(q.tr, r => r.tw) > 35, `board ${max(q.tr, r => r.y).toFixed(0)}, shoulders ${max(q.tr, r => r.tw).toFixed(0)} degrees`); }
  { const q = ride('standard', (I, R) => { if (R.mode === 'rail') I.rx = R.railT < .4 ? -1 : R.railT < .9 ? 1 : 0; }, long); ok('throwing the right stick without popping does not auto-spin on steel', max(q.tr, r => r.y) < 25, (max(q.tr, r => r.y) || 0).toFixed(0) + ' degrees'); }
  for (const stick of ['lx', 'rx']) for (const f of stick === 'lx' ? [6, 14, 25] : [14, 25]) { const q = ride('standard', (I, R) => { if (R.mode === 'rail') I[stick] = Math.sin(R.railT * f) > 0 ? 1 : -1; }, long); ok(`shaking the ${stick === 'lx' ? 'left' : 'right'} stick at ${(f / 6.28).toFixed(1)} a second cannot make a spin`, max(q.tr, r => r.y) < (stick === 'lx' ? 115 : 200), max(q.tr, r => r.y).toFixed(0) + ' degrees at most'); }
  for (const as of A) for (const wind of [.5, .75, 1]) { const q = ride(as, () => {}, { ...long, wind, pop: 3.6 }); if (!q.tr.length) { ok(`${as}: a ${wind} throw reaches the rail`, false); continue; } const y0 = q.tr[0].y, turn = max(after(q, 0).filter(r => r.t < .6), r => r.y - y0), late = after(q, .5).filter(r => r.t < q.tr.at(-1).t - .55); ok(`${as}: spinning on, a ${wind} throw stops when the board touches`, turn < 32 && (late.length < 3 || max(late, r => r.rate) < 40), `lands at ${y0.toFixed(0)}, turns ${turn.toFixed(0)} more`); }
  for (const as of A) { const a = ride(as, () => {}, { ...long, x: as === 'sim' ? .18 : .12 }), s = a.tr.map(r => r.off); ok(`${as}: landing off the middle, the board is not dragged there`, s.length > 5 && Math.max(...s.map((v, i) => i ? Math.abs(v - s[i - 1]) : 0)) < .02, `${(s[0] * 100).toFixed(0)} cm, ${(Math.max(...s.map((v, i) => i ? Math.abs(v - s[i - 1]) : 0)) * 100).toFixed(1)} cm in a frame at most`); }
  { // nobody is pulled anywhere: put the board off the middle and take your hands off the stick
    const put = (as, kind, off) => { let set = 0; const l = []; ride(as, (I, R) => { if (R.mode !== 'rail') return; I.lx = 0; if (!set && R.railT > .25) { set = 1; R.rl = off; R.ly = off * Math.sign(R.rv); R.lyv = R.bv = R.rlv = R.ryw = R.bal = 0; } if (set) l.push(R.rl); }, { kind, len: 20, v0: 7 }); return l.slice(0, 48); };
    for (const as of A) { const m = max([-.1, .1].flatMap(o => put(as, 'box', o).map(v => v - o)), v => v); ok(`${as}: on a box the board stays where it was put down`, m < .01, `moves ${(m * 1000).toFixed(0)} mm in .8 s`); }
    const L = A.map(as => put(as, 'rail', .05)), quick = Math.max(...L.map(a => max(a.map((v, i) => i ? (v - a[i - 1]) * 60 : 0), v => v))); ok('on round steel the board is never magnetically snapped back to centre', quick < .25, `${(quick * 100).toFixed(0)} cm/s at most`);
  }
  { // a bend asks for a lean. Too fast for it, the rail turns away under you and you go straight on, past the outside
    let t = 0; const q = ride('sim', (I, R) => { if (R.mode === 'rail') t = R.railT; }, { kind: 'curve', len: 14, v0: 4, pop: 5, p: { bend: 60, w: .1 } }), P = q.R.p, pts = q.R.ter.features[0].rails[0].pts, at = pts.reduce((m, p) => Math.abs(p[2] - P.z) < Math.abs(m[2] - P.z) ? p : m); ok('a bend taken too fast throws the rider past the outside', q.tr.length > 0 && t < .8 && !q.off?.full && P.x < at[0] - .1, `on for ${t.toFixed(2)} s, ends ${((at[0] - P.x) * 100).toFixed(0)} cm outside the rail`);
  }
  { // the side you push the stick to in the air is the side the board lies across, however you come in
    const seen = {}; for (const as of A) for (const x of [-.3, 0, .3]) for (const lx of [-1, -.7, .7, 1]) { let y = null; ride(as, (I, R) => { if (R.mode === 'air') I.lx = lx; if (R.mode === 'rail' && y === null) y = R.ryw; }, { v0: 6, steep: 12, x, len: 12 }); if (y !== null) (seen[Math.sign(lx)] ||= []).push(Math.sign(y)); }
    ok('the stick picks the side of a slide, not a few centimetres of drift', seen[1].length > 12 && seen[-1].length > 12 && seen[1].every(y => y < 0) && seen[-1].every(y => y > 0), `right ${seen[1].filter(y => y < 0).length}/${seen[1].length}, left ${seen[-1].filter(y => y > 0).length}/${seen[-1].length}`);
  }
  { // a bent tube has no corners: in a slide the push of the bend grows evenly, and at bend speed you can ride a slide to the end
    let dip = 0, full = 0; const V = [5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 6]; for (const v0 of V) { let last = 0, n = 0; const q = ride('sim', (I, R) => { if (R.mode === 'air' && !n) I.lx = .9; if (R.mode !== 'rail') return; n++; I.lx = clamp(-R.bal * 1.4 - R.balV * .3, -1, 1); const g = Math.abs(R.turnG); if (R.railT > .15 && R.rail.len - R.rs > 1.5) { dip = Math.max(dip, last - g); last = Math.max(last, g); } }, { kind: 'curve', len: 16, v0, steep: 7, p: { bend: -40, w: .1 } }); if (q.off?.full) full++; } // one of the ten may come down beside the tube: where the hop starts is stepped, a few cm decide
    ok('a slide through a bent tube is pushed evenly and gets to the end', full >= V.length - 1 && dip < .6, `force drops back by ${dip.toFixed(2)} m/s2 at most, ${full} of ${V.length} speeds to the end`);
  }
  for (const as of A) { let st = 0, t = 0, back = 0; ride(as, (I, R) => { if (R.mode === 'rail') { if (st === 2) back = 1; if (!st && R.railT > .35) st = 1; if (st === 1) { t += 1 / 60; I.rt = t < .22 ? .7 : 0; } } else if (R.mode === 'air' && st === 1 && t > .2) st = 2; }, { len: 24, v0: 7 }); ok(`${as}: a hop on the rail comes down on the rail`, back === 1); }
  let full = { chill: 0, standard: 0, sim: 0 }, n = 0; for (const kind of ['rail', 'box', 'kink', 'rainbow']) for (const pop of [3.4, 4.2, 5]) for (const wind of [0, .5, .75]) for (const as of A) { const q = ride(as, () => {}, { kind, pop, wind, len: 14 }); if (as === 'chill') n++; if (q.off?.full && !q.off.fell && !q.bail) full[as]++; }
  console.log(`     ridden to the end and away: chill ${full.chill}/${n}, standard ${full.standard}/${n}, sim ${full.sim}/${n}`); ok('chill is forgiving', full.chill >= n - 1); ok('standard is fair', full.standard / n > .6); ok('sim is no easier', full.sim <= full.chill);
  const out = ride('standard', (I, R) => { if (R.mode === 'rail') { const go = (R.rv > 0 ? R.rail.len - R.rs : R.rs) / Math.abs(R.rv); I.rt = go < .55 && go > .13 ? 1 : 0; I.rx = go < .13 ? -1 : go < .5 ? .6 : 0; } else if (R.fromRail && R.airT < .15) I.rx = -1; }, long); ok('a pop and a throw at the end still spins you off', Math.abs(out.land?.spin || 0) > 90, (out.land?.spin || 0).toFixed(0) + ' degrees');
  { // jumping onto boxes and rails from above never lets the rider fall through them
    let fell = 0, tested = 0; const nearR = (R, p) => { let b = 4, o = null; for (let i = 0; i < R.pts.length - 1; i++) { const a = R.pts[i], c = R.pts[i + 1], dx = c[0] - a[0], dz = c[2] - a[2], t = clamp(((p.x - a[0]) * dx + (p.z - a[2]) * dz) / (dx * dx + dz * dz || 1e-6), 0, 1), x = a[0] + dx * t, z = a[2] + dz * t, d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < b) { b = d; const l = R.S[i + 1] - R.S[i]; o = { s: R.S[i] + t * l, y: a[1] + (c[1] - a[1]) * t, tx: dx / l, tz: dz / l, x, z }; } } if (o) o.d = ((p.x - o.x) * -o.tz + (p.z - o.z) * o.tx) / (Math.hypot(o.tx, o.tz) || 1); return o; };
    const CASES = [
      ['box', { len: 10, w: .6, h0: .5, h1: .5, ramp: 1 }], ['box', { len: 10, w: 1.2, h0: .55, h1: .55, ramp: 1 }], ['box', { len: 10, w: .6, h0: .45, h1: .45, ramp: 0 }],
      ['rail', { len: 12, h0: .65, h1: .65, ramp: 1 }], ['kink', { len: 14, h0: 1.2, h1: .5, w: .1, ramp: 1 }], ['rainbow', { len: 10, h0: .4, rise: 1.2, w: .4, ramp: 1 }],
      ['cannon', { len: 8, h0: .4, h1: 1.8, w: .45, ramp: 1 }], ['roof', { len: 10, h0: 1.6, w: .5, ramp: 1 }], ['table', { len: 3, h0: .75, w: .9, ramp: 1 }],
    ];
    for (const [kind, p] of CASES) {
      const T = slope(14, [{ t: kind, x: 0, z: 0, r: 0, p }]), rail = T.features[0].rails[0];
      for (const as of ['standard', 'sim']) for (const v0 of [6, 9, 13]) for (const pop of [1.8, 3.2, 4.5]) for (const x of [0, .25, .52]) for (const slide of [0, 1]) {
        tested++; const R = new Rider(T); R.assist = ASSIST[as]; R.reset(x, 18, 0); R.v.copy(R.f).multiplyScalar(v0); let on = false, above = false, thru = false;
        for (let i = 0; i < 60 * 4 && !on && R.mode !== 'bail' && R.p.z > -p.len - 2; i++) {
          const I = I0(); if (R.mode === 'ground' && R.p.z > pop && R.p.z < pop + 4.5) I.rt = .95; else if (R.mode === 'air' && slide) I.lx = .95;
          for (let k = 0; k < 4; k++) { R.sub(I, 1 / 240); if (R.events.some(e => e.type === 'railOn')) on = true; R.events.length = 0; if (on || R.mode === 'bail') break; if (R.mode === 'air') { const q = nearR(rail, R.p); if (q && q.s > .08 && q.s < rail.len - .08 && Math.abs(q.d) < rail.r + .06) { if (R.p.y - q.y > .02) above = true; if (above && R.p.y - q.y < -.05) thru = true; } } }
        }
        if (!on && thru) fell++;
      }
    }
    ok('jumping onto boxes, rainbows, cannons, roofs and rails never falls through', fell === 0, `${fell} of ${tested} fell through`);
    const wide = ride('sim', (I, R) => { if (R.mode === 'air') I.lx = .95; }, { kind: 'box', len: 10, x: .45, v0: 9, pop: 3.8, p: { w: 1.2, h0: .55, h1: .55, ramp: 1 } });
    ok('boardsliding off-center onto a wide box locks cleanly and rides to the end', wide.tr.length > 15 && wide.off?.full && !wide.bail, `${wide.tr.length} frames on box`);
    { // whoever loses their balance comes off it over its side or its end: until the board is clear it stays on top, and it never goes down through steel or a box
      let thru = 0, tried = 0, fell = 0, deep = 0;
      for (const [kind, p] of [['box', { w: .6, h0: .45, h1: .45 }], ['box', { w: 1.2, h0: .5, h1: .5 }], ['rail', { h0: .55, h1: .55 }], ['log', { w: .4, h0: .4, h1: .55 }], ['rainbow', { h0: .35, rise: 1.1, w: .3 }]]) for (const as of A) for (const [k, a] of [['lyv', 1.6], ['lyv', -1.6], ['lyv', 1], ['lxv', 3.2], ['lxv', -3.2]]) for (const slide of [0, 1]) { // a shove to the weight, sideways or along, straight on it or in a boardslide
        let kicked = false, lost = false; const up = [0, 0, 0]; tried++;
        ride(as, (I, R) => {
          if (R.mode === 'air' && !kicked && slide) I.lx = .95; if (R.mode === 'rail' && R.railT > .15 && !kicked) { kicked = true; R[k] += a; } if (!kicked) return; I.lx = 0; const rail = R.ter.features[0].rails[0], flat = rail.kind === 'box';
          [-.45, 0, .45].forEach((z, i) => { const x = z - R.sup, q = nearR(rail, { x: R.p.x + R.f.x * x, z: R.p.z + R.f.z * x }); if (!q || q.s < .3 || q.s > rail.len - .3 || Math.abs(q.d) > rail.r - (flat ? .03 : 0)) { up[i] = 0; return; } const h = R.p.y + (R.f.y + R.pit) * x - q.y + (flat ? 0 : rail.r - Math.sqrt(rail.r ** 2 - q.d ** 2)); if (R.mode === 'rail' || h > -.015) up[i] = 1; else if (up[i] && R.mode === 'air' && h < -.05) { lost = true; deep = Math.min(deep, h); } });
        }, { kind, len: kind === 'rainbow' ? 12 : 20, v0: 6, steep: 10, p }).off?.fell && fell++; if (lost) thru++;
      }
      ok('losing your balance on a rail or a box never drops the board through it', thru === 0 && fell > tried * .6, `${fell} of ${tried} lost it, ${thru} went through${thru ? `, ${(-deep * 100).toFixed(0)} cm deep` : ''}`);
    }
    { // a box is hard on top as well: leaned into a bend, shoved off balance or sideways on it, no part of the board as it is drawn sinks into what it stands on
      let worst = 0, frames = 0;
      for (const [kind, p, o] of [['box', { w: .6, h0: .45, h1: .45 }, { len: 14, v0: 7 }], ['curve', { w: .5, bend: 60, h0: .5 }, { len: 20, v0: 10 }], ['curve', { w: .5, bend: -60, h0: .5 }, { len: 20, v0: 10 }]]) for (const as of A) for (const a of [0, 1.2, -1.2]) for (const slide of [0, 1]) { // fast into the bend is where the lean is: 7 cm of edge went into the box there
        let kicked = false; const B = new Body();
        ride(as, (I, R) => {
          if (R.mode === 'air' && !kicked && slide) I.lx = .95; if (R.mode === 'rail' && R.railT > .15 && !kicked) { kicked = true; R.lxv += a; } B.update(R, 1 / 60); if (R.mode !== 'rail') return; frames++;
          const rail = R.rail, P = B.P, f = P.boardF, u = P.boardU, o = P.board, sx = u.y * f.z - u.z * f.y, sy = u.z * f.x - u.x * f.z, sz = u.x * f.y - u.y * f.x, [m0, m1, m2] = B.flex;
          for (let z = -.72; z < .73; z += .09) for (const e of [-.11, 0, .11]) { const h = boardY(z, m0, m1, m2) - .012, pt = { x: o.x + f.x * z + u.x * h + sx * e, z: o.z + f.z * z + u.z * h + sz * e }, q = nearR(rail, pt); if (q && q.s > .1 && q.s < rail.len - .1 && Math.abs(q.d) < rail.r - .01) worst = Math.max(worst, q.y - (o.y + f.y * z + u.y * h + sy * e)); }
        }, { kind, steep: 10, p, ...o });
      }
      ok('the board as it is drawn never sinks into the top of a box, leaned in a bend or shoved', worst < .03 && frames > 500, `${(worst * 100).toFixed(1)} cm at most in ${frames} frames on a box`);
    }
    { // hopping cleanly onto the start of a rail or box locks on without bouncing off the front edge
      let bounced = 0, checked = 0;
      for (const [kind, p, rt] of [['rail', { len: 12, h0: .55, h1: .55, ramp: 1 }, .55], ['rail', { len: 12, h0: .35, h1: .35, ramp: 0 }, 1], ['box', { len: 10, w: .6, h0: .45, h1: .45, ramp: 1 }, .55], ['kink', { len: 14, h0: 1.2, h1: .45, w: .1, ramp: 1 }, .55]]) {
        const T = slope(14, [{ t: kind, x: 0, z: 0, r: 0, p }]);
        for (const as of A) for (const x of [0, .08]) for (const pop of [3.5, 4.5]) {
          checked++; const R = new Rider(T); R.assist = ASSIST[as]; R.reset(x, 16, 0); R.v.copy(R.f).multiplyScalar(6); let on = false, tipHit = false;
          for (let i = 0; i < 60 * 4 && !on && R.mode !== 'bail'; i++) {
            const I = I0(); if (R.mode === 'ground' && R.p.z > pop && R.p.z < pop + 4) I.rt = rt;
            R.step(I, 1 / 60);
            if (R.events.some(e => e.type === 'clank' && e.tip)) tipHit = true;
            if (R.events.some(e => e.type === 'railOn')) on = true;
            R.events.length = 0;
          }
          if (tipHit || !on) bounced++;
        }
      }
      ok('hopping onto the start of a rail, box or kink locks on without bouncing off', bounced === 0, `${bounced} of ${checked} bounced or missed`);
      let parkBounces = 0, parkRuns = 0;
      for (const id of ['el-toro', 'brooklyn-banks', 'shibuya-battleship']) {
        const spec = parkSpec(PARKS.find(q => q.id === id), false), T = new Terrain(); T.build(spec); const sp = spec.spots[0];
        for (const as of A) {
          parkRuns++; const R = new Rider(T); R.assist = ASSIST[as]; R.reset(sp.x, sp.z, sp.h || 0); rollIn(R); let on = false, tipHit = false;
          for (let i = 0; i < 60 * 6 && !on && R.mode !== 'bail'; i++) {
            R.step(I0(), 1 / 60);
            if (R.events.some(e => e.type === 'clank' && e.tip)) tipHit = true;
            if (R.events.some(e => e.type === 'railOn')) on = true;
            R.events.length = 0;
          }
          if (tipHit || !on) parkBounces++;
        }
      }
      ok('dropping onto street down-rails locks cleanly without bouncing off the start', parkBounces === 0, `${parkBounces} of ${parkRuns} bounced`);
    }
    { // angled slightly off-center hops onto a rail never lock and immediately eject on the first tick
      const T = slope(14, [{ t: 'rail', x: 0, z: 0, r: 0, p: { len: 14, h0: .55, h1: .55, ramp: 1 } }]); let instant = 0, locked = 0;
      for (const as of A) for (const ang of [5, 8]) for (const x of [0, .15]) for (const pop of [2.5, 3.5]) for (const slide of [0, .9]) {
        const R = new Rider(T), a = ang / D; R.assist = ASSIST[as]; R.reset(x + Math.tan(a) * 18, 16, -a); R.v.copy(R.f).multiplyScalar(9); let on = false;
        for (let i = 0; i < 60 * 4 && R.mode !== 'bail'; i++) {
          const I = I0(); if (R.mode === 'ground' && !on && R.p.z > pop && R.p.z < pop + 4) I.rt = .75; else if (R.mode === 'air' && !on && slide) I.lx = slide; else if (R.mode === 'rail') { on = true; I.lx = clamp(-R.bal * 1.4 - R.balV * .35, -.6, .6); }
          R.step(I, 1 / 60);
          for (const e of R.events) if (e.type === 'railOff' && e.fell && e.time < .009) instant++; /* one substep, two at most. Coming in at 8 degrees on Sim he may well slide straight on over the top, and that takes a few more */
          R.events.length = 0;
          if (on && R.mode === 'ground' && R.landT > .2) break;
        }
        if (on) locked++;
      }
      ok('angled rail hops never eject on the first substep after locking on', instant === 0 && locked > 30, `${instant} instant ejections in ${locked} locks`);
    }
  }
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
}
