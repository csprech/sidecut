"""CUDA @wp.kernel backend for the heavy per-cell loops of tools/dem/fast.py.

Activated from fast.py when DEM_GPU=1 (or auto-selected when warp + CUDA are
available and DEM_GPU != '0'). Every kernel matches the exact indexing and
boundary semantics of the Numba reference functions in fast.py.
"""
import math
import numpy as np
import warp as wp

wp.config.log_level = wp.LOG_WARNING
_READY = False


def available():
    global _READY
    if _READY:
        return True
    try:
        wp.init()
        if wp.is_cuda_available():
            _READY = True
            return True
    except Exception:
        return False
    return False


@wp.kernel
def _k_normals(h: wp.array2d(dtype=float), c: float,
               a: wp.array2d(dtype=float), b: wp.array2d(dtype=float)):
    y, x = wp.tid()
    H = h.shape[0]
    W = h.shape[1]
    u = wp.max(0, y - 1)
    d = wp.min(H - 1, y + 1)
    l = wp.max(0, x - 1)
    r = wp.min(W - 1, x + 1)
    a[y, x] = -(h[y, r] - h[y, l]) / (float(r - l) * c)
    b[y, x] = -(h[d, x] - h[u, x]) / (float(d - u) * c)


@wp.kernel
def _k_smooth_n(a: wp.array2d(dtype=float), b: wp.array2d(dtype=float),
                R: int, st: int, ct: float,
                A: wp.array2d(dtype=float), B: wp.array2d(dtype=float)):
    y, x = wp.tid()
    H = a.shape[0]
    W = a.shape[1]
    a0 = a[y, x]
    b0 = b[y, x]
    n0 = 1.0 / wp.sqrt(1.0 + a0 * a0 + b0 * b0)
    s = float(0.0)
    p = float(0.0)
    q = float(0.0)
    j0 = wp.max(0, y - R)
    j1 = wp.min(H, y + R + 1)
    i0 = wp.max(0, x - R)
    i1 = wp.min(W, x + R + 1)
    j = j0
    while j < j1:
        i = i0
        while i < i1:
            a1 = a[j, i]
            b1 = b[j, i]
            k = (1.0 + a0 * a1 + b0 * b1) * n0 / wp.sqrt(1.0 + a1 * a1 + b1 * b1) - ct
            if k > 0.0:
                k = k * k
                s += k
                p += k * a1
                q += k * b1
            i += st
        j += st
    if s > 0.0:
        A[y, x] = p / s
        B[y, x] = q / s
    else:
        A[y, x] = a0
        B[y, x] = b0


@wp.kernel
def _k_lift(h: wp.array2d(dtype=float), o: wp.array2d(dtype=float),
            a: wp.array2d(dtype=float), b: wp.array2d(dtype=float),
            c: float, ct: float, most: wp.array2d(dtype=float),
            out: wp.array2d(dtype=float)):
    y, x = wp.tid()
    H = h.shape[0]
    W = h.shape[1]
    a0 = a[y, x]
    b0 = b[y, x]
    n0 = 1.0 / wp.sqrt(1.0 + a0 * a0 + b0 * b0)
    s = float(0.0)
    t = float(0.0)
    for dj in range(-1, 2):
        for di in range(-1, 2):
            if dj == 0 and di == 0:
                continue
            Y = y + dj
            X = x + di
            if Y < 0 or X < 0 or Y >= H or X >= W:
                continue
            a1 = a[Y, X]
            b1 = b[Y, X]
            k = (1.0 + a0 * a1 + b0 * b1) * n0 / wp.sqrt(1.0 + a1 * a1 + b1 * b1) - ct
            if k > 0.0:
                k = k * k
                s += k
                t += k * (h[Y, X] + a1 * float(di) * c + b1 * float(dj) * c)
    v = t / s if s > 0.0 else h[y, x]
    d = v - o[y, x]
    m = most[y, x]
    if d > m:
        out[y, x] = o[y, x] + m
    elif d < -m:
        out[y, x] = o[y, x] - m
    else:
        out[y, x] = o[y, x] + d


@wp.kernel
def _k_shelter(h: wp.array2d(dtype=float), c: float, dx: float, dz: float,
               n: int, step: float, r: wp.array2d(dtype=float)):
    y, x = wp.tid()
    H = h.shape[0]
    W = h.shape[1]
    h0 = h[y, x]
    m = float(-9.0)
    for k in range(1, n + 1):
        d = float(k) * step
        u = float(x) + dx * d / c
        v = float(y) + dz * d / c
        i = int(wp.floor(u))
        j = int(wp.floor(v))
        if i < 0 or j < 0 or i >= W - 1 or j >= H - 1:
            break
        fx = u - float(i)
        fy = v - float(j)
        q = ((h[j, i] * (1.0 - fx) + h[j, i + 1] * fx) * (1.0 - fy)
             + (h[j + 1, i] * (1.0 - fx) + h[j + 1, i + 1] * fx) * fy)
        s = (q - h0) / d
        if s > m:
            m = s
    r[y, x] = m if m > -9.0 else 0.0


