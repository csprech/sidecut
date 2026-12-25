# Everything that is not loose cloth: helmet, beanie, goggles, neck gaiter, mitts, gloves, pack. Shaped round the real head and hands.
# Closed shapes are distance fields: a net is laid on the field, thinned out, pulled back onto it, and gets its shading from the field itself, so few points still look crisp. Rims, straps and buckles are swept along curves.
# usage: parts.py base.blend dir      writes dir/parts.npz: name_V, _F, _W, and where they have one _N (normals) and _M (material numbers, read by src/render/clothes.js)
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from cut import *
B = load(args[0]); d = args[1]; [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; J = B['J']; out = {}
length = np.linalg.norm; E = lambda P, c, r: (length((P - np.array(c)) / np.array(r), axis=-1) - 1) * min(r); smax = lambda a, b, k: -smin(-a, -b, k); step = sm; gam = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1); bod = lambda a: np.stack([a[..., 0], -a[..., 2], a[..., 1]], -1)  # to the game's axes (y up, z forward) and back
def sub(names):  # the part of the body that belongs to some bones
    k = B['W'][:, [BI[n] for n in names]].sum(1) > .3; return dict(V=B['V'], F=[f for f in B['F'] if all(k[i] for i in f)])
def sampled(g, D):  # a field on a grid as a function of place
    def f(P):
        q = np.clip((P - g.lo) / g.h, 0, np.array(D.shape) - 1.001); i = q.astype(int); t = q - i; o = 0
        for c in range(8): k = [(c >> b) & 1 for b in range(3)]; o = o + np.prod([t[..., b] if k[b] else 1 - t[..., b] for b in range(3)], axis=0) * D[tuple(i[..., b] + k[b] for b in range(3))]
        return o
    return f
def crisp(fn, lo, hi, h, keep, it=1, small=60, e=8e-4, soft=0):  # fn: distance at points in the body's axes
    g = Grid(lo, hi, h); V, F = g.mesh(fn(g.P), 'c'); o = mesh('t', V, F); bm = bmesh.new(); bm.from_mesh(o.data); seen = set()
    for v in list(bm.verts):  # drop crumbs
        if v in seen: continue
        st, q = [v], {v}
        while st:
            for ed in st.pop().link_edges:
                for u in ed.verts:
                    if u not in q: q.add(u); st.append(u)
        seen |= q
        if len(q) < small: bmesh.ops.delete(bm, geom=list(q), context='VERTS')
    [bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True) for _ in range(it)]; bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    grad = lambda P: np.stack([fn(P + np.eye(3)[c] * e) - fn(P - np.eye(3)[c] * e) for c in range(3)], -1) / (2 * e)
    def pull(P, n=4):
        for _ in range(n): a = grad(P); s = fn(P) / np.maximum((a * a).sum(-1), .25); P = P - np.clip(s, -.003, .003)[..., None] * a * .8
        return P
    V = arr(o.data).astype('f8'); V = pull(V); o.data.vertices.foreach_set('co', V.astype('f4').ravel()); n = len(o.data.polygons)
    if keep < n: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = keep / n; me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; V, F = arr(me).astype('f8'), [tuple(p.vertices) for p in me.polygons]
    else: F = faces(o)
    bpy.data.objects.remove(o); V = pull(V, 2); N = grad(V); N /= length(N, axis=1)[:, None] + 1e-9; q = np.array(F); fn_ = np.cross(V[q[:, 1]] - V[q[:, 0]], V[q[:, 2]] - V[q[:, 0]]); F = F if (fn_ * N[q[:, 0]]).sum() > 0 else [f[::-1] for f in F]; return V, F, N
def rigid(n, b): W = np.zeros((n, len(BONES)), 'f4'); W[:, BI[b]] = 1; return W
def put(name, V, F, W, N=None, M=None): out[name] = dict(V=V, F=F, W=W, N=N, M=M); print(name, len(V), len(F), V.min(0).round(3), V.max(0).round(3))
def join(name, *ps):  # ps: (V, F, W, N, M); a swept piece brings no normals of its own
    n = np.cumsum([0] + [len(p[0]) for p in ps]); N = [flat_n(p[0], p[1]) if p[3] is None else p[3] for p in ps]; put(name, np.concatenate([p[0] for p in ps]), [tuple(int(i) + n[k] for i in f) for k, p in enumerate(ps) for f in p[1]], np.concatenate([p[2] for p in ps]), np.concatenate(N), np.concatenate([p[4] for p in ps]))
