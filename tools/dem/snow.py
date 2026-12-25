"""A winter of snow on bare ground, laid down storm by storm. winter(ground, cell, P) returns the surface of the snow and its depth.

What happens in each storm, and where it comes from:
  wind      ground that stands in the wind keeps little, what lies behind a ridge gets much (upwind slope, Winstral et al. 2002)
  steepness snow stays only as deep as its slope can carry, the rest slides off (holding depth, Bernhardt and Schulz 2010, SnowSlide)
  sluffs    what slides follows the lows, scours them, and comes to rest in cones where the ground flattens (multiple flow directions, Gruber 2007)
  settling  hollows fill, edges round off: boulders turn into pillows, small rocks vanish, big ones stand out
After the last storm: spines and runnels on steep faces of wet coasts, scoops in front of rocks and a gap along the foot of walls, cornices on the lee side of the ridges."""
import math, time, numpy as np
from scipy.ndimage import gaussian_filter as blur, zoom, minimum_filter
import fast
tan = lambda d: math.tan(math.radians(d))
def sm(a, b, x): t = np.clip((np.asarray(x, np.float32) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def slope(h, c): s = np.empty_like(h); fast.slopes(h, c, s); return s
class Noise:
    def __init__(s, shape, c, seed): s.sh, s.c, s.r = shape, c, np.random.default_rng(seed)
    def __call__(s, size):  # soft, spread 1, `size` metres
        q = size / s.c; k = max(1, int(q / 2)); a, b = s.sh; n = blur(s.r.standard_normal((a // k + 4, b // k + 4)).astype(np.float32), q / k); n /= n.std(); return (zoom(n, k, order=1) if k > 1 else n)[:a, :b].astype(np.float32)

def winter(g, c, P, storms=30, say=False):
    o = {'depth': 2.4, 'stick': 55, 'bury': 2.5, 'wind': None, 'seed': 1, **(P.get('snow') or {})}; g = g.astype(np.float32); N = Noise(g.shape, c, o['seed']); t0 = time.time(); depth = o['depth']
    wet = o.get('flute', float(sm(58, 66, o['stick'])))  # how much a face grows spines: 0 inland, 1 on the coast of Alaska
    F = np.ones_like(g); g2 = blur(g, 2 / c); lee = scoop = None
    if o['wind'] is not None:
        a = math.radians(o['wind'] - P['bearing']); ux, uz = math.sin(a), -math.cos(a)  # toward the side the storms come from
        far = fast.shelter(blur(g, 6 / c), c, ux, uz, 220., max(5., c)); far = blur(far, 5 / c); near = fast.shelter(g2, c, ux, uz, 28., max(1., c)); F = 1.05 * np.tanh(1.5 * far - .25) + .55 * np.tanh(1.2 * near); F = np.clip(1 + np.where(F > 0, F * o.get('fill', .32) / .32, F), .12, o.get('most', 2.3)).astype(np.float32); lee = far
        if c <= 2: wall = np.maximum(fast.shelter(g2, c, -ux, -uz, 9., 1.), .6 * near); scoop = sm(.8, 1.9, blur(wall, .8 / c)); F *= 1 - .6 * scoop
    stick = np.clip(tan(o['stick']) * (1 + .07 * N(7.) + .05 * N(2.)), .7, 4).astype(np.float32); hold = (depth * 1.5 * np.clip(F, .35, 1.8)).astype(np.float32)
    D = np.zeros_like(g); rel = np.zeros_like(g); Q = np.zeros_like(g); E = np.zeros_like(g); S = np.zeros_like(g); sl = np.zeros_like(g); ke = .02 * (1 + wet)
    for k in range(storms):
        D += depth / storms * F * (1 + .12 * N(3.)); D = np.maximum(0, D + .3 * (blur(g + D, o['bury'] * .5 / c) - g - D)); h = blur(g + D, 1.3 / c); fast.slopes(h, c, sl)
        fast.fall(D, sl, hold, stick, tan(36), .4, rel); rel = np.maximum(rel, np.minimum(ke * blur(Q, 2.2 / c) ** .55 * np.clip(sl - tan(38), 0, 1), np.minimum(.4 * D, .1))); fast.slide(h, sl, fast.rank(h), c, rel, tan(33), 55., 2., Q, E); D = np.maximum(0, D - rel + blur(E, 2.6 / c)); S += Q
    if say: print('  storms %.0f s' % (time.time() - t0)); t0 = time.time()
    deep = sm(.6, 2.2, D); h = g + D; h = h * (1 - deep) + blur(h, 1.6 / c) * deep; D = np.maximum(0, h - g)
    if wet > 0 and c <= 2: D = spines(g, D, c, wet, o, N, S)
    if say: print('  spines %.0f s' % (time.time() - t0))
    D[D < .05] = 0; return g + D, D, S

def stripes(vx, vz, c, gap, N, carry):
    """Even stripes about `gap` metres apart along a field of directions, -1 in the runnels to 1 on the backs. Where the directions fan out new ones start in between. Noise is filtered again and again to one width and combed along the field until it holds still, the way sand ripples and other even patterns grow (Swift and Hohenberg 1977). carry: ribs of the ground, the backs settle on them."""
    u = N.r.standard_normal(vx.shape).astype(np.float32); n = int(2.6 * gap / c)
    for k in range(8):
        u = blur(u, .17 * gap / c) - blur(u, .31 * gap / c); u = fast.comb(u.astype(np.float32), vx, vz, n); a = np.sqrt(2 * blur(u * u, .8 * gap / c)) + 1e-6; u = u / a
        if k < 7: u = (np.tanh(1.6 * u) + .35 * carry).astype(np.float32)
    return np.clip(u, -1, 1)
def spines(g, D, c, wet, o, N, S):
    """Snow ribs with a sharp back, one beside the other, and rounded runnels between them where the sluffs run. They follow the fall line of the face."""
    h = g + D; gap = o.get('spine', 15.); b = blur(h, .5 * gap / c); gz, gx = np.gradient(b, c); s = np.hypot(gx, gz); vx, vz = (-gx / (s + 1e-4)).astype(np.float32), (-gz / (s + 1e-4)).astype(np.float32); s = blur(s, 5 / c)
    A = wet * o.get('spineh', 4.) * sm(tan(39), tan(47), s) * (1 - sm(tan(o['stick'] - 2), tan(o['stick'] + 6), s)) * (1 - .85 * sm(8, 40, blur(S, 3 / c))) * sm(-1.4, -.3, N(60.))
    if A.max() < .3: return D
    A = np.minimum(A, 1.7 * np.maximum(0, blur(D, 4 / c) - .25)); e = fast.comb(N(5.), vx, vz, int(9 / c)); A = blur(A, 3 / c) * np.clip(1 + .22 * e / e.std(), .4, 1.6)
    u = stripes(vx, vz, c, gap, N, np.clip((b - blur(h, 1.2 * gap / c)) / 1.5, -1, 1)); p = 1 - np.arccos(u) / math.pi; d = D + A * (p ** 1.4 - .41); return np.where(A > .03, np.maximum(d, np.minimum(D, .12)), D).astype(np.float32)