@wp.kernel
def _k_slopes(h: wp.array2d(dtype=float), c: float, s: wp.array2d(dtype=float)):
    y, x = wp.tid()
    H = h.shape[0]
    W = h.shape[1]
    u = wp.max(0, y - 1)
    d = wp.min(H - 1, y + 1)
    l = wp.max(0, x - 1)
    r = wp.min(W - 1, x + 1)
    gx = (h[u, r] - h[u, l] + 2.0 * (h[y, r] - h[y, l]) + h[d, r] - h[d, l]) / (8.0 * c)
    gz = (h[d, l] - h[u, l] + 2.0 * (h[d, x] - h[u, x]) + h[d, r] - h[u, r]) / (8.0 * c)
    s[y, x] = wp.sqrt(gx * gx + gz * gz)


@wp.kernel
def _k_fall(D: wp.array2d(dtype=float), s: wp.array2d(dtype=float),
            hold: wp.array2d(dtype=float), stick: wp.array2d(dtype=float),
            full: float, rate: float, rel: wp.array2d(dtype=float)):
    y, x = wp.tid()
    t = (stick[y, x] - s[y, x]) / (stick[y, x] - full)
    t = wp.clamp(t, 0.0, 1.0)
    q = D[y, x] - hold[y, x] * t
    rel[y, x] = q * rate if q > 0.0 else 0.0


@wp.kernel
def _k_comb(n: wp.array2d(dtype=float), vx: wp.array2d(dtype=float),
            vz: wp.array2d(dtype=float), far: int, r: wp.array2d(dtype=float)):
    y, x = wp.tid()
    H = n.shape[0]
    W = n.shape[1]
    s = n[y, x]
    w = float(1.0)
    for sign in range(2):
        q = 1.0 if sign == 0 else -1.0
        u = float(x)
        v = float(y)
        for k in range(1, far + 1):
            j = int(v + 0.5)
            i = int(u + 0.5)
            u += q * vx[j, i]
            v += q * vz[j, i]
            j = int(v + 0.5)
            i = int(u + 0.5)
            if i < 0 or j < 0 or i >= W or j >= H:
                break
            kf = float(k) / float(far)
            a = 1.0 - kf * kf
            s += a * n[j, i]
            w += a
    r[y, x] = s / wp.sqrt(w)


@wp.kernel
def _k_crumble(h: wp.array2d(dtype=float), c: float,
               steepest: wp.array2d(dtype=float), rate: float,
               r: wp.array2d(dtype=float)):
    y, x = wp.tid()
    H = h.shape[0]
    W = h.shape[1]
    t = float(0.0)
    h0 = h[y, x]
    s0 = steepest[y, x]
    for dj in range(-1, 2):
        for di in range(-1, 2):
            if dj == 0 and di == 0:
                continue
            j = y + dj
            i = x + di
            if j < 0 or i < 0 or j >= H or i >= W:
                continue
            diag = 1.41421 if (dj != 0 and di != 0) else 1.0
            L = c * diag * 0.5 * (s0 + steepest[j, i])
            d = h[j, i] - h0
            if d > L:
                t += d - L
            elif d < -L:
                t += d + L
    r[y, x] = h0 + rate * t / 8.0


def _dev():
    return "cuda" if wp.is_cuda_available() else "cpu"


