// Hardware: what is bolted, clipped or stuck to the board. It becomes part of
// the board's own mesh and bends with it. In a binding x points to the toes,
// y up from the topsheet and z away from the middle of the board.
import { Vector3 } from 'three';
import { lerp, smooth } from '../util.js';
import { box, lathe, ball, sweep, tube, band, ring, plate, rounded, slab, v3 } from './forms.js';
import { M, Shell, actionCam } from './extras.js';

// Parts of the board, see BOARD.frag. Up to 20 they come from gear.py.
export const R = { plastic: 10, foam: 11, metal: 12, back: 13, pad: 14, steel: 15, dyed: 20, rubber: 21, stomp: 22, body: 23, glass: 24, lamp: 25, coil: 26, web: 27, extra: 28, screen: 29 };
const V = (x, y, z) => new Vector3(x, y, z);

// Highbacks are cast again from the one in the file: its outline and lean stay,
// while its wall gets openings with proper edges, or a wing.
function highback(B, type) {
  const P = B.shape('base'), U = B.shape('uv'), Q = B.quads, keep = i => B.mat[i] === R.back, wall = new Shell(P, Q, keep), nu = 48, nv = 60, x0 = -.075, dir = a => [-Math.cos(a), 0, Math.sin(a)];
  const at = (y, a) => wall.cast([x0, y, 0], dir(a)), rows = [], top = .3005, foot = .0720;
  const edgeAt = (y, d) => { let lo = 0, hi = 1.6; for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2; at(y, d * m) ? lo = m : hi = m; } return lo; };
  for (let j = 0; j <= nv; j++) { const y = lerp(foot, top, j / nv); rows.push(at(y, -.05) ? { y, l: edgeAt(y, -1), h: edgeAt(y, 1) } : { ...rows.at(-1), y }); }
  let wide = rows; for (let k = 0; k < 3; k++) wide = wide.map((r, j) => { const a = wide[Math.max(0, j - 1)], b = wide[Math.min(nv, j + 1)], f = c => Math.min(rows[j][c] * .99, (a[c] + 2 * r[c] + b[c]) / 4); return { y: r.y, l: f('l'), h: f('h') }; });
  // Openings: columns, rows, and the sides they are on. Their corners are rounded by moving the net.
  const holes = type === 1 ? [[7, 19, 13, 25], [29, 41, 13, 25], [7, 19, 29, 41], [29, 41, 29, 41], [9, 20, 45, 54], [28, 39, 45, 54]] : [[10, 19, 40, 52], [29, 38, 40, 52]];
  const open = grow => (i, j) => { let u = i, v = j; for (const [a, b, c, d] of holes) { const mu = (a + b) / 2, mv = (c + d) / 2, x = (i - mu) / ((b - a) / 2), y = (j - mv) / ((d - c) / 2), r = Math.max(Math.abs(x), Math.abs(y)); if (r > 1.9 || r < 1e-6) continue; const n = Math.pow(Math.abs(x / r) ** 3.4 + Math.abs(y / r) ** 3.4, -1 / 3.4), k = r <= 1 ? 1 : smooth(1.9, 1, r); u += (i - mu) * (n * grow - 1) * k; v += (j - mv) * (n * grow - 1) * k; } return [u, v]; };
  const wing = (u, y) => type === 2 ? .034 * smooth(.62, 1, u) * smooth(.120, .185, y) * smooth(.296, .235, y) : 0;
  const point = (grow, off) => (s, t) => { // on the outer wall, off metres inwards
    const [i, j] = open(grow)(s * nu, t * nv), v = Math.min(nv, Math.max(0, j)), k = Math.min(nv - 1, Math.floor(v)), y = lerp(wide[k].y, wide[k + 1].y, v - k), a = lerp(-lerp(wide[k].l, wide[k + 1].l, v - k), lerp(wide[k].h, wide[k + 1].h, v - k), i / nu), h = at(y, a) || at(y, a * .96) || at(y, a * .9) || at(y - .003, a * .9), w = wing(i / nu, y);
    const p = h.p.clone(); p.y = y; const f = V(p.x + .058, 0, p.z).normalize(); if (w) { p.x += w; p.z += w * .22 - 2.2 * w * w; f.lerp(V(-.25, 0, 1).normalize(), smooth(0, .020, w)).normalize(); } if (type === 2 && off < .002) p.addScaledVector(f, .0016 * Math.exp(-(((Math.abs(2 * i / nu - 1) - .88) / .05) ** 2)));
    p.addScaledVector(f, -off); let u = 0, q = 0; h.v.forEach((n, c) => { u += U[n * 3] * h.w[c]; q += U[n * 3 + 1] * h.w[c]; }); p.uv = [u, q]; return p;
  };
  const inside = (i, j) => holes.some(([a, b, c, d]) => i >= a && i < b && j >= c && j < d), shell = (grow, o, n, hole) => { const uv = [], put = f => (s, t) => { const p = f(s, t); uv.push([...p.uv, 0]); return [p.x, p.y, p.z]; }, got = slab(nu, nv, put(point(grow, o)), put(point(grow, n)), { hole }); const c = (nu + 1) * (nv + 1); got.skin.mark((x, y, z, i) => uv[i] || [0, 0, 0]); got.lining.mark((x, y, z, i) => uv[c + i] || [0, 0, 0]); got.wall.mark(() => [9, 9, 0]); return got; };
  const out = [], hull = shell(1, 0, .0046, inside); for (const f of [hull.skin, hull.lining, hull.wall]) out.push([f, R.back]);
  const edge = (i, j) => inside(i, j) || i < 4 || i >= nu - 4 || j < 5 || j >= nv - 3, pad = shell(1.10, .0044, .0098, edge); for (const f of [pad.skin, pad.lining, pad.wall]) out.push([f, R.pad]);
  if (type === 2) { // a rubber lip along the wing
    const lip = Array.from({ length: 31 }, (_, i) => { const p = point(1, .0023)(1, lerp(.24, .95, i / 30)); return [p.x, p.y, p.z]; }); out.push([tube(lip, .0034, { sides: 8, per: 1 }), R.rubber]);
  }
  return out;
}

