# A small modelling kit for machine parts: shapes come from numbers, in metres, x right, y up, z back.
# A piece is a net of corners and faces with a material, the moving part it belongs to and the coarsest level of detail that still shows it.
# Surfaces run through the points given (piecewise cubic, broken at the creases) and every crease gets a real rounding, because a rounded edge is what catches the light.
import numpy as np, math
from mathutils import Vector, Matrix, Quaternion, geometry as mg
MATS = ['paint', 'white', 'plastic', 'satin', 'alu', 'black', 'steel', 'rubber', 'vinyl', 'cloth', 'lens', 'chrome', 'lamp', 'tail', 'gauge', 'zinc', 'hot', 'accent', 'slide', 'dark', 'snow', 'grip', 'red', 'track', 'clip', 'gun', 'mesh', 'amber', 'pad', 'vinylo']
LV = 0   # the level being built: 0 near, 1 middle, 2 far and shadows
ALL = []; STACK = [Matrix()]; NOW = {'part': 'body', 'snow': 0., 'keep': 2, 'mir': False, 'heat': 0.}
A = lambda *p: np.array(p, float)
def L(a, b, c): return (a, b, c)[LV]
class at:  # with at(matrix) or at(part='ski', keep=1): what is made inside is placed or marked that way
    def __init__(s, m=None, **k): s.m, s.k = m, k
    def __enter__(s): STACK.append(STACK[-1] @ (s.m or Matrix())); s.old = dict(NOW); NOW.update(s.k)
    def __exit__(s, *e): STACK.pop(); NOW.clear(); NOW.update(s.old)
def move(x, y, z): return Matrix.Translation((x, y, z))
def rot(a, ax): return Matrix.Rotation(a, 4, ax)
def frame(p, z, x=None):  # origin p, local z along z, local x near x
    z = Vector(z).normalized(); x = Vector(x) if x is not None else (Vector((1, 0, 0)) if abs(z.x) < .9 else Vector((0, 1, 0))); y = z.cross(x).normalized(); x = y.cross(z); m = Matrix((x, y, z)).transposed().to_4x4(); m.translation = Vector(p); return m
