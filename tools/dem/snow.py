"""A winter of snow on bare ground, laid down storm by storm. winter(ground, cell, P) returns the surface of the snow, its depth and the list of cornices.

What happens in each storm, and where it comes from:
  wind      ground that stands in the wind keeps little, what lies behind a ridge gets much (upwind slope, Winstral et al. 2002)
  steepness snow stays only as deep as its slope can carry, the rest slides off (holding depth, Bernhardt and Schulz 2010, SnowSlide)
  sluffs    what slides follows the lows, scours them, and comes to rest in cones where the ground flattens (multiple flow directions, Gruber 2007)
  settling  hollows fill, edges round off: boulders turn into pillows, small rocks vanish, big ones stand out
After the last storm: spines and runnels on steep faces of wet coasts, scoops in front of rocks and a gap along the foot of walls, cornices on the lee side of the ridges."""
import math, time, json, re, pathlib, numpy as np
from scipy.ndimage import gaussian_filter as blur, zoom, label, maximum_filter
import fast, glacier
tan = lambda d: math.tan(math.radians(d))
def _wind_fem_scale():
    try:
        t = (pathlib.Path(__file__).resolve().parents[2] / 'src' / 'windData.js').read_text(encoding='utf-8')
        m = re.search(r'export const WIND_FIT = (\{.*?\});', t)
        if m: return float(np.clip(json.loads(m.group(1)).get('ridgeSlope', 0.95) / 0.95, 0.85, 1.15))
    except Exception: pass
    return 1.0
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
        far = fast.shelter(blur(g, 6 / c), c, ux, uz, 220., max(5., c)); far = blur(far, 5 / c); near = fast.shelter(g2, c, ux, uz, 28., max(1., c)); _ws = _wind_fem_scale(); F = 1.05 * _ws * np.tanh(1.5 * far - .25) + .55 * _ws * np.tanh(1.2 * near); F = np.clip(1 + np.where(F > 0, F * o.get('fill', .32) / .32, F), o.get('least', .12), o.get('most', 2.3)).astype(np.float32); lee = far
        if c <= 2: wall = np.maximum(fast.shelter(g2, c, -ux, -uz, 9., 1.), .6 * near); scoop = sm(.8, 1.9, blur(wall, .8 / c)); F *= 1 - .6 * scoop
    stick = np.clip(tan(o['stick']) * (1 + .07 * N(7.) + .05 * N(2.)), .7, 4).astype(np.float32); ice = glacier.ice(g, c, P) if c <= 2 else None; stick = stick if ice is None else stick * (1 + .5 * ice); hold = (depth * 1.5 * np.clip(F, .35, 1.8)).astype(np.float32)
    D = np.zeros_like(g); rel = np.zeros_like(g); Q = np.zeros_like(g); E = np.zeros_like(g); S = np.zeros_like(g); sl = np.zeros_like(g); ke = .02 * (1 + wet)
    for k in range(storms):
        D += depth / storms * F * (1 + .12 * N(3.)); D = np.maximum(0, D + .3 * (blur(g + D, o['bury'] * .5 / c) - g - D)); h = blur(g + D, 1.3 / c); fast.slopes(h, c, sl)
        fast.fall(D, sl, hold, stick, tan(36), .4, rel); rel = np.maximum(rel, np.minimum(ke * blur(Q, 2.2 / c) ** .55 * np.clip(sl - tan(38), 0, 1), np.minimum(.4 * D, .1))); fast.slide(h, sl, fast.rank(h), c, rel, tan(33), 55., 2., Q, E); D = np.maximum(0, D - rel + blur(E, 2.6 / c)); S += Q
    if say: print('  storms %.0f s' % (time.time() - t0)); t0 = time.time()
    deep = sm(.6, 2.2, D); h = g + D; h = h * (1 - deep) + blur(h, 1.6 / c) * deep; D = np.maximum(0, h - g)
    if o.get('shed'): s0, s1 = o['shed']; D *= 1 - .96 * sm(tan(s0), tan(s1), slope(blur(g + D, 1.2 / c), c))  # dry inland snow does not lie as steep as it sticks in a storm: it is blown and sluffed off the walls
    for q in o.get('cones', []) if c <= 2 else []: D = cone(g, D, c, *q)
    if o.get('shed') and c <= 2: h = g + D; D += np.minimum(fast.brim(h) - h, 1.6)  # and it lies level in the holes that leaves at the foot of a wall
    if wet > 0 and c <= 2: D = spines(g, D, c, wet, o, N, S)
    if say: print('  spines %.0f s' % (time.time() - t0))
    lips = []
    if o['wind'] is not None and c <= 2 and o.get('cornice', 1) > 0: D, lips = cornices(g, D, c, ux, uz, far, o, N)
    if ice is not None: D = np.maximum(D, .55 * ice)
    D[D < .05] = 0; return g + D, D, lips

