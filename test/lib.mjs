import fs from 'fs'; import { PNG } from 'pngjs';
import { Terrain } from '../src/terrain.js'; import { survey } from '../src/world.js'; import { Rider, DT, ASSIST } from '../src/physics.js';
export function slope(deg, features = [], o = {}) {
  const T = new Terrain(), s = Math.tan(deg * Math.PI / 180); T.mid = new Float32Array(1024 * 1024);
  for (let j = 0; j < 1024; j++) T.mid.fill(1000 + (j - 511.5) * 8 * s, j * 1024, j * 1024 + 1024);
  T.far = new Float32Array(512 * 512); T.build({ base: { type: 'x' }, rough: 0, groom: { width: 400, smooth: 1 }, features, ice: 0, powder: 0, ...o }); return T;
}
export function real(id, o = {}) {
  const f = `assets/dem/${id}.json`, m = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : JSON.parse(fs.readFileSync('assets/dem/meta.json'))[id], T = new Terrain();
  const L = (k, n) => { const p = PNG.sync.read(fs.readFileSync(`assets/dem/${id}_${k}.png`)), a = new Float32Array(n * n); for (let i = 0; i < n * n; i++) a[i] = m[k].min + (p.data[i * 4] * 256 + p.data[i * 4 + 1]) * m[k].scale; return a; };
  T.mid = L('mid', 1024); T.far = L('far', 512); if (m.play) { const p = PNG.sync.read(fs.readFileSync(`assets/dem/${id}_play.png`)); T.own = survey({ w: p.width, h: p.height, ch: 4, a: p.data }, m.play); } T.build({ base: { type: 'real' }, features: [], ...o }); T.wind = (o.env?.wind ?? 0) * .8; return T;
}
export const I0 = () => ({ lx: 0, ly: 0, rx: 0, ry: 0, rt: 0, lt: 0, grab: false, alt: false });
export function run(T, x, z, ctl, t, assist = 'standard', v0 = 0) {
  const R = new Rider(T); R.assist = ASSIST[assist]; R.reset(x, z, 0); if (v0) R.v.copy(R.f).multiplyScalar(v0); const I = I0(), ev = [];
  for (let k = 0; k < t / DT; k++) { Object.assign(I, I0()); ctl(I, R, k * DT); R.sub(I); ev.push(...R.events); R.events.length = 0; if (R.mode === 'bail') break; }
  return { R, ev };
}
