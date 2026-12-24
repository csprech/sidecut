import bpy, sys, math, numpy as np
from mathutils import Vector, Matrix, Quaternion
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arr(me, what='co'):
    a = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get(what, a); return a.reshape(-1, 3)
def mesh(name, V, F, mat=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in F]); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if mat: me.materials.append(mat)
    return o
def material(name, col, rough=.8):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.diffuse_color = (*col, 1); m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF')
    if b: b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough
    return m
def shoot(path, views, look=(0, 0, .95), dist=3.6, w=420, h=760, lens=60, samples=12):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.render.resolution_x = w; s.render.resolution_y = h; s.view_settings.view_transform = 'Standard'
    try:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices(); [setattr(d, 'use', True) for d in p.devices]; s.cycles.device = 'GPU'
    except Exception as e: print('gpu', e)
    if not s.world: s.world = bpy.data.worlds.new('w')
    s.world.use_nodes = True; bg = s.world.node_tree.nodes.get('Background'); bg.inputs[0].default_value = (.75, .82, .95, 1); bg.inputs[1].default_value = .55
    if 'sun' not in bpy.data.objects:
        l = bpy.data.lights.new('sun', 'SUN'); l.energy = 3.2; l.angle = .03; o = bpy.data.objects.new('sun', l); o.rotation_euler = (math.radians(52), 0, math.radians(-38)); s.collection.objects.link(o)
        c = bpy.data.cameras.new('cam'); c.lens = lens; o = bpy.data.objects.new('cam', c); s.collection.objects.link(o); s.camera = o
    c = s.camera; c.data.lens = lens; out = []
    for i, (yaw, pitch) in enumerate(views):
        y, p = math.radians(yaw), math.radians(pitch); d = Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p))) * dist; c.location = Vector(look) + d; c.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = f'{path}_{i}.png'; bpy.ops.render.render(write_still=True); out.append(s.render.filepath)
    return out
