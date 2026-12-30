"""What people have built on a mountain, and what they call it: python tools/dem/osm.py <id> ...   (after land.py)
Adds to assets/land/<id>/land.json, in metres of the field: lifts, pistes, houses, roads and names, from OpenStreetMap (c) OpenStreetMap contributors, Open Database Licence 1.0.

  lifts   { n: name, k: chair | gondola | tram | drag | carpet, top: [x, z], foot: [x, z], t: [where its towers stand, 0 at the top to 1 at the foot], h: [how high each is], y: [the snow at the top, at every tower and at the foot], seats }
  pistes  { n, d: how hard, 0 green to 3 double black, w: metres across, g: 1 groomed, pts: [[x, z], ...] from the top down }
  houses  [x, z, yaw, metres across, metres along, metres high, the snow there above the sea, name or nothing]
  roads   { n, w, pts }, those a car can drive
  names   [text, kind: peak | place | lake | glacier | hut | pass, x, z]"""
import sys, os, json, math, re, time, urllib.parse, xml.etree.ElementTree as ET, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bake, land; from dem import fetch, M
CHAIR = {'chair_lift': 'chair', 'mixed_lift': 'chair', 'gondola': 'gondola', 'cable_car': 'tram', 't-bar': 'drag', 'j-bar': 'drag', 'platter': 'drag', 'drag_lift': 'drag', 'rope_tow': 'drag', 'magic_carpet': 'carpet'}
HARD = {'novice': 0, 'easy': 0, 'intermediate': 1, 'advanced': 2, 'expert': 3, 'freeride': 3, 'extreme': 3}
ROAD = {'motorway': 12, 'trunk': 11, 'primary': 10, 'secondary': 8, 'tertiary': 7, 'unclassified': 6, 'residential': 6, 'service': 5}

HOSTS = ['https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter']  # public servers that answer questions about the map
WANT = ['way[aerialway]', 'way["piste:type"~downhill]', 'relation["piste:type"~downhill]', 'relation[route=piste]', 'way[building]', 'way[highway~"^(' + '|'.join(ROAD) + ')$"]', 'nwr[natural~"^(glacier|water)$"][name]', 'node[natural~"^(peak|volcano|saddle|ridge|valley|arete|rock|cliff)$"][name]', 'node[mountain_pass=yes][name]', 'node[place~"^(village|hamlet|town|locality)$"][name]', 'node[tourism~"_hut$"][name]']
def ask(b):
    q = f'[out:xml][timeout:150][maxsize:400000000][bbox:{b}];(' + ''.join(w + ';' for w in WANT) + ');(._;>;);out;'; bad = None
    for turn in range(4):
        for h in HOSTS:
            try:
                r = fetch(h + '?data=' + urllib.parse.quote(q), 200)
                if b'<osm' in r[:400] and b'<remark>' not in r[-600:]: return r
                bad = 'a broken answer'
            except Exception as e: bad = e
        time.sleep(20 * (turn + 1))
    raise RuntimeError(f'no map server answers: {bad}')
def sheet(P, x0, z0, x1, z1):
    """What OpenStreetMap has in the box: nodes in metres of the field, ways and relations."""
    a = math.radians(P['bearing']); k = M * math.cos(math.radians(P['lat'])); c = [(math.cos(a) * x - math.sin(a) * z, -math.sin(a) * x - math.cos(a) * z) for x in (x0, x1) for z in (z0, z1)]; lo = [P['lon'] + e / k for e, _ in c]; la = [P['lat'] + n / M for _, n in c]; N, W, R = {}, {}, {}
    def take(r):
        for q in ET.fromstring(r.decode('utf8', 'replace')):  # map servers now and then break a letter in two
            t = {v.get('k'): v.get('v') for v in q.findall('tag')}
            if q.tag == 'node' and q.get('lat'): e, n = (float(q.get('lon')) - P['lon']) * k, (float(q.get('lat')) - P['lat']) * M; N[q.get('id')] = (math.cos(a) * e - math.sin(a) * n, -math.sin(a) * e - math.cos(a) * n, t)
            elif q.tag == 'way': W[q.get('id')] = ([v.get('ref') for v in q.findall('nd')], t)
            elif q.tag == 'relation': R[q.get('id')] = ([(v.get('type'), v.get('ref'), v.get('role')) for v in q.findall('member')], t)
    take(ask(f'{min(la):.5f},{min(lo):.5f},{max(la):.5f},{max(lo):.5f}')); return N, W, R
def thin(p, e):  # Douglas and Peucker
    p = np.asarray(p, float)
    if len(p) < 3: return p
    d = p[-1] - p[0]; l = np.hypot(*d); q = p - p[0]; o = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / l if l > 1e-6 else np.hypot(*q.T); i = int(o.argmax()); return np.array([p[0], p[-1]]) if o[i] < e else np.concatenate([thin(p[:i + 1], e)[:-1], thin(p[i:], e)])
