# The helicopter, built from numbers: a light single-engine mountain machine of the size used for heli skiing. Own design, own livery.
#   blender -b --factory-startup -P tools/heli/model.py -- assets/heli/heli.png [folder for preview pictures]
# Axes in here: x to the right, y forward, z up, metres, the rotor mast at x = y = 0 and the snow under the skids at z = 0. The game file has y up and the nose at -z.
# Sizes after published data of the class: body 10.9 m, main rotor 10.69 m with three blades of 0.35 m, tail rotor 1.86 m, cabin 1.87 m wide, skids 2.17 m apart, hub 3.1 m up.
import bpy, bmesh, math, sys, json, zlib, struct, os
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ARG = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['heli.png']
OUT, SHOW = ARG[0], ARG[1] if len(ARG) > 1 else None
# what things are made of; the shader has the same list
MATS = ['paint', 'cowl', 'glass', 'rubber', 'metal', 'steel', 'black', 'trim', 'seat', 'screen', 'red', 'green', 'white', 'lamp', 'exhaust', 'blade', 'jacket', 'trousers', 'skin', 'helmet', 'visor', 'board', 'grille', 'belt', 'snow', 'fin', 'none']
M = {k: i for i, k in enumerate(MATS)}

# ------------------------------------------------------------------ helpers
def pchip(x, y):  # a smooth curve through points that never overshoots them (Fritsch and Carlson)
    x, y = np.asarray(x, float), np.asarray(y, float); h = np.diff(x); d = np.diff(y) / h; m = np.zeros_like(y); a, b = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
    with np.errstate(divide='ignore', invalid='ignore'): m[1:-1] = np.where(d[:-1] * d[1:] > 0, (a + b) / (a / d[:-1] + b / d[1:]), 0)
    m[0], m[-1] = d[0], d[-1]
    def f(q):
        q = np.clip(np.asarray(q, float), x[0], x[-1]); i = np.clip(np.searchsorted(x, q, side='right') - 1, 0, len(x) - 2); t = (q - x[i]) / h[i]
        return (1 + 2 * t) * (1 - t) ** 2 * y[i] + t * (1 - t) ** 2 * h[i] * m[i] + t * t * (3 - 2 * t) * y[i + 1] + t * t * (t - 1) * h[i] * m[i + 1]
    return f

def obj(name, V, F, mat='black', smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in F]); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for k in MATS: me.materials.append(bpy.data.materials[k])
    k = mat if isinstance(mat, (list, np.ndarray)) else [M[mat]] * len(me.polygons); me.polygons.foreach_set('material_index', np.asarray(k, np.int32)); me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons)); me.update(); return o

def fix(o):  # normals outward
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o

def bake(o):  # modifiers become the mesh
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); old = o.data; o.data = me; bpy.data.meshes.remove(old); return o

def cut(a, b, op='DIFFERENCE', keep=False):
    m = a.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.object = b; m.solver = 'MANIFOLD'; n = len(a.data.polygons)
    try: m.material_mode = 'INDEX'
    except Exception: pass
    bake(a)
    if not len(a.data.polygons) or (len(a.data.polygons) == n and op == 'DIFFERENCE'): print('  boolean did nothing:', a.name, op, b.name, len(a.data.polygons))
    if not keep: bpy.data.objects.remove(b)
    return a

def copy(o, name=None): q = o.copy(); q.data = o.data.copy(); q.name = name or o.name; bpy.context.collection.objects.link(q); return q

def join(name, L):
    V, F, K, S = [], [], [], []
    for o in L:
        b = len(V); V += [tuple(o.matrix_world @ v.co) for v in o.data.vertices]
        for p in o.data.polygons: F.append([i + b for i in p.vertices]); K.append(p.material_index); S.append(p.use_smooth)
    q = obj(name, V, F, K); q.data.polygons.foreach_set('use_smooth', S)
    for o in L: bpy.data.objects.remove(o)
    return q

def mirror(o): q = copy(o); q.data.transform(Matrix.Scale(-1, 4, (1, 0, 0))); q.data.flip_normals(); return q
def both(o): return join(o.name, [o, mirror(o)])
def only(o, f):  # keep the faces for which f(centre, face) holds
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[p for p in bm.faces if not f(p.calc_center_median(), p)], context='FACES'); bm.to_mesh(o.data); bm.free(); return o

def rounded(P, r, seg=5):  # polygon with round corners; r may differ from corner to corner
    n = len(P); R = r if isinstance(r, (list, tuple)) else [r] * n; o = []
    for i in range(n):
        a, b, c = (np.array(P[j % n], float) for j in (i - 1, i, i + 1)); u, v = (a - b), (c - b); lu, lv = np.linalg.norm(u), np.linalg.norm(v); u /= lu; v /= lv; t = math.acos(np.clip(u @ v, -1, 1)); q = min(R[i], .48 * min(lu, lv) * math.tan(t / 2)); d = q / math.tan(t / 2)
        if q < 1e-4: o.append(b); continue
        m = (u + v) / np.linalg.norm(u + v); ce = b + m * q / math.sin(t / 2); p0, p1 = b + u * d - ce, b + v * d - ce; w = math.pi - t
        for k in range(seg + 1): s = k / seg; o.append(ce + (p0 * math.sin((1 - s) * w) + p1 * math.sin(s * w)) / math.sin(w))
    return np.array(o)

def prism(P, ax, a, b, mat='rubber'):  # polygon drawn in the plane across ax (0: (y, z), 1: (x, z), 2: (x, y)) and pushed from a to b
    n = len(P); A = np.zeros((2 * n, 3)); k = [i for i in range(3) if i != ax]; A[:n, k] = P; A[n:, k] = P; A[:n, ax] = a; A[n:, ax] = b
    return fix(obj('prism', A, [list(range(n)), list(range(n, 2 * n))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)], mat, False))

def box(c, s, mat='black', bevel=0., rot=None, seg=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.transform(bm, matrix=Matrix.Diagonal((*s, 1)), verts=bm.verts)
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, affect='EDGES', profile=.5)
    m = Matrix.Translation(c) @ (rot.to_4x4() if rot else Matrix()); bmesh.ops.transform(bm, matrix=m, verts=bm.verts); V = [v.co[:] for v in bm.verts]; F = [[v.index for v in f.verts] for f in bm.faces]; bm.free(); return obj('box', V, F, mat, bool(bevel))

def curve(P, n=8):  # Catmull and Rom through the points
    P = [np.array(p, float) for p in P]; Q = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]; o = []
    for i in range(1, len(Q) - 2):
        for k in range(n): t = k / n; a, b, c, d = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(o + [P[-1]])

def tube(P, r, mat='metal', n=10, flat=None, up=(0, 0, 1), caps=True):  # r: number, or one per point; flat: (across, up) stretches the section
    P = np.array(P, float); m = len(P); R = np.full(m, r) if np.isscalar(r) else np.asarray(r, float); V, F = [], []; u0 = np.array(up, float)
    for i in range(m):
        t = P[min(i + 1, m - 1)] - P[max(i - 1, 0)]; t /= np.linalg.norm(t); s = np.cross(t, u0)
        if np.linalg.norm(s) < .05: s = np.cross(t, [1., 0, 0])
        s /= np.linalg.norm(s); u = np.cross(s, t); fx, fy = flat or (1, 1)
        for k in range(n): a = 2 * math.pi * k / n; V.append(P[i] + R[i] * (s * math.cos(a) * fx + u * math.sin(a) * fy))
    for i in range(m - 1):
        for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; F.append([a, b, b + n, a + n])
    if caps: F += [list(range(n))[::-1], [(m - 1) * n + k for k in range(n)]]
    return fix(obj('tube', V, F, mat))

