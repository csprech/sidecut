// Big mountains: what a body does on steep ground, in deep snow, at speed and off a cliff, on top of the stance for the piste. It only reads the physics; everything here is added to a pose.
// What riders say about it. Drops: roll in at jogging speed and stay low, no big ollie, suck the legs up and stay compact, eyes on the landing, stretch the legs out again to catch it, tail a touch
// first, both legs strong, let the snow do the braking and take a second before the next turn (J. Stentiford and G. Ruf in Whitelines). Steeps: knees bent, up and light before the board comes round, the hand on
// the hill side close to the snow, eyes on the next turn (REI, Sierra Descents). Landings: the back knee and ankle start more bent and go further (McAlpine and others, ISBS 2012)
import { Vector3 as V3 } from 'three';
import { clamp, lerp, smooth, damp, rng } from './util.js';
const G = 9.81, S = new V3(), hs = new Float64Array(44);
// The next place where the snow drops away under a rider who goes on like this: where it is, where the flight ends, how long it lasts, how far down it goes. Null if there is none within two seconds
export function edgeAhead(R) {
  const { p, v, ter } = R, sp = Math.hypot(v.x, v.z); if (sp < 2.5) return null; const dx = v.x / sp, dz = v.z / sp, d = clamp(sp * .075, .45, 1.5), H = i => ter.height(p.x + dx * d * i, p.z + dz * d * i), N = 28; for (let i = 0; i < 44; i++) hs[i] = H(i);
  for (let i = 2; i < N; i++) {
    const m = (hs[i] - hs[i - 2]) / 2; let top = 0; for (let k = 1; k < 15; k++) { const y = hs[i] + m * k - .5 * G * (d * k / sp) ** 2 - hs[i + k]; if (y > top) top = y; if (k === 3 && top < .05) break; } if (top < .55) continue;
    let k = 1; for (; k < 70; k++) if (hs[i] + m * k - .5 * G * (d * k / sp) ** 2 <= H(i + k)) break; const air = d * k / sp; if (air < .5) continue;
    const x = p.x + dx * d * i, z = p.z + dz * d * i, x1 = x + dx * d * k, z1 = z + dz * d * k, y1 = ter.height(x1, z1); return { x, y: hs[i], z, x1, y1, z1, air, fall: hs[i] - y1, rail: false, wild: true };
  } return null;
}
const spring = (s, t, k, z, dt) => { const n = Math.ceil(dt / .008), h = dt / n; for (let i = 0; i < n; i++) { s[1] += ((t - s[0]) * k * k - s[1] * 2 * z * k) * h; s[0] += s[1] * h; } return s[0]; };
export class Steep {
  constructor() { this.v = new V3(); this.rnd = rng(11); this.reset(); }
  reset() {
    this.firstEnd = this.brace = this.landingBias = 0;
    this.on = false; this.pull = this.wind = this.ny = 0; this.slope = 0; this.big = this.soft = this.touch = 0; this.T0 = 0; this.cliff = 0; this.was = false; this.wheel = 0; this.vary = [0, 0, 0]; this.sL = [0, 0]; this.sF = [0, 0]; this.sK = [0, 0]; this.sB = [0, 0]; this.sS = [0, 0]; this.sJ = [0, 0]; this.sQ = [0, 0]; this.e0 = this.l0 = this.quick = this.chop = this.gl = 0; this.due = 2.5;
    // low: hips lower, m. fold: back further over, rad. pull: how hard the snow and wind: how hard the air holds the rider back along the board, m/s2. ahead, raise: arms, rad and degrees. coming: 0-1, about to go over an edge
    // knees: 0-1, how far the legs are pulled up in the air. hand: 0-1, the back hand goes down to the snow. chest: 0-1, how far the back comes up from square to the slope toward upright. calm: 0-1, arms in front and still. sit: hips deeper after a big landing, m. aft: legs leaning toward the end that trails, rad. hole: how deep board and body have gone into soft snow, m
    // hop: the board lifted off the snow while it is brought round, m. reach: 0-1, the hand on the hill side comes down to the snow. slash: 0-1, the board is pushed out sideways. glance: 0-1, a look back up the hill. chop: how fast the legs are working, m/s
    this.hop = this.reach = this.slash = this.glance = 0; this.low = this.fold = this.ahead = this.raise = this.coming = this.knees = this.calm = this.sit = this.aft = this.hole = this.roll = this.hand = this.chest = 0;
  }
  step(R, dt, at, trav, tuck = 0) {
    const rnd = this.rnd, L0 = R.landT ?? 9, { v, f, n, sf } = R, sp = R.speed, air = R.mode === 'air', snow = R.mode === 'ground', pw = sf.powder || 0; if (!this.on || dt <= 0) { this.v.copy(v); this.ny = n.y; this.on = true; }
    // --- which way the body feels heavy: gravity, and whatever holds the board back. Deep snow drags at the feet, so the weight has to stay behind them; a board that runs free leaves the rider square to the slope
    S.copy(v).sub(this.v).divideScalar(Math.max(dt, 1e-3)); S.y += G; this.v.copy(v); const a = S.length(), wd = .0047 * sp * sp, dir = Math.sign(v.dot(f)) || 1; if (snow && a < 45 && R.landT > .12) { const along = S.dot(f); this.wind = damp(this.wind, -dir * wd, 4, dt); this.pull = damp(this.pull, clamp(along + dir * wd, -4.2, 4.2), 3.2, dt); } else { this.pull = damp(this.pull, 0, 3, dt); this.wind = damp(this.wind, 0, 3, dt); }
    this.ny = damp(this.ny, n.y, 3, dt); this.slope = smooth(.90, .77, this.ny); const steep = this.slope, turn = smooth(.18, .6, Math.abs(R.edge)), quiet = 1 - turn; // slope: 0 below 26 degrees, 1 from 40 on
    // --- an edge is coming: lower, hands ready, then over it with hardly any push
    const t = at?.wild ? ((at.x - R.p.x) * v.x + (at.z - R.p.z) * v.z) / Math.max(4, sp * sp) : 9, w = at?.wild ? smooth(.45, .9, at.air) : 0; this.coming = snow ? damp(this.coming, w * smooth(1.25, .5, t) * smooth(-.12, .04, t), 9, dt) : damp(this.coming, 0, 7, dt); const lip = snow ? w * smooth(.17, .02, t) : 0;
    // --- leaving the snow: what kind of a flight is it?
    if (air && !this.was) { this.T0 = R.tLand; this.cliff = smooth(.16, -.10, v.y / Math.max(3, sp)) * smooth(.45, .8, R.tLand); this.vary = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]; this.wheel = rnd() * 6; }
    if (air) this.T0 = Math.max(this.T0, R.airT + R.tLand);
    // Remember which end met the snow before the board slaps flat. Positive
    // means nose first, independent of stance and direction of travel.
    if (!air && this.was) {
      this.firstEnd = snow ? -clamp((R.landPitch ?? R.pit) / .18, -1, 1) : 0;
      this.big = snow ? smooth(.52, 1.0, R.landImpact) * smooth(.5, 1, this.T0) : 0; this.soft = pw * smooth(.3, 1, R.landImpact); this.touch = this.big > .85 ? 1 : this.big > .55 && rnd() < .3 ? .8 : 0; } this.was = air;
    if (air) {
      const V = this.vary, rate = Math.abs(R.L.dot(R.u)) / (R.Is || 2.3), over = Math.sqrt(Math.max(0, R.w.lengthSq() - R.w.dot(R.u) ** 2)), plain = smooth(1.9, 1.1, over) * (1 - R.grabAmt), long = smooth(.55, 1.15, this.T0), C = this.cliff, hump = Math.sin(Math.PI * clamp(R.airT / Math.max(.3, R.airT + R.tLand))), up = smooth(.05 + .03 * V[0], .36 + .07 * V[0], R.airT) * smooth(.18, .50 + .05 * V[1], R.tLand) * lerp(.35 + .75 * hump, 1, C); // off a cliff he stays balled up all the way, over a jump the knees come up to the top of the flight and go down again
      const most = lerp(.42 + .30 * smooth(.35, .6, R.airT), 1, C) * (1 + .35 * tuck) * long * lerp(1, .5, smooth(1.6, 4, rate)) * plain * (1 + lerp(.34, .14, C) * V[1]) * clamp(1.25 - R.crouch * 1.3); this.knees = clamp(Math.min(spring(this.sK, most * up, 13, .9, dt), smooth(.03, .24, R.tLand) * 1.1), 0, 1.15);
      this.calm = damp(this.calm, C * long * plain * smooth(3, 1.4, rate), 7, dt); this.wheel += dt * 5.6; this.roll = this.calm * smooth(.75, 1.5, R.airT) * smooth(.3, .6, R.tLand) * (.6 + .4 * V[2]); // on a long way down the arms begin to paddle
    } else { this.knees = damp(this.knees, 0, 40, dt); this.sK[0] = this.knees; this.sK[1] = 0; this.calm = damp(this.calm, 0, 5, dt); this.roll = damp(this.roll, 0, 9, dt); }
    // --- fast, steep and deep: lower and further over, hands in front
    const fast = smooth(13, 24, sp); this.low = spring(this.sL, snow ? (.095 * fast + .045 * steep * smooth(3, 9, sp) + .025 * pw * smooth(6, 14, sp)) * (1 - .6 * turn) + .085 * this.coming * (1 - .9 * lip) * clamp(1.3 - R.crouch * 1.5) : 0, snow ? 7 : 24, 1, dt);
    this.fold = spring(this.sF, snow ? (.20 * fast + .05 * steep) * (.35 + .65 * quiet) + .16 * this.coming * (1 - .8 * lip) : 0, snow ? 7 : 40, 1, dt); this.ahead = snow ? .22 * Math.max(fast, steep * .6) * quiet + .25 * this.coming : damp(this.ahead, 0, 4, dt); this.raise = snow ? 7 * steep * quiet + 5 * this.coming : damp(this.raise, 0, 4, dt);
    // --- steep turns: light for a moment, knees up, the board comes round under a body that stays where it is, then pressure and the hand on the hill side close to the snow. A slash is the same thing let out sideways: the legs push the
    // board away, the free arm goes up, and as it comes back round the body bobs up
    const e = Math.abs(R.edge); this.quick = damp(this.quick, snow ? Math.abs(R.edge - this.e0) / Math.max(dt, 1e-3) : 0, 14, dt); this.e0 = R.edge; this.chop = damp(this.chop, snow ? Math.abs(R.leg - this.l0) / Math.max(dt, 1e-3) : 0, 7, dt); this.l0 = R.leg;
    this.hop = spring(this.sJ, snow ? .085 * steep * smooth(.62, .15, R.load) * smooth(.8, 2.4, this.quick) * smooth(4, 7, sp) : 0, 24, .9, dt);
    const sl = snow ? smooth(1.8, 4.2, Math.abs(R.slip)) * smooth(.3, .6, e) * smooth(5, 8, sp) * (.3 + .7 * pw) : 0; { const s0 = this.slash; this.slash = damp(this.slash, sl, sl > s0 ? 7 : 10, dt); this.low += spring(this.sQ, .05 * clamp((this.slash - s0) / Math.max(dt, 1e-3) * .4) - .10 * this.slash * this.slash, 9, .5, dt); this.fold -= .16 * this.slash; }
    this.reach = damp(this.reach, snow ? Math.max(.85 * steep * smooth(.42, .72, e), .9 * sl) * smooth(.4, .9, R.load) * smooth(4, 7, sp) : 0, 7, dt);
    // --- on a loaded face a rider keeps an eye on what comes down behind him: a short look over the shoulder every so often, never with something ahead, dropped as soon as there is something to do. R.sluff, if there is any, 0-1: moving snow close behind
    const near = R.sluff || 0, free = snow && sp > 6 && this.quick < .8 && !(R.popT > 0) && R.crouch < .4 && this.coming < .05 && L0 > 1.2 && !(at && !at.wild); if (free) { this.due -= dt * Math.max(near * 2.5, steep * (.25 + .75 * pw)); if (this.due < 0) { this.due = 4 + 5 * rnd(); this.gl = .5 + .25 * rnd(); } } else this.gl = Math.min(this.gl, .06); this.gl = Math.max(0, this.gl - dt); this.glance = damp(this.glance, this.gl > 0 ? 1 : 0, 11, dt);
    // Soften the knees just before contact according to closing speed
    // across the landing plane. A matched slope needs very little bracing.
    const prepare = air && !R.toRail ? smooth(.32, .06, R.tLand) * smooth(.15, .55, R.airT)
      * smooth(1, 7, -R.landV.dot(R.landN)) * (1 - R.grabAmt) : 0;
    this.brace = damp(this.brace, prepare, air ? 19 : 30, dt);