def piece(v, f, mat, sharp=38, uv=None, dec=0, **k):
    o = {**NOW, **k}
    if LV > o['keep'] or not len(f): return None
    M = np.array(STACK[-1]); v = np.asarray(v, float); v = v @ M[:3, :3].T + M[:3, 3]; f = [tuple(int(i) for i in q) for q in f]
    if np.linalg.det(M[:3, :3]) < 0: f = [q[::-1] for q in f]; uv = [q[::-1] for q in uv] if uv is not None else None
    if o.pop('fix', True) and volume(v, f) < 0: f = [q[::-1] for q in f]; uv = [q[::-1] for q in uv] if uv is not None else None
    to = o.pop('to', None); w = np.zeros(len(v))
    if to: a, b = A(*to[1]), A(*to[2]); w = np.clip((v - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    o.update(v=v, f=f, mat=mat, sharp=sharp, uv=uv, dec=dec, to=to[0] if to else o['part'], w=w); ALL.append(o); return o  # to=(part, p, q): from p to q the piece goes over from its own part to another one, like a spring or a hose does
def volume(v, f):  # of a closed net, positive when its faces look outwards
    c = v.mean(0); s = 0.
    for q in f:
        a = v[q[0]] - c
        for i in range(1, len(q) - 1): s += float(a @ np.cross(v[q[i]] - c, v[q[i + 1]] - c))
    return s
def join(*s):  # nets into one
    V, F, n = [], [], 0
    for v, f in s: V.append(np.asarray(v, float)); F += [tuple(i + n for i in q) for q in f]; n += len(v)
    return np.concatenate(V), F

# ---- curves
def tangents(p, brk):  # p: n x ... points, brk: which ones are corners. gives the slope into and out of each point, per unit of its own piece
    n = len(p); d = np.maximum(np.linalg.norm((p[1:] - p[:-1]).reshape(n - 1, -1, 3), axis=2), 1e-9); d = d.reshape(d.shape + (1,)); q = p.reshape(n, -1, 3); s = (q[1:] - q[:-1]) / d; a = np.zeros((n - 1,) + q.shape[1:]); b = np.zeros_like(a); mid = np.zeros_like(q)
    for i in range(1, n - 1):
        if not brk[i]: mid[i] = (s[i - 1] * d[i] + s[i] * d[i - 1]) / (d[i] + d[i - 1])
    for i in range(n - 1):
        l, r = i == 0 or brk[i], i == n - 2 or brk[i + 1]; ma = s[i] if l and r else 1.5 * s[i] - .5 * mid[i + 1] if l else mid[i]; mb = s[i] if l and r else 1.5 * s[i] - .5 * mid[i] if r else mid[i + 1]; a[i] = ma * d[i]; b[i] = mb * d[i]
    return a, b, d
def ease(p, brk, rad, n, soft=None):
    # points along axis 0 of p, n[i] pieces between i and i+1; a corner i is rounded with the radius rad[i] (a number or one per line). returns the points and how much of an edge each is
    p = np.asarray(p, float); sh = p.shape; q = p.reshape(sh[0], -1, 3); a, b, d = tangents(q, brk); out, w = [], []; H = lambda i, t: ((2 * t**3 - 3 * t**2 + 1) * q[i] + (t**3 - 2 * t**2 + t) * a[i] + (-2 * t**3 + 3 * t**2) * q[i + 1] + (t**3 - t**2) * b[i])
    R = [np.broadcast_to(np.asarray(rad[i] if isinstance(rad, (list, tuple)) else rad, float).reshape(-1, 1), (q.shape[1], 1)) if brk[i] else None for i in range(sh[0])]
    for i in range(sh[0] - 1):
        t0 = np.zeros((q.shape[1], 1)) if not brk[i] or i == 0 else np.minimum(R[i] / d[i], .42); t1 = np.ones((q.shape[1], 1)) if not brk[i + 1] or i == sh[0] - 2 else 1 - np.minimum(R[i + 1] / d[i], .42)
        if i and brk[i]:  # the rounding between the piece before and this one
            P0, K, P2 = last, q[i], H(i, t0); m = L(4, 2, 0)
            for s in ([.5] if m == 0 else np.linspace(0, 1, m + 1)): out.append((1 - s)**2 * P0 + 2 * s * (1 - s) * K + s * s * P2); w.append(1 - abs(2 * s - 1))
        elif i or 1: out.append(H(i, t0)); w.append(0.)
        for s in np.linspace(0, 1, n[i] + 1)[1:-1]: out.append(H(i, t0 + (t1 - t0) * s)); w.append(0.)
        last = H(i, t1)
        if i == sh[0] - 2: out.append(last); w.append(0.)
        elif not brk[i + 1]: pass
    return np.array(out).reshape((-1,) + sh[1:]), np.array(w)
def smooth(p, step=.02, closed=False, brk=(), r=.0):  # a curve through points
    p = np.asarray(p, float); n = len(p); B = [i in brk or i in (0, n - 1) for i in range(n)]
    if closed: p = np.concatenate([p[-2:], p, p[:3]]); B = [False] * len(p); k = [max(1, round(np.linalg.norm(p[i + 1] - p[i]) / step)) for i in range(len(p) - 1)]; o, _ = ease(p[:, None], B, 0., k); s = sum(k[:2]); return o[s:s + sum(k[2:2 + n]), 0]
    k = [max(1, round(np.linalg.norm(p[i + 1] - p[i]) / step)) for i in range(n - 1)]; return ease(p[:, None], B, r, k)[0][:, 0]
def bend(p, r, n=None, closed=False):  # straight runs with round bends of radius r (a number or one per corner)
    p = [np.asarray(q, float) for q in p]; N = len(p); out = []; n = n or L(6, 4, 2)
    for i in range(N):
        if not closed and i in (0, N - 1): out.append(p[i]); continue
        a, b, c = p[i - 1], p[i], p[(i + 1) % N]; u, w = a - b, c - b; lu, lw = np.linalg.norm(u), np.linalg.norm(w); u, w = u / lu, w / lw; g = math.acos(max(-1, min(1, float(u @ w)))); ri = r[i] if np.ndim(r) else r
        if g > 3.10 or ri <= 0: out.append(b); continue
        t = min(ri / math.tan(g / 2), lu * .49, lw * .49); ri = t * math.tan(g / 2); m = (u + w) / np.linalg.norm(u + w); ctr = b + m * ri / math.sin(g / 2); e = b + u * t - ctr; f = b + w * t - ctr; an = math.pi - g; k = max(1, math.ceil(n * an / 1.6)); s = math.sin(an)
        for j in range(k + 1): h = an * j / k; out.append(ctr + (math.sin(an - h) * e + math.sin(h) * f) / s if s > 1e-6 else ctr + e)
    return np.array(out)

# ---- surfaces
def skin(rows, mat, cr={}, cc={}, step=.05, half=False, rim=.0016, deep=.012, skip=(), out=(1, 1, 0), uv=None, **k):
    # a panel through rows of points. cr, cc: which rows and columns are creases, with their rounding (a radius or one per point). skip: cells left open. rim: how round its border is, deep: how far the border turns in. out: roughly where its outside looks
    P = np.asarray(rows, float); R, C = P.shape[:2]; step = step * L(1, 1.7, 3.2); full = P
    if half: full = np.concatenate([P[:, :0:-1] * A(-1, 1, 1), P], 1); cc = {**{C - 1 + j: r for j, r in cc.items()}, **{C - 1 - j: r for j, r in cc.items()}}; skip = {(i, j + C - 1) for i, j in skip} | {(i, C - 2 - j) for i, j in skip}
    P = full; R, C = P.shape[:2]; Lc = np.linalg.norm(P[:, 1:] - P[:, :-1], axis=2).max(0); Lr = np.linalg.norm(P[1:] - P[:-1], axis=2).max(1); nc = [max(1, math.ceil(l / step)) for l in Lc]; nr = [max(1, math.ceil(l / step)) for l in Lr]
    edge = lambda c, n: ([i in c or i in (0, n - 1) for i in range(n)], [c.get(i, 0) for i in range(n)])
    bc, rc = edge(cc, C); q, wc = ease(np.swapaxes(P, 0, 1), bc, rc, nc); br, rr = edge(cr, R)
    if any(np.ndim(r) for r in rr):  # a rounding that changes along the crease has to be known at every fine column
        xs = np.linspace(0, C - 1, C); f = np.linspace(0, C - 1, len(q)); rr = [np.interp(f, np.linspace(0, C - 1, len(r)), r) if np.ndim(r) else r for r in rr]
    g, wr = ease(np.swapaxes(q, 0, 1), br, rr, nr); H, W = g.shape[:2]
    def spans(brk, n):  # which cell each fine strip belongs to
        o = [];m = L(4, 2, 0)
        for i, c in enumerate(n):
            o += [i] * c
            if i < len(n) - 1 and brk[i + 1]: o += [i] * (m // 2) + [i + 1] * (m - m // 2)
        return o
    sr, sc = spans(br, nr), spans(bc, nc)
    if LV == 2: sr = sr[:H - 1] + [R - 2] * (H - 1 - len(sr)); sc = sc[:W - 1] + [C - 2] * (W - 1 - len(sc))
    V = g.reshape(-1, 3); F = [(i * W + j, i * W + j + 1, (i + 1) * W + j + 1, (i + 1) * W + j) for i in range(H - 1) for j in range(W - 1) if (sr[i], sc[j]) not in skip]
    if sum(float(np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]) @ A(*((0, 1, 0) if half else out))) for f in F) < 0: F = [f[::-1] for f in F]
    UV = None
    if uv is not None: UV = np.array([uv(p) for p in V])
    src = []; V, F = border(V, F, rim, deep, src=src) if deep else (V, F)
    if UV is not None: UV = np.concatenate([UV, UV[src]]) if src else UV; k['uv'] = [[tuple(UV[i]) for i in f] for f in F]
    return piece(V, F, mat, **{'sharp': 60, 'fix': False, **k})
def vnormals(V, F):
    N = np.zeros_like(V)
    for f in F:
        p = V[list(f)]; n = np.zeros(3)
        for i in range(1, len(f) - 1): n += np.cross(p[i] - p[0], p[i + 1] - p[0])
        for i in f: N[i] += n
    return N / np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]
