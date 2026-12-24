# Drapes the garments over the body with Blender's cloth solver and takes the results back to the bind pose.
# Each size starts from the one before it, so folds grow instead of appearing somewhere else, and blending two sizes keeps them sharp.
# usage: drape.py base.blend dir pants|jacket|hood [crouch: only that one again | first]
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
    def __init__(s, B, d): s.B, s.J, s.d = B, B['J'], d; bz = np.load(f'{d}/boots.npz'); s.boots = (bz['V'].astype('f8'), quads(bz['F']), bz['W'])
    def run(s, name, start, pat, F, W, pin, p0, p1, end, under=None, stiff=1., grav=None, body=True, bend=1., slow=.5, q_=9):  # p0 to p1: poses
        # everything happens in the frame of the bone the garment hangs from, so the pattern itself can stay in the bind pose
        [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; hang = BI['pelvis' if name == 'pants' else 'spine2']; still = p0 is p1; go = int(end * slow); M0 = lambda f: pose(s.J, mix(p0, p1, float(sm(3, go, f)))); inv = lambda f: np.linalg.inv(M0(f)[hang]); M = lambda f: np.einsum('ij,bjk->bik', inv(f), M0(f)); up = lambda f: inv(f)[:3, :3]; fr = [1, end] if still else [1] + list(range(3, go + 3, 2)) + [end]
        def solid(nm, V, F, W, thick=.004, fric=6.):
            o = mesh(nm, V, F); keyed(o, fr, lambda f: skin(V, W, M(f))); o.modifiers.new('c', 'COLLISION'); c = o.collision; c.thickness_outer = thick; c.thickness_inner = .02; c.cloth_friction = fric; c.damping = .3
        if body: solid('body', s.B['V'], list(s.B['F']), s.B['W'])
        if name == 'pants':
            solid('boots', *s.boots, .003); n = 12; G = np.array([[(i / n - .5) * 1.5, (j / n - .5) * 1.3, -.024] for j in range(n + 1) for i in range(n + 1)]); w = np.zeros((len(G), len(BONES))); w[:, BI['footL']] = w[:, BI['footR']] = .5
            solid('floor', G, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)], w, .004, 9.)  # long legs pile up on it
        if under: solid('under', *under, .003, 2.5)
        o = mesh(name, start, F); keyed(o, [1, 2, end], lambda f: start if f == 1 else pat); g = o.vertex_groups.new(name='pin'); [g.add([i], float(p), 'REPLACE') for i, p in enumerate(pin) if p > .01]
        m = o.modifiers.new('cloth', 'CLOTH'); q = m.settings; q.quality = q_; q.mass = .22; q.air_damping = 1.6; q.tension_stiffness = q.compression_stiffness = 26 * stiff; q.shear_stiffness = 12 * stiff; q.bending_model = 'ANGULAR'; q.bending_stiffness = 1.1 * stiff * bend; q.tension_damping = q.compression_damping = 8; q.shear_damping = 6; q.bending_damping = 1.; q.vertex_group_mass = 'pin'; q.pin_stiffness = 1.; q.use_dynamic_mesh = True
        c = m.collision_settings; c.collision_quality = 4; c.distance_min = .006; c.use_self_collision = True; c.self_distance_min = .004; c.self_friction = 5; m.point_cache.frame_start = 1; m.point_cache.frame_end = end; sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, end; sc.render.fps = 30
        for f in range(1, end + 1):
            sc.gravity = up(f) @ np.array(grav(f) if grav else (0, 0, -9.81)); sc.frame_set(f)
        P = arr(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data).astype('f8'); return P, unskin(P, W, M(end)), M(end)  # P: as it lies, in the frame it hangs from
