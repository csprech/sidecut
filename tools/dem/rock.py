"""Ground in one metre detail out of a model that only has 30 m cells. refine(ground, P) keeps the real shape: averaged over 30 m the result is what the model says. What it adds is made up, but the way mountains are made:
  couloirs and buttresses  water, stones and sluffs cut into steep faces along the fall line (stream power law, Howard 1994), coarse first so real gullies and ribs form 15 to 40 m apart instead of fine rills, with the measured shape put back after every round (Cordonnier et al. 2016, Schott et al. 2023)
  bands and ledges         layers of rock, hard and soft in turn, tilted the way the place file says
  crags and scree          faceted blocks and fractures on steep rock, undulating moraine, talus and single boulders below
How much of each: measured on the Bec des Rosses (swissALTI3D, half a metre), by steepness of the face."""
import math, numpy as np
from scipy.ndimage import gaussian_filter as blur, zoom
import fast
from snow import Noise, sm, tan, slope

def _up(a, H, W):
    h = zoom(a, (H / a.shape[0], W / a.shape[1]), order=3, mode='nearest')
    return h[:H, :W].astype(np.float32)

def _ridge(N, size):  # smooth-crested angular ridges without grid-axis creases
    return (1 - 2 * np.abs(blur(N(size), .9))).astype(np.float32)

