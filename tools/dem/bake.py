"""Bakes a place into the game: python tools/dem/bake.py <id> [look.png]
Reads tools/dem/places/<id>.json and writes assets/dem/<id>_play.png, _mid.png, _far.png and assets/dem/<id>.json.

{ "lat": 59.35, "lon": -135.75,   the middle of the playable field (x 0, z 0)
  "bearing": 215,                 compass direction of the way down (-Z in the game)
  "play": "arctic", "mid": "arctic,cop30", "far": "cop30,tiles",   sources, see dem.py
  "water": 0,                     height of the sea or lake, or null
  "shore": 1.1,                   optional, for the arctic and antarctic models: false lumps on the water go, and the land rises from it no steeper than this (rise per metre) in its first 25 m
  "snow": { "depth": 2.6, "stick": 57, "bury": 2.5, "wind": 235 } }
      depth  metres of settled snow on gentle ground
      stick  degrees: steeper than this, snow does not stay. About 50 in a dry inland climate, 55 in the Alps, 60 and more in coastal Alaska
      bury   metres: how wide a boulder may be and still vanish under the snow
      wind   where the storms come from: snow leaves the ridges on that side and gathers behind them
      fill   how much deeper it lies in sheltered spots than elsewhere (.32), most: up to this many times as deep (2.3), least: what the wind leaves on its bare sides, as a share (.12; about .5 where trees or valleys break it)
      cornice  how far the wind builds roofs over the lee edges, as a share of the usual 2 to 4 m (1)
      flute  0 to 1, how much steep faces grow spines and runnels. Left out it follows from `stick`: none up to 58, all of them from 66. spine: metres from one to the next (15), spineh: their height (4)
      bridge, ice  for glaciers, see glacier.py
      The snow itself is made in snow.py.
  "stand": true   trees stand where the 10 m land cover map has them (stand.py), not where a noise puts them
  "couloirs": [{ "pts": [[x, z], ...], "w": 30, "d": 12 }]   optional: couloirs that maps and photographs show but a 30 m model has smeared. A channel w metres wide is laid along the points, its walls stand d metres over its floor. In metres of the field, from the top down

play: 1024 x 2048 heights, one per metre, and the depth of the snow. mid: 1024 x 1024, 8 m. far: 512 x 512, 128 m. All of them hold metres above the sea.
How they are packed: see save() and field() in src/world.js. In Python read them with load(id), in Node with place(id) of test/lib.mjs."""
import sys, os, json, math, struct, zlib, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); sys.path.insert(0, HERE)
from dem import grid
import fast, snow, rock, glacier
from scipy.ndimage import gaussian_filter as blur, distance_transform_edt, map_coordinates, binary_dilation, binary_erosion, label, spline_filter
from PIL import Image
PW, PH, PAD = 1024, 2048, 128
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
def field(w, h, c): x = (np.arange(w) + .5 - w / 2) * c; z = (np.arange(h) + .5 - h / 2) * c; return np.meshgrid(x, z)
def turn(P, x, z): a = math.radians(P['bearing']); return math.cos(a) * x - math.sin(a) * z, -math.sin(a) * x - math.cos(a) * z  # metres east, north
def steep(h, c): gz, gx = np.gradient(h, c); return np.degrees(np.arctan(np.hypot(gx, gz)))
def rough(shape, c, size, seed):  # soft noise, about -1 to 1
    r = np.random.default_rng(seed); n = blur(r.standard_normal((int(shape[0] * c / size * 2) + 6, int(shape[1] * c / size * 2) + 6)), .8); y, x = np.meshgrid(np.arange(shape[0]) * c / size * 2 + 2, np.arange(shape[1]) * c / size * 2 + 2, indexing='ij'); return map_coordinates(n / n.std() * .5, [y, x], order=3)

