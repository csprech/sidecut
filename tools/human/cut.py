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
    T = cone(P, [.045, .005, .74], [.050, .012, 1.30], .176, .150, .80); T = smin(T, cone(P, [.07, .018, 1.445], up + [0, 0, -.022], .078, .072), .05); A = smin(cone(P, up + [0, 0, -.022], el, .078, .076), cone(P, el, wr, .075, .058), .03); T = smin(T, A, .045)
    N = cone(P, [0, .022, 1.44], [0, -.004, 1.62], .096, .094, .98); T = smin(T, N, .03); D = np.where(z > 1.50, T, smin(D, T, .02)); D = np.where(np.linalg.norm(P - wr, axis=-1) < .10, T, D)  # the hands and the head stay out
    V, F = g.mesh(D, 'jacket'); o = mesh('jacket', V, F); orient(o); slice_(o, [0, 0, .80], [0, 0, -1]); slice_(o, [0, .0, 1.568], [0, .16, 1])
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
def size_jacket(J, V, w, l):  # w: 0 slim to 1 very wide, l: 0 hip length to 1 long. Measured flat, a very wide one is 67 cm across the chest and 25 cm across the upper arm
    V = V.copy(); x = np.abs(V[:, 0]); s = np.sign(V[:, 0]); up, el, wr = J['upL'], J['foreL'], J['handL']; Q = V * np.stack([s, s * 0 + 1, s * 0 + 1], 1)
    out = sm(.19, .27, x + .25 * np.maximum(0, V[:, 2] - 1.36)); near = lambda a, b: (lambda t: (a + t[:, None] * (b - a), t))(np.clip((Q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)); c1, t1 = near(up, el); c2, t2 = near(el, wr); k = np.linalg.norm(Q - c1, axis=1) < np.linalg.norm(Q - c2, axis=1); c = np.where(k[:, None], c1, c2)
    cuff = np.where(k, 0, sm(.89, .985, t2)); wide = np.where(k, .90 + .26 * w, .92 + (.24 - .04 * t2) * w) * (1 - cuff) + cuff * (.66 + .06 * w); top_ = np.array([(el - up)[2] * -1, 0, (el - up)[0]]); top_ /= np.linalg.norm(top_); c0 = c + top_ * (.030 * np.where(k, 1 - .35 * t1, .65 - .5 * t2) * (1 - cuff))[:, None]; A = c0 + (Q - c0) * wide[:, None]; d = (wr - el) / np.linalg.norm(wr - el); A += d * (np.where(k, 0, t2) * (.022 + .050 * w))[:, None] * (1 - cuff[:, None] * .35)  # extra sleeve length, held at the wrist: it pushes up into rings
    ctr = np.array([0, .008, 0]); T = Q.copy(); top = sm(1.44, 1.24, Q[:, 2]); f = 1 + (-.02 + .36 * w) * top; T[:, 0] = Q[:, 0] * f; T[:, 1] = ctr[1] + (Q[:, 1] - ctr[1]) * (1 + (-.02 + .44 * w) * top); T[:, 2] = np.where(Q[:, 2] < 1.28, 1.28 - (1.28 - Q[:, 2]) * (1.0 + .02 * w + .36 * l), Q[:, 2]); T[:, 2] -= (.05 * w) * sm(.10, .19, x) * sm(1.05, 1.30, Q[:, 2]) * sm(1.47, 1.38, Q[:, 2])  # deep armholes
    hem = 1 - .10 * sm(.055, .012, Q[:, 2] - .80) * sm(-.002, .012, Q[:, 2] - .80 + .012); T[:, 0] *= hem; T[:, 1] = .008 + (T[:, 1] - .008) * hem  # a drawcord holds the hem in
    R = T * (1 - out[:, None]) + A * out[:, None]; return R * np.stack([s, s * 0 + 1, s * 0 + 1], 1)
SHIN = (np.array([.122, -.006, .30]), np.array([.117, .010, .06]))  # the middle of a trouser leg inside the highback
def pants(B, n):
    J = B['J']; g = Grid([-.36, -.26, .03], [.36, .28, 1.10], .0125); D = g.body(B) - .020; P = g.P.copy(); P[..., 0] = np.abs(P[..., 0]); z = P[..., 2]; hp, kn = J['thighL'], J['calfL']
    T = cone(P, [.0, .005, 1.10], [.055, .012, .90], .130, .138, .84); T = smin(T, cone(P, [0, .012, .90], [.03, .012, .80], .115, .085), .05); T = smin(T, cone(P, hp + [.008, .012, 0], kn + [0, .004, 0], .112, .098), .05); T = smin(T, cone(P, kn + [0, .004, 0], SHIN[0], .098, .090), .04); T = smin(T, cone(P, *SHIN, .090, .090), .03)
    D = np.where(z < .34, T, smin(D, T, .02)); D = np.where(z > .80, np.minimum(D, cone(P, [0, .010, .95], [.01, .012, .845], .10, .055)), np.maximum(D, .010 - P[..., 0])); V, F = g.mesh(D, 'pants'); o = mesh('pants', V, F); orient(o); slice_(o, [0, 0, 1.055], [0, 0, 1]); slice_(o, [0, .02, .090], [0, .10, -1])
    even(o, n); V = arr(o.data).astype('f8'); F = faces(o)
    def own(V, W):  # the last hand's breadth stays with the boot: it stands on the strap and inside the highback
        for s in 'LR':
            for b in ('foot', 'toe'): W[:, BI['calf' + s]] += W[:, BI[b + s]]; W[:, BI[b + s]] = 0
            t = sm(.29, .13, V[:, 2]); c = W[:, BI['calf' + s]].copy(); W[:, BI['foot' + s]] = c * t; W[:, BI['calf' + s]] = c * (1 - t)
        return W
    return o, V, F, weigh(B, V, F, 16, own)
def size_pants(J, V, w, l):  # flat, a very wide one is 41 cm across the thigh, 38 at the knee and 33 at the hem
    V = V.copy(); s = np.where(V[:, 0] < 0, -1., 1.); Q = V * np.stack([s, s * 0 + 1, s * 0 + 1], 1); hp, kn = J['thighL'], J['calfL']; near = lambda a, b: a + (np.clip((Q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1))[:, None] * (b - a); C_ = [near(hp, kn), near(kn, SHIN[0]), near(*SHIN)]; dd = np.stack([np.linalg.norm(Q - c, axis=1) for c in C_], 1); i = np.where(Q[:, 2] > kn[2], 0, np.where(Q[:, 2] > SHIN[0][2], 1, 2)); c = np.stack(C_, 1)[np.arange(len(Q)), i]
    leg = sm(.89, .72, Q[:, 2]); z = Q[:, 2]; f = np.interp(z, [.06, .16, .30, .50, .80], [-.09 + .30 * w, -.09 + .33 * w, -.12 + .42 * w, -.12 + .40 * w, -.08 + .28 * w]); L = c + (Q - c) * (1 + f)[:, None]; L[:, 0] = np.maximum(L[:, 0], .004); H = Q.copy(); t = sm(1.05, .92, z); H[:, 0] *= 1 + (-.02 + .08 * w) * t; H[:, 1] = .012 + (Q[:, 1] - .012) * (1 + (-.02 + .08 * w) * t)
    R = H * (1 - leg[:, None]) + L * leg[:, None]; mid = sm(.09, .0, Q[:, 0]) * sm(.95, .84, z) * sm(.62, .76, z); R[:, 2] -= mid * (.02 + .075 * w)  # low crotch
    R[:, 2] = np.where(R[:, 2] < .46, .46 - (.46 - R[:, 2]) * (.94 + .03 * w + .22 * l), R[:, 2]); return R * np.stack([s, s * 0 + 1, s * 0 + 1], 1)
def hood(B, n):  # an open bag round the head, sewn on at the neck; how it lies is worked out in drape.py
    g = Grid([-.24, -.24, 1.38], [.24, .30, 1.98], .0115); P = g.P; y, z = P[..., 1], P[..., 2]; e = lambda c, r: (np.linalg.norm((P - np.array(c)) / np.array(r), axis=-1) - 1) * min(r)
    D = smin(e([0, .020, 1.725], [.135, .175, .170]), cone(P, [0, .025, 1.44], [0, .030, 1.64], .098, .128, 1.0), .05); V, F = g.mesh(D, 'hood'); o = mesh('hood', V, F); orient(o); slice_(o, [0, 0, 1.488], [0, -.12, -1]); slice_(o, [0, -.075, 1.70], [0, -1, .10]); even(o, n); V = arr(o.data).astype('f8'); W = np.zeros((len(V), len(BONES)), 'f4'); W[:, BI['spine2']] = 1; return o, V, faces(o), W
ANK = np.array([.11697, .01453, .10162]); TO = np.array([.24737, -.96892, 0.]); RI = np.array([.96892, .24737, 0.]); LOW = -.022; MID = -.062; UP = .023  # the left ankle, which way that foot points, its outside; the underside of the sole; the middle of the boot is 62 mm ahead of the ankle; the sole stands 23 mm above the topsheet
wld = lambda q: ANK * [1, 1, 0] + (q[..., :1] - MID) * TO + q[..., 2:] * RI + np.stack([q[..., 0] * 0, q[..., 0] * 0, q[..., 1] + LOW], -1)  # (forward, up from the ground, outside) -> body axes
def both(V, F, W): n = len(V); W2 = W.copy(); a, b = BI['clavL'], BI['clavR']; W2[:, b:b + 12] = W[:, a:a + 12]; W2[:, a:a + 12] = 0; return np.concatenate([V, V * [-1, 1, 1]]), F + [tuple(i + n for i in f)[::-1] for f in F], np.concatenate([W, W2])  # the left one and its mirror image
def gear(d, all_=False, skin_='b'):  # (forward, up, outside) is left-handed in the body's axes, so faces turn over. The boots as gear.py left them, for both feet; with all_ also the pads of the highbacks and the ankle straps
    z = np.load(d + '/gear.npz'); V = z[skin_ + 'V'].astype('f8'); F = [tuple(int(i) for i in f)[::-1] for f in z[skin_ + 'F']]; W = np.zeros((len(V), len(BONES)), 'f4'); t = sm(.10, .20, V[:, 2]); W[:, BI['calfL']] = t; W[:, BI['footL']] = 1 - t; o = [both(V, F, W)]
    if all_:
        for ms in ((14,), (17,)): m = np.isin(z['kM'], ms); ix = np.cumsum(m) - 1; V = wld(z['kV'][m] - [0, UP, 0]); F = [tuple(int(ix[i]) for i in f)[::-1] for f in z['kF'] if m[f[0]]]; W = np.zeros((len(V), len(BONES)), 'f4'); W[:, BI['footL']] = 1; o.append(both(V, F, W))
    return o
def save(path, V, F, W): np.savez_compressed(path, V=V.astype('f4'), F=np.array([f if len(f) == 4 else (*f, -1) for f in F], 'i4'), W=W)
def finer(V, F, W, k=1):  # every quad in four, k times; the first points stay the same ones. Also returns each old quad's grid of new points
    n0 = len(V); G = np.array([[[f[0], f[3]], [f[1], f[2]]] for f in F])
    for _ in range(k):
        m = G.shape[1]; o = np.zeros((len(G), 2 * m - 1, 2 * m - 1), int); o[:, ::2, ::2] = G; key = {}; P = []; n = len(V)
        def mid(a, b, i):  # one new point for both quads on an edge
            q = (min(a, b), max(a, b))
            if q not in key: key[q] = n + len(P); P.append(q)
            return key[q]
        E1 = [(f, 2 * i + 1, 2 * j, G[f, i, j], G[f, i + 1, j]) for f in range(len(G)) for i in range(m - 1) for j in range(m)] + [(f, 2 * i, 2 * j + 1, G[f, i, j], G[f, i, j + 1]) for f in range(len(G)) for i in range(m) for j in range(m - 1)]
        for f, i, j, a, b in E1: o[f, i, j] = mid(int(a), int(b), 0)
        P = np.array(P); c = o[:, 1::2, 1::2]; nc = n + len(P); o[:, 1::2, 1::2] = nc + np.arange(c.size).reshape(c.shape); q = np.stack([G[:, :-1, :-1], G[:, 1:, :-1], G[:, 1:, 1:], G[:, :-1, 1:]], -1).reshape(-1, 4)
        V = np.concatenate([V, (V[P[:, 0]] + V[P[:, 1]]) / 2, V[q].mean(1)]); W = np.concatenate([W, (W[P[:, 0]] + W[P[:, 1]]) / 2, W[q].mean(1)]); G = o
    F = np.stack([G[:, :-1, :-1], G[:, 1:, :-1], G[:, 1:, 1:], G[:, :-1, 1:]], -1).reshape(-1, 4); return V, [tuple(int(i) for i in f) for f in F], W, G
def relax(V, F, it, k=.5):  # evens a net out; its open edges only move along themselves
    E = np.array(sorted({(min(a, b), max(a, b)) for f in F for a, b in zip(f, f[1:] + f[:1])})); cnt = {}
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]): q = (min(a, b), max(a, b)); cnt[q] = cnt.get(q, 0) + 1
    rim = np.array([q for q, c in cnt.items() if c == 1]); on = np.zeros(len(V), bool); on[rim.ravel()] = True; E = E[~(on[E[:, 0]] | on[E[:, 1]])] if 0 else E; I, K = np.concatenate([E, E[:, ::-1]]).T; ok = ~on[I]; I2, K2 = np.concatenate([rim, rim[:, ::-1]]).T; I, K = np.concatenate([I[ok], I2]), np.concatenate([K[ok], K2]); n = np.bincount(I, minlength=len(V))[:, None]; V = V.copy()
    for _ in range(it): S = np.stack([np.bincount(I, V[K, c], len(V)) for c in range(V.shape[1])], 1) / np.maximum(n, 1); V = V * (1 - k) + S * k
    return V
