// Small solid shapes for accessories and hardware. Unlike the primitives in
// three.js they share their points across soft edges, so the area-weighted
// normals of riderMesh.js keep a moulded face flat and round only its rim.
import { Matrix4, Vector3, Quaternion, Euler, CatmullRomCurve3, ShapeUtils, Vector2 } from 'three';

const TAU = Math.PI * 2, up = new Vector3(0, 1, 0);
export const v3 = p => p.isVector3 ? p : new Vector3(...p);

export class Form {
  // p: points, f: faces with three or four corners, l: the place of each point
  // on the finished article for the shader, st: which ring of a sweep it is on
  constructor(p = [], f = [], st = null) { this.p = p; this.f = f; this.l = null; this.st = st; }
  get n() { return this.p.length / 3; }
  each(fn) { for (let i = 0; i < this.p.length; i += 3) { const q = fn(this.p[i], this.p[i+1], this.p[i+2], i / 3); this.p[i] = q[0]; this.p[i+1] = q[1]; this.p[i+2] = q[2]; } return this; }
  mark(fn) { this.l = this.p.slice(); if (fn) for (let i = 0; i < this.n; i++) this.l.splice(i*3, 3, ...fn(this.p[i*3], this.p[i*3+1], this.p[i*3+2], i)); return this; }
  move(x, y, z) { return this.each((a, b, c) => [a + x, b + y, c + z]); }
  scale(x, y = x, z = x) { return this.each((a, b, c) => [a * x, b * y, c * z]); }
  turn(x, y = 0, z = 0) { return this.lay(new Matrix4().makeRotationFromEuler(new Euler(x, y, z))); }
  lay(m) { const v = new Vector3(); return this.each((a, b, c) => { v.set(a, b, c).applyMatrix4(m); return [v.x, v.y, v.z]; }); }
  // the shape's own y axis is laid along `axis`
  aim(axis, at = [0, 0, 0]) { return this.lay(new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(up, v3(axis).clone().normalize())).setPosition(...(at.isVector3 ? at.toArray() : at))); }
  join(...forms) { for (const o of forms) { const n = this.n; if (this.l || o.l) { this.l ||= this.p.slice(); this.l.push(...(o.l || o.p)); } this.p.push(...o.p); for (const f of o.f) this.f.push(f.map(i => i + n)); if (this.st) this.st.push(...(o.st || Array(o.n).fill(0))); } return this; }
  clone() { const o = new Form(this.p.slice(), this.f.map(f => f.slice()), this.st?.slice()); o.l = this.l?.slice() || null; return o; }
  flip() { for (const f of this.f) f.reverse(); return this; }
  mirror() { const o = this.clone(); return o.scale(-1, 1, 1).flip(); }
  // Turn every face of a closed body outwards.
  outward() {
    let vol = 0; const P = this.p, tri = (a, b, c) => { a *= 3; b *= 3; c *= 3; vol += P[a]*(P[b+1]*P[c+2] - P[b+2]*P[c+1]) - P[a+1]*(P[b]*P[c+2] - P[b+2]*P[c]) + P[a+2]*(P[b]*P[c+1] - P[b+1]*P[c]); };
    for (const f of this.f) { tri(f[0], f[1], f[2]); if (f.length > 3) tri(f[0], f[2], f[3]); }
    return vol < 0 ? this.flip() : this;
  }
}

// a grid of points; wrapU joins its last column to the first
function lattice(nu, nv, at, wrapU = false, wrapV = false) {
  const o = new Form(), cu = wrapU ? nu : nu + 1, cv = wrapV ? nv : nv + 1; for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++) o.p.push(...at(i, j));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j*cu + i, b = j*cu + (i+1) % cu, k = (j+1) % cv; o.f.push([a, b, k*cu + (i+1) % cu, k*cu + i]); } return o;
}
export { lattice };