if __name__ == '__main__':
    t0 = time.time(); B = load(args[0]); d, name = args[1], args[2]; D = Drape(B, d); J = B['J']; z = np.load(f'{d}/{name}.npz'); V, F, W = z['V'].astype('f8'), quads(z['F']), z['W']; out = {}; A = bindpose(J); say = lambda k, P: print(name, k, round(time.time() - t0), 's, reaches', P.min(0).round(2), P.max(0).round(2))
    if name == 'hood':  # let go of it and it falls back over the shoulders; pulled up it rests on the helmet
        u = np.load(f'{d}/jacket_d.npz'); mid = u['w5l0'].astype('f8'); un = (mid, outward(u['L'].astype('f8'), quads(u['F']), J), u['W']); pin = sm(1.525, 1.495, V[:, 2] - .12 * V[:, 1])
        h = V[:, 2] - 1.50 - .12 * V[:, 1]; an = np.radians(float(args[3]) if len(args) > 3 else 140) * sm(-.01, .13, h); y, zz = V[:, 1] - .085, V[:, 2] - 1.525; S0 = np.stack([V[:, 0], .085 + y * np.cos(an) + zz * np.sin(an), 1.525 - y * np.sin(an) + zz * np.cos(an)], 1)  # start folded back at the nape, then let it fall
        P, R, _ = D.run('hood', S0, S0, F, W, pin, A, A, 80, under=un, stiff=1.6, bend=5.); out['down'] = R; say('down', P)
        P, R, _ = D.run('hood', V, V, F, W, np.maximum(pin, .8 * sm(-.045, -.07, V[:, 1])), A, A, 40, under=un, stiff=3., bend=16., grav=lambda f: (0, 0, -4)); out['up'] = R; say('up', P)
    else:
        size = size_jacket if name == 'jacket' else size_pants; under = None; Q = np.abs(V[:, 0]); wr, el = J['handL'], J['foreL']; Am = V * np.stack([np.sign(V[:, 0]), V[:, 0] * 0 + 1, V[:, 0] * 0 + 1], 1); t = (Am - el) @ (wr - el) / ((wr - el) @ (wr - el))
        pin = sm(1.485, 1.515, V[:, 2]) if name == 'jacket' else sm(.985, 1.02, V[:, 2])
        def slack(P):  # cloth for a deep squat: more over the seat and over the knees
            if name != 'pants': return P
            P = P.copy(); hp, kn = J['thighL'], J['calfL']; back = sm(-.05, .06, V[:, 1] - hp[1]); front = sm(.05, -.04, V[:, 1] - kn[1]); P[:, 2] -= .17 * back * sm(hp[2] + .07, hp[2] - .16, V[:, 2]) + .13 * front * sm(kn[2] + .10, kn[2] - .10, V[:, 2]); return P
        def go(key, start, w, l, p0, p1, end, **kw):  # the hand stops the cuff from sliding off
            un = None
            if name == 'jacket': u = np.load(f'{d}/pants_d.npz'); un = (u['w5l0'].astype('f8'), outward(u['L'].astype('f8'), quads(u['F']), J), u['W'])
            P, R, M = D.run(name, start, slack(size(J, V, w, l)) if key == 'crouch' else size(J, V, w, l), F, W, pin, p0, p1, end, under=un, **kw); out[key] = R; say(key, P); return P
        only = args[3] if len(args) > 3 else ''
        if only == 'crouch':  # keep the sizes, work out the deep pose again
            o = np.load(f'{d}/{name}_d.npz'); out.update({k: o[k] for k in o.files if k not in 'FWL'}); M = pose(J, RIDE); h = np.linalg.inv(M[BI['pelvis' if name == 'pants' else 'spine2']]); go('crouch', skin(out['w5l0'].astype('f8'), W, np.einsum('ij,bjk->bik', h, M)), .5, 0, RIDE, CROUCH, 150, slow=.7, q_=14, stiff=.55 if name == 'pants' else 1.)
        else: P = go('w0l0', size(J, V, 0, 0), 0, 0, A, RIDE, 90)
        if not only:
            a = go('w0l1', P, 0, 1, RIDE, RIDE, 60); P5 = go('w5l0', P, .5, 0, RIDE, RIDE, 60); go('w5l1', P5, .5, 1, RIDE, RIDE, 60); P1 = go('w10l0', P5, 1, 0, RIDE, RIDE, 60); go('w10l1', P1, 1, 1, RIDE, RIDE, 60)
            go('crouch', P5, .5, 0, RIDE, CROUCH, 90); go('arms' if name == 'jacket' else 'stand', P5, .5, 0, RIDE, ARMS if name == 'jacket' else STAND, 80)
    np.savez_compressed(f'{d}/{name}_d.npz', F=z['F'], W=W, L=z['V'], **{k: v.astype('f4') for k, v in out.items()}); print('done', name, round(time.time() - t0))
