"""The land from 3.5 to 98 km around a place, as the eye needs it: cells grow with distance, so every one is about four pixels wide on the screen.
python tools/dem/ring.py <id> [<id> ...] | all  [--from <work copy>]   (after bake.py: it reads where the place lies from assets/dem/<id>.json or meta.json, of another work copy if you name one)
Writes assets/dem/<id>_ring.png, a data file in the shape of a picture, 0.3 to 0.4 MB: heights, and what covers the ground: trees, bare rock, glacier, water, houses. A file that already belongs to the same spot is left alone.
Then it lists all of them in assets/dem/rings.json, which the game reads. When a place moves, run this again: the game ignores a file that belongs to another spot.

Heights: Copernicus GLO-30 (c) DLR, Airbus, provided by the EU and ESA; sea beds and holes from Terrain Tiles on AWS.
Cover: (c) ESA WorldCover project 2021, contains modified Copernicus Sentinel data (2021) processed by the ESA WorldCover consortium, CC BY 4.0.

The layout is a square seen from its middle: NU cells once round (four sides), NV rows outward, each 0.87% further than the last. src/ring.js reads it.
Heights are stored as a 9/7 wavelet (Cohen, Daubechies, Feauveau 1992, the one JPEG 2000 uses) of height divided by distance."""
import sys, os, json, math, zlib, struct, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); sys.path.insert(0, HERE)
import dem; from dem import grid, lonlat, CACHE
import rasterio, hashlib
from rasterio.windows import Window
from rasterio.enums import Resampling
from scipy.ndimage import median_filter
NU, NV, C0, C1, Q, LV = 2048, 384, 3500., 98304., 7e-4, 6; MN, MC = 512, 16  # the last two: cover on a plain grid, 16 m cells, out to 4 km
A = [-1.586134342059924, -.052980118572961, .882911075530934, .443506852043971]; K = 1.230174104914001

def place(u, c):  # u from 0 to 4 once round the square: behind (left to right), right, down the hill (right to left), left
    s = np.floor(u).astype(int) % 4; t = (u - np.floor(u)) * 2 - 1; return np.select([s == 0, s == 1, s == 2, s == 3], [t * c, c, -t * c, -c]), np.select([s == 0, s == 1, s == 2, s == 3], [c, -t * c, -c, t * c])
def turn(b, x, z): a = math.radians(b); return math.cos(a) * x - math.sin(a) * z, -math.sin(a) * x - math.cos(a) * z  # metres east, north

def lift(a, per):
    e, o = a[0::2].copy(), a[1::2].copy(); nx = lambda q: np.roll(q, -1, 0) if per else np.concatenate([q[1:], q[-1:]]); pv = lambda q: np.roll(q, 1, 0) if per else np.concatenate([q[:1], q[:-1]])
    o += A[0] * (e + nx(e)); e += A[1] * (o + pv(o)); o += A[2] * (e + nx(e)); e += A[3] * (o + pv(o)); return e * K, o / K
def split(a): L, H = lift(a, False); ll, lh = [q.T for q in lift(L.T, True)]; hl, hh = [q.T for q in lift(H.T, True)]; return ll, lh, hl, hh

