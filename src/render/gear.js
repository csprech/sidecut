// Dress the packed rider once, before rigging. All hardware joins the existing
// meshes, so extra detail costs no draw calls, even for another rider in a room.
import * as T from 'three';
import { BI } from '../skeleton.js';
import { smooth } from '../util.js';
import { Shell } from './extras.js';
import { box, lathe, lattice, tube } from './forms.js';

const up = new T.Vector3(0, 1, 0);
function turn(profile, axis, center, sides = 20) {
  const g = new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), sides);
  return g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, new T.Vector3(...axis).normalize())).translate(...center);
}

// Coordinates for boot trim are forward, up from the sole, outboard, as in
// tools/human/cut.py. Bindings use the same convention from the topsheet.
function detail(part, type, build) {
  const boot = type === 'boots', binding = type === 'binding';
  const local = binding ? 'uv' : boot ? 'L' : 'base';
  const P = [...part.shape('base')], L = [...part.shape(local)], Q = [...part.quads];
  const M = [...part.mat], A = [...part.ao.subarray(0, part.n)], I = [...part.wi], W = [...part.ww];
  function add(g, mat, mirror = boot || type === 'frame') {
    const p = g.attributes.position, ix = g.index?.array;
    for (const s of mirror ? [1, -1] : [1]) {
      const start = M.length, side = s > 0 ? 'L' : 'R';
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if (boot) {
          P.push(s * (.11697 + (x + .062) * .24737 + z * .96892), y - .022, -.01453 + (x + .062) * .96892 - z * .24737);
          const a = Math.min(1, Math.max(0, (y - .122) / .10));
          const weight = Math.round(255 * a * a * (3 - 2 * a));
          I.push(BI['foot' + side], BI['calf' + side], 0, 0);
          W.push(255 - weight, weight, 0, 0);
        } else {
          P.push(s * x, y, z);
          I.push(BI.head, 0, 0, 0);
          W.push(255, 0, 0, 0);
        }
        L.push(x, y, z);
        M.push(mat); A.push(boot ? 188 : 226);
      }
      const at = i => start + (ix ? ix[i] : i);
      for (let i = 0; i < (ix?.length ?? p.count); i += 3) {
        const flip = (s < 0) !== boot;
        const a = at(i), b = at(i + (flip ? 2 : 1)), c = at(i + (flip ? 1 : 2));
        Q.push(a, b, c, c);
      }
    }
    g.dispose();
  }
  build(add);
  part.made.base = new Float32Array(P);
  if (local !== 'base') part.made[local] = new Float32Array(L);
  part.wi = new Uint8Array(I); part.ww = new Uint8Array(W);
  part.ao = new Uint8Array(A); part.mat = new Uint8Array(M);
  part.quads = new Uint16Array(Q); part.n = part.n0 = M.length;
  part.nor = null;
}

function boots(add) { reels(add); lugs(add); }
function reels(add) {
  // Two knurled cable reels, with a recessed cap on a stepped boss.
  for (const [center, normal] of [[[-.044, .206, .050], [0, 0, 1]], [[.013, .224, 0], [1, -.14, 0]]]) {
    add(turn([[.019, -.008], [.019, .002], [.016, .005], [.013, .005], [.013, .007]], normal, center), 5);
    add(turn([[.013, .006], [.016, .007], [.016, .009], [.013, .009]], normal, center), 6);
    const dial = turn([[.014, .009], [.016, .011], [.016, .015], [.014, .017], [.011, .017], [.010, .015], [0, .015]], [0, 1, 0], [0, 0, 0], 36);
    const p = dial.attributes.position;
    for (let i = 0; i < p.count; i++) if ((Math.floor(i / 7) & 1) && i % 7 < 4) p.setXYZ(i, p.getX(i) * .93, p.getY(i), p.getZ(i) * .93);
    dial.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, new T.Vector3(...normal).normalize()));
    add(dial.translate(...center), 5);
  }
}
function lugs(add) {
  // Angled traction blocks break up the outsole silhouette, including the toe rocker.
  for (let i = 0; i < 15; i++) {
    const x = -.135 + .020 * i;
    const width = x > .06 ? .056 * Math.sqrt(1 - ((x - .06) / .11) ** 2.3) : .044 + .012 * (x + .135) / .195;
    const rock = .01 * Math.max(0, (x - .07) / .1) ** 2 + .003 * Math.max(0, (-.10 - x) / .05) ** 2;
    for (const s of [-1, 1]) {
      const z = s * (width - .006) - .010 * Math.min(1.3, Math.max(0, x / .13)) ** 2;
      add(new T.BoxGeometry(.013, .011, .022).rotateY(.22 * s).translate(x, rock + .004, z), i === 1 || i === 12 ? 6 : 5);
    }
  }
}

