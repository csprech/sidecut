# Boots and bindings. Boots: a smooth shell from distance fields on a lugged sole, with laces. Bindings: base tray, heel hoop, highback, two padded straps with ladders and ratchets that lie on the boot.
# usage: gear.py base.blend dir      writes dir/gear.npz (one left boot in the body's axes, one left binding in its own axes: toe +x, up from the topsheet, outside +z)
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from cut import *
def facing_out(V, F, c):  # turn the faces of one closed piece so that they look away from its middle
    n = np.zeros(3); o = 0
    for f in F: a = V[list(f)]; o += np.dot(np.cross(a[1] - a[0], a[2] - a[0]), a.mean(0) - c)
    return F if o > 0 else [f[::-1] for f in F]
# ---------------------------------------------------------------- the boot, in (forward, up, outside)
el = lambda P, c, r: (np.linalg.norm((P - np.array(c)) / np.array(r), axis=-1) - 1) * min(r)
smax = lambda a, b, k: -smin(-a, -b, k)
bend = lambda t: -.010 * np.clip(t / .13, 0, 1.3) ** 2  # the toes point a little inwards
def upper(P):
    t, u, r = P[..., 0], P[..., 1], P[..., 2] - bend(P[..., 0]); Q = np.stack([t, u, r], -1)
    D = smin(el(Q, [.088, .044, 0], [.076, .041, .0535]), cone(Q, [.060, .050, 0], [-.030, .070, 0], .050, .052, 1), .030); D = smin(D, el(Q, [-.092, .056, 0], [.060, .060, .0425]), .030)
    D = smin(D, cone(Q, [.022, .080, 0], [-.048, .140, 0], .043, .054, 1), .035); S = Q * [1, 1, 1.10]; D = smin(D, cone(S, [-.062, .125, 0], [-.036, .330, 0], .0565, .0640, 1), .040)
    front = sm(-.062, -.012, t - (u - .15) * .2); D = D + .0016 * np.sin((u + t * .55) * 330 + 1.1 * np.sin(r * 60)) * front * sm(.105, .125, u) * sm(.215, .165, u)  # it bends here: creases over the instep
    D = D - .0022 * sm(.012, .004, np.abs(r) - .019) * sm(.02, .0, t - .05) * sm(-.01, .02, t + .095 - (u - .1) * .1) * sm(.055, .075, u)  # the tongue stands up between the eyestays
    D = D - .0035 * np.exp(-((u - .312) / .012) ** 2)  # padded collar
    return smax(smax(D, .014 - u, .003), u - .326, .010)
g = Grid([-.17, .0, -.075], [.185, .345, .075], .0076); V, F = g.mesh(upper(g.P), 'u'); e = 1e-4
for _ in range(4): d = upper(V); n = np.stack([upper(V + np.eye(3)[c] * e) - upper(V - np.eye(3)[c] * e) for c in range(3)], -1) / (2 * e); V = V - (d / np.maximum((n * n).sum(-1), .2))[:, None] * n * .7
F = facing_out(V, F, V.mean(0)); nV = np.stack([upper(V + np.eye(3)[c] * e) - upper(V - np.eye(3)[c] * e) for c in range(3)], -1); nV /= np.linalg.norm(nV, axis=1)[:, None]; boot = Part(); boot.add(V, F, 0, V[:, :2])
half = lambda t: np.where(t > .06, np.sqrt(np.maximum(0, 1 - (np.maximum(0, t - .06) / .110) ** 2.3)) * .0565, np.where(t < -.105, np.sqrt(np.maximum(0, 1 - ((-.105 - np.minimum(t, -.105)) / .052) ** 2.2)) * .0440, .0440 + .0125 * sm(-.105, .055, t) - .0035 * np.exp(-((t + .035) / .04) ** 2)))
ts = np.concatenate([.170 - .115 * (1 - np.cos(np.linspace(0, np.pi / 2, 12))), np.linspace(.045, -.100, 13), -.157 + .052 * (1 - np.cos(np.linspace(np.pi / 2, 0, 9)))]); side = [(t, half(t) + bend(t)) for t in ts] + [(t, -half(t) + bend(t)) for t in ts[::-1][1:-1]]; O = np.array(side); ctr = np.array([0., 0.])
dO = np.roll(O, -1, 0) - np.roll(O, 1, 0); nO = np.stack([dO[:, 1], -dO[:, 0]], 1); nO /= np.linalg.norm(nO, axis=1)[:, None]; nO *= np.sign((nO * O).sum(1).mean()); arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(O, axis=0), axis=1))]); spring = lambda t: .010 * np.clip((t - .07) / .10, 0, 1) ** 2 + .003 * np.clip((-.10 - t) / .05, 0, 1) ** 2
def ring(off, h): p = O + nO * off; return np.stack([p[:, 0], h + spring(p[:, 0]), p[:, 1]], 1)
for lay, m in (([(-.004, .0), (.0005, .0012), (.0020, .0045), (.0020, .0125)], 2), ([(.0008, .0128), (.0014, .0150), (.0006, .0235), (-.0010, .0262), (-.0065, .0268)], 1)):
    rows = np.stack([ring(*q) for q in lay], 1); boot.sheet(rows, m, np.stack([np.repeat(arc[:, None], len(lay), 1), rows[..., 1]], -1), loop=True)
