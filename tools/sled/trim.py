# What is fixed on top of the panels: raised facets, vents with mesh, seams, stripes, labels, latches. All of it follows the surface it sits on.
from kit import *
import kit, math, numpy as np
DEC = dict(side=1, track=2, tunnel=3, flap=4, ski=5, hood=6, badge=7, gauge=8, warn=9, warn2=10, fuel=11, plate=12, shock=13, engine=14)  # places in the sheet of stickers, see decals.mjs
H = lambda t, p, a, q, b: (2 * t**3 - 3 * t**2 + 1) * p + (t**3 - 2 * t**2 + t) * a + (-2 * t**3 + 3 * t**2) * q + (t**3 - t**2) * b
class Surf:  # a panel as a function of row and column, the same surface that skin() makes from these points
    def __init__(s, rows, cr={}, cc={}, half=False, out=(1, 1, 0), **k):
        P = np.asarray(rows, float); C = P.shape[1]; s.off = C - 1 if half else 0
        if half: P = np.concatenate([P[:, :0:-1] * A(-1, 1, 1), P], 1); cc = [C - 1 + j for j in cc] + [C - 1 - j for j in cc]
        s.R, s.C = P.shape[:2]; s.br = [i in cr or i in (0, s.R - 1) for i in range(s.R)]; s.q = np.swapaxes(P, 0, 1); s.a, s.b, _ = tangents(s.q, [i in cc or i in (0, s.C - 1) for i in range(s.C)]); s.out = A(*out)
    def p(s, r, c):
        c = min(max(c + s.off, 0), s.C - 1); j = min(int(c), s.C - 2); q = H(c - j, s.q[j], s.a[j], s.q[j + 1], s.b[j]); a, b, _ = tangents(q[:, None], s.br); r = min(max(r, 0), s.R - 1); i = min(int(r), s.R - 2); return H(r - i, q[i], a[i, 0], q[i + 1], b[i, 0])
    def n(s, r, c, e=.04): n = np.cross(s.p(r + e, c) - s.p(r - e, c), s.p(r, c + e) - s.p(r, c - e)); n /= max(np.linalg.norm(n), 1e-12); return n if n @ s.out > 0 else -n
    def at(s, r, c, h=0.): return s.p(r, c) + (s.n(r, c) * h if h else 0)
    def plan(s, r, c, e=.1): return A(np.linalg.norm(s.p(r, c + e) - s.p(r, c - e)) / (2 * e), np.linalg.norm(s.p(r + e, c) - s.p(r - e, c)) / (2 * e))  # metres per column and per row here
def cutup(q, step):  # an outline with no side longer than step
    o = []
    for a, b in zip(q, np.roll(q, -1, 0)): m = max(1, math.ceil(np.linalg.norm(b - a) / step)); o += [a + (b - a) * i / m for i in range(m)]
    return np.array(o)
def facet(S, o, h, mat, r=.006, holes=(), step=.015, deep=None, rim=.0014, dec=None, **k):
    # a plate that lies h above the surface inside the outline o (row, column). dec: (sticker, width, height, which way it reads: 1 or -1 along the columns, 1 or -1 along the rows, row and column of its middle)
    o = np.asarray(o, float); m = o.mean(0); s = S.plan(*m); flat = lambda q: np.c_[(np.asarray(q, float)[:, 1] - m[1]) * s[0], (np.asarray(q, float)[:, 0] - m[0]) * s[1]]; step *= L(1, 1.5, 3)
    ring = lambda q, w, r: cutup(rounded(w, r, L(4, 2, 1)) if r else w, step); w = flat(o); w = w if area(w) > 0 else w[::-1]; hs = [flat(q) for q in holes] if LV_() < 2 else []; hs = [q if area(q) > 0 else q[::-1] for q in hs]
    v, f = fill(ring(o, w, r), [ring(None, q, r * .6)[::-1] for q in hs], step); P = [(y / s[1] + m[0], x / s[0] + m[1]) for x, y in v]; V = np.array([S.at(a, b, h) for a, b in P]); n = S.n(*m); a = sum(np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]]) for q in f); f = f if a @ n > 0 else [q[::-1] for q in f]; src = []
    if deep != 0: V, f = border(V, f, rim, deep or h + .0025, src=src)
    if dec: id, dw, dh, sx, sy = dec[:5]; c = flat([dec[5:7] if len(dec) > 5 else m])[0]; U = [(.5 + sx * (x - c[0]) / dw, .5 + sy * (y - c[1]) / dh) for x, y in v]; U += [U[i] for i in src]; k.update(dec=DEC[id], uv=[[U[i] for i in q] for q in f])
    return piece(V, f, mat, **{'sharp': 50, 'fix': False, **k})
def LV_(): return kit.LV
def shrink(S, o, w):  # an outline moved in by w metres
    o = np.asarray(o, float); m = o.mean(0); s = S.plan(*m); q = np.c_[(o[:, 1] - m[1]) * s[0], (o[:, 0] - m[0]) * s[1]]; c = area(q) > 0; q = inset(q if c else q[::-1], w); q = q if c else q[::-1]; return [(y / s[1] + m[0], x / s[0] + m[1]) for x, y in q]
