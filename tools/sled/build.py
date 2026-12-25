# Builds the snowmobile: blender -b --factory-startup -P tools/sled/build.py -- [out=assets/sled] [view=side,front,...] [to=picture prefix] [lv=0,1,2] [only=piece file]
import bpy, sys, os, math, time, json, zlib, struct, numpy as np
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D); import kit
from mathutils import Vector, Matrix
arg = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
def clear():
    for c in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for o in list(c): c.remove(o)
def shape(lv, what='machine'):  # every piece of the machine or of the track pattern at one level, with corner normals
    kit.LV = lv; kit.ALL.clear(); __import__(what).build(); wn = []
    for i, o in enumerate(kit.ALL):
        f = o['f']; tri = [(q[0], q[k], q[k + 1]) for q in f for k in range(1, len(q) - 1)]; o['tri'] = tri; tu = [(u[0], u[k], u[k + 1]) for u in o['uv'] for k in range(1, len(u) - 1)] if o['uv'] is not None else None
        m = bpy.data.meshes.new('m'); m.from_pydata([tuple(p) for p in o['v']], [], tri); m.update(); m.set_sharp_from_angle(angle=math.radians(o['sharp'])); ob = bpy.data.objects.new('p%d' % i, m); bpy.context.scene.collection.objects.link(ob); w = ob.modifiers.new('n', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 50; w.thresh = .01; wn.append(ob); o['tu'] = tu
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    for o, ob in zip(kit.ALL, wn):
        e = ob.evaluated_get(dg); m = e.to_mesh(); n = np.empty(len(m.loops) * 3, np.float32); m.corner_normals.foreach_get('vector', n); vi = np.empty(len(m.loops), np.int32); m.loops.foreach_get('vertex_index', vi); o['cn'] = n.reshape(-1, 3); o['ci'] = vi; e.to_mesh_clear()
    for ob in wn: me = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return list(kit.ALL)
def curve(o):  # how sharp each point sticks out (1/m): edges that get scratched
    v = o['v']; n = np.zeros_like(v); t = np.array(o['tri']); c = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], c)
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-15)[:, None]; w = np.zeros(len(v))
    for a, b in ((0, 1), (1, 2), (2, 0)):
        i, j = t[:, a], t[:, b]; d = v[i] - v[j]; l = np.maximum((d * d).sum(1), 1e-10); k = ((n[i] - n[j]) * d).sum(1) / l; np.maximum.at(w, i, k); np.maximum.at(w, j, k)
    return w
def both(P):  # the pieces and their mirror images, as one net of triangles with where each came from
    V, T, W, n = [], [], [], 0
    for i, o in enumerate(P):
        for s in ((1, -1) if o['mir'] else (1,)): v = o['v'] * (s, 1, 1); t = np.array(o['tri']); t = t if s > 0 else t[:, ::-1]; V.append(v); T.append(t + n); W.append((i, s, n, len(v))); n += len(v)
    return np.concatenate(V), np.concatenate(T), W
def shade(P, more=(), rays=64, far=.30):  # how much of the open sky and snow each corner sees (ao: 1 all, 0 none), and how open it is to falling snow
    from mathutils.bvhtree import BVHTree; V, T, W = both(list(P) + list(more)); tree = BVHTree.FromPolygons([tuple(p) for p in V], [tuple(int(i) for i in t) for t in T], all_triangles=True); g = (1 + 5**.5) / 2; H = []; cast = tree.ray_cast
    for i in range(rays): z = math.sqrt(1 - (i + .5) / rays); a = 2 * math.pi * i / g; r = math.sqrt(1 - z * z); H.append((r * math.cos(a), r * math.sin(a), z))
    H = np.array(H); U = [Vector((math.sin(a) * s, math.cos(math.asin(s)), math.cos(a) * s)) for s in (.15, .5) for a in (.3, 1.87, 3.44, 5.01)]
    for o in P:
        key = {}; ao = np.ones(len(o['ci'])); sky = np.ones(len(o['ci']))
        for c, (i, n) in enumerate(zip(o['ci'], o['cn'])):
            k = (int(i),) + tuple(np.round(n * 12).astype(int)); q = key.get(k)
            if q is None:
                x = np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0)); x /= np.linalg.norm(x); y = np.cross(n, x); a = (i * 2.399963) % 6.283; ca, sa = math.cos(a), math.sin(a); d = (H[:, :1] * ca - H[:, 1:2] * sa) * x + (H[:, :1] * sa + H[:, 1:2] * ca) * y + H[:, 2:] * n; p = Vector(o['v'][i] + n * .0022); s = 0.
                for r in d.tolist():
                    h = cast(p, r, far)
                    if h[0] is not None: s += 1 - (h[3] / far)**1.5
                q = key[k] = (1 - s / rays, sum(cast(p, u, 1.)[0] is None for u in U) / len(U) if o['snow'] else 0.)
            ao[c], sky[c] = q
        o['ao'], o['sky'] = ao, sky
    return P
