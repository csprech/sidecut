// How the feet carry a rider who is off the board. Every boot is either planted, and then stays where it is in the snow, or on its way to a spot it has picked:
// where the hips will be when it lands, plus the reach the speed asks for. So starting, stopping, turning on the spot and hills are all made of steps, and nothing slides.
// A cycle runs from one left heel strike to the next. The swinging leg follows hip and knee angles measured on people (walking: Perry, Gait Analysis; running: Novacheck 1998,
// The biomechanics of running), written as the direction and the length of the line from hip to ankle. That way the same step fits any slope, speed or stop.
import { Vector3 } from 'three';
import { clamp, damp, lerp, smooth, wrap } from './util.js';
import { ANKLE, LEGS, HIPW } from './skeleton.js';

const TAU = Math.PI * 2, REACH = LEGS * .993, G = 9.81;
// a smooth line through measured points
function curve(...pts) {
  const n = pts.length, d = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); });
  return x => {
    if (x <= pts[0][0]) return pts[0][1]; if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (x > pts[i + 1][0]) i++;
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], w = x1 - x0, t = (x - x0) / w, s = 1 - t;
    return s * s * (1 + 2 * t) * y0 + t * t * (3 - 2 * t) * y1 + t * s * w * (s * d[i] - t * d[i + 1]);
  };
}
// Through the swing, 0 as the toes leave and 1 as the heel lands. PASS: how far the leg has come forward. It overshoots and comes back to meet the snow.
// FOLD: how much the knee shortens it. Walking folds early and a little, running folds the heel up behind before the thigh comes through.
const PASS = [curve([0, 0], [.26, .19], [.47, .53], [.74, .95], [.92, 1.045], [1, 1]), curve([0, 0], [.14, -.01], [.30, .02], [.45, .24], [.61, .61], [.77, .95], [.92, 1.075], [1, 1])];
const FOLD = [curve([0, 0], [.10, .47], [.27, 1], [.47, .64], [.74, .06], [.88, 0], [1, 0]), curve([0, 0], [.14, .22], [.30, .68], [.45, 1], [.61, .80], [.77, .28], [.92, .02], [1, 0])];
// the ankle against the shin. Snowboard boots leave it about half of its freedom
const FLEX = [curve([0, -.22], [.3, -.05], [.55, .05], [1, .02]), curve([0, -.26], [.3, -.12], [.6, .02], [1, .06])];
// through the stance, 0 as the heel lands and 1 as the toes leave: how far the heel has come up off the snow
const PUSH = [curve([0, 0], [.46, 0], [.62, .07], [.78, .30], [.90, .64], [1, 1]), curve([0, 0], [.38, 0], [.55, .13], [.72, .42], [.88, .80], [1, 1])];
const mix = (c, run, x) => run <= 0 ? c[0](x) : run >= 1 ? c[1](x) : lerp(c[0](x), c[1](x), run);

// The ankle of a boot standing at (x, z). Tipped back it stands on the heel, tipped forward on the ball.
function stand(T, x, z, yaw, roll, sink) {
  const fx = Math.sin(yaw), fz = -Math.cos(yaw), y = T.height(x, z), slope = Math.atan(clamp((T.height(x + fx * .19, z + fz * .19) - T.height(x - fx * .08, z - fz * .08)) / .27, -.95, .95));
  const r = Math.max(-1.25 - slope, roll), pivot = r > 0 ? -.08 : .19, shift = pivot * (1 - Math.cos(r)) - ANKLE * Math.sin(r), rise = ANKLE * Math.cos(r) - pivot * Math.sin(r);
  const dx = shift * Math.cos(slope) - rise * Math.sin(slope), dy = shift * Math.sin(slope) + rise * Math.cos(slope);
  return { a: new Vector3(x + fx * dx, y + dy - sink, z + fz * dx), pitch: slope + r, slope, yaw };
}