def flat_n(V, F):
    N = np.zeros_like(V)
    for f in F:
        c = sum(np.cross(V[f[i]] - V[f[0]], V[f[i + 1]] - V[f[0]]) for i in range(1, len(f) - 1))
        for i in f: N[i] += c
    return N / np.maximum(length(N, axis=1)[:, None], 1e-12)
def swept(p, bone='head', away=None): V, F, M, _ = p.done(); V = bod(V); return V, F, rigid(len(V), bone), None, M  # a Part written in the game's axes
# ---------------------------------------------------------------- helmet: a hard shell with a rubber rim and vents; padded ear flaps and a chin strap hang from it
C = np.array([0, 1.703, .021]); R = np.array([.113, .125, .134])
def skull(Q, grow=0.):  # fuller than an egg at the sides and the back
    p = np.abs(Q - C) / (R + grow); s = np.where(Q[..., 2] < C[2], .955, 1); p = np.stack([p[..., 0], p[..., 1], p[..., 2] * s], -1); return ((p ** 2.18).sum(-1) ** (1 / 2.18) - 1) * (R.min() + grow)
cut_ = lambda z: np.interp(z, [-.13, -.075, -.040, -.010, .030, .062, .100, .125], [1.634, 1.638, 1.652, 1.672, 1.690, 1.707, 1.742, 1.750])
def slots(Q):  # three pairs on top, one pair behind: how far a point is from the nearest
    x, y, z = np.abs(Q[..., 0]), Q[..., 1], Q[..., 2]; o = np.full(x.shape, 1.)
    for zc, hz, xc in ((.074, .015, .030), (.026, .019, .035), (-.030, .019, .037)): o = np.minimum(o, np.where(y > 1.75, np.hypot(np.maximum(0, np.abs(z - zc) - hz), x - xc - (z - zc) * .10) - .0058, 1.))
    return np.minimum(o, np.where(z < -.06, np.hypot(np.maximum(0, np.abs(x - .046) - .015), y - 1.725 + (x - .046) * .25) - .0052, 1.))
def helmet(P):
    Q = gam(P); y, z = Q[..., 1], Q[..., 2]; s = skull(Q); c = cut_(z); x = np.abs(Q[..., 0]); ln = y - (1.768 + .10 * (z - .02) - .5 * np.maximum(0, z - .07)); s = s + .0016 * step(-.0012, .0012, ln) - .0014 * np.exp(-((x - .058 - .05 * (y - 1.80)) / .010) ** 2) * step(1.765, 1.80, y); D = smax(s, c - y, .005)
    D = smin(D, np.hypot(s + .0025, y - c - .0035) - .0052, .0025); v = slots(Q); D = smax(D, -np.maximum(v, -(s + .011)), .0022); return smax(D, -skull(Q, -.017), .002)
def helmet_m(P): Q = gam(P); return np.where(Q[..., 1] < cut_(Q[..., 2]) + .0072, 21, np.where((slots(Q) < .0008) & (skull(Q) < -.0025), 22, 20))
V, F, N = crisp(helmet, [-.14, -.17, 1.60], [.14, .16, 1.85], .0040, 8600); hel = (V, F, rigid(len(V), 'head'), N, helmet_m(V))
def pads(P): Q = gam(P); s = skull(Q, -.010); r = np.hypot((Q[..., 2] + .002 - (Q[..., 1] - 1.66) * .25) / .040, (Q[..., 1] - 1.655) / .056); f = (r - 1) * .042; D = smax(np.abs(s) - .0085 + .004 * step(-.012, .0, f), f, .008); return D + .0009 * np.exp(-((f + .008) / .0016) ** 2)
V, F, N = crisp(pads, [-.14, -.08, 1.58], [.14, .06, 1.73], .0050, 1500); pad = (V, F, rigid(len(V), 'head'), N, np.full(len(V), 23))
q = Grid([-.13, -.19, 1.44], [.13, .12, 1.78], .0062); HB = q.body(B, .06); x, y, z = np.moveaxis(gam(q.P), -1, 0)
top = 1.640 + .026 * step(.06, .14, z) - .010 * step(.0, -.07, z); fold = .0014 * np.sin(y * 150 + 5 * np.sin(x * 18) + z * 40); up = smin(HB - .0060, cone(q.P, [0, .012, 1.46], [0, -.012, 1.575], .076, .069), .02); up = smin(up, E(gam(q.P), [0, 1.605, .055], [.066, .050, .088]), .03) + fold; GU = smax(up, y - top, .006)
def march(f, o, k, far=.22, it=26):  # from outside inwards along rays: the first place on a surface
    t = np.full(len(k), far)
    for _ in range(it): t = t - np.clip(f(o + k * t[:, None]), -.004, .03) * .9
    return np.clip(t, 0, far)
