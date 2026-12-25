// What there is to hear: reads the state of the game once per picture and puts it in the units the synthesizer works in. Knows about the game, not about sound waves.
import { P, M, OWN } from './dsp.js'; import { clamp, smooth, damp } from '../util.js'; import { wearing } from '../render/clothes.js'; import { G } from '../render/shaders.js'; import { LOCATIONS } from '../world.js';
const LOG = 3600 /* a minute; the replay keeps less */, KIND = { box: 1, log: 2, wood: 2, rock: 2 }, kindOf = k => KIND[k] || 0;
// how cold it usually is there on a winter day, degrees C: cold snow squeaks underfoot, warm snow does not
const COLD = { mammoth: -4, laax: -5, whistler: -3, niseko: -8, thompson: -9, jackson: -8, baldface: -7, selector: -8, montana: -7, aspen: -7, livigno: -7, genting: -14, phoenix: -5, rosa: 0 };
const CROWD = { x: 1, oly: .9, wild: .35 }; // how many people stand at the finish
export class Ear {
  constructor(au) { this.au = au; this.own = new Float32Array(LOG * OWN); this.log = []; this.n = 0; this.cx = this.cy = this.cz = 0; this.vx = this.vy = this.vz = 0; this.cut = 0; this.tL = this.tR = this.far = 0; this.look = 0; this.walls = { d: .9, e: 1.1, g: .05, rev: .04 }; this.bird = 4; this.voice = 30; this.tired = 0; this.breath = 0; this.press = 0; this.cool = 0; this.at = -1; this.lift = 0; this.crowd = 0; this.head = 0; }
  say(k, ...a) { const g = this.g; this.au.hit(k, ...a); if (g?.mode === 'ride') this.log.push([g.repN, k, a]); } // everything that happens is kept for the replay
  get temp() { const g = this.g, X = g?.wx?.now || {}; return (COLD[g?.spec?.base?.loc] ?? -6) - (g?.spec?.env?.night ? 4 : 0) - 2 * (X.snow || 0); }
  step(pw) { this.foot = !this.foot; this.say('step', pw, this.temp, this.foot ? 1 : 0); }
  work(k) { if (k === 'pat' && !this.g?.walk.tool) this.say('strap'); else this.say(k); }
  event(e, R) {
    const t = e.type, C = this.crowd, d = this.crowdD || 60; if (t === 'pop') this.say('pop', e.v); else if (t === 'land') { if (e.air < .12) return; this.say('land', e.impact, Math.sin((e.tilt || 0) * .01745), (e.beta || 0) / 90, e.air); this.tired = Math.min(1, this.tired + .03 + e.impact * .012); if (C > .02 && e.air > .7) this.say('cheer', clamp((e.air - .5) / 1.6 + (e.inv ? .2 : 0)), d, C); }
    else if (t === 'slap') this.say('slap', e.v); else if (t === 'railOn') this.say('railOn', kindOf(e.kind), (e.hit || 0) + .5, R?.rail?.len || 6, R?.rs || 0, e.clip || 0); else if (t === 'clank') this.say('clank', kindOf(e.kind), e.v, R?.rail?.len || 6, R?.rs || 2); else if (t === 'railOff') this.say('railOff');
    else if (t === 'bail') { if (R) { this.say('fall', clamp((e.res?.impact ?? 3) + (e.impact || 0) * .25, 2, 14)); if (C > .02) this.say('gasp', clamp((e.res?.air || .4) / 1.5), d, C); this.tired = 1; } else this.say('crash', 8); }
    else if (t === 'whumpf') this.say('crack', .55, 0, 2);
    else if (t === 'slab') this.say('crack', 1.25, 0, 4);
    else if (t === 'airbag') this.say('bag', 1);
  }
  // what the board and the body are doing, written into the part that is kept for the replay
  body(g, p) {
    const R = g.rider, T = g.T, W = g.fx.wind, on = g.on, fall = on === 'fall' || on === 'board' && R.mode === 'bail', S = g.sled, v = on === 'board' ? R.v : g.px.v; p.fill(0, 0, OWN); p[P.airU] = Math.hypot(v.x - W.x, v.y, v.z - W.z);
    if (fall) { const D = g.rag, x = D.x[0]; p[P.mode] = M.fall; p[P.fallV] = D.speed; const s = T.surface(x.x, x.z, this.sf ||= {}); p[P.powder] = s.powder; p[P.ice] = s.ice; p[P.airU] = D.speed; if (D.hit > 1.7 && this.cool <= 0) { this.cool = .085; const h = D.x[3], low = h.y - T.height(h.x, h.z) < .2; this.say(low && !this.head && D.hit > 2.2 ? 'helmet' : 'body', D.hit); if (low && D.hit > 2.2) this.say('body', D.hit * .6); } return; }
    if (on === 'sled') { const s = S.sf; p[P.mode] = M.sled; p[P.thr] = S.thr; p[P.speed] = p[P.sledV] = S.speed; p[P.sledAir] = S.airT > .05 ? 1 : 0; p[P.powder] = s.powder || 0; p[P.ice] = s.ice || 0; return; }
    if (on === 'foot') { p[P.mode] = M.foot; p[P.speed] = g.walk.speed; p[P.powder] = g.walk.powder || 0; return; }
    const s = R.sf; p[P.mode] = R.mode === 'ground' ? M.ground : R.mode === 'rail' ? M.rail : M.air; p[P.speed] = R.speed; p[P.slip] = R.slip; p[P.edge] = R.edge; p[P.carve] = R.carveG; p[P.load] = R.load; p[P.powder] = s.powder || 0; p[P.ice] = s.ice || 0; p[P.groom] = s.groom ?? .5; p[P.press] = R.press; p[P.spin] = R.w ? Math.hypot(R.w.x, R.w.y, R.w.z) : 0;
    if (R.mode === 'ground') { const h = Math.hypot(R.n.x, R.n.z); p[P.cord] = h > .04 ? (R.v.x * R.n.z - R.v.z * R.n.x) / h : 0; }
    else if (R.mode === 'rail' && R.rail) { p[P.railKind] = kindOf(R.rail.kind); p[P.railLen] = R.rail.len; p[P.railAt] = R.rs; p[P.rv] = R.rv; p[P.railLoad] = clamp(R.load ?? 1, .3, 3); p[P.across] = R.rt ? 1 - Math.abs(R.f.x * R.rt.x + R.f.y * R.rt.y + R.f.z * R.rt.z) : 0; }
    else if (R.mode === 'air') { const h = R.p.y - T.height(R.p.x, R.p.z); p[P.hush] = smooth(.8, 3.2, h) * Math.exp(-((R.v.y / 3) ** 2)); } // the still moment at the top
    const dp = Math.abs(R.press - this.press); this.press = R.press; if (R.mode !== 'air' && dp * 60 * Math.abs(R.press) > 1.2 && this.cool <= 0) { this.cool = .12; this.say('creak', clamp(dp * 9)); } // straps and base plates take the strain of a press
  }
  // slopes and pipe walls around that send sound back, looked up twice a second
  around(T, x, y, z) {
    const w = this.walls, hit = T.surface(x, z, this.sg ||= {}) && T.hit?.d; if (hit?.t === 'pipe' || hit?.pipe) { w.d = damp(w.d, .046, 3, .5); w.e = damp(w.e, .064, 3, .5); w.g = .30; w.rev = .26; return; }
    const far = s => { for (let d = 25; d < 460; d *= 1.35) { const X = x + s * d; if (Math.abs(X) > 500) break; if (T.ground(X, z) > y + 6 + d * .10) return d; } return 0; }, a = far(-1), b = far(1); w.d = a ? 2 * a / 328 : 1.05; w.e = b ? 2 * b / 328 : 1.3; w.g = .035 + (a ? 5 / (a + 30) : 0) + (b ? 5 / (b + 30) : 0); w.rev = .05 + .16 * clamp((this.tL + this.tR) * .6);
  }
  frame(app, dt, p) {
    const g = this.g = app.game, T = g.T; if (!g.ready || !g.rider) { p[P.live] = 0; return; } const mode = g.mode, X = g.wx.now, gale = g.gale ?? 1.5, W = g.fx.wind, e = g.e.cam.matrixWorld.elements, x = e[12], y = e[13], z = e[14], rp = mode === 'replay' ? g.rp : null, play = mode === 'ride' || rp?.play, rate = rp ? rp.rate : g.time || 1; this.cool -= dt; dt = Math.max(dt, .001);
    if (g.spec !== this.spec) { this.spec = g.spec; this.far = 0; this.look = 0; this.rec = null; } if (!(this.looked > 0)) { this.looked = 1; const h = wearing(g.rider.setup).head; this.head = h; } else this.looked -= dt;
    // the rider's part: live, or what it was at this moment of the replay
    if (mode === 'ride') { if (g.repN < this.n) { this.log.length = 0; if (g.fromTop && g.run && g.repN < 3) this.start(g); } this.n = g.repN; this.body(g, p); this.own.set(p.subarray(0, OWN), g.repN % LOG * OWN); if (this.log.length > 900) this.log.splice(0, 300); this.at = -1; if (app.finished && !this.done && this.crowd > .02) this.say('cheer', 1, this.crowdD || 60, this.crowd); this.done = app.finished; this.rest(g, p, dt); }
    else if (rp) { const i = rp.base + Math.floor(rp.t * 60 + .001); p.set(this.own.subarray(i % LOG * OWN, i % LOG * OWN + OWN)); if (rp.play && this.at >= 0 && i > this.at && i - this.at < 30) for (const [n, k, a] of this.log) if (n > this.at && n <= i) this.au.hit(k, ...a); this.at = i; } else { p.fill(0, 0, OWN); this.at = -1; }
    // the listener is the camera: how fast it goes through the air, and from which side that air comes
    let vx = (x - this.cx) / dt, vy = (y - this.cy) / dt, vz = (z - this.cz) / dt; const jump = Math.hypot(vx, vy, vz) > 90 || this.mode !== mode; this.cx = x; this.cy = y; this.cz = z; this.mode = mode; if (jump) this.cut++; else { const k = 1 - Math.exp(-dt / .09); this.vx += (vx / rate - this.vx) * k; this.vy += (vy / rate - this.vy) * k; this.vz += (vz / rate - this.vz) * k; } if (!play) this.vx = this.vy = this.vz = 0;
    const wb = g.fx.wash?.power > .02 ? g.fx.wash.at(x, y, z, this.wb ||= { set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; }, x: 0, y: 0, z: 0 }) : null;
    const ax = W.x + (wb ? wb.x : 0) - this.vx, ay = (wb ? wb.y : 0) - this.vy, az = W.z + (wb ? wb.z : 0) - this.vz, U = Math.hypot(ax, ay, az), self = g.cam.view === 3 && (mode === 'ride' && g.on === 'board' || rp?.auto); p[P.earU] = U; p[P.earSide] = U > .5 ? (ax * e[0] + ay * e[1] + az * e[2]) / U : 0; p[P.muffle] = (this.head === 0 ? .8 : .45) * (self ? 1 : .6);
    { const s = mode === 'ride' && (g.on === 'fall' || g.rider.mode === 'bail') ? g.rag.x[0] : g.focus, dx = s.x - x, dy = s.y - y, dz = s.z - z, r = dx * e[0] + dy * e[1] + dz * e[2], f = -(dx * e[8] + dy * e[9] + dz * e[10]); p[P.dist] = self ? 1 : Math.hypot(dx, dy, dz); p[P.az] = self ? 0 : Math.atan2(r, Math.hypot(f, dx * e[4] + dy * e[5] + dz * e[6])) * (f < 0 ? -1 : 1) + (f < 0 ? Math.PI * Math.sign(r || 1) : 0); }
    p[P.cut] = this.cut; p[P.slow] = rate; p[P.live] = play ? 1 : 0; const yaw = p[P.yaw] = Math.atan2(-e[8], e[10]); p[P.gale] = gale; const storm = p[P.storm] = clamp(.55 * (X.snow || 0) + .7 * smooth(6, 14, gale)), still = clamp(1 - gale / 5) * (1 - storm);
    this.trees(g, T, x, y, z, e, play && !rp ? p : null, dt); p[P.trees] = this.tL; p[P.treesR] = this.tR;
    { const S = T.slides; let sum = 0, sv = 0, sx = 0, sz = 0; if (play && S?.n) { for (let q = 0; q < S.n; q++) { const s = S.live[q], v = S.vm[s], h = S.hm[s]; if (v < .5 || h < .015) continue; const tx = S.bx[s] * 16 + 8 - 512 - x, tz = S.bz[s] * 16 + 8 - 1024 - z, ty = S.b[s * 256 + 136] - y, d2 = tx * tx + ty * ty + tz * tz, w = v * Math.min(h, 1.5) / (1 + d2 / 700); sum += w; sv += w * v; sx += w * tx; sz += w * tz; } } p[P.slide] = sum > 1e-4 ? clamp(Math.sqrt(sum * .38), 0, 1.5) : 0; p[P.slideV] = sum > 1e-4 ? sv / sum : 0; p[P.slideAz] = sum > 1e-4 ? Math.atan2(sx, -sz) - yaw : 0; }
    if ((this.look -= dt) <= 0) { this.look = .5; this.around(T, x, y, z); } { const w = this.walls; p[P.echoL] = w.d; p[P.echoR] = w.e; p[P.echo] = w.g * (1 - .7 * storm); p[P.rev] = w.rev * (1 - .5 * storm); }
    if (!play && mode !== 'menu') { p[P.crowd] = 0; return; }
    { const n = g.run && !g.spec.custom ? CROWD[LOCATIONS[g.spec.base.loc]?.set] || 0 : 0; if (n && this.rec !== g.run) { this.rec = g.run; const [fx, fz] = g.run.along(1); this.fx = fx; this.fz = fz; this.fy = T.ground(clamp(fx, -500, 500), clamp(fz, -1000, 1000)) + 1.5; } if (n) { const dx = this.fx - x, dy = this.fy - y, dz = this.fz - z, d = Math.hypot(dx, dy, dz); this.crowdD = d; this.crowd = d < 420 ? n * Math.pow(18 / Math.max(18, d), .95) * (1 - .6 * storm) : 0; p[P.crowdAz] = Math.atan2(dx, -dz) - yaw; p[P.crowdD] = d; } else this.crowd = 0; p[P.crowd] = this.crowd; }
    this.lifts(g, p, x, y, z, yaw);
    { const H = g.heli?.h; if (play && H?.live && mode === 'ride') { const dx = H.p.x - x, dy = H.p.y + 1.8 - y, dz = H.p.z - z, d = Math.max(2, Math.hypot(dx, dy, dz)), rx = dx / d, ry = dy / d, rz = dz / d, r = dx * e[0] + dy * e[1] + dz * e[2], f = -(dx * e[8] + dy * e[9] + dz * e[10]); p[P.heliSpin] = H.spin; p[P.heliLoad] = clamp(H.T / 19620, .1, 2.2); p[P.heliSlap] = H.slap || 0; p[P.heliDist] = d; p[P.heliRad] = (H.v.x - this.vx) * rx + (H.v.y - this.vy) * ry + (H.v.z - this.vz) * rz; p[P.heliAz] = Math.atan2(r, Math.hypot(f, dx * e[4] + dy * e[5] + dz * e[6])) * (f < 0 ? -1 : 1) + (f < 0 ? Math.PI * Math.sign(r || 1) : 0); p[P.heliAgl] = Math.max(0, H.agl); } else p[P.heliSpin] = 0; }
    if (still > .15 && mode !== 'edit' && (this.bird -= dt * still) <= 0) { this.bird = 9 + Math.random() * 22; const wood = this.tL + this.tR > .12, br = yaw + (Math.random() - .5) * 4.5; if (!(g.spec.env?.night)) this.au.hit('bird', wood && Math.random() < .72 ? 0 : 1, br, wood ? 18 + Math.random() * 50 : 70 + Math.random() * 120, 0); }
    if (g.spec.lift && still > .3 && mode === 'ride' && (this.voice -= dt) <= 0) { this.voice = 35 + Math.random() * 70; this.au.hit('whoop', Math.random() * 6.28, 90 + Math.random() * 160); }
  }
  // the start: one long tone from the gate as you drop in
  start(g) { this.say('beep', 1320, .55, 1, this.g.here.h + Math.PI, 4); }
  // breathing after hard work, heard when you look through the rider's eyes or stand close after a run
  rest(g, p, dt) { const w = g.on === 'foot' ? g.walk.speed * .022 + (g.walk.act >= 0 ? .08 : 0) : p[P.mode] === M.ground ? .012 + .05 * clamp((p[P.load] - 1.2) / 2) : 0; this.tired = clamp(this.tired + (w - .035) * dt); if ((this.breath -= dt) > 0) return; const near = p[P.dist] < 1.6; this.breath = 2.6 - 1.3 * this.tired; if (this.tired < .25 || p[P.speed] > (near ? 30 : 5) || p[P.mode] === M.fall) return; this.au.hit('breath', -47 + 9 * this.tired + (near ? 7 : 0), 0); }
  // needles near by on either side, and each trunk that goes past close
  trees(g, T, x, y, z, e, p, dt) {
    let l = 0, r = 0; const f = p ? g.here : null, v = f ? f.speed : 0, V = p ? g.on === 'board' ? g.rider.v : g.px.v : null; if (T.treesNear) T.treesNear(x, z, t => { const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz, (y - (t.y || y)) * .5) + 1, k = t.s / 9 / (1 + d * d / 90), s = (dx * e[0] + dz * e[2]) / d; l += k * (.5 - .5 * s); r += k * (.5 + .5 * s); if (V && v > 5) { const a = (t.x - f.x) * V.x + (t.z - f.z) * V.z, q = a / v; if (q > 0 && q <= v * dt) { const o = Math.sqrt(Math.max(0, (t.x - f.x) ** 2 + (t.z - f.z) ** 2 - q * q)); if (o < 3.2) this.say('pass', v, o, Math.atan2(t.x - f.x, -(t.z - f.z))); } } });
    const base = clamp((g.spec.trees?.density || 0) * .10) * (y < (g.spec.trees?.line ?? 2000) + 60 ? 1 : .3), k = 1 - Math.exp(-dt / .5); this.tL += (clamp(base + l * .5) - this.tL) * k; this.tR += (clamp(base + r * .5) - this.tR) * k;
  }
  // each chair that runs over the wheels of the nearest lift tower rattles, in time with the picture
  lifts(g, p, x, y, z, yaw) {
    const L = g.props.lift; if (!L || !L.on || !L.P || g.mode !== 'ride') { this.ph = null; return; } let i = 1, best = 1e9; for (let j = 1; j < L.P.length - 1; j++) { const e = Math.abs(L.P[j].z - z); if (e < best) { best = e; i = j; } } const a = L.P[i], d = Math.hypot(a.x - x, a.y - y, a.z - z); p[P.liftAz] = Math.atan2(a.x - x, -(a.z - z)) - yaw; const t = G.uTime.value, ds = L.L[i], Lm = L.L.at(-1), up = (((t * 2.2 - (Lm - ds)) / L.all * L.n) % 1 + 1) % 1, dn = (((t * 2.2 - (Lm + Math.PI * 2.9 + ds)) / L.all * L.n) % 1 + 1) % 1, q = this.ph; if (q && q.i === i && d < 170 && (up < q.up - .5 || dn < q.dn - .5)) this.au.hit('tower', d); this.ph = { i, up, dn };
  }
}
