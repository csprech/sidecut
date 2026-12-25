# The track: two pitches of the belt in their own space (x across, y out of the belt, z along it), which the game lays round the wheels again and again.
# On the ground the belt runs forwards along z; the machine pushes itself with the faces that look to -z.
from kit import *
import kit, math, numpy as np
P2 = .0889; N2 = 44; HALF = .1905; LUG = .064  # pitch, pitches in the loop, half width, height of the paddles: a 15 x 154 x 2.5 in track
def circles(P, R0=.204): return [(P['rear'][2], P['rear'][1], .0970), (P['up'][2], P['up'][1], .0850), (P['drive'][2], P['drive'][1], .0820), (.06, -.430 + R0, R0)]  # what the inside of the belt runs round: z, y, radius, in the order in which z runs along the belt backwards
def path(C, count=64):  # n points of equal distance on the inside of the belt, with the way it runs, starting under the rear axle and running forwards on the ground, up round the front, back on top. returns points (z, y), directions, length
    O = [C[0]] + C[:0:-1]; T = []  # rear, front bow, drive, upper wheel
    a, b, c = O[2], O[3], O[0]; d = A(c[0] - a[0], c[1] - a[1]); l = np.linalg.norm(d); u = d / l; s = (a[2] - c[2]) / l; k = math.sqrt(1 - s * s); n = A(u[0] * s - u[1] * k, u[1] * s + u[0] * k)
    if (A(b[0] - a[0], b[1] - a[1]) @ n) + b[2] < a[2]: O = O[:3]  # deep in its travel the belt lifts off the upper wheel
    m = len(O)
    for i in range(m):  # outer tangents between circles that are run round on the same side
        (z0, y0, r0), (z1, y1, r1) = O[i], O[(i + 1) % m]; d = A(z1 - z0, y1 - y0); l = np.linalg.norm(d); u = d / l; s = (r0 - r1) / l; c = math.sqrt(max(0, 1 - s * s)); n = A(u[0] * s - u[1] * c, u[1] * s + u[0] * c); T.append((A(z0, y0) + n * r0, A(z1, y1) + n * r1, n))
    pts = []
    for i in range(m):
        a, b, n = T[i]; pts += [a + (b - a) * t for t in np.linspace(0, 1, 24, endpoint=False)]; c = O[(i + 1) % m]; n1 = T[(i + 1) % m][2]; h0 = math.atan2(n[1], n[0]); h1 = math.atan2(n1[1], n1[0]); h1 -= 2 * math.pi * math.ceil((h1 - h0) / (2 * math.pi)) if h1 > h0 else 0; pts += [A(c[0], c[1]) + c[2] * A(math.cos(h), math.sin(h)) for h in np.linspace(h0, h1, 48, endpoint=False)]
    p = np.array(pts); e = np.roll(p, -1, 0) - p; l = np.linalg.norm(e, axis=1); s = np.r_[0, np.cumsum(l)]; L0 = s[-1]; g = np.arange(count) / count * L0; pc = np.r_[p, p[:1]]; o = np.c_[np.interp(g, s, pc[:, 0]), np.interp(g, s, pc[:, 1])]; t = np.roll(o, -1, 0) - np.roll(o, 1, 0); t /= np.linalg.norm(t, axis=1)[:, None]; return o, t, L0
def wrap(v, shift, W):  # from belt space to the machine
    o, t, L0 = W; n = len(o); s = ((v[:, 2] + shift) / (P2 * N2) % 1) * n; i = np.floor(s).astype(int) % n; f = (s - np.floor(s))[:, None]; j = (i + 1) % n; h = L0 / n; a, b, u, w = o[i], o[j], t[i] * h, t[j] * h; q = a * (2 * f**3 - 3 * f**2 + 1) + u * (f**3 - 2 * f**2 + f) + b * (3 * f**2 - 2 * f**3) + w * (f**3 - f**2); d = a * (6 * f**2 - 6 * f) + u * (3 * f**2 - 4 * f + 1) + b * (6 * f - 6 * f**2) + w * (3 * f**2 - 2 * f); d /= np.linalg.norm(d, axis=1)[:, None]
    N = np.c_[-d[:, 1], d[:, 0]]; q = q + N * v[:, 1:2]; return np.c_[v[:, 0], q[:, 1], q[:, 0]], d, N
