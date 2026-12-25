# The people beside the run, step two: thins the rider's parts out to three levels of detail and packs them into one file. Runs inside Blender, see crowd.mjs.
import sys, os, json, struct; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from lib import *
from mathutils.bvhtree import BVHTree; from mathutils.interpolate import poly_3d_calc
raw = open(args[0], 'rb').read(); n = struct.unpack('<I', raw[:4])[0]; R = {}; T = dict(Float32Array='f4', Uint16Array='u2', Uint8Array='u1', Int16Array='i2')
for k, t, c, o in json.loads(raw[4:4 + n]): p, a = k.split('.'); R.setdefault(p, {})[a] = np.frombuffer(raw, T[t], c, 4 + n + o)
ORDER = ['jacket', 'pants', 'boots', 'mitts', 'beanie', 'helmet', 'gaiterup', 'frame', 'lens', 'strap', 'strapcap', 'head', 'hood', 'hoodup', 'bag', 'hair', 'board', 'phone', 'camera']
WANT = dict(jacket=(3400, 900, 170), pants=(2000, 540, 110), boots=(760, 200, 32), mitts=(560, 150, 28), beanie=(420, 130, 34), helmet=(560, 150, 34), gaiterup=(260, 90, 0), frame=(150, 40, 0), lens=(110, 40, 12), strap=(80, 0, 0), strapcap=(80, 0, 0), head=(1300, 380, 56), hood=(620, 170, 0), hoodup=(620, 170, 44), bag=(420, 120, 24))
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); NB = 30; HEAD, SP2 = 5, 3; PROP = 30
def four(W): ix = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, ix, 1); w = np.round(w / np.maximum(w.sum(1, keepdims=True), 1e-9) * 255); w[:, 0] += 255 - w.sum(1); return ix.astype('u1'), w.astype('u1')
def soften(N, F, it):  # a point of a thin mesh speaks for the cloth round it, not for the one crease it lies in
    N = N.copy(); a = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); a = np.concatenate([a, a[:, ::-1]]); c = np.maximum(np.bincount(a[:, 0], minlength=len(N)), 1)[:, None]
    for _ in range(it): N = N * .5 + .5 * np.stack([np.bincount(a[:, 0], N[a[:, 1], k], len(N)) for k in range(3)], 1) / c
    return N / np.maximum(np.linalg.norm(N, axis=1)[:, None], 1e-9)
def boot(V, F, l):  # a boot is a pile of loose shells, which do not thin out well: from further off it is one skin round all of them
    P, T, n = [], [], (10, 7)[l - 1]; ys = ((-.005, .03, .065, .10, .14, .19, .26, .335), (0, .07, .13, .33))[l - 1]
    for s in (1, -1):
        E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); a, b = V[E[:, 0]], V[E[:, 1]]; m = a[:, 0] * s > 0; a, b = a[m], b[m]; o = len(P); ys = np.clip(ys, a[:, 1].min() + .003, a[:, 1].max() - .008)
        for j, y in enumerate(ys):
            m = (a[:, 1] - y) * (b[:, 1] - y) < 0; t = ((y - a[m][:, 1]) / (b[m][:, 1] - a[m][:, 1]))[:, None]; g = a[m] + (b[m] - a[m]) * t; c = (g[:, [0, 2]].min(0) + g[:, [0, 2]].max(0)) / 2; d = g[:, [0, 2]] - c
            for i in range(n): e = np.array([math.cos(i / n * 6.2832), math.sin(i / n * 6.2832)]); h = (g[:, [0, 2]].max(0) - g[:, [0, 2]].min(0)) / 2; r = 1 / (abs(e[0] / h[0]) ** 2.6 + abs(e[1] / h[1]) ** 2.6) ** (1 / 2.6); P.append((c[0] + e[0] * r, y, c[1] + e[1] * r))
        T += [t for j in range(len(ys) - 1) for i in range(n) for t in ((o + j * n + i, o + (j + 1) * n + i, o + j * n + (i + 1) % n), (o + j * n + (i + 1) % n, o + (j + 1) * n + i, o + (j + 1) * n + (i + 1) % n))]
    return np.array(P), np.array(T)
