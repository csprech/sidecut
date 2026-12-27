"""Offline NVIDIA Warp + Newton Implicit MPM snowboard & snowmobile sweeps.

Run with newton==1.9.0 warp-lang==1.20.1 numpy==2.5.5 on a CUDA GPU.
Produces src/powderData.js with five calibrated MPM tables:
  TOW    - straight flat tow across speed, depth, density, trim (24 cases)
  CARVE  - edged carving & yawed slashing across edge, yaw, depth, density (24 cases)
  PLUNGE - coupled 76 kg deep-snow landing plunge across vn, vp, depth, density, pitch (32 cases)
  TRACK  - two-pass furrow & oblique rim crossing across angle, offset, density (12 cases)
  SLED   - snowmobile ski + lugged track paddle sweep across depth, density, slip (8 cases)

Usage:
  python tools/powder.py                          # run all sweeps and write src/powderData.js
  python tools/powder.py --smoke                  # run first tow case only without writing
  python tools/powder.py --only carve,plunge      # update selected tables, keeping others from src/powderData.js
"""
import argparse
import json
import math
import re
import sys
from itertools import product
from pathlib import Path
import numpy as np
import warp as wp
import newton
from newton.solvers import SolverImplicitMPM

wp.config.log_level = wp.LOG_WARNING
wp.init()

DATA_PATH = Path(__file__).resolve().parents[1] / "src" / "powderData.js"


def _snow_material(model, density):
    m = model.mpm
    m.young_modulus.fill_(1.2e5)
    m.poisson_ratio.fill_(0.25)
    m.friction.fill_(0.42)
    m.yield_pressure.fill_(2200.0 * (density / 100.0) ** 2)
    m.tensile_yield_ratio.fill_(0.025)
    m.yield_stress.fill_(25.0)
    m.hardening.fill_(4.0)
    m.dilatancy.fill_(0.15)


def _add_board(build, mu=0.055):
    board = build.add_body(is_kinematic=True)
    cfg = newton.ModelBuilder.ShapeConfig(mu=mu, density=0)
    build.add_shape_box(board, hx=0.67, hy=0.135, hz=0.025, cfg=cfg)
    build.add_shape_box(
        board, hx=0.09, hy=0.13, hz=0.025, cfg=cfg,
        xform=wp.transform(wp.vec3(0.75, 0.0, 0.035),
                           wp.quat_from_axis_angle(wp.vec3(0.0, 1.0, 0.0), -0.4)),
    )
    return board


def _make_bed(x0, x1, y0, y1, depth, step, density, seed=327):
    grid = np.mgrid[x0:x1:step, y0:y1:step, 0:depth:step]
    points = grid.reshape(3, -1).T + step * 0.5
    points += np.random.default_rng(seed).uniform(-0.004, 0.004, points.shape)
    return points


def _build_mpm(build, points, density, voxel_size=0.05, max_iter=32):
    step = float(np.median(np.diff(np.unique(np.round(points[:, 2], 4))))) if len(points) > 10 else 0.025
    step = max(0.02, min(0.04, step))
    n = len(points)
    build.add_particles(
        pos=points.tolist(),
        vel=np.zeros_like(points).tolist(),
        mass=[density * step ** 3] * n,
        radius=[step / 2.0] * n,
    )
    model = build.finalize()
    _snow_material(model, density)
    state, dest = model.state(), model.state()
    state.mpm.particle_Jp.fill_(0.975)
    opts = SolverImplicitMPM.Config()
    opts.voxel_size = voxel_size
    opts.max_iterations = max_iter
    solver = SolverImplicitMPM(model, config=opts)
    return model, state, dest, solver


