// The freeride tour: six big mountains, seven others, two runs at every stop of which the better one counts, and a table for the season. No interface code here.
// The others are invented. Their runs are real ones: test riders with eyes (test/freerider.mjs) rode them down the same faces in the same physics, and the same judge marked them. tools/rivals.mjs writes them to assets/lines.
// Which two of a rider's runs a stop sees is drawn from the season's number, so every season is another one and the same season stays what it was.
import { rng } from './util.js';
const KEY = 'sidecut.tour';
export const STOPS = ['kamchatka', 'haines', 'rishiri', 'greenland', 'aoraki', 'verbier'], NAMED = { verbier: 'Bec des Rosses' }, RUNS = 2, BEST = 4, POINTS = [10000, 8500, 7200, 6000, 5000, 4200, 3500, 3000];
// nerve: how the rider reads a face, style: the grab held in the air, q: which part of all the runs ridden with that nerve this one has in him, from the worst to the best
export const RIDERS = [
  { name: 'Juna Halvik', is: 'Big cliffs, few mistakes', nerve: 'bold', style: 1, q: [.6, 1] }, { name: 'Teo Marrask', is: 'All or nothing', nerve: 'mad', style: 0, q: [.25, 1] }, { name: 'Ines Corvane', is: 'Steep and quiet', nerve: 'steep', style: 0, q: [.6, 1] }, { name: 'Ryo Tanemura', is: 'Straight down, hand on the board', nerve: 'mad', style: -1, q: [.45, .95] },
  { name: 'Malin Ostrek', is: 'Never falls, never hurries', nerve: 'sound', style: 0, q: [.7, 1] }, { name: 'Dario Fennel', is: 'Good days and bad days', nerve: 'bold', style: 0, q: [.1, .8] }, { name: 'Kit Arrowmere', is: 'First season', nerve: 'sound', style: 0, q: [.3, .75] },
];
export const nameOf = (id, L) => NAMED[id] || L.name;
// what the others did at a stop: [{ r: rider, i: the better one of two runs, s: its score }]. `runs` holds the scores of each rider's runs, best not first
export function field(seed, stop, runs) { return RIDERS.map((_, r) => { const q = rng(seed * 7919 + stop * 104729 + r * 1299709 + 1), L = runs[r], n = L.length; q(); q(); const a = q() * n | 0, b = (a + 1 + (q() * (n - 1) | 0)) % n, i = L[a] >= L[b] ? a : b; return { r, i, s: L[i] }; }); }
// everybody in order. Whoever has no score is last. r -1 is you
export function board(F, you) { return [...F, { r: -1, s: you }].sort((a, b) => (b.s ?? -1) - (a.s ?? -1) || a.r - b.r).map((q, k) => ({ ...q, no: k + 1, pts: q.s === null || q.s === undefined ? 0 : POINTS[k] })); }

export class Tour {
  constructor(data) { this.d = data && data.v === 1 && Number.isFinite(data.seed) && Array.isArray(data.done) ? data : Tour.fresh(1); this.d.done = this.d.done.slice(0, STOPS.length); this.d.runs = (Array.isArray(this.d.runs) ? this.d.runs : []).slice(0, RUNS); }
  static fresh(no) { return { v: 1, no, seed: no * 37 + 11, done: [], runs: [], won: 0 }; }
  static load() { try { return new Tour(JSON.parse(localStorage.getItem(KEY))); } catch { return new Tour(); } }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { } }
  get at() { return this.d.done.length; } get over() { return this.at >= STOPS.length; } get stop() { return STOPS[this.at] || null; } get left() { return RUNS - this.d.runs.length; } get best() { const s = this.d.runs.filter(v => v !== null); return s.length ? Math.max(...s) : null; } get begun() { return this.at > 0 || this.d.runs.length > 0; }
  // one of your runs is over, with a score or with null. After the second one the stop is closed: returns its board
  run(s, F) { if (this.over || !this.left) return null; this.d.runs.push(s); return this.left ? null : this.close(F); }
  close(F) { const B = board(F, this.best); this.d.done.push(B.map(q => [q.r, q.s === null ? null : Math.round(q.s * 10) / 10, q.pts])); this.d.runs = []; return B; }
  next() { this.d = { ...Tour.fresh(this.d.no + 1), won: this.d.won }; this.save(); }
  // the season so far: the best four of six stops count
  get table() { return [-1, ...RIDERS.keys()].map(r => { const p = this.d.done.map(B => B.find(q => q[0] === r)?.[2] || 0), top = [...p].sort((a, b) => b - a).slice(0, BEST); return { r, p, sum: top.reduce((a, b) => a + b, 0), top: top[0] || 0 }; }).sort((a, b) => b.sum - a.sum || b.top - a.top || a.r - b.r).map((q, k) => ({ ...q, no: k + 1 })); }
}
