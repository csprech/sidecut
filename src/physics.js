// Rider simulation. SI units, fixed 240 Hz. No spin is ever "played back": rotation comes from angular momentum
// that is wound up on snow, released through the edges at take-off, then conserved in the air while pose changes inertia.
import { Vector3 as V3, Quaternion as Q, Matrix4 } from 'three';
import { clamp, lerp, smooth, damp, wrap, DEG } from './util.js'; import { snowAt, baseMu, tempOf } from './snowpack.js'; import { under, run, ease, plough, spent, resist, slog, plunge, plungePitch, bear, edgeLim, steepCap, airDensity, windExposure, rockWear, sharkAt, wayOff, openWay } from './cliff.js'; import { footprintDistance, solids, sweeps, isRail, N as HIT } from './solid.js'; import { wade } from './wade.js'; import { plummet } from './crevasse.js'; import { ahead, REACH } from './roll.js'; import { BOARD_FEM } from './boardData.js'; import { FLAT } from './features.js';

export const DT = 1 / 240, G = 9.81, MASS = 76;
const HALF_X = 512, HALF_Z = 1024, LAST = 700;

// [name, hand (f front, b back, 2 both), point along board (+nose), side (+toe), tweak pitch, yaw, roll]
export const GRABS = {
  u: ['Nose', 'f', .72, .35, .35, 0, 0], ur: ['Mute', 'f', .05, 1, -.1, .55, -.1], r: ['Indy', 'b', -.02, 1, .05, -.35, -.1], dr: ['Crail', 'b', .5, 1, .3, -.2, -.1],
  d: ['Tail', 'b', -.72, .35, -.4, 0, 0], dl: ['Stalefish', 'b', -.13, -1, -.05, .5, .35], l: ['Melon', 'f', .13, -1, .05, .4, .45], ul: ['Method', 'f', .12, -1, -.35, .75, 1.05],
};
export const GRABS2 = {
  u: ['Rocket', '2', .74, .3, .55, 0, 0], ur: ['Japan', 'f', 0, 1, -.45, .95, -.25], r: ['Nuclear', 'b', .43, -1, .1, -.5, .3], dr: ['Truck Driver', '2', 0, 1, 0, 0, .1],
  d: ['Seatbelt', 'f', -.62, .4, -.25, -.55, 0], dl: ['Roast Beef', 'b', -.02, -.9, .1, .1, .15], l: ['Suitcase', 'f', 0, -1, .1, .1, .2], ul: ['Taipan', 'f', -.05, 1, -.35, .4, -.3],
};
const DIRS = ['r', 'ur', 'u', 'ul', 'l', 'dl', 'd', 'dr'], WAY = [[1, 0], [.7071, .7071], [0, 1], [-.7071, .7071], [-1, 0], [-.7071, -.7071], [0, -1], [.7071, -.7071]];
// How the board stands under a rider who is boning a grab: pitch, yaw and roll away from square. Pushing on the way the grab was picked is its own classic tweak (the table above). Any other way the feet
// decide: up straightens the front leg and pokes the nose out, down the back leg and the tail, sideways turns the board across. With a hand on the very end, only that end can be pulled up or let down
const SWING = .62;
// Boning one leg, for each grab with the front leg out (up) and with the back leg out (down): how far the hips go back over the other foot, how high they sit over the board, how the back leans to reach (two
// numbers), and how far the board tips. Found by searching (tools/bones.mjs) for the straightest leg that keeps the hand on the edge, the back no further over than a rider's, and nothing jumping
export const BONES = {
  'Indy up': [.58, .75, -.29, -.7, .3], 'Indy down': [.62, .27, .65, .79, .68], 'Mute up': [.65, .45, .6, .58, .53], 'Mute down': [.58, .72, -.26, -.68, .31], 'Melon up': [.61, .35, .05, .9, .25], 'Melon down': [0, .75, .65, -.66, .65],
  'Stalefish up': [0, .67, .49, -.46, .75], 'Stalefish down': [.61, .48, .49, .87, .18], 'Method up': [.61, .32, .37, .64, .11], 'Method down': [0, .75, .25, -.16, .74], 'Crail up': [.03, .75, -.9, -.8, .75], 'Crail down': [.65, .67, .9, .88, .71],
  'Japan up': [.65, .35, .9, .89, .03], 'Japan down': [.16, .75, -.86, -.71, .75], 'Taipan up': [.65, .3, .74, .83, .7], 'Taipan down': [.2, .74, -.77, -.13, .28], 'Nuclear up': [0, .69, -.73, -.8, 0], 'Nuclear down': [.65, .26, .87, .9, .72],
  'Roast Beef up': [.54, .25, -.9, -.68, 0], 'Roast Beef down': [.65, .34, .5, .34, .01], 'Suitcase up': [.64, .4, .48, .13, .19], 'Suitcase down': [.24, .72, -.75, .12, .48], 'Truck Driver up': [.65, .45, .9, .9, 0], 'Truck Driver down': [-.2, .55, 0, 0, .7],
  'Rocket down': [.65, .4, .84, .68, .63], 'Seatbelt up': [.65, .75, .9, .9, .19] }, END = [.44, .46, 0, 0, 0];
// A few grabs already take all the reach there is: how much of the legs' push (poke, turn) is left with that hold, and how much of the grab's own tweak it takes to get there at all
const ROOM = { Rocket: [.5, .3, .8], Seatbelt: [.5, 0, .9], Nuclear: [.8, .8, 0], Crail: [.65, 1, 0], Japan: [.8, .15, .9], Taipan: [1, 1, .3], Method: [1, 1, .35], 'Truck Driver': [.8, .7, 0] }, FREE = [1, 1, 0];
export const bonesOf = (g, poke) => BONES[g[0] + (poke > 0 ? ' up' : ' down')] || END;
export const lookOf = R => R.grabAmt < .85 || R.boned < .4 ? "" : R.own >= Math.max(Math.abs(R.poke), Math.abs(R.shift)) || Math.abs(R.grab[2]) > .55 && Math.abs(R.poke) > Math.abs(R.shift) ? 'Tweaked' : Math.abs(R.shift) > Math.abs(R.poke) ? 'Shifty' : R.poke > 0 ? 'Nosebone' : 'Tailbone';
export const boneOf = R => { const g = R.grab; if (!g) return [0, 0, 0]; const t = R.tweak, end = Math.abs(g[2]) > .55; return [g[4] * t - (end ? .5 * g[4] * Math.abs(R.poke) : bonesOf(g, R.poke)[4] * R.poke), g[5] * t - SWING * R.shift, g[6] * t]; };

export const ASSIST = {
  chill: { edgeMax: .93, lvl: 1.35, catchV: 99, bailTilt: 62, sketchTilt: 42, lip: .06, clip: .17, miss: .6, balance: .35, pipe: 1, impact: 14.5, yaw: .6, hold: 9, damp: 6, grip: 2.2, square: .7, drift: .35, reach: .3, save: 1, carry: .25, line: 1, late: .24, early: .45, pop: .16, help: 1, snap: 20, aim: 1, hop: 1.3, auto: 9 },
  standard: { edgeMax: 1, lvl: .85, catchV: 5.2, bailTilt: 50, sketchTilt: 30, lip: .04, clip: .105, miss: 1, balance: .75, pipe: .93, impact: 11.8, yaw: .22, hold: 2.6, damp: 3, grip: 1.35, square: .5, drift: .6, reach: .24, save: .92, carry: .5, line: .85, late: .18, early: .35, pop: .11, help: .92, snap: 17, aim: .8, hop: 1.1, auto: 6 },
  sim: { edgeMax: 1.07, lvl: .3, catchV: 3, bailTilt: 40, sketchTilt: 20, lip: .03, clip: .07, miss: 1.25, balance: 1.25, pipe: .5, impact: 9.8, yaw: .05, hold: .8, damp: 1.1, grip: 1, square: 0, drift: .85, reach: .12, save: .45, carry: .85, line: .5, late: .10, early: .26, pop: .05, help: .46, snap: 9, aim: .25, hop: .35, auto: 1.5 },
};
// legs: the hardest push the legs can give, in body weights. fold: how fast the rider may still be coming down, m/s, when they are used up and the seat or a hand meets the snow, and still ride on
// arms: how much momentum swinging arms and hips can hold against the rest of the body in the air, kg m2/s. Two arms going round one and a half times a second hold about nine
{ const o = { chill: [8.5, 9.4, 10], standard: [7.5, 7.4, 8], sim: [6.4, 4.6, 4] }; for (const k in o) [ASSIST[k].legs, ASSIST[k].fold, ASSIST[k].arms] = o[k]; }
// Rails: the levels differ in how much the jump aims and how forgiving balance is; never magnetic centering or free spinning.
// aim: how far beside the line a jump still gets gentle help, m. push/hop: max jump assist. reach: air hip reach. knees: edge clearance. railBal: natural balance reflex (0..1). railBand: off-center landing band preserved by aimRail, m
const JUMP = { chill: { aim: .85, push: 1.5, hop: 1.1, reach: .28, knees: .50, railBal: .86, railBand: .05 }, standard: { aim: .55, push: .95, hop: .75, reach: .18, knees: .54, railBal: .54, railBand: .10 }, sim: { aim: 0, push: 0, hop: 0, reach: .08, knees: .62, railBal: .26, railBand: .40 } }; for (const k in JUMP) Object.assign(ASSIST[k], JUMP[k]);
// What a waxed base does on it. The base is the same plastic that lines chutes and bearings: dry on steel it slides at .09 to .2 by the data sheets, and wax and a film of snow keep it at the low end; on a plastic box a little more, on planks and bark a lot. mu: sliding, bite: how much more once the leading edge digs in, land: how much of a hard landing on that edge it takes off the feet
const OPEN = { round: 1, bar: 1, wood: 1 }; // these stand on legs: a board on the snow goes in under them
const STUFF = { round: { mu: .085, bite: .03, land: .12 }, bar: { mu: .085, bite: .05, land: .16 }, tube: { mu: .09, bite: .03, land: .12 }, box: { mu: .11, bite: .10, land: .28 }, wood: { mu: .16, bite: .16, land: .5 }, log: { mu: .18, bite: .18, land: .55 } };
// Spins and rails can each be set easier or harder than the rest: these are the parts of an assist level that belong to them
const PART = { spin: ['late', 'early', 'pop', 'help', 'snap'], rail: ['balance', 'reach', 'aim', 'push', 'hop', 'knees', 'railBal', 'railBand', 'square'] };
export const assistOf = (name, own = {}) => { const a = { ...(Object.hasOwn(ASSIST, name) ? ASSIST[name] : ASSIST.standard) }; for (const k in PART) { const b = Object.hasOwn(ASSIST, own[k]) ? ASSIST[own[k]] : null; if (b) for (const f of PART[k]) a[f] = b[f]; } return a; };
export const defaultSetup = { goofy: false, flex: .45, sidecut: 7.6, edge: .75, wax: .8, angF: 15, angB: -12 };

// On a rail the rider is two halves joined at the hips: board and legs, chest and wide arms (moments of inertia, kg m2)
const IL = 1.35, IU = 3, HIPS = 1.55, Q90 = Math.PI / 2, SHARE = .52; // SHARE: how much of a turn of the shoulders the legs and board answer the other way when there is nothing to stand on
export const TIP = .75, PRESS = .5, FEET = .27, LIE = .5; // half the board, where the weight sits when one end is pressed, where the bindings are, and how far the base really lies on the snow, m from the middle
// The body is most of the weight and it hangs on the legs: the snow pushes the board, the board pushes the legs, and only the legs push the body
const BODY = .86, TALL = .96, FOLD = .40, LOW = .50, legOf = c => TALL - FOLD * c; export const bent = l => (TALL - l) / FOLD;
const SPIN = 15.5, FLIP = 24; // the most a full throw of the shoulders gives: a spin and a flip, kg m2/s
// on a rail. FALL: how fast a body tips over, 1/s. HIP: how far out a swing of hips and arms can catch it, m. FEEL: how firmly the feet answer. LEAN: from here on nobody comes back, m. If0: how hard it is to tip, kg m2
const FALL = 3.22, HIP = .13, FEEL = 1.9, LEAN = .40, If0 = 7, PUSH = .30 /* how far a full stick can shove the feet out from under the weight, m */, LUG = { box: 3.2, wood: 2.4, log: 2 } /* how fast shoulders held over bring the board round after them, rad/s */, vq = (v, q, hl) => (v.x * -q.tz + v.z * q.tx) / hl;
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), UP = new V3(0, 1, 0), _q = new Q(), _m = new Matrix4(), _qf = new Q(), _u = new V3(), _e = new V3(), _g = new V3(), _h = new V3(), _r = new V3(), _t = new V3(), _v = new V3(), _l = new V3(), _bf = new V3(), _bu = new V3(), _br = new V3(), FLY = { up: 0, head: 0, turn: 0, per: 1, r: [0, 0, 0] }, J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];

// how far a board has to be on edge for this part of all the snow can hold, radians: the other way round of eng in ground()
const bite = (sn, k) => sn.from + (sn.to - sn.from) * (.5 - Math.sin(Math.asin(1 - 2 * clamp(k)) / 3));
// The rider as rods, for running into things: part, the speed in m/s that puts you down when it hits, how much of the knock the whole rider feels, thickness
const LIMBS = [['board', 3.5, 1, .02], ['shin', 3.2, 1, .065], ['shin', 3.2, 1, .065], ['thigh', 3.6, 1, .085], ['thigh', 3.6, 1, .085], ['trunk', 4.2, 1, .16], ['head', 2.8, .6, .125], ['arm', 9, .22, .05], ['arm', 9, .22, .05]], _A = [0, 0, 0], _B = [0, 0, 0];

export class Rider {
  constructor(ter) {
    this.ter = ter; this.setup = { ...defaultSetup }; this.assist = ASSIST.standard; this.events = []; this.sf = {};
    for (const k of ['p', 'v', 'n', 'f', 'r', 'c', 'u', 'L', 'w', 'tn', 'landN', 'landP', 'camF', 'tkP', 'landV', 'miss', 'co', 'Ls', 'Lf', 'B', 'Lw', 'arms', 'railSqV']) this[k] = new V3();
    this.q = new Q(); this.reset(0, 1000);
  }
  emit(type, d = {}) { this.events.push({ type, t: this.t, ...d }); }

  reset(x, z, heading) {
    const T = this.ter; this.t = 0; this.acc = 0; this.dive = 0; this.powder = null; this.powderBed?.restart(); this.f.set(0, 0, 0);
    this.p.set(x, T.height(x, z), z); this.v.set(0, 0, 0); this.normal(this.p, this.n.set(0, 1, 0));
    if (heading === undefined) { this.f.set(this.n.x, 0, this.n.z); if (this.f.lengthSq() < 1e-5) this.f.set(0, 0, -1); }
    else this.f.set(Math.sin(heading), 0, -Math.cos(heading));
    this.f.normalize(); this.mode = 'ground'; this.basis(); this.L.set(0, 0, 0); this.w.set(0, 0, 0); this.B.set(0, 0, 0); this.Lw.set(0, 0, 0); this.arms.set(0, 0, 0);
    Object.assign(this, {
      yawRate: 0, edge: 0, edgeV: 0, press: 0, crouch: .25, crouchV: 0, crouchRate: 0, twist: 0, twistV: 0, dTwist: 0, Lspin: 0, sw: 1, load: 1, popT: 0, popAcc: 0, popV: 0, popped: -9,
      airT: 0, landT: 9, sketch: 0, wobble: 0, grab: null, grabbed: null, grabAmt: 0, tweak: 0, bx: 0, by: 0, bxV: 0, byV: 0, poke: 0, shift: 0, boned: 0, own: 0, pick: 0, leg: .9, rail: null, prop: null, struckT: -9, ryv: 0, ryw: 0, wu: 0, flick: 0, rx0: 0, toRail: null, rl: 0, rlv: 0, ry: 0, tuck: 0, railCd: 0, tLand: 9, slip: 0, skid: 0, carveG: 0, speed: 0,
      catchT: 0, stuck: 0, prevRt: 0, flip0: 0, fix: 0, path: 0, cap: 1, extra: 1, landPitch: 0, landImpact: 0, airH: 0, kappa: 0, brake: 0, spin: 0, inv: 0, upside: false, minUp: 1, flipA: 0, rollA: 0, bal: 0, wallAir: false, Is: 2.3, If: 7.6,
      // sup: where along the board (+ nose) the weight rests. pit, rol: the board's own tilt, nose up and right side up. lf, lr: how far the body leans off balance
      sup: 0, pit: 0, pitV: 0, rol: 0, rolV: 0, lf: 0, lfv: 0, lr: 0, lrv: 0, over: 0, end: 0, pressed: false, turned: 0, nol: 0, aimF: 0, aimR: 0, aimZ: 0,
      // bend: shoulders thrown toward the nose (+) or tail of the ride, seen in the direction of travel. Lflip: the head-over-heels momentum that is leaving the body through the feet. dig: how hard the feet have been pushing on the snow
      bend: 0, bendV: 0, Lflip: 0, dig: 1, turnA: 0, push: false,
      // tail: how much longer the tail is still on the lip after the middle of the board has left it, s. A throw that is under way goes on pushing until then
      tail: 0, thr: null, thrown: 0, sk: [{ x0: 0, y0: 0, x1: 0, y1: 0, t0: -9, t1: -9 }], still: 0, sx: 0, sy: 0, tuckTo: null, tkRt: 0, kP: 1,
      // legV: how fast the legs are getting longer. brace: what the muscles have got used to holding, m/s2. hit: the kick the board got from below this step, m/s. jolt: the kicks of the last twentieth of a second together, into: what gave them. gl: how hard the ground pushes, before the legs even it out
      sore: 0, snowD: 0, legV: 0, need: 0, fold: 0, lookT: 0, brace: G, hit: 0, jolt: 0, into: 'Hit a bank', gl: 1, pressV: 0, slash: 0,
      // how the board is bent between the feet, in front of them and behind them (1/m, + is tips up), and how fast that changes
      bm: 0, bn: 0, bt: 0, bmV: 0, bnV: 0, btV: 0,
      // latG: how hard the snow really pushes sideways, g, + toward the rider's right
      latG: 0,
      // sideA: the same, m/s2, as the legs feel it. nl: how much of the weight presses the board into the snow, g. know: the edge hold the rider reckons with. chat: how hard the edge is skipping, 0-1. sink: how deep the board runs in loose snow, m. thru: broken through a crust, 0-1
      sideA: 0, nl: 1, know: 0, wash: 0, rtS: 0, chat: 0, chatP: 0, sink: 0, thru: 0,
      // lean: how far the body is tipped over into the turn, radians, + toward the rider's right, and how fast that changes
      lean: 0, leanV: 0, fore: 0, trim: 0,
      // On steel. ly, lyv: how far the weight is to the right of it, m. bv: how fast the board slides across it. lx, lxv: how far the weight is ahead of the feet. psh, pfx: where the legs push from, sideways and along. swung: how much of a swing is used up. clear: how long the legs may be to get over an edge
      // nod: how fast the body tips over the nose with the ground, rad/s. foot: how much the feet had left to push against when they left an edge, 0-1
      // dive: how deep in loose snow the board is after a hard landing, m, and how fast it still goes down. deepest: the bottom of that hole. wad: how hard the snow in there holds the board back, m/s2. knock: what of the landing the legs could not take, m/s. Fl: how hard the legs push, m/s2
      // swing: the brake has been let go and the board is on its way back under the rider, 0-1
      swing: 0,
      nod: 0, foot: 1, dive: 0, diveV: 0, deepest: 0, wad: 0, knock: 0, Fl: G, res: null, drop: false, ownF: 0, ownR: 0, wear: 0, rockOn: false, rockT: -9, sharkKey: 0, sharkT: -9, windK: 1, windT: 0,
      ly: 0, lyv: 0, bv: 0, lx: 0, lxv: 0, psh: 0, pfx: 0, swung: 0, clear: 1, turnG: 0,
      wet: null, soaked: -99, fell: null, why: '', arch: 0, look: 0, hx: 0, hz: 0, held: 0, heldT: -9, shy: 0, shyA: 0, shyX: 0, shyS: 1, shyT: 0,
    });
    this.co.set(0, 0, 0); this.camF.copy(this.f); this.events.length = 0; if (this.n.y < .88 && Math.abs(this.r.y) > .15) this.edge = clamp(G * this.r.y * .085, -.85, .85); this.com();
  }
  com() { this.leg = legOf(this.crouch); _a.copy(this.u).addScaledVector(this.f, this.lf).addScaledVector(this.r, this.lr).normalize(); this.c.copy(this.p).addScaledVector(_a, this.leg - this.dive).add(this.co); }
  basis() { // rebuild the board frame from heading and surface normal
    const { n, f, r, u } = this; f.addScaledVector(n, -f.dot(n)).normalize(); r.crossVectors(f, n); u.copy(n);
    _a.copy(f).negate(); _m.makeBasis(r, n, _a); this.q.setFromRotationMatrix(_m);
  }
  fromQ() { this.r.set(1, 0, 0).applyQuaternion(this.q); this.u.set(0, 1, 0).applyQuaternion(this.q); this.f.set(0, 0, -1).applyQuaternion(this.q); }