// What a walker does at this speed. rate: strides a second. duty: the part of the cycle a boot is down; below a half there is a moment with both in the air
export function stride(speed, run, hill = 0, snow = 0) {
  return { rate: lerp(.87 * Math.pow(Math.max(speed, .06), .42), 1.25 + .036 * speed, run) * (1 + .26 * hill) * (1 - .10 * snow), duty: lerp(.648 - .036 * Math.min(speed, 2.2), .47 - .036 * speed, run) };
}

// A run has more than two footfalls a second. On a slow computer the way between two pictures is walked in shorter pieces, or the boots would lift and land too late.
export function gait(W, T, f, l, heading, dt) {
  const m = W.motion, n = m && !W.air ? Math.min(6, Math.ceil(dt * 62 - .2)) : 1; if (n < 2 || Math.hypot(W.p.x - m.x, W.p.z - m.z) > 7 * dt) return tread(W, T, f, l, heading, dt);
  const end = W.p.clone(), x = m.x, z = m.z, yaw = m.yaw, turn = wrap(heading - yaw), down = [], f1 = f.clone(), l1 = l.clone(); let out;
  for (let i = 1; i <= n; i++) { const k = i / n, a = yaw + turn * k; W.p.x = lerp(x, end.x, k); W.p.z = lerp(z, end.z, k); if (i === n) { W.p.copy(end); f1.copy(f); l1.copy(l); } else { f1.set(Math.sin(a), 0, -Math.cos(a)); l1.set(f1.z, 0, -f1.x); } out = tread(W, T, f1, l1, i === n ? heading : a, dt / n); down.push(...out.down); }
  out.down = down; return out;
}