export function box(w, h, d, r = .002, seg = 2) {
  r = Math.min(r, w/2, h/2, d/2); const S = [w/2, h/2, d/2], ax = S.map(s => { const a = []; for (let i = 0; i <= seg; i++) a.push(-s + r * i/seg); for (let i = 0; i <= seg; i++) a.push(s - r + r * i/seg); return a; }), n = 2*seg + 1, o = new Form(), seen = new Map();
  const point = (i, j, k) => { const key = (i*64 + j)*64 + k; let q = seen.get(key); if (q === undefined) { const v = [ax[0][i], ax[1][j], ax[2][k]], c = v.map((x, a) => Math.max(-S[a] + r, Math.min(S[a] - r, x))), e = v.map((x, a) => x - c[a]), l = Math.hypot(...e) || 1; seen.set(key, q = o.n); o.p.push(...c.map((x, a) => x + e[a] / l * (Math.hypot(...e) ? r : 0))); } return q; };
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (const s of [0, n]) { const q = [[a, b], [a+1, b], [a+1, b+1], [a, b+1]]; if (s) { o.f.push(q.map(([x, y]) => point(x, y, s)), q.map(([x, y]) => point(s, x, y)), q.map(([x, y]) => point(y, s, x))); } else { q.reverse(); o.f.push(q.map(([x, y]) => point(x, y, s)), q.map(([x, y]) => point(s, x, y)), q.map(([x, y]) => point(y, s, x))); } }
  return o;
}
// a turned part: [radius, height] from the bottom up, round the y axis
export function lathe(profile, sides = 24, shape) {
  return lattice(sides, profile.length - 1, (i, j) => { const a = i/sides*TAU, r = profile[j][0] * (shape ? shape(a, j, i) : 1); return [r*Math.sin(a), profile[j][1], r*Math.cos(a)]; }, true).outward();
}
export const ball = (r, sides = 16, rows = 8) => lathe(Array.from({ length: rows + 1 }, (_, i) => { const a = i/rows*Math.PI; return [r*Math.sin(a), -r*Math.cos(a)]; }), sides);

