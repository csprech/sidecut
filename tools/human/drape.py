# Drapes the garments over the body with Blender's cloth solver, on a net four times as fine as the one the game bends, and takes the results back to the bind pose.
# The usual size comes first; every other size and pose starts from it, so folds grow instead of appearing somewhere else.
# usage: drape.py base.blend dir pants|jacket|hood [only these results, comma separated: ride slim wide short long half crouch arms stand up down; ride_f: only its fine net]
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from cut import *
def curves(a): return a.fcurves if hasattr(a, 'fcurves') else [c for l in a.layers for s in l.strips for b in s.channelbags for c in b.fcurves]
def keyed(o, frames, fn, rest=None):  # the mesh follows fn(frame) exactly; rest: the pattern the cloth wants to be
    o.shape_key_add(name='Basis'); keys = []
    for f in frames: k = o.shape_key_add(name=f'f{f}'); k.data.foreach_set('co', fn(f).astype('f4').ravel()); keys.append(k)
    if rest is not None: k = o.shape_key_add(name='rest'); k.data.foreach_set('co', rest.astype('f4').ravel())
    sk = o.data.shape_keys; sk.use_relative = False
    for f, k in zip(frames, keys): sk.eval_time = k.frame; sk.keyframe_insert('eval_time', frame=f)
    for c in curves(sk.animation_data.action):
        for p in c.keyframe_points: p.interpolation = 'LINEAR'
quads = lambda F: [tuple(int(i) for i in f if i >= 0) for f in F]
def outward(V, F, J):  # a collider only pushes to the side its faces look at
    n = np.zeros_like(V); c = np.array([J[b] for b in BONES]); near = c[np.argmin(((V[:, None] - c[None]) ** 2).sum(2), 1)]
    for f in F: k = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]); n[list(f)] += k
    return F if (np.einsum('ij,ij->i', n, V - near) > 0).mean() > .5 else [f[::-1] for f in F]
class Drape:
    def __init__(s, B, d): s.B, s.J, s.d = B, B['J'], d; s.gear = gear(d, True, 'c')
    def run(s, name, start, pat, F, W, pin, p0, p1, end, under=None, stiff=1., grav=None, bend=1., slow=.6, q_=8, give=1.):  # p0 to p1: poses. give: how hard the cloth resists being pushed together in its own plane; folds finer than the net are taken up by that
        # everything happens in the frame of the bone the garment hangs from, so the pattern itself can stay in the bind pose
        [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; hang = BI['pelvis' if name == 'pants' else 'spine2']; still = p0 is p1; go = int(end * slow); M0 = lambda f: pose(s.J, mix(p0, p1, float(sm(3, go, f)))); inv = lambda f: np.linalg.inv(M0(f)[hang]); M = lambda f: np.einsum('ij,bjk->bik', inv(f), M0(f)); up = lambda f: inv(f)[:3, :3]; fr = [1, end] if still else [1] + list(range(3, go + 3, 2)) + [end]
        def solid(nm, V, F, W, thick=.004, fric=6., inner=.02):
            o = mesh(nm, V, F); keyed(o, fr, lambda f: skin(V, W, M(f))); o.modifiers.new('c', 'COLLISION'); c = o.collision; c.thickness_outer = thick; c.thickness_inner = inner; c.cloth_friction = fric; c.damping = .3
        solid('body', s.B['V'], list(s.B['F']), s.B['W'])
        if name == 'pants':
            solid('boots', *s.gear[0], .003); solid('highbacks', *s.gear[1], .003, 3., .035); n = 12; G = np.array([[(i / n - .5) * 1.5, (j / n - .5) * 1.3, -.040] for j in range(n + 1) for i in range(n + 1)]); w = np.zeros((len(G), len(BONES))); w[:, BI['footL']] = w[:, BI['footR']] = .5
            solid('floor', G, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)], w, .004, 9.)
        if under: solid('under', *under, .003, 2.5)
        o = mesh(name, start, F); keyed(o, [1, 2, end], lambda f: start if f == 1 else pat); g = o.vertex_groups.new(name='pin'); [g.add([i], float(p), 'REPLACE') for i, p in enumerate(pin) if p > .01]
        m = o.modifiers.new('cloth', 'CLOTH'); q = m.settings; q.quality = q_; q.mass = .22; q.air_damping = 1.4; q.tension_stiffness = 22 * stiff; q.compression_stiffness = 22 * stiff * give; q.shear_stiffness = 9 * stiff; q.bending_model = 'ANGULAR'; q.bending_stiffness = .55 * stiff * bend; q.tension_damping = q.compression_damping = 6; q.shear_damping = 5; q.bending_damping = .7; q.vertex_group_mass = 'pin'; q.pin_stiffness = 1.; q.use_dynamic_mesh = True
        c = m.collision_settings; c.collision_quality = 3; c.distance_min = .005; c.use_self_collision = True; c.self_distance_min = .0035; c.self_friction = 5; m.point_cache.frame_start = 1; m.point_cache.frame_end = end; sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, end; sc.render.fps = 30
        for f in range(1, end + 1):
            sc.gravity = up(f) @ np.array(grav(f) if grav else (0, 0, -9.81)); sc.frame_set(f)
        P = arr(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data).astype('f8'); return P, unskin(P, W, M(end)), M(end)  # P: as it lies, in the frame it hangs from