function frame(add, shield, lip) {
  // The packed lens is a single sheet. Carry its edge back into the frame
  // so there's no daylight under the shield at the temples or nose bridge.
  // parts.py lays out nine samples per lens spoke and five per lip section.
  const n = shield.length / 27, rim = i => new T.Vector3().fromArray(shield, ((i + n) % n * 9 + 8) * 3);
  const points = [], faces = [];
  for (let i = 0; i < n; i++) {
    const edge = rim(i), seat = new T.Vector3().fromArray(lip, (i * 5 + 3) * 3);
    const back = seat.clone().sub(edge), out = back.clone().cross(rim(i + 1).sub(rim(i - 1))).normalize();
    const bevel = edge.clone().addScaledVector(back, .28).addScaledVector(out, .00085);
    points.push(...edge, ...bevel, ...seat);
    for (let j = 0; j < 2; j++) {
      const a = 3 * i + j, b = 3 * ((i + 1) % n) + j;
      faces.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const gasket = new T.BufferGeometry().setIndex(faces);
  gasket.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  add(gasket, 3, false);

  // Sculpted temples, vented bridge to the woven strap and flush lens lock.
  const panel = new T.Shape();
  panel.moveTo(-.023, -.019); panel.lineTo(.011, -.024);
  panel.quadraticCurveTo(.024, -.024, .023, -.013);
  panel.lineTo(.019, .018); panel.lineTo(-.020, .021); panel.closePath();
  const wing = new T.ExtrudeGeometry(panel, { depth: .004, bevelSize: .0015, bevelThickness: .0015, bevelSegments: 2, curveSegments: 4 });
  const mount = g => g.rotateY(1.24).translate(.101, 1.694, .087);
  add(mount(wing), 2);
  add(turn([[.009, -.003], [.009, .001], [.008, .003], [.006, .003], [.005, .002], [0, .002]], [.95, 0, .32], [.108, 1.695, .089]), 3);
  // Sink each rib into the face of the panel beneath the bevel.
  for (let i = 0; i < 4; i++) add(mount(new T.BoxGeometry(.011, .002, .002).translate(.015, -.010 + .006 * i, .006)), 1);
}

function keeper(add) {
  // The over-helmet band's centre clip spans the webbing. Turn both ends
  // back to the shell, with a fixed hinge above and a press stud below.
  for (const s of [1, -1]) {
    const y = 1.706 + s * .025;
    add(new T.BoxGeometry(.016, .008, .014).rotateX(.34 * s).translate(0, y, -.118), 1);
  }
  add(turn([[.0075, -.006], [.0075, 0], [.006, .002], [.004, .002], [.003, .001], [0, .001]],
    [0, 0, -1], [0, 1.685, -.1265], 16), 1);
  add(new T.CylinderGeometry(.0033, .0033, .021, 10).rotateZ(Math.PI / 2).translate(0, 1.730, -.124), 1);
}

// Punch the front and rear faces of the moulded straps in matching pairs.
// Each opening gets a return wall, including in the shadow pass.
function ventStraps(part) {
  const uv = part.shape('uv'), keep = [], edges = new Map(), offset = 37*9;
  const start = new Map([17,19].map(m => [m, part.mat.indexOf(m)]));
  for (let i = 0; i < part.quads.length; i += 4) {
    const face = part.quads.subarray(i, i+4), m = part.mat[face[0]], first = start.get(m);
    if (first !== undefined && face.every(j => j >= first && j < first+2*offset)) {
      const j = Math.min(...face), row = Math.floor(((j-first)%offset)/9), col = (j-first)%9;
      const slot = m === 19 ? col >= 2 && col <= 5 && row%5 < 3 : (col === 2 || col === 5) && row%4 < 3;
      if (slot && row >= 9 && row < 26 && Math.abs(uv[j*3]) < .25) {
        if (j < first+offset) for (let k = 0; k < 4; k++) {
          const a = face[k], b = face[(k+1)%4];
          if (!edges.delete(b + '/' + a)) edges.set(a + '/' + b, [a,b]);
        }
        continue;
      }
    }
    keep.push(...face);
  }
  for (const [a,b] of edges.values()) keep.push(a,b,b+offset,a+offset);
  part.quads = new Uint16Array(keep);
}

function binding(add) {
  // Tie the lean lever to the highback rather than leaving a gap under it.
  add(new T.BoxGeometry(.023,.037,.031).rotateZ(-.2).translate(-.171,.116,0), 10);
  for (const s of [-1, 1]) {
    for (const [x, y, z, r] of [[-.098, .051, .061, .016], [.053, .029, .067, .011]]) {
      const axis = [0, 0, s], center = [x, y, s * z];
      add(turn([[r, -.007], [r, .001], [r * .8, .004], [0, .004]], axis, center, 16), 20);
      add(turn([[r * .62, .004], [r * .59, .006], [0, .006]], axis, center, 12), 12);
      add(turn([[r * .27, .006], [0, .0064]], axis, center, 6), 10);
    }
    // Moulded highback ribs continue down to the lean adjuster.
    const rib = new T.CatmullRomCurve3([[-.170, .092, .018], [-.159, .151, .027], [-.149, .207, .027], [-.139, .266, .017]].map(([x,y,z]) => new T.Vector3(x,y,s*z)));
    add(new T.TubeGeometry(rib, 10, .004, 6), 20);
    const rail = new T.CatmullRomCurve3([[-.103, .049, .065], [-.052, .025, .060], [.018, .020, .064], [.083, .019, .066], [.109, .014, .061]].map(([x,y,z]) => new T.Vector3(x,y,s*z)));
    add(new T.TubeGeometry(rail, 10, .004, 6), 20);
  }
}

// A short stiff brim over the goggles, and at the nape the dial that draws the cradle tight. The shell keeps its own normals; only the new points get theirs worked out.
function trimHelmet(shell) {
  const n = shell.core = shell.n, nor = shell.nor, P = shell.shape('base'), skin = new Shell(P, shell.quads, i => shell.mat[i] < 22), geo = f => { const g = new T.BufferGeometry(), ix = []; for (const q of f.f) { ix.push(q[0], q[1], q[2]); if (q.length > 3) ix.push(q[0], q[2], q[3]); } g.setAttribute('position', new T.Float32BufferAttribute(f.p, 3)); return g.setIndex(ix); };
  detail(shell, 'helmet', add => {
    const N = 22, edge = Array.from({ length: N + 1 }, (_, i) => { const t = i / N * 2 - 1, a = 1.10 * t, y = 1.7565 - .017 * smooth(.62, 1, Math.abs(t)), d = [Math.sin(a), 0, Math.cos(a)], h = skin.cast([0, y, .018], d); return { p: h.p, d, out: .0205 * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.6)) + .0006 }; });
    const cut = [[-.006, .0052], [.45, .0046], [.90, .0018], [1, -.0004], [.94, -.0022], [.45, -.0008], [-.006, -.0014]]; // out from the shell, as a share of the brim, and up
    const brim = lattice(N, cut.length - 1, (i, j) => { const { p, d, out } = edge[i], [u, v] = cut[j], r = u < 0 ? u : u * out; return [p.x + d[0] * r, p.y + v - .10 * Math.max(0, r), p.z + d[2] * r]; }).outward(); add(geo(brim), 20, false);
    const back = skin.cast([0, 1.656, .018], [0, 0, -1]); if (back) { add(turn([[.0135, -.004], [.0135, .0035], [.0120, .0055], [.0085, .0055], [.0075, .0040], [0, .0040]], back.n.toArray(), back.p.toArray(), 20), 25, false); }
  });
  const L = shell.n, Q = shell.quads, B = shell.shape('base'), F = new Float64Array(L * 3), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(); for (let i = 0; i < Q.length; i += 4) { if (Q[i] < n) continue; a.fromArray(B, Q[i] * 3); b.fromArray(B, Q[i + 1] * 3).sub(a); c.fromArray(B, Q[i + 2] * 3).sub(a); b.cross(c); for (let j = 0; j < 3; j++) { const k = Q[i + j] * 3; F[k] += b.x; F[k + 1] += b.y; F[k + 2] += b.z; } }
  shell.nor = new Int16Array(L * 3); shell.nor.set(nor.subarray(0, n * 3)); for (let i = n; i < L; i++) { if (!Math.hypot(F[i * 3], F[i * 3 + 1], F[i * 3 + 2])) F[i * 3 + 2] = -1; /* the middle of the dial's cap, once more */ const l = 32767 / Math.hypot(F[i * 3], F[i * 3 + 1], F[i * 3 + 2]); for (let j = 0; j < 3; j++) shell.nor[i * 3 + j] = Math.round(F[i * 3 + j] * l); }
}

