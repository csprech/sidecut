// Settings, progress and saved mountains. Everything stays in this browser; sharing is by copy-and-paste code.
import { AVENUE, COMBED, DISTRICTS } from './urban.js';
import { clamp, b64enc, b64dec } from './util.js';
import { defaultSetup, ASSIST } from './physics.js'; import { CATALOG } from './features.js'; import { LOCATIONS } from './world.js'; import { CAMERA } from './camera.js'; import { turnDpad } from './input.js'; import { LAND } from './wire.js';
const get = k => { try { return localStorage.getItem(k); } catch { return null; } }, set = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del = k => { try { localStorage.removeItem(k); } catch { } };
const DEF = () => ({
  look: 1, setup: { ...defaultSetup, outfit: 9, boardGfx: 4, size: null, wear: null }, assist: 'standard', help: { spin: 'same', rail: 'same' }, slides: 'auto',
  gfx: { preset: 'high', tuned: false, auto: false, custom: {}, dynamic: true, target: 60, cap: false, blur: true, grain: true, exposure: 0, fov: 1, dpr: 1.5 },
  input: { deadzone: .12, swap: false, invert: false, rumble: 1, trig: true, hold: 'hold', feet: { curve: .2, gain: 1 }, arms: { curve: 0, gain: 1 }, map: {}, keys: {}, pads: {}, dpad: 1 }, audio: { volume: .8, ears: 'phones' }, hud: { review: 'always', speed: true, trick: 'full', sticks: true, map: true }, view: 0, cam: { ...CAMERA }, weather: 'live', last: 'mammoth', run: 0, runs: {}, lessons: {}, book: {}, style: { spin: 0, flip: 0, grab: 0, butter: 0, rail: 0, switch: 0 },
});
export function loadOpt() {
  const d = DEF(); let s = {}; try { s = JSON.parse(get('sidecut.opt')) || {}; } catch { }
  if (!s.look && s.setup && !s.setup.outfit && !s.setup.colors && !s.setup.wear) delete s.setup.outfit; s.look = 1; // anyone who never picked an outfit gets the new default one
  for (const k in d) if (s[k] !== undefined && s[k] !== null && typeof s[k] === typeof d[k]) d[k] = typeof d[k] === 'object' ? { ...d[k], ...s[k] } : s[k];
  if (s.input && !s.input.dpad) turnDpad(d.input);
  if (!Object.hasOwn(LOCATIONS, d.last)) d.last = 'mammoth'; if (!Object.hasOwn(ASSIST, d.assist)) d.assist = 'standard'; for (const k of ['spin', 'rail']) if (!Object.hasOwn(ASSIST, d.help[k])) d.help[k] = 'same'; if (!/^(auto|off|loose|real)$/.test(d.slides)) d.slides = 'auto'; if (!/^(low|medium|high|ultra)$/.test(d.gfx.preset)) d.gfx.preset = 'high'; { const s = d.setup; if (s.fit !== undefined) { s.size = s.fit < .5 ? { jw: .22, jl: .15, pw: .25, pl: .2 } : s.fit > 1 ? { jw: 1, jl: .8, pw: 1, pl: .95 } : null; delete s.fit; } } /* clothes used to come in three fits */ return d;
}
let timer, pending; export function flushOpt() { if (!pending) return; clearTimeout(timer); timer = 0; const s = pending; pending = null; set('sidecut.opt', s); }
export function saveOpt(o) { pending = JSON.stringify(o); clearTimeout(timer); timer = setTimeout(flushOpt, 250); }
if (typeof addEventListener === 'function') { addEventListener('pagehide', flushOpt); addEventListener('visibilitychange', () => { if (typeof document !== 'undefined' && document.visibilityState === 'hidden') flushOpt(); }); }