def border(V, F, r, deep, n=None, src=None):  # turns the open border of a net in, like the edge of a moulded panel
    n = n or L(3, 1, 1); N = vnormals(V, F); E = {}
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]): E[(a, b)] = 1
    B = {a: b for a, b in E if (b, a) not in E}; V = list(V); F = list(F); seen = set()
    for s in list(B):
        if s in seen: continue
        loop = [s]; seen.add(s)
        while B[loop[-1]] != s and B[loop[-1]] in B and B[loop[-1]] not in seen: loop.append(B[loop[-1]]); seen.add(loop[-1])
        m = len(loop); p = np.array([V[i] for i in loop]); nn = N[loop]; e = np.roll(p, -1, 0) - p; e /= np.maximum(np.linalg.norm(e, axis=1), 1e-9)[:, None]; o1 = np.cross(e, nn); o1 /= np.maximum(np.linalg.norm(o1, axis=1), 1e-9)[:, None]; o0 = np.roll(o1, 1, 0); t = o0 + o1; t /= np.maximum(np.linalg.norm(t, axis=1), .5)[:, None]
        rings = [loop]; steps = [(r * math.sin(a), r * (1 - math.cos(a))) for a in np.linspace(0, math.pi / 2, n + 1)[1:]] if LV < 2 else []; steps.append((r * .6, r + deep))
        for a, b in steps:
            k = len(V); V += list(p + t * a - nn * b); rings.append(list(range(k, k + m))); src is None or src.extend(loop)
        for a, b in zip(rings, rings[1:]): F += [(a[(i + 1) % m], a[i], b[i], b[(i + 1) % m]) for i in range(m)]
    return np.array(V), F
