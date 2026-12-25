// Free-flowing rail physics & controls: continuous shoulder spin-on, off-center contact & pressing, no auto-straightening, continuous spin-off, assist scaling.
import { slope, I0 } from './lib.mjs'; import { Rider, ASSIST } from '../src/physics.js'; import { TrickLog } from '../src/tricks.js';
const D = 180 / Math.PI, clamp = (x, a, b) => Math.max(a, Math.min(b, x)); let bad = 0;
const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, x); };

function runRail(as, plan, { len = 22, kind = 'rail', x = 0, v0 = 8.5, steep = 14, popT = .42, p = {} } = {}) {
  const T = slope(steep, [{ t: kind, x: 0, z: 0, r: 0, p: { len, ...p } }]), R = new Rider(T), log = new TrickLog(), out = {}, tr = [], ev = [], tricks = [];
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
  const L = [8.2, 8.5, 8.8, 9.1].map(v0 => { const q = runRail(as, (I, R, { t, on }) => {
    if (R.mode === 'ground' && !on) I.rx = t < 1.0 && t > .46 ? -.48 : t <= .46 ? .48 : 0;
    else if (R.mode === 'air' && !on && R.airT < .12) I.rx = .48;
  }, { len: 20, v0 }); return { full: q.off?.full, a0: Math.abs(q.tr[5]?.y || 0), a1: Math.abs(q.tr.at(-1)?.y || 0) }; }), F = L.filter(q => q.full);
  ok(`${as}: holding a boardslide never auto-straightens before rail end`, F.length >= 3 && F.every(q => q.a0 > 65 && Math.abs(q.a1 - q.a0) < 12), F.map(q => `${q.a0.toFixed(0)}° to ${q.a1.toFixed(0)}°`).join(', '));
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

console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