def thin(V, F, want):
    o = mesh('t', V, F); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, want / len(F)); m.use_collapse_triangulate = True; g = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); g.calc_loop_triangles(); v = arr(g).copy(); f = np.array([t.vertices[:] for t in g.loop_triangles]); bpy.data.objects.remove(o); u, f = np.unique(f, return_inverse=True); return v[u], f.reshape(-1, 3)
SRC = {}
for k, p in R.items():
    q = p['Q'].reshape(-1, 4); F = np.concatenate([q[:, :3], q[q[:, 2] != q[:, 3]][:, [0, 2, 3]]]).astype('i4'); V = p['P' if k == 'boots' else 'V'].reshape(-1, 3); y = V[F][:, :, 1]
    if k == 'pants': F = F[y.min(1) < .97]
    if k == 'boots': F = F[y.min(1) < .34]
    if k == 'head': F = F[(y.max(1) > 1.46)]
    e = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1); F = F[e > 1e-9]; W = np.zeros((len(V), NB)); wi, ww = p['wi'].reshape(-1, 4), p['ww'].reshape(-1, 4)
    for c in range(4): np.add.at(W, (np.arange(len(V)), wi[:, c]), ww[:, c] / 255)
    SRC[k] = dict(V=V, F=F, W=W, t=BVHTree.FromPolygons([Vector(v) for v in V], F.tolist()), P=p['P'].reshape(-1, 3), **{a: p[a].reshape(-1, 3) for a in ('N', 'Nc', 'Na', 'Dc', 'Da') if a in p}, L=np.concatenate([p['uv'].reshape(-1, 2) / 65535., np.zeros((len(V), 1))], 1) if k == 'head' else p['L'].reshape(-1, 3), ao=p['ao'] / 255., mat=p.get('mat'))
def bars(v, f): f = np.array(f); return v, f
def hair(l):  # long hair that comes out from under the hat and lies on the back of the collar
    a, r = ((22, 9), (11, 5), (6, 3))[l]; V, W, L = [], [], []; g = np.random.default_rng(5); ph = g.random((a + 1, 2))
    for j in range(r + 1):
        t = j / r; y = 1.672 - .262 * t
        for i in range(a + 1):
            u = i / a; w = (u - .5) * (3.9 - .9 * t); rad = .087 + .020 * sm(0, .35, t) - .012 * sm(.7, 1, t) + (.007 * math.sin(i * 2.4 + ph[i, 0] * 3) if l < 2 else 0) * (.4 + t); end = (.05 * (ph[i, 1] - .5) + .07 * (2 * abs(u - .5)) ** 2) * t * t if l < 2 else .03 * (2 * abs(u - .5)) * t
            V.append((math.sin(w) * rad * (1 + .10 * t), y + end, -math.cos(w) * rad * (1.06 + .18 * t * t) - .004 - .022 * t)); W.append(sm(.45, 1., t) * .7); L.append((u, t, .5))
    V = np.array(V); F = []
    for j in range(r):
        for i in range(a): q = j * (a + 1) + i; F += [(q, q + a + 1, q + 1), (q + 1, q + a + 1, q + a + 2)]
    return V, np.array(F)[:, ::-1], np.array(W), np.array(L)
def box(c, h, F0=0): V = np.array([[c[0] + (h[0] if i & 1 else -h[0]), c[1] + (h[1] if i & 2 else -h[1]), c[2] + (h[2] if i & 4 else -h[2])] for i in range(8)]); Q = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]; return flat(V, [t for a, b, c, d in Q for t in ((a, b, c), (a, c, d))])
def flat(V, F): F = np.array(F); return V[F].reshape(-1, 3), np.arange(len(F) * 3).reshape(-1, 3)
def join(l): v, f, o = [], [], 0; [(v.append(a), f.append(b + s)) for (a, b), s in zip(l, np.cumsum([0] + [len(a) for a, _ in l[:-1]]))]; return np.concatenate(v), np.concatenate(f)
def lathe(rs, n):  # rings along z
    V = [(math.cos(i / n * 6.2832) * r, math.sin(i / n * 6.2832) * r, z) for z, r in rs for i in range(n)]; F = [t for j in range(len(rs) - 1) for i in range(n) for t in ((j * n + i, j * n + (i + 1) % n, (j + 1) * n + i), (j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))]; return np.array(V), np.array(F)[:, ::-1]