def winter(g, c, P):
    """The snow of the wide field, where a cell is far bigger than a drift: deep on gentle ground, none on walls, more behind ridges than on their windy side."""
    o = {'depth': 2.4, 'stick': 55, 'bury': 2.5, 'wind': None, 'seed': 1, **(P.get('snow') or {})}; k = max(.6, o['bury'] / c)
    s = np.maximum(steep(blur(g, 1.2 / c), c), .6 * steep(g, c)); wide = steep(blur(g, 5 / c), c); n = rough(g.shape, c, 14, o['seed']) * 3 + rough(g.shape, c, 5, o['seed'] + 1) * 2
    hold = 1 - sm(34, o['stick'], .55 * s + .45 * wide + n * .6); hollow = blur(g, 14 / c) - g; D = o['depth'] * hold * np.clip(1 + o.get('fill', .32) * hollow, .25, o.get('most', 2.3))
    if o['wind'] is not None: a = math.radians(o['wind'] - P['bearing']); gz, gx = np.gradient(blur(g, 9 / c), c); D *= np.clip(1 + 1.1 * (gx * math.sin(a) - gz * math.cos(a)), .35, 1.9)  # (sin a, -cos a) points to where the storms come from: ground that rises that way lies behind the ridge
    top = g + D; flat = blur(top, k); keep = sm(o['stick'] - 4, o['stick'] + 6, s + n); top = flat * (1 - keep) + g * keep; D = np.maximum(0, top - g); D[D < .06] = 0; return g + D, D

def sea(h, P, x, z, c, res):  # the ground under water: shallow at the shore, deeper outside
    if P.get('water') is None: return h, None
    L = P['water']; e, n = turn(P, x, z); rim = None
    if L < 1:
        q = np.nan_to_num(grid(['cop30'], P['lat'], P['lon'], e[::4, ::4], n[::4, ::4], max(30, res))); q = map_coordinates(q, np.mgrid[:h.shape[0], :h.shape[1]] / 4., order=1, mode='nearest'); o = np.abs(q) < .3; w = (h < L + min(2, .25 + c * .02)) | o & (h < L + 6) | (distance_transform_edt(o) * c > 45)  # the arctic model has floes, waves and false slabs on the water, the 30 m model a flat sea
        w = specks(w, 60 if c < 4 else 24 if c < 60 else 3)
    else:  # a lake lies flat at its level. The valley below it is lower still and stays dry
        w = binary_dilation(binary_erosion(np.abs(h - L) < .6, iterations=2), iterations=3) & (h < L + 1.2); l, k = label(w); w = l == 1 + np.argmax(np.bincount(l.ravel())[1:]) if k and res < 100 else np.zeros_like(w); w &= w.sum() * c * c > 2e4 and float(np.std(h[w])) < .25  # a strip of hillside at the same height is no lake
        rim = binary_dilation(w, iterations=3)
    if not w.any(): return h, w
    return np.where(w, L - np.minimum(9, .07 * distance_transform_edt(w) * c + .3), np.maximum(h, L + .1) if rim is None else np.where(rim, np.maximum(h, L + .1), h)), w
def specks(w, n):  # without islands and puddles of less than n cells
    for v in (True, False): l, _ = label(w == v); s = np.bincount(l.ravel()); s[0] = n; w = np.where(s[l] < n, not v, w)
    return w

def shore(h, P, x, z, c):  # what stands in the water of the arctic and antarctic models but not in the 30 m model is ice, waves or a bad match of two pictures
    k = P.get('shore'); L = P.get('water')
    if not k or L is None: return h
    e, n = turn(P, x, z); q = np.nan_to_num(grid(['cop30'], P['lat'], P['lon'], e[::4, ::4], n[::4, ::4], max(30, c))); q = map_coordinates(q, np.mgrid[:h.shape[0], :h.shape[1]] / 4., order=1, mode='nearest'); o = np.abs(q) < .3
    if not o.any(): return h
    s = float(np.median(h[o])); w = o | (h < s + .5); from_ = distance_transform_edt(~w); w = from_ * c < 1.5 * c; back = distance_transform_edt(w); w = back * c > 1.5 * c; l, _ = label(~w); w |= np.bincount(l.ravel())[l] * c * c < 3000  # closes slits, drops islets
    d = distance_transform_edt(~w) * c; return np.where(w, L - .5, np.minimum(np.maximum(h - s + L, L + .3), L + .3 + k * d + 4 * np.maximum(0, d - 25)))