f_ = sampled(q, np.minimum(HB, GU)); ph = np.radians(np.linspace(-99, 99, 33)); ce = np.array([0, 1.630, .040]); dn = np.array([0, -.80, .60]); k = np.cos(ph)[:, None] * dn + np.sin(ph)[:, None] * [1, 0, 0]; r = march(lambda p: f_(bod(p)), ce, k, .13) + .0035; r = np.convolve(np.pad(r, 2, 'edge'), [.1, .25, .3, .25, .1], 'valid'); r = r + (.098 - r) * sm(74, 92, np.abs(np.degrees(ph))); c = ce + k * r[:, None]; ac = np.array([0, .60, .80]); chin = Part(); a = .0085; ns = k  # chin strap, round the jaw
chin.solid(np.stack([c - ac * a + ns * .0012, c + ac * a + ns * .0012], 1), np.stack([c - ac * a - ns * .0006, c + ac * a - ns * .0006], 1), 24); i = 23; tn = c[i + 1] - c[i - 1]; tn /= length(tn); nn = np.cross(ac, tn); chin.box(c[i] + ns[i] * .003, [tn, ac, nn], [.017, .0115, .0036], 25, .002); chin.box(c[i] + ns[i] * .007 - tn * .004, [tn, ac, nn], [.006, .0085, .0016], 25, .001); join('helmet', hel, pad, swept(chin))
# ---------------------------------------------------------------- beanie, knitted, with a turned-up cuff
def beanie(P): q = gam(P); x, y, z = np.moveaxis(q, -1, 0); cut = 1.652 + (1.728 - 1.652) * step(.01, .108, z); p = q.copy(); p[..., 2] = z + np.maximum(0, y - 1.755) * .38; c = [0, 1.708, .018]; wr = .0028 * np.sin(y * 70 + 3 * np.sin(x * 22) + z * 24) * step(1.74, 1.78, y); D = smax(E(p, c, [.102, .128, .121]) + wr, cut - y, .006); cu = smax(smax(E(p, c, [.110, .136, .129]), cut - y, .008), y - cut - .056, .012); return np.maximum(np.minimum(D, cu), -E(p, c, [.092, .114, .111]))
V, F, N = crisp(beanie, [-.14, -.17, 1.62], [.14, .15, 1.87], .0052, 4200); put('beanie', V, F, rigid(len(V), 'head'), N)
# ---------------------------------------------------------------- goggles: a lens bent both ways in a thin frame, foam behind it, a strap round the back with a slider and a clip
gy, c0, A_, B_ = 1.692, .027, .113, .1370; ARC = .1255; t_ = np.linspace(0, 2 * np.pi, 81)[:-1]; pw = lambda v, e: np.sign(v) * np.abs(v) ** e
def rim(o=0.):  # the outline of the lens laid flat: along the curve, and up; o: that much wider
    s = .1050 * pw(np.cos(t_), .56); u = np.where(np.sin(t_) > 0, .0465 * pw(np.sin(t_), .60), .0470 * pw(np.sin(t_), .60)); u = u * (1 - .13 * (s / .105) ** 2) - .004 * (s / .105) ** 2; u = u + .0270 * np.exp(-(s / .0195) ** 2) * (u < -.01)
    P = np.stack([s, u], 1); T = np.roll(P, -1, 0) - np.roll(P, 1, 0); n = np.stack([T[:, 1], -T[:, 0]], 1); n /= length(n, axis=1)[:, None]; return P + n * o
def bowl(P, off=0., back=0.):  # flat place to the curved lens
    th = P[..., 0] / ARC; t = P[..., 1]; n = np.stack([np.sin(th) / A_, t * 0, np.cos(th) / B_], -1); n /= length(n, axis=-1)[..., None]; p = np.stack([A_ * np.sin(th), gy + t, c0 + B_ * np.cos(th)], -1) + n * (off - t * t / .30)[..., None]; p[..., 2] -= back; return p
