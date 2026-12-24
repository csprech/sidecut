# Cutting patterns: garments as clean open meshes round the body, each with its own bone weights. Sizes only move vertices, so every size has the same mesh.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from body import *
import bmesh, openvdb
from mathutils.bvhtree import BVHTree
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def cone(P, a, b, r1, r2, sy=1.):  # sy squashes front to back
    a, b = np.array(a, 'f8'), np.array(b, 'f8'); s = np.array([1, 1 / sy, 1]); d = (b - a) * s; q = (P - a) * s; t = np.clip(q @ d / (d @ d), 0, 1); return (np.linalg.norm(q - t[..., None] * d, axis=-1) - (r1 + (r2 - r1) * t)) * min(1, sy)
class Grid:
    def __init__(s, lo, hi, h): s.lo, s.h = np.array(lo, 'f8'), h; s.n = np.ceil((np.array(hi) - lo) / h).astype(int) + 1; s.P = s.lo + h * np.stack(np.meshgrid(*[np.arange(k) for k in s.n], indexing='ij'), -1)
    def body(s, B, far=.09):  # signed distance to the body
        t = BVHTree.FromPolygons([Vector(v) for v in B['V']], B['F']); F = s.P.reshape(-1, 3); D = np.full(len(F), far, 'f8')
        for i, p in enumerate(F):
            q, n, _, d = t.find_nearest(p, far)
            if q is not None: D[i] = d if (Vector(p) - q).dot(n) > 0 else -d
        return D.reshape(s.n)
    def mesh(s, D, name):
        g = openvdb.FloatGrid(); g.background = .1; g.copyFromArray(np.clip(D, -.1, .1).astype('f4')); V, Q = g.convertToQuads(0.); V = V * s.h + s.lo; return V, [tuple(q)[::-1] for q in Q]
def orient(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
def slice_(o, co, no, near=None, r=1e9):  # throw away what lies beyond a plane, only near a point
    bm = bmesh.new(); bm.from_mesh(o.data); f = [f for f in bm.faces if near is None or (f.calc_center_median() - Vector(near)).length < r]; g = list({v for q in f for v in q.verts}) + list({e for q in f for e in q.edges}) + f
    bmesh.ops.bisect_plane(bm, geom=g, plane_co=Vector(co), plane_no=Vector(no), clear_outer=True); loose = [v for v in bm.verts if not v.link_faces]; bmesh.ops.delete(bm, geom=loose, context='VERTS'); bm.to_mesh(o.data); bm.free()
def even(o, n):  # an even net of quads: cloth folds the same way whichever way it lies
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); seen, parts = set(), []
    for v in bm.verts:  # keep the largest piece
        if v in seen: continue
        st, q = [v], {v}
        while st:
            for e in st.pop().link_edges:
                for u in e.verts:
                    if u not in q: q.add(u); st.append(u)
        seen |= q; parts.append(q)
    parts.sort(key=len); bmesh.ops.delete(bm, geom=[v for q in parts[:-1] for v in q], context='VERTS'); bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bad = [e for e in bm.edges if len(e.link_faces) > 2]; print('pieces', len(parts), 'bad edges', len(bad), 'open', sum(1 for e in bm.edges if e.is_boundary)); bm.to_mesh(o.data); bm.free()
    bpy.context.view_layer.objects.active = o; [x.select_set(x is o) for x in bpy.context.view_layer.objects]; ok = bpy.ops.object.quadriflow_remesh(use_mesh_symmetry=False, use_preserve_boundary=True, use_preserve_sharp=False, mode='FACES', target_faces=n, seed=3); m = o.data; print(ok, len(m.vertices), len(m.polygons), 'euler', len(m.vertices) - len(m.edges) + len(m.polygons))
def weigh(B, V, F, it=14, keep=None):  # bone weights from the nearest skin, then evened out over the cloth
    t = BVHTree.FromPolygons([Vector(v) for v in B['V']], B['F']); W = np.zeros((len(V), len(BONES)), 'f8')
    for i, p in enumerate(V):
        q, n, f, d = t.find_nearest(p); vs = B['F'][f]; w = np.array([1 / max(1e-4, np.linalg.norm(B['V'][v] - np.array(q))) for v in vs]); W[i] = (w[:, None] * B['W'][list(vs)]).sum(0) / w.sum()
    if keep: W = keep(V, W)
    E = np.array(sorted({(min(a, b), max(a, b)) for f in F for a, b in zip(f, f[1:] + f[:1])})); deg = np.bincount(E.ravel(), minlength=len(V))[:, None]
    for _ in range(it): S = np.zeros_like(W); np.add.at(S, E[:, 0], W[E[:, 1]]); np.add.at(S, E[:, 1], W[E[:, 0]]); W = W * .4 + .6 * S / np.maximum(deg, 1)
    k = np.argsort(-W, 1)[:, 4:]; np.put_along_axis(W, k, 0, 1); return (W / W.sum(1, keepdims=True)).astype('f4')
