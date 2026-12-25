"""Looks for good faces: python tools/dem/find.py out.png <sources> <lat> <lon> [half width m, 3000] [steepness of the upper part in degrees, 42] [how many, 8]
Tries every spot and direction for a field of 1 x 2 km: a ridge at the top, a sustained steep face, a run-out at the bottom, little side slope. Prints lat, lon and bearing for tools/dem/places/<id>.json and draws the fields on a relief map (north up, colours as in view.py; the bright short edge is the top)."""
import sys, os, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from dem import grid, M; from view import picture
from scipy.ndimage import map_coordinates, gaussian_filter
from PIL import ImageDraw
out, src, lat, lon = sys.argv[1], sys.argv[2].split(','), float(sys.argv[3]), float(sys.argv[4]); W = float(sys.argv[5]) if len(sys.argv) > 5 else 3000; want = math.tan(math.radians(float(sys.argv[6]) if len(sys.argv) > 6 else 42)); many = int(sys.argv[7]) if len(sys.argv) > 7 else 8
R = W + 1300; c = max(6, R / 500); n = int(2 * R / c); e = (np.arange(n) + .5) * c - R; E, N = np.meshgrid(e, -e); h = grid(src, lat, lon, E, N, c); h = np.where(np.isfinite(h), h, np.nanmedian(h)); g = gaussian_filter(h, 12 / c)
at = lambda x, y: map_coordinates(g, [(R - y) / c - .5, (x + R) / c - .5], order=1, mode='nearest')
s = np.arange(-1000, 1001, 50.); u = np.array([-260., -130, 0, 130, 260]); cx, cy = [a.ravel() for a in np.meshgrid(np.arange(-W, W + 1, 100), np.arange(-W, W + 1, 100))]; res = []
for b in range(0, 360, 10):
    a = math.radians(b); dx, dy = math.sin(a), math.cos(a); X = cx[:, None, None] + dx * s[None, :, None] + dy * u[None, None, :]; Y = cy[:, None, None] + dy * s[None, :, None] - dx * u[None, None, :]; H = at(X, Y); d = -np.diff(H, axis=1) / 50.; top, mid, low = d[:, 1:18].mean((1, 2)), d[:, 18:29].mean((1, 2)), d[:, 32:].mean((1, 2)); drop = H[:, 0].mean(1) - H[:, -1].mean(1)
    rise = np.clip(.12 - d[:, :30], 0, 1).mean((1, 2)); side = np.abs(H[:, :, -1] - H[:, :, 0]).mean(1) / 520.; behind = at(cx - dx * 1120, cy - dy * 1120) - H[:, 0, 2]; ribs = np.abs(H[:, 4:22, 1:-1] * 2 - H[:, 4:22, :-2] - H[:, 4:22, 2:]).mean((1, 2)) / 130.
    q = 3 * np.abs(top - want) + 1.2 * np.abs(mid - want * .75) + 2 * np.clip(low - .35, 0, 2) + 7 * rise + 1.6 * side + np.clip(behind / 60., 0, 2) * .8 - .8 * np.clip(ribs, 0, .5) + (drop < 350) * 2
    for i in np.argsort(q)[:60]: res.append((float(q[i]), float(cx[i]), float(cy[i]), b, float(drop[i]), math.degrees(math.atan(top[i])), math.degrees(math.atan(low[i]))))
res.sort(); keep = []
for r in res:
    if all(math.hypot(r[1] - k[1], r[2] - k[2]) > 700 or abs((r[3] - k[3] + 180) % 360 - 180) > 60 and math.hypot(r[1] - k[1], r[2] - k[2]) > 300 for k in keep): keep.append(r)
    if len(keep) >= many: break
im = picture(h, c); d = ImageDraw.Draw(im); P = lambda x, y: ((x + R) / c, (R - y) / c)
for i, (q, x, y, b, drop, t, l) in enumerate(keep):
    a = math.radians(b); dx, dy = math.sin(a), math.cos(a); C = [P(x + dx * f + dy * k, y + dy * f - dx * k) for f, k in [(-1024, -512), (-1024, 512), (1024, 512), (1024, -512)]]; d.line(C + C[:1], fill=(0, 90, 255), width=2); d.line(C[:2], fill=(0, 255, 255), width=4); d.text(P(x, y), str(i + 1), fill=(255, 0, 0))
    print(f'{i + 1}: score {q:.2f}  "lat": {lat + y / M:.5f}, "lon": {lon + x / (M * math.cos(math.radians(lat))):.5f}, "bearing": {b}   drop {drop:.0f} m, upper part {t:.0f} deg, foot {l:.0f} deg')
im.save(out)
