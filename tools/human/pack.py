# Puts the body and all garments into one file for the game: assets/rider/rider.bin (a JSON header, then raw arrays) and the face texture's vertices.
# usage: pack.py base.blend dir out.bin
import sys, os, json, struct; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from cut import *
B = load(args[0]); d, path = args[1:3]; J = B['J']; quads = lambda F: [tuple(int(i) for i in f if i >= 0) for f in F]; pz = np.load(d + '/parts.npz'); bz = np.load(d + '/boots.npz'); body = BVHTree.FromPolygons([Vector(v) for v in B['V']], B['F']); P = {}
for n, base in (('jacket', 'w5l0'), ('pants', 'w5l0'), ('hood', 'down')):
    z = np.load(f'{d}/{n}_d.npz'); keys = [k for k in z.files if k not in 'FWL']; P[n] = dict(V=z[base].astype('f8'), F=quads(z['F']), W=z['W'], S={'L': z['L'], **{k: z[k] for k in keys}})
def hang(p):  # the back of a jacket hangs from the hips; it does not swing under the seat with the thighs. Every shape keeps its place in its own pose
    W = p['W'].astype('f8'); V = p['S']['L'].astype('f8'); W2 = W.copy(); f = .9 * sm(-.05, .05, V[:, 1] - J['thighL'][1])
    for s in 'LR':
        for b in ('thigh', 'calf'): m = W[:, BI[b + s]] * f; W2[:, BI[b + s]] -= m; W2[:, BI['pelvis']] += m
    for k in p['S']:
        if k != 'L': M = pose(J, dict(crouch=CROUCH, arms=ARMS).get(k, RIDE)); p['S'][k] = unskin(skin(p['S'][k].astype('f8'), W, M), W2, M)
    p['W'] = W2; p['V'] = p['S']['w5l0']
hang(P['jacket'])
P['boots'] = dict(V=bz['V'].astype('f8'), F=quads(bz['F']), W=bz['W'], S={})
for k in sorted({k.rsplit('_', 1)[0] for k in pz.files}): P[k] = dict(V=pz[k + '_V'].astype('f8'), F=quads(pz[k + '_F']), W=pz[k + '_W'], S={})
def four(W):  # what the game gets: the four strongest bones, in steps of 1/255
    ix = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, ix, 1); w = np.round(w / w.sum(1, keepdims=True) * 255); w[:, 0] += 255 - w.sum(1); o = np.zeros_like(W); np.put_along_axis(o, ix, w / 255, 1); return o
g = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); C = np.array([[1., 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]]); KEY = {k: C @ pose(J, p) @ C.T for k, p in dict(ride=RIDE, crouch=CROUCH, arms=ARMS, stand=STAND).items()}  # from here on in the game's axes
def frame(W, M):  # how the cloth is turned at each point; the shader works it out the same way
    B = np.einsum('vb,bij->vij', W, M[:, :3, :3]); x = B[:, :, 0] / np.linalg.norm(B[:, :, 0], axis=1)[:, None]; z = np.cross(x, B[:, :, 1]); z /= np.linalg.norm(z, axis=1)[:, None]; return np.stack([x, np.cross(z, x), z], 2)