lens = Part(); ks = np.linspace(0, 1, 9); mid = np.array([0, .006]); L_ = np.stack([bowl(mid + (rim(-.001) - mid) * k) for k in ks[1:]], 0); lens.sheet(np.concatenate([np.repeat(bowl(mid[None]), 80, 0)[None], L_]).transpose(1, 0, 2), 0, loop=True); V, F, M, _ = lens.done(); V = bod(V); e = 1e-4
q = np.stack([(mid + (rim(-.001) - mid) * k) for k in ks], 0).transpose(1, 0, 2).reshape(-1, 2); nl = np.cross(bowl(q + [e, 0]) - bowl(q - [e, 0]), bowl(q + [0, e]) - bowl(q - [0, e])); nl /= length(nl, axis=1)[:, None]; nb = bod(nl); w = np.array([np.dot(np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]), nb[f[0]]) for f in F]); put('lens', V, F if w.sum() > 0 else [f[::-1] for f in F], rigid(len(V), 'head'), nb)
fr = Part(); side_ = (np.abs(rim()[:, 0]) / .105) ** 2; deep = .026 + .010 * side_; ring = lambda o, off, bk: bowl(rim(o), off, 1.) + [0, 0, 1] - np.stack([side_ * 0, side_ * 0, bk * deep], 1)
for rows, m in (([(-.0036, -.0004, 0), (-.0034, .0020, 0), (-.0010, .0032, 0), (.0024, .0028, 0), (.0046, .0004, .02)], 0), ([(.0046, .0004, .02), (.0056, -.0006, .25), (.0056, -.0006, .70), (.0036, -.0008, .74)], 0), ([(.0030, -.0008, .74), (.0050, -.001, .86), (.0044, -.001, 1.20), (.0, -.001, 1.34), (-.008, -.001, 1.36)], 1)): fr.sheet(np.stack([ring(*r) for r in rows], 1), m, loop=True)
for s in (1, -1):  # the arms that hold the strap
    P = []
    for k in np.linspace(0, 1, 6): x_ = .0905 + .0165 * np.sin(k * np.pi * .5) ; z_ = .110 - .046 * k; P.append([[s * x_, gy + v * (.026 - .006 * k) + .002, z_] for v in np.linspace(-1, 1, 5)])
    P = np.array(P); n = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)); n /= length(n, axis=-1)[..., None]; n *= np.sign(n[2, 2, 0]) * s; (fr.solid(P + n * .0034, P, 0) if s < 0 else fr.solid(P[:, ::-1] + n[:, ::-1] * .0034, P[:, ::-1], 0))
def outwards(p, c=(0, gy, .06)):  # every closed or open piece of a hard object looks away from the head
    for i, V in enumerate(p.V): pass
    return p
def fix(p, c):  # turn faces so that they look away from c, piece by piece
    V, F, M, _ = p.done(); lab = np.arange(len(V)); par = lab.copy()
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for f in F:
        for i in f[1:]: par[find(i)] = find(f[0])
    tot = {}
    for f in F: a = V[list(f)]; m = a.mean(0); tot[find(f[0])] = tot.get(find(f[0]), 0) + np.dot(np.cross(a[1] - a[0], a[2] - a[1]), m - c)
    F = [f if tot[find(f[0])] > 0 else f[::-1] for f in F]; V = bod(V); return V, F, rigid(len(V), 'head'), None, M
