"""Heavy loops of the terrain bake, compiled with numba: smoothing that keeps edges, water and snow running downhill, wind shelter.
numba is taken from the Python in use, or from DEM_CACHE/pylib, where it is put on first use without touching anything else."""
import os, sys, math, subprocess, numpy as np
_C = os.environ.get('DEM_CACHE', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cache', 'dem')); os.environ.setdefault('NUMBA_CACHE_DIR', os.path.join(_C, 'numba'))
try: import numba
except ImportError:
    _L = os.path.join(_C, 'pylib')
    if not os.path.isdir(os.path.join(_L, 'numba')): subprocess.check_call([sys.executable, '-m', 'pip', 'install', '-q', '--no-deps', '--target', _L, 'numba', 'llvmlite'])
    sys.path.append(_L); import numba
from numba import njit, prange
J = dict(cache=True, fastmath=True, boundscheck=False)

@njit(parallel=True, **J)
def _normals(h, c):
    H, W = h.shape; a = np.zeros((H, W), np.float32); b = np.zeros((H, W), np.float32)
    for y in prange(H):
        u, d = max(0, y - 1), min(H - 1, y + 1)
        for x in range(W):
            l, r = max(0, x - 1), min(W - 1, x + 1); a[y, x] = -(h[y, r] - h[y, l]) / ((r - l) * c); b[y, x] = -(h[d, x] - h[u, x]) / ((d - u) * c)
    return a, b
@njit(parallel=True, **J)
def _smoothN(a, b, R, st, ct):
    H, W = a.shape; A = np.zeros((H, W), np.float32); B = np.zeros((H, W), np.float32)
    for y in prange(H):
        for x in range(W):
            a0, b0 = a[y, x], b[y, x]; n0 = 1 / math.sqrt(1 + a0 * a0 + b0 * b0); s = 0.; p = 0.; q = 0.
            for j in range(max(0, y - R), min(H, y + R + 1), st):
                for i in range(max(0, x - R), min(W, x + R + 1), st):
                    a1, b1 = a[j, i], b[j, i]; k = (1 + a0 * a1 + b0 * b1) * n0 / math.sqrt(1 + a1 * a1 + b1 * b1) - ct
                    if k > 0: k *= k; s += k; p += k * a1; q += k * b1
            if s > 0: A[y, x] = p / s; B[y, x] = q / s
            else: A[y, x] = a0; B[y, x] = b0
    return A, B
@njit(parallel=True, **J)
def _lift(h, o, a, b, c, ct, most):
    H, W = h.shape; r = np.empty_like(h)
    for y in prange(H):
        for x in range(W):
            a0, b0 = a[y, x], b[y, x]; n0 = 1 / math.sqrt(1 + a0 * a0 + b0 * b0); s = 0.; t = 0.
            for j in range(-1, 2):
                for i in range(-1, 2):
                    Y, X = y + j, x + i
                    if (i == 0 and j == 0) or Y < 0 or X < 0 or Y >= H or X >= W: continue
                    a1, b1 = a[Y, X], b[Y, X]; k = (1 + a0 * a1 + b0 * b1) * n0 / math.sqrt(1 + a1 * a1 + b1 * b1) - ct
                    if k > 0: k *= k; s += k; t += k * (h[Y, X] + a1 * i * c + b1 * j * c)
            v = t / s if s > 0 else h[y, x]; d = v - o[y, x]; m = most[y, x]; r[y, x] = o[y, x] + (m if d > m else -m if d < -m else d)
    return r
def calm(h, c=1., size=11, angle=15., steps=5, most=1.5):
    """Smoothing that keeps breaks in slope (Sun et al. 2007, Lindsay et al. 2019, feature-preserving DEM smoothing): the directions of the ground are averaged with those near by that point the same way, then the heights are fitted to them. `most`: metres a height may move, one number or a map."""
    h = h.astype(np.float32); m = np.broadcast_to(np.asarray(most, np.float32), h.shape).copy(); ct = math.cos(math.radians(angle)); a, b = _normals(h, c); a, b = _smoothN(a, b, size // 2, 1 if size < 14 else 2, ct); o = h.copy()
    for _ in range(steps): h = _lift(h, o, a, b, c, ct, m)
    return h

@njit(parallel=True, **J)
def shelter(h, c, dx, dz, far, step):
    """Largest upward angle (as a slope, rise over run) seen from the ground toward (dx, dz) within `far` metres. Above 0 something stands there, below 0 the ground falls away on that side. Winstral et al. 2002, the maximum upwind slope."""
    H, W = h.shape; r = np.empty((H, W), np.float32); n = int(far / step)
    for y in prange(H):
        for x in range(W):
            m = -9.; h0 = h[y, x]
            for k in range(1, n + 1):
                d = k * step; u = x + dx * d / c; v = y + dz * d / c; i = int(math.floor(u)); j = int(math.floor(v))
                if i < 0 or j < 0 or i >= W - 1 or j >= H - 1: break
                fx, fy = u - i, v - j; q = (h[j, i] * (1 - fx) + h[j, i + 1] * fx) * (1 - fy) + (h[j + 1, i] * (1 - fx) + h[j + 1, i + 1] * fx) * fy; s = (q - h0) / d
                if s > m: m = s
            r[y, x] = m if m > -9 else 0
    return r

NB = np.array([[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]], np.int64)
@njit(**J)
def _rank(h, bins):  # indices from high to low, by counting: far quicker than sorting
    f = h.ravel(); n = f.size; lo = f.min(); hi = f.max(); s = (bins - 1) / max(hi - lo, 1e-6); cnt = np.zeros(bins + 1, np.int64)
    for k in range(n): cnt[bins - 1 - int((f[k] - lo) * s) + 1] += 1
    for k in range(bins): cnt[k + 1] += cnt[k]
    o = np.empty(n, np.int32)
    for k in range(n): b = bins - 1 - int((f[k] - lo) * s); o[cnt[b]] = k; cnt[b] += 1
    return o
def rank(h): return _rank(h, 1 << 20)

@njit(**J)
def flow(h, o, c, p):
    """Area above each cell in square metres, water running to all lower neighbours, more to the steep ones (slope to the power p). Freeman 1991, Quinn 1991."""
    H, W = h.shape; A = np.full((H, W), c * c, np.float32); w = np.empty(8, np.float32)
    for k in range(o.size):
        q = o[k]; y = q // W; x = q - y * W; s = 0.; h0 = h[y, x]
        for n in range(8):
            j, i = y + NB[n, 0], x + NB[n, 1]; w[n] = 0
            if j < 0 or i < 0 or j >= H or i >= W: continue
            d = (h0 - h[j, i]) * (.70711 if n in (0, 2, 5, 7) else 1.)
            if d > 0: w[n] = d ** p; s += w[n]
        if s > 0:
            a = A[y, x] / s
            for n in range(8):
                if w[n] > 0: A[y + NB[n, 0], x + NB[n, 1]] += a * w[n]
    return A

@njit(parallel=True, **J)
def slopes(h, c, s):
    H, W = h.shape
    for y in prange(H):
        u, d = max(0, y - 1), min(H - 1, y + 1)
        for x in range(W):
            l, r = max(0, x - 1), min(W - 1, x + 1); gx = (h[u, r] - h[u, l] + 2 * (h[y, r] - h[y, l]) + h[d, r] - h[d, l]) / (8 * c); gz = (h[d, l] - h[u, l] + 2 * (h[d, x] - h[u, x]) + h[d, r] - h[u, r]) / (8 * c); s[y, x] = math.sqrt(gx * gx + gz * gz)
@njit(parallel=True, **J)
def fall(D, s, hold, stick, full, rate, rel):
    """What does not stay: snow deeper than its slope s can carry comes loose, `rate` of it in one storm. hold: metres that stay at any angle below `full`, fading to none at `stick` (slopes, not degrees). rel gets the loose snow, D keeps the rest."""
    H, W = D.shape
    for y in prange(H):
        for x in range(W):
            t = (stick[y, x] - s[y, x]) / (stick[y, x] - full); t = 0. if t < 0 else 1. if t > 1 else t; q = D[y, x] - hold[y, x] * t; rel[y, x] = q * rate if q > 0 else 0.
@njit(**J)
def slide(h, sl, o, c, rel, sd, run, p, Q, E):
    """Loose snow (rel) on its way down over the surface h: it follows the lows and comes to rest where the slope sl gets flatter than sd, over about `run` metres: E, metres laid down. o: cells from high to low. Q: cubic metres per metre of width that went past."""
    H, W = h.shape; w = np.empty(8, np.float32); Q[:] = 0; E[:] = 0
    for k in range(o.size):
        q = o[k]; y = q // W; x = q - y * W; f = Q[y, x] + rel[y, x] * c
        if f <= 1e-5: Q[y, x] = 0; continue
        h0 = h[y, x]; s = 0.; S = sl[y, x]; lo = 1e9
        for n in range(8):
            j, i = y + NB[n, 0], x + NB[n, 1]; w[n] = 0
            if j < 0 or i < 0 or j >= H or i >= W: lo = -1e9; continue
            h1 = h[j, i]; lo = min(lo, h1); d = (h0 - h1) * (.70711 if n in (0, 2, 5, 7) else 1.)
            if d > 0: w[n] = d ** p; s += w[n]
        if S < sd:
            e = f / run * (1 - S / sd) * c
            if s <= 0 and lo > -1e8: e = max(e, min(f / c, lo - h0 + .02))
            e = min(e, f / c, .4); E[y, x] = e; f -= e * c
        Q[y, x] = f
        if s > 0:
            a = f / s
            for n in range(8):
                if w[n] > 0: Q[y + NB[n, 0], x + NB[n, 1]] += a * w[n]

@njit(parallel=True, **J)
def comb(n, vx, vz, far):
    """Noise smeared along a field of directions, `far` cells to both sides: threads that follow the fall line. Line integral convolution, Cabral and Leedom 1993."""
    H, W = n.shape; r = np.empty((H, W), np.float32)
    for y in prange(H):
        for x in range(W):
            s = n[y, x]; w = 1.
            for q in (1., -1.):
                u, v = float(x), float(y)
                for k in range(1, far + 1):
                    j, i = int(v + .5), int(u + .5); u += q * vx[j, i]; v += q * vz[j, i]; j, i = int(v + .5), int(u + .5)
                    if i < 0 or j < 0 or i >= W or j >= H: break
                    a = 1 - (k / far) ** 2; s += a * n[j, i]; w += a
            r[y, x] = s / math.sqrt(w)
    return r

@njit(parallel=True, **J)
def crests(n, vx, vz, least):  # cells higher than what lies beside them, across the direction v
    H, W = n.shape; r = np.zeros((H, W), np.uint8)
    for y in prange(1, H - 1):
        for x in range(1, W - 1):
            if n[y, x] < least: continue
            ax, az = -vz[y, x], vx[y, x]; m = 0
            for q in (-1., 1.):
                u, v = x + q * ax * 1.3, y + q * az * 1.3; i, j = int(math.floor(u)), int(math.floor(v))
                if i < 0 or j < 0 or i >= W - 1 or j >= H - 1: break
                fx, fy = u - i, v - j; e = (n[j, i] * (1 - fx) + n[j, i + 1] * fx) * (1 - fy) + (n[j + 1, i] * (1 - fx) + n[j + 1, i + 1] * fx) * fy
                if n[y, x] >= e: m += 1
            if m == 2: r[y, x] = 1
    return r
@njit(**J)
def tents(z, t):
    """From lines of given height (z, very low elsewhere) roofs that fall away at the slope t (a map, metres per cell) to both sides, the higher one where two meet. Two passes of a 5 x 5 chamfer distance, Borgefors 1986."""
    H, W = z.shape; r = z.copy(); N1 = ((0, -1, 1.), (-1, 0, 1.), (-1, -1, 1.4142), (-1, 1, 1.4142), (-1, -2, 2.2361), (-1, 2, 2.2361), (-2, -1, 2.2361), (-2, 1, 2.2361))
    for y in range(H):
        for x in range(W):
            m = r[y, x]
            for a, b, d in N1:
                j, i = y + a, x + b
                if j >= 0 and 0 <= i < W: m = max(m, r[j, i] - d * t[y, x])
            r[y, x] = m
    for y in range(H - 1, -1, -1):
        for x in range(W - 1, -1, -1):
            m = r[y, x]
            for a, b, d in N1:
                j, i = y - a, x - b
                if j < H and 0 <= i < W: m = max(m, r[j, i] - d * t[y, x])
            r[y, x] = m
    return r

@njit(**J)
def _at(h, u, v): i, j = min(max(int(math.floor(u)), 0), h.shape[1] - 2), min(max(int(math.floor(v)), 0), h.shape[0] - 2); fx, fy = min(max(u - i, 0.), 1.), min(max(v - j, 0.), 1.); return (h[j, i] * (1 - fx) + h[j, i + 1] * fx) * (1 - fy) + (h[j + 1, i] * (1 - fx) + h[j + 1, i + 1] * fx) * fy
@njit(**J)
def brim(h):
    """How high water would stand in every hollow: the ground itself where it runs off. Planchon and Darboux 2001."""
    H, W = h.shape; w = np.full_like(h, 1e9); w[0] = h[0]; w[-1] = h[-1]; w[:, 0] = h[:, 0]; w[:, -1] = h[:, -1]; again = True
    while again:
        again = False
        for s in range(4):
            for a in range(1, H - 1):
                y = a if s < 2 else H - 1 - a
                for b in range(1, W - 1):
                    x = b if s & 1 else W - 1 - b
                    if w[y, x] <= h[y, x]: continue
                    for n in range(8):
                        v = w[y + NB[n, 0], x + NB[n, 1]] + .001
                        if h[y, x] >= v: w[y, x] = h[y, x]; again = True; break
                        if w[y, x] > v + 1e-6: w[y, x] = v; again = True
    return w
@njit(parallel=True, **J)
def edges(b, far, c, ux, uz):
    """Where a cornice can grow: ground that is flat or climbs with the wind and then falls away steeply. (ux, uz) points to where the wind comes from. Gives 0 to 1 on the line along the top, 0 elsewhere, and the slope with which the wind leaves it."""
    H, W = b.shape; E = np.zeros((H, W), np.float32); R = np.zeros((H, W), np.float32)
    for y in prange(H):
        for x in range(W):
            if far[y, x] > .3: continue
            q = b[y, x]; fall = (q - _at(b, x - 9 * ux / c, y - 9 * uz / c)) / 9
            if fall < .45: continue
            rise = (q - _at(b, x + 9 * ux / c, y + 9 * uz / c)) / 9
            if rise < -.3: continue
            m = 9.; k0 = 0.  # the line lies where the ground bends most
            for k in range(-5, 6):
                X, Y = x + k * ux / c, y + k * uz / c; bend = _at(b, X + 5 * ux / c, Y + 5 * uz / c) + _at(b, X - 5 * ux / c, Y - 5 * uz / c) - 2 * _at(b, X, Y)
                if bend < m - 1e-4: m = bend; k0 = k
            if abs(k0) > .8 or m > -1.2: continue
            E[y, x] = min(1., (fall - .45) / .35, (rise + .3) / .25, (.3 - far[y, x]) / .25, (-1.2 - m) / 1.8); R[y, x] = min(max((b[y, x] - _at(b, x + 5 * ux / c, y + 5 * uz / c)) / 5, -.2), .15)
    return E, R
@njit(parallel=True, **J)
def roof(h, L, R, c, ux, uz, most):
    """The snow that the wind builds out over the edge: from every cell with a reach L (metres) a roof goes on in the direction of the wind with the slope R, bent down a little, and ends in a sharp lip."""
    H, W = h.shape; r = h.copy(); n = int(most / .5) + 1
    for y in prange(H):
        for x in range(W):
            m = h[y, x]
            for k in range(1, n + 1):
                d = k * .5; X, Y = int(math.floor(x + ux * d / c + .5)), int(math.floor(y + uz * d / c + .5))
                if X < 0 or Y < 0 or X >= W or Y >= H: break
                if L[Y, X] >= d: m = max(m, h[Y, X] + R[Y, X] * d - .035 * d * d)
            r[y, x] = m
    return r

@njit(parallel=True, **J)
def carve(h, A, c, k, m, most, hard):
    """One round of running water and sluffs on rock: every cell loses k * (area above, square metres)^m * slope, at most `most` metres. hard: how soft the rock is (0 keeps everything). Stream power law, Howard 1994."""
    H, W = h.shape; r = h.copy()
    for y in prange(H):
        for x in range(W):
            if hard[y, x] <= 0: continue
            q = 0.
            for n in range(8):
                j, i = y + NB[n, 0], x + NB[n, 1]
                if j < 0 or i < 0 or j >= H or i >= W: continue
                d = (h[y, x] - h[j, i]) * (.70711 if n in (0, 2, 5, 7) else 1.) / c
                if d > q: q = d
            e = k * hard[y, x] * A[y, x] ** m * q; r[y, x] = h[y, x] - min(e, most, .45 * q * c)
    return r
@njit(parallel=True, **J)
def crumble(h, c, steepest, rate):
    """What stands steeper than it can comes down a little: every pair of neighbours further apart than the slope `steepest` (a map) allows moves together."""
    H, W = h.shape; r = h.copy()
    for y in prange(H):
        for x in range(W):
            t = 0.
            for n in range(8):
                j, i = y + NB[n, 0], x + NB[n, 1]
                if j < 0 or i < 0 or j >= H or i >= W: continue
                L = c * (1.41421 if n in (0, 2, 5, 7) else 1.) * .5 * (steepest[y, x] + steepest[j, i]); d = h[j, i] - h[y, x]
                if d > L: t += d - L
                elif d < -L: t += d + L
            r[y, x] = h[y, x] + rate * t / 8
    return r

# Optional NVIDIA Warp CUDA backend for per-cell DEM kernels.
# Enable explicitly with DEM_GPU=1 (or disable with DEM_GPU=0; default auto uses CUDA when warp is installed).
GPU_ACTIVE = False
if os.environ.get('DEM_GPU', 'auto').lower() not in ('0', 'false', 'off', 'no'):
    try:
        import fast_warp as _gpu
        if _gpu.available():
            calm = _gpu.calm
            shelter = _gpu.shelter
            slopes = _gpu.slopes
            fall = _gpu.fall
            comb = _gpu.comb
            crumble = _gpu.crumble
            GPU_ACTIVE = True
    except Exception:
        pass