def faces(o): return [tuple(p.vertices) for p in o.data.polygons]
def arm_t(J, V, s=1): a, b, c = [J[k] * np.array([s, 1, 1]) for k in ('upL', 'foreL', 'handL')]; return a, b, c

def jacket(B, n):
    J = B['J']; g = Grid([-.72, -.30, .70], [.72, .34, 1.66], .0125); D = g.body(B) - .022; P = g.P.copy(); P[..., 0] = np.abs(P[..., 0]); up, el, wr = J['upL'], J['foreL'], J['handL']; z = P[..., 2]
    T = cone(P, [.045, .005, .74], [.050, .012, 1.30], .176, .150, .80); T = smin(T, cone(P, [.07, .018, 1.445], up + [0, 0, -.012], .080, .088), .05); A = smin(cone(P, up + [0, 0, -.012], el, .088, .082), cone(P, el, wr, .080, .062), .03); T = smin(T, A, .045)
    N = cone(P, [0, .022, 1.44], [0, -.004, 1.60], .092, .088, .98); T = smin(T, N, .03); D = np.where(z > 1.50, T, smin(D, T, .02)); D = np.where(np.linalg.norm(P - wr, axis=-1) < .10, T, D)  # the hands and the head stay out
    V, F = g.mesh(D, 'jacket'); o = mesh('jacket', V, F); orient(o); slice_(o, [0, 0, .80], [0, 0, -1]); slice_(o, [0, .0, 1.552], [0, .22, 1])
    for s in (1, -1): a = wr * [s, 1, 1]; d = (wr - el) * [s, 1, 1]; d = d / np.linalg.norm(d); slice_(o, a - d * .004, d, a, .16)
    even(o, n); V = arr(o.data).astype('f8'); F = faces(o)
    def own(V, W):  # a sleeve belongs to its arm, the body of the jacket does not
        sx = np.sign(V[:, 0]); trunk = [BI[b] for b in ('pelvis', 'spine', 'spine1', 'spine2')]
        for i, s in enumerate('LR'):
            m = (sx < 0) if s == 'L' else (sx > 0)
            for b in ('clav', 'up', 'fore', 'foreT', 'hand', 'fing', 'tips', 'thumb'): W[m, BI[b + s]] = 0
            for b in ('hand', 'fing', 'tips', 'thumb'): W[:, BI['foreT' + s]] += W[:, BI[b + s]]; W[:, BI[b + s]] = 0
        for b in ('head', 'neck'): W[:, BI['spine2']] += W[:, BI[b]] * .55; W[:, BI[b]] *= .45
        return W
    return o, V, F, weigh(B, V, F, 16, own)
