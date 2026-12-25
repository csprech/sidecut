// Stopping a fall on steep snow, the way it is taught to snowboarders: spread out to end the tumbling, get the board below you, then set the uphill edge, gently first, and hold on with hands or elbows until it stops.
// With the board above, the feet come up off the snow and the arms drag, so the body swings round by itself; one arm or one end of the board pressed harder than the other steers it. After that: sit or kneel up, shake the snow off.
// It gives the ragdoll poses to aim for and says how hard board and hands are pressed into the snow. Friction and muscles do the rest; nothing is moved by hand
import { clamp, lerp, smooth, damp } from './util.js';
// waist bend, side, twist; head nod, side, turn; then each arm forward, out, elbow; then each leg forward, out, knee (radians, as in ragdoll.js)
const pose = (w, h, a, l) => [w, 0, 0, h, 0, 0, ...a, ...a, ...l, ...l];
export const STAR = pose(.06, .10, [.40, 1.42, .22], [.30, .40, .40]); // awake and rolling: long arms, long legs
const HEEL = pose(.50, .52, [.02, .72, .75], [.50, .30, 1.14]), // on the back, board below: chin up to see the board, elbows in the snow, heel edge in
  TOE = pose(-.04, -.42, [.55, .62, 1.55], [.22, .28, .34]), // on the front, board below: hands pressed into the snow beside the chest, toe edge in
  UPB = pose(.40, .50, [.10, 1.36, .18], [1.42, .30, 1.02]), UPF = pose(-.06, -.36, [1.75, .95, .30], [-.06, .28, 1.62]), // board above: feet off the snow, arms wide
  SIT = pose(.62, .16, [.34, .50, .80], [.52, .30, 1.16]), KNEEL = pose(-.10, -.46, [.80, .50, .95], [.26, .28, .40]); // stopped: the board holds him, he leans back on it or pushes his chest up
export class Arrest {
  constructor() { this.pose = STAR.slice(); this.reset(); }
  // on: 0-1, how much of the pose is his own doing. wide: 0-1, spread out against the tumbling. dig: 0-1, the edge is in. lift: 0-1, arms drag and the board is up. steer: -1 to 1, which side presses harder. up: seconds since he came to a stop
  reset() { this.on = this.wide = this.dig = this.lift = this.steer = this.up = this.ok = this.toe = this.shake = 0; this.nx = this.nz = 0; this.ny = 1; for (let i = 0; i < 18; i++) this.pose[i] = STAR[i]; }
  // G: the ragdoll. f: 1 on the front, 0 on the back. lie: 0-1, down on the snow. X, W: places and turning of its parts (three numbers each). c, b: chest and board, their numbers in there
  plan(G, f, lie, spin, sp, X, W, c, b, dt) {
    const T = G.ter, x = X[0], z = X[2], e = .4, gx = (T.height(x + e, z) - T.height(x - e, z)) / (2 * e), gz = (T.height(x, z + e) - T.height(x, z - e)) / (2 * e), l = 1 / Math.sqrt(1 + gx * gx + gz * gz), nx = this.nx = -gx * l, ny = this.ny = l, nz = this.nz = -gz * l, s = Math.sqrt(Math.max(1e-6, 1 - ny * ny));
    this.ok = damp(this.ok, smooth(.55, 1.1, G.t) * smooth(.75, .25, G.stun), G.stun > .5 ? 14 : 3, dt); // hit hard, he does nothing for a while
    const steep = smooth(.25, .42, s), dx = nx * ny / s, dy = (ny * ny - 1) / s, dz = nz * ny / s, C = c * 3, B = b * 3; let ax = X[C] - X[B], ay = X[C + 1] - X[B + 1], az = X[C + 2] - X[B + 2]; const an = ax * nx + ay * ny + az * nz; ax -= nx * an; ay -= ny * an; az -= nz * an; const al = Math.sqrt(ax * ax + ay * ay + az * az) || 1, below = -(ax * dx + ay * dy + az * dz) / al; // 1: the board is straight down the hill from the chest, -1: straight up
    const cr = (ay * -dz - az * -dy) * nx + (az * -dx - ax * -dz) * ny + (ax * -dy - ay * -dx) * nz, off = Math.atan2(cr / al, below), turn = (W[0] + W[C]) * .5 * nx + (W[1] + W[C + 1]) * .5 * ny + (W[2] + W[C + 2]) * .5 * nz; this.steer = clamp(1.7 * off * steep - .55 * turn, -1, 1);
    this.wide = damp(this.wide, this.ok * smooth(.9, 1.7, G.t) * smooth(2.2, 4.5, spin) * (1 - lie) * steep, 6, dt);
    const down = smooth(-.05, .45, below) * steep, go = this.ok * lie; this.toe = damp(this.toe, f > .5 ? 1 : 0, 5, dt);
    this.dig = damp(this.dig, go * down, go * down > this.dig ? 2.2 : 8, dt); this.lift = damp(this.lift, go * (1 - down) * steep * smooth(.35, .8, sp), 5, dt);
    if (sp < .35 && G.t > 1) this.up += dt; else if (sp > 1.2) this.up = 0; const rest = smooth(.15, .5, this.up) * this.ok * (below > .1 || steep < .5 ? 1 : 0), done = smooth(.35, .7, this.up); this.on = damp(this.on, Math.max(lie * this.ok * Math.max(steep, rest) * (1 - done), rest), 7, dt); this.shake = rest * smooth(.45, .6, this.up) * smooth(1.45, 1.0, this.up);
    const t = this.toe, k = 1 - Math.exp(-8 * dt), d = down; for (let i = 0; i < 18; i++) { const a = lerp(lerp(UPB[i], UPF[i], t), lerp(HEEL[i], TOE[i], t), d); this.pose[i] += (lerp(a, lerp(SIT[i], KNEEL[i], t), rest) - this.pose[i]) * k; }
    if (this.shake > .01) this.pose[5] = Math.sin(this.up * 21) * .5 * this.shake; return this;
  }
  // how much harder than the rest a place presses that is (x, y, z) from the hips, for a slide in the direction v: this is how he steers
  side(x, y, z, vx, vy, vz, v) { return clamp(1 - 3 * this.steer * ((y * vz - z * vy) * this.nx + (z * vx - x * vz) * this.ny + (x * vy - y * vx) * this.nz) / v, .1, 2); }
}