// No straps: two jaws at the ball of the foot, a hook behind the heel and one lever for both.
function stepIn() {
  const out = [], jaw = [[.0765, .012], [.0765, .050], [.0735, .0585], [.0665, .0610], [.0600, .0590], [.0585, .0545], [.0625, .0525], [.0665, .0500], [.0680, .0440], [.0680, .012]];
  for (const s of [-1, 1]) {
    out.push([plate(jaw.map(([z, y]) => [z, y]), .046, .0022).turn(0, -Math.PI / 2).each((x, y, z) => [x + .058, y, s * z]).outward(), R.dyed]);
    for (const x of [.040, .076]) out.push([plate(jaw.map(([z, y]) => [z + .0022, y + (y > .02 ? .0020 : 0)]), .0056, .0016).turn(0, -Math.PI / 2).each((a, y, z) => [a + x, y, s * z]).outward(), R.plastic]);
    out.push([lathe([[0, 0], [.0034, 0], [.0034, .056], [0, .056]], 14).aim([1, 0, 0], [.030, .0555, s * .0668]), R.metal]);
    for (const x of [.030, .086]) out.push([lathe([[.0060, 0], [.0060, .0022], [.0046, .0034], [0, .0034]], 6).aim([x > .05 ? 1 : -1, 0, 0], [x, .0555, s * .0668]), R.steel]);
    out.push([box(.030, .0030, .0085, .0012).move(.058, .0610, s * .0670), R.rubber]);
    out.push([plate([[-.150, .046], [-.118, .040], [-.096, .046], [-.092, .066], [-.112, .088], [-.142, .092], [-.158, .078]], .0070, .0020).move(0, 0, s * .0590), R.dyed], [lathe([[.0085, 0], [.0085, .0030], [.0066, .0044], [0, .0044]], 24).aim([0, 0, s], [-.122, .067, s * .0622]), R.metal], [lathe([[.0032, 0], [0, 0]], 6).aim([0, 0, s], [-.122, .067, s * .0668]), R.rubber]);
  }
  // heel hook, a steel yoke that swings over the ledge of the boot
  out.push([sweep([[-.122, .067, -.0565], [-.136, .080, -.0520], [-.1500, .0880, -.0360], [-.1560, .0900, 0], [-.1500, .0880, .0360], [-.136, .080, .0520], [-.122, .067, .0565]], ring(.0031, 10), { steps: 40, out: [0, 1, 0] }), R.metal], [box(.012, .0135, .034, .003).move(-.1550, .0885, 0), R.dyed]);
  // lever on the outside, with its cable along the rail
  const arm = [[-.022, .0385, .0795], [-.030, .0480, .0830], [-.046, .0640, .0850], [-.064, .0850, .0845], [-.071, .1010, .0830]]; out.push([sweep(arm, t => { const w = .016 - .003 * Math.sin(Math.PI * t); return band(w, .0052, .0020); }, { steps: 30, out: [0, 0, 1] }), R.dyed], [box(.019, .017, .0085, .0030, 3).turn(0, 0, .38).move(-.0712, .1025, .0830), R.rubber]);
  for (let i = 0; i < 4; i++) out.push([box(.0150, .0014, .0014, .0004, 1).turn(0, 0, .38).move(-.0695 - i * .0016, .0975 + i * .0036, .0875), R.rubber]);
  out.push([lathe([[.0100, -.006], [.0100, .0060], [.0080, .0076], [.0050, .0076], [.0046, .0066], [0, .0066]], 28).aim([0, 0, 1], [-.022, .0385, .0790]), R.steel], [box(.030, .018, .010, .0030).move(-.016, .0305, .0725), R.plastic]);
  out.push([tube([[-.010, .036, .0800], [.008, .0330, .0815], [.024, .0350, .0800], [.031, .0400, .0775]], .0021, { sides: 8 }), R.rubber], [tube([[-.032, .035, .0800], [-.060, .0290, .0790], [-.090, .0360, .0755], [-.112, .0560, .0690]], .0021, { sides: 8 }), R.rubber]); return out;
}

