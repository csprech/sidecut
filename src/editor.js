// Mountain editor: free camera, feature placement with live jump physics, terrain brushes, generator and sky.
import { DISTRICTS } from './urban.js';
import { blockedByStructure, resetStructures } from './solid.js';
import * as THREE from 'three';
import { CATALOG, defaults, compile, lipState, arcFrom, idealSpeed } from './features.js'; import { heading, LINES, LOCATIONS } from './world.js'; import { shapedGeometry, buildProps, rockGeo, Geo } from './render/objects.js'; import { material } from './render/shaders.js'; import { PW, PH } from './terrain.js';
import { h, rich, svg, slider, pick } from './ui.js'; import { mountains, encode, copy } from './store.js'; import { clamp, lerp, DEG } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), snap = s => JSON.stringify({ features: s.features, env: s.env, trees: s.trees, groom: s.groom, base: s.base, rough: s.rough, powder: s.powder, ice: s.ice, spawn: s.spawn, lift: s.lift, markers: s.markers });
const roll = (v, pw) => .04 * 9.81 * (1 + pw * .7) + .0036 * v * v + pw * (.32 + .0048 * v * v); // the snow and air drag a rider feels, as in physics.js, for the default wax
const SKIES = { Bluebird: { hour: 10.8, cloud: .06, haze: .6, snow: 0, valley: 0, wind: 1.2 }, 'Golden hour': { hour: 16.4, cloud: .3, haze: 1.2, snow: 0, valley: .3, wind: 1 }, Overcast: { hour: 12, cloud: .85, haze: 2.2, snow: 0, valley: .2, wind: 2 }, Storm: { hour: 12.5, cloud: .95, haze: 6, snow: .85, valley: 0, wind: 5 } };
const STREET_SKIES = { ...SKIES,
  'Night shoot': { hour: 21, cloud: .75, haze: 2, snow: .27, valley: 0, wind: 1 },
  'Blue hour': { hour: 17.5, cloud: .36, haze: 1, snow: .1, valley: 0, wind: .6 },
};
const STREET_ICONS = {
  stairs: 'M14 28V13H26V16H38V19H50V22H62V25H74V28H86 M16 13V4L84 20V28 M50 12V22',
  bench: 'M22 15H78V19H22Z M31 19V29M69 19V29M27 29H35M65 29H73',
  guardrail: 'M8 29V10Q8 6 12 6H88Q92 6 92 10V29 M8 16H92 M36 6V29M64 6V29',
  ledge: 'M10 29V15H90V29 M10 19H90 M30 19V29M50 19V29M70 19V29',
  barrier: 'M17 29L22 21V10H78V21L83 29 M22 21H78 M26 14H34M46 14H54M66 14H74',
  planter: 'M19 29V15H81V29 M15 15V10H85V15Z M24 24H76',
  container: 'M10 29V6H90V29Z M16 6V29M24 10V25M31 10V25M38 10V25M45 10V25M52 10V25M59 10V25M66 10V25M73 10V25M80 10V25M85 6V29',
  dock: 'M9 29V12H91V29 M9 17H91 M21 12L16 17M38 12L33 17M55 12L50 17M72 12L67 17M89 12L84 17',
  dumpster: 'M23 29L19 12H81L77 29Z M17 12V8H83V12Z M30 16V24M43 16V24M56 16V24M69 16V24',
};
const PARK_ICONS = {
  flatbar: 'M10 12H90V16H10Z M22 16V30M50 16V30M78 16V30',
  twin: 'M10 10H90 M10 16H90 M22 16V30M50 16V30M78 16V30',
  floor: 'M8 20H92V25H8Z M8 20L16 13H98L92 20 M14 25V30M86 25V30',
  culvert: 'M17 10H83Q93 10 93 18T83 26H17Q7 26 7 18T17 10Q26 10 26 18T17 26 M36 10V26M47 10V26M58 10V26M69 10V26M80 10V26',
  bonk: 'M38 29V9H62V29Z M38 15H62M38 23H62 M8 29Q24 29 34 10',
  stairset: 'M10 30V10H26V15H41V20H56V25H71V30H90 M20 8V2L84 22V30 M50 11V21',
};
const BRUSH = { shape: [['raise', 'Raise'], ['lower', 'Lower'], ['smooth', 'Smooth'], ['flatten', 'Flatten to plane'], ['rough', 'Roughen']], surface: [['groom', 'Groom'], ['powder', 'Powder'], ['ice', 'Ice']], trees: [['trees', 'Plant'], ['clear', 'Clear']] };
const TABS = [['features', 'Features'], ['shape', 'Shape'], ['surface', 'Surface'], ['trees', 'Trees'], ['mountain', 'Mountain'], ['sky', 'Sky']];