// Carry a closed outline [across, out] along a line. `out` says which way is
// up at each ring; without it the frame is carried along without twisting.
export function sweep(points, outline, { closed = false, out, steps = points.length - 1, smooth = true, cap = true } = {}) {
  let line = points.map(v3); if (smooth && steps !== points.length - (closed ? 0 : 1) || smooth === 'curve') { const c = new CatmullRomCurve3(line, closed, 'centripetal'); line = Array.from({ length: closed ? steps : steps + 1 }, (_, i) => c.getPoint(i/steps)); }
  const n = line.length, at = typeof outline === 'function' ? outline : () => outline, o = new Form([], [], []), T = new Vector3(), U = new Vector3(), S = new Vector3(), m = at(0).length; let last = null, s = 0; o.l = []; // along, across, out
  for (let i = 0; i < n; i++) {
    if (i) s += line[i].distanceTo(line[i-1]);
    const a = line[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; T.subVectors(b, a).normalize();
    if (out) U.copy(v3(typeof out === 'function' ? out(i/(closed ? n : n - 1), i, line[i]) : out)); else if (last) U.copy(last); else U.set(Math.abs(T.y) > .9 ? 1 : 0, Math.abs(T.y) > .9 ? 0 : 1, 0);
    U.addScaledVector(T, -U.dot(T)).normalize(); last = (last || new Vector3()).copy(U); S.crossVectors(T, U);
    for (const [u, w] of at(i/(closed ? n : n - 1), i)) { o.p.push(line[i].x + S.x*u + U.x*w, line[i].y + S.y*u + U.y*w, line[i].z + S.z*u + U.z*w); o.l.push(s, u, w); o.st.push(i); }
  }
  const rings = closed ? n : n - 1; for (let i = 0; i < rings; i++) for (let j = 0; j < m; j++) { const a = i*m + j, b = i*m + (j+1) % m, c = (i+1) % n * m; o.f.push([a, b, c + (j+1) % m, c + j]); }
  if (!closed && cap) for (const i of [0, n - 1]) { const q = at(i/(n - 1), i).map(p => new Vector2(...p)); for (const t of ShapeUtils.triangulateShape(q, [])) o.f.push((i ? t.slice() : t.slice().reverse()).map(j => i*m + j)); }
  return o.outward();
}
export const ring = (r, sides = 8, ry = r) => Array.from({ length: sides }, (_, i) => { const a = i/sides*TAU; return [r*Math.cos(a), ry*Math.sin(a)]; });
export const tube = (points, r, o = {}) => sweep(points, typeof r === 'function' ? (t, i) => ring(r(t, i), o.sides || 8) : ring(r, o.sides || 8), { smooth: 'curve', steps: (points.length - 1) * (o.per || 4), ...o });
// webbing or a moulded bar: a flat outline with soft long edges
export const band = (w, t, r = t * .45) => [[-w/2, r - t/2], [-w/2 + r, -t/2], [0, -t/2], [w/2 - r, -t/2], [w/2, r - t/2], [w/2, t/2 - r], [w/2 - r, t/2], [0, t/2], [-w/2 + r, t/2], [-w/2, t/2 - r]];

// A plate cut to an outline in x and y, rounded over at front and back.
export function plate(outline, depth, bevel = .001, seg = 2) {
  let q = outline.map(p => new Vector2(...p)); if (ShapeUtils.area(q) < 0) q.reverse(); const n = q.length, inward = q.map((p, i) => { const a = q[(i + n - 1) % n], b = q[(i + 1) % n], s = new Vector2(p.y - a.y, a.x - p.x).normalize(), t = new Vector2(b.y - p.y, p.x - b.x).normalize(), m = s.clone().add(t).normalize(); return m.multiplyScalar(-1 / Math.max(.5, m.dot(t))); });
  const rows = []; for (let i = 0; i <= seg; i++) { const a = i/seg*Math.PI/2; rows.push([bevel*(1 - Math.sin(a)), -depth/2 + bevel*(1 - Math.cos(a))]); } for (let i = seg; i >= 0; i--) { const a = i/seg*Math.PI/2; rows.push([bevel*(1 - Math.sin(a)), depth/2 - bevel*(1 - Math.cos(a))]); }
  const o = lattice(n, rows.length - 1, (i, j) => [q[i].x + inward[i].x*rows[j][0], q[i].y + inward[i].y*rows[j][0], rows[j][1]], true), tris = ShapeUtils.triangulateShape(q, []); for (const t of tris) { o.f.push(t.slice().reverse()); o.f.push(t.map(i => i + (rows.length - 1)*n)); } return o.outward();
}
export function rounded(w, h, r, seg = 4) { const o = []; for (const [x, y, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= seg; i++) { const t = (a + i/seg)*Math.PI/2; o.push([x*(w/2 - r) + r*Math.cos(t), y*(h/2 - r) + r*Math.sin(t)]); } return o; }

// Two skins, joined round the rim and round every opening. outer and inner give
// a point for u and v between 0 and 1; hole(i, j) leaves a cell out.
export function slab(nu, nv, outer, inner, { hole = () => false, wrap = false } = {}) {
  const A = lattice(nu, nv, (i, j) => outer(i/nu, j/nv), wrap), B = lattice(nu, nv, (i, j) => inner(i/nu, j/nv), wrap), n = A.n, keep = [], edge = new Map();
  A.f.forEach((f, q) => { const i = q % nu, j = q/nu | 0; if (hole(i, j)) return; keep.push(f); f.forEach((a, k) => { const b = f[(k+1) % 4]; if (!edge.delete(b + '/' + a)) edge.set(a + '/' + b, [a, b]); }); });
  const skin = new Form(A.p, keep.map(f => f.slice())), lining = new Form(B.p, keep.map(f => f.slice().reverse())), wall = new Form();
  const rim = new Map(), at = i => { if (!rim.has(i)) { rim.set(i, wall.n); for (const P of [A.p, B.p]) wall.p.push(P[i*3], P[i*3+1], P[i*3+2]); } return rim.get(i); };
  for (const [a, b] of edge.values()) { const p = at(a), q = at(b); wall.f.push([q, p, p+1, q+1]); }
  { const all = skin.clone().join(lining, wall), was = all.f[0].slice(); all.outward(); if (all.f[0].join() !== was.join()) { skin.flip(); lining.flip(); wall.flip(); } } return { skin, lining, wall };
}
