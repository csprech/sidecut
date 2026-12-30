// The light while the weather moves, which it does unless a rider switches that off: the bounced light must go on settling, and the picture's colour must not jump where shade begins or ends.
import * as THREE from 'three'; import { Field } from '../src/render/gi.js'; import { G } from '../src/render/shaders.js'; import { Game } from '../src/game.js'; import { Weather } from '../src/weather.js';
let bad = 0; const ok = (c, t) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${t}`); if (!c) bad++; };
for (const [name, live, rest] of [['moving weather', true, 6], ['moving weather on Low', true, 48], ['still weather', false, 6]]) {
  // a stand-in for the graphics card notes which rays each strip of the field was asked for, and how much they count
  let F; const seen = [], r = { autoClear: true, setRenderTarget() {}, render(s) { const m = s.children[0]?.material; if (m === F.giPass) seen.push([m.uniforms.uFrame.value, m.blendAlpha]); } }; F = new Field(r); F.relight(null);
  for (let i = 0; i < 24; i++) F.update(2, live, rest, 150); const strips = rest > 11 ? Math.round(rest / 4) : rest; seen.length = 0; F.strip = 0; for (let i = 0; i < 60 * strips * (rest > 11 ? 4 : 1); i++) F.update(1, live, rest, 150);
  const rounds = []; for (let i = 0; i < seen.length; i += strips) { const s = seen.slice(i, i + strips); if (s.some(x => x[0] !== s[0][0])) ok(false, `${name}: one round, one set of rays`); rounds.push(s[0]); }
  ok(rounds.length >= 59 && new Set(rounds.map(x => x[0])).size === rounds.length, `${name}: ${rounds.length} rounds, every one with rays of its own`);
  const a = rounds.at(-1)[1]; ok(live ? a >= 1 / 65 && a <= 1 / 24 : a < 1 / 60, `${name}: a new round counts for 1/${Math.round(1 / a)}`);
}
{ // over a ridge out of the sun and back, at 60 frames a second
  G.uSun.value.set(-.69, .35, -.63).normalize(); G.uSunCol.value.set(19.3, 16, 12.3); G.uSH.value.forEach((v, i) => v.set(...[[.2, .29, .46], [.12, .18, .33]][i] || [0, 0, 0])); G.uSpotN.value = 0;
  const tint = { value: new THREE.Vector3(1, 1, 1) }, wx = new Weather(() => .5); wx.begin({ cloud: .24, wind: 2 }, 'live'); wx.wait = 1e9; let wall = 0;
  const any = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : any(), set: () => true, apply: () => any() }), g = Object.assign(Object.create(Game.prototype), { geoE: { lat: 46 }, alt: 2000, q: {}, rider: { p: { x: 0, y: 0, z: 0 } }, T: { height: x => x < -8 ? wall : 0, slides: {} }, wx, load0: .5, snowed: 0, sky: { dark: 0, red: 1, direct: G.uSunCol.value.clone(), u: { uHaze: { value: 1 } }, flow() {} }, ground: {}, fx: { wind: new THREE.Vector3() }, forest: { baked: .5 }, e: { lamps: {}, mFinal: { uniforms: { uTint: tint } } } });
  const cast = () => Math.log(tint.value.z / tint.value.x), ride = s => { let most = 0; for (let i = 0; i < s * 60; i++) { const was = cast(); g.weather(1 / 60); g.balance(1 / 60); most = Math.max(most, Math.abs(cast() - was)); } return most; };
  g.balance(9); ride(1); const sun = cast(); wall = 400; const step = ride(1), brief = Math.abs(cast() - sun), a = ride(20), shade = Math.abs(cast() - sun); wall = 0; const out = ride(1); ride(25);
  ok(Math.max(step, a, out) < .002, `the colour never jumps: at most ${(Math.max(step, a, out) * 100).toFixed(2)}% in one frame`); ok(brief < .06, `a second of shade turns it by ${(brief * 100).toFixed(1)}%`);
  ok(shade > .05 && shade < .25, `a long stay by ${(shade * 100).toFixed(0)}%`); ok(Math.abs(cast() - sun) < .005, 'and back in the sun it is what it was');
  wall = 400; g.balance(9); ok(Math.abs(Math.abs(cast() - sun) - shade) < .01, 'after a cut it is right at once');
}
console.log(bad ? `${bad} FAILED` : 'light ok'); process.exit(bad ? 1 : 0);