def calm(h, c=1.0, size=11, angle=15.0, steps=5, most=1.5):
    dev = _dev()
    h32 = np.ascontiguousarray(h, dtype=np.float32)
    m32 = np.ascontiguousarray(np.broadcast_to(np.asarray(most, np.float32), h32.shape), dtype=np.float32)
    ct = math.cos(math.radians(angle))
    H, W = h32.shape
    wh = wp.array(h32, dtype=float, device=dev)
    wo = wp.array(h32, dtype=float, device=dev)
    wm = wp.array(m32, dtype=float, device=dev)
    wa = wp.empty((H, W), dtype=float, device=dev)
    wb = wp.empty((H, W), dtype=float, device=dev)
    wA = wp.empty((H, W), dtype=float, device=dev)
    wB = wp.empty((H, W), dtype=float, device=dev)
    wo2 = wp.empty((H, W), dtype=float, device=dev)
    wp.launch(_k_normals, dim=(H, W), inputs=[wh, float(c), wa, wb], device=dev)
    st = 1 if size < 14 else 2
    wp.launch(_k_smooth_n, dim=(H, W), inputs=[wa, wb, int(size // 2), st, float(ct), wA, wB], device=dev)
    for _ in range(steps):
        wp.launch(_k_lift, dim=(H, W), inputs=[wh, wo, wA, wB, float(c), float(ct), wm, wo2], device=dev)
        wh, wo2 = wo2, wh
    return wh.numpy()


def shelter(h, c, dx, dz, far, step):
    dev = _dev()
    h32 = np.ascontiguousarray(h, dtype=np.float32)
    H, W = h32.shape
    wh = wp.array(h32, dtype=float, device=dev)
    wr = wp.empty((H, W), dtype=float, device=dev)
    n = int(far / step)
    wp.launch(_k_shelter, dim=(H, W), inputs=[wh, float(c), float(dx), float(dz), n, float(step), wr], device=dev)
    return wr.numpy()


def slopes(h, c, s):
    dev = _dev()
    h32 = np.ascontiguousarray(h, dtype=np.float32)
    H, W = h32.shape
    wh = wp.array(h32, dtype=float, device=dev)
    ws = wp.empty((H, W), dtype=float, device=dev)
    wp.launch(_k_slopes, dim=(H, W), inputs=[wh, float(c), ws], device=dev)
    s[:] = ws.numpy()
    return s


def fall(D, s, hold, stick, full, rate, rel):
    dev = _dev()
    H, W = D.shape
    wD = wp.array(np.ascontiguousarray(D, np.float32), dtype=float, device=dev)
    ws = wp.array(np.ascontiguousarray(s, np.float32), dtype=float, device=dev)
    wH = wp.array(np.ascontiguousarray(hold, np.float32), dtype=float, device=dev)
    wS = wp.array(np.ascontiguousarray(stick, np.float32), dtype=float, device=dev)
    wR = wp.empty((H, W), dtype=float, device=dev)
    wp.launch(_k_fall, dim=(H, W), inputs=[wD, ws, wH, wS, float(full), float(rate), wR], device=dev)
    rel[:] = wR.numpy()
    return rel


def comb(n, vx, vz, far):
    dev = _dev()
    H, W = n.shape
    wn = wp.array(np.ascontiguousarray(n, np.float32), dtype=float, device=dev)
    wx = wp.array(np.ascontiguousarray(vx, np.float32), dtype=float, device=dev)
    wz = wp.array(np.ascontiguousarray(vz, np.float32), dtype=float, device=dev)
    wr = wp.empty((H, W), dtype=float, device=dev)
    wp.launch(_k_comb, dim=(H, W), inputs=[wn, wx, wz, int(far), wr], device=dev)
    return wr.numpy()


def crumble(h, c, steepest, rate):
    dev = _dev()
    H, W = h.shape
    wh = wp.array(np.ascontiguousarray(h, np.float32), dtype=float, device=dev)
    ws = wp.array(np.ascontiguousarray(steepest, np.float32), dtype=float, device=dev)
    wr = wp.empty((H, W), dtype=float, device=dev)
    wp.launch(_k_crumble, dim=(H, W), inputs=[wh, float(c), ws, float(rate), wr], device=dev)
    return wr.numpy()


if __name__ == "__main__":
    import time
    assert available(), "Warp CUDA unavailable"
    rng = np.random.default_rng(7)
    H, W = 256, 256
    y, x = np.mgrid[:H, :W].astype(np.float32)
    dem = 1000.0 + 40.0 * np.exp(-((x - 128.0) ** 2) / 1800.0) + rng.normal(0.0, 0.5, (H, W)).astype(np.float32)
    t0 = time.time()
    c_dem = calm(dem, 1.0, 11, 15.0, 5, 1.5)
    sh = shelter(c_dem, 1.0, 0.8, 0.6, 120.0, 2.0)
    sl = np.empty_like(dem)
    slopes(c_dem, 1.0, sl)
    dt = time.time() - t0
    assert np.isfinite(c_dem).all() and np.isfinite(sh).all() and np.isfinite(sl).all()
    assert float(sh.max()) > 0.1 and float(sl.max()) > 0.1
    print(f"fast_warp smoke ok ({dt:.2f}s): calm_range=[{c_dem.min():.1f},{c_dem.max():.1f}] shelter_max={sh.max():.3f} slope_max={sl.max():.3f}")
