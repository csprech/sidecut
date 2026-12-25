"""Where trees really stand in the playable field: python tools/dem/stand.py <id>
Writes "stand" into assets/dem/<id>.json: 128 x 256 cells of 8 m, two bits each, how many thirds of the cell are wooded, from the 10 m land cover map that ring.py reads
((c) ESA WorldCover project 2021, contains modified Copernicus Sentinel data (2021) processed by the ESA WorldCover consortium, CC BY 4.0).
The game then plants its trees there and nowhere else (src/woods.js), instead of making up clearings. bake.py calls this by itself for places with "stand": true in tools/dem/places/<id>.json."""
import sys, os, json, base64, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from ring import cover, spot, ROOT
def stand(P):
    x, z = np.meshgrid((np.arange(128) + .5) * 8 - 512, (np.arange(256) + .5) * 8 - 1024); t, _ = cover(P, x, z, (8, 8), 10, 4); t = t.ravel()
    print('  wooded:', f'{(t > 1).mean():.0%} of the field'); return base64.b64encode((t[0::4] | t[1::4] << 2 | t[2::4] << 4 | t[3::4] << 6).astype(np.uint8).tobytes()).decode()
if __name__ == '__main__': f = os.path.join(ROOT, 'assets', 'dem', sys.argv[1] + '.json'); J = json.load(open(f)); J['stand'] = stand(J); json.dump(J, open(f, 'w', encoding='utf8', newline='\n'))
