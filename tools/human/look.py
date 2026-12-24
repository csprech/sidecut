# Pictures of draped garments on the body. usage: look.py base.blend dir out pose:jacketkey:pantskey[:hoodkey] ...
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from cut import *
B = load(args[0]); d, out = args[1:3]; [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; J = B['J']; x = 0; ms = [material('g', (.10, .22, .14), .75), material('p', (.045, .045, .05), .8), material('b', (.5, .47, .42)), material('skin', (.78, .55, .44))]
quads = lambda z: [tuple(int(i) for i in f if i >= 0) for f in z['F']]; bz = np.load(d + '/boots.npz'); N = {k: np.load(f'{d}/{k}_d.npz') for k in ('jacket', 'pants', 'hood') if os.path.exists(f'{d}/{k}_d.npz')}
for a in args[3:]:
    ps, *ks = a.split(':'); M = pose(J, dict(ride=RIDE, crouch=CROUCH, stand=STAND, arms=ARMS, bind=bindpose(J))[ps]); O = np.array([x, 0, 0]); mesh('b', skin(B['V'], B['W'], M) + O, B['F'], ms[3]); mesh('o', skin(bz['V'], bz['W'], M) + O, quads(bz), ms[2])
    for n, k, m in zip(('jacket', 'pants', 'hood'), ks, (0, 1, 0)):
        if k != '-': z = N[n]; o = mesh(n, skin(z[k].astype('f8'), z['W'], M) + O, quads(z), ms[m]); o.modifiers.new('s', 'SUBSURF')
    x += 1.3
n = len(args) - 3; shoot(out, [(20, 8), (196, 8)] if n > 1 else [(18, 8), (110, 8), (198, 8)], look=((n - 1) * .65, 0, .85), dist=2.6 + 2.35 * n, w=430 * n if n > 1 else 620, h=640 if n > 1 else 900, lens=70, samples=16)