def paddle(x0, x1, s, h=LUG, fingers=5, ribs=4, lean=.010):  # one lug: a scooped rubber blade with ribs behind it and a torn-looking comb of fingers at the tip
    y0 = .0055; w = x1 - x0; bow = lambda x, y: s + lean * (y / h)**2 - .0045 * (1 - ((x - x0) / w * 2 - 1)**2) * (y / h); th = lambda y: .0052 - .0024 * (y / h)
    if LV_() == 2: V = [(x, y0 + y, s + d * (.005 if y == 0 else .0025) + (lean if y else 0)) for y in (0, h) for x, d in ((x0, -1), (x1, -1), (x1, 1), (x0, 1))]; return piece(V, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], 'track', keep=2)
    n = L(10, 4, 2); hs = L([0, .010, .030, .050], [0, .035, h], []); xs = np.linspace(x0, x1, n + 1); V, F = [], []; m = len(hs); k = n + 1
    for sd in (-1, 1): V += [(x + (.0015 if y == 0 else 0) * (1 if x == x0 else -1 if x == x1 else 0) * -1, y0 + y, bow(x, y) + sd * (th(y) + (.0040 if y == 0 else 0))) for y in hs for x in xs]
    o = m * k
    for r in range(m - 1): F += [(r * k + i, r * k + i + 1, (r + 1) * k + i + 1, (r + 1) * k + i) for i in range(n)] + [(o + r * k + i + 1, o + r * k + i, o + (r + 1) * k + i, o + (r + 1) * k + i + 1) for i in range(n)] + [(r * k + n, o + r * k + n, o + (r + 1) * k + n, (r + 1) * k + n), (o + r * k, r * k, (r + 1) * k, o + (r + 1) * k)]
    t = (m - 1) * k
    if LV_() == 1: F += [(t + i, t + i + 1, o + t + i + 1, o + t + i) for i in range(n)]
    else:  # fingers: every cell of the top row grows on, with a slit between them
        g = n // fingers
        for j in range(fingers):
            a, b = j * g, (j + 1) * g; q = len(V); y = h * (1 - .05 * ((j * 7) % 3)); xa, xb = xs[a] + .0016, xs[b] - .0016; V += [(xa, y0 + y, bow(xa, y) - th(h) * .7), (xb, y0 + y, bow(xb, y) - th(h) * .7), (xb, y0 + y, bow(xb, y) + th(h) * .7), (xa, y0 + y, bow(xa, y) + th(h) * .7)]
            lo = [t + a + i for i in range(g + 1)]; hi = [o + t + a + i for i in range(g + 1)]; F += [tuple(lo) + (q + 1, q), tuple(hi[::-1]) + (q + 3, q + 2), (lo[-1], hi[-1], q + 2, q + 1), (hi[0], lo[0], q, q + 3), (q, q + 1, q + 2, q + 3)]
    piece(V, F, 'track', sharp=42)
    if LV_() == 0:
        for i in range(ribs):
            x = x0 + w * (i + .5) / ribs; r = .0021; b = [(y, bow(x, y) + th(y)) for y in (0, .020, .044)]; V = []
            for (y, z), d in zip(b, (.0105, .0060, .0008)): V += [(x - r, y0 + y, z - .001), (x, y0 + y, z + d), (x + r, y0 + y, z - .001)]
            piece(V, [(a * 3 + i, a * 3 + i + 1, a * 3 + i + 4, a * 3 + i + 3) for a in range(2) for i in range(2)], 'track', sharp=30, fix=False, keep=0)
