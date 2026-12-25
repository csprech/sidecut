"""The globe's files in assets/world/: coast, lakes and rivers as lines, land and relief as one grey picture.

Lines: Natural Earth 5.1, 1:10 million (naturalearthdata.com, public domain). Kept coarse far from every mountain in the game and fine near one: the way in from the globe always ends at one of them.
Relief: Terrain Tiles on AWS (Mapzen, credited in the README), level 4.

  python tools/world.py <cache folder> [pictures only: relief|lines]

Needs: pip install numpy scipy pillow. Run it again when a new mountain lies far from all the others. Files are fetched once into the cache folder.
"""
import sys, os, json, math, urllib.request
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); OUT = os.path.join(ROOT, 'assets', 'world'); CACHE = os.path.abspath(sys.argv[1]); WHAT = sys.argv[2] if len(sys.argv) > 2 else 'all'
os.makedirs(OUT, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/'
# where a mountain is, roughly, until its own file in assets/dem says it exactly
ABOUT = dict(haines=(59.36, -135.77), corbets=(43.59, -110.87), palisades=(39.19, -120.26), timberline=(45.35, -121.71), meadows=(45.34, -121.67), portillo=(-32.83, -70.12), verbier=(46.08, 7.30), chamonix=(45.88, 6.89), lofoten=(68.2, 14.0), iceland=(66.0, -18.8), greenland=(65.6, -37.6), toubkal=(31.06, -7.91), kamchatka=(53.1, 158.6), annapurna=(28.6, 83.9), rishiri=(45.18, 141.24), aoraki=(-43.6, 170.14), antarctica=(-64.8, -62.9))

def get(name, url):
    f = os.path.join(CACHE, name)
    if not os.path.exists(f):
        os.makedirs(os.path.dirname(f), exist_ok=True); b = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=300).read()
        with open(f, 'wb') as o: o.write(b)
    return f

def spots():
    P = dict(ABOUT); D = os.path.join(ROOT, 'assets', 'dem')
    for k, v in json.load(open(os.path.join(D, 'meta.json'))).items(): P[k] = (v['lat'], v['lon'])
    for f in os.listdir(D):
        if f.endswith('.json') and f != 'meta.json': v = json.load(open(os.path.join(D, f))); P[f[:-5]] = (v['lat'], v['lon'])
    return np.array(list(P.values()))

def xyz(la, lo): la, lo = np.radians(la), np.radians(lo); return np.stack([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)], -1)

def away(p, S):  # km from each point (lon, lat) to the nearest mountain
    v = xyz(p[:, 1], p[:, 0]); best = np.full(len(p), 9e9)
    for s in S: best = np.minimum(best, 6371 * np.arccos(np.clip(v @ s, -1, 1)))
    return best

