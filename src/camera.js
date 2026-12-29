// Cameras: physical follow-cam behaviour (weight, lag, terrain avoidance), replay orbit and the editor's free camera.
import { parkContact } from './solid.js';
import { Vector3 as V3 } from 'three';
import { clamp, lerp, damp, smooth, wrap, noise } from './util.js'; import { Jolt } from './jolt.js';
export const VIEWS = [
  { name: 'Follow', d: 2.75, h: .95, low: .70, fov: 62, side: .40, w: 1 }, // far enough to the side that the rider does not cover up where he is going
  { name: 'Filmer', d: 2.05, h: .42, low: .34, fov: 84, side: .85, w: 1.15 },
  { name: 'Wide', d: 7, h: 2.1, low: 1.7, fov: 54, side: 0, w: .7 },
  { name: 'Helmet', fov: 92 },
  { name: 'Drone', d: 9.5, h: 4.6, low: 4.2, fov: 40, side: 2.4, w: .45, fly: true },
];
const a = new V3(), b = new V3(), c = new V3(), UP = new V3(0, 1, 0);
// a spring without overshoot, solved exactly so it behaves the same at any frame rate: x and its speed v go to `to`, which itself moves at tv
const spring = (x, v, to, tv, w, dt) => { const e = x - to + tv * dt, u = v - tv, q = (u + w * e) * dt, k = Math.exp(-w * dt); return [to + (e + q) * k, tv + (u - w * q) * k]; };
// Whoever has asked the system for less motion gets none here either, until they set it themselves
const calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null, REST = { shake: 0, roll: 0 }; export const quiet = c => !!calm?.matches && !c.own;
export const CAMERA = { shake: 1, roll: 1, dist: 1, height: 0 }; // what the camera settings start at
// the next lip in front of a rider: seconds until he is there, how high it is, or null. wide: how far off his line it may be, per metre still to go, for somebody who is still turning toward it; off says by how much he would miss it now
export function nextLip(T, p, v, wide = 0) {
  const s = Math.hypot(v.x, v.z); if (s < 2.5) return null; const dx = v.x / s, dz = v.z / s; let best = null; const seen = new Set();
  for (const k of [0, 18, 38, 56]) for (const o of T.near(p.x + dx * k, p.z + dz * k) || []) { if (seen.has(o) || !o.d.lip) continue; seen.add(o); const l = o.d.lip(o.p), x = p.x - o.x, z = p.z - o.z, u = x * o.c + z * o.s, d = l.v - (x * o.s - z * o.c), go = dx * o.s - dz * o.c, side = dx * o.c + dz * o.s, half = (o.p.w || 4) / 2, at = u + side / go * d, off = Math.max(0, Math.abs(at) - half - .8); if (go < .75 || d < -.3 || d > s * 3.6 || off > wide * d) continue; const t = d / (s * go), k = t + off * .4; if (!best || k < best.k) { const w = o.world(clamp(at, -half, half), l.v); best = { t, h: l.h, o, x: w[0], z: w[1], off, k }; } } return best;
}
// the rail in front of a rider or under him: seconds until he is there, 0 on it, and the place where it lets him go
export function railAhead(T, p, v) {
  const s = Math.hypot(v.x, v.z); if (s < 2) return null; const dx = v.x / s, dz = v.z / s; let best = null; const seen = new Set();
  for (const k of [0, 14, 30, 46]) for (const o of T.near(p.x + dx * k, p.z + dz * k) || []) { if (seen.has(o) || !o.rails?.length) continue; seen.add(o); for (const R of o.rails) {
    const P = R.pts, n = P.length - 1, way = (P[n][0] - P[0][0]) * dx + (P[n][2] - P[0][2]) * dz > 0, A = way ? P[0] : P[n], B = way ? P[n] : P[0], C = way ? P[n - 1] : P[1], go = (A[0] - p.x) * dx + (A[2] - p.z) * dz; if ((B[0] - p.x) * dx + (B[2] - p.z) * dz < .1 || go > s * 3.4) continue;
    if (go > 0) { if (Math.abs((A[0] - p.x) * dz - (A[2] - p.z) * dx) > 1.2 + go * .05) continue; } else { let m = 9; for (let i = 1; i <= n; i++) { const a = P[i - 1], b = P[i], x = b[0] - a[0], z = b[2] - a[2], t = clamp(((p.x - a[0]) * x + (p.z - a[2]) * z) / (x * x + z * z || 1)); m = Math.min(m, Math.hypot(a[0] + x * t - p.x, a[2] + z * t - p.z)); } if (m > R.r + .7 || p.y < Math.min(A[1], B[1]) - .3) continue; }
    const t = Math.max(0, go) / s; if (!best || t < best.t) { const l = Math.hypot(B[0] - C[0], B[2] - C[2]) || 1; best = { t, x: B[0] + (B[0] - C[0]) / l * 2.2, y: B[1] - .4, z: B[2] + (B[2] - C[2]) / l * 2.2 }; }
  } } return best;
}
// The follow camera is somebody riding behind you with a wide lens in the hand. The body has weight: it is pulled to its place by springs and never sits on a rail, so it swings a little wide in turns, sinks into the knees before a jump and when it lands, and flies along over the big ones. The hands turn the lens separately.
export class FollowCam {
  constructor(cam) { this.cam = cam; this.view = 0; this.set = { ...CAMERA }; this.fovK = 1; this.dir = new V3(0, 0, -1); this.pos = new V3(); this.vel = new V3(); this.rv = new V3(); this.was = new V3(); this.up = new V3(0, 1, 0); this.look = new V3(); this.landAt = new V3(); this.fov = 60; this.t = Math.random() * 90; this.snap = true; this.jolt = new Jolt(); this.begin(); }
  begin() { this.jolt.reset(); this.show = this.tilt = this.om = this.lift = this.air = this.low = this.sd = this.dodge = this.yv = this.pv = this.yt = this.pt = this.yaw0 = this.pit0 = this.airT = this.tl = this.big = this.rough = this.side = 0; this.lip = this.bar = null; this.n = 0; }
  // S: {c, v, camF, mode, airH, hang, speed, headP, headF, headU, sideK, far, wall}, and if known bal: lean on a rail, grain: how rough the snow is, heli: where one hangs
  update(S, T, dt, orbit = 0) {
    const V = VIEWS[this.view] || VIEWS[0], O = quiet(this.set) ? Object.assign(this.rest ||= {}, this.set, REST) : this.set, cut = this.snap; if (V.name === 'Helmet') return this.helmet(S, V, dt); if (cut) this.begin(); this.t += dt; this.n++; dt = Math.min(dt, .1); const dd = Math.max(dt, 1e-4), v = S.v, air = S.mode === 'air', rail = S.mode === 'rail', sp = Math.hypot(v.x, v.z), far = (S.far || 1) * O.dist, P = this.pos, W = this.vel, D = this.dir;
    // where the ride is going: the heading follows with a lag, and the turn rate is what the operator leans into
    { const o = cut ? 0 : clamp((this.was.x * S.camF.z - this.was.z * S.camF.x) / dd, -1.8, 1.8); this.om = damp(this.om, air ? 0 : o, air ? 4.5 : 2.6, dt); this.was.copy(S.camF); D.lerp(S.camF, cut ? 1 : 1 - Math.exp(-(air ? 1.5 : lerp(2.2, 4.4, clamp(sp / 12))) * dt)).setY(0).normalize(); }
    // what is coming: the lip ahead, and in the air the place to land
    if (air) { if (!this.airT || this.n % 6 === 0) this.fall(S, T); else this.tl -= dt; this.airT += dt; this.lip = null; } else { this.airT = 0; if (this.n % 8 === 1) this.lip = nextLip(T, S.c, v, .14); else if (this.lip) this.lip.t -= dt; }
    if (!V.fly && (this.n % 6 === 2 || cut)) this.bar = railAhead(T, S.c, v); else if (this.bar) this.bar.t -= dt;
    const L = this.lip, B = this.bar, big = air ? smooth(.55, 1.5, this.airT + this.tl) : 0, sink = L && !L.off ? smooth(1.7, .55, L.t) * smooth(.4, 1.3, L.h) : 0; this.big = air ? big : damp(this.big, 0, 3, dt); this.air = damp(this.air, air ? big : 0, air ? 7 : 3.2, dt); this.low = damp(this.low, air && this.airT < .5 ? this.low : sink, sink > this.low ? 5 : 2.2, dt);
    // the wide lens opens a little with speed while the operator closes in, so the rider keeps his size
    const open = smooth(5, 32, S.speed), f = clamp((V.fov + open * (V.fly ? 4 : 11) + (air ? big * 3 : 0)) * this.fovK, 24, 118), near = Math.pow(Math.tan(V.fov * this.fovK * .00873) / Math.tan(f * .00873), .75), dist = V.d * far * near * (1 + this.air * (V.fly ? .1 : .24));
    a.copy(D); if (orbit) a.applyAxisAngle(UP, orbit); const rx = -a.z, rz = a.x, open1 = S.sideK ?? 1; { const to = Math.max(B ? .5 * smooth(3.4, 2.4, B.t) + .5 * smooth(1.9, .8, B.t) : 0, rail ? .8 : 0, L ? smooth(3.6, 2.4, L.t) * .42 : 0); this.show = damp(this.show, to, to > this.show ? 3.6 : 1.7, dt); } /* he steps to the side in time, or you would cover up the very thing you are riding to */ { const to = V.fly ? 0 : Math.max(this.air * 1.05, this.show * .85) * (V.side > .5 ? .25 : 1); this.sd = damp(this.sd, to, air ? 3.4 : to > this.sd ? 4.2 : 1.6, dt); } const side = (V.side + this.sd) * open1 * far + this.dodge;
    // On a scaffold the ground behind the camera is several metres below
    // the rider. Start above the rear rail and ease down as the deck clears.
    // Keep the lens inside the side rails even on the outermost start lines.
    const ground = T.height(S.c.x, S.c.z);
    const ramp = T.hit?.f?.t === 'dropin' ? T.hit : null;
    const along = (x, z) => (x - ramp.x) * ramp.s - (z - ramp.z) * ramp.c;
    const launch = ramp ? .65 * dist * smooth(dist + 5, 2, along(S.c.x, S.c.z)) : 0;
    // the place to be: behind on the snow with the lens at hip height, or flying along
    const dy = cut ? launch : P.y - S.c.y, back = Math.sqrt(Math.max(.35 * dist * dist, dist * dist - dy * dy - (V.side > .5 ? 0 : side * side * .8))) /* a step to the side is no step back */;
    let tx = S.c.x - a.x * back + rx * side, tz = S.c.z - a.z * back + rz * side;
    if (ramp) {
      const u = (tx - ramp.x) * ramp.c + (tz - ramp.z) * ramp.s, edge = ramp.p.w * .5 - .18;
      const shift = clamp(u, -edge, edge) - u;
      tx += ramp.c * shift;
      tz += ramp.s * shift;
    }
    const hx = cut ? tx : P.x, hz = cut ? tz : P.z;
    // Ignore the vertical back of the scaffold when predicting camera velocity.
    const H = (x, z) => ramp && along(x, z) < 0 ? T.ground(ramp.x, ramp.z) + ramp.p.h : T.height(x, z);
    const g0 = (H(hx, hz) * 2 + H(hx + a.x * .9, hz + a.z * .9) + H(hx - a.x * .6, hz - a.z * .6)) / 4, g1 = (H(hx + W.x * .12, hz + W.z * .12) - H(hx, hz)) / .12, h = lerp(V.h, V.low, this.low) * (S.far || 1) + O.height; let yg = g0 + h;
    if (launch > 0) yg = Math.max(yg, S.c.y + launch);
    // A low, offset lens can sit beside the narrow snow takeoff while
    // the board climbs it. Follow the rider up the bank in that case.
    if (T.spec?.base?.spot) yg = Math.max(yg, S.c.y - .06);
    if (rail) yg = Math.max(yg, S.c.y - .16 + O.height); if (!V.fly) yg = Math.max(yg, S.c.y - dist * .48); /* up a pipe wall he climbs after you */
    const p = air ? clamp(this.airT / Math.max(.3, this.airT + this.tl)) : 1, fall = air && !V.fly && !S.wall ? S.c.y - this.landAt.y : 0, over = fall > 4 ? Math.sin(clamp(Math.atan2(fall, Math.max(1, Math.hypot(this.landAt.x - S.c.x, this.landAt.z - S.c.z))) - .40, 0, .80)) * smooth(4, 12, fall) * dist : 0 /* off a cliff the way goes down and not out: he stays above you, and past you there is the place to land */, ya = S.c.y + (V.fly ? V.h * .8 : S.wall ? -.55 : Math.max(over, lerp(.1, 1.4, smooth(0, .62, p)) * far)) + O.height * .5, k = this.air * (S.wall ? .6 : 1), ty = lerp(yg, ya, k), tvy = lerp(clamp(g1, -14, 14), v.y, k);
    if (cut) { P.set(tx, ty, tz); W.set(v.x, tvy, v.z); this.rv.set(v.x, 0, v.z); } else {
      // speed: he is a little late to notice when you speed up, quicker when you brake
      const slow = sp < Math.hypot(this.rv.x, this.rv.z) ? 14 : 5.5; this.rv.x = damp(this.rv.x, v.x, slow, dt); this.rv.z = damp(this.rv.z, v.z, slow, dt);
      const R = this.rv, w1 = 5.2 * V.w, w2 = (air ? 2.6 : 3.6) * V.w, ex = P.x - tx, ez = P.z - tz; let [e1, v1] = spring(ex * a.x + ez * a.z, W.x * a.x + W.z * a.z, 0, R.x * a.x + R.z * a.z, w1, dt), [e2, v2] = spring(ex * rx + ez * rz, W.x * rx + W.z * rz, 0, R.x * rx + R.z * rz, w2, dt);
      const reach = dist * .42; e2 = clamp(e2, -reach, reach); e1 = clamp(e1, -dist * .5, dist * .3); P.x = tx + a.x * e1 + rx * e2; P.z = tz + a.z * e1 + rz * e2; W.x = a.x * v1 + rx * v2; W.z = a.z * v1 + rz * v2;
      const y0 = W.y; [P.y, W.y] = spring(P.y, W.y, ty, tvy, lerp(7.5, 5, k) * Math.max(.6, V.w), dt); this.rough = damp(this.rough, Math.min(30, Math.abs(W.y - y0) / dd), 2, dt);
      { const x = P.x - S.c.x, z = P.z - S.c.z, m = Math.hypot(x, P.y - S.c.y, z), lim = dist * .62; if (m < lim) { const q = Math.hypot(x, z) || 1, s = (lim - m); P.x += x / q * s; P.z += z / q * s; } } // never into the rider
    }
    this.trees(S, T, dt, rx, rz, cut);
    parkContact(T, P, .55, this.vel);
    // the lens stays out of the snow, and high enough to see the rider over a roll or a lip
    let up = 0; const y = H(P.x, P.z), ry = Math.max(S.c.y + .1, air ? -1e9 : ground + .6) /* down in the snow after a drop his head is what you see */; for (const q of [.25, .5, .75]) { const need = H(lerp(P.x, S.c.x, q), lerp(P.z, S.c.z, q)) + .16 - lerp(P.y, ry, q); if (need > 0) up = Math.max(up, need / (1 - q)); } this.lift = cut ? up : damp(this.lift, Math.min(up, 2.4), up > this.lift ? 9 : 2.6, dt); if (P.y < y + .30) { P.y = y + .30; W.y = Math.max(W.y, clamp(g1, -14, 14)); }
    // the ground gives him a knock too, from where it happened, and what trembles or is rough comes up through it. The hands themselves hardly move
    const t = this.t, live = O.shake * (V.fly ? .25 : 1), J = this.jolt.step(dt, this.jolt.sense(T, S.c, S.heli, dt), air ? 0 : S.grain || 0, S.speed), hand = live * (air ? .55 : 1) * (.0009 + .0018 * smooth(4, 26, S.speed) + .0022 * smooth(3, 22, this.rough)), cam = this.cam, C = cam.position; C.set(P.x + noise(t * .8, 3.1) * hand * 6, Math.max(P.y + this.lift, y + .24) + noise(t * 1.1, 9.7) * hand * 4, P.z);
    // hands: hold the rider where he belongs in the picture, a little below the middle on the snow, above it in the air so that the landing shows
    const wx = S.c.x - C.x, wz = S.c.z - C.z, wd = Math.max(.3, Math.hypot(wx, wz)), tan = Math.tan(this.fov * .00873 || .6), spot = lerp(V.fly ? 0 : -.10 + .17 * this.low, S.wall ? .1 : lerp(0, .24, smooth(.05, .5, p)), this.air); let pit = Math.atan2(S.c.y - C.y, wd) - Math.atan(spot * tan), yaw = Math.atan2(wx, -wz) + this.om * (V.fly ? 0 : .085) - (V.side + this.sd) * open1 * (V.side > .5 ? -.10 : -.035);
    if (air && !S.wall) { const lx = this.landAt.x - C.x, lz = this.landAt.z - C.z, m = Math.hypot(lx, lz); if (m > 1.5) { yaw += clamp(wrap(Math.atan2(lx, -lz) - yaw) * .3, -.16, .16) * this.air; const want = Math.atan2(this.landAt.y - .8 - C.y, m) + Math.atan(.68 * tan), low = Math.atan2(S.c.y - C.y, wd) - Math.atan(.5 * tan); if (want < pit) pit = lerp(pit, Math.max(low, want), smooth(.2, .5, this.airT + this.tl)); } } // turn a little toward the landing, and tip the lens down until it shows
    if (this.show > .02 && !V.fly && !air) { const e = B || L; if (e) { yaw += clamp(wrap(Math.atan2(e.x - C.x, C.z - e.z) - yaw) * .3, -.13, .13) * this.show; if (e === B) { const want = Math.atan2(e.y - C.y, Math.max(1, Math.hypot(e.x - C.x, e.z - C.z))) + Math.atan(.80 * tan); if (want < pit) pit = lerp(pit, Math.max(want, Math.atan2(S.c.y - C.y, wd) - Math.atan(.34 * tan)), this.show); } } } // and toward the end of the rail, or the lip: the rider goes to one side of the picture and has room in front of him
    const yaw1 = yaw; if (cut) { this.yaw = yaw; this.pitch = pit; } else { /* the hands know how fast he is moving across the picture, so they do not trail behind */ const ff = 1 - Math.exp(-14 * dt); const rate = d => Math.abs(d) > 4 ? 0 : clamp(d, -2, 2); this.yt += (rate(wrap(yaw - this.yaw0) / dd) * .55 - this.yt) * ff; this.pt += (rate((pit - this.pit0) / dd) * .7 - this.pt) * ff; const q = Math.max(.6, V.w); yaw = this.yaw + wrap(yaw - this.yaw); [this.yaw, this.yv] = spring(this.yaw, this.yv, yaw, this.yt, 8.5 * q, dt); [this.pitch, this.pv] = spring(this.pitch, this.pv, pit, this.pt, (air ? 8.5 : 7) * q, dt); if (Math.abs(this.yaw) > 20) this.yaw = wrap(this.yaw); } this.yaw0 = yaw1; this.pit0 = pit; { const hp = S.headP, top = (hp ? Math.atan2(hp.y + .2 - C.y, Math.max(.4, Math.hypot(hp.x - C.x, hp.z - C.z))) : Math.atan2(S.c.y + 1 - C.y, wd)) - Math.atan(.94 * tan); if (this.pitch < top && top < 1.2) { this.pitch = top; this.pv = Math.max(this.pv, 0); } } /* never cut off the head */ this.pitch = clamp(this.pitch, -1.35, 1.1);
    this.tilt = damp(this.tilt, rail ? clamp(S.bal || 0, -1, 1) : 0, 6, dt); /* on a rail he leans with you, by a hair */ const yy = this.yaw + J.w * live + noise(t * .9, 21.3) * hand * 1.4, pp = this.pitch + J.p * live + noise(t * 1.25, 40.2) * hand * 1.2, lean = -(Math.tanh(this.om * Math.min(sp, 16) / 9) * .040 + this.tilt * .021) * O.roll + J.r * live + noise(t * .55, 60.8) * hand * 2 * (1 - .8 * this.air), cp = Math.cos(pp);
    C.x += (rx * J.x + a.x * J.z) * live; C.z += (rz * J.x + a.z * J.z) * live; C.y = Math.max(C.y + J.y * live, y + .24); // he aims from where he stood: a knock is not put right before it is over
    this.look.set(C.x + Math.sin(yy) * cp * 4, C.y + Math.sin(pp) * 4, C.z - Math.cos(yy) * cp * 4); cam.up.copy(UP); cam.lookAt(this.look); cam.rotateZ(lean); this.setFov(f / this.fovK, dt, open > this.wide ? 1.1 : 1.8); this.wide = open; this.snap = false;
  }
  // through the rider's own eyes
  helmet(S, V, dt) { const cam = this.cam, n = this.snap; this.up.lerp(S.headU, n ? 1 : 1 - Math.exp(-14 * dt)).normalize(); this.look.lerp(S.headF, n ? 1 : 1 - Math.exp(-12 * dt)).normalize(); cam.position.copy(S.headP).addScaledVector(this.look, .16); cam.up.copy(this.up); cam.lookAt(a.copy(cam.position).add(this.look)); this.setFov(V.fov, dt); cam.up.copy(UP); this.snap = false; this.pos.copy(cam.position); }
  // where this flight comes down, as the operator would judge it: a plain throw
  fall(S, T) { const v = S.v, p = S.c; let t = 0, y = p.y; while (t < 5) { t += .08; y = p.y + v.y * t - 4.905 * t * t; if (y < T.height(p.x + v.x * t, p.z + v.z * t) + .8 && (v.y - 9.81 * t < 0)) break; } this.tl = t; this.landAt.set(p.x + v.x * t, y, p.z + v.z * t); }
  // trees: look three quarters of a second ahead, pick the side that is already nearer, and never let a trunk come between
  trees(S, T, dt, rx, rz, cut) {
    if (!T.treesNear) return; const P = this.pos, W = this.vel; let push = 0; const see = (x, z, k, far) => T.treesNear(x, z, e => { const dx = x - e.x, dz = z - e.z, r = Math.min(2.1, .35 + e.s * .13) * far, m = Math.hypot(dx, dz); if (m > r || P.y > e.y + e.s) return; const s = dx * rx + dz * rz, q = Math.abs(s) > .12 ? Math.sign(s) : Math.sign(this.dodge) || 1; push += q * (1 - m / r) * k; });
    for (const t of [0, .3, .65]) see(P.x + W.x * t, P.z + W.z * t, 1.5, 1); for (const q of [.3, .6]) see(lerp(P.x, S.c.x, q), lerp(P.z, S.c.z, q), 1.8, .5);
    this.dodge = cut ? 0 : damp(this.dodge, clamp(push, -1.9, 1.9), Math.abs(push) > Math.abs(this.dodge) ? 6 : 1.6, dt); T.treesNear(P.x, P.z, e => { const dx = P.x - e.x, dz = P.z - e.z, m = Math.hypot(dx, dz), r = .42 + e.s * .02; if (m < r && P.y < e.y + e.s) { const s = m > .02 ? 1 / m : 0; P.x = e.x + (s ? dx * s : rx) * r; P.z = e.z + (s ? dz * s : rz) * r; } });
  }
  hit(v) { this.event({ type: 'land', impact: Math.max(0, v), air: 1 }); } // the ground stops the rider, then the camera
  // What happened, told to whoever holds the camera: where it was, which way it pushes, how hard. x: to the right in the picture, y: up, z: forward
  event(e, R) {
    const J = this.jolt, P = this.pos, D = this.dir, at = e.x !== undefined ? { x: e.x, y: R?.p.y, z: e.z } : R?.p, v = e.v || 0, right = (x, z) => z * D.x - x * D.z, ahead = (x, z) => x * D.x + z * D.z;
    if (e.type === 'land') { if (!(e.air > .2)) return; const k = Math.min(11, e.impact || 0) * (1 - .5 * clamp(e.hole || 0)) /* deep snow takes its time */; J.hit(at, P, { y: -.24 * k, p: -.044 * k, r: .10 * clamp((e.side || 0) / 20, -1, 1) * clamp(k / 5) }); }
    else if (e.type === 'railOn') { const h = e.hit || 0, c = e.clip || 0, s = Math.sign(R?.rl || 0), k = s * (.35 * Math.min(1, Math.abs(R?.rl || 0) / .12) + 1.7 * c), x = R?.latx || 0, z = R?.latz || 0; J.hit(at, P, { y: -.36 * h, p: -.062 * h, x: right(x, z) * k, z: ahead(x, z) * k - 1.5 * c, r: -right(x, z) * k * .22 }); } // steel on one side of the board pushes to the other
    else if (e.type === 'clank') { if (v < 1.2) return; if (e.dx === undefined) J.hit(at, P, { y: -.22 * v, p: -.034 * v }); else { const x = right(e.dx, e.dz), z = ahead(e.dx, e.dz); J.hit(at, P, { x: x * .42 * v, z: z * .30 * v, y: -.06 * v, r: -x * .085 * v, w: x * .05 * v, p: z < 0 ? -.03 * v : 0 }); } }
    else if (e.type === 'pop') J.hit(null, null, { z: -.62 * v, y: -.10 * v }); // he is off, and the camera has to catch up
    else if (e.type === 'slab') J.hit(at, P, { y: -2.4 * clamp(.5 + (e.crown || 0)), p: -.5, r: right(e.x - P.x, e.z - P.z) > 0 ? .25 : -.25 }, 60, 160);
    else if (e.type === 'whumpf' || e.type === 'cracks') J.hit(at, P, { y: e.type === 'cracks' ? -.6 : -1.3, p: e.type === 'cracks' ? -.1 : -.22 }, 40, 160);
    else if (e.type === 'bail') J.hit(at, P, { y: -1.5, p: -.30, z: .8 });
  }
  setFov(f, dt, k = 3) { f = clamp(f * this.fovK, 24, 118); this.fov = this.snap ? f : damp(this.fov, f, k, dt); if (Math.abs(this.cam.fov - this.fov) > .01) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); } }
}
export class WalkCam { // on foot: you turn it, it drifts in behind you while you walk
  constructor(cam) { this.cam = cam; this.yaw = 0; this.pitch = -.2; this.d = 3.6; this.at = new V3(); this.snap = true; this.fovK = 1; this.free = 0; }
  turn(x, y) { this.yaw += x; this.pitch = clamp(this.pitch + y, -1.25, .55); this.free = 1.6; }
  update(p, W, T, dt) {
    const n = this.snap; this.snap = false; this.free -= dt; if (W.speed > .5 && this.free < 0) this.yaw += wrap(W.yaw - this.yaw) * (1 - Math.exp(-.9 * clamp(W.speed / 3) * dt)); this.d = n ? (W.tool ? 4.7 : 3.7) : damp(this.d, W.tool ? 4.7 : 3.7, 3, dt); a.copy(p); a.y += W.tool ? .95 : 1.25; if (n) this.at.copy(a); else { this.at.x = damp(this.at.x, a.x, 16, dt); this.at.y = damp(this.at.y, a.y, 7, dt); this.at.z = damp(this.at.z, a.z, 16, dt); }
    const cp = Math.cos(this.pitch), sd = this.sd = n ? (W.tool ? .95 : .38) : damp(this.sd, W.tool ? .95 : .38, 4, dt), sx = -Math.cos(this.yaw) * sd, sz = -Math.sin(this.yaw) * sd; b.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp); let d = this.d, up = 0; c.copy(this.at).addScaledVector(b, -d); c.x -= sx; c.z -= sz; for (const f of [.35, .6, .8, 1]) { const y = lerp(this.at.y, c.y, f), g = T.height(lerp(this.at.x, c.x, f), lerp(this.at.z, c.z, f)) + .35 - y; if (g > 0) up = Math.max(up, g / f); } this.up = n ? up : damp(this.up || 0, up, up > (this.up || 0) ? 14 : 4, dt); c.y += this.up; c.y = Math.max(c.y, T.height(c.x, c.z) + .28);
    parkContact(T, c, .5);
    const cam = this.cam; cam.position.copy(c); cam.up.copy(UP); cam.lookAt(a.copy(this.at).addScaledVector(b, 2.4 + (sd - .38) * 4)); const f = 58 * this.fovK; cam.fov = n ? f : damp(cam.fov, f, 5, dt); cam.updateProjectionMatrix();
  }
}
export class FreeCam {
  constructor(cam) { this.cam = cam; this.p = new V3(); this.yaw = 0; this.pitch = -.35; this.v = new V3(); }
  from(cam) { this.p.copy(cam.position); cam.getWorldDirection(a); this.yaw = Math.atan2(a.x, -a.z); this.pitch = Math.asin(clamp(a.y, -1, 1)); this.v.set(0, 0, 0); }
  dir(o = a) { return o.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }
  move(f, r, u, spd, dt, T, min = .8) { const d = this.dir(new V3()), s = new V3(Math.cos(this.yaw), 0, Math.sin(this.yaw)); b.set(0, 0, 0).addScaledVector(d, f).addScaledVector(s, r); b.y += u; b.multiplyScalar(spd); this.v.lerp(b, 1 - Math.exp(-9 * dt)); this.p.addScaledVector(this.v, dt); this.p.x = clamp(this.p.x, (T.ox || 0) - 900, (T.ox || 0) + 900); this.p.z = clamp(this.p.z, (T.oz || 0) - 1400, (T.oz || 0) + 1500); this.p.y = Math.max(this.p.y, T.height(this.p.x, this.p.z) + min); }
  turn(dx, dy) { this.yaw += dx; this.pitch = clamp(this.pitch + dy, -1.5, 1.35); }
  apply(fov = 60, dt = .016) { const c = this.cam; c.position.copy(this.p); c.up.copy(UP); c.lookAt(b.copy(this.p).add(this.dir())); if (Math.abs(c.fov - fov) > .05) { c.fov = damp(c.fov, fov, 8, dt); c.updateProjectionMatrix(); } }
}
