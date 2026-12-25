# Draws the sheet of outlines for the helicopter's skin: python tools/heli/decals.py assets/heli/skin.png [preview.png]
# Four distances in one picture, seen from the side: red to the nearest panel gap, green to the nearest rivet, blue to the edge of a window (inside is under .5), alpha to the edge of the white paint.
# A distance stays sharp when it is drawn large, so 5 mm per point is enough for gaps of 4 mm. All four reach 64 mm, blue and alpha to either side.
import sys, os, math
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from outlines import *
Y0, Y1, Z0, Z1, W, H = -7.72, 3.42, .36, 3.145, 2048, 512
yy, zz = np.meshgrid(Y0 + (np.arange(W) + .5) / W * (Y1 - Y0), Z1 - (np.arange(H) + .5) / H * (Z1 - Z0))

def rounded(P, r, seg=8):
    n = len(P); R = r if isinstance(r, (list, tuple)) else [r] * n; o = []
    for i in range(n):
        a, b, c = (np.array(P[j % n], float) for j in (i - 1, i, i + 1)); u, v = a - b, c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v); u /= lu; v /= lv; t = math.acos(np.clip(u @ v, -1, 1)); q = min(R[i], .48 * min(lu, lv) * math.tan(t / 2)); d = q / math.tan(t / 2)
        if q < 1e-4: o.append(b); continue
        m = (u + v) / np.linalg.norm(u + v); ce = b + m * q / math.sin(t / 2); p0, p1 = b + u * d - ce, b + v * d - ce; w = math.pi - t
        for k in range(seg + 1): s = k / seg; o.append(ce + (p0 * math.sin((1 - s) * w) + p1 * math.sin(s * w)) / math.sin(w))
    return np.array(o)
def line(D, P, closed=False):  # distance to a run of straight pieces
    P = np.array(P, float); n = len(P)
    for i in range(n if closed else n - 1): a, b = P[i], P[(i + 1) % n]; d = b - a; l = d @ d; t = np.clip(((yy - a[0]) * d[0] + (zz - a[1]) * d[1]) / max(l, 1e-9), 0, 1); np.minimum(D, np.hypot(yy - a[0] - d[0] * t, zz - a[1] - d[1] * t), out=D)
def inside(P): P = np.array(P); c = np.zeros_like(yy, bool); j = len(P) - 1; \
    [c.__ixor__(((P[i][1] > zz) != (P[i - 1][1] > zz)) & (yy < (P[i - 1][0] - P[i][0]) * (zz - P[i][1]) / (P[i - 1][1] - P[i][1] + 1e-12) + P[i][0])) for i in range(len(P))]; return c
def shape(P): D = np.full_like(yy, 9.); line(D, P, True); return np.where(inside(P), -D, D)
def grow(P, d):  # the outline moved outward
    P = np.array(P); c = P.mean(0); n = len(P); o = []
    for i in range(n): t = P[(i + 1) % n] - P[i - 1]; m = np.array([t[1], -t[0]]) / np.linalg.norm(t); m = m if m @ (P[i] - c) > 0 else -m; o.append(P[i] + m * d)
    return np.array(o)
def smooth(P, n=8):  # Catmull and Rom
    P = [np.array(p, float) for p in P]; Q = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]; o = []
    for i in range(1, len(Q) - 2):
        for k in range(n): t = k / n; a, b, c, d = Q[i - 1:i + 3]; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(o + [P[-1]])
def rect(a, b, c, d, r=.04): return rounded([(a, c), (a, d), (b, d), (b, c)], r)
def circle(y, z, r, n=28): return [(y + r * math.cos(6.2832 * k / n), z + r * math.sin(6.2832 * k / n)) for k in range(n)]
S = {k: rounded(v, ROUND[k]) for k, v in dict(WINDSCREEN=WINDSCREEN, CHIN=CHIN, FRONTWIN=FRONTWIN, REARWIN=REARWIN, REARDOOR=REARDOOR, FRONTDOOR=FRONTDOOR).items()}

gap, heads = np.full_like(yy, 9.), np.ones(yy.shape, bool)
def rivets(P, closed=False):  # one head every five points of the picture, 27 mm, set on the middle of a point so that all look alike
    P = np.array(P, float); P = np.vstack([P, P[:1]]) if closed else P; d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; t = np.arange(.0136, d[-1], 5 * (Y1 - Y0) / W); y, z = np.interp(t, d, P[:, 0]), np.interp(t, d, P[:, 1]); i, j = np.floor((y - Y0) / (Y1 - Y0) * W).astype(int), np.floor((Z1 - z) / (Z1 - Z0) * H).astype(int); k = (i >= 0) & (i < W) & (j >= 0) & (j < H); heads[j[k], i[k]] = False