def thin(p, tol):  # Douglas and Peucker 1973, with a tolerance that differs from point to point (km)
    n = len(p); keep = np.zeros(n, bool); keep[0] = keep[-1] = True; st = [(0, n - 1)]
    if np.allclose(p[0], p[-1]) and n > 4: m = int(np.argmax(((p - p[0]) ** 2).sum(1))); keep[m] = True; st = [(0, m), (m, n - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        k = math.cos(math.radians(p[a, 1])) * 111.2; q = (p[a + 1:b] - p[a]) * (k, 111.2); e = (p[b] - p[a]) * (k, 111.2); L = (e @ e) or 1e-9; t = np.clip(q @ e / L, 0, 1); d = np.hypot(*(q - t[:, None] * e).T) / tol[a + 1:b]; i = int(np.argmax(d))
        if d[i] > 1: c = a + 1 + i; keep[c] = True; st += [(a, c), (c, b)]
    return keep

def pack(p):  # whole thousandths of a degree, each as the step from the last, five bits to a letter
    q = np.round(p * 1000).astype(int); d = np.diff(np.vstack([[0, 0], q]), axis=0); s = []
    for v in d.ravel():
        v = int(v); v = ~(v << 1) if v < 0 else v << 1
        while v >= 32: s.append(chr((32 | (v & 31)) + 63)); v >>= 5
        s.append(chr(v + 63))
    return ''.join(s)

def lines(name, S, k, lo, hi, reach=9e9, least=3):
    G = json.load(open(get(name + '.geojson', NE + name + '.geojson'), encoding='utf-8')); out, n = [], 0
    for f in G['features']:
        g = f['geometry']
        if not g: continue
        C = g['coordinates']; L = [C] if g['type'] == 'LineString' else C if g['type'] in ('MultiLineString', 'Polygon') else [r for q in C for r in q]
        for p in L:
            p = np.array(p, float)[:, :2]; d = away(p, S)
            if d.min() > reach: continue
            tol = np.clip(d * k, lo, hi)
            runs = [(0, len(p))]
            if reach < 9e8: e = np.flatnonzero(np.diff(np.r_[0, (d < reach).astype(int), 0])); runs = list(zip(e[::2], e[1::2]))  # keep only the parts near a mountain
            for i, j in runs: n += one(p[i:j], tol[i:j], least, out)
    print(name, len(out), 'lines', n, 'points', sum(map(len, out)) // 1024, 'KB'); return ' '.join(out)

def one(p, tol, least, out):
    if len(p) < 2: return 0
    c = math.cos(math.radians(p[:, 1].mean())); size = np.hypot(np.ptp(p[:, 0]) * c, np.ptp(p[:, 1])) * 111.2
    if size < least * tol.min(): return 0
    q = p[thin(p, tol)]; q = q[np.r_[True, np.abs(np.diff(np.round(q * 1000), axis=0)).sum(1) > 0]]
    if len(q) > 1: out.append(pack(q))
    return len(q)

def relief():
    """relief.webp: heights, as the root of the height so that hills show beside the Himalaya. shore.png: distance to the nearest shore, 2 km a step, 128 on the shore, more on land."""
    N = 16; H = np.zeros((N * 256, N * 256), np.float32)
    for x in range(N):
        for y in range(N): a = np.asarray(Image.open(get(f'tiles4/{x}_{y}.png', f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/4/{x}/{y}.png')).convert('RGB')).astype(np.float32); H[y * 256:y * 256 + 256, x * 256:x * 256 + 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    H = np.pad(np.maximum(H, 0), ((0, 0), (8, 8)), mode='wrap')
    def ll(W): la = 90 - (np.arange(W // 2) + .5) * 360 / W; lo = -180 + (np.arange(W) + .5) * 360 / W; return np.meshgrid(la, lo, indexing='ij')
    la, lo = ll(4096); m = np.radians(np.clip(la, -84.9, 84.9)); y = (1 - np.log(np.tan(m) + 1 / np.cos(m)) / math.pi) / 2 * 4096 - .5; x = (lo + 180) / 360 * 4096 + 7.5
    h = map_coordinates(gaussian_filter(H, .6), [y, x], order=1, mode='nearest'); k = np.clip((-la - 80) / 4.5, 0, 1); h = h * (1 - k) + 2800 * k  # no tiles at the pole: the ice there is flat
    Image.fromarray(np.clip(np.sqrt(h / 7000) * 255, 0, 255).astype(np.uint8)).save(os.path.join(OUT, 'relief.webp'), quality=82, method=6)
    G = json.load(open(get('ne_10m_land.geojson', NE + 'ne_10m_land.geojson'), encoding='utf-8')); W = 8192; im = Image.new('L', (W, W // 2)); d = ImageDraw.Draw(im); P = []
    for f in G['features']:
        g = f['geometry']
        for poly in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
            for k, r in enumerate(poly): r = np.array(r)[:, :2]; d.polygon([tuple(q) for q in np.stack([(r[:, 0] + 180) / 360 * W, (90 - r[:, 1]) / 180 * W / 2], 1)], fill=0 if k else 255); P.append(r[(np.abs(r[:, 0]) < 179.99) & (r[:, 1] > -89.9)])
    P = np.concatenate(P); la, lo = ll(2048); land = np.asarray(im.resize((2048, 1024), Image.BOX)) > 127; q, _ = cKDTree(xyz(P[:, 1], P[:, 0])).query(xyz(la, lo).reshape(-1, 3), workers=-1); km = 2 * 6371 * np.arcsin(np.clip(q / 2, 0, 1)).reshape(land.shape)
    Image.fromarray(np.clip(128 + np.where(land, km, -km) / 2, 0, 255).astype(np.uint8)).save(os.path.join(OUT, 'shore.png'), optimize=True)
    for f in ('relief.webp', 'shore.png'): print(f, os.path.getsize(os.path.join(OUT, f)) // 1024, 'KB')

if __name__ == '__main__':
    S = xyz(*spots().T)
    if WHAT in ('all', 'lines'):
        o = dict(note='Coast, lakes and rivers: Natural Earth 5.1, public domain. Written by tools/world.py: pairs of longitude and latitude in thousandths of a degree, packed as steps. coast: the whole world as the globe shows it. near: the same within 900 km of a mountain, much finer, for the way in.', coast=lines('ne_10m_coastline', S, 0, 5., 5.), near=lines('ne_10m_coastline', S, .003, .25, 5., 900), lakes=lines('ne_10m_lakes', S, .004, .25, 5., 420), rivers=lines('ne_10m_rivers_lake_centerlines', S, .005, .3, 5., 420))
        json.dump(o, open(os.path.join(OUT, 'lines.json'), 'w'), separators=(',', ':')); print('lines.json', os.path.getsize(os.path.join(OUT, 'lines.json')) // 1024, 'KB')
    if WHAT in ('all', 'relief'): relief()