def lathe(P, c=(0, 0, 0), axis=(0, 0, 1), mat='metal', n=20):  # P: (radius, height) from bottom to top
    ax = Vector(axis).normalized(); q = Vector((0, 0, 1)).rotation_difference(ax); V, F = [], []; m = len(P)
    for r, h in P:
        for k in range(n): a = 2 * math.pi * k / n; V.append(Vector(c) + q @ Vector((max(r, 1e-4) * math.cos(a), max(r, 1e-4) * math.sin(a), h)))
    for i in range(m - 1):
        for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; F.append([a, b, b + n, a + n])
    return fix(obj('lathe', V, F + [list(range(n)), [(m - 1) * n + k for k in range(n)]], mat))

def wing(S, mat, n=12, camber=0.):  # sections: (leading edge, chord vector, thickness, normal)
    t = (1 - np.cos(np.linspace(0, math.pi, n))) / 2; y = 5 * (.2969 * np.sqrt(t) - .1260 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1036 * t ** 4); V, F = [], []; m = 2 * n - 2
    for le, ch, th, no in S:
        le, ch, no = np.array(le, float), np.array(ch, float), np.array(no, float); no /= np.linalg.norm(no); mid = camber * 4 * t * (1 - t) * np.linalg.norm(ch)
        up = [le + ch * t[i] + no * (y[i] * th + mid[i]) for i in range(n)]; lo = [le + ch * t[i] + no * (-y[i] * th + mid[i]) for i in range(n - 2, 0, -1)]; V += up + lo
    for i in range(len(S) - 1):
        for k in range(m): a, b = i * m + k, i * m + (k + 1) % m; F.append([a, b, b + m, a + m])
    F += [list(range(m)), [(len(S) - 1) * m + k for k in range(m)]]; return fix(obj('wing', V, F, mat))

# ------------------------------------------------------------------ the body: a super-ellipse for every station from nose to tail
NOSE = 3.33
B = np.array([  # y, half width, bottom, widest, top, roundness above and below
    [3.33, 0, 1.03, 1.03, 1.03, 2, 2], [3.30, .205, .895, 1.03, 1.175, 2, 2], [3.22, .37, .79, 1.03, 1.315, 2, 2.05], [3.05, .545, .685, 1.035, 1.495, 2.05, 2.1], [2.80, .69, .595, 1.05, 1.715, 2.1, 2.2], [2.45, .805, .525, 1.08, 1.945, 2.2, 2.4], [2.05, .88, .48, 1.11, 2.115, 2.35, 2.65],
    [1.60, .92, .457, 1.14, 2.212, 2.6, 2.9], [1.20, .935, .45, 1.15, 2.255, 2.8, 3.0], [.70, .94, .45, 1.16, 2.275, 3.0, 3.1], [.10, .94, .45, 1.17, 2.28, 3.1, 3.1], [-.50, .935, .46, 1.19, 2.28, 3.1, 3.1], [-1.0, .895, .495, 1.23, 2.265, 3.0, 3.0], [-1.5, .79, .60, 1.32, 2.235, 2.9, 2.8],
    [-2.0, .635, .80, 1.46, 2.195, 2.7, 2.6], [-2.5, .475, 1.07, 1.61, 2.155, 2.45, 2.35], [-2.9, .375, 1.28, 1.70, 2.125, 2.25, 2.2], [-3.3, .315, 1.42, 1.765, 2.11, 2.1, 2.1], [-4.0, .28, 1.51, 1.80, 2.095, 2, 2], [-5.0, .238, 1.615, 1.855, 2.095, 2, 2], [-6.0, .196, 1.715, 1.91, 2.105, 2, 2],
    [-6.6, .165, 1.78, 1.945, 2.11, 2, 2], [-6.9, .13, 1.83, 1.96, 2.09, 2, 2], [-7.02, .07, 1.90, 1.965, 2.03, 2, 2], [-7.05, 0, 1.965, 1.965, 1.965, 2, 2]])
BF = [pchip(np.sqrt(NOSE - B[:, 0]), B[:, k]) for k in range(1, 7)]
def body(y): s = np.sqrt(np.maximum(0, NOSE - np.asarray(y, float))); return [f(s) for f in BF]
C = np.array([  # the engine cowling on the roof: y, half width, foot, foot, top, roundness
    [1.17, 0, 2.20, 2.20, 2.20, 2.1, 2], [1.14, .13, 2.12, 2.14, 2.30, 2.1, 2], [1.02, .28, 2.06, 2.10, 2.40, 2.15, 2], [.75, .43, 2.0, 2.06, 2.515, 2.3, 2], [.40, .53, 1.95, 2.04, 2.62, 2.55, 2], [0, .575, 1.95, 2.03, 2.685, 2.75, 2], [-.5, .585, 1.95, 2.03, 2.71, 2.85, 2], [-1.0, .575, 1.95, 2.03, 2.70, 2.85, 2],
    [-1.5, .545, 1.95, 2.03, 2.66, 2.75, 2], [-2.0, .49, 1.95, 2.04, 2.59, 2.6, 2], [-2.4, .42, 1.95, 2.06, 2.505, 2.4, 2], [-2.7, .335, 2.0, 2.10, 2.43, 2.2, 2], [-2.86, .24, 2.08, 2.16, 2.385, 2.05, 2], [-2.92, 0, 2.25, 2.25, 2.25, 2, 2]])
CF = [pchip(-C[:, 0], C[:, k]) for k in range(1, 7)]
def cowl(y): return [f(-np.asarray(y, float)) for f in CF]

def ring(p, n, d=0.):  # n points, evenly spread within every quarter
    W, b, m, t, nu, nl = (float(q) for q in p); W, b, t = max(W - d, 1e-4), min(b + d, m - 1e-4), max(t - d, m + 1e-4); o = []
    for q in range(4):
        a = np.linspace(0, math.pi / 2, 60); up = q < 2; e = nu if up else nl; H = t - m if up else m - b; c, s = np.cos(a) ** (2 / e) * W, np.sin(a) ** (2 / e) * H
        X, Z = {0: (c, m + s), 1: (-c[::-1], m + s[::-1]), 2: (-c, m - s), 3: (c[::-1], m - s[::-1])}[q]; L = np.concatenate([[0], np.cumsum(np.hypot(np.diff(X), np.diff(Z)))]); g = np.linspace(0, L[-1], n // 4 + 1)[:-1]; o.append(np.stack([np.interp(g, L, X), np.interp(g, L, Z)], 1))
    return np.concatenate(o)

def loft(name, f, Y, n, mat, d=0., floor=None):  # closed at both ends
    V, F = [], []
    for y in Y:
        for x, z in ring(f(y), n, d): V.append((x, y, z if floor is None else max(z, floor)))
    m = len(Y)
    for i in range(m - 1):
        for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; F.append([a, a + n, b + n, b])
    F += [list(range(n)), [(m - 1) * n + k for k in range(n)][::-1]]; return fix(obj(name, V, F, mat))

def side_x(y, z, f=body):  # half width of the body at this station and height
    W, b, m, t, nu, nl = f(y); up = z >= m; H, e = (t - m, nu) if up else (m - b, nl); return float(W * max(0, 1 - abs((z - m) / H) ** e) ** (1 / e))
def top_z(y, x, f=body): W, b, m, t, nu, nl = f(y); return float(m + (t - m) * max(0, 1 - abs(x / W) ** nu) ** (1 / nu))
def low_z(y, x): W, b, m, t, nu, nl = body(y); return float(m - (m - b) * max(0, 1 - abs(x / W) ** nl) ** (1 / nl))
def grad(P, f):  # true normal of the surface, so that reflections run smoothly over every cut
    def F(x, y, z): W, b, m, t, nu, nl = f(y); up = z >= m; H, e = np.where(up, t - m, m - b), np.where(up, nu, nl); return (np.abs(x) / np.maximum(W, 1e-3)) ** e + (np.abs(z - m) / np.maximum(H, 1e-3)) ** e
    x, y, z = P.T; h = 2e-3; y = np.minimum(y, NOSE - .02) if f is body else np.clip(y, -2.88, 1.15); N = np.stack([F(x + h, y, z) - F(x - h, y, z), F(x, y + h, z) - F(x, y - h, z), F(x, y, z + h) - F(x, y, z - h)], 1); return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)