flat = ring(-.004, .0); n_ = len(ts); boot.add(flat, [(i, i + 1, len(O) - 1 - i, (len(O) - i) % len(O)) for i in range(1, n_ - 1)] , 2, flat[:, [0, 2]])
ub = BVHTree.FromPolygons([Vector(v) for v in V], F)
def on(t, u, r, d):  # the point on the shell above a place on the instep
    o = np.array([t + .12, u + .16, r]); k = np.array([-.6, -.8, 0]); h, n, _, _ = ub.ray_cast(Vector(o), Vector(k)); return None if h is None else np.array(h) + np.array(n) * d
for i in range(9):  # laces, crossing over the tongue
    a = i / 8; t0, t1 = .052 - a * .080, .052 - (a + .115) * .080; u0 = .06 + a * .10
    for s in (1, -1):
        P = [on(t0 + (t1 - t0) * k, u0, s * (-.0225 + .045 * k) + bend(t0), .0028 + .0012 * math.sin(k * math.pi) * (1 + s * .5)) for k in np.linspace(0, 1, 7)]
        if all(p is not None for p in P): boot.tube(P, .0019, 3, 5)
    for s in (1, -1):
        p = on(t0, u0, s * .0235 + bend(t0), .0008); q = on(t0 - .006, u0, s * .0235 + bend(t0), .0008)
        if p is not None and q is not None: boot.tube([p, (p + q) / 2, q], .0034, 4, 6)
P_ = np.array([on(-.115, .30, r, 0) if 0 else [-.112 - .010 * math.cos(r), .300 + .022 * math.sin(r), 0] for r in np.linspace(-1.2, 1.9, 8)]); boot.sheet(np.stack([P_ + [0, 0, -.008], P_ + [0, 0, .008]], 1), 3)  # pull loop
bV, bF, bM, bU = boot.done(); print('boot', len(bV), len(bF))
# ---------------------------------------------------------------- the binding. up is counted from the topsheet: the sole stands .023 above it
bb = BVHTree.FromPolygons([Vector(v + [0, UP, 0]) for v in bV], bF); K = Part()
def slab(pts, y0, y1, m, mt=None):  # a plate from an outline seen from above
    P = np.array(pts, 'f8'); n = len(P); lo, hi = [np.stack([P[:, 0], np.full(n, y), P[:, 1]], 1) for y in (y0, y1)]; K.sheet(np.stack([lo, hi], 1), m, loop=True); h = n // 2; K.add(hi, [(i, i + 1, n - 2 - i, n - 1 - i) for i in range(h - 1)], m if mt is None else mt)
xs = np.linspace(-.105, .125, 9); w = lambda x: np.interp(x, [-.105, -.03, .06, .125], [.047, .049, .057, .052]); slab([(x, w(x)) for x in xs] + [(x, -w(x)) for x in xs[::-1]], .0005, .015, 10); xs = np.linspace(-.085, .120, 7); slab([(x, w(x) - .004) for x in xs] + [(x, -w(x) + .004) for x in xs[::-1]], .015, .0215, 11)  # tray, foam bed
slab([(x, z) for x, z in [(.118, .050), (.1185, .050), (.148, .034), (.153, .0), (.153, -.0), (.148, -.034), (.1185, -.050), (.118, -.050)]], .001, .017, 11)  # toe ramp
rail = [(-.118, .030, .088), (-.092, .012, .086), (-.060, .002, .070), (-.025, .001, .050), (.010, .001, .042), (.045, .001, .038), (.080, .001, .028), (.112, .002, .015)]  # side walls: along, from, to
for s in (1, -1):
    top = np.array([[x, b, 0] for x, a, b in rail]); bot = np.array([[x, a, 0] for x, a, b in rail]); zz = np.array([w(x) + .0045 for x, _, _ in rail])[:, None]
    outr = np.stack([np.stack([p[:, 0], p[:, 1], (zz[:, 0] + o) * s], 1) for p, o in ((bot, .0035), (bot * .25 + top * .75, .0045), (top, .002))], 1); inr = np.stack([np.stack([p[:, 0], p[:, 1], (zz[:, 0] - .0025) * s], 1) for p in (bot, bot * .25 + top * .75, top)], 1); (K.solid(outr, inr, 10) if s > 0 else K.solid(inr, outr, 10))