function icon(t) { // drawn from the feature's own geometry, so it always matches what gets built
  const d = CATALOG[t], p = defaults(t); let P = []; const base = '<path d="M2 30H98" stroke="currentColor" stroke-opacity=".45"/>';
  const own = STREET_ICONS[t] || PARK_ICONS[t]; if (own) return svg(`<svg viewBox="0 0 100 34" aria-hidden="true">${base}<path d="${own}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg>`);
  if (t === 'berm') return svg(`<svg viewBox="0 0 100 34" aria-hidden="true">${base}<path d="M8 29Q62 29 92 4L82 1Q56 21 8 19Z" fill="currentColor"/></svg>`);
  if (d.rails) {
    const R = d.rails(p).map(r => r.pts), all = R.flat(), L = Math.max(...all.map(a => a[2])), m = Math.max(1.4, ...all.map(a => a[1])), us = all.map(a => a[0]), lo = Math.min(...us), wide = Math.max(...us) - lo, bend = wide > .5, f = !bend && d.off && t === 'funbox' ? d.off(p) : null, v0 = f ? -d.geo(p).a : 0, span = L - 2 * v0, X = v => 14 + (v - v0) / span * 72, Y = y => 30 - y / m * 17;
    const line = q => q.map(a => bend ? `${12 + a[2] / L * 70},${25 - (a[0] - lo) * Math.min(6, 15 / wide)}` : `${X(a[2])},${Y(a[1])}`).join(' '), legs = q => [0, .5, 1].map(k => { const a = q[Math.round(k * (q.length - 1))]; return `<path d="M${X(a[2])} 30V${Y(a[1])}" stroke="currentColor" stroke-opacity=".7" stroke-width="1.4"/>`; }).join('');
    const hump = f ? `<polygon points="${Array.from({ length: 41 }, (_, i) => { const v = v0 + span * i / 40; return `${X(v)},${Y(f(0, v))}`; }).join(' ')}" fill="currentColor" fill-opacity=".45"/>` : '';
    return svg(`<svg viewBox="0 0 100 34" aria-hidden="true">${base}${hump}${bend || f ? '' : R.map(legs).join('')}${R.map(q => `<polyline points="${line(q)}" fill="none" stroke="currentColor" stroke-width="${p.w > .2 ? 4 : 2.6}" stroke-linecap="round"/>`).join('')}</svg>`);
  }
  const S = { pyramid: '<path d="M6 30Q26 26 34 7H54L44 30Z" fill="currentColor"/><path d="M57 7H66Q74 26 94 30H47Z" fill="currentColor" fill-opacity=".6"/>', tree: '<path d="M50 4L38 27H62Z M48 27h4v4h-4z" fill="currentColor"/>', gate: '<path d="M32 30V9H68V30" fill="none" stroke="currentColor" stroke-width="4"/>', flags: '<path d="M36 30V8l9 4-9 4M62 30V8l9 4-9 4" fill="none" stroke="currentColor" stroke-width="2.4"/>', fence: '<path d="M14 30V13M38 30V13M62 30V13M86 30V13M14 16H86M14 23H86" stroke="currentColor" stroke-width="2"/>', wall: '<path d="M10 30V13H18V8H26V13H34V8H42V13H50V8H58V13H66V8H74V13H90V30Z" fill="currentColor"/>', sign: '<path d="M50 30V20" stroke="currentColor" stroke-width="3"/><path d="M50 3L59 12L50 21L41 12Z" fill="currentColor"/>', cannonball: '<path d="M44 30L50 18M56 30L50 18" stroke="currentColor" stroke-width="2"/><path d="M36 9L58 13L56 22L38 19Z" fill="currentColor"/>' };
  if (S[t]) return svg(`<svg viewBox="0 0 100 34" aria-hidden="true">${base}${S[t]}</svg>`);
  const cross = /pipe|bank|spine|wallride|hip/.test(t), f = d.off(p), W = cross ? (t === 'pipe' ? p.w / 2 + 5 : t === 'hip' ? 7 : p.h * 1.9 + 1) : d.bound(p), mid = t === 'hip' ? 14 : (p.len || 8) / 2, a = cross && t !== 'bank' && t !== 'wallride' ? -W : t === 'rock' ? -W : cross ? -1 : 0; let m = 0;
  for (let i = 0; i <= 90; i++) { const x = lerp(a, W, i / 90), y = cross ? f(x, mid) : t === 'rock' ? f(x, 0) : f(0, Math.min(x, p.len && t === 'deck' ? p.len : 1e9)); m = Math.max(m, y); P.push([i / 90, y]); } let end = P.length - 1; if (!cross) while (end > 4 && P[end - 2][1] <= 0) end--; P = P.slice(0, end + 1); const k = P.at(-1)[0] || 1;
  return svg(`<svg viewBox="0 0 100 34" aria-hidden="true">${base}<polygon points="6,30 ${P.map(q => `${(6 + q[0] / k * 88).toFixed(1)},${(30 - q[1] / m * 23).toFixed(1)}`).join(' ')} 94,30" fill="currentColor"/></svg>`);
}

export class Editor {
  constructor(app) {
    this.app = app; this.on = false; this.tool = 'features'; this.brush = { shape: 'raise', surface: 'powder', trees: 'trees' }; this.R = 14; this.S = .5; this.sel = null; this.ghost = null; this.undoL = []; this.redoL = []; this.m = { x: 0, y: 0, in: false }; this.uiFocus = false; this.cursor = null; this.rot = 0;
    const cv = document.getElementById('gl'), busy = () => !this.on || this.app.ui.active;
    cv.addEventListener('pointerdown', e => { if (busy()) return; document.activeElement?.blur?.(); this.uiFocus = false; cv.setPointerCapture(e.pointerId); this.mouse(e); if (e.button === 0) this.press(e.shiftKey); else this.look = [e.clientX, e.clientY]; });
    cv.addEventListener('pointermove', e => { if (busy()) return; if (this.look) { this.app.game.free.turn((e.clientX - this.look[0]) * .0036, (this.look[1] - e.clientY) * .0036); this.look = [e.clientX, e.clientY]; } this.mouse(e); });
    cv.addEventListener('pointerup', e => { if (e.button === 0) this.release(); else this.look = null; }); cv.addEventListener('pointercancel', () => { this.release(); this.look = null; }); cv.addEventListener('pointerleave', () => { this.m.in = false; });
    cv.addEventListener('wheel', e => { if (busy()) return; const s = Math.sign(e.deltaY); if (this.ghost && !e.ctrlKey) { this.turn(s * 5 * DEG); return; } if (this.tool in BRUSH && e.shiftKey) { this.R = clamp(this.R * (1 - s * .12), 2, 80); this.side(); return; } const f = this.app.game.free, d = this.ray().dir, k = this.cursor ? clamp(f.p.distanceTo(this.cursor) * .14, 1, 60) : 12; f.p.addScaledVector(d, -s * k); f.p.y = Math.max(f.p.y, this.app.game.T.height(f.p.x, f.p.z) + .8); }, { passive: true });
    addEventListener('keydown', e => { if (busy() || this.app.input.isTyping(e.target)) return; this.key(e); });
  }
  get g() { return this.app.game; } get spec() { return this.g.spec; } get T() { return this.g.T; }