# ------------------------------------------------------------------ outlines seen from the side (y, z); the decal sheet is drawn from the same lists
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from outlines import WINDSCREEN, CHIN, FRONTWIN, REARWIN, REARDOOR, FRONTDOOR, ROUND
for k in MATS: bpy.data.materials.new(k)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)

PARTS = {}
def hull(n=96, rings=132):
    Y = NOSE - np.linspace(.03, math.sqrt(NOSE + 7.05) - .001, rings) ** 2; outer = loft('outer', body, Y, n, 'paint')
    Yi = np.linspace(2.93, -.625, 58); inner = loft('inner', body, Yi, 72, 'trim', .03, .665); cut(outer, inner)
    scr = lambda s: prism(rounded(WINDSCREEN, ROUND['WINDSCREEN']), 0, .028 * s, 1.3 * s); chin = lambda s: prism(rounded(CHIN, ROUND['CHIN']), 0, .13 * s, 1.3 * s); roof = lambda s: prism(rounded([(.15 * s, 1.40), (.66 * s, 1.34), (.66 * s, 1.03), (.15 * s, 1.03)], .06), 2, 2.0, 2.6)
    W = [scr(1), scr(-1), chin(1), chin(-1), roof(1), roof(-1), prism(rounded(FRONTWIN, ROUND['FRONTWIN']), 0, -1.3, 1.3), prism(rounded(REARWIN, ROUND['REARWIN']), 0, -1.3, 1.3)]
    pane = loft('pane', body, Y[:100], n, 'glass', .009); G = []
    for w in W: q = copy(pane); c = copy(w); c.data.polygons.foreach_set('material_index', [M['none']] * len(c.data.polygons)); cut(q, c, 'INTERSECT'); G.append(only(q, lambda c, p: p.material_index == M['glass'] and c.y > -.62))
    bpy.data.objects.remove(pane)
    for w in W: cut(outer, w)
    door = copy(outer, 'door'); cut(door, prism(rounded(REARDOOR, ROUND['REARDOOR']), 0, -1.4, -.45, 'rubber'), 'INTERSECT'); big = [(y + (.006 if y > 0 else -.006), z + (.006 if z > 1 else -.006)) for y, z in REARDOOR]; cut(outer, prism(rounded(big, .075), 0, -1.4, -.45, 'rubber'))
    PARTS['doorglass'] = [only(copy(G[7]), lambda c, p: c.x < 0)]; only(G[7], lambda c, p: c.x > 0); PARTS['glass'] = G; return outer, door

print('hull'); HULL, DOOR = hull()

# ------------------------------------------------------------------ cowling with its air intakes and the exhaust
def engine():
    Y = np.concatenate([np.linspace(1.165, 1.0, 9), np.linspace(.95, -2.7, 52), np.linspace(-2.74, -2.915, 9)]); c = loft('cowling', cowl, Y, 72, 'cowl'); L = []
    for s in (1, -1):
        P = rounded([(.60, 2.30), (.60, 2.47), (.02, 2.55), (.02, 2.30)], .05); cut(c, prism(P, 0, .36 * s, .8 * s, 'black')); g = np.array(P); a = [(side_x(y, z, cowl) * .0 + .43) * s for y, z in g]; L.append(obj('screen', [(x, y, z) for x, (y, z) in zip(a, g)], [list(range(len(g)))], 'grille', False))
        for y in (.46, .31, .16): L.append(tube([(.44 * s, y, 2.31), (.44 * s, y, 2.52)], .006, 'black', 6))
        L.append(box((side_x(-1.55, 2.38, cowl) * s, -1.55, 2.38), (.02, .42, .16), 'black', .006))  # oil cooler outlet with slats
        for k in range(5): L.append(box(((side_x(-1.55, 2.38, cowl) + .012) * s, -1.38 - k * .085, 2.38), (.022, .012, .15), 'cowl', .003, Matrix.Rotation(.5 * s, 3, 'Z')))
        for y in (.85, -.25, -1.05, -1.95): L.append(box(((side_x(y, 2.27, cowl) + .004) * s, y, 2.27), (.014, .045, .028), 'steel', .004))  # latches
    hole = tube([(0, -2.62, 2.40), (0, -3.2, 2.47)], .145, 'black', 28); cut(c, hole)
    p = [(0, -2.40, 2.375), (0, -2.70, 2.41), (0, -2.98, 2.448), (0, -3.20, 2.485)]; out = tube(p, [.135, .138, .145, .152], 'exhaust', 32); inn = tube([(0, -2.62, 2.40), (0, -2.98, 2.448), (0, -3.3, 2.50)], [.128, .139, .147], 'black', 32); cut(out, inn); L.append(out); L.append(tube([(0, -2.93, 2.442), (0, -2.955, 2.445)], .1545, 'steel', 32))
    L.append(lathe([(.17, 2.62), (.165, 2.72), (.12, 2.76), (.10, 2.78)], (0, 0, 0), mat='cowl', n=32)); return [c] + L
print('engine'); ENGINE = engine()

# ------------------------------------------------------------------ tail: fins, stabiliser, gearbox, guard, lights
def tail():
    L = [wing([((0, -5.98, 2.02), (0, -.98, 0), .105, (1, 0, 0)), ((0, -6.16, 2.22), (0, -.88, .02), .095, (1, 0, 0)), ((0, -6.55, 2.68), (0, -.76, .05), .08, (1, 0, 0)), ((0, -6.86, 3.03), (0, -.68, .07), .066, (1, 0, 0)), ((0, -6.93, 3.09), (0, -.60, .06), .035, (1, 0, 0))], 'fin', 16),
         wing([((0, -6.10, 1.86), (0, -.80, 0), .09, (1, 0, 0)), ((0, -6.34, 1.52), (0, -.66, 0), .075, (1, 0, 0)), ((0, -6.66, 1.10), (0, -.46, .03), .055, (1, 0, 0)), ((0, -6.71, 1.04), (0, -.38, .03), .03, (1, 0, 0))], 'fin', 14)]
    for s in (1, -1):
        L.append(wing([((.12 * s, -4.68, 1.86), (0, -.44, -.015), .055, (0, 0, -1)), ((1.24 * s, -4.68, 1.86), (0, -.44, -.015), .050, (0, 0, -1))], 'fin', 12, .02)); L.append(wing([((1.245 * s, -4.80, 1.60), (0, -.30, 0), .02, (1, 0, 0)), ((1.25 * s, -4.63, 1.76), (0, -.50, 0), .024, (1, 0, 0)), ((1.25 * s, -4.62, 1.93), (0, -.52, 0), .024, (1, 0, 0)), ((1.245 * s, -4.80, 2.14), (0, -.40, 0), .02, (1, 0, 0))], 'fin', 10))
        L.append(tube([(1.262 * s, -4.60, 1.86), (1.275 * s, -4.63, 1.86), (1.28 * s, -4.68, 1.86), (1.272 * s, -4.74, 1.86)], [.008, .02, .022, .01], 'green' if s > 0 else 'red', 10))
    L += [lathe([(.02, -.20), (.075, -.15), (.10, -.03), (.10, .10), (.07, .17), (.045, .2)], (.05, -6.35, 2.26), (1, 0, 0), 'paint', 20), tube([(.05, -6.62, 2.24), (.05, -6.35, 2.26), (.05, -6.02, 2.17)], [.03, .085, .05], 'paint', 14)]
    L.append(tube(curve([(0, -6.62, 1.32), (0, -6.86, 1.02), (0, -7.12, .90), (0, -7.36, .93)], 6), .016, 'steel', 8)); L.append(lathe([(.028, 0), (.028, .035), (.02, .06), (.004, .068)], (0, -7.18, 3.135), mat='red', n=14)); L.append(lathe([(.018, 0), (.018, .034), (.006, .048)], (0, -7.245, 2.66), (0, -1, 0), 'white', 10))
    for y in (-3.34, -4.62, -5.55): r = body(y); L.append(tube([(0, y + .014, float((r[1] + r[3]) / 2)), (0, y - .014, float((r[1] + r[3]) / 2))], float(r[0]) + .004, 'paint', 40))
    L.append(tube([(0, -2.75, 2.16), (0, -5.95, 2.135)], .034, 'paint', 12)); [L.append(box((0, y, 2.13), (.075, .05, .05), 'steel', .008)) for y in (-3.3, -4.1, -4.9, -5.7)]  # drive shaft on the boom under its cover
    L.append(tube([(0, -3.9, 2.12), (.0, -4.02, 2.50)], [.005, .002], 'black', 6)); L.append(box((0, -3.9, 2.13), (.035, .06, .03), 'black', .008)); return L