join('frame', fix(fr, np.array([0, gy, .085])))
def strap(name, fn, clip):  # fn: what it lies on, in the game's axes
    p = Part(); psi = np.radians(np.concatenate([np.linspace(70, 100, 7), np.linspace(105, 255, 31), np.linspace(260, 290, 7)])); v = np.linspace(-1, 1, 5); P = np.zeros((len(psi), 5, 3)); k = np.stack([np.sin(psi), psi * 0, np.cos(psi)], 1); zz = np.cos(psi)
    for j, w in enumerate(v): y_ = gy + .004 + .010 * step(.3, -.8, zz) + w * .0195; o = np.stack([psi * 0, y_, np.full(len(psi), C[2])], 1); r = march(fn, o, k, .20); P[:, j] = np.stack([r, y_, r * 0], 1)
    r = P[..., 0]; r = np.maximum(r, r.max(1, keepdims=True) - .005); hold = step(100, 74, np.degrees(np.minimum(psi, 2 * np.pi - psi)))[:, None]; at = np.hypot(.107, .064 - C[2]); r = r * (1 - hold) + np.maximum(at / np.abs(np.cos(np.minimum(psi, 2 * np.pi - psi) - np.arctan2(.107, .064 - C[2])))[:, None], r * 0) * hold
    for _ in range(3): r = (np.pad(r, ((1, 0), (0, 0)), 'edge')[:-1] + 2 * r + np.pad(r, ((0, 1), (0, 0)), 'edge')[1:]) / 4
    Q = np.stack([k[:, None, 0] * r, P[..., 1], C[2] + k[:, None, 2] * r], -1); kk = np.repeat(k[:, None], 5, 1); p.solid(Q + kk * .0034, Q + kk * .0008, 0)
    for a in ((128, 232) if clip else (232,)): i = int(np.argmin(np.abs(psi - np.radians(a)))); tn = Q[i + 1, 2] - Q[i - 1, 2]; tn /= length(tn); nn = np.cross([0, 1, 0], tn); nn *= np.sign(nn @ k[i]); [p.box(Q[i, 2] + nn * .0042 + tn * s, [tn, [0, 1, 0], nn], [.0022, .0235, .0022], 1, .001) for s in (-.0085, .0, .0085)]; [p.box(Q[i, 2] + nn * .0042 + np.array([0, s, 0]), [tn, [0, 1, 0], nn], [.0107, .0020, .0022], 1, .001) for s in (-.0225, .0225)]
    if clip: i = len(psi) // 2; p.box(Q[i, 2] + k[i] * .0048, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [.0095, .0265, .0022], 1, .0015)
    V, F, W, _, M = fix(p, C); join(name, (V, F, W, None, M))
hs = lambda Q: np.minimum(helmet(bod(Q)), pads(bod(Q))); strap('strap', hs, True); strap('strapcap', lambda Q: beanie(bod(Q)), False)
# ---------------------------------------------------------------- gaiter: pulled up over the nose, or loose round the neck
V, F, N = crisp(sampled(q := Grid([-.13, -.19, 1.44], [.13, .12, 1.78], .0062), GU), [-.12, -.18, 1.445], [.12, .11, 1.70], .0060, 4600, 2, e=.003); gu = (V, F, N)
def loose(P): Q = gam(P); y, z = Q[..., 1], Q[..., 2]; t = 1.568 + .02 * step(.0, -.06, z); a = np.arctan2(Q[..., 0], z - .01); dn = np.abs(cone(P, [0, .012, 1.46], [0, .004, 1.60], .087, .088) + .0042 * np.sin(y * 165 + 1.4 * np.sin(a * 2 + 1) + .8 * np.sin(a * 5))) - .0046; return smax(dn, y - t - .006 * np.sin(a * 3), .006)
V, F, N = crisp(loose, [-.12, -.12, 1.445], [.12, .13, 1.64], .0048, 4800)
for n, (V, F, N) in (('gaiterup', gu), ('gaiterdown', (V, F, N))): W = rigid(len(V), 'head'); t = sm(1.50, 1.60, V[:, 2] + .25 * np.maximum(0, -V[:, 1] - .05)) if n == 'gaiterup' else sm(1.50, 1.70, V[:, 2]); W[:, BI['head']] = t; k = np.minimum(1 - t, sm(1.46, 1.53, V[:, 2])); W[:, BI['neck']] = k; W[:, BI['spine2']] = 1 - t - k; put(n, V, F, W, N)
# ---------------------------------------------------------------- hands, one side built and mirrored. 30 back of the hand, 31 palm, 32 wrist strap, 33 cuff
wr, kn, tp = J['handL'], J['fingL'], J['tipsL']; end = np.array([.655, -.114, .893]); D1 = (kn - wr) / length(kn - wr); Wd = np.array([0, -1, 0]) - D1 * (np.array([0, -1, 0]) @ D1); Wd /= length(Wd); Nd = np.cross(D1, Wd); hand = sub(['handL', 'fingL', 'tipsL', 'thumbL', 'foreTL']); fa = (wr - J['foreL']) / length(wr - J['foreL']); th = np.array([.592, -.158, .965]); pal = -np.sign(Nd[0]) * Nd
def flat(P, a, b, r1, r2, sq): e = (P - a) @ Nd; P2 = P + (e * (1 / sq - 1))[..., None] * Nd; b2 = b + ((b - a) @ Nd) * (1 / sq - 1) * Nd; return cone(P2, a, b2, r1, r2) * min(1, sq)
def pair(name, fn, lo, hi, h, keep, it=1):
    V, F, N = crisp(fn, lo, hi, h, keep, it); W = weigh(B, V, F, 5); W[:, :BI['clavL']] = 0; W[:, BI['foreTL']] += W[:, BI['foreL']] + W[:, BI['upL']]; W[:, [BI['foreL'], BI['upL']]] = 0; W[:, BI['clavR']:] = 0; W /= np.maximum(W.sum(1, keepdims=True), 1e-6); W2 = W.copy(); a, b = BI['clavL'], BI['clavR']; W2[:, b:b + 12] = W[:, a:a + 12]; W2[:, a:a + 12] = 0; n = len(V); al = (V - wr) @ fa; M = np.where(np.abs(al + .012) < .0105, 32, np.where(al < -.022, 33, np.where(N @ pal > .30, 31, 30))); put(name, np.concatenate([V, V * [-1, 1, 1]]), F + [tuple(i + n for i in f)[::-1] for f in F], np.concatenate([W, W2]), np.concatenate([N, N * [-1, 1, 1]]), np.concatenate([M, M]))
