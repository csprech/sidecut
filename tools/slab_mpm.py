"""Offline NVIDIA Warp MPM weak-layer slab release + wp.Tape autodiff calibration.

Runs SolverImplicitMPM on a sloped two-layer snowpack (brittle weak layer under
a cohesive wind-packed slab) across slope angles, slab thicknesses, and densities.
Then uses Warp's automatic differentiation (wp.Tape) to fit compact Voellmy +
displacement-decaying basal friction parameters directly to the MPM trajectories.

Writes src/slabData.js for bounded calibration of src/slab.js and src/avalanche.js.

Usage:
  python tools/slab_mpm.py          # run 8-case MPM sweep + wp.Tape fit, write src/slabData.js
  python tools/slab_mpm.py --smoke  # run 1 MPM slab case + autodiff check without writing
"""
import argparse
import json
import math
from itertools import product
from pathlib import Path
import numpy as np
import warp as wp
import newton
from newton.solvers import SolverImplicitMPM

wp.config.log_level = wp.LOG_WARNING
wp.init()

DATA_PATH = Path(__file__).resolve().parents[1] / "src" / "slabData.js"
G = 9.81


def run_slab_case(slope_deg, thick, density):
    """Simulate a cohesive snow slab sliding over a collapsible weak layer on an inclined bed."""
    rad = math.radians(slope_deg)
    build = newton.ModelBuilder(gravity=(G * math.sin(rad), 0.0, -G * math.cos(rad)))
    SolverImplicitMPM.register_custom_attributes(build)
    build.add_ground_plane()

    # Bed dimensions: x downslope [0, 3.6] m, y cross-slope [-0.45, 0.45] m, z bed-normal
    step = 0.04
    weak_h = 0.06
    grid = np.mgrid[0.2:3.6:step, -0.40:0.40:step, 0.0:(weak_h + thick):step]
    pts = grid.reshape(3, -1).T + step * 0.5
    rng = np.random.default_rng(811)
    pts += rng.uniform(-0.004, 0.004, pts.shape)
    is_weak = pts[:, 2] < weak_h
    n = len(pts)

    # Weak layer has lower density (~110 kg/m3) and collapses under load
    masses = np.where(is_weak, 110.0 * step ** 3, density * step ** 3)
    build.add_particles(
        pos=pts.tolist(),
        vel=np.zeros_like(pts).tolist(),
        mass=masses.tolist(),
        radius=[step * 0.5] * n,
    )
    model = build.finalize()

    m = model.mpm
    weak_mask = is_weak.astype(np.float32)
    slab_mask = 1.0 - weak_mask
    # Cohesive wind slab vs collapsible weak layer (surface/depth hoar)
    E = slab_mask * (5.5e5 * (density / 200.0) ** 1.5) + weak_mask * 3.5e4
    yp = slab_mask * (8500.0 * (density / 200.0) ** 2) + weak_mask * 450.0
    tyr = slab_mask * 0.08 + weak_mask * 0.004
    ys = slab_mask * 120.0 + weak_mask * 12.0
    fric = slab_mask * 0.48 + weak_mask * 0.36
    hard = slab_mask * 3.5 + weak_mask * 0.5
    dil = slab_mask * 0.12 + weak_mask * (-0.10)  # weak layer contracts on failure (anticrack)

    m.young_modulus.assign(E.astype(np.float32))
    m.poisson_ratio.fill_(0.25)
    m.friction.assign(fric.astype(np.float32))
    m.yield_pressure.assign(yp.astype(np.float32))
    m.tensile_yield_ratio.assign(tyr.astype(np.float32))
    m.yield_stress.assign(ys.astype(np.float32))
    m.hardening.assign(hard.astype(np.float32))
    m.dilatancy.assign(dil.astype(np.float32))

    state, dest = model.state(), model.state()
    state.mpm.particle_Jp.fill_(0.98)
    # Trigger failure by nucleating initial downslope perturbation in the weak layer
    vel0 = np.zeros((n, 3), dtype=np.float32)
    trigger = is_weak & (pts[:, 0] < 1.0)
    vel0[trigger, 0] = 0.35
    vel0[trigger, 2] = -0.25
    state.particle_qd.assign(vel0)

    opts = SolverImplicitMPM.Config()
    opts.voxel_size = 0.06
    opts.max_iterations = 28
    solver = SolverImplicitMPM(model, config=opts)

    dt = 0.008
    slab_idx = np.where(~is_weak)[0]
    x0 = float(pts[slab_idx, 0].mean())
    z0 = float(pts[slab_idx, 2].mean())
    ts, vs, disps = [], [], []
    settle = 0.0
    for step_i in range(150):
        solver.step(state, dest, None, None, dt)
        state, dest = dest, state
        if step_i % 5 == 4:
            q = state.particle_q.numpy()[slab_idx]
            qd = state.particle_qd.numpy()[slab_idx]
            t = (step_i + 1) * dt
            v = float(np.maximum(0.0, qd[:, 0].mean()))
            d = float(max(0.0, q[:, 0].mean() - x0))
            settle = max(settle, float(max(0.0, z0 - q[:, 2].mean())))
            ts.append(t)
            vs.append(v)
            disps.append(d)

    q_end = state.particle_q.numpy()[slab_idx]
    # Estimate slab fracture / longitudinal strain spread
    spread = float(q_end[:, 0].std() / max(1e-3, pts[slab_idx, 0].std()))
    # Peak downslope speed and displacement
    peak_v = float(max(vs))
    end_d = float(disps[-1])
    if not np.isfinite([peak_v, end_d, settle, spread]).all():
        raise ValueError("Non-finite slab MPM output")
    return {
        "row": [slope_deg, thick, density, round(peak_v, 3), round(end_d, 3),
                round(min(0.05, settle), 4), round(spread, 4)],
        "slope": slope_deg,
        "thick": thick,
        "ts": ts,
        "vs": vs,
    }


