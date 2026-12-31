"""Real survey elevation for a place on Earth, from open national data. grid(sources, lat, lon, E, N) gives heights in metres at points E metres east and N metres north of lat, lon.

Sources, finest first:
  swiss   swissALTI3D .5 m, Switzerland (c) swisstopo, open government data
  ign     RGE ALTI and LiDAR HD 1 m, France (c) IGN, Licence Ouverte 2.0
  norway  national height model 1 m (c) Kartverket, CC BY 4.0
  usgs    3DEP 1 m lidar, then the 10 m model, USA, public domain
  nz      LINZ 1 m lidar, then 8 m, New Zealand, CC BY 4.0
  canada  HRDEM mosaic, 1 m lidar where it was flown (c) Government of Canada (NRCan), Open Government Licence - Canada
  austria ALS DTM 1 m, Austria (c) BEV, CC BY 4.0
  tyrol   DTM 2.5 m, South Tyrol (c) Autonomous Province of Bolzano, CC0 1.0. There is a 0.5 m one too, but only in scattered valleys
  gsi     1 m, 5 m and 10 m models, Japan (c) Geospatial Information Authority of Japan
  arctic  ArcticDEM v4.1 2 m: everything north of 60 N, all of Alaska, Greenland and Kamchatka. Polar Geospatial Center, CC BY 4.0
  rema    REMA v2 2 m, Antarctica. Polar Geospatial Center, CC BY 4.0
  cop30   Copernicus GLO-30, 30 m, the whole world (c) DLR, Airbus, provided by the EU and ESA
  tiles   Terrain Tiles on AWS (Mapzen), 5 to 30 m, the whole world with sea beds
Files are kept in DEM_CACHE (default tools/cache/dem). Needs: pip install rasterio pyproj numpy scipy pillow
"""
import os, io, json, math, hashlib, urllib.request, urllib.parse
import numpy as np, rasterio
from rasterio.io import MemoryFile
from rasterio.warp import transform
from rasterio.enums import Resampling
from rasterio.windows import Window
from scipy.ndimage import map_coordinates, distance_transform_edt, binary_dilation

CACHE = os.environ.get('DEM_CACHE', os.path.join(os.path.dirname(__file__), '..', 'cache', 'dem')); os.makedirs(CACHE, exist_ok=True)
os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR'); os.environ.setdefault('GDAL_HTTP_MAX_RETRY', '4'); os.environ.setdefault('GDAL_HTTP_RETRY_DELAY', '1')
M = 111320.

def fetch(url, t=120):
    f = os.path.join(CACHE, hashlib.sha1(url.encode()).hexdigest()[:20])
    if not os.path.exists(f):
        for k in range(4):
            try: b = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=t).read(); break
            except urllib.error.HTTPError as e:
                if e.code in (403, 404): b = b''; break
                if k == 3: raise
            except Exception:
                if k == 3: raise
        with open(f + '.part', 'wb') as o: o.write(b)
        os.replace(f + '.part', f)
    return open(f, 'rb').read()

def lonlat(lat, lon, E, N): return lon + np.asarray(E) / (M * math.cos(math.radians(lat))), lat + np.asarray(N) / M

class Patch:  # a piece of a raster in its own projection
    def __init__(s, a, tf, crs): s.a, s.tf, s.crs = a, tf, crs
    def at(s, lo, la):
        x, y = transform('EPSG:4326', s.crs, lo.ravel(), la.ravel()); c, r = ~s.tf * (np.asarray(x), np.asarray(y)); q = [r - .5, c - .5]; bad = ~np.isfinite(s.a)
        if bad.all(): return np.full(lo.shape, np.nan)
        a = s.a if not bad.any() else s.a[tuple(distance_transform_edt(bad, return_distances=False, return_indices=True))]
        h = map_coordinates(a, q, order=3 if a.size < 9e7 else 1, mode='nearest', prefilter=a.size < 9e7); m = map_coordinates(bad.astype(np.float32), q, order=1, mode='nearest') > .4
        for i in (0, 1): m |= (q[i] < -.8) | (q[i] > s.a.shape[i] - .2)  # sheets lie edge to edge: half a cell further than the last centre still counts
        h[m] = np.nan; return h.reshape(lo.shape)

def box(crs, lo, la, pad):
    x, y = transform('EPSG:4326', crs, lo.ravel(), la.ravel()); return min(x) - pad, min(y) - pad, max(x) + pad, max(y) + pad

def clean(a, nod=None):
    a = a.astype(np.float32); a[(a < -1000) | (a > 9000)] = np.nan
    if nod is not None and np.isfinite(nod): a[a == nod] = np.nan
    return a