  // surface normal; at creases (lips, wall tops) keep the side that continues the previous normal
  // The snow ahead stands up like a wall. Which way is out? Look round the board for snow that is higher than the slope you stand on, and go the other way. The wall's own top says nothing about that.
  away(n) {
    const T = this.ter, { p, v } = this, o = new V3(); for (const r of [.16, .34]) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, x = Math.cos(a) * r, z = Math.sin(a) * r, e = T.height(p.x + x, p.z + z) - p.y + (n.x * x + n.z * z) / Math.max(.2, n.y); if (e > .2) { o.x -= x * Math.min(e, 1); o.z -= z * Math.min(e, 1); } }
    if (o.lengthSq() < 1e-5 || o.dot(v) >= 0) o.set(-v.x, 0, -v.z); return o.normalize();
  }

  // The board is long and stiff: over a fold in the snow it lies like a plank, on what is under its ends as much as under its middle. h comes back as the height it rests at
  normal(p, n) {
    const T = this.ter, e = lerp(.14, .6, smooth(.03, .3, this.dive)) /* deep in the snow a board feels the slope over its whole length, not the ripple on top of it */, ny = Math.max(.05, n.y), px = -n.x / ny, pz = -n.z / ny, fx = this.f.x, fz = this.f.z, a = LIE / 2, h1 = T.height(p.x + fx * a, p.z + fz * a), h2 = T.height(p.x + fx * LIE, p.z + fz * LIE), t1 = T.height(p.x - fx * a, p.z - fz * a), t2 = T.height(p.x - fx * LIE, p.z - fz * LIE), h = T.height(p.x, p.z), sag = ((h2 + t2) / 2 + h1 + t1 + h) / 4 - h - .012;
    const pick = (a, b, prev) => Math.abs(a - b) < .35 ? (a + b) / 2 : Math.abs(a - prev) < Math.abs(b - prev) ? a : b;
    const gx = pick((T.height(p.x + e, p.z) - h) / e, (h - T.height(p.x - e, p.z)) / e, px);
    const gz = pick((T.height(p.x, p.z + e) - h) / e, (h - T.height(p.x, p.z - e)) / e, pz);
    const l2 = fx * fx + fz * fz, g2 = gx * gx + gz * gz, step = (gx * px + gz * pz + 1) / Math.sqrt((g2 + 1) * (px * px + pz * pz + 1)) < .9; if (l2 < .1 || sag <= 0 && !step) { n.set(-gx, 1, -gz).normalize(); return h; }
    const ends = (h2 - t2) / (2 * LIE), al = gx * fx + gz * fz; let A = sag > 0 ? lerp(al, ends, Math.min(1, sag / .03)) : al, C = 0; if (step) { // an edge narrower than the board: it is the whole base that comes to lie on it
      if (g2 > 3) { const l = .3 / Math.sqrt(g2), x = p.x + gx * l, z = p.z + gz * l; if (T.height(x, z) - p.y < .35) { const a = (T.height(x + e, z) - T.height(x - e, z)) / (2 * e), b = (T.height(x, z + e) - T.height(x, z - e)) / (2 * e); if (a * a + b * b < 2) { n.set(-a, 1, -b).normalize(); return T.height(p.x, p.z); } } } // the upright face just under the top of something: the board slides over the edge onto what lies above
      if (Math.abs(ends) < Math.abs(A)) A = ends; const l = Math.sqrt(l2), q = .26 / l, ac = (gz * fx - gx * fz) / l, wide = (T.height(p.x - fz * q, p.z + fx * q) - T.height(p.x + fz * q, p.z - fx * q)) / .52; if (Math.abs(wide) < Math.abs(ac)) C = (wide - ac) / l; T.height(p.x, p.z); }
    const k = (A - al) / l2; n.set(-gx - fx * k + fz * C, 1, -gz - fz * k - fx * C).normalize(); return h + Math.max(0, sag);
  }

  step(I, dt) { dt = Math.min(dt, .25);
    if (I.grab || I.alt) this.grip = true; else if (this.grip) { if (Math.hypot(I.rx, I.ry) < .35 || this.mode !== 'air' && this.landT > .25) this.grip = false; else I = { ...I, rx: 0, ry: 0 }; } // a stick that picked a grab is not a pair of shoulders until it has been let go
    const n = Math.max(1, Math.round(dt / DT)); for (let k = 0; k < n; k++) this.sub(I, dt / n); } // whole steps per frame, so motion never judders
  sub(I, dt = DT) {
    if (!(dt > 1e-6)) return; this.t += dt; this.powder = null; if (this.mode === 'bail') return; this.slides?.tick(dt, this);
    this.railCd -= dt; this.sketch = Math.max(0, this.sketch - dt); this.landT += dt;
    this.legs(I, dt); this.hit = 0;
    if (this.mode === 'ground') { this.ground(I, dt); this.slides?.carried?.(this, dt); } else if (this.mode === 'air') this.air(I, dt); else if (this.mode === 'rail') this.onRail(I, dt); this.flexing(dt); if (this.ter.crevasses?.length && this.mode !== 'bail') plummet(this, dt);
    if (this.mode !== 'ground') this.fore = this.trim = 0;
    this.speed = this.v.length(); if (this.mode !== 'bail') this.collide();
    if (!isFinite(this.p.x + this.p.y + this.v.x + this.L.x + this.q.x)) this.reset(0, 1000);
  }

  // leg compression, pop trigger and torso wind-up
  legs(I, dt) {
    const S = this, rel = S.prevRt - I.rt; S.prevRt = damp(S.prevRt, I.rt, 30, dt);
    const want = Math.max(S.mode === 'rail' ? .34 + .12 * Math.abs(Math.sin(S.ryw)) + .34 * Math.exp(-S.railT * 2.6) : .18, I.rt * .95, /* on steel the knees stay soft: they swallow the hit, then stay a little bent */ S.mode === 'air' ? S.grabAmt * .9 : .5 * Math.abs(S.bend)) + (S.mode === 'ground' ? clamp((Math.hypot(S.gl, S.sideA / G) - 1) * .10, 0, .3) : 0) + .5 * S.sore * (1 - .5 * clamp(I.rt)); S.sore = Math.max(0, S.sore - dt / 1.9); /* legs that have just stopped a big fall come up slowly */
    if (rel > .25 && S.crouch > .32 && S.popT <= 0 && S.mode !== 'air') {
      S.nol = Math.abs(S.press) > .24 ? Math.sign(S.press) * S.sw : S.mode === 'rail' && Math.abs(S.sup) > .28 ? Math.sign(S.sup) * S.sw : -.45; // jump out of a press or nose/tail contact and it goes off that end, otherwise a touch off the tail
      S.popT = .32; S.popAcc = 0; S.popV = (1 - .6 * S.sore) * Math.pow(clamp((S.crouch - .18) / .75), .6) * (2.45 + S.setup.flex * .6) * (1 + .12 * Math.abs(S.press)) * lerp(1, .5, S.mode === 'ground' && S.speed > 2 ? Math.max(smooth(.05, .3, S.v.y / S.speed), smooth(1.4, 2.4, S.dig)) : 0); /* legs already holding up two riders' worth of weight have less left to jump with */ S.legV = Math.max(S.legV, S.popV * .5); S.popA = ((S.popV * 1.25) ** 2 - S.legV ** 2) / (2 * Math.max(.05, .90 - S.leg)); S.emit('pop', { v: S.popV });
    }
    else if (rel > .25 && S.crouch > .32 && S.mode === 'air' && S.airT < S.assist.pop && S.tkRt > .3 && !S.latePop) { const k = .46 * smooth(S.assist.pop * 1.6, S.assist.pop * .4, S.airT), v = Math.pow(clamp((S.crouch - .18) / .75), .6) * (2.45 + S.setup.flex * .6) * k * BODY; S.latePop = true; S.v.addScaledVector(S.tn, v); S.legV = Math.max(S.legV, v); S.predict(); S.air0 = S.airT + S.tLand; S.emit('pop', { v }); } // a thumb that comes off the trigger just after the lip: the tail was still on it
    const c0 = S.crouch;
    if (S.mode === 'air') { const k = want > S.crouch ? 15 : 7; S.crouchV += ((want - S.crouch) * k * k * .5 - S.crouchV * k * 1.45) * dt; S.crouch = clamp(S.crouch + S.crouchV * dt, 0, 1.05); }
    else { // muscles hold up what they are used to holding, give way under a blow, and take their time to stand up again
      if (S.mode === 'ground' && !--S.lookT || S.lookT < 0) { S.lookT = 8; if (S.mode === 'ground') ahead(S, I, TALL, LOW); else S.need = S.fold = 0; } const flat = S.hit / dt, kick = S.mode === 'ground' && flat >= 0 ? Math.max(0, Math.hypot(flat, S.sideA) - 1.25 * S.leg * Math.max(0, Math.abs(S.leanV) - .9) ** 2) : flat; /* leaning into a turn the legs carry the weight and the turn together, along the line of the body. Going over from one edge to the other that body swings over the top of the board, and for a moment there is hardly any weight on it */ S.brace = damp(S.brace, clamp(kick, 0, 34), kick > S.brace ? 7 : S.fold ? 45 : 11, dt); let F; /* who sees the snow fall away stops pushing at once */
      if (S.popT > 0) F = kick + S.popA; // a jump is a push that lasts until the legs run out
      else { const down = smooth(.1, .9, -S.legV); F = S.brace + Math.min(118 * ((S.fold ? Math.min(S.fold, legOf(want)) : legOf(want)) - S.leg), lerp(9 - 3.5 * S.landImpact, 24, down)) - lerp(18.5, 12.5, down) * S.legV; if (S.leg < .57) F += (S.legV < 0 ? 900 : 90) * (.57 - S.leg); F = clamp(F, 0, Math.max(Math.min(64, S.assist.legs * G), S.hold || 0)); } S.Fl = F;
      S.legV += (F - kick) * dt; S.leg += S.legV * dt; if (S.leg < LOW) { if (S.legV < -1 && S.mode === 'ground' && (S.landT < .5 || S.jolt > 3 || S.wild())) { if (S.dive > 0) { S.knock = Math.hypot(S.knock, S.legV); if (S.knock > S.assist.fold * bear(S.hole) && S.res.left > S.knock * .4) return S.bail('Too much impact', S.res); if (S.diveV > 0) S.diveV -= S.legV * BODY; /* in deep snow the body goes on down and takes the board with it */ } else if (S.jolt > 3 && -S.legV > S.assist.fold * (1 + 1.2 * (S.snow?.give || 0))) return S.bail(S.into); else if (S.landT > .5 && -S.legV > S.assist.fold) return S.bail('Too much impact', { impact: -S.legV, left: -S.legV, air: 0, load: S.gl }); /* the foot of a steep face, met too fast */ S.folded(-S.legV); } S.leg = LOW; S.legV = Math.max(0, S.legV); } if (S.leg > TALL) { S.leg = TALL; S.legV = Math.min(0, S.legV); }
      S.crouch = bent(S.leg); S.crouchV = -S.legV / FOLD; { const g = S.mode === 'ground' ? Math.hypot(S.gl, S.sideA / G) : S.gl; S.load = damp(S.load, (BODY * F + (1 - BODY) * g * G) / G, 60, dt); S.nl = S.load * (S.gl > .02 ? S.gl / g : 1); } S.hold = Math.max(0, (S.hold || 0) - 90 * dt);
    }
    S.crouchRate = (S.crouch - c0) / dt;
    S.flick = damp(S.flick, (I.rx - S.rx0) / dt, 9, dt); S.rx0 = I.rx; S.stroke(I, dt);
    // Head over heels works like the spin: lean the shoulders over one end to wind up, then throw them at the other. The feet push against that throw, and that is
    // where the turning comes from, so it takes a load under the board: plenty in the curve of a kicker, not much on the flat
    const off = S.mode === 'air' && S.tail <= 0;
    { const kb = I.digital ? 10 : 13, to = off || I.grab || I.alt ? 0 : I.ry * smooth(.22, .55, Math.abs(I.ry) / Math.max(.001, Math.abs(I.rx))); /* a thumb that is only a little off straight still means straight */ S.bendV += ((to - S.bend) * kb * kb - S.bendV * kb * 1.75) * dt; S.bend = clamp(S.bend + S.bendV * dt, -1.15, 1.15);
      if (!off) { if (S.mode !== 'air') S.dig = damp(S.dig, S.popT > 0 ? Math.max(S.dig, S.gl) : S.gl, S.gl > S.dig ? 16 : 5, dt); const g = -S.bendV * 4.5 * (S.bend * S.bendV > 0 && Math.abs(S.Lflip) < 2.5 ? .35 : 1), T = Math.abs(g) > Math.abs(S.Lflip) || g * S.Lflip < 0 ? .045 : .26; S.Lflip += (g - S.Lflip) * Math.min(1, dt / T); } }
    if (S.mode === 'rail') { S.Lspin = 0; return; }
    let target = S.grab && S.grabAmt > .1 ? 0 : -I.rx * 1.35 * smooth(.1, .32, Math.abs(I.rx) / Math.max(.001, Math.abs(I.ry)));
    if (off && (!S.toRail || S.thr)) { const rate = S.B.dot(S.u) / S.Is; target = clamp(target * .75 + clamp(rate * .085, -.62, .62) * lerp(1, -.45, smooth(.55, .22, S.tLand)) * smooth(1.5, 3.5, Math.abs(rate)), -1.35, 1.35); } // the shoulders run ahead of the hips, and the hips ahead of the board; for the landing the chest waits and the board comes round last
    // Feet out of line with where you are going: turn the legs under you and let the shoulders go the other way. That is all anybody can do up there, and it is good for about 40 degrees
    if (off && !S.toRail && Math.abs(I.rx) < .25 && S.tLand < .55 && S.u.y > .5 && S.landV.lengthSq() > 9) { const e = S.offLine(); if (Math.abs(e) < 1.1) target = lerp(target, S.twist + e / SHARE, S.assist.line * smooth(.55, .38, S.tLand)); target = clamp(target, -1.35, 1.35); }
    if (S.mode === 'air' && S.toRail && !S.thr && Math.abs(I.rx) < .25) { const y = Math.atan2(S.v.z * S.f.x - S.v.x * S.f.z, S.v.x * S.f.x + S.v.z * S.f.z); target = -(y - Math.round(y / Math.PI) * Math.PI) * .55 * smooth(.42, .2, S.tLand); } // coming down across a rail without spinning: chest open toward its end
    const k = I.digital ? 10 : 14;
    S.twistV += ((target - S.twist) * k * k - S.twistV * k * 1.75) * dt; S.dTwist = S.twistV * dt; S.twist = clamp(S.twist + S.dTwist, -1.5, 1.5);
    // Momentum leaving the torso through the edges: quick to build, fading if you are still on snow, so release timing matters.
    if (!off) { const g = S.twistV * .92 * (S.twist * S.twistV > 0 && Math.abs(S.Lspin) < 2.5 ? .35 : 1) * (S.mode === 'ground' && Math.abs(I.rx) < .2 ? smooth(.15, .5, S.landT) : 1) /* shoulders coming back square after a landing are not a throw */, T = Math.abs(g) > Math.abs(S.Lspin) || g * S.Lspin < 0 ? .045 : .26; S.Lspin += (g - S.Lspin) * Math.min(1, dt / T); }
  }

  // The legs have given all they had and the rider is still coming down: the seat goes into the snow, a hand goes down next to it, and both drag
  folded(left) { const S = this, sp = S.v.length(); if (sp > 1) S.v.multiplyScalar(1 - Math.min(.45, .3 * left / sp)); S.sketch = Math.max(S.sketch, Math.min(.9, .2 + .11 * left)); S.lfv -= S.sw * Math.min(2, left * .35); S.emit('fold', { v: left }); }

  // The right stick is the shoulders. What counts is how it is thrown: from where to where, and when. Its path is cut into strokes, each from where it rested or turned back to the furthest point it reached
  stroke(I, dt) {
    const S = this, L = S.sk, k = L[L.length - 1], x = I.grab || I.alt ? S.sx : I.rx, y = I.grab || I.alt ? S.sy : I.ry, moved = Math.hypot(x - S.sx, y - S.sy) > .012; S.still = moved ? 0 : S.still + dt; const px = S.sx, py = S.sy; S.sx = x; S.sy = y; if (!moved) return;
    const ax = k.x1 - k.x0, ay = k.y1 - k.y0, m = Math.hypot(ax, ay), rest = S.t - k.t1 > .07;
    const dx = x - k.x1, dy = y - k.y1, far = Math.hypot(dx, dy), on = m > .1 ? (dx * ax + dy * ay) / m : far;
    if (rest && S.t - k.t1 < .24 && m > .3 && on > .9 * far) { k.x1 = x; k.y1 = y; k.t1 = S.t; return; } // from one arrow key to the other there is a moment with neither held: still one throw
    if (rest || on < -.3 || far > .3 && on < far * .5) { L.push({ x0: rest ? px : k.x1, y0: rest ? py : k.y1, x1: x, y1: y, t0: rest ? S.t - dt : k.t1, t1: S.t }); if (L.length > 5) L.shift(); return; }
    if (Math.hypot(x - k.x0, y - k.y0) >= m - .004 && on >= far * .5) { k.x1 = x; k.y1 = y; k.t1 = S.t; }
  }
  // The throw that goes with a take-off at time lip. A stick that is let go after a wind-up unwinds the shoulders too, only with less behind it. One that springs back after a push means nothing
  // reach: the hand is going for a grab, so a push that only began in the air was meant for that
  throwAt(lip, reach = false) {
    const S = this, L = S.sk, A = S.assist, far = k => { const x = k.x1 - k.x0, y = k.y1 - k.y0, m = Math.hypot(x, y); return { x, y, m, out: m ? clamp((k.x1 * x + k.y1 * y) / m) : 0 }; }; let k = null, d = null;
    for (let i = L.length - 1; i >= 0 && !k; i--) { const a = far(L[i]); if (a.m < .3 || L[i].t0 > lip + A.late) continue; const P = L[i - 1], p = i ? far(P) : null, thrown = p && p.m > .3 && p.out > .3, mid = Math.hypot(L[i].x0, L[i].y0) < .35;
      if (mid && L[i].t0 > lip + A.late * .45 || reach && L[i].t0 > lip - .02 && (mid || thrown && P.t1 > lip - .12)) continue;
      if (thrown && p.m > a.m * 1.2 && P.t1 > lip - A.early && (p.x * a.x + p.y * a.y) / p.m / a.m > -.5) { k = P; d = p; break; } // the thumb rolls on round the rim: still the same throw
      if (a.out < .3 && i) { if (thrown && ((L[i].t0 > lip - .03 || L[i].t0 - P.t1 < .22) && P.t1 > lip - A.early || p.m > 1.3 && P.t1 > lip - A.early)) { k = P; d = p; break; } } k = L[i]; d = a; }
    if (!k) return null; const early = lip - k.t1, rate = d.m / Math.max(.02, k.t1 - k.t0), u = d.m * (.6 + .4 * clamp(d.out * 2)) * lerp(.45, 1, smooth(1.5, 5.5, rate)) * smooth(A.early + .3, A.early, early); if (u < .28) return null;
    const near1 = u - 1, p = clamp((Math.abs(near1) < .5 ? 1 + Math.sign(near1) * smooth(.06, .5, Math.abs(near1)) * .5 : u > 1.5 ? 1.5 + (u - 1.5) * 2.1 : u) / 2); // the rim of the stick is easy to find: a push from the middle and a throw from edge to edge are the same every time
    const sn = A.snap, off = clamp((Math.atan2(Math.abs(d.y), Math.abs(d.x)) / DEG - sn) / (90 - 2 * sn)) * 2 - 1, a = (1 + off * Math.sqrt(Math.abs(off))) * Q90 / 2; /* straight is straight and a diagonal is a diagonal, even if the thumb is a little off */ return { p, a, spin: -Math.sign(d.x) * Math.pow(Math.cos(a), .75) * Math.pow(p, 1.15), flip: -Math.sign(d.y) * Math.pow(Math.sin(a), .75) * Math.pow(p, .7), live: S.t - k.t1 < .05 && k.t0 < lip + A.late, t: k.t1, t0: k.t0 };
  }
  // put the throw into the momentum of the body, or swap what is in there for what the stick has done since
  give(reach) {
    const S = this, w = S.throwAt(S.tk0, reach); S.L.sub(S.Ls).sub(S.Lf); S.Ls.set(0, 0, 0); S.Lf.set(0, 0, 0); S.thr = w; if (!w) { S.flip0 = 0; return; }
    if (S.fromRail && S.railSqV.lengthSq() > 0) { S.L.sub(S.railSqV); S.railSqV.set(0, 0, 0); } // a real throw off the rail overrides any gentle auto-square
    const lx = S.tkLx * -Math.sign(w.spin || 1), baseK = S.toRail ? 1.08 : S.fromRail ? (S.tkPop > .15 ? 1 : .76) * lerp(.84, S.railOut?.across ? 1 : 1.14, smooth(.4, .8, Math.abs(w.spin))) /* a full throw off steel is good for a full turn, and three quarters of one out of a slide, never for something half way between two tricks */ : lerp(.72, 1, smooth(.45, 1, S.tk0 + S.air0 - S.t)), k = baseK * (1 + .15 * smooth(.5, 1, lx) * Math.abs(Math.cos(w.a))), s = w.spin * SPIN * k, f = S.fromRail ? 0 : w.flip * FLIP * k;
    S.Ls.copy(S.u).addScaledVector(S.r, (S.setup.goofy ? -1 : 1) * clamp(.03 + Math.abs(s) * .009, 0, .2)).multiplyScalar(s); S.Lf.set(-S.camF.z, 0, S.camF.x).multiplyScalar(f); S.flip0 = f; S.L.add(S.Ls).add(S.Lf);
  }
  // shoulders were wound up and nothing came of it: still held at the lip, or thrown long before
  wasted() { const S = this, L = S.sk, k = L[L.length - 1], p = L[L.length - 2], end = Math.hypot(k.x1, k.y1), wide = q => Math.hypot(q.x1 - q.x0, q.y1 - q.y0); if (S.tk0 - k.t1 > 1.6 || end < .6) return null; return wide(k) > 1.2 && p && wide(p) > .5 ? 'early' : 'held'; }
  // Where would this momentum bring the rider down? A body with nothing to push against turns about its long axis while that axis circles round the momentum: no need to step through it.
  // Tucked by `tuck` most of the way, opened up for the last bit. Returns how far off upright and off the line it would land
  fly(L, tuck, T = this.tLand, level = false) {
    const S = this, q = _qf.copy(S.q), last = Math.min(T, .40), Ln = L.length();
    if (level && Math.abs(S.flip0) <= 4) { // upright all the way: the rider keeps the long axis up on the way round, so only the turn counts
      const n = S.landN, v = _g.copy(S.landV).addScaledVector(n, -S.landV.dot(n)).normalize(), f = _e.copy(S.f).addScaledVector(n, -S.f.dot(n)).normalize(), h = Math.atan2(_h.crossVectors(v, f).dot(n), v.dot(f)) + S.twist * SHARE + S.path + (FLY.turn = L.dot(S.u) * (FLY.per = (T - last) / lerp(2.75, 1.36, tuck) + last / (lerp(2.75, 1.36, tuck * .45) + .27))); FLY.up = 0; FLY.head = S.toRail ? S.offRail(h, S.lx1) : wrap(h * 2) / 2; return FLY.head ** 2 * .6; }
    q.premultiply(_q.setFromAxisAngle(S.u, S.twist * SHARE)); FLY.turn = 0;
    for (let i = 0; i < 2; i++) { const t = i ? last : T - last, k = i ? tuck * .45 : tuck, Is = lerp(2.75, 1.36, k) + (i ? .27 : 0), If = lerp(7.6, 3.9, k), u = _u.set(0, 1, 0).applyQuaternion(q), Lp = L.dot(u), ct = Ln > 1e-4 ? Lp / Ln : 1; FLY.turn += (Lp / Is + Ln / If * (1 - Math.abs(ct)) * clamp(ct * 5, -1, 1)) * t; q.premultiply(_q.setFromAxisAngle(u, Lp * (1 / Is - 1 / If) * t)); if (Ln > 1e-4) q.premultiply(_q.setFromAxisAngle(_e.copy(L).divideScalar(Ln), Ln / If * t)); }
    if (S.path) q.premultiply(_q.setFromAxisAngle(S.landN, S.path)); const n = S.landN, u = _u.set(0, 1, 0).applyQuaternion(q), f = _e.set(0, 0, -1).applyQuaternion(q), v = _g.copy(S.landV).addScaledVector(n, -S.landV.dot(n)).normalize(); f.addScaledVector(n, -f.dot(n)).normalize();
    const h = Math.atan2(_h.crossVectors(v, f).dot(n), v.dot(f)); FLY.head = S.toRail ? S.offRail(h, S.lx1) : wrap(h * 2) / 2; const to = _v.copy(n), rt = _h.crossVectors(f, n); if (S.wallAir) to.lerp(S.tn, .3).normalize(); else to.addScaledVector(f, S.aimF).addScaledVector(rt, S.aimR).normalize(); FLY.up = Math.acos(clamp(u.dot(to), -1, 1));
    const k = FLY.up / Math.max(.05, Math.sin(FLY.up)), r = FLY.r; r[0] = k * (u.dot(f) - to.dot(f)); r[1] = k * (u.dot(rt) - to.dot(rt)); r[2] = .7 * FLY.head * smooth(2.2, 1, FLY.up); return FLY.up ** 2 + r[2] ** 2;
  }
  // The momentum nearest to L that brings the body down standing on the snow and in line with it (damped least squares). ease: how much a change costs.
  true(L, tuck, ease, out) {
    const S = this, T = S.tLand, r = FLY.r, x = out.copy(L), k = ['x', 'y', 'z'];
    for (let n = 0; n < 4; n++) {
      S.fly(x, tuck, T); if (FLY.up > 1.3) return n ? x : null; const m1 = .7 * smooth(2.2, 1, FLY.up) * Math.PI, [a, b, c] = r; for (let i = 0; i < 3; i++) { x[k[i]] += .1; S.fly(x, tuck, T); x[k[i]] -= .1; J[i][0] = (r[0] - a) * 10; J[i][1] = (r[1] - b) * 10; let e = r[2] - c; e -= Math.round(e / m1) * m1; J[i][2] = e * 10; }
      const g = (i, j) => J[i][0] * J[j][0] + J[i][1] * J[j][1] + J[i][2] * J[j][2] + (i === j ? ease : 0), y = i => -(J[i][0] * a + J[i][1] * b + J[i][2] * c + ease * (x[k[i]] - L[k[i]])), A = g(0, 0), B = g(1, 1), C = g(2, 2), D = g(0, 1), E = g(0, 2), F = g(1, 2), p = y(0), q = y(1), s = y(2);
      const a0 = B * C - F * F, a1 = D * C - E * F, a2 = D * F - B * E, det = A * a0 - D * a1 + E * a2; if (!(det > 1e-12)) return x; const X = (p * a0 - D * (q * C - F * s) + E * (q * F - B * s)) / det, Y = (A * (q * C - F * s) - p * a1 + E * (D * s - q * E)) / det, Z = (A * (B * s - q * F) - D * (D * s - q * E) + p * a2) / det, m = Math.min(1, 5 / Math.max(1e-6, Math.hypot(X, Y, Z)));
      x.x += X * m; x.y += Y * m; x.z += Z * m; if (X * X + Y * Y + Z * Z < .01) break;
    } return x;
  }
  // Where the long axis should point when the snow comes, and how it gets there: out is the way it turns, times how fast, rad/s. Returns the angle left
  leadTo(out, T) { const S = this, N = S.landN, to = _v.copy(N); if (S.wallAir) to.lerp(S.tn, .3); else { _g.copy(S.landV).addScaledVector(N, -S.landV.dot(N)).normalize().multiplyScalar(S.sw); to.addScaledVector(_g, S.aimF + S.ownF * S.sw).addScaledVector(_h.crossVectors(_g, N), S.aimR + S.ownR * S.sw); } to.normalize(); const a = Math.acos(clamp(S.u.dot(to), -1, 1)), l = out.crossVectors(S.u, to).length(); out.multiplyScalar(l > 1e-4 ? Math.min(3.2, a / Math.max(.06, T)) / l : 0); return a; }
  // With the feet on the snow a rider sets off turning just enough to be standing on the landing when it comes: a kicker sends you off leaning back, and the landing falls away. A turn goes round the axis half way between the two
  level() {
    const S = this, h = S.assist.help, k = clamp(.55 + .5 * h) * S.foot; if (S.tLand > .12 && !S.toRail) { if (Math.abs(S.flip0) > 4) { const x = S.true(S.L, S.thr ? S.tuck0 : .4, lerp(.012, .0012, h), _t); if (x) { x.sub(S.L); const a = _d.set(-S.camF.z, 0, S.camF.x), m = x.dot(a); S.L.addScaledVector(x.addScaledVector(a, -m), h * h).addScaledVector(a, m * smooth(.4, .9, h)); } /* how hard the flip was thrown is up to the player */ } else { const a = S.leadTo(_t, S.tLand), m = _l.copy(S.u); if (a > .01) m.applyAxisAngle(_d.copy(_t).normalize(), a / 2); S.L.lerp(_t.multiplyScalar(5.9).addScaledVector(m, S.L.dot(S.u)), k); } }
    S.Lw.copy(S.L).sub(S.arms);
  }
  // The throw is over. A practised rider has thrown for this very jump: a touch more or less so that it comes round by the time the snow does. How much of that you get depends on the assists, and it never turns one trick into another
  settle() {
    const S = this, h = S.assist.help, w = S.thr; S.tuck0 = .45; if (!w || S.tLand < .3 || S.toRail) return S.level(); const rest = _r.copy(S.L).sub(S.Ls).sub(S.Lf), s0 = S.Ls.lengthSq() > .5, f0 = S.Lf.lengthSq() > .5, tuck = f0 && !s0 ? .3 : .5; let best = 1e9, up = 0, x = 0, y = 0, z = 0;
    // what this throw is worth on this jump, however early or late it came: that decides the trick. How much is left to do of it decides the correction
    const last = Math.min(.4, S.tLand), turn = (T, a, b, c) => (T - last) / lerp(a, b, tuck) + last / (lerp(a, b, tuck * .45) + c), left = (a, b, c, l, so) => clamp(Math.log(Math.max(.3, (l * turn(Math.max(.5, S.air0), a, b, c) - so) / Math.max(.1, l * turn(S.tLand, a, b, c)))), -.5, .5), i0 = s0 ? left(2.75, 1.36, .27, S.Ls.length(), S.spin * Math.sign(S.Ls.dot(S.u))) : 0, j0 = f0 ? left(7.6, 3.9, 0, S.Lf.length(), S.flipA * Math.sign(S.flip0)) : 0;
    const mix = (a, b, c) => { const r = c * h, q = _l.copy(S.Lf).applyAxisAngle(UP, r).multiplyScalar(b); return q.addScaledVector(S.Ls, a).add(rest); }, at = (i, j, k) => { const c = S.fly(mix(Math.exp(i), Math.exp(j), k), tuck, S.tLand, true) + .22 * ((i - i0) ** 2 + (j - j0) ** 2) + .5 * k * k; if (c < best) { best = c; x = i; y = j; z = k; up = FLY.up; } };
    if (!s0 || !f0) for (let i = -26; i <= 26; i++) at(s0 ? i * .026 : 0, f0 ? i * .026 : 0, 0); else for (let i = s0 ? -5 : 0; i <= (s0 ? 5 : 0); i++) for (let j = f0 ? -5 : 0; j <= (f0 ? 5 : 0); j++) for (let k = s0 && f0 ? -2 : 0; k <= (s0 && f0 ? 2 : 0); k++) at(i * .116, j * .116, k * .22);
    for (let d = s0 && f0 ? .058 : .013; d > .006; d /= 2) { const X = x, Y = y, Z = z; for (let i = s0 ? -1 : 0; i <= (s0 ? 1 : 0); i++) for (let j = f0 ? -1 : 0; j <= (f0 ? 1 : 0); j++) for (let k = s0 && f0 ? -1 : 0; k <= (s0 && f0 ? 1 : 0); k++) at(X + i * d, Y + j * d, Z + k * d * 2); }
    if (s0 && !f0) { S.fly(S.L, 0, S.tLand, true); w.fix = Math.abs(FLY.turn) > 2.2 ? clamp(1 - FLY.head / FLY.turn, .5, 2) : Math.exp(x); } else w.fix = Math.exp(s0 && f0 ? (x + y) / 2 : s0 ? x : y); /* how much more, or less, of it would have come round exactly */
    if (f0 && h > .6 && up > .85) { S.L.sub(S.Lf).addScaledVector(S.Lf, .12); S.Lf.multiplyScalar(.12); S.flip0 *= .12; S.short = true; S.emit('noflip', { air: S.tLand }); return S.level(); } // not enough air to get round: nobody sends that, the shoulders stop
    S.L.copy(mix(1 + (Math.exp(x) - 1) * h, 1 + (Math.exp(y) - 1) * h, z)); S.tuck0 = tuck; S.goal = f0 ? undefined : S.spin + S.twist * SHARE + S.L.dot(S.u) * turn(S.tLand, 2.75, 1.36, .27); S.level(); S.held = 1;
    // A flip that has room for a second one: throw a little more than one needs and hold it back with the arms. Balled up tight with the arms thrown along it goes round twice, left alone it goes round once
    if (f0 && !s0) { let b = 1, q = .12; const l = S.L.length(); for (let i = 3; i <= 15; i++) { const c = S.fly(_l.copy(S.L).multiplyScalar(1 + i * .1), .95); if (c < q) { q = c; b = 1 + i * .1; } } if (b > 1) { const a = Math.min(S.assist.arms * .9, (b - 1) * l / 2) * h; S.arms.addScaledVector(S.L, a / l); S.L.multiplyScalar(1 + a / l); } }
  }
  // In the air the momentum is what it is, but a rider can pull in to come round sooner or open up to hang back, and does so all the time without thinking
  // how far too much of a turn there will be, tucked by t: against the trick that was thrown, or against the nearest half turn if that is out of reach by now (pulled in tight, or opened up)
  round(t) { const S = this; S.fly(S.L, t, S.tLand, true); if (S.goal !== undefined) { const e = FLY.head - Math.round((S.goal - S.spin - S.twist * SHARE - FLY.turn + FLY.head) / Math.PI) * Math.PI; if (Math.abs(e) < .8 + .35 * S.assist.arms * FLY.per) return e; } return FLY.head; }
  steer(own, H) { // own: how tucked the player has the rider. H: what the arms can hold
    const S = this, h = S.assist.help, rng = .1 + .3 * h, B = S.Lw, flat = Math.abs(S.flip0) <= 4 && !S.toRail; if (S.tLand < .16 || S.toRail) return own; let best = 1e9, to = own;
    if (B.length() > 5 && S.tLand > .22) for (let i = 0; i <= 12; i++) { const t = i / 12; if (Math.abs(t - own) > rng) continue; const c = (flat ? S.round(t) ** 2 * .6 : S.fly(B, t)) + (.45 / Math.max(.15, h)) * (t - own) ** 2 + .02 * (t - S.tuck) ** 2; if (c < best) { best = c; to = t; } }
    // balled up tight: everything the throw had goes into getting round again. If that will not fit into this jump, the ball stays looser
    if (S.held && own > .8 && S.airT < 1 && Math.abs(S.flip0) > 4 && S.tLand > .5) { let b = 1, q = 1e9; const m = Math.log((S.L.length() + H) / Math.max(1, B.length())); for (let i = 0; i <= 14; i++) { const k = Math.exp(m * i / 14), c = S.fly(_l.copy(B).multiplyScalar(k), .95) + .02 * (1 - i / 14); if (c < q) { q = c; b = k; } } if (q < .1) B.multiplyScalar(S.extra = 1 + (b - 1) * h); else S.cap = lerp(1, .45, h); S.held = 0; } own = Math.min(own, S.cap);
    if (S.extra > 1 && own < .6 && Math.abs(S.flipA) < 4.8) { B.divideScalar(S.extra); S.extra = 1; } // opened up before the first time round: one is enough then
    const tk = lerp(own, to, clamp(h * 1.05)); if (flat) { S.fix = clamp(-S.round(tk) / FLY.per * clamp(h * 1.1), -.35 * H, .35 * H); return tk; } const x = S.true(B, tk, lerp(.03, .0015, h), _t); // the arms swing one way and the body goes the other: small corrections all the way down, and no more than arms can do
    if (x) { const d = _l.copy(S.L).sub(x), p = d.dot(S.u), l = d.addScaledVector(S.u, -p).length(); if (l > H) d.multiplyScalar(H / l); d.addScaledVector(S.u, clamp(p, -.35 * H, .35 * H)); { const a = _d.set(-S.camF.z, 0, S.camF.x), q = d.dot(a), m = H * clamp(h * 1.3); d.addScaledVector(a, clamp(q, -m, m) - q); } B.copy(S.L).sub(d); } return tk;
  }

  // You have to jump for a rail, and whoever does is looking at it: the push goes a little toward the steel and as high as it needs to. That happens at the snow, once, with a push the legs could give. After that you fly where you fly
  aimRail(pf) {
    const S = this, T = S.ter, A = S.assist, { v, c } = S, k = pf > .15 ? 1 : .5, h = Math.hypot(v.x, v.z); if (h < 2 || !(A.aim > 0)) return; let best = 1, o = null;
    for (let t = .1; t < 1.25; t += .025) {
      const x = c.x + v.x * t, z = c.z + v.z * t, y = c.y - .92 + v.y * t - .5 * G * t * t, L = T.near(x, z); if (!L) continue;
      for (const F of L) for (const R of F.rails) {
        _r.set(x, y, z); const q = nearRail(R, _r); if (!q) continue; const hl = Math.hypot(q.tx, q.tz) || 1, al = (v.x * q.tx + v.z * q.tz) / hl; if (Math.abs(al) < h * .77 || Math.abs(q.d) > A.aim * k + .1 + .25 * Math.abs(vq(v, q, hl))) continue; const s = al > 0 ? q.s : R.len - q.s; if (R.full ? s < .02 || s > R.len - .02 /* only tapped: anywhere on top of it will do */ : s < .35 || s > R.len - .5) continue;
        const lat = vq(v, q, hl), band = Math.min(A.railBand, R.r + (FLAT[R.kind] ? .06 : .07)), errD = q.d - clamp(q.d, -band, band), far = A.reach * .75, dl = clamp(-(errD + lat / FALL * (Math.abs(errD) > .01 ? 1 : .45) - Math.sign(al) * clamp(leanAt(R, q.s, al).to, -A.reach - .12, A.reach + .12)) / (t + 1 / FALL), (-far - q.d) / t, (far - q.d) / t) /* preserve natural off-center landings within railBand; only gently guide misses */, dy = (q.y - y) / t, vy = v.y + dy, way = Math.sign(al), fall = way * q.ty / hl * Math.abs(al) - (vy - G * t); if (Math.abs(dl) > A.push || dy > A.hop * k || dy < -.8 * A.hop * k || fall < .35 || fall > 4.5) continue;
        const end = way > 0 ? R.pts[0] : R.pts[R.pts.length - 1], te = t - (s + .8) / Math.abs(al); if (te > .02 && Math.abs(q.d) < R.r + .5 && c.y - .92 + vy * te - .5 * G * te * te < end[1] + .03) continue; // the nose has to clear the end of it
        const cost = (q.d / A.aim) ** 2 * .5 + (dy / A.hop) ** 2 * .35 + (R.pts.length > 4 ? 1.1 : .25) * s / R.len + .06 * Math.abs(fall - 1.4); if (cost < best) { best = cost; o = [-q.tz / hl * dl, dy, q.tx / hl * dl]; }
      }
    }
    if (o) { v.x += o[0]; v.y += o[1]; v.z += o[2]; S.predict(); }
  }
  // Knees up over the edge of it, and down again onto it. clear: how long the legs may be right now
  knees() {
    const S = this, T = S.ter, { c, v } = S, A = S.assist; S.clear = 1; if (S.airT > 3) return;
    for (let t = 0; t < .62; t += .03) {
      const x = c.x + v.x * t, z = c.z + v.z * t, y = c.y + v.y * t - .5 * G * t * t, L = T.near(x, z); if (!L) continue;
      for (const F of L) for (const R of F.rails) { _r.set(x, y, z); const q = nearRail(R, _r); if (!q) continue; const hl = Math.hypot(q.tx, q.tz) || 1, al = Math.abs((S.f.x * q.tx + S.f.z * q.tz) / hl), out = ((x - q.x) * q.tx + (z - q.z) * q.tz) / hl; if (Math.abs(q.d) > R.r + lerp(.62, .2, al) || Math.abs(out) > lerp(.2, .72, al)) continue;
        const top = y - q.y - q.ty / hl * out * al - .05, up = v.y - G * t - q.ty * (v.x * q.tx + v.z * q.tz) / hl; if (t < .02 && up < .2 || top > .93) return; if (top > A.knees - .06) S.clear = clamp(top, A.knees, .93); return; }
    }
  }
  // which way the board should lie on the rail: straight, or across to the side the left stick is pushed to. How far it is off that, coming in at angle h
  offRail(h, lx) { const S = this, a = Math.abs(lx || 0); const s = wrap(h * 2) / 2; if (a > .42) { const e = s + Math.sign(lx) * Q90 * clamp((a - .3) / .45); return Math.abs(e) > Q90 * 1.5 ? e - Math.sign(e) * Math.PI : e; } /* the stick picks the side, unless the board is already nearly across on the other one */ return Math.abs(s) < (S.thr ? .79 : 1.1) ? s : wrap(h * 4) / 4; }

  // how far the board will be turned away from the way you are going when it comes down, either end first, radians
  offLine() { const S = this, nf = _c.copy(S.landV).addScaledVector(S.landN, -S.landV.dot(S.landN)); if (nf.lengthSq() < 4) return 0; nf.normalize(); return wrap((Math.atan2(_d.crossVectors(nf, S.f).dot(S.u), S.f.dot(nf)) + S.B.dot(S.u) / S.Is * Math.max(0, S.tLand)) * 2) / 2; }

  // which end is pressed, and by how much: the end you pick stays pressed while the board turns round under you
  pressing(I, dt, k = 9) {
    const S = this, y = Math.abs(I.ly); if (y < .36) S.end = 0; else if (!S.end) S.end = Math.sign(I.ly) * S.sw;
    // It is the rider's weight that goes out over the end, so it takes a moment to get there and carries on a little too far. Past the point of balance it wants to keep going, and only easing off brings it back
    const want = S.end ? clamp((y - .40) / .50, 0, I.digital ? .92 : 1.15) * S.end : 0, out = Math.abs(S.press) - .86, tip = out > 0 && !I.digital ? out * 38 * S.assist.balance * Math.sign(S.press) : 0;
    S.pressV += ((want - S.press) * 62 + tip - S.pressV * 11.5) * dt; S.press = clamp(S.press + S.pressV * dt, -1.35, 1.35); const pr = Math.abs(S.press), far = smooth(1.04, 1.22, pr); S.over = clamp(S.over + (far > 0 ? far * (S.mode === 'rail' ? 1.5 : .6) * S.assist.balance : -1.6) * dt, 0, 1.2); return Math.min(1, pr);
  }
  overdone() { const S = this; if (S.over < 1 || S.assist.lvl > 1) return false; S.bail(S.press * S.sw > 0 ? 'Went over the nose' : 'Sat down off the tail'); return true; }
  // the board falls flat with its own slap, and a pressed one is held up by the rider's weight. free: 1 when it balances across a rail instead of lying on something
  tilt(dt, want, free = 0) {
    const S = this; if (free > .5) S.pitV += ((want - S.pit) * 95 - S.pitV * 5.5) * dt;
    else if (Math.abs(want) > .012) S.pitV += ((want - S.pit) * 210 - S.pitV * 21) * dt;
    else if (S.pit || S.pitV) { S.pitV -= (Math.sign(S.pit) * 48 + S.pitV * 1.5) * dt; const q = S.pit + S.pitV * dt; if (q * S.pit <= 0) { const hit = Math.abs(S.pitV); S.pit = 0; if (hit > 1.3) S.emit('slap', { v: hit * TIP, end: -Math.sign(S.pitV), kind: S.rail?.kind }); S.pitV = hit > 1.6 ? S.pitV * -.16 : 0; S.pit = S.pitV * dt; if (S.pitV) return; else return S.pit = 0; } }
    S.pit = clamp(S.pit + S.pitV * dt, -.75, .75);
  }
  // What the board does under all this. It is a springy plank held at two points: where it rests and how hard the feet push decide how it bends, and a knock leaves it humming
  flexing(dt) {
    const S = this, fl = clamp(S.setup.flex), EI = fl < .5 ? lerp(BOARD_FEM.eiMid[0], BOARD_FEM.eiMid[1], fl * 2) : lerp(BOARD_FEM.eiMid[1], BOARD_FEM.eiMid[2], (fl - .5) * 2), eiTip = fl < .5 ? lerp(BOARD_FEM.eiTip[0], BOARD_FEM.eiTip[1], fl * 2) : lerp(BOARD_FEM.eiTip[1], BOARD_FEM.eiTip[2], (fl - .5) * 2), f0 = fl < .5 ? lerp(BOARD_FEM.f0[0], BOARD_FEM.f0[1], fl * 2) : lerp(BOARD_FEM.f0[1], BOARD_FEM.f0[2], (fl - .5) * 2), N = MASS * G * clamp(S.load, 0, 6), z = S.sup, a = Math.abs(z), sg = Math.sign(z) || 1, w = 2 * Math.PI * (f0 * .74); let m = 0, e = 0;
    if (S.mode === 'rail') { const s2 = Math.sin(S.ryw) ** 2; if (a < FEET) m = -.5 * N * (FEET * FEET - z * z) / (2 * FEET) / EI * s2; else { m = .26 * N * (a - FEET) / EI; e = .52 * N * (a - FEET) / eiTip; } if (S.arch && a < FEET) { const k = clamp(S.arch, -1, 1) * Math.min(1, .25 * N * FEET / EI / Math.abs(S.arch)); m -= k; e -= k * .5; } } // the board follows a crest or a hollow as far as the weight can bend it
    else if (S.mode === 'ground') {
      m = e = clamp((S.gl - S.n.y) * G / Math.max(16, S.speed * S.speed), -.05, .22) + Math.abs(S.kappa) * Math.abs(Math.sin(S.edge)) * .9;
      if (a > FEET * .6) { const o = a - FEET * .6; m += .20 * N * o / EI; e += .40 * N * o / eiTip; }
    }
    if (S.popT > 0 && S.mode !== 'air') { const k = -S.nol * S.sw * .55; if (k > 0) S.btV += k * 95 * dt * 4; else S.bnV -= k * 95 * dt * 4; m += .12; } // loading the tail before it snaps
    // With both feet down the ends bend in proportion to their binding loads.
    // Beyond the binding the press already accounts for all the weight.
    let tn = sg > 0 || a < .05 ? e : 0, tt = sg < 0 || a < .05 ? e : 0;
    if (S.mode === 'ground' && a < FEET) {
      const bias = z / FEET, bend = e / (1 + smooth(.6, 1, Math.abs(bias)));
      tn = bend * (1 + bias); tt = bend * (1 - bias);
    }
    const loose = S.mode === 'air' ? .055 : .16, jolt = clamp(S.hit - G * dt, 0, 4);
    S.bmV += ((m - S.bm) * w * w - 2 * loose * 1.4 * w * S.bmV) * dt - jolt * 1.2; S.bnV += ((tn - S.bn) * w * w - 2 * loose * w * S.bnV) * dt - jolt * 4.5; S.btV += ((tt - S.bt) * w * w - 2 * loose * w * S.btV) * dt - jolt * 4.5;
    S.bm = clamp(S.bm + S.bmV * dt, -2, 1.3); S.bn = clamp(S.bn + S.bnV * dt, -1.6, 2.2); S.bt = clamp(S.bt + S.btV * dt, -1.6, 2.2);
  }
  // after a landing the body is wherever it came down: it takes a moment to get back over the board. Winding up for a flip moves it on purpose
  sway(dt) { const S = this, w = 46, d = 6.4, far = x => S.landT < 1.6 ? 1 - .56 * smooth(.17, .5, Math.abs(x)) : 1; /* a little is caught with the feet, a lot takes its time */ S.lfv -= ((S.lf - S.bend * S.sw * .2) * w * far(S.lf) + S.lfv * d) * dt; S.lrv -= (S.lr * w * far(S.lr) + S.lrv * d) * dt; S.lf = clamp(S.lf + S.lfv * dt, -.8, .8); S.lr = clamp(S.lr + S.lrv * dt, -.8, .8); }

  // ------------------------------------------------------------------ snow
  ground(I, dt) {
    const S = this, { v, n, f, r, p } = S, A = S.assist, su = S.setup, sf = S.ter.surface(p.x, p.z, S.sf), sn = S.snow = snowAt(S.ter, sf, S.snow); if (S.slides?.raised && S.slides.push(S, dt)) return S.bail(S.slides.why); if ((sf.water > .02 || S.wet) && wade(S, I, dt)) return;
    const sp = v.length(); let vf = v.dot(f), vl = v.dot(r);
    if (Math.abs(vf) > (I.lt > .3 ? .8 : .35) * sp && sp > .6) S.sw = vf >= 0 ? 1 : -1; /* braking, the board swings a little past square and back: that is not riding switch */
    const slide = I.lt;
    S.shyX = I.lx; if (I.ly < .3) S.push = false; else if (sp < 1.4 || sp < 3.4 && !S.end) S.push = true; /* pushing off is not a nose press, however long the stick stays up */ const pr = S.pressing(slide > .3 || sp < 1.2 || S.push ? { ly: 0 } : I, dt), high = lerp(10, 15, su.flex) * DEG * (1 + S.over * .7); if (S.overdone()) return;
    // The rider naturally goes forward on entry and comes off the tail.
    // Before a press, the stick can shift another 7 cm between the bindings.
    // Keep that shift in board metres so the knees and board see the same load.
    const riding = smooth(4, 9, sp) * (1 - slide), y = Math.abs(I.ly);
    const shift = S.push ? 0 : .07 * S.sw * Math.sign(I.ly) * smooth(.06, .38, y) * smooth(.6, .4, y) * riding * smooth(.04, .3, Math.abs(I.lx));
    const natural = S.sw * clamp(S.leanV * Math.sign(S.lean) * .04, -.09, .09) * riding;
    S.trim = damp(S.trim, shift, 9, dt);
    S.fore = damp(S.fore, natural + shift, 9, dt);
    S.sup = S.press * PRESS + S.fore;
    S.co.multiplyScalar(Math.exp(-7 * dt)); S.sway(dt);
    S.tilt(dt, S.popT > 0 ? -S.nol * S.sw * .30 : -S.press * high);
    // sideways hold of the snow under us, m/s^2
    // A crust carries a light, flat board. Lean on it or stand up hard and it breaks: the board drops through and has to be dragged along under it
    if (sn.crust > .02) { const was = S.thru, to = smooth(1.02, 1.4, S.nl * (1 + .8 * Math.abs(S.edge))); S.thru = damp(S.thru, to, to > S.thru ? 22 : 3, dt); if (was < .5 && S.thru >= .5) { S.pitV -= S.sw * .8; S.emit('crack', { v: S.nl * sn.crust }); } } else S.thru = 0;
    const thru = sn.crust * S.thru, on = sn.crust * (1 - S.thru), hold = sn.hold * G * Math.max(.3, 1 + (su.edge - .25 * S.wear - .75) * (.38 + .9 * sn.chatter)) * (1 - .4 * thru), Nf = clamp(S.nl, 0, 3), Nh = clamp(S.nl, .55, 1.5);
    S.know = S.know ? damp(S.know, hold, hold < S.know ? lerp(1.2, 6, A.save) : 3, dt) : hold; // a rider leans for the snow of a moment ago. Where it turns to ice without warning, that is too much
    S.wash = damp(S.wash, .3 * smooth(.1, 1.2, Math.abs(S.slip) - Math.max(.25, hold / 40 + .06)), 9, dt); // an edge that begins to slide is felt under the feet, and they ask a little less of it until it bites again
    // Up to three quarters of the stick is a carve: the harder the lean the tighter the line, as far as the edge holds. Beyond that the back foot pushes the tail out and the turn becomes a slash: much sharper, and it costs speed
    const lean = I.lx * S.sw, am = Math.abs(lean), lx = Math.sign(lean) * Math.min(1, Math.pow(am / .8, 1.2)), slash = S.slash = damp(S.slash, slide > .05 || pr > .3 ? 0 : smooth(.80, 1, am) * smooth(2, 5, sp), 9, dt);
    const kmax = Math.min(1 / lerp(2.3, su.sidecut * .68, smooth(3.5, 9, sp)), Math.max(3, S.know * A.edgeMax * (1 - S.wash * (1 - slash)) * (1 + .3 * sn.chatter * smooth(.72, 1, am)) * Nh - G * r.y * Math.sign(lx) * (r.y * lx > 0 ? .9 : .6) - 1.1) / Math.max(1, sp * sp)); /* turning up the hill the edge also has to hold you against gravity, turning down it gravity helps. A good rider keeps a little in hand */ S.kappa = lx * kmax * (1 - slide) * (1 - pr * .9) * (1 - .55 * S.sore);
    // Extra pressure on the leading half bends it further into the turn.
    // Scale by the difference in binding loads and leave the grip limit intact.
    const bias = S.trim * S.sw / FEET, biteAtTip = smooth(sn.from, sn.to, S.edge * Math.sign(lx)) * clamp(Nf) * (1 - slash);
    S.kappa = clamp(S.kappa * (1 + .6 * bias * biteAtTip), -kmax, kmax);
    // Came down leaning over to one side: the feet can push back by half the width of a board and no more. The rest is caught by steering the board under the falling body, on the edge it came down on, and it takes the rider off his line
    const fell = S.landT < 1.6 ? Math.sign(S.lr) * Math.max(0, Math.abs(S.lr) - .13) : 0; if (fell) S.kappa += Math.sign(fell) * Math.min(1.15 * G * Math.tan(Math.abs(fell)), hold * .85) / Math.max(12, sp * sp);
    // A turn needs the body inside it. Seventy-six kilos do not tip over at once, and no faster than they would lift off the board; until they are over, the board can only turn as hard as the lean holds
    { const to = Math.atan(sp * sp * S.kappa / G), w = 13, mx = 3.2 + .5 * A.save; S.leanV = clamp(S.leanV + clamp((to - S.lean) * w * w - S.leanV * 1.7 * w, -44, 44) * dt, -mx, mx); S.lean = clamp(S.lean + S.leanV * dt, -1.25, 1.25); const s = Math.sign(S.kappa), can = G * Math.max(.18, Math.tan(clamp(S.lean * s, -1.1, 1.2)) + .42) / Math.max(1, sp * sp); if (Math.abs(S.kappa) > can) S.kappa = s * can; }
    const incl = Math.atan(sp * sp * Math.abs(S.kappa) / G);
    // standing across the slope the rider holds an uphill edge by instinct
    const lim = edgeLim(n.y), auto = -clamp((-G * r.y * lerp(.085, .135, smooth(.90, .58, n.y)) + vl * .16) * (1 - pr), -lim, lim);
    // Sliding sideways, leaning down the hill would dig in the edge that trips you. A rider feels that coming and swings the board round first
    const trip = lx * vl > 0 && slide < .05 && pr < .3 ? smooth(.45, 1, Math.atan2(Math.abs(vl), Math.abs(vf))) * smooth(.8, 2.2, Math.abs(vl)) * A.save : 0;
    let et = lx * (1 - slide) * (.25 + incl * .80); if (Math.abs(lx) < .3 || slide > .05) et = lerp(et, slide > .05 ? auto / (Math.abs(auto) + .04) * Math.max(Math.abs(auto) * (1 + slide * .5), slide * Math.min(lerp(.68, 1.05, smooth(.90, .58, n.y)), Math.max(sn.to * 1.08, lim * .95))) : auto, slide > .05 ? 1 : 1 - Math.abs(lx) / .3); if (lx && slide < .05) { const a = (sp * sp * S.kappa + G * r.y) * Math.sign(lx); if (a > 0) et = Math.sign(lx) * Math.max(et * Math.sign(lx), Math.min(sn.to, bite(sn, 1.25 * a / hold)) * Math.min(1, am / .08)); } /* the feet tip the board far enough for the snow to hold what the turn asks: a little on a groomed run, a lot more on ice */ if (trip) et = lerp(et, auto * .5, trip); if (fell) et += clamp(fell * 1.3, -.55, .55); // let go of the brake and the edge comes off the snow: the board swings back under the rider and he runs on the way he was going, or with the stick held to one side it comes round as far as a turn that way begins. On a steep face nobody lets go of the edge
    const off = Math.atan2(vl, Math.abs(vf)) + Math.sign(lean) * smooth(.15, .6, am) * 24 * DEG; if (slide > .05) S.swing = 1; else if (S.swing) S.swing = sp < 1.6 || pr > .3 ? 0 : Math.max(0, S.swing - 10 * smooth(.14, .03, Math.abs(off)) * dt); const back = slide > .05 ? 0 : S.swing * smooth(1.6, 3.4, sp) * smooth(.74, .86, n.y); if (back) et = lerp(et, auto * .2, back); et *= 1 - pr * .85; if (pr > .3) et -= clamp(vl * .05, -.14, .14); // sideways on one end, the edge in front stays up
    // Came down across the line with the stick held on over: the feet take the board further round, flat on its base, until the other end leads. That is a revert. Let go of the stick and it comes back the short way
    const slipA = Math.atan2(vl, Math.abs(vf)), round = S.landT < (S.onOver ? 1.1 : .45) && sp > 3 && pr < .3 && slide < .05 && Math.abs(I.lx) > .5 && I.lx * slipA * S.sw < 0 && Math.abs(slipA) > .5; S.onOver = round; if (round) et = auto * .15;
    S.edgeV += ((et - S.edge) * 155 - S.edgeV * 21.5) * dt; /* it is a whole body that has to come over from one side to the other */ S.edge = clamp(S.edge + S.edgeV * dt, -1.15, 1.15);
    const E = Math.abs(S.edge), eng = smooth(sn.from, sn.to, E);

    // --- heading
    let want = -S.kappa * vf * lerp(1 - .65 * smooth(.15, .6, Math.abs(lx)), 1, eng) * Math.exp(-Math.max(0, Math.abs(vl) - .6) * .45), k = lerp(4.5, 17, eng); // a washed-out edge stops steering
    if (round) { S.brake = S.swing = 0; want = -Math.sign(I.lx) * 6.5 * Math.abs(I.lx); k = 13; } else if (slide > .05 && sp > .8) { // pivot the board across the direction of travel
      if (!S.brake) S.brake = Math.abs(lean) > .12 ? Math.sign(lean) : su.goofy ? 1 : -1; else if (lean * S.brake < -.6) S.brake = -S.brake; // the side the nose is turned to. It only changes when the stick is pushed well over: a nudge steers the slide, it does not end it
      const w = lean * S.brake, target = (w > .5 ? w : w > 0 ? 1 - w : 1 - w * .3) * lerp(85, 90, smooth(.5, .95, slide) * smooth(.92, .75, n.y)) * DEG * Math.min(1, slide * 1.6) * S.brake; // half over with the nose it is a drift, all the way a slash; a little the other way and the board stands past square
      want = clamp(-(target + Math.atan2(vl, vf * S.sw)) * 6.5 * S.sw, -7, 7); k = 13; /* measured past square as well, or the board goes round and round */
      if (slide > .55 && n.y < .93 && Math.abs(r.y) > .2 && sp < 5) want = lerp(want, clamp(f.y / Math.max(.2, Math.abs(r.y)) * Math.sign(r.y) * 9, -6, 6), smooth(5, 1.5, sp)); // coming to a stop on a steep face: square the board horizontally across the fall line
    } else if (slide > .55 && n.y < .93 && Math.abs(r.y) > .2 && sp > .05) { want = clamp(f.y / Math.max(.2, Math.abs(r.y)) * Math.sign(r.y) * 9, -6, 6); k = 12; } else {
      S.brake = 0; if (slash > .01) want -= (slash * lerp(8, 21, smooth(4, 11, sp)) * DEG * Math.sign(lean) + slipA) * 6.5 * S.sw * slash * smooth(.1, .35, E); // the board points further into the turn than it travels
      { const light = smooth(.75, .25, S.load); if (light > 0 && pr < .3 && sp > 1.5 && Math.abs(slipA) < 1.35) want -= slipA * S.sw * 3.2 * light; } /* high on a wall there is hardly any weight on the board, so it swings round to point where it slides */
      if (eng < .6 && pr < .3 && sp > 1.5 && Math.abs(slipA) < 1.35) want -= slipA * S.sw * lerp(2.6, .6, Math.abs(lean)); // a flat board straightens out
      if (trip > .01) { want -= slipA * S.sw * 5 * trip; k = Math.max(k, 10 * trip); } if (back) { want = lerp(want, clamp(-off * S.sw * 7, -5.5, 5.5), back); k = Math.max(k, 18 * back); }
    }
    let pf = 1; if (S.push && slide < .1 && sp < 5 && S.shy <= 0) { // standing sideways and pushing off, the front foot swings to where you look first, and on a steep hill that end drops into the fall line
      const st = smooth(.97, .88, n.y), l = Math.hypot(n.x, n.z) || 1, d = wrap(Math.atan2(lerp(S.camF.x, n.x / l, st), -lerp(S.camF.z, n.z / l, st)) - Math.atan2(f.x * S.sw, -f.z * S.sw)), w = smooth(.3, .6, Math.abs(d)) * smooth(5, 3, sp) * (1 - Math.min(1, Math.abs(I.lx) * 1.4)); want = lerp(want, -Math.sign(d) * Math.min(3.2, Math.abs(d) * 3), w); k = lerp(k, 13, w); pf = lerp(1, clamp(Math.cos(d), .2, 1), w);
    }
    let trail = 0; if (pr > .3) { // butter: one end is down. A throw from the snow carries the board round and the tip drags it to a stop; turned shoulders steer the tip into a slow spin
      const g = clamp(S.Lspin * .5, -6.4, 6.4), steer = Math.abs(I.rx) > .3 ? -I.rx * 2.1 * clamp(sp / 4) : 0, y = S.yawRate; S.pressed = pr > .6 || S.pressed; k = 0;
      if (g * y >= 0 ? Math.abs(g) > Math.abs(y) : Math.abs(g) > 1.5 && Math.abs(I.rx) > .3) { want = g; k = 13; } else if (steer && steer * y >= 0 && Math.abs(y) < Math.abs(steer)) { want = steer; k = 3.2; } else S.yawRate -= clamp(y, -(1.9 + 1.4 * sf.powder) * dt * (steer * y > 0 ? .6 : 1), (1.9 + 1.4 * sf.powder) * dt * (steer * y > 0 ? .6 : 1));
      if (Math.abs(I.rx) < .3 && S.twist * S.dTwist < 0) trail = -S.dTwist * .55; // shoulders arrive first, then the hips let the legs catch up
    } else if (S.pressed) { // the end you were pressing comes down: point it somewhere sensible first
      S.pressed = false; if (Math.abs(slipA) > 1.05 && sp > 4.5) { if (A.lvl < .5 && Math.abs(slipA) > 1.2 && Math.abs(lean) < .2) return S.bail('Caught an edge'); S.sketch = .55; v.multiplyScalar(.93); S.lfv += 0; S.lrv += Math.sign(vl) * 2.2; }
    }
    if (slide > .2 && pr < .3) want += S.Lspin * .35;
    S.yawRate += (want - S.yawRate) * Math.min(1, k * dt);
    if (pr < .3) S.yawRate -= S.twistV * dt * .14 * (1 - eng);
    if (S.sketch > 0) S.yawRate += Math.sin(S.t * 21) * S.sketch * 18 * dt;
    if (sp < .9 && Math.abs(I.lx) > .3 && slide < .1) S.yawRate = damp(S.yawRate, -I.lx * 1.7, 6, dt);
    if (S.popT > 0 && n.y < .88 && Math.abs(I.lx) > .3 && sp < 10) S.yawRate = damp(S.yawRate, -I.lx * lerp(4.8, 7.0, smooth(.88, .62, n.y)), 24, dt); // jump turn: unweight and whip the board round off the snow
    f.applyAxisAngle(n, S.yawRate * dt + trail); S.turned += S.yawRate * dt + trail; S.basis(); vf = v.dot(f);

    // --- drag, base friction, thin air & ridge wind, rock wear & hidden sharks
    const cda = lerp(.60, .33, clamp(S.crouch * 1.1)), T = S.ter, rho = airDensity(p.y, tempOf(T)); if (!T.air && --S.windT <= 0) { S.windT = 8; S.windK = windExposure(T, p.x, p.z); } _a.copy(v); _a.x -= T.air?.x ?? (T.wind || 0) * .6 * S.windK; _a.z -= T.air?.z ?? (T.windZ || 0) * .6 * S.windK; /* T.air: the gusts of wind.js, as they reach the rider */
    _b.set(0, -G, 0).addScaledVector(_a, -.5 * rho * cda * (1 + .5 * clamp(_a.dot(r) ** 2 / Math.max(.01, _a.lengthSq()))) * _a.length() / MASS); /* side on .55 m2 as he stands, half as much again with the chest into the wind, as in the air */
    const mu = baseMu(sn, sp, su.wax) * (1 + 1.15 * S.wear) + pr * .012; let drag = mu * G * clamp(S.load, 0, 5); /* pressed into a bend at three times your weight, the snow holds you back three times as hard; rock scratches slow the base */
    // An edge bends the board into an arc of the sidecut times the cosine of its angle, and runs clean along that arc only. On the flat that ends at the root of g times the sidecut, 31 km/h with this board (the ideal carving equation: Jentschura and Fahrbach 2004, Komissarov 2018). Faster the line is wider than the arc,
    // the ends of the edge stand across the way by some degrees and scrape: .29 m is how far off the middle the edge lies on average, a quarter of its length. So a fast turn on a short sidecut costs speed, and a longer sidecut is worth its price
    drag += Math.abs(S.sideA) * .29 * Math.abs(1 / (su.sidecut * Math.cos(Math.min(1.1, E))) - Math.abs(S.kappa)) * eng * (1 - Math.min(1, slide)) * (1 - slash) * clamp(1 - 4 * sn.deep);
    // Loose snow: slow, the board sinks and ploughs. With speed it planes near the top. Weight over the tail lifts the nose out, weight over the nose drives it under
    {
      const w = S.press * S.sw, d = sn.deep * (1 - on);
      const q = S.powder = S.powderBed?.contact(S, sp, d, dt, slide > .3 || S.push ? 0 : I.ly);
      // The tow curves replace part of the old press response. Keep the low-speed
      // terms so that starting on flat ground and crossing hardpack stay predictable.
      const tip = 1 + .8 * clamp(w) - .22 * clamp(-w);
      const trim = q ? lerp(tip, 1 + .35 * (tip - 1), q.gain) * q.sinkScale : tip;
      const to = d * (run(sp, S.snowD) + .28 * Math.exp(-sp * sp / 25) * smooth(.3, 1.5, sp)) * trim * clamp(.5 + .5 * S.nl, .5, 1.6);
      S.sink = damp(S.sink, to, to > S.sink ? 9 : 4, dt);
      const digging = 1 + 1.1 * clamp(w) * smooth(.1, .3, d);
      const resistance = q ? lerp(digging, 1 + .3 * (digging - 1), q.gain) * q.dragScale : digging;
      if (S.sink > .002) drag += S.sink * (G * clamp(S.nl, 0, 3) / 3.4 * ease(sp, S.snowD) + .049 * sp * sp) * resistance;
      if (thru > .02) drag += thru * (1.1 + .06 * sp);
      drag += plough(d * smooth(.05, .5, S.snowD), S.sideA, sp) * (q ? (q.ploughScale ?? 1) * (1 - .55 * q.pack + .3 * q.bank) : 1);
      if (q?.rimDeflect) v.addScaledVector(r, q.rimDeflect * dt);
    }
    if (S.dive > .02) { const a = Math.min(slog(S.dive, sp, sp > .5 ? vl / sp : 0) * (1 + 2.5 * smooth(.08, .5, -S.pit * Math.sign(vf))), sp * 40), k = a * dt * .3 / Math.max(1, sp); /* nose first it digs in */ drag += a; S.wad = a; S.lrv += vl * k; } else S.wad = 0;
    if (S.landT < 1.6) drag += 7.5 * smooth(.30, .62, Math.hypot(S.lf, S.lr)) * smooth(2, 6, sp); /* a hand, a hip or the end of the board ploughs along until the body is back over it */
    if (sf.wall) drag = STUFF.wood.mu * G * clamp(S.load, 0, 5); /* planks or plaster, and only as hard as he is pressed against them */
    { const rk = sf.rock ? 1 : T.rockAt(p.x, p.z); if (rk > .3) S.wear = clamp(S.wear + rockWear(sp, S.load, rk, dt));
      if (sf.rock) { drag += 5 + 2.2 * clamp(S.nl, .5, 2.5); S.chat = Math.max(S.chat, smooth(2, 8, sp) * .55); if (!S.rockOn && sp > 5) { const g = clamp((sp - 4) * .06 * clamp(S.load, .6, 2), 0, .24); v.multiplyScalar(1 - g); S.lfv += S.sw * g * 4; S.pitV -= S.sw * g * 5; S.bnV += g * 24; S.sketch = Math.max(S.sketch, .18 + g * 1.3); S.emit('clank', { v: 1.2 + sp * .18, kind: 'rock' }); } else if (sp > 2.5 && S.t - S.rockT > .22) { S.rockT = S.t; S.emit('clank', { v: .8 + sp * .1, kind: 'rock' }); } }
      else if (S.t - S.sharkT > .6) { const sh = sharkAt(T, p.x, p.z, sf, S.sink, S.load, sp); if (sh && sh.key !== S.sharkKey) { S.sharkKey = sh.key; S.sharkT = S.t; S.wear = clamp(S.wear + sh.wear); v.multiplyScalar(1 - clamp(sh.sev * (.14 + .012 * sp), .08, .42)); S.lfv += S.sw * sh.sev * (1.8 + sp * .16); S.yawRate = clamp(S.yawRate + ((sh.key & 1) ? 1 : -1) * sh.sev * 2.2, -5, 5); S.bnV += sh.sev * 24; S.sketch = Math.max(S.sketch, .3 + sh.sev * .45); S.emit('shark', { v: sp * sh.sev, sev: sh.sev, wear: S.wear }); S.emit('clank', { v: 1.5 + sp * .2 * sh.sev, kind: 'rock' }); if (sh.sev > .78 && sp > 14 && S.load > 1.3 && A.lvl < 1) return S.bail('Hit a hidden rock', { impact: sp * sh.sev, air: 0, speed: sp }); } }
      S.rockOn = !!sf.rock; }
    if (slide > .3) drag += slide * eng * 2.4 * smooth(3.5, 1, sp); /* the last of a stop: on a hard edge the board ploughs, it does not glide off along its length */
    if (sp > .05) { if (sp < .35 && !S.push && G * Math.sqrt(1 - n.y * n.y) < drag) v.multiplyScalar(.9); else if (sp < .35 && !S.push && eng > .5 && G * Math.abs(f.y) < drag) v.addScaledVector(f, -.1 * vf); else _b.addScaledVector(v, -Math.min(drag, sp / dt) / sp); }
    v.addScaledVector(_b, dt);

    // --- edge friction: holds while the edge tracks, then drops to a kinetic skid once it lets go
    vl = v.dot(r); const lead = S.edge * vl > 0 && Math.abs(vl) > .35, kin = slide > .05 ? lerp(1.1, sn.skid * G * lerp(.27, .84, slide), eng) : lerp(1.1, lerp(sn.skid * G * .77, hold * .92, smooth(0, .3, slash)), eng);
    let cap = lerp(1.2 + sn.deep * 4, hold, eng); cap = kin + (Math.max(cap, kin) - kin) * Math.exp(-Math.max(0, Math.abs(vl) - Math.max(.25, hold * Nf / 40 + .06)) / sn.brittle); cap = pr > .3 ? .9 * Nf : steepCap(sn, hold, kin, cap, n.y, slide, vl, eng, Nf); if (sf.rock) cap *= .4; { const l = Math.max(back, slide > .05 && pr < .3 ? smooth(.05, .3, slide) * smooth(1.0, .5, Math.abs(slipA)) * smooth(2, 5, sp) * smooth(.74, .86, n.y) : 0); if (l) cap *= 1 - .75 * l; } // whoever swings the board round makes it light first, on the way across and on the way back: it turns under him and does not carve him off his line
    // Past the limit on hard snow an edge does not slide, it skips: it bites, springs loose and bites again, ten to twenty times a second
    S.chat = damp(S.chat, sn.chatter * smooth(.45, 1.7, Math.abs(vl)) * smooth(3, 8, sp) * eng * clamp(S.nl), 12, dt); if (S.chat > .02) { S.chatP = (S.chatP + dt * (8 + 1.5 * Math.min(9, Math.abs(vl)))) % 1; const bite = Math.sin(S.chatP * 2 * Math.PI); cap *= 1 + .5 * S.chat * bite; S.bnV += S.chat * bite * 34 * dt; S.btV -= S.chat * bite * 34 * dt; }
    const dv = clamp(-vl * Math.min(1, lerp(240, 40, smooth(.2, .5, sp)) * dt), -cap * dt, cap * dt); /* standing still it stands still */ v.addScaledVector(r, dv);
    S.skid = damp(S.skid, Math.abs(vl) > .5 ? Math.min(1, Math.abs(vl) / 7) : 0, 14, dt); S.slip = vl; S.carveG = damp(S.carveG, Math.abs(dv / dt) / G, 10, dt); S.latG = damp(S.latG, clamp(dv / dt / G, -2.5, 2.5), 14, dt); S.sideA = damp(S.sideA, clamp(dv / dt, -30, 30), 26, dt);
    if (lead && Math.abs(vl) > A.catchV && Math.abs(lean) > .55 && slide < .05 && pr < .3 && Math.abs(vl) > Math.abs(vf) * 1.2 && S.landT > .5) { S.catchT += dt; if (S.catchT > .16) return S.bail('Caught an edge'); } else S.catchT = 0;

    if (S.push && sp < 4.6 && slide < .1) v.addScaledVector(f, S.sw * pf * (lerp(4.2, 1.4, sp / 4.6) + 9 * clamp(S.sw * f.y, 0, .3)) * dt); // push off, or hop over a small rise
    if (S.popT > 0) { // legs extend against the snow; the board leaves when the push is finished (or the lip runs out)
      S.popAcc = Math.max(0, S.legV * BODY); S.popT -= dt; S.popped = S.t; if (S.popT <= 0 || S.leg >= .90) { if (n.y < .8 && v.y > 1 && S.stays()) S.popT = S.popAcc = 0; /* standing up in the bend of a wall: that is a pump, not a jump */ else return S.takeoff(I); }
    }
    // pumping: extending against the extra load of a transition does real work
    // What the legs give is their push times the way they go: standing up in a dip, where you are heavy, and folding over a crest, where you are light, both drive you on. Moved the wrong way round on purpose, they take it away again
    { const curv = (S.gl - n.y) * G, up = -S.crouchRate * FOLD, by = (I.rt - S.rtS) * 9; S.rtS = damp(S.rtS, I.rt, 9, dt); if (sp > 2 && S.landT > .4 && !(S.dive > .02)) { const own = smooth(.4, 1.6, Math.abs(by)) * (by * up < 0 ? 1 : 0), P = curv * up * BODY, k = curv > 1.5 && up > 0 ? Math.max(1, own) : own * (P < 0 ? .5 : 1); if (k) v.addScaledVector(_c.copy(v).normalize(), clamp(P * k / sp, -3, 12) * dt); } else if (curv > 1.5 && sp > 2 && up > 0) v.addScaledVector(_c.copy(v).normalize(), clamp(curv * up / sp, 0, 14) * dt); }

    // --- integrate and resolve against the snow
    const y0 = p.y, n0 = _d.copy(n); p.addScaledVector(v, dt); const h = S.normal(p, n), pen = h - p.y;
    if (pen >= 0) {
      if (pen * n.y > .34 || (pen > .5 && n0.dot(n) < .4)) { // ran into something upright
        const hit = S.ter.hit?.d; p.y = y0; p.addScaledVector(v, -dt * 1.5); n.copy(n0); const hz = S.away(n); S.held = S.t - S.heldT < .02 ? S.held + 1 : 0; S.heldT = S.t; S.along(hz.x, hz.z, 0); if (S.held > 12) { hz.set(-v.x, 0, -v.z).normalize(); S.held = -30; } /* wedged between two banks: back out once, then try again */ const into = -v.dot(hz);
        if (into > (hit?.soft ? 9.5 : 5)) return S.bail(hit?.rock ? 'Hit a rock' : 'Hit a wall'); /* a snow pillow gives, a wall does not */ if (into > 0) { v.addScaledVector(hz, into * 1.25); v.multiplyScalar(1 - clamp(into * .7 / Math.max(1, sp), 0, .5)); /* it scrapes past, and loses what the scraping costs */ if (into > .8) { S.sketch = Math.max(S.sketch, .2 + into * .1); S.emit('slap', { v: 1 + into, end: 0 }); } } S.basis(); return;
      }
      const vn = v.dot(n); S.jolt = S.jolt * Math.exp(-dt / .05) + Math.max(0, -vn); if (vn < -1) S.into = S.ter.hit?.d.rock ? 'Hit a rock' : S.slides?.plates?.moving && S.slides.feel.plate >= 0 ? 'Tripped over a slab plate' : n.y < .8 ? 'Hit a wall' : 'Hit a bank'; // rode straight into something steep: what the legs cannot take of it throws the rider, see legs()
      if (vn < 0) { const s0 = v.length(); v.addScaledVector(n, -vn); const s1 = v.length(); if (-vn < .35 * s0 && s1 > .01) v.multiplyScalar(lerp(1, s0 / s1, .985)); S.hit = -vn; S.gl = damp(S.gl, clamp(-vn / dt / G, 0, 9), 26, dt); }
      else S.gl = damp(S.gl, 0, 26, dt);
      { const most = Math.max(3, sp * .3) * dt; if (pen > most + .01) { p.y += most; S.leg = Math.max(LOW, S.leg - most); S.crouch = bent(S.leg); } else if (sp < .35 && !S.push) p.addScaledVector(n, pen * n.y); /* lifted straight up it would creep up the hill */ else p.y = h; } // up over a step the base ploughs through the edge of it, it does not appear on top
    } else {
      const gap = -pen * n.y, vn = v.dot(n);
      if (S.dive > gap) { p.y = h; S.dive -= gap; v.addScaledVector(n, -vn); S.hit = -Math.max(0, vn); S.gl = damp(S.gl, .15, 26, dt); } else if (gap < .035 && (vn < .42 && n0.dot(n) > .97 || S.fold && vn < 1.4 && n0.dot(n) > .94 && S.legV < REACH) && S.leg < TALL - .004) { p.y = h; v.addScaledVector(n, -vn); S.hit = -Math.max(0, vn); S.gl = damp(S.gl, .15, 26, dt); } // the snow drops away: the legs push the board after it and the body floats over
      else { n.copy(n0); S.basis(); return S.takeoff(I); }
    }
    S.nod = damp(S.nod, clamp(n.dot(f) / dt, -3.5, 3.5) + S.lfv, 14, dt); if (v.y < -1 && S.sheer(n)) { S.basis(); return S.takeoff(I); } // steeper than this nobody stands: the board hangs in the air beside it
    if ((S.diveV > 0 || S.dive > 0) && S.diving(dt)) return;
    S.basis(); { const a = Math.acos(clamp(n0.dot(n), -1, 1)), k = a > 3.5 * dt ? 1 - 3.5 * dt / a : 0; if (k) { S.lf = clamp(S.lf + n0.dot(f) * k, -.8, .8); S.lr = clamp(S.lr + n0.dot(r) * k, -.8, .8); } } /* hips and knees follow a bend in the ground, not a fold in it: there the board tips and the body stays as it was for a moment */ S.com(); S.checkRail(I);
    _c.set(v.x, 0, v.z); if (_c.length() > 1.2) S.camF.lerp(_c.normalize(), 1 - Math.exp(-6 * dt)).normalize();
    if (S.gl > 7.4 && A.lvl < .5) S.bail('Legs gave out', { steep: n.y < .82, load: S.gl });
  }

  // Deep snow stops the board over half a metre and more, not at its surface. What the snow does to the board the legs feel a moment later, and the body last. At the bottom it runs forward and up again onto the snow, as fast as its speed lifts it
  diving(dt) {
    const S = this, U = S.hole, A = S.assist, gn = S.hit / dt, was = S.diveV, over = S.lf * (S.v.dot(S.f) < 0 ? -1 : 1);
    if (was > 0) { const r = resist(S.dive, was, U.loose); S.diveV = Math.max(0, was + (gn - (S.leg < LOW + .01 ? r / 1.1 : Math.max(0, (r - BODY * S.Fl) / .24))) * dt); /* with the legs used up the whole weight sits on the board */ S.dive += S.diveV * dt; if (S.dive >= U.deep) { S.dive = U.deep; if (S.diveV > 1) S.emit('slap', { v: 1 + S.diveV, end: 0 }); S.diveV = 0; } S.deepest = S.dive; }
    else { S.diveV = Math.max(was - 9 * dt, -clamp(S.speed * (.13 - .12 * over), .35, 3) * smooth(0, .12, S.dive)); S.dive += S.diveV * dt; if (S.dive < .004) S.dive = S.diveV = 0; }
    S.hit = Math.max(0, gn * dt - S.diveV + was); S.gl = damp(S.gl, clamp(S.hit / dt / G, 0, 6), 26, dt);
    // The snow holds the board and the body goes on. A rider can press on the nose or on the tail to stay up, no further out than the board is long: leaning too far forward it goes over the front, too far back and the seat is in the snow
    { const way = S.v.dot(S.f) < 0 ? -1 : 1, at = S.wad * (1 - .55 * S.dive), an = Math.max(S.Fl, gn + 1.2 * S.wad), mpmP = plungePitch(Math.max(4, was), S.speed, U, clamp(over * 12, -8, 8)), to = clamp(S.press * S.sw * .3 - Math.atan2(at, an) * lerp(.6, 1, clamp(A.lvl)) + mpmP * .035, -.58, .42), own = 46 * (to - over) - 6.4 * S.lfv * way, k = lerp(.36, .5, clamp(A.lvl)), h = S.leg + .12; S.lfv += way * (clamp(own, (an * (over - k) + at) / h, (an * (over + k * .85) + at) / h) - own + 46 * to) * smooth(.02, .2, S.dive) * dt; }
    if (over > lerp(.62, .74, clamp(A.lvl)) && S.dive > .12) { S.bail('Went over the front', S.res); return true; } if (Math.abs(S.lr) > .7 && S.dive > .12) { S.bail('Lost it on the landing', S.res); return true; }
    if (over < -.6 && S.landT < .7 && !S.sat) { S.sat = true; S.folded(1.6); }
  }

  takeoff(I, fromRail) {
    const S = this; S.mode = 'air'; S.prop = null; S.airT = 0; S.over = 0; S.latG = 0; const pf = clamp(S.popAcc / 3); S.v.addScaledVector(S.n, clamp(S.legV, -14, 4) * BODY); S.popAcc = 0; S.legV *= 1 - BODY; /* the body takes the board along */ S.u.copy(S.n); S.com(); _a.copy(S.c).sub(S.p); S.leg = clamp(_a.length(), LOW, 1); _a.normalize(); S.pit += Math.asin(clamp(_a.dot(S.f), -.7, .7)); S.rol += Math.asin(clamp(_a.dot(S.r), -.7, .7)); S.q.premultiply(_q.setFromUnitVectors(S.u, _a)); S.fromQ(); S.lf = S.lr = S.lfv = S.lrv = 0; S.dive = S.diveV = 0; S.co.set(0, 0, 0); S.c.copy(S.p).addScaledVector(S.u, S.leg);
    S.tn.copy(S.n); S.tkSw = S.sw; S.tkNose = pf > .15 && S.nol > .5; S.tkP.copy(S.p); S.tkV = S.v.length(); S.tkSlip = Math.atan2(Math.abs(S.v.dot(S.r)), Math.abs(S.v.dot(S.f))); S.load = 0;
    // off a rail you keep the spin you still have, plus what the shoulders throw at the pop
    const jt = !fromRail && pf > .15 && S.n.y < .88 && S.tkV < 10 && Math.abs(I.lx) > .3;
    let spin = fromRail ? IL * S.yawRate * .65 + IU * S.wu * .18 : S.yawRate * 1.9 * (S.n.y < .42 ? 0 : jt ? Math.max(S.assist.carry, .95) : S.assist.carry); /* off a lip a rider flattens the board first; on a steep jump turn they push it round */ S.tail = clamp(TIP / Math.max(4, S.tkV), .03, .12) + S.assist.late; S.lx1 = 0; S.feet = false; S.tk0 = S.t; S.tkPop = pf; S.railSqV.set(0, 0, 0); const thrown = fromRail && S.throwAt(S.t);
    const inSp = S.landedTo?.spin || 0; S.railOut = fromRail ? { across: Math.abs(Math.sin(S.ryw)) > .48, dir: Math.abs(inSp) > 45 ? Math.sign(inSp) : Math.sign(S.railFromYaw || S.ryw), inSpin: inSp } : null;
    const sqAmt = fromRail && !thrown && S.assist.square > 0 && Math.abs(I.rx) < .28 ? (S.predict(), clamp((S.wayOut() - S.ryw - S.twist * .42) / Math.max(.18, S.tLand) * 1.6 - spin, -(2 + 12 * S.assist.square ** 2), 2 + 12 * S.assist.square ** 2) * clamp(S.assist.square * 1.25)) : 0; // gentle hands-off landing square-up on Chill/Standard only; removed immediately if a shoulder throw arrives
    S.L.copy(S.u).addScaledVector(S.r, (S.setup.goofy ? -1 : 1) * clamp(.03 + Math.abs(spin) * .011, 0, .22) * (fromRail ? .5 : 1)).multiplyScalar(spin); if (sqAmt) { S.railSqV.copy(S.u).multiplyScalar(sqAmt); S.L.add(S.railSqV); } if (fromRail) S.L.addScaledVector(_b.set(-S.rt.z, 0, S.rt.x).normalize().crossVectors(S.u, _b), S.bal * Math.sign(S.rv || 1) * (S.slipped ? 3.4 : S.cleanOff ? .35 : 1.1)); else S.L.addScaledVector(S.f, clamp(S.edge, -.6, .6) * 5.5); S.tuck = clamp((S.crouch - .18) * .8); S.predict(); if (!fromRail && S.assist.aim) S.aimRail(pf); // leaving on an edge carries a tilt into the air
    { const h = k => { const q = Math.sin(Math.round(S.tkV * 1e3) * .0917 + Math.round(S.p.x * 1e3) * .0129 + Math.round(S.p.z * 1e3) * .0782 + k * 37.7) * 43758.5453; return (q - Math.floor(q)) * 2 - 1; }, m = S.assist.miss * smooth(.15, .7, S.tLand) * (1 + .22 * clamp(Math.abs(spin) / 6, 0, 2)); S.aimF = (h(1) * .13 + .02 * S.sw * -1) * m; S.aimR = h(2) * .1 * m; S.aimZ = h(3) * .2; } // nobody comes down dead centre every time: a little off the nose or tail, toes or heels
    S.popT = 0;
    S.camF.set(S.v.x, 0, S.v.z); if (S.camF.lengthSq() < 1) S.camF.set(S.f.x, 0, S.f.z); S.camF.normalize();
    S.fromRail = !!fromRail; S.Ls.set(0, 0, 0); S.Lf.set(0, 0, 0); S.flip0 = 0; S.thr = S.missed = null; S.short = S.latePop = false; S.goal = undefined; S.fix = 0; S.held = 0; S.cap = S.extra = 1; S.tuckTo = null; S.air0 = S.tLand; S.tkLx = I.lx; S.tkRt = pf > .15 ? 0 : I.rt; S.arms.set(0, 0, 0); S.give();
    S.lipH = 0; S.wallAir = S.n.y < lerp(.40, .58, S.assist.pipe) && S.v.y > .5; // leaving a near-vertical wall: drift back over the transition instead of onto the deck
    if (S.wallAir) { const o = _a.set(S.n.x, 0, S.n.z).clone(); S.ter.height(S.p.x, S.p.z); const q = S.ter.hit; if (q?.d.pipe) { S.lipH = q.p.h; /* in a pipe, height counts from the lip */ const k = o.x * q.s - o.z * q.c; o.x -= q.s * k; o.z += q.c * k; } /* a pipe runs downhill: only what goes across it counts */ o.normalize(); const vo = S.v.dot(o), t = Math.max(.3, 2 * S.v.y / G); S.v.addScaledVector(o, (.8 / t - vo) * S.assist.pipe); S.predict(); }
    S.brink(); S.path = 0; if (S.wallAir) { // up the wall and down again: the flight bends round, and without thinking about it the rider turns with it. A spin comes on top of that
      const N = S.landN, a = _a.copy(S.v).addScaledVector(N, -S.v.dot(N)), b = _b.copy(S.landV).addScaledVector(N, -S.landV.dot(N)); if (a.length() > 1 && b.length() > 1) { S.path = Math.atan2(_c.crossVectors(a, b).dot(N), a.dot(b)); S.pathW = S.path / Math.max(.35, S.tLand - .08); } }
    if (S.drop) { S.foot = Math.max(pf, smooth(.3, .75, S.n.y)); S.L.addScaledVector(S.r, -S.If * clamp(S.nod, 0, 2.6) * (1 - pf)); } else S.foot = 1; // rolled over an edge the nose is already going down, and where it is steep there is little left to push against to stop that. A jump is a push with both legs: it sets that right
    if (S.thr) S.Lw.copy(S.L); else S.level(); S.B.copy(S.L);
    Object.assign(S, { grabbed: null, airH: 0, spin: 0, inv: 0, upside: false, minUp: 1, flipA: 0, rollA: 0, turnedBy: 0 });
    S.emit('takeoff', { spin: S.L.dot(S.u), air: S.tLand, rail: !!fromRail, pop: pf });
  }

  // Off a cliff there is time, and it counts how you come down. Into deep snow a rider leans back for what it will do to the board, as far as experience goes. The left stick is the body: forward or back is how you will stand on the board when the snow comes
  brink() {
    const S = this, N = S.landN, T = S.ter; S.ownF = S.ownR = 0; S.drop = S.wild() && !S.toRail && !S.wallAir && S.tLand > .55 && S.p.y - S.landP.y > 2.5 && ![.3, .6, .9].some(k => (T.near(lerp(S.p.x, S.landP.x, k), lerp(S.p.z, S.landP.z, k)) || []).some(o => o.rails.length)); /* with steel under the flight it is a jump onto a rail */ if (!S.drop) return; const vn = -S.landV.dot(N), sp = Math.sqrt(Math.max(0, S.landV.lengthSq() - vn * vn)), U = under(T, S.landP.x, S.landP.z, T.surface(S.landP.x, S.landP.z, S.sf2 ||= {}), N.y, S.hole); if (U.deep > .12 && vn > 3) S.aimF -= S.sw * plunge(vn, sp, U, .4, S.assist.legs).back * clamp(S.assist.help);
  }
  stays() { // would a jump from here come straight back down on the same curve?
    const S = this, T = S.ter, k = clamp(S.legV, 0, 4) * BODY, x = S.v.x + S.n.x * k, y = S.v.y + S.n.y * k, z = S.v.z + S.n.z * k; for (let t = .06; t < .34; t += .04) if (S.p.y + y * t - .5 * G * t * t < T.height(S.p.x + x * t, S.p.z + z * t) - .03) return true; return false;
  }

  predict() { // ballistic look-ahead: when, where and onto what slope we land
    const T = this.ter, c = _a.copy(this.c), v = _b.copy(this.v), h = .06, e = .5, air = .28 * airDensity(c.y, tempOf(T)) / MASS * h; let t = 0; /* the air takes its share: two metres on a long jump */ c.y -= .75; this.toRail = null;
    for (; t < 6; t += h) {
      v.y -= G * h; v.multiplyScalar(1 - air * v.length()); c.addScaledVector(v, h); if (t > .02 && c.y <= T.height(c.x, c.z)) break;
      const near = v.y < 0 && this.railCd <= 0 && T.near(c.x, c.z); if (near) for (const o of near) for (const R of o.rails) { const q = !(R === this.prop && this.propK > 1) && nearRail(R, c); if (q && q.s > .02 && q.s < R.len - .02 && Math.abs(q.d) < R.r + .5 && c.y < q.y + .18 && c.y > q.y - .45) { this.toRail = R; { const l = Math.hypot(q.tx, q.tz) || 1, side = Math.abs((this.f.z * q.tx - this.f.x * q.tz) / l), free = lerp(.015, .12, clamp(side * 1.3)); this.miss.set(-q.tz, 0, q.tx).normalize().multiplyScalar(Math.sign(q.d) * Math.max(0, Math.abs(q.d) - free)); const way = Math.sign(v.x * q.tx + v.z * q.tz); this.miss.x -= q.tx * way * side * STUFF[R.kind].mu * .8; this.miss.z -= q.tz * way * side * STUFF[R.kind].mu * .8; /* bark and wood brake the feet: lean back for that */ } _c.set(-q.tx * q.ty, 1 - q.ty * q.ty, -q.tz * q.ty); } }
      if (this.toRail) break;
    }
    this.tLand = t; this.landP.copy(c); this.landV.copy(v); if (this.toRail) { this.landN.copy(_c).normalize(); return; }
    this.landN.set(-(T.height(c.x + e, c.z) - T.height(c.x - e, c.z)) / (2 * e), 1, -(T.height(c.x, c.z + e) - T.height(c.x, c.z - e)) / (2 * e)).normalize();
  }

  // ------------------------------------------------------------------ air
  air(I, dt) {
    const S = this, A = S.assist, { v, u, L, w } = S; S.airT += dt; if (Math.abs(I.lx) < .3 || S.airT > .16 || I.lx * S.tkLx < .1) S.feet = true; const turn = S.lx1 = S.feet ? I.lx : 0; // still leaning from the run-in is not the same as turning the board
    if (Math.round(S.airT / dt) % 8 === 0) { S.predict(); S.knees(); } else S.tLand -= dt;
    // --- the tail is still on the lip: whatever the throw adds now still counts
    if (S.tail > 0) {
      const reach = I.grab || I.alt; S.give(reach); S.Lw.copy(L).sub(S.arms); if (reach) S.tail = 0; else if ((S.tail -= dt) <= 0 && S.thr?.live && S.airT < .36) S.tail = dt; // a throw that has begun is finished
      if (S.tail <= 0) { S.tail = 0; S.predict(); S.settle(); S.Lflip = 0; if (!S.thr && !S.fromRail && !S.grab && S.air0 > .55) S.missed = S.wasted(); }
    } else if (S.missed === 'held' && !S.grab && S.airT < .8) { const k = S.sk[S.sk.length - 1]; if (k.t0 > S.tk0 + A.late && Math.hypot(k.x1 - k.x0, k.y1 - k.y0) > 1.2) S.missed = 'late'; }
    // --- grabs: the arm needs time to reach, and the tuck shortens the body
    const mag = Math.hypot(I.rx, I.ry);
    if ((I.grab || I.alt) && S.airT > .06) {
      if (!S.grab || (S.grabAmt < .4 && mag > .4)) {
        let dir = 'r'; if (mag > .35) dir = DIRS[(Math.round(Math.atan2(I.ry, I.rx * (S.setup.goofy ? -1 : 1)) / (Math.PI / 4)) + 8) % 8];
        if (!S.grab || mag > .35) { S.grab = (I.alt ? GRABS2 : GRABS)[dir]; S.pick = DIRS.indexOf(dir); }
      }
      if (S.grabAmt < 1 && S.grabAmt + dt / .24 >= 1) S.emit('grab', { name: S.grab[0] }); S.grabAmt = Math.min(1, S.grabAmt + dt / .24); S.bone(S.grabAmt > .7 ? I : NONE, dt);
      if (S.grabAmt > .85) { S.grabbed ||= {}; const g = S.grabbed[S.grab[0]] ||= { t: 0, bone: 0, look: {} }, w = lookOf(S); g.t += dt; g.bone += S.boned * dt; if (w && S.boned > .6) g.look[w] = (g.look[w] || 0) + dt; }
    } else { S.grabAmt = Math.max(0, S.grabAmt - dt / (S.grab?.[1] === '2' ? .23 : .18)); /* two hands and the chest behind them take longer to come up */ S.bone(NONE, dt); if (S.grabAmt === 0) S.grab = null; }
    // arms and legs take time to come in, and they open up again for the landing: spins wind up, then slow down
    const reach = smooth(.62, .16, S.tLand) * (1 - .6 * clamp(I.rt * 1.2)), asked = Math.max(S.grabAmt * .76, I.rt > .3 && S.airT > .1 ? I.rt : 0), at = .22 + .28 * smooth(2.5, 8, Math.abs(S.B.dot(u) / (S.Is || 2.3))), own = clamp(Math.max(asked, at * smooth(.1, .4, S.airT)));
    const H = A.arms * (S.grabAmt > .4 ? S.grab?.[1] === '2' ? .4 : .7 : 1); /* a hand on the board does not swing */ if (S.tail <= 0 && Math.round(S.airT / dt) % 8 === 4) S.tuckTo = S.steer(clamp(Math.max(asked, at)), H); const tuck = S.tuck = damp(S.tuck, (S.tuckTo ?? own) * (1 - reach * .85), 7.5, dt), long = tuck - .16 * S.boned * S.grabAmt /* a leg pushed out makes you longer, and the turning a little slower */, Is = S.Is = lerp(2.75, 1.36, long) + .5 * reach, If = S.If = lerp(7.6, 3.9, long);

    // --- what you left the snow with is what you have. In the air the left stick only drops a shoulder: it leans the axis of a turn you already threw, a little
    const fw = S.camF, rt = _c.set(-fw.z, 0, fw.x), m2 = S.toRail ? 0 : Math.hypot(I.lx, I.ly); if (S.drop) { S.ownF = damp(S.ownF, I.ly * .62, 3.2, dt); S.ownR = damp(S.ownR, I.lx * .4, 3.2, dt); }
    if (m2 > .2) {
      const ax = _d.set(0, 0, 0).addScaledVector(rt, -I.ly).addScaledVector(fw, I.lx * (1 - .35 * Math.abs(I.ly)));
      S.Lw.copy(L).addScaledVector(ax, Math.min(H, 2.5 + .3 * L.length()) * Math.min(1, m2) * (S.tLand > .4 ? 1 : .4)); // the arms go the other way
    }
    // --- shoulders counter-rotate the board without changing total momentum
    if (S.tail <= 0) S.q.premultiply(_q.setFromAxisAngle(u, -S.dTwist * SHARE));

    // --- What the arms and hips do. The momentum of the whole rider stays what it was at the lip. Swinging the arms one way sends the rest of the body the other way, for as long as they swing and only as fast as they can
    if (S.tail <= 0 && !S.toRail && Math.abs(S.flip0) <= 4) { S.leadTo(_b, S.tLand); _b.multiplyScalar(If); const k = clamp(.55 + .5 * A.help); if (m2 > .2 && !S.drop) S.Lw.add(_b).addScaledVector(u, S.fix); else S.Lw.copy(u).multiplyScalar(L.dot(u) + S.fix).add(_b); } // turning flat: the axis is led round to the landing, the turn goes on about it
    if (!S.toRail) { const d = _b.copy(L).sub(S.Lw).sub(S.arms), l = d.length(), mx = (13 + 12 * A.lvl) * dt; S.arms.addScaledVector(d, l > mx ? mx / l : 1); if (S.drop && S.arms.length() > H) S.arms.setLength(H); }
    const B = S.B.copy(L).sub(S.arms), par = B.dot(u);
    if (S.toRail) { // coming down on steel: the hips go where the rail is
      const perp = _a.copy(B).addScaledVector(u, -par), aim = _b.copy(UP).lerp(S.landN, smooth(.9, .25, S.tLand) * .9 + .1).normalize(), k = smooth(.5, .22, S.tLand); if (!S.wallAir) aim.addScaledVector(S.f, S.aimF * k).addScaledVector(S.r, S.aimR * k).normalize().addScaledVector(S.miss, Math.min(1.12, A.reach / Math.max(.02, S.miss.length())) * smooth(.4, .22, S.tLand)).normalize(); else aim.copy(S.landN).lerp(S.tn, .3).normalize();
      const upErr = Math.acos(clamp(u.dot(aim), -1, 1)), flipping = Math.abs(S.flip0) > 4.5; let gain = 0; if (!flipping) gain = lerp(1, .16, smooth(2, 6, Math.abs(par / Is)) * smooth(.45, .8, S.tLand)); else if (S.tLand < .5 && upErr < 1.15 * Math.min(1.2, .6 + A.lvl * .6)) gain = 1.7;
      const free = flipping ? 0 : 20 * DEG * smooth(.42, .95, S.tLand) * smooth(1.5, 5, Math.abs(par / Is));
      if (gain > 0 && upErr > free) { const e = _c.crossVectors(u, aim), s = e.length(), hot = S.tLand < .45; if (s > 1e-4) e.multiplyScalar(clamp((upErr - free) * (hot ? 6 : 2.5), 0, hot ? 3.6 : 1.6) * If / s); else e.set(0, 0, 0); e.sub(perp); const mx = (13 + 12 * A.lvl) * gain * dt, el = e.length(); if (el > mx) e.multiplyScalar(mx / el); S.arms.sub(e); if (S.arms.length() > 2 * A.arms) S.arms.setLength(2 * A.arms); }
      const nf = _c.copy(S.landV).addScaledVector(S.landN, -S.landV.dot(S.landN)), ang = Math.atan2(_d.crossVectors(nf.normalize(), S.f).dot(u), S.f.dot(nf));
      if (!S.thr && Math.abs(turn) > .3 && S.tLand > .03 && S.u.y > .7) { const to = clamp(-S.offRail(ang, turn) / Math.max(.09, S.tLand - .02), -6.5, 6.5) * Is, m = (22 + 32 * A.help) * dt; L.addScaledVector(u, clamp(to - par, -m, m)); } // without a shoulder spin throw, left stick lets you shifty the board across the rail to any desired angle
      B.copy(L).sub(S.arms); S.Lw.copy(B);
    }
    if (S.path) { let d = S.pathW * dt; if (Math.abs(d) >= Math.abs(S.path)) { d = S.path; S.path = 0; } else S.path -= d; S.q.premultiply(_q.setFromAxisAngle(S.landN, d)); L.applyQuaternion(_q); B.applyQuaternion(_q); S.arms.applyQuaternion(_q); S.Lw.applyQuaternion(_q); S.camTurn = d; S.turnedBy += d; }
    // --- torque-free motion of a symmetric body: spin about the long axis plus precession
    const Lp = B.dot(u); w.copy(B).addScaledVector(u, -Lp).multiplyScalar(1 / If).addScaledVector(u, Lp / Is);
    const wl = w.length(); if (wl > 1e-5) S.q.premultiply(_q.setFromAxisAngle(_a.copy(w).multiplyScalar(1 / wl), wl * dt)).normalize(); S.fromQ();

    // --- bookkeeping for trick names
    const Ll = B.length(), ct = Ll > 1e-4 ? Lp / Ll : 1;
    S.spin += (Lp / Is + Ll / If * (1 - Math.abs(ct)) * clamp(ct * 5, -1, 1)) * dt - S.dTwist * SHARE;
    S.minUp = Math.min(S.minUp, u.y); if (!S.upside && u.y < -.05) { S.upside = true; S.inv++; S.emit('invert'); } else if (S.upside && u.y > .45) S.upside = false;
    _a.copy(w).addScaledVector(u, -w.dot(u)); S.flipA += (_a.x * -fw.z + _a.z * fw.x) * dt; S.rollA += _a.dot(fw) * dt;
    S.edge = damp(S.edge, 0, 8, dt); S.press = damp(S.press, 0, 8, dt); S.end = 0; S.pressed = false; { const w = S.toRail ? smooth(.45, .08, S.tLand) * (Math.abs(I.ly) > .14 ? clamp(I.ly * S.sw * .54, -.54, .54) : S.aimZ * .45) : 0; S.sup = damp(S.sup, w, 10, dt); } S.pitV -= (S.pit * 60 + S.pitV * 13) * dt; S.pit += S.pitV * dt; S.rolV -= (S.rol * 60 + S.rolV * 13) * dt; S.rol += S.rolV * dt; S.Lspin *= 1 - 3 * dt; S.skid = S.carveG = 0;

    // --- flight
    v.y -= G * dt; {
      // Air: side on to it a rider is about .56 m2 of drag, chest on .84, balled up .28 (Hoerner; McNeil, Hubbard and Swedberg). Higher up the wind is stronger; thin air at high altitude lowers drag
      const T = S.ter, up = lerp(.6, 1, smooth(0, 6, S.airH)), rho = airDensity(S.p.y, tempOf(T)); if (!T.air && --S.windT <= 0) { S.windT = 8; S.windK = windExposure(T, S.p.x, S.p.z); } const r = _a.copy(v); r.x -= T.air?.x ?? (T.wind || 0) * up * S.windK; r.z -= T.air?.z ?? (T.windZ || 0) * up * S.windK; const s = r.length(), k = s > .1 ? (r.dot(S.r) / s) ** 2 : 0, e = s > .1 ? (r.dot(u) / s) ** 2 : 0; v.addScaledVector(r, -.5 * rho * lerp(lerp(lerp(.56, .84, k), .40, e), .28, tuck) * s / MASS * dt); }
    S.c.addScaledVector(v, dt);
    { const o = lerp(.88, .50, tuck), to = Math.min(S.clear, S.prop && S.propK > 1 ? LOW + .06 : 1 /* tipping off a rail: knees up, and the board comes off it to the side the weight went */, S.tLand < .34 ? lerp(o, .93, smooth(.5, .15, S.grabAmt) * (I.rt < .5 ? 1 : .8 * A.save)) : o); /* the legs reach for the snow, unless a hand is still on the board */ S.legV += ((to - S.leg) * 150 - S.legV * 19) * dt; S.leg += S.legV * dt; if (S.leg > TALL || S.leg < LOW) { S.leg = clamp(S.leg, LOW, TALL); S.legV = 0; } }  S.p.copy(S.c).addScaledVector(u, -S.leg);
    const hT = S.ter.height(S.p.x, S.p.z); S.airH = Math.max(S.airH, S.lipH ? S.p.y - S.ter.ground(S.p.x, S.p.z) - S.lipH : S.p.y - hT); S.checkRail(I); if (S.mode !== 'air') return;
    if (hT - S.p.y > .3 && S.side()) return;
    let up = 0; if (S.airT > .1 && S.tLand < .2 && !S.toRail && S.p.y > hT && S.p.y < hT + .3) { S.normal(S.p, _a.copy(S.landN)); if (v.dot(_a) < -.3) up = Math.min(.3, S.rise(Math.asin(clamp(S.f.dot(_a), -1, 1)) + S.pit)); } // whichever end is lower gets there first
    if (S.airT > .03 && (S.p.y <= hT + up || S.c.y - .35 < S.ter.height(S.c.x, S.c.z))) { S.normal(S.p, _a.copy(S.landN)); if (v.y < -1 && S.sheer(_a)) S.scrape(_l.copy(_a), hT, dt); else if (_a.y < .4 && u.dot(_a) < .4 && S.side()) return; else S.land(I); } // standing upright beside an upright face is not landing on it
  }

  // The hand has hold, so the thumb is free: the right stick now moves the legs. They push against the hand and against the weight of the body, so the board goes there and comes back at the speed of a leg
  bone(I, dt) {
    const S = this, k = S.grabAmt > .7 ? 12 : 17, m = Math.max(1, Math.hypot(I.rx, I.ry)), x = I.rx / m * (S.setup.goofy ? -1 : 1), y = I.ry / m; S.bxV += ((x - S.bx) * k * k - S.bxV * k * 1.9) * dt; S.bx += S.bxV * dt; S.byV += ((y - S.by) * k * k - S.byV * k * 1.9) * dt; S.by += S.byV * dt;
    const w = WAY[S.pick], b = S.boned = Math.min(1, Math.hypot(S.bx, S.by)), own = b > .01 ? smooth(.72, .95, (S.bx * w[0] + S.by * w[1]) / Math.hypot(S.bx, S.by)) : 0; const [rp, rs, r0] = S.grab && ROOM[S.grab[0]] || FREE; S.own = b * own; S.tweak = Math.max(S.own, r0); S.shift = S.bx * (1 - own) * rs; S.poke = S.by * (1 - own) * rp; // within 20 degrees of where the grab was picked it is the grab's own tweak, from 45 on the feet alone decide
  }
  wild() { this.ter.height(this.p.x, this.p.z); const h = this.ter.hit?.d; return !h || !!(h.soft || h.rock); } // ground nobody shaped for riding
  // too steep to stand on, and not something built for riding
  sheer(n) { const h = this.ter.hit?.d; return n.y < .43 && (!h || !!(h.soft || h.rock)); }
  // Falling past a wall and touching it: it shoves the board away, takes speed, and turns the body. Snow stuck to rock gives a little, bare rock does not
  scrape(n, hT, dt) {
    const S = this, { p, v } = S, rock = S.ter.surface(p.x, p.z, S.sf).rock, into = -v.dot(n), deep = Math.max(0, hT - p.y) * n.y; p.addScaledVector(n, deep + .01); S.c.addScaledVector(n, deep + .01); if (into <= 0) return; const lim = rock ? 4.2 : 6.2;
    if (into > lim) return S.bail(rock ? 'Hit a rock' : 'Hit a wall', { impact: into, air: S.airT, spin: S.spin / DEG, inv: S.inv }); const t = _a.copy(v).addScaledVector(n, into), sp = t.length(); v.addScaledVector(n, into * 1.25).addScaledVector(t, -Math.min(.5, (rock ? .5 : .35) * into * 1.25 / Math.max(1, sp)));
    _b.copy(p).sub(S.c).cross(n).multiplyScalar(into * 2.6); S.L.add(_b); S.Lw.add(_b); S.legV -= into * .5; if (into > .7) { S.sketch = Math.max(S.sketch, .2 + into * .1); S.emit(rock ? 'clank' : 'slap', { v: 1 + into, end: 0, kind: 'log' }); }
  }
  side() { // the snow is suddenly higher than the board: that is the upright side of something, not a place to land
    const S = this, T = S.ter, { p, v } = S, h = (a, b) => T.height(p.x + a, p.z + b), slope = d => _c.set(h(-d, 0) - h(d, 0), 0, h(0, -d) - h(0, d)); let out = slope(.25); if (out.length() < .25) out = slope(.6); if (out.length() < .25) return false;
    const into = -v.dot(out.normalize()); if (into <= 0) { if (h(0, 0) - p.y > .6) return false; /* this deep it is the slope itself, not its side */ p.addScaledVector(out, .04); S.c.addScaledVector(out, .04); return true; } T.height(p.x, p.z); const rock = T.hit?.d.rock; if (into > (T.hit?.d.soft ? 10 : 5.5)) { S.bail(rock ? 'Hit a rock' : 'Hit a wall', { impact: into, air: S.airT, spin: S.spin / DEG, inv: S.inv }); return true; }
    p.addScaledVector(v, -DT * 1.5); S.c.addScaledVector(v, -DT * 1.5); v.addScaledVector(out, into * 1.3); v.multiplyScalar(1 - into * .04); S.sketch = Math.max(S.sketch, .3 + into * .1); S.emit('slap', { v: 1 + into, end: 0 }); return true;
  }

  land(I) {
    const S = this, A = S.assist, { v, p } = S, n = S.landN.clone(), c0 = S.c.clone(); S.dive = under(S.ter, p.x, p.z, S.ter.surface(p.x, p.z, S.sf), n.y, S.hole).deep; const h = S.normal(p, n); S.dive = 0; if (S.grab && S.boned > .05) { S.q.premultiply(_q.setFromAxisAngle(S.u, boneOf(S)[1] * (S.setup.goofy ? -1 : 1) * smooth(0, .9, S.grabAmt))); S.fromQ(); } // a board still turned across comes down across
    const vn = -v.dot(n), tilt = Math.acos(clamp(S.u.dot(n), -1, 1)) / DEG, vt = v.clone().addScaledVector(n, vn), sp = vt.length();
    const fT = S.f.clone().addScaledVector(n, -S.f.dot(n)).normalize(), beta = sp > 1.5 ? Math.acos(clamp(Math.abs(fT.dot(vt) / sp), 0, 1)) / DEG : 0;
    // Legs can push so hard and no harder, over as far as they can bend. Together with how far the snow gives, that is what a landing can be soaked up with. What is left lands on the seat, and past a point nobody rides that away
    const soft = 1 + S.ter.surface(p.x, p.z, S.sf).powder * .28, sn = S.snow = snowAt(S.ter, S.sf, S.snow), arm = Math.max(.12, S.leg - .53), push = 2 * (A.legs - 1) * G, in2 = vn * vn * Math.max(.25, 1 - push * sn.give / Math.max(1, vn * vn)), small = vn < 2.6 && S.airT < .7 || S.airT < .15 && vn < (A.lvl > 1 ? 4 : 5.2); /* rode into a bank rather than fell onto it */
    const U = S.hole = under(S.ter, p.x, p.z, S.sf, n.y, S.hole), dig = U.deep > .12 && vn > 3 && !small ? plunge(vn, sp, U, arm, A.legs) : null, left = dig ? dig.left : Math.sqrt(Math.max(0, in2 - push * arm)), fold = A.fold * (dig ? bear(U) : 1 + 1.2 * sn.give); // deep snow takes its share first
    const res = {
      tilt, beta, impact: vn, air: S.airT, spin: S.spin / DEG, inv: S.inv, minUp: S.minUp, flip: S.flipA / DEG, roll: S.rollA / DEG, grabs: S.grabbed, height: S.airH,
      dist: Math.hypot(p.x - S.tkP.x, p.z - S.tkP.z), tkSw: S.tkSw, nose: S.tkNose, speed: sp, fromRail: S.fromRail, railOut: S.railOut, late: S.grabAmt > .6, tkV: S.tkV, left, hole: dig ? dig.hole : 0, wall: S.wallAir, turn: (S.turnedBy + S.path) / DEG, thr: S.thr,
    };
    if (sp > 1.5) { const a = wrap(Math.atan2(_a.crossVectors(fT, vt).dot(n), fT.dot(vt)) * 2) / 2 / DEG; res.off = a * (Math.sign(S.spin) || 1); } /* how far the board still had to turn to point down the line: plus is short, minus is past it */
    res.pitch = (Math.asin(clamp(S.f.dot(n), -1, 1)) + S.pit) / DEG; res.side = Math.asin(clamp(S.r.dot(n), -1, 1)) / DEG; const lead = res.sw = S.f.dot(vt) >= 0 ? 1 : -1, fore = Math.asin(clamp(S.u.dot(fT) * lead, -1, 1)) / DEG, over = Math.max(fore / .76, Math.abs(Math.asin(clamp(S.u.dot(_c.crossVectors(fT, n)), -1, 1)) / DEG) / .86); // over the nose there is only the tip to stand on, to the side only the edge. Over the tail there is a whole board behind you
    let bad = null;
    if (tilt > (small ? S.airT < .12 ? 105 : 75 : A.bailTilt * soft)) /* off the snow for a tenth of a second is a fold in the ground, there is no time to tip over in it */ bad = (n.y < .55 || S.airT < .15) && S.u.y > .6 ? S.ter.hit?.d.rock ? 'Hit a rock' : n.y < .55 ? 'Hit a wall' : 'Hit a bank' : S.u.dot(n) < .2 ? 'Landed inverted' : 'Lost it on the landing';
    else if (over > A.bailTilt * soft && !small && !dig && sp > 4) bad = 'Lost it on the landing';
    else if (left > fold && !dig) bad = 'Too much impact';
    else if (beta > 64 && sp > 5.5 && !small && A.lvl < 1 && I.lt < .3 && !(S.tkSlip > .8 && S.airT < .8 && vn < 5.5) /* already sliding sideways when the snow dropped away */) {
      // coming down across the way you travel: with the far edge down it digs in and throws you, with the near edge down (or enough lean back on it) the board skids and you can ride it out
      const to = Math.sign(S.r.dot(vt)) || 1, sw = S.f.dot(vt) >= 0 ? 1 : -1, dip = Math.asin(clamp(-to * S.r.dot(n), -1, 1)) / DEG + to * I.lx * sw * 9; res.dip = dip;
      if (dip > lerp(-4, 7, clamp(A.lvl)) - Math.max(0, vn - 5) * 1.3 - Math.max(0, sp - 11) * .45) bad = 'Caught an edge';
    }
    else if (res.late && A.lvl < .5 && !small) bad = 'Held the grab too long';
    if (!bad && S.sf.water > .3 && (sp < 4.5 || vn > 6.5)) bad = 'Into the water';
    if (/wall|bank/.test(bad) && S.airT < .3 && !S.ter.hit?.d.rock) { /* brushed the side of something steep on the way past: it shoves you off and costs speed */ const hz = _c.set(n.x, 0, n.z).normalize(), into = -v.dot(hz); if (into > 0 && into < 5.5) { p.addScaledVector(v, -DT * 1.5); S.c.addScaledVector(v, -DT * 1.5); v.addScaledVector(hz, into * 1.3); v.multiplyScalar(1 - clamp(into * .7 / Math.max(1, sp), 0, .5)); S.sketch = Math.max(S.sketch, .3 + into * .1); S.emit('slap', { v: 1 + into, end: 0 }); return; } }
    p.y = clamp(p.y, h - .3, h); if (bad) { if (bad === 'Too much impact' && sp > 2) { const dx = vt.x / sp, dz = vt.z / sp, at = d => S.ter.ground(p.x + dx * d, p.z + dz * d); res.flat = Math.atan2(at(0) - at(3), 3) / DEG; res.next = Math.atan2(at(4) - at(12), 8) / DEG; } return S.bail(bad, res); }
    const off = dig ? Math.acos(clamp(_a.copy(n).addScaledVector(vt, -dig.back / Math.max(1, sp)).normalize().dot(S.u), -1, 1)) / DEG : tilt; /* in deep snow it is right to be leaning back */ res.clean = clamp(1 - Math.max(smooth(10, A.sketchTilt * 1.15, off), smooth(14, 58, beta) * .95, smooth(0, fold, left) * .9, res.late ? .5 : 0)); res.sketchy = res.clean < .42;
    S.sw = S.f.dot(vt) >= 0 ? 1 : -1; res.sw = S.sw;
    { // the end that comes down first touches first, the rest slaps down after it, and the body is still wherever it was
      const pit = Math.asin(clamp(S.f.dot(n), -1, 1)) + S.pit, rol = Math.asin(clamp(S.r.dot(n), -1, 1)), rT = _a.crossVectors(fT, n).clone(), wu = _c.crossVectors(S.w, S.u).clone(), ease = small ? .5 : dig ? 1 - .7 * A.help * smooth(.45, .12, S.airT) : 1; /* off a pillow and straight into the snow below it: a good rider has leaned back before he goes */
      S.lf = clamp(S.u.dot(fT), -.7, .7) * ease; S.lr = clamp(S.u.dot(rT), -.7, .7) * ease; S.lfv = clamp(wu.dot(fT), -3, 3) * ease; S.lrv = clamp(wu.dot(rT), -3, 3) * ease; S.landPitch = pit; S.pit = clamp(pit, -.6, .6); S.pitV = clamp(_d.crossVectors(S.w, S.f).dot(n) - Math.sign(pit) * vn * .5, -7, 7); S.edge0 = clamp(-rol, -.45, .45); S.sup = 0;
    }
    const sat = small || dig ? 0 : Math.max(-S.lf * S.sw, S.lr * (S.setup.goofy ? 1 : -1)) / DEG - A.bailTilt * .52; // back or over the heels, further than the legs can hold: down on the seat, and up again
    v.copy(vt); S.f.copy(fT); S.n.copy(n); S.mode = 'ground'; S.basis();
    // What is left of the spin goes into the snow: the hit times the grip and the length of the board is all the turning a landing can stop. A rider who sets the edge stops most of it, a soft landing on a flat base lets it run on. The chest keeps going for a moment either way
    { const Lu = S.L.dot(S.u), rub = 76 * vn * .3 * (.045 + .15 * A.save + .3 * Math.abs(S.edge0)) * (beta > 35 ? .55 : 1), on = Lu / 2.75; S.yawRate = clamp((Lu - clamp(Lu, -rub, rub)) / 2.75, -5, 5); S.twistV += clamp((on - S.yawRate) * .5, -3.5, 3.5); }
    if (res.sketchy) S.sketch = .75; if (!small) v.multiplyScalar(1 - smooth(20, 75, beta) * .22 - (dig ? 0 : Math.min(.3, .3 * vn * smooth(.06, .3, sn.give) / Math.max(1, sp)))); /* deep snow lets you down softly and holds you back for it */
    S.crouch = bent(S.leg); Object.assign(S, { landImpact: clamp(vn / 9), hit: Math.sqrt(in2), brace: G, hold: Math.min(A.legs * G, G + in2 / (2 * arm) * 1.1), load: 1 + vn * .4, gl: 1 + vn * .4, landT: 0, grab: null, grabAmt: 0, tweak: 0, bx: 0, by: 0, bxV: 0, byV: 0, poke: 0, shift: 0, boned: 0, airT: 0, Lspin: 0, edge: S.edge0, edgeV: 0, popT: 0, popped: -9, turned: 0 });
    if (!small && S.wild()) { S.sore = Math.max(S.sore, spent(vn)); S.sketch = Math.max(S.sketch, .8 * S.sore); } if (dig) Object.assign(S, { diveV: vn, hit: 0, hold: A.legs * G, load: 1, gl: 1, res, sat: false, knock: 0, Fl: 0 }); S.dive = S.deepest = 0;
    S.L.set(0, 0, 0); S.B.set(0, 0, 0); S.arms.set(0, 0, 0); S.co.set(0, 0, 0); S.com(); S.co.copy(c0).sub(S.c); if (S.co.length() > .5) S.co.setLength(.5); S.c.add(S.co); S.emit('land', res); if (sat > 0) S.folded(1 + sat * .18);
  }

  // ------------------------------------------------------------------ rails
  // The board only meets a rail where the two really touch: anywhere from nose to tail, or with an edge, or not at all.
  // Come down on it and you are on; come in low and the steel stops the board.
  meet(R) { // z: where along the board, dy: how far the base is above the steel there, vn: how fast it is coming down on it
    const S = this, { p, f, v } = S, q0 = nearRail(R, p); if (!q0) return null;
    const hl = Math.hypot(q0.tx, q0.tz) || 1, ox = -q0.tz / hl, oz = q0.tx / hl, lf = f.x * ox + f.z * oz, al = (f.x * q0.tx + f.z * q0.tz) / hl, sc = q0.s + ((p.x - q0.x) * q0.tx + (p.z - q0.z) * q0.tz) / hl, d = q0.d;
    const flat = !!FLAT[R.kind], W = flat ? R.r : 0, half = R.r + .13 * Math.abs(al);
    // Horizontal overlap interval [z0, z1] along the board that lies over the rail's footprint
    let z0 = -TIP, z1 = TIP;
    if (Math.abs(lf) > 1e-4) { const a = (-half - d) / lf + S.sup, b = (half - d) / lf + S.sup; z0 = Math.max(z0, Math.min(a, b)); z1 = Math.min(z1, Math.max(a, b)); }
    else if (Math.abs(d) > half) return null;
    if (Math.abs(al) > 1e-4) { const a = -sc / al + S.sup, b = (R.len - sc) / al + S.sup; z0 = Math.max(z0, Math.min(a, b)); z1 = Math.min(z1, Math.max(a, b)); }
    else if (sc < -.03 || sc > R.len + .03) return null;
    if (z0 > z1) return null;
    const slp = f.y + S.pit - q0.ty * al, zAl = clamp(S.sup + clamp(-slp * 8, -1, 1) * .62, z0, z1);
    let z;
    if (Math.abs(lf) > .16) {
      const dEdge = d - clamp(d, -W, W), z0c = clamp(S.sup - dEdge / lf, z0, z1), wHit = W + .13 * Math.abs(al), zHit = Math.abs(z0c) > .56 ? clamp(S.sup - (d - clamp(d, -wHit, wHit)) / lf, z0, z1) : z0c;
      z = Math.abs(lf) < .3 ? lerp(zAl, zHit, smooth(.16, .3, Math.abs(lf))) : zHit;
    } else z = zAl;
    const x = z - S.sup, P = _d.copy(p).addScaledVector(f, x), q = nearRail(R, P); if (!q) return null;
    P.y += S.pit * x + 1.75 * Math.max(0, Math.abs(z) - .585) ** 2; // nose and tail turn up
    const fat = R.kind === 'tube' || R.kind === 'log', wide = .13 * Math.abs(al), round = o => { const c = Math.min(R.r, Math.max(0, Math.abs(o) - wide)); return R.r - Math.sqrt(R.r * R.r - c * c); }, dome = fat ? round(q.d) : 0; // a trunk or a pipe falls away to its sides: off its middle the base meets it lower down
    let dy = P.y - q.y + dome; const dy0 = dy;
    // Check lowest board point over the actual top surface so a pitched board cannot pass through while z is higher
    let s0 = z0, s1 = z1;
    if (flat && Math.abs(lf) > 1e-4) { const a = (-W - d) / lf + S.sup, b = (W - d) / lf + S.sup; s0 = Math.max(z0, Math.min(a, b)); s1 = Math.min(z1, Math.max(a, b)); }
    if ((flat || Math.abs(lf) <= .3) && s0 <= s1) {
      for (const zz of [clamp(S.sup, s0, s1), slp > 0 ? s0 : s1]) {
        if (Math.abs(zz - z) < .04) continue;
        const xx = zz - S.sup, Qp = _b.copy(p).addScaledVector(f, xx), qq = nearRail(R, Qp);
        if (qq) { const d2 = Qp.y + S.pit * xx + 1.75 * Math.max(0, Math.abs(zz) - .585) ** 2 - qq.y + (fat ? round(qq.d) : 0); if (d2 < dy) dy = d2; }
      }
    }
    const along = v.x * q.tx + v.y * q.ty + v.z * q.tz, vy = v.y + (S.mode === 'air' ? _c.crossVectors(S.w, _b.copy(P).sub(S.c)).y - S.legV * S.u.y : 0);
    return { q, q0, d, sc, z, x, lf, al, ox, oz, along, dy, dy0, dome, inn: half - Math.min(Math.abs(d + (z0 - S.sup) * lf), Math.abs(d + (z1 - S.sup) * lf)) /* how far in from its side the board reaches over it, at the end that reaches furthest */, vn: q.ty * along - vy, lat: v.x * ox + v.z * oz, across: Math.abs(lf) > .3 };
  }
  checkRail(I) {
    const S = this; if (S.prop && S.propped()) return; const cool = S.railCd > 0 /* just off one: no getting back on for a moment, but its sides are as hard as ever */, list = S.ter.near(S.p.x, S.p.z); if (!list || cool && S.t - S.struckT < .055) return; /* knocked off a tip, the board is on its way up and clear */ const { p, v } = S, A = S.assist, air = S.mode === 'air', hard = (air ? 3 : lerp(2.2, 3.4, smooth(.3, .85, A.lvl))) * (A.lvl > 1 ? 1.5 : 1);
    for (const o of list) for (const R of o.rails) {
      if (R === S.prop) continue; const m = S.meet(R); let deep = 0, side = 0, into = 0, gap = 0, low = false;
      if (m) {
        if (m.dy > .012) continue; const depth = -Math.max(m.dy, m.dy0) - Math.max(0, m.vn) * DT * 1.5, end = !m.across && m.sc < .02, tip = (m.across || Math.abs(m.d) > R.r + .13) && Math.abs(m.z) > .56;
        // The base has to come down on it. All that rides up is the turned-up nose, onto the end of the rail, and an edge that is no lower than the round of the steel
        const flat = !!FLAT[R.kind], onTop = m.across ? Math.abs(m.z) <= .56 : Math.abs(m.d) <= R.r + .13;
        const comVn = m.q.ty * m.along - v.y, vnEff = Math.max(m.vn, comVn);
        const up = air && (vnEff > -.2 || flat && m.sc >= .02 && v.y < -1.2) && onTop ? (flat ? .085 : .06) : !m.across && m.sc < .7 && m.sc > -.8 ? .035 : R.kind === 'round' ? .03 : .022;
        if (vnEff < -.6 && (!flat || m.sc < .02 || v.y > -1.2 || m.dy > -.015) && depth < up) continue;
        if (depth < up) {
          if (cool) continue; const k = clamp((depth - .012) / (up - .012));
          if (!m.across && (m.sc < .02 || m.sc > R.len - .02)) {
            if (air && m.sc > -.55 && m.sc < .02 && onTop && vnEff > -.2 && m.along > 1 && Math.abs(m.lat) <= Math.abs(m.along) * 1.3 + 1.5) return S.lock(R, m, I, k);
            if (air && end && m.dy <= -.005 && k > .25) return S.strike(R, m, k);
            continue;
          }
          if (tip || Math.abs(m.lat) > Math.abs(m.along) * 1.3 + 1.5 || Math.abs(m.along) < 1) {
            if (m.dy > 0) continue; // board has not actually touched the steel yet
            if (tip && m.d * m.lat < -.25 && Math.abs(m.d) < R.r + .68 && m.dy > -.035) continue; // upturned tip grazing on the way inward onto the rail
            return S.strike(R, m, k);
          }
          return S.lock(R, m, I, k);
        }
        const body = R.kind === 'tube' || R.kind === 'log' ? R.r * 2 : .3; let thick = R.kind === 'box' ? (R.skirt ??= clamp(Math.max(...R.pts.map(a => a[1] - S.ter.ground(a[0], a[2]))) * .55, .16, .34)) + .05 /* the skirts down its sides, as they are built (render/parkBuild.js) */ : body; if (R.full || !OPEN[R.kind]) { const g = m.q.y - S.ter.ground(m.q.x, m.q.z); if (R.full || g < thick + .25) thick = g + .1; } // what stands low has its skirts in the snow, or lies in it: nothing of a board goes in under that
        deep = depth; if (depth + m.dome < thick) { low = !R.full && depth + m.dome >= body; /* this far down it is the nose or the tail that has got in under it, along the snow */ side = -Math.sign(m.across ? m.z * m.lf || 1 : -m.d || 1); gap = m.across ? (TIP - Math.abs(m.z)) * Math.abs(m.lf) : m.inn; if (end && !low && m.along > hard) return S.bail(R.full ? 'Hit a ' + R.full : 'Hit the end of the rail'); }
      } else if (R.kind === 'tube') continue;
      if (!side) continue;
      const q = m?.q || nearRail(R, p), hl = Math.hypot(q.tx, q.tz) || 1, ox = -q.tz / hl, oz = q.tx / hl; into = -(v.x * ox + v.z * oz) * side;
      if (into > hard) { if (!(low && m.across && Math.abs(m.z) > .4 && m.z * v.dot(S.f) < 0)) return S.bail('Clipped the rail'); into = 0; } // down there, the tip that trails is only dragged past it, and is pushed clear
      if (into > 0) { v.x += ox * side * into * 1.25; v.z += oz * side * into * 1.25; if (into > .5) { S.emit('clank', { v: 1 + into, kind: R.kind, dx: ox * side, dz: oz * side }); S.sketch = Math.max(S.sketch, .2 + into * .12); if (air) S.L.addScaledVector(_c.crossVectors(UP, _b.set(ox * side, 0, oz * side)), -into * 1.6); else S.lrv -= clamp(into, 0, 3) * Math.sign(S.r.x * ox * side + S.r.z * oz * side) * .8; } }
      const e = Math.max(0, Math.min(gap, 2.2 * DT)); p.x += ox * side * e; p.z += oz * side * e; if (air) { S.c.x += ox * side * e; S.c.z += oz * side * e; } else if (into > 0) S.along(ox * side, oz * side, 0);
    }
  }
  // Whoever leaves a rail still has the board over it for a moment, and steel does not let a base through. A pop, a hop or a float leaves it there for the blink of an eye before it can stand on it again (propK 0). Off the end, the tail
  // rests on it until it is past (1). Tipped off it (2), the board stays on top until it has slid or been pulled off the side, and the weight goes on over, turning on that board: gone right over with the board still up there, you are
  // down on the rail. Returns true when that happened
  propped(first) {
    const S = this, R = S.prop; if (!S.propK && S.railCd <= 0) { S.prop = null; return false; } const h = S.above(R), q = h === null ? null : nearRail(R, S.p);
    if (!q || h > .15 || h < -.09 && !first) { if (S.railCd <= 0 || h < 0) S.prop = null; /* off it or up over it, and from now on a board that comes back is one that comes down on it. Or down beside it, and only a corner has swung in under its top */ return false; } if (h >= 0) return false;
    const n = _a.set(-q.tx * q.ty, 1 - q.ty * q.ty, -q.tz * q.ty).normalize(), vn = S.v.dot(n); S.p.y -= h; S.c.y -= h; if (vn < 0) S.v.addScaledVector(n, -vn); if (S.legV > 0) S.legV = 0;
    if (S.propK > 1 && S.u.y < .56) { S.bail('Tipped off the rail'); return true; } return false;
  }
  // The base as it is drawn (pose.js), from nose to tail and from edge to edge, tipped and rolled as it is: how far the lowest of it that is over a rail is above the top of that rail, minus when it is below. null when no part of the board is over it
  above(R) {
    const S = this, p = S.p, a = S.edge - S.rol, cp = Math.cos(S.pit), sp = Math.sin(S.pit), ca = Math.cos(a), sa = Math.sin(a), f = _bf.copy(S.f).multiplyScalar(cp).addScaledVector(S.u, sp), u = _bu.copy(S.u).multiplyScalar(cp).addScaledVector(S.f, -sp), r = _br.copy(S.r).multiplyScalar(ca).addScaledVector(u, -sa); u.multiplyScalar(ca).addScaledVector(S.r, sa); let h = null;
    for (let z = -.72; z < .73; z += .12) { const x = z - S.sup, k = Math.abs(sa) * .11 + 1.75 * Math.max(0, Math.abs(z) - .585) ** 2; for (let e = -.11; e < .12; e += .11) { const top = railTop(R, p.x + f.x * x + u.x * k + r.x * e, p.z + f.z * x + u.z * k + r.z * e); if (top === -Infinity) continue; const d = p.y + f.y * x + u.y * k + r.y * e - top; if (h === null || d < h) h = d; } }
    return h;
  }
  // only a tip caught it: the board gets knocked, and you come off on the side you came from
  strike(R, m, k) {
    const S = this, { v } = S, vx = v.x, vz = v.z, end = Math.sign(m.z) || 1, vn = Math.max(.6, m.vn), J = Math.min(70, vn * 14 + k * 16);
    const floorVy = Math.min(1.2, m.q.ty * m.along) + Math.min(.55, vn * .12 + .12);
    v.y = Math.max(v.y + J / MASS * 1.5, floorVy);
    if (m.dy < 0) { const lift = Math.min(-m.dy, .08); S.p.y += lift; if (S.mode === 'air') S.c.y += lift; }
    if (S.mode === 'air') S.L.add(_c.crossVectors(_b.copy(S.f).multiplyScalar(m.x), UP).multiplyScalar(J * .45)); S.pitV = clamp(S.pitV + end * vn * 1.5, -7, 7);
    if (m.across) { const s = -Math.sign(m.z * m.lf || 1), a = Math.max(0, .9 - (v.x * m.ox + v.z * m.oz) * s); v.x += m.ox * s * a; v.z += m.oz * s * a; } else v.multiplyScalar(1 - .1 * k);
    S.sketch = Math.max(S.sketch, .5); S.railCd = .05; S.struckT = S.t; S.legV -= vn; S[end > 0 ? 'bnV' : 'btV'] += (vn + k) * 14; const h = Math.hypot(v.x - vx, v.z - vz) || 1; S.emit('clank', { v: 1.4 + vn * .8 + k * 2, kind: R.kind, at: m.z, tip: true, dx: (v.x - vx) / h, dz: (v.z - vz) / h });
  }
  lock(R, m, I, clip = 0) {
    const S = this, { v } = S, usePt = m.across || Math.abs(m.q0.d) > R.r + .13, q = usePt ? m.q : m.q0, vs = v.x * q.tx + v.y * q.ty + v.z * q.tz; if (Math.abs(vs) < 1) return;
    const inAir = S.mode === 'air', vn = m.vn, way = Math.sign(vs), c0 = S.c.clone(), su = STUFF[R.kind] || STUFF.round;
    if (inAir && Math.acos(clamp(S.u.y, -1, 1)) / DEG > 48) return S.bail('Missed the rail');
    S.landedTo = inAir ? { air: S.airT, spin: S.spin / DEG, inv: S.inv, minUp: S.minUp, flip: S.flipA / DEG, roll: S.rollA / DEG, grabs: S.grabbed, tkSw: S.tkSw, height: S.airH } : null;
    const H0 = inAir ? S.L.dot(S.u) : S.yawRate * 2.6, past = ((S.tkP.x - S.p.x) * m.ox + (S.tkP.z - S.p.z) * m.oz + m.d) * way;
    // You arrive where you arrive. Across the rail the board sits on it at sup, wherever that is between nose and tail; along it, rl is how far off the middle. Nothing moves you.
    const nr = new V3(-q.tx * q.ty, 1 - q.ty * q.ty, -q.tz * q.ty).normalize(), pit = Math.asin(clamp(S.f.dot(nr), -1, 1)) + S.pit, rol = Math.asin(clamp(S.r.dot(nr), -1, 1)) + S.rol, pv = inAir ? _d.crossVectors(S.w, S.f).dot(nr) : 0;
    const fT = S.f.clone().addScaledVector(nr, -S.f.dot(nr)).normalize(), wu = inAir ? _c.crossVectors(S.w, S.u).multiplyScalar(S.leg).clone() : new V3(), lead = S.r.dot(_b.set(q.tx, 0, q.tz)) * way; // wu: how fast the body is tipping over the feet as they touch
    if (usePt) { S.p.addScaledVector(S.f, m.x); S.sup = m.z; } else S.sup = clamp(S.sup, -.54, .54);
    Object.assign(S, {
      rail: R, rs: clamp(q.s, .02, Math.max(.02, R.len - .02)), rv: vs, mode: 'rail', rl: q.d, ry: clamp(usePt ? m.dy - m.dome : S.p.y - q.y - S.rise(pit), -.08, .28), bal: 0, balV: 0, railT: 0, home: (inAir ? S.tkSw : S.sw) < 0 ? Math.PI : 0, railSpin: 0, railDwell: {}, railStill: 0, railSq: 0, railSqT: 0, spike: Math.max(0, vn), ryv: vn > 1.6 && !clip ? vn * .1 : 0,
      grab: null, grabAmt: 0, tweak: 0, bx: 0, by: 0, bxV: 0, byV: 0, poke: 0, shift: 0, boned: 0, edge: 0, popT: 0, landImpact: clamp(vn / 7), crouch: inAir ? bent(S.leg) : S.crouch, hit: Math.max(0, vn), brace: G, hold: G + vn * vn / (2 * Math.max(.12, S.leg - .53)) * 1.1, airT: 0, load: 1, gl: 1, pit: clamp(pit, -.5, .5), rol: clamp(rol, -.5, .5), slipped: false, cleanOff: false, railClip: clip, psh: 0, pfx: 0, swung: 0, turnG: 0, railOffCenter: 0, railPressT: 0,
    });
    S.pitV = clamp(pv + (m.across ? m.z * vn * 2.4 : -Math.sign(pit) * vn * .5), -7, 7); S.rolV = clip * 3 * Math.sign(rol || 1); if (clip) S.sketch = Math.max(S.sketch, .35 + .4 * clip);
    S.n.copy(nr); S.f.copy(fT); S.basis(); S.rt = new V3(q.tx, q.ty, q.tz); S.ryw = S.railYaw(); S.steel(); S.rt0 = S.rt.clone();
    if (Math.abs(Math.cos(S.ryw)) > .65) S.sw = Math.cos(S.ryw) > 0 ? 1 : -1;
    S.press = clamp(S.sup / PRESS, -1, 1) * (Math.abs(I.ly) > .14 ? .85 : m.across ? .35 : .3); S.pressV = 0;
    // The weight comes in with the place and the speed it has: whatever is not over the feet now has to be brought there
    const a = _a.copy(c0).sub(S.p), side = Math.abs(Math.sin(S.ryw)); S.ly = ((c0.x - S.p.x) * S.latx + (c0.z - S.p.z) * S.latz + S.rl) * way; S.lyv = (v.x * S.latx + v.z * S.latz) * way; S.bv = S.lyv - (wu.x * S.latx + wu.z * S.latz) * way; S.lx = a.dot(S.rt) * way;
    const hook = side * smooth(4, 14, -rol * Math.sign(lead) / DEG) * su.land /* the edge in front came down first */, rub = Math.min(Math.abs(S.rv) * .5, Math.max(0, vn) * (su.mu + hook) + clip * .1 * Math.abs(S.rv)); S.rv -= way * rub; S.lxv = wu.dot(S.rt) * way + rub; // friction takes speed off the feet, not off the rider
    S.railFrom = inAir && Math.abs(Math.sin(S.ryw)) > .52 && Math.abs(past) > .15 ? (past < 0 ? 1 : -1) * (S.setup.goofy ? -1 : 1) * (S.tkSw < 0 ? -1 : 1) : 0; // was the rail in front of you or behind you when you jumped?
    // The hit and the legs take the spin off the board: all of it for a quarter turn, not all for a big one. The chest stands on nothing and carries on round until the back catches it, and that pulls the board a little further
    { const w0 = clamp(H0 / (IL + IU), -6, 6) * (1 - .3 * clip), stop = S.railGrip() * (.06 + .13 * Math.max(0, vn)) / IL; S.wu = w0 * .85; S.yawRate = w0 - clamp(w0, -stop, stop); S.twistV = S.wu - S.yawRate; }
    S.holdYaw = S.base = S.base0 = S.railFromYaw = S.ryw; S.settling = Math.abs(S.wu) > .25; S.lug = S.lugT = S.supV = 0;
    S.co.set(0, 0, 0); S.poise(0); S.co.copy(c0).sub(S.c); if (S.co.length() > .6) S.co.setLength(.6); S.c.add(S.co);
    S.emit('railOn', { into: S.landedTo, kind: R.kind, vs, at: S.sup, clip, across: m.across, hit: vn });
  }
  // how far the board's middle is off a flat surface when it stands on one end
  rise(pit) { return Math.abs(pit) * Math.max(0, .6 + Math.sign(pit) * this.sup); }
  // The board is stiff and longer than any kink: what carries it is the line between the two ends that touch, and over a crest the crest itself. Sets the direction rt and the way to the right of it, returns the point under the weight
  steel() {
    const S = this, R = S.rail, l = Math.max(.16 + .30 * Math.abs(Math.cos(S.ryw)), bentBy(R)), a = railAt(R, S.rs - l), b = railAt(R, S.rs + l), q = railAt(R, S.rs), t = S.rt.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize(), h = Math.hypot(t.x, t.z) || 1; S.latx = -t.z / h; S.latz = t.x / h; S.arch = 2 * (q.y - (a.y + b.y) / 2) / (l * l) * Math.cos(S.ryw) ** 2; /* how round the steel is under the board, 1/m: + over a crest, - in a hollow */ q.y = Math.max(q.y, (a.y + b.y) / 2); return q;
  }
  // Where the body is, from how far the weight is off the feet, and how the base lies under it
  poise(tilt, dt = 1) {
    const S = this, way = Math.sign(S.rv || 1), t = S.rt, n0 = _a.set(-t.x * t.y, 1 - t.y * t.y, -t.z * t.y).normalize(), side = S.ly - S.rl * way; S.leg = legOf(S.crouch); const o = Math.min(.8 * S.leg, Math.hypot(side, S.lx)), up = Math.sqrt(S.leg * S.leg - o * o);
    S.c.copy(S.p).addScaledVector(n0, up).addScaledVector(t, S.lx * way).add(S.co); S.c.x += S.latx * way * side; S.c.z += S.latz * way * side;
    const e = side / up - S.bal * .46 - tilt, k = S.lx / up; _b.copy(t).multiplyScalar(k * way); _b.x += S.latx * way * e; _b.z += S.latz * way * e; S.lf = _b.dot(S.f); S.lr = _b.dot(S.r); S.lfv = S.lrv = 0;
  }
  railYaw() { const t = this.rt, s = Math.sign(this.rv || 1), tx = t.x * s, tz = t.z * s; return Math.atan2(tz * this.f.x - tx * this.f.z, tx * this.f.x + tz * this.f.z); } // >0 nose left of travel
  onRail(I, dt) {
    const S = this, R = S.rail, A = S.assist, way = Math.sign(S.rv || 1), ox = S.rt0.x, oy = S.rt0.y, oz = S.rt0.z, sp = Math.abs(S.rv); S.railT += dt; S.rt0.copy(S.rt);
    // Bends and kinks: the board follows the rail, the body wants to carry straight on. Legs give way when the steel comes up, and push the board down after it when it drops, as long as they are not straight yet
    const bend = wrap(Math.atan2(S.rt.x, -S.rt.z) - Math.atan2(ox, -oz)), kink = (S.rt.y - oy) * S.rv; if (bend) S.f.applyAxisAngle(UP, -bend); S.lx += (S.rt.y - oy) * way * S.leg; // where it gets steeper the feet go out ahead of the body
    S.hit = S.ry < .004 ? G * dt : 0; if (kink > 0) { S.hit += kink; S.spike = Math.max(S.spike, Math.min(kink / dt / G, 4)); } else if (kink < 0) { if (S.leg < TALL - .015 && S.legV < 3 && S.ry <= 0) S.hit += kink; else S.ryv -= kink; }
    S.co.multiplyScalar(Math.exp(-7.5 * dt)); S.spike = Math.max(0, S.spike - 14 * dt); const touch = S.ry < .004 ? 1 : 0; S.gl = touch * (1 + S.spike * .5); let y = S.ryw;
    // Continuous rail pressing & contact shift along the board (I.ly): nose/tail press when along, shifting/pressing into nose or tail when across — never magnetic to centre
    const side0 = Math.abs(Math.sin(y)), py = I.ly * S.sw, ap = Math.abs(py), edge = 62 * lerp(.5, 1.2, smooth(.3, 1.3, A.balance)) /* past the point of balance the weight goes on by itself, almost as fast as the thumb can bring it back */; let pr = 0;
    if (side0 < .45) {
      const wantP = ap > .12 ? Math.sign(py) * clamp((ap - .10) / .78, 0, I.digital ? .95 : 1.18) : 0, out = Math.abs(S.press) - .80, tip = out > 0 && !I.digital ? out * edge * Math.sign(S.press) : 0;
      S.pressV += ((wantP - S.press) * 62 + tip - S.pressV * 11.5) * dt; S.press = clamp(S.press + S.pressV * dt, -1.35, 1.35); pr = Math.min(1, Math.abs(S.press));
      const far = smooth(1.06, 1.24, Math.abs(S.press)); S.over = clamp(S.over + (far > 0 ? far * 1.4 * A.balance : -1.8) * dt, 0, 1.2);
    } else {
      { const to = ap > .12 && S.sup * py < .62 * ap ? Math.sign(py) * clamp((ap - .10) / .82) * .95 : 0, dv = (to - S.supV) * (1 - Math.exp(-11 * dt)); S.supV += dv; S.sup = clamp(S.sup + S.supV * dt, -.62, .62); S.lyv += .14 * dv * (S.f.x * S.latx + S.f.z * S.latz) * way; } // the legs push the board through under you, and the body feels it
      const baseP = clamp(S.sup / .56 * .36, -.45, .45), wantP = ap > .12 ? clamp(baseP + Math.sign(py) * clamp((ap - .10) / .78) * .85, -1.22, 1.22) : baseP, out = Math.abs(S.press) - .84, tip = out > 0 && !I.digital && Math.abs(S.sup) > .42 ? out * edge * Math.sign(S.press) : 0;
      S.pressV += ((wantP - S.press) * 58 + tip - S.pressV * 11.5) * dt; S.press = clamp(S.press + S.pressV * dt, -1.35, 1.35); pr = Math.min(1, Math.abs(S.press));
      const far = smooth(1.08, 1.26, Math.abs(S.press)) * smooth(.38, .55, Math.abs(S.sup)); S.over = clamp(S.over + (far > 0 ? far * 1.3 * A.balance : -1.8) * dt, 0, 1.2);
    }
    if (S.overdone()) return;
    // Shoulders and board are one body with a twist in the middle, and steel holds a board only a little. Throw the shoulders and the feet answer the other way for a moment. Keep them over as far as the back goes and hips and board
    // come round after them, slowly and only for as long as you hold them: that opens a slide, closes it or puts it right. Let go and it stays as it is. Nothing straightens you and nothing spins by itself
    if (S.settling && (Math.abs(S.yawRate) < .28 && Math.abs(S.wu) < .9 || S.railT > .5)) { S.settling = false; S.holdYaw = y; }
    { const held = I.rx * S.twist < 0 ? smooth(.88, 1.22, Math.abs(S.twist)) * smooth(.45, .9, Math.abs(I.rx)) : 0, was = S.holdYaw; S.lugT = damp(S.lugT, held, held > S.lugT ? 4.8 : 30, dt); S.lug = smooth(.64, .96, S.lugT); /* half a second of winding up for a throw leaves the board where it is; held longer than that, the hips give and it comes round */ if (!S.settling) S.holdYaw = clamp(S.holdYaw + Math.sign(S.twist) * S.lug * (LUG[R.kind] || 3.6) * lerp(.85, 1.1, side0) * clamp((1.8 - Math.sign(S.twist) * (was - S.base0)) * 2.5) * dt, S.base0 - 1.75, S.base0 + 1.75); S.holdV = (S.holdYaw - was) / dt; }
    const half = y - Math.round(y / Math.PI) * Math.PI, tw0 = Math.abs(I.rx) > .08 ? -I.rx * 1.35 : clamp(S.wayOut(y) - y, -Q90, Q90) * .45, rel = S.wu - S.yawRate, over = Math.sign(S.twist) * Math.max(0, Math.abs(S.twist) - HIPS);
    const cap = S.railGrip() * touch * clamp(S.load, .4, 2.5) * (S.settling ? 1.55 : 1) * (1 - .6 * S.lug) /* whoever turns the board makes it light first */, chest = clamp(-(S.twist - tw0) * 150 - rel * 25, -105, 105), mus = (S.settling ? 0 : clamp((S.holdYaw - y) * 70 - 15 * (S.yawRate - S.holdV), -32, 32)) - chest * (S.settling ? .22 : lerp(.10, .22, smooth(.2, .6, Math.abs(I.rx)))) /* what turns the chest pushes off the feet; coming back to rest is gentler than a throw */ + Math.sign(S.twist) * S.lug * cap * .8;
    const hip = over ? over * 180 + rel * 18 : 0, net = mus + hip;
    S.yawRate += (net - clamp(net + S.yawRate * IL / dt, -cap, cap)) / IL * dt;
    S.wu += (chest - hip) / IU * dt; S.twistV = S.wu - S.yawRate; S.twist = clamp(S.twist + S.twistV * dt, -1.75, 1.75);
    S.ryw = y += S.yawRate * dt; S.railSpin += S.yawRate * dt; S.f.applyAxisAngle(S.n, S.yawRate * dt); if (Math.abs(Math.cos(y)) > .65) S.sw = Math.cos(y) > 0 ? 1 : -1; S.railStill += Math.abs(S.yawRate) * dt; if (Math.abs(half) > .56) { S.railSq += Math.abs(Math.sin(y)) * dt; S.railSqT += dt; }
    S.railOffCenter += Math.max(Math.abs(S.sup) > .32 ? 1 : 0, Math.abs(S.rl) > .08 ? .6 : 0) * dt; S.railPressT += (pr > .4 ? 1 : 0) * dt;
    const side = Math.abs(Math.sin(y)), s2 = side * side, co = Math.cos(y), tilt = S.balance(I, dt, pr, side, bend);
    S.tilt(dt, -S.press * lerp(16, 11, s2) * DEG, s2 > .4 ? 1 : 0); S.rolV -= (S.rol * 120 + S.rolV * 11) * dt; S.rol += S.rolV * dt;
    // up and down: the board rests on the rail by weight alone, so a drop or a kink can leave it hanging in the air for a moment. One that caught the end with its nose rides up onto it
    if (S.ry > 0 || S.ryv > 0) { S.ryv -= G * dt; S.ry += S.ryv * dt; if (S.ry <= 0) { const hit = -S.ryv; S.ry = 0; S.ryv = hit > 1.3 ? hit * .16 : 0; S.hit += hit; S.spike = hit; if (hit > .7) S.emit('clank', { v: hit, kind: R.kind }); } } else if (S.ry < 0) { const d = Math.min(-S.ry, 1.3 * dt); S.ryv = 0; S.ry += d; S.leg = Math.max(LOW, S.leg - d); S.crouch = bent(S.leg); }
    const name = S.railName(y); S.railDwell[name] = (S.railDwell[name] || 0) + dt;
    const n0 = _b.set(-S.rt.x * S.rt.y, 1 - S.rt.y * S.rt.y, -S.rt.z * S.rt.y).normalize(); n0.x += S.latx * way * tilt; n0.z += S.latz * way * tilt; S.n.lerp(n0.normalize(), 1 - Math.exp(-22 * dt)).normalize(); S.basis(); // the board rocks on the steel: that is all there is to push the weight sideways with
    S.rs += S.rv * dt; const gone = S.rs < 0 || S.rs > R.len, e = S.steel(); S.p.set(e.x + S.latx * S.rl, e.y + .01 + S.ry, e.z + S.latz * S.rl); S.v.copy(S.rt).multiplyScalar(S.rv); S.v.x += S.latx * S.lyv * way; S.v.z += S.latz * S.lyv * way; S.v.y += S.ryv; S.poise(tilt); S.camF.lerp(_d.set(S.v.x, 0, S.v.z).normalize(), 1 - Math.exp(-10 * dt)).normalize();
    if (Math.abs(S.lx) > .40 && side > .6) return S.bail(S.lx > 0 ? 'Caught on the rail' : 'Slipped out on the rail');
    const entering = S.railT < .14 && S.bal * S.balV < -.4 && Math.abs(S.bal) < 1.35;
    const slid = Math.abs(S.rl * co) > R.r + .14 || side > .5 && Math.abs(S.sup) > .68, wantOff = !slid && Math.abs(S.bal) > 1 && I.lx * S.bal > .45 && Math.abs(S.lx) < .35, fell = !wantOff && (Math.abs(S.bal) > 1 && !entering || slid || Math.abs(S.lx) > .72); S.cleanOff = wantOff; let off = gone || Math.abs(S.rv) < .4 || S.ry > .4 || wantOff;
    if (S.popT > 0) { S.popped = S.t; S.popAcc = Math.max(0, S.legV * BODY); S.popT -= dt; if (S.popT <= 0 || S.leg >= .90) { S.popT = 0; S.pitV -= S.nol * S.sw * 3.2; off = true; } } // push down on the steel, feel the board give, and go
    if (fell) { S.sketch = .6; off = true; S.slipT = S.t; } S.slipped = fell; // the weight has left the support: nothing throws you off, you go where you were going
    if (!off) return;
    S.railCd = fell ? .22 : wantOff ? .18 : .05; const names = Object.entries(S.railDwell).filter(a => a[1] > .1).map(a => a[0]);
    S.emit('railOff', { names, time: S.railT, len: Math.abs(S.rv) * S.railT, spin: S.railSpin / DEG, into: S.landedTo, fell, full: gone || S.popAcc > 0, still: S.railStill / Math.max(.2, S.railT), sq: S.railSqT > .15 ? S.railSq / S.railSqT : 1, kind: R.kind, bonk: R.full, at: S.sup * S.sw, sw: S.sw, clip: S.railClip, pressT: S.railPressT, offCenter: S.railOffCenter, cleanOff: wantOff });
    if (gone) { S.p.addScaledVector(S.v, DT * 2); S.c.addScaledVector(S.v, DT * 2); } const c0 = _g.copy(S.c), tipK = wantOff ? .25 : 1, ax = _h.copy(S.rt).multiplyScalar(way * (S.lyv - S.bv) / S.leg * If0 * tipK).addScaledVector(_e.set(S.latx, 0, S.latz), S.lxv * way / S.leg * If0 * tipK).clone(); S.com(); S.co.add(c0).sub(S.c); S.bal = 0; S.rail = null; S.takeoff(I, true); S.L.add(ax); S.prop = R; S.propK = gone ? 1 : fell || wantOff ? 2 : 0; S.propped(true); // tipping over goes on in the air at the speed it had
  }
  // Standing on steel is an inverted pendulum (capture point: Pratt et al. 2006, Stephens 2007). The reflexes do not hold it up, they only slow the fall: how much is the level. What is left is a slow tipping for the left stick to answer, about as
  // quick as a hand can follow (the critical tracking task of Jex, McDonnell and Phatak, 1966: one over the reaction time). No lean holds itself and nothing brings you back to the middle. On a box the feet are wide enough to stand on, up to its edge.
  // Wherever the board sits on the rail, that is where you balance from.
  balance(I, dt, pr, side, bend) {
    const S = this, R = S.rail, A = S.assist, rb = A.railBal ?? .58, way = Math.sign(S.rv || 1), sp = Math.abs(S.rv), su = STUFF[R.kind] || STUFF.round, wax = lerp(1.5, .9, S.setup.wax), flat = !!FLAT[R.kind], w2 = FALL * FALL, s2 = side * side, touch = S.ry < .02, lf = S.f.x * S.latx + S.f.z * S.latz, toe = S.setup.goofy ? -1 : 1;
    const see = (S.r.x * S.rt.x + S.r.z * S.rt.z) * way * toe, blind = side * smooth(.2, .8, -see), press = 1 - .22 * pr; // blind: sliding with the back to where you are going
    const ac = sp * bend / dt, round = R.pts.length > 5, path = leanAt(R, S.rs, S.rv, LEANTO); S.turnG = round ? path.y * w2 * (1 - Math.exp(-20 * S.railT)) : damp(S.turnG, ac, 20, dt); const hold = clamp(S.turnG, -7, 7) / w2, lead0 = (round ? path.to : 0) - hold, lead = clamp(lead0 * lerp(.4, .92, rb), -.15, .15); // lead: seeing a bend come, or end, and leaning for it
    const zone = flat ? Math.max(0, R.r - .07) : 0, stand = flat ? clamp(S.rl * way, -zone, zone) : 0, foot = flat ? Math.min(R.r, lerp(.10, .27, s2)) : Math.min(R.r * .25, .055) + lerp(.018, .042, s2), far = lerp(smooth(.06, .18, Math.abs(S.rl) - zone), smooth(.30, .64, Math.abs(S.sup)), s2);
    const swing = HIP * press * (1 - .28 * far) * (1 - .32 * blind), off0 = S.ly - stand - hold, lx = I.lx, alx = Math.abs(lx);
    // a press, a blind slide, a contact far out and a board that is turning all take something away from the reflexes
    const calm = (1 - .36 * pr) * (1 - .22 * blind) * (1 - .15 * far) * (1 - .3 * clamp(Math.abs(S.yawRate) / 2)), kp = lerp((1.25 * rb ** 1.6 + (flat ? .62 : 0)) * calm, 1.4, Math.max(smooth(.015, .08, Math.abs(lead)), .7 * smooth(.4, 1.8, Math.abs(S.turnG))) * lerp(.75, 1, rb)) /* a bend is felt in the whole body, and everybody leans for it */, kd = lerp(.72, 1.05, rb), can = foot + swing * clamp(1.2 - Math.abs(S.swung)) * lerp(.85, 1.45, rb);
    const want = clamp(kp * (off0 - lead) + kd * S.lyv / FALL, -can, can) - lx * (.7 + .3 * alx) * PUSH * smooth(0, .15, S.railT); // the stick pushes the weight that way: how hard, not how far
    S.psh += (want - S.psh) * (1 - Math.exp(-dt / lerp(.045, .08, blind))); S.swung = clamp(S.swung + clamp((Math.abs(S.psh) - foot) / HIP) * Math.sign(S.psh) * dt / .5 - S.swung * dt / .8, -1.2, 1.2);
    const hum = (Math.sin(S.t * 3.1 + S.rs) * .9 + Math.sin(S.t * 7.7 + S.rs * 1.7) * .5) * .07 * (flat ? .35 : 1) * (1 + .5 * side + blind * .8 + .35 * pr) * lerp(1.15, .65, rb);
    let a = touch ? w2 * (S.ly - stand - S.psh) + hum : 0; if (flat && Math.abs(S.ly - hold) < R.r && alx < .72) a = clamp(a, ac - 1.2, ac + 1.2);
    S.lyv += a * dt - sp * bend; S.ly += S.lyv * dt; const off = S.ly - hold - stand; S.bal = off / LEAN; S.balV = (S.lyv - (round ? lead0 * FALL : 0)) / LEAN;
    // Contact stays where you landed or placed it: no magnetic pull back to centre
    const k = smooth(.25, .55, Math.abs(lf));
    if (k < .99) {
      const slipRL = S.ly - hold - S.rl * way, excess = Math.abs(slipRL) > .09 ? slipRL - Math.sign(slipRL) * .09 : 0;
      S.bv += (excess * 14 - S.bv * 7) * dt; S.rl += S.bv * way * (1 - k) * dt;
      S.sup += (S.press * .56 - S.sup) * (1 - Math.exp(-8 * dt)) * (1 - k);
    }
    if (k > 0) {
      const m = (flat ? S.rl - clamp(S.rl, -R.r, R.r) : S.rl) * (1 - Math.exp(-14 * k * dt)), u = -m / (Math.sign(lf) * Math.max(.25, Math.abs(lf))), al = u * (S.f.x * S.rt.x + S.f.z * S.rt.z);
      S.rl -= m; S.sup = clamp(S.sup + u, -.72, .72); S.rs += al; S.lx -= al * way;
      if (Math.abs(off) > .20) S.sup = clamp(S.sup - Math.sign(off) * smooth(.20, .42, Math.abs(off)) * .65 * way / (Math.sign(lf) * Math.max(.35, Math.abs(lf))) * k * dt, -.72, .72);
    }
    // Along the rail: straight on it the board is a long foot, across it only as wide as it is, and the front edge digs in when the weight gets over it
    const bite = side * smooth(.09, .15, S.lx), mu = su.mu * wax + su.bite * bite, front = Math.min(.42, (see > 0 ? .13 : .105) / Math.max(.05, side)), back = Math.min(.42, (see > 0 ? .105 : .125) / Math.max(.05, side)), pull = mu * .95 * (touch ? 1 : 0), room = HIP * 1.3 * (1 - .5 * blind);
    const next = R.pts.length > 2 ? clamp((S.rt.y - railAt(R, S.rs + way * sp * .22).ty) * way * S.leg, -.13, .13) * lerp(.55, 1, rb) : 0; // and whoever sees that coming leans into it
    const wx = clamp(pull * .3 + FEEL * (S.lx + S.lxv / 3.6 - next + pull * .7) /* leaning back a little against the friction */, -(back + room), front + room); S.pfx += (wx - S.pfx) * (1 - Math.exp(-dt / lerp(.055, .10, blind))); if (touch) S.lxv += 13 * (S.lx + pull - S.pfx) * dt + side * hum * .5 * dt; S.lx += S.lxv * dt;
    S.rv += (-G * S.rt.y - way * (touch ? mu * G * clamp(S.load, .3, 3) : 0) - .5 * airDensity(S.p.y, tempOf(S.ter)) * lerp(.50, .75, side * side) * S.rv * sp / MASS) * dt; /* across the rail he goes chest first */ S.edge = damp(S.edge, 0, 12, dt);
    return clamp((flat && Math.abs(S.ly - hold) < R.r ? S.turnG * smooth(.6, 2, Math.abs(S.turnG)) : clamp(a, -2.4, 2.4) + S.turnG) / G, -.7, .7);
  }
  // how hard the base can hold against turning, N m: two feet along the rail grip on a longer lever than one line of steel under the middle
  railGrip() { return lerp(11, 4.5, Math.abs(Math.sin(this.ryw))) * ({ bar: 1.2, box: 1.5, wood: 2, log: 2 }[this.rail.kind] || 1) * 1.35; }
  restAim() { return this.ryw; }
  wayOut(z = this.ryw + this.twist * .25) { const k = this.home + Math.round((z - this.home) / (2 * Math.PI)) * 2 * Math.PI; return Math.abs(z - k) < 1.95 ? k : Math.round(z / Math.PI) * Math.PI; } // the foot you came with goes first again, unless you are past the point of no return
  railName(y) { // facing uphill is a frontside boardslide, facing downhill a backside one; if the tail/nose crossed the rail it is a lipslide or blunt
    const a = Math.abs(wrap(y * 2) / 2) / DEG, up = Math.sin(y) > 0 === this.setup.goofy, pr = this.press * this.sw, at = this.sup * this.sw;
    if (a < 32) return pr > .45 || at > .34 ? 'Nose Press' : pr < -.45 || at < -.34 ? 'Tail Press' : '50-50';
    const from = this.railFrom || (up ? 1 : -1), side = from > 0 ? 'Frontside ' : 'Backside ', lip = from > 0 !== up;
    if (Math.abs(at) > .36) { const blunt = lip || Math.abs(at) > .46 && at * pr > .2; return side + (at > 0 ? (blunt ? 'Noseblunt' : 'Noseslide') : (blunt ? 'Tailblunt' : 'Tailslide')); }
    return side + (lip ? 'Lipslide' : 'Boardslide');
  }

  collide() {
    const S = this, T = S.ter, p = S.p, H = S.hard ||= []; if (--S.look > 0 && Math.abs(p.x - S.hx) + Math.abs(p.z - S.hz) < .9); else { S.look = 90; S.hx = p.x; S.hz = p.z; solids(T, p.x, p.z, 2.7, H); }
    if (H.length) S.bump(H); if (S.mode === 'bail') return; if (S.shy > 0) { S.shy -= DT; if (S.push && S.mode === 'ground') { const d = wrap(S.shyA - Math.atan2(S.f.x, -S.f.z)); S.f.applyAxisAngle(S.u, -clamp(d * 4, -2.4, 2.4) * DT); S.basis(); } }
    if (T.region) return; const X = HALF_X + LAST, Z = HALF_Z + LAST; if (Math.abs(p.x) > X && S.v.x * p.x > 0) S.v.x *= .9; if (Math.abs(p.z) > Z && S.v.z * p.z > 0) S.v.z *= .9; /* the ground goes on, and long before this somebody has come for you */
  }
  // pushing along with one foot out and up against something: turn the board along it, to the side it already points to, and get past
  along(nx, nz, side) {
    const S = this, w = S.sw, gx = S.f.x * w, gz = S.f.z * w, k = gz * nx - gx * nz, q = Math.hypot(nx, nz), lx = Math.abs(S.shyX) > .3 ? S.shyX : 0; if (!S.push || S.speed > 2.5 || q < .45 || gx * nx + gz * nz > .1 * q) return;
    if (S.shy <= 0 || S.t - S.shyT > 4) { S.shyT = S.t; S.shyS = lx && Math.abs(k) < .4 ? -Math.sign(lx) : Math.abs(k) > .12 ? Math.sign(k) : Math.sign(side) || 1; } /* one way round for a moment, then look again */ const s = S.shyS, o = .25 + .6 * Math.min(1.5, S.t - S.shyT); /* still up against it after a moment: further away from it, or it goes round and round a post */ S.shyA = Math.atan2((-nz * s + nx * o) * w, -(nx * s + nz * o) * w); S.shy = .8;
  }
  // Solid things and the rider's own body: board, shins, thighs, trunk, head and arms, each a rod with a thickness. A knock pushes that part away and turns the rest round it; too hard a knock and you are down.
  // What the base of the board does on steel is not decided here but in meet and checkRail.
  bump(H) {
    const S = this, { p, c, f, r, v } = S, toe = S.setup.goofy ? -1 : 1, air = S.mode === 'air', k = clamp((S.leg - LOW) / (TALL - LOW)), ax = (c.x - p.x) / S.leg, ay = (c.y - p.y) / S.leg, az = (c.z - p.z) / S.leg, fold = (1 - k) * .30 * toe, up = .30 + .16 * k;
    const at = (o, a, b, d) => { o[0] = p.x + ax * a + f.x * b + r.x * d; o[1] = p.y + ay * a + f.y * b + r.y * d; o[2] = p.z + az * a + f.z * b + r.z * d; return o; }, L = S.leg, hip = L - .10, kn = L * .52, out = (1 - k) * .28 * toe;
    for (const [i, [part, limit, lin, th]] of LIMBS.entries()) {
      const s = i & 1 ? -1 : 1; if (i === 0) { at(_A, .05, -.70, 0); at(_B, .05, .70, 0); } else if (part === 'shin') { at(_A, .20, s * .27, 0); at(_B, kn, s * .24, out); } else if (part === 'thigh') { at(_A, kn, s * .24, out); at(_B, hip, s * .09, 0); } else if (part === 'trunk') { at(_A, hip, 0, 0); at(_B, L + up, 0, fold); } else if (part === 'head') { at(_A, L + up + .16, .02, fold * 1.3); at(_B, L + up + .22, .03, fold * 1.4); } else { at(_A, L + up - .05, s * .20, fold); at(_B, L + up - .30, s * .50, fold + .1 * toe); }
      const ux = _B[0] - _A[0], uy = _B[1] - _A[1], uz = _B[2] - _A[2];
      for (const q of H) {
        if ((p.x - q.mx) ** 2 + (p.z - q.mz) ** 2 > (q.far + 1.9) ** 2) continue; const rail = isRail(q) || !!q.R, top = rail && !q.leg && !(q.end && q.k === 'post'); if (rail && (S.mode === 'rail' && q.R === S.rail || S.railCd > 0) || i === 0 && top || !sweeps(_A[0], _A[1], _A[2], ux, uy, uz, th, q, v.x * DT, v.y * DT, v.z * DT)) continue;
        const nx = HIT.x, ny = HIT.y, nz = HIT.z, deep = HIT.pen, x = _A[0] + ux * HIT.s, y = _A[1] + uy * HIT.s, z = _A[2] + uz * HIT.s, ox = x - (air ? c.x : p.x), oy = y - (air ? c.y : p.y), oz = z - (air ? c.z : p.z), w = air ? S.w : _d.copy(S.u).multiplyScalar(S.yawRate);
        const into = -((v.x + w.y * oz - w.z * oy) * nx + (v.y + w.z * ox - w.x * oz) * ny + (v.z + w.x * oy - w.y * ox) * nz);
        if (into > limit) return S.bail(q.R?.full ? 'Hit a ' + q.R.full : q.R ? q.end || HIT.t * q.R.len < .4 && part === 'shin' && Math.abs(v.x * q.vx + v.z * q.vz) > .8 * Math.hypot(v.x, v.z) * Math.hypot(q.vx, q.vz) ? 'Hit the end of the rail' : 'Clipped the rail' : { tree: 'Tree', net: 'Hit the fence', tower: 'Hit a lift tower', house: S.ter.spec?.street ? 'Hit a building' : 'Hit a hut', ice: 'Hit an iceberg' }[q.k] || 'Hit a post', undefined, q.k === 'tree' ? q : null, into);
        const e = Math.min(deep, .02); p.x += nx * e; p.z += nz * e; if (air) { p.y += ny * e; c.x += nx * e; c.y += ny * e; c.z += nz * e; } if (into <= 0) continue; if (!air) S.along(nx, nz, ox * f.z - oz * f.x);
        const J = into * lin * (q.k === 'net' ? .7 : 1.2), hl = Math.hypot(nx, nz) || 1; v.x += nx * J; v.z += nz * J; if (air) { v.y += ny * J; S.L.add(_c.set(oy * nz - oz * ny, oz * nx - ox * nz, ox * ny - oy * nx).multiplyScalar(into * .9)); }
        else { const h = clamp((y - p.y) / S.leg, 0, 1.6) - .5, b = into * h * 1.1; S.lfv += (nx * f.x + nz * f.z) / hl * b; S.lrv += (nx * r.x + nz * r.z) / hl * b; S.yawRate = clamp(S.yawRate + (oz * nx - ox * nz) * into * (part === 'arm' ? 1.0 : .7), -6, 6); }
        if (into > .4) { S.sketch = Math.max(S.sketch, .2 + into * .12); if (q.k === 'net') S.emit('slap', { v: 1 + into }); else S.emit('clank', { v: 1 + into * lin, kind: q.k === 'tree' ? 'log' : q.R ? q.R.kind : 'wood', dx: nx / hl, dz: nz / hl, tree: q.k === 'tree' ? q : null, into }); }
      }
    }
  }
  bail(why, res, tree, into) { // what the body was doing goes on: turning with the board, and tipping over the feet if there was something under them
    if (why === 'Clipped the rail' && this.t - (this.slipT ?? -9) < 1.5) why = 'Tipped off the rail'; // the steel only finished what the balance had begun
    const S = this, m = S.mode; if (m === 'bail') return;
    if (m === 'ground') S.w.crossVectors(S.u, _a.copy(S.f).multiplyScalar(S.lfv).addScaledVector(S.r, S.lrv)).addScaledVector(S.u, S.yawRate); else if (m === 'rail') { const way = Math.sign(S.rv || 1), k = way / S.leg; _a.copy(S.rt).multiplyScalar(S.lxv * k); _a.x += S.latx * (S.lyv - S.bv) * k; _a.z += S.latz * (S.lyv - S.bv) * k; S.w.crossVectors(UP, _a).addScaledVector(UP, S.yawRate); }
    S.fell = m; S.why = why; S.mode = 'bail'; S.emit('bail', { why, res, impact: S.v.length(), tree, into });
  }
}

