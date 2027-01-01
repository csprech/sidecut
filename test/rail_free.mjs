// Free-flowing rail physics & controls: continuous shoulder spin-on, off-center contact & pressing, no auto-straightening, continuous spin-off, assist scaling.
import { slope, I0 } from './lib.mjs'; import { Rider, ASSIST } from '../src/physics.js'; import { TrickLog } from '../src/tricks.js'; import { rng } from '../src/util.js';
const D = 180 / Math.PI, clamp = (x, a, b) => Math.max(a, Math.min(b, x)); let bad = 0;
const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, x); };

const HILL = {}; function runRail(as, plan, { len = 22, kind = 'rail', x = 0, v0 = 8.5, steep = 14, popT = .42, p = {} } = {}) {
  const T = HILL[[steep, kind, len, JSON.stringify(p)]] ||= slope(steep, [{ t: kind, x: 0, z: 0, r: 0, p: { len, ...p } }]), R = new Rider(T), log = new TrickLog(), out = {}, tr = [], ev = [], tricks = [];
  R.assist = ASSIST[as]; R.reset(x, 22, 0); R.v.copy(R.f).multiplyScalar(v0); let on = false;
  for (let i = 0; i < 420; i++) {
    const I = I0(), d = R.p.z, t = d / Math.max(3, R.speed);
    if (R.mode === 'ground' && !on && d > 0) { if (t < 1.1 && t > popT) I.rt = 1; if (!x) I.lx = clamp(-R.p.x * .35 - R.v.x * .35, -1, 1); }
    if (R.mode === 'rail') { on = true; I.lx = clamp(-R.bal * 1.2 - R.balV * .3, -.45, .45); }
    plan(I, R, { d, t, on, i }); R.step(I, 1 / 60);
    if (R.mode === 'rail') tr.push({ t: R.railT, y: R.ryw * D, tw: R.twist * D, sup: R.sup, rl: R.rl, bal: R.bal, press: R.press, pit: R.pit * D, bn: R.bn, bt: R.bt });
    for (const e of R.events) ev.push(e); log.update(R, 1 / 60, out); if (out.trick) { tricks.push(out.trick); out.trick = null; } R.events.length = 0;
    if (R.mode === 'bail' || on && R.mode === 'ground' && R.landT > .25) break;
  }
  return { tr, ev, tricks, R, on: ev.find(e => e.type === 'railOn'), off: ev.find(e => e.type === 'railOff'), land: ev.filter(e => e.type === 'land').pop(), bail: ev.find(e => e.type === 'bail') };
}

// 1. Continuous shoulder spin-on: straight, ~60-115 boardslide, ~180 switch 50-50, ~270/360
for (const as of ['chill', 'standard', 'sim']) {
  const ys = [];
  for (const w of [0, .35, .55, .78]) {
    const q = runRail(as, (I, R, { t, on }) => {
      if (R.mode === 'ground' && !on && w) I.rx = t < 1.0 && t > .46 ? -w : t <= .46 ? w : 0;
      else if (R.mode === 'air' && !on && R.airT < .12 && w) I.rx = w;
    });
    ys.push(q.tr.length ? Math.abs(q.tr[0].y) : -1);
  }
  ok(`${as}: shoulder spin-on increases continuously (0 -> slide -> 180)`, ys.every(y => y >= 0) && ys[0] < 10 && ys[1] > 45 && ys[1] < 95 && ys[2] > ys[1] + 25 && ys[3] > 125, ys.map(y => y.toFixed(0) + '°').join(' -> '));
}

// 2. Off-center landing & balance: landing on nose stays on nose, I.ly shifts nose -> tail smoothly, board flexes & pitches
{
  const q = runRail('standard', (I, R, { t, on }) => {
    if (R.mode === 'ground' && !on) I.rx = t < 1.0 && t > .46 ? -.5 : t <= .46 ? .5 : 0;
    else if (R.mode === 'air' && !on) { if (R.airT < .12) I.rx = .5; I.ly = .85; }
    else if (R.mode === 'rail') { I.ly = R.railT < .55 ? 0 : R.railT < 1.45 ? -.9 : 0; }
  }, { len: 26 });
  const early = q.tr.filter(r => r.t > .12 && r.t < .52), late = q.tr.filter(r => r.t > 1.35);
  const s0 = early[0]?.sup ?? 0, s1 = early.at(-1)?.sup ?? 0, sEnd = late.at(-1)?.sup ?? 0;
  ok('off-center nose landing stays on nose when hands off (no centering)', early.length > 5 && s0 > .24 && Math.abs(s1 - s0) < .05, `${(s0 * 100).toFixed(0)} cm -> ${(s1 * 100).toFixed(0)} cm`);
  ok('left stick Y smoothly shifts rail contact from nose to tail with pitch & flex', late.length > 3 && sEnd < -.28 && Math.abs(late.at(-1).pit) > 6, `end ${(sEnd * 100).toFixed(0)} cm, pitch ${late.at(-1)?.pit.toFixed(0)}°`);
  ok('tricks name the off-center transition', q.tricks.some(t => /(slide|blunt|press).* to .*(slide|blunt|press)/i.test(t.name)), q.tricks.map(t => t.name).join(' -> '));
}

