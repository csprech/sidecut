# Everything that is not loose cloth: helmet, beanie, goggles, neck gaiter, mitts, gloves, pack. Shaped round the real head and hands.
# usage: parts.py base.blend dir
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from cut import *
B = load(args[0]); d = args[1]; [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; J = B['J']; out = {}
length = np.linalg.norm; E = lambda P, c, r: (length((P - np.array(c)) / np.array(r), axis=-1) - 1) * min(r); smax = lambda a, b, k: -smin(-a, -b, k)
def sub(names):  # the part of the body that belongs to some bones
    k = B['W'][:, [BI[n] for n in names]].sum(1) > .3; return dict(V=B['V'], F=[f for f in B['F'] if all(k[i] for i in f)])
def tidy(V, F, it=2, k=.5, small=60):  # drop crumbs, take the steps of the grid out
    o = mesh('t', V, F); bm = bmesh.new(); bm.from_mesh(o.data); seen = set()
    for v in list(bm.verts):
        if v in seen: continue
        st, q = [v], {v}
        while st:
            for e in st.pop().link_edges:
                for u in e.verts:
                    if u not in q: q.add(u); st.append(u)
        seen |= q
        if len(q) < small: bmesh.ops.delete(bm, geom=list(q), context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); [bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=k, use_axis_x=True, use_axis_y=True, use_axis_z=True) for _ in range(it)]; bm.to_mesh(o.data); bm.free(); V, F = arr(o.data).astype('f8'), faces(o); bpy.data.objects.remove(o); return V, F
def rigid(n, b): W = np.zeros((n, len(BONES)), 'f4'); W[:, BI[b]] = 1; return W
def put(name, V, F, W): out[name] = (V, F, W); print(name, len(V), V.min(0).round(3), V.max(0).round(3))
# --- head. Written in the game's axes: y up, z forward
class G3(Grid):
    def __init__(s, lo, hi, h): super().__init__([lo[0], -hi[2], lo[1]], [hi[0], -lo[2], hi[1]], h); s.Q = np.stack([s.P[..., 0], s.P[..., 2], -s.P[..., 1]], -1)
C = np.array([0, 1.703, .021]); R = np.array([.114, .126, .135]); step = lambda e0, e1, x: sm(e0, e1, x)
def hard(name, lo, hi, h, fn, it=1, k=.4): g = G3(lo, hi, h); q = g.Q; V, F = g.mesh(fn(q, q[..., 0], q[..., 1], q[..., 2], g), name); V, F = tidy(V, F, it, k); put(name, V, F, rigid(len(V), 'head'))
def helmet(q, x, y, z, g):
    s = np.where(z < C[2], 1 + .05 * step(C[2], -.09, z), 1); p = q.copy(); p[..., 2] = C[2] + (z - C[2]) * s; cut = np.where(z > .047, 1.652 + (1.742 - 1.652) * step(.047, .108, z), 1.638 + .010 * step(-.06, .02, z)); shell = E(p, C, R)
    ridge = .0035 * np.exp(-((np.abs(x) - .034) / .009) ** 2) * step(1.77, 1.81, y); shell = shell - ridge; D = smax(shell, cut - y, .007); brim = smax(np.abs(shell + .002) - .0065, np.maximum(np.abs(y - cut - .004) - .006, .06 - z), .004); D = smin(D, brim, .004)
    for zc, hz in ((.062, .022), (-.012, .026)): v = np.maximum(np.abs(np.abs(x) - .040 + (z - zc) * .15) - .0065, np.abs(z - zc) - hz); D = smax(D, -np.maximum(v, 1.79 - y), .004)  # vents
    v = np.maximum(np.abs(np.abs(x) - .052) - .017, np.abs(y - 1.722) - .0055); D = smax(D, -np.maximum(v, z + .045), .004); return np.maximum(D, -(E(p, C, R - .020)))  # vents behind; hollow
def pads(q, x, y, z, g): p = np.stack([np.abs(x), y, z], -1); D = E(p, [.096, 1.655, .012], [.020, .044, .040]); return smin(D, E(p, [.094, 1.640, -.020], [.017, .030, .032]), .012)
hard('helmet', [-.14, 1.60, -.16], [.14, 1.86, .19], .0052, helmet); hard('pads', [-.13, 1.58, -.07], [.13, 1.72, .07], .0065, pads, 2)
def beanie(q, x, y, z, g):
    cut = 1.652 + (1.728 - 1.652) * step(.01, .108, z); p = q.copy(); p[..., 2] = z + np.maximum(0, y - 1.755) * .38; c = [0, 1.708, .018]; wr = .0022 * np.sin(y * 70 + 3 * np.sin(x * 22) + z * 24) * step(1.74, 1.78, y); D = smax(E(p, c, [.102, .128, .121]) + wr, cut - y, .006); cu = smax(smax(E(p, c, [.110, .136, .129]), cut - y, .008), y - cut - .056, .012); return np.maximum(np.minimum(D, cu), -E(p, c, [.092, .114, .111]))