def tube(path, r, mat, n=None, caps=True, flat=1., up=None, closed=False, fit=None, **k):
    # a pipe along points; r: a radius, or one per point. flat: squeezed along the local up direction
    p = np.asarray(path, float); N = len(p); n = n or L(14, 9, 5); r = np.broadcast_to(r, (N,)); t = np.zeros_like(p)
    for i in range(N): a = p[(i + 1) % N] - p[i] if closed or i < N - 1 else 0; b = p[i] - p[i - 1] if closed or i else 0; a = a / np.linalg.norm(a) if np.ndim(a) else a; b = b / np.linalg.norm(b) if np.ndim(b) else b; t[i] = a + b; t[i] /= np.linalg.norm(t[i])
    u = A(*up) if up is not None else (A(0, 1, 0) if abs(t[0][1]) < .9 else A(0, 0, 1)); V = []
    for i in range(N):
        u = u - t[i] * (u @ t[i]); u /= np.linalg.norm(u); s = np.cross(t[i], u); c = 1.
        if (closed or 0 < i < N - 1): a = p[i] - p[i - 1]; b = p[(i + 1) % N] - p[i]; g = float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b))); c = 1 / math.sqrt(max(.25, (1 + g) / 2)); bn = a / np.linalg.norm(a) - b / np.linalg.norm(b); l = np.linalg.norm(bn); bn = bn / l if l > 1e-4 else None
        for j in range(n):
            h = 2 * math.pi * (j + .5) / n; o = s * math.cos(h) * r[i] + u * math.sin(h) * r[i] * flat
            if c > 1.0005 and bn is not None: o = o + bn * (o @ bn) * (c - 1)
            V.append(p[i] + o)
    F = [((i * n + j), (i * n + (j + 1) % n), ((i + 1) % N * n + (j + 1) % n), ((i + 1) % N * n + j)) for i in range(N if closed else N - 1) for j in range(n)]
    if caps and not closed: F += [tuple(range(n))[::-1], tuple((N - 1) * n + j for j in range(n))]
    return piece(V, F, mat, **{'sharp': 50, **k})