def LV_(): return kit.LV
def belt():
    p = P2; M = Matrix(((1, 0, 0, 0), (0, 0, 1, .0060), (0, 1, 0, 0), (0, 0, 0, 1))); k = L(8, 4, 2); s = np.linspace(0, 2 * p, 2 * k + 1)
    if LV_() < 2:  # the carcass: a sheet with a window per pitch where the slides and the sprockets work
        e = lambda i: HALF + (.0035 if LV_() == 0 and i % k in (k // 2, ) else 0); o = [(e(i), q) for i, q in enumerate(s)] + [(-e(i), q) for i, q in list(enumerate(s))[::-1]]; hs = [slot((x, p * (j + .5)), .030, .048, .006, L(3, 1, 1)) for x in (-.090, .090) for j in (0, 1)]
        for x in np.linspace(-.17, .17, L(9, 5, 2)): pass
        with at(M): v, f = fill(o, [h[::-1] for h in hs], L(.024, .05, 0)); n = len(v); piece(np.r_[np.c_[v, np.zeros(n)], np.c_[v, np.full(n, -.0060)]], list(f) + [tuple(i + n for i in q[::-1]) for q in f], 'track', fix=False, sharp=30, snow=.35)
        for h in hs + ([[(HALF, 0), (HALF, 2 * p)], [(-HALF, 2 * p), (-HALF, 0)]]):  # the cut edges
            h = np.asarray(h); c = len(h) > 2; h = h if c else np.c_[np.full(2 * k + 1, h[0][0]), np.linspace(h[0][1], h[1][1], 2 * k + 1)] ; h = h if c or LV_() else np.array([(q[0] + (.0035 * np.sign(q[0]) if i % k == k // 2 else 0), q[1]) for i, q in enumerate(h)]); m = len(h); V = [(x, y, z) for y in (.006, 0) for x, z in h]
            piece(V, [(i, (i + 1) % m, m + (i + 1) % m, m + i) if not c else ((i + 1) % m, i, m + i, m + (i + 1) % m) for i in range(m if c else m - 1)], 'track', fix=False, sharp=40)
    else: V = [(x, y, z) for z in s for x, y in ((-HALF, 0), (-HALF, .006), (HALF, .006), (HALF, 0))]; piece(V, [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j)[::-1] for i in range(2 * k) for j in range(4)], 'track', fix=False, sharp=30)
    for j in (0, 1):
        c = p * j + p * .0; bars = ((-.186, -.112), (-.068, .068), (.112, .186))
        for a, b in bars: box(((a + b) / 2, .0072, c + (p if j == 0 else 0) * 0 + .0005), (b - a, .0040, .016), 'track', .0014, n=1, keep=1)  # stiffening rods across, moulded in
        for x in (-.1350, -.0450, .0450, .1350):  # drive lugs on the inside
            V = [(x + dx * w, y, c + dz * d) for y, w, d in ((.0005, .0105, .0125), (-.013, .0085, .0095), (-.021, .0055, .0050)) for dx, dz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; piece(V, [(a * 4 + i, a * 4 + (i + 1) % 4, a * 4 + 4 + (i + 1) % 4, a * 4 + 4 + i) for a in range(2) for i in range(4)] + [(8, 9, 10, 11)], 'track', sharp=34, keep=1)
        if j == 0 or LV_() == 0:  # steel clips on the bar between two windows, every second one with guides
            for x in (-.090, .090): box((x, -.0008, c), (.034, .0022, .026), 'clip', .0008, n=1, keep=1); box((x, .0068, c), (.026, .0020, .021), 'clip', .0006, n=1, keep=0); [box((x + d * .0165, -.0055, c), (.0020, .0110, .018), 'clip', .0006, n=1, keep=0) for d in ((-1, 1) if j == 0 else ())]
    if LV_() == 0:  # the moulded grid between the bars
        for j in (0, 1):
            for x0, x1 in ((-.182, -.114), (-.062, .062), (.114, .182)): [box(((x0 + x1) / 2, .0063, p * j + q), (x1 - x0, .0022, .0045), 'track', .0004, n=0) for q in (.026, .0375, .049, .0605)]
    q = p * .0
    paddle(.070, .185, q); paddle(-.185, -.070, q); paddle(-.078, .078, q + p, fingers=5, ribs=5)
    for s_ in (1, -1): paddle(*sorted((s_ * .128, s_ * .184)), q + p, h=LUG * .80, fingers=2 if LV_() == 0 else 1, ribs=2)
    rnd = np.random.RandomState(5)  # snow pressed into the corners behind the paddles
    if LV_() < 2:
        for x0, x1, z, d in ((.074, .182, q, -1), (-.182, -.074, q, -1), (-.074, .074, q + p, -1), (.074, .182, q, 1), (-.182, -.074, q, 1), (-.074, .074, q + p, 1)):
            n, m = L(9, 4, 2), L(4, 2, 1); X = np.linspace(x0, x1, n + 1); V = [(X[i], .0060, z + d * .006) for i in range(n + 1)]; r = [rnd.uniform(.55, 1.15) * (1 - .55 * abs(i / n * 2 - 1)**3) for i in range(n + 1)]; b = [rnd.uniform(.7, 1.1) * (1 - .4 * abs(i / n * 2 - 1)**3) for i in range(n + 1)]; V = []
            for a in range(m + 1): t = a / m; V += [(X[i], .0062 + .034 * r[i] * (1 - t)**1.6 * (1 if d < 0 else .6), z + d * (.0055 + .034 * b[i] * t)) for i in range(n + 1)]
            F = [(a * (n + 1) + i, a * (n + 1) + i + 1, (a + 1) * (n + 1) + i + 1, (a + 1) * (n + 1) + i) for a in range(m) for i in range(n)]; F = F if d > 0 else [f[::-1] for f in F]; piece(V, F, 'snow', sharp=80, fix=False, keep=1, to=('sink', (0, .0062, 0), (0, .046, 0)))
def build(): belt()
def looped(o, P, shift=0.):  # a piece of the pattern laid round the whole loop, for pictures and for the shade
    W = path(circles(P)); R = []
    for i in range(N2 // 2): v, d, n = wrap(o['v'], shift + i * 2 * P2, W); c = o['cn']; ci = o['ci']; dd, nn = d[ci], n[ci]; N = np.c_[c[:, 0], c[:, 1] * nn[:, 1] + c[:, 2] * dd[:, 1], c[:, 1] * nn[:, 0] + c[:, 2] * dd[:, 0]]; R.append({**o, 'v': v, 'cn': N, 'mir': False})
    return R