def board(l):  # 1.54 m, lies along z with the base at y 0; the nose and tail bend up, and bindings where the feet go
    s = np.array([(-1, -.985, -.95, -.89, -.80, -.70, -.35, 0, .35, .70, .80, .89, .95, .985, 1), (-1, -.95, -.80, 0, .80, .95, 1), (-1, -.85, .85, 1)][l]); e = np.abs(s); w = np.where(e > .76, .148 * np.sqrt(np.maximum(.02, 1 - np.clip((e - .76) / .24, 0, 1) ** 2.2)), .127 + .021 * (e / .76) ** 2); y = .11 * np.clip((e - .74) / .26, 0, 1) ** 1.7; V, F = [], []; m = len(s)
    for h in (0, .010): V += [(x * w[i], y[i] + h, s[i] * .77) for i in range(m) for x in (-1, 1)]
    for i in range(m - 1):
        a, b = i * 2, (m + i) * 2; F += [(a, a + 1, a + 2), (a + 1, a + 3, a + 2), (b, b + 2, b + 1), (b + 1, b + 2, b + 3), (a, a + 2, b), (a + 2, b + 2, b), (a + 1, b + 1, a + 3), (a + 3, b + 1, b + 3)]
    parts = [flat(np.array(V), F)]
    if l < 2:
        for z in (-.27, .27): parts += [box((0, .024, z), (.115, .013, .055)), box((-.112, .10, z), (.012, .085, .055)), box((.03, .085, z), (.045, .012, .066)), *([box((0, .055, z - .062), (.10, .022, .006)), box((0, .055, z + .062), (.10, .022, .006))] if l < 1 else [])]
    v, f = join(parts); return v, f, len(parts[0][0])
def props(l):
    v, f, nb = board(l); yield 'board', v, f, np.where(np.arange(len(v)) < nb, 0, 1); v, f = box((0, 0, 0), (.0375, .078, .0045)); yield 'phone', v, f, np.zeros(len(v))
    n = (12, 7, 5)[l]; v, f = join([box((0, 0, 0), (.070, .048, .035)), box((0, .058, 0), (.028, .014, .026)), lathe([(-.03, .036), (-.17, .040), (-.18, .054), (-.27, .056), (-.27, .046), (-.262, .001)], n)]); yield 'camera', v, f, np.zeros(len(v))