def iron(V, F, it=12):  # a pinch folded over on itself shows as a dark speck: smooth those points only, until they face the way the cloth round them does
    V = V.copy(); E = np.array([(a, b) for f in F for a, b in zip(f, f[1:] + f[:1])]); E = np.concatenate([E, E[:, ::-1]]); n = np.bincount(E[:, 0], minlength=len(V))[:, None]; near = lambda A: np.stack([np.bincount(E[:, 0], A[E[:, 1], c], len(V)) for c in range(3)], 1) / n; bad = 0
    Q = np.array([(f[0], f[1], f[2], f[-1]) for f in F])
    for _ in range(it):
        fn = np.cross(V[Q[:, 2]] - V[Q[:, 0]], V[Q[:, 3]] - V[Q[:, 1]]); fn /= np.maximum(np.linalg.norm(fn, axis=1)[:, None], 1e-12); N = np.zeros_like(V)
        for c in range(4): np.add.at(N, Q[:, c], fn)
        N /= np.maximum(np.linalg.norm(N, axis=1)[:, None], 1e-9)
        for _ in range(3): N = near(N); N /= np.maximum(np.linalg.norm(N, axis=1)[:, None], 1e-9)
        worst = np.ones(len(V)); d = np.einsum('ij,ikj->ik', fn, N[Q]).min(1); [np.minimum.at(worst, Q[:, c], d) for c in range(4)]; m = worst < .05; bad = bad or int(m.sum())
        if not m.any(): break
        w = np.clip(m * 1. + near(np.repeat(m[:, None] * 1., 3, 1))[:, :1].ravel(), 0, 1)[:, None] * .6; V = V * (1 - w) + near(V) * w
    print('  ironed', bad, '->', int(m.sum())); return V
def fit(p):  # sizes as they lie while riding; the other poses as shifts on top, measured in the frame of the cloth, so that they hold up in any pose near them
    W = p['W'].astype('f8'); W4 = four(W); S = p['S']; base = unskin(iron(skin(S['w5l0'].astype('f8'), W, pose(J, RIDE)), p['F']), W4, pose(J, RIDE)) if 'w5l0' in S else None
    for k in S:
        a = S[k].astype('f8')
        if k in ('crouch', 'arms', 'stand'): M = KEY[k]; T = iron(skin(g(a), W, M), p['F']); S[k] = np.einsum('vji,vj->vi', frame(W4, M), T - skin(g(base), W4, M)); print('  shift', k, np.linalg.norm(S[k], axis=1).max().round(3))
        elif k[0] == 'w': S[k] = unskin(iron(skin(a, W, pose(J, RIDE)), p['F']), W4, pose(J, RIDE))
    p['W'] = W4; p['V'] = S.get('w5l0', p['V'])
for k in ('jacket', 'pants'): fit(P[k])
uv = {}; V, F, W, U = [], [], [], []; start = 0  # the head, split where its texture has seams
for f, m in zip(B['F'], B['mat']):
    q = []
    for i, v in enumerate(f):
        k = (v, *np.round(B['uv'][start + i], 5))
        if m == 1:
            if k not in uv: uv[k] = len(V); V.append(B['V'][v]); W.append(B['W'][v]); U.append(B['uv'][start + i])
            q.append(uv[k])
    start += len(f)
    if m == 1: F.append(tuple(q))
P['head'] = dict(V=np.array(V, 'f8'), F=F, W=np.array(W), S={}, uv=np.array(U))
def normals(V, F):
    n = np.zeros_like(V)
    for f in F:
        a = V[f[0]]; c = sum(np.cross(V[f[i]] - a, V[f[i + 1]] - a) for i in range(1, len(f) - 1))
        for i in f: n[i] += c
    return n / np.maximum(np.linalg.norm(n, axis=1)[:, None], 1e-9)
# shading in the corners: how much sky each point sees while riding along
def turned(p):  # garments have to face outwards: tested on the flat pattern, from the axis of each limb
    V = p['S']['L'].astype('f8'); a = np.array([J[b] for b in BONES]); near = a[np.argmin(((V[:, None] - a[None]) ** 2).sum(2), 1)]; o = np.einsum('ij,ij->i', normals(V, p['F']), V - near) > 0; print('facing out', o.mean().round(2))
    if o.mean() < .5: p['F'] = [f[::-1] for f in p['F']]