USUAL = dict(jacket=(.74, .5), pants=(.86, .6)); GIVE = .1; FINE = dict(jacket=150, pants=130)  # width and length of the size the fine folds are taken from: the middle of the sliders in the game. How much stiffer the finer net is: a net with half the mesh width bends far too easily, and crumples like tissue
if __name__ == '__main__':
    t0 = time.time(); B = load(args[0]); d, name = args[1], args[2]; only = args[3].split(',') if len(args) > 3 else None; D = Drape(B, d); J = B['J']; z = np.load(f'{d}/{name}.npz'); V, F, W = z['V'].astype('f8'), quads(z['F']), z['W']; A = bindpose(J); path = lambda k: f'{d}/{name}_{k}.npy'  # one file per result: _c the coarse net, _f the fine one, both as they lie, in the bind pose
    V1, F1, W1, G = finer(V, F, W, 1); V1 = relax(V1, F1, 3); W1 = relax(W1, F1, 4); W1 /= W1.sum(1, keepdims=True); (not only or 'ride' in only or name == 'hood') and np.savez_compressed(f'{d}/{name}_n.npz', F=np.array(F1), F0=np.array(F), W=W1.astype('f4'), L=V1.astype('f4'), G=G, W0=W, L0=V); say = lambda k, P: print(name, k, round(time.time() - t0), 's, reaches', P.min(0).round(2), P.max(0).round(2), flush=True); up1 = lambda P: relax(finer(P, F, W, 1)[0], F1, 2)
    if name == 'hood':  # let go of it and it falls back over the shoulders; pulled up it rests on the helmet
        u = np.load(f'{d}/jacket_n.npz'); un = (np.load(f'{d}/jacket_ride_f.npy').astype('f8'), outward(u['L'].astype('f8'), quads(u['F']), J), u['W'])
        pins = lambda V: sm(1.525, 1.495, V[:, 2] - .12 * V[:, 1])
        def folded(V): h = V[:, 2] - 1.50 - .12 * V[:, 1]; an = np.radians(120) * sm(-.01, .13, h); y, zz = (V[:, 1] - .085) * (1 - .25 * sm(.02, .20, h)), V[:, 2] - 1.525; return np.stack([V[:, 0], .085 + y * np.cos(an) + zz * np.sin(an), 1.525 - y * np.sin(an) + zz * np.cos(an)], 1)  # start folded back at the nape, then let it fall
        for k, S, pin, kw in (('down', folded, lambda V: pins(V), dict(stiff=4., bend=120.)), ('up', lambda V: V, lambda V: np.maximum(pins(V), .8 * sm(-.045, -.07, V[:, 1])), dict(stiff=3., bend=16., grav=lambda f: (0, 0, -4)))):
            if only and k not in only: continue
            for t in range(4):  # a stiff lining keeps its shape; if it slips through the shoulders it is let go once more, a little stiffer
                P, R, _ = D.run('hood', S(V), S(V), F, W, pin(V), A, A, 50 if k == 'down' else 40, under=un, **kw)
                if P[:, 2].min() > 1.40: break
                kw['bend'] *= 1.3
            np.save(path(k + '_c'), R.astype('f4')); np.save(path(k + '_f'), up1(R).astype('f4')); say(k, P)  # only smoothed: the finer net crumples it
    else:
        size = size_jacket if name == 'jacket' else size_pants; w, l = USUAL[name]; hang = BI['pelvis' if name == 'pants' else 'spine2']; still = lambda W, X, q: skin(X, W, np.einsum('ij,bjk->bik', np.linalg.inv(pose(J, q)[hang]), pose(J, q))); pins = lambda V: sm(1.485, 1.515, V[:, 2]) if name == 'jacket' else sm(.985, 1.02, V[:, 2]); un = None
        if name == 'jacket': u = np.load(f'{d}/pants_n.npz'); un = (np.load(f'{d}/pants_ride_f.npy').astype('f8'), outward(u['L'].astype('f8'), quads(u['F']), J), u['W'])
        def go(key, start, w, l, p0, p1, end, fine=True, **kw):
            if (only and key not in only) or (os.path.exists(path(key + '_c')) and not only):
                if not os.path.exists(path(key + '_c')): return
                P = still(W, np.load(path(key + '_c')).astype('f8'), p1)
            else: P, R, _ = D.run(name, start, size(J, V, w, l), F, W, pins(V), p0, p1, end, under=un, **kw); np.save(path(key + '_c'), R.astype('f4')); say(key, P)
            if fine and (not only or key + '_f' in only or key in only): P1, R, _ = D.run(name, up1(P), size(J, V1, w, l), F1, W1, pins(V1), p1, p1, 36, under=un, bend=FINE[name], give=GIVE, q_=6); np.save(path(key + '_f'), R.astype('f4')); say(key + ' fine', P1)
            return P
        S0 = size(J, V, w, l); t = sm(.42, .30, V[:, 2])[:, None] if name == 'pants' else np.zeros((len(V), 1)); S0 = S0 * (1 - t) + size(J, V, .1, l) * t; low = S0[:, 2].min(); S0[:, 2] = np.where((S0[:, 2] < .46) & (name == 'pants'), .46 - (.46 - S0[:, 2]) * (.46 - .19) / (.46 - low), S0[:, 2]); P = go('ride', S0, w, l, A, RIDE, 100, slow=.4)  # trouser legs start pushed up above the strap and drop onto it
        if not only or set(only) - {'ride', 'ride_f'}:
            go('slim', P, 0, l, RIDE, RIDE, 50, False); go('wide', P, 1, l, RIDE, RIDE, 50, False); go('short', P, w, 0, RIDE, RIDE, 50, False); go('long', P, w, 1, RIDE, RIDE, 50, False); H_ = go('half', P, w, l, RIDE, HALF, 80); go('crouch', H_, w, l, HALF, CROUCH, 90, q_=12); go('arms' if name == 'jacket' else 'stand', P, w, l, RIDE, ARMS if name == 'jacket' else STAND, 80)
    print('done', name, round(time.time() - t0))
