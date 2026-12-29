// The helper of roam.js: it keeps the squares of one mountain, puts fields together and shapes the snow on them, all beside the game
import { Land } from './land.js'; import { fieldOf } from './roamField.js';
let land = null, home = null;
onmessage = async ({ data: d }) => {
  try {
    if (d.open) { land = await new Land(...d.open).open(); home = d.home; const mid = land.mid.slice(), cov = land.cov.slice(); postMessage({ id: d.id, r: { mid, W: land.W, H: land.H, cov } }, [mid.buffer, cov.buffer]); return; }
    if (d.home) { home = d.home; postMessage({ id: d.id, r: true }); return; }
    const r = await fieldOf(land, d.spec, home), seen = new Set(), all = v => { if (!v || typeof v !== 'object') return; if (ArrayBuffer.isView(v)) { if (v.byteLength > 4096) seen.add(v.buffer); } else if (!Array.isArray(v)) for (const k in v) all(v[k]); }; all(r); postMessage({ id: d.id, r }, [...seen]);
  } catch (e) { postMessage({ id: d.id, bad: String(e?.stack || e) }); }
};
