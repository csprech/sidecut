"""Makes the files of the game out of what train.py has found: assets/matter/index.json, base.bin (networks, the 128 size and all smaller ones of every material: loaded at the start)
and one file for every eight by eight pages of each larger size, loaded when somebody sees them.  python tools/matter/pack.py"""
import json, zlib, pathlib, numpy as np
from maps import M, SRC
OUT = pathlib.Path(__file__).resolve().parents[2]/'assets'/'matter'; OUT.mkdir(parents=True, exist_ok=True); ORDER = [0, 2, 4, 6, 1, 3, 5, 7]
def squeeze(b): c = zlib.compressobj(9, zlib.DEFLATED, -15, 9); return c.compress(b) + c.flush()
def nibbles(g): # two channels in a byte, and all first bytes before all second ones: that packs better
    h, w, c = g.shape; b = g[..., 0::2] | g[..., 1::2] << 4; return b.transpose(2, 0, 1).copy()
def net(v): # as rows of 4 x 4 matrices, the way the shader multiplies, and the channels in the order in which it unpacks them
    o, at = [], 0; perm = np.concatenate([np.array(ORDER) + 8*i for i in range(5)] + [np.arange(40, 56)])
    for k, (a, b) in enumerate(((56, 48), (48, 48), (48, 8))):
        W = v[at:at + a*b].reshape(b, a); at += a*b; B = v[at:at + b]; at += b; W = W[:, perm] if k == 0 else W
        o += [W[4*j:4*j + 4, 4*i:4*i + 4].T.ravel() for j in range(b//4) for i in range(a//4)]; o.append(B)
    return np.concatenate(o).astype('<f2').tobytes()
def main():
    old = {p.name for p in OUT.iterdir()}; base, index, total = b'', dict(names=[], list=[]), 0; new = set()
    for n in M:
        z = np.load(SRC/'baked'/f'{n}.npz'); info = json.loads(str(z['info'])); e = dict(first=info['first'], metres=M[n]['metres'], relief=round(info['relief']*M[n]['metres']/M[n].get('scan', M[n]['metres']), 5), mean=[round(x, 4) for x in info['mean']], at={}, size=[0]*6, db=info['db'])
        def put(k, b):
            nonlocal base; e['at'][k] = [len(base), len(b)]; base += b
        for g in ('top', 'mid', 'low'): put('net ' + g, net(z[g + '.net']))
        for l in range(info['first'], 7):
            g = 'top' if l == info['first'] else 'mid' if l < 3 else 'low'; div = 2 if g == 'low' else 4; P = max(1, 64 >> l); C = max(1, P//8); q = P//C; hi, lo = nibbles(z[f'{g}.{l}hi']), nibbles(z[f'{g}.{l}lo']); mh, ml = (5, 3) if div == 2 else (3, 2); H, K = q*128//div, q*64//div
            for cy in range(C):
                for cx in range(C):
                    t = lambda a, s, m: a[:, np.arange(cy*s - m, cy*s + s + m) % a.shape[1]][:, :, np.arange(cx*s - m, cx*s + s + m) % a.shape[2]].tobytes(); b = t(hi, H, mh) + t(lo, K, ml)
                    if l == 6: put('128', b); continue
                    b = squeeze(b); f = f'{n}-{l}-{cx}{cy}.bin' if C <= 10 else f'{n}-{l}-{cx}-{cy}.bin'; new.add(f); (OUT/f).write_bytes(b); e['size'][l] += len(b); total += len(b)
        put('tail', z['tail'].tobytes()); index['names'].append(n); index['list'].append(e)
    b = squeeze(base); (OUT/'base.bin').write_bytes(b); (OUT/'index.json').write_text(json.dumps(index, separators=(',', ':')), newline='\n'); [(OUT/f).unlink() for f in old - new - {'base.bin', 'index.json'} if f.endswith('.bin')]
    print(f'base {len(b)/1e6:.2f} MB ({len(base)/1e6:.2f} unpacked), pages {total/1e6:.1f} MB in {len(new)} files')
if __name__ == '__main__': main()