class Part:  # pieces of a hard object: points, quads, a material number and two coordinates to draw with
    def __init__(s): s.V, s.F, s.M, s.U = [], [], [], []; s.n = 0
    def add(s, V, F, m, U=None): V = np.asarray(V, 'f8').reshape(-1, 3); s.V.append(V); s.F += [tuple(i + s.n for i in f) for f in F]; s.M.append(np.full(len(V), m)); s.U.append(np.zeros((len(V), 2)) if U is None else np.asarray(U, 'f8').reshape(-1, 2)); s.n += len(V)
    def sheet(s, P, m, U=None, loop=False, flip=False):  # rows of points
        P = np.asarray(P, 'f8'); a, b = P.shape[:2]; F = []
        for i in range(a - 1 + loop):
            for j in range(b - 1): q = (i % a * b + j, i % a * b + j + 1, (i + 1) % a * b + j + 1, (i + 1) % a * b + j); F.append(q[::-1] if flip else q)
        s.add(P, F, m, U)
    def solid(s, outer, inner, m, mi=None, U=None):  # two sheets closed along their edges, corners kept sharp
        o, i = np.asarray(outer, 'f8'), np.asarray(inner, 'f8'); s.sheet(o, m, U); s.sheet(i, m if mi is None else mi, U, flip=True)
        for A, B, f in ((o[0], i[0], 0), (o[-1], i[-1], 1), (o[:, 0], i[:, 0], 1), (o[:, -1], i[:, -1], 0)): s.sheet(np.stack([A, B]), m, flip=not f)
    def box(s, c, ax, h, m, r=.0):  # a block with its long edges broken
        ax = np.asarray(ax, 'f8'); c = np.asarray(c, 'f8'); h = np.asarray(h, 'f8'); r = min(r, *(h * .9)); ring = [(-1, -1 + 0j)]; q = [(-h[0] + r, -h[1]), (h[0] - r, -h[1]), (h[0], -h[1] + r), (h[0], h[1] - r), (h[0] - r, h[1]), (-h[0] + r, h[1]), (-h[0], h[1] - r), (-h[0], -h[1] + r)]
        for a, b in zip(q, q[1:] + q[:1]): s.sheet([[c + ax[0] * p[0] + ax[1] * p[1] + ax[2] * z for z in (-h[2], h[2])] for p in (a, b)], m)
        for z in (-1, 1): s.add([c + ax[0] * p[0] + ax[1] * p[1] + ax[2] * h[2] * z for p in q], [t[::-z] for t in ((0, 1, 2, 3), (0, 3, 4, 7), (4, 5, 6, 7))], m)
    def tube(s, P, r, m, k=6):
        P = np.asarray(P, 'f8'); d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; a = np.cross(d, [0, 0, 1.]); a /= np.linalg.norm(a, axis=1)[:, None] + 1e-9; b = np.cross(d, a); th = np.linspace(0, 2 * np.pi, k + 1)[:-1]; s.sheet(np.stack([P + r * (a * math.cos(t) + b * math.sin(t)) for t in th]), m, loop=True)
    def done(s): return np.concatenate(s.V), s.F, np.concatenate(s.M), np.concatenate(s.U)
