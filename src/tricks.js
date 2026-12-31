// Turns raw rotation data into the names riders use, and judges the way a contest would.
import { clamp } from './util.js';

const MULT = ['', '', 'Double ', 'Triple ', 'Quad ', 'Quint '];
export function nameAir(r, goofy, into) { // r.spin > 0 is counter-clockwise (left)
  const sp0 = Math.abs(r.spin), acrossOut = r.fromRail && r.railOut?.across; let rot = Math.round((sp0 + (sp0 > 100 && !r.inv ? r.off || 0 : 0)) / 180) * 180; if (into === 'across' || acrossOut) rot = Math.max(0, Math.round((sp0 - 90) / 180) * 180 + 90); /* a quarter turn into or out of a slide is the slide itself, three quarters is a 270 */ const parts = [], swIn = r.tkSw < 0, pipe = r.wall && Math.abs(r.turn) > 25;
  // off a wall you come down the way you went up, so a plain air already counts as a half turn: one more half makes it a 360. Turning up the pipe instead is an alley-oop
  let oop = false; if (pipe && !r.inv && rot) { oop = r.spin * r.turn < 0; rot += oop ? -180 : 180; if (oop && !rot) parts.push('Air to Fakie'); }
  // a regular rider turning left opens the chest downhill = frontside; mirrored for goofy and again for switch
  let fs = r.spin > 0; if (goofy) fs = !fs; if (swIn) fs = !fs;
  const fl = Math.abs(r.flip), ro = Math.abs(r.roll), flipOnly = r.inv > 0 && Math.hypot(r.flip, r.roll) > 235 * r.inv && rot <= 360 * r.inv + 60 && Math.max(fl, ro) > 215 * r.inv && !(rot >= 360 && r.thr?.a < 1.1); // thrown as much round as over it stays a cork, however many flips come of it
  if (flipOnly) { if (swIn) parts.push('Switch'); parts.push((MULT[r.inv] || '') + (fl >= ro ? (r.flip < 0 ? 'Tamedog' : 'Wildcat') : ((r.roll > 0) !== goofy) !== swIn ? 'Frontflip' : 'Backflip')); }
  else if (rot >= 180) {
    if (acrossOut && !r.inv && rot >= 270 && r.railOut.dir && r.spin * r.railOut.dir < 0) parts.push('Pretzel');
    else if (acrossOut && !r.inv && rot >= 270 && r.railOut.inSpin && Math.abs(r.railOut.inSpin) > 130 && r.spin * r.railOut.inSpin > 0) parts.push('Same-Way');
    else { if (oop) parts.push('Alley-Oop'); if (swIn && fs && !oop) parts.push(rot === 180 ? 'Half Cab' : 'Cab'); else { if (swIn) parts.push('Switch'); parts.push(fs ? 'Frontside' : 'Backside'); } }
    if (r.inv > 0) parts.push((MULT[r.inv] || '') + (r.inv === 1 && r.thr && r.thr.a > 1 && rot <= 900 ? r.thr.flip > 0 ? 'Rodeo' : 'Misty' : 'Cork')); /* thrown more over than round it is a flip with a spin in it: backward a rodeo, forward a misty. The other way about it is a cork */ else if (r.minUp < .55 && rot >= 360 && !pipe) parts.push('Off-axis'); if (parts.at(-1) !== 'Half Cab') parts.push(String(rot));
  } else if (r.inv > 0) parts.push((MULT[r.inv] || '') + 'Flip');
  const g = r.grabs ? Object.entries(r.grabs).filter(a => a[1].t > .12).sort((a, b) => b[1].t - a[1].t) : [];
  if (g.length) parts.push(g.slice(0, 2).map(([n, q]) => { const nm = n + (/^(Nose|Tail)$/.test(n) ? ' Grab' : ''), L = q.look ? Object.keys(q.look).filter(k => q.look[k] > .24) : q.tw > .85 && q.t > .5 && n !== 'Method' ? ['Tweaked'] : [], w = L.length > 1 ? 'Tweaked' : L[0]; return !w || w === 'Tweaked' && n === 'Method' ? nm : w === 'Tweaked' ? w + ' ' + nm : nm + ' ' + w; }).join(' to ')); // boned one way for a quarter of a second it has a name of its own
  if (!parts.length) return into ? null : { name: r.shifty > .75 && r.air > .7 ? 'Shifty' : r.air > .7 || pipe ? 'Straight Air' : 'Ollie', rot: 0, g, pipe };
  return { name: parts.join(' '), rot, g, pipe };
}
export function judge(r, goofy) {
  const n = nameAir(r, goofy), amp = clamp(r.air / (n.pipe ? 2.1 : 2.6)) * 24, diff = clamp(((n.pipe && !r.inv ? n.rot : Math.abs(r.spin)) / 360 * .62 + r.inv * .75 + (r.tkSw < 0 && Math.abs(r.spin) > 90 ? .35 : 0)) / 4) * 32;
  const held = n.g.reduce((s, a) => s + a[1].t, 0), hold = clamp(held / Math.max(.35, r.air * .62)), tw = held ? clamp(n.g.reduce((s, a) => s + (a[1].bone !== undefined ? a[1].bone / .65 : (a[1].tw || 0) * a[1].t), 0) / held) : 0, shift = n.name === 'Shifty' ? clamp((r.shifty - .5) / .8) * .45 : 0, style = Math.max(shift, hold * .62 + hold * tw * .38) * 20 * (r.missed && !held ? .5 : 1), /* a judge asks how long and how hard the grab was held, and sees it when the hand came up empty */ exec = (r.clean ?? 0) * 24;
  return { ...n, amp, diff, style, exec, total: Math.min(100, amp + diff + style + exec), held };
}
// how it came down, and if it was not clean, the one thing a judge would write down for it
export const landingWord = r => r.clean > .88 ? 'Stomped' : r.clean > .62 ? 'Clean' : (r.clean > .42 ? 'Rode away' : 'Sketchy') + landingFault(r);
export function landingFault(r) {
  const a = Math.abs(r.off || 0), t = (r.tilt || 0) / 26, b = (r.beta || 0) / 34, i = Math.max(0, (r.impact || 0) - 5.5) / 4, n = Math.round(a / 5) * 5; if (r.late && Math.max(t, b, i) < 1) return ', held the grab too long'; if (Math.max(t, b, i) < .5) return '';
  if (b >= t && b >= i) return a < 13 ? '' : `, ${n}° ${Math.abs(r.spin) > 100 ? r.off > 0 ? 'short' : 'past it' : 'across'}`; if (i > t) return ', flat and heavy'; return `, ${leant(r)}`;
}
const leant = r => { const p = r.pitch || 0, s = r.side || 0; return Math.abs(p) > Math.abs(s) ? p > 0 === (r.sw ?? 1) > 0 ? 'in the back seat' : 'over the nose' : s > 0 !== !!r.goofy ? 'on the heel edge' : 'on the toe edge'; }; // which way the body hung when the board came down

