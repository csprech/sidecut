"""The whole mountain round a place, not only its field: python tools/dem/land.py <id> ...   (after bake.py, skirt.py and ring.py)
Reads "land" in tools/dem/places/<id>.json: { "box": [x0, z0, x1, z1], "cell": 2 }, metres of the field, whole kilometres of 1024 m, and how fine the ground is kept. Writes assets/land/<id>/, which src/land.js reads:

  <i>_<j>.png  a square of 1024 m: the surface of the winter in cells of `cell` metres, how deep the snow lies on it, and the trees in cells of 4 m: how much of the ground lies under crowns, and how tall they stand
  mid.png      the wide land in cells of 8 m, 4.4 km further out than the squares, and what covers it in cells of 16 m
  land.json    where all of it lies, and what people have built there: lifts, runs, houses, names (osm.py)

The surveys, the snow and the sea are those of bake.py. Where the field and its skirt have been baked already their heights are taken over, so that the squares fit them without a step.
Heights are packed as in ring.py, as a 9/7 wavelet: a square metre costs about a tenth of a bit, and what is lost is a few centimetres.
Trees: how tall the canopy stands comes from the High Resolution Canopy Height Maps by WRI and Meta (Tolan et al. 2024, CC BY 4.0), where trees are at all from ESA WorldCover 2021 (CC BY 4.0)."""
import sys, os, json, math, struct, time, zlib, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bake, snow, rock, glacier, ring, rasterio
from bake import ROOT, sm, blur, turn
from dem import CACHE, lonlat
from scipy.ndimage import map_coordinates, distance_transform_edt, spline_filter, median_filter
from rasterio.windows import Window
KM, PAD, WIDE, A, K = 1024, 128, 4608, ring.A, ring.K  # WIDE: how far the 8 m land reaches beyond the squares

# ---- the wavelet, with mirrored ends on all four sides
def lift(a):
    e, o = a[0::2].copy(), a[1::2].copy(); nx = lambda q: np.concatenate([q[1:], q[-1:]]); pv = lambda q: np.concatenate([q[:1], q[:-1]])
    o += A[0] * (e + nx(e)); e += A[1] * (o + pv(o)); o += A[2] * (e + nx(e)); e += A[3] * (o + pv(o)); return e * K, o / K
def split(a): L, H = lift(a); ll, lh = [q.T for q in lift(L.T)]; hl, hh = [q.T for q in lift(H.T)]; return ll, lh, hl, hh
def drop(e, o):
    e, o = e / K, o * K; nx = lambda q: np.concatenate([q[1:], q[-1:]]); pv = lambda q: np.concatenate([q[:1], q[:-1]])
    e = e - A[3] * (o + pv(o)); o = o - A[2] * (e + nx(e)); e = e - A[1] * (o + pv(o)); o = o - A[0] * (e + nx(e)); a = np.empty((e.shape[0] * 2,) + e.shape[1:], e.dtype); a[0::2], a[1::2] = e, o; return a
def join(ll, lh, hl, hh): return drop(drop(ll.T, lh.T).T, drop(hl.T, hh.T).T)
def steps(l, Q): return max(.5 ** l, .25) * Q
def pack(a, Q, LV=5):
    """Head: rows, columns, levels, how many big values follow, the step and the middle height. Then the big values, then one byte for each coefficient, coarse to fine."""
    m = float(np.round(a.mean())); q = a.astype(np.float64) - m; bands = []
    for l in range(LV): q, *d = split(q); k = steps(l, Q); bands.append([np.sign(b) * np.floor(np.abs(b) / (k * s) + .40) for b, s in zip(d, (1, 1, 1.4))])
    v = np.concatenate([b.ravel() for b in [np.round(q / (Q * .25))] + [b for d in bands[::-1] for b in d]]).astype(np.int64); y = np.where(v >= 0, v * 2, -v * 2 - 1); big = y[y >= 255]
    return struct.pack('<IIIIff', *a.shape, LV, big.size, Q, m) + big.astype('<u4').tobytes() + np.minimum(y, 255).astype(np.uint8).tobytes()
def unpack(b):
    H, W, LV, n, Q, m = struct.unpack('<IIIIff', b[:24]); big = np.frombuffer(b, '<u4', n, 24); y = np.frombuffer(b, np.uint8, H * W, 24 + 4 * n).astype(np.int64); y[y == 255] = big; v = np.where(y & 1, -(y + 1) / 2, y / 2); w, h, o = W >> LV, H >> LV, 0
    def take(q): nonlocal o; r = v[o:o + w * h].reshape(h, w) * q; o += w * h; return r
    a = take(Q * .25)
    for l in range(LV - 1, -1, -1): k = steps(l, Q); d = take(k), take(k), take(k * 1.4); a = join(a, *d); w *= 2; h *= 2
    return a + m, 24 + 4 * n + H * W