function fitGoggleStraps(parts) {
  // Seat the outside strap behind each frame wing, overlapping the seam.
  const outer = parts.strap.shape('base');
  for (let i = 0; i < outer.length; i += 3) {
    const temple = smooth(.041, .061, outer[i + 2]);
    outer[i] *= 1 - .042 * temple;
    outer[i + 2] += .008 * temple;
  }
  // The beanie and hood also need to meet the inside of the wing, but
  // their webbing should still clear the knit behind the temple.
  const cap = parts.strapcap.shape('base'), tucked = parts.strapcap.tucked = cap.slice();
  for (let i = 0; i < tucked.length; i += 3) {
    const z = tucked[i + 2], temple = smooth(.034, .061, z);
    cap[i] *= 1 - .042 * temple;
    cap[i + 2] += .008 * temple;
    const scale = 1 - .17 * smooth(.081, .012, z) - .034 * temple;
    tucked[i] *= scale;
    tucked[i + 2] = .021 + (z - .021) * scale + .010 * temple;
  }
  parts.strapcap.nor = null; // each fit has a different bend at the wing
  // The packed helmet includes the shadow of the outside strap. Restore
  // light on the exposed shell without brightening vents or the lining.
  const shell = parts.helmet, pos = shell.shape('base'), N = shell.nor;
  const exposed = shell.exposed = shell.ao.slice(0, shell.n);
  for (let i = 0; i < shell.n; i++) {
    const j = i * 3, y = pos[j + 1], z = pos[j + 2];
    if (shell.mat[i] > 21 || z > .07 || y < 1.65 || y > 1.75) continue;
    const outward = (pos[j] * N[j] + (z - .021) * N[j + 2]) / 32767;
    exposed[i] = Math.max(exposed[i], 245 * smooth(.02, .09, outward));
  }
}