// One short piece of advice after a fall, from what really went wrong
export function coach(why, r) {
  const n = v => Math.max(5, Math.round(Math.abs(v) / 5) * 5), turn = r ? Math.abs(r.spin) : 0, fl = r ? Math.hypot(r.flip, r.roll) : 0;
  if (r && /inverted|Lost it/.test(why)) {
    if (fl > 200 || r.inv) { const m = fl % 360, k = (MULT[Math.max(1, Math.round(fl / 360))] || '').trim().toLowerCase(), f = k ? k + ' flip' : 'flip'; return m > 180 ? `The ${f} came up ${n(360 - m)}° short. Throw {rs} harder, or hold {rt} to tuck.` : `${n(m)}° past the ${f}. Let go of {rt} as soon as you see the landing.`; }
    return `You came down ${n(r.tilt)}° ${leant(r)}. Let {ls} go back to the middle in the air.`;
  }
  if (why === 'Caught an edge') {
    if (!r) return 'The downhill edge went in while you were sideways. Hold {lt} to slide, or lean uphill.'; const o = r.off || 0, to = Math.round((turn + o) / 180) * 180;
    if (turn > 80 && to >= 180) return o > 0 ? `${n(o)}° short of a ${to}. Throw {rs} harder, or hold {rt} to turn faster.` : `${n(o)}° past a ${to}. Throw {rs} softer, or let go of {rt} sooner.`;
    return `The board came down ${n(o)}° across your line. Point it where you are going.`;
  }
  if (why === 'Too much impact') return r && r.air === 0 ? 'Heavy compression at the bottom of the face. Scrub speed with {lt} before the runout.' : r && r.hole > .2 ? 'Too big a drop for that depth of snow. Find a steeper, deeper landing or carry less speed.' : r && r.next > r.flat + 7 ? 'You came up short of the landing. Carry more speed, or pop right at the lip.' : r && r.flat < 14 ? 'You flew past the landing onto the flat. Slow down on the run-in.' : 'A long way down. Take less speed, and land where it is steep.';
  if (why === 'Legs gave out' && r?.steep) return 'Too fast into the compression. Hold {lt} to check your speed on the steep face.';
  if (/^Hit a (barrel|stump|cable drum|gas tank)$/.test(why)) why = 'Hit the end of the rail';
  return { 'Fell into a crevasse': 'The ice is open here. From above you see it as a blue slot. Cross where the snow closes it, or go round.', 'The snow bridge broke': 'A narrow bridge holds somebody who crosses it fast. Do not land on it, and do not stop.', 'Hit a wall': 'That is the upright side of it. Come at it from above and in line, or go round.', 'Hit a rock': 'Rock does not give. Go round it, or pop over it with {rt}.', 'Hit a hidden rock': 'Thin snow hides rocks. Ride light over thin patches, or stick to deeper snow.', 'Hit a bank': 'Too steep to ride straight into. Go up it at an angle, or slow down first.', 'Held the grab too long': 'Let go of {rb} before the snow comes.', 'Hit the end of the rail': 'You were too low. Let go of {rt} about two board lengths before it.', 'Tipped off the rail': 'Your weight went over the side. When the ring leaves the middle, push {ls} the other way, a little and early.', 'Clipped the rail': 'You met it from the side, too low. Line up earlier and jump higher.', 'Missed the rail': 'You were tipped over in the air. Go straight at it, and flatten the board before you pop.', 'Went over the front': 'Deep snow stops the board and you go on. Hold {ls} back a little before you touch down.', 'Went over the nose': 'The press went too far. Ease {ls} back when the ring nears the edge.', 'Sat down off the tail': 'The press went too far. Ease {ls} back when the ring nears the edge.', 'Caught on the rail': 'Your weight was not over the board. Come at it straight, land with the board flat, and push {ls} against the ring.', 'Slipped out on the rail': 'The board slid out from under you. Keep it flat, and lean {ls} against the ring early.', 'Legs gave out': 'The turn was too tight for that speed. Ease off {ls}.' }[why] || '';
}

