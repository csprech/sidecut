import { slope, run } from './lib.mjs'; const f = (x, d = 1) => (+x).toFixed(d);
for (const as of ['chill', 'standard', 'sim']) for (const pump of [0, 1]) { const T = slope(17, [{ t: 'pipe', x: 0, z: 0, r: 0, p: {} }]); let log = [];
 const { R, ev } = run(T, 0, 24, (I, R, t) => { const v = -R.p.z; if (R.mode === 'air') { I.rt = R.tLand < .15 ? 1 : 0; return; } if (v < 16) return;
   const s = R.pipeSide ||= 1, a = Math.atan2(R.v.x, -R.v.z); if (R.p.x * s < 5) I.lx = Math.max(-1, Math.min(1, (s * 1.05 - a) * 2)); if (pump) I.rt = R.p.x * s < 4 ? 1 : 0;
   if (R.p.x * s > 8.5) R.pipeSide = -s; }, 16, as, 6);
 for (const e of ev) if (e.type === 'land' || e.type === 'bail') log.push(e.type === 'land' ? `h${f(e.height)} t${f(e.air, 2)} tilt${f(e.tilt, 0)} b${f(e.beta, 0)} vn${f(e.impact)} d${f(e.dist)}` : 'BAIL ' + e.why + (e.res ? ` tilt${f(e.res.tilt, 0)} vn${f(e.res.impact)}` : ''));
 console.log('pipe', as, 'pump', pump, 'end z', f(R.p.z, 0), 'x', f(R.p.x), 'v', f(R.speed), log.join(' | ')); }
// rails
for (const [n, p, t] of [['rail', { len: 9 }, 'rail'], ['box', { len: 7 }, 'box'], ['kink', {}, 'kink'], ['rainbow', {}, 'rainbow'], ['curve', { bend: 30 }, 'curve'], ['down', { h0: 1.2, h1: .5, len: 10 }, 'rail']]) for (const as of ['chill', 'standard', 'sim']) for (const mode of ['5050', 'slide', 'olliein']) {
 const T = slope(14, [{ t, x: 0, z: 0, r: 0, p }]); const { R, ev } = run(T, 0, 22, (I, R, tm) => { const b = R.bal; if (R.mode === 'rail') { I.lx = Math.max(-1, Math.min(1, -b * 2 - R.balV * .6)); } if (mode === 'slide') { if (R.mode === 'ground' && R.p.z < 8 && R.landT > 3 && !R.rail) { I.rx = R.p.z > 1.2 ? -.55 : .55; I.rt = R.p.z > 1.4 ? 1 : 0; } } if (mode === 'olliein' && R.mode === 'ground') I.rt = R.p.z > 1.2 && R.p.z < 12 ? 1 : 0; }, 4, as, 8);
 console.log(n.padEnd(8), as.padEnd(9), mode.padEnd(8), ev.filter(e => e.type !== 'pop' && e.type !== 'takeoff').map(e => e.type === 'railOff' ? `off[${e.names}] ${f(e.time, 2)}s spin${f(e.spin, 0)}${e.fell ? ' FELL' : ''}${e.full ? ' full' : ''}` : e.type + (e.why ? ' ' + e.why : '') + (e.type === 'land' ? ` tilt${f(e.tilt, 0)} b${f(e.beta, 0)}` : '')).join(' > ')); }