out = dict(lods=[]); blob = b''; views = []
for l in range(3):
    A = {k: [] for k in ('pos', 'dc', 'da', 'n', 'nc', 'na', 'L', 'tag', 'wi', 'ww')}; I = []; o = 0; cnt = {}
    for k in ORDER:
        if k in SRC:
            if not WANT[k][l]: continue
            s = SRC[k]; v, f = boot(s['V'], s['F'], l) if k == 'boots' and l else thin(s['V'], s['F'], WANT[k][l]); near = [s['t'].find_nearest(Vector(x)) for x in v]; m = len(v); tri = s['F'][[q[2] for q in near]]; bc = np.array([poly_3d_calc([Vector(s['V'][i]) for i in t], q[0]) for t, q in zip(tri, near)]); at = lambda a: np.einsum('vk,vkc->vc', bc, a[tri]) if a.ndim > 1 else np.einsum('vk,vk->v', bc, a[tri]); it = (2, 14, 60)[l] if k in ('jacket', 'pants', 'hood', 'hoodup') else (0, 3, 10)[l]; no = lambda a: at(soften(a, s['F'], it) if it else a)
            N = no(s['N']); zero = np.zeros((m, 3)); W = at(s['W']); pos = at(s['P']); wi, ww = four(W); row = dict(pos=pos, dc=at(s['Dc']) if 'Dc' in s else zero, da=at(s['Da']) if 'Da' in s else zero, n=N, nc=no(s['Nc']) if 'Nc' in s else N, na=no(s['Na']) if 'Na' in s else N, L=at(s['L']), wi=wi, ww=ww); ao = at(s['ao']); mat = s['mat'][tri[np.arange(m), bc.argmax(1)]] if s['mat'] is not None else np.zeros(m)
        elif k == 'hair':
            v, f, w, L = hair(l); m = len(v); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); N = np.zeros((m, 3)); [np.add.at(N, f[:, c], fn) for c in range(3)]; N /= np.linalg.norm(N, axis=1)[:, None]; wi = np.tile(np.array([HEAD, SP2, 0, 0], 'u1'), (m, 1)); ww = np.stack([255 - np.round(w * 255), np.round(w * 255), w * 0, w * 0], 1).astype('u1'); zero = np.zeros((m, 3)); row = dict(pos=v, dc=zero, da=zero, n=N, nc=N, na=N, L=L, wi=wi, ww=ww); ao = np.ones(m); mat = np.zeros(m)
        else:
            _, v, f, mat = next(q for q in props(l) if q[0] == k); m = len(v); N = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); N = np.repeat(N / np.maximum(np.linalg.norm(N, axis=1)[:, None], 1e-9), 3, 0) if m == len(f) * 3 else (lambda M: [([np.add.at(M, f[:, c], N) for c in range(3)]), M / np.maximum(np.linalg.norm(M, axis=1)[:, None], 1e-9)][1])(np.zeros((m, 3))); zero = np.zeros((m, 3)); row = dict(pos=v, dc=zero, da=zero, n=N, nc=N, na=N, L=v, wi=np.tile(np.array([PROP, 0, 0, 0], 'u1'), (m, 1)), ww=np.tile(np.array([255, 0, 0, 0], 'u1'), (m, 1))); ao = np.ones(m)
        if k == 'boots' and l: c = np.array([[(.117 if x > 0 else -.117), y - .02, .02] for x, y in v[:, :2]]); row['n'] = row['nc'] = row['na'] = v - c; row['pos'] = v
        for a in ('n', 'nc', 'na'): row[a] = row[a] / np.maximum(np.linalg.norm(row[a], axis=1)[:, None], 1e-9)
        g = v[f]; fn = np.cross(g[:, 1] - g[:, 0], g[:, 2] - g[:, 0]); fl = np.einsum('ij,ij->i', fn, (row['n'][f]).sum(1)) if k not in SRC else None
        if fl is not None: f = np.where((fl < 0)[:, None], f[:, ::-1], f)
        row['tag'] = np.stack([np.full(m, ORDER.index(k)), mat, np.clip(ao, 0, 1) * 255, np.zeros(m)], 1); cnt[k] = len(f)
        for a in A: A[a].append(row[a])
        I.append(f + o); o += m
    I = np.concatenate(I); A = {a: np.concatenate(b) for a, b in A.items()}; h = dict(v=o, i=len(I) * 3, at={})
    conv = dict(pos=lambda a: np.round(a * 16000).astype('<i2'), dc=lambda a: np.round(np.clip(a / .33, -1, 1) * 32767).astype('<i2'), L=lambda a: np.round(a * 16000).astype('<i2'), n=lambda a: np.round(a * 127).astype('i1'), tag=lambda a: np.round(a).astype('u1')); conv['da'] = conv['dc']; conv['nc'] = conv['na'] = conv['n']
    for a, b in {**A, 'idx': I}.items():
        x = b.astype('<u2').ravel() if a == 'idx' else b if a in ('wi', 'ww') else conv[a](b)
        if x.ndim > 1 and x.shape[1] == 3: x = np.concatenate([x, np.zeros((len(x), 1), x.dtype)], 1)
        blob += b'\0' * (-len(blob) % 4); h['at'][a] = len(blob); blob += x.tobytes()
    out['lods'].append(h); print('lod', l, o, 'points', len(I), 'triangles', cnt)
h = json.dumps(out).encode(); h += b' ' * (-len(h) % 4); open(args[1], 'wb').write(struct.pack('<I', len(h)) + h + blob); print('wrote', len(blob) + len(h))
