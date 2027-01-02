"""Neural texture compression with random access (after Vaidyanathan et al., Random-Access Neural Compression of Material Textures, 2023, and NVIDIA's RTX NTC).
Every size of a material is kept as two small grids of latents, eight channels of four bits at most. A small network turns the four points of the fine grid round a texel, the coarse grid
read between its points, and where in its block the texel lies, into all eight channels at once. Any texel can be read without its neighbours, so any page of any size can be made alone.
Three grades, each with a network of its own:
  top   the largest size: a fine grid of 4 channels a quarter as wide, a coarse one of 8 an eighth as wide   1.5 bits a texel
  mid   the sizes below it down to 2048: 8 and 8 channels, the same widths                                  2.5 bits a texel
  low   1024 and less, which fill most of a picture: grids half and a quarter as wide                      10 bits a texel
Raw, the eight channels are 64 bits; as block compressed textures 16 to 20.
  python tools/matter/train.py [--steps 5000] [name ...]   -> tools/cache/matter/baked/<name>.npz. pack.py makes the files of the game out of them"""
import argparse, json, math, pathlib, sys, time, numpy as np, torch
from maps import channels, M, SRC
dev = 'cuda'; torch.backends.cuda.matmul.allow_tf32 = True; WIDE, NIN = 48, 56
WEIGHT = torch.tensor([1., 1., 1., .5, 1.1, 1.1, .5, .6], device=dev)
def phase(x, y): # where in its block of eight a texel lies
    o = []
    for p in (8, 4, 2): a = 2*math.pi/p; o += [torch.sin(a*(x + .5)), torch.cos(a*(x + .5)), torch.sin(a*(y + .5)), torch.cos(a*(y + .5))]
    return torch.stack(o, -1)
act = lambda x: x*(x/3 + .5).clamp(0, 1)
class Net(torch.nn.Module):
    def __init__(s):
        super().__init__(); L = [NIN, WIDE, WIDE, 8]; s.l = torch.nn.ModuleList(torch.nn.Linear(a, b) for a, b in zip(L, L[1:])); torch.nn.init.constant_(s.l[-1].bias, .5); torch.nn.init.normal_(s.l[-1].weight, 0, .05)
    def forward(s, x):
        for l in s.l[:-1]: x = act(l(x))
        return s.l[-1](x)