def limb(p, ab, mat, up=(0, 1, 0), sq=2.6, step=.012, n=None, caps=True, brk=(), **k):  # a forged or moulded arm: its half width and half height change along the points
    p = np.asarray(p, float); ab = np.broadcast_to(np.asarray(ab, float), (len(p), 2)); m = len(p); n = n or L(16, 10, 6); K = [max(1, math.ceil(np.linalg.norm(p[i + 1] - p[i]) / (step * L(1, 2, 5)))) for i in range(m - 1)]; q, _ = ease(np.stack([p, np.c_[ab, np.zeros(m)]], 1), [i in brk or i in (0, m - 1) for i in range(m)], 0., K); P, S = q[:, 0], q[:, 1, :2]
    if caps:  # domed ends
        rs = [(.5, .13), (.85, .45)] if LV == 0 else [(.6, .3)] if LV == 1 else []; d0 = P[0] - P[1]; d1 = P[-1] - P[-2]; d0 /= np.linalg.norm(d0); d1 /= np.linalg.norm(d1); r0, r1 = S[0].min(), S[-1].min(); P, S = np.concatenate([[P[0] + d0 * r0 * a for a, f in rs[::-1]], P, [P[-1] + d1 * r1 * a for a, f in rs]]) if rs else P, np.concatenate([[S[0] - r0 * f for a, f in rs[::-1]], S, [S[-1] - r1 * f for a, f in rs]]) if rs else S
    N = len(P); V = []; u = A(*up)
    for i in range(N):
        t = P[min(i + 1, N - 1)] - P[max(i - 1, 0)]; t /= np.linalg.norm(t); v = u - t * (u @ t); v /= np.linalg.norm(v); s = np.cross(v, t)
        for j in range(n): h = 2 * math.pi * (j + .5) / n; c, d = math.cos(h), math.sin(h); V.append(P[i] + s * S[i, 0] * math.copysign(abs(c)**(2 / sq), c) + v * S[i, 1] * math.copysign(abs(d)**(2 / sq), d))
    F = [(i * n + (j + 1) % n, i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n) for i in range(N - 1) for j in range(n)] + [tuple(range(n)), tuple((N - 1) * n + j for j in range(n))[::-1]]
    return piece(V, F, mat, **{'sharp': 55, **k})
def loft(rings, mat, caps=True, mirror=False, **k):  # a closed body through outlines; mirror: the outlines are right halves from the middle at the bottom to the middle at the top
    if mirror: rings = [list(r) + [(-x, y, z) for x, y, z in r[::-1] if abs(x) > 1e-6] for r in rings]
    n = len(rings[0]); V = np.concatenate([np.asarray(r, float) for r in rings]); F = [(i * n + (j + 1) % n, i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n) for i in range(len(rings) - 1) for j in range(n)]
    if caps: F += [tuple(range(n)), tuple((len(rings) - 1) * n + j for j in range(n))[::-1]]
    return piece(V, F, mat, **{'sharp': 30, **k})