M = pose(J, RIDE); posed = {k: skin(p['V'], p['W'], M) for k, p in P.items()}; alt = {'gaiterup': ['gaiterdown'], 'gaiterdown': ['gaiterup'], 'mitts': ['gloves'], 'gloves': ['mitts'], 'strap': ['strapcap', 'beanie'], 'strapcap': ['strap', 'helmet', 'pads'], 'beanie': ['helmet', 'pads', 'strap'], 'helmet': ['beanie', 'strapcap'], 'pads': ['beanie', 'strapcap']}; rng = np.random.default_rng(1); dirs = rng.normal(size=(40, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]
for k in ('jacket', 'pants', 'hood'): turned(P[k])
for k, p in P.items():
    out = [q for q in P if q not in alt.get(k, []) and not (k not in ('bag', 'straps') and q in ('bag', 'straps')) and not (k not in alt and q in ('beanie', 'strapcap', 'gaiterup', 'gloves', 'mitts'))]; vs, fs = [], []; n0 = 0
    for q in out: vs += [Vector(v) for v in posed[q]]; fs += [tuple(i + n0 for i in f) for f in P[q]['F']]; n0 += len(posed[q])
    t = BVHTree.FromPolygons(vs, fs); N = normals(posed[k], p['F']); ctr = posed[k].mean(0); ao = np.zeros(len(N))
    for i, (v, n) in enumerate(zip(posed[k], N)):
        dd = np.where((dirs @ n)[:, None] < 0, -dirs, dirs); c = dd @ n; s = 0; o = Vector(v + n * .003)
        for a, x in zip(dd, c):
            h = t.ray_cast(o, Vector(a), .55)[3]; s += x * (1 if h is None else min(1, h / .55) ** .7)
        ao[i] = s / c.sum()
    p['ao'] = ao; p['loose'] = np.array([min(1, max(0, (body.find_nearest(v)[3] - .018) / .07)) for v in p['V']]) if k in ('jacket', 'pants', 'hood') else np.zeros(len(N)); print(k, len(N), 'ao', ao.min().round(2), ao.mean().round(2), 'outward', round(float((np.einsum('ij,ij->i', N, posed[k] - ctr) > 0).mean()), 2))
jac = P['jacket']; tj = BVHTree.FromPolygons([Vector(v) for v in jac['V']], jac['F'])
for k in ('bag', 'straps', 'hood'): P[k]['near'] = np.array([min(jac['F'][tj.find_nearest(Vector(v))[2]], key=lambda i: np.linalg.norm(jac['V'][i] - v)) for v in P[k]['V']])
flat = ('crouch', 'arms', 'stand'); q16 = lambda a, k='': np.round(np.clip((np.asarray(a, 'f8') if k in flat else g(np.asarray(a, 'f8'))) * 16000, -32767, 32767)).astype('<i2'); blob = bytearray(); head = dict(bones=BONES, parent=[BI[PARENT[b]] if b in PARENT else -1 for b in BONES], joints=[[round(float(x), 5) for x in g(J[b][None])[0]] for b in BONES], poses={k: [round(float(x), 5) for m in M for x in m[:3].ravel()] for k, M in KEY.items()}, parts={})
def add(a): global blob; o = len(blob); blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4); return o
for k, p in P.items():
    w = p['W']; ix = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, ix, 1); ww = ww / ww.sum(1, keepdims=True); ww = np.round(ww * 255).astype(int); ww[:, 0] += 255 - ww.sum(1); F = np.array([f if len(f) == 4 else (f[0], f[1], f[2], f[2]) for f in p['F']], '<u2')
    head['parts'][k] = dict(n=len(p['V']), f=len(F), quads=add(F), wi=add(ix.astype('u1')), ww=add(ww.astype('u1')), ao=add(np.round(np.clip(p['ao'], 0, 1) * 255).astype('u1')), loose=add(np.round(p['loose'] * 255).astype('u1')), shapes={'base': add(q16(p['V'])), **{s: add(q16(a, s)) for s, a in p['S'].items()}}, **({'uv': add(np.round(np.clip(p['uv'], 0, 1) * 65535).astype('<u2'))} if 'uv' in p else {}), **({'near': add(p['near'].astype('<u2'))} if 'near' in p else {}))
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4); os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(struct.pack('<I', len(h)) + h + blob); print('wrote', path, len(h) + 4 + len(blob))