function nearRail(R, p) {
  let best = 2.2, o = null;
  for (let i = 0; i < R.pts.length - 1; i++) {
    const a = R.pts[i], b = R.pts[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], t = clamp(((p.x - a[0]) * dx + (p.z - a[2]) * dz) / (dx * dx + dz * dz || 1e-6)), x = a[0] + dx * t, z = a[2] + dz * t, d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < best) { best = d; const len = R.S[i + 1] - R.S[i]; o = { s: R.S[i] + t * len, y: a[1] + (b[1] - a[1]) * t, tx: dx / len, ty: (b[1] - a[1]) / len, tz: dz / len, x, z }; }
  }
  if (o) o.d = ((p.x - o.x) * -o.tz + (p.z - o.z) * o.tx) / (Math.hypot(o.tx, o.tz) || 1); return o;
}
// how hard a bend a little way on will push sideways at speed v, m/s2, + to the right of the rail. Nobody leans further than a good half g
const bentBy = R => R.pts.length > 5 ? R.len / (R.pts.length - 1) / 2 : 0; // a bent tube is drawn as a row of straight pieces. Measured over the length of one piece it bends evenly, with no corners to trip on
// Coming round bends without falling over, seen from the rail: how far beside it the weight belongs, m, + to the right of where you are going, and where it has to be heading. In a long bend both are simply where it leans at rest. Through an S the rail
// swings to and fro under a rider who hardly moves, so it is much less (the bounded path of an inverted pendulum and of its capture point: Englsberger et al. 2011). Looks as far ahead and back as it takes to fall. Past its ends a bend is taken to go on
// as it was: nothing asks you to stand up before the end but your own eyes
const LEANTO = { y: 0, to: 0 }, leanAt = (R, s, v, o = {}) => {
  o.y = o.to = 0; const l = bentBy(R); if (!l) return o; const L = R.len, at = q => { const a = railAt(R, q - l), b = railAt(R, q + l); return Math.atan2(b.x - a.x, a.z - b.z); }, a = at(l), b = at(L - l), a1 = wrap(at(3 * l) - a) / (2 * l), b1 = wrap(b - at(L - 3 * l)) / (2 * l);
  const h = q => q < l ? a + (q - l) * a1 : q > L - l ? b + (q - L + l) * b1 : at(q), h0 = h(s); let on = 0, back = 0, see = 0;
  for (let k = 1; k < 12; k++) { const e = Math.exp(-FALL * k * .1), q = s + v * k * .1, d = wrap(h(q) - h0); on += e * d; see += e * (q > L - l ? wrap(b - h0) : q < l && v < 0 ? wrap(a - h0) : d); back += e * wrap(h0 - h(s - v * k * .1)); }
  const m = Math.abs(v) * .1143; o.to = clamp(see * m, -.68, .68); o.y = clamp((on + back) * m / 2, -.68, .68); return o;
};
// The top of what a rail is made of, seen from straight above a point: how high it is there, or -Infinity where none of it is under that point. A box is flat from edge to edge, a tube or a trunk is round
export function railTop(R, x, z) {
  let best = 1e9, y = -Infinity; const n = R.pts.length - 1, flat = !!FLAT[R.kind], rr = R.r * R.r;
  for (let i = 0; i < n; i++) {
    const a = R.pts[i], b = R.pts[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], t0 = ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1e-6), t = clamp(t0), ex = x - a[0] - dx * t, ez = z - a[2] - dz * t, d = ex * ex + ez * ez; if (d >= best) continue;
    best = d; y = d > rr || i === 0 && t0 < 0 || i === n - 1 && t0 > 1 ? -Infinity : a[1] + (b[1] - a[1]) * t - (flat ? 0 : R.r - Math.sqrt(rr - d));
  }
  return y;
}
export function railAt(R, s) {
  let i = 0; while (i < R.pts.length - 2 && s > R.S[i + 1]) i++; const a = R.pts[i], b = R.pts[i + 1], len = R.S[i + 1] - R.S[i] || 1e-6, t = (s - R.S[i]) / len;
  return { x: lerp(a[0], b[0], t), y: lerp(a[1], b[1], t), z: lerp(a[2], b[2], t), tx: (b[0] - a[0]) / len, ty: (b[1] - a[1]) / len, tz: (b[2] - a[2]) / len };
}
// Where to get up after a fall: near where you lie, and somewhere you can ride away from. A stand-in rides off first with nobody at the controls; if they fall within two seconds the spot is no good.
let ghost = null;
const NONE = { lx: 0, ly: 0, rx: 0, ry: 0, rt: 0, lt: 0 }, ROUND = [[0, 0], [2.5, 0], [-2.5, 0], [0, -4], [5, 0], [-5, 0], [6, 7], [-6, 7], [0, 12], [11, 0], [-11, 0], [0, -14], [17, 6], [-17, 6], [0, 20]], ELBOW = 2, NEAR = [];
export const rollIn = R => { const d = -R.f.y, st = smooth(.82, .68, R.n.y), al = d / Math.max(.05, Math.sqrt(1 - R.n.y * R.n.y)); R.v.copy(R.f).multiplyScalar(d > .02 ? clamp(2.6 + 9 * d, 2.6, 6) * (1 - .7 * st) * smooth(.05, .5, al) * smooth(1, 11, openWay(R.ter, R.p.x, R.p.z, Math.atan2(R.f.x, -R.f.z), 12)) : 0); /* nobody rolls off toward an edge */ if (st > 0 && al < .7) R.camF.set(R.n.x, 0, R.n.z).normalize().multiplyScalar(1.3).add(_c.set(R.f.x, 0, R.f.z).normalize()).normalize(); }; // standing across a steep face you see where it goes down
// how much room there is beside somebody riding here: the nearest rail, trunk, hut or post, or snow and rock standing up like a wall, m
const roomAt = (T, p, r) => { let m = ELBOW; for (const q of solids(T, p.x, p.z, ELBOW, NEAR)) m = Math.min(m, footprintDistance(q, p.x, p.z)); for (const d of [-1.6, -.8, .8, 1.6]) if (T.height(p.x + r.x * d, p.z + r.z * d) - p.y - r.y * d > .55 || T.hit?.d.rock) m = Math.min(m, Math.abs(d)); return m; };
export function safeSpot(T, x, z, assist, secs = 2) {
  ghost ||= new Rider(T); ghost.ter = T; ghost.assist = assist || ASSIST.standard; let best = null, bt = -9, ok = 0; const in1 = Math.sign((T.pathX[clamp(z + (T.iz ?? HALF_Z) | 0, 0, 2047)] || 0) - x) || 1; // back toward the middle of the run first
  for (const [a, b] of ROUND) {
    const q = T.clearSpot(x + a * in1, z + b, .5, true); if (best && Math.hypot(best.x - q.x, best.z - q.z) < 1) continue; ghost.reset(q.x, q.z, wayOff(T, q.x, q.z)); rollIn(ghost); const go = ghost.v.length() > 1; let t = 0, room = ELBOW, k = 0; for (; t < secs && ghost.mode !== 'bail'; t += 1 / 120) { ghost.sub(NONE, 1 / 120); if (k++ % 12 === 0) { ghost.events.length = 0; room = Math.min(room, roomAt(T, ghost.p, ghost.r) + t * .4); } } // what is a little way off can still be steered round
    const shut = go && ghost.mode !== 'bail' && ghost.speed < .8; if (shut) t *= .9; /* rolled up against something and stood there */ const free = ghost.mode !== 'bail' && !shut; if (free) ok++; t -= .5 * (ELBOW - room); if (t > bt) { best = q; bt = t; } if (free && (room >= ELBOW - .1 || ok > 2)) break;
  }
  return best;
}