def box(p):  # the smallest box round a ground plan: middle, heading, across, along
    p = np.asarray(p, float); best = None
    for i in range(len(p) - 1):
        d = p[i + 1] - p[i]; l = np.hypot(*d)
        if l < .5: continue
        d = d / l; u, v = p @ [-d[1], d[0]], p @ d; w, h = np.ptp(u), np.ptp(v)
        if best is None or w * h < best[0]: cu, cv = (u.max() + u.min()) / 2, (v.max() + v.min()) / 2; best = (w * h, cu * -d[1] + cv * d[0], cu * d[0] + cv * d[1], math.atan2(d[0], -d[1]), w, h)
    return best
def surface(id, J):
    """The snow at any spot of the squares, in metres above the sea."""
    x0, z0, x1, z1 = J['box']; c = J['cell']; n = 1024 // c; T = {}
    def at(x, z):
        u, v = (min(max(x, x0 + c), x1 - c) - x0) / c - .5, (min(max(z, z0 + c), z1 - c) - z0) / c - .5; i, j = math.floor(u), math.floor(v); o = 0
        for a, b, w in ((i, j, (1 - u + i) * (1 - v + j)), (i + 1, j, (u - i) * (1 - v + j)), (i, j + 1, (1 - u + i) * (v - j)), (i + 1, j + 1, (u - i) * (v - j))):
            k = (a // n, b // n)
            if k not in T: T[k] = land.data(id, f'{k[0]}_{k[1]}')[0]
            o += w * float(T[k][b % n, a % n])
        return o
    return at
TALL = (7, 8.5, 11, 14, 18, 23, 30, 40)  # how high a tower may be: src/render/built.js has one model for each
def hang(a, b, k, t, G):
    """Where the towers of a lift stand and how high, so that the rope keeps clear of the snow. t: those the map knows"""
    L = math.dist(a, b); H = 7 if k == 'drag' else 11 if k == 'chair' else 14; clear = 3.5 if k == 'drag' else 6.5 if k == 'chair' else 8
    if k == 'carpet': return [], [round(G(*a), 1), round(G(*b), 1)], []
    if not t and k != 'tram': n = max(2, round((L - 70) / 95)); t = [(38 + (L - 76) * i / n) / L for i in range(n + 1)]
    at = lambda v: G(a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v); S = [0, *t, 1]; y = [at(v) for v in S]; h = [4.35, *[7 if k == 'drag' else 8.5 if i in (0, len(t) - 1) else H for i in range(len(t))], 4.35]
    if k == 'tram': h[0] = h[-1] = 14
    for _ in range(12):  # a span that would touch the ground lifts the tower next to it that is nearer to the spot
        ok = True
        for i in range(len(S) - 1):
            n = max(3, int((S[i + 1] - S[i]) * L / 12)); span = (S[i + 1] - S[i]) * L; sag = min(1.35, span * span * .00015) if k != 'tram' else span * .025
            for q in range(1, n):
                e = q / n; low = (y[i] + h[i]) * (1 - e) + (y[i + 1] + h[i + 1]) * e - sag * 4 * e * (1 - e) - at(S[i] + (S[i + 1] - S[i]) * e)
                if low < min(clear, (h[i] * (1 - e) + h[i + 1] * e) * .55):
                    j = i if e < .5 and i > 0 else i + 1 if i + 1 < len(S) - 1 else i
                    if 0 < j < len(S) - 1 and h[j] < TALL[-1]: h[j] = next(v for v in TALL if v > h[j]); ok = False
                    break
        if ok: break
    return [round(v, 4) for v in t], [round(v, 1) for v in y], h[1:-1]
num = lambda s, o=None: float(m.group()) if (m := re.search(r'\d+(\.\d+)?', str(s or ''))) else o
def osm(id):
    P = bake.place(id); f = f'{bake.ROOT}/assets/land/{id}/land.json'; J = json.load(open(f, encoding='utf8')); P.update({k: J[k] for k in ('lat', 'lon', 'bearing')}); x0, z0, x1, z1 = J['box']; N, W, R = sheet(P, x0, z0, x1, z1); r1 = lambda v: round(float(v), 1)
    H = land.wide(id); high = lambda x, z: float(H(x, z)); G = surface(id, J); inn = lambda x, z, m=0: x0 + m < x < x1 - m and z0 + m < z < z1 - m; path = lambda ids: [N[i][:2] for i in ids if i in N]
    lifts, pistes, houses, roads, names = [], [], [], [], []; mate = {}  # which way belongs to a named run
    for m, t in R.values():
        if t.get('piste:type') == 'downhill' or t.get('route') == 'piste':
            for k, i, _ in m:
                if k == 'way': mate[i] = t
    dead = lambda t: any(k in t for k in ('disused', 'abandoned', 'razed', 'demolished')) or t.get('disused') == 'yes' or t.get('abandoned') == 'yes'
    for i, (nd, t) in W.items():
        p = path(nd)
        if len(p) < 2: continue
        closed = nd[0] == nd[-1] and len(p) > 3; t = {**{k: v for k, v in mate.get(i, {}).items() if k.startswith('piste:') or k == 'name'}, **t}; k = CHAIR.get(t.get('aerialway'))
        if k and not dead(t) and not closed:
            a, b = p[0], p[-1]; L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < (40 if k in ('drag', 'carpet') else 150) or not (inn(*a, 40) and inn(*b, 40)): continue
            if high(*a) < high(*b): a, b, p, nd = b, a, p[::-1], nd[::-1]
            d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); tw = [((N[q][0] - a[0]) * d[0] + (N[q][1] - a[1]) * d[1]) / L for q in nd[1:-1] if q in N and N[q][2].get('aerialway') == 'pylon']; o = {'n': t.get('name', ''), 'k': k, 'top': [r1(a[0]), r1(a[1])], 'foot': [r1(b[0]), r1(b[1])]}
            o['t'], o['y'], o['h'] = hang(a, b, k, [v for v in sorted(tw) if .012 < v < .988] if len(tw) > 1 or k == 'tram' else [], G)
            s = num(t.get('aerialway:occupancy'));  o.update({'seats': int(s)} if s and k == 'chair' else {}); lifts.append(o)
        elif 'downhill' in t.get('piste:type', '') and not closed and t.get('area') != 'yes' and not dead(t):
            q = thin(p, 2.5); L = float(np.hypot(*np.diff(q, axis=0).T).sum())
            if L < 60 or not all(inn(*v, 8) for v in q): continue
            if high(*q[0]) < high(*q[-1]): q = q[::-1]
            hard = HARD.get(t.get('piste:difficulty'), 1); gr = t.get('piste:grooming', ''); g = 0 if gr in ('backcountry', 'mogul', 'no') or not gr and hard > 1 else 1; w = num(t.get('width') or t.get('piste:width')); o = {'n': t.get('piste:name') or t.get('name') or '', 'd': hard, 'w': int(min(70, max(8, w or (32, 36, 34, 28)[hard]))), 'pts': [[r1(a), r1(b)] for a, b in q]}; o.update({'g': 1} if g else {}); pistes.append(o)
        elif t.get('building') and closed and t['building'] not in ('no', 'ruins'):
            q = box(p)
            if not q or q[4] * q[5] < 12 or not inn(q[1], q[2], 30): continue
            h = num(t.get('height')) or (num(t.get('building:levels')) or (1.4 if q[4] * q[5] < 180 else 2.2 if q[4] * q[5] < 900 else 3)) * 3 + 1; houses.append([r1(q[1]), r1(q[2]), round(q[3], 3), r1(q[4]), r1(q[5]), r1(min(h, 45)), r1(G(q[1], q[2]))] + ([t['name']] if t.get('name') else []))
        elif t.get('highway') in ROAD and not dead(t):
            if t['highway'] == 'service' and t.get('service') in ('driveway', 'parking_aisle'): continue
            q = [v for v in p if inn(*v, 4)]
            if len(q) > 1: roads.append({'n': t.get('name') or t.get('ref') or '', 'w': ROAD[t['highway']], 'pts': [[r1(a), r1(b)] for a, b in thin(q, 2.5)]})
        if t.get('name') and closed:
            c = np.mean(p[:-1], 0); s = abs(sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(p, p[1:]))) / 2; kind = 'glacier' if t.get('natural') == 'glacier' else 'lake' if t.get('natural') == 'water' and s > 8000 else None
            if kind and inn(*c): names.append([t['name'], kind, round(float(c[0])), round(float(c[1]))])
    for x, z, t in N.values():
        k = 'peak' if t.get('natural') in ('peak', 'volcano') else 'pass' if t.get('natural') == 'saddle' or t.get('mountain_pass') == 'yes' else 'glacier' if t.get('natural') == 'glacier' else 'hut' if t.get('tourism') in ('alpine_hut', 'wilderness_hut') else 'place' if t.get('place') in ('village', 'hamlet', 'town', 'locality') or t.get('natural') in ('ridge', 'valley', 'arete', 'rock', 'cliff') else None
        if k and t.get('name') and inn(x, z): names.append([t['name'], k, round(x), round(z)])
    for m, t in R.values():
        if t.get('natural') in ('glacier', 'water') and t.get('name'):
            q = [v for k, i, _ in m if k == 'way' and i in W for v in path(W[i][0])]
            if q and inn(*np.mean(q, 0)): names.append([t['name'], 'glacier' if t['natural'] == 'glacier' else 'lake', *[round(float(v)) for v in np.mean(q, 0)]])
    seen = set(); names = [n for n in names if not ((n[0], n[1]) in seen or seen.add((n[0], n[1])))]; J.update({'lifts': lifts, 'pistes': pistes, 'houses': houses, 'roads': roads, 'names': names}); open(f, 'w', encoding='utf8', newline='\n').write(json.dumps(J, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f"{id}: {len(lifts)} lifts, {len(pistes)} runs ({sum(sum(math.dist(a, b) for a, b in zip(p['pts'], p['pts'][1:])) for p in pistes) / 1000:.0f} km), {len(houses)} houses, {len(roads)} roads, {len(names)} names, {os.path.getsize(f) / 1e3:.0f} kB"); return J
if __name__ == '__main__': [osm(i) for i in sys.argv[1:]]
