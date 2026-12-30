// What a rider looks like, as told to others and as heard from them: only what is needed to draw him, and only values this game knows.
import { DYE, OUTFITS, BODIES, HAIRS, TOPS, HEADS, STRAPS, HANDS, PATS, PACKS, MASKS, HELMS, HATS, GOGS, LENSES, AUDIOS, CAMS, CLIPS, HIPS, CARRIES, KIT } from './render/clothes.js'; import { BOARDS } from './render/boardMesh.js'; import { clamp } from './util.js';
const N = { top: TOPS.length, head: HEADS.length, strap: STRAPS.length, hands: HANDS.length, pat: PATS.length, pack: PACKS.length, mask: MASKS.length, hair: HAIRS.length, helm: HELMS.length, hat: HATS.length, gog: GOGS.length, lens: LENSES.length, audio: AUDIOS.length, cam: CAMS.length, clip: CLIPS.length, hip: HIPS.length, carry: CARRIES.length, num: 100 }, num = (v, a, b) => typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : undefined, pick = (v, n) => Number.isInteger(v) && v >= 0 && v < n ? v : undefined;
export function cleanLook(s) {
  s = s && typeof s === 'object' ? s : {}; const o = { body: pick(s.body, BODIES.length) ?? 0, outfit: pick(s.outfit, OUTFITS.length) ?? 0, boardGfx: pick(s.boardGfx, BOARDS.length) ?? 0, goofy: s.goofy === true, contest: s.contest === true, style: pick(s.style, 3) ?? 0, angF: Math.round(num(s.angF, -45, 45) ?? 15), angB: Math.round(num(s.angB, -45, 45) ?? -12), size: null, wear: null, kit: null, colors: null };
  if (s.size && typeof s.size === 'object') { o.size = {}; for (const k of ['jw', 'jl', 'pw', 'pl']) { const v = num(s.size[k], 0, 1); if (v !== undefined) o.size[k] = Math.round(v * 100) / 100; } } if (s.wear && typeof s.wear === 'object') { o.wear = {}; for (const k in N) { const v = pick(s.wear[k], N[k]); if (v !== undefined) o.wear[k] = v; } }
  if (s.kit && typeof s.kit === 'object') { o.kit = {}; for (const k in KIT) { const v = pick(s.kit[k], KIT[k].length); if (v !== undefined) o.kit[k] = v; } }
  if (Array.isArray(s.colors)) {
    const own = OUTFITS[o.outfit].c;
    o.colors = Array.from({ length: Object.keys(DYE).length }, (_, i) => {
      const color = s.colors[i];
      return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color : own[i] ?? null;
    });
  }
  return o;
}
