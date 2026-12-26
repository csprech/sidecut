// Local snow history for a solo run. Distances are metres. A positive cell
// is a compacted furrow, a negative one a loose bank. Read the *previous* pass
// until the tail has gone by, so a slow rider never keeps packing the same point.
import { clamp, lerp, smooth } from './util.js';
import { TOW } from './powderData.js';

const SCALE = 10, TILE = 16, MAX = 2048, STRIDE = 3, CLEARANCE = 1.8;
const offset = (i, j) => ((i & 15) + (j & 15) * TILE) * STRIDE;

// Interpolate the eight surrounding measurements. No extrapolation beyond the rig.
function interpolate(o, speed, depth, dense, trim) {
  const v = clamp((speed - 6) / 9), h = clamp((depth - .15) / .20);
  const k = trim < 0 ? 0 : 1, t = clamp(trim + 1 - k);
  o.lift = o.drag = o.rut = o.side = 0;
  for (let i = 0; i < 8; i++) {
    const weight = (i & 4 ? v : 1 - v) * (i & 2 ? h : 1 - h) * (i & 1 ? dense : 1 - dense);
    if (!weight) continue;
    const a = TOW[3 * i + k], b = TOW[3 * i + k + 1];
    o.drag += weight * lerp(a[4], b[4], t);
    o.lift += weight * lerp(a[5], b[5], t);
    o.rut += weight * lerp(a[6], b[6], t);
    o.side += weight * lerp(a[7], b[7], t);
  }
  return o;
}

