// The ground itself: height files read back to the centimetre, one answer about rock and snow for everybody.
import { place, real, slope } from './lib.mjs'; import { heights } from '../src/dem.js'; import { LOCATIONS, locSpec } from '../src/world.js';
let bad = 0; const ok = (n, v, i = '') => { console.log((v ? 'ok   ' : 'FAIL ') + n + (i ? ': ' + i : '')); if (!v) bad++; };
{ // the packed format of tools/dem/bake.py, written here once more by hand
  const w = 64, h = 48, n = w * h, st = .0025, H = Float64Array.from({ length: n }, (_, k) => 2100 - (k / w | 0) * 1.7 + Math.sin(k * .9) * .8 + (k % w === 30 ? 74 : 0)), S = Float64Array.from({ length: n }, (_, k) => k % 7 ? Math.abs(Math.sin(k * .37)) * 4 : 0);
  const v = Array.from(H, x => Math.round((x - H[0]) / st)), c = Array.from(S, x => Math.round(16 * Math.log1p(x / .15))), a = new Uint8Array(n * 3), at = (A, k) => A[k] - (k % w ? A[k - 1] : 0) - (k >= w ? A[k - w] : 0) + (k % w && k >= w ? A[k - w - 1] : 0), z = r => r >= 0 ? 2 * r : -2 * r - 1;
  for (let k = 0; k < n; k++) { const q = z(at(v, k)); a[k] = q & 255; a[k + n] = q >> 8; a[k + 2 * n] = z((at(c, k) + 128 & 255) - 128); }
  const r = heights({ w, h, ch: 3, a }, { code: 2, at: H[0], scale: st }); let e = 0, f = 0, g = 0; for (let k = 0; k < n; k++) { e = Math.max(e, Math.abs(r.h[k] - H[k])); f = Math.max(f, Math.abs(r.snow[k] * .02 - S[k]) - S[k] * .04); if (!S[k] && r.snow[k]) g++; } ok('heights come back to the quarter centimetre', e < st * .51 + .0002, e.toFixed(4) + ' m off at most'); ok('snow comes back, rock stays rock', f < .025 && !g, f.toFixed(3) + ' m off');
}
for (const id in LOCATIONS) { if (LOCATIONS[id].set === undefined && id !== 'mammoth') continue; const T = real(id, locSpec(id)); let n = 0, rock = 0, deep = 0, wrong = 0, thin = 0;
  for (let z = -960; z < 960; z += 17) for (let x = -470; x < 470; x += 13) { if (T.water !== null && T.ground(x, z) === T.water) continue; n++; const r = T.rockAt(x, z), d = T.depthAt(x, z), q = T.surface(x, z, {}); if (r > .5) { rock++; if (d > .35 && !T.hit) wrong++; if (!q.rock && !T.hit) wrong++; } else if (d < .02 && !T.hit) thin++; deep += d; }
  ok(`${id}: rock is rock for board, eye and marks`, !wrong && thin < n * .01, `${(rock / n * 100).toFixed(1)} % rock, ${(deep / n).toFixed(1)} m of snow on average`); }
console.log(bad ? bad + ' to look at' : 'all passed'); process.exit(bad ? 1 : 0);
