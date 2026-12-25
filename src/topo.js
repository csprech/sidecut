// Drawing on a picture of a mountain, as in a guide book: black ink with a white edge. A line is solid on the snow, thin through the air, dashed where the hill hides it; small words stand on hairlines.
// Works on any 2D canvas: the scouting view, the judges' sheet and the photo on the phone all use it.
import { clamp, lerp } from './util.js';
export const INK = '#0a0a0a', PAPER = '#f4f4f4', YOU = '#ff5b1f';
const FONT = 'Heros, "Helvetica Neue", Helvetica, Arial, sans-serif';

export class Topo {
  constructor(c = document.createElement('canvas')) { this.c = c; this.x = c.getContext('2d'); this.m = new Float64Array(16); this.used = []; this.u = 1; }
  // w, h in CSS pixels, k device pixels for each of them, u how big ink and type are
  size(w, h, k = 1, u = 1) { this.u = u; if (this.w === w && this.h === h && this.k === k) return; this.w = w; this.h = h; this.k = k; this.c.width = Math.round(w * k); this.c.height = Math.round(h * k); }
  begin(cam, box) { // a new drawing. box: the part of the picture that is shown, in 0..1 of the whole one
    const x = this.x, a = cam.projectionMatrix.elements, b = cam.matrixWorldInverse.elements, m = this.m; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) m[j * 4 + i] = a[i] * b[j * 4] + a[4 + i] * b[j * 4 + 1] + a[8 + i] * b[j * 4 + 2] + a[12 + i] * b[j * 4 + 3];
    this.box = box || [0, 0, 1, 1]; x.setTransform(this.k, 0, 0, this.k, 0, 0); x.clearRect(0, 0, this.w, this.h); x.lineJoin = x.lineCap = 'round'; this.used.length = 0;
  }
  at(X, Y, Z) { const m = this.m, w = m[3] * X + m[7] * Y + m[11] * Z + m[15]; if (w < 1) return null; const [a, b, c, d] = this.box, u = ((m[0] * X + m[4] * Y + m[8] * Z + m[12]) / w + 1) / 2, v = (1 - (m[1] * X + m[5] * Y + m[9] * Z + m[13]) / w) / 2; return [(u - a) / (c - a) * this.w, (v - b) / (d - b) * this.h, w]; }
  inside(q, e = 0) { return q && q[0] > e && q[1] > e && q[0] < this.w - e && q[1] < this.h - e; }
  keep(x, y, w, h) { this.used.push([x, y, x + w, y + h]); } // nothing else is written here
  // P: [x, y, z, flags], flags & 1 in the air. vis[i]: seen from here? to: how much of it is drawn, 0 to 1
  line(P, vis, { w = 2.6, to = 1, dash = null, soft = 1 } = {}) {
    const S = [], n = (P.length - 1) * clamp(to), x = this.x, u = this.u; let run = null, end = null; for (let i = 0; i <= Math.ceil(n) && i < P.length; i++) {
      let p = P[i]; if (i > n) { const a = P[i - 1], k = n - i + 1; p = [lerp(a[0], p[0], k), lerp(a[1], p[1], k), lerp(a[2], p[2], k), p[3]]; } const q = this.at(p[0], p[1], p[2]); if (!q) { run = null; continue; } const k = p[3] & 1 ? 2 : vis && !vis[i] ? 1 : 0; if (!run || run.k !== k) { const l = run?.p.at(-1); S.push(run = { k, p: l ? [l] : [] }); } run.p.push(q); end = q;
    }
    const draw = r => { x.beginPath(); r.p.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.stroke(); }; for (const pass of [0, 1]) for (const r of S) { if (r.p.length < 2) continue; const lw = (r.k === 2 ? Math.max(1, w * .5) : r.k === 1 ? Math.max(1, w * .45) : w) * u; if (!pass) { if (r.k === 1) continue; x.setLineDash([]); x.strokeStyle = PAPER; x.globalAlpha = .85 * soft; x.lineWidth = lw + 2.2 * u; } else { x.setLineDash(r.k === 1 ? [2 * u, 4 * u] : dash ? dash.map(d => d * u) : []); x.strokeStyle = INK; x.globalAlpha = (r.k === 1 ? .55 : 1) * soft; x.lineWidth = lw; } draw(r); } x.setLineDash([]); x.globalAlpha = 1; return end;
  }
  hair(x0, y0, x1, y1, a = 1) { const x = this.x, u = this.u; for (const [c, w, k] of [[PAPER, 3 * u, .7], [INK, Math.max(1, u), 1]]) { x.strokeStyle = c; x.lineWidth = w; x.globalAlpha = k * a; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); } x.globalAlpha = 1; }
  // small capitals with a white edge, so they can be read on snow and on rock
  text(t, X, Y, { s = 12.5, bold = 1, align = 'left', a = 1 } = {}) { const x = this.x; t = t.toUpperCase(); x.font = `${bold ? 700 : 400} ${s * this.u}px ${FONT}`; x.textAlign = align; x.textBaseline = 'alphabetic'; x.lineWidth = 3.6 * this.u; x.strokeStyle = PAPER; x.globalAlpha = .9 * a; x.strokeText(t, X, Y); x.globalAlpha = a; x.fillStyle = INK; x.fillText(t, X, Y); x.globalAlpha = 1; }
  wide(t, s = 12.5, bold = 1) { this.x.font = `${bold ? 700 : 400} ${s * this.u}px ${FONT}`; return this.x.measureText(t.toUpperCase()).width; }
  // a name on a hairline that starts at the point q = [x, y] of the picture. Rows: strings, the first one bold. Looks for a free place, first where it was before (mem); returns false if there is none
  tag(q, rows, { a = 1, s = 12.5, must = false, reach = [24, 40, 60, 84], sides = [[.5, -1], [1, -.8], [-1, -.8], [1, .8], [-1, .8]], mem = null } = {}) {
    const u = this.u, lh = s * 1.16 * u, W = Math.max(...rows.map((t, i) => this.wide(t, s, !i))), H = lh * rows.length, m = 5 * u, all = reach.length * sides.length; let hit = null; for (let n = -1; n < all && !hit; n++) {
      const i = n < 0 ? mem?.tag ?? -1 : n; if (i < 0 || i >= all) continue; const r = reach[i / sides.length | 0], [dx, dy] = sides[i % sides.length], mid = Math.abs(dx) < .6, ex = q[0] + (mid ? 0 : dx * r * .8 * u), ey = q[1] + dy * r * u, x0 = mid ? ex - 2 * u : dx > 0 ? ex + 4 * u : ex - W - 4 * u, y0 = mid ? ey - H - 3 * u : ey - H * .5; if (x0 < m || y0 < m || x0 + W > this.w - m || y0 + H > this.h - m) continue; const b = [x0 - m, y0 - m * .6, x0 + W + m, y0 + H + m * .6]; if (this.used.some(o => o[0] < b[2] && o[2] > b[0] && o[1] < b[3] && o[3] > b[1])) continue; hit = { ex, ey, x0, y0, b, i }; }
    if (mem) mem.tag = hit ? hit.i : -1; if (!hit) { if (!must) return false; const x0 = clamp(q[0], m, this.w - W - m), y0 = clamp(q[1] - reach[0] * u - H, m, this.h - H - m); hit = { ex: q[0], ey: y0 + H, x0, y0, b: [x0, y0, x0 + W, y0 + H] }; }
    this.used.push(hit.b); this.hair(q[0], q[1], hit.ex, hit.ey, a); rows.forEach((t, i) => this.text(t, hit.x0, hit.y0 + lh * (i + .82), { s, bold: !i, a })); return true;
  }
  // round mark with a number in it, filled or open
  dot(q, t = '', { r = 8.5, on = true, fill = INK, a = 1 } = {}) { const x = this.x, u = this.u; x.globalAlpha = a; x.beginPath(); x.arc(q[0], q[1], (r + 1.6) * u, 0, 7); x.fillStyle = PAPER; x.fill(); x.beginPath(); x.arc(q[0], q[1], r * u, 0, 7); if (on) { x.fillStyle = fill; x.fill(); } else { x.lineWidth = 1.6 * u; x.strokeStyle = fill; x.stroke(); } if (t) { x.font = `700 ${r * 1.28 * u}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = on ? PAPER : INK; x.fillText(t, q[0], q[1] + r * .46 * u); } x.globalAlpha = 1; }
  cross(q, r = 6) { const x = this.x, u = this.u; for (const [c, w] of [[PAPER, 5.5 * u], [INK, 2.6 * u]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); for (const s of [-1, 1]) { x.moveTo(q[0] - r * u, q[1] - r * u * s); x.lineTo(q[0] + r * u, q[1] + r * u * s); } x.stroke(); } }
}
