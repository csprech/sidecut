// Dress the packed rider once, before rigging. All hardware joins the existing
// meshes, so extra detail costs no draw calls, even for another rider in a room.
import * as T from 'three';
import { BI } from '../skeleton.js';
import { smooth } from '../util.js';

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
  function add(g, mat) {
    const p = g.attributes.position, ix = g.index?.array;
    for (const s of binding ? [1] : [1, -1]) {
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

function boots(add) {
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

function frame(add) {
  // Sculpted temples, vented bridge to the woven strap and flush lens lock.
  const panel = new T.Shape();
  panel.moveTo(-.023, -.019); panel.lineTo(.011, -.024);
  panel.quadraticCurveTo(.024, -.024, .023, -.013);
  panel.lineTo(.019, .018); panel.lineTo(-.020, .021); panel.closePath();
  const wing = new T.ExtrudeGeometry(panel, { depth: .004, bevelSize: .0015, bevelThickness: .0015, bevelSegments: 2, curveSegments: 4 });
  add(wing.rotateY(1.24).translate(.101, 1.694, .087), 2);
  add(turn([[.009, -.003], [.009, .001], [.008, .003], [.006, .003], [.005, .002], [0, .002]], [.95, 0, .32], [.108, 1.695, .089]), 3);
  for (let i = 0; i < 4; i++) add(new T.BoxGeometry(.002, .002, .011).rotateY(-.33).translate(.114, 1.684 + .006 * i, .074), 1);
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

function fitGoggleStraps(parts) {
  // Seat the outside strap behind each frame wing, overlapping the seam.
  const outer = parts.strap.shape('base');
  for (let i = 0; i < outer.length; i += 3) {
    const temple = smooth(.041, .061, outer[i + 2]);
    outer[i] *= 1 - .042 * temple;
    outer[i + 2] += .008 * temple;
  }
  // Leave the webbing anchored to the temples, then draw it in under the
  // ear pads and rear shell. The beanie and hood keep the original shape.
  const tucked = parts.strapcap.tucked = parts.strapcap.shape('base').slice();
  for (let i = 0; i < tucked.length; i += 3) {
    const z = tucked[i + 2], temple = smooth(.034, .061, z);
    const scale = 1 - .17 * smooth(.081, .012, z) - .034 * temple;
    tucked[i] *= scale;
    tucked[i + 2] = .021 + (z - .021) * scale + .010 * temple;
  }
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

export function finishGear(parts) {
  // Let the double-curved shield sit proud of the rubber sealing lip. The
  // original optical normals stay smooth across the fan at the centre.
  const lens = parts.lens.shape('base');
  for (let i = 0; i < lens.length; i += 3) {
    lens[i] *= 1.045; lens[i + 1] += .06 * (lens[i + 1] - 1.692); lens[i + 2] += .0045;
  }
  detail(parts.frame, 'frame', frame);
  fitGoggleStraps(parts);
  detail(parts.boots, 'boots', boots);
  ventStraps(parts.binding);
  detail(parts.binding, 'binding', binding);
}
