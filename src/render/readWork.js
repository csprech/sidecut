// The helper of fetch.js: it waits for the card, so that the game does not have to. It may not wait in a way that holds up the card's own process either, as reading a canvas would: everything else the game draws goes through that.
// So the snapshot is copied into a buffer, and only when the card says that the copy is done are its bytes fetched. Of every two dots it then makes the four bytes of one again, and looks whether all of them have come through as they were sent
let gl = null; const kits = new Map();
function kit(w, h) { // a texture, a frame round it and a buffer, for pictures of one size
  const k = w + 'x' + h; let q = kits.get(k); if (q) return q; kits.set(k, q = { tex: gl.createTexture(), fb: gl.createFramebuffer(), buf: gl.createBuffer(), px: new Uint8Array(w * h * 4) });
  gl.bindTexture(gl.TEXTURE_2D, q.tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, q.buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, q.px.length, gl.STREAM_READ); return q;
}
const done = f => new Promise(r => { const look = () => gl.isContextLost() || gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.SIGNALED ? r() : setTimeout(look, 1); setTimeout(look, 1); });
let line = Promise.resolve(); onmessage = ({ data }) => { line = line.then(() => read(data)); };
async function read([pic, W, H, parts]) { // parts: number, where it begins, how wide and how high it is, and a buffer that is free again
  let out = parts.map(q => [q[0], null]); try {
    gl ||= new OffscreenCanvas(1, 1).getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }); const q = kit(W, H), d = q.px;
    gl.bindTexture(gl.TEXTURE_2D, q.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, pic); gl.bindFramebuffer(gl.FRAMEBUFFER, q.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, q.tex, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, q.buf); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0); const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); await done(f); gl.deleteSync(f); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, q.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d);
    out = parts.map(([id, x, w, h, old]) => [id, unpack(d, W, x, w, h, old?.byteLength === w * h * 4 ? new Uint8Array(old) : new Uint8Array(w * h * 4))]);
  } catch {} pic.close(); postMessage(out, out.filter(q => q[1]).map(q => q[1].buffer));
}
function unpack(d, W, x, w, h, out) {
  for (let y = 0, i = 0; y < h; y++) for (let k = (y * W + x) * 4, e = k + w * 8; k < e; k += 8, i += 4) { const r = d[k], g = d[k + 1], b = d[k + 2], a = d[k + 4]; if (d[k + 5] !== (r ^ g ^ b ^ a ^ 165) || d[k + 6] !== 170) return null; out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = a; } return out;
}