// Both hood shapes were draped on the chest. When pulled up, the rim must
// follow the head as it turns while the seam at the collar stays put.
export function raiseHood(hood, drape) {
  const base = hood.shape('up'), { P, D } = drape;
  const piece = drape.piece = Object.create(hood);
  piece.wi = hood.wi.slice(); piece.ww = hood.ww.slice();
  piece.ao = hood.ao.slice(0, 2 * hood.n);
  for (let i = 0; i < P.length/3; i++) {
    const j = i*3, y = base[j+1], head = smooth(1.51, 1.655, y);
    const w = Math.round(255*head);
    piece.wi[4*i] = BI.spine2; piece.wi[4*i+1] = BI.head;
    piece.ww[4*i] = 255-w; piece.ww[4*i+1] = w;
    // Fade out the jacket's size and arm corrections above the neck.
    for (let c = j; c < j+3; c++) {
      P[c] += head * (base[c] - P[c]);
      for (const d of D) d[c] *= 1-head;
    }
    // The elastic and adjuster hold the hood off the ear. Ease out the
    // baked crease and its shadow where they now support the fabric.
    const z = base[j+2], temple = smooth(1.59, 1.67, y) * smooth(1.81, 1.74, y) * smooth(-.067, 0, z);
    const gap = .126 - Math.abs(P[j]);
    P[j] += Math.sign(P[j]) * temple * .5 * (gap + Math.hypot(gap, .008));
    const a = i + hood.n;
    piece.ao[a] += temple * Math.max(0, 224 - piece.ao[a]);
  }
  return drape;
}