print('tail'); TAIL = tail()

# ------------------------------------------------------------------ landing gear, steps, ski basket on the left with boards in it
def gear():
    L = []
    for s in (1, -1):
        P = curve([(1.085 * s, 2.10, .46), (1.085 * s, 1.99, .30), (1.085 * s, 1.80, .13), (1.085 * s, 1.55, .055), (1.085 * s, 1.25, .040), (1.085 * s, .2, .038), (1.085 * s, -1.0, .038), (1.085 * s, -1.52, .038)], 6); L.append(tube(P, .038, 'metal', 14, up=(1, 0, 0)))
        L += [tube([(1.085 * s, -1.50, .038), (1.085 * s, -1.56, .038)], .042, 'black', 14, up=(1, 0, 0)), box((1.085 * s, .15, .004), (.05, 2.3, .012), 'steel', .003)]
        for y in (.98, -.86):
            z0 = low_z(y, .4) + .01; L.append(tube(curve([(.0, y, z0 - .02), (.40 * s, y, z0 - .02), (.62 * s, y, z0 - .055), (.86 * s, y, .30), (1.02 * s, y, .15), (1.082 * s, y, .062)], 6), .036, 'black', 14, (1, 1.05), up=(0, 1, 0))); L += [tube([(1.085 * s, y - .13, .038), (1.085 * s, y + .13, .038)], .049, 'black', 14, up=(1, 0, 0)), box((.36 * s, y, z0 + .005), (.10, .13, .07), 'black', .012)]
        L.append(tube([(1.0 * s, 1.48, .40), (1.0 * s, 1.44, .385), (1.0 * s, -.98 if s > 0 else .62, .385)], .017, 'metal', 10, up=(1, 0, 0)))
        for y in (1.35, .98, -.80) if s > 0 else (1.35, .98, .68): L.append(tube([(1.0 * s, y, .385), (.80 * s, y, .43), (.6 * s, y, .49)], .012, 'metal', 8, up=(0, 1, 0)))
        for y in np.arange(1.32, .72, -.055): L.append(box((1.0 * s, float(y), .4035), (.030, .03, .005), 'black'))
    x0, x1, y0, y1, z0, z1 = -1.40, -1.03, .52, -1.72, .40, .72; W = lambda *p: tube(p, .0085, 'metal', 8, up=(.3, .4, 1)); L += [W((x0, y0, z1), (x0, y1, z1)), W((x1, y0, z1), (x1, y1, z1)), W((x0, y0, z0), (x0, y1, z0)), W((x1, y0, z0), (x1, y1, z0))]
    for y in np.linspace(y0, y1, 6): y = float(y); L += [W((x0, y, z1), (x0, y, z0)), W((x0, y, z0), (x1, y, z0)), W((x1, y, z0), (x1, y, z1))]
    for y in (y0, y1): L.append(W((x0, y, z1), (x1, y, z1)))
    for a, b, c, d in [((x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)), ((x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)), ((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)), ((x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)), ((x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0))]: L.append(obj('mesh', [a, b, c, d], [[0, 1, 2, 3]], 'grille', False))
    for y in (.30, -1.45): L += [tube([(x1, y, z0 + .02), (-.62, y, low_z(y, .62) + .03)], .016, 'steel', 8), tube([(x1, y, z1), (-side_x(y, .86) + .01, y, .86)], .011, 'steel', 8)]
    for k, (x, tilt, m) in enumerate([(-1.31, .08, 0), (-1.21, .05, 1), (-1.12, .10, 2)]):  # snowboards on their edges
        S = []
        for t in np.linspace(-1, 1, 21): e = abs(t); w = .15 * (math.sqrt(max(.03, 1 - ((e - .8) / .2) ** 2)) if e > .8 else .87 + .13 * e / .8); S.append((t * .78, w, .055 * max(0, (e - .74) / .26) ** 1.6))
        V = [(x + (up if m % 2 else -up) + q * .004 + (z - .565) * tilt, -.60 - k * .05 + t, z) for q in (-1, 1) for t, w, up in S for z in (.575 - w, .575 + w)]; n = len(S) * 2; F = [[a + 2 * i, a + 2 * i + 1, a + 2 * i + 3, a + 2 * i + 2] for a in (0, n) for i in range(len(S) - 1)] + [[2 * i + j, 2 * i + 2 + j, n + 2 * i + 2 + j, n + 2 * i + j] for j in (0, 1) for i in range(len(S) - 1)] + [[0, 1, n + 1, n], [n - 2, n - 1, 2 * n - 1, 2 * n - 2]]; L.append(fix(obj('board', V, F, 'board', False)))
    return L
print('gear'); GEAR = gear()