def lathe(prof, mat, n=None, arc=None, **k):  # turned on a lathe round local z: prof is [(radius, z), ...] from back to front, seen so that the outside is on the left of the way
    n = n or L(28, 16, 9); V, F, id = [], [], []
    for r, z in prof:
        if r < 1e-6: id.append([len(V)]); V.append((0, 0, z))
        else: id.append(list(range(len(V), len(V) + n))); V += [(r * math.cos(2 * math.pi * j / n), r * math.sin(2 * math.pi * j / n), z) for j in range(n)]
    for a, b in zip(id, id[1:]):
        for j in range(n):
            q = (a[j % len(a)], a[(j + 1) % len(a)], b[(j + 1) % len(b)], b[j % len(b)]); q = tuple(dict.fromkeys(q))
            if len(q) > 2: F.append(q)
    return piece(V, F, mat, **{'sharp': 35, **k})
def area(p): p = np.asarray(p); return .5 * float((p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]).sum())
def inset(p, d):  # moves an outline inwards (counter-clockwise outline)
    p = np.asarray(p, float); e = np.roll(p, -1, 0) - p; e /= np.maximum(np.linalg.norm(e, axis=1), 1e-9)[:, None]; n = np.stack([-e[:, 1], e[:, 0]], 1); m = n + np.roll(n, 1, 0); m /= np.maximum((m * n).sum(1), .4)[:, None]; return p + m * d
def fill(outer, holes=(), step=0):  # triangles inside an outline with holes, with points spread in it when step is given
    P = [tuple(p) for p in outer]; E = [(i, (i + 1) % len(outer)) for i in range(len(outer))]; hs = [np.asarray(h) for h in holes]
    for h in hs: k = len(P); P += [tuple(p) for p in h]; E += [(k + i, k + (i + 1) % len(h)) for i in range(len(h))]
    inside = lambda q, g: (lambda x, y, a, b: bool(np.count_nonzero(((a[:, 1] > y) != (b[:, 1] > y)) & (x < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / np.where(b[:, 1] == a[:, 1], 1e-12, b[:, 1] - a[:, 1]) + a[:, 0])) % 2))(q[0], q[1], g, np.roll(g, -1, 0))
    O = np.asarray(outer); n0 = len(P)
    if step:
        lo, hi = O.min(0), O.max(0); S = np.array([p for h in [O] + hs for p in h]); xs = np.linspace(lo[0], hi[0], max(2, round((hi[0] - lo[0]) / step)) + 1)[1:-1]; ys = np.linspace(lo[1], hi[1], max(2, round((hi[1] - lo[1]) / step)) + 1)[1:-1]
        P += [(x, y) for x in xs for y in ys if inside((x, y), O) and not any(inside((x, y), h) for h in hs) and np.linalg.norm(S - (x, y), axis=1).min() > step * .4]
    r = mg.delaunay_2d_cdt([Vector(p) for p in P], E, [], 0, 1e-7); v = np.array([tuple(q) for q in r[0]]); F = []
    for f in r[2]:
        c = v[list(f)].mean(0)
        if inside(c, O) and not any(inside(c, h) for h in hs): F.append(tuple(f) if area(v[list(f)]) > 0 else tuple(f)[::-1])
    return v, F
def plate(outer, holes=(), t=.004, mat='alu', bev=.0006, step=0, uv=None, **k):
    # a sheet cut from an outline in local xy, thickness t from z 0 down to -t, with broken edges
    O = np.asarray(outer, float); O = O if area(O) > 0 else O[::-1]; hs = [np.asarray(h, float) for h in holes] if LV < 2 else []; hs = [h if area(h) < 0 else h[::-1] for h in hs]; bev = bev if LV == 0 else 0
    ins = [inset(O, bev)] + [inset(h, bev) for h in hs] if bev else [O] + hs; v, f = fill(ins[0], ins[1:], step * L(1, 1.8, 0)); n = len(v); V = [np.c_[v, np.zeros(n)], np.c_[v, np.full(n, -t)]]; F = list(f) + [tuple(i + n for i in q[::-1]) for q in f]; k0 = 2 * n
    for a, b in zip([O] + hs, ins):
        m = len(a); rings = ([(b, 0), (a, -bev), (a, -t + bev), (b, -t)] if bev else [(a, 0), (a, -t)])
        for p, z in rings: V.append(np.c_[p, np.full(m, z)])
        for r in range(len(rings) - 1): F += [(k0 + r * m + i, k0 + (r + 1) * m + i, k0 + (r + 1) * m + (i + 1) % m, k0 + r * m + (i + 1) % m) for i in range(m)]
        k0 += len(rings) * m
    V = np.concatenate(V)
    if uv is not None: UV = [tuple(uv(p)) for p in V]; k['uv'] = [[UV[i] if i < n else (-1., -1.) for i in q] for q in F]
    return piece(V, F, mat, **{'sharp': 30, **k})
