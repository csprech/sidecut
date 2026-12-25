"""Glaciers in winter, for the play field. Both only act when a place asks for them in its "snow":
  bridge  metres: crevasses up to this wide are closed by the snow of the winter, with a shallow trough left to show where they run. Wider ones stay open
  ice     how smooth ground must be, in metres of roughness, to count as ice (.12 fits a survey from the air). Ice keeps a cover of snow where rock of the same steepness stands bare.
          Steeper than 55 degrees nothing counts: smooth ground there is a gap in the survey, not ice"""
import math, numpy as np
from scipy.ndimage import gaussian_filter as blur, grey_dilation, grey_erosion
def sm(a, b, x): t = np.clip((np.asarray(x, np.float32) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def pitch(h, c, r): gz, gx = np.gradient(blur(h, r / c), c); return np.degrees(np.arctan(np.hypot(gx, gz)))
def disc(w, c): n = max(1, int(round(w / 2 / c))); y, x = np.mgrid[-n:n + 1, -n:n + 1]; return x * x + y * y <= n * n + .5
def bridge(g, c, P):
    w = (P.get('snow') or {}).get('bridge')
    if not w: return g
    f = disc(w, c); q = grey_erosion(grey_dilation(g, footprint=f), footprint=f); d = q - g; m = 1 - sm(27, 36, pitch(q, c, 8.))  # only on the flat parts: in a wall a closed gap would be a filled gully
    m = blur(m, 3 / c) * sm(.1, .5, d); top = blur(q - .16 * np.minimum(d, 5), 1.6 / c); return g + (np.maximum(top, g) - g) * m
def ice(g, c, P):  # 0 rock, 1 smooth ice
    k = (P.get('snow') or {}).get('ice')
    if not k: return None
    r = blur(np.abs(g - blur(g, 2 / c)), 4 / c); return (blur(1 - sm(.5 * k, 1.3 * k, r), 2 / c) * (1 - sm(50, 57, pitch(g, c, 4.)))).astype(np.float32)