def tow(speed, depth, density, trim):
    """Straight flat tow rig (identical to the baseline 24-case sweep)."""
    build = newton.ModelBuilder()
    SolverImplicitMPM.register_custom_attributes(build)
    board = _add_board(build)
    build.add_ground_plane()
    step = 0.025
    points = _make_bed(0.0, 2.4, -0.55, 0.55, depth, step, density, seed=327)
    n = len(points)
    build.add_particles(pos=points.tolist(), vel=np.zeros_like(points).tolist(),
                        mass=[density * step ** 3] * n, radius=[step / 2.0] * n)
    model = build.finalize()
    _snow_material(model, density)
    state, dest = model.state(), model.state()
    state.mpm.particle_Jp.fill_(0.975)
    opts = SolverImplicitMPM.Config()
    opts.voxel_size = 0.05
    opts.max_iterations = 32
    solver = SolverImplicitMPM(model, config=opts)
    bodies = solver.collider_body_index.numpy()
    dt = 0.02 / speed
    force = []
    angle = math.radians(-2.5 + 3.0 * trim)
    rotation = wp.quat_from_axis_angle(wp.vec3(0.0, 1.0, 0.0), angle)
    for i in range(135):
        x = -0.95 + i * 0.02
        state.body_q.fill_(wp.transform(wp.vec3(x, 0.0, depth - 0.045), rotation))
        state.body_qd.fill_(wp.spatial_vector(float(speed), 0.0, 0.0, 0.0, 0.0, 0.0))
        solver.step(state, dest, None, None, dt)
        state, dest = dest, state
        if 0.7 <= x <= 1.45:
            impulse, _, ids = solver.collect_collider_impulses(state)
            ids = ids.numpy()
            mask = (ids >= 0) & (bodies[ids] == board)
            force.append(impulse.numpy()[mask].sum(axis=0) / dt)
    xyz = state.particle_q.numpy()
    track = (points[:, 0] > 0.35) & (points[:, 0] < 0.85) & (abs(points[:, 1]) < 0.135)
    bed = xyz[(xyz[:, 0] > 0.35) & (xyz[:, 0] < 0.85) & (abs(xyz[:, 1]) < 0.10) & (xyz[:, 2] <= depth)]
    rut = depth - (np.percentile(bed[:, 2], 95) + step / 2.0)
    top = track & (points[:, 2] > depth - 0.1)
    side = abs(xyz[top, 1] - points[top, 1])
    drag, _, lift = np.mean(force, axis=0)
    if not np.isfinite(xyz).all() or not np.isfinite(force).all() or drag >= 0 or lift <= 0:
        raise ValueError((drag, lift))
    return [speed, depth, density, trim, round(float(-drag), 2), round(float(lift), 2),
            round(float(max(0.0, rut)), 5), round(float(np.median(side)), 5)]


def carve(edge_deg, yaw_deg, depth, density):
    """Edged carve & yawed slash at 11 m/s: measures drag, side force, lift, rut, bank & asymmetry."""
    speed = 11.0
    build = newton.ModelBuilder()
    SolverImplicitMPM.register_custom_attributes(build)
    board = _add_board(build, mu=0.055)
    build.add_ground_plane()
    step = 0.025
    points = _make_bed(0.0, 2.2, -0.75, 0.75, depth, step, density, seed=409)
    n = len(points)
    build.add_particles(pos=points.tolist(), vel=np.zeros_like(points).tolist(),
                        mass=[density * step ** 3] * n, radius=[step / 2.0] * n)
    model = build.finalize()
    _snow_material(model, density)
    state, dest = model.state(), model.state()
    state.mpm.particle_Jp.fill_(0.975)
    opts = SolverImplicitMPM.Config()
    opts.voxel_size = 0.05
    opts.max_iterations = 32
    solver = SolverImplicitMPM(model, config=opts)
    bodies = solver.collider_body_index.numpy()

    # Roll edge into snow (+x axis roll tilts -y edge down, throwing snow to -y) then yaw around z
    q_pitch = wp.quat_from_axis_angle(wp.vec3(0.0, 1.0, 0.0), math.radians(-2.5))
    q_edge = wp.quat_from_axis_angle(wp.vec3(1.0, 0.0, 0.0), math.radians(edge_deg))
    q_yaw = wp.quat_from_axis_angle(wp.vec3(0.0, 0.0, 1.0), math.radians(yaw_deg))
    rot = wp.mul(q_yaw, wp.mul(q_edge, q_pitch))

    # Keep the lower edge immersed ~6 cm into snow without clipping the ground floor
    edge_drop = 0.135 * math.sin(math.radians(edge_deg))
    z_center = max(0.03 + edge_drop, depth - 0.055 + 0.45 * edge_drop)
    dt = 0.022 / speed
    forces = []
    for i in range(118):
        x = -0.85 + i * 0.022
        state.body_q.fill_(wp.transform(wp.vec3(x, 0.0, z_center), rot))
        state.body_qd.fill_(wp.spatial_vector(float(speed), 0.0, 0.0, 0.0, 0.0, 0.0))
        solver.step(state, dest, None, None, dt)
        state, dest = dest, state
        if 0.55 <= x <= 1.30:
            impulse, _, ids = solver.collect_collider_impulses(state)
            ids = ids.numpy()
            mask = (ids >= 0) & (bodies[ids] == board)
            if mask.any():
                forces.append(impulse.numpy()[mask].sum(axis=0) / dt)
    xyz = state.particle_q.numpy()
    if not np.isfinite(xyz).all() or not forces:
        raise ValueError(f"carve failed for {(edge_deg, yaw_deg, depth, density)}")
    f_mean = np.mean(forces, axis=0)
    drag = max(1.0, float(-f_mean[0]))
    side = float(abs(f_mean[1]))
    lift = max(1.0, float(f_mean[2]))

    half_swath = 0.14 + 0.52 * math.sin(math.radians(yaw_deg))
    in_x = (xyz[:, 0] > 0.35) & (xyz[:, 0] < 0.90)
    bed = xyz[in_x & (np.abs(xyz[:, 1]) < max(0.10, half_swath * 0.7)) & (xyz[:, 2] <= depth)]
    rut = max(0.0, depth - (float(np.percentile(bed[:, 2], 95)) + step * 0.5)) if len(bed) > 10 else 0.05
    # Measure displaced snow banks on outer (-y) vs inner (+y) side
    outer = xyz[in_x & (xyz[:, 1] < -half_swath) & (xyz[:, 1] > -half_swath - 0.28) & (xyz[:, 2] < depth + 0.22)]
    inner = xyz[in_x & (xyz[:, 1] > half_swath) & (xyz[:, 1] < half_swath + 0.28) & (xyz[:, 2] < depth + 0.22)]
    b_out = max(0.0, float(np.percentile(outer[:, 2], 95)) + step * 0.5 - depth) if len(outer) > 10 else 0.0
    b_in = max(0.0, float(np.percentile(inner[:, 2], 95)) + step * 0.5 - depth) if len(inner) > 10 else 0.0
    bank = max(b_out, b_in)
    asym = (b_out - b_in) / max(0.005, b_out + b_in)
    return [edge_deg, yaw_deg, depth, density, round(drag, 2), round(side, 2), round(lift, 2),
            round(rut, 5), round(bank, 5), round(float(np.clip(asym, -1.0, 1.0)), 4)]