  // ---- opening and closing
  open(fresh) {
    const g = this.g; if (!this.made) this.build3d(); this.on = true; g.mode = 'edit'; g.mesh.visible = false; g.fx.clear(); this.app.input.capture = false; this.app.input.flush(); this.sel = this.ghost = null; this.drag = this.stroke = null;
    if (fresh) { this.undoL = []; this.redoL = []; this.dirty = !this.spec.id; delete this.spec.layout; this.sculpted = !!this.spec.sculpt; this.painted = !!this.spec.paint; this.tool = 'features'; this.arm = null; const s = g.spawn, a = heading(this.T, s.z);
      const urban = this.T.district, distance = urban ? 12 : 26;
      g.free.p.set(s.x - Math.sin(a) * distance, this.T.height(s.x, s.z) + (urban ? 12 : 22), s.z + Math.cos(a) * distance);
      g.free.yaw = a; g.free.pitch = urban ? -.43 : -.34;
    } else { const p = g.rider.p, a = heading(this.T, p.z); if (this.keep) { g.free.p.copy(this.keep.p); g.free.yaw = this.keep.yaw; g.free.pitch = this.keep.pitch; } else { g.free.p.set(p.x - Math.sin(a) * 18, p.y + 13, p.z + Math.cos(a) * 18); g.free.yaw = a; g.free.pitch = -.4; } }
    g.free.v.set(0, 0, 0); g.e.cut = true; this.panel(); this.startMark(); if (!fresh && this.pre) this.commit(this.pre); this.pre = null;
  }
  close() { const g = this.g; if (!this.on) return; this.pre = snap(this.spec); this.release(); this.cancel(); this.keep = { p: g.free.p.clone(), yaw: g.free.yaw, pitch: g.free.pitch }; this.on = false; this.uiFocus = false; this.el?.remove(); this.el = null; g.ground.uBrushOn.value = 0; for (const m of [this.line, this.start]) m.visible = false; g.mesh.visible = true; g.menuPose = false; }
  leave() {
    if (!this.dirty) { this.close(); this.app.quit(); return; }
    this.app.ui.dialog('Save this mountain first?', h('p', {}, `“${this.spec.name}” has changes that are not saved.`), [['Save and leave', async () => { if (!await this.save()) return false; this.app.ui.back(); this.close(); this.app.quit(); return false; }, 'go'], ['Leave without saving', () => { this.app.ui.back(); this.close(); this.spec.id = undefined; this.app.quit(); return false; }, 'danger'], ['Keep editing']]);
  }
  build3d() {
    const g = this.g, P = g.props, flat = c => new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = projectionMatrix*(modelViewMatrix*vec4(position, 1.)); }', fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.); }', uniforms: { c: { value: V(...c) } }, side: THREE.DoubleSide }), mk = m => { const q = new THREE.Mesh(new THREE.BufferGeometry(), m); q.frustumCulled = false; q.visible = false; g.e.scene.add(q); return q; };
    this.gs = mk(P.ghostMat); this.gh = mk(P.pm); this.gr = mk(P.rm); this.line = mk(flat([7, 1.9, .25])); this.start = mk(flat([.15, 2.4, 5])); this.made = true;
  }
  startMark() { const s = this.g.spawn, y = this.T.height(s.x, s.z), G = new Geo(), a = s.h ?? heading(this.T, s.z), f = V(Math.sin(a), 0, -Math.cos(a)), b = V(s.x, y + .3, s.z); G.tube([b.clone().add(V(0, -.4, 0)), b.clone().add(V(0, 4, 0))], .05, [1, 1, 1], [1, 0], 8); G.tube([b.clone().add(V(0, 3.9, 0)), b.clone().add(V(0, 3.5, 0)).addScaledVector(f, 1.5), b.clone().add(V(0, 3.1, 0))], .06, [1, 1, 1], [1, 0], 6); this.setGeo(this.start, G.build()); }
  setGeo(m, geo) { m.geometry.dispose(); m.geometry = geo; m.visible = !!geo.attributes.position?.count; }

  // ---- pointer
  mouse(e) { this.m.x = e.clientX / innerWidth * 2 - 1; this.m.y = 1 - e.clientY / innerHeight * 2; this.m.in = true; this.padAim = false; }
  ray() { const c = this.g.e.cam, x = this.padAim ? 0 : this.m.x, y = this.padAim ? 0 : this.m.y; c.updateMatrixWorld(); return { o: c.position, dir: V(x, y, .5).unproject(c).sub(c.position).normalize() }; }
  cast() { const { o, dir } = this.ray(), T = this.T; let t = 0, p = V(); for (let i = 0; i < 400 && t < 1600; i++) { p.copy(o).addScaledVector(dir, t); const d = p.y - T.height(p.x, p.z); if (d < .02) { let a = t - Math.max(.15, this.stp || .5), b = t; for (let k = 0; k < 9; k++) { const m = (a + b) / 2; p.copy(o).addScaledVector(dir, m); if (p.y > T.height(p.x, p.z)) a = m; else b = m; } p.copy(o).addScaledVector(dir, b); return Math.abs(p.x) < PW / 2 - 6 && Math.abs(p.z) < PH / 2 - 6 ? p : null; } this.stp = clamp(d * .4, .15, 12); t += this.stp; } return null; }
  at(p) { // feature under a point on the snow; rails are tested from the ray so they can be clicked in mid-air
    let best = null, bs = 1e9; const { o, dir } = this.ray(); for (const f of this.T.features) { let s = 1e9; for (const r of f.rails) for (let i = 0; i < r.pts.length; i++) { const a = r.pts[i], b = r.pts[Math.min(i + 1, r.pts.length - 1)]; for (const k of [0, .5]) { const q = V(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)).sub(o), t = q.dot(dir); if (t > 0) { const d = Math.sqrt(Math.max(0, q.lengthSq() - t * t)); if (d < .35 + t * .012) s = Math.min(s, d); } } } if (p) { const dx = p.x - f.x, dz = p.z - f.z, u = dx * f.c + dz * f.s, v = dx * f.s - dz * f.c; if (f.off && Math.hypot(dx, dz) < f.R && f.off(u, v) > .04) s = Math.min(s, 1 + Math.hypot(u, v) * .01); else if (Math.hypot(u, v) < Math.max(1.2, Math.min(4, f.R * .2))) s = Math.min(s, 3 + Math.hypot(u, v)); } if (s < bs) { bs = s; best = f; } } return best?.f || null;
  }
  press(more) {
    if (this.tool in BRUSH) { this.begin(); return; } if (this.tool !== 'features') return; const p = this.cast(); if (this.ghost) { this.place(more); return; }
    if (this.arm === 'start') { if (p) { if (this.blocked(p)) return; const b = snap(this.spec); this.spec.spawn = { x: +p.x.toFixed(1), z: +p.z.toFixed(1) }; Object.assign(this.g.spawn, { ...this.spec.spawn, h: undefined }); this.commit(b); this.arm = null; this.panel(); this.startMark(); } return; }
    const f = this.at(p); this.select(f); if (f && p) this.drag = { f, dx: f.x - p.x, dz: f.z - p.z, x: this.m.x, y: this.m.y, on: false };
  }
  release() { if (this.stroke) this.end(); if (this.drag) { const on = this.drag.on; this.drag = null; if (on) this.place(false); } }

  // ---- features
  armTool(t, list) { this.cancel(); this.sel = null; this.arm = t; this.rot = 0; this.ghost = { list: (list || [[t, 0, 0, {}]]).map(([k, dv, du, p, turn = 0]) => ({ t: k, dv, du, p: { ...defaults(k), ...p }, r: turn * DEG })), fresh: true }; this.panel(); }
  cancel() { if (!this.ghost) { this.arm = null; return; } const G = this.ghost; this.ghost = null; this.arm = null; for (const m of [this.gs, this.gh, this.gr, this.line]) m.visible = false; if (!G.fresh) { this.spec.features = JSON.parse(G.before).features; this.g.refresh(); this.sel = this.spec.features[G.i] || null; } this.panel(); }
  lift(f) { const before = snap(this.spec), i = this.spec.features.indexOf(f); if (i < 0) return; this.rot = f.r - heading(this.T, f.z); this.ghost = { before, i, list: [{ t: f.t, dv: 0, du: 0, p: { ...f.p } }], fresh: false }; this.spec.features = this.spec.features.filter(x => x !== f); this.sel = null; this.arm = 'move'; this.g.refresh(); }
  pose(p) { const a = heading(this.T, p.z) + this.rot; return this.ghost.list.map(o => ({ t: o.t, p: o.p, x: +(p.x + o.du * Math.cos(a) + o.dv * Math.sin(a)).toFixed(2), z: +(p.z + o.du * Math.sin(a) - o.dv * Math.cos(a)).toFixed(2), r: +(a + (o.r || 0)).toFixed(4) })); }
  blocked(p) {
    if (!this.T.district || !blockedByStructure(this.T, p.x, p.z, .65)) return false;
    this.app.ui.toast('Choose open snow away from the buildings and posts.');
    return true;
  }
  place(more) {
    const p = this.gp; if (!this.ghost || !p) return; const G = this.ghost, before = G.before || snap(this.spec), add = this.pose(p).filter(f => Math.abs(f.x) < 506 && Math.abs(f.z) < 1018); if (this.T.district && add.some(f => this.blocked(f))) return; if (this.spec.features.length + add.length > 600) { this.app.ui.toast('That is the limit of 600 features.'); return; } if (more) for (const f of add) f.p = { ...f.p }; this.spec.features = [...this.spec.features, ...add]; this.g.refresh(); if (add.some(f => f.t === 'tree') || G.list.some(o => o.t === 'tree')) this.g.replant();
    this.commit(before); this.app.audio.on && this.app.audio.thump(140, 70, .1, .3); if (G.fresh && more) return; this.ghost = null; this.arm = null; for (const m of [this.gs, this.gh, this.gr]) m.visible = false; this.select(add.length === 1 ? add[0] : null);
  }
  select(f) { this.sel = f; this.arm = null; this.panel(); this.trajectory(); }
  turn(d) { if (this.ghost) { this.rot += d; this.gk = null; } else if (this.sel) this.change(() => { this.sel.r = +(this.sel.r + d).toFixed(4); }); }
  change(f) { const b = snap(this.spec); f(); this.g.refresh(); if (this.sel?.t === 'tree') this.g.replant(); this.commit(b); this.trajectory(); this.side(); }
  remove() { const s = this.sel; if (!s) return; this.sel = null; this.change(() => { this.spec.features = this.spec.features.filter(f => f !== s); }); if (s.t === 'tree') this.g.replant(); this.panel(); this.trajectory(); }
  duplicate() { const s = this.sel; if (!s) return; const r = s.r - heading(this.T, s.z); this.armTool(s.t, [[s.t, 0, 0, s.p]]); this.rot = r; }
  align() { if (this.ghost) { this.rot = 0; this.gk = null; } else if (this.sel) this.change(() => { this.sel.r = +heading(this.T, this.sel.z).toFixed(4); }); }

  // ---- what a rider would experience on this jump
  coast(o, from, v, to) { const T = this.T, sf = {}; for (let q = from; q < to; q += .5) { const [x, z] = o.world(0, q), [x1, z1] = o.world(0, q + .5), h0 = T.height(x, z), pw = T.surface(x, z, sf).powder, dh = h0 - T.height(x1, z1); v = Math.sqrt(Math.max(.1, v * v + 2 * 9.81 * dh - roll(v, pw))); } return v; }
  arrival(o, lip) { // coast from the start point down the run to this feature
    const T = this.T, s = this.g.spawn, z1 = o.z; if (z1 > s.z - 12) return null; const X = z => T.pathX[clamp(z + 1024 | 0, 0, 2047)], u0 = s.x - X(s.z), u1 = o.x - X(z1); let v = 3, px = s.x, pz = s.z, py = T.ground(px, pz); const sf = {};
    for (let z = s.z - 1; z > z1; z--) { const t = (s.z - z) / (s.z - z1), x = X(z) + lerp(u0, u1, t), y = T.ground(x, z), ds = Math.hypot(x - px, z - pz, y - py), pw = T.surface(x, z, sf).powder; v = Math.sqrt(Math.max(1, v * v + 2 * 9.81 * (py - y) - roll(v, pw) * 2 * ds)); px = x; pz = z; py = y; } return this.coast(o, 0, v, lip);
  }
  analyse(f) { const d = CATALOG[f.t]; if (!d.lip) return null; const o = compile(f, this.T), L = lipState(o, this.T), I = idealSpeed(o, this.T), face = Math.cos(f.r - heading(this.T, f.z)), arr = face > .7 ? this.arrival(o, d.lip(o.p).v) : null; return { o, L, I, arr, steep: L.ang > 1.15 }; }
  trajectory(f = this.sel) { const a = f && this.analyse(f); this.an = a; if (!a?.I) { this.line.visible = false; return; } const G = new Geo(), P = arcFrom(a.L, a.I.v, this.T, .05).pts.map(p => V(p[0], p[1] + .9, p[2])); if (P.length < 3) { this.line.visible = false; return; } G.tube(P, .045, [1, 1, 1], [1, 0], 6, false); this.setGeo(this.line, G.build()); }
  stats(a) {
    if (!a) return null; const k = v => Math.round(v * 3.6) + ' km/h', r = (l, v) => [h('span', {}, l), h('b', {}, v)]; if (a.steep) return h('.stat', {}, r('Lip', Math.round(a.L.ang / DEG) + '°'), a.arr ? r('Arrival', k(a.arr)) : null, h('.ok', {}, 'Sends riders straight up. They come back down the same wall.')); if (!a.I) return h('.stat', {}, h('.warn', {}, 'No realistic speed reaches this landing. Shorten the gap or raise the lip.')); const { I, arr } = a, msg = [];
    if (arr == null) msg.push(['warn', 'No arrival speed: it sits above the start point or faces away from the run.']); else if (arr < I.v * .97) msg.push(['warn', 'Riders coast in too slowly. Move it further down, shorten the gap or lower the lip.']); else if (arr > I.v * 1.5) msg.push(['warn', 'Riders arrive much faster than this needs and will have to brake first.']); else msg.push(['ok', 'Coasting in carries riders to the landing.']); if (I.impact > 9) msg.push(['warn', 'Hard landing. Steepen the landing or lower the lip.']);
    return h('.stat', {}, r('Speed needed', k(I.v)), arr != null ? r('Speed coasting in', k(arr)) : null, r('Air time', I.air.toFixed(1) + ' s'), r('Distance', I.dist.toFixed(1) + ' m'), r('Landing feels like a drop of', (I.impact ** 2 / 19.62).toFixed(1) + ' m'), msg.map(([c, t]) => h('.' + c, {}, t)));
  }
  rideInto() { // drop in above the selected feature with exactly the speed it needs
    const f = this.sel, a = this.an || (f && this.analyse(f)); if (!f) return; const o = compile(f, this.T), lip = CATALOG[f.t].lip?.(o.p), need = a?.I ? a.I.v * 1.04 : a?.steep ? Math.sqrt(2 * 9.81 * (f.p.h + 2.2)) : f.t === 'pipe' ? 9 : 7.5; let q = -38; for (; q < -10; q += 4) { const [x, z] = o.world(0, q); if (Math.abs(x) < 500 && z < 1015 && !(this.T.district && blockedByStructure(this.T, x, z, .65)) && !this.T.near(x, z)?.some(n => n.f !== f && n.off && n.off((x - n.x) * n.c + (z - n.z) * n.s, (x - n.x) * n.s - (z - n.z) * n.c) > .1)) break; }
    const entry = () => { let v = 1; while (v < 34 && this.coast(o, q, v, lip ? lip.v : 0) < need) v += .25; return v; }; let v = entry(); while (v < 5 && q < -18) { q += 2; v = entry(); } const [x, z] = o.world(0, q); if (this.blocked({ x, z })) return; this.app.test({ x, z, h: f.r, v }); this.g.marker = { x, z, h: f.r, v };
  }

  // ---- brushes
  begin() { const T = this.T; this.scr ||= { p: new Float32Array(PW * PH), s: new Uint8Array(PW * PH * 4) }; this.scr.p.set(T.play); this.scr.s.set(T.surf); this.stroke = { r: null, trees: T.paintTrees?.slice() || null }; const p = this.cursor; if (p) this.stroke.ref = { x: p.x, y: T.ground(p.x, p.z), z: p.z, sx: (T.ground(p.x + 6, p.z) - T.ground(p.x - 6, p.z)) / 12, sz: (T.ground(p.x, p.z + 6) - T.ground(p.x, p.z - 6)) / 12 }; }
  paint(dt) {
    const p = this.cursor, st = this.stroke, k = this.brush[this.tool]; if (!p || !st) return; st.ref ||= { x: p.x, y: this.T.ground(p.x, p.z), z: p.z, sx: 0, sz: 0 }; const A = { raise: 9, lower: 9, smooth: 7, flatten: 9, rough: 3, groom: 4, powder: 4, ice: 4, trees: 5, clear: 5 }[k] * this.S * dt * (k === 'raise' || k === 'lower' ? .4 + this.R / 26 : 1), r = this.T.brush(k, p.x, p.z, this.R, A, st.ref); st.r = st.r ? [Math.min(st.r[0], r[0]), Math.min(st.r[1], r[1]), Math.max(st.r[2], r[2]), Math.max(st.r[3], r[3])] : r; if (this.tool !== 'trees') this.g.ground.dirty(r);
    if (this.tool === 'trees') { st.acc = (st.acc || 0) + dt; if (st.acc > .35) { st.acc = 0; this.g.replant(); } }
  }
  cut(src, r, ch) { const [a, b, c, d] = r, w = c - a + 1, o = new src.constructor(w * (d - b + 1) * ch); for (let j = b; j <= d; j++) o.set(src.subarray((j * PW + a) * ch, (j * PW + c + 1) * ch), (j - b) * w * ch); return o; }
  stamp(dst, r, s, ch) { const [a, b, c, d] = r, w = c - a + 1; for (let j = b; j <= d; j++) dst.set(s.subarray((j - b) * w * ch, (j - b + 1) * w * ch), (j * PW + a) * ch); }
  end() {
    const st = this.stroke, T = this.T; this.stroke = null; if (!st?.r) return; const shape = this.tool === 'shape', surf = this.tool === 'surface', u = { k: 'terrain', r: st.r, kind: this.tool }; if (shape) { u.p0 = this.cut(this.scr.p, st.r, 1); u.p1 = this.cut(T.play, st.r, 1); this.sculpted = true; } if (surf) { u.s0 = this.cut(this.scr.s, st.r, 4); u.s1 = this.cut(T.surf, st.r, 4); this.painted = true; } if (this.tool === 'trees') { u.t0 = st.trees; u.t1 = T.paintTrees.slice(); this.painted = true; } this.push(u); this.after(this.tool);
  }
  after(kind) { const g = this.g; if (kind !== 'trees') g.ground.dirty(); if (kind === 'shape') { if (g.T.district) { g.props.district = null; resetStructures(g.T); } g.refresh(); g.cliffs.load(g.T); this.startMark(); } if (kind !== 'surface') g.replant(); else { g.ground.canopy(); } this.trajectory(); }

  // ---- history
  commit(before) { const after = snap(this.spec); if (after !== before) this.push({ k: 'spec', a: before, b: after }); }
  push(u) { this.undoL.push(u); if (this.undoL.length > 80) this.undoL.shift(); this.redoL = []; this.dirty = true; this.bar(); }
  undo(back = true) {
    if (this.stroke || this.busy) return; if (this.ghost) { this.cancel(); return; } const u = (back ? this.undoL : this.redoL).pop(); if (!u) return; (back ? this.redoL : this.undoL).push(u); this.dirty = true; const T = this.T;
    if (u.k === 'terrain') { if (u.p0) this.stamp(T.play, u.r, back ? u.p0 : u.p1, 1); if (u.s0) this.stamp(T.surf, u.r, back ? u.s0 : u.s1, 4); if ('t0' in u) T.paintTrees = (back ? u.t0 : u.t1)?.slice() || null; T.cover(u.r); this.after(u.kind); this.bar(); return; }
    const cur = JSON.parse(snap(this.spec)), nx = JSON.parse(back ? u.a : u.b), S = JSON.stringify, diff = k => S(cur[k]) !== S(nx[k]), g = this.g; for (const k of ['spawn', 'lift', 'markers']) if (!(k in nx)) delete this.spec[k]; const deep = ['base', 'groom', 'rough', 'powder', 'ice'].some(diff), i = this.spec.features.indexOf(this.sel); Object.assign(this.spec, nx); this.sel = this.spec.features[i] || null;
    if (deep) { this.draft = null; this.rebuild(null); return; } if (diff('features') || diff('lift') || diff('markers')) g.refresh(); if (diff('trees') || cur.features.some(f => f.t === 'tree') || nx.features.some(f => f.t === 'tree')) g.replant(); if (diff('env') || diff('trees')) g.light(); if (diff('spawn')) { const z = nx.spawn?.z ?? 990; Object.assign(g.spawn, { x: nx.spawn?.x ?? T.pathX[Math.round(z + 1024)], z, h: nx.spawn?.h }); this.startMark(); } this.panel(); this.trajectory();
  }
  bake() { const s = this.spec, T = this.T; if (this.sculpted) s.sculpt = T.encodeDelta(); if (this.painted) s.paint = T.encodePaint(); }
  async rebuild(before) { if (this.busy) return; this.busy = true; const g = this.g, c = { p: g.free.p.clone(), y: g.free.yaw, q: g.free.pitch, h: g.free.p.y - this.T.height(g.free.p.x, g.free.p.z) }; this.bake(); await this.app.load(this.spec); g.mesh.visible = false; g.mode = 'edit'; g.free.p.copy(c.p); g.free.p.y = this.T.height(c.p.x, c.p.z) + Math.max(3, c.h); g.free.yaw = c.y; g.free.pitch = c.q; if (before) this.commit(before); this.busy = false; this.sel = null; this.panel(); this.startMark(); this.trajectory(); }
  async save() { if (this.ghost) this.cancel(); this.bake(); const ok = await mountains.save(this.spec); if (ok) { this.dirty = false; this.app.ui.toast('Saved to your mountains'); this.bar(); } else this.app.ui.toast('There is no room left in this browser. Copy the code to keep this mountain, or delete another one.', 6000); return ok; }
  async share() { this.bake(); const c = await encode(this.spec); await copy(c) ? this.app.ui.toast(`Code copied (${Math.ceil(c.length / 1024)} KB). Anyone can paste it under Build a mountain.`, 4000) : this.app.ui.showCode(c); }

  // ---- keys and controller
  key(e) {
    const c = e.ctrlKey || e.metaKey, k = e.code; if (c) { if (k === 'KeyZ') { e.preventDefault(); this.undo(!e.shiftKey); } else if (k === 'KeyY') { e.preventDefault(); this.undo(false); } else if (k === 'KeyS') { e.preventDefault(); this.save(); } else if (k === 'KeyD') { e.preventDefault(); this.duplicate(); } return; }
    if (k === 'Delete' || k === 'Backspace') { this.remove(); } else if (k === 'Escape') { if (this.ghost || this.arm) this.cancel(), this.panel(); else if (this.sel) this.select(null); else this.leave(); } else if (k === 'KeyR') this.align(); else if (k === 'KeyZ') this.turn(-5 * DEG); else if (k === 'KeyX') this.turn(5 * DEG); else if (k === 'KeyF' && this.sel) this.frameSel(); else if (k === 'KeyV') this.fromHere(); else if (/^Digit[1-6]$/.test(k)) this.tab(TABS[+k[5] - 1][0]);
  }
  frameSel() { const f = this.sel, F = this.g.free, R = clamp(CATALOG[f.t].bound({ ...defaults(f.t), ...f.p }) * .6, 7, 60), a = f.r - .75; F.p.set(f.x - Math.sin(a) * R * 1.2, this.T.height(f.x, f.z) + R * .55, f.z + Math.cos(a) * R * 1.2); F.p.y = Math.max(F.p.y, this.T.height(F.p.x, F.p.z) + 1.5); F.yaw = a; F.pitch = -.4; }
  fromHere() { const p = this.cursor || this.g.free.p; if (this.blocked(p)) return; const at = { x: clamp(p.x, -500, 500), z: clamp(p.z, -1000, 1010), h: heading(this.T, p.z) }; this.app.test(at); this.g.marker = at; }
  pad(I, dt) {
    const p = this.app.input, ui = this.app.ui; if (Math.hypot(I.lx, I.ly, I.rx, I.ry) > .2) this.padAim = true; if (p.take('menu')) { this.uiFocus = !this.uiFocus; if (this.uiFocus) ui.focus(this.el.querySelector('.pal button') || ui.items(this.el)[0], true); else document.activeElement?.blur?.(); }
    if (this.uiFocus) { for (const d of ['up', 'down', 'left', 'right']) if (p.navv[d]) ui.move(d, this.el); if (p.take('a')) { const e = document.activeElement, was = this.tool, at = ui.items(this.el).indexOf(e); if (e?.classList.contains('pick')) e.go(1); else if (this.el?.contains(e)) e.click(); if (this.arm && this.tool === was) { this.uiFocus = false; document.activeElement?.blur?.(); } else if (this.el && !this.el.contains(document.activeElement)) { const L = ui.items(this.el); ui.focus(L[Math.min(Math.max(at, 0), L.length - 1)], true); } } if (p.take('b')) { this.uiFocus = false; document.activeElement?.blur?.(); } return true; }
    if (this.tool in BRUSH) { if (p.held.a && !this.stroke && !this.paO) this.begin(); if (!p.held.a && this.paO) this.release(); this.paO = p.held.a; p.take('a'); if (p.held.lb) { this.R = clamp(this.R * (1 - dt), 2, 80); } if (p.held.rb) { this.R = clamp(this.R * (1 + dt), 2, 80); } if (p.take('b')) this.tab('features'); if (p.take('x')) this.undo(); return false; }
    if (p.take('a')) { if (this.ghost) this.place(false); else if (this.arm === 'start') { this.press(); } else { const f = this.at(this.cast()); if (f && f === this.sel) this.lift(f); else this.select(f); } } if (p.take('b')) { if (this.ghost || this.arm) this.cancel(); else this.select(null); } if (p.take('x')) this.ghost ? this.cancel() : this.sel ? this.remove() : this.undo(); if (p.take('y')) this.duplicate(); if (p.take('r3')) this.align(); if (p.take('view')) { this.sel ? this.rideInto() : this.fromHere(); return true; } const r = (p.held.rb ? 1 : 0) - (p.held.lb ? 1 : 0); if (r) { if (this.ghost) this.turn(r * dt * 1.6); else { this.ra = (this.ra || 0) + dt; if (this.ra > .09) { this.ra = 0; this.turn(r * 5 * DEG); } } }
    return false;
  }
  frame(dt) {
    const g = this.g, inp = this.app.input, I = inp.I, F = g.free, modal = this.app.ui.active; if (!this.on) return;
    if (!modal) {
      let stop = false; if (inp.kind !== 'key') stop = this.pad(I, dt); else inp.flush(); if (!this.on) return;
      if (!stop) {
        const K = inp.k, key = inp.kind === 'key', ctrl = K.has('ControlLeft') || K.has('ControlRight') || K.has('MetaLeft'), foc = inp.isTyping(document.activeElement), b = c => K.has(c) ? 1 : 0; let f = 0, r = 0, u = 0, fast = 1; if (key) { if (!ctrl && !foc) { f = b('KeyW') - b('KeyS'); r = b('KeyD') - b('KeyA'); u = (b('KeyE') || b('Space')) - b('KeyQ'); fast = b('ShiftLeft') ? 3.2 : 1; if (document.activeElement?.type !== 'range') F.turn((b('ArrowRight') - b('ArrowLeft')) * dt * 1.6, (b('ArrowUp') - b('ArrowDown')) * dt * 1.2); } } else { f = I.ly; r = I.lx; u = I.rt - I.lt; fast = inp.held.l3 ? 3 : 1; F.turn(I.rx * Math.abs(I.rx) * dt * 2.4, I.ry * Math.abs(I.ry) * dt * 1.7); }
        const hh = F.p.y - g.T.height(F.p.x, F.p.z); F.move(f, r, u, clamp(5 + hh * 1.1, 6, 150) * fast, dt, g.T);
      }
    }
    F.apply(58, dt); this.cursor = modal || !(this.m.in || this.padAim) ? null : this.cast(); g.focus.copy(this.cursor || F.p); if (this.xh) this.xh.hidden = !this.padAim || this.uiFocus; const br = this.tool in BRUSH, U = g.ground; U.uBrushOn.value = br && this.cursor ? 1 : 0; if (br && this.cursor) { U.uBrush.value.set(this.cursor.x, this.cursor.z, this.R); if (this.stroke) this.paint(dt); }
    if (this.drag && !this.drag.on && Math.hypot((this.m.x - this.drag.x) * innerWidth, (this.m.y - this.drag.y) * innerHeight) > 10) { this.off = [this.drag.dx, this.drag.dz]; this.lift(this.drag.f); this.drag.on = true; } if (this.ghost) this.showGhost(); else this.off = null;
  }
  showGhost() {
    const c = this.cursor; if (!c) return; const p = this.gp = V(c.x + (this.off?.[0] || 0), 0, c.z + (this.off?.[1] || 0)), k = `${p.x.toFixed(1)},${p.z.toFixed(1)},${this.rot.toFixed(3)}`; if (k === this.gk && this.gs.userData.g === this.ghost) return; this.gk = k; this.gs.userData.g = this.ghost; const L = this.pose(p), T = this.T, O = L.map(f => compile({ ...f, id: 1e6 }, T));
    this.setGeo(this.gs, shapedGeometry(O, T)); this.setGeo(this.gr, rockGeo(O, T)); const G = new Geo(); buildProps(G, O, T); for (const o of O) if (o.f.t === 'tree') G.tube([V(o.x, T.ground(o.x, o.z), o.z), V(o.x, T.ground(o.x, o.z) + o.p.s, o.z)], t => .06 + (1 - t) * o.p.s * .16 * (t > .1 ? 1 : .15), [.1, .32, .16], [.9, 0], 9); this.setGeo(this.gh, G.build());
    if (L.length === 1) { this.trajectory(L[0]); const n = this.stats(this.an), s = this.el?.querySelector('.ins-stat'); if (s) s.replaceChildren(...(n ? [n] : [])); } else this.line.visible = false;
  }

  // ---- panels
  // is the controller in the panels, or out on the mountain? The line at the foot says what the buttons do in either
  get uiFocus() { return this.inUi; } set uiFocus(v) { this.inUi = v; this.sayHint(); }
  sayHint() { if (!this.hintE || !this.hints) return; this.hintE.replaceChildren(this.inUi && this.app.input.kind !== 'key' ? this.app.ui.hint([['a', 'Select'], ['lr', 'Change'], ['b', 'Back to the mountain']], true) : this.hints()); }
  tab(t) { this.release(); this.cancel(); this.tool = t; this.sel = null; this.trajectory(); this.panel(); }
  panel() { if (!this.on) return; const keep = this.el?.querySelector('.pal')?.scrollTop || 0, same = this.lastTool === this.tool; this.lastTool = this.tool; this.el?.remove(); this.el = h('.screen.ed.ink', {}, this.top = h('.ebar'), this.pal = h('.pal'), this.ins = h('.insp'), this.hintE = h('.ehint'), this.xh = h('.xh', { hidden: true })); this.app.ui.root.prepend(this.el); this.bar(); this.side(); if (same) this.pal.scrollTop = keep; }
  bar() {
    if (!this.on || !this.top) return; const b = (t, f, o = {}) => h('button.btn.sm' + (o.c || ''), { onclick: f, disabled: o.d }, t); const nm = h('input', { type: 'text', value: this.spec.name, maxLength: 48, 'aria-label': 'Mountain name', oninput: () => { this.spec.name = nm.value || 'Untitled mountain'; this.dirty = true; } });
    this.top.replaceChildren(nm, h('.tabs', {}, TABS.map(([k, t]) => h('button', { className: this.tool === k ? 'on' : '', onclick: () => this.tab(k) }, k === 'mountain' && this.spec.base.urban ? 'District' : t))), h('.sp'), b('Undo', () => this.undo(), { d: !this.undoL.length }), b('Redo', () => this.undo(false), { d: !this.redoL.length }), b('Copy code', () => this.share()), b(this.dirty ? 'Save' : 'Saved', () => this.save(), { d: !this.dirty }), b('Ride', () => this.app.test(this.g.spawn), { c: '.go' }), b('Exit', () => this.leave()));
  }
  side() {
    if (!this.on || !this.pal) return; const P = this.pal, s = this.spec, t = this.tool, L = (label, ctl) => h('label', {}, label, ctl), sl = (label, get, set, a, b, st, fmt, done) => L(label, slider(get, set, a, b, st, fmt, done)); this.ins.hidden = true;
    const H = (k, list) => h('.hint', {}, list.map(([g, x]) => h('span', {}, k ? rich(this.app.input, `{${g}} `) : h('kbd', {}, g), ' ' + x))), pad = this.app.input.kind !== 'key'; let hint;
    if (t === 'features') {
      const cats = s.base.urban ? { Street: [] } : {};
      for (const k in CATALOG) {
        if (s.base.urban && k === 'wallride') continue;
        (cats[CATALOG[k].cat] ||= []).push(k);
      }
      if (s.base.urban) cats.Street.push('wallride');
      P.replaceChildren(...Object.entries(cats).flatMap(([c, ks]) => [h('h4', {}, c), h('.g', {}, ks.map(k => h('button', { className: this.arm === k ? 'on' : '', onclick: () => this.armTool(k) }, icon(k), CATALOG[k].name)))]), h('h4', {}, 'Ready-made lines'), h('.g', {}, LINES.map(g => h('button', { className: this.arm === g.name ? 'on' : '', onclick: () => this.armTool(g.name, g.list) }, g.name))), h('h4', {}, 'Run'), h('.g', {}, h('button', { className: this.arm === 'start' ? 'on' : '', onclick: () => { this.cancel(); this.arm = 'start'; this.panel(); } }, 'Move the start'), h('button', { onclick: () => this.change(() => { if (s.lift) delete s.lift; else s.lift = { x: 76 }; }) }, s.lift ? 'Remove chairlift' : 'Add chairlift')));
      const G = this.ghost, f = this.sel; if (f || G?.list.length === 1) {
        const it = f || G.list[0], d = CATALOG[it.t]; this.ins.hidden = false; let before = null; const st = h('.ins-stat'), upd = () => { const n = f && this.stats(this.an); st.replaceChildren(...(n ? [n] : [])); };
        this.ins.replaceChildren(h('h3', {}, d.name), st, ...d.params.map(p => p.names || p.max - p.min === 1 && p.step === 1 && p.min === 0 ? L(p.label, pick(() => it.p[p.k] ?? p.def, v => { if (f) this.change(() => { it.p[p.k] = v; }); else { it.p[p.k] = v; this.gk = null; } }, (p.names || ['No', 'Yes']).map((n, i) => [i, n]))) : sl(p.label, () => it.p[p.k] ?? p.def, v => { if (!f) { it.p[p.k] = v; this.gk = null; return; } before ||= snap(s); it.p[p.k] = v; this.g.refresh(); this.trajectory(); upd(); }, p.min, p.max, p.step, v => (p.k === 'd' ? ['Green', 'Blue', 'Black', 'Double black'][v] : +v.toFixed(2) + (p.unit === '°' ? '°' : p.unit ? ' ' + p.unit : '')), () => { if (before) { this.commit(before); before = null; if (it.t === 'tree') this.g.replant(); } })),
          f ? sl('Direction', () => Math.round(((f.r - heading(this.T, f.z)) / DEG + 540) % 360 - 180), v => { before ||= snap(s); f.r = +(heading(this.T, f.z) + v * DEG).toFixed(4); this.g.refresh(); this.trajectory(); upd(); }, -180, 180, 1, v => v === 0 ? 'Downhill' : v + '°', () => { if (before) { this.commit(before); before = null; } }) : '', ...(f ? [h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginTop: '1rem' } }, !['Props'].includes(d.cat) && !['tree'].includes(f.t) && h('button.btn.sm.go', { style: { gridColumn: '1/-1' }, onclick: () => this.rideInto() }, 'Ride into this'), h('button.btn.sm', { onclick: () => this.align() }, 'Face downhill'), h('button.btn.sm', { onclick: () => this.duplicate() }, 'Duplicate'), h('button.btn.sm', { onclick: () => this.frameSel() }, 'Go to it'), h('button.btn.sm.danger', { onclick: () => this.remove() }, 'Delete'))] : [])); upd();
      }
      hint = this.ghost ? pad ? [['a', 'Place'], ['rb', 'Turn'], ['r3', 'Face downhill'], ['b', 'Cancel']] : [['Click', 'Place'], ['Shift click', 'Place several'], ['Wheel', 'Turn'], ['Esc', 'Cancel']] : this.arm === 'start' ? pad ? [['a', 'Put the start here'], ['b', 'Cancel']] : [['Click', 'Put the start here'], ['Esc', 'Cancel']] : pad ? [['a', this.sel ? 'Pick up' : 'Select'], ['menu', 'Panels'], ['view', 'Ride'], ['y', 'Duplicate'], ['x', 'Delete'], ['rt', 'Up'], ['lt', 'Down']] : [['Right drag', 'Look'], ['W A S D', 'Fly'], ['Q E', 'Down, up'], ['Drag', 'Move a feature'], ['V', 'Ride from the pointer']];
    } else if (t in BRUSH) {
      P.replaceChildren(h('h4', {}, 'Brush'), h('.g', {}, BRUSH[t].map(([k, n]) => h('button', { className: this.brush[t] === k ? 'on' : '', onclick: () => { this.brush[t] = k; this.side(); } }, n))), sl('Size', () => this.R, v => { this.R = v; }, 2, 80, .5, v => v.toFixed(0) + ' m'), sl('Strength', () => this.S, v => { this.S = v; }, .05, 1, .05, v => Math.round(v * 100) + '%'), ...(t === 'trees' ? (() => { let b; const D = (l, k, a, c, st, f) => sl(l, () => s.trees[k], v => { b ||= snap(s); s.trees[k] = v; }, a, c, st, f, () => { this.g.replant(); this.g.light(); this.commit(b); b = null; }); return [h('h4', {}, 'Natural forest'), D('Density', 'density', 0, 1, .02, v => Math.round(v * 100) + '%'), D('Tree line', 'line', Math.round(this.T.ground(0, -1000) - 100), Math.round(this.T.ground(0, 1000) + 150), 10, v => Math.round(v) + ' m'), D('Size', 'size', .5, 1.8, .05, v => Math.round(v * 100) + '%')]; })() : []));
      hint = pad ? [['a', 'Paint'], ['lb', 'Smaller'], ['rb', 'Larger'], ['x', 'Undo'], ['menu', 'Panels']] : [['Drag', 'Paint'], ['Shift wheel', 'Brush size'], ['Right drag', 'Look'], ['Ctrl Z', 'Undo']];
    } else if (t === 'mountain') {
      const D = this.draft = this.draft?.s === s ? this.draft : { s, base: { ...s.base }, groom: { ...s.groom }, rough: s.rough, powder: s.powder, ice: s.ice }, gen = D.base.type === 'gen', pc = v => Math.round(v * 100) + '%', G = (l, o, k, a, b, st, f = pc) => sl(l, () => o[k], v => { o[k] = v; }, a, b, st, f), go = () => { const b = snap(s); Object.assign(s, { base: { ...D.base }, groom: { ...D.groom }, rough: D.rough, powder: D.powder, ice: D.ice }); this.draft = null; this.rebuild(b); };
      P.replaceChildren(h('h4', {}, s.base.urban ? 'District' : 'Mountain'), ...(s.base.urban ? [
        L('Architecture', pick(() => D.base.urban, v => { D.base.urban = v; }, DISTRICTS)),
        G('Street slope', D.base, 'steep', 6, 16, 1, v => v + '\u00b0'),
      ] : [gen ? h('div', {}, G('Steepness', D.base, 'steep', 6, 38, 1, v => v + '°'), G('Ridges', D.base, 'ridges', 0, 1.5, .05), G('Bumps', D.base, 'bumps', 0, 1.5, .05), G('Bowl shape', D.base, 'bowl', 0, 1.5, .05), h('button.btn.sm', { style: { marginTop: '8px' }, onclick: () => { D.base.seed = 1 + Math.floor(Math.random() * 9998); go(); } }, 'Roll a new mountain')) : h('p.dim', {}, `Real terrain from ${LOCATIONS[D.base.loc].name}. Sculpt it with the Shape tools.`)]), h('h4', {}, 'Snow'), G('Groomed width', D.groom, 'width', 0, 160, 2, v => v ? v + ' m' : 'None'), G('Off-piste roughness', D, 'rough', 0, 4, .1), G('Powder', D, 'powder', 0, 1, .05), G('Ice', D, 'ice', 0, 1, .05), h('button.btn.sm.go', { style: { marginTop: '1rem', width: '100%' }, onclick: go }, 'Apply'), h('p.dim', { style: { marginTop: '.6rem' } }, 'Features and sculpting stay where they are.')); hint = pad ? [['menu', 'Panels'], ['ls', 'Fly'], ['rs', 'Look']] : [['Right drag', 'Look'], ['W A S D', 'Fly']];
    } else {
      const E = s.env; let b, last = 0; const live = () => { const n = performance.now(); if (n - last > 90) { last = n; this.g.light(); } }, D = (l, k, a, c, st, f) => sl(l, () => E[k] ?? 0, v => { b ||= snap(s); E[k] = v; live(); }, a, c, st, f, () => { this.g.light(); if (b) this.commit(b); b = null; }), pc = v => Math.round(v * 100) + '%', cl = v => { const m = Math.round((v % 1) * 60); return `${Math.floor(v)}:${String(m).padStart(2, '0')}`; };
      P.replaceChildren(h('h4', {}, 'Weather'), h('.g', {}, Object.entries(s.base.urban ? STREET_SKIES : SKIES).map(([n, e]) => h('button', { onclick: () => { const q = snap(s); Object.assign(E, e); this.g.light(); this.commit(q); this.side(); } }, n))), D('Time of day', 'hour', 6, s.base.urban ? 22 : 20, .1, cl), D('Clouds', 'cloud', 0, 1, .02, pc), D('Haze', 'haze', .2, 10, .1, v => v.toFixed(1)), D('Snowfall', 'snow', 0, 1, .02, pc), D('Wind', 'wind', 0, 12, .1, v => Math.round(v * 3.6) + ' km/h'), D('Valley fog', 'valley', 0, 1, .02, pc), D('Cloud pattern', 'seed', 0, 1, .01, pc)); hint = pad ? [['menu', 'Panels'], ['ls', 'Fly'], ['rs', 'Look']] : [['Right drag', 'Look'], ['W A S D', 'Fly']];
    }
    this.hints = () => H(pad, hint); this.sayHint();
  }
}
