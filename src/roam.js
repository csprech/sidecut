// Out over the whole mountain. Riding, light, tracks and snow live on a field of 1024 x 2048 m (terrain.js). Where the land round a place has been surveyed too (assets/land, tools/dem/land.py), the field goes with you:
// when you near its rim the next one is put together beside the game (landWork.js) and taken on in one frame. Every place keeps its metres from the middle of the place, whatever field it is seen from,
// so nothing that stands, lies or moves on the mountain has to be told: only the pictures of the field are looked up from another corner (Terrain ox, oz and uAt in render/shaders.js).
import { LOCATIONS, loadBase } from './world.js'; import { builtOn, partOf, cutOf } from './field.js'; import { OWN, open } from './roamField.js'; import { clamp, bspline } from './util.js';
const RIMX = 230, RIMZ = 330, INX = 300, INZ = 420, STEP = 16; // so near the rim the next field is asked for; so deep inside the first field it is taken on again; fields lie on a net of 16 m
const END = 8, AHEAD = 20; // the first field is left later than the others: at its very end, or by those who ride out of it so many seconds ahead
let lands = null; export const landsOf = () => lands ||= fetch('./assets/land/lands.json').then(r => r.ok ? r.json() : []).catch(() => []);
const nextFrame = () => new Promise(r => requestAnimationFrame(r));

// The helper beside the page. Without workers (an old browser) the page does it itself: that stops the picture for a moment, but the mountain is as big
class Helper {
  constructor() { this.no = 0; this.wait = new Map(); try { this.w = new Worker(new URL('./landWork.js', import.meta.url), { type: 'module' }); this.w.onmessage = ({ data: d }) => { const q = this.wait.get(d.id); this.wait.delete(d.id); if (q) d.bad ? q[1](Error(d.bad)) : q[0](d.r); }; this.w.onerror = e => { this.dead = true; for (const q of this.wait.values()) q[1](Error('helper: ' + (e.message || 'did not start'))); this.wait.clear(); }; } catch { this.dead = true; } }
  ask(m) { return this.dead ? Promise.reject(Error('no helper')) : new Promise((ok, no) => { const id = ++this.no; this.wait.set(id, [ok, no]); this.w.postMessage({ ...m, id }); }); }
  end() { this.w?.terminate(); this.dead = true; }
}

