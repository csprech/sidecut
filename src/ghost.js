// Your best run on a face rides down beside you: the same body in other clothes, moving as you really moved, with nothing drawn over the picture. Off unless you want it.
// Twenty times a second the pose is taken from the replay buffer. One run for every mountain is kept in this browser (IndexedDB, about 4 KB a second).
import { PN, blend } from './pose.js'; import { RiderMesh } from './render/riderMesh.js'; import { G } from './render/shaders.js'; import { clamp } from './util.js';
const HZ = 20, MOST = HZ * 240, AT = 60 /* where the board's middle is in a pose; the 21 joints lie round it, the rest are directions */, JOINTS = 63;
const base = () => new Promise((ok, no) => { const q = indexedDB.open('sidecut', 1); q.onupgradeneeded = () => q.result.createObjectStore('ghosts'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const db = async (mode, f) => { try { const d = await base(); return await new Promise((ok, no) => { const q = f(d.transaction('ghosts', mode).objectStore('ghosts')); q.onsuccess = () => { ok(q.result); d.close(); }; q.onerror = () => { no(q.error); d.close(); }; }); } catch { return null; } };
export function squeeze(P, n) { const at = new Float32Array(n * 3), d = new Int16Array(n * PN); for (let f = 0; f < n; f++) { const o = f * PN; for (let c = 0; c < 3; c++) at[f * 3 + c] = P[o + AT + c]; for (let i = 0; i < PN; i++) d[o + i] = clamp(Math.round((P[o + i] - (i < JOINTS ? P[o + AT + i % 3] : 0)) * 1000), -32767, 32767); } return { n, at, d }; }
export function frame(S, f, out) { f = clamp(f, 0, S.n - 1); const o = f * PN; for (let i = 0; i < PN; i++) out[i] = S.d[o + i] / 1000 + (i < JOINTS ? S.at[f * 3 + i % 3] : 0); return out; }

export class Ghost {
  constructor(app) { this.app = app; this.best = this.id = this.mesh = null; this.a = new Float32Array(PN); this.b = new Float32Array(PN); this.c = new Float32Array(PN); this.reset(); }
  get on() { return !!this.app.opt.ghost; }
  // a mountain was loaded: is there a run to ride with?
  async open(id) { this.hide(); this.best = null; this.id = id; if (!id) return; const S = await db('readonly', s => s.get(id)); if (this.id === id && !this.best && S?.n > HZ && S.d?.length === S.n * PN && S.at?.length === S.n * 3) this.best = S; }
  reset() { this.n = 0; this.t = -1; this.gone = false; this.hide(); }
  hide() { if (this.mesh) this.mesh.visible = false; }
  // once a frame while you ride for the judges. The clock starts when you leave the gate, for both
  tick(dt, L) {
    const g = this.app.game; if (this.t < 0) { if (L.path + L.gone < 1.5) return; this.t = 0; if (this.on && this.best && !this.mesh) { const s = g.opt.setup, o = s.outfit === 0 ? 1 : 0; this.mesh = new RiderMesh(g.e, { ...s, outfit: o, colors: null, wear: null, contest: true }); } } else this.t += dt;
    if (this.t * HZ >= this.n && this.n < MOST && g.repN) { const W = g.rep.length / g.repT.length, o = (g.repN - 1) % g.repT.length * W; this.P ||= new Float32Array(MOST * PN); while (this.n <= this.t * HZ && this.n < MOST) this.P.set(g.rep.subarray(o, o + PN), PN * this.n++); }
    if (!this.on || !this.best || !this.mesh) return; const S = this.best, f = this.t * HZ, i = Math.floor(f); if (i >= S.n - 1) { this.hide(); return; } const d = blend(frame(S, i, this.a), frame(S, i + 1, this.b), f - i, this.c), p = g.rider.p, far = Math.hypot(d[AT] - p.x, d[AT + 1] - p.y, d[AT + 2] - p.z); if (far > 3) this.gone = true; /* you both start in the same place: he can be seen once you are apart */
    const see = far < 700 && far > (this.gone ? 1.6 : 3); this.mesh.visible = see; if (!see) return; const v = Math.hypot(this.b[AT] - this.a[AT], this.b[AT + 1] - this.a[AT + 1], this.b[AT + 2] - this.a[AT + 2]) * HZ; this.mesh.apply(d, G.uTime.value, v); if (far < 60) this.mesh.outdoors(dt, g.T, g.fx, null);
  }
  // the run that was just finished is your best here
  keep() { if (this.n < HZ * 5 || !this.id || !this.P) return; const S = this.best = squeeze(this.P, this.n); db('readwrite', s => s.put(S, this.id)); }
}
