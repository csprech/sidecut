// For every jump in every location: can a rider arriving at a normal pace make the sweet spot, and does it land?
import { real } from './lib.mjs'; import { Rider, DT, ASSIST } from '../src/physics.js'; import { LOCATIONS, locSpec } from '../src/world.js'; import { idealSpeed, lipState, CATALOG } from '../src/features.js';
const f = (x, d = 1) => x == null ? '--' : (+x).toFixed(d);
for (const id of process.argv[2] ? process.argv[2].split(',') : Object.keys(LOCATIONS)) {
  const sp = locSpec(id), T = real(id, sp); console.log('\n' + id, 'trees', T.trees.length, 'features', T.features.length);
  for (const o of T.features) { if (!o.d.lip || o.d.name === 'Quarterpipe') continue; const L = lipState(o, T), I = idealSpeed(o, T), g = CATALOG[o.f.t].lip(o.p), need = I?.v ?? 10;
    const glide = (v, from, to) => { for (let q = from; q < to; q += .5) { const [x, z] = o.world(0, q), [x1, z1] = o.world(0, q + .5), dh = T.height(x, z) - T.height(x1, z1); v = Math.sqrt(Math.max(.1, v * v + 2 * 9.81 * dh - (.055 * 9.81 + .0035 * v * v) * 2 * .5)); } return v; };
    let nat = glide(8, -90, g.v); // coasting 90 m from a slow start
    let v0 = 3; while (glide(v0, -6, g.v) < need && v0 < 35) v0 += .1;
    const R = new Rider(T); R.assist = ASSIST.standard; const [x, z] = o.world(0, -6); R.reset(x, z, o.f.r); R.v.copy(R.f).multiplyScalar(v0); let tk = null, land = null; const I0 = { lx: 0, ly: 0, rx: 0, ry: 0, rt: .3, lt: 0 };
    for (let k = 0; k < 8 / DT && !land; k++) { R.sub(I0); for (const e of R.events) { if (e.type === 'takeoff') { const vv = (R.p.x - o.x) * o.s - (R.p.z - o.z) * o.c; if (vv > g.v - 1) tk = R.tkV; } if (tk && (e.type === 'land' || e.type === 'bail')) land = e; } R.events.length = 0; }
    console.log(' ', o.f.t.padEnd(8), 'z', f(o.z, 0).padStart(5), 'need', f(I?.v).padStart(5), 'coast', f(nat).padStart(5), nat < need ? 'SLOW' : nat > need * 1.45 ? 'fast' : '    ', 'lip', f(L.ang * 57.3, 0), 'air', f(I?.air, 2), 'imp', f(I?.impact), '|', land?.type || '-', land?.why || '', f(tk), land?.dist ? f(land.dist) + '/' + f(g.far - g.v) + ' vn ' + f(land.impact) + ' h ' + f(land.height) + ' tilt ' + f(land.tilt, 0) : '');
  }
}
