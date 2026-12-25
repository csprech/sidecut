"""Where the trees really stand: python tools/dem/trees.py <id> [look.png]   (after bake.py; USA only)
Reads the aerial photograph of the USGS (NAIP Plus: USDA and USGS, public domain, a metre or finer, summer, with near infrared), turns it into the field and marks the crowns of conifers: dark, and still bright in the infrared, which a shadow on rock is not.
Writes assets/dem/<id>_trees.png, 448 x 768 cells of 4 m around the middle of the field, how much of each cell lies under crowns (0 to 255), and "trees": 1 into assets/dem/<id>.json. The first row is the farthest down the hill, the first column the farthest left, as in the height fields."""
import sys, os, json, math, urllib.parse, numpy as np
from concurrent.futures import ThreadPoolExecutor
from rasterio.io import MemoryFile
from scipy.ndimage import map_coordinates, gaussian_filter, binary_opening
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from dem import fetch, lonlat
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); W, H, C, S = 448, 768, 4, 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage?'

def sheet(b, w, h):  # one piece of the photograph, in the square metres of web maps: any other shape and the server widens the box
    with MemoryFile(fetch(S + urllib.parse.urlencode({'bbox': ','.join(f'{v:.3f}' for v in b), 'bboxSR': 3857, 'imageSR': 3857, 'size': f'{w},{h}', 'format': 'tiff', 'bandIds': '0,1,2,3', 'pixelType': 'U8', 'f': 'image'}), 120)) as m, m.open() as r: return r.read().astype(np.float32)
def photo(J, x, z, N=900):  # red, green, blue, infrared at points of the field
    a = math.radians(J['bearing']); e, n = math.cos(a) * x - math.sin(a) * z, -math.sin(a) * x - math.cos(a) * z; lo, la = lonlat(J['lat'], J['lon'], e, n); R = 6378137.; X, Y = np.radians(lo) * R, np.log(np.tan(np.pi / 4 + np.radians(la) / 2)) * R; k = 1 / math.cos(math.radians(J['lat'])); x0, y1 = X.min() - 9, Y.max() + 9; w, h = int((X.max() - x0) / k) + 12, int((y1 - Y.min()) / k) + 12
    T = [(i, j) for j in range(0, h, N) for i in range(0, w, N)]; A = np.zeros((4, (h + N - 1) // N * N, (w + N - 1) // N * N), np.float32)
    with ThreadPoolExecutor(4) as p:
        for (i, j), q in zip(T, p.map(lambda t: sheet([x0 + t[0] * k, y1 - (t[1] + N) * k, x0 + (t[0] + N) * k, y1 - t[1] * k], N, N), T)): A[:, j:j + N, i:i + N] = q
    q = [(y1 - Y) / k - .5, (X - x0) / k - .5]; return np.stack([map_coordinates(v, q, order=1, mode='nearest') for v in A])

def crowns(P):  # 0 to 1 for every metre. Brush and grass are as green but shine in the infrared; the shadow of a cliff is dark in all four, and blue
    R, G, B, N = P; L = (R + G + B) / 3; up = lambda v, a, b: np.clip((v - a) / (b - a), 0, 1); v = (N - R) / (N + R + 1); near = gaussian_filter(L, 12); m = (1 - up(L, 72, 90)) * (1 - up(N, 138, 168)) * up(v, .04, .12) * up(G - B, -2, 3) * (1 - up(L - near, 0, 14))
    big = gaussian_filter((L < 62).astype(np.float32) * (v < .16), 6); m *= 1 - up(big, .72, .95); return m * binary_opening(m > .3, np.ones((2, 2)))

if __name__ == '__main__':
    id = sys.argv[1]; f = f'{ROOT}/assets/dem/{id}.json'; J = json.load(open(f)); X, Z = np.meshgrid(np.arange(W * C) + .5 - W * C / 2, np.arange(H * C) + .5 - H * C / 2); P = photo(J, X, Z); m = crowns(P); c = m.reshape(H, C, W, C).mean((1, 3)); q = np.round(np.clip(c, 0, 1) * 15).astype(np.uint8) * 17
    Image.fromarray(q).save(f'{ROOT}/assets/dem/{id}_trees.png', optimize=True); J['trees'] = 1; json.dump(J, open(f, 'w')); print(id, 'crowns over', f'{100 * c.mean():.0f}% of the ground,', os.path.getsize(f'{ROOT}/assets/dem/{id}_trees.png') // 1024, 'KB')
    if len(sys.argv) > 2: im = np.moveaxis(P[:3], 0, 2)[::-1, ::-1]; k = m[::-1, ::-1, None]; Image.fromarray(np.clip(np.concatenate([im, im * (1 - k) + k * np.array([255, 0, 200])], 1), 0, 255).astype(np.uint8)).resize((W * C, H * C // 2)).save(sys.argv[2])
