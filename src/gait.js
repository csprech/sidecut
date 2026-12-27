// A cycle runs from one left heel strike to the next. Travel is measured after
// collisions so pushing into a wall doesn't keep stamping the same spot.
import { Vector3 } from 'three';
import { clamp, damp, lerp, smooth, wrap } from './util.js';
import { ANKLE, LEGS, HIPW } from './skeleton.js';

export function gait(W, T, f, l, heading, dt) {
  const p = W.p, c = W.crouch, snow = W.powder;
  const m = W.motion ||= { x: p.x, z: p.z, yaw: heading, speed: 0, turn: 0, drive: 0, L: {}, R: {} };
  const dist = Math.hypot(p.x - m.x, p.z - m.z), speed = Math.min(5, dist / Math.max(dt, .0001));
  m.drive = damp(m.drive, clamp((speed - m.speed) / Math.max(dt, .001) / 10, -1, 1), 7, dt);
  m.turn = damp(m.turn, clamp(wrap(heading - m.yaw) / Math.max(dt, .001), -4, 4), 10, dt);
  m.x = p.x; m.z = p.z; m.yaw = heading; m.speed = speed;
  const g = W.gait = damp(W.gait, W.air ? 0 : smooth(.04, .62, speed), 13, dt);
  const run = m.run = damp(m.run || 0, smooth(2.05, 3.65, speed), 13, dt);
  const ground = W.air ? p.y : T.height(p.x, p.z);
  const grade = W.air ? 0 : clamp((T.height(p.x + f.x * .42, p.z + f.z * .42) - T.height(p.x - f.x * .42, p.z - f.z * .42)) / .84, -.85, .85);
  const hill = Math.abs(grade), pace = clamp(speed / 2);
  const step = lerp(.29 + .39 * pace, .88 + .102 * speed, run) * (1 - .14 * snow - .32 * hill);
  const cycle = 2 * step, stance = lerp(.57, .305, run), old = W.phase;
  if (!W.air) W.phase = (old + Math.min(.24, dist / cycle)) % 1;
  const angle = W.phase * Math.PI * 2, swing = Math.cos(angle + .28 * run) * g;
  const transfer = Math.sin(angle + .48 * run) * g;
  const feet = {}, down = [];
  for (const [s, k, offset] of [['L', 1, 0], ['R', -1, .5]]) {
    const ph = (W.phase + offset) % 1, strike = ph < (old + offset) % 1;
    const u = clamp((ph - stance) / (1 - stance)), pass = smooth(0, 1, u);
    // Move the sole a whole cycle in world space during recovery. Its
    // velocity goes to zero at both ends. Reach less far down a slope.
    const reach = stance * (.425 - .04 * run + .40 * grade);
    const along = cycle * (reach - ph + pass) * g + c * .12 * k;
    const width = .112 + .10 * c + .03 * W.toolK - (.025 + .022 * run) * g;
    let x = p.x + l.x * width * k + f.x * along, z = p.z + l.z * width * k + f.z * along;
    let yaw = heading - k * (.115 - .06 * run);
    const a = m[s];
    if (strike || a.x === undefined) {
      a.x = x; a.z = z; a.yaw = yaw;
      if (strike && g > .45 && !W.air) down.push({ x, z, fx: Math.sin(yaw), fz: -Math.cos(yaw) });
    }
    // Keep the footprint fixed through support. Release it on a pivot or
    // stop, and blend the last correction out as the boot leaves the snow.
    const ax = a.x + f.x * cycle * pass * g, az = a.z + f.z * cycle * pass * g;
    const lock = smooth(.4, .96, g) * smooth(.24, .06, Math.hypot(x - ax, z - az)) * (1 - smooth(0, .45, u));
    x = lerp(x, ax, lock); z = lerp(z, az, lock); yaw += wrap(a.yaw - yaw) * lock;
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    const y = W.air ? p.y : clamp(T.height(x, z), ground - .43, ground + .43);
    const slope = W.air ? 0 : Math.atan(clamp((T.height(x + fx * .19, z + fz * .19) - T.height(x - fx * .08, z - fz * .08)) / .27, -.95, .95));
    // Roll over the heel, then pivot about the ball of the boot. The heel
    // comes up early on a run, the shin folds, then the toes clear the snow.
    const heel = (.18 - .09 * run) * (1 - smooth(0, .24, ph / stance) + smooth(.71, .96, u));
    const push = (.43 + .25 * run) * smooth(.62, 1, ph / stance) + (.19 + .22 * run) * smooth(0, .24, u);
    const roll = Math.max(-1.17 - slope, (heel - push * (1 - smooth(.24, .86, u))) * g);
    const pivot = roll > 0 ? -.08 : .19, pitch = slope + roll;
    const shift = pivot * (1 - Math.cos(roll)) - ANKLE * Math.sin(roll);
    const rise = ANKLE * Math.cos(roll) - pivot * Math.sin(roll);
    const dx = shift * Math.cos(slope) - rise * Math.sin(slope);
    const dy = shift * Math.sin(slope) + rise * Math.cos(slope);
    const clearance = Math.sin(Math.PI * u);
    const lift = clearance * (.038 + .14 * snow + .15 * hill + (.035 + .10 * run) * clearance) * g;
    const toe = new Vector3(fx * Math.cos(pitch), Math.sin(pitch), fz * Math.cos(pitch));
    const sole = new Vector3(-fx * Math.sin(pitch), Math.cos(pitch), -fz * Math.sin(pitch));
    const ankle = new Vector3(x + fx * dx, y + dy + lift - .012 - .09 * snow, z + fz * dx);
    feet[s] = { a: ankle, toe, sole };
  }

  // Highest in mid-step when walking, lowest over the loaded leg running.
  // Follow the terrain directly. Damping world height leaves the legs
  // dangling behind the body on a descent.
  const wave = Math.cos(2 * angle + .18 - 1.7 * run);
  const height = .894 - .39 * c - .09 * snow - .012 - g * (.028 + .046 * run + .11 * hill + .021 * wave * (1 - 2 * run));
  const pelvis = p.clone().addScaledVector(f, -.012 - .19 * c + .022 * run).addScaledVector(l, transfer * (.035 - .021 * run));
  const hipYaw = -.112 * swing, hf = f.clone().multiplyScalar(Math.cos(hipYaw)).addScaledVector(l, Math.sin(hipYaw));
  let ceiling = height;
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const a = feet[s].a, x = pelvis.x + hf.z * HIPW * k - a.x, z = pelvis.z - hf.x * HIPW * k - a.z;
    ceiling = Math.min(ceiling, a.y - ground + Math.sqrt(Math.max(.12, (LEGS * .988) ** 2 - x * x - z * z)));
  }
  m.height = Math.min(ceiling, damp(m.height ?? ceiling, height, 20, dt));
  pelvis.y = W.hy = ground + m.height;
  return { pelvis, hf, feet, g, run, grade, swing, transfer, turn: m.turn, drive: m.drive, down };
}
