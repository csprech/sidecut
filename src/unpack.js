// Height files are fetched and taken apart by helpers beside the page: four big pictures at the same time, while the page itself builds shaders and shapes. Without helpers (an old browser, a page opened in a strict frame) the page does it itself.
import { unpng, heights } from './dem.js';
let team = null, no = 0, rest = 0; const wait = new Map();
const here = async (url, m) => { const p = unpng(new Uint8Array(await (await fetch(url)).arrayBuffer())); return m ? heights(await p, m) : p; };
function gone(e) { if (e) console.warn('unpacking on the page: ' + (e.message || e)); for (const w of team || []) w.w.terminate(); team = []; for (const q of wait.values()) here(q.url, q.m).then(q.ok, q.no); wait.clear(); }
function call() {
  if (team) return; team = []; try { for (let i = 0; i < Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) - 2)); i++) { const w = new Worker(new URL('./unpackWork.js', import.meta.url), { type: 'module' }), t = { w, n: 0 }; w.onerror = gone; w.onmessage = ({ data: d }) => { const q = wait.get(d.id); if (!q) return; wait.delete(d.id); t.n--; if (d.bad) here(q.url, q.m).then(q.ok, q.no); else q.ok(d.r); if (!wait.size) { clearTimeout(rest); rest = setTimeout(() => { if (wait.size || !team?.length) return; for (const w of team) w.w.terminate(); team = null; }, 15000); /* helpers with nothing to do only hold memory */ } }; team.push(t); } } catch (e) { gone(e); }
}
// url: a packed picture, m: its entry in the place's json when it holds heights. Gives what dem.js gives: { w, h, ch, a } or { h, snow }
export async function unpack(url, m = null) {
  if (typeof Worker === 'undefined' || !globalThis.document) return here(url, m); url = new URL(url, document.baseURI).href; call(); if (!team.length) return here(url, m);
  return new Promise((ok, bad) => { const id = ++no, t = team.reduce((a, b) => b.n < a.n ? b : a); wait.set(id, { url, m, ok, no: bad }); t.n++; t.w.postMessage({ id, url, m }); });
}