def refine(h0, P, res=30.):
    """h0: heights with one metre cells, smooth between the points of the model. res: size of the model's cells. rock.drain: a gully counts at most this much ground above it (m2), so that no canyon is cut into the floor of a cirque where all its water comes together."""
    o = {'seed': 3, 'dip': 25, 'toward': 0, 'bed': 14, 'layers': 1, 'gullies': 1, 'boulders': 1, 'drain': 1e9, **(P.get('rock') or {})}
    H, W = h0.shape; q = res / 1.8; h0 = h0.astype(np.float32)
    # Stage 1 (4 m): macro buttresses, ribs and couloirs (12 to 40 m)
    c = 4.; g4 = h0[:H // 4 * 4, :W // 4 * 4].reshape(H // 4, 4, W // 4, 4).mean((1, 3))
    N4 = Noise(g4.shape, c, o['seed']); s4 = slope(blur(g4, 8 / c), c); face4 = sm(tan(24), tan(42), s4); wall4 = sm(tan(38), tan(52), s4)
    h = g4 + (1.3 + 2.8 * face4 + 2.6 * wall4) * (1.15 * N4(28.) + 1.0 * _ridge(N4, 26.)) + (.65 + 1.6 * face4 + 1.6 * wall4) * (.7 * N4(14.) + .8 * _ridge(N4, 15.))
    soft4 = (sm(tan(24), tan(38), s4) * np.clip(1 + .45 * N4(45.), .25, 2.)).astype(np.float32)
    stand4 = np.clip(tan(48) + wall4 * (tan(70) - tan(48)) * (1 + .2 * N4(22.)), .85, 3.8).astype(np.float32)
    for _ in range(18):
        A = np.minimum(fast.flow(h, fast.rank(h), c, 2.2), o['drain'])
        h = fast.carve(h, A, c, .0036 * o['gullies'], .62, .8, soft4); h = fast.crumble(h, c, stand4, .45); h += .4 * blur(g4 - h, q / c)
    # Stage 2 (2 m): secondary chutes, angular ribs and rock blocks (6 to 16 m)
    c = 2.; g2 = h0[:H // 2 * 2, :W // 2 * 2].reshape(H // 2, 2, W // 2, 2).mean((1, 3))
    h = _up(h, g2.shape[0], g2.shape[1]); N2 = Noise(g2.shape, c, o['seed'] + 7); s2 = slope(blur(h, 4 / c), c); face2 = sm(tan(26), tan(42), s2); wall2 = sm(tan(38), tan(54), s2)
    h = h + (.35 + 1.15 * face2 + 1.55 * wall2) * (.55 * N2(11.) + .8 * _ridge(N2, 11.)) + (.2 + .7 * face2 + 1.05 * wall2) * (.45 * N2(5.5) + .6 * _ridge(N2, 6.))
    soft2 = (face2 * np.clip(1 + .4 * N2(24.), .25, 1.9)).astype(np.float32)
    stand2 = np.clip(tan(50) + wall2 * (tan(72) - tan(50)) * (1 + .2 * N2(14.)), .9, 4.0).astype(np.float32)
    for _ in range(6):
        A = np.minimum(fast.flow(h, fast.rank(h), c, 2.5), o['drain'])
        h = fast.carve(h, A, c, .0022 * o['gullies'], .55, .35, soft2); h = fast.crumble(h, c, stand2, .4); h += .3 * blur(g2 - h, q / c)
    # Stage 3 (1 m): rock strata, fractured cliff detail and talus/moraine surface
    h = _up(h, H, W); N = Noise(h0.shape, 1., o['seed'] + 13); b = blur(h, 3); s = slope(b, 1.); face, wall = sm(tan(28), tan(43), s), sm(tan(40), tan(55), s)
    if o['layers'] > 0:  # layers: height above a tilted plane, warped by fractures, squeezed into steps
        a = math.radians(o['toward'] - P['bearing']); z, x = np.mgrid[:H, :W].astype(np.float32); t = tan(o['dip'])
        q_ = h + t * (x * math.sin(a) - z * math.cos(a)) + 6. * N(42.) + 2.5 * N(16.) + .8 * N(6.)
        r = np.random.default_rng(o['seed']); e = np.concatenate([[0], np.cumsum(o['bed'] * np.exp(.55 * r.standard_normal(4000)))]); q_ = q_ - q_.min() + 5
        i = np.clip(np.searchsorted(e, q_) - 1, 0, len(e) - 2); w = e[i + 1] - e[i]; u = (q_ - e[i]) / w; k = r.uniform(.25, 1., len(e))[i]
        v = np.where(u < .62, u * .42, .2604 + (u - .62) * (1 - .2604) / .38)
        h = h + o['layers'] * k * w * (v - u) * (.3 * face + .7 * wall) * .85
    # Fine crags, scree and rocky ground: steeper rock gets sharper fractured faces, gentler aprons stay subtly textured
    n5, n25, n12 = N(5.5), N(2.6), N(1.3); r6, r3 = _ridge(N, 6.5), _ridge(N, 3.2)
    apr = 1 - face
    h = h + apr * (.24 * n5 + .15 * n25 + .09 * n12) + face * (.48 * n5 + .45 * r6 + .28 * n25 + .28 * r3 + .16 * n12) + wall * (.78 * r6 + .68 * r3 + .38 * n12)
    if o['boulders'] > 0:  # stones that came down lie below the faces, the big ones furthest out
        foot = blur(wall + .35 * face, 40) * (1 - .75 * face) * sm(tan(6), tan(22), s); r = np.random.default_rng(o['seed'] + 2)
        n = int(H * W * .0009 * o['boulders']); ys, xs = r.integers(10, H - 10, n), r.integers(10, W - 10, n); keep = r.random(n) < np.clip(foot[ys, xs] * 5.5, 0, 1)
        for y, x in zip(ys[keep], xs[keep]):
            d = min(.85 * (1 - r.random()) ** -.4, 4.8); R = int(d * 1.4 + 2); Y, X = np.mgrid[-R:R + 1, -R:R + 1]
            a_, b_ = r.uniform(0, 3.14), r.uniform(.55, 1.); U = (X * math.cos(a_) + Y * math.sin(a_)) / d; V = (-X * math.sin(a_) + Y * math.cos(a_)) / (d * b_)
            B = d * .65 * np.clip(1 - U * U - V * V, 0, 1) ** .7; T = h[y - R:y + R + 1, x - R:x + R + 1]; T += B.astype(T.dtype)
    for _ in range(3): h += blur(h0 - h, q)
    return h.astype(np.float32)
