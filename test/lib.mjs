import fs from 'fs'; import { PNG } from 'pngjs';
import { Terrain } from '../src/terrain.js'; import { heights } from '../src/dem.js'; import { standOf } from '../src/woods.js'; import { Rider, DT, ASSIST } from '../src/physics.js';
export function slope(deg, features = [], o = {}) {
  const T = new Terrain(), s = Math.tan(deg * Math.PI / 180); T.mid = new Float32Array(1024 * 1024);
  for (let j = 0; j < 1024; j++) T.mid.fill(1000 + (j - 511.5) * 8 * s, j * 1024, j * 1024 + 1024);
  T.far = new Float32Array(512 * 512); T.build({ base: { type: 'x' }, rough: 0, groom: { width: 400, smooth: 1 }, features, ice: 0, powder: 0, ...o }); return T;
}
// a baked place: heights of mid and far, own { h, snow } where a survey has the play field, and its json
export function place(id) {
  const f = `assets/dem/${id}.json`, m = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : JSON.parse(fs.readFileSync('assets/dem/meta.json'))[id], L = k => { const p = PNG.sync.read(fs.readFileSync(`assets/dem/${id}_${k}.png`)); return heights({ w: p.width, h: p.height, ch: 4, a: p.data }, m[k]); };
  const own = m.play ? L('play') : null; if (own && m.stand) own.stand = standOf(m.stand);
  return { m, skirt: m.skirt ? L('skirt') : null, mid: L('mid').h, far: L('far').h, own, cornices: m.cornices || [], wood: m.trees ? (p => ({ w: p.width, h: p.height, ch: 4, a: p.data }))(PNG.sync.read(fs.readFileSync(`assets/dem/${id}_trees.png`))) : null };
}
export function real(id, o = {}) {
  const T = new Terrain(), p = place(id); T.mid = p.mid; T.far = p.far; T.own = p.own; T.wood = p.wood; T.skirt = p.skirt; T.cornices = p.cornices; T.build({ base: { type: 'real' }, features: [], ...o }); T.wind = (o.env?.wind ?? 0) * .8; return T;
}
export const I0 = () => ({ lx: 0, ly: 0, rx: 0, ry: 0, rt: 0, lt: 0, grab: false, alt: false });
export function run(T, x, z, ctl, t, assist = 'standard', v0 = 0) {
  const R = new Rider(T); R.assist = ASSIST[assist]; R.reset(x, z, 0); if (v0) R.v.copy(R.f).multiplyScalar(v0); const I = I0(), ev = [];
  for (let k = 0; k < t / DT; k++) { Object.assign(I, I0()); ctl(I, R, k * DT); R.sub(I); ev.push(...R.events); R.events.length = 0; if (R.mode === 'bail') break; }
  return { R, ev };
}