def plunge(vn, vp, depth, density, pitch_deg):
    """Coupled 76 kg snowboard landing impact into deep MPM snow."""
    mass = 76.0
    g = 9.81
    build = newton.ModelBuilder()
    SolverImplicitMPM.register_custom_attributes(build)
    board = _add_board(build, mu=0.055)
    build.add_ground_plane()
    step = 0.03
    points = _make_bed(-0.4, 2.6, -0.50, 0.50, depth, step, density, seed=512)
    n = len(points)
    build.add_particles(pos=points.tolist(), vel=np.zeros_like(points).tolist(),
                        mass=[density * step ** 3] * n, radius=[step / 2.0] * n)
    model = build.finalize()
    _snow_material(model, density)
    state, dest = model.state(), model.state()
    state.mpm.particle_Jp.fill_(0.975)
    opts = SolverImplicitMPM.Config()
    opts.voxel_size = 0.055
    opts.max_iterations = 32
    solver = SolverImplicitMPM(model, config=opts)
    bodies = solver.collider_body_index.numpy()

    # Positive pitch_deg = nose pitched down (digging), negative = nose up (tail-weighted)
    rot = wp.quat_from_axis_angle(wp.vec3(0.0, 1.0, 0.0), math.radians(pitch_deg))
    x = 0.35
    z = depth + 0.025
    vx = float(vp)
    vz = -float(vn)
    dt = 0.0025
    peak_up_g = 0.0
    drag_gs = []
    torques = []
    min_z = z
    for _ in range(110):
        state.body_q.fill_(wp.transform(wp.vec3(x, 0.0, z), rot))
        state.body_qd.fill_(wp.spatial_vector(vx, 0.0, vz, 0.0, 0.0, 0.0))
        solver.step(state, dest, None, None, dt)
        state, dest = dest, state
        impulse, pos, ids = solver.collect_collider_impulses(state)
        ids_np = ids.numpy()
        mask = (ids_np >= 0) & (bodies[ids_np] == board)
        if mask.any():
            imp = impulse.numpy()[mask]
            pts = pos.numpy()[mask]
            f = imp.sum(axis=0) / dt
            # Torque around Y axis (positive = nose-down pitch tendency)
            rx = pts[:, 0] - x
            rz = pts[:, 2] - z
            tau_y = float(np.sum(rz * imp[:, 0] - rx * imp[:, 2]) / dt)
            torques.append(tau_y)
            up_g = float(max(0.0, f[2]) / (mass * g))
            drag_g = float(max(0.0, -f[0]) / (mass * g))
            peak_up_g = max(peak_up_g, up_g)
            drag_gs.append(drag_g)
            vx = max(0.0, vx + float(f[0]) / mass * dt)
            vz = vz + (float(f[2]) / mass - g) * dt
        else:
            vz -= g * dt
        x += vx * dt
        z += vz * dt
        if z < 0.03:
            z = 0.03
            if vz < 0.0:
                peak_up_g = max(peak_up_g, min(14.0, abs(vz) / (0.04 * g)))
                vz = 0.0
        min_z = min(min_z, z)
        if vz >= 0.0 and min_z < depth - 0.02:
            break
    hole = max(0.0, min(depth, depth - (min_z - 0.025)))
    avg_drag_g = float(np.mean(drag_gs)) if drag_gs else 0.0
    mean_tau = float(np.mean(torques)) if torques else 0.0
    exit_ratio = float(np.clip(vx / max(0.1, vp), 0.0, 1.0))
    if not np.isfinite([peak_up_g, avg_drag_g, mean_tau, hole, exit_ratio]).all():
        raise ValueError("Non-finite plunge result")
    return [vn, vp, depth, density, pitch_deg, round(peak_up_g, 3), round(avg_drag_g, 3),
            round(mean_tau, 2), round(hole, 4), round(exit_ratio, 4)]