gm = Grid([.50, -.215, .85], [.72, -.01, 1.14], .0050); H1 = sampled(gm, gm.body(hand, .05))
def wrist(P, m, r):  # the cuff: drawn in at the wrist by a strap, then wider again where it goes up the sleeve
    al = (P - wr) @ fa; m = smin(m, cone(P, wr - fa * .066, wr + D1 * .014, r, r - .001), .012); rad = length((P - wr) - al[..., None] * fa, axis=-1); m = m + .0030 * np.exp(-((al + .012) / .013) ** 2); m = m - .0030 * step(.0115, .0100, np.abs(al + .012)); return smax(m, -al - .060, .003)
def mitt(P):
    e = (P - kn) @ Nd; al = (P - kn) @ D1; m = smin(smin(H1(P) - .0095, flat(P, wr + D1 * .02, kn + D1 * .004, .049, .055, .52), .015), flat(P, kn - D1 * .002, tp + (end - tp) * .62, .055, .045, .50), .02); m = smin(m, cone(P, J['thumbL'] + [0, -.004, 0], th, .023, .0195), .010); s_ = np.where(e * np.sign(pal @ Nd) < 0, 1., 0.)
    m = m + s_ * .0022 * (np.exp(-((al + .004) / .0045) ** 2) + np.exp(-((al - .030) / .0045) ** 2)) * step(.0, .012, np.abs(e)) - .0011 * np.exp(-((e * np.sign(pal @ Nd) - .004) / .0022) ** 2) * step(-.03, .0, al); return wrist(P, m, .0405)