function tread(W, T, f, l, heading, dt) {
  const p = W.p, c = W.crouch, snow = W.powder, sink = .012 + .09 * snow, tool = W.toolK, H = 1 / Math.max(dt, 1e-4);
  const m = W.motion ||= { x: p.x, z: p.z, yaw: heading, vx: 0, vz: 0, ax: 0, az: 0, ex: 0, ez: 0, speed: 0, turn: 0, drive: 0, run: 0, sag: 0, sagV: 0, dip: 0, dipV: 0, lean: 0, haste: 0, go: false, last: 'L', L: {}, R: {} };
  // Travel is measured after collisions, so pushing into a wall takes no steps.
  let vx = (p.x - m.x) * H, vz = (p.z - m.z) * H; const raw = Math.hypot(vx, vz); if (raw > 7) { vx *= 7 / raw; vz *= 7 / raw; }
  const ox = m.vx, oz = m.vz; m.vx = damp(m.vx, vx, 22, dt); m.vz = damp(m.vz, vz, 22, dt);
  m.ax = damp(m.ax, clamp((m.vx - ox) * H, -12, 12), 12, dt); m.az = damp(m.az, clamp((m.vz - oz) * H, -12, 12), 12, dt);
  m.turn = damp(m.turn, clamp(wrap(heading - m.yaw) * H, -5, 5), 10, dt); m.x = p.x; m.z = p.z; m.yaw = heading;
  const speed = m.speed = Math.hypot(m.vx, m.vz), air = W.air, moving = !air && speed > (m.go ? .10 : .16) && raw > .02;
  m.drive = damp(m.drive, clamp((m.ax * f.x + m.az * f.z) / G, -.6, .6), 9, dt);
  const run = m.run = damp(m.run, smooth(1.95, 2.65, speed), 9, dt), g = W.gait = damp(W.gait, moving ? smooth(.06, .7, speed) : 0, moving ? 10 : 13, dt);
  const ground = air ? p.y : T.height(p.x, p.z), dx = speed > .2 ? m.vx / speed : f.x, dz = speed > .2 ? m.vz / speed : f.z;
  const grade = air ? 0 : clamp((T.height(p.x + dx * .45, p.z + dz * .45) - T.height(p.x - dx * .45, p.z - dz * .45)) / .9, -.9, .9), hill = Math.abs(grade);
  const goX = W.go ? W.go.x : m.vx, goZ = W.go ? W.go.z : m.vz, eager = Math.max(speed, (speed + Math.hypot(goX, goZ)) / 2), lean = m.lean = damp(m.lean, clamp(-(m.ax * l.x + m.az * l.z) / G, -.34, .34), 8, dt);
  m.ex = damp(m.ex, clamp((m.vx - goX) * .055, -.12, .12), 11, dt); m.ez = damp(m.ez, clamp((m.vz - goZ) * .055, -.12, .12), 11, dt); // the extra reach to stop, or the shorter one to get going
  let { rate, duty } = stride(speed, run, hill, snow); rate = Math.max(rate, stride(eager, run, hill, snow).rate); // getting going takes quick steps
  // where the boots belong under somebody who stands. With the shovel they stand wider, one foot ahead
  const wide = .118 + .045 * tool, rest = (k, yaw) => { const s = Math.sin(yaw), q = Math.cos(yaw), w = wide * k, a = .11 * k * tool + .03 * k; return { x: p.x - q * w + s * a, z: p.z - s * w - q * a, yaw: yaw - k * .16 }; };
  const sides = [['L', 1, 0, 'R'], ['R', -1, .5, 'L']], own = o => (W.phase + o) % 1, down = [];
  for (const [s, k] of sides) if (m[s].x === undefined || m[s].up === undefined) Object.assign(m[s], rest(k, heading), { up: false, u: 0, roll: 0, strike: 0 });

  // ---- the clock. It only runs while the rider gets somewhere
  if (moving && !m.go) { // the first step is taken with the foot that is further behind
    m.go = true; const back = s => (m[s].x - p.x) * dx + (m[s].z - p.z) * dz, flying = m.L.up ? 'L' : m.R.up ? 'R' : null, s = flying || (Math.abs(back('L') - back('R')) < .07 ? m.last : back('L') < back('R') ? 'L' : 'R');
    W.phase = (duty + (flying ? m[s].u * (1 - duty) : 0) + (s === 'R' ? .5 : 0)) % 1; for (const [q, , o] of sides) { m[q].at = flying === q ? duty : 0; m[q].ph = own(o); }
  } else if (!moving) m.go = false;
  // With one boot in the air and the other left far behind, or twisted under him, he hurries the step
  let haste = 0; for (const s of ['L', 'R']) if (!m[s].up) haste = Math.max(haste, (Math.hypot(m[s].x - p.x, m[s].z - p.z) - .56 - .10 * run) / .16, (Math.abs(wrap(m[s].yaw - heading)) - .8) / .5); if (m.L.up || m.R.up) rate = Math.max(rate, (1 - duty) / .46); const easy = rate; m.haste = damp(m.haste, clamp(haste), 14, dt); rate *= 1 + 1.6 * m.haste;
  if (m.go) W.phase = (W.phase + Math.min(.2, rate * dt)) % 1;
  const turning = Math.abs(m.turn) * .1;
  for (const [s, k, o, other] of sides) {
    const q = m[s], e = m[other];
    if (air) { q.up = true; q.u = Math.min(q.u, .6); q.air = true; q.new = false; continue; }
    if (q.air) { // down from a drop: both boots meet the snow where they hang
      q.air = false; q.up = false; q.u = 0; q.strike = q.roll = 0; Object.assign(q, rest(k, heading)); down.push(print(q)); continue;
    }
    if (m.go) {
      const ph = own(o), was = q.ph ?? ph; q.ph = ph;
      if (!q.up) {
        // a boot that the body has left too far behind, or turned away from, goes early
        const far = Math.hypot(q.x - p.x, q.z - p.z) > .74 || Math.abs(wrap(q.yaw - heading)) > 1.05;
        if (ph >= duty || far && !e.up && ph > .12) { q.up = true; q.new = true; q.at = ph; q.u = 0; }
      } else { q.u = ph < was - .5 ? 1 : clamp((ph - q.at) / Math.max(.08, 1 - q.at)); if (ph < was - .5) land(q); }
    } else if (q.up) { q.new = false; q.u += dt / (.30 - clamp(turning, 0, .08)); if (q.u >= 1) land(q); }
  }
  if (!m.go && !air && !m.L.up && !m.R.up) { // standing: a boot that is out of place takes a small step, the worse one first
    const off = (s, k) => { const r = rest(k, heading), q = m[s]; return Math.hypot(q.x - r.x, q.z - r.z) + Math.abs(wrap(q.yaw - r.yaw)) * .24; }, a = off('L', 1), b = off('R', -1);
    if (Math.max(a, b) > .125) { const q = m[a > b ? 'L' : 'R']; q.up = true; q.new = true; q.u = 0; }
  }
  function print(q) { return { x: q.x, z: q.z, fx: Math.sin(q.yaw), fz: -Math.cos(q.yaw) }; }
  function land(q) { q.up = false; q.u = 0; q.x = q.tx; q.z = q.tz; q.yaw = q.tyaw; q.strike = q.ps; down.push(print(q)); m.last = q === m.L ? 'R' : 'L'; }

  // ---- where each boot is, or is going
  const feet = {}, wave = Math.sin(TAU * (W.phase + .05)) * g, swing = Math.cos(TAU * W.phase) * g, transfer = Math.sin(TAU * (W.phase - .03)) * g;
  for (const [s, k, o] of sides) {
    const q = m[s]; if (air) continue;
    if (!q.up || q.new) {
      const t = clamp(own(o) / duty), heel = m.go ? q.heel = 1 - smooth(0, lerp(.17, .12, run), t) : (q.strike *= (q.heel ?? 1) * Math.exp(-13 * dt), q.heel = 1);
      q.roll = q.strike * heel - mix(PUSH, run, t) * lerp(.60 + .30 * clamp(speed / 1.6), 1.0, run) * (1 - .35 * clamp(grade)) * g;
      q.pose = stand(T, q.x, q.z, q.yaw, q.roll, sink);
    }
    if (q.up) {
      // Reach ahead by part of the way the body covers while the boot is down. To stop it reaches further, to get going it lands further back.
      const tx = q.tx, tz = q.tz, ty = q.tyaw, left = m.go ? (1 - q.at) * (1 - q.u) / rate : .3 * (1 - q.u), hold = duty / easy, turn = clamp(m.turn * left, -.7, .7), yaw = heading + turn;
      if (m.go) {
        const ahead = hold * lerp(.38, .35, run) * (1 - .22 * clamp(grade) - .30 * clamp(-grade));
        const w = (lerp(.088, .052, run) + .02 * snow + .035 * tool) * k + lean * .34, r = Math.sin(yaw), u = Math.cos(yaw), lx = m.vx + m.ax * left * .8, lz = m.vz + m.az * left * .8; // how fast he will be by then
        let gx = lx * ahead + m.ex, gz = lz * ahead + m.ez; const far = Math.hypot(gx, gz); if (far > .40) { gx *= .40 / far; gz *= .40 / far; }
        q.tx = p.x + (m.vx + lx) / 2 * left + gx - u * w; q.tz = p.z + (m.vz + lz) / 2 * left + gz - r * w; q.tyaw = yaw - k * lerp(.13, .07, run);
      } else { const r = rest(k, heading + clamp(m.turn * .22, -.5, .5)); q.tx = r.x; q.tz = r.z; q.tyaw = r.yaw; }
      // Setting off or stopping with this boot in the air gives it a new place to land. It bends its way over there.
      if (q.new) { q.mx = q.mz = q.my = 0; q.k = m.go ? 1 : 0; } else { if (q.go !== m.go) { q.mx = tx - q.tx; q.mz = tz - q.tz; q.my = wrap(ty - q.tyaw); } const e = Math.exp(-11 * dt); q.mx *= e; q.mz *= e; q.my *= e; q.k = damp(q.k, m.go ? 1 : 0, 14, dt); }
      q.go = m.go; q.tx += q.mx; q.tz += q.mz; q.tyaw += q.my; q.left = left; q.ps ??= 0; q.goal = stand(T, q.tx, q.tz, q.tyaw, q.ps, sink);
    }
  }

  // ---- the hips. Walking vaults over a nearly straight leg and is highest in mid-step. Running sinks into the loaded leg and is highest in the air.
  const ph = W.phase, hw = .902 - .012 * clamp(speed / 1.7) * g + .0195 * g * clamp(speed / 1.6) * Math.cos(2 * TAU * (ph - .31)), hr = .860 + .027 * Math.cos(2 * TAU * (ph - .43));
  if (W.landed) { m.dipV += Math.min(W.landed, 6) * .55; W.landed = 0; } m.dipV += (-m.dip * 150 - m.dipV * 19) * dt; m.dip = clamp(m.dip + m.dipV * dt, -.02, .34); // knees take up a drop
  const want = lerp(hw, hr, run) - .39 * c - .02 * snow - sink - .045 * hill * g - m.dip;
  const fwd = -.012 - .19 * c + (.012 + .03 * run) * g + clamp(m.drive, -.3, .3) * .12 - m.dip * .18, side = transfer * lerp(.024, .010, run) - lean * .24;
  const pelvis = p.clone().addScaledVector(f, fwd).addScaledVector(l, side), yawH = -swing * lerp(.11, .08, run), hf = f.clone().multiplyScalar(Math.cos(yawH)).addScaledVector(l, Math.sin(yawH));
  const list = wave * lerp(.066, .075, run), hipAt = k => new Vector3(pelvis.x + hf.z * HIPW * k, pelvis.y + HIPW * k * Math.sin(list), pelvis.z - hf.x * HIPW * k);
  let room = 9; for (const [s, k] of sides) { // a leg is only so long: on rough or steep ground the hips stay low enough for the lower foot
    const q = m[s]; if (air) break; const a = q.up && !q.new ? q.goal.a : q.pose.a, h = hipAt(k), t = q.up && !q.new ? q.left : 0, d = Math.hypot(h.x + m.vx * t - a.x, h.z + m.vz * t - a.z);
    const y = a.y - ground - (t ? T.height(p.x + m.vx * t, p.z + m.vz * t) - ground : 0) + Math.sqrt(Math.max(.08, REACH * REACH - d * d)) - HIPW * k * Math.sin(list); room = Math.min(room, want - Math.max(0, want - y) * (q.up && !q.new ? smooth(.5, 1, q.u) : 1)); // the spot ahead counts more the closer the boot is to it
  }
  const need = clamp(want - room, 0, .17), K = need > m.sag ? 30 : 5; m.sagV = (m.sagV + (need - m.sag) * K * K * dt) / (1 + 2 * K * dt + K * K * dt * dt); m.sag = Math.max(0, m.sag + m.sagV * dt); m.height = want - m.sag; pelvis.y = W.hy = ground + m.height;

  // ---- the boots, and the leg in the air
  const shinOf = (x, y) => { const d = Math.hypot(x, y); return Math.atan2(x, y) - Math.acos(clamp(d / LEGS)); };
  for (const [s, k] of sides) {
    const q = m[s]; let a, pitch, yaw;
    if (air) { a = hipAt(k).addScaledVector(f, .05 + .05 * k).addScaledVector(l, .03 * k); a.y -= LEGS * .93; q.roll = -.25; pitch = -.25; yaw = heading - k * .12; }
    else if (!q.up) { ({ a, pitch, yaw } = q.pose); }
    else {
      const h = hipAt(k), rel = (v, t) => { const x = v.x - h.x - m.vx * t, z = v.z - h.z - m.vz * t, y = h.y + (t ? T.height(p.x + m.vx * t, p.z + m.vz * t) - ground : 0) - v.y; return [x * f.x + z * f.z, y, x * l.x + z * l.z]; };
      if (q.new) { const [x, y, w] = rel(q.pose.a, 0); q.a0 = Math.atan2(x, y); q.r0 = Math.hypot(x, y); q.w0 = w; q.p0 = q.pose.pitch; q.y0 = q.yaw; q.dy = wrap(q.tyaw - q.yaw); q.d0 = q.p0 - shinOf(x, y) - mix(FLEX, run, 0); q.ps = Math.max(0, q.ps || 0); q.new = false; }
      const u = q.u, [x1, y1, w1] = rel(q.goal.a, q.left), a1 = Math.atan2(x1, y1), r1 = Math.min(REACH, Math.hypot(x1, y1)), e = smooth(0, 1, u), step = Math.abs(a1 - q.a0);
      const th = lerp(q.a0, a1, lerp(e, mix(PASS, run, u), q.k)), fold = lerp(Math.sin(Math.PI * u) * (.02 + .03 * clamp(step * 2)), mix(FOLD, run, u) * lerp(.045 + .06 * clamp(speed / 1.6), .17 + .032 * speed, run), q.k);
      const r = lerp(q.r0, r1, e) - fold * LEGS, w = lerp(q.w0, w1, e) + k * .012 * Math.sin(Math.PI * u) * g; a = h.clone().addScaledVector(f, r * Math.sin(th)).addScaledVector(l, w); a.y -= r * Math.cos(th);
      // the foot hangs from the shin, and turns to the snow as it comes down
      let x = r * Math.sin(th), y = r * Math.cos(th); const free = z => lerp(shinOf(x, z) + mix(FLEX, run, u), -.25, .5 * snow * bump0) + q.d0 * smooth(.42, 0, u), bump0 = smooth(0, .2, u) * smooth(.8, .5, u), slope = q.goal.slope, gy = T.height(a.x, a.z), bump = smooth(0, .22 + .16 * snow, u) * smooth(1, .84, u);
      pitch = free(y); const low = Math.min(.21 * Math.sin(pitch), -.08 * Math.sin(pitch)) - ANKLE * Math.cos(pitch), need = -sink - .012 + bump * (sink + .034 + .07 * snow + .07 * hill), d = need - (a.y + low - gy), up = .5 * (d + Math.sqrt(d * d + 1e-4)) * smooth(0, .12, u) * smooth(1, .93, u);
      a.y += up; y -= up; pitch = free(y); pitch = lerp(pitch, slope + clamp(pitch - slope, -.06, lerp(.34, .20, run)), smooth(.55, .96, u));
      pitch = lerp(slope - .16 * Math.sin(Math.PI * u) + (q.p0 - slope) * smooth(.3, 0, u), pitch, q.k); q.ps = clamp(pitch - slope, -.06, .34) * smooth(.5, .8, u) * q.k;
      if (u > .9) a.lerp(q.goal.a, smooth(.9, 1, u)); q.dy += wrap(q.tyaw - q.y0 - q.dy); yaw = q.y0 + q.dy * smooth(.05, .95, u); /* it keeps turning the way it began */ q.roll = pitch - slope;
    }
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    feet[s] = { a, yaw, toe: new Vector3(fx * Math.cos(pitch), Math.sin(pitch), fz * Math.cos(pitch)), sole: new Vector3(-fx * Math.sin(pitch), Math.cos(pitch), -fz * Math.sin(pitch)) };
  }
  return { pelvis, hf, list, feet, g, run, grade, swing, transfer, turn: m.turn, lean, drive: m.drive, speed, dip: m.dip, down };
}