# ---- the ground
def axes(x0, z0, x1, z1, c): return np.meshgrid(np.arange(x0 + c / 2, x1, c), np.arange(z0 + c / 2, z1, c))
def survey(id, P, off, x0, z0, x1, z1, c):
    """Bare ground in blocks of 2 km, kept in the cache, so that a broken run goes on where it stopped. A survey that covers the field need not cover the whole mountain: where it ends, the sources of the wide land go on."""
    src = ','.join(dict.fromkeys([*P['play'].split(','), *P['mid'].split(','), 'cop30']))
    out = np.zeros((int((z1 - z0) / c), int((x1 - x0) / c)), np.float32); B = int(2048 / c); key = f"{P['lat']:.4f}{P['lon']:.4f}{P['bearing']}{P['play']}"
    for j in range(0, out.shape[0], B):
        for i in range(0, out.shape[1], B):
            h, w = min(B, out.shape[0] - j), min(B, out.shape[1] - i); X, Z = axes(x0 + i * c - 32 * c, z0 + j * c - 32 * c, x0 + (i + w + 32) * c, z0 + (j + h + 32) * c, c); f = os.path.join(CACHE, 'land' + ring.hashlib.sha1(f'{key}{X[0, 0]}{Z[0, 0]}{w}{h}{c}'.encode()).hexdigest()[:18] + '.npy')
            if os.path.exists(f): g = np.load(f)
            else: g = bake.heights(P, src, X, Z, c, off).astype(np.float32); assert np.isfinite(g).all(), f'{id}: no survey at {i // B}, {j // B}'; np.save(f, g); print(f'  {id} survey {j // B},{i // B}', flush=True)
            out[j:j + h, i:i + w] = g[32:-32, 32:-32]
    return out

def baked(id):  # what the game already stands on: the field and its skirt, two metres to a cell, 896 x 1408 cells round the middle
    m, _ = bake.load(id, 'mid'); x, z = axes(-896, -1408, 896, 1408, 2); h = map_coordinates(m, [z / 8 + 511.5, x / 8 + 511.5], order=3, prefilter=False); D = np.full(h.shape, np.nan); J = json.load(open(f'{ROOT}/assets/dem/{id}.json'))
    if 'skirt' in J: s, d = bake.load(id, 'skirt'); h = h + s; D = d
    p, d = bake.load(id, 'play'); two = lambda a: a.reshape(1024, 2, 512, 2).mean((1, 3)); q = np.s_[192:192 + 1024, 192 + 0:192 + 512]; h[q] = two(p); D[q] = two(d); return h, D

# ---- trees
def canopy(P, x, z):
    """Metres of canopy at points, from the 1.2 m map, or None where it has no sheet."""
    e, n = turn(P, x, z); lo, la = lonlat(P['lat'], P['lon'], e, n); R = 6378137.; X, Y = np.radians(lo) * R, np.log(np.tan(np.pi / 4 + np.radians(la) / 2)) * R; S = 2 * math.pi * R / 512; tx, ty = np.floor((X + math.pi * R) / S).astype(int), np.floor((math.pi * R - Y) / S).astype(int); out = np.zeros(x.shape, np.float32); got = False
    for a in np.unique(ty):
        for b in np.unique(tx):
            m = (ty == a) & (tx == b)
            if not m.any(): continue
            k = ''.join(str(((b >> i) & 1) + 2 * ((a >> i) & 1)) for i in range(8, -1, -1)); f = os.path.join(CACHE, 'chm' + ring.hashlib.sha1(f'{k}{X[m].min():.0f}{X[m].max():.0f}{Y[m].min():.0f}{Y[m].max():.0f}'.encode()).hexdigest()[:18] + '.npz')
            if not os.path.exists(f):
                try:
                    with rasterio.open(f'https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/{k}.tif') as d:
                        c0, r0 = ~d.transform * (X[m].min(), Y[m].max()); c1, r1 = ~d.transform * (X[m].max(), Y[m].min()); r0, c0, r1, c1 = max(0, int(r0) - 2), max(0, int(c0) - 2), min(d.height, int(r1) + 3), min(d.width, int(c1) + 3); w = Window(c0, r0, c1 - c0, r1 - r0); np.savez_compressed(f, a=d.read(1, window=w), tf=np.array(d.window_transform(w)[:6]))
                except rasterio.errors.RasterioIOError as er:
                    if not any(q in str(er) for q in ('404', '403', 'not recognized', 'does not exist')): raise
                    np.savez(f, a=np.zeros((0, 0), np.uint8), tf=np.zeros(6))
            q = np.load(f); r = q['a']
            if not r.size: continue
            c, w = ~rasterio.Affine(*q['tf']) * (X[m], Y[m]); v = r[np.clip(w.astype(int), 0, r.shape[0] - 1), np.clip(c.astype(int), 0, r.shape[1] - 1)].astype(np.float32); out[m] = np.where(v == 255, 0, v); got = True
    return out if got else None
