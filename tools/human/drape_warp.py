"""GPU Vertex Block Descent (VBD) cloth draping backend for tools/human/.

Uses NVIDIA Warp + Newton's SolverVBD as a fast CUDA alternative to Blender's
CPU cloth modifier in tools/human/drape.py, including optional wind-flutter
shape-key generation. Reads the same garment .npz meshes (V, F, W) and writes
bind-pose draped .npy vertex buffers.

Usage:
  python tools/human/drape_warp.py --smoke
  python tools/human/drape_warp.py <garment.npz> <out.npy> [--body body.npz] [--steps 60] [--wind 0,0,0]
"""
import argparse
import time
from pathlib import Path
import numpy as np
import warp as wp
import newton
from newton.solvers import SolverVBD

wp.config.log_level = wp.LOG_WARNING


def _quads_to_tris(faces):
    tris = []
    for f in faces:
        pts = [int(v) for v in f if int(v) >= 0]
        if len(pts) == 3:
            tris.append(pts)
        elif len(pts) >= 4:
            for k in range(1, len(pts) - 1):
                tris.append([pts[0], pts[k], pts[k + 1]])
    return np.asarray(tris, dtype=np.int32)


@wp.kernel
def _apply_wind(pos: wp.array(dtype=wp.vec3),
                vel: wp.array(dtype=wp.vec3),
                inv_mass: wp.array(dtype=float),
                wind: wp.vec3,
                drag: float,
                dt: float):
    i = wp.tid()
    im = inv_mass[i]
    if im <= 0.0:
        return
    rel = wind - vel[i]
    sp = wp.length(rel)
    vel[i] = vel[i] + rel * (drag * sp * dt)


def drape_vbd(vertices, faces, pin_mask=None, collider_mesh=None,
              steps=50, substeps=4, dt=1.0 / 60.0, wind=(0.0, 0.0, 0.0),
              tri_ke=1.5e3, tri_ka=1.5e3, tri_kd=1.5e-2, edge_ke=12.0, edge_kd=0.2,
              density=0.22):
    """Drape a garment mesh over an optional triangle-mesh collider using Newton SolverVBD."""
    wp.init()
    V = np.asarray(vertices, dtype=np.float32)
    T = _quads_to_tris(faces)
    n = len(V)
    if pin_mask is None:
        pin_mask = np.zeros(n, dtype=bool)
    else:
        pin_mask = np.asarray(pin_mask, dtype=bool)

    build = newton.ModelBuilder(up_axis=newton.Axis.Z)
    build.add_cloth_mesh(
        pos=wp.vec3(0.0, 0.0, 0.0),
        rot=wp.quat_identity(),
        scale=1.0,
        vertices=V.tolist(),
        indices=T.ravel().tolist(),
        vel=wp.vec3(0.0, 0.0, 0.0),
        density=density,
        tri_ke=tri_ke,
        tri_ka=tri_ka,
        tri_kd=tri_kd,
        edge_ke=edge_ke,
        edge_kd=edge_kd,
        add_springs=True,
    )
    if collider_mesh is not None:
        cV, cF = collider_mesh
        cT = _quads_to_tris(cF)
        mesh = newton.Mesh(np.asarray(cV, dtype=np.float32), cT.ravel().astype(np.int32))
        cfg = newton.ModelBuilder.ShapeConfig(mu=0.45, ke=1.0e4, kd=1.0e2, kf=1.0e3)
        build.add_shape_mesh(body=-1, mesh=mesh, cfg=cfg)
    else:
        build.add_ground_plane()

    # Apply pins by zeroing particle mass before finalize
    for i, pinned in enumerate(pin_mask):
        if pinned and i < len(build.particle_mass):
            build.particle_mass[i] = 0.0

    # Color graph for parallel Vertex Block Descent
    build.color(include_bending=True)
    model = build.finalize()
    model.soft_contact_ke = 1.0e3
    model.soft_contact_kd = 1.0e2
    model.soft_contact_mu = 0.6
    solver = SolverVBD(model, iterations=10)
    state_0 = model.state()
    state_1 = model.state()
    control = model.control()
    collision_pipeline = newton.CollisionPipeline(model)
    contacts = collision_pipeline.contacts()
    wind_vec = wp.vec3(float(wind[0]), float(wind[1]), float(wind[2]))
    has_wind = float(np.linalg.norm(wind)) > 1e-4
    sub_dt = dt / substeps

    for _ in range(steps):
        for _ in range(substeps):
            state_0.clear_forces()
            collision_pipeline.collide(state_0, contacts)
            if has_wind:
                wp.launch(_apply_wind, dim=model.particle_count,
                          inputs=[state_0.particle_q, state_0.particle_qd,
                                  model.particle_inv_mass, wind_vec, 0.9, sub_dt])
            solver.step(state_0, state_1, control, contacts, sub_dt)
            state_0, state_1 = state_1, state_0

    out = state_0.particle_q.numpy().astype(np.float64)
    if not np.isfinite(out).all():
        raise ValueError("Non-finite vertices from VBD cloth solve")
    return out