def cornices(g, D, c, ux, uz, far, o, N):
    """Roofs of snow over the lee edge of ridges and plateaus. A height field can only carry the roof and the step below it; what hangs over is drawn along the list that comes back: pts, the lip from one end to the other in metres of the game, out, the way it hangs, size, how far the snow reaches over the edge at every point."""
    h = g + D; b = blur(h, 3 / c); E, R = fast.edges(b, far, c, ux, uz); gz, gx = np.gradient(blur(b, 6 / c), c); E *= 1 - .6 * sm(tan(30), tan(48), np.abs(gz * ux - gx * uz))  # small ones on ribs that plunge down a face
    most = min(5., o.get('cornice', 1) * (1.2 + .75 * o['depth'])); on = E > 0; w = np.maximum(blur(on.astype(np.float32), 6 / c), 1e-3); E = blur(E, 6 / c) / w * on; R = (blur(R * on, 6 / c) / w).astype(np.float32); L = (np.clip(E * 1.6 - .15, 0, 1) * most * np.clip(1 + .3 * N(9.), .4, 1.5) * (D > .25)).astype(np.float32); H, W = g.shape
    for x0, z0, r0, m in o.get('lips', []): d = np.hypot((np.arange(W) + .5 - W / 2) * c - x0, ((np.arange(H) + .5 - H / 2) * c)[:, None] - z0) / r0; L = np.maximum(L, m * np.sqrt(np.clip(1 - d * d, 0, 1)) * on).astype(np.float32)  # a cornice known for its size: middle, radius, reach
    lab, n = label(maximum_filter((L > .7).astype(np.uint8), size=3), np.ones((3, 3))); r = fast.roof(h, L, R, c, ux, uz, most * 1.5); out = []
    ys, xs = np.nonzero(L > .7); k = lab[ys, xs]; x, z = (xs + .5 - W / 2) * c, (ys + .5 - H / 2) * c; t = np.round((x * -uz + z * ux) / 2.5).astype(int); o_ = np.lexsort((t, k)); keep = np.zeros(n + 1, bool)
    for q in np.split(o_, np.nonzero(np.diff(k[o_]))[0] + 1):
        P = []
        if not len(q): continue
        for s in np.split(q, np.nonzero(np.diff(t[q]))[0] + 1): i = s[np.argmax(L[ys[s], xs[s]])]; P.append((x[i], z[i], L[ys[i], xs[i]]))
        if len(P) < 6: continue
        P = np.array(P); keep[k[q[0]]] = True; w = np.pad(P, ((2, 2), (0, 0)), 'edge'); P = (w[:-4] + 2 * w[1:-3] + 3 * w[2:-2] + 2 * w[3:-1] + w[4:]) / 9; a, e = P[:, 0] - ux * P[:, 2], P[:, 1] - uz * P[:, 2]; i, j = np.clip((a / c + W / 2).astype(int), 0, W - 1), np.clip((e / c + H / 2).astype(int), 0, H - 1)
        for run in np.split(np.arange(len(P)), np.nonzero(np.hypot(np.diff(a), np.diff(e)) > 9)[0] + 1):
            if len(run) > 5: out.append({'pts': [[round(float(a[m]), 1), round(float(r[max(0, j[m] - 1):j[m] + 2, max(0, i[m] - 1):i[m] + 2].max()), 1), round(float(e[m]), 1)] for m in run], 'out': [round(-ux, 3), round(-uz, 3)], 'size': [round(float(P[m, 2]), 1) for m in run]})
    if o.get('lips'):
        for q in out: n = len(q['size']); q['size'] = [round(min(v, 1.3) * min(1, .25 + .35 * min(i, n - 1 - i)), 2) for i, v in enumerate(q['size'])]  # the roof is in the ground already: what hangs from it is its thin edge, and that runs out at both ends
    return np.where(maximum_filter(keep[lab], size=int(2 * most * 1.5 / c) | 1), np.maximum(D, r - g), D), out

def cone(g, D, c, x0, z0, y0, k):
    """What falls through a slot in the rock lies below it as a cone: its tip at x0, z0 with the height y0, and from there k metres down for every metre of way, round corners too, until it meets the ground."""
    H, W = g.shape; R = int(70 / c); i, j = int(x0 / c + W / 2), int(z0 / c + H / 2); s = np.s_[j - R:j + R, i - R:i + R]; h = (g + D)[s]; d = np.full_like(h, 1e6); d[R, R] = 0; steps = [(a, b) for a in range(-2, 3) for b in range(-2, 3) if math.gcd(a, b) == 1]
    for n in range(3 * R):
        e = d
        for a, b in steps: v = np.roll(e, (a, b), (0, 1)) + math.hypot(a, b) * c; d = np.where((v < d) & (h < y0 - k * v), v, d)
        if (d == e).all(): break
    D = D.copy(); u = np.maximum(h, y0 - k * d); u = np.where(d < 1e6, blur(u, 1 / c), h); D[s] += np.maximum(0, u - h); return D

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