def vent(S, o, w=.006, h=.0032, r=.007, blades=0, mat='satin', keep=1, tilt=.0045, **k):  # a moulded frame round a wire mesh, with blades across it from the first side to the third
    i = shrink(S, o, w); facet(S, o, h, mat, r, holes=[i], rim=.0010, keep=keep, **k); facet(S, shrink(S, o, w * .6), .0014, 'mesh', r * .5, deep=0, keep=keep)
    if LV_() < 2:
        for b in range(blades):
            t = (b + 1) / (blades + 1); a, c = [(1 - t) * A(*i[0]) + t * A(*i[3]), (1 - t) * A(*i[1]) + t * A(*i[2])]; p = [S.at(*(a + (c - a) * j / 4), h * .7) for j in range(5)]; n = S.n(*((a + c) / 2)); sweep(p, [(-.0045, -.001), (.0045, tilt), (.0045, tilt + .0016), (-.0045, .0006)], mat, up=n, keep=keep - 1 if keep else 0)
def ribbon(S, pts, w=.0012, mat='dark', h=.0003, keep=0, step=.02):  # a line on a surface: a gap between two panels, or a pinstripe
    if LV_() > keep: return
    q = [A(*pts[0])]
    for a, b in zip(pts, pts[1:]): a, b = A(*a), A(*b); m = max(1, math.ceil(np.linalg.norm(S.p(*b) - S.p(*a)) / step)); q += [a + (b - a) * (i + 1) / m for i in range(m)]
    p = [S.at(*x, h) for x in q]; V = []
    for i, x in enumerate(p): t = p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]; s = np.cross(t, S.n(*q[i])); s /= np.linalg.norm(s); V += [x - s * w, x + s * w]
    F = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(p) - 1)]; n = S.n(*q[len(q) // 2]); i = F[len(F) // 2]; F = F if np.cross(V[i[1]] - V[i[0]], V[i[2]] - V[i[0]]) @ n > 0 else [f[::-1] for f in F]; return piece(V, F, mat, fix=False, keep=keep)
def screw(S, r, c, mat='satin', kind='torx', s=.0055, **k): bolt(S.at(r, c, .0004), S.n(r, c), s, mat, kind, **{'keep': 0, **k})
def label(S, r, c, w, h, dec, sx=1, sy=1, mat='satin', keep=1, lift=.0005):  # a sticker of its own
    s = S.plan(r, c); a, b = h / 2 / s[1], w / 2 / s[0]; return facet(S, [(r - a, c - b), (r - a, c + b), (r + a, c + b), (r + a, c - b)], lift, mat, .0025, step=.03, deep=0, dec=(dec, w, h, sx, sy), keep=keep)
def latch(S, r, c, along=1):  # a rubber strap over a panel edge, hooked on a moulded lug
    p = S.p(r, c); n = S.n(r, c); t = S.p(r, c + .1) - S.p(r, c - .1); t = t / np.linalg.norm(t) * along
    with at(frame(p, n, t)): box((.014, 0, .003), (.030, .024, .008), 'satin', .0025, keep=1); box((-.012, 0, .0050), (.046, .013, .0045), 'rubber', .002, keep=1); box((-.033, 0, .0065), (.008, .020, .0075), 'rubber', .003, keep=0); lathe([(.0035, .002), (.0035, .0095), (.0055, .0105), (.0050, .0125), (0, .0130)], 'zinc', L(12, 8, 5), keep=0)

def dress(F):  # F: the rows of every panel
    R = {k: Surf(*v[:1], **v[1]) for k, v in F.items()}; hood, up, lo, nose, dash, seat, side = (R[k] for k in ('hood', 'up', 'lo', 'nose', 'dash', 'seat', 'side'))
    # hood
    facet(hood, [(.55, -1.9), (.55, 1.9), (2.55, 1.9), (2.55, -1.9)], .0008, 'paint', .004, deep=0, dec=('hood', .118, .0217, -1, -1, 1.55, 0), keep=1)
    facet(hood, [(5.25, -1.9), (5.25, 1.9), (5.8, 1.9), (5.8, -1.9)], .0022, 'satin', .006, keep=1)
    with at(mir=True):
        vent(hood, [(5.07, 3.10), (5.10, 3.93), (5.93, 3.93), (5.93, 3.10)], .0065, .004, .009, 3)
        for i in range(3): a = 3.02 + i * .52; vent(hood, [(a, 5.14), (a + .22, 5.86), (a + .56, 5.86), (a + .34, 5.14)], .0045, .0035, .006, 0)
        facet(hood, [(1.05, 5.12), (2.90, 5.12), (3.40, 5.88), (1.10, 5.88)], .0010, 'satin', .004, deep=0, keep=1); ribbon(hood, [(2.98, 5.12), (3.48, 5.88)], .0032, 'white', .0011, 1)
        facet(hood, [(.12, 2.25), (.12, 2.9), (2.95, 2.9), (2.95, 2.45)], .0010, 'satin', .004, deep=0, keep=1); ribbon(hood, [(.12, 2.17), (2.95, 2.37)], .0022, 'white', .0011, 1)
        for r, c in ((.18, 4.5), (2.6, 5.35), (6 - .12, 4.6), (4.15, 3.5)): screw(hood, r, c, s=.0068)
        # upper side panel: intake, stripes, the name
        facet(up, [(.10, .06), (.10, 3.94), (2.90, 3.94), (2.90, .06)], .0008, 'paint', .003, deep=0, dec=('side', .250, .0525, -1, 1, 1.72, 1.86), keep=1)
        vent(up, [(.42, .16), (.36, .86), (1.55, 1.02), (2.35, .16)], .006, .0035, .008, 2)
        facet(up, [(.12, 3.05), (.12, 3.92), (2.88, 3.92), (2.88, 2.72)], .0036, 'satin', .003, rim=.0008, keep=1); ribbon(up, [(.12, 2.97), (2.88, 2.62)], .0030, 'white', .0022, 1)
        # lower side panel: a raised plate, a vent, straps and small print
        facet(lo, [(.30, .72), (.24, 2.45), (1.45, 3.10), (2.85, 2.95), (3.42, 1.35), (2.35, .52)], .0045, 'plastic', .012, rim=.0030, dec=('track', .200, .050, -1, 1, 1.02, 1.72), keep=1)
        vent(lo, [(.22, 2.78), (.32, 3.72), (1.80, 3.76), (1.52, 3.44)], .007, .004, .008, 3)
        facet(lo, [(3.18, 2.2), (2.98, 3.72), (3.74, 3.72), (3.74, 1.72)], .0030, 'plastic', .010, rim=.0024, keep=1)
        for i in range(4): a = 3.10 + i * .155; ribbon(lo, [(a, 2.42 - i * .06), (a, 3.55)], .0035, 'dark', .0034, 0)
        label(lo, 2.62, 1.02, .062, .030, 'warn', -1); label(lo, 3.72, .72, .075, .020, 'engine', -1, mat='plastic')
        latch(lo, 1.35, .10, 1); latch(lo, 2.62, .10, 1)
        for r, c in ((.14, .5), (.12, 2.6), (3.86, 1.2), (3.9, 3.3)): screw(lo, r, c)
        # nose: a marker, bolts
        facet(nose, [(1.16, 3.60), (1.12, 4.16), (1.42, 4.02), (1.52, 3.62)], .0022, 'amber', .005, keep=2); facet(nose, [(1.08, 3.50), (1.04, 4.28), (1.48, 4.08), (1.62, 3.52)], .0010, 'satin', .006, keep=0)
        for r, c in ((1.5, 2.9), (2.5, 3.4), (1.35, 4.7)): screw(nose, r, c)
        # console: rubber where the knees grip
        facet(dash, [(3.45, 2.75), (3.55, 3.86), (4.6, 3.86), (5.75, 3.80), (5.80, 2.75), (4.5, 2.55)], .0044, 'pad', .012, rim=.0020, keep=1)
        for r, c in ((1.3, 2.6), (2.5, 3.6), (1.5, 1.4)): screw(dash, r, c)
        # seat: coloured sides, sewn in
        facet(seat, [(.55, 2.06), (1.0, 2.86), (3.2, 2.62), (4.75, 2.08)], .0012, 'vinylo', .004, rim=.0008, step=.03, keep=1); ribbon(seat, [(.35, 2.94), (1.0, 2.94), (3.3, 2.70), (5.0, 2.30)], .0011, 'dark', .0008, 0); ribbon(seat, [(4.0, 0), (4.0, 2.0), (4.0, 3.9)], .0010, 'dark', .0003, 0); ribbon(seat, [(1.45, 0), (1.45, 1.97)], .0010, 'dark', .0003, 0)
        facet(seat, [(.15, 3.45), (.15, 3.97), (5.9, 3.97), (5.9, 3.45)], .0025, 'satin', .003, rim=.0015, step=.04, keep=1)
        # tunnel side: stripes and the name; a red marker at the end
        facet(side, [(.12, 1.06), (.12, 1.62), (.90, 1.36), (.90, .80)], .0004, 'paint', .002, deep=0, keep=1); facet(side, [(.12, 1.66), (.12, 1.72), (.90, 1.46), (.90, 1.40)], .0004, 'white', .001, deep=0, keep=1)
        facet(side, [(.12, 1.78), (.12, 2.98), (.86, 2.98), (.86, 1.60)], .0004, 'gun', .002, deep=0, step=.05, dec=('tunnel', .330, .052, -1, 1, .46, 2.28), keep=1)
        facet(side, [(.16, 3.30), (.22, 3.86), (.52, 3.86), (.80, 3.30)], .0025, 'tail', .004, rim=.0010, keep=2)
        label(side, .50, .42, .070, .034, 'plate', -1, mat='alu')
    label(dash, 3.62, 0, .088, .026, 'warn2', 1, 1); label(dash, 5.72, 0, .050, .030, 'fuel', 1, 1)