COL = dict(paint=(.62, .085, .012), white=(.75, .76, .75), plastic=(.022, .023, .025), satin=(.03, .031, .034), alu=(.62, .63, .65), black=(.018, .018, .02), steel=(.55, .55, .56), rubber=(.018, .018, .018), vinyl=(.024, .024, .026), cloth=(.03, .03, .032), lens=(.7, .72, .75), chrome=(.8, .8, .8), lamp=(.9, .9, .9), tail=(.5, .01, .01), gauge=(.01, .01, .012), zinc=(.75, .55, .22), hot=(.3, .25, .2), accent=(.62, .085, .012), slide=(.5, .5, .48), dark=(.008, .008, .009), snow=(.85, .87, .9), grip=(.02, .02, .02), red=(.5, .02, .015), track=(.016, .016, .017), clip=(.5, .5, .52), gun=(.075, .08, .085), mesh=(.01, .01, .01), amber=(.8, .3, .02), pad=(.03, .03, .03), vinylo=(.55, .08, .015))
METAL = {'alu': .32, 'black': .38, 'steel': .28, 'chrome': .08, 'zinc': .3, 'hot': .4, 'clip': .35}
def look(P, names, to, w=1600, h=900):  # pictures straight from Blender, to judge the shapes
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.view_settings.view_transform = 'AgX'; G = {}
    for o in P:
        for s in ((1, -1) if o['mir'] else (1,)): G.setdefault(o['mat'], []).append((o, s))
    for mat, L in G.items():
        V, T, N, n = [], [], [], 0
        for o, s in L: v = o['v'] * (s, 1, 1); t = np.array(o['tri']); c = o['cn'].reshape(-1, 3, 3) * (s, 1, 1); t, c = (t, c) if s > 0 else (t[:, ::-1], c[:, ::-1]); V.append(v); T.append(t + n); N.append(c.reshape(-1, 3)); n += len(v)
        m = bpy.data.meshes.new(mat); m.from_pydata([tuple(p) for p in np.concatenate(V)], [], [tuple(int(i) for i in t) for t in np.concatenate(T)]); m.normals_split_custom_set([tuple(x) for x in np.concatenate(N)]); a = bpy.data.materials.new(mat); a.use_nodes = True; b = a.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*COL[mat], 1); b.inputs['Metallic'].default_value = 1. if mat in METAL else 0.; b.inputs['Roughness'].default_value = METAL.get(mat, .3 if mat in ('paint', 'white', 'accent') else .16 if mat in ('lens', 'gauge', 'tail') else .55); b.inputs['Coat Weight'].default_value = 1. if mat in ('paint', 'white') else 0.
        if mat == 'lens': b.inputs['Transmission Weight'].default_value = .0; b.inputs['Alpha'].default_value = .22; a.surface_render_method = 'BLENDED'
        m.materials.append(a); ob = bpy.data.objects.new(mat, m); sc.collection.objects.link(ob)
    me = bpy.data.meshes.new('g'); me.from_pydata([(-40, -.48, -40), (40, -.48, -40), (40, -.48, 40), (-40, -.48, 40)], [], [(3, 2, 1, 0)]); a = bpy.data.materials.new('g'); a.use_nodes = True; a.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.8, .82, .86, 1); me.materials.append(a); og = bpy.data.objects.new('g', me); sc.collection.objects.link(og)
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; nt = wd.node_tree; bg = nt.nodes['Background']; tc = nt.nodes.new('ShaderNodeTexCoord'); sx = nt.nodes.new('ShaderNodeSeparateXYZ'); rp = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'], sx.inputs[0]); mp = nt.nodes.new('ShaderNodeMath'); mp.operation = 'MULTIPLY_ADD'; mp.inputs[1].default_value = .5; mp.inputs[2].default_value = .5; nt.links.new(sx.outputs['Y'], mp.inputs[0]); nt.links.new(mp.outputs[0], rp.inputs[0]); nt.links.new(rp.outputs[0], bg.inputs[0]); e = rp.color_ramp.elements; e[0].position = .46; e[0].color = (.75, .78, .84, 1); e[1].position = .52; e[1].color = (.62, .72, .86, 1); q = e.new(1.); q.color = (.10, .22, .50, 1); bg.inputs[1].default_value = .9
    li = bpy.data.lights.new('s', 'SUN'); li.energy = 4.2; li.angle = .01; ls = bpy.data.objects.new('s', li); ls.matrix_world = Matrix.Translation((0, 5, 0)) @ Vector((.55, .75, -.45)).to_track_quat('Z', 'Y').to_matrix().to_4x4(); sc.collection.objects.link(ls)
    cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam
    for nm in names:
        E, T, fov = VIEW[nm] if nm in VIEW else tuple(eval(nm)); E, T = Vector(E), Vector(T); z = (E - T).normalized(); x = Vector((0, 1, 0)).cross(z); x = x.normalized() if x.length > 1e-2 else Vector((0, 0, -1 if E.y > 0 else 1)); y = z.cross(x); m = Matrix((x, y, z)).transposed().to_4x4(); m.translation = E; cam.matrix_world = m; cd.clip_end = 100
        if fov < 0: cd.type = 'ORTHO'; cd.ortho_scale = -fov; og.hide_render = nm in ('below',)
        else: cd.type = 'PERSP'; cd.angle = math.radians(fov); og.hide_render = False
        sc.render.filepath = to + (nm if nm in VIEW else 'x') + '.png'; sc.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
