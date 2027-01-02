// Small static server. Usage: npm start   (or double-click play.cmd on Windows)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { exec } from 'node:child_process'; import zlib from 'node:zlib';
const root = path.dirname(fileURLToPath(import.meta.url)), port = +(process.env.PORT || 5178), T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.bin': 'application/octet-stream' };
const small = new Map(), pack = (f, tag, d, done) => { const c = small.get(f); if (c?.tag === tag) return done(c.d); zlib.brotliCompress(d, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: d.length } }, (e, z) => { if (e) return done(null); small.set(f, { tag, d: z }); done(z); }); }; // text goes out packed, a quarter of its size, and is packed once
const srv = http.createServer((q, r) => {
  let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; } if (p === '/') p = '/index.html'; const f = path.join(root, p);
  if (!f.startsWith(root + path.sep) || !T[path.extname(f)]) { r.writeHead(404).end('Not found'); return; }
  fs.stat(f, (e, st) => { // what has not changed since the browser last asked is not sent again
    if (e || !st.isFile()) { r.writeHead(404).end('Not found'); return; } const tag = `"${st.size.toString(36)}-${st.mtimeMs.toString(36)}"`, head = { 'content-type': T[path.extname(f)], 'cache-control': 'no-cache', etag: tag }; if (q.headers['if-none-match'] === tag) { r.writeHead(304, head).end(); return; }
    fs.readFile(f, (e, d) => { if (e) { r.writeHead(404).end('Not found'); return; } if (!/^\.(js|css|html|json)$/.test(path.extname(f)) || !/\bbr\b/.test(q.headers['accept-encoding'] || '')) { r.writeHead(200, head).end(d); return; } pack(f, tag, d, z => z ? r.writeHead(200, { ...head, 'content-encoding': 'br', vary: 'accept-encoding' }).end(z) : r.writeHead(200, head).end(d)); });
  });
});
srv.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. SIDECUT may already be running at http://localhost:${port}` : e.message); process.exit(1); });
srv.listen(port, '127.0.0.1', () => { const u = `http://localhost:${port}`; console.log(`SIDECUT is running at ${u}\nLeave this window open while you play. Press Ctrl+C to stop.`); if (process.argv.includes('--open')) exec(process.platform === 'win32' ? `start "" "${u}"` : process.platform === 'darwin' ? `open ${u}` : `xdg-open ${u}`); });