def cog(url, b, crs=None, step=1):  # part of a remote tiled tif. b in the file's own projection
    key = hashlib.sha1(f'{url}{[round(q, 4) for q in b]}{step}a'.encode()).hexdigest()[:20]; f = os.path.join(CACHE, key + '.npz')
    if os.path.exists(f): z = np.load(f, allow_pickle=False); return None if z['a'].size == 0 else Patch(z['a'], rasterio.Affine(*z['tf']), str(z['crs']))
    try:
        with rasterio.open(url) as d:
            c0, r1 = ~d.transform * (b[0], b[1]); c1, r0 = ~d.transform * (b[2], b[3]); r0, r1 = max(0, int(r0)), min(d.height, int(r1) + 1); c0, c1 = max(0, int(c0)), min(d.width, int(c1) + 1)
            if r1 - r0 < 2 or c1 - c0 < 2: a = None
            else: w = Window(c0, r0, c1 - c0, r1 - r0); sh = (max(1, (r1 - r0) // step), max(1, (c1 - c0) // step)); a = clean(d.read(1, window=w, out_shape=sh, resampling=Resampling.average if step > 1 else Resampling.nearest), d.nodata); tf = d.window_transform(w) * rasterio.Affine.scale((c1 - c0) / sh[1], (r1 - r0) / sh[0]); crs = d.crs.to_string()
    except rasterio.errors.RasterioIOError as e:
        if '404' in str(e) or 'not recognized' in str(e) or 'does not exist' in str(e) or '403' in str(e): a = None
        else: raise
    if a is None: np.savez(f, a=np.zeros(0), tf=np.zeros(6), crs=''); return None
    np.savez_compressed(f, a=a, tf=np.array(tf[:6]), crs=crs); return Patch(a, tf, crs)

def pgc(kind, crs, o, ver):
    def f(lo, la, res):
        x0, y0, x1, y1 = box(crs, lo, la, 60); out = []; H = 50000
        for ty in range(int((y0 + o) // H), int((y1 + o) // H) + 1):
            for tx in range(int((x0 + o) // H), int((x1 + o) // H) + 1):
                n = f'{ty // 2 + 1:02d}_{tx // 2 + 1:02d}'; u = f'https://pgc-opendata-dems.s3.us-west-2.amazonaws.com/{kind}/mosaics/{ver}/2m/{n}/{n}_{ty % 2 + 1}_{tx % 2 + 1}_2m_{ver}_dem.tif'; p = cog(u, (x0, y0, x1, y1), step=max(1, int(res / 2)))
                if p: out.append(p)
        return out
    return f

def swiss(lo, la, res):
    j = json.loads(fetch(f'https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items?bbox={lo.min():.5f},{la.min():.5f},{lo.max():.5f},{la.max():.5f}&limit=100')); best = {}
    for i in j['features']: _, y, t = i['id'].split('_'); best[t] = max(best.get(t, ('', None)), (y, i['id'])) if t in best else (y, i['id'])
    A = {i['id']: i['assets'] for i in j['features']}; out = []; q = '_0.5_' if res < 1.6 else '_2_'; b = box('EPSG:2056', lo, la, 40)
    for y, i in best.values():
        u = next(a['href'] for a in A[i].values() if a['href'].endswith('.tif') and q in a['href']); p = cog(u, b, step=max(1, int(res / (.5 if res < 1.6 else 2))))
        if p: out.append(p)
    return out

def wms(url, crs, make, lim=2000, rim=0):  # rim: cells next to a hole that the server has mixed with it and that are wrong
    def f(lo, la, res):
        r = max(1., res); x0, y0, x1, y1 = box(crs, lo, la, 20); x0, y0 = math.floor(x0 / r) * r, math.floor(y0 / r) * r; W, H = int((x1 - x0) / r) + 2, int((y1 - y0) / r) + 2; out = []
        for j in range(0, H, lim):
            for i in range(0, W, lim):
                w, h = min(lim, W - i) + 3, min(lim, H - j) + 3; b = fetch(url + urllib.parse.urlencode(make(x0 + i * r, y0 + j * r, x0 + (i + w) * r, y0 + (j + h) * r, w, h)))
                try:
                    with MemoryFile(b) as m, m.open() as d: a = clean(d.read(1), d.nodata); a = np.where(binary_dilation(~np.isfinite(a), iterations=rim), np.nan, a) if rim else a; out.append(Patch(a, rasterio.transform.from_bounds(x0 + i * r, y0 + j * r, x0 + (i + w) * r, y0 + (j + h) * r, a.shape[1], a.shape[0]), crs))
                except rasterio.errors.RasterioIOError: print('no data', b[:200])
        return out
    return f
norway = wms('https://wcs.geonorge.no/skwms1/wcs.hoyde-dtm-nhm-25833?', 'EPSG:25833', lambda a, b, c, d, w, h: {'service': 'WCS', 'version': '1.0.0', 'request': 'GetCoverage', 'coverage': 'nhm_dtm_topo_25833', 'crs': 'EPSG:25833', 'bbox': f'{a},{b},{c},{d}', 'width': w, 'height': h, 'format': 'GeoTIFF'})
_ign = lambda layer: wms('https://data.geopf.fr/wms-r/wms?', 'EPSG:2154', lambda a, b, c, d, w, h: {'SERVICE': 'WMS', 'VERSION': '1.3.0', 'REQUEST': 'GetMap', 'LAYERS': layer, 'STYLES': '', 'CRS': 'EPSG:2154', 'BBOX': f'{a},{b},{c},{d}', 'WIDTH': w, 'HEIGHT': h, 'FORMAT': 'image/geotiff'}, rim=4)
ign = _ign('IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93'); ign2 = _ign('ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES')

tyrol = wms('https://geoservices9.civis.bz.it/geoserver/ows?', 'EPSG:25832', lambda a, b, c, d, w, h: {'service': 'WCS', 'version': '1.0.0', 'request': 'GetCoverage', 'coverage': 'p_bz-Elevation:DigitalTerrainModel-2.5m', 'crs': 'EPSG:25832', 'bbox': f'{a},{b},{c},{d}', 'width': w, 'height': h, 'format': 'GeoTIFF', 'interpolation': 'bilinear'}, rim=2)

def tiled(url, dec):  # web map tiles
    def f(lo, la, res):
        from PIL import Image
        z = f.z if hasattr(f, 'z') else None; out = []
        for z in dec['z']:
            if 156543 * math.cos(math.radians(la.mean())) / 2**z < res * .45 and z != dec['z'][-1]: continue
            n = 2**z; tx = lambda q: int((q + 180) / 360 * n); ty = lambda q: int((1 - math.asinh(math.tan(math.radians(q))) / math.pi) / 2 * n); x0, x1, y0, y1 = tx(lo.min()) , tx(lo.max()), ty(la.max()), ty(la.min())
            if (x1 - x0 + 1) * (y1 - y0 + 1) > 900: continue
            a = np.full(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.nan, np.float32); got = False
            for y in range(y0, y1 + 1):
                for x in range(x0, x1 + 1):
                    b = fetch(url(z, x, y))
                    if b: a[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = dec['f'](np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(np.int64)); got = True
            if got: s = 2 * math.pi * 6378137 / n / 256; out.append(Patch(a, rasterio.Affine(s, 0, x0 * 256 * s - math.pi * 6378137, 0, -s, math.pi * 6378137 - y0 * 256 * s), 'EPSG:3857'))
        return out
    return f
def _gsi(v): v = v[..., 0] * 65536 + v[..., 1] * 256 + v[..., 2]; return np.where(v < 2**23, v * .01, np.where(v == 2**23, np.nan, (v - 2**24) * .01))
_g = lambda k, z: tiled(lambda z, x, y: f'https://cyberjapandata.gsi.go.jp/xyz/{k}_png/{z}/{x}/{y}.png', {'z': [z], 'f': _gsi})
def gsi(lo, la, res): return (_g('dem1a', 17)(lo, la, res) if res < 2.5 else []) + (_g('dem5a', 15)(lo, la, res) if res < 9 else []) + _g('dem', 14)(lo, la, res)
tiles = tiled(lambda z, x, y: f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', {'z': [15, 14, 13, 12, 11, 10, 9], 'f': lambda v: v[..., 0] * 256. + v[..., 1] + v[..., 2] / 256. - 32768})
def tilesOne(lo, la, res): return tiles(lo, la, res)[:1]

def usgs(lo, la, res):
    out = []
    if res < 9:
        j = json.loads(fetch(f'https://tnmaccess.nationalmap.gov/api/v1/products?datasets=Digital%20Elevation%20Model%20(DEM)%201%20meter&bbox={lo.min():.5f},{la.min():.5f},{lo.max():.5f},{la.max():.5f}&max=100') or b'{"items":[]}')
        for i in sorted(j.get('items', []), key=lambda i: i.get('publicationDate', ''), reverse=True):
            u = i['downloadURL']; z = u.split('/')[-1].split('_x')[0].split('_')[-1]; z = int(z) if z.isdigit() else int((lo.mean() + 180) // 6) + 1
            p = cog(u, box(f'EPSG:{26900 + z}', lo, la, 30), step=max(1, int(res)))
            if p: out.append(p)
    for a in range(int(math.floor(la.min())) + 1, int(math.floor(la.max())) + 2):
        for o in range(int(math.floor(-lo.max())) + 1, int(math.floor(-lo.min())) + 2):
            p = cog(f'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n{a:02d}w{o:03d}/USGS_13_n{a:02d}w{o:03d}.tif', (lo.min() - .002, la.min() - .002, lo.max() + .002, la.max() + .002), step=max(1, int(res / 10)))
            if p: out.append(p)
    return out

def nz(lo, la, res):  # sheets of 24 x 36 km, one file each. The 1 m model was cut in 5 x 5 pieces before, under other names
    b = box('EPSG:2193', lo, la, 30); L = [r for r in 'ABCDEFGHJKLMNPQRSTUVWXYZ']; rows = [a + c for a in 'ABC' for c in L]; k0 = rows.index('AS'); out = []
    for ty in range(int((6234000 - b[3]) // 36000), int((6234000 - b[1]) // 36000) + 1):
        for tx in range(int((b[0] - 988000) // 24000), int((b[2] - 988000) // 24000) + 1):
            p = cog(f'https://nz-elevation.s3.ap-southeast-2.amazonaws.com/new-zealand/new-zealand/dem_1m/2193/{rows[k0 + ty]}{tx:02d}.tiff', b, step=max(1, int(res)))
            if p: out.append(p)
    if not out: print('nz: no 1 m survey here, only the 8 m model made from contour lines')
    for ty in range(int((6234000 - b[3]) // 36000), int((6234000 - b[1]) // 36000) + 1):
        for tx in range(int((b[0] - 988000) // 24000), int((b[2] - 988000) // 24000) + 1):
            p = cog(f'https://nz-elevation.s3.ap-southeast-2.amazonaws.com/new-zealand/new-zealand-contour/dem_8m/2193/{rows[k0 + ty]}{tx:02d}.tiff', b, step=max(1, int(res / 8)))
            if p: out.append(p)
    return out

def canada(lo, la, res):
    j = json.loads(fetch(f'https://datacube.services.geo.ca/stac/api/collections/hrdem-mosaic-1m/items?bbox={lo.min():.5f},{la.min():.5f},{lo.max():.5f},{la.max():.5f}&limit=20') or b'{"features":[]}')
    return [p for p in (cog(i['assets']['dtm']['href'], box('EPSG:3979', lo, la, 30), step=max(1, int(res))) for i in j['features']) if p]

def austria(lo, la, res):  # sheets of 50 x 50 km in the European grid
    b = box('EPSG:3035', lo, la, 30); H = 50000; return [p for y in range(int(b[1] // H), int(b[3] // H) + 1) for x in range(int(b[0] // H), int(b[2] // H) + 1) if (p := cog(f'https://data.bev.gv.at/download/ALS/DTM/20230915/ALS_DTM_CRS3035RES50000mN{y * H}E{x * H}.tif', b, step=max(1, int(res))))]

def cop30(lo, la, res):
    out = []
    for a in range(math.floor(la.min()), math.floor(la.max()) + 1):
        for o in range(math.floor(lo.min()), math.floor(lo.max()) + 1):
            n = f"Copernicus_DSM_COG_10_{'N' if a >= 0 else 'S'}{abs(a):02d}_00_{'E' if o >= 0 else 'W'}{abs(o):03d}_00_DEM"; p = cog(f'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif', (lo.min() - .004, la.min() - .004, lo.max() + .004, la.max() + .004), step=max(1, int(res / 30)))
            if p: out.append(p)
    return out

SOURCES = {'swiss': swiss, 'austria': austria, 'tyrol': tyrol, 'ign': ign, 'ign2': ign2, 'norway': norway, 'usgs': usgs, 'nz': nz, 'gsi': gsi, 'canada': canada, 'arctic': pgc('arcticdem', 'EPSG:3413', 4000000, 'v4.1'), 'rema': pgc('rema', 'EPSG:3031', 3000000, 'v2.0'), 'cop30': cop30, 'tiles': tilesOne}

def grid(sources, lat, lon, E, N, res):
    """Heights at E, N (metres east and north of lat, lon), taking each source where the ones before have a hole. Seams are blended over 12 cells."""
    E, N = np.asarray(E, float), np.asarray(N, float); lo, la = lonlat(lat, lon, E, N); h = np.full(E.shape, np.nan)
    for s in sources:
        if np.isfinite(h).all(): break
        for p in SOURCES[s](lo, la, res):
            hole = ~np.isfinite(h)
            if not hole.any(): break
            v = p.at(lo, la); ok = np.isfinite(v); both = ok & ~hole
            if both.any() and (ok & hole).any() and h.ndim == 2:  # lift the filler so that it meets what is already there
                i = distance_transform_edt(~both, return_distances=False, return_indices=True); v = v + (h - v)[tuple(i)] * np.exp(-distance_transform_edt(hole) * res / 60.) * hole
            h = np.where(hole & ok, v, h)
    return h
