// Rides whole lines without braking, popping at every lip, to see how forgiving natural speed is.
import { real, I0 } from './lib.mjs'; import { Rider, ASSIST } from '../src/physics.js'; import { locSpec } from '../src/world.js'; import { CATALOG } from '../src/features.js';
for (const id of ['mammoth', 'laax', 'whistler']) for (const pop of [0, .6, 1]) {
  const T = real(id, locSpec(id)), K = T.features.filter(f => ['kicker', 'stepup', 'gapjump', 'lip'].includes(f.f.t)).sort((a, b) => b.z - a.z), out = [];
  for (let j = 0; j < K.length; j++) { const k = K[j], back = j ? Math.min(K[j - 1].z - k.z - 34, 110) : 70; if (back < 20) continue; const [x, z] = k.world(0, -back), R = new Rider(T); R.assist = ASSIST.standard; R.reset(x, z, k.f.r); R.v.copy(R.f).multiplyScalar(j ? 7 : 3); const lip = CATALOG[k.f.t].lip(k.p), I = I0(); let res = 'none', v = 0;
    for (let i = 0; i < 60 * 14; i++) { const vv = (R.p.x - k.x) * k.s - (R.p.z - k.z) * k.c, d = (lip.v - vv) / Math.max(3, R.speed); I.rt = R.mode === 'ground' && d < 1 && d > .13 ? pop : 0; R.step(I, 1 / 60); for (const e of R.events) { if (e.type === 'takeoff' && vv > lip.v - 3) v = R.v.length(); if (v && (e.type === 'land' || e.type === 'bail')) res = e.type === 'land' ? `${e.dist.toFixed(0)}/${(lip.far - lip.v).toFixed(0)}m vn${e.impact.toFixed(1)}` : 'BAIL ' + e.why + ' vn' + e.res?.impact.toFixed(1); } R.events.length = 0; if (res !== 'none' || R.mode === 'bail') break; }
    out.push(`${k.f.p.h}:${(v * 3.6).toFixed(0)}km/h ${res}`); }
  console.log(id, 'pop', pop, '\n   ', out.join('\n    '));
}
