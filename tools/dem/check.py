"""Measures baked places: python tools/dem/check.py [id ...] [--root folder] [--quick]
Without ids it takes every place in assets/dem. --quick leaves out the comparison with an independent model, which needs the net or DEM_CACHE. Ends with 1 if something is out of bounds.

seam 1|8     Along the border the game goes over from the 1 m field to the 8 m field within 38 m (terrain.build and terrain.ground). What the two differ there, 18 m from the border, turns into slope that is not on the mountain (degrees, 95 % of the border and the worst spot).
seam 8|128   The same between 3400 and 4000 m from the middle.
noise        Waves shorter than 6 m on snow of less than 35 degrees that lies more than half a metre deep, spread in cm: a real snow surface has 2 to 5, a surface model with noise 20 and more. For the 8 m field: waves shorter than 40 m on slopes under 20 degrees.
rounding     How far a height can be off through its steps, as tilt of the ground between two neighbours (degrees). More than .3 shows as terraces when the sun is low.
sea          Places by the sea: highest water cell above the level, and land that lies under it.
fit          The baked ground laid over a model it was not made from: how far it has to be moved to fit best (metres), how much higher it lies (metres), its relief against the other one's (1 is right), and how well the slopes agree as it is and, for comparison, in the best wrong position (turned by a quarter, half, three quarters, or mirrored)."""
import sys, os, json, math, glob, numpy as np
from scipy.ndimage import gaussian_filter as blur, map_coordinates
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
arg = sys.argv[1:]; root = arg[arg.index('--root') + 1] if '--root' in arg else os.path.join(HERE, '..', '..'); quick = '--quick' in arg; ids = [a for i, a in enumerate(arg) if not a.startswith('--') and (i == 0 or arg[i - 1] != '--root')]
D = os.path.join(root, 'assets', 'dem'); old = json.load(open(os.path.join(D, 'meta.json'), encoding='utf8'))
from PIL import Image
deg = lambda s: np.degrees(np.arctan(s))
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def load(id, k):
    f = f'{D}/{id}.json'; J = json.load(open(f, encoding='utf8')) if os.path.exists(f) else old[id]
    if k not in J: return None
    m = J[k]; a = np.asarray(Image.open(f'{D}/{id}_{k}.png').convert('RGB')); H, W = a.shape[:2]
    if m.get('code') != 2: return m['min'] + (a[..., 0] * 256. + a[..., 1]) * m['scale'], (a[..., 2] * .02 if k == 'play' else None), m['scale']
    b = a.reshape(3, H, W).astype(np.int64); up = lambda v: np.cumsum(np.cumsum((v >> 1) ^ -(v & 1), 0), 1); return m['at'] + up(b[0] + 256 * b[1]) * m['scale'], .15 * np.expm1((up(b[2]) & 255) / 16.), m['scale']
def at(a, c, x, z):  # as the game reads it: cubic B-spline through cell middles, which rounds off a little
    return map_coordinates(a, [np.asarray(z) / c + a.shape[0] / 2 - .5, np.asarray(x) / c + a.shape[1] / 2 - .5], order=3, prefilter=False, mode='nearest')
def border(half_x, half_z, e, step):  # points along a rectangle, e metres inside of it
    X, Z = half_x - e, half_z - e; x = np.arange(-X, X, step); z = np.arange(-Z, Z, step); return np.concatenate([x, x, 0 * z - X, 0 * z + X]), np.concatenate([0 * x - Z, 0 * x + Z, z, z])