// Landed, but the shoulders did nothing: say why, so the next one works
export const unthrown = R => R.short ? 'Not enough air to get a flip round here. Come in faster, or find a bigger jump.' : { held: 'You wound up but never threw. Push {rs} to the other side as the board leaves the lip.', early: 'You threw too early. Wait until the board reaches the lip.', late: 'You threw too late. The board had already left the lip.' }[R.missed];

export class TrickLog {
  constructor() { this.reset(); }
  reset() { this.line = []; this.rev = this.butter = this.pre = this.done = null; this.best = 0; this.all = []; }
  // what the event of the landing cannot know: how far the body was twisted against the board and brought back, and whether a hand went for the board without getting there
  watch(R, dt) { const a = this.fl ||= { tw: 0, t: 0, reach: 0, got: 0 }; if (R.mode !== 'air') { a.go = 0; return; } if (!a.go) Object.assign(a, { go: 1, tw: 0, reach: 0, got: 0 }); if (!R.grab && R.airT > .15 && Math.abs(R.sx) > .4 && Math.abs(R.twist) > a.tw) a.tw = Math.abs(R.twist); if (R.grab) { a.reach += dt; a.got = Math.max(a.got, R.grabAmt); } }
  update(R, dt, out) {
    const goofy = R.setup.goofy, fl = this.fl; if (fl) for (const e of R.events) if (e.type === 'land') { e.shifty = Math.abs(R.twist) < .6 && !e.grabs ? fl.tw : 0; e.missed = fl.reach > .12 && fl.got < .85; e.goofy = goofy; } this.watch(R, dt);
    for (const e of this.due(R)) {
      if (e.type === 'land') {
        let pre = this.pre; this.pre = null; if (e.nose && pre && !pre.s && pre.t < .9) pre = null; /* a short press that only loads the nose is a nollie */ if (e.air < .22 && Math.abs(e.spin) < 120) { this.spread(pre, out); continue; } const j = judge(e, goofy), plain = (e.fromRail && e.railOut?.across ? j.rot < 270 : j.rot < 180) && !j.g.length && !e.inv;
        if (plain && (e.air < .6 && !e.wall || e.fromRail)) { this.spread(pre, out); continue; } if (e.nose && !pre && !e.inv) j.name = j.name === 'Ollie' ? 'Nollie' : 'Nollie ' + j.name; if (pre) { j.name = `${pre.name} to ${j.name}`; j.style = Math.min(20, j.style + 6); j.diff = Math.min(32, j.diff + 3 + pre.s / 60); j.total = Math.min(100, j.amp + j.diff + j.style + j.exec); }
        this.add({ ...j, name: e.fromRail ? j.name + ' out' : j.name, air: e.air, height: e.height, dist: e.dist, land: landingWord(e) + (e.missed && !j.held ? ', missed the grab' : ''), clean: e.clean, beta: e.beta, tilt: e.tilt, impact: e.impact }, out); this.rev = Math.abs(e.spin) > 120 && e.beta > 24 && !e.fromRail ? { t: this.line.at(-1), w: 0, way: Math.sign(e.spin), v: R.sw } : null;
      } else if (e.type === 'railOff') {
        const tap = e.bonk && (e.names[0] || '50-50') === '50-50'; /* straight over the top of something is a tap, however long it is */ if (!tap && (!e.names.length || e.time < .12) || tap && e.fell) continue; if (tap) e.names = [e.at > .3 ? 'Nose Bonk' : e.at < -.3 ? 'Tail Bonk' : 'Bonk']; const nm = [], a = e.into && nameAir(e.into, goofy, /slide|blunt/i.test(e.names[0]) ? 'across' : 'along'); if (a && a.rot >= 180) nm.push(a.name + ' to');
        nm.push(e.names.slice(0, 3).join(' to ')); const s = Math.round(Math.abs(e.spin) / 180) * 180; if (s >= 180) nm.push(s + ' on');
        const diff = Math.min(32, 6 + e.names.length * 5 + s / 36 + (e.into ? Math.abs(e.into.spin) / 40 : 0)), style = Math.min(20, e.len * 1.1 + (/Press|slide|blunt/i.test(e.names.join()) ? 5 : 0) + clamp((e.pressT || 0) * 3.5 + (e.offCenter || 0) * 3, 0, 7)), exec = e.fell ? 4 : (tap ? 12 : e.full ? 22 : e.cleanOff ? 16 : 12) - (e.clip || 0) * 7 - Math.min(7, Math.max(0, (e.still ?? 0) - 1.2) * 4) - Math.min(7, (1 - (e.sq ?? 1)) * 24); // a still, square slide is a clean one
        this.add({ name: nm.join(' '), amp: 0, diff, style, exec, total: Math.min(100, diff + style + exec + 10), land: e.fell ? 'Slipped off' : tap ? 'Off the ' + e.bonk : e.cleanOff ? 'Stepped off' : 'To the end', caught: e.clip > .25, rail: true, dist: e.len }, out);
      } else if (e.type === 'bail') { out.bail = e; this.line = []; this.rev = this.butter = this.pre = this.done = null; } else if (e.type === 'railOn' && this.pre) { this.spread(this.pre, out); this.pre = null; }
    }
    // Came down across the hill and brought it round with the feet: on the way it was turning is a revert, back the way it came a rewind. Left to itself the board only comes straight the short way, that is neither
    if (this.rev) { const q = this.rev, a = R.turned; q.w += dt; if (R.mode !== 'ground' || q.w > 1.3) this.rev = null; else if (Math.abs(a) > 1.25 && R.speed > 2 && Math.abs(R.f.dot(R.v)) > .9 * R.v.length()) { this.rev = null; q.t.name += a * q.way > 0 ? ' Revert' : ' Rewind'; q.t.total = Math.min(100, q.t.total + 3); q.t.style = Math.min(20, q.t.style + 3); this.best = Math.max(this.best, q.t.total); q.t.more = true; out.trick = q.t; out.line = this.line; } }
    if (R.mode === 'ground' && Math.abs(R.press) > .42 && R.speed > 1.5) { const b = this.butter ||= { t: 0, from: R.turned, nose: R.press * R.sw > 0 }; b.t += dt; b.yaw = R.turned - b.from; } // the angle the board really went through
    else if (this.butter) {
      const b = this.butter, s = Math.floor(Math.abs(b.yaw) / Math.PI + .3) * 180, q = { name: (b.nose ? 'Nose' : 'Tail') + (s >= 180 ? ' Butter ' + s : ' Press'), s, t: b.t, sk: R.sketch, w: 0 }; this.butter = null;
      if (R.mode !== 'bail' && b.t > .25) this.done = q;
    }
    if (this.done) { const q = this.done; q.w += dt; if (R.mode === 'air') { this.pre = q; this.done = null; } else if (q.w > .3 || R.mode === 'rail') { this.spread(q, out); this.done = null; } } // jumped straight out of it: one trick with whatever comes next
    if (R.mode === 'ground' && R.landT > 2.6 && !this.butter) this.line = [];
  }
  // into deep snow a landing is only landed when the board comes up out of the hole again
  due(R) { const L = R.events.filter(e => !(e.type === 'land' && e.hole > .2 && (this.deep = e))), e = this.deep; if (e && R.mode === 'bail') this.deep = null; else if (e && (R.landT > .3 || R.mode !== 'ground')) { this.deep = null; L.unshift(e); } return L; }
  spread(q, out) { if (q && (q.s >= 180 || q.t > .7)) this.add({ name: q.name, amp: 0, diff: Math.min(24, 4 + q.s / 30), style: Math.min(20, 6 + q.t * 6), exec: q.sk > .3 ? 9 : 18, land: q.sk > .3 ? 'Sketchy' : 'Buttery', total: Math.min(100, (q.sk > .3 ? 21 : 30) + q.s / 14 + q.t * 7) }, out); }
  add(t, out) { this.line.push(t); this.all.push(t); if (this.all.length > 60) this.all.shift(); this.best = Math.max(this.best, t.total); out.trick = t; out.line = this.line; }
}
