// Rooms: who rides together, on which mountain, and what each may tell the others. The server draws nothing and works out no physics. It looks at every message, throws away what does not belong, and passes on the rest.
// Movement comes as bits (../src/wire.js) and is passed on many riders at a time; everything rare is a short text. Who somebody is, only the server says.
import crypto from 'node:crypto'; import * as W from '../src/wire.js'; import { Bucket } from './limits.mjs';
const now = () => performance.now() / 1000, BEAT = .02, num = (v, a, b) => typeof v === 'number' && v >= a && v <= b, int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, obj = v => v !== null && typeof v === 'object' && !Array.isArray(v), text = (v, re, n) => typeof v === 'string' && v.length <= n && re.test(v);
// settings of clothes and board: plain values, few of them and none deep. The game that shows them looks again whether each one makes sense
const tidy = (v, deep = 0) => { if (v === null || typeof v === 'boolean') return v; if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) < 1e6 ? v : undefined; if (typeof v === 'string') return /^[\w#., -]{0,32}$/.test(v) ? v : undefined; if (deep > 2) return undefined; if (Array.isArray(v)) return v.length <= 24 ? v.map(x => tidy(x, deep + 1) ?? null) : undefined; if (!obj(v)) return undefined; const o = {}; let n = 0; for (const k of Object.keys(v)) { if (++n > 32) break; if (!/^[A-Za-z]\w{0,15}$/.test(k)) continue; const x = tidy(v[k], deep + 1); if (x !== undefined) o[k] = x; } return o; };
const look = v => { const o = obj(v) ? tidy(v) : {}; return JSON.stringify(o).length <= 1500 ? o : {}; }, B64 = /^[A-Za-z0-9+/=]*$/;
const COST = { ping: 1, sign: 4, trick: 2, look: 6, world: 12, wx: 2, dig: 1, tile: 1, eye: 1, play: 6, stop: 4, mark: 2, gate: 1, kick: 4, bye: 0, up: 1 };
export class Rooms {
  constructor(c, say = () => {}) { this.c = c; this.say = say; this.R = new Map(); this.n = 0; this.timer = null; this.stats = { in: 0, out: 0, bytesIn: 0, bytesOut: 0, dropped: 0, bad: 0 }; this.slow = setInterval(() => this.sweep(), 1000); this.slow.unref?.(); }
  code() { for (;;) { let s = ''; while (s.length < W.CODE) s += W.LETTERS[crypto.randomInt(W.LETTERS.length)]; if (!this.R.has(s)) return s; } }
  send(p, o) { this.raw(p, typeof o === 'string' ? o : JSON.stringify(o)); }
  raw(p, s) { const w = p.ws; if (!w || w.readyState !== 1) return; if (w.bufferedAmount > 1.5e6) { this.drop(w, p); return; } this.stats.out++; this.stats.bytesOut += s.length; w.send(s); }
  tell(r, o, but) { const s = JSON.stringify(o); for (const p of r.P.values()) if (p !== but) this.raw(p, s); }
  drop(w) { this.stats.dropped++; w.terminate(); }
  // ---- a new line. g: what this address may still do
  greet(ws, g) {
    const t = now(), k = this.c.rate, L = { ws, g, p: null, r: null, seen: t, since: t, move: new Bucket(45 * k, 90 * k, t), words: new Bucket(12 * k, 60 * k, t), bytes: new Bucket(40e3 * k, 4e4 + this.c.world * 1.4, t), all: new Bucket(60e3 * k, 8e4 + this.c.world * 1.6, t), early: 0, sins: 0, over: false }; ws.line = L; ws.binaryType = 'nodebuffer';
    ws.on('message', (d, bin) => { try { this.hear(L, d, bin); } catch (e) { this.sin(L, 5); if (!this.c.quiet) this.say('a message could not be read: ' + (e?.name || 'error')); } }); ws.on('pong', () => { L.seen = now(); }); ws.on('error', () => ws.terminate()); ws.on('close', () => this.lost(L)); return L;
  }
  weigh(L, n) { if (!L.all.take(n, now()) || !L.p && (L.early += n) > 16384) { L.over = true; this.drop(L.ws); } } // everything that comes over a line, also what is no message yet or never becomes one: crumbs, pings. Before somebody is in a room he has little to say
  shut_(L, n, why) { L.over = true; L.ws.close(n, why); } // from here on nobody listens to this line any more, also while it is still closing
  sin(L, n = 1) { const t = now(); this.stats.bad++; L.sins = Math.max(0, L.sins - (t - (L.sinT ?? t)) * .2); L.sinT = t; if ((L.sins += n) >= 40) this.shut_(L, 1008, 'too many wrong messages'); }
  hear(L, d, bin) {
    if (L.over) return; const t = now(), st = this.stats; st.in++; st.bytesIn += d.length; L.seen = t; if (!L.bytes.take(d.length, t)) { this.shut_(L, 1008, 'too much'); return; }
    if (bin) { if (!L.move.take(1, t)) { L.sins += .05; return; } if (!L.p || !this.move(L.p, L.r, d, t)) this.sin(L); return; }
    if (d.length > this.c.world + 4096) { this.sin(L, 40); return; } let m; try { m = JSON.parse(d.toString('utf8')); } catch { this.sin(L, 4); return; } if (!obj(m) || typeof m.k !== 'string') { this.sin(L, 4); return; }
    if (!L.p) { if (m.k !== 'hi') { this.sin(L, 10); return; } this.hi(L, m, t); return; } if (m.k !== 'world' && d.length > 4096) { this.sin(L, 10); return; } if (!Object.hasOwn(COST, m.k)) { this.sin(L); return; } if (!L.words.take(COST[m.k], t)) { L.sins += .2; if (m.k !== 'ping') this.send(L.p, { k: 'slow' }); return; } if (this['on_' + m.k](L.r, L.p, m, t) === false) this.sin(L);
  }
  no(L, why) { try { L.ws.send(JSON.stringify({ k: 'no', why })); } catch { } this.shut_(L, 1000, why); }
  hi(L, m, t) {
    const c = this.c; if (m.v !== W.VERSION) return this.no(L, 'version'); const name = W.tidyName(m.name) || 'RIDER'; let r;
    if (m.make === true) {
      if (this.R.size >= c.rooms || this.riders >= c.total || this.full) return this.no(L, 'busy'); if (!L.g.rooms.take(1, t) || [...this.R.values()].filter(q => q.by === L.g.key).length >= c.perHome) return this.no(L, 'often');
      r = { by: L.g.key, code: this.code(), P: new Map(), num: 0, host: 0, world: null, wn: 0, wx: null, digs: new Map(), tiles: new Map(), play: null, plays: 0, t0: t, seen: t, out: new Set() }; this.R.set(r.code, r); this.say(`room opened, ${this.R.size} open`);
    } else {
      const code = W.tidyCode(m.room); r = W.isCode(code) ? this.R.get(code) : null; if (!r) { if (!L.g.wrong.take(1, t)) return this.no(L, 'often'); return this.no(L, 'code'); }
      const old = typeof m.token === 'string' && m.token.length === 32 && [...r.P.values()].find(p => same(p.token, m.token)); if (old) { this.back(L, r, old, name, m, t); return; } if (r.out.has(L.g.key)) return this.no(L, 'out');
      if (r.P.size >= c.riders) { const gone = [...r.P.values()].filter(p => !p.ws).sort((a, b) => a.off - b.off)[0]; if (!gone) return this.no(L, 'full'); this.leave(r, gone); } if (this.riders >= c.total || this.full) return this.no(L, 'busy');
    } /* a place that is only kept free for somebody goes to whoever is here */
    let id = r.num; do id = id % 250 + 1; while (r.P.has(id)); r.num = id; const p = { id, name, look: look(m.look), token: crypto.randomBytes(16).toString('hex'), ws: L.ws, L, r, g: L.g, fresh: null, last: -1, x: 0, y: 0, z: 0, wn: -1, skip: 0, eye: 0, up: true, rtt: 0, act: t, way: 0, off: 0 }; r.P.set(id, p); L.p = p; L.r = r; if (!r.host) r.host = id;
    const on = r.play && !r.play.over; if (on) this.entry(r, p); /* counted from here on, or the first run would look like one without having ridden */ this.enter(r, p); this.tell(r, { k: 'join', r: this.pub(p) }, p); if (on) this.tell(r, { k: 'table', n: r.play.n, table: this.playing(r).table }, p); this.run();
  }
  back(L, r, p, name, m, t) { if (p.ws) { const w = p.ws; w.line.p = null; p.ws = null; this.shut_(w.line, 4001, 'here again'); } p.ws = L.ws; p.L = L; L.p = p; L.r = r; p.off = 0; p.act = t; p.name = name; if (m.look) p.look = look(m.look); this.enter(r, p, true); this.tell(r, { k: 'back', r: this.pub(p) }, p); }
  enter(r, p, again) { this.send(p, { k: 'in', v: W.VERSION, id: p.id, token: p.token, code: r.code, now: +(now() - r.t0).toFixed(4), host: r.host, max: this.c.riders, again: !!again, riders: [...r.P.values()].map(q => this.pub(q)), wn: r.wn, world: r.world, wx: r.wx, digs: [...r.digs], tiles: [...r.tiles], play: r.play && this.playing(r) }); }
  pub(p) { return { id: p.id, name: p.name, look: p.look, rtt: p.rtt, off: !p.ws, up: p.up }; }
  get riders() { let n = 0; for (const r of this.R.values()) n += r.P.size; return n; }
  // ---- movement
  move(p, r, d, t) {
    const o = W.peek(d); if (!o) return false; const T = t - r.t0, at = o.t / 1e3 / W.TICK; if (Math.abs(at - T) > 4 || at <= p.last) return at <= p.last; if (Math.abs(o.x) > 6000 || Math.abs(o.z) > 6000 || Math.abs(o.y) > 12000) return false; // nobody rides further away than that
    const q = Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z), dt = Math.max(.02, at - p.last); if (p.cut === o.cut && q < 95 * dt + 2) p.way += q; p.cut = o.cut; if (q > .3) p.act = t; p.last = at; p.x = o.x; p.y = o.y; p.z = o.z; p.wn = o.world; d[1] = p.id; (p.fresh ||= []).push(d); if (p.fresh.length > 4) p.fresh.shift(); return true;
  }
  run() { if (!this.timer) this.timer = setInterval(() => this.flush(), BEAT * 1000); }
  flush() { // what came in the last moment goes out in one piece. Riders far away are sent one time in three, unless somebody is watching them
    if (!this.R.size) { clearInterval(this.timer); this.timer = null; return; }
    for (const r of this.R.values()) {
      let some = false; for (const p of r.P.values()) if (p.fresh) { some = true; p.nth = (p.nth || 0) + p.fresh.length; } if (!some) continue;
      for (const q of r.P.values()) { const w = q.ws; if (!w || w.readyState !== 1 || !q.up) continue; if (w.bufferedAmount > 24e3) { q.clog = (q.clog || 0) + BEAT; if (q.clog > 8 || w.bufferedAmount > 1.5e6) this.drop(w); continue; } /* whoever reads too slowly misses pictures, and after a while the line is cut */ q.clog = 0; const L = []; for (const p of r.P.values()) if (p !== q && p.fresh && p.wn === q.wn) { const far = (p.x - q.x) ** 2 + (p.z - q.z) ** 2 > 90000 && q.eye !== p.id; if (!far) L.push(...p.fresh); else if (p.nth % 3 < p.fresh.length) L.push(p.fresh.at(-1)); } if (L.length) { const b = L.length === 1 ? L[0] : W.batch(L); this.stats.out++; this.stats.bytesOut += b.length; w.send(b); } }
      for (const p of r.P.values()) p.fresh = null;
    }
  }
  // ---- words
  on_ping(r, p, m, t) { if (!num(m.t, 0, 1e12)) return false; if (num(m.r, 0, 60)) p.rtt = Math.round(m.r * 1000); this.send(p, { k: 'pong', t: m.t, now: +(t - r.t0).toFixed(4) }); }
  on_look(r, p, m) { p.name = W.tidyName(m.name) || p.name; if (m.look) p.look = look(m.look); this.tell(r, { k: 'look', r: this.pub(p) }, p); }
  on_sign(r, p, m) { if (!int(m.s, 0, W.SIGNS.length - 1)) return false; this.tell(r, { k: 'sign', id: p.id, s: m.s }, p); }
  on_trick(r, p, m) { if (!text(m.n, /^[\w ,.'°()-]*$/, 72) || !num(m.p, 0, 100)) return false; this.tell(r, { k: 'trick', id: p.id, n: m.n, p: Math.round(m.p) }, p); }
  on_eye(r, p, m) { if (!int(m.id, 0, 250)) return false; p.eye = m.id; }
  on_up(r, p, m) { p.up = m.up === true; } // a page nobody looks at needs no pictures
  on_world(r, p, m, t) { // the host's mountain: one that comes with the game, or a code like the ones you can copy
    if (p.id !== r.host) return; const w = m.w; if (!obj(w) || !(text(w.loc, /^[a-z0-9_-]{1,40}$/i, 40) || text(w.code, /^SIDECUT1\.[A-Za-z0-9+/=]+$/, this.c.world)) || !int(w.run ?? 0, 0, 99) || w.work !== undefined && !text(w.work, /^SIDECUT1\.[A-Za-z0-9+/=]+$/, this.c.world) || w.name !== undefined && typeof w.name !== 'string') return false;
    r.world = { run: w.run ?? 0 }; if (w.loc) r.world.loc = w.loc; else r.world.code = w.code; if (w.work && w.loc) r.world.work = w.work; if (w.name) r.world.name = W.tidyName(w.name); r.wn = r.wn % 7 + 1; r.digs.clear(); r.tiles.clear(); r.play = null; r.wx = null; for (const q of r.P.values()) { q.wn = -1; q.fresh = null; } if (m.wx) this.on_wx(r, p, { w: m.wx }); this.tell(r, { k: 'world', wn: r.wn, world: r.world, wx: r.wx, by: p.id });
  }
  on_wx(r, p, m) { if (p.id !== r.host || !obj(m.w)) return false; const w = {}; for (const k of ['mode', 'kind', 'base']) if (text(m.w[k], /^[a-z]{1,12}$/, 12)) w[k] = m.w[k]; for (const k of ['k', 't', 'fresh', 'wait']) if (num(m.w[k], 0, 1e7)) w[k] = m.w[k]; for (const g of ['from', 'to', 'home']) if (obj(m.w[g])) { w[g] = {}; for (const k of ['cloud', 'haze', 'snow', 'wind', 'fog', 'valley']) if (num(m.w[g][k], 0, 20)) w[g][k] = m.w[g][k]; } r.wx = { ...w, at: +(now() - r.t0).toFixed(3) }; if (m.k) this.tell(r, { k: 'wx', w: r.wx }, p); }
  on_dig(r, p, m) { if (m.wn !== r.wn) return; if (!text(m.i, /^\d{1,3}\.\d{1,6}$/, 10)) return false; const f = m.f; if (f === null) { if (!r.digs.delete(m.i)) return; } else { if (!obj(f) || !text(f.t, /^[a-z]{1,16}$/i, 16) || !num(f.x, -W.LAND, W.LAND) || !num(f.z, -W.LAND, W.LAND) || !num(f.r, -100, 100) || !obj(f.p)) return false; const q = {}; for (const k of Object.keys(f.p).slice(0, 12)) if (/^\w{1,8}$/.test(k) && num(f.p[k], -1000, 1000)) q[k] = f.p[k]; if (!r.digs.has(m.i) && r.digs.size >= this.c.digs) { this.send(p, { k: 'slow', why: 'digs' }); return; } r.digs.set(m.i, { t: f.t, x: f.x, z: f.z, r: f.r, p: q }); } this.tell(r, { k: 'dig', i: m.i, f: r.digs.get(m.i) || null, id: p.id }, p); }
  on_tile(r, p, m) { if (m.wn !== r.wn) return; if (!int(m.i, 0, 8191) || !text(m.h, B64, 700)) return false; if (!r.tiles.has(m.i) && r.tiles.size >= this.c.digs) { this.send(p, { k: 'slow', why: 'digs' }); return; } r.tiles.set(m.i, m.h); this.tell(r, { k: 'tile', i: m.i, h: m.h, id: p.id }, p); }
  on_kick(r, p, m) { if (p.id !== r.host || !int(m.id, 1, 250) || m.id === p.id) return false; const q = r.P.get(m.id); if (!q) return; r.out.add(q.g.key); if (q.ws) this.no(q.L, 'out'); this.leave(r, q); }
  on_bye(r, p) { const L = p.L; this.leave(r, p); this.shut_(L, 1000); }
  // ---- a jam or a race. The start is the same moment for everybody; the numbers are looked at, not believed
  playing(r) { const { timer, T, ...p } = r.play; return { ...p, table: [...T.values()].map(({ way, seen, ...x }) => x) }; }
  on_play(r, p, m, t) {
    if (p.id !== r.host) return false; const q = m.p; if (!obj(q) || !/^(jam|race)$/.test(q.kind) || !int(q.run, 0, 99) || !num(q.len, 40, 6000) || !int(q.secs, 0, 3600) || !int(q.runs, 0, 20) || q.kind === 'jam' && !q.secs && !q.runs) return false; if (r.play) clearTimeout(r.play.timer);
    const T = t - r.t0, start = T + (num(q.wait, 3, 30) ? q.wait : 10), end = start + (q.kind === 'race' ? Math.max(120, q.len / 3) : q.secs || q.runs * Math.max(90, q.len / 3)); r.play = { n: ++r.plays, kind: q.kind, run: q.run, len: q.len, secs: q.secs, runs: q.runs, start, end, over: false, T: new Map() }; for (const a of r.P.values()) this.entry(r, a); r.play.timer = setTimeout(() => this.over(r), (end - T + 6) * 1000); r.play.timer.unref?.(); this.tell(r, { k: 'play', p: this.playing(r) });
  }
  entry(r, p) { let e = r.play.T.get(p.id); if (!e) r.play.T.set(p.id, e = { id: p.id, name: p.name, best: null, last: null, n: 0, done: false, way: p.way, seen: r.play.start }); return e; }
  on_mark(r, p, m, t) {
    const g = r.play; if (!g || g.over || m.n !== g.n) return; const e = this.entry(r, p), T = t - r.t0; if (e.done || T < g.start) return; const least = g.len / 62, went = p.way - e.way; /* faster than anybody ever was, or without having gone down the line: it does not count */
    if (g.kind === 'race') { if (!num(m.v, 1, 7200) || m.v < least || m.v > T - g.start + 1.5 || m.v < T - g.start - 6 || went < g.len * .6) return false; e.best = e.last = +m.v.toFixed(3); e.n = 1; e.done = true; } else { if (!num(m.v, 0, 100) || T - e.seen < least || went < g.len * .6 || g.runs && e.n >= g.runs) return false; e.last = Math.round(m.v); e.best = Math.max(e.best ?? 0, e.last); e.n++; e.seen = T; e.way = p.way; if (g.runs && e.n >= g.runs) e.done = true; }
    this.tell(r, { k: 'table', n: g.n, table: this.playing(r).table }); if ([...r.P.values()].every(q => !q.ws || g.T.get(q.id)?.done)) this.over(r);
  }
  on_gate(r, p, m, t) { const g = r.play; if (!g || g.over || g.kind !== 'race' || m.n !== g.n || !int(m.g, 0, 15) || !num(m.v, 0, 7200) || m.v > t - r.t0 - g.start + 1.5) return; this.tell(r, { k: 'gate', id: p.id, g: m.g, v: m.v }, p); }
  on_stop(r, p) { if (p.id !== r.host) return false; if (r.play) this.over(r); }
  over(r) { const g = r.play; if (!g || g.over) return; clearTimeout(g.timer); g.over = true; this.tell(r, { k: 'over', n: g.n, p: this.playing(r) }); }
  // ---- coming and going
  lost(L) { const p = L.p, r = L.r; if (!p || p.ws !== L.ws) return; p.ws = null; p.fresh = null; p.off = now(); this.tell(r, { k: 'away', id: p.id }); }
  leave(r, p) { if (!r.P.delete(p.id)) return; if (p.L) p.L.p = null; p.ws = null; this.tell(r, { k: 'left', id: p.id }); if (r.host === p.id) this.crown(r); if (!r.P.size) this.shut(r); }
  crown(r) { const L = [...r.P.values()], q = L.find(p => p.ws) || L[0]; r.host = q ? q.id : 0; if (q) this.tell(r, { k: 'host', id: q.id }); }
  shut(r) { if (r.play) clearTimeout(r.play.timer); this.R.delete(r.code); this.say(`room closed, ${this.R.size} open`); }
  sweep() { // once a second: who is still there?
    const t = now(); this.n++; this.full = process.memoryUsage.rss() > this.c.memory * 1048576; for (const r of [...this.R.values()]) {
      for (const p of [...r.P.values()]) { if (!p.ws) { if (t - p.off > this.c.away) this.leave(r, p); } else if (t - p.act > this.c.idle * 60) { this.no(p.L, 'idle'); this.leave(r, p); } } if (!this.R.has(r.code)) continue; const h = r.P.get(r.host); if (h && !h.ws && t - h.off > 8 && [...r.P.values()].some(p => p.ws)) this.crown(r); if (t - r.t0 > 60 * 3600) { this.tell(r, { k: 'no', why: 'old' }); for (const p of [...r.P.values()]) { if (p.ws) this.shut_(p.L, 1000); this.leave(r, p); } continue; } /* the clock in a movement runs for five days */
      if (this.n % 4 === 0 && r.P.size > 1) this.tell(r, { k: 'pings', p: [...r.P.values()].map(p => [p.id, p.rtt]) });
    }
  }
  bye() { clearInterval(this.slow); clearInterval(this.timer); for (const r of this.R.values()) { if (r.play) clearTimeout(r.play.timer); for (const p of r.P.values()) if (p.ws) this.no(p.L, 'restart'); } }
}
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