const twin = p => Object.assign(Object.create(Object.getPrototypeOf(p)), p, { made: { ...p.made } });

// A shield without a rim: the lens reaches over the whole frame, which steps
// back behind it, and the gasket follows the new edge.
function bareGoggles({ frame, lens }) {
  const P = frame.shape('base'), S = lens.shape('base'), y0 = 1.692, grow = (x, y, z, r) => [x * (1 + .115 * r), y0 + (y - y0) * (1 + .100 * r), z + .0042 + .0010 * (1 - r) - .0035 * r * smooth(.055, .095, Math.abs(x))];
  const L = lens.bare = S.slice(), F = frame.bare = P.slice(), n = lens.n / 9, start = frame.mat.indexOf(3), edge = i => 3 * (i * 9 + 8);
  for (let i = 0; i < lens.n; i++) { const r = Math.min(1, (i % 9) / 8), j = i * 3; [L[j], L[j+1], L[j+2]] = grow(S[j], S[j+1], S[j+2], r); }
  for (let i = 0; i < frame.n; i++) { if (frame.mat[i] !== 0) continue; const j = i * 3, f = smooth(.105, .135, P[j+2]); F[j] *= 1 - .030 * f; F[j+1] = y0 + (P[j+1] - y0) * (1 - .045 * f); F[j+2] -= .0035 * f; }
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const j = (start + i * 3 + k) * 3, e = edge(i); for (let c = 0; c < 3; c++) F[j+c] = L[e+c]; if (k) F[j+2] -= .0022; }
}

