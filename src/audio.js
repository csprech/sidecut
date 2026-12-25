// Sound. One synthesizer (audio/dsp.js) makes everything, in an audio worklet so that a slow picture never makes it stutter. This file starts it after the first touch or key, and once per picture tells it what the ride is doing (audio/listen.js) and what has just happened.
import { P, K, NP, NE, Synth, bytes } from './audio/dsp.js'; import { Ear } from './audio/listen.js';
const AT = new URL('../assets/sound/', import.meta.url), MAX = 24, get = f => fetch(new URL(f, AT)).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r; }), level = v => Math.pow(Math.max(0, v ?? .8) / .8, 1.5);
export class Audio {
  constructor(opt) { this.opt = opt; this.on = false; this.p = new Float32Array(NP); this.m = new Float32Array(NP + 1 + MAX * NE); this.q = []; this.ear = new Ear(this); }
  // the recorded parts, 1.7 MB: fetched when the mountain is already on the screen
  load() { return this.pack ||= Promise.all([get('tex.png').then(r => r.arrayBuffer()).then(bytes), get('hits.png').then(r => r.arrayBuffer()).then(bytes), get('index.json').then(r => r.json())]).then(([t, h, index]) => ({ tex: t.data, w: t.w, hits: h.data, index })).catch(e => { console.warn('Sound files are missing, so there is only the plain noise', e); return null; }); }
  start() { // a browser only allows sound after the player has done something
    if (this.on) { if (this.c.state === 'suspended' && !this.c.startRendering) this.c.resume().catch(() => { }); return this.ready; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; let c; try { c = this.c = new AC({ latencyHint: 'interactive' }); } catch { return; } this.on = true;
    return this.ready = (!c.startRendering && c.audioWorklet ? this.thread(c).catch(e => { console.warn('No audio thread here', e); return this.pump(c); }) : this.pump(c));
  }
  async thread(c) { await c.audioWorklet.addModule(new URL('./audio/worklet.js', import.meta.url)); const n = this.node = new AudioWorkletNode(c, 'sidecut', { numberOfInputs: 0, outputChannelCount: [2] }); n.connect(c.destination); n.onprocessorerror = () => { n.disconnect(); this.node = null; this.pump(c); }; const b = await this.load(); if (b) n.port.postMessage(b); }
  // without an audio thread (the video tools, pages that are not on https): the same synthesizer here, a slice at a time, one slice ahead
  async pump(c) { const s = this.s = new Synth(c.sampleRate), off = !!c.startRendering, hold = off ? c.suspend(0) : null; this.todo = []; this.cur = 0; this.gap = off ? 1 / 60 + 384 / c.sampleRate : .09; const b = await this.load(); if (b) s.feed(b); const go = () => { this.full = true; this.slice(); }; if (hold) hold.then(() => { go(); c.resume(); }); else go(); }
  slice() {
    const c = this.c, s = this.s, sr = c.sampleRate, until = Math.ceil((c.currentTime + this.gap) * sr), fill = to => { const n = to - this.cur; if (n <= 0) return; const b = c.createBuffer(2, n, sr); s.run(b.getChannelData(0), b.getChannelData(1), n); const q = c.createBufferSource(); q.buffer = b; q.connect(c.destination); q.start(this.cur / sr); this.cur = to; }; if (this.cur < c.currentTime * sr) this.cur = Math.ceil((c.currentTime + .01) * sr);
    for (const [t, m] of this.todo) { if (c.startRendering) fill(Math.floor(t * sr)); s.set(m.subarray(0, NP)); for (let i = 0, k = NP + 1; i < m[NP]; i++, k += NE) s.hit(m[k], m[k + 1], m[k + 2], m[k + 3], m[k + 4], m[k + 5], m[k + 6]); } this.todo.length = 0; fill(until);
  }
  send() { const m = this.m, q = this.q, n = Math.min(q.length, MAX); m.set(this.p); m[NP] = n; for (let i = 0; i < n; i++) for (let j = 0; j < NE; j++) m[NP + 1 + i * NE + j] = q[i][j] || 0; q.splice(0, n); if (this.node) this.node.port.postMessage(m); else if (this.s) { this.todo.push([this.c.currentTime, m.slice()]); if (this.full) this.slice(); } }
  // once per picture, after the picture
  frame(app, dt) { if (!this.on) return; const o = this.opt, p = this.p; this.ear.frame(app, dt, p); for (let i = 0; i < NP; i++) if (!isFinite(p[i])) p[i] = 0; if (this.c.startRendering) { const t = this.c.currentTime, w = t - (this.was || 0); this.was = t; if (w > .001) p[P.slow] *= Math.min(1, Math.max(.1, dt / w)); } /* a film with slow motion in it */ p[P.out] = level(o.volume); p[P.board] = level(o.board); p[P.wind] = level(o.wind); p[P.around] = level(o.around); p[P.ui] = level(o.ui); this.send(); }
  hit(k, ...a) { if (this.on && this.q.length < 60) this.q.push([K[k], ...a]); }
  event(e, R) { if (this.on) this.ear.event(e, R); }
  step(pw) { this.ear.step(pw); } work(k) { this.ear.work(k); } thud(k) { this.ear.say('whump', k); } tick() { this.hit('tick', 1); }
  thump(f0, f1, dur, gain) { this.hit('thump', f0, f1, dur, gain); } puff(f, q, dur, gain) { this.hit('puff', f, q, dur, gain); } ring(f, dur, gain) { this.hit('tone', f, f, dur, gain); }
  volume() { this.tick(); } engine() { } // the engine and the rest follow the ride by themselves
}