@wp.kernel
def _voellmy_rollout_loss(
    params: wp.array(dtype=float),      # [mu0, mu_run, inv_decay, inv_xi]
    slopes_rad: wp.array(dtype=float),
    thicks: wp.array(dtype=float),
    target_v: wp.array2d(dtype=float),  # (n_cases, n_steps)
    dt: float,
    n_cases: int,
    n_steps: int,
    loss: wp.array(dtype=float),
):
    c = wp.tid()
    if c >= n_cases:
        return
    mu0 = params[0]
    mu_run = params[1]
    inv_d = params[2]
    inv_xi = params[3]
    th = slopes_rad[c]
    D = thicks[c]
    sin_t = wp.sin(th)
    cos_t = wp.cos(th)
    v = float(0.0)
    s = float(0.0)
    err = float(0.0)
    sub = 5
    h = dt / float(sub)
    for k in range(n_steps):
        for _ in range(sub):
            mu = mu_run + (mu0 - mu_run) * wp.exp(-s * inv_d)
            acc = 9.81 * (sin_t - cos_t * mu) - 9.81 * v * v * inv_xi / D
            v = wp.max(0.0, v + acc * h)
            s = s + v * h
        diff = v - target_v[c, k]
        err = err + diff * diff
    wp.atomic_add(loss, 0, err / float(n_cases * n_steps))


def fit_voellmy_tape(cases):
    """Fit Voellmy + decaying-friction ODE parameters to MPM trajectories using wp.Tape autodiff."""
    n_cases = len(cases)
    n_steps = len(cases[0]["vs"])
    dt = cases[0]["ts"][1] - cases[0]["ts"][0]
    slopes_rad = wp.array([math.radians(c["slope"]) for c in cases], dtype=float)
    thicks = wp.array([c["thick"] for c in cases], dtype=float)
    target_v = wp.array(np.asarray([c["vs"] for c in cases], dtype=np.float32), dtype=float)

    # Initial guess near literature values: mu0=0.52, mu_run=0.40, decay_dist=1.8m (inv=0.55), xi=3600 (inv=1/3600)
    p = np.array([0.52, 0.40, 0.55, 1.0 / 3600.0], dtype=np.float32)
    lr = np.array([0.08, 0.08, 0.15, 2e-5], dtype=np.float32)
    lo = np.array([0.44, 0.34, 0.25, 1.0 / 5000.0], dtype=np.float32)
    hi = np.array([0.62, 0.48, 1.40, 1.0 / 1800.0], dtype=np.float32)

    params = wp.array(p, dtype=float, requires_grad=True)
    loss = wp.zeros(1, dtype=float, requires_grad=True)
    last_loss = 0.0
    for it in range(90):
        loss.zero_()
        tape = wp.Tape()
        with tape:
            wp.launch(
                _voellmy_rollout_loss,
                dim=n_cases,
                inputs=[params, slopes_rad, thicks, target_v, float(dt), n_cases, n_steps, loss],
            )
        tape.backward(loss)
        grad = params.grad.numpy()
        p = np.clip(p - lr * np.clip(grad, -2.0, 2.0), lo, hi)
        params.assign(p)
        tape.zero()
        last_loss = float(loss.numpy()[0])

    mu0, mu_run, inv_d, inv_xi = [float(x) for x in p]
    if mu0 < mu_run + 0.04:
        mu0 = min(0.62, mu_run + 0.06)
    return {
        "mu0": round(mu0, 4),
        "muRun": round(mu_run, 4),
        "decayDist": round(1.0 / inv_d, 3),
        "xi": round(1.0 / inv_xi, 1),
        "rmse": round(math.sqrt(max(0.0, last_loss)), 4),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--smoke", action="store_true")
    args = ap.parse_args()

    if args.smoke:
        c = run_slab_case(38, 0.40, 210)
        fit = fit_voellmy_tape([c])
        print("slab_mpm smoke ok:", c["row"], fit, flush=True)
        return

    cases = []
    for slope_deg, thick, density in product([34, 40], [0.30, 0.55], [180, 250]):
        c = run_slab_case(slope_deg, thick, density)
        cases.append(c)
        print("SLAB", c["row"], flush=True)

    fit = fit_voellmy_tape(cases)
    mean_settle = float(np.mean([c["row"][5] for c in cases]))
    mean_spread = float(np.mean([c["row"][6] for c in cases]))
    fit["settle"] = round(mean_settle, 4)
    fit["spread"] = round(mean_spread, 4)

    text = (
        "// Generated by tools/slab_mpm.py using NVIDIA Warp + Newton Implicit MPM and wp.Tape autodiff.\n"
        "// SLAB_MPM: [slope deg, thick m, density kg/m³, peak v m/s, 1.2s disp m, weak-layer collapse m, strain spread]\n"
        "export const SLAB_MPM = [\n"
        + "".join("  " + json.dumps(c["row"]) + ",\n" for c in cases)
        + "];\n\n"
        f"export const SLAB_FIT = {json.dumps(fit)};\n"
    )
    DATA_PATH.write_text(text, encoding="utf-8")
    print(f"Wrote {DATA_PATH}: {fit}", flush=True)


if __name__ == "__main__":
    main()
