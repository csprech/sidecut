# Builds assets/sound/ from field recordings (CC0, listed in assets/sound/README.txt): python tools/sound/pack.py <folder with id.mp3 files> [ffmpeg]
# Two things come out. tex.png: how snow, steel and cloth flicker, as 20 band envelopes at 500 a second; the game puts fresh noise through them, so nothing loops and any speed or edge can be made.
# hits.png: short one-off sounds (steps, shovel, voices, birds) as 8-bit mu-law. Both are ordinary grey PNG files so that any plain web server sends them, and they are read back as bytes.
import sys, os, json, zlib, struct, subprocess, numpy as np
SRC = sys.argv[1]; FF = sys.argv[2] if len(sys.argv) > 2 else 'ffmpeg'; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'sound'); SR = 48000
_c = {}
def load(i):
    if i not in _c: _c[i] = np.frombuffer(subprocess.run([FF, '-loglevel', 'error', '-i', f'{SRC}/{i}.mp3', '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'], capture_output=True).stdout, dtype=np.float32).astype(float)
    return _c[i]
def png(name, a): # 8-bit grey, rows as they are
    h, w = a.shape; ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    raw = np.zeros((h, w + 1), np.uint8); raw[:, 0] = 1; raw[:, 1:] = np.diff(np.concatenate([np.zeros((h, 1), np.uint8), a], 1).astype(np.int16), axis=1).astype(np.uint8); alt = np.zeros((h, w + 1), np.uint8); alt[:, 1:] = a
    z = min((zlib.compress(r.tobytes(), 9) for r in (raw, alt)), key=len); open(os.path.join(OUT, name), 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 0, 0, 0, 0)) + ch(b'IDAT', z) + ch(b'IEND', b'')); print(name, w, 'x', h, len(z) // 1024, 'KB')
# ---- textures
NB = 20; F = 60 * (14000 / 60) ** (np.arange(NB) / (NB - 1)); R = F[1] / F[0]; ER = 500; HOP = SR // ER; TB = [(80, 160), (160, 320), (320, 640), (640, 1250), (1250, 2500), (2500, 5000), (5000, 10000)]
def bands(x):
    n = len(x) // HOP * HOP; X = np.fft.fft(x[:n]); f = np.abs(np.fft.fftfreq(n, 1 / SR)); l = np.log(np.maximum(f, 1) / F[0]) / np.log(R); P = []
    for b in range(NB): w = np.sin(np.clip(1 - np.abs(l - b), 0, 1) * np.pi / 2) * 2; w[n // 2:] = 0; P.append((np.abs(np.fft.ifft(X * w)) ** 2).reshape(-1, HOP).mean(1))
    return np.array(P)
def sm(p, s):
    if s <= .3: return p
    k = np.arange(-int(4 * s) - 1, int(4 * s) + 2); g = np.exp(-.5 * (k / s) ** 2); g /= g.sum(); return np.convolve(np.pad(p, len(k) // 2, mode='reflect'), g, 'valid')
def env(x, lo, hi, fs=400):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X = X * ((f >= lo) & (f < hi)); e = np.abs(np.fft.ifft(np.concatenate([X[:-1] * 2, np.zeros(len(X) - 1)]))); k = SR // fs; e = e[:len(e) // k * k].reshape(-1, k); return np.sqrt((e ** 2).mean(1))
def cv(x): x = x[:len(x) // 2 * 2]; return np.array([e.std() / e.mean() for e in (env(x, *b) for b in TB)])
def rend(A, n, seed): # the same two-pole bands on one noise that src/audio/dsp.js uses
    X = np.fft.rfft(np.random.default_rng(seed).standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR); y = np.zeros(n); t = np.arange(n) / HOP; q = 1 / (R ** .5 - R ** -.5)
    for b in range(NB): H = 1 / np.sqrt(1 + (q * (f / F[b] - F[b] / np.maximum(f, 1))) ** 2); y += np.fft.irfft(X * H, n) / np.sqrt((H * H).mean()) * np.interp(t, np.arange(A.shape[1]), A[b])
    return y
def texture(x, slow=.45, it=6): # noise in a band flickers by itself, so the envelopes are smoothed by what the band needs and then their depth is set until the rebuilt sound flickers as much as the recorded one
    P = bands(x); M = P.mean(1, keepdims=True); N = P / M; E = np.zeros_like(N)
    for b in range(NB):
        low = F[b] < 300; lo, hi = ((0, 7) if F[b] < 150 else (2, 8)) if low else (max(0, b - 1), min(NB, b + 2)); T = max(.0025, 1.6 / (250 if low else F[b] * (R ** .5 - R ** -.5) * 2.2)); w = np.exp(-.5 * ((np.arange(lo, hi) - b) / 1.6) ** 2); q = sm((N[lo:hi] * w[:, None]).sum(0) / w.sum(), T * ER / 2.5); E[b] = np.maximum(q / (sm(q, slow * ER) + 1e-9), 1e-4)
    p = np.sqrt(sm((x[:len(x) // HOP * HOP].reshape(-1, HOP) ** 2).mean(1), slow * ER) + 1e-12); n = len(p) * HOP; ref = cv(x[:n] / np.interp(np.arange(n) / HOP, np.arange(len(p)), p)); g = np.ones(NB) * .9; cb = np.log([np.sqrt(a * b) for a, b in TB]); shape = lambda: (lambda A: A / np.sqrt((A ** 2).mean(1, keepdims=True)))(E ** (g[:, None] / 2))
    for k in range(it): g = np.clip(g * np.interp(np.log(F), cb, np.clip(ref / cv(rend(shape(), n, k)), .6, 1.6)) ** .9, .15, 1.8)
    return shape(), 10 * np.log10(M[:, 0] + 1e-14)
def cut(i, segs, xf=.03):
    o = np.zeros(0)
    for a, b in segs:
        s = load(i)[int(a * SR):int(b * SR)].copy(); s /= np.sqrt((s * s).mean()); n = int(xf * SR); w = np.linspace(0, 1, n)
        if len(o): o[-n:] = o[-n:] * np.sqrt(1 - w) + s[:n] * np.sqrt(w); s = s[n:]
        o = np.concatenate([o, s])
    return o
def loud(i, a, b, thr=-14, least=.25):
    x = load(i)[int(a * SR):int(b * SR)]; p = sm((x[:len(x) // HOP * HOP].reshape(-1, HOP) ** 2).mean(1), 8); q = 10 * np.log10(p / np.percentile(p, 97) + 1e-9) > thr; o = []; s = None
    for k, v in enumerate(np.append(q, False)):
        if v and s is None: s = k
        if not v and s is not None:
            if (k - s) / ER > least: o.append((a + s / ER + .02, a + k / ER - .02))
            s = None
    return o
TEX = {'glide': lambda: cut('667729', [(109, 121)]), 'carve': lambda: cut('567839', [(92.2, 93.1), (94.1, 96.2), (97.2, 98.0), (99.2, 100.1), (100.9, 101.9), (103.1, 104), (151, 152), (152.4, 154)]), 'skid': lambda: cut('667729', [(140.5, 144.2), (144.6, 149.1)]),
       'ice': lambda: cut('570990', loud('570990', 60, 150)[:16]), 'soft': lambda: cut('718116', [(17.5, 32)]), 'rail': lambda: cut('828603', loud('828603', 0, 21.5, -18)), 'flap': lambda: cut('386797', [(0, 4.9)])}
# ---- one-off sounds: source, from, to, rate, high-pass
def seq(i, at, d, rate, hp): return [(i, a, a + d, rate, hp) for a in at]
HIT = {'step': seq('613849', (0, 1.91, 2.77, 6.4, 9.35), .55, 32000, 60), 'squeak': [('376186', a, b, 32000, 150) for a, b in ((12.95, 13.55), (14.46, 14.95), (24.0, 24.5), (32.05, 32.6), (33.12, 33.75))], 'soft': seq('773740', (.88, 4.17, 5.45, 8.5), .5, 32000, 60),
       'stab': seq('268056', (3.14, 7.05, 10.71, 14.27), .42, 32000, 60), 'scoop': [('775012', a, b, 32000, 90) for a, b in ((3.96, 4.75), (5.14, 5.9), (8.28, 9.05))], 'pat': [('775012', a, b, 32000, 90) for a, b in ((35.75, 35.98), (36.38, 36.6), (36.72, 36.98))],
       'strap': [('519453', a, b, 32000, 90) for a, b in ((1.42, 1.85), (5.66, 6.2), (7.38, 7.75))] + [('573134', 0, .62, 32000, 90)], 'puff': [('844843', a, b, 24000, 140) for a, b in ((25.12, 26.0), (31.84, 32.7), (41.16, 42.0), (44.68, 45.5))], 'breath': [('844843', a, b, 24000, 140) for a, b in ((6.2, 6.95), (9.15, 9.95), (12.28, 13.0))],
       'cheer': [('675102', a, b, 24000, 120) for a, b in ((14.05, 18.6), (31.15, 35.6), (41.75, 45.6))], 'claps': [('455659', 11.2, 17.2, 24000, 200)], 'gasp': [('763875', .5, 2.9, 24000, 120), ('764102', .85, 3.0, 24000, 120), ('324898', .6, 3.3, 24000, 120)], 'walla': [('834339', 5, 15, 20000, 200)], 'whoop': [('500645', a, b, 20000, 380) for a, b in ((1.65, 2.95), (4.95, 5.9), (13.1, 14.1))],
       'raven': [('519591', a, b, 24000, 250) for a, b in ((4.7, 6.35), (6.55, 7.75), (8.4, 8.8))], 'chick': [('703254', .02, 1.2, 32000, 1500)], 'tower': [('519459', 8.08, 10.1, 24000, 60)]}
def kw(x): # K weighting (BS.1770)
    X = np.fft.rfft(x, 2 * len(x)); z = np.exp(-1j * np.pi * np.arange(len(X)) / (len(X) - 1))
    for b, a in (((1.53512485958697, -2.69169618940638, 1.19839281085285), (1, -1.69065929318241, .73248077421585)), ((1., -2., 1.), (1, -1.99004745483398, .99007225036621))): X *= (b[0] + b[1] * z + b[2] * z * z) / (a[0] + a[1] * z + a[2] * z * z)
    return np.fft.irfft(X)[:len(x)]
def one(i, a, b, rate, hp):
    x = load(i)[int(max(0, a) * SR):int(b * SR)].copy(); n = len(x); X = np.fft.rfft(x, 2 * n); f = np.fft.rfftfreq(2 * n, 1 / SR); X *= (f / hp) ** 2 / (1 + (f / hp) ** 2); X *= 1 / (1 + (f / (rate * .47)) ** 24); x = np.fft.irfft(X)[:n]; k = int(.004 * SR); x[:k] *= np.linspace(0, 1, k); k = int(min(.25, .3 * n / SR) * SR); x[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    m = int(n * rate / SR); y = np.interp(np.arange(m) * SR / rate, np.arange(n), x); y *= .95 / np.abs(y).max(); w = int(.05 * rate); q = kw(np.interp(np.arange(int(m * SR / rate)) * rate / SR, np.arange(m), y)); w = int(.05 * SR); e = np.convolve(q * q, np.ones(w) / w, 'valid') if len(q) > w else np.array([(q * q).mean()])
    u = np.sign(y) * np.log1p(255 * np.abs(y)) / np.log(256); return np.clip(np.round(u * 127) + 128, 0, 255).astype(np.uint8), float(1 / np.sqrt(e.max())) # and the gain that makes its loudest moment unity
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); rows = []; ix = {'tex': {}, 'hit': {}}
    for k, f in TEX.items(): A, lv = texture(f()); a = np.clip(np.round((20 * np.log10(A + 1e-9) + 42) * 4), 0, 255).astype(np.uint8); ix['tex'][k] = {'row': len(rows) * NB, 'n': a.shape[1], 'lv': [round(float(v), 1) for v in lv - lv.max()]}; rows.append(a); print(k, a.shape[1] / ER, 's', ix['tex'][k]['lv'])
    W = max(r.shape[1] for r in rows); png('tex.png', np.concatenate([np.pad(r, ((0, 0), (0, W - r.shape[1]))) for r in rows])); at = 0; all = []
    for k, v in HIT.items():
        o = ix['hit'][k] = []
        for c in v: y, g = one(*c); o.append([at, len(y), c[3], round(g, 3)]); all.append(y); at += len(y)
    y = np.concatenate(all); W = 1024; png('hits.png', np.pad(y, (0, -len(y) % W), constant_values=128).reshape(-1, W)); json.dump(ix, open(os.path.join(OUT, 'index.json'), 'w', newline='\n'), separators=(',', ':')); print(at, 'samples', {k: [q[3] for q in v] for k, v in ix['hit'].items()})