# ------------------------------------------------------------------ small things on the outside
def fittings():
    L = []
    for s in (1, -1):
        for y, z in ((.80, 1.13), (.47, 1.13)) if s > 0 else ((.80, 1.13),): L += [box(((side_x(y, z) + .001) * s, y, z), (.012, .16, .05), 'black', .005), box(((side_x(y, z) + .016) * s, y + .01, z), (.014, .11, .02), 'steel', .005)]
        for z in (.80, 1.16): L.append(tube([((side_x(1.93, z) + .004) * s, 1.952, z - .035), ((side_x(1.93, z) + .004) * s, 1.952, z + .035)], .011, 'steel', 8))  # hinges
        L.append(tube([(((side_x(y, 1.215) + .012) * s), y, 1.215) for y in np.linspace(-.58, -1.66, 12)], .013, 'steel', 8, (1, 1.5)))  # rails of the sliding doors
        L.append(tube([(((side_x(y, 2.185) + .010) * s), y, 2.185) for y in np.linspace(.60, -1.62, 18)], .011, 'steel', 8)); L.append(tube([(((side_x(y, .575) + .010) * s), y, .575) for y in np.linspace(.62, -1.40, 18)], .011, 'steel', 8))
        P = [(1.62, 1.43), (1.9, 1.62), (2.2, 1.78)]; Q = []; arm = []
        for y, x in ((2.86, .10), (2.62, .22), (2.40, .33)): arm.append((x * s, y, top_z(y, x) + .022))
        L += [tube(arm, [.010, .008, .006], 'black', 8), tube([((.33 + d) * s, 2.40 + d * 1.1, top_z(2.40 + d * 1.1, .33 + d) + .010) for d in (-.17, -.08, 0, .08, .17)], .006, 'black', 6), lathe([(.022, -.01), (.022, .02), (.012, .034)], (.10 * s, 2.87, top_z(2.87, .10)), (0, .6, .8), 'black', 12)]  # wipers
        z = low_z(2.42, .42); L += [lathe([(.09, .02), (.088, -.03), (.07, -.052), (.002, -.06)], (.42 * s, 2.42, z + .01), (0, 0, 1), 'lamp', 24), lathe([(.098, .02), (.098, -.02), (.09, -.022)], (.42 * s, 2.42, z + .01), (0, 0, 1), 'steel', 24)]
    L += [tube([(0, 3.02, 1.545), (0, 2.8, top_z(2.8, 0) + .008), (0, 2.45, top_z(2.45, 0) + .008), (0, 2.05, top_z(2.05, 0) + .008), (0, 1.48, top_z(1.48, 0) + .006)], .012, 'black', 8, (1.6, 1))]
    L.append(prism([(1.62, 2.20), (1.44, 2.235), (1.36, 2.52), (1.42, 2.53), (1.56, 2.33)], 0, -.008, .008, 'black')); L.append(prism([(2.52, .54), (2.34, .52), (2.22, .30), (2.28, .29), (2.44, .42)], 0, -.008, .008, 'black'))  # wire cutters
    L += [tube([(.16, 3.20, .80), (.16, 3.36, .775), (.16, 3.62, .775)], [.018, .014, .009], 'steel', 10), tube([(0, 1.25, 2.26), (0, 1.18, 2.54)], [.010, .004], 'black', 8), wing([((0, -.30, .47), (0, -.16, 0), .02, (1, 0, 0)), ((0, -.38, .28), (0, -.09, 0), .014, (1, 0, 0))], 'white', 8), wing([((0, .95, .46), (0, -.14, 0), .02, (1, 0, 0)), ((0, .88, .30), (0, -.08, 0), .014, (1, 0, 0))], 'white', 8), lathe([(.05, 0), (.05, .012), (.03, .024), (.004, .028)], (.30, .86, top_z(.86, .30)), mat='white', n=18), lathe([(.03, .0), (.03, -.03), (.02, -.055), (.003, -.062)], (0, -1.05, low_z(-1.05, 0) + .005), mat='red', n=14)]
    return L
print('fittings'); FIT = fittings()

# ------------------------------------------------------------------ cabin: panel, sticks, seats, belts
def seat(x, y, z, w=.46, tall=.86, lean=.16):
    S = [(y + .26, z - .015, .055), (y + .16, z, .06), (y, z - .012, .06), (y - .14, z - .005, .065), (y - .215, z + .06, .06), (y - .24, z + .20, .055), (y - .24 - lean * .28, z + .46, .052), (y - .24 - lean * .52, z + tall * .78, .05), (y - .24 - lean * .66, z + tall, .045)]; P = curve([(0, a, b) for a, b, _ in S], 4); n = len(P); V, F = [], []; t = [np.interp(i / (n - 1), np.linspace(0, 1, len(S)), [q[2] for q in S]) for i in range(n)]
    prof = [(-.5, .55), (-.47, 1.15), (-.40, 1.3), (-.28, .85), (0, .70), (.28, .85), (.40, 1.3), (.47, 1.15), (.5, .55), (.46, -.5), (0, -.6), (-.46, -.5)]
    for i in range(n):
        d = P[min(i + 1, n - 1)] - P[max(i - 1, 0)]; d /= np.linalg.norm(d); u = np.array([0, d[2], -d[1]]) * -1; u = u if u[2] > -.2 or u[1] > 0 else -u; k = 1 - .30 * max(0, (i / (n - 1) - .82) / .18)
        if u[1] < 0 and i > n // 2: u = -u
        for a, b in prof: V.append((x + a * w * k, P[i][1] + u[1] * b * t[i], P[i][2] + u[2] * b * t[i]))
    m = len(prof)
    for i in range(n - 1):
        for k in range(m): a, b = i * m + k, i * m + (k + 1) % m; F.append([a, b, b + m, a + m])
    return fix(obj('seat', V, F + [list(range(m)), [(n - 1) * m + k for k in range(m)]], 'seat'))

def cabin():
    L = [seat(.42, 1.04, .96), seat(-.42, 1.04, .96)]; R = Matrix.Rotation
    for x in (.63, .21, -.21, -.63): L.append(seat(x, -.24, .94, .40, .80, .06))
    for x in (.42, -.42): L += [box((x, 1.02, .79), (.34, .36, .22), 'black', .03), tube([(x - .13, .72, 1.66), (x - .12, .84, 1.55), (x - .10, .92, 1.25), (x - .05, .98, 1.08)], .021, 'belt', 6, (1, .15), up=(0, 1, .4)), tube([(x + .13, .72, 1.66), (x + .12, .84, 1.55), (x + .10, .92, 1.25), (x + .05, .98, 1.08)], .021, 'belt', 6, (1, .15), up=(0, 1, .4))]
    L += [box((0, -.30, .77), (1.70, .42, .20), 'black', .02), box((0, 1.98, .84), (.26, .72, .36), 'black', .03), box((0, 1.50, .73), (.22, .5, .14), 'black', .03), box((.08, 2.36, 1.20), (.86, .12, .36), 'black', .03, R(-.22, 3, 'X')), box((.08, 2.42, 1.40), (.98, .36, .035), 'black', .014, R(-.10, 3, 'X')), box((.08, 2.52, 1.02), (.5, .3, .5), 'black', .03)]
    q = Matrix.Translation((.08, 2.294, 1.186)) @ R(-.22, 4, 'X'); put = lambda x, z, w, h, m: obj('s', [q @ Vector(v) for v in ((x - w / 2, -.004, z - h / 2), (x + w / 2, -.004, z - h / 2), (x + w / 2, -.004, z + h / 2), (x - w / 2, -.004, z + h / 2))], [[0, 1, 2, 3]], m, False); L += [put(.24, .02, .20, .24, 'screen'), put(.01, .02, .20, .24, 'screen'), put(-.20, .06, .13, .10, 'screen')]
    for x, z in ((-.17, -.075), (-.25, -.075), (-.33, .09), (-.33, 0.0), (-.33, -.09)): c = q @ Vector((x, -.002, z)); L += [lathe([(.036, 0), (.038, .012), (.034, .016)], c, q.to_3x3() @ Vector((0, -1, 0)), 'steel', 18), lathe([(.032, .010), (.001, .0125)], c, q.to_3x3() @ Vector((0, -1, 0)), 'screen', 18)]
    for k in range(4): L.append(box((0, 1.78 + k * .10, 1.028), (.18, .075, .012), 'trim', .004))
    for x in (.42, -.42): L += [tube(curve([(x, 1.66, .67), (x, 1.62, .80), (x, 1.50, .92), (x, 1.44, 1.10)], 5), .011, 'black', 8), tube([(x, 1.44, 1.09), (x + .005, 1.425, 1.17), (x + .008, 1.43, 1.21)], [.019, .017, .020], 'black', 10), tube([(x - .24, .92, .82), (x - .24, 1.26, .97)], .013, 'black', 8), tube([(x - .24, 1.24, .965), (x - .24, 1.37, 1.02)], .021, 'black', 10)] + [tube([(x + d, 2.30, .76), (x + d, 2.36, .90)], .020, 'steel', 8, (2, .5)) for d in (-.10, .10)]
    L += [tube(curve([(.68, 1.55, 2.02), (.70, 1.2, 2.06), (.70, .7, 2.08), (.70, -.3, 2.07)], 4), .012, 'black', 8), box((0, 1.28, 2.16), (.26, .34, .06), 'black', .02), box((0, .55, 1.42), (.05, .04, 1.45), 'trim', .01)]; return L
