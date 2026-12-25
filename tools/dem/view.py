"""Look at a place before choosing a face: python tools/dem/view.py out.png <sources, comma separated> <lat> <lon> [half width in m] [cell in m]
North is up. Grey is a relief shade, colours are steepness: green over 30 degrees, yellow 35, orange 40, red 45, purple 50, black over 58 (bare rock). Grid lines every 500 m from the centre, contours every 100 m."""
import sys, os, math, numpy as np
sys.path.insert(0, os.path.dirname(__file__)); from dem import grid
from PIL import Image, ImageDraw
def picture(h, c, x0=None, y0=None, step=500, dirs=None):
    gy, gx = np.gradient(h, c); s = np.degrees(np.arctan(np.hypot(gx, gy))); n = 1 / np.sqrt(1 + gx**2 + gy**2); L = np.clip((-gx * -.55 + -(-gy) * -.55 * -1 * -1 + .63) * n, 0, 1); L = np.clip((gx * .55 + gy * .55 + .63) * n, 0, 1) if dirs is None else L
    im = np.repeat((60 + 195 * L)[..., None], 3, 2)
    for a, col in [(30, (150, 215, 130)), (35, (240, 230, 80)), (40, (255, 165, 50)), (45, (235, 60, 40)), (50, (150, 50, 190)), (58, (25, 25, 30))]: m = s >= a; im[m] = np.array(col) * (.35 + .75 * L[m][:, None])
    q = np.floor(h / 100); e = (q != np.roll(q, 1, 0)) | (q != np.roll(q, 1, 1)); im[e] = im[e] * .45; return Image.fromarray(np.clip(np.nan_to_num(im), 0, 255).astype(np.uint8))
if __name__ == '__main__':
    out, src, lat, lon = sys.argv[1], sys.argv[2].split(','), float(sys.argv[3]), float(sys.argv[4]); W = float(sys.argv[5]) if len(sys.argv) > 5 else 2000; c = float(sys.argv[6]) if len(sys.argv) > 6 else max(1, W * 2 / 1000); n = int(2 * W / c)
    e = (np.arange(n) + .5) * c - W; E, N = np.meshgrid(e, -e); h = grid(src, lat, lon, E, N, c); im = picture(h, c); d = ImageDraw.Draw(im); 
    for k in range(-int(W // 500), int(W // 500) + 1):
        p = (k * 500 + W) / c; d.line([(p, 0), (p, n)], fill=(0, 90, 255) if k == 0 else (0, 90, 255, 90), width=1); d.line([(0, p), (n, p)], fill=(0, 90, 255), width=1); d.text((p + 3, 3), f'{k * 500:+d}', fill=(0, 0, 255)); d.text((3, p + 3), f'{-k * 500:+d}', fill=(0, 0, 255))
    j = np.unravel_index(np.nanargmax(h), h.shape); print(os.path.basename(out), 'highest', round(float(np.nanmax(h))), 'm at E', round(E[j]), 'N', round(N[j]), 'lowest', round(float(np.nanmin(h))), 'holes', round(float(np.isnan(h).mean()), 3)); x, y = (E[j] + W) / c, (W - N[j]) / c; d.ellipse([x - 5, y - 5, x + 5, y + 5], outline=(255, 0, 0), width=2); im.save(out)
