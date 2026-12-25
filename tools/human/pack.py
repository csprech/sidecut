# Puts the body and all garments into one file for the game: assets/rider/rider.bin (a JSON header, then raw arrays), which topng.py turns into a picture.
# Garments come as a fine net whose first points are the coarse net: low detail simply stops there. Poses are shifts from the riding pose, sizes are shifts on the coarse net only.
# usage: pack.py base.blend dir out.bin
import sys, os, json, struct; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from cut import *
B = load(args[0]); d, path = args[1:3]; J = B['J']; quads = lambda F: [tuple(int(i) for i in f if i >= 0) for f in F]; pz = np.load(d + '/parts.npz'); gz = np.load(d + '/gear.npz'); P = {}
POSES = dict(ride=RIDE, half=HALF, crouch=CROUCH, arms=ARMS, stand=STAND); GP = dict(jacket=('ride', 'half', 'crouch', 'arms'), pants=('ride', 'half', 'crouch', 'stand'))
g = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1); C = np.array([[1., 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]]); MB = {k: pose(J, p) for k, p in POSES.items()}; KEY = {k: C @ M @ C.T for k, M in MB.items()}
def four(W):  # what the game gets: the four strongest bones, in steps of 1/255
    ix = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, ix, 1); w = np.round(w / w.sum(1, keepdims=True) * 255); w[:, 0] += 255 - w.sum(1); o = np.zeros_like(W); np.put_along_axis(o, ix, w / 255, 1); return o
def frame(W, M):  # how the cloth is turned at each point; the shader works it out the same way
    B = np.einsum('vb,bij->vij', W, M[:, :3, :3]); x = B[:, :, 0] / np.linalg.norm(B[:, :, 0], axis=1)[:, None]; z = np.cross(x, B[:, :, 1]); z /= np.linalg.norm(z, axis=1)[:, None]; return np.stack([x, np.cross(z, x), z], 2)
def iron(V, F, it=12):  # a pinch folded over on itself shows as a dark speck: smooth those points only, until they face the way the cloth round them does
    V = V.copy(); Q = np.array([(f[0], f[1], f[2], f[-1]) for f in F]); E = np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]]); E = np.concatenate([E, E[:, ::-1]]); n = np.bincount(E[:, 0], minlength=len(V))[:, None]; near = lambda A: np.stack([np.bincount(E[:, 0], A[E[:, 1], c], len(V)) for c in range(A.shape[1])], 1) / n; bad = 0
    for _ in range(it):
        fn = np.cross(V[Q[:, 2]] - V[Q[:, 0]], V[Q[:, 3]] - V[Q[:, 1]]); fn /= np.maximum(np.linalg.norm(fn, axis=1)[:, None], 1e-12); N = np.zeros_like(V)
        for c in range(4): np.add.at(N, Q[:, c], fn)
        N /= np.maximum(np.linalg.norm(N, axis=1)[:, None], 1e-9)
        for _ in range(3): N = near(N); N /= np.maximum(np.linalg.norm(N, axis=1)[:, None], 1e-9)
        worst = np.ones(len(V)); d = np.einsum('ij,ikj->ik', fn, N[Q]).min(1); [np.minimum.at(worst, Q[:, c], d) for c in range(4)]; m = worst < .05; bad = bad or int(m.sum())
        if not m.any(): break
        w = np.clip(m * 1. + near(m[:, None] * 1.).ravel(), 0, 1)[:, None] * .6; V = V * (1 - w) + near(V) * w
    print('  ironed', bad, '->', int(m.sum())); return V
def calm(V, F, w, over, it=60):  # evens out where a hem bunched up; its edge is evened out along itself, so it does not shrink. over: (V, F) of the garment below, which it keeps clear of
    V = V.copy(); C = {}; w = w[:, None] * .6
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]): C[(min(a, b), max(a, b))] = C.get((min(a, b), max(a, b)), 0) + 1
    E = np.array(list(C)); rim = np.array(list(C.values())) == 1; edge = np.zeros(len(V), bool); edge[E[rim].ravel()] = True; k = rim | ~(edge[E[:, 0]] | edge[E[:, 1]]); a = np.concatenate([E[k], E[k][:, ::-1], E[~k][edge[E[~k][:, 1]]], E[~k][edge[E[~k][:, 0]]][:, ::-1]]); n = np.maximum(np.bincount(a[:, 0], minlength=len(V)), 1)[:, None]; t = BVHTree.FromPolygons([Vector(v) for v in over[0]], over[1]); m = np.nonzero(w.ravel() > .05)[0]
    for i in range(it):
        V += w * (np.stack([np.bincount(a[:, 0], V[a[:, 1], c], len(V)) for c in range(3)], 1) / n - V)
        if i % 6 == 5:
            for j in m:
                q, nn, _, d = t.find_nearest(Vector(V[j])); s = (Vector(V[j]) - q).dot(nn)
                if s < .007: V[j] += np.array(nn) * min(.03, .007 - s)
    return V
