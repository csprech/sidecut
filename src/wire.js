// How riders travel over a wire: one picture of a rider (pose, board, snow, snowmobile) in about 150 bytes, and which words may be said in a room.
// Used by the game and by the server alike, so it knows nothing about either: no three.js, no DOM, no Node.
export const VERSION = 1, HZ = 25, REST_HZ = 5, PN = 101, RS = 50, LOOK = 12, ROW = PN + RS + LOOK, TICK = 10; // TICK: time travels in tenths of a millisecond since the room was opened
export const MOVE = 1, BATCH = 2, HEAD = 6; // first byte of a message. A move is: kind, rider's number (the server writes it), time in 4 bytes, and the bits
export const LAND = 12288; // so many metres from the middle of its first field no mountain reaches (assets/land): what somebody built cannot stand further out
export const KIND = ['ground', 'air', 'rail', 'bail', 'foot', 'sled'], SIGNS = ['NICE', 'WAIT', 'FOLLOW ME', 'DROPPING'];
export const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', CODE = 8; // no I, O, 0 or 1: they are read wrong
export const tidyCode = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE), isCode = s => typeof s === 'string' && s.length === CODE && [...s].every(c => LETTERS.includes(c)), showCode = s => s.slice(0, 4) + ' ' + s.slice(4);
// a name is shown to others, so only letters, digits and a few signs get through, whatever the alphabet; no invisible or turning characters (some of those count as letters), and never half a character at the end
export const tidyName = s => { s = [...String(s ?? '').slice(0, 200).normalize('NFC').replace(/[^\p{L}\p{N}\p{M} ._'-]|\p{Default_Ignorable_Code_Point}/gu, '').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim(); return /[\p{L}\p{N}]/u.test(s) ? s : ''; };

// ---- bits
class Out { constructor(b) { this.b = b; this.i = 0; } put(v, n) { const b = this.b; let i = this.i; this.i += n; while (n > 0) { const o = i >> 3, room = 8 - (i & 7), k = Math.min(room, n); b[o] |= (Math.floor(v / 2 ** (n - k)) & ((1 << k) - 1)) << (room - k); i += k; n -= k; } } }
class In { constructor(b) { this.b = b; this.i = 0; } get(n) { const b = this.b; let i = this.i, v = 0; this.i += n; while (n > 0) { const room = 8 - (i & 7), k = Math.min(room, n); v = v * (1 << k) + ((b[i >> 3] >> (room - k)) & ((1 << k) - 1)); i += k; n -= k; } return v; } }
const q = (v, a, b, n) => { const m = 2 ** n - 1; return v > a ? v < b ? Math.round((v - a) / (b - a) * m) : m : 0; }, uq = (u, a, b, n) => a + u / (2 ** n - 1) * (b - a); // not a number becomes the lowest value
const sg = (v, R, n) => { const m = 2 ** (n - 1) - 1, x = v * m / R; return (x > -m ? x < m ? Math.round(x) : m : x <= -m ? -m : 0) + m; }, us = (u, R, n) => { const m = 2 ** (n - 1) - 1; return Math.min(1, (u - m) / m) * R; }; // about zero, and zero stays zero
const oct = (o, x, y, z, n) => { const l = Math.abs(x) + Math.abs(y) + Math.abs(z); if (!(l > 1e-6)) { x = 0; y = 1; z = 0; } else { x /= l; y /= l; z /= l; } if (y < 0) { const a = x; x = (1 - Math.abs(z)) * (a < 0 ? -1 : 1); z = (1 - Math.abs(a)) * (z < 0 ? -1 : 1); } o.put(sg(x, 1, n), n); o.put(sg(z, 1, n), n); }; // a direction folded onto a square
const uoct = (i, d, o, n) => { let x = us(i.get(n), 1, n), z = us(i.get(n), 1, n); const y = 1 - Math.abs(x) - Math.abs(z); if (y < 0) { const a = x; x = (1 - Math.abs(z)) * (a < 0 ? -1 : 1); z = (1 - Math.abs(a)) * (z < 0 ? -1 : 1); } const l = Math.sqrt(x * x + y * y + z * z) || 1; d[o] = x / l; d[o + 1] = y / l; d[o + 2] = z / l; };

// ---- the row of numbers a replay keeps (see record() in game.js), then the twelve that belong to the snowmobile (keep() in sled.js)
// joints hang on one another like bones: the number is the joint each is measured from. Measured from where the other side will see that joint, so errors do not add up
const FROM = [-1, 0, 1, 2, 2, 4, 5, 6, 2, 8, 9, 10, 0, 12, 13, 14, 0, 16, 17, 18], REACH = .55, JB = 10, FAR = 8, FB = 14, NJ = 20, BOARD = 20, DIRS = 11, SCALE = 500, W0 = 2 ** 23; // position in the world: 2 mm steps, 16 km to each side
const S = [[19, 1.45, 8], [20, 24, 9], [21, 6, 7], [47, 2, 8], [46, 1, 8], [48, 16, 9], [49, 1, 7], [31, 1, 2]], U = [[22, 0, 2.54, 7], [23, 0, 1.6, 6], [24, 0, 1, 6], [25, 0, 1, 5], [26, 0, 100, 11], [30, 0, 64, 10], [32, 0, 3, 6]]; // [place in the row, range, bits]: with a sign, and without
const LK = [[-.1, .2], [-.1, .2], [-.1, .2], [-.12, .2], [-.36, .36], [-.36, .36], [0, 1], [-40, 40], [-.26, .81], [0, 1], [0, 1], [0, .5]];
const zig = new Uint8Array(300);
export const SIZE = [0, 0, 0].map((_, s) => HEAD + Math.ceil((14 + 72 + 19 * 3 * JB + 3 * FB + DIRS * 2 * 9 + 24 + 8 + 42 + 27 + 20 + 18 + 14 + 36 + S.reduce((a, x) => a + x[2], 0) + U.reduce((a, x) => a + x[3], 0) + (s === 2 ? 72 + 35 + 7 + 6 + 1 + 8 + 12 * 8 : 0)) / 8));
// row: PN + RS + LOOK numbers. o: t (in ticks), cut (counts up when the rider is put somewhere else), world (which mountain), wall, sled 0 none, 1 stands where it stood, 2 sent along
export function pack(row, o, id = 0) {
  zig.fill(0); const b = new Out(zig), s = PN, sl = o.sled || 0, mode = Math.min(5, Math.max(0, row[s] | 0)), B = b.b; B[0] = MOVE; B[1] = id; const t = Math.max(0, Math.round(o.t)) >>> 0; B[2] = t >>> 24; B[3] = t >>> 16; B[4] = t >>> 8; B[5] = t; b.i = HEAD * 8;
  b.put(sl, 2); b.put(mode, 3); b.put((o.cut || 0) & 7, 3); b.put((o.world || 0) & 7, 3); b.put(o.wall ? 1 : 0, 1); b.put(row[s + 33] > .5 ? 1 : 0, 1); b.put(o.still ? 1 : 0, 1);
  const P = pack.seen ||= new Float64Array(63), root = c => { const u = Math.min(2 ** 24 - 1, Math.max(0, Math.round((row[c] || 0) * SCALE) + W0)); b.put(u, 24); P[c] = (u - W0) / SCALE; }; for (let c = 0; c < 3; c++) root(c);
  for (let j = 1; j < NJ; j++) for (let c = 0; c < 3; c++) { const a = P[FROM[j] * 3 + c], u = sg(row[j * 3 + c] - a, REACH, JB); b.put(u, JB); P[j * 3 + c] = a + us(u, REACH, JB); } for (let c = 0; c < 3; c++) b.put(sg(row[BOARD * 3 + c] - P[c], FAR, FB), FB);
  for (let j = 0; j < DIRS; j++) { const i = (21 + j) * 3; oct(b, row[i], row[i + 1], row[i + 2], 9); } for (let i = 0; i < 3; i++) b.put(sg(row[96 + i], 2, 8), 8); b.put(q(row[99], 0, 1, 4), 4); b.put(q(row[100], 0, 1, 4), 4);
  for (let c = 0; c < 3; c++) b.put(sg(row[s + 4 + c], 81.9, 14), 14); for (let c = 0; c < 3; c++) b.put(sg(row[s + 1 + c] - P[c], 1.2, 9), 9); oct(b, row[s + 7], row[s + 8], row[s + 9], 10); oct(b, row[s + 13], row[s + 14], row[s + 15], 9); oct(b, row[s + 27], row[s + 28], row[s + 29], 7); for (let c = 0; c < 3; c++) b.put(sg(row[s + 16 + c] - P[c], 2, 12), 12);
  for (const [i, R, n] of S) b.put(sg(row[s + i], R, n), n); for (const [i, a, z, n] of U) b.put(q(row[s + i], a, z, n), n);
  if (sl === 2) {
    for (let c = 0; c < 3; c++) b.put(Math.min(2 ** 24 - 1, Math.max(0, Math.round((row[s + 35 + c] || 0) * SCALE) + W0)), 24); let m = 0; const Q = [0, 1, 2, 3].map(i => row[s + 38 + i] || 0); for (let i = 1; i < 4; i++) if (Math.abs(Q[i]) > Math.abs(Q[m])) m = i; const k = Q[m] < 0 ? -1 : 1; b.put(m, 2); for (let i = 0; i < 4; i++) if (i !== m) b.put(sg(Q[i] * k, .7072, 11), 11);
    b.put(sg(row[s + 42], .8, 7), 7); b.put(q(row[s + 43], 0, 1, 6), 6); b.put(row[s + 44] > 0 ? 1 : 0, 1); b.put(q(row[s + 45], 0, 1.4, 8), 8); LK.forEach(([a, z], i) => b.put(q(row[PN + RS + i], a, z, 8), 8));
  }
  return zig.slice(0, SIZE[sl]);
}
// what can be told without unpacking it all, and whether it is a whole and sensible message. The server lets nothing else through. Every pattern of bits of the right length is a rider somewhere, never a crash
export function peek(b, at = 0, len = b.length - at) {
  if (len < SIZE[0] || b[at] !== MOVE) return null; const f = b[at + HEAD], sl = f >> 6, mode = (f >> 3) & 7; if (sl > 2 || mode > 5 || len !== SIZE[sl]) return null; const g = b[at + HEAD + 1], t = ((b[at + 2] << 24) | (b[at + 3] << 16) | (b[at + 4] << 8) | b[at + 5]) >>> 0;
  const c = k => { const i = (HEAD * 8 + 14 + k * 24), o = at + (i >> 3), r = i & 7, w = b[o] * 2 ** 24 + b[o + 1] * 2 ** 16 + b[o + 2] * 256 + b[o + 3]; return (Math.floor(w / 2 ** (8 - r)) % 2 ** 24 - W0) / SCALE; };
  return { id: b[at + 1], t, sled: sl, mode, cut: f & 7, world: g >> 5, still: (g >> 2) & 1, x: c(0), y: c(1), z: c(2) };
}
export function unpack(b, row, at = 0) {
  const o = peek(b, at, SIZE[b[at + HEAD] >> 6]); if (!o || b.length - at < SIZE[o.sled]) return null; const i = new In(b), s = PN; i.i = (at + HEAD) * 8 + 11; o.wall = i.get(1); o.shovel = i.get(1); i.get(1); row.fill(0); row[s] = o.mode; row[s + 33] = o.shovel;
  const root = () => (i.get(24) - W0) / SCALE; const P = unpack.seen ||= new Float64Array(63); for (let c = 0; c < 3; c++) row[c] = P[c] = root(); for (let j = 1; j < NJ; j++) for (let c = 0; c < 3; c++) row[j * 3 + c] = P[j * 3 + c] = P[FROM[j] * 3 + c] + us(i.get(JB), REACH, JB); for (let c = 0; c < 3; c++) row[BOARD * 3 + c] = P[c] + us(i.get(FB), FAR, FB);
  for (let j = 0; j < DIRS; j++) uoct(i, row, (21 + j) * 3, 9); for (let k = 0; k < 3; k++) row[96 + k] = us(i.get(8), 2, 8); row[99] = uq(i.get(4), 0, 1, 4); row[100] = uq(i.get(4), 0, 1, 4);
  for (let c = 0; c < 3; c++) row[s + 4 + c] = us(i.get(14), 81.9, 14); for (let c = 0; c < 3; c++) row[s + 1 + c] = P[c] + us(i.get(9), 1.2, 9); uoct(i, row, s + 7, 10); uoct(i, row, s + 13, 9); uoct(i, row, s + 27, 7); for (let c = 0; c < 3; c++) row[s + 16 + c] = P[c] + us(i.get(12), 2, 12);
  { const f = s + 7, n = s + 13; row[s + 10] = row[f + 1] * row[n + 2] - row[f + 2] * row[n + 1]; row[s + 11] = row[f + 2] * row[n] - row[f] * row[n + 2]; row[s + 12] = row[f] * row[n + 1] - row[f + 1] * row[n]; } // across the board is what is left over
  for (const [k, R, n] of S) row[s + k] = us(i.get(n), R, n); for (const [k, a, z, n] of U) row[s + k] = uq(i.get(n), a, z, n);
  if (o.sled === 2) {
    for (let c = 0; c < 3; c++) row[s + 35 + c] = root(); const m = i.get(2); let sum = 0; for (let k = 0; k < 4; k++) if (k !== m) { const v = us(i.get(11), .7072, 11); row[s + 38 + k] = v; sum += v * v; } row[s + 38 + m] = Math.sqrt(Math.max(0, 1 - sum)); if (sum > 1) { const l = Math.sqrt(sum); for (let k = 0; k < 4; k++) row[s + 38 + k] /= l; }
    row[s + 34] = 1; row[s + 42] = us(i.get(7), .8, 7); row[s + 43] = uq(i.get(6), 0, 1, 6); row[s + 44] = i.get(1); row[s + 45] = uq(i.get(8), 0, 1.4, 8); LK.forEach(([a, z], k) => { row[PN + RS + k] = uq(i.get(8), a, z, 8); });
  }
  return o;
}
// several riders in one message
export function batch(list) { let n = 1; for (const b of list) n += b.length; const o = new Uint8Array(n); o[0] = BATCH; n = 1; for (const b of list) { o.set(b, n); n += b.length; } return o; }
export function each(b, fn) { if (b[0] === MOVE) { if (peek(b)) fn(b, 0); return; } if (b[0] !== BATCH) return; for (let i = 1; i + HEAD < b.length;) { const n = SIZE[b[i + HEAD] >> 6]; if (!n || b[i] !== MOVE || i + n > b.length) return; fn(b, i); i += n; } }