def size_jacket(J, V, w, l):  # w: 0 slim to 1 very wide, l: 0 hip length to 1 long
    V = V.copy(); x = np.abs(V[:, 0]); s = np.sign(V[:, 0]); up, el, wr = J['upL'], J['foreL'], J['handL']; Q = V * np.stack([s, s * 0 + 1, s * 0 + 1], 1)
    out = sm(.19, .27, x + .25 * np.maximum(0, V[:, 2] - 1.36)); near = lambda a, b: (lambda t: (a + t[:, None] * (b - a), t))(np.clip((Q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)); c1, t1 = near(up, el); c2, t2 = near(el, wr); k = np.linalg.norm(Q - c1, axis=1) < np.linalg.norm(Q - c2, axis=1); c = np.where(k[:, None], c1, c2)
    cuff = np.where(k, 0, sm(.86, .985, t2)); wide = np.where(k, .97 + .42 * w, .97 + (.42 - .16 * t2) * w) * (1 - cuff) + cuff * .60; top_ = np.array([(el - up)[2] * -1, 0, (el - up)[0]]); top_ /= np.linalg.norm(top_); c0 = c + top_ * (.084 * np.where(k, 1 - .35 * t1, .65 - .5 * t2) * (1 - cuff))[:, None]; A = c0 + (Q - c0) * wide[:, None]; d = (wr - el) / np.linalg.norm(wr - el); A += d * (np.where(k, 0, t2) * (.010 + .040 * w))[:, None] * (1 - cuff[:, None] * .7)  # extra sleeve length, held at the wrist
    ctr = np.array([0, .008, 0]); T = Q.copy(); top = sm(1.44, 1.24, Q[:, 2]); f = 1 + (-.02 + .36 * w) * top; T[:, 0] = Q[:, 0] * f; T[:, 1] = ctr[1] + (Q[:, 1] - ctr[1]) * (1 + (-.02 + .44 * w) * top); T[:, 2] = np.where(Q[:, 2] < 1.28, 1.28 - (1.28 - Q[:, 2]) * (1.0 + .02 * w + .36 * l), Q[:, 2]); T[:, 2] -= (.05 * w) * sm(.10, .19, x) * sm(1.05, 1.30, Q[:, 2]) * sm(1.47, 1.38, Q[:, 2])  # deep armholes
    hem = 1 - .11 * sm(.055, .012, Q[:, 2] - .80) * sm(-.002, .012, Q[:, 2] - .80 + .012); T[:, 0] *= hem; T[:, 1] = .008 + (T[:, 1] - .008) * hem  # a drawcord holds the hem in
    R = T * (1 - out[:, None]) + A * out[:, None]; return R * np.stack([s, s * 0 + 1, s * 0 + 1], 1)
def pants(B, n):
    J = B['J']; g = Grid([-.36, -.26, -.03], [.36, .28, 1.10], .0125); D = g.body(B) - .020; P = g.P.copy(); P[..., 0] = np.abs(P[..., 0]); z = P[..., 2]; hp, kn, an = J['thighL'], J['calfL'], J['footL']
    T = cone(P, [.0, .005, 1.10], [.055, .012, .90], .130, .138, .84); T = smin(T, cone(P, [0, .012, .90], [.03, .012, .80], .115, .085), .05); T = smin(T, cone(P, hp + [.008, .012, 0], kn + [0, .004, 0], .112, .100), .05); T = smin(T, cone(P, kn + [0, .004, 0], [.118, .020, .20], .100, .102), .04); T = smin(T, cone(P, [.118, .020, .20], [.122, .004, -.02], .102, .112), .03)
    D = np.where(z < .30, T, smin(D, T, .02)); D = np.where(z > .80, np.minimum(D, cone(P, [0, .010, .95], [.01, .012, .845], .10, .055)), np.maximum(D, .010 - P[..., 0])); V, F = g.mesh(D, 'pants'); o = mesh('pants', V, F); orient(o); slice_(o, [0, 0, 1.055], [0, 0, 1]); slice_(o, [0, .02, .030], [0, .10, -1])
    even(o, n); V = arr(o.data).astype('f8'); F = faces(o)
    def own(V, W):
        for s in 'LR':
            for b in ('foot', 'toe'): W[:, BI['calf' + s]] += W[:, BI[b + s]]; W[:, BI[b + s]] = 0
        return W
    return o, V, F, weigh(B, V, F, 16, own)
def size_pants(J, V, w, l):
    V = V.copy(); s = np.where(V[:, 0] < 0, -1., 1.); Q = V * np.stack([s, s * 0 + 1, s * 0 + 1], 1); hp, kn = J['thighL'], J['calfL']; low = np.array([.120, .012, -.02]); near = lambda a, b: a + (np.clip((Q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1))[:, None] * (b - a); c1, c2 = near(hp, kn), near(kn, low); k = Q[:, 2] > kn[2]; c = np.where(k[:, None], c1, c2)
    leg = sm(.89, .72, Q[:, 2]); f = -.07 + .50 * w; f2 = -.04 + .42 * w * (1 - .30 * sm(.16, .04, Q[:, 2])); L = c + (Q - c) * (1 + np.where(k, f, f2))[:, None]; L[:, 0] = np.maximum(L[:, 0], .004 + .0 * w); H = Q.copy(); t = sm(1.05, .92, Q[:, 2]); H[:, 0] *= 1 + (-.02 + .08 * w) * t; H[:, 1] = .012 + (Q[:, 1] - .012) * (1 + (-.02 + .08 * w) * t)
    R = H * (1 - leg[:, None]) + L * leg[:, None]; mid = sm(.09, .0, Q[:, 0]) * sm(.95, .84, Q[:, 2]) * sm(.62, .76, Q[:, 2]); R[:, 2] -= mid * (.02 + .085 * w)  # low crotch
    R[:, 2] = np.where(R[:, 2] < .46, .46 - (.46 - R[:, 2]) * (1.0 + .34 * l), R[:, 2]); return R * np.stack([s, s * 0 + 1, s * 0 + 1], 1)
def hood(B, n):  # an open bag round the head, sewn on at the neck; how it lies is worked out in drape.py
    g = Grid([-.24, -.24, 1.38], [.24, .30, 1.98], .0115); P = g.P; y, z = P[..., 1], P[..., 2]; e = lambda c, r: (np.linalg.norm((P - np.array(c)) / np.array(r), axis=-1) - 1) * min(r)
    D = smin(e([0, .020, 1.725], [.135, .175, .170]), cone(P, [0, .025, 1.44], [0, .030, 1.64], .098, .128, 1.0), .05); V, F = g.mesh(D, 'hood'); o = mesh('hood', V, F); orient(o); slice_(o, [0, 0, 1.488], [0, -.12, -1]); slice_(o, [0, -.075, 1.70], [0, -1, .10]); even(o, n); V = arr(o.data).astype('f8'); W = np.zeros((len(V), len(BONES)), 'f4'); W[:, BI['spine2']] = 1; return o, V, faces(o), W
def boots(B):  # also what the trouser legs rest on
    g = Grid([-.26, -.24, -.05], [.26, .16, .36], .0085); P = g.P.copy(); P[..., 0] = np.abs(P[..., 0]); z = P[..., 2]; he, to = np.array([.106, .052, .045]), np.array([.158, -.150, .040]); D = cone(P, [.112, .030, .33], [.114, .022, .10], .066, .066); D = smin(D, cone(P, he, to, .053, .049), .035); D = smin(D, cone(P, [.116, .0, .115], [.14, -.075, .062], .055, .045), .03); so = cone(P, he * [1, 1, 0] + [0, .004, 0], to * [1, 1, 0], .058, .055); D = smin(D, np.maximum(so, np.abs(z + .006) - .016), .004); D = np.maximum(D, -.022 - z); D = np.maximum(D, z - .315)
    V, F = g.mesh(D, 'boots'); o = mesh('boots', V, F); orient(o); V = arr(o.data).astype('f8'); W = np.zeros((len(V), len(BONES)), 'f4')
    for s, m in (('L', V[:, 0] > 0), ('R', V[:, 0] <= 0)): t = sm(.10, .20, V[:, 2]); W[m, BI['calf' + s]] = t[m]; W[m, BI['foot' + s]] = 1 - t[m]
    return o, V, faces(o), W
def save(path, V, F, W): np.savez_compressed(path, V=V.astype('f4'), F=np.array([f if len(f) == 4 else (*f, -1) for f in F], 'i4'), W=W)
if __name__ == '__main__':
    B = load(args[0]); out = args[1]; [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; x = 0; gm = material('g', (.35, .42, .32)); pm = material('p', (.24, .24, .27)); bm_ = material('b', (.5, .47, .42)); sk = material('skin', (.78, .55, .44))
    jo, V, F, W = jacket(B, int(args[2])); save(out + '/jacket.npz', V, F, W); po, Vp, Fp, Wp = pants(B, int(args[3])); save(out + '/pants.npz', Vp, Fp, Wp); ho, Vh, Fh, Wh = hood(B, 2600); save(out + '/hood.npz', Vh, Fh, Wh); bo, Vb, Fb, Wb = boots(B); save(out + '/boots.npz', Vb, Fb, Wb); print('boots', len(Vb))
    [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]
    for w, l in ((0, 0), (.5, .3), (1, 0), (1, 1)): O = np.array([x, 0, 0]); mesh('b', B['V'] + O, B['F'], sk); mesh('j', size_jacket(B['J'], V, w, l) + O, F, gm); mesh('p', size_pants(B['J'], Vp, w, l) + O, Fp, pm); mesh('o', Vb + O, Fb, bm_); mesh('h', Vh + O, Fh, gm); x += 1.5
    shoot(args[1] + '/cut', [(15, 5), (180, 5)], look=(2.25, 0, .85), dist=9, w=1700, h=600, lens=52)
