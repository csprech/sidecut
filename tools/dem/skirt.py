"""The ground beside the playable field: python tools/dem/skirt.py <id> ...
Writes assets/dem/<id>_skirt.png and its entry in <id>.json. bake.py calls it at its end; run it alone when only the skirt is missing. It reads the finished 8 m field and leaves it and the 1 m field as they are.

A belt of 384 m on all four sides of the field, one height every two metres: the same survey, the same winter as inside. What is stored is the difference to the 8 m field, nothing at the border of the field and nothing again at the outer edge of the belt,
so there is no seam anywhere, and one bend more in the picture is all that a place without the file loses. Beside it the depth of the snow. 896 x 1408 cells, the inner ones are empty."""
import sys, os, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bake; from bake import PW, PH, ROOT, sm, blur
from scipy.ndimage import map_coordinates
S, PAD = 384, 416
def skirt(id):
    P = bake.place(id); f = f'{ROOT}/assets/dem/{id}.json'; J = json.load(open(f, encoding='utf8')); P.update({k: J[k] for k in ('lat', 'lon', 'bearing')}); x, z, h, D, _ = bake.near(P, bake.level(P), PAD); m, _ = bake.load(id, 'mid')
    k = PAD - S; h, D, x, z = [a[k:-k, k:-k] for a in (h, D, x, z)]; two = lambda a: a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2).mean((1, 3)); h, D, x, z = two(blur(h, .7)), two(D), two(x), two(z)
    d = h - map_coordinates(m, [z / 8 + 511.5, x / 8 + 511.5], order=3, prefilter=False); out = np.maximum(np.abs(x) - PW / 2, np.abs(z) - PH / 2); w = sm(0, 46, out) * sm(S - 2, S - 90, out)
    raw = np.abs(d[out > 0]); d = np.clip(d, -40, 40) * w; D = np.where(out > -8, D, 0); D = np.where((out < 0) & (out > -8), np.maximum(D, .3), D)
    J['skirt'] = bake.save(f'{ROOT}/assets/dem/{id}_skirt.png', d, .005, D); json.dump(J, open(f, 'w', encoding='utf8', newline='\n')); print(f'{id}: skirt adds {np.percentile(raw, 50):.2f} m to the 8 m field, 99 of 100 below {np.percentile(raw, 99):.1f} m, bare rock {(D[out > 0] < .17).mean():.0%}')
if __name__ == '__main__': [skirt(i) for i in sys.argv[1:]]