def quant(x): y = x.clamp(0, 1); return y + ((y*15).round()/15 - y).detach()
class Grids: # all sizes in one long row, so that one step can mix them
    def __init__(s, sizes, ch, div):
        s.w = [max(1, z//div) for z in sizes]; s.at = np.cumsum([0] + [w*w for w in s.w]).tolist(); s.t = torch.nn.Parameter(torch.rand(s.at[-1], ch, device=dev)*.3 + .35); s.W = torch.tensor(s.w, device=dev); s.A = torch.tensor(s.at[:-1], device=dev)
    def idx(s, m, x, y): w = s.W[m]; return s.A[m] + (y % w)*w + x % w
def features(hi, lo, m, x, y, dh, lv): # 4 x 8 fine, 8 coarse, 12 phase, 1 size, 3 spare
    dl = 2*dh; cx, cy = torch.div(2*x - dh + 1, 2*dh, rounding_mode='floor'), torch.div(2*y - dh + 1, 2*dh, rounding_mode='floor'); pad = 8 - hi.t.shape[1]; f = []
    for j in (0, 1):
        for i in (0, 1): f.append(quant(hi.t[hi.idx(m, cx + i, cy + j)])); pad and f.append(f[-1].new_zeros(len(x), pad))
    u, v = (x + .5)/dl - .5, (y + .5)/dl - .5; i0, j0 = u.floor(), v.floor(); fu, fv = (u - i0)[:, None], (v - j0)[:, None]; i0, j0 = i0.long(), j0.long(); q = lambda i, j: quant(lo.t[lo.idx(m, i0 + i, j0 + j)])
    f.append((q(0, 0)*(1 - fu) + q(1, 0)*fu)*(1 - fv) + (q(0, 1)*(1 - fu) + q(1, 1)*fu)*fv); f.append(phase(x.float(), y.float())); f.append((lv[m].float()/8)[:, None]); f.append(f[-1].new_zeros(len(x), 3)); return torch.cat(f, -1)
def grade(T, levels, fine, div, steps, batch=1 << 17):
    """T: the sizes of this grade, levels: their numbers, 0 for 8192"""
    n = len(T); S = [t.shape[1] for t in T]; at = np.cumsum([0] + [s*s for s in S]).tolist(); D = torch.cat([t.flatten(1) for t in T], 1).T.contiguous(); hi, lo, net = Grids(S, fine, div), Grids(S, 8, 2*div), Net().to(dev); lv = torch.tensor(levels, device=dev)
    opt = torch.optim.Adam([dict(params=[hi.t, lo.t], lr=.01), dict(params=net.parameters(), lr=.005)], eps=1e-10, betas=(.9, .99), fused=True); share = torch.tensor([s*s/S[0]**2 + .04 for s in S], device=dev); Sz = torch.tensor(S, device=dev); At = torch.tensor(at[:-1], device=dev)
    for i in range(steps):
        f = min(1, i/200)*(.5 + .5*math.cos(math.pi*min(1, i/steps*1.02)))*.99 + .01; opt.param_groups[0]['lr'] = .01*f; opt.param_groups[1]['lr'] = .005*f
        m = torch.multinomial(share, batch, True) if n > 1 else torch.zeros(batch, dtype=torch.long, device=dev); w = Sz[m]; x, y = torch.minimum((torch.rand(batch, device=dev)*w).long(), w - 1), torch.minimum((torch.rand(batch, device=dev)*w).long(), w - 1)
        with torch.autocast('cuda', torch.bfloat16): p = net(features(hi, lo, m, x, y, div, lv))
        loss = ((p.float() - D[At[m] + y*w + x].float()/255)**2*WEIGHT).mean(); opt.zero_grad(set_to_none=True); loss.backward(); opt.step()
        if i % 50 == 0:
            with torch.no_grad(): hi.t.clamp_(0, 1); lo.t.clamp_(0, 1)
    half = Net().to(dev); half.load_state_dict({k: v.half().float() for k, v in net.state_dict().items()}); db = []; out = {}
    with torch.no_grad():
        for k in range(n):
            e = torch.zeros(8, device=dev); s = S[k]; R = torch.arange(0, s*s, max(1, s*s >> 22), device=dev)
            for r in R.split(1 << 19): x, y = r % s, r//s; e += ((half(features(hi, lo, torch.full_like(x, k), x, y, div, lv)).clamp(0, 1) - D[at[k] + r].float()/255)**2).sum(0)
            e /= len(R); d = lambda a: round(-10*math.log10(max(float(a), 1e-9)), 1); db.append([d(e[:3].mean()), d(e[3]), d(e[4:6].mean()), d(e[6]), d(e[7])])
            for g, t in (('hi', hi), ('lo', lo)): out[f'{levels[k]}{g}'] = (t.t[t.at[k]:t.at[k + 1]].clamp(0, 1)*15).round().byte().cpu().numpy().reshape(t.w[k], t.w[k], -1)
    out['net'] = np.concatenate([np.concatenate([l.weight.detach().half().cpu().numpy().ravel(), l.bias.detach().half().cpu().numpy()]) for l in half.l]); return out, db
def bake(n, steps):
    t0 = time.time(); T, info = channels(n, dev); torch.cuda.empty_cache(); first = 13 - int(math.log2(info['size'])); lv = lambda s: 13 - int(math.log2(s)); out, rep = {}, {}
    for g, pick, fine, div, k in (('top', lambda s: s == info['size'], 4, 4, steps*(2 if info['size'] > 4096 else 1)), ('mid', lambda s: 1024 < s < info['size'], 8, 4, steps), ('low', lambda s: 128 <= s <= 1024, 8, 2, steps)):
        t = [x for x in T if pick(x.shape[1])]; o, rep[g] = grade(t, [lv(x.shape[1]) for x in t], fine, div, k); out.update({f'{g}.{a}': b for a, b in o.items()}); torch.cuda.empty_cache()
    out['tail'] = np.concatenate([x.permute(1, 2, 0).reshape(-1).cpu().numpy() for x in T if x.shape[1] < 128]); info.update(first=first, db=rep); d = SRC/'baked'; d.mkdir(exist_ok=True); np.savez(d/f'{n}.npz', info=json.dumps(info), **out); print(f'{n:9} {time.time() - t0:4.0f} s', json.dumps(rep), flush=True)
if __name__ == '__main__':
    a = argparse.ArgumentParser(); a.add_argument('names', nargs='*'); a.add_argument('--steps', type=int, default=5000); a.add_argument('--new', action='store_true'); o = a.parse_args()
    for n in o.names or M:
        if not (o.new and (SRC/'baked'/f'{n}.npz').exists()): bake(n, o.steps)