print('cabin'); CABIN = cabin()

# ------------------------------------------------------------------ people inside: limbs and trunk melted together, then thinned out
def blend(P, mat, faces, vox=.014, soft=6):
    o = join('body', P); m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = vox; m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = soft; bake(o); r = faces / max(1, len(o.data.polygons) * 2); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, r); bake(o); V = [v.co[:] for v in o.data.vertices]; F = [p.vertices[:] for p in o.data.polygons]; bpy.data.objects.remove(o); return obj('body', V, F, mat)

def person(hip, neck, head, hands, knees, feet, kind='pilot', k=1.):
    x = hip[0]; H, N, E = (np.array(q, float) for q in (hip, neck, head)); up = (N - H) / np.linalg.norm(N - H); fwd = np.cross(up, [1., 0, 0]) * -1; fwd = fwd if fwd[1] > 0 else -fwd; J, T, L = [], [], []; sh = [N - up * .055 + np.array([s * .185, 0, 0]) for s in (-1, 1)]
    J.append(tube(curve([H - up * .02, H + up * .14 + fwd * .012, H + up * .30 + fwd * .02, N - up * .10 + fwd * .012, N - up * .02, N + up * .035], 3), np.interp(np.linspace(0, 1, 16), [0, .2, .45, .7, .88, 1], [.15, .165, .17, .165, .10, .065]), 'jacket', 16, (1.18, .84), up=fwd))
    for i, s in enumerate((-1, 1)):
        S, W = sh[i], np.array(hands[i], float); d = W - S; l = min(np.linalg.norm(d), .555); a, b = .295, .27; c = (l * l + a * a - b * b) / (2 * l); h = math.sqrt(max(0, a * a - c * c)); d /= np.linalg.norm(d); p = np.array([s * .7, -.35, -.8]); p -= d * (p @ d); p /= np.linalg.norm(p); Q = S + d * c + p * h
        J.append(tube(curve([N - up * .06 + [s * .06, 0, 0], S, (S + Q) / 2, Q, (Q + W) / 2, W - d * .02], 3), np.interp(np.linspace(0, 1, 16), [0, .2, .4, .6, .8, 1], [.075, .080, .064, .058, .052, .045]), 'jacket', 12)); L.append(tube([W - d * .035, W + d * .02, W + d * .07 - [0, 0, .01], W + d * .10 - [0, 0, .025]], [.036, .047, .042, .022], 'black', 10, (1.1, .75)))
        A, K, G = H + np.array([s * .085, .02, -.01]), np.array(knees[i], float), np.array(feet[i], float); T.append(tube(curve([A - [0, .06, 0], A + (K - A) * .35, A + (K - A) * .75, K + [0, .02, .01], K + (G - K) * .35, K + (G - K) * .8, G + [0, 0, .03]], 3), np.interp(np.linspace(0, 1, 19), [0, .2, .45, .6, .8, 1], [.105, .10, .08, .075, .067, .058]), 'trousers', 12)); L.append(tube([G + [0, -.06, -.005], G + [0, .02, .02], G + [0, .12, -.015], G + [0, .20, -.03]], [.05, .058, .048, .032], 'black', 10, (1, .85)))
    T.append(tube([H + up * .10, H - up * .04, H - up * .09 + fwd * .06], [.145, .16, .12], 'trousers', 14, (1.15, .9), up=fwd)); L += [blend(J, 'jacket', 1700), blend(T, 'trousers', 1100)]
    hu = np.array([0, -.10, 1.]); hu /= np.linalg.norm(hu); hf = np.array([0, 1., .10]); hf /= np.linalg.norm(hf); q = lambda a, b, c: E + np.array([a, 0, 0]) + hf * b + hu * c; L.append(blend([tube([N + up * .02, q(0, -.02, -.05)], [.055, .055], 'skin', 10), tube([q(0, .035, -.115), q(0, .035, -.07), q(0, .015, 0), q(0, .0, .06)], [.040, .062, .078, .074], 'skin', 14, (.92, 1.15), up=hf), tube([q(0, .095, -.03), q(0, .117, -.035)], [.014, .010], 'skin', 8)], 'skin', 420, .010, 3))
    R = [(-.075, .100), (-.03, .128), (.03, .137), (.08, .128), (.12, .098), (.145, .05), (.152, .004)]; shell = tube([q(0, -.022, h) for h, _ in R], [r for _, r in R], 'helmet', 24, (.94, 1.10), up=hf); front = lambda c, p: not ((np.array(c) - E) @ hf > .062 and (np.array(c) - E) @ hu < .052); only(shell, front); L.append(shell)
    for s in (-1, 1): L.append(lathe([(.046, 0), (.052, .012), (.050, .030), (.034, .040)], q(s * .100, .0, -.030), (s, 0, 0), 'black', 16))
    band = [(a, .148 * math.cos(a * 1.0), .118 * math.sin(a)) for a in np.linspace(-1.15, 1.15, 13)]; V = [q(b * 1.05, c * .92 - .022, z) for z in ((.006, .062) if kind == 'pilot' else (-.022, .046)) for a, c, b in band]; n = len(band); L.append(obj('visor', V, [[i, i + 1, n + i + 1, n + i] for i in range(n - 1)], 'visor'))
    if kind == 'pilot': L.append(tube(curve([q(-.105, .02, -.04), q(-.10, .085, -.075), q(-.05, .135, -.088), q(-.012, .137, -.085)], 4), .0045, 'black', 6)); L.append(tube([q(-.022, .137, -.086), q(.012, .135, -.084)], .012, 'black', 8))
    return L
print('crew'); CREW = person((.42, .96, 1.055), (.42, .80, 1.55), (.42, .845, 1.715), [(.185, 1.33, 1.03), (.425, 1.39, 1.16)], [(.27, 1.42, 1.15), (.57, 1.42, 1.15)], [(.31, 1.90, .76), (.53, 1.90, .76)])
RIDERS = person((.63, -.21, 1.04), (.63, -.33, 1.53), (.63, -.29, 1.695), [(.50, .10, 1.10), (.76, .12, 1.12)], [(.50, .28, 1.12), (.76, .28, 1.12)], [(.50, .36, .72), (.76, .36, .72)], 'rider') + person((.19, -.21, 1.04), (.19, -.34, 1.52), (.19, -.31, 1.685), [(.08, .12, 1.12), (.32, .10, 1.10)], [(.05, .27, 1.12), (.33, .28, 1.12)], [(.05, .38, .72), (.31, .34, .72)], 'rider')