def couloirs(g, P, x, z, beds):
    """Known couloirs that the 30 m model smeared: the floor follows the ground along the line, always down (fall: at least this much, rise over run), the walls rise to both sides, and on the open side a rib holds it. beds: takes the floors, they are swept clean again after the rock has been made."""
    for q in P.get('couloirs') or []:
        p = np.array(q['pts'], float); w, d = q.get('w', 30), q.get('d', 12); l = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]); s = np.arange(0, l[-1], .5); X, Z = [blur(np.interp(s, l, p[:, k]), 20, mode='nearest') for k in (0, 1)]; i, j = np.round(X - x[0, 0]).astype(int), np.round(Z - z[0, 0]).astype(int)
        u = q.get('fall', 0) * s; y = np.minimum.accumulate(blur(map_coordinates(g, [Z - z[0, 0], X - x[0, 0]], order=1), 30, mode='nearest') + u) - u; m = np.ones(g.shape, bool); m[j, i] = False; S = np.zeros(g.shape, int); S[j, i] = np.arange(len(s)); D, (a, b) = distance_transform_edt(m, return_indices=True); k = S[a, b]; e = sm(0, 50, s[k]) * sm(0, 90, s[-1] - s[k]) * sm(w / 2 + 60, w / 2 + 22, D); W = w * (1 + .25 * rough(g.shape, 1, 70, 11))
        c = d * np.clip(.8 + .3 * rough(g.shape, 1, 34, 12) + .22 * rough(g.shape, 1, 11, 13), .2, 1.5); t = (D - W / 2) / 8; floor = blur(y[k], 3) - .55 * d; wall = c * sm(0, 1, t) * (1 - sm(1.15, 3.1, t) * .9); f = floor + .12 * d * np.minimum(1, 2 * D / W) ** 2 + wall
        g = g + (np.where(t > 0, np.maximum(f, g + .4 * wall), np.minimum(f, g + d * .2)) - g) * e; beds.append((f - wall, e * sm(W / 2 + 2, W / 2 - 5, D)))
    return g

def level(P):  # the arctic and antarctic models count from the ellipsoid, not from the sea
    x, z = field(48, 48, 160); e, n = turn(P, x, z); out = {}
    for s in ('arctic', 'rema'):
        if s in P['play'] + P['mid']: d = grid([s], P['lat'], P['lon'], e, n, 160) - grid(['cop30'], P['lat'], P['lon'], e, n, 160); out[s] = float(np.nanmedian(d)); print(s, 'lies', round(out[s], 1), 'm above sea level heights')
    return out

def heights(P, src, x, z, res, off):
    e, n = turn(P, x, z); L = src.split(','); h = None
    if L[0] in off:
        h = grid(L[:1], P['lat'], P['lon'], e, n, res) - off[L[0]]; bad = ~np.isfinite(h)
        if bad.any() and L[1:]:
            f = grid(L[1:], P['lat'], P['lon'], e, n, res)
            if bad.all(): return f
            i = distance_transform_edt(bad, return_distances=False, return_indices=True); h = np.where(bad, f + (h - f)[tuple(i)] * np.exp(-distance_transform_edt(bad) * res / 90), h)
    else: h = grid(L, P['lat'], P['lon'], e, n, res)
    bad = ~np.isfinite(h)
    if bad.any(): print('  holes filled:', round(float(bad.mean()) * 100, 2), '%'); h = h[tuple(distance_transform_edt(bad, return_distances=False, return_indices=True))]
    return h

def clean(g, P):
    """What the survey adds to the ground is taken away again. The arctic and antarctic models come from pairs of satellite pictures: blobs of a metre or two, 5 to 20 m wide, on every snow slope. Breaks in slope stay."""
    if P['play'].split(',')[0] in ('arctic', 'rema'): g = fast.calm(blur(g, 1.5), 1, 21, 25, 8, 3.)
    return g

