// Height files of the places: a PNG taken apart, and the heights in it. No page and no three.js in here, so that a worker and the tests can use it too.
// PNG decoding without canvas, so privacy settings that add noise to canvas reads cannot disturb the terrain
export async function unpng(b) {
  const dv = new DataView(b.buffer, b.byteOffset), parts = []; let o = 8, w = 0, h = 0, ch = 3;
  while (o < b.length) { const n = dv.getUint32(o), t = String.fromCharCode(...b.subarray(o + 4, o + 8)); if (t === 'IHDR') { w = dv.getUint32(o + 8); h = dv.getUint32(o + 12); ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[b[o + 17]]; } else if (t === 'IDAT') parts.push(b.subarray(o + 8, o + 8 + n)); o += 12 + n; }
  const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), st = w * ch, a = new Uint8Array(st * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (st + 1)], s = y * (st + 1) + 1, d = y * st; if (!f) { a.set(raw.subarray(s, s + st), d); continue; } for (let x = 0; x < st; x++) { const l = x >= ch ? a[d + x - ch] : 0, u = y ? a[d + x - st] : 0, c = x >= ch && y ? a[d + x - st - ch] : 0; let p = 0; if (f === 1) p = l; else if (f === 2) p = u; else if (f === 3) p = (l + u) >> 1; else if (f === 4) { const q = l + u - c, pa = Math.abs(q - l), pb = Math.abs(q - u), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? l : pb <= pc ? u : c; } a[d + x] = raw[s + x] + p; } }
  return { w, h, ch, a };
}
// p: an unpacked picture, m: its entry in the place's json. Gives h, metres above the sea, and snow, its depth in steps of 2 cm (0 is bare rock, 255 is 5.1 m and more), which only the one metre field has.
// code 2, as tools/dem/bake.py writes it: every value as its difference to the plane through three neighbours, sign in the lowest bit; the low bytes of all heights first, then the high bytes, then the snow. Older files: height in red and green, snow in blue.
export function heights(p, m) {
  const n = p.w * p.h, W = p.w, h = new Float32Array(n), snow = new Uint8Array(n); let a = p.a;
  if (m.code !== 2) { for (let i = 0, k = 0; i < n; i++, k += p.ch) { h[i] = m.min + (a[k] * 256 + a[k + 1]) * m.scale; if (p.ch > 2) snow[i] = a[k + 2]; } return { h, snow }; }
  if (p.ch === 4) { a = new Uint8Array(n * 3); for (let i = 0, k = 0; i < p.a.length; i += 4) { a[k++] = p.a[i]; a[k++] = p.a[i + 1]; a[k++] = p.a[i + 2]; } }
  const v = new Int32Array(n), cm = new Uint8Array(256); for (let i = 0; i < 256; i++) cm[i] = Math.min(255, Math.round(.15 * Math.expm1(i / 16) / .02));
  for (let j = 0, k = 0; j < p.h; j++) { let c = 0, d = 0; for (let i = 0; i < W; i++, k++) { const r = a[k] | a[k + n] << 8, q = a[k + 2 * n]; c += r >> 1 ^ -(r & 1); d += q >> 1 ^ -(q & 1); v[k] = j ? v[k - W] + c : c; snow[k] = j ? snow[k - W] + d : d; h[k] = m.at + v[k] * m.scale; } }
  for (let k = 0; k < n; k++) snow[k] = cm[snow[k]]; return { h, snow };
}