// Crossed laces, hooks up the shaft and a bow, in place of the two cable reels.
function laces(add, boot) {
  const face = new Shell(boot.shape('L'), boot.quads), rows = 9, spots = [], add_ = f => add(f, 3), geo = f => { const g = new T.BufferGeometry(), ix = []; for (const q of f.f) { ix.push(q[0], q[1], q[2]); if (q.length > 3) ix.push(q[0], q[2], q[3]); } g.setAttribute('position', new T.Float32BufferAttribute(f.p, 3)); return g.setIndex(ix); };
  // From over the toes to the top of the shaft, square to the tongue.
  for (let i = 0; i < rows; i++) { const t = i / (rows - 1), y0 = .075 + .150 * t, from = [-.050 + .010 * t, y0, 0], dir = [Math.cos(.9 - .9 * t), Math.sin(.9 - .9 * t), 0], w = .0255 + .003 * Math.sin(t * 3);
    spots.push([-1, 1].map(s => { const h = face.cast([from[0], from[1], s * w], dir); return h && { p: h.p.addScaledVector(h.n, .0022), n: h.n, s }; })); }
  const R = spots.filter(r => r[0] && r[1]); for (let i = 0; i < R.length; i++) for (const e of R[i]) {
    const hook = i > 4; add(geo(hook ? box(.0085, .0050, .0060, .0014).aim(e.n, e.p) : lathe([[.0056, -.002], [.0056, .0008], [.0044, .0020], [.0030, .0014], [.0028, -.001]], 14).aim(e.n, e.p)), hook ? 6 : 5);
    if (hook) add(geo(lathe([[.0020, 0], [.0020, .0042], [.0046, .0050], [.0046, .0064], [.0036, .0070], [0, .0070]], 12).aim(e.n, e.p)), 5);
  }
  const lift = (e, k) => e.p.clone().addScaledVector(e.n, k), cord = (list, sides = 7) => add_(geo(tube(list, .0021, { sides, per: 4 })));
  cord([lift(R[0][0], .001), R[0][0].p.clone().lerp(R[0][1].p, .5).addScaledVector(R[0][0].n, .0055), lift(R[0][1], .001)]);
  for (let i = 0; i + 1 < R.length; i++) for (const s of [0, 1]) { const a = R[i][s], b = R[i+1][1-s], m = a.p.clone().lerp(b.p, .5).addScaledVector(a.n, s ? .0068 : .0036); cord([lift(a, .0010), a.p.clone().lerp(b.p, .22).addScaledVector(a.n, .0042), m, a.p.clone().lerp(b.p, .78).addScaledVector(b.n, .0042), lift(b, .0010)]); }
  const T_ = R.at(-1), c = T_[0].p.clone().lerp(T_[1].p, .5).addScaledVector(T_[0].n, .0085), n = T_[0].n; for (const s of [0, 1]) cord([lift(T_[s], .001), c.clone().lerp(T_[s].p, .45).addScaledVector(n, .001), c]);
  add_(geo(box(.0075, .0090, .0110, .0032, 3).aim([0, 1, 0], c))); for (const s of [-1, 1]) { const q = (f, u, z) => [c.x + f, c.y + u, c.z + s * z]; cord([q(0, 0, .002), q(.007, .004, .014), q(.011, -.004, .032), q(.009, -.017, .036), q(.007, -.016, .022), q(.002, -.002, .003)]); cord([q(.001, 0, .001), q(.009, -.010, .008), q(.012, -.030, .013), q(.012, -.048, .015 + .004 * s)]); add(geo(tube([q(.012, -.047, .015 + .004 * s), q(.012, -.058, .016 + .004 * s)], .0025, { sides: 8 })), 5); }
}

export function finishGear(parts) {
  // Let the double-curved shield sit proud of the rubber sealing lip. The
  // original optical normals stay smooth across the fan at the centre.
  const lens = parts.lens.shape('base'), normal = parts.lens.nor;
  for (let i = 0; i < lens.length; i += 3) {
    lens[i] *= 1.045; lens[i + 1] += .06 * (lens[i + 1] - 1.692); lens[i + 2] += .0045;
    const x = normal[i] / 1.045, y = normal[i + 1] / 1.06, z = normal[i + 2], scale = 32767 / Math.hypot(x, y, z);
    normal[i] = Math.round(x * scale); normal[i + 1] = Math.round(y * scale); normal[i + 2] = Math.round(z * scale);
  }
  detail(parts.frame, 'frame', add => frame(add, lens, parts.frame.shape('base')));
  trimHelmet(parts.helmet);
  fitGoggleStraps(parts);
  detail(parts.strap, 'strap', keeper);
  const laced = parts.laced = twin(parts.boots);
  detail(parts.boots, 'boots', boots);
  detail(laced, 'boots', add => { laces(add, laced); lugs(add); });
  bareGoggles(parts);
  ventStraps(parts.binding);
  detail(parts.binding, 'binding', binding);
}
