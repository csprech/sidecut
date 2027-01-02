"""Turns the maps of one scan into what the game stores: eight channels a texel, for every size from full down to 1x1.
  0-2 colour  as a factor of the scan's own mean, sqrt(c/mean)/2, so that .5 changes nothing: the game's own colours stay, the scan gives them their grain
  3   height  0 the deepest, 1 the highest
  4-5 normal  x y of the mean normal, .5 is flat (y up, as in OpenGL)
  6   rough   with the spread of the normals that were averaged away added to it (vMF, Neubelt and Pettineo 2013): a shrunken surface shines as broadly as the full one did, and nothing sparkles
  7   ao      open sky; for enamel how much paint is left instead
The height in metres comes out of the normals: the factor that makes the slope of the height map fit them best."""
import json, pathlib, numpy as np, torch
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
HERE = pathlib.Path(__file__).resolve().parent; SRC = HERE.parent/'cache'/'matter'; M = json.loads((HERE/'materials.json').read_text()); CH = ('color', 'height', 'normal', 'rough', 'ao')
def load(n, k, dev):
    f = next(iter((SRC/n).glob(k + '.*')), None)
    if f is None: return None
    im = Image.open(f); a = np.asarray(im); a = a if a.ndim == 3 else a[..., None]; top = 65535. if a.dtype.kind in 'iu' and a.dtype.itemsize > 1 else 255.
    return torch.from_numpy(a[..., :3].astype(np.float32)/top).to(dev).permute(2, 0, 1)
def half(x): return torch.nn.functional.avg_pool2d(x[None], 2)[0]
def channels(n, dev='cuda', levels=None):
    """-> list of (8, s, s) tensors of bytes, mip 0 first, and {mean, relief}"""
    m = M[n]; c = load(n, 'color', dev); c = torch.where(c <= .04045, c/12.92, ((c + .055)/1.055)**2.4); S = c.shape[1]
    paint = None
    if n == 'enamel': # red paint over steel: keep where the paint is gone, and the grain of each of the two without its colour
        paint = 1. - load(n, 'metal', dev)[:1]; y = c.mean(0, keepdim=True); hi, lo = (y*paint).sum()/paint.sum(), (y*(1 - paint)).sum()/(1 - paint).sum().clamp_min(1); c = (y/torch.where(paint > .5, hi, lo)).repeat(3, 1, 1)
    mean = c.mean((1, 2), keepdim=True); c = c/mean
    N = load(n, 'normal', dev)*2 - 1; N = N/N.norm(dim=0, keepdim=True).clamp_min(1e-4); h = load(n, 'height', dev)[:1]; lo, hi = torch.quantile(h.flatten()[::97][:4_000_000], torch.tensor([.002, .998], device=dev)); h = ((h - lo)/(hi - lo)).clamp(0, 1)
    r = load(n, 'rough', dev)[:1]; ao = load(n, 'ao', dev); ao = paint if paint is not None else torch.ones_like(h) if ao is None else (ao[:1]/torch.quantile(ao[:1].flatten()[::97][:4_000_000], .95)).clamp(0, 1)
    if m.get('turn'): # grain that stands up in the scan is laid along u, as in all our timber
        c, h, r, ao, N = [torch.rot90(x, 1, (1, 2)) for x in (c, h, r, ao, N)]; N = torch.stack([-N[1], N[0], N[2]])
    torch.cuda.empty_cache(); hh, nn = half(half(h)), half(half(N)); gx, gy = (hh.roll(-1, 2) - hh.roll(1, 2))*.5, (hh.roll(1, 1) - hh.roll(-1, 1))*.5; sx, sy = -nn[:1]/nn[2:].clamp_min(.2), -nn[1:2]/nn[2:].clamp_min(.2); amp = float((gx*sx + gy*sy).sum()/(gx*gx + gy*gy).sum())*4/S*m.get('scan', m['metres'])
    out = []; a2 = r**4; L = int(np.log2(S)) + 1
    for i in range(L):
        ln = N.norm(dim=0, keepdim=True).clamp(1e-3, .9999); k = (3*ln - ln**3)/(1 - ln*ln); rr = (a2 + .5/k*(1 if i else 0)).clamp(0, 1)**.25; nn = N/ln
        out.append(torch.cat([(c.clamp(0, 4)).sqrt()*.5, h, nn[:2]*.5 + .5, rr, ao]).clamp(0, 1).mul(255).round().byte()); c, h, N, a2, ao = map(half, (c, h, N, a2, ao)) if i < L - 1 else (c, h, N, a2, ao)
    return out, dict(mean=[float(x) for x in mean.flatten()], relief=amp, size=S)
if __name__ == '__main__':
    for n in M: o, i = channels(n); print(f"{n:9} {i['size']} relief {i['relief']*1000:7.1f} mm  mean {[round(x, 3) for x in i['mean']]}  std {[round(float(x), 3) for x in (o[1].float()/255).std((1, 2))]}  rough at mips {[round(float(o[k][6].float().mean()/255), 2) for k in (0, 3, 6, 9, 11)]}", flush=True)
