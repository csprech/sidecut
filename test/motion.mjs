// How the rider moves, measured: a stance like the ones filmed and measured on real riders, weight where the physics have it, legs that give before the back does, eyes that go first, and nothing on a loop.
import { slope, I0 } from './lib.mjs'; import { Rider, ASSIST } from '../src/physics.js'; import { Body } from '../src/pose.js';
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, x); }, D = 180 / Math.PI, deg = (a, b) => a.angleTo(b) * D, sub = (a, b) => a.clone().sub(b), q = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * p)], span = a => `${q(a, .05).toFixed(0)} to ${q(a, .95).toFixed(0)}`;
// centre of mass of the figure: shares and places of the segments after de Leva 1996
const com = P => { const V = P.neck.clone().set(0, 0, 0); let m = 0; const add = (a, b, k, w) => { V.addScaledVector(a, w * (1 - k)).addScaledVector(b, w * k); m += w; }; add(P.neck, P.crown, .55, .0694); add(P.neck, P.hiL.clone().add(P.hiR).multiplyScalar(.5), .45, .4346); for (const s of ['L', 'R']) { add(P['sh' + s], P['el' + s], .58, .0271); add(P['el' + s], P['wr' + s], .46, .0162); add(P['wr' + s], P['tip' + s], .6, .0061); add(P['hi' + s], P['kn' + s], .41, .1416); add(P['kn' + s], P['an' + s], .45, .0433); add(P['an' + s], P['to' + s], .5, .025); } return V.multiplyScalar(1 / m); };
const angles = P => { const o = { trunk: Math.acos(sub(P.neck, P.pelvis).normalize().y) * D }; for (const s of ['L', 'R']) { const h = P['hi' + s], k = P['kn' + s], a = P['an' + s], sk = sub(k, a).normalize(), fd = sub(P['to' + s], a); fd.addScaledVector(P.footU, -fd.dot(P.footU)).normalize(); o['kn' + s] = deg(sub(k, h), sub(a, k)); o['an' + s] = Math.atan2(sk.dot(fd), sk.dot(P.footU)) * D; o['ar' + s] = Math.acos(-sub(P['el' + s], P['sh' + s]).normalize().y) * D; } return o; };
function ride(T, z, v, secs, stick, each, on, hz = 60) { const R = new Rider(T), B = new Body(); R.assist = ASSIST.standard; R.reset(0, z, 0); R.v.copy(R.f).multiplyScalar(v); on?.(B, R); for (let i = 0; i < secs * hz && R.mode !== 'bail'; i++) { const I = I0(); stick(I, i / hz, R); R.step(I, 1 / hz); R.events.length = 0; if (R.mode === 'bail') break; B.update(R, 1 / hz); each(B, R, i / hz); } return [B, R]; }
const S = slope(15), sets = (f, from = .8) => { const o = {}; return [o, (B, R, t) => { if (t < from) return; const a = f(B, R, t); for (const k in a) (o[k] ||= []).push(a[k]); }]; };
{ // riding along
  const [o, add] = sets((B, R) => { const P = B.P, d = sub(com(P), R.c); return { ...angles(P), up: d.dot(R.n) * 100, side: d.dot(R.r) * 100, sit: (P.pelvis.dot(R.n) - P.board.dot(R.n)) * 1000, hand: (P.wrL.y - P.shL.y) * 100, hb: (P.wrR.y - P.shR.y) * 100 }; }); ride(S, 300, 9, 9, () => {}, add);
  ok('riding along, the knees are bent as they are on real riders', q(o.knL, .05) > 45 && q(o.knR, .95) < 95, `${span(o.knL)} in front, ${span(o.knR)} behind`); ok('the shins lean into the boots', q(o.anL, .05) > 5 && q(o.anR, .95) < 38, `${span(o.anL)} in front, ${span(o.anR)} behind`);
  ok('the weight is where the physics have it', Math.abs(q(o.up, .5)) < 4 && Math.abs(q(o.side, .5)) < 5, `${q(o.up, .5).toFixed(1)} cm up, ${q(o.side, .5).toFixed(1)} cm across`); ok('the arms hang low', q(o.arL, .95) < 40 && q(o.arR, .95) < 60 && q(o.hand, .95) < -25 && q(o.hb, .95) < -25, `upper arms ${q(o.arL, .5).toFixed(0)} and ${q(o.arR, .5).toFixed(0)} degrees from hanging`);
  const x = o.sit.slice(120), m = x.reduce((a, b) => a + b, 0) / x.length, mid = (x.length - 1) / 2, tr = x.reduce((a, b, i) => a + b * (i - mid), 0) / x.reduce((a, b, i) => a + (i - mid) ** 2, 0), y = x.map((v, i) => v - m - tr * (i - mid)) /* he gets faster all the time and sinks lower with it: that is taken out first */, e = y.reduce((a, b) => a + b * b, 0), rms = Math.sqrt(e / y.length); let most = 0; for (let l = 20; l < 200; l++) { let c = 0, e1 = 0, e2 = 0; for (let i = 0; i + l < y.length; i++) { c += y[i] * y[i + l]; e1 += y[i] ** 2; e2 += y[i + l] ** 2; } most = Math.max(most, c / Math.sqrt(e1 * e2)); }
  ok('never dead still, and never on a loop', rms > .2 && rms < 25 && most < .85, `${rms.toFixed(1)} mm, most alike ${most.toFixed(2)}`);
}
{ // three ways to stand
  const W = [0, 1, 2].map(z => { const [o, add] = sets(B => { const P = B.P, a = angles(P), l = sub(P.shL, P.shR), n = sub(P.anL, P.anR); return { kn: (a.knL + a.knR) / 2, tr: a.trunk, tw: Math.abs(Math.atan2(l.x * n.z - l.z * n.x, l.x * n.x + l.z * n.z)) * D }; }); ride(S, 300, 9, 4, () => {}, add, (B, R) => { R.setup.style = z; }); return [q(o.kn, .5), q(o.tr, .5), q(o.tw, .5)]; });
  ok('relaxed, aggressive and technical can be told apart', W[1][0] > W[0][0] + 6 && W[0][0] > W[2][0] + 5 && W[1][1] > W[2][1] + 6 && W[1][2] > W[2][2] + 10, W.map(w => `knees ${w[0].toFixed(0)}, back ${w[1].toFixed(0)}, shoulders ${w[2].toFixed(0)}`).join(' | '));
}
// Sample the physical pressure peaks, before the board has finished turning.
// Use board coordinates so riding switch and swapping feet test different things.
for (const goofy of [false, true]) for (const sw of [1, -1]) {
  const nose = [], tail = [], sign = goofy ? -1 : 1;
  ride(S, 300, 12, 2.25, (I, t) => { I.lx = t < .6 ? 0 : .83 * Math.sin((t - .6) * 2.1); }, (B, R) => {
    if (Math.abs(R.fore) <= .055) return;
    const a = angles(B.P), hip = sub(B.P.pelvis, B.P.board).dot(R.f);
    (R.fore > 0 ? nose : tail).push({ hip, bend: sign * (a.knL - a.knR) });
  }, (B, R) => {
    R.setup.goofy = goofy;
    if (sw < 0) { R.f.negate(); R.basis(); R.sw = sw; }
  });
  const median = (samples, key) => q(samples.map(a => a[key]), .5);
  const span = median(nose, 'hip') - median(tail, 'hip');
  ok('the hips and knees follow binding pressure ' + (goofy ? 'goofy' : 'regular') + (sw < 0 ? ' switch' : ''),
    span > .075 && span < .18 && median(nose, 'bend') > 3 && median(tail, 'bend') < -3,
    (100 * span).toFixed(1) + ' cm along the board');
}
{ // from edge to edge as fast as it goes
  const [o, add] = sets((B, R) => ({ ...angles(B.P) })); ride(S, 300, 12, 6, (I, t) => { I.lx = Math.sign(Math.sin(t * 4.6)) * .75; }, add); ok('fast edge changes: the ankles stay inside what a boot allows', Math.min(q(o.anL, .05), q(o.anR, .05)) > -20 && Math.max(q(o.anL, .95), q(o.anR, .95)) < 54, `${span(o.anL)} and ${span(o.anR)}`); ok('fast edge changes: legs stay bent, arms stay down', q(o.knL, .05) > 40 && q(o.arL, .95) < 50 && q(o.arR, .95) < 72, `knees from ${q(o.knL, .05).toFixed(0)}, arms to ${q(o.arL, .95).toFixed(0)} and ${q(o.arR, .95).toFixed(0)}`);
}
const J = slope(17, [{ t: 'kicker', x: 0, z: 0, r: 0, p: { h: 1.6, ang: 26, w: 6, gap: 7, land: 20 } }]);
// A hard tail-first landing should load the rear knee, then release it
// as the leg extends. Check the actual pose after all smoothing and IK.
// He is tipped back just before the snow: left alone, how the board comes
// down hangs on the run-in to the metre.
for (const hz of [30, 60, 120]) {
  const early = [], late = []; let tipped = false;
  ride(J, 45, 10, 7, (I, t, R) => { if (!tipped && R.mode === 'air' && R.airT > .8 && R.tLand < .3) { tipped = true; R.L.addScaledVector(R.r, 1.1 * R.If); } }, (B, R) => {
    if (R.mode !== 'ground' || R.landT > .42 || R.landImpact < .85) return;
    const { knL, knR } = angles(B.P);
    if (R.landT > .065 && R.landT < .16) early.push(knR - knL);
    if (R.landT > .32) late.push(knR);
  }, undefined, hz);
  ok('the rear knee takes the landing and releases at ' + hz + ' Hz',
    q(early, .5) > 12 && q(late, .5) < 136, Math.round(q(late, .5)) + ' degrees during recovery');
}
{ // a plain jump: what gives first on the landing, and a spin: where the eyes are
  let hit = -1; const L = []; ride(J, 45, 10, 8, () => {}, (B, R, t) => { if (R.mode === 'air' && R.airT > .8) hit = -2; if (hit === -2 && R.mode === 'ground') hit = t; if (hit >= 0 && t < hit + 1.2) { const a = angles(B.P); L.push({ an: a.anL + a.anR, kn: a.knL + a.knR, tr: a.trunk, hd: Math.asin(B.P.headF.y) * D }); } }); const top = k => L.findIndex(x => x[k] === Math.max(...L.map(y => y[k]))) / .06;
  ok('a landing goes up through the body: ankles, knees, back', L.length > 60 && top('an') < top('kn') && top('kn') < top('tr'), `${top('an').toFixed(0)}, ${top('kn').toFixed(0)} and ${top('tr').toFixed(0)} ms after touching down`); const h = L.slice(0, 40).map(x => x.hd); ok('the head stays level through it', Math.max(...h) - Math.min(...h) < 30, `${(Math.max(...h) - Math.min(...h)).toFixed(0)} degrees`);
  const E = []; let spun = false, off = null; ride(J, 45, 10, 8, () => {}, (B, R) => { if (R.mode === 'air' && R.airT > .03 && !spun) { spun = true; R.L.copy(R.u).multiplyScalar(5.4 * R.Is); } if (R.mode === 'air' && R.airT > .3 && R.tLand > .35) { const P = B.P, w = Math.sign(R.L.dot(R.u)), l = sub(P.shL, P.shR).normalize(); E.push(Math.atan2(P.headF.dot(l), P.headF.dot(P.chestF)) * w * D); } if (R.mode === 'air' && R.tLand < .06 && spun) off = deg(B.P.headF.clone().setY(0), R.v.clone().setY(0)); });
  ok('in a spin the head goes ahead of the shoulders, or waits on the landing', E.length > 20 && E.filter(x => x > 5).length > E.length * .5, `ahead ${(E.filter(x => x > 5).length / E.length * 100).toFixed(0)}% of the time`); ok('and the landing is in sight before the board is down', off !== null && off < 75, `${off?.toFixed(0)} degrees off the line`);
  const N = []; spun = false; ride(J, 45, 10, 8, (I, t, R) => { if (R.mode === 'air' && R.airT > .15 && R.tLand > .3) { I.grab = true; I.rx = 1; } }, (B, R) => { if (R.mode === 'air' && R.airT > .03 && !spun) { spun = true; R.L.copy(R.u).multiplyScalar(5.4 * R.Is); } if (R.mode !== 'air' || R.airT < .4 || R.tLand < .3) return; const { headF: h, chestU: c } = B.P, a = c.clone().addScaledVector(h, -c.dot(h)), y = h.clone().multiplyScalar(-h.y); y.y++; N.push([Math.abs(B.tilt) * D, deg(a, y), deg(a.normalize().applyAxisAngle(h, B.tilt), y)]); });
  const mid = k => q(N.map(x => x[k]), .5); ok('folded over a grab, the neck brings the head back toward level, no further than a neck goes', N.length > 20 && Math.max(...N.map(x => x[0])) <= 40 && mid(2) < mid(1) - 20, `head ${mid(2).toFixed(0)} degrees over where the shoulders would have it at ${mid(1).toFixed(0)}, neck ${Math.max(...N.map(x => x[0])).toFixed(0)} at most`);
}
{ // between the tricks
  const F = slope(0); let low = 9, near = 9, over = 0; const st = B => B.act('strap'); ride(F, 300, 0, 3, () => {}, (B, R, t) => { const P = B.P; near = Math.min(near, P.wrL.distanceTo(P.anL)); if (t > 2.6) over = Math.max(over, B.bt.low); }, st); ok('strapping in: a hand gets down to the binding, and it is over by itself', near < .24 && over < .05, `${(near * 100).toFixed(0)} cm`);
  let left = 9; ride(F, 300, 0, 1.2, (I, t) => { I.rt = t > .5 ? 1 : 0; }, (B, R, t) => { if (t > .95) left = Math.min(left, B.bt.low); }, st); ok('asked for a jump, the rider drops it at once', left < .12, left.toFixed(2));
  let start = 9, end = 0; ride(S, 300, 4, 1.4, () => {}, (B, R, t) => { const h = B.P.pelvis.clone().sub(B.P.board).dot(R.n); if (t < .05) start = Math.min(start, h); end = h; }, B => B.act('rise')); ok('after a fall the rider comes up from the snow within a second and a half', start < .45 && end > .72, `hips from ${(start * 100).toFixed(0)} to ${(end * 100).toFixed(0)} cm`);
  const w = []; ride(F, 300, 0, 3, I => { I.ly = 1; }, (B, R) => { if (R.push) w.push(B.P.wrL.clone().sub(B.P.shL).dot(R.f)); }); ok('pushing off, the arms swing along', w.length > 60 && Math.max(...w) - Math.min(...w) > .3, `${((Math.max(...w) - Math.min(...w)) * 100).toFixed(0)} cm`);
}
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
