// The helper of unpack.js
import { unpng, heights } from './dem.js';
onmessage = async ({ data: { id, url, m } }) => {
  try { const f = await fetch(url); if (!f.ok) throw Error(url + ' ' + f.status); const p = await unpng(new Uint8Array(await f.arrayBuffer())), r = m ? heights(p, m) : p; postMessage({ id, r }, m ? [r.h.buffer, r.snow.buffer] : [r.a.buffer]); } catch (e) { postMessage({ id, bad: String(e) }); }
};
