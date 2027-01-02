"""Fetches the scans the game's materials are made from: colour, normal, height, roughness and occlusion at 4K, two cliffs at 8K.
All of them are CC0 (polyhaven.com/license, docs.ambientcg.com/license). They go to tools/cache/matter, which git ignores: about 1.3 GB.
  python -I tools/matter/fetch.py [name ...]"""
import json, sys, io, pathlib, zipfile, urllib.request, concurrent.futures as cf
HERE = pathlib.Path(__file__).resolve().parent; OUT = HERE.parent/'cache'/'matter'; M = json.loads((HERE/'materials.json').read_text())
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'texture-fetch/1.0'}), timeout=600).read()
def one(n):
    m = M[n]; d = OUT/n; d.mkdir(parents=True, exist_ok=True); r = f"{m['res']}"; done = []
    if m['from'] == 'polyhaven':
        f = json.loads(get(f"https://api.polyhaven.com/files/{m['id']}"))
        for ours, theirs, kind in (('color', ('Diffuse', 'diff', 'col'), 'jpg'), ('normal', ('nor_gl',), 'jpg'), ('height', ('Displacement', 'disp'), 'png'), ('rough', ('Rough', 'rough'), 'jpg'), ('ao', ('AO', 'ao'), 'jpg')):
            p = d/f'{ours}.{kind}'; k = next((k for k in theirs if k in f), None)
            if p.exists() or not k: continue
            p.write_bytes(get(f[k][r + 'k'][kind]['url'])); done.append(ours)
    else:
        if (d/'color.png').exists(): return n, 'there'
        z = zipfile.ZipFile(io.BytesIO(get(f"https://ambientcg.com/get?file={m['id']}_{r}K-PNG.zip")))
        for e in z.namelist(): # only the five maps, under our own names: nothing else in the archive is unpacked
            for ours, theirs in (('color', '_Color.png'), ('normal', '_NormalGL.png'), ('height', '_Displacement.png'), ('rough', '_Roughness.png'), ('ao', '_AmbientOcclusion.png'), ('metal', '_Metalness.png')):
                if e.endswith(theirs): (d/f'{ours}.png').write_bytes(z.read(e)); done.append(ours)
    return n, ' '.join(done) or 'there'
if __name__ == '__main__':
    with cf.ThreadPoolExecutor(5) as ex:
        for f in cf.as_completed([ex.submit(one, n) for n in (sys.argv[1:] or M)]):
            try: print(*f.result(), flush=True)
            except Exception as e: print('FAILED', e, flush=True)