    // The leg spring in the physics already absorbs the impact. Keep the
    // hips low as it extends, without adding a second squat at full flexion.
    const L = L0, B = snow ? this.big : 0;
    const impact = snow ? smooth(.12, .85, R.landImpact) * smooth(.2, .65, this.T0) : 0;
    this.landingBias = impact * this.firstEnd * smooth(0, .075, L) * smooth(.37, .12, L);
    const recover = smooth(.72 + .24 * this.soft, .24, L);
    this.sit = spring(this.sS, impact * (.036 + .065 * B) * smooth(.48, .69, R.leg) * recover, 17, .92, dt);
    const back = (.065 + .14 * this.touch) * (1 - .8 * Math.max(0, this.firstEnd * trav));
    this.aft = spring(this.sB, B * (back * smooth(0, .10, L) * smooth(.48, .20, L) - .045 * smooth(.30, .53, L) * smooth(1.05, .65, L)), 14, .95, dt);
    this.chest = damp(this.chest, snow ? this.big * .52 * smooth(1.4, .5, L) : .42 * this.calm, 9, dt); this.hand = snow ? this.touch * smooth(.04, .15, L) * smooth(.66, .40, L) : 0; // too much: on the tail for a moment, one hand down
    this.hole = snow && L < 1.6 ? .32 * (this.soft || 0) * smooth(0, .12, L) * smooth(1.05, .26, L) : damp(this.hole, 0, 12, dt); return this;
  }
}
