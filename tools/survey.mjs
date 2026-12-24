// node tools/survey.mjs id [x step] : natural elevation grid of a baked place, before any grading
import { Terrain } from '../src/terrain.js'; import { real } from '../test/lib.mjs';
const [, , ids, xs = 60, z0 = 460, z1 = -300, zs = 40] = process.argv;
for (const id of ids.split(',')) { const T = real(id, { groom: { width: 0 }, rough: 0 }), X = []; for (let x = -6 * xs; x <= 6 * xs; x += +xs) X.push(x); console.log(id + '\n    z ' + X.map(x => String(x).padStart(5)).join('')); for (let z = +z0; z >= +z1; z -= +zs) console.log(String(z).padStart(5) + ' ' + X.map(x => T.midAt(x, z).toFixed(0).padStart(5)).join('')); }