hard('beanie', [-.14, 1.62, -.15], [.14, 1.87, .17], .0055, beanie, 1)
g = 1.692; c0 = .027; nose = lambda x, y, z: E(np.stack([x, y, z], -1), [0, g - .060, .165], [.0245, .034, .07])
can = lambda x, y, z, a, b, h, k: smax(smax((np.hypot(x / a, (z - c0) / b) - 1) * a, np.abs(y - g + .10 * np.maximum(0, np.abs(x) - .06)) - h, k), -nose(x, y, z), .008)
hard('lens', [-.135, 1.62, .05], [.135, 1.76, .19], .0050, lambda q, x, y, z, _: np.maximum(can(x, y, z, .1150, .1370, .0430, .017), .088 - z), 2, .5)
hard('frame', [-.135, 1.61, .02], [.135, 1.77, .19], .0050, lambda q, x, y, z, _: np.maximum(np.maximum(can(x, y, z, .1110, .1310, .0520, .015), .062 - z), -(np.hypot(x / .092, (z - .0) / .124) - 1) * .092), 1)
strap = lambda grow: lambda q, x, y, z, _: np.maximum.reduce([np.abs(y - g - .008 + (z - c0) * .06) - .0195, np.abs(E(q, C, R + np.array([grow, .05, grow])) + .002) - .0028, z - .082])
hard('strap', [-.15, 1.64, -.16], [.15, 1.75, .10], .0046, strap(.0065), 1); hard('strapcap', [-.15, 1.64, -.16], [.15, 1.75, .10], .0046, strap(.004), 1)
# --- gaiter: pulled up over the nose, or loose round the neck
q = G3([-.13, 1.44, -.12], [.13, 1.72, .19], .0065); D = q.body(B, .06); x, y, z = q.Q[..., 0], q.Q[..., 1], q.Q[..., 2]; top = 1.640 + .026 * step(.06, .14, z) - .010 * step(.0, -.07, z)
fold = .0016 * np.sin(y * 150 + 5 * np.sin(x * 18) + z * 40); up = smin(D - .0065, cone(q.P, [0, .012, 1.46], [0, -.012, 1.575], .078, .070), .02); up = smin(up, E(q.Q, [0, 1.605, .055], [.066, .050, .088]), .03) + fold; V, F = q.mesh(smax(up, y - top, .006), 'g'); V, F = tidy(V, F, 3); put('gaiterup', V, F, None)
t = 1.565 + .02 * step(.0, -.06, z); a = np.arctan2(x, z - .01); dn = np.abs(cone(q.P, [0, .012, 1.46], [0, .004, 1.60], .088, .088) + .004 * np.sin(y * 165 + 1.4 * np.sin(a * 2 + 1) + .8 * np.sin(a * 5))) - .0045; V, F = q.mesh(smax(dn, y - t - .006 * np.sin(a * 3), .006), 'g'); V, F = tidy(V, F, 2); put('gaiterdown', V, F, None)
for n in ('gaiterup', 'gaiterdown'):
    V, F, _ = out[n]; W = rigid(len(V), 'head'); t = sm(1.50, 1.60, V[:, 2] + .25 * np.maximum(0, -V[:, 1] - .05)) if n == 'gaiterup' else sm(1.50, 1.70, V[:, 2]); W[:, BI['head']] = t; k = np.minimum(1 - t, sm(1.46, 1.53, V[:, 2])); W[:, BI['neck']] = k; W[:, BI['spine2']] = 1 - t - k; out[n] = (V, F, W)
# --- hands, one side built and mirrored
wr, kn, tp = J['handL'], J['fingL'], J['tipsL']; end = np.array([.655, -.114, .893]); D1 = (kn - wr) / length(kn - wr); Wd = np.array([0, -1, 0]) - D1 * (np.array([0, -1, 0]) @ D1); Wd /= length(Wd); Nd = np.cross(D1, Wd); hand = sub(['handL', 'fingL', 'tipsL', 'thumbL', 'foreTL']); fa = (wr - J['foreL']) / length(wr - J['foreL']); th = np.array([.592, -.158, .965])
def flat(P, a, b, r1, r2, sq): e = (P - a) @ Nd; P2 = P + (e * (1 / sq - 1))[..., None] * Nd; b2 = b + ((b - a) @ Nd) * (1 / sq - 1) * Nd; return cone(P2, a, b2, r1, r2) * min(1, sq)
def pair(name, D, gr, it=2):
    V, F = gr.mesh(D, name); V, F = tidy(V, F, it, .5); W = weigh(B, V, F, 5); W[:, :BI['clavL']] = 0; W[:, BI['foreTL']] += W[:, BI['foreL']] + W[:, BI['upL']]; W[:, [BI['foreL'], BI['upL']]] = 0; W[:, BI['clavR']:] = 0; W /= np.maximum(W.sum(1, keepdims=True), 1e-6); W2 = W.copy(); a, b = BI['clavL'], BI['clavR']; W2[:, b:b + 12] = W[:, a:a + 12]; W2[:, a:a + 12] = 0; n = len(V); put(name, np.concatenate([V, V * [-1, 1, 1]]), F + [tuple(i + n for i in f)[::-1] for f in F], np.concatenate([W, W2]))
