// Fetches and unpacks the height files of the places away from the page, so the picture never waits for them. Asked by world.js: { n, url, m, k }, k: 'h' heights with the entry m of the place's json, 'png' the picture as it is.
import { unpng, heights } from './dem.js';
onmessage = async ({ data: { n, url, m, k } }) => {
  try { const p = await unpng(new Uint8Array(await (await fetch(url)).arrayBuffer())), r = k === 'h' ? heights(p, m) : p; postMessage({ n, r }, k === 'h' ? [r.h.buffer, r.snow.buffer] : [r.a.buffer]); } catch (e) { postMessage({ n, e: String(e) }); }
};