def land(lo, la, res):  # class of the ground at each point: 10 trees, 20 bushes, 30 grass, 40 fields, 50 houses, 60 bare, 70 snow and ice, 80 water, 90 bog, 100 moss
    out = np.zeros(lo.shape, np.uint8); step = max(1, int(res / 10))
    for a in range(int(math.floor(la.min() / 3) * 3), int(math.floor(la.max() / 3) * 3) + 1, 3):
        for o in range(int(math.floor(lo.min() / 3) * 3), int(math.floor(lo.max() / 3) * 3) + 1, 3):
            m = (la >= a) & (la < a + 3) & (lo >= o) & (lo < o + 3)
            if not m.any(): continue
            n = f"{'N' if a >= 0 else 'S'}{abs(a):02d}{'E' if o >= 0 else 'W'}{abs(o):03d}"; u = f'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{n}_Map.tif'; b = (lo[m].min() - .001, la[m].min() - .001, lo[m].max() + .001, la[m].max() + .001)
            f = os.path.join(CACHE, 'wc' + hashlib.sha1(f'{u}{[round(q, 4) for q in b]}{step}'.encode()).hexdigest()[:18] + '.npz')
            if os.path.exists(f) and os.path.getsize(f) < 300: os.remove(f)  # left over from a run that was cut off
            if not os.path.exists(f):
                try:
                    with rasterio.open(u) as d:
                        c0, r1 = ~d.transform * (b[0], b[1]); c1, r0 = ~d.transform * (b[2], b[3]); r0, r1 = max(0, int(r0)), min(d.height, int(r1) + 1); c0, c1 = max(0, int(c0)), min(d.width, int(c1) + 1); w = Window(c0, r0, c1 - c0, r1 - r0); sh = (max(1, (r1 - r0) // step), max(1, (c1 - c0) // step))
                        r = d.read(1, window=w, out_shape=sh, resampling=Resampling.nearest); tf = d.window_transform(w) * rasterio.Affine.scale((c1 - c0) / sh[1], (r1 - r0) / sh[0])
                    np.savez_compressed(f, a=r, tf=np.array(tf[:6]))
                except rasterio.errors.RasterioIOError as e:
                    if not any(q in str(e) for q in ('404', '403', 'not recognized', 'does not exist')): raise
                    np.savez(f, a=np.full((1, 1), 70 if a < -60 else 80, np.uint8), tf=np.array([3., 0, o, 0, -3., a + 3]))  # no sheet: open sea
            z = np.load(f); r = z['a']; c, q = ~rasterio.Affine(*z['tf']) * (lo[m], la[m]); out[m] = r[np.clip(q.astype(int), 0, r.shape[0] - 1), np.clip(c.astype(int), 0, r.shape[1] - 1)]
    return out

def cover(P, x, z, size, res, n):  # how much of each cell is wooded, in thirds, and what the rest is: 0 meadow, 1 bare rock, 2 glacier, 3 water, 4 houses
    T = np.zeros(x.shape, np.float32); V = np.zeros((5,) + x.shape, np.float32)
    for j in range(n):
        for i in range(n):
            e, no = turn(P['bearing'], x + ((i + .5) / n - .5) * size[0], z + ((j + .5) / n - .5) * size[1]); lo, la = lonlat(P['lat'], P['lon'], e, no); k = land(lo, la, res); T += k == 10
            for q, s in enumerate(((20, 30, 40, 90, 100), (60,), (70,), (80, 0), (50,))): V[q] += np.isin(k, s)
    w = (V[3] > 0) & (np.maximum(np.abs(x), np.abs(z)) < 16000)
    if w.any():  # water lies level. What the map calls water on rough ground is a glacier under rubble with its ponds, or shade
        e, no = turn(P['bearing'], x[w], z[w]); d = np.array([(0, 0), (45, 0), (-45, 0), (0, 45), (0, -45)]); q = np.nan_to_num(grid(['cop30'], P['lat'], P['lon'], e + d[:, :1], no + d[:, 1:], 30)); i = np.flatnonzero(w)[np.ptp(q, 0) > 3]; V[1].ravel()[i] += V[3].ravel()[i]; V[3].ravel()[i] = 0
    t = np.round(T / n / n * 3).astype(np.uint8); k = V.argmax(0).astype(np.uint8)
    for j in range(k.shape[0]): i = np.maximum.accumulate(np.where(t[j] < 3, np.arange(k.shape[1]), 0)); k[j] = k[j][i]  # nobody sees the ground under a closed wood: what lies beside it packs better
    return t, median_filter(k, (1, 3))
def pack(t, k): return (t[:, 0::4] | t[:, 1::4] << 2 | t[:, 2::4] << 4 | t[:, 3::4] << 6).tobytes() + k.tobytes()

def png(f, b):  # bytes as a grey picture, packed with nothing but deflate
    W = 2048; b = b + bytes(-len(b) % W); r = b''.join(b'\0' + b[i:i + W] for i in range(0, len(b), W)); ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d)); open(f, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', W, len(b) // W, 8, 0, 0, 0, 0)) + ch(b'IDAT', zlib.compress(r, 9)) + ch(b'IEND', b''))

def spot(id, root): O = os.path.join(root, 'assets', 'dem'); f = f'{O}/{id}.json'; return json.load(open(f)) if os.path.exists(f) else json.load(open(f'{O}/meta.json'))[id]
def current(f, P):  # does the file belong to this very spot?
    if not os.path.exists(f): return False
    b = data(f); return b[:4] == b'RING' and np.allclose(struct.unpack('<ddd', b[36:60]), (P['lat'], P['lon'], P['bearing']), atol=1e-4)
def data(f):  # the bytes of such a picture
    b = open(f, 'rb').read(); o, z, W = 8, b'', 0
    while o < len(b):
        n, t = struct.unpack('>I4s', b[o:o + 8]); d = b[o + 8:o + 8 + n]; o += 12 + n
        if t == b'IHDR': W = struct.unpack('>I', d[:4])[0]
        if t == b'IDAT': z += d
    r = zlib.decompress(z); return b''.join(r[i + 1:i + 1 + W] for i in range(0, len(r), W + 1))
def bake(id, root=ROOT):
    O = os.path.join(ROOT, 'assets', 'dem'); P = spot(id, root)
    if current(f'{O}/{id}_ring.png', P): return print(f'{id}: is up to date')
    u = (np.arange(NU) + .5) / NU * 4; c = C0 * (C1 / C0) ** ((np.arange(NV) + .5) / NV); U, C = np.meshgrid(u, c); x, z = place(U, C); e, n = turn(P['bearing'], x, z); h = np.zeros(x.shape); w = np.zeros((2,) + x.shape, np.uint8)
    for lo, hi, res in ((0, 11000, 30), (11000, 30000, 60), (30000, 1e9, 150)):
        r = (c >= lo) & (c < hi); q = grid(['cop30', 'tiles'], P['lat'], P['lon'], e[r], n[r], res); q[~np.isfinite(q)] = 0; h[r] = q
    for lo, hi, res, k in ((0, 9000, 10, 3), (9000, 25000, 20, 4), (25000, 50000, 40, 4), (50000, 1e9, 80, 4)):
        r = (c >= lo) & (c < hi); s = C[r] * 8 / NU, C[r] * math.log(C1 / C0) / NV; w[:, r] = cover(P, x[r], z[r], (np.maximum(*s), np.maximum(*s)), res, k)
    g = (np.arange(MN) + .5 - MN / 2) * MC; X, Z = np.meshgrid(g, g); m = cover(P, X, Z, (MC, MC), 10, 3)
    if P['lat'] < -60: w[1] = np.where(h < 1, 3, 2)  # no map of the cover there: ice, and the sea
    a = h / c[:, None]; bands = []
    for l in range(LV): a, *d = split(a); k = max(.5 ** l, .25) * Q; bands.append([np.sign(b) * np.floor(np.abs(b) / (k * s) + .42) for b, s in zip(d, (1, 1, 1.4))])
    v = np.concatenate([b.ravel() for b in [np.round(a / (Q * .25))] + [b for d in bands[::-1] for b in d]]).astype(np.int64); y = np.where(v >= 0, v * 2, -v * 2 - 1); big = y[y >= 255]; assert big.size == 0 or big.max() < 2**32
    b = struct.pack('<4sIIIfffIIddd', b'RING', 1, NU, NV, C0, C1, Q, LV, big.size, P['lat'], P['lon'], P['bearing']) + big.astype('<u4').tobytes() + np.minimum(y, 255).astype(np.uint8).tobytes() + pack(*w) + pack(*m)
    f = f'{O}/{id}_ring.png'; png(f, b); t, k = w; print(f"{id}: {os.path.getsize(f) / 1e3:.0f} kB, heights {h.min():.0f} to {h.max():.0f} m, wooded {t.mean() / 3:.0%}, bare {(k == 1).mean():.0%}, glacier {(k == 2).mean():.0%}, water {(k == 3).mean():.0%}, houses {(k == 4).mean():.1%}; near: wooded {m[0].mean() / 3:.0%}", flush=True); return h, w, m
if __name__ == '__main__':
    a = sys.argv[1:]; root = ROOT
    if '--from' in a: i = a.index('--from'); root = a[i + 1]; del a[i:i + 2]
    D = os.path.join(root, 'assets', 'dem')
    if a == ['all']: a = sorted(set(json.load(open(f'{D}/meta.json'))) | {f[:-5] for f in os.listdir(D) if f.endswith('.json') and f not in ('meta.json', 'rings.json')})
    for id in a: bake(id, root)
    D = os.path.join(ROOT, 'assets', 'dem'); L = sorted(f[:-9] for f in os.listdir(D) if f.endswith('_ring.png')); open(f'{D}/rings.json', 'w', newline='').write(json.dumps(L) + '\n')