pair('mitts', mitt, [.50, -.215, .85], [.72, -.01, 1.14], .0046, 3000)
gm2 = Grid([.50, -.200, .86], [.71, -.02, 1.12], .0038); H2 = sampled(gm2, gm2.body(hand, .04))
def glove(P): al = (P - kn) @ D1; e = ((P - kn) @ Nd) * np.sign(pal @ Nd); m = H2(P) - .0042 - .0016 * step(.0, -.006, e) * np.exp(-((al + .004) / .012) ** 2) + .0010 * np.sin(al * 420) * step(.004, -.004, e) * step(-.01, .02, al); return wrist(P, m, .0370)
pair('gloves', glove, [.50, -.200, .86], [.71, -.02, 1.12], .0038, 5200)
# ---------------------------------------------------------------- pack: a bag that lies on the back of the jacket, and straps that follow its surface. 40 cloth, 41 webbing, 42 plastic
z_ = np.load(d + '/jacket_n.npz'); JV = np.load(d + '/jacket_ride_c.npy').astype('f8'); JF = [tuple(int(i) for i in f) for f in z_['F0']]; JV = relax(JV, JF, 6); back = -np.percentile(JV[(np.abs(JV[:, 0]) < .10) & (np.abs(JV[:, 2] - 1.28) < .06)][:, 1], 92); print('back of the jacket', back); jt = BVHTree.FromPolygons([Vector(v) for v in JV], JF); tw = lambda y: 1 - .20 * step(1.32, 1.51, y)
def rbox(Q, c, h, r): q = np.stack([Q[..., 0] / tw(Q[..., 1]), Q[..., 1], Q[..., 2]], -1); return length(np.maximum(0, np.abs(q - c) - np.array(h) + r), axis=-1) - r
def bag(P): Q = gam(P); x, y, z = np.moveaxis(Q, -1, 0); b = rbox(Q, [0, 1.288, back - .062], [.132, .215, .074], .055) * .95; b = b - .003 * np.sin(y * 34 + 2 * np.sin(x * 14)) * step(back - .03, back - .10, z); b = smin(b, rbox(Q, [0, 1.200, back - .140], [.098, .104, .030], .026), .010) + .005 * np.exp(-(((y - 1.413 + (z - back) * .1) / .006) ** 2)); return smin(b, rbox(Q, [0, 1.445, back - .128], [.086, .030, .022], .018), .012)
V, F, N = crisp(bag, [-.20, -.02 - back, 1.04], [.20, .26 - back, 1.54], .0090, 4200); W = rigid(len(V), 'spine2') * .7; W[:, BI['spine1']] = .3; put('bag', V, F, W, N, np.full(len(V), 40))
def hit(o, k, out=False): h = jt.ray_cast(Vector(o), Vector(k), .5)[0] if out else jt.ray_cast(Vector(o + k * .5), Vector(-k), .5)[0]; return None if h is None else np.array(h)
p = Part()
for s in (1, -1):  # from the top of the bag over the shoulder, down the chest, and as webbing under the arm back to the bag
    pts = []
    for a in np.radians(np.linspace(28, 150, 15)): pts.append(hit(np.array([s * .098, .0, 1.36]), np.array([0, math.cos(a), math.sin(a)])))
    for t in np.linspace(0, 1, 10)[1:]: pts.append(hit(np.array([s * (.098 + .030 * t * t), .0, 1.425 - .225 * t]), np.array([0, -1., 0])))
    for a in np.radians(np.linspace(12, 128, 12)): pts.append(hit(np.array([s * .03, .02, 1.185 - .045 * (a / 2.2)]), np.array([s * math.sin(a), -math.cos(a), 0]), True))
    pts = np.array([q for q in pts if q is not None and abs(q[0]) < .30])
    for _ in range(4): pts[1:-1] = (pts[:-2] + 2 * pts[1:-1] + pts[2:]) / 4
    l_ = np.concatenate([[0], np.cumsum(length(np.diff(pts, axis=0), axis=1))]); u = np.linspace(0, l_[-1], 64); P = np.stack([np.interp(u, l_, pts[:, c]) for c in range(3)], 1); T = np.gradient(P, axis=0); T /= length(T, axis=1)[:, None]; nn = np.array([np.array(jt.find_nearest(Vector(q))[1]) for q in P]); nn *= np.sign((nn * (P - [0, .0, 1.25])).sum()); nn = nn - (nn * T).sum(1)[:, None] * T
    for _ in range(3): nn[1:-1] = (nn[:-2] + 2 * nn[1:-1] + nn[2:]) / 4
    nn /= length(nn, axis=1)[:, None]; b = np.cross(T, nn); f = u / l_[-1]; soft_ = step(.62, .57, f); hw = .0115 + .0165 * soft_ * (1 - .35 * step(.42, .58, f)); tk = .0016 + .0095 * soft_; W_ = np.linspace(-1, 1, 7); bel = 1 - np.abs(W_) ** 4 * .7; O = P[:, None] + b[:, None] * (W_[None] * hw[:, None])[..., None] + nn[:, None] * (.002 + bel[None] * tk[:, None])[..., None]; I = P[:, None] + b[:, None] * (W_[None] * hw[:, None])[..., None] + nn[:, None] * .0005; k0 = int(np.argmin(np.abs(f - .60))); (lambda a, c: (p.solid(gam(a[:k0 + 1]), gam(c[:k0 + 1]), 40), p.solid(gam(a[k0:]), gam(c[k0:]), 41)))(O, I)
    i = k0; p.box(gam(P[i] + nn[i] * .008), [gam(T[i]), gam(b[i]), gam(nn[i])], [.012, .019, .0035], 42, .002); i = int(np.argmin(np.abs(P[:, 2] - 1.335) + (P[:, 1] > 0) * 9)); st = P[i] + nn[i] * .013; p.box(gam(st), [gam(T[i]), gam(b[i]), gam(nn[i])], [.009, .014, .003], 42, .002); (globals().__setitem__('stL' if s > 0 else 'stR', st))
