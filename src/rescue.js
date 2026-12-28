import { parkKeys } from './parks.js';
// The graphics card can drop out: a driver update, a laptop waking up, too little memory. Everything drawn into textures at the start is gone then,
// so the page starts again by itself and puts you back where you were, paused. Nothing you built is lost: the mountain travels along as its own code.
import { encode, decode } from './store.js'; import { LOCATIONS, locSpec } from './world.js';
const KEY = 'sidecut.rescue', read = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } }, write = v => { try { sessionStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } };

export function guard(app, canvas) {
  let kept = null; const again = () => { const k = kept; kept = false; k?.finally(() => location.reload()); };
  canvas.addEventListener('webglcontextrestored', () => { if (kept) again(); });
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault(); if (kept !== null) return; const t = Date.now(), times = [...(read().times || []).filter(q => t - q < 180000), t]; kept = keep(app, times).catch(console.error); app.input.capture = false; app.audio.c?.suspend?.();
    if (times.length > 3) { kept = false; app.loader('Cannot go on', 'Close other programs that use the graphics card, or choose a lower quality in the settings. Then reload this page.'); app.step('The graphics card dropped out several times'); return; }
    app.loader('One moment', 'This happens after a driver update, or when a computer wakes up. You go on where you were.'); app.step('The graphics card dropped out, starting again'); setTimeout(() => { if (kept) again(); }, 3500); // some browsers never give the old picture back, a new page gets a new one
  });
}
async function keep(app, times) {
  const g = app.game, s = g.spec, o = { t: Date.now(), times }; if (!s || !g.rider) { write(o); return; } const ed = app.editor.on || app.testing, H = g.here; Object.assign(o, { mode: ed ? 'edit' : g.mode === 'menu' ? 'menu' : 'ride', at: { x: H.x, z: H.z, h: H.h }, run: g.runI, les: app.les?.i ?? -1, dirty: app.editor.dirty });
  if (s.custom) { if (app.editor.on) app.editor.bake(); else if (g.dug) { s.sculpt = g.T.encodeDelta(); s.paint = g.T.encodePaint(); } o.id = s.id; o.code = await encode(s); } else { o.loc = s.base.loc; if (app.svT) app.saveWork(); }
  if (!write(o)) write({ t: o.t, times, mode: 'menu' });
}
// asked once at the start: the place to load instead of the last one, and what to do when it is there
export async function recall() {
  const s = read(); if (!s.mode) return null; write({ times: s.times }); if (Date.now() - s.t > 180000) return null; let spec = null; try { spec = s.code ? Object.assign(await decode(s.code), { id: s.id }) : parkKeys.has(s.loc) || LOCATIONS[s.loc] ? locSpec(s.loc) : null; } catch (e) { console.error(e); } if (!spec) return null;
  return { spec, run: s.run, async back(app) { if (s.mode === 'menu') return; app.ui.clear(); if (s.mode === 'edit') { app.hud.show(false); app.editor.open(true); app.editor.dirty = !!s.dirty || !s.id; app.editor.bar(); return; } if (s.les >= 0) await app.lesson(s.les); else app.ride(s.at); app.pause(); } };
}