export class PowderBed {
  constructor() {
    this.tiles = new Map();
    this.distance = CLEARANCE + 1;
    this.next = 0;
    this.fadeLog = 0;
    this.sample = {};
    this.neutral = {};
  }
  fade(k) { this.fadeLog += Math.log(Math.max(1e-8, k)); }
  restart() { this.distance += CLEARANCE + 1; this.next = 0; }
  tile(i, j, write) {
    const key = (i >> 4) * 65536 + (j >> 4);
    let a = this.tiles.get(key);
    if (!a) {
      if (!write) return;
      if (this.tiles.size >= MAX) this.tiles.delete(this.tiles.keys().next().value);
      a = new Float32Array(TILE * TILE * STRIDE);
      a.atFade = this.fadeLog;
      this.tiles.set(key, a);
    } else if (a.atFade !== this.fadeLog) {
      const k = Math.exp(this.fadeLog - a.atFade);
      for (let p = 0; p < a.length; p += STRIDE) { a[p] *= k; a[p + 1] *= k; }
      a.atFade = this.fadeLog;
    }
    return a;
  }
  read(i, j) {
    const a = this.tile(i, j, false);
    if (!a) return 0;
    const p = offset(i, j);
    return a[p + (this.distance - a[p + 2] < CLEARANCE ? 1 : 0)];
  }
  height(x, z) {
    const u = x * SCALE, v = z * SCALE, i = Math.floor(u), j = Math.floor(v);
    return lerp(lerp(this.read(i, j), this.read(i + 1, j), u - i),
                lerp(this.read(i, j + 1), this.read(i + 1, j + 1), u - i), v - j);
  }
  stamp(x, z, dx, dz, width, cut, rim, bias) {
    // Sweep a strip across the direction of travel, wider when the board skids.
    const rad = (width + .2) * SCALE, u = x * SCALE, v = z * SCALE;
    for (let j = Math.ceil(v - rad); j <= v + rad; j++) for (let i = Math.ceil(u - rad); i <= u + rad; i++) {
      const X = (i - u) / SCALE, Z = (j - v) / SCALE;
      if (Math.abs(X * dx + Z * dz) > .062) continue;
      const across = Z * dx - X * dz, edge = Math.abs(across) - width;
      if (edge >= .19) continue;
      const value = edge < .025 ? cut * smooth(.025, -.07, edge)
        : -rim * smooth(.025, .10, edge) * smooth(.19, .10, edge) * (1 + bias * Math.sign(across));
      const a = this.tile(i, j, true), p = offset(i, j);
      if (this.distance - a[p + 2] >= CLEARANCE) a[p + 1] = a[p];
      else if (Math.abs(value) <= Math.abs(a[p] - a[p + 1])) continue;
      const prev = a[p + 1];
      a[p] = clamp(prev + value * (1 - clamp(prev * Math.sign(value) / .24)), -.12, .24);
      a[p + 2] = this.distance;
    }
  }
  contact(R, sp, loose, dt, lean = 0) {
    // The leg solver's snowD excludes entire 32 m cells near park features.
    // Check the actual contact so the glades alongside a jump still hold powder.
    const { p, v, sf } = R;
    if (!(sp > .8 && sp <= 200 && loose > .012 && sf.powder > .05) || sf.rock || sf.wall || sf.water > .02 ||
        sf.groom >= .85 || sf.ice >= .65 || R.slides?.feel?.plate >= 0) return null;
    const depth = R.ter.depthAt(p.x, p.z);
    if (R.ter.hit || !(depth > .06)) return null;
    // Thin layers in the drier resorts move less snow than a deep storm day.
    const gain = clamp((loose - .012) / .20) * smooth(.06, .20, depth) * smooth(.8, 4, sp)
      * (1 - smooth(.20, .85, sf.groom ?? 0)) * (1 - smooth(.30, .65, sf.ice ?? 0));
    const prev = this.height(p.x, p.z), pack = clamp(prev / .16), bank = clamp(-prev / .08);
    // The first part of the stick shifts load before a full butter lifts an end.
    const press = R.press * R.sw;
    const trim = clamp(press + .24 * clamp(lean / .4, -1, 1) * (1 - clamp(Math.abs(press))), -1, 1);
    const dense = clamp((1 - sf.powder) * 1.4 + .8 * pack + .3 * R.snow.wet);
    const local = Math.max(.05, depth - prev);
    const q = interpolate(this.sample, sp, local, dense, trim);
    const ref = interpolate(this.neutral, sp, local, dense, 0);
    // Prescribed-height tow forces are not free-riding forces. Use bounded changes
    // relative to level trim, with drag compared at equal support (drag / lift).
    const support = Math.max(1, q.lift) / Math.max(1, ref.lift);
    const resistance = q.drag / Math.max(1, ref.drag) / support;
    const skid = smooth(.5, 5, Math.abs(R.slip));
    q.pack = gain * pack;
    q.bank = gain * bank;
    q.sinkScale = lerp(1, clamp(support ** -.21, .76, 1.34) * (1 - .52 * pack + .24 * bank), gain);
    q.dragScale = lerp(1, clamp(resistance ** .22, .83, 1.48) * (1 - .27 * pack + .35 * bank), gain);
    q.cut = Math.min(local, clamp(.55 * q.rut + .56 * R.sink + .024 * skid, .025, .18));
    q.rim = clamp(.36 * q.side + .18 * q.cut + .04 * skid, .015, .10) * (1 - .65 * pack);
    q.flow = lerp(1, clamp((.48 + 4 * q.side + 2.5 * R.sink + .42 * skid) * (1 - .78 * pack + .4 * bank), .15, 1.85), gain);
    q.gain = gain;
    const horizontal = Math.hypot(v.x, v.z);
    const step = horizontal * dt;
    this.distance += step;
    if (horizontal > .5 && this.distance >= this.next) {
      const dir = R.v.dot(R.f) < 0 ? -1 : 1;
      const bias = dir * clamp(skid * Math.sign(R.slip) - (1 - skid) * R.edge, -.85, .85);
      const dx = v.x / horizontal, dz = v.z / horizontal;
      const width = .14 + .44 * Math.min(1, Math.abs(R.slip) / sp);
      // Carry the fractional distance forward. At high speed a step can cross
      // several strips, and leaving even one out makes a gap on the second lap.
      if (!this.next) this.next = this.distance;
      while (this.next <= this.distance) {
        const behind = this.distance - this.next;
        this.stamp(p.x - dx * behind, p.z - dz * behind, dx, dz, width, q.cut * gain, q.rim * gain, bias);
        this.next += .08;
      }
    }
    return q;
  }
}