// A coiled leash from the rail to a snap hook on the ankle screw of the front binding.
function leash() {
  const way = [[.082, .0215, -.0735], [.070, .0170, -.0880], [.030, .0115, -.1040], [-.030, .0115, -.1060], [-.078, .0190, -.0940], [-.098, .0400, -.0815]].map(v3), n = 420, turns = 30, C = t => { const f = t * (way.length - 1), k = Math.min(way.length - 2, Math.floor(f)), s = f - k, p = i => way[Math.min(way.length - 1, Math.max(0, i))], [a, b, c, d] = [p(k - 1), p(k), p(k + 1), p(k + 2)]; return b.clone().multiplyScalar(2).addScaledVector(c.clone().sub(a), s).add(a.clone().multiplyScalar(2).addScaledVector(b, -5).addScaledVector(c, 4).sub(d).multiplyScalar(s * s)).add(b.clone().multiplyScalar(3).sub(a).addScaledVector(c, -3).add(d).multiplyScalar(s ** 3)).multiplyScalar(.5); }, line = [];
  for (let i = 0; i <= n; i++) { const t = i / n, p = C(t), T = C(Math.min(1, t + .004)).sub(C(Math.max(0, t - .004))).normalize(), A = V(0, 1, 0).addScaledVector(T, -T.y).normalize(), B = V(0, 0, 0).crossVectors(T, A), r = .0066 * smooth(0, .06, t) * smooth(1, .94, t), a = t * turns * Math.PI * 2; line.push(p.addScaledVector(A, r * Math.cos(a) + r * .35).addScaledVector(B, r * Math.sin(a))); }
  const e = way.at(-1), o = [[sweep(line, ring(.0017, 7)), R.coil]];
  o.push([sweep([[.082, .0225, -.0735], [.086, .0290, -.0700], [.089, .0240, -.0610], [.088, .0120, -.0590], [.084, .0130, -.0710]], band(.010, .0018, .0007), { closed: true, steps: 40, out: (t, i, p) => [0, p.y - .020, p.z + .066] }), R.web], [lathe([[.0036, -.006], [.0046, -.004], [.0046, .004], [.0036, .006], [0, .006]], 14).aim([-.5, -.2, -.8], [.079, .0205, -.0775]), R.metal]);
  o.push([lathe([[.0036, -.005], [.0048, -.003], [.0048, .003], [.0030, .005], [0, .005]], 16).aim([-.1, .8, .5], [e.x, e.y + .003, e.z + .0015]), R.metal], [sweep([[0, 0], [.0062, .0050], [.0070, .0150], [.0040, .0235], [-.0030, .0245], [-.0066, .0170], [-.0060, .0060]].map(([a, b]) => [e.x + a, e.y + .008 + b * .86, e.z + .0040 + b * .55]), ring(.0016, 8), { closed: true, steps: 44, out: [0, -.5, .86] }), R.metal], [box(.0030, .0090, .0034, .001).move(e.x - .0072, e.y + .017, e.z + .0095), R.steel]); return o;
}