export class Roam {
  constructor(game) { this.g = game; this.on = false; this.no = this.turn = 0; }
  get away() { return !!this.kept; }
  // a new place: whatever was open is let go. The place can be ridden while its mountain is still being unpacked
  close() { this.no++; this.on = false; this.g.then = null; this.g.props?.built.clear(); this.next = this.J = this.B = this.box = null; this.help?.end(); this.help = this.busy = this.opening = null; const T = this.g.T; if (T) { if (this.kept) Object.assign(T, this.kept); T.region = T.kept = null; } this.kept = null; }
  load(spec) {
    this.close(); const id = spec.base.type === 'real' && !spec.custom && !spec.district && spec.base.loc; if (!id) return; const no = this.no; return this.opening = this.start(id, spec, no).catch(e => { if (no === this.no) { console.warn('the land round ' + id + ': ' + (e.message || e)); this.on = false; } });
  }
  async start(id, spec, no) {
    const all = await landsOf(); if (!all.includes(id) || no !== this.no) return; const root = new URL('./assets/land/' + id, document.baseURI).href, [J, b] = await Promise.all([fetch(root + '/land.json').then(r => { if (!r.ok) throw Error('land.json ' + r.status); return r.json(); }), loadBase(id)]); if (no !== this.no) return;
    const T = this.g.T, B = builtOn(spec, J); await this.fell(T, B, no); if (no !== this.no) return; const home = this.first(b); let r;
    const h = this.help = new Helper(); try { r = await h.ask({ open: [J, root, { own: b.own, far: b.far, ring: b.ring, wood: b.wood }], home }); } catch (e) { if (no !== this.no) return; console.warn('the land is unpacked on the page: ' + (e.message || e)); h.end(); const { Land } = await import('./land.js'), { fieldOf } = await import('./roamField.js'), L = await new Land(J, root, b).open(); this.help = { ask: m => m.home ? Object.assign(home, m.home) : fieldOf(L, m.spec, home), end() { } }; r = L; }
    if (no !== this.no) return; this.J = J; this.mid = r.mid; this.W = r.W; this.H = r.H; this.cov = r.cov; this.B = B; this.box = J.box; this.wx = J.box[0] - J.wide; this.wz = J.box[1] - J.wide; T.region = this.box; this.on = true; this.g.props.built.load(this); this.g.hooks.land?.(this);
  }
  // the wood of the place goes on past its field, and was planted before anybody knew of the runs out there: what stands on them goes. On its own field only what stands on a groomed run
  async fell(T, B, no) {
    const cut = cutOf(B), run = cutOf({ trails: B.trails.filter(q => q.g), lifts: [], houses: [] }), gone = new Set(), end = no; await this.bits((function* () { let n = 0; for (const t of T.trees) { if (++n % 3000 === 0) yield; if (!t.f && (T.beyond(t.x, t.z) > 0 ? cut : run)(t.x, t.z)) gone.add(t); } })(), end); if (!gone.size) return;
    T.trees = T.trees.filter(t => !gone.has(t)); for (const [k, L] of T.treeCells) if (L.some(t => gone.has(t))) T.treeCells.set(k, L.filter(t => !gone.has(t))); const made = await this.bits(this.g.forest.make(T), no); if (this.g.T === T && !this.kept) this.g.forest.load(T, made);
  }
  // the first field as it stands: where another one lies over it, both must show the same ground, combed the same way, and the same trees
  first(b) { const H = this.kept || this.g.T; return { lat: b.lat, bearing: b.bearing, play: H.play.slice(), base: H.base.slice(), surf: H.surf.slice(), comb: H.comb, forms: H.forms, trees: H.trees.filter(t => !t.f).map(({ x, z, y, s, r, k }) => ({ x, z, y, s, r, k })) }; }
  // the ground anywhere on the mountain, from cells of 8 m: for what is far away, and for the map
  high(x, z) { return bspline(this.mid, this.W, this.H, (x - this.wx) / 8, (z - this.wz) / 8); }
  // metres to the end of the surveyed land
  room(x, z) { const b = this.box; return Math.min(x - b[0], b[2] - x, z - b[1], b[3] - z); }
  inside(x, z, m = 0) { const T = this.g.T; return Math.abs(x - T.ox) < 512 - m && Math.abs(z - T.oz) < 1024 - m; }
  inside0(p) { return Math.abs(p.x) < 512 && Math.abs(p.z) < 1024; } // on the field of the place itself
  // The first field is the one that counts: only there the snow you shovel is kept and sent to your friends, and only from there a face can be looked at. Many places start at its very rim, so whoever is put down on it stands on it, however near its end
  own(p) { return Math.abs(p.x) < 502 && Math.abs(p.z) < 1014; }
  fits(p, m) { return this.own(p) ? !this.away : this.inside(p.x, p.z, m); } // whether the field that lies there now will do for p
  seat(p) { if (!this.on || !this.own(p)) return; this.turn++; this.next = null; if (this.away) this.take({ home: true }); } // at once, and what was on its way is forgotten
  // where the next field should lie: ahead of whoever comes, on the first field whenever that will do
  plan(x, z, vx = 0, vz = 0) {
    if (Math.abs(x) < 512 - INX && Math.abs(z) < 1024 - INZ) return [0, 0]; const b = this.box, q = (v, lo, hi) => Math.round(clamp(v, lo, hi) / STEP) * STEP; return [q(x + clamp(vx * 9, -190, 190), b[0] + 512, b[2] - 512), q(z + clamp(vz * 12, -420, 420), b[1] + 1024, b[3] - 1024)];
  }
  // called once a frame with who is looked at and how fast they go. film: a replay. It jumps back, so the next field lies round them and not ahead
  step(p, v, film) {
    if (!this.on || !this.g.ready) return; const T = this.g.T, foot = this.g.on === 'foot' && !film, dx = 512 - Math.abs(p.x - T.ox), dz = 1024 - Math.abs(p.z - T.oz), lead = (out, rim) => this.away ? rim : foot ? END : clamp((out - 2) * AHEAD, END, rim), rim = dx < lead(v.x * Math.sign(p.x), RIMX) || dz < lead(v.z * Math.sign(p.z), RIMZ);
    if (this.next && !this.busy) { // it is ready: taken on between two jumps and not in the middle of a slide, unless it is time
      const n = this.next, late = dx < 60 || dz < 60, S = T.slides, calm = this.g.on !== 'board' || this.g.rider.mode === 'ground'; if (n.home && !this.away || (n.home && foot ? !this.own(p) : Math.abs(p.x - n.ox) > 512 - 120 || Math.abs(p.z - n.oz) > 1024 - 160)) { this.next = null; return; }
      if (!this.away && !rim) { if (foot) this.next = null; return; } /* turned back on the way out: it waits for the next try. On foot somebody may dig, and it would still show the old snow */ if (!late && (!calm || S?.n || S?.plates?.moving)) return; this.next = null; this.take(n, true); return; }
    if (this.busy) return; const home = this.away && (foot ? this.own(p) /* you dig on foot */ : Math.abs(p.x) < 512 - INX && Math.abs(p.z) < 1024 - INZ); if (!rim && !home) return;
    const c = home ? [0, 0] : film ? this.plan(p.x, p.z) : this.plan(p.x, p.z, v.x, v.z); if (c[0] === T.ox && c[1] === T.oz) return; if (!home && Math.abs(c[0] - T.ox) < 96 && Math.abs(c[1] - T.oz) < 128) return; // at the end of the land there is no next one
    this.build(c).then(n => { this.next = n; }, e => { console.warn('the next field: ' + (e.message || e)); this.wait = 1; });
  }
  // a few thousandths of a second of each frame, until it is done
  async bits(it, no) { for (;;) { const end = performance.now() + (document.hidden ? 50 : 4); let r; do r = it.next(); while (!r.done && performance.now() < end); if (no !== this.no) throw Error('another mountain'); if (r.done) return r.value; await nextFrame(); } }
  // puts the field round cx, cz together. Gives what `take` takes
  build([cx, cz]) {
    const no = this.no; if (!cx && !cz) { if (!this.kept) return Promise.resolve({ home: true, ox: 0, oz: 0 }); return this.busy = this.bits(this.g.ahead(Object.assign(Object.create(this.g.T), this.kept)), no).then(made => ({ home: true, ox: 0, oz: 0, made })).finally(() => { if (no === this.no) this.busy = null; }); } const spec = partOf(this.g.spec, this.B, cx, cz);
    if (this.g.dug && !this.away) this.help.ask({ home: this.first(this.g.T) }).catch(() => { }); // somebody has been digging there
    return this.busy = this.help.ask({ spec }).then(async o => { const n = await this.bits(open(o, spec), no); n.made = await this.bits(this.g.ahead(Object.assign(Object.create(this.g.T), n)), no); return n; }).finally(() => { if (no === this.no) this.busy = null; });
  }
  // the field changes, all in one frame
  take(n, riding) {
    const g = this.g, T = g.T; if (!this.kept) T.slides.hide(true); T.slides.reset(); if (!this.kept) { this.kept = {}; for (const k of OWN) this.kept[k] = T[k]; this.kept.cornices = T.cornices; } const was = [T.ox, T.oz]; if (n.home) { Object.assign(T, this.kept); this.kept = null; } else { for (const k of OWN) T[k] = n[k]; T.cornices = []; } T.kept = this.kept;
    g.field(was, n.made, riding); g.hooks.field?.(T);
  }
  // to a spot at once, for a start, a landing or a click on the map. False if somebody was put down on the first field in the meantime
  async go(x, z) { const k = this.turn, p = { x, z }; for (let i = 0; i < 400 && this.busy; i++) await nextFrame(); if (k !== this.turn) return false; this.next = null; if (this.fits(p, 120)) return true; const n = await this.build(this.own(p) ? [0, 0] : this.plan(x, z)); if (k !== this.turn) return false; this.take(n); return true; }
}