def outward(V, F):  # garments have to face outwards: tested on the flat pattern, from the axis of each limb
    a = np.array([J[b] for b in BONES]); near = a[np.argmin(((V[:, None] - a[None]) ** 2).sum(2), 1)]; o = (np.einsum('ij,ij->i', normals(V, F), V - near) > 0).mean(); return F if o > .5 else [f[::-1] for f in F]
def normals(V, F):
    Q = np.array([(f[0], f[1], f[2], f[-1]) for f in F]); fn = np.cross(V[Q[:, 2]] - V[Q[:, 0]], V[Q[:, 3]] - V[Q[:, 1]]); fn[Q[:, 2] == Q[:, 3]] = np.cross(V[Q[:, 1]] - V[Q[:, 0]], V[Q[:, 2]] - V[Q[:, 0]])[Q[:, 2] == Q[:, 3]]; n = np.zeros_like(V); [np.add.at(n, Q[:, c], fn) for c in range(4)]; return n / np.maximum(np.linalg.norm(n, axis=1)[:, None], 1e-12)
# ---------------------------------------------------------------- garments
for n in ('jacket', 'pants', 'hood'):
    z = np.load(f'{d}/{n}_n.npz'); r = lambda k: np.load(f'{d}/{n}_{k}.npy').astype('f8'); W, W0 = z['W'].astype('f8'), z['W0'].astype('f8'); L = z['L'].astype('f8'); F, F0 = quads(z['F']), quads(z['F0']); n0 = len(W0); F2 = outward(L, F); F0 = F0 if F2 is F else [f[::-1] for f in F0]; F = F2
    if n == 'hood':
        jk = P['jacket']; w = sm(1.565, 1.520, L[:, 2]) * sm(-.10, -.02, -L[:, 1]); S = {k: unskin(calm(skin(r(k + '_f'), W, MB['ride']), F, w, (jk['T']['ride'], jk['F'])), four(W), MB['ride']) for k in ('down', 'up')}; P[n] = dict(V=S['down'], F=F, F0=F0, n0=n0, W=four(W), S=dict(up=S['up']), L=L); continue
    W2 = W.copy()
    if n == 'jacket':  # the back of a jacket hangs from the hips; it does not swing under the seat with the thighs
        f = .9 * sm(-.05, .05, L[:, 1] - J['thighL'][1])
        for s in 'LR':
            for b in ('thigh', 'calf'): m = W[:, BI[b + s]] * f; W2[:, BI[b + s]] -= m; W2[:, BI['pelvis']] += m
    W4 = four(W2); T = {k: iron(skin(r(k + '_f'), W, MB[k]), F) for k in GP[n]}; V = unskin(T['ride'], W4, MB['ride']); p = P[n] = dict(V=V, F=F, F0=F0, n0=n0, W=W4, S={}, D={}, T=T, L=L)
    for k in GP[n][1:]:
        p['D'][k] = np.einsum('vji,vj->vi', frame(W4, KEY[k]), g(T[k]) - skin(g(V), W4, KEY[k]))
        if k == 'arms': x = np.abs(L[:, 0]) - .21; p['D'][k] += np.stack([.703 * np.sign(L[:, 0]), x * 0 - .711, x * 0], 1) * (.075 * sm(.0, .26, x * .703 + (1.428 - L[:, 2]) * .711) * sm(.17, .25, x + .21))[:, None]  # a raised sleeve slides down, but the cuff strap stops it at the glove
        print(n, k, 'shift up to', np.linalg.norm(p['D'][k], axis=1).max().round(3))
    b0 = skin(r('ride_c'), W0, MB['ride']); inv = np.linalg.inv(np.einsum('vb,bij->vij', W4[:n0], MB['ride'])[:, :3, :3])
    for k in ('slim', 'wide', 'short', 'long'): p['S'][k] = np.einsum('vij,vj->vi', inv, iron(skin(r(k + '_c'), W0, MB['ride']), F0) - iron(b0, F0))