// Stuck to the topsheet beside the back foot, as tall as real ones: 3 to 6 mm.
function stomp(type) {
  const flat = (outline, h, b = .0012) => plate(outline, h, b).turn(-Math.PI / 2).move(0, h / 2, 0), o = [];
  if (type === 1) for (let i = 0; i < 5; i++) { const w = .054, t = .0088, d = .017, z = (i - 2) * .0150; o.push([flat([[-w, -d / 2 - t / 2], [0, d / 2 - t / 2], [w, -d / 2 - t / 2], [w, -d / 2 + t / 2], [0, d / 2 + t / 2], [-w, -d / 2 + t / 2]], .0046).move(0, 0, z), R.stomp]); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const x = s * (.010 + k * .0115), y = d / 2 - d * Math.abs(x) / w; o.push([box(.0032, .0014, .0052, .0005, 1).turn(0, -s * .31).move(x, .0050, z - y), R.stomp]); } }
  if (type === 2) for (const [n, z] of [[4, -.0285], [5, -.0095], [4, .0095], [5, .0285]]) for (let i = 0; i < n; i++) o.push([lathe([[.0082, 0], [.0082, .0016], [.0072, .0034], [.0056, .0042], [.0050, .0036], [.0026, .0036], [.0020, .0044], [0, .0046]], 24).move((i - (n - 1) / 2) * .0205, 0, z), R.stomp]);
  if (type === 3) { const blob = (w, h, a, x, z, k = 0) => flat(Array.from({ length: 28 }, (_, i) => { const t = i / 28 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [w * c * (1 - k * .16 * s), h * (s - k * .30 * (s < 0 ? Math.cos(3 * t) * 0 + (1 - c * c) * .45 * (Math.abs(c) < .45 ? 1 - Math.abs(c) / .45 : 0) * -1 : 0))]; }), .0052, .0018).turn(0, a).move(x, 0, z);
    o.push([blob(.0270, .0205, 0, 0, .0150, 1), R.stomp]); for (const [x, z, a] of [[-.0330, -.0075, .42], [-.0125, -.0215, .12], [.0125, -.0215, -.12], [.0330, -.0075, -.42]]) o.push([blob(.0092, .0130, a, x, z), R.stomp]); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; o.push([ball(.0021, 10, 6).move(i ? .0125 * Math.cos(a) : 0, .0048, .0160 + (i ? .0085 * Math.sin(a) : 0)), R.stomp]); } }
  return o;
}
const CAM = { [M.foam]: R.foam, [M.plastic]: R.body, [M.dyed]: R.extra, [M.dark]: R.steel, [M.rubber]: R.rubber, [M.metal]: R.metal, [M.glass]: R.glass, [M.screen]: R.screen, [M.lamp]: R.lamp };
const noseCam = () => actionCam(.30).map(([f, m]) => [f.move(0, 0, -.520), CAM[m] ?? R.body]);

// What stays of the packed binding, and what is added to it
const made = new Map(), strapped = (m, P, i) => m >= 17 && m <= 19 || (m === 15 || m === 16) && P[i * 3] > -.05 && P[i * 3 + 1] > .056;
export function bindingParts(B, kit, front) {
  const once = (k, f) => made.get(k) || (made.set(k, f()), made.get(k)), P = B.shape('base'), gone = i => kit.bind === 1 && strapped(B.mat[i], P, i) || kit.back > 0 && (B.mat[i] === R.back || B.mat[i] === R.pad);
  return { gone, add: [...(kit.back ? once('back' + kit.back, () => highback(B, kit.back)) : []), ...(kit.bind ? once('step', stepIn) : []), ...(front && kit.leash ? once('leash', leash) : [])] };
}
export const boardParts = kit => [...(kit.stomp && kit.stomp < 4 ? stomp(kit.stomp).map(([f, k]) => [f.move(0, 0, .105), k]) : []), ...(kit.nose ? noseCam() : [])];

// Area-weighted normals, kept with the form
export function normalsOf(f) {
  if (f.nor) return f.nor; const N = new Float32Array(f.p.length), p = f.p; for (const q of f.f) for (let t = 0; t < q.length - 2; t++) { const a = q[0] * 3, b = q[t + 1] * 3, c = q[t + 2] * 3, ux = p[b] - p[a], uy = p[b+1] - p[a+1], uz = p[b+2] - p[a+2], vx = p[c] - p[a], vy = p[c+1] - p[a+1], vz = p[c+2] - p[a+2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const i of [a, b, c]) for (let k = 0; k < 3; k++) N[i + k] += n[k]; }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i+1], N[i+2]) || 1; N[i] /= l; N[i+1] /= l; N[i+2] /= l; } return f.nor = N;
}
