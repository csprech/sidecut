// The audio thread: runs the synthesizer and takes in the ride's state and events, one flat array per picture.
import { Synth, NP, NE } from './dsp.js';
registerProcessor('sidecut', class extends AudioWorkletProcessor {
  constructor() { super(); const s = this.s = new Synth(sampleRate); this.port.onmessage = e => { const d = e.data; if (d.tex) { s.feed(d); return; } s.set(d.subarray(0, NP)); for (let i = 0, k = NP + 1; i < d[NP]; i++, k += NE) s.hit(d[k], d[k + 1], d[k + 2], d[k + 3], d[k + 4], d[k + 5], d[k + 6]); }; }
  process(_, [o]) { this.s.run(o[0], o[1] || o[0]); return true; }
});