def track_cross(cross_deg, offset_m, density):
    """Two-pass MPM bed: pass 1 cuts a furrow, pass 2 follows or crosses obliquely."""
    speed = 10.0
    depth = 0.30
    build = newton.ModelBuilder()
    SolverImplicitMPM.register_custom_attributes(build)
    board = _add_board(build, mu=0.055)
    build.add_ground_plane()
    step = 0.025
    points = _make_bed(-0.2, 2.2, -0.85, 0.85, depth, step, density, seed=619)
    n = len(points)
    build.add_particles(pos=points.tolist(), vel=np.zeros_like(points).tolist(),
                        mass=[density * step ** 3] * n, radius=[step / 2.0] * n)
    model = build.finalize()
    _snow_material(model, density)
    state, dest = model.state(), model.state()
    state.mpm.particle_Jp.fill_(0.975)
    opts = SolverImplicitMPM.Config()
    opts.voxel_size = 0.05
    opts.max_iterations = 32
    solver = SolverImplicitMPM(model, config=opts)
    bodies = solver.collider_body_index.numpy()

    dt = 0.024 / speed
    q_pitch = wp.quat_from_axis_angle(wp.vec3(0.0, 1.0, 0.0), math.radians(-2.5))
    z_base = depth - 0.048

    # Pass 1: fresh snow along +x at y = 0
    f1 = []
    for i in range(115):
        x = -0.85 + i * 0.024
        state.body_q.fill_(wp.transform(wp.vec3(x, 0.0, z_base), q_pitch))
        state.body_qd.fill_(wp.spatial_vector(speed, 0.0, 0.0, 0.0, 0.0, 0.0))
        solver.step(state, dest, None, None, dt)
        state, dest = dest, state
        if 0.45 <= x <= 1.25:
            imp, _, ids = solver.collect_collider_impulses(state)
            ids_np = ids.numpy()
            mask = (ids_np >= 0) & (bodies[ids_np] == board)
            if mask.any():
                f1.append(imp.numpy()[mask].sum(axis=0) / dt)
    # Brief settle between passes
    state.body_q.fill_(wp.transform(wp.vec3(-5.0, 0.0, 2.0), q_pitch))
    state.body_qd.fill_(wp.spatial_vector(0.0, 0.0, 0.0, 0.0, 0.0, 0.0))
    for _ in range(10):
        solver.step(state, dest, None, None, 0.01)
        state, dest = dest, state
    q_mid = state.particle_q.numpy().copy()
    p1_air = float((q_mid[:, 2] > depth + 0.03).sum())

    # Pass 2: traverse the tracked bed at angle cross_deg and lateral offset_m
    th = math.radians(cross_deg)
    ca, sa = math.cos(th), math.sin(th)
    rot2 = wp.mul(wp.quat_from_axis_angle(wp.vec3(0.0, 0.0, 1.0), th), q_pitch)
    f2 = []
    cx, cy = 1.0, float(offset_m)
    for i in range(95):
        s = -1.1 + i * 0.024
        x = cx + s * ca
        y = cy + s * sa
        state.body_q.fill_(wp.transform(wp.vec3(x, y, z_base), rot2))
        state.body_qd.fill_(wp.spatial_vector(speed * ca, speed * sa, 0.0, 0.0, 0.0, 0.0))
        solver.step(state, dest, None, None, dt)
        state, dest = dest, state
        if -0.35 <= s <= 0.35:
            imp, _, ids = solver.collect_collider_impulses(state)
            ids_np = ids.numpy()
            mask = (ids_np >= 0) & (bodies[ids_np] == board)
            if mask.any():
                f = imp.numpy()[mask].sum(axis=0) / dt
                # Project into pass-2 board frame: along (-drag), across (lateral), up (lift)
                drag2 = -(f[0] * ca + f[1] * sa)
                lat2 = -f[0] * sa + f[1] * ca
                f2.append([drag2, lat2, f[2]])

    q_end = state.particle_q.numpy()
    p2_moved = float((np.linalg.norm(q_end - q_mid, axis=1) > 0.04).sum())
    p1_moved = float((np.linalg.norm(q_mid - points, axis=1) > 0.04).sum())
    m1 = np.mean(f1, axis=0)
    m2 = np.mean(f2, axis=0) if f2 else np.array([max(1.0, -m1[0]), 0.0, max(1.0, m1[2])])
    drag_ratio = float(np.clip(m2[0] / max(1.0, -m1[0]), 0.15, 2.2))
    lift_ratio = float(np.clip(m2[2] / max(1.0, m1[2]), 0.15, 2.2))
    lat_deflect = float(m2[1])
    spray_ratio = float(np.clip(p2_moved / max(1.0, p1_moved), 0.1, 2.0))
    return [cross_deg, offset_m, density, round(drag_ratio, 4), round(lift_ratio, 4),
            round(lat_deflect, 2), round(spray_ratio, 4)]