c = np.array([hit(np.array([x_, 0, stL[2]]), np.array([0, -1., 0])) + [0, -.008, 0] for x_ in np.linspace(stL[0] - .01, stR[0] + .01, 12)]); c[:, 1] = np.minimum(c[:, 1], np.interp(c[:, 0], [stR[0], 0, stL[0]], [stR[1], min(stL[1], stR[1]) - .004, stL[1]])); p.solid(gam(np.stack([c + [0, -.0016, .009], c + [0, -.0016, -.009]], 1)), gam(np.stack([c + [0, .0004, .009], c + [0, .0004, -.009]], 1)), 41); p.box(gam(c[6] + [0, -.004, 0]), np.eye(3), [.019, .0135, .0042], 42, .002)  # chest strap
V, F, M, _ = p.done(); V = bod(V); par = np.arange(len(V)); nr = [jt.find_nearest(Vector(v)) for v in V]; jn = np.array([np.array(h[1]) for h in nr]); jn *= np.sign((jn * (V - [0, 0, 1.25])).sum()); W = np.array([z_['W0'][JF[h[2]][0]] for h in nr])
def find(a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a
for f in F:
    for i in f[1:]: par[find(i)] = find(f[0])
root = np.array([find(i) for i in range(len(V))]); mid_ = {r_: V[root == r_].mean(0) for r_ in set(root)}; tot = {}
for f in F: a = V[list(f)]; r_ = root[f[0]]; tot[r_] = tot.get(r_, 0) + np.dot(np.cross(a[1] - a[0], a[2] - a[1]), jn[f[0]] if M[f[0]] != 42 else a.mean(0) - mid_[r_])
F = [f if tot[root[f[0]]] > 0 else f[::-1] for f in F]; join('straps', (V, F, W, None, M))
np.savez_compressed(d + '/parts.npz', **{f'{k}_{n}': (np.asarray(a, 'f4') if n in 'VWN' else np.asarray(a, 'u1') if n == 'M' else np.array([f if len(f) == 4 else (*f, -1) for f in a], 'i4')) for k, v in out.items() for n, a in v.items() if a is not None})
# ---------------------------------------------------------------- a look at them
COL = {0: (.03, .03, .035), 1: (.12, .12, .12), 20: (.05, .05, .055), 21: (.02, .02, .02), 22: (.01, .01, .01), 23: (.04, .04, .045), 24: (.10, .10, .10), 25: (.3, .3, .3), 30: (.4, .3, .18), 31: (.10, .07, .05), 32: (.05, .05, .05), 33: (.3, .22, .13), 40: (.05, .06, .05), 41: (.02, .02, .02), 42: (.2, .2, .2)}; NAME = dict(lens=(.5, .2, .05), beanie=(.4, .15, .08), gaiterup=(.16, .16, .20), gaiterdown=(.16, .16, .20), strap=(.6, .6, .6), strapcap=(.6, .6, .6)); sk = material('skin', (.78, .55, .44))
def show(names, O):
    mesh('b', B['V'] + O, B['F'], sk)
    for n in names:
        v = out[n]; M = v['M'] if v['M'] is not None else np.zeros(len(v['V']), int)
        for m in sorted(set(int(i) for i in M)): f = [q for q in v['F'] if M[q[0]] == m]; col = NAME[n] if n in NAME and m == 0 else COL[m]; o = mesh(n, v['V'] + O, f, material('%s%d' % (n, m), col, .12 if n == 'lens' else .5)); o.data.normals_split_custom_set_from_vertices([tuple(map(float, q)) for q in (v['N'] if v['N'] is not None else flat_n(v['V'], v['F']))])
for i, ns in enumerate((['helmet', 'lens', 'frame', 'strap', 'gaiterup', 'mitts', 'bag', 'straps'], ['helmet', 'lens', 'frame', 'strap', 'gaiterdown', 'gloves'], ['beanie', 'lens', 'frame', 'strapcap', 'gaiterdown', 'mitts'])): show(ns, np.array([i * .75, 0, 0]))
mesh('j', JV, JF, material('jk', (.10, .22, .14), .8))
shoot(d + '/pt', [(25, 4), (80, 6), (160, 10), (-60, 0)], look=(.75, 0, 1.66), dist=2.2, w=1500, h=560, lens=62, samples=24); shoot(d + '/ph', [(60, 4), (-70, 10)], look=(.62, -.1, 1.0), dist=.9, w=700, h=700, lens=62, samples=24); shoot(d + '/pg', [(60, 4), (-70, 10)], look=(1.37, -.1, 1.0), dist=.9, w=700, h=700, lens=62, samples=24); shoot(d + '/pk', [(20, 10), (120, 10), (190, 10)], look=(0, 0, 1.28), dist=1.9, w=640, h=760, lens=62, samples=24)