def _smoke():
    """Drape a synthetic jacket sleeve/tube over a vertical torso cylinder with crosswind."""
    t0 = time.time()
    # Cylindrical garment (radius 0.21 m, z in [0.85, 1.45]) over inner torso cylinder (radius 0.16 m)
    nu, nv = 24, 14
    V, F, pin = [], [], []
    for j in range(nv + 1):
        z = 0.85 + 0.60 * j / nv
        for i in range(nu):
            a = 2.0 * np.pi * i / nu
            V.append([0.21 * np.cos(a), 0.21 * np.sin(a), z])
            pin.append(j == nv)
    for j in range(nv):
        for i in range(nu):
            i1 = (i + 1) % nu
            a = j * nu + i
            b = j * nu + i1
            c = (j + 1) * nu + i1
            d = (j + 1) * nu + i
            F.append([a, b, c, d])
    # Inner body collider cylinder
    cV, cF = [], []
    for j in range(9):
        z = 0.70 + 0.85 * j / 8
        for i in range(18):
            a = 2.0 * np.pi * i / 18
            cV.append([0.16 * np.cos(a), 0.16 * np.sin(a), z])
    for j in range(8):
        for i in range(18):
            i1 = (i + 1) % 18
            a = j * 18 + i
            b = j * 18 + i1
            c = (j + 1) * 18 + i1
            d = (j + 1) * 18 + i
            cF.append([a, b, c, d])

    still = drape_vbd(V, F, pin_mask=pin, collider_mesh=(cV, cF), steps=30, wind=(0.0, 0.0, 0.0))
    windy = drape_vbd(V, F, pin_mask=pin, collider_mesh=(cV, cF), steps=30, wind=(14.0, 0.0, 0.0))
    V0 = np.asarray(V)
    # Pinned top ring must stay fixed; hem should deflect downwind under 14 m/s flow
    pin_err = float(np.linalg.norm(still[np.asarray(pin)] - V0[np.asarray(pin)], axis=1).max())
    wind_shift = float((windy[:nu, 0] - still[:nu, 0]).mean())
    r_min = float(np.hypot(still[:, 0], still[:, 1]).min())
    assert pin_err < 1e-4, f"pinned vertices moved: {pin_err}"
    assert wind_shift > 0.005, f"wind did not deflect hem: {wind_shift}"
    assert r_min > 0.145, f"cloth penetrated inner torso cylinder: r_min={r_min}"
    print(f"drape_warp smoke ok ({time.time() - t0:.2f}s): pin_err={pin_err:.5f} wind_shift={wind_shift:.4f}m r_min={r_min:.4f}m")


def main():
    ap = argparse.ArgumentParser(description="GPU VBD cloth drape for tools/human/")
    ap.add_argument("garment", nargs="?", help="Input garment .npz (V, F, optional pin)")
    ap.add_argument("output", nargs="?", help="Output draped .npy")
    ap.add_argument("--body", help="Optional collider .npz (V, F)")
    ap.add_argument("--steps", type=int, default=60)
    ap.add_argument("--wind", default="0,0,0", help="Wind vector vx,vy,vz in m/s")
    ap.add_argument("--smoke", action="store_true")
    args = ap.parse_args()
    if args.smoke:
        _smoke()
        return
    if not args.garment or not args.output:
        ap.error("Provide garment.npz and output.npy, or --smoke")
    z = np.load(args.garment)
    V, F = z["V"], z["F"]
    pin = z["pin"] > 0.5 if "pin" in z else (V[:, 2] > V[:, 2].max() - 0.025)
    collider = None
    if args.body:
        b = np.load(args.body)
        collider = (b["V"], b["F"])
    w = tuple(float(x) for x in args.wind.split(","))
    out = drape_vbd(V, F, pin_mask=pin, collider_mesh=collider, steps=args.steps, wind=w)
    Path(args.output).write_bytes(b"")
    np.save(args.output, out.astype(np.float32))
    print(f"wrote {args.output}: {out.shape}")


if __name__ == "__main__":
    main()