// ---- mountains: stored in the same compressed form that is shared
const pump = async (u8, s) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(s)).arrayBuffer());
// a code from somebody else may be a few letters that become a gigabyte: more than any mountain needs is not unpacked
async function unpump(u8, most = 24e6) { const r = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), L = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; if ((n += value.length) > most) { r.cancel().catch(() => {}); throw Error('too large'); } L.push(value); } return new Uint8Array(await new Blob(L).arrayBuffer()); }
export async function encode(spec) { return 'SIDECUT1.' + b64enc(await pump(new TextEncoder().encode(JSON.stringify({ ...spec, layout: undefined, id: undefined })), new CompressionStream('deflate-raw'))); }
export async function decode(code, whole) {
  const m = /^SIDECUT1\.([A-Za-z0-9+/=]+)$/.exec(String(code).replace(/\s+/g, '')); if (!m) throw new Error('That is not a Sidecut mountain code.'); let s;
  try { s = JSON.parse(new TextDecoder().decode(await unpump(b64dec(m[1])))); } catch { throw new Error('This code is incomplete or damaged. Copy the whole code and try again.'); } return clean(s, whole);
}
const num = (v, a, b, d) => typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d;
const feats = (L, X = 505, Z = 1018) => (Array.isArray(L) ? L : []).slice(0, 600).filter(f => f && Object.hasOwn(CATALOG, f.t)).map(f => ({ t: f.t, x: num(f.x, -X, X, 0), z: num(f.z, -Z, Z, 0), r: num(f.r, -100, 100, 0), p: Object.fromEntries(CATALOG[f.t].params.map(p => [p.k, num(f.p?.[p.k], p.min, p.max, p.def)])), ...(f.dug ? { dug: 1 } : {}) }));
const spots = (L, X = 500, Z0 = -1000, Z1 = 1010) => (Array.isArray(L) ? L : []).slice(0, 12).filter(s => s && Number.isFinite(s.x) && Number.isFinite(s.z)).map((s, i) => ({ x: clamp(s.x, -X, X), z: clamp(s.z, Z0, Z1), h: Number.isFinite(s.h) ? s.h : undefined, n: num(s.n, 1, 999, i + 1), on: !!s.on }));
const paints = p => p && typeof p === 'object' ? { a: typeof p.a === 'string' ? p.a : null, t: typeof p.t === 'string' ? p.t : null } : undefined;
export function clean(s, whole) { // never trust a pasted mountain. whole: what somebody shovelled on a built-in one, and that may be kilometres from its first field
  if (!s || typeof s !== 'object' || !s.base) throw new Error('This code does not contain a mountain.'); const B = s.base, E = s.env || {}, Gm = s.groom || {}, Tr = s.trees || {};
  const o = { v: 2, custom: true, name: String(s.name || 'Untitled mountain').slice(0, 48), base: B.type === 'real' && Object.hasOwn(LOCATIONS, B.loc) ? { type: 'real', loc: B.loc } : { type: 'gen', seed: num(B.seed, 1, 9999, 1), steep: num(B.steep, 6, 38, 16), ridges: num(B.ridges, 0, 1.5, .5), bumps: num(B.bumps, 0, 1.5, .3), bowl: num(B.bowl, 0, 1.5, .5) } };
  if (o.base.type === 'gen' && DISTRICTS.some(([id]) => id === B.urban)) {
    o.base.urban = B.urban;
    o.street = AVENUE;
    o.base.steep = Math.min(o.base.steep, 16);
  }
  o.groom = { width: num(Gm.width, 0, 200, 50), smooth: num(Gm.smooth, 10, 120, 40), x0: num(Gm.x0, -200, 200, 0) }; if (o.base.urban && !(s.v >= 2) && !o.groom.width) o.groom.width = COMBED; /* streets from before 2 had no groomer, and looked like a slope the wind had been at */ o.rough = num(s.rough, 0, 4, 1); o.powder = num(s.powder, 0, 1, .5); o.ice = num(s.ice, 0, 1, .06); o.trees = { density: num(Tr.density, 0, 1, .3), line: num(Tr.line, -500, 9000, 2300), size: num(Tr.size, .4, 2, 1) };
  o.env = { hour: num(E.hour, 5, 22, 11), cloud: num(E.cloud, 0, 1, .2), haze: num(E.haze, .2, 12, .9), wind: num(E.wind, 0, 12, 1.5), snow: num(E.snow, 0, 1, 0), valley: num(E.valley, 0, 1, 0), seed: num(E.seed, 0, 1, .4) };
  if (s.spawn) { o.spawn = { z: num(s.spawn.z, -900, 1010, 992) }; if (Number.isFinite(s.spawn.x)) o.spawn.x = num(s.spawn.x, -500, 500, 0); if (Number.isFinite(s.spawn.h)) o.spawn.h = s.spawn.h; } if (s.lift) o.lift = { x: num(s.lift.x, -400, 400, 76) }; if (s.markers) o.markers = true;
  o.features = whole ? feats(s.features, LAND, LAND) : feats(s.features); if (s.spawns?.length) o.spawns = spots(s.spawns);
  if (typeof s.sculpt === 'string') o.sculpt = s.sculpt; if (paints(s.paint)) o.paint = paints(s.paint); return o;
}
// what someone shovelled, and the spawn points they saved, on a built-in mountain
export const work = {
  load(id) { try { const w = JSON.parse(get('sidecut.work.' + id)); return w && { added: feats(w.added, LAND, LAND), spawns: spots(w.spawns, LAND, -LAND, LAND) /* anywhere on the mountain, not only on its first field */, sculpt: typeof w.sculpt === 'string' ? w.sculpt : undefined, paint: paints(w.paint) }; } catch { return null; } },
  save: (id, w) => set('sidecut.work.' + id, JSON.stringify(w)), remove: id => del('sidecut.work.' + id),
};
export const mountains = { // newest first
  list() { try { return (JSON.parse(get('sidecut.mtns')) || []).filter(m => m && m.id); } catch { return []; } },
  async load(id) { const c = get('sidecut.mtn.' + id); if (!c) throw new Error('This mountain is no longer stored in this browser.'); const s = await decode(c); s.id = id; return s; },
  code: id => get('sidecut.mtn.' + id) || '',
  async save(spec) {
    const c = await encode(spec); spec.id ||= 'm' + Date.now().toString(36); if (!set('sidecut.mtn.' + spec.id, c)) return false; const L = this.list().filter(m => m.id !== spec.id);
    L.unshift({ id: spec.id, name: spec.name, base: spec.base.type === 'real' ? LOCATIONS[spec.base.loc].name : spec.base.urban ? 'Urban sandbox' : 'Generated', n: spec.features?.length || 0, t: Date.now() }); return set('sidecut.mtns', JSON.stringify(L));
  },
  remove(id) { del('sidecut.mtn.' + id); set('sidecut.mtns', JSON.stringify(this.list().filter(m => m.id !== id))); },
};
export async function copy(text) { try { await navigator.clipboard.writeText(text); return true; } catch { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { } t.remove(); return ok; } }