hoop = lambda t, o: (-.092 - (.082 + o) * np.cos(t), (.0600 + o) * np.sin(t)); th = np.linspace(-1.60, 1.60, 29)  # heel hoop: a bent bar round the back of the boot
def bar(o, y0, y1, m, lean=.0): x, z = hoop(th, o); return x, z
prof = [(.0000, .058), (.0085, .060), (.0095, .066), (.0095, .080), (.0080, .0855), (.0000, .087), (.0000, .058)]; K.sheet(np.stack([np.stack([hoop(th, o)[0], np.full(len(th), y) + .010 * np.cos(th) ** 4, hoop(th, o)[1]], 1) for o, y in prof], 1), 12)
hb = lambda u, v: np.array([(-.078 + .030 * v ** 1.3) - (.0915 - .006 * v) * math.cos(u * (1.12 - .30 * v)), .070 + v * (.232 - .040 * abs(u) ** 2.4 - .012 * (u + .25) ** 2), (.0745 - .0100 * v) * math.sin(u * (1.12 - .30 * v))])  # highback, leaning with the shin
U = np.linspace(-1, 1, 25); Vv = np.linspace(0, 1, 17); S = np.array([[hb(u, v) for u in U] for v in Vv]); dn = np.cross(np.gradient(S, axis=1), np.gradient(S, axis=0)); dn /= np.linalg.norm(dn, axis=-1)[..., None]; dn *= -np.sign((dn * (S - [-.05, .2, 0])).sum(-1).mean()); uv = np.stack(np.meshgrid(U, Vv), -1)  # dn: inwards
rib = .0030 * np.exp(-((np.abs(U) - .46) / .10) ** 2)[None, :] * sm(.02, .2, Vv)[:, None]; K.solid(S - dn * (.0032 + rib)[..., None], S + dn * .0008, 13, U=uv)
pad = S[1:-1, 3:-3]; dp = dn[1:-1, 3:-3]; h = np.minimum(np.minimum(np.arange(15), np.arange(15)[::-1])[:, None], np.minimum(np.arange(19), np.arange(19)[::-1])[None, :]); K.sheet(pad + dp * (.0008 + .0062 * np.minimum(1, h / 1.5) ** .6)[..., None], 14, uv[1:-1, 3:-3], flip=True)  # soft pad
K.box([-.182, .118, 0], [[.98, .2, 0], [-.2, .98, 0], [0, 0, 1]], [.0065, .020, .017], 15, .003); K.box([-.187, .098, 0], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [.005, .008, .024], 16, .002)  # forward lean stop
def strap(at, lean, wide, thick, m, a0, a1, low, ends):  # round the boot in a plane that leans back; a0..a1: angles from one side rail to the other
    s = np.array([math.sin(lean), math.cos(lean), 0]); nx = np.array([s[1], -s[0], 0]); at = np.array([*at, 0.]); th = np.linspace(a0, a1, 37); W = np.linspace(-1, 1, 9); raw = np.zeros((len(W), len(th)))
    for i, v in enumerate(W):
        for j, t in enumerate(th):
            d = s * math.cos(t) + np.array([0, 0, 1.]) * math.sin(t); o = at + nx * v * wide * .5; h_ = bb.ray_cast(Vector(o + d * .2), Vector(-d), .2)[3]; raw[i, j] = .2 - h_ if h_ is not None else .03
    rr = raw.max(0) * .5 + raw.mean(0) * .5; rr = np.convolve(np.pad(rr, 2, 'edge'), [.1, .2, .4, .2, .1], 'valid'); mid = (raw * .65 + rr[None] * .35); mid = np.maximum(mid, np.roll(mid, 1, 1) * .985); hw = wide * .5 * (ends + (1 - ends) * np.sin(np.clip((th - a0) / (a1 - a0), 0, 1) * np.pi) ** .55); P, N, UVs = [], [], []
    for j, t in enumerate(th):
        d = s * math.cos(t) + np.array([0, 0, 1.]) * math.sin(t); col = []
        for i, v in enumerate(W): p = at + nx * v * hw[j] + d * (np.interp(v * hw[j] / (wide * .5), W, mid[:, j]) + .0015); p[1] = max(p[1], low) ; col.append(p)
        P.append(col); UVs.append([(t, v) for v in W])
    P = np.array(P); n = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)); n /= np.linalg.norm(n, axis=-1)[..., None] + 1e-9; n *= np.sign((n * (P - at)).sum(-1).mean()); puff = thick * (1 - np.abs(W) ** 5 * .75)[None, :, None]; K.solid(P + n * puff, P, m, U=np.array(UVs)); return P, n, th, puff