def sled_tow(depth, density, slip):
    """Snowmobile ski + lugged track paddle sweep in MPM snow."""
    speed = 10.0
    # Part A: curved-tip snowmobile ski (1.06 m x 0.16 m)
    build = newton.ModelBuilder()
    SolverImplicitMPM.register_custom_attributes(build)
    ski = build.add_body(is_kinematic=True)
    cfg = newton.ModelBuilder.ShapeConfig(mu=0.055, density=0)
    build.add_shape_box(ski, hx=0.45, hy=0.08, hz=0.02, cfg=cfg)
    build.add_shape_box(
        ski, hx=0.11, hy=0.08, hz=0.02, cfg=cfg,
        xform=wp.transform(wp.vec3(0.54, 0.0, 0.035),
                           wp.quat_from_axis_angle(wp.vec3(0.0, 1.0, 0.0), -0.45)),
    )
    build.add_ground_plane()
    step = 0.025
    points = _make_bed(0.0, 2.1, -0.40, 0.40, depth, step, density, seed=733)
    n = len(points)
    build.add_particles(pos=points.tolist(), vel=np.zeros_like(points).tolist(),
                        mass=[density * step ** 3] * n, radius=[step / 2.0] * n)
    model = build.finalize()
    _snow_material(model, density)
    state, dest = model.state(), model.state()
    state.mpm.particle_Jp.fill_(0.975)
    opts = SolverImplicitMPM.Config()
    opts.voxel_size = 0.05
    opts.max_iterations = 32
    solver = SolverImplicitMPM(model, config=opts)
    bodies = solver.collider_body_index.numpy()

    dt = 0.022 / speed
    q_ski = wp.quat_from_axis_angle(wp.vec3(0.0, 1.0, 0.0), math.radians(-2.0))
    f_ski = []
    for i in range(105):
        x = -0.65 + i * 0.022
        state.body_q.fill_(wp.transform(wp.vec3(x, 0.0, max(0.035, depth - 0.055)), q_ski))
        state.body_qd.fill_(wp.spatial_vector(speed, 0.0, 0.0, 0.0, 0.0, 0.0))
        solver.step(state, dest, None, None, dt)
        state, dest = dest, state
        if 0.55 <= x <= 1.25:
            imp, _, ids = solver.collect_collider_impulses(state)
            ids_np = ids.numpy()
            mask = (ids_np >= 0) & (bodies[ids_np] == ski)
            if mask.any():
                f_ski.append(imp.numpy()[mask].sum(axis=0) / dt)
    xyz = state.particle_q.numpy()
    bed = xyz[(xyz[:, 0] > 0.35) & (xyz[:, 0] < 0.85) & (np.abs(xyz[:, 1]) < 0.07) & (xyz[:, 2] <= depth)]
    ski_rut = max(0.0, depth - (float(np.percentile(bed[:, 2], 95)) + step * 0.5)) if len(bed) > 10 else 0.05
    ski_drag = max(1.0, float(-np.mean(f_ski, axis=0)[0]))
    ski_lift = max(1.0, float(np.mean(f_ski, axis=0)[2]))

    # Part B: lugged track pad shearing snow backward at slip velocity v_slip = speed * slip
    build2 = newton.ModelBuilder()
    SolverImplicitMPM.register_custom_attributes(build2)
    trk = build2.add_body(is_kinematic=True)
    cfg2 = newton.ModelBuilder.ShapeConfig(mu=0.35, density=0)
    build2.add_shape_box(trk, hx=0.55, hy=0.19, hz=0.02, cfg=cfg2)
    for lx in (-0.42, -0.21, 0.0, 0.21, 0.42):
        build2.add_shape_box(trk, hx=0.015, hy=0.19, hz=0.022, cfg=cfg2,
                             xform=wp.transform(wp.vec3(lx, 0.0, -0.032), wp.quat_identity()))
    build2.add_ground_plane()
    pts2 = _make_bed(-0.2, 2.0, -0.45, 0.45, depth, step, density, seed=739)
    n2 = len(pts2)
    build2.add_particles(pos=pts2.tolist(), vel=np.zeros_like(pts2).tolist(),
                         mass=[density * step ** 3] * n2, radius=[step / 2.0] * n2)
    model2 = build2.finalize()
    _snow_material(model2, density)
    st2, ds2 = model2.state(), model2.state()
    st2.mpm.particle_Jp.fill_(0.975)
    solver2 = SolverImplicitMPM(model2, config=opts)
    bodies2 = solver2.collider_body_index.numpy()

    v_slip = max(0.5, speed * slip)
    dt2 = 0.015 / v_slip
    f_trk = []
    # Tow lugged track slightly nose-up while pressing into the snowpack to measure shear/normal traction
    q_trk = wp.quat_from_axis_angle(wp.vec3(0.0, 1.0, 0.0), math.radians(-2.0))
    for i in range(60):
        x = 1.25 - i * 0.015
        z = max(0.055, depth - 0.055)
        st2.body_q.fill_(wp.transform(wp.vec3(x, 0.0, z), q_trk))
        st2.body_qd.fill_(wp.spatial_vector(-v_slip, 0.0, -0.35, 0.0, 0.0, 0.0))
        solver2.step(st2, ds2, None, None, dt2)
        st2, ds2 = ds2, st2
        if 15 <= i <= 50:
            imp, _, ids = solver2.collect_collider_impulses(st2)
            ids_np = ids.numpy()
            mask = (ids_np >= 0) & (bodies2[ids_np] == trk)
            if mask.any():
                f_trk.append(imp.numpy()[mask].sum(axis=0) / dt2)
    xyz2 = st2.particle_q.numpy()
    bed2 = xyz2[(xyz2[:, 0] > 0.70) & (xyz2[:, 0] < 1.35) & (np.abs(xyz2[:, 1]) < 0.16) & (xyz2[:, 2] <= depth)]
    trk_rut = max(0.0, depth - (float(np.percentile(bed2[:, 2], 95)) + step * 0.5)) if len(bed2) > 10 else 0.06
    tm = np.mean(f_trk, axis=0)
    # Forward thrust reaction on track is +x when track pushes snow toward -x
    shear_ratio = float(np.clip(abs(tm[0]) / max(1.0, tm[2]), 0.15, 2.5))
    return [depth, density, slip, round(ski_drag, 2), round(ski_lift, 2), round(ski_rut, 5),
            round(shear_ratio, 4), round(trk_rut, 5)]