def box(c, s, mat, r=.002, n=None, **k):  # a block with rounded edges
    s = A(*s) / 2; r = min(r, s.min() * .98); c = A(*c); n = L(2, 1, 0) if n is None else min(n, L(9, 1, 0)); V, F = [], []
    if n == 0: V = [c + s * A(x, y, z) for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)]; return piece(V, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], mat, **{'sharp': 30, **k})
    a = [math.pi / 4 * i / n for i in range(n + 1)]; g = [-1 + 0 * x for x in a]; ax = sorted({round(math.tan(x), 6) for x in a}); u = [-1 - .0 * x for x in ax]
    co = [(-1, -x) for x in reversed(ax[1:])] + [(-1, 0.), (1, 0.)] + [(1, x) for x in ax[1:]]
    for d in range(3):
        for sg in (-1, 1):
            b = len(V); e = [(d + 1) % 3, (d + 2) % 3]
            for i, (sy, oy) in enumerate(co):
                for j, (sx, ox) in enumerate(co): q = np.zeros(3); o = np.zeros(3); q[d] = sg; q[e[0]] = sx; q[e[1]] = sy; o[d] = sg; o[e[0]] = ox; o[e[1]] = oy; V.append(c + q * (s - r) + o / np.linalg.norm(o) * r)
            m = len(co)
            for i in range(m - 1):
                for j in range(m - 1): f = (b + i * m + j, b + i * m + j + 1, b + (i + 1) * m + j + 1, b + (i + 1) * m + j); F.append(f if sg > 0 else f[::-1])
    V = np.array(V); key = {}; id = [key.setdefault(tuple(np.round(p * 2e5).astype(int)), i) for i, p in enumerate(V)]; F = [tuple(dict.fromkeys(id[i] for i in f)) for f in F]; F = [f for f in F if len(f) > 2]; return piece(V, F, mat, **{'sharp': 40, **k})
def bolt(p, d, r=.006, mat='zinc', kind='hex', h=None, **k):  # a screw head at p looking along d. hex: with flange, cap: round with a socket, rivet: a dome, torx: low and round
    k = {'keep': 0, **k}; h = h or r * 1.1
    with at(frame(p, d)):
        if kind == 'rivet': return lathe([(r, -.0004), (r * .96, r * .22), (r * .72, r * .5), (r * .36, r * .64), (0, r * .68)], mat, L(9, 7, 5), sharp=70, **k)
        if kind in ('torx', 'cap'): e = .55 if kind == 'torx' else 1.; return lathe([(r, -.0005), (r, h * e * .55), (r * .86, h * e * .92), (r * .55, h * e), (r * .5, h * e), (r * .46, h * e * .45), (0, h * e * .42)], mat, L(12, 8, 5), **k)
        lathe([(r * 1.45, -.0005), (r * 1.45, r * .18), (r * 1.2, r * .34), (r * .8, r * .34)], mat, L(14, 9, 5), **k); n = 6; V, F = [], []
        for s, z in ((1., r * .2), (1., h * .88), (.86, h)): V += [(r * s * math.cos(math.pi / 3 * j), r * s * math.sin(math.pi / 3 * j), z) for j in range(n)]
        for a in range(2): F += [(a * n + j, a * n + (j + 1) % n, (a + 1) * n + (j + 1) % n, (a + 1) * n + j) for j in range(n)]
        F.append(tuple(2 * n + j for j in range(n))); return piece(V, F, mat, sharp=20, **k)