// 3. No forced auto-straightening at the end of a rail
for (const as of ['chill', 'standard', 'sim']) {
  const L = Array.from({ length: 13 }, (_, i) => 8 + i * .1).map(v0 => { const q = runRail(as, (I, R, { t, on }) => {
    if (R.mode === 'ground' && !on) I.rx = t < 1.0 && t > .46 ? -.48 : t <= .46 ? .48 : 0;
    else if (R.mode === 'air' && !on && R.airT < .12) I.rx = .48;
  }, { len: 20, v0 }); return { full: q.off?.full, a0: Math.abs(q.tr[5]?.y || 0), a1: Math.abs(q.tr.at(-1)?.y || 0) }; }), F = L.filter(q => q.full);
  ok(`${as}: holding a boardslide never auto-straightens before rail end`, F.length >= 10 && F.every(q => q.a0 > 65 && Math.abs(q.a1 - q.a0) < 12), F.map(q => `${q.a0.toFixed(0)}° to ${q.a1.toFixed(0)}°`).join(', '));
}

// 4. Assist scaling on balance: Sim hands-off tips when off-center, active I.lx saves it
{
  const simOff = (active) => {
    let set = 0; const q = runRail('sim', (I, R) => {
      if (R.mode !== 'rail') return;
      if (!set && R.railT > .2) { set = 1; R.ly = .14; R.lyv = .15; }
      I.lx = active ? clamp(-R.bal * 1.4 - R.balV * .35, -.65, .65) : 0;
    }, { len: 22 });
    return q;
  };
  const handsoff = simOff(false), balanced = simOff(true);
  ok('sim: off-center landing without balance input tips off', !!handsoff.off?.fell, `fell=${handsoff.off?.fell}`);
  ok('sim: active left-stick balance saves the same off-center landing', !!balanced.off?.full && !balanced.off?.fell, `full=${balanced.off?.full}, fell=${balanced.off?.fell}`);
}

// 5. Intentional lean-off exits cleanly without bailing
{
  const q = runRail('standard', (I, R) => { if (R.mode === 'rail' && R.railT > .35) I.lx = 1; }, { len: 24 });
  ok('leaning hard off one side steps off cleanly onto snow', q.off?.cleanOff && !q.off?.fell && !q.bail && q.land?.clean > .7, `cleanOff=${q.off?.cleanOff}, land=${q.land?.clean?.toFixed(2)}`);
}

// 6. Continuous shoulder spin-off: 180 out, Nollie 180 out, 360 out, Pretzel 270 out, Same-Way 270 out
for (const [label, inRx, outDir, outPow, pressLy, tuckOut, pat] of [
  ['50-50 to 180 out', 0, 1, .50, 0, 0, /180 out/],
  ['Nose Press to Nollie 180 out', 0, 1, .50, .82, 0, /Nollie .*180 out/],
  ['50-50 to 360 out', 0, 1, 1.0, 0, 1, /360 out/],
  ['Boardslide to Pretzel 270 out', .5, -1, .75, 0, 0, /Pretzel 270 out/],
  ['270 on to Same-Way 270 out', .92, 1, .78, 0, 0, /Same-Way 270 out/],
]) {
  const q = runRail('standard', (I, R, { t, on }) => {
    if (R.mode === 'ground' && !on && inRx) I.rx = t < 1.0 && t > .46 ? -inRx : t <= .46 ? inRx : 0;
    else if (R.mode === 'air' && !on && R.airT < .12 && inRx) I.rx = inRx;
    else if (R.mode === 'rail') {
      if (pressLy && R.railT > .2) I.ly = pressLy;
      const go = (R.rv > 0 ? R.rail.len - R.rs : R.rs) / Math.abs(R.rv);
      if (go < .75 && go > .22) { I.rt = 1; I.rx = -outDir * outPow; } else if (go <= .22) { I.rt = 0; I.rx = outDir * outPow; }
    } else if (R.mode === 'air' && on) {
      if (R.airT < .14) I.rx = outDir * outPow;
      if (tuckOut && R.airT > .1 && R.tLand > .18) I.rt = 1;
    }
  });
  const names = q.tricks.map(t => t.name).join(' -> ');
  ok(label, !q.bail && pat.test(names), `${names} (spin ${q.land?.spin?.toFixed(0)}°)`);
}