gr = Grid([.50, -.215, .85], [.72, -.01, 1.14], .0058); H = gr.body(hand, .05); P = gr.P; cuffy = lambda r: cone(P, wr - fa * .062, wr + D1 * .012, r, r - .004)
m = smin(smin(H - .010, flat(P, wr + D1 * .02, kn + D1 * .004, .050, .056, .52), .015), flat(P, kn - D1 * .002, tp + (end - tp) * .62, .056, .046, .50), .02); m = smin(m, cone(P, J['thumbL'] + [0, -.004, 0], th, .023, .0195), .012); m = smin(m, cuffy(.040), .012); pair('mitts', np.maximum(m, (wr - fa * .058 - P) @ fa), gr, 3)
gr = Grid([.50, -.200, .86], [.71, -.02, 1.12], .0046); H = gr.body(hand, .04); P = gr.P; m = smin(H - .0048, cone(P, wr - fa * .055, wr + D1 * .008, .037, .034), .012); pair('gloves', np.maximum(m, (wr - fa * .052 - P) @ fa), gr, 2)
# --- pack: a bag that lies on the back of the jacket, and straps that follow its surface
z_ = np.load(d + '/jacket_d.npz'); JV = z_['w5l0'].astype('f8'); JF = [tuple(int(i) for i in f if i >= 0) for f in z_['F']]; q = G3([-.23, 1.02, -.42], [.23, 1.56, .24], .0095); D = q.body(dict(V=JV, F=JF), .05); x, y, z = q.Q[..., 0], q.Q[..., 1], q.Q[..., 2]; back = -(JV[(np.abs(JV[:, 0]) < .10) & (np.abs(JV[:, 2] - 1.28) < .06)][:, 1].max()); print('back of the jacket', back)
rbox = lambda c, h, r: length(np.maximum(0, np.abs(np.stack([x / tp_, y, z], -1) - c) - np.array(h) + r), axis=-1) - r; tp_ = 1 - .20 * step(1.32, 1.51, y); b = rbox([0, 1.288, back - .062], [.132, .215, .074], .055) * .95; b = smin(b, rbox([0, 1.215, back - .142], [.096, .108, .028], .026), .012) + .006 * np.exp(-(((y - 1.413 + (z - back) * .1) / .008) ** 2)); V, F = q.mesh(b, 'bag'); V, F = tidy(V, F, 1); W = rigid(len(V), 'spine2'); W[:, BI['spine2']] = .7; W[:, BI['spine1']] = .3; put('bag', V, F, W)
sx = .128 - .040 * step(1.18, 1.46, y); s = np.maximum.reduce([np.abs(D - .010) - .0075, np.abs(np.abs(x) - sx) - .024, 1.14 - y, np.where(z < -.03, 1.40 - y, -1)]); s = np.minimum(s, np.maximum.reduce([np.abs(D - .009) - .006, np.abs(y - 1.345) - .010, np.abs(x) - .11, -z])); V, F = q.mesh(s, 'straps'); V, F = tidy(V, F, 1); near = BVHTree.FromPolygons([Vector(v) for v in JV], JF); put('straps', V, F, np.array([z_['W'][JF[near.find_nearest(p)[2]][0]] for p in V]))
np.savez_compressed(d + '/parts.npz', **{f'{k}_{n}': (a.astype('f4') if n != 'F' else np.array([f if len(f) == 4 else (*f, -1) for f in a], 'i4')) for k, v in out.items() for n, a in zip('VFW', v)})
cols = dict(helmet=(.03, .03, .035), pads=(.02, .02, .02), beanie=(.4, .15, .08), lens=(.5, .2, .05), frame=(.02, .02, .02), strap=(.6, .6, .6), strapcap=(.6, .6, .6), gaiterup=(.1, .1, .12), gaiterdown=(.1, .1, .12), mitts=(.4, .3, .18), gloves=(.08, .08, .09), bag=(.05, .06, .05), straps=(.1, .1, .1)); sk = material('skin', (.78, .55, .44)); body = lambda O: mesh('b', B['V'] + O, B['F'], sk)
def show(names, O): body(O); [mesh(n, out[n][0] + O, out[n][1], material(n, cols[n], .5)) for n in names]
for i, ns in enumerate((['helmet', 'pads', 'lens', 'frame', 'strap', 'gaiterup', 'mitts'], ['helmet', 'pads', 'lens', 'frame', 'strap', 'gaiterdown', 'gloves'], ['beanie', 'lens', 'frame', 'strapcap', 'gaiterdown'])): show(ns, np.array([i * .75, 0, 0]))
shoot(d + '/pt', [(25, 4), (75, 6), (160, 10)], look=(.75, 0, 1.66), dist=2.2, w=1500, h=560, lens=62, samples=24); shoot(d + '/ph', [(60, 4), (100, 10)], look=(.62, -.1, 1.0), dist=.9, w=600, h=600, lens=62, samples=24); shoot(d + '/ph2', [(60, 4)], look=(1.37, -.1, 1.0), dist=.9, w=600, h=600, lens=62, samples=24)
