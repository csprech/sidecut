// A fall. Twelve stiff parts (trunk, head, limbs, and the board with both boots strapped to it) hang together at joints that bend as far as people's do. Muscles hold the pose, brace for the hit and curl
// up round the head, but only as hard as muscles can. Snow, steel, trees and posts push back where they are touched.
// Solver: M. Mueller et al., "Detailed Rigid Body Simulation with Extended Position Based Dynamics" (2020). Weights and lengths of the parts after P. de Leva (1996). Cloth on snow: Nachbauer et al., "Kinetic Friction of Sport Fabrics on Snow" (2016), 0.19 to 0.48.
import { Vector3 as V3, Quaternion as Q4 } from 'three';
import { clamp, lerp, smooth, damp } from './util.js';
import { JOINT, UA, FA, TH, SH, HAND, facing, setHead } from './skeleton.js';
import { solids, sweeps, N as HIT } from './solid.js'; import { under, float } from './wade.js'; import { Arrest, STAR } from './arrest.js';
const PEL = 0, CHE = 1, HEA = 2, UL = 3, FL = 4, UR = 5, FR = 6, TL = 7, SL = 8, TR = 9, SR = 10, BRD = 11, NB = 12;
const PT = ['pelvis', 'waist', 'neck', 'crown', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR', 'hiL', 'knL', 'anL', 'hiR', 'knR', 'anR']; // the points others may ask for, then the two tips of the board
const cyl = (m, r, l, fat = 1.5) => [m, (m * (3 * r * r + l * l) / 12) * 1.1, m * r * r / 2 * fat]; // weight, inertia across, inertia about its length
const PARTS = [cyl(13.5, .15, .30), cyl(20.5, .16, .48), cyl(5.6, .12, .26), cyl(2.2, .055, UA), cyl(1.9, .05, FA + .14), cyl(2.2, .055, UA), cyl(1.9, .05, FA + .14), cyl(9.8, .09, TH), cyl(3.4, .065, SH), cyl(9.8, .09, TH), cyl(3.4, .065, SH), [9.6, 0, 0]], BOARD_I = [1.05, 1.12, .14];
const RIB = 1.33, Y = k => JOINT[k][1], BACK = Y('spine') + .25 * (Y('neck') - Y('spine')); // heights in the standing pose: middle of the chest, and where the back bends
const ang = (x, y, z) => { const qx = [Math.sin(x / 2), 0, 0, Math.cos(x / 2)], qy = [0, Math.sin(y / 2), 0, Math.cos(y / 2)], qz = [0, 0, Math.sin(z / 2), Math.cos(z / 2)]; return mul(qz, mul(qx, qy)); }; // twist about its length, then bend forward or back, then to the side
function mul(a, b) { return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; }
// Joints: the two parts, middle of the range, how far from there [bend +x, -x, side +z, -z, twist], muscle stiffness Nm/rad, damping Nms, strongest pull Nm. hinge: [least, most] about x
const J = [
  { a: PEL, b: CHE, mid: ang(.30, 0, 0), lim: [.75, .72, .55, .55, .7], k: 330, c: 34, m: 190 },
  { a: CHE, b: HEA, mid: ang(.05, 0, 0), lim: [.72, .80, .62, .62, 1.1], k: 42, c: 3.2, m: 34 },
  { a: CHE, b: UL, mid: ang(-.95, 0, .55), lim: [1.55, 1.75, 1.55, 1.25, 1.4], k: 34, c: 3.6, m: 55 }, { a: UL, b: FL, hinge: [-2.45, -.04], k: 20, c: 1.7, m: 45 },
  { a: CHE, b: UR, mid: ang(-.95, 0, -.55), lim: [1.55, 1.75, 1.25, 1.55, 1.4], k: 34, c: 3.6, m: 55 }, { a: UR, b: FR, hinge: [-2.45, -.04], k: 20, c: 1.7, m: 45 },
  { a: PEL, b: TL, mid: ang(-.85, 0, .22), lim: [1.05, 1.15, .72, .60, .75], k: 210, c: 24, m: 170 }, { a: TL, b: SL, hinge: [.03, 2.4], k: 120, c: 13, m: 150 },
  { a: PEL, b: TR, mid: ang(-.85, 0, -.22), lim: [1.05, 1.15, .60, .72, .75], k: 210, c: 24, m: 170 }, { a: TR, b: SR, hinge: [.03, 2.4], k: 120, c: 13, m: 150 },
  { a: SL, b: BRD, mid: [0, 0, 0, 1], lim: [.42, .42, .34, .34, .30], k: 190, c: 12, m: 110 }, { a: SR, b: BRD, mid: [0, 0, 0, 1], lim: [.42, .42, .34, .34, .30], k: 190, c: 12, m: 110 }, // boots: stiff leather round the ankle
];
// What rests on the snow: part, where, how thick, what it is: 0 cloth, 1 helmet, 2 board, 3 hands, knees and boots, which dig in
const e1 = .125, FEET = [[SL, 0, -SH / 2 - .06, .02, .06, 3], [SL, 0, -SH / 2 - .07, .13, .045, 3], [SR, 0, -SH / 2 - .06, .02, .06, 3], [SR, 0, -SH / 2 - .07, .13, .045, 3]];
const PADS = [[PEL, .085, -.02, -.02, .125, 0], [PEL, -.085, -.02, -.02, .125, 0], [PEL, 0, .15, .01, .125, 0], [CHE, 0, .0, .0, .145, 0], [CHE, .16, .09, -.01, .09, 0], [CHE, -.16, .09, -.01, .09, 0], [HEA, 0, .02, 0, .13, 1],
  [UL, 0, -UA / 2, 0, .052, 3], [FL, 0, -FA / 2 + .07, 0, .045, 3], [FL, 0, -FA / 2 - .06, .01, .038, 3], [UR, 0, -UA / 2, 0, .052, 3], [FR, 0, -FA / 2 + .07, 0, .045, 3], [FR, 0, -FA / 2 - .06, .01, .038, 3],
  [TL, 0, -.02, 0, .088, 0], [TL, 0, -TH / 2, .01, .07, 3], [SL, 0, 0, -.01, .062, 0], [TR, 0, -.02, 0, .088, 0], [TR, 0, -TH / 2, .01, .07, 3], [SR, 0, 0, -.01, .062, 0],
  [BRD, 0, .035, .735, .012, 2], [BRD, 0, .035, -.735, .012, 2], [BRD, e1, 0, .56, .012, 2], [BRD, -e1, 0, .56, .012, 2], [BRD, e1, 0, -.56, .012, 2], [BRD, -e1, 0, -.56, .012, 2], [BRD, e1, 0, 0, .012, 2], [BRD, -e1, 0, 0, .012, 2], [BRD, .02, .13, .27, .085, 3], [BRD, .02, .13, -.27, .085, 3]];
// The same body as rods, for steel and wood: part, one end, other end, thickness
const RODS = [[PEL, .085, -.02, 0, -.085, -.02, 0, .12], [PEL, 0, -.02, 0, 0, .18, 0, .12], [CHE, 0, -.12, 0, 0, .10, 0, .135], [CHE, .16, .09, -.01, -.16, .09, -.01, .085], [HEA, 0, -.05, 0, 0, .05, 0, .12], [UL, 0, UA / 2, 0, 0, -UA / 2, 0, .05], [FL, 0, FA / 2, 0, 0, -FA / 2 - .08, 0, .043], [UR, 0, UA / 2, 0, 0, -UA / 2, 0, .05], [FR, 0, FA / 2, 0, 0, -FA / 2 - .08, 0, .043],
  [TL, 0, TH / 2, 0, 0, -TH / 2, 0, .078], [SL, 0, SH / 2, 0, 0, -SH / 2, 0, .06], [TR, 0, TH / 2, 0, 0, -TH / 2, 0, .078], [SR, 0, SH / 2, 0, 0, -SH / 2, 0, .06], [BRD, e1 - .02, .008, -.58, e1 - .02, .008, .58, .02], [BRD, 0, .012, -.735, 0, .012, .735, .022], [BRD, .02 - e1, .008, -.58, .02 - e1, .008, .58, .02]];
// Parts of the body that keep each other apart: part, where, part, where, least distance
const APART = [[TL, 0, -TH / 2, 0, TR, 0, -TH / 2, 0, .13], [FL, 0, -FA / 2, 0, PEL, 0, .05, 0, .17], [FR, 0, -FA / 2, 0, PEL, 0, .05, 0, .17], [FL, 0, -FA / 2 - .05, 0, CHE, 0, 0, 0, .19], [FR, 0, -FA / 2 - .05, 0, CHE, 0, 0, 0, .19], [UL, 0, -UA / 2, 0, CHE, 0, -.05, 0, .19], [UR, 0, -UA / 2, 0, CHE, 0, -.05, 0, .19], [HEA, 0, .02, 0, TL, 0, -TH / 2, 0, .20], [HEA, 0, .02, 0, TR, 0, -TH / 2, 0, .20], [FL, 0, -FA / 2 - .05, 0, HEA, 0, .02, 0, .15], [FR, 0, -FA / 2 - .05, 0, HEA, 0, .02, 0, .15], [TL, 0, -TH / 2, 0, CHE, 0, 0, 0, .21], [TR, 0, -TH / 2, 0, CHE, 0, 0, 0, .21], [FL, 0, -FA / 2, 0, FR, 0, -FA / 2, 0, .08], [FL, 0, -FA / 2 - .05, 0, BRD, 0, .04, .27, .16], [FR, 0, -FA / 2 - .05, 0, BRD, 0, .04, -.27, .16]];
// Poses, in radians: waist bend, side, twist; head nod, side, turn; then for each arm forward, out, elbow, and each leg forward, out, knee
const POSE = {
  fight: [.34, 0, 0, .05, 0, 0, .55, 1.15, .55, .55, 1.15, .55, .95, .28, 1.25, .95, .28, 1.25], // still on the feet: arms out, sinking down
  front: [.02, 0, 0, -.35, 0, 0, 1.45, .40, .95, 1.45, .40, .95, .35, .28, .75, .35, .28, .75], // going down on the face: hands out in front, head back
  back: [.62, 0, 0, .62, 0, 0, .75, .55, 1.35, .75, .55, 1.35, 1.0, .28, .95, 1.0, .28, .95], // going over backward: chin on the chest, round back, arms in, not reaching behind
  rest: [.08, 0, 0, .10, 0, 0, .25, .62, .60, .25, .62, .60, .30, .26, .45, .30, .26, .45], // it is over: legs and arms sink into the snow
  tuck: [.66, 0, 0, .52, 0, 0, 1.05, .18, 2.0, 1.05, .18, 2.0, 1.35, .25, 1.55, 1.35, .25, 1.55], // rolling: small, forearms round the face
  onBack: [.30, 0, 0, .42, 0, 0, .30, .95, .65, .30, .95, .65, .80, .30, 1.05, .80, .30, 1.05], // sliding on the back: head and board up off the snow, arms out for balance
  onFront: [-.12, 0, 0, -.40, 0, 0, 2.0, .55, .75, 2.0, .55, .75, .02, .25, 1.0, .02, .25, 1.0], // sliding on the front: hands first, board up behind
};
const wave = (i, x, z) => { const q = Math.sin(Math.floor(x * 1.1) * 127.1 + Math.floor(z * 1.1) * 311.7 + i * 74.7) * 43758.5453; return q - Math.floor(q); }; // where the snow has ruts and lumps to catch on

const len = (a, b, c = 0, d = 0) => Math.sqrt(a * a + b * b + c * c + d * d); // Math.hypot is many times slower
let X, Q, V, W, IM, II, h = 1 / 480, ox = 0, oy = 0, oz = 0; // the body being worked on, one step, and what the last sum came to
const rot = (i, x, y, z) => { const k = i * 4, a = Q[k], b = Q[k + 1], c = Q[k + 2], w = Q[k + 3], p = 2 * (b * z - c * y), q = 2 * (c * x - a * z), r = 2 * (a * y - b * x); ox = x + w * p + b * r - c * q; oy = y + w * q + c * p - a * r; oz = z + w * r + a * q - b * p; };
const was = (q, i, x, y, z) => { const k = i * 4, a = q[k], b = q[k + 1], c = q[k + 2], w = q[k + 3], p = 2 * (b * z - c * y), r = 2 * (c * x - a * z), s = 2 * (a * y - b * x); ox = x + w * p + b * s - c * r; oy = y + w * r + c * p - a * s; oz = z + w * s + a * r - b * p; }; // where a point was as the step began
const rin = (i, x, y, z) => { const k = i * 4, a = -Q[k], b = -Q[k + 1], c = -Q[k + 2], w = Q[k + 3], p = 2 * (b * z - c * y), q = 2 * (c * x - a * z), r = 2 * (a * y - b * x); ox = x + w * p + b * r - c * q; oy = y + w * q + c * p - a * r; oz = z + w * r + a * q - b * p; };
const spinBy = (i, x, y, z) => { const k = i * 4, a = Q[k], b = Q[k + 1], c = Q[k + 2], w = Q[k + 3], p = a + .5 * (x * w + y * c - z * b), q = b + .5 * (y * w + z * a - x * c), r = c + .5 * (z * w + x * b - y * a), s = w - .5 * (x * a + y * b + z * c), l = 1 / len(p, q, r, s); Q[k] = p * l; Q[k + 1] = q * l; Q[k + 2] = r * l; Q[k + 3] = s * l; };
const ease = (i, x, y, z) => { rin(i, x, y, z); const k = i * 3; return ox * ox * II[k] + oy * oy * II[k + 1] + oz * oz * II[k + 2]; }; // how easily it turns about this axis
const torque = (i, x, y, z) => { rin(i, x, y, z); const k = i * 3; rot(i, ox * II[k], oy * II[k + 1], oz * II[k + 2]); };
const shove = (i, rx, ry, rz, x, y, z) => { const k = i * 3, m = IM[i]; X[k] += x * m; X[k + 1] += y * m; X[k + 2] += z * m; torque(i, ry * z - rz * y, rz * x - rx * z, rx * y - ry * x); spinBy(i, ox, oy, oz); };
const kick = (i, rx, ry, rz, x, y, z) => { const k = i * 3, m = IM[i]; V[k] += x * m; V[k + 1] += y * m; V[k + 2] += z * m; torque(i, ry * z - rz * y, rz * x - rx * z, rx * y - ry * x); W[k] += ox; W[k + 1] += oy; W[k + 2] += oz; };
const give = (i, rx, ry, rz, x, y, z) => IM[i] + ease(i, ry * z - rz * y, rz * x - rx * z, rx * y - ry * x);
// turn b against a by the angle (x, y, z). soft: 1/stiffness, most: strongest pull, Nm
function twist(a, b, x, y, z, soft, most) { const l = len(x, y, z); if (l < 1e-7) return; x /= l; y /= l; z /= l; const w = ease(a, x, y, z) + ease(b, x, y, z); let q = l / (w + soft / (h * h)); if (most) q = Math.min(q, most * h * h); torque(b, x * q, y * q, z * q); spinBy(b, ox, oy, oz); torque(a, -x * q, -y * q, -z * q); spinBy(a, ox, oy, oz); }
let rx = 0, ry = 0, rz = 0, rw = 1; // b as seen from a
const seen = (a, b) => { const i = a * 4, j = b * 4, x = -Q[i], y = -Q[i + 1], z = -Q[i + 2], w = Q[i + 3], p = Q[j], q = Q[j + 1], r = Q[j + 2], s = Q[j + 3]; rx = w * p + x * s + y * r - z * q; ry = w * q - x * r + y * s + z * p; rz = w * r + x * q - y * p + z * s; rw = w * s - x * p - y * q - z * r; };
const toward = (a, b, x, y, z, w, soft, most) => { // the turn that brings b from where it is to (x, y, z, w) as seen from a
  let p = -w * rx + x * rw - y * rz + z * ry, q = -w * ry + x * rz + y * rw - z * rx, r = -w * rz - x * ry + y * rx + z * rw, s = w * rw + x * rx + y * ry + z * rz; if (s < 0) { p = -p; q = -q; r = -r; s = -s; } const m = len(p, q, r); if (m < 1e-6) return; const f = 2 * Math.atan2(m, s) / m; rot(a, p * f, q * f, r * f); twist(a, b, ox, oy, oz, soft, most);
};
const t0 = new V3(), t1 = new V3(), t2 = new V3(), q0 = new Q4();

export class Ragdoll {
  constructor() {
    this.X = new Float64Array(NB * 3); this.Q = new Float64Array(NB * 4); this.V = new Float64Array(NB * 3); this.W = new Float64Array(NB * 3); this.X0 = new Float64Array(NB * 3); this.Q0 = new Float64Array(NB * 4); this.IM = new Float64Array(NB); this.II = new Float64Array(NB * 3);
    this.x = Array.from({ length: 18 }, () => new V3()); this.o = this.x.map(() => new V3()); this.f = new V3(); this.on = false; this.bars = []; this.want = POSE.back.slice(); this.goal = J.map(() => [0, 0, 0, 1]); this.hold = J.map(() => [0, 0, 0, 1]); this.slack = J.map(() => 0); this.speed = this.hit = this.clang = 0; this.pads = PADS; this.at = PADS.map(() => ({ ln: 0, l2: 0, vn: 0, nx: 0, ny: 1, nz: 0, x: 0, y: 0, z: 0, r: 0 }));
    this.stop = new Arrest(); this.hinges = J.map(() => null); this.kn = []; this.pairs = []; this.vary = POSE.back.map(() => 0);
  }
  use() { X = this.X; Q = this.Q; V = this.V; W = this.W; IM = this.IM; II = this.II; }
  // body: the pose the rider was in. R: the rider (velocity v, turning w, centre c). board: false when thrown off something else
  start(body, R, ter, board = true) {
    this.use(); this.stop.reset(); this.body = body; body.keep.reset(); this.size = R.setup.size; this.ter = under(ter); this.on = true; this.t = 0; this.goofy = R.setup.goofy; this.still = 0; this.asleep = false; this.stun = 0; this.dig = 0; this.air = 0; this.why = R.why; this.n = board ? 18 : 16; this.nb = board ? NB : NB - 1; this.nj = board ? J.length : J.length - 2; this.pads = board ? PADS : PADS.filter(p => p[0] !== BRD).concat(FEET); this.hit = this.clang = 0; this.pw = 0; this.flex = [...body.flex]; this.bend = [0, 0, 0];
    const P = body.P, put = (i, pos, q) => { X[i * 3] = pos.x; X[i * 3 + 1] = pos.y; X[i * 3 + 2] = pos.z; Q[i * 4] = q.x; Q[i * 4 + 1] = q.y; Q[i * 4 + 2] = q.z; Q[i * 4 + 3] = q.w; }, up = (a, b) => t0.copy(a).sub(b).normalize(), mid = (a, b) => t1.copy(a).add(b).multiplyScalar(.5);
    PARTS.forEach(([m, a, b], i) => { IM[i] = i === BRD ? board ? 1 / m : 0 : 1 / m; const I = i === BRD ? board ? BOARD_I : [1e9, 1e9, 1e9] : [a, b, a]; for (let k = 0; k < 3; k++) II[i * 3 + k] = i === BRD && !board ? 0 : 1 / I[k]; });
    put(PEL, P.pelvis, facing(up(P.waist, P.pelvis), P.hipsF, q0)); facing(P.chestU, P.chestF, q0); put(CHE, t1.set(0, RIB - Y('neck'), 0).applyQuaternion(q0).add(P.neck), q0);
    { const hu = up(P.crown, P.neck), hf = t2.copy(P.headF).addScaledVector(hu, -P.headF.dot(hu)); facing(hu, hf, q0); put(HEA, t1.copy(hu).multiplyScalar(.15).add(P.neck), q0); }
    for (const [s, u, f, t, c] of [['L', UL, FL, TL, SL], ['R', UR, FR, TR, SR]]) {
      const sh = P['sh' + s], el = P['el' + s], wr = P['wr' + s], hi = P['hi' + s], kn = P['kn' + s], an = P['an' + s], ua = t2.copy(sh).sub(el).normalize().clone(), fa = wr.clone().sub(el).normalize(), ld = kn.clone().sub(hi).normalize(), sd = an.clone().sub(kn).normalize();
      put(u, mid(sh, el), facing(ua, fa.clone().addScaledVector(P['elH' + s], .12), q0)); put(f, mid(el, wr), facing(fa.clone().negate(), ua.clone().addScaledVector(P['elH' + s], .12), q0));
      put(t, mid(hi, kn), facing(ld.clone().negate(), sd.clone().negate().addScaledVector(P['knH' + s], .12), q0)); put(c, mid(kn, an), facing(sd.clone().negate(), ld.clone().addScaledVector(P['knH' + s], .12), q0));
    }
    if (board) { facing(P.boardU, P.boardF, q0); put(BRD, P.board, q0); }
    // where the parts join, measured on this pose. Back and shoulders ease into their places in the standing body
    const loc = (i, p) => { rin(i, p.x - X[i * 3], p.y - X[i * 3 + 1], p.z - X[i * 3 + 2]); return [ox, oy, oz]; }, back = t2.copy(P.waist).lerp(P.neck, .25).clone(), S = s => (s === 'L' ? 1 : -1) * JOINT.upL[0];
    this.pin = J.slice(0, this.nj).map(j => { const s = j.b === UL || j.b === FL || j.b === TL || j.b === SL || j.a === SL ? 'L' : 'R', p = j.b === CHE ? back : j.b === HEA ? P.neck : P[(j.b === UL || j.b === UR ? 'sh' : j.b === FL || j.b === FR ? 'el' : j.b === TL || j.b === TR ? 'hi' : j.b === SL || j.b === SR ? 'kn' : 'an') + s]; const q = { a: loc(j.a, p), b: loc(j.b, p) }; q.a0 = q.a.slice(); q.b0 = q.b.slice(); if (j.b === CHE) { q.a1 = [0, BACK - Y('pelvis'), -.005]; q.b1 = [0, BACK - RIB, .005]; } else if (j.b === UL || j.b === UR) q.a1 = [S(s), JOINT.upL[1] - RIB, JOINT.upL[2] + .012]; return q; });
    this.waistAt = loc(PEL, P.waist); this.neckAt = loc(CHE, P.neck); this.toe = {}; this.an = {}; this.tips = {}; for (const s of ['L', 'R']) { const b = board ? BRD : s === 'L' ? SL : SR; this.toe[s] = loc(b, P['to' + s]); this.an[s] = loc(b, P['an' + s]); this.tips[s] = P['tip' + s].distanceTo(P['wr' + s]) || HAND; }
    // which way the boots face on this board, so the ankles bend forward where they should
    this.mid = J.map(j => j.mid); if (board) for (const [i, s, c] of [[10, 'L', SL], [11, 'R', SR]]) { const u = P.boardU, d = t2.copy(P['to' + s]).sub(P['an' + s]), toe = d.addScaledVector(u, -d.dot(u)).normalize().clone(), shin = u.clone().multiplyScalar(Math.cos(.21)).addScaledVector(toe, Math.sin(.21)), qs = facing(shin, toe, new Q4()).invert().multiply(facing(u, P.boardF, new Q4())); this.mid[i] = [qs.x, qs.y, qs.z, qs.w]; rot(BRD, 1, 0, 0); this.toes = Math.sign(ox * toe.x + oy * toe.y + oz * toe.z) || 1; } // toes: which side of the board they are on
    for (let i = 0; i < this.nj; i++) { seen(J[i].a, J[i].b); this.hold[i] = [rx, ry, rz, rw]; this.slack[i] = 0; this.slack[i] = this.bound(i, true); }
    // every part carries on with the speed it had: the whole rider turning about the feet while they were on something, about the middle in the air, and arms and head with what they were doing
    const c = R.fell && R.fell !== 'air' ? R.p : R.c, w = t2.copy(R.w); if (R.yawRate && !R.fell) w.addScaledVector(R.u, R.yawRate); const fl = body.flesh?.on && R.mode === 'bail' ? body.flesh.n : null, own = { [HEA]: ['neck', 'crown'], [UL]: ['shL', 'elL'], [FL]: ['elL', 'wrL'], [UR]: ['shR', 'elR'], [FR]: ['elR', 'wrR'] };
    for (let i = 0; i < NB; i++) { const k = i * 3, a = X[k] - c.x, b = X[k + 1] - c.y, d = X[k + 2] - c.z; W[k] = w.x; W[k + 1] = w.y; W[k + 2] = w.z; V[k] = R.v.x + w.y * d - w.z * b; V[k + 1] = R.v.y + w.z * a - w.x * d; V[k + 2] = R.v.z + w.x * b - w.y * a; const o = own[i]; if (fl && o && fl[o[0]]?.v && fl[o[1]]?.v) { t0.copy(fl[o[0]].v).add(fl[o[1]].v).multiplyScalar(.5); if (len(t0.x - V[k], t0.y - V[k + 1], t0.z - V[k + 2]) < 9) { V[k] = lerp(V[k], t0.x, .6); V[k + 1] = lerp(V[k + 1], t0.y, .6); V[k + 2] = lerp(V[k + 2], t0.z, .6); } } }
    this.points(); this.points(); this.speed = R.v.length(); this.front = 0; this.vary = POSE.back.map((_, i) => (wave(i, X[0] * 9, X[2] * 9) - .5) * (i < 6 ? .22 : .5)); for (let i = 0; i < 18; i++) this.want[i] = POSE.fight[i]; this.legs = 1; this.guard(0);
  }
  // keep joint i inside what the body can do. ask: only say by how much it is outside
  bound(i, ask) {
    const j = J[i], sl = this.slack[i]; seen(j.a, j.b);
    if (j.hinge) { const a = 2 * Math.atan2(rx, rw), w = Math.atan2(Math.sin(a), Math.cos(a)), g = w > 2.9 ? w - 6.2832 : w, lo = j.hinge[0] - sl, hi = j.hinge[1] + sl; if (ask) return Math.max(0, lo - g, g - hi); const c = clamp(g < -2.9 && hi > 0 ? g + 6.2832 : g, lo, hi); toward(j.a, j.b, Math.sin(c / 2), 0, 0, Math.cos(c / 2), 0, 0); return 0; }
    const m = this.mid[i], x = m[3] * rx - m[0] * rw - m[1] * rz + m[2] * ry, y = m[3] * ry + m[0] * rz - m[1] * rw - m[2] * rx, z = m[3] * rz - m[0] * ry + m[1] * rx - m[2] * rw, w = m[3] * rw + m[0] * rx + m[1] * ry + m[2] * rz, l = len(y, w), ty = l < 1e-6 ? 0 : y / l, tw = l < 1e-6 ? 1 : w / l;
    let sx = x * tw + z * ty, sz = z * tw - x * ty; const r = len(sx, sz), a = 2 * Math.atan2(r, l), f = r > 1e-6 ? a / r : 0; let ex = sx * f, ez = sz * f, tt = 2 * Math.atan2(ty, tw); if (tt > Math.PI) tt -= 6.2832; if (tt < -Math.PI) tt += 6.2832;
    const L = j.lim, e = len(ex / (L[ex > 0 ? 0 : 1] + sl), ez / (L[ez > 0 ? 2 : 3] + sl)), T = L[4] + sl; if (ask) return Math.max(0, a - a / Math.max(1, e), Math.abs(tt) - T); if (e <= 1 && Math.abs(tt) <= T) return 0;
    const a1 = e > 1 ? a / e : a, s1 = r > 1e-6 ? Math.sin(a1 / 2) / r : 0, c1 = Math.cos(a1 / 2), tc = clamp(tt, -T, T) / 2, sy = Math.sin(tc), cy = Math.cos(tc); sx *= s1; sz *= s1; const px = sx * cy - sz * sy, py = c1 * sy, pz = sz * cy + sx * sy, pw = c1 * cy; // bent part times twisted part, then back from the middle of the range
    toward(j.a, j.b, m[3] * px + m[0] * pw + m[1] * pz - m[2] * py, m[3] * py - m[0] * pz + m[1] * pw + m[2] * px, m[3] * pz + m[0] * py - m[1] * px + m[2] * pw, m[3] * pw - m[0] * px - m[1] * py - m[2] * pz, 0, 0); return 0;
  }
  // What a person does with it: a moment of surprise, then hands or a round back toward the snow, small while rolling, spread out and board up while sliding. dt: time since last asked
  guard(dt) {
    const P = this.x, g = this.want, T = this.ter; this.use(); rot(CHE, 0, 0, 1); const fy = oy, fx = ox, fz = oz, vx = V[3], vy = V[4], vz = V[5], sp = len(vx, vy, vz), spin = len(W[3], W[4], W[5]); const y = X[4] - T.height(X[3], X[5]);
    this.front = damp(this.front, clamp((-fy + (sp > 1 ? (fx * vx + fz * vz) / sp : 0) * .5) * 1.6, -1, 1), 9, dt); const f = .5 + .5 * this.front, roll = smooth(4, 8, spin) * smooth(.12, .4, this.t), lie = this.air > .25 ? 0 : smooth(.55, .32, y) * smooth(4.5, 2, spin) * smooth(.45, 1, this.t), turn = 1 - Math.exp(-7 * dt); rot(CHE, 0, 1, 0); const up = smooth(.55, .92, oy) * (1 - roll), A = this.stop.plan(this, f, lie, spin, sp, X, W, CHE, this.nb > BRD ? BRD : SL, dt); this.lie = lie;
    const arr = (this.dig || 0) * smooth(.2, .45, this.t) * clamp(1 - this.stun);
    for (let i = 0; i < 18; i++) { const down = lerp(lerp(lerp(POSE.back[i], POSE.front[i], f), POSE.fight[i], up), STAR[i], A.wide * (1 - up)), flat = lerp(POSE.onBack[i], POSE.onFront[i], f); g[i] += (lerp(lerp(lerp(lerp(down, lerp(POSE.tuck[i], STAR[i], A.wide), roll), flat, lie), POSE.fight[i], arr * .65 * (1 - A.on)), A.pose[i], A.on) + this.vary[i] * (1 - .6 * A.on) - g[i]) * turn; const over = smooth(1.6, .5, sp) * smooth(.8, 1.4, this.t) * lie * (1 - A.on); if (over) for (let i = 0; i < 18; i++) g[i] += (POSE.rest[i] + this.vary[i] * .7 - g[i]) * over * turn; }
    // a hand that is nearer to the snow reaches for it, the other covers the head
    const lean = clamp((P[4].y - P[7].y) * 2.5, -1, 1) * (1 - lie) * (1 - roll), out = [g[7] + .5 * Math.max(0, -lean), g[10] + .5 * Math.max(0, lean)];
    const G = this.goal, set = (i, q) => { G[i][0] = q[0]; G[i][1] = q[1]; G[i][2] = q[2]; G[i][3] = q[3]; }; set(0, ang(g[0], g[2], g[1])); set(1, ang(g[3], g[5], g[4] - lean * .25)); set(2, ang(-g[6], 0, out[0])); set(3, ang(-g[8], 0, 0)); set(4, ang(-g[9], 0, -out[1])); set(5, ang(-g[11], 0, 0)); set(6, ang(-g[12], 0, g[13])); set(7, ang(g[14], 0, 0)); set(8, ang(-g[15], 0, -g[16])); set(9, ang(g[17], 0, 0)); { const a = (this.toes || 1) * .26 * A.dig * A.on * (1 - 2 * A.toe) / 2, e = [0, 0, Math.sin(a), Math.cos(a)]; for (const i of [10, 11]) set(i, Math.abs(a) > .002 ? mul(this.mid[i], e) : this.mid[i]); } /* toes up on the heel edge, down on the toe edge */
    const k = smooth(.10, .34, this.t); if (k < 1) for (let i = 0; i < this.nj; i++) { const a = this.hold[i], b = G[i], s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; let l = 0; for (let n = 0; n < 4; n++) { b[n] = a[n] * s * (1 - k) + b[n] * k; l += b[n] * b[n]; } l = 1 / Math.sqrt(l); for (let n = 0; n < 4; n++) b[n] *= l; }
    this.stun = Math.max(0, this.stun - dt * .9); this.legs = lerp(1, .4, up * smooth(.15, .5, this.t)) * (1 + 2.4 * A.dig * A.on); /* on the edge the legs hold his whole weight */ this.tone = Math.max(lerp(1, lerp(.5, 1.05, A.on), lie) * (1 - .86 * clamp(this.stun)) * lerp(.62, 1, Math.max(smooth(.4, 2.2, sp), smooth(1.2, .4, this.t))), arr * .75); // knocked about, the muscles let go for a while; digging in braces the limbs
  }
  step(dt, dig = 0) {
    if (!(dt > 1e-6)) return this.write(); dt = Math.min(dt, .05); this.use(); this.dig = clamp(dig); let wild = this.t < .5 || this.hit > 1.5 || this.clang > 0 || this.bars.length > 0 || this.air > .1; for (let i = 0; i < this.nb * 3 && !wild; i++) wild = Math.abs(W[i]) > 6; const n = Math.max(1, Math.round(dt * (wild ? 480 : 240))); /* fine steps while limbs whip about and hit things, half as many while it only slides */ h = dt / n; this.t += dt; this.hit = this.clang = 0; if (this.asleep && this.ter.slides?.at(X[0], X[2]).h > .05) { this.asleep = false; this.still = 0; } // snow that comes down later still moves whoever lies there
    if (!this.asleep) {
      const T = this.ter, s = T.surface(X[0], X[2], this.sf ||= {}); this.pw = s.rock || s.wall ? 0 : s.powder || 0; this.hard = s.rock ? 2 : s.wall ? 1 : 0; this.ice = s.ice || 0; solids(T, X[0], X[2], 1.9 + this.speed * dt, this.bars);
      this.guard(dt); const k = Math.min(1, dt * 3.5); for (const p of this.pin) for (const [a, b] of [['a', 'a1'], ['b', 'b1']]) if (p[b]) for (let i = 0; i < 3; i++) p[a][i] += (p[b][i] - p[a][i]) * k; for (let i = 0; i < this.nj; i++) this.slack[i] = Math.max(0, this.slack[i] - dt * 5); for (let i = 0; i < 3; i++) { this.neckAt[i] += ([0, Y('neck') - RIB, -.012][i] - this.neckAt[i]) * k; }
      for (let i = 0; i < n; i++) this.sub(i);
      this.stun = Math.min(2, Math.max(this.stun, (this.hit - 5) / 7, (this.clang - 3) / 5));
      let m = 0; for (let i = 0; i < this.nb * 3; i++) m = Math.max(m, Math.abs(V[i]), Math.abs(W[i]) * .12); this.still = m < .16 ? this.still + dt : 0; if (this.still > .3 && this.t > 1 && (this.stop.up > 1.7 || this.stop.on < .1)) { this.asleep = true; V.fill(0); W.fill(0); }
    }
    this.points(); this.speed = len(V[0], V[1], V[2]); return this.write();
  }
  sub(turn) {
    const { X0, Q0, nb, nj, pads, at, ter: T, bars } = this; if (T.slides?.used) T.slides.soak(this, h); X0.set(X); Q0.set(Q); this.plunge = Math.max(this.plunge || 0, float(T, X, V, W, nb, h, Q)); const g = 9.81 * h, tone = this.tone, hold = this.stop.up > .05 ? smooth(.05, .5, this.stop.up) * (this.hard === 2 ? .7 : 1.3 - .8 * this.ice) : 0;
    for (let i = 0; i < nb; i++) { const k = i * 3, s = len(V[k], V[k + 1], V[k + 2]), d = 1 - Math.min(.5, .0045 * s * h); V[k] *= d; V[k + 1] = V[k + 1] * d - g; V[k + 2] *= d; const w = len(W[k], W[k + 1], W[k + 2]); if (w > 32) { const c = 32 / w; W[k] *= c; W[k + 1] *= c; W[k + 2] *= c; } X[k] += V[k] * h; X[k + 1] += V[k + 1] * h; X[k + 2] += V[k + 2] * h; spinBy(i, W[k] * h, W[k + 1] * h, W[k + 2] * h); }
    // snow: how deep, and which way is out
    let anyNear = 0;
    for (let i = 0; i < pads.length; i++) { const p = pads[i], c = at[i], k = p[0] * 3; rot(p[0], p[1], p[2], p[3]); c.x = X[k] + ox; c.y = X[k + 1] + oy; c.z = X[k + 2] + oz; c.r = p[4]; c.ln = 0; if (c.was && c.ny > .45 && (turn + i) % 2) { c.g -= (c.nx * (c.x - c.gx) + c.nz * (c.z - c.gz)) / c.ny; c.gx = c.x; c.gz = c.z; anyNear = 1; continue; } if (c.far && turn % 4) { c.near = false; continue; } const y = T.height(c.x, c.z); c.g = y; c.gx = c.x; c.gz = c.z; c.near = c.y - y < c.r + .25; c.far = c.y - y > c.r + .6; if (!c.near) continue; anyNear = 1; if ((turn + i) % 4 === 0 || !c.was || c.ny <= .45) { const e = .12, a = (T.height(c.x + e, c.z) - T.height(c.x - e, c.z)) / (2 * e), b = (T.height(c.x, c.z + e) - T.height(c.x, c.z - e)) / (2 * e), l = 1 / len(a, 1, b); c.nx = -a * l; c.ny = l; c.nz = -b * l; } }
    this.air = anyNear ? 0 : (this.air || 0) + h;
    for (let i = 0; i < pads.length; i++) { const c = at[i]; c.was = c.near; if (c.near) { const k = pads[i][0] * 3, x = c.x - c.nx * c.r - X[k], y = c.y - c.ny * c.r - X[k + 1], z = c.z - c.nz * c.r - X[k + 2]; c.vn = (V[k] + W[k + 1] * z - W[k + 2] * y) * c.nx + (V[k + 1] + W[k + 2] * x - W[k] * z) * c.ny + (V[k + 2] + W[k] * y - W[k + 1] * x) * c.nz; } }
    const steel = this.kn, P = this.pairs; steel.length = 0; P.length = 0;
    if (bars.length) for (const r of RODS) { const b = r[0]; if (b >= nb) continue; const k = b * 3, l = b === BRD ? .82 : .36; for (const q of bars) { const x = X[k] - q.x, y = X[k + 1] - q.y, z = X[k + 2] - q.z, { vx, vy, vz } = q, s = clamp((x * vx + y * vy + z * vz) / (vx * vx + vy * vy + vz * vz || 1)); if (len(x - vx * s, y - vy * s, z - vz * s) < l + q.r + len(q.w, q.h)) P.push(r, q); } } // who could touch what in this step
    for (let it = 0; it < 4; it++) {
      if (!it) for (let i = 0; i < nj; i++) { const j = J[i], q = this.goal[i], f = i > 9 ? .35 + .65 * tone : i > 5 ? tone * this.legs : tone; seen(j.a, j.b); toward(j.a, j.b, q[0], q[1], q[2], q[3], 1 / (j.k * f), j.m * Math.min(f, 1.9)); }
      if (it % 2 === 0) for (let i = 0; i < nj; i++) this.bound(i);
      if (it === 1) for (const [a, x, y, z, b, p, q, r, least] of APART) { if (b >= nb) continue; rot(a, x, y, z); const ax = ox, ay = oy, az = oz; rot(b, p, q, r); const bx = ox, by = oy, bz = oz, A = a * 3, B = b * 3; let dx = X[A] + ax - X[B] - bx, dy = X[A + 1] + ay - X[B + 1] - by, dz = X[A + 2] + az - X[B + 2] - bz; const l = len(dx, dy, dz); if (l >= least || l < 1e-5) continue; dx /= l; dy /= l; dz /= l; const s = Math.min(least - l, 5 * h) / (give(a, ax, ay, az, dx, dy, dz) + give(b, bx, by, bz, dx, dy, dz)); shove(a, ax, ay, az, dx * s, dy * s, dz * s); shove(b, bx, by, bz, -dx * s, -dy * s, -dz * s); }
      for (let i = 0; i < pads.length; i++) {
        const c = at[i]; if (!c.near) continue; const p = pads[i], b = p[0], k = b * 3; rot(b, p[1], p[2], p[3]); const x = X[k] + ox, y = X[k + 1] + oy, z = X[k + 2] + oz, ny = Math.max(.35, c.ny), lift = (y - c.g + (c.nx * (x - c.x) + c.nz * (z - c.z)) / ny) * c.ny, pen = c.r - lift; if (pen <= 0) continue;
        const ax = ox - c.nx * c.r, ay = oy - c.ny * c.r, az = oz - c.nz * c.r, w = give(b, ax, ay, az, c.nx, c.ny, c.nz), s = Math.min(pen, Math.max(0, -c.vn) * h + (pen > .3 ? 7 : 1.3) * h) / w; c.ln += s; shove(b, ax, ay, az, c.nx * s, c.ny * s, c.nz * s);
        if (hold && it > 1) { rot(b, p[1], p[2], p[3]); const gx = ox - c.nx * c.r, gy = oy - c.ny * c.r, gz = oz - c.nz * c.r; was(Q0, b, p[1], p[2], p[3]); let dx = X[k] + gx - X0[k] - ox + c.nx * c.r, dy = X[k + 1] + gy - X0[k + 1] - oy + c.ny * c.r, dz = X[k + 2] + gz - X0[k + 2] - oz + c.nz * c.r; const dn = dx * c.nx + dy * c.ny + dz * c.nz; dx -= c.nx * dn; dy -= c.ny * dn; dz -= c.nz * dn; const d = len(dx, dy, dz); if (d > 1e-7) { dx /= d; dy /= d; dz /= d; const q = -Math.min(d / give(b, gx, gy, gz, dx, dy, dz), hold * (p[5] === 2 ? 2 : 1) * c.ln); shove(b, gx, gy, gz, dx * q, dy * q, dz * q); } } // stopped, he has settled into the snow: it holds until something pulls harder than it can take (static friction)
      }
      if (P.length) this.strike(steel, P);
      for (let i = 0; i < nj; i++) { const j = J[i], p = this.pin[i], A = j.a * 3, B = j.b * 3; rot(j.a, p.a[0], p.a[1], p.a[2]); const ax = ox, ay = oy, az = oz; rot(j.b, p.b[0], p.b[1], p.b[2]); const bx = ox, by = oy, bz = oz; let dx = X[A] + ax - X[B] - bx, dy = X[A + 1] + ay - X[B + 1] - by, dz = X[A + 2] + az - X[B + 2] - bz; const l = len(dx, dy, dz); if (l < 1e-6) continue; dx /= l; dy /= l; dz /= l; const s = l / (give(j.a, ax, ay, az, dx, dy, dz) + give(j.b, bx, by, bz, dx, dy, dz)); shove(j.a, ax, ay, az, -dx * s, -dy * s, -dz * s); shove(j.b, bx, by, bz, dx * s, dy * s, dz * s); }
    }
    for (let i = 0; i < nb; i++) { const k = i * 3, q = i * 4; V[k] = (X[k] - X0[k]) / h; V[k + 1] = (X[k + 1] - X0[k + 1]) / h; V[k + 2] = (X[k + 2] - X0[k + 2]) / h; const a = -Q0[q], b = -Q0[q + 1], c = -Q0[q + 2], d = Q0[q + 3], x = Q[q], y = Q[q + 1], z = Q[q + 2], w = Q[q + 3], s = (w * d - x * a - y * b - z * c < 0 ? -2 : 2) / h; W[k] = (w * a + x * d + y * c - z * b) * s; W[k + 1] = (w * b - x * c + y * d + z * a) * s; W[k + 2] = (w * c + x * b - y * a + z * d) * s; }
    this.rub(); for (const c of steel) this.scrape(c);
    // muscles and sinew swallow the shaking
    for (let i = 0; i < nj; i++) { const j = J[i], A = j.a * 3, B = j.b * 3, x = W[B] - W[A], y = W[B + 1] - W[A + 1], z = W[B + 2] - W[A + 2], l = len(x, y, z); if (l < 1e-5) continue; const nx = x / l, ny = y / l, nz = z / l, w = ease(j.a, nx, ny, nz) + ease(j.b, nx, ny, nz), s = -l * (1 - Math.exp(-j.c * lerp(.35, 1, tone) * w * h)) / w; torque(j.b, nx * s, ny * s, nz * s); W[B] += ox; W[B + 1] += oy; W[B + 2] += oz; torque(j.a, -nx * s, -ny * s, -nz * s); W[A] += ox; W[A + 1] += oy; W[A + 2] += oz; }
  }
  // rods against bars: push apart, remember where
  strike(list, pairs) {
    for (let n = 0; n < pairs.length; n += 2) { const r = pairs[n], q = pairs[n + 1], b = r[0], k = b * 3; rot(b, r[1], r[2], r[3]); const ax = ox, ay = oy, az = oz; rot(b, r[4], r[5], r[6]); const ux = ox - ax, uy = oy - ay, uz = oz - az, px = X[k], py = X[k + 1], pz = X[k + 2];
      if (!sweeps(px + ax, py + ay, pz + az, ux, uy, uz, r[7], q, V[k] * h, V[k + 1] * h, V[k + 2] * h)) continue;
      const m = b <= HEA && this.t < .3 ? 0 : k; if (q.k === 'net' && q.w && Math.abs(HIT.y) < .5 && (X[m] - q.x) * HIT.x + (X[m + 1] - q.y) * HIT.y + (X[m + 2] - q.z) * HIT.z < 0) { HIT.x *= -1; HIT.y *= -1; HIT.z *= -1; HIT.pen = 2 * (r[7] + q.w) - HIT.pen; } // a net is thin: a part of the body goes back to the side its middle is on, all of it (chest and head to the side of the hips at first), or it hangs there with the net through it
      { const { x: nx, y: ny, z: nz, pen, s } = HIT, cx = ax + ux * s - nx * r[7], cy = ay + uy * s - ny * r[7], cz = az + uz * s - nz * r[7]; let c = null; for (const e of list) if (e.r === r && e.q === q) c = e; if (!c) { list.push(c = { r, q, b, ln: 0, vn: (V[k] + W[k + 1] * cz - W[k + 2] * cy) * nx + (V[k + 1] + W[k + 2] * cx - W[k] * cz) * ny + (V[k + 2] + W[k] * cy - W[k + 1] * cx) * nz }); this.clang = q.k === 'net' ? this.clang : Math.max(this.clang, -c.vn); if (-c.vn >= this.clang) this.stuff = q.k === 'tree' ? 'log' : /tower|house|post/.test(q.k) && !q.R ? 'wood' : q.R?.kind || q.k; }
        c.nx = nx; c.ny = ny; c.nz = nz; c.x = cx; c.y = cy; c.z = cz; const soft = q.k === 'net' ? .2 : 1, w = give(b, cx, cy, cz, nx, ny, nz), l = Math.min(pen, (Math.max(0, -c.vn) * h + 2 * h) * soft) / w; c.ln += l; shove(b, cx, cy, cz, nx * l, ny * l, nz * l); } }
  }
  // sliding along steel, bark or a net
  scrape(c) {
    const k = c.b * 3, { b, x, y, z, nx, ny, nz } = c, vx = V[k] + W[k + 1] * z - W[k + 2] * y, vy = V[k + 1] + W[k + 2] * x - W[k] * z, vz = V[k + 2] + W[k] * y - W[k + 1] * x, vn = vx * nx + vy * ny + vz * nz, back = Math.max(0, -c.vn) * (b === BRD ? .22 : .08);
    if (vn > back || vn < 0) { const s = (Math.max(0, Math.min(vn, back)) - vn) / give(b, x, y, z, nx, ny, nz); kick(b, x, y, z, nx * s, ny * s, nz * s); }
    const tx = vx - nx * vn, ty = vy - ny * vn, tz = vz - nz * vn, l = len(tx, ty, tz); if (l < 1e-5) return; const s = -Math.min(({ tree: .6, log: .5, wood: .4, net: .9, tower: .7, house: .6 }[c.q.k] || (b === BRD ? .12 : .3)) * c.ln / h, l / give(b, x, y, z, tx / l, ty / l, tz / l)) / l; kick(b, x, y, z, tx * s, ty * s, tz * s);
  }
  // Sliding on snow. Cloth slides, hands and knees dig in, and the board does what a board does: runs along its length, scrapes across it, and stops dead when the edge that goes first gets under the snow
  rub() {
    const { pads, at, pw } = this, ice = this.ice || 0, icy = lerp(1, .58, ice), arrest = smooth(.9, 2.6, this.t) * .55 * smooth(9, 3, this.speed), A = this.stop, pull = (this.dig || 0) * smooth(.2, .45, this.t) * clamp(1 - this.stun) * (1 - .65 * ice), /* the player's own effort: {lt} */ dig = A.dig * (1 - .65 * ice) * (this.hard ? .3 : 1) * lerp(1, .62, smooth(8, 20, this.speed)) * (1 + .35 * pull), drag = A.lift * (1 - .5 * ice) * (this.hard ? .3 : 1); const soft = 1 - Math.exp(-30 * h); let bx, by, bz, fx, fy, fz;
    if (this.nb > BRD) { rot(BRD, 1, 0, 0); bx = ox; by = oy; bz = oz; rot(BRD, 0, 0, 1); fx = ox; fy = oy; fz = oz; }
    for (let i = 0; i < pads.length; i++) {
      const c = at[i]; if (!c.near) { c.sm = 0; continue; } const own = dig > .01 || drag > .01, J = c.ln / h; c.sm = own ? (c.sm || 0) + (J - (c.sm || 0)) * soft : J; if (c.ln <= 0 && !(own && c.sm > 2)) continue; const p = pads[i], b = p[0], k = b * 3, { nx, ny, nz } = c, G = c.sm; rot(b, p[1], p[2], p[3]); const x = ox - nx * c.r, y = oy - ny * c.r, z = oz - nz * c.r;
      let vx = V[k] + W[k + 1] * z - W[k + 2] * y, vy = V[k + 1] + W[k + 2] * x - W[k] * z, vz = V[k + 2] + W[k] * y - W[k + 1] * x; const vn = vx * nx + vy * ny + vz * nz; if (J > 0) this.hit = Math.max(this.hit, -c.vn);
      if (vn > 0 && J > 0) { const s = (Math.min(vn, Math.max(0, -c.vn - 1.5) * (this.hard ? .15 : .05)) - vn) / give(b, x, y, z, nx, ny, nz); kick(b, x, y, z, nx * s, ny * s, nz * s); }
      vx -= nx * vn; vy -= ny * vn; vz -= nz * vn; const v = len(vx, vy, vz); if (v < 1e-4) continue; const lump = wave(i, X[k] + x, X[k + 2] + z), kind = p[5], plough = J > 0 ? (pw * 4 + .22) * (c.r + .03) * v * v * h : 0, stop = l => l / give(b, x, y, z, vx / v, vy / v, vz / v);
      if (kind === 2) { // the board
        const up = bx * nx + by * ny + bz * nz, nose = fx * nx + fy * ny + fz * nz, sx = bx - nx * up, sy = by - ny * up, sz = bz - nz * up, sl = len(sx, sy, sz) || 1, X1 = sx / sl, Y1 = sy / sl, Z1 = sz / sl, vs = vx * X1 + vy * Y1 + vz * Z1, X2 = Y1 * nz - Z1 * ny, Y2 = Z1 * nx - X1 * nz, Z2 = X1 * ny - Y1 * nx, va = vx * X2 + vy * Y2 + vz * Z2, face = -Math.sign(vs) * up, dive = Math.sign(va) * (fx * X2 + fy * Y2 + fz * Z2) > 0 ? -nose : nose;
        const caught = /edge/.test(this.why || '') && this.t < .10 ? .7 : 0, across = .22 + .2 * lump + caught + 1.5 * smooth(.04, .24, face) * (ice ? 1 - .5 * ice : 1) + pw * .5 + arrest + pull * (1.25 + pw * .6), held = dig > .01 ? dig * (1 + .6 * pw) * smooth(.10, .45, Math.abs(up)) * A.side(X[k] + x - X[0], X[k + 1] + y - X[1], X[k + 2] + z - X[2], vx, vy, vz, v) * G : 0, along = .06 + 1.1 * smooth(.16, .5, dive) + pw * .12 + arrest * .4 + pull * (.6 + pw * .3);
        if (Math.abs(vs) > 1e-4) { const s = -Math.sign(vs) * Math.min(across * J + held, Math.abs(vs) / give(b, x, y, z, X1, Y1, Z1)); kick(b, x, y, z, X1 * s, Y1 * s, Z1 * s); } if (Math.abs(va) > 1e-4) { const s = -Math.sign(va) * Math.min(along * J, Math.abs(va) / give(b, x, y, z, X2, Y2, Z2)); kick(b, x, y, z, X2 * s, Y2 * s, Z2 * s); }
        continue;
      }
      const mu = ((this.hard === 1 ? .22 : this.hard ? .6 : kind === 1 ? .16 : kind === 0 ? .27 + .2 * lump : .34 + .9 * lump ** 4) * icy) + pw * .25 + (kind === 3 ? arrest * 1.6 + pull * 1.1 : arrest + pull * .25), held = (dig * (.30 + .40 * pw) + (drag > .01 && b >= UL && b <= FR ? drag * 1.1 * A.side(X[k] + x - X[0], X[k + 1] + y - X[1], X[k + 2] + z - X[2], vx, vy, vz, v) : 0)) * G, s = -Math.min(mu * J + held + plough, stop(v)) / v; kick(b, x, y, z, vx * s, vy * s, vz * s);
    }
  }
  // the joints as points, now and one 1/240 s ago, for the camera, the marks in the snow and the sound
  points() {
    const { x, o } = this, set = (i, b, l) => { rot(b, l[0], l[1], l[2]); const k = b * 3, a = ox, c = oy, d = oz; x[i].set(X[k] + a, X[k + 1] + c, X[k + 2] + d); const q = 1 / 240; o[i].set(x[i].x - (V[k] + W[k + 1] * d - W[k + 2] * c) * q, x[i].y - (V[k + 1] + W[k + 2] * a - W[k] * d) * q, x[i].z - (V[k + 2] + W[k] * c - W[k + 1] * a) * q); };
    set(0, PEL, [0, 0, 0]); set(1, PEL, this.waistAt); set(2, CHE, this.neckAt); set(3, HEA, [0, .10, 0]); set(4, CHE, this.pin[2].a); set(5, UL, this.pin[3].a); set(6, FL, [0, -FA / 2, 0]); set(7, CHE, this.pin[4].a); set(8, UR, this.pin[5].a); set(9, FR, [0, -FA / 2, 0]); set(10, PEL, this.pin[6].a); set(11, TL, this.pin[7].a); set(13, PEL, this.pin[8].a); set(14, TR, this.pin[9].a);
    const b = this.nb > BRD; set(12, b ? BRD : SL, this.an.L); set(15, b ? BRD : SR, this.an.R); if (b) { set(16, BRD, [0, .035, -.735]); set(17, BRD, [0, .035, .735]); rot(BRD, 0, 0, 1); this.f.set(ox, oy, oz); }
  }
  write() {
    const B = this.body, P = B.P, x = this.x, dir = (v, b, a, c, d) => { rot(b, a, c, d); return v.set(ox, oy, oz); }; for (let i = 0; i < PT.length; i++) if (i !== 3) P[PT[i]].copy(x[i]);
    dir(P.hipsF, PEL, 0, 0, 1); dir(P.chestF, CHE, 0, 0, 1); dir(P.chestU, CHE, 0, 1, 0); setHead(P, dir(t2, HEA, 0, 0, 1), dir(new V3(), HEA, 0, 1, 0));
    for (const [s, f, u, t] of [['L', FL, UL, TL], ['R', FR, UR, TR]]) { const w = P['wr' + s], e = P['el' + s]; P['tip' + s].copy(w).addScaledVector(t0.copy(w).sub(e).normalize(), this.tips[s]); dir(P['elH' + s], u, 0, 0, 1); dir(P['knH' + s], t, 0, 0, 1); B.grip[s] = damp(B.grip[s], 0, 8, 1 / 60); }
    for (const s of ['L', 'R']) B.keep.arm(P, s, 1, q0.fromArray(Q, CHE * 4), 1 / 24, this.size?.jw, this.size?.pw); // stiff rods are thinner than sleeves: an arm lies on the jacket, not in it
    const b = this.nb > BRD, set = (s, i) => { const l = this.toe[s]; rot(i, l[0], l[1], l[2]); P['to' + s].set(X[i * 3] + ox, X[i * 3 + 1] + oy, X[i * 3 + 2] + oz); }; set('L', b ? BRD : SL); set('R', b ? BRD : SR);
    if (b) { dir(P.boardF, BRD, 0, 0, 1); dir(P.boardU, BRD, 0, 1, 0); P.footU.copy(P.boardU); P.board.set(X[BRD * 3], X[BRD * 3 + 1], X[BRD * 3 + 2]); } else dir(P.footU, SL, 0, 1, 0);
    for (let i = 0; i < 3; i++) B.flex[i] = this.flex[i] *= .85; B.felled = this.front; /* how he lies: he gets up from there */ return B.pack();
  }
}