// 7. Nobody stands on steel by themselves: the reflexes only slow the fall, the left stick does the balancing, and no lean holds itself
{
  const free = (as, off, stick = 0) => { let set = 0, t = 0; const q = runRail(as, (I, R) => { if (R.mode !== 'rail') return; if (!set && R.railT > .25) { set = 1; t = R.railT; R.ly = R.rl * Math.sign(R.rv) + off; R.lyv = R.bv = 0; } I.lx = set ? stick : 0; }, { len: 40, v0: 6, steep: 9 }); return { q, gone: q.off?.fell || q.off?.cleanOff ? q.off.time - t : 9 }; };
  const c = free('chill', .06).gone, s = free('standard', .06).gone, h = free('sim', .06).gone;
  ok('hands off and 6 cm out: Chill stays up, Standard tips off in a second or two, Sim sooner', c > 2.5 && s > .9 && s < 2.4 && h < s - .15, [c, s, h].map(x => x > 8 ? 'stays' : x.toFixed(2) + ' s').join(', '));
  const L = [.2, .45, 1].map(k => free('standard', 0, k).gone); ok('the stick pushes: the further it is held over, the sooner the weight is gone', L[0] < 3 && L[0] > L[1] + .2 && L[1] > L[2] + .15 && L[2] > .4, L.map(x => x.toFixed(2) + ' s').join(', '));
}

// 8. Three kinds of thumbs on a plain rail: whoever does not balance falls off half of the time on Standard, whoever does rides it. Each sees the lean only a moment late, and the hand is never quite still
{
  const WHO = { careless: [.34, 1.2, .2, .55, .11, .035, .10], decent: [.24, 1.5, .45, .10, .05, .016, .06] }, rate = (as, who) => { let good = 0, n = 0; const [late, k, d, dead, line, ang, shake] = WHO[who];
    for (const w of [0, .42, -.42, .6]) for (let s = 0; s < 9; s++) { const r = rng(s * 7919 + w * 1310), g = () => (r() + r() + r() + r() - 2) * 1.22, H = [], x0 = g() * line, a0 = g() * ang, th = w * (1 + .12 * g()); let no = 0, cur = 0; n++;
      const q = runRail(as, (I, R, { t, on }) => { H.push([R.bal, R.balV]); const [b, v] = H[Math.max(0, H.length - 1 - Math.round(late * 60))]; no += -no * 1.6 / 60 + g() * shake; let x = 0; if (R.mode === 'ground' && !on && R.p.z > 0) x = clamp(-(R.p.x - x0) * .5 - (R.v.x / Math.max(3, R.speed) - a0) * 3 + no * .3, -.6, .6); else if (R.mode === 'rail') x = Math.abs(b) > dead ? clamp(-b * k - v * d + no * .3, -1, 1) : no * .3; cur += clamp(x - cur, -.15, .15); I.lx = Math.abs(cur) < .06 ? 0 : cur;
        if (R.mode === 'ground' && !on && w) I.rx = t < 1 && t > .46 ? -th : t <= .46 ? th : 0; else if (R.mode === 'air' && !on && R.airT < .12 && w) I.rx = th; }, { len: 15, v0: 7.2 + g() * .8, steep: 13 });
      if (q.off?.full && !q.off.fell && !q.bail) good++; } return good / n; };
  const a = rate('chill', 'careless'), b = rate('standard', 'careless'), c = rate('standard', 'decent'); ok('a decent hand lands the simple rails on Standard, a careless one does not, Chill forgives', c > .9 && b < .85 && b > .3 && a > .85, `decent ${(c * 100).toFixed(0)} %, careless ${(b * 100).toFixed(0)} %, careless on Chill ${(a * 100).toFixed(0)} %`);
}