for P in (S['FRONTDOOR'], S['REARDOOR'], rect(-1.52, -.76, .78, 1.12), rect(-1.52, -.76, 1.27, 1.98), rect(-2.06, -1.68, 1.20, 1.62, .05), rect(2.06, 2.30, 1.02, 1.20, .03), circle(-.655, 1.76, .062), circle(-.655, 1.76, .045), rect(-2.02, -1.16, 2.47, 2.60, .03), rect(-6.46, -6.20, 1.80, 1.93, .03), rect(-1.02, -.30, 2.36, 2.60, .04)): line(gap, P, True)
for P in ([(1.10, 2.245), (-2.86, 2.215)], [(.74, 2.2), (.74, 2.60)], [(-.20, 2.2), (-.20, 2.75)], [(-1.10, 2.2), (-1.10, 2.75)], [(-2.08, 2.2), (-2.08, 2.62)], [(2.02, 1.27), (2.02, .45)], [(2.02, .96), (3.4, .985)]): line(gap, P)
for P in (grow(S['WINDSCREEN'], .022), grow(S['CHIN'], .020)): rivets(P, True)
for P in ([(-.62, .4), (-.62, 2.2)], [(-1.60, .5), (-1.60, 2.2)], [(-2.14, .7), (-2.14, 2.2)], [(-2.64, 1.0), (-2.64, 2.2)], [(-3.02, 1.2), (-3.02, 2.2)], [(-3.31, 1.3), (-3.31, 2.2)], [(-3.37, 1.3), (-3.37, 2.2)], [(-3.98, 1.4), (-3.98, 2.2)], [(-4.59, 1.5), (-4.59, 2.2)], [(-4.65, 1.5), (-4.65, 2.2)], [(-5.12, 1.5), (-5.12, 2.2)], [(-5.52, 1.6), (-5.52, 2.2)], [(-5.58, 1.6), (-5.58, 2.2)], [(-6.05, 1.6), (-6.05, 2.2)], [(-6.55, 1.7), (-6.55, 2.2)],
          [(1.95, .565), (-1.05, .565), (-1.7, .82), (-2.3, 1.10), (-3.0, 1.43), (-4.0, 1.60), (-5.5, 1.73), (-6.9, 1.88)], [(-.62, 2.09), (-2.7, 2.06), (-4.5, 2.03), (-6.9, 2.05)], [(-3.0, 1.76), (-6.9, 1.955)], [(.75, 2.30), (-2.7, 2.30)],
          [(-6.42, 2.30), (-7.20, 2.33)], [(-6.62, 2.55), (-7.30, 2.58)], [(-6.80, 2.80), (-7.42, 2.83)], [(-6.95, 3.0), (-7.52, 3.02)], [(-6.22, 2.15), (-7.02, 3.10)], [(-6.70, 2.15), (-7.34, 3.10)], [(-6.38, 1.62), (-7.0, 1.60)], [(-6.55, 1.35), (-7.08, 1.34)], [(-6.28, 1.78), (-6.88, 1.05)]): rivets(P)
riv = distance_transform_edt(heads) * (Y1 - Y0) / W
win = np.minimum.reduce([shape(S[k]) for k in ('WINDSCREEN', 'CHIN', 'FRONTWIN', 'REARWIN')])
top = smooth([(2.75, .56), (1.9, .60), (1.0, .655), (0, .735), (-.9, .90), (-1.8, 1.19), (-2.6, 1.47), (-3.4, 1.625), (-4.4, 1.70), (-5.6, 1.785), (-6.6, 1.88), (-7.7, 1.99)]); white = shape(list(top) + [(-7.9, -.5), (2.75, -.5)])
enc = lambda d, r: np.clip(d / r * .5 + .5, 0, 1); I = np.stack([np.clip(gap / .064, 0, 1), np.clip(riv / .064, 0, 1), enc(win, .064), enc(white, .064)], 2); os.makedirs(os.path.dirname(os.path.abspath(sys.argv[1])), exist_ok=True)
Image.fromarray(np.round(I * 255).astype(np.uint8), 'RGBA').save(sys.argv[1], optimize=True); print(sys.argv[1], os.path.getsize(sys.argv[1]))
if len(sys.argv) > 2: c = np.where(white < 0, .85, .16); c = np.where((white > .028) & (white < .040), .85, c); c = np.where(win < 0, .5, c); c = np.where(gap < .004, 0, c); c = np.where(riv < .004, .45, c); Image.fromarray((c * 255).astype(np.uint8)).save(sys.argv[2])