if __name__ == '__main__':
    B = load(args[0]); out = args[1]; [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; x = 0; gm = material('g', (.35, .42, .32)); pm = material('p', (.24, .24, .27)); bm_ = material('b', (.5, .47, .42)); sk = material('skin', (.78, .55, .44))
    jo, V, F, W = jacket(B, int(args[2])); save(out + '/jacket.npz', V, F, W); po, Vp, Fp, Wp = pants(B, int(args[3])); save(out + '/pants.npz', Vp, Fp, Wp); ho, Vh, Fh, Wh = hood(B, int(args[4])); save(out + '/hood.npz', Vh, Fh, Wh); Vb, Fb, Wb = gear(out)[0]
    [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]
    for w, l in ((0, 0), (.5, .3), (1, 0), (1, 1)): O = np.array([x, 0, 0]); mesh('b', B['V'] + O, B['F'], sk); mesh('j', size_jacket(B['J'], V, w, l) + O, F, gm); mesh('p', size_pants(B['J'], Vp, w, l) + O, Fp, pm); mesh('o', Vb + O, Fb, bm_); mesh('h', Vh + O, Fh, gm); x += 1.5
    shoot(args[1] + '/cut', [(15, 5), (180, 5)], look=(2.25, 0, .85), dist=9, w=1700, h=600, lens=52)