DEEP = 16.  # snow: byte = DEEP * ln(1 + metres / .15). Fine where it is thin, coarse where it is deep
def fall(v, byte=False): p = np.pad(v, ((1, 0), (1, 0))); r = v - p[1:, :-1] - p[:-1, 1:] + p[:-1, :-1]; r = (r + 128 & 255) - 128 if byte else r; return np.where(r >= 0, 2 * r, -2 * r - 1)
def save(f, h, step, deep=None):
    """Every height as its difference to the plane through its three neighbours (left + above - above left), counted in steps, sign in the lowest bit. First the low byte of all cells, then the high byte, then the same for the snow, as the colours of a PNG in reading order. Small, and as fine as you like: a quarter of a centimetre for the play field."""
    at = float(h[0, 0]); v = fall(np.round((h - at) / step).astype(np.int64)); d = np.zeros_like(v)
    if v.max() > 65535: raise SystemExit(f'{f}: a step of {v.max() * step / 2:.0f} m from one cell to the next')
    if deep is not None: t = sm(.5, 2, deep); d = fall(np.round(DEEP * np.log1p((deep * (1 - t) + blur(deep, 1.5) * t) / .15)).astype(np.int64), True)
    a = np.concatenate([(v & 255).ravel(), (v >> 8).ravel(), d.ravel()]).astype(np.uint8).reshape(h.shape + (3,)); raw = np.zeros((h.shape[0], h.shape[1] * 3 + 1), np.uint8); raw[:, 1:] = a.reshape(h.shape[0], -1)
    part = lambda t, b: struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t + b)); open(f, 'wb').write(b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', h.shape[1], h.shape[0], 8, 2, 0, 0, 0)) + part(b'IDAT', zlib.compress(raw.tobytes(), 9)) + part(b'IEND', b''))
    print(' ', os.path.basename(f), round(os.path.getsize(f) / 1e6, 2), 'MB, step', round(step * 100, 2), 'cm'); return {'code': 2, 'at': at, 'scale': step}
def load(id, k='play'):
    """Heights in metres and depth of snow (metres, only for play) of a baked place, for tools."""
    m = json.load(open(f'{ROOT}/assets/dem/{id}.json'))[k]; a = np.asarray(Image.open(f'{ROOT}/assets/dem/{id}_{k}.png').convert('RGB')); H, W = a.shape[:2]
    if m.get('code') != 2: return m['min'] + (a[..., 0] * 256. + a[..., 1]) * m['scale'], a[..., 2] * .02
    b = a.reshape(3, H, W).astype(np.int64); up = lambda v: np.cumsum(np.cumsum((v >> 1) ^ -(v & 1), 0), 1); return m['at'] + up(b[0] + 256 * b[1]) * m['scale'], .15 * np.expm1((up(b[2]) & 255) / DEEP)

def near(P, off, pad):
    """Ground, water, snow and cornices at one metre for the playable field and `pad` metres round it."""
    x, z = field(PW + 2 * pad, PH + 2 * pad, 1); g, w = sea(shore(clean(heights(P, P['play'], x, z, 1, off), P), P, x, z, 1), P, x, z, 1, 1)
    beds = []; g = couloirs(g, P, x, z, beds)
    if P.get('rock') is not False and (P['play'].split(',')[0] in ('cop30', 'tiles') or P.get('rock')): g0 = rock.refine(g, P); g = np.where(w, g, g0) if w is not None else g0
    for f, q in beds: g = g + (f + .7 * np.tanh((g - f) * .4) - g) * q
    g = glacier.bridge(g, 1, P); h, D, lips = snow.winter(g, 1, P)
    for _, q in beds: d = np.maximum(D, 1.3 * q); h = h + d - D; D = d  # a couloir keeps its snow where the open face beside it is bare: what comes down from the walls lies in it
    if w is not None: h = np.where(w, g, h); D = np.where(w, 0, D)
    return x, z, h, D, lips

def place(id): return {'play': 'cop30', 'mid': 'cop30', 'far': 'cop30,tiles', 'water': None, **json.load(open(os.path.join(HERE, 'places', id + '.json'), encoding='utf8'))}

def bake(id, look=None):
    P = place(id); off = level(P); O = os.path.join(ROOT, 'assets', 'dem')
    x, z, h, D, lips = near(P, off, PAD)
    X, Z = field(1024, 1024, 8); m0 = shore(heights(P, P['mid'], X, Z, 8, off), P, X, Z, 8); m, mw = sea(m0, P, X, Z, 8, 8); ms, _ = winter(m, 8, P); m = np.where(mw, m, ms) if mw is not None else ms
    # the 8 m field takes over the detailed one where they overlap, so that no step shows at the border
    q = blur(h, 2.6); q = (q[3::8, 3::8] + q[3::8, 4::8] + q[4::8, 3::8] + q[4::8, 4::8]) / 4; r0, c0 = 512 - (PH + 2 * PAD) // 16, 512 - (PW + 2 * PAD) // 16; dif = np.zeros_like(m); dif[r0:r0 + q.shape[0], c0:c0 + q.shape[1]] = q - m[r0:r0 + q.shape[0], c0:c0 + q.shape[1]]; inn = np.zeros(m.shape, bool); inn[r0 + 2:r0 + q.shape[0] - 2, c0 + 2:c0 + q.shape[1] - 2] = True
    d, i = distance_transform_edt(~inn, return_indices=True); m = m + dif[tuple(i)] * np.exp(-d * 8 / 110); means = m.reshape(64, 16, 64, 16).mean((1, 3))
    # the game draws a B-spline, which rounds off every ridge. From these values it passes right through the heights (not at the shore: there the values themselves say what is water)
    dry = 1 if mw is None or not mw.any() else sm(2, 9, distance_transform_edt(~mw)); m = m + np.clip(spline_filter(m, order=3, mode='nearest') - m, -5, 5) * dry
    X, Z = field(512, 512, 128); f0 = heights(P, P['far'], X, Z, 128, off); f, fw = sea(f0, P, X, Z, 128, 128); r = slice(256 - 32, 256 + 32); f[r, r] = means; f = f if fw is not None else np.maximum(f, -5)  # the tiles hold the sea bed too
    e = np.minimum(PW / 2 - np.abs(x), PH / 2 - np.abs(z)); k = (e < 70) & (e > -1); s = map_coordinates(m, [z[k] / 8 + 511.5, x[k] / 8 + 511.5], order=3, prefilter=False); h[k] = s + (h[k] - s) * sm(0, 70, e[k])  # and the fine shapes fade out toward the border
    h, D = h[PAD:-PAD, PAD:-PAD], D[PAD:-PAD, PAD:-PAD]; J = {'lat': P['lat'], 'lon': P['lon'], 'bearing': P['bearing'], 'water': P['water'], 'play': save(f'{O}/{id}_play.png', h, .0025, D), 'mid': save(f'{O}/{id}_mid.png', m, .02), 'far': save(f'{O}/{id}_far.png', f, .5), 'cornices': [q for q in lips if all(abs(a) < 506 and abs(b) < 1018 for a, _, b in q['pts'])]}
    if P.get('stand'): from stand import stand; J['stand'] = stand(P)
    json.dump(J, open(f'{O}/{id}.json', 'w', encoding='utf8', newline='\n'))
    s = steep(blur(h, 1), 1); print(f'{id}: {h.max():.0f} to {h.min():.0f} m, steeper than 35: {(s > 35).mean():.0%}, 45: {(s > 45).mean():.0%}, bare rock: {(D < .17).mean():.0%}, deepest snow {D.max():.1f} m, cornices: {len(J["cornices"])}')
    line = [round(float(np.median(h[j, 502:522]))) for j in np.clip(np.arange(1000, -1001, -100) + 1024, 0, 2047)]; print('middle line, z 1000 to -1000:', *line)
    if look:
        from view import picture
        im = np.asarray(picture(h, 1, dirs=1)).copy(); R = D < .17; im[R] = (im[R] * .35 + np.array([70, 40, 30])).astype(np.uint8); Image.fromarray(im).save(look)
if __name__ == '__main__': bake(*sys.argv[1:3]); import skirt; skirt.skirt(sys.argv[1])