def _load_existing(name):
    if not DATA_PATH.exists():
        return None
    text = DATA_PATH.read_text(encoding="utf-8")
    m = re.search(rf"export const {name} = (\[[\s\S]*?\]);", text)
    if not m:
        return None
    cleaned = re.sub(r",\s*\]", "]", m.group(1))
    return json.loads(cleaned)


def _format_table(comment, name, rows):
    return (f"// {comment}\n"
            f"export const {name} = [\n"
            + "".join("  " + json.dumps(r) + ",\n" for r in rows)
            + "];\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--smoke", action="store_true", help="Run one case of the selected sweep(s) without writing")
    ap.add_argument("--only", default="tow,carve,plunge,track,sled",
                    help="Comma-separated subset of: tow,carve,plunge,track,sled")
    args = ap.parse_args()
    wanted = {s.strip().lower() for s in args.only.split(",") if s.strip()}

    if args.smoke:
        if "tow" in wanted:
            print(tow(6, 0.15, 90, -1), flush=True)
            if wanted == {"tow"} or len(wanted) == 5:
                return
        if "carve" in wanted:
            print("CARVE", carve(35, 30, 0.25, 130), flush=True)
        if "plunge" in wanted:
            print("PLUNGE", plunge(8, 8, 0.50, 120, 0), flush=True)
        if "track" in wanted:
            print("TRACK", track_cross(30, 0.22, 120), flush=True)
        if "sled" in wanted:
            print("SLED", sled_tow(0.25, 130, 0.20), flush=True)
        return

    tables = {}
    for key in ("TOW", "CARVE", "PLUNGE", "TRACK", "SLED"):
        tables[key] = _load_existing(key)

    if "tow" in wanted or tables["TOW"] is None:
        tables["TOW"] = []
        for case in product([6, 15], [0.15, 0.35], [90, 170], [-1, 0, 1]):
            row = tow(*case)
            tables["TOW"].append(row)
            print("TOW", row, flush=True)

    if "carve" in wanted or tables["CARVE"] is None:
        tables["CARVE"] = []
        for case in product([15, 45], [0, 30, 60], [0.15, 0.35], [90, 170]):
            row = carve(*case)
            tables["CARVE"].append(row)
            print("CARVE", row, flush=True)

    if "plunge" in wanted or tables["PLUNGE"] is None:
        tables["PLUNGE"] = []
        for case in product([4, 10], [5, 13], [0.25, 0.65], [90, 170], [-8, 8]):
            row = plunge(*case)
            tables["PLUNGE"].append(row)
            print("PLUNGE", row, flush=True)

    if "track" in wanted or tables["TRACK"] is None:
        tables["TRACK"] = []
        for case in product([0, 30, 60], [0.0, 0.22], [90, 170]):
            row = track_cross(*case)
            tables["TRACK"].append(row)
            print("TRACK", row, flush=True)

    if "sled" in wanted or tables["SLED"] is None:
        tables["SLED"] = []
        for case in product([0.15, 0.35], [90, 170], [0.05, 0.35]):
            row = sled_tow(*case)
            tables["SLED"].append(row)
            print("SLED", row, flush=True)

    out = "".join([
        _format_table("Generated by tools/powder.py. m/s, m, kg/m³, trim, drag N, lift N, rut m, lateral displacement m", "TOW", tables["TOW"]),
        "\n",
        _format_table("Edged carve & slash at 11 m/s. edge deg, yaw deg, depth m, kg/m³, drag N, side N, lift N, rut m, bank m, bank asymmetry", "CARVE", tables["CARVE"]),
        "\n",
        _format_table("Coupled 76 kg deep-snow landing plunge. vn m/s, vp m/s, depth m, kg/m³, pitch deg, peak up g, avg drag g, pitch torque Nm, hole m, exit vp ratio", "PLUNGE", tables["PLUNGE"]),
        "\n",
        _format_table("Two-pass furrow follow & oblique rim crossing at 10 m/s. angle deg, offset m, kg/m³, drag ratio, lift ratio, lat deflect N, spray ratio", "TRACK", tables["TRACK"]),
        "\n",
        _format_table("Snowmobile ski & lugged track in snow at 10 m/s. depth m, kg/m³, slip, ski drag N, ski lift N, ski rut m, track shear ratio, track rut m", "SLED", tables["SLED"]),
    ])
    DATA_PATH.write_text(out, encoding="utf-8")
    print(f"Wrote {DATA_PATH}", flush=True)


if __name__ == "__main__":
    main()
