// Sidecut on a server: hands out the game and runs the rooms, both on one port. Start: node server.mjs. Settings: config.mjs and README.md.
import http from 'node:http'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { WebSocketServer } from 'ws';
import { config } from './config.mjs'; import { Files } from './files.mjs'; import { Rooms } from './rooms.mjs'; import { Guests, address } from './limits.mjs';
const now = () => performance.now() / 1000, say = c => s => { if (!c.quiet) console.log(new Date().toISOString().slice(0, 19).replace('T', ' ') + '  ' + s); };
export async function start(set = {}) {
  const c = { ...config(), ...set }, log = say(c), root = c.root || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), files = new Files(root, c.name), rooms = new Rooms(c, log), guests = new Guests(c.rate), lines = new Set();
  const plain = (r, n, s, h = {}) => r.writeHead(n, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...h }).end(s);
  const DOORS = Math.max(1536, c.total * 16); let busy = 0; const srv = http.createServer({ maxHeaderSize: 12288, headersTimeout: 10000, requestTimeout: 20000, keepAliveTimeout: 20000, connectionsCheckingInterval: 5000 }, (q, r) => {
    try {
      if (q.method !== 'GET' && q.method !== 'HEAD') { plain(r, 405, 'Only GET', { allow: 'GET, HEAD', connection: 'close' }); return; }
      const g = guests.of(address(q, c.proxy), now()); if (!g.files.take(1, now()) || g.busy >= (busy < DOORS / 2 ? DOORS / 6 : DOORS / 32)) { plain(r, 429, 'Too many requests, wait a moment', { 'retry-after': '10', connection: 'close' }); return; } g.busy++; busy++; r.on('close', () => { g.busy--; busy--; }); // nobody gets all the doors, and when it is full everybody gets fewer
      if (q.url === '/health') { const m = rooms.full, o = { ok: !m, rooms: rooms.R.size, riders: rooms.riders }; if (set.inside) Object.assign(o, { rss: process.memoryUsage.rss(), cpu: process.cpuUsage(), up: process.uptime(), ...rooms.stats }); r.writeHead(m ? 503 : 200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(o)); return; }
      files.serve(q, r).catch(() => { if (!r.headersSent) plain(r, 500, 'Error'); else r.destroy(); });
    } catch { if (!r.headersSent) plain(r, 500, 'Error'); else r.destroy(); }
  }); srv.maxConnections = DOORS; srv.setTimeout(30000); /* whoever asks for a file and then does not take it. The lines to the rooms have a watch of their own */ srv.on('clientError', (e, s) => { if (s.writable && s.bytesRead) s.end('HTTP/1.1 400 Bad Request\r\nconnection: close\r\n\r\n'); else s.destroy(); /* a line the browser keeps in reserve has asked for nothing: an answer on it would be taken for the next question's */ });
  const wss = new WebSocketServer({ noServer: true, maxPayload: c.world + 4096, maxFragments: 256, maxBufferedChunks: 4096, perMessageDeflate: false, clientTracking: false, skipUTF8Validation: false }), refuse = (s, n, why) => { s.end(`HTTP/1.1 ${n} ${why}\r\nconnection: close\r\ncontent-length: 0\r\n\r\n`); };
  srv.on('upgrade', (q, s, head) => {
    s.on('error', () => s.destroy()); if (!/^\/(v\/\w{1,20}\/)?ride$/.test(q.url)) return refuse(s, 404, 'Not Found'); const o = q.headers.origin; let own = false; try { own = !!o && new URL(o).host === q.headers.host; } catch { } if (!(own || o && c.origins.includes(o) || !o && c.noOrigin)) return refuse(s, 403, 'Forbidden');
    const g = guests.of(address(q, c.proxy), now()); if (!g.knocks.take(1, now())) return refuse(s, 429, 'Too Many Requests'); if (g.on >= c.perAddress || lines.size >= c.total + 40) return refuse(s, 503, 'Service Unavailable');
    g.on++; let open = true; s.on('close', () => { if (open) { open = false; g.on--; } }); wss.handleUpgrade(q, s, head, ws => { s.setNoDelay(true); const L = rooms.greet(ws, g); lines.add(L); s.on('data', d => rooms.weigh(L, d.length)); ws.on('close', () => lines.delete(ws.line)); });
  });
  const beat = setInterval(() => { const t = now(); guests.sweep(t); for (const L of lines) { if (!L.p && t - L.since > 10 || t - L.seen > 25) { L.ws.terminate(); continue; } if (t - L.seen > 6) L.ws.ping(); } }, 5000); beat.unref();
  await new Promise((ok, no) => { srv.once('error', no); srv.listen(c.port, c.host, ok); }); const port = srv.address().port; log(`Sidecut listens on ${c.host}:${port}, ${files.L.size} files, version ${files.version}`); files.press().then(() => log('files are pressed')).catch(e => log('pressing failed: ' + e.message));
  let off; const stop = () => (off ||= new Promise(ok => { log('shutting down'); clearInterval(beat); rooms.bye(); srv.close(() => ok()); srv.closeIdleConnections(); setTimeout(() => { for (const L of lines) L.ws.terminate(); srv.closeAllConnections(); }, 1500).unref(); setTimeout(ok, 4000).unref(); })); return { srv, port, rooms, files, guests, lines, stop };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.on('uncaughtException', e => { console.error('unexpected: ' + (e?.stack || e)); process.exit(1); }); process.on('unhandledRejection', e => { console.error('unexpected: ' + (e?.stack || e)); process.exit(1); });
  const s = await start({ inside: process.env.INSIDE === '1' }).catch(e => { console.error(e.code === 'EADDRINUSE' ? 'That port is already in use.' : e.message); process.exit(1); }); for (const k of ['SIGTERM', 'SIGINT']) process.on(k, () => s.stop().then(() => process.exit(0)));
}