Vb, Fb, Wb = gear(d)[0]; P['boots'] = dict(V=Vb, F=Fb, W=four(Wb.astype('f8')), L=np.concatenate([gz['bL']] * 2), M=np.concatenate([gz['bM']] * 2))
for k in sorted({k.rsplit('_', 1)[0] for k in pz.files}): P[k] = dict(V=pz[k + '_V'].astype('f8'), F=quads(pz[k + '_F']), W=four(pz[k + '_W'].astype('f8')), **{a: pz[f'{k}_{a}'] for a in 'NM' if f'{k}_{a}' in pz.files})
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
P['head'] = dict(V=np.array(V, 'f8'), F=F, W=four(np.array(W, 'f8')), uv=np.array(U))
# ---------------------------------------------------------------- shading in the corners: how much sky each point sees, for garments in every pose they were draped in
kF = [tuple(int(i) for i in f)[::-1] for f in gz['kF']]; kV = wld(gz['kV'] - [0, UP, 0]); kW = np.zeros((len(kV), len(BONES))); kW[:, BI['footL']] = 1; bnd = both(kV, kF, kW); rng = np.random.default_rng(1); dirs = rng.normal(size=(32, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]; dirs[:, 2] += .15; dirs /= np.linalg.norm(dirs, axis=1)[:, None]
at = lambda q, k: P[q]['T'][k] if k in P[q].get('T', {}) else skin(P[q]['V'], P[q]['W'], MB[k])
def sky(name, k, V=None, F=None, far=.42, flip=1):
    alt = {'gaiterup': 'gaiterdown', 'gaiterdown': 'gaiterup', 'strap': 'strapcap beanie', 'strapcap': 'strap helmet', 'beanie': 'helmet strap', 'head': 'gaiterup'}.get(name, '').split(); base = ['jacket', 'pants', 'boots', 'head', 'helmet', 'lens', 'frame', 'strap', 'gaiterup'] + (['bag'] if name in ('bag', 'straps') else []); base = [q for q in base if q not in alt] + ([name] if name in P and name not in base else []); vs, fs = [], []; n0 = 0
    for V_, F_ in [(at(q, k), P[q]['F']) for q in base] + [(skin(bnd[0], bnd[2], MB[k]), bnd[1])]: vs += [Vector(v) for v in V_]; fs += [tuple(i + n0 for i in f) for f in F_]; n0 += len(V_)
    t = BVHTree.FromPolygons(vs, fs); X = at(name, k) if V is None else V; N = normals(X, P[name]['F'] if F is None else F) * flip; ao = np.zeros(len(N)); D_ = dirs @ N.T
    for i in range(len(N)):
        s = 0; o = Vector(X[i] + N[i] * .0025); c = D_[:, i]
        for a, x in zip(dirs, c): h = t.ray_cast(o, Vector(a if x > 0 else -a), far)[3]; s += abs(x) * (1 if h is None else (h / far) ** .6)
        ao[i] = s / max(np.abs(c).sum(), 1e-6)
    return ao
for k, p in P.items(): p['ao'] = np.stack([sky(k, q) for q in GP.get(k, ('ride',))], 1); k == 'hood' and p.update(ao=np.stack([np.maximum(.22, np.maximum(sky(k, 'ride', q), sky(k, 'ride', q, flip=-1))) for q in (skin(p[a]['up'] if a == 'S' else p[a], p['W'], MB['ride']) for a in 'VS')], 1)); print(k, len(p['V']), 'ao', p['ao'].mean(0).round(2), flush=True)
aob = sky('boots', 'ride', skin(bnd[0], bnd[2], MB['ride']), bnd[1])[:len(kV)]
skinV = [Vector(v) for v in B['V']]; body = BVHTree.FromPolygons(skinV + [Vector(v) for v in Vb], list(B['F']) + [tuple(i + len(skinV) for i in f) for f in Fb])  # room between cloth and body, up to 15 cm
for k in ('jacket', 'pants', 'hood'): P[k]['gap'] = np.array([body.find_nearest(v)[3] for v in P[k]['V']])
jac = P['jacket']; tj = BVHTree.FromPolygons([Vector(v) for v in jac['V'][:jac['n0']]], jac['F0'])
for k in ('bag', 'straps', 'hood'): P[k]['near'] = np.array([min(jac['F0'][tj.find_nearest(Vector(v))[2]], key=lambda i: np.linalg.norm(jac['V'][i] - v)) for v in P[k]['V']])
# ---------------------------------------------------------------- the file
q16 = lambda a: np.round(np.clip(np.asarray(a, 'f8') * 16000, -32767, 32767)).astype('i4'); blob = bytearray(); head = dict(bones=BONES, parent=[BI[PARENT[b]] if b in PARENT else -1 for b in BONES], joints=[[round(float(x), 5) for x in g(J[b][None])[0]] for b in BONES], poses={k: [round(float(x), 5) for m in M for x in m[:3].ravel()] for k, M in KEY.items()}, parts={})
def add(a): global blob; o = len(blob); blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4); return o
def parents(F, n0, n):  # the points of the coarse net a finer one lies between
    A = np.full((n, 4), -1); F = np.array(F)
    for c in range(0, len(F), 4):
        q = F[c:c + 4]; cor = [int(f[f < n0][0]) for f in q]
        for f, a in zip(q, cor):
            for i in f:
                if i >= n0 and a not in A[i]: A[i][np.argmax(A[i] < 0)] = a
    for i in range(n0, n):
        k = (A[i] >= 0).sum()
        if k == 2: A[i, 2:] = A[i, :2]
    A[:n0] = np.arange(n0)[:, None]; return A