VIEW = dict(side=((6, .1, -.1), (0, .1, -.1), -3.7), left=((-6, .1, -.1), (0, .1, -.1), -3.7), front=((0, .15, -6), (0, .15, 0), -2.5), back=((0, .15, 6), (0, .15, 0), -2.5), top=((0, 6, -.1), (0, 0, -.1001), -3.7), below=((0, -6, -.1), (0, 0, -.1001), -3.7), fq=((1.75, .62, -2.75), (0, .02, -.12), 40), rq=((-1.75, .95, 3.05), (0, .02, .35), 40), nose=((0, .42, -3.3), (0, .12, 0), 34), cockpit=((.22, 1.14, .62), (0, .42, -.42), 52), dash=((.10, .98, .16), (0, .52, -.42), 40), susp=((1.25, .05, -1.95), (.30, -.22, -.88), 36), track=((1.35, -.10, 1.75), (0, -.24, .75), 38), skid=((1.75, -.22, .45), (0, -.24, .45), 38), tail=((.75, .62, 2.35), (0, 0, 1.2), 40), hood=((.9, .75, -1.9), (.05, .3, -.95), 34), feet=((1.55, .35, .05), (.2, -.02, -.05), 40), under=((1.3, -.42, -.2), (0, -.2, -.3), 45))
if __name__ == '__main__':
    t = time.time(); clear()
    if 'view' in arg:
        lv = int(arg.get('lv', '0')); P = shape(lv); import track, machine; B = shape(lv, 'track'); print('track', sum(len(o['tri']) for o in B) * track.N2 // 2, 'loop', round(track.path(track.circles(machine.P))[2], 3)); P = P + [q for o in B for q in track.looped(o, machine.P, .02)]; print('pieces', len(P), 'points', sum(len(o['v']) for o in P), 'triangles', sum(len(o['tri']) * (2 if o['mir'] else 1) for o in P), round(time.time() - t, 1), 's'); clear(); v = arg['view']; look(P, v.split(',') if v[0] != '(' else v.split('|'), arg.get('to', 'v_')); print('done', round(time.time() - t, 1), 's')
    else:
        import pack; pack.write([shape(i) for i in (0, 1, 2)], [shape(i, 'track') for i in (0, 1, 2)], arg.get('out', 'assets/sled'), shade, curve, both); print('done', round(time.time() - t, 1), 's')