def fit(id, J, h, c, half_x, half_z, step, names):
    """Compares slopes on a net of `step` metres with the first source of `names` that covers the place."""
    from dem import grid
    nx, nz = int(half_x / step), int(half_z / step); x, z = np.meshgrid((np.arange(2 * nx) + .5 - nx) * step, (np.arange(2 * nz) + .5 - nz) * step); b = math.radians(J['bearing']); ref = None
    for n in names:
        try: ref = grid([n], J['lat'], J['lon'], math.cos(b) * x - math.sin(b) * z, -math.sin(b) * x - math.cos(b) * z, step)
        except Exception as e: print('   ', n, e); continue
        if np.isfinite(ref).mean() > .9: break
        ref = None
    if ref is None: return None
    ref = np.where(np.isfinite(ref), ref, np.nanmedian(ref)); own = at(blur(h, step / c * .5), c, x, z); s = lambda a: np.stack(np.gradient(blur(a, 1.2), step))
    A, B = s(own), s(ref); cor = lambda P, Q: float(np.sum(P * Q) / math.sqrt(np.sum(P * P) * np.sum(Q * Q))); R = 5; C = np.full((2 * R + 1,) * 2, -1.)
    for j in range(-R, R + 1):
        for i in range(-R, R + 1): C[j + R, i + R] = cor(A[:, R:-R, R:-R], B[:, R + j:B.shape[1] - R + j, R + i:B.shape[2] - R + i])
    j, i = np.unravel_index(np.argmax(C), C.shape); par = lambda a, b_, c_: 0 if a + c_ - 2 * b_ == 0 else .5 * (a - c_) / (a + c_ - 2 * b_); dj = par(C[j - 1, i], C[j, i], C[j + 1, i]) if 0 < j < 2 * R else 0; di = par(C[j, i - 1], C[j, i], C[j, i + 1]) if 0 < i < 2 * R else 0
    src = n; n = min(ref.shape); q = lambda a: a[(a.shape[0] - n) // 2:(a.shape[0] - n) // 2 + n, (a.shape[1] - n) // 2:(a.shape[1] - n) // 2 + n]; r0, o0 = q(ref), q(own); wrong = max(cor(s(o0), s(np.rot90(m, k))) for m, ks in ((r0, (1, 2, 3)), (r0[:, ::-1], (0, 1, 2, 3))) for k in ks)
    hp = lambda a: a - blur(a, 12); o, r = hp(own), hp(ref); return {'src': src, 'dx': (i - R + di) * step, 'dz': (j - R + dj) * step, 'up': float(np.median(own - ref)), 'relief': float(np.sum(o * r) / np.sum(r * r)), 'as is': float(C[R, R]), 'best': float(C.max()), 'wrong': wrong}

if not ids: ids = sorted({os.path.basename(f)[:-8] for f in glob.glob(D + '/*_mid.png')})
bad = 0
for id in ids:
    f = f'{D}/{id}.json'; J = json.load(open(f, encoding='utf8')) if os.path.exists(f) else old[id]; m, _, ms = load(id, 'mid'); F, _, fs = load(id, 'far'); p = load(id, 'play'); out = []; look = []
    def say(name, v, limit=None, fmt='.1f', unit=''):
        out.append(f'{name} {v:{fmt}}{unit}')
        if limit is not None and v > limit: look.append(f'{name} {v:{fmt}}{unit} > {limit}{unit}')
    if p:
        h, S, ps = p; x, z = border(512, 1024, 18, 2); d = np.abs(at(h, 1, x, z) - at(m, 8, x, z)); k = deg(d * .053); w = int(np.argmax(d)); say('seam 1|8: 95 %', np.percentile(k, 95), 6, unit=' deg'); say('worst', k.max(), 20, unit=f' deg'); out[-1] += f' at {x[w]:.0f},{z[w]:.0f}'
    x, z = border(3700, 3700, 0, 32); d = np.abs(at(m, 8, x, z) - at(F, 128, x, z)); k = deg(d * 1.5 / 600); say('| seam 8|128: 95 %', np.percentile(k, 95), 8, unit=' deg'); say('worst', k.max(), 20, unit=' deg')
    gz, gx = np.gradient(blur(m, 1), 8); s = deg(np.hypot(gx, gz)); hp = m - blur(m, 2.5); say('| noise 8 m field', float(np.sqrt(np.mean(hp[s < 20] ** 2))), None, '.2f', ' m')
    if p:
        gz, gx = np.gradient(blur(h, 1.5)); s = deg(np.hypot(gx, gz)); q = (s < 35) & (S > .5); hp = (h - blur(h, 1.7))[q]; say('1 m field', float(np.sqrt(np.mean(hp ** 2))) * 100, 9, '.1f', ' cm'); sp = np.abs(h - map_coordinates(blur(h, 2), np.mgrid[:h.shape[0], :h.shape[1]], order=1)); say('| rounding', deg(ps), .3, '.2f', ' deg'); say('8 m', deg(ms / 8), .4, '.2f', ' deg'); say('| rock', float((S < .17).mean()) * 100, None, '.0f', ' %'); say('snow', float(S.mean()), None, '.1f', ' m')
    else: say('| rounding 8 m', deg(ms / 8), .4, '.2f', ' deg')
    say('far', deg(fs / 128), .5, '.2f', ' deg'); L = J.get('water')
    if L is not None:
        for n, a in (('play', h if p else None), ('mid', m), ('far', F)):
            if a is not None and (a < L).any(): out.append(f'| {n}: {float((a < L).mean()) * 100:.1f} % under water, deepest {L - a.min():.0f} m')
    elif F.min() < -1: out.append(f'| far field goes down to {F.min():.0f} m without water')
    print(f'{id}: ' + ', '.join(out).replace(', |', ' |'))
    if not quick:
        for n, a, c, hx, hz, st, L_ in ([('play', h, 1, 512, 1024, 16, None)] if p else []) + [('mid', m, 8, 4096, 4096, 48, None), ('far', F, 128, 32768, 32768, 384, None)]:
            P = os.path.join(root, 'tools', 'dem', 'places', id + '.json'); src = json.load(open(P, encoding='utf8')).get(n, 'cop30') if os.path.exists(P) else 'tiles'; r = fit(id, J, a, c, hx, hz, st, [n_ for n_ in ('cop30', 'tiles') if n_ != src.split(',')[0]])
            if not r: print(f'   {n}: nothing to compare with'); continue
            o = math.hypot(r['dx'], r['dz']); print(f"   {n} against {r['src']}: moved {r['dx']:.0f}, {r['dz']:.0f} m, {r['up']:+.0f} m high, relief {r['relief']:.2f}, slopes agree {r['as is']:.2f} (best wrong way round {r['wrong']:.2f})")
            if o > 2.2 * st: look.append(f'{n} lies {o:.0f} m off')
            if r['as is'] < max(.8, r['wrong'] + .05): look.append(f'{n}: direction of the compass')
            if abs(r['relief'] - 1) > .2: look.append(f"{n}: relief {r['relief']:.2f}")
            if abs(r['up']) > 15: look.append(f"{n} lies {r['up']:+.0f} m high")
    for l in look: print('   LOOK ' + l)
    bad += len(look)
print(f'{bad} to look at' if bad else 'all within bounds'); sys.exit(1 if bad else 0)