# ------------------------------------------------------------------ rotors. Those that turn have their axis at the origin
HUB = (0, 0, 3.07)
def rotor():
    S = [tube([(0, 0, -.42), (0, 0, .03)], .046, 'steel', 20), lathe([(.21, -.30), (.215, -.27), (.20, -.25), (.10, -.24), (.075, -.20)], mat='steel', n=36), lathe([(.17, -.335), (.18, -.315), (.17, -.30)], mat='black', n=30), lathe([(.13, -.06), (.135, .035), (.10, .055), (.085, .06)], mat='steel', n=30), lathe([(.09, .06), (.15, .085), (.155, .12), (.10, .15), (.02, .162)], mat='metal', n=30)]; A = []
    for k in range(3):
        a = k * 2 * math.pi / 3; R = Matrix.Rotation(-a, 4, 'Z'); P = [prism(rounded([(-.13, .02), (.13, .02), (.075, .34), (.06, .62), (-.06, .62), (-.075, .34)], .04), 2, -.022, .022, 'black')]
        for z in (-.062, .062): P.append(prism(rounded([(-.075, .30), (.075, .30), (.088, 1.10), (-.088, 1.10)], .03), 2, z - .012, z + .012, 'metal'))
        P += [lathe([(.055, -.05), (.062, 0), (.055, .05)], (0, .44, 0), mat='black', n=20), lathe([(.026, -.105), (.026, .105)], (0, .98, 0), mat='steel', n=12), lathe([(.026, -.105), (.026, .105)], (.05, 1.06, 0), mat='steel', n=10), lathe([(.026, -.105), (.026, .105)], (-.05, 1.06, 0), mat='steel', n=10), tube([(.17, .10, -.26), (.215, .33, -.04)], .013, 'steel', 10), box((.15, .34, -.03), (.15, .06, .035), 'steel', .01), tube([(-.12, .30, .0), (-.115, .72, .02)], .028, 'black', 10)]
        for o in P: o.data.transform(R)
        A += P
    T = lambda r: math.radians(8 - 9.5 * (r - 1.0) / 4.345)
    def sec(r, c, t): w = T(r); return ((-.25 * c * math.cos(w), r, .25 * c * math.sin(w)), (c * math.cos(w), 0, -c * math.sin(w)), c * t, (math.sin(w), 0, math.cos(w)))
    # clockwise seen from above: the leading edge of the blade that points forward looks to the right, so x is turned round
    bl = wing([sec(1.0, .16, .30), sec(1.12, .20, .26), sec(1.45, .33, .16), sec(1.6, .35, .12)] + [sec(r, .35, .12) for r in np.linspace(1.9, 5.15, 14)] + [sec(5.27, .33, .10), sec(5.33, .27, .08), sec(5.345, .20, .05)], 'blade', 12); bl.data.transform(Matrix.Scale(-1, 4, (1, 0, 0))); bl.data.flip_normals(); return S, A, [bl]
print('rotor'); RS, RA, BL = rotor()
TR = (.31, -6.35, 2.26)
def tailrotor():
    S = [lathe([(.03, -.10), (.032, .02), (.05, .03), (.05, .055), (.02, .075)], axis=(1, 0, 0), mat='steel', n=18)]; A = []
    for s in (1, -1): A += [wing([((0, .035, s * .10), (0, -.07, 0), .03, (1, 0, 0)), ((0.004, .06, s * .22), (0, -.17, 0), .026, (1, .10, 0)), ((.0, .06, s * .30), (0, -.185, 0), .022, (1, .10, 0)), ((0, .06, s * .90), (0, -.185, 0), .018, (1, .05, 0)), ((0, .05, s * .93), (0, -.16, 0), .008, (1, .05, 0))], 'blade', 9)]
    A.append(box((.012, 0, 0), (.03, .07, .26), 'steel', .008)); return S, A
TS, TA = tailrotor()

# ------------------------------------------------------------------ light that corners do not get, then write it all down
def shade(objs, blockers, rays=44, far=1.6):
    V, F = [], []
    for o in blockers:
        b = len(V); V += [v.co[:] for v in o.data.vertices]
        for p in o.data.polygons: F.append([i + b for i in p.vertices])
    T = BVHTree.FromPolygons(V, F); g = (1 + 5 ** .5) / 2; D = [Vector((math.sqrt(1 - z * z) * math.cos(6.2832 * i / g), math.sqrt(1 - z * z) * math.sin(6.2832 * i / g), z)) for i in range(rays) for z in [math.sqrt((i + .5) / rays)]]; res = []
    for o in objs:
        me = o.data; A = np.zeros(len(me.vertices), np.float32); acc = [[] for _ in me.vertices]
        N = [v.normal.copy() for v in me.vertices]
        for v in me.vertices:
            n = N[v.index]; q = Vector((0, 0, 1)).rotation_difference(n); p = v.co + n * .006; s = 0.
            for d in D:
                h = T.ray_cast(p, q @ d, far)
                if h[0] is not None: s += 1 - (h[3] / far) ** .7
            A[v.index] = 1 - s / rays
        res.append(A)
    return res

def pack(name, objs, ao=True, lod=0, blockers=None, true=True):
    o = join(name, objs); me = o.data; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.set_sharp_from_angle(angle=math.radians(33)); me.update()
    A = shade([o], blockers)[0] if ao and blockers else np.ones(len(me.vertices), np.float32); n = len(me.polygons); L = np.zeros(n * 3, np.int32); me.polygons.foreach_get('vertices', L); K = np.zeros(n, np.int32); me.polygons.foreach_get('material_index', K); P = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); N = np.zeros(n * 9, np.float32); me.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3); p, k = P[L], np.repeat(K, 3)
    if true:
        for q, f in (('paint', body), ('cowl', cowl), ('glass', body)):
            i = np.where(k == M[q])[0]
            if len(i): t = grad(p[i], f).astype(np.float32); ok = (t * N[i]).sum(1) > (.86 if q != 'glass' else .5); N[i[ok]] = t[ok]
    key = np.concatenate([np.round(p * 4000), np.round(N * 60), k[:, None]], 1).astype(np.int32); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); idx, first = rank[inv], first[order]
    p, N, k, a = p[first], N[first], k[first], A[L[first]]; tri = idx.reshape(-1, 3); print(f'  {name}: {len(p)} points, {len(tri)} triangles'); return dict(name=name, p=np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1), n=np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1), k=k, a=a, x=tri, o=o)

print('shade and pack'); SOLID = [HULL, DOOR] + ENGINE + TAIL + GEAR + FIT + CABIN + CREW + RIDERS; block = [copy(o) for o in SOLID]; turning = [copy(o) for o in RS + RA]
FILE = [pack('body', [HULL] + ENGINE + TAIL + GEAR + FIT, blockers=block), pack('cabin', CABIN, blockers=block), pack('crew', CREW, blockers=block), pack('riders', RIDERS, blockers=block), pack('door', [DOOR], blockers=block), pack('glass', PARTS['glass'], False), pack('doorglass', PARTS['doorglass'], False), pack('hub', RS, blockers=turning), pack('arms', RA, blockers=turning), pack('blade', BL, False), pack('tailhub', TS, False), pack('tailarms', TA, False)]
# the machine from further away: the same outlines with far fewer corners, and windows left to the shader
def far(n, rings, k):
    Y = NOSE - np.linspace(.05, math.sqrt(NOSE + 7.05) - .002, rings) ** 2; L = [loft('o', body, Y, n, 'paint'), loft('c', cowl, np.concatenate([[1.165, 1.13, 1.0], np.linspace(.75, -2.7, 9 * k), [-2.86, -2.915]]), 12 * k + 4, 'cowl'), tube([(0, -2.75, 2.42), (0, -3.20, 2.485)], .15, 'exhaust', 8 * k), tube([(0, -2.75, 2.16), (0, -5.95, 2.135)], .034, 'paint', 5)]
    L += [wing([((0, -5.98, 2.02), (0, -.98, 0), .105, (1, 0, 0)), ((0, -6.55, 2.68), (0, -.76, .05), .08, (1, 0, 0)), ((0, -6.93, 3.09), (0, -.62, .06), .04, (1, 0, 0))], 'fin', 4 + k), wing([((0, -6.10, 1.86), (0, -.80, 0), .09, (1, 0, 0)), ((0, -6.71, 1.04), (0, -.38, .03), .03, (1, 0, 0))], 'fin', 4 + k)]
    for s in (1, -1):
        L += [wing([((.12 * s, -4.68, 1.86), (0, -.44, -.015), .055, (0, 0, -1)), ((1.24 * s, -4.68, 1.86), (0, -.44, -.015), .05, (0, 0, -1))], 'fin', 4 + k), wing([((1.245 * s, -4.80, 1.60), (0, -.30, 0), .02, (1, 0, 0)), ((1.25 * s, -4.62, 1.85), (0, -.52, 0), .024, (1, 0, 0)), ((1.245 * s, -4.80, 2.14), (0, -.40, 0), .02, (1, 0, 0))], 'fin', 4), tube([(1.085 * s, 2.10, .46), (1.085 * s, 1.85, .16), (1.085 * s, 1.5, .05), (1.085 * s, -1.56, .038)], .04, 'metal', 4 + k, up=(1, 0, 0))]
        for y in (.98, -.86): L.append(tube([(0, y, .47), (.55 * s, y, .43), (1.08 * s, y, .07)], .038, 'black', 4 + k, up=(0, 1, 0)))
        if k > 1: L.append(tube([(1.0 * s, 1.46, .39), (1.0 * s, -.98 if s > 0 else .62, .385)], .018, 'metal', 5, up=(1, 0, 0)))
    b = box((-1.215, -.60, .56), (.37, 2.24, .32), 'grille'); L.append(b)
    if k > 1: L += [box((-1.21, -.62, .60), (.22, 1.5, .28), 'board')]
    return L