// 9. The shoulders bring the board round when they are held over, not when they are wound up, and it stays where you leave it
{
  const turn = (kind, on, off) => { const q = runRail('chill', (I, R) => { if (R.mode === 'rail') I.rx = R.railT > on && R.railT < off ? 1 : 0; }, { len: 34, kind }), y = t => (q.tr.find(r => r.t > t) || q.tr.at(-1)).y; return [y(on + .5), y(off), y(off + .5), y(off + .9)].map(v => -v); };
  const a = turn('rail', .3, 1.5), b = turn('log', .3, 1.5); ok('shoulders held over bring the board round after them, slower on wood, and it stays there', a[0] < 8 && a[1] > 45 && Math.abs(a[3] - a[1]) < 8 && a[2] > a[1] - 4 && b[1] < a[1] * .7, `steel ${a.map(v => v.toFixed(0) + '°').join(' ')}, log ${b.map(v => v.toFixed(0) + '°').join(' ')}`);
  const wind = turn('rail', .3, .9)[2], full = turn('rail', .3, 1.5)[2]; ok('winding up for .6 s leaves the board straight, holding on for 1.2 s makes a boardslide of it', Math.abs(wind) < 6 && full > 80 && full < 110, `${wind.toFixed(0)}° and ${full.toFixed(0)}°`);
}

// 9b. A hop in the middle of the rail is a jump like any other: the trigger says how long, the shoulders how far round, and you come down on the steel the way you turned
{
  const hop = (rt, hold, w) => { let at = null, up = 0; const q = runRail('standard', (I, R, { on }) => { if (R.mode === 'rail' && up < 2) { const t = R.railT - .5; if (!up) { I.rt = t > 0 && t < hold ? rt : 0; I.rx = t > hold - .05 ? w : t > -.15 ? -w * .8 : 0; } if (up === 1) { up = 2; at = -R.ryw * D; } } else if (on && R.mode === 'air') { if (!up) up = 1; if (R.airT < .12) I.rx = w; } }, { len: 30, v0: 7 }); return { at, fell: !!q.bail }; };
  const S = [[.6, .25, 0], [.6, .25, .3], [.6, .25, .5], [.6, .25, .8], [1, .35, .3], [1, .35, .5]].map(a => hop(...a)), y = S.map(s => s.at);
  ok('a hop on the rail turns by what the shoulders put in', S.every(s => s.at !== null && !s.fell) && Math.abs(y[0]) < 4 && y[1] > 15 && y[2] > y[1] + 15 && y[3] > y[2] + 15 && y[4] > y[1] + 15 && y[5] > y[2] + 30, y.map(v => (v ?? NaN).toFixed(0) + '°').join(' '));
}

// 10. A press has a point of balance: up to there it goes as deep as you push, past it the weight goes on by itself and only easing off saves it
{
  const press = plan => { let deep = 0; const q = runRail('standard', (I, R) => { if (R.mode === 'rail' && R.railT > .25) I.ly = plan(R.railT - .25, R.press); deep = R.mode === 'rail' ? Math.max(deep, Math.abs(R.press)) : deep; }, { len: 40, v0: 6, steep: 9 }); return { q, deep }; }, a = [.3, .5, .7].map(k => press(() => -k).deep), over = press(() => -1), saved = press((t, p) => t < .55 || Math.abs(p) < .8 ? -.95 : -.55);
  ok('a press goes as deep as you push it', a[1] > a[0] + .15 && a[2] > a[1] + .15 && a[2] < 1, a.map(x => x.toFixed(2)).join(' ')); ok('held right over it goes over the end, eased off in time it does not', /tail|nose/i.test(over.q.bail?.why || '') && !saved.q.bail && saved.deep > .85, `${over.q.bail?.why}, eased ${saved.deep.toFixed(2)}`);
}

// 11. The same throw is the same trick: a full one off the end is a whole turn whichever way, however early or late
{
  const S = []; for (const sg of [-1, 1]) for (const v0 of [7, 8.5, 10]) for (const late of [.13, .18, .23]) { const q = runRail('standard', (I, R, { on }) => { if (R.mode === 'rail') { const go = (R.rv > 0 ? R.rail.len - R.rs : R.rs) / Math.abs(R.rv); I.rt = go < .75 && go > .12 ? 1 : 0; I.rx = go < late ? sg : go < .75 ? -sg : 0; } else if (on && R.mode === 'air' && R.airT < .1) I.rx = sg; }, { len: 15, v0 }); S.push(q.tricks.some(t => /360 out/.test(t.name))); }
  ok('a full throw off a 50-50 is a 360 every time', S.every(Boolean), `${S.filter(Boolean).length} of ${S.length}`);
}

console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