def trees(P, x0, z0, x1, z1):
    """In cells of 4 m, one byte: how much lies under crowns, 0 to 15, and how tall they are in steps of 3 m above that."""
    x, z = axes(x0, z0, x1, z1, 2); H, W = x.shape; t = np.zeros((H // 2, W // 2), np.float32); tall = np.zeros_like(t); e, n = turn(P, x[::2, ::2] + 1, z[::2, ::2] + 1); lo, la = lonlat(P['lat'], P['lon'], e, n); wood = (ring.land(lo, la, 10) == 10); soft = blur(wood.astype(np.float32), 2.5); any_ = canopy(P, x, z)
    if any_ is None: t = np.clip(soft, 0, 1); tall[:] = 0
    else:
        c = any_ * (map_coordinates(soft, [np.arange(H)[:, None] / 2 - .25 + np.zeros((1, W)), np.arange(W)[None] / 2 - .25 + np.zeros((H, 1))], order=1, mode='nearest') > .06)  # bushes under the snow and cliffs that the canopy map took for trees go: the land cover has to know of trees near by
        q = c.reshape(H // 2, 2, W // 2, 2); t = (q > 2.5).mean((1, 3)); t = blur(t.astype(np.float32), .6); tall = np.maximum(blur(q.max((1, 3)), 1.2), 0) * 1.12
    print(f'  under trees: {t.mean():.0%}' + ('' if any_ is None else f', {np.percentile(tall[t > .4], 50):.0f} m tall, the tallest {np.percentile(tall[t > .4], 98):.0f} m' if (t > .4).any() else ''), flush=True)
    return (np.round(np.clip(t, 0, 1) * 15).astype(np.uint8) | np.clip(np.round(tall / 3), 0, 15).astype(np.uint8) << 4)

# ---- snow: a byte as in bake.py, fine where it is thin; cells of `cell` metres
def thin(D): return np.round(bake.DEEP * np.log1p(D / .15) / 5).astype(np.int64)  # 0 bare; steps of a third: .055, .13, .23, .37 m ...
def flat(v): r = bake.fall(v); assert r.max() < 256; return r.astype(np.uint8).tobytes()

def data(id, name): b = ring.data(f'{ROOT}/assets/land/{id}/{name}.png'); a, o = unpack(b); return a, b[o:]
def wide(id):
    """A function that gives heights of the wide land, for tools."""
    J = json.load(open(f'{ROOT}/assets/land/{id}/land.json', encoding='utf8')); a, _ = data(id, 'mid'); x0, z0 = J['box'][0] - J['wide'], J['box'][1] - J['wide']; return lambda x, z: map_coordinates(a, [(np.atleast_1d(z) - z0) / 8 - .5, (np.atleast_1d(x) - x0) / 8 - .5], order=3, prefilter=False, mode='nearest')[0]

def lay(id):
    t0 = time.time(); P = bake.place(id); L = P['land']; (x0, z0, x1, z1), c = L['box'], L.get('cell', 2); J = json.load(open(f'{ROOT}/assets/dem/{id}.json')); P.update({k: J[k] for k in ('lat', 'lon', 'bearing', 'water') if k in J}); off = bake.level(P); O = f"{os.environ.get('LAND_OUT', ROOT + '/assets/land')}/{id}"; os.makedirs(O, exist_ok=True); assert all(v % KM == 0 for v in (x0, z0, x1, z1))
    X0, Z0, X1, Z1 = x0 - PAD, z0 - PAD, x1 + PAD, z1 + PAD; g = survey(id, P, off, X0, Z0, X1, Z1, c); X, Z = axes(X0, Z0, X1, Z1, c)
    g = bake.shore(bake.clean(g, P), P, X, Z, c) if c <= 2 else bake.shore(g, P, X, Z, c); g, w = bake.sea(g, P, X, Z, c, c)
    print(f'  ground {time.time() - t0:.0f} s', flush=True); g = glacier.bridge(g, c, P); h, D, _ = snow.winter(g, c, {**P, 'snow': {**(P.get('snow') or {}), 'cornice': 0}}, storms=L.get('storms', 16)); h, D = h.astype(np.float32), D.astype(np.float32)
    if w is not None: h = np.where(w, g, h); D = np.where(w, 0, D)
    print(f'  winter {time.time() - t0:.0f} s', flush=True)
    # what is baked already stays what it is
    b, d = baked(id); r = lambda a: a if c == 2 else a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2).mean((1, 3)); b, d = r(b), r(d); i, j = int((-896 - X0) / c), int((-1408 - Z0) / c); s = np.s_[j:j + b.shape[0], i:i + b.shape[1]]; e = np.minimum(896 - np.abs(X[s]), 1408 - np.abs(Z[s])); f = sm(6, 80, e); h[s] = h[s] + (b - h[s]) * f; D[s] = np.where(np.isfinite(d), D[s] + (d - D[s]) * f, D[s])
    # the wide land. The squares take it over where they lie, then it is turned into the values of a B-spline, as in bake.py
    wx0, wz0, wx1, wz1 = x0 - WIDE, z0 - WIDE, x1 + WIDE, z1 + WIDE; m0 = survey(id, {**P, 'play': P['mid']}, off, wx0, wz0, wx1, wz1, 8); XX, ZZ = axes(wx0, wz0, wx1, wz1, 8); m, mw = bake.sea(bake.shore(m0, P, XX, ZZ, 8), P, XX, ZZ, 8, 8); ms, _ = bake.winter(m, 8, P); m = np.where(mw, m, ms) if mw is not None else ms
    k = 8 // c; q = blur(h, 2.6 / c); q = q.reshape(q.shape[0] // k, k, q.shape[1] // k, k)[:, k // 2 - 1:k // 2 + 1, :, k // 2 - 1:k // 2 + 1].mean((1, 3)); a, u = int((Z0 - wz0) / 8), int((X0 - wx0) / 8); dif = np.zeros_like(m); dif[a:a + q.shape[0], u:u + q.shape[1]] = q - m[a:a + q.shape[0], u:u + q.shape[1]]; inn = np.zeros(m.shape, bool); inn[a + 2:a + q.shape[0] - 2, u + 2:u + q.shape[1] - 2] = True
    D2, ii = distance_transform_edt(~inn, return_indices=True); m = m + dif[tuple(ii)] * np.exp(-D2 * 8 / 110); dry = 1 if mw is None or not mw.any() else sm(2, 9, distance_transform_edt(~mw)); m = m + np.clip(spline_filter(m, order=3, mode='nearest') - m, -5, 5) * dry
    cx, cz = axes(wx0, wz0, wx1, wz1, 16); ct, ck = ring.cover(P, cx, cz, (16, 16), 10, 3); b = pack(m, L.get('wide', .5)); ring.png(f'{O}/mid.png', b + (ct | ck << 2).astype(np.uint8).tobytes()); print(f'  wide {time.time() - t0:.0f} s, {os.path.getsize(O + "/mid.png") / 1e6:.2f} MB, off by {np.std(unpack(b)[0] - m):.3f} m', flush=True)
    T = trees(P, x0, z0, x1, z1); T = np.where(T & 15, T, 0); n, p, N = KM // c, PAD // c, 0; Q = L.get('q', .35); err = []
    for v in range((z1 - z0) // KM):
        for u in range((x1 - x0) // KM):
            s = np.s_[p + v * n:p + v * n + n, p + u * n:p + u * n + n]; b = pack(h[s], Q); f = f'{O}/{u}_{v}.png'; ring.png(f, b + flat(thin(D[s])) + T[v * 256:v * 256 + 256, u * 256:u * 256 + 256].tobytes()); N += os.path.getsize(f)
            if (u + v) % 5 == 0: err.append(np.std(unpack(b)[0] - h[s]))
    J = {'v': 1, 'lat': P['lat'], 'lon': P['lon'], 'bearing': P['bearing'], 'water': P.get('water'), 'box': [x0, z0, x1, z1], 'cell': c, 'wide': WIDE}; f = f'{O}/land.json'
    if os.path.exists(f): J = {**json.load(open(f, encoding='utf8')), **J}
    json.dump(J, open(f, 'w', encoding='utf8', newline='\n'), ensure_ascii=False); print(f'{id}: {(x1 - x0) * (z1 - z0) / 1e6:.0f} km2, {N / 1e6:.1f} MB in squares, off by {np.mean(err) * 100:.1f} cm, {h.min():.0f} to {h.max():.0f} m, bare {(D < .17).mean():.0%}, {time.time() - t0:.0f} s', flush=True); return h, D, T
if __name__ == '__main__': [lay(i) for i in sys.argv[1:]]