FILE.append(pack('mid', far(36, 46, 2), blockers=block, lod=1)); FILE.append(pack('far', far(16, 22, 1), False, lod=2))
RH = lambda k: [lathe([(.05, -.42), (.05, -.3), (.2, -.29), (.2, -.25), (.12, -.2), (.13, .05), (.15, .1), (.04, .16)], mat='steel', n=6 + 4 * k)]
FILE.append(pack('hubfar', RH(1), False))

def write(path):
    head, blob = [], bytearray(); S = 8.2
    for q in FILE:
        n, m = len(q['p']), len(q['x']); wide = n > 65535; e = dict(name=q['name'], n=n, m=m, p=len(blob), wide=wide); blob += np.round(q['p'] / S * 32767).astype('<i2').T.tobytes(); e['q'] = len(blob); blob += np.round(np.clip(q['n'], -1, 1) * 127).astype(np.int8).T.tobytes(); e['k'] = len(blob); blob += q['k'].astype(np.uint8).tobytes(); e['a'] = len(blob); blob += np.round(np.clip(q['a'], 0, 1) * 255).astype(np.uint8).tobytes(); blob += b'\0' * (-len(blob) % 4); e['x'] = len(blob); blob += q['x'].astype('<u4' if wide else '<u2').tobytes(); blob += b'\0' * (-len(blob) % 4); head.append(e)
    h = json.dumps(dict(scale=S, mats=MATS, hub=[HUB[0], HUB[2], -HUB[1]], tail=[TR[0], TR[2], -TR[1]], parts=head)).encode(); h += b' ' * (-len(h) % 4); raw = struct.pack('<I', len(h)) + h + bytes(blob); W = 1024; raw += b'\0' * (-len(raw) % W); R = len(raw) // W  # kept in a grey picture, as the rider is, because every web server hands out pictures
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d)); z = b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', W, R, 8, 0, 0, 0, 0)) + ch(b'IDAT', zlib.compress(b''.join(b'\0' + raw[i * W:i * W + W] for i in range(R)), 9)) + ch(b'IEND', b''); os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True); open(path, 'wb').write(z); print(f'{path}: {len(raw)} bytes, packed {len(z)}')
write(OUT)

# ------------------------------------------------------------------ preview
if SHOW:
    import addon_utils; addon_utils.enable('cycles'); os.makedirs(SHOW, exist_ok=True)
    col = dict(paint=(.012, .012, .014), cowl=(.012, .012, .014), fin=(.75, .75, .74), glass=(.6, .7, .72), rubber=(.01, .01, .01), metal=(.6, .6, .62), steel=(.4, .4, .42), black=(.02, .02, .022), trim=(.16, .16, .165), seat=(.06, .06, .065), screen=(.05, .35, .3), red=(.8, .02, .02), green=(.02, .7, .1), white=(.8, .8, .8), lamp=(.9, .9, .85), exhaust=(.25, .2, .17), blade=(.05, .05, .055), jacket=(.05, .07, .12), trousers=(.04, .04, .045), skin=(.5, .3, .22), helmet=(.8, .8, .8), visor=(.01, .01, .012), board=(.7, .2, .05), grille=(.05, .05, .05), belt=(.1, .1, .1), snow=(.9, .9, .9), none=(1, 0, 1))
    for k, c in col.items():
        m = bpy.data.materials[k]; m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = dict(paint=.35, cowl=.35, fin=.35, metal=.35, steel=.4, exhaust=.45, glass=.02, visor=.08, helmet=.2, lamp=.1).get(k, .7); b.inputs['Metallic'].default_value = 1. if k in ('metal', 'steel', 'exhaust') else 0.
        if k in ('paint', 'cowl', 'fin', 'helmet'): b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .03
        if k == 'glass': b.inputs['Alpha'].default_value = .18
    for o in list(bpy.data.objects): bpy.data.objects.remove(o) if o in block + turning else None
    for q in FILE:
        if q['name'] in ('mid', 'far', 'hubfar'): q['o'].hide_render = True
        if q['name'] in ('hub', 'arms', 'blade'): q['o'].location = HUB
        if q['name'] in ('tailhub', 'tailarms'): q['o'].location = TR
        if q['name'] == 'blade':
            for a in (1, 2): b = q['o'].copy(); b.rotation_euler = (0, 0, a * 2 * math.pi / 3); bpy.context.collection.objects.link(b)
        if q['name'] in ('door', 'doorglass') and os.environ.get('OPEN'): q['o'].location = (-.075, -1.06, 0)
    g = obj('ground', [(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [[0, 1, 2, 3]], 'snow'); w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.30, .48, .85, 1); bg.inputs[1].default_value = .9; l = bpy.data.lights.new('sun', 'SUN'); l.energy = 4; l.angle = .009; l.color = (1, .95, .88); q = bpy.data.objects.new('sun', l); q.rotation_euler = (math.radians(52), 0, math.radians(float(os.environ.get('SUN', '-60')))); bpy.context.collection.objects.link(q)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = int(os.environ.get('SPP', '24')); sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1280, 720; sc.view_settings.view_transform = 'AgX' if 'AgX' in [e.identifier for e in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Filmic'; sc.view_settings.exposure = -.2
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam); sc.camera = cam
    VIEW = dict(front=((-6.5, 9.5, 2.2), (0, -.6, 1.55), 40), side=((-16, -1.8, 1.9), (0, -1.9, 1.65), 48), rear=((8, -11.5, 3.4), (0, -2.2, 1.6), 42), near=((-3.4, 3.2, 1.35), (-.3, 1.2, 1.35), 30), door=((-3.0, .5, 1.5), (0, .3, 1.3), 26), top=((-5, 6.5, 7.5), (0, -1.2, 1.8), 40), head=((-2.4, 1.6, 3.6), (0, 0, 2.9), 40), tail=((3.6, -9.2, 2.5), (0, -6.2, 2.0), 40), pilot=((1.0, 4.2, 1.7), (.3, 1.2, 1.5), 40), nose=((-.6, 7.5, 1.3), (0, 0, 1.4), 40))
    for v in (os.environ.get('VIEWS') or 'front,side,rear,near').split(','):
        e, to, lens = VIEW[v]; cam.location = e; cam.rotation_euler = (Vector(to) - Vector(e)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens; cam.data.clip_start = .05; sc.render.filepath = os.path.join(SHOW, v + '.png'); bpy.ops.render.render(write_still=True)