def flat_strap(P, n, j0, j1, wd, m, lift, ext=None):  # a plastic ladder that lies on the end of a strap
    c = P[:, 4]; nn = n[:, 4]; ac = P[:, 5] - P[:, 3]; ac /= np.linalg.norm(ac, axis=1)[:, None]; idx = range(j0, j1); A = np.array([[c[j] + nn[j] * lift + ac[j] * q * wd for q in (-1, 1)] for j in idx]); B = np.array([[c[j] + nn[j] * (lift - .0028) + ac[j] * q * wd for q in (-1, 1)] for j in idx]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(A[:, 0], axis=0), axis=1))]); K.solid(A, B, m, U=np.stack([np.stack([L, L * 0 - 1], 1), np.stack([L, L * 0 + 1], 1)], 1))
def buckle(P, n, th, at_, wd, ln, lift):  # ratchet: base, side cheeks, lever
    j = int(np.argmin(np.abs(th - at_))); c, nn = P[j, 4], n[j, 4]; al = P[j + 1, 4] - P[j - 1, 4]; al /= np.linalg.norm(al); nn = nn - al * (nn @ al); nn /= np.linalg.norm(nn); ac = np.cross(nn, al); A = [al, nn, ac]
    K.box(c + nn * (lift + .001), A, [ln, .0022, wd], 16, .001); [K.box(c + nn * (lift + .006) + ac * q * (wd - .0012) + al * -.004, A, [ln * .72, .0062, .0014], 16, .002) for q in (-1, 1)]; a2 = al * .985 + nn * .17; a2 /= np.linalg.norm(a2); K.box(c + nn * (lift + .0125) + al * .003, [a2, np.cross(ac, a2), ac], [ln * .95, .0016, wd * .86], 15, .0012); K.box(c + nn * (lift + .0098) - al * ln * .55, A, [.0035, .0035, wd * .8], 16, .002)
a = strap([-.036, .070], .66, .066, .0110, 17, -1.72, 1.62, .048, .62); flat_strap(a[0], a[1], 26, 37, .0115, 18, .0135); buckle(a[0], a[1], a[2], .98, .0155, .026, .0125); K.box(a[0][35, 4] + a[1][35, 4] * .008, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [.009, .009, .003], 16, .003)
b = strap([.083, .046], .10, .044, .0085, 19, -1.75, 1.62, .030, .60); flat_strap(b[0], b[1], 27, 37, .0090, 18, .0112); buckle(b[0], b[1], b[2], 1.02, .0125, .021, .0100)
for s in (1, -1):
    for x, y in ((-.098, .050), (.052, .030)): K.box([x, y, s * (w(x) + .0095)], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [.0065, .0065, .0022], 16, .0022)  # bolts
kV, kF, kM, kU = K.done(); print('binding', len(kV), len(kF)); q = np.concatenate([V[:, :1] - -.036, V[:, 1:2] + UP - .070], 1) @ np.array([math.cos(.66), -math.sin(.66)]); up_ = q * 0 + V[:, 1]; cV = V + nV * (.013 * sm(.040, .026, np.abs(q)) * sm(.045, .07, up_))[:, None]  # what trousers rest on: the boot with its strap grown into one skin
np.savez_compressed(args[1] + '/gear.npz', cV=wld(cV), cF=np.array(F), bV=wld(bV), bL=bV, bF=np.array(bF), bM=bM, bU=bU, kV=kV, kF=np.array(kF), kM=kM, kU=kU)
if __name__ == '__main__':
    [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; col = {0: (.05, .05, .055), 1: (.6, .6, .58), 2: (.03, .03, .03), 3: (.5, .5, .5), 4: (.2, .2, .2), 10: (.05, .05, .055), 11: (.12, .12, .12), 12: (.45, .45, .47), 13: (.09, .09, .1), 14: (.03, .03, .03), 15: (.5, .5, .5), 16: (.6, .6, .62), 17: (.1, .1, .1), 18: (.25, .25, .25), 19: (.07, .07, .07)}
    def show(V, F, M, up, O):
        for m in sorted(set(M)): f = [q for q in F if M[q[0]] == m]; mesh('m%d' % m, np.stack([V[:, 0] + O, -V[:, 2], V[:, 1] + up], 1), f, material('k%d' % m, col[int(m)], .45)).data.shade_auto_smooth(angle=.7) if 0 else mesh('m%d' % m, np.stack([V[:, 0] + O, -V[:, 2], V[:, 1] + up], 1), f, material('k%d' % m, col[int(m)], .45))
    show(bV, bF, bM, UP, 0); show(kV, kF, kM, 0, 0); shoot(args[1] + '/gear', [(-40, 24), (35, 20), (140, 18), (215, 30)], look=(0, 0, .13), dist=1.15, w=640, h=600, lens=60, samples=24)