def coil(p0, p1, r, wire, turns, mat, **k):  # a spring from p0 to p1, local z along it from 0 to 1 is kept in uv so that it can be shortened without squashing the wire
    a = A(*p0); b = A(*p1); l = np.linalg.norm(b - a); m = frame(a, b - a); s = L(18, 11, 6); n = L(8, 5, 3); N = round(turns * s); V, F, U = [], [], []
    for i in range(N + 1):
        t = i / N; h = 2 * math.pi * turns * t; e = min(1, i / (s * .9), (N - i) / (s * .9)); z = wire + (l - 2 * wire) * (t + (1 - e) * (.5 / turns) * (-1 if t < .5 else 1) * .55); c = A(math.cos(h), math.sin(h), 0) * r; tn = A(-math.sin(h) * r * 2 * math.pi * turns, math.cos(h) * r * 2 * math.pi * turns, l); tn /= np.linalg.norm(tn); o = c / r; q = np.cross(tn, o)
        for j in range(n): g = 2 * math.pi * j / n; V.append(c + A(0, 0, z) + (o * math.cos(g) + q * math.sin(g)) * wire); U.append(min(1, max(0, z / l)))
    F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(N) for j in range(n)] + [tuple(range(n))[::-1], tuple(N * n + j for j in range(n))]
    with at(m): return piece(V, F, mat, sharp=70, uv=[[(U[i], 0.) for i in f] for f in F], **k)
def ngon(c, r, n, a0=0): return np.array([(c[0] + r * math.cos(a0 + 2 * math.pi * i / n), c[1] + r * math.sin(a0 + 2 * math.pi * i / n)) for i in range(n)])
def rounded(p, r, n=None, **k): return bend([A(*q, 0) for q in p], r, n or L(5, 3, 1), closed=True)[:, :2]
def slot(c, w, h, r, n=None): x, y = c; return rounded([(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)], r, n)
def sweep(path, sec, mat, up=(0, 1, 0), closed=True, caps=True, scale=None, **k):  # an outline (local x: side, y: up) carried along a path
    p = np.asarray(path, float); N = len(p); sec = np.asarray(sec, float); n = len(sec); V = []; u = A(*up)
    for i in range(N):
        a = p[min(i + 1, N - 1)] - p[i]; b = p[i] - p[max(i - 1, 0)]; a = a / max(np.linalg.norm(a), 1e-9); b = b / max(np.linalg.norm(b), 1e-9); t = a + b; t /= np.linalg.norm(t); v = u - t * (u @ t); v /= np.linalg.norm(v); s = np.cross(v, t); c = 1 / math.sqrt(max(.3, (1 + (a @ b if 0 < i < N - 1 else 1)) / 2)); bn = a - b; l = np.linalg.norm(bn); f = scale(i / (N - 1)) if scale else 1.
        for x, y in sec:
            o = s * x * f + v * y * f
            if l > 1e-3 and 0 < i < N - 1: o = o + bn / l * (o @ bn / l) * (c - 1)
            V.append(p[i] + o)
    m = n if closed else n - 1; F = [(i * n + (j + 1) % n, i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n) for i in range(N - 1) for j in range(m)]
    if caps and closed: v, f = fill(sec if area(sec) > 0 else sec[::-1]); e = {tuple(np.round(q * 1e6).astype(int)): i for i, q in enumerate(sec)}; ix = [e[tuple(np.round(q * 1e6).astype(int))] for q in v]; F += [tuple(ix[i] for i in q) for q in f] + [tuple((N - 1) * n + ix[i] for i in q)[::-1] for q in f]
    if area(sec) < 0: F = [f[::-1] for f in F]
    return piece(V, F, mat, **{'sharp': 35, **k})
