# Writes the machine into assets/sled/sled.png: a lossless picture is only the box, like the rider's file. Inside: length of the header, the header (JSON), the arrays.
# Of parts that exist left and right only the right one is stored. Numbers are stored as steps from one point to the next, high and low bytes apart, because that packs well.
import json, zlib, struct, os, time, math, numpy as np
import kit, machine, track
R = 2.  # positions run from -2 m to 2 m
def oct(n):  # a direction as two numbers (octahedron, Meyer and others 2010)
    n = n / np.abs(n).sum(1)[:, None]; f = n[:, 2] < 0; x, y = n[:, 0].copy(), n[:, 1].copy(); sx, sy = np.where(x >= 0, 1, -1), np.where(y >= 0, 1, -1); x[f], y[f] = ((1 - np.abs(n[f, 1])) * sx[f]), ((1 - np.abs(n[f, 0])) * sy[f]); return np.stack([x, y], 1)
def corners(o):  # one point for every different corner, in the order in which the triangles use them
    ci, n = np.asarray(o['ci']), np.round(oct(np.asarray(o['cn'], float)) * 2047).astype(int); u = np.array([p for t in o['tu'] for p in t]) if o['tu'] is not None else np.zeros((len(ci), 2)); uq = np.round(np.clip((u + 4) / 9, 0, 1) * 65535).astype(int); key, first, idx = {}, [], []
    for c, k in enumerate(zip(ci, n[:, 0], n[:, 1], uq[:, 0], uq[:, 1])):
        i = key.get(k)
        if i is None: i = key[k] = len(first); first.append(c)
        idx.append(i)
    f = np.array(first); return dict(p=np.round(o['v'][ci[f]] / R * 32767).astype(int), n=n[f], uv=uq[f], w=np.round(o['w'][ci[f]] * 255).astype(int), ao=np.round(o['ao'][f] * 255).astype(int), snow=np.round(np.clip(o['sky'][f] * o['snow'], 0, 1) * 255).astype(int), wear=np.round(np.clip((o['cv'][ci[f]] - 90) / 500, 0, 1) * 255).astype(int), i=np.array(idx))
def step(a):  # differences along the first axis, folded so that small ones of either sign are small numbers
    d = np.diff(np.asarray(a, np.int64), axis=0, prepend=np.zeros((1,) + np.shape(a)[1:], np.int64)); d = ((d + 32768) & 65535) - 32768; return np.where(d >= 0, d * 2, -d * 2 - 1)
def split(z): z = z.T.reshape(-1); assert z.min() >= 0 and z.max() < 65536, (z.min(), z.max()); return (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes()
def write(levels, tracks, out, shade, curve, both):
    parts = ['body']; mats = kit.MATS; blob = b''; head = dict(points={k: [round(float(x), 5) for x in v] for k, v in machine.P.items()}, mats=mats, parts=parts, belt=dict(pitch=track.P2, count=track.N2, half=track.HALF, lug=track.LUG), levels=[], tracks=[])
    def part(n):
        if n not in parts: parts.append(n)
        return parts.index(n)
    def group(P, belt):
        nonlocal blob; rows = []; C = []
        for o in sorted(P, key=lambda o: (o['part'] == 'glass', o['mir'])): c = corners(o); C.append(c); rows.append([len(c['p']), len(c['i']) // 3, 0 if o['part'] == 'glass' else part(o['part']), 0 if o['part'] == 'glass' else part(o['to']) if o['to'] != 'sink' else 255, mats.index(o['mat']), int(o['dec']), int(round(o['heat'] * 255)), (1 if o['mir'] else 0) + (2 if o['part'] == 'glass' else 0)])
        g = dict(pieces=rows, at={}); cat = lambda k: np.concatenate([c[k] for c in C])
        def put(k, b): nonlocal blob; g['at'][k] = len(blob); blob += b
        put('p', split(np.concatenate([step(c['p']) for c in C]))); put('n', split(np.concatenate([step(c['n']) for c in C]))); put('uv', split(np.concatenate([step(c['uv']) for c, r in zip(C, rows) if r[5]] or [np.zeros((0, 2), int)])) if any(r[5] for r in rows) else b'')
        for k in ('w', 'ao', 'snow', 'wear'): put(k, np.concatenate([(np.diff(c[k], prepend=0) & 255).astype(np.uint8) for c in C]).tobytes())
        z = []
        for c in C:  # how far below the highest point used so far
            top = 0
            for i in c['i']: z.append(top - i); top = max(top, i + 1)
        put('i', split(np.array(z))); g['points'] = int(sum(r[0] * (2 if r[7] & 1 else 1) for r in rows)); g['triangles'] = int(sum(r[1] * (2 if r[7] & 1 else 1) for r in rows)); return g
    for lv, (P, B) in enumerate(zip(levels, tracks)):
        t = time.time(); kit.LV = lv; loop = [q for o in B if o['mat'] == 'track' for q in track.looped(o, machine.P)]; shade(P, loop);
        flat = [{**o, 'v': o['v'] + (0, 0, k * 2 * track.P2), 'mir': False} for o in B for k in (-1, 1)]; shade(B, flat, far=.09)
        for o in P + B: o['cv'] = curve(o)
        head['levels'].append(group(P, False)); head['tracks'].append(group(B, True)); print('level', lv, head['levels'][-1]['points'], 'points', head['levels'][-1]['triangles'], 'triangles, track', head['tracks'][-1]['points'] * track.N2 // 2, head['tracks'][-1]['triangles'] * track.N2 // 2, round(time.time() - t, 1), 's')
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); d = struct.pack('<I', len(h)) + h + blob; W = 1024 * 4; d += b'\0' * (-len(d) % W); H = len(d) // W; raw = b''.join(b'\0' + d[i * W:(i + 1) * W] for i in range(H)); z = zlib.compress(raw, 9); ch = lambda t, b: struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t + b)); os.makedirs(out, exist_ok=True); f = os.path.join(out, 'sled.png')
    with open(f, 'wb') as fh: fh.write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', 1024, H, 8, 6, 0, 0, 0)) + ch(b'IDAT', z) + ch(b'IEND', b''))
    print(f, os.path.getsize(f), 'bytes, unpacked', len(d), 'header', len(h))