def pts(a, p):  # points as small numbers: each one as its distance from the point before, on a fine net from the middle of its neighbours; low and high bytes apart, which packs well
    a = q16(a); n0 = p.get('n0', len(a)); r = a.copy(); r[1:n0] = a[1:n0] - a[:n0 - 1]
    if len(a) > n0: r[n0:] = a[n0:] - (a[p['up'][n0:]].sum(1) >> 2)
    r = ((r + 32768) & 65535).T.ravel(); return add(np.concatenate([r & 255, r >> 8]).astype('u1'))
def nor(N): return add(np.round(np.clip(N, -1, 1) * 32767).astype('<i2'))
P['binding'] = dict(V=None)
for k, p in P.items():
    if k == 'binding': V, F, W, h = gz['kV'].astype('f8'), kF, None, dict(ao=add(np.round(aob * 255).astype('u1')), mat=add(gz['kM'].astype('u1')), uv=pts(np.concatenate([gz['kU'], gz['kU'][:, :1] * 0], 1) * .25, {})); F = [f[::-1] for f in F]
    else:
        V, F, W = g(p['V']), p['F'], p['W']; ix = np.argsort(-W, 1)[:, :4]; ww = np.round(np.take_along_axis(W, ix, 1) * 255).astype(int); h = dict(wi=add(ix.T.astype('u1')), ww=add(ww.T.astype('u1')), ao=add(np.round(np.clip(p['ao'], 0, 1) * 255).astype('u1').T))
        if 'n0' in p: p['up'] = parents(p['F'], p['n0'], len(V)); h['n0'] = p['n0']; h['quads0'] = add(np.array(p['F0'], '<u2')); h['f0'] = len(p['F0'])
        for a, key, fn in (('gap', 'gap', lambda x: np.round(np.clip(x / .15, 0, 1) * 255).astype('u1')), ('M', 'mat', lambda x: x.astype('u1')), ('near', 'near', lambda x: x.astype('<u2')), ('uv', 'uv', lambda x: np.round(np.clip(x, 0, 1) * 65535).astype('<u2'))):
            if a in p: h[key] = add(fn(p[a]))
        if 'N' in p: h['nor'] = nor(g(p['N'].astype('f8')))
    S = {'base': pts(V, p)}
    if 'L' in p: S['L'] = pts(g(p['L']) if k != 'boots' else p['L'], p)
    for s, a in p.get('S', {}).items(): S[s] = pts(g(a), dict(n0=len(a)) if len(a) == p['n0'] else p)
    for s, a in p.get('D', {}).items(): S[s] = pts(a, p)
    head['parts'][k] = dict(n=len(V), f=len(F), quads=add(np.array([f if len(f) == 4 else (f[0], f[1], f[2], f[2]) for f in F], '<u2')), shapes=S, **h)
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4); os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(struct.pack('<I', len(h)) + h + blob); print('wrote', path, len(h) + 4 + len(blob))
