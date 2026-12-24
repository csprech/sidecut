# The rider's body: Microsoft Rocketbox "Sports_Male_01" (MIT licence), reduced to the bones the game moves. Runs inside Blender.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from lib import *
SIDE = ['clav', 'up', 'fore', 'foreT', 'hand', 'fing', 'tips', 'thumb', 'thigh', 'calf', 'foot', 'toe']
BONES = ['pelvis', 'spine', 'spine1', 'spine2', 'neck', 'head'] + [b + s for s in 'LR' for b in SIDE]; BI = {b: i for i, b in enumerate(BONES)}
PARENT = {'spine': 'pelvis', 'spine1': 'spine', 'spine2': 'spine1', 'neck': 'spine2', 'head': 'neck'}
for s in 'LR': PARENT.update({'clav' + s: 'spine2', 'up' + s: 'clav' + s, 'fore' + s: 'up' + s, 'foreT' + s: 'fore' + s, 'hand' + s: 'fore' + s, 'fing' + s: 'hand' + s, 'tips' + s: 'fing' + s, 'thumb' + s: 'hand' + s, 'thigh' + s: 'pelvis', 'calf' + s: 'thigh' + s, 'foot' + s: 'calf' + s, 'toe' + s: 'foot' + s})
RB = {'pelvis': 'Pelvis', 'spine': 'Spine', 'spine1': 'Spine1', 'spine2': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
for s in 'LR': RB.update({k + s: f'{s} {v}' for k, v in dict(clav='Clavicle', up='UpperArm', fore='Forearm', hand='Hand', fing='Finger2', tips='Finger21', thumb='Finger0', thigh='Thigh', calf='Calf', foot='Foot', toe='Toe0').items()})
def group(n):  # which of the game's bones an original one belongs to
    n = n.replace('Bip01 ', '').replace('Bip01', 'Pelvis')
    if n[:2] in ('L ', 'R '):
        s, r = n[0], n[2:]
        if r.startswith('Finger'): return ('thumb' if r[6] == '0' else 'fing' if len(r) == 7 else 'tips') + s
        return {'Clavicle': 'clav', 'UpperArm': 'up', 'Forearm': 'fore', 'Hand': 'hand', 'Thigh': 'thigh', 'Calf': 'calf', 'Foot': 'foot', 'Toe0': 'toe'}.get(r, 'pelvis') + (s if r != 'x' else '')
    return {'Pelvis': 'pelvis', 'Spine': 'spine', 'Spine1': 'spine1', 'Spine2': 'spine2', 'Neck': 'neck', 'Footsteps': 'pelvis'}.get(n, 'head')
def load(blend):
    bpy.ops.wm.open_mainfile(filepath=blend); ao = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]; mo = [o for o in bpy.data.objects if o.type == 'MESH'][0]
    J = {k: np.array(ao.matrix_world @ ao.data.bones['Bip01 ' + v].head_local) for k, v in RB.items()}
    for s in 'LR': J['foreT' + s] = J['fore' + s] * .5 + J['hand' + s] * .5
    me = mo.data; V = arr(me); M = np.array(mo.matrix_world); V = V @ M[:3, :3].T + M[:3, 3]; W = np.zeros((len(V), len(BONES)), 'f4'); names = [group(g.name) for g in mo.vertex_groups]
    for v in me.vertices:
        for g in v.groups: W[v.index, BI[names[g.group]]] += g.weight
    W /= np.maximum(W.sum(1, keepdims=True), 1e-6)
    for s in 'LR':  # half of the forearm turns with the hand
        a, b = J['fore' + s], J['hand' + s]; t = np.clip(((V - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); w = W[:, BI['fore' + s]].copy(); W[:, BI['foreT' + s]] = w * t; W[:, BI['fore' + s]] = w * (1 - t)
    F = [tuple(p.vertices) for p in me.polygons]; mat = np.array([p.material_index for p in me.polygons]); uv = np.empty(len(me.loops) * 2, 'f4'); me.uv_layers[0].data.foreach_get('uv', uv)
    return dict(V=V, F=F, W=W, J=J, mat=mat, uv=uv.reshape(-1, 2), loops=np.array([l.vertex_index for l in me.loops]))
rx = lambda d: np.array(Matrix.Rotation(math.radians(d), 3, 'X')); ry = lambda d: np.array(Matrix.Rotation(math.radians(d), 3, 'Y')); rz = lambda d: np.array(Matrix.Rotation(math.radians(d), 3, 'Z'))
def ax(v, d): return np.array(Matrix.Rotation(math.radians(d), 3, Vector(v)))
def pose(J, p):  # world matrices relative to the bind pose. Angles in degrees; front is -Y, the body's left is +X
    R = {}; g = lambda k, d=0: p.get(k, d); R['pelvis'] = rx(g('tilt')); f = g('fold')
    for k, w in (('spine', .34), ('spine1', .36), ('spine2', .30)): R[k] = R[PARENT[k]] @ rx(f * w)
    R['neck'] = R['spine2'] @ rx(-f * .3); R['head'] = R['neck'] @ rx(-f * .4)
    for s, m in (('L', 1), ('R', -1)):
        lift = g('lift' + s, g('lift')); R['clav' + s] = R['spine2'] @ ry(-m * max(0, lift - 30) * .28); up = J['fore' + s] - J['up' + s]; hinge = np.cross(up, J['hand' + s] - J['fore' + s]); hinge /= np.linalg.norm(hinge)
        rest = math.degrees(math.atan2(abs(up[0]), -up[2])); R['up' + s] = R['clav' + s] @ rx(-g('reach' + s, g('reach'))) @ ry(-m * (lift - max(0, lift - 30) * .28 - rest)); R['fore' + s] = R['up' + s] @ ax(hinge, g('elbow' + s, g('elbow')) - 30); R['foreT' + s] = R['fore' + s]; R['hand' + s] = R['fore' + s]
        for k in ('fing', 'tips', 'thumb'): R[k + s] = R[PARENT[k + s]]
        R['thigh' + s] = R['pelvis'] @ ry(-m * g('spread')) @ rx(-g('hip')); R['calf' + s] = R['thigh' + s] @ rx(g('knee')); R['foot' + s] = R['calf' + s] @ rx(g('hip') - g('knee') - g('tilt')) if 1 else 0; R['foot' + s] = ry(-m * 0) ; R['toe' + s] = R['foot' + s]
    M = {}
    for b in BONES:
        A = np.eye(4); A[:3, :3] = R[b]; h = J[b]; par = PARENT.get(b); hp = (M[par] @ np.append(h, 1))[:3] if par else h; A[:3, 3] = hp - R[b] @ h; M[b] = A
    return np.stack([M[b] for b in BONES])
def skin(V, W, M): B = np.einsum('vb,bij->vij', W, M); return np.einsum('vij,vj->vi', B[:, :3, :3], V) + B[:, :3, 3]
def unskin(P, W, M): B = np.einsum('vb,bij->vij', W, M); return np.einsum('vij,vj->vi', np.linalg.inv(B[:, :3, :3]), P - B[:, :3, 3])
RIDE = dict(tilt=6, fold=14, hip=34, knee=46, spread=15, lift=24, elbow=52, reach=8)
CROUCH = dict(tilt=20, fold=44, hip=116, knee=124, spread=22, lift=34, elbow=62, reach=30)
HALF = dict(tilt=13, fold=29, hip=75, knee=85, spread=18.5, lift=29, elbow=57, reach=19)  # halfway down
STAND = dict(tilt=0, fold=2, hip=6, knee=8, spread=13, lift=20, elbow=40, reach=4)
ARMS = dict(tilt=6, fold=12, hip=34, knee=46, spread=15, lift=92, elbow=84, reach=12)
mix = lambda a, b, t: {k: a.get(k, 0) * (1 - t) + b.get(k, 0) * t for k in set(a) | set(b)}
def bindpose(J): return dict(tilt=0, fold=0, hip=0, knee=0, spread=0, lift=math.degrees(math.atan2(abs(J['foreL'][0] - J['upL'][0]), J['upL'][2] - J['foreL'][2])), elbow=30, reach=0)
if __name__ == '__main__':
    B = load(args[0]); J = B['J']; print({k: [round(float(x), 3) for x in v] for k, v in J.items() if not k.endswith('R')}); skin_ = material('skin', (.78, .55, .44)); x = 0
    for p in (bindpose(J), STAND, RIDE, CROUCH, ARMS): mesh('b', skin(B['V'], B['W'], pose(J, p)) + np.array([x, 0, 0]), B['F'], skin_); x += 1.45
    print(shoot(args[1], [(20, 5)], look=(2.9, 0, .9), dist=9, w=1500, h=520, lens=50))
