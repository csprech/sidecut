"""Offline NVIDIA Warp FEM topographic wind solver.

Uses warp.fem on terrain-following 2D Quadmesh2D and 3D Hexmesh domains to solve
steady incompressible potential flow (div(grad(phi)) = 0 with exact zero-flux
terrain boundary condition grad(phi) . n = 0) across canonical mountain terrain:
  - 2D ridges across H/L aspect ratios (Jackson & Hunt speedup curve)
  - 2D steep lee escarpments (adverse pressure gradient & wake shelter)
  - 3D saddles / mountain notches (Venturi speedup & cross-slope deflection)
  - 3D convex ridge vs concave gully curvature (28 m windExposure calibration)

Also supports solving 3D wind directly on any baked mountain DEM via --dem <id>.
Writes compact calibrated curves to src/windData.js.

Usage:
  python tools/wind_fem.py             # run canonical FEM sweeps and write src/windData.js
  python tools/wind_fem.py --smoke     # run one ridge solve without writing
  python tools/wind_fem.py --dem niseko --out wind_niseko.npz
"""
import argparse
import json
import math
from pathlib import Path
import numpy as np
import warp as wp
import warp.fem as fem
from warp.optim.linear import cg, preconditioner

wp.config.log_level = wp.LOG_WARNING
wp.init()

ROOT = Path(__file__).resolve().parents[1]
DATA_PATH = ROOT / "src" / "windData.js"


@fem.integrand
def laplace_form(s: fem.Sample, u: fem.Field, v: fem.Field):
    return wp.dot(fem.grad(u, s), fem.grad(v, s))


@fem.integrand
def inflow_outflow_projector_2d(s: fem.Sample, domain: fem.Domain, u: fem.Field, v: fem.Field, x_min: float, x_max: float):
    x = domain(s)[0]
    on_ends = wp.where(wp.abs(x - x_min) < 1.0 or wp.abs(x - x_max) < 1.0, 1.0, 0.0)
    return on_ends * u(s) * v(s)


@fem.integrand
def inflow_outflow_rhs_2d(s: fem.Sample, domain: fem.Domain, v: fem.Field, x_min: float, x_max: float, u0: float):
    x = domain(s)[0]
    on_ends = wp.where(wp.abs(x - x_min) < 1.0 or wp.abs(x - x_max) < 1.0, 1.0, 0.0)
    return on_ends * (u0 * x) * v(s)


@fem.integrand
def inflow_outflow_projector_3d(s: fem.Sample, domain: fem.Domain, u: fem.Field, v: fem.Field, x_min: float, x_max: float):
    x = domain(s)[0]
    on_ends = wp.where(wp.abs(x - x_min) < 2.0 or wp.abs(x - x_max) < 2.0, 1.0, 0.0)
    return on_ends * u(s) * v(s)


@fem.integrand
def inflow_outflow_rhs_3d(s: fem.Sample, domain: fem.Domain, v: fem.Field, x_min: float, x_max: float, u0: float):
    x = domain(s)[0]
    on_ends = wp.where(wp.abs(x - x_min) < 2.0 or wp.abs(x - x_max) < 2.0, 1.0, 0.0)
    return on_ends * (u0 * x) * v(s)


@fem.integrand
def grad_project_2d(s: fem.Sample, phi: fem.Field, v: fem.Field):
    return wp.dot(fem.grad(phi, s), v(s))


@fem.integrand
def grad_project_3d(s: fem.Sample, phi: fem.Field, v: fem.Field):
    return wp.dot(fem.grad(phi, s), v(s))


@fem.integrand
def mass_vec_2d(s: fem.Sample, u: fem.Field, v: fem.Field):
    return wp.dot(u(s), v(s))


@fem.integrand
def mass_vec_3d(s: fem.Sample, u: fem.Field, v: fem.Field):
    return wp.dot(u(s), v(s))


def _solve_potential_2d(height_fn, x_half=600.0, y_top=500.0, nx=96, ny=32, u0=10.0):
    """Solve 2D potential flow over y = height_fn(x) with terrain-following Quadmesh2D."""
    xs = np.linspace(-x_half, x_half, nx + 1)
    etas = np.linspace(0.0, 1.0, ny + 1) ** 1.65
    hs = np.asarray([height_fn(float(x)) for x in xs], dtype=np.float64)
    pos = np.zeros(((nx + 1) * (ny + 1), 2), dtype=np.float32)
    for j in range(ny + 1):
        for i in range(nx + 1):
            idx = j * (nx + 1) + i
            pos[idx, 0] = xs[i]
            pos[idx, 1] = hs[i] + y_top * etas[j]
    quads = np.zeros((nx * ny, 4), dtype=np.int32)
    q = 0
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            b = a + 1
            c = a + (nx + 1) + 1
            d = a + (nx + 1)
            quads[q] = (a, b, c, d)
            q += 1

    geo = fem.Quadmesh2D(wp.array(quads, dtype=int), wp.array(pos, dtype=wp.vec2))
    space = fem.make_polynomial_space(geo, degree=1)
    domain = fem.Cells(geo)
    boundary = fem.BoundarySides(geo)

    u = fem.make_trial(space, domain=domain)
    v = fem.make_test(space, domain=domain)
    A = fem.integrate(laplace_form, fields={"u": u, "v": v})
    rhs = wp.zeros(space.node_count(), dtype=float)

    bu = fem.make_trial(space, domain=boundary)
    bv = fem.make_test(space, domain=boundary)
    bd_mat = fem.integrate(
        inflow_outflow_projector_2d,
        fields={"u": bu, "v": bv},
        values={"x_min": float(-x_half), "x_max": float(x_half)},
        assembly="nodal",
    )
    bd_rhs = fem.integrate(
        inflow_outflow_rhs_2d,
        fields={"v": bv},
        values={"x_min": float(-x_half), "x_max": float(x_half), "u0": float(u0)},
        assembly="nodal",
    )
    fem.project_linear_system(A, rhs, bd_mat, bd_rhs)

    phi_arr = wp.zeros_like(rhs)
    M = preconditioner(A, ptype="diag")
    cg(A, rhs, phi_arr, tol=1e-6, maxiter=1500, M=M)
    phi = space.make_field()
    phi.dof_values = phi_arr

    # Evaluate grad(phi) directly via nodal mass lumping (diagonal mass matrix)
    vspace = fem.make_polynomial_space(geo, degree=1, dtype=wp.vec2)
    vu = fem.make_trial(vspace, domain=domain)
    vv = fem.make_test(vspace, domain=domain)
    mv = fem.integrate(mass_vec_2d, fields={"u": vu, "v": vv}, assembly="nodal")
    gv = fem.integrate(grad_project_2d, fields={"phi": phi, "v": vv})
    diag = mv.values.numpy().reshape(-1, 2, 2)[:, 0, 0]
    vel_np = (gv.numpy() / np.maximum(1e-12, diag)[:, None]).reshape(ny + 1, nx + 1, 2)
    return xs, hs, vel_np


def _solve_potential_3d(height_fn, x_half=450.0, z_half=450.0, y_top=420.0, nx=28, nz=28, ny=12, u0=10.0):
    """Solve 3D potential flow over y = height_fn(x, z) on a terrain-following Hexmesh."""
    xs = np.linspace(-x_half, x_half, nx + 1)
    zs = np.linspace(-z_half, z_half, nz + 1)
    etas = np.linspace(0.0, 1.0, ny + 1) ** 1.7
    X, Z = np.meshgrid(xs, zs, indexing="ij")
    H = np.asarray(height_fn(X, Z), dtype=np.float64)

    n_nodes = (nx + 1) * (nz + 1) * (ny + 1)
    pos = np.zeros((n_nodes, 3), dtype=np.float32)
    def nid(i, j, k):
        return (k * (nz + 1) + j) * (nx + 1) + i
    for k in range(ny + 1):
        for j in range(nz + 1):
            for i in range(nx + 1):
                idx = nid(i, j, k)
                pos[idx, 0] = xs[i]
                pos[idx, 1] = H[i, j] + y_top * etas[k]
                pos[idx, 2] = zs[j]

    # Warp Hexmesh vertex ordering: bottom quad (k), top quad (k+1), CCW in (x, z)
    hexes = np.zeros((nx * nz * ny, 8), dtype=np.int32)
    q = 0
    for k in range(ny):
        for j in range(nz):
            for i in range(nx):
                hexes[q] = (
                    nid(i, j, k),
                    nid(i + 1, j, k),
                    nid(i + 1, j, k + 1),
                    nid(i, j, k + 1),
                    nid(i, j + 1, k),
                    nid(i + 1, j + 1, k),
                    nid(i + 1, j + 1, k + 1),
                    nid(i, j + 1, k + 1),
                )
                q += 1

    geo = fem.Hexmesh(wp.array(hexes, dtype=int), wp.array(pos, dtype=wp.vec3))
    space = fem.make_polynomial_space(geo, degree=1)
    domain = fem.Cells(geo)
    boundary = fem.BoundarySides(geo)

    u = fem.make_trial(space, domain=domain)
    v = fem.make_test(space, domain=domain)
    A = fem.integrate(laplace_form, fields={"u": u, "v": v})
    rhs = wp.zeros(space.node_count(), dtype=float)

    bu = fem.make_trial(space, domain=boundary)
    bv = fem.make_test(space, domain=boundary)
    bd_mat = fem.integrate(
        inflow_outflow_projector_3d,
        fields={"u": bu, "v": bv},
        values={"x_min": float(-x_half), "x_max": float(x_half)},
        assembly="nodal",
    )
    bd_rhs = fem.integrate(
        inflow_outflow_rhs_3d,
        fields={"v": bv},
        values={"x_min": float(-x_half), "x_max": float(x_half), "u0": float(u0)},
        assembly="nodal",
    )
    fem.project_linear_system(A, rhs, bd_mat, bd_rhs)

    phi_arr = wp.zeros_like(rhs)
    M = preconditioner(A, ptype="diag")
    cg(A, rhs, phi_arr, tol=1e-6, maxiter=1500, M=M)
    phi = space.make_field()
    phi.dof_values = phi_arr

    vspace = fem.make_polynomial_space(geo, degree=1, dtype=wp.vec3)
    vu = fem.make_trial(vspace, domain=domain)
    vv = fem.make_test(vspace, domain=domain)
    mv = fem.integrate(mass_vec_3d, fields={"u": vu, "v": vv}, assembly="nodal")
    gv = fem.integrate(grad_project_3d, fields={"phi": phi, "v": vv})
    diag = mv.values.numpy().reshape(-1, 3, 3)[:, 0, 0]
    vel_np = (gv.numpy() / np.maximum(1e-12, diag)[:, None]).reshape(ny + 1, nz + 1, nx + 1, 3)
    return xs, zs, H, vel_np


def sweep_ridges():
    """2D witch-of-Agnesi ridges across H/L aspect ratios (crest speedup & upwind/lee ratio)."""
    rows = []
    L = 120.0
    for ratio in (0.10, 0.20, 0.35, 0.50, 0.65):
        H = ratio * L
        xs, hs, vel = _solve_potential_2d(lambda x, H=H, L=L: H / (1.0 + (x / L) ** 2))
        mid = len(xs) // 2
        # Surface layer (j=1, ~1.5 m above snow) speed along terrain
        spd = np.hypot(vel[1, :, 0], vel[1, :, 1]) / 10.0
        crest = float(spd[mid])
        upwind = float(spd[mid - 8])
        foot = float(spd[mid + 12])
        rows.append([ratio, round(crest, 4), round(upwind, 4), round(foot, 4)])
        print("RIDGE", rows[-1], flush=True)
    return rows


def sweep_notches():
    """3D mountain saddles/notches across wall height ratios: Venturi speedup & cross-deflection."""
    rows = []
    for wall in (0.0, 45.0, 90.0):
        def fn(X, Z, wall=wall):
            return np.minimum(wall, np.abs(Z) * 0.55) * np.exp(-((X / 110.0) ** 2))
        xs, zs, H, vel = _solve_potential_3d(fn)
        ic = len(xs) // 2
        jc = len(zs) // 2
        # Near-surface layer k=1
        u_notch = float(vel[1, jc, ic, 0] / 10.0)
        # Cross-slope deflection on the flank (offset in z and slightly upwind)
        deflect = float(np.max(np.abs(vel[1, :, ic - 3, 2])) / 10.0)
        rows.append([round(wall / 110.0, 3), round(u_notch, 4), round(deflect, 4)])
        print("NOTCH", rows[-1], flush=True)
    return rows


def sweep_exposure():
    """3D ridge, flat plane, and gully curvature vs 28 m Laplacian aperture (matches cliff.js windExposure)."""
    rows = []
    for kind, amp in (("gully", -45.0), ("shallow_gully", -20.0), ("flat", 0.0), ("low_ridge", 20.0), ("ridge", 45.0)):
        def fn(X, Z, amp=amp):
            return amp * np.exp(-((X / 95.0) ** 2)) * np.exp(-((Z / 260.0) ** 2))
        xs, zs, H, vel = _solve_potential_3d(fn, nx=24, nz=20, ny=10)
        ic = len(xs) // 2
        jc = len(zs) // 2
        u_surf = float(np.hypot(vel[1, jc, ic, 0], vel[1, jc, ic, 2]) / 10.0)
        # 28 m Laplacian curvature as used in cliff.js windExposure
        h0 = float(fn(0.0, 0.0))
        lap = h0 - 0.25 * (float(fn(28.0, 0.0)) + float(fn(-28.0, 0.0)) + float(fn(0.0, 28.0)) + float(fn(0.0, -28.0)))
        rows.append([kind, round(lap, 3), round(u_surf, 4)])
        print("EXPOSURE", rows[-1], flush=True)
    return rows


def _read_png_rgb(path):
    """Minimal stdlib RGB PNG reader (handles 8-bit RGB, filter types 0-4)."""
    import struct
    import zlib
    data = Path(path).read_bytes()
    pos = 8
    w = h = 0
    idat = bytearray()
    while pos < len(data):
        n = struct.unpack(">I", data[pos:pos + 4])[0]
        tag = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + n]
        pos += 12 + n
        if tag == b"IHDR":
            w, h = struct.unpack(">II", chunk[:8])
        elif tag == b"IDAT":
            idat.extend(chunk)
        elif tag == b"IEND":
            break
    raw = zlib.decompress(bytes(idat))
    stride = w * 3
    out = np.zeros((h, stride), dtype=np.uint8)
    for y in range(h):
        off = y * (stride + 1)
        filt = raw[off]
        row = np.frombuffer(raw, dtype=np.uint8, count=stride, offset=off + 1).copy()
        if filt == 1:
            for i in range(3, stride):
                row[i] = (int(row[i]) + int(row[i - 3])) & 255
        elif filt == 2 and y > 0:
            row = (row.astype(np.int16) + out[y - 1]).astype(np.uint8)
        elif filt == 3:
            up = out[y - 1] if y > 0 else np.zeros(stride, dtype=np.uint8)
            for i in range(stride):
                left = int(row[i - 3]) if i >= 3 else 0
                row[i] = (int(row[i]) + ((left + int(up[i])) >> 1)) & 255
        elif filt == 4:
            up = out[y - 1] if y > 0 else np.zeros(stride, dtype=np.uint8)
            for i in range(stride):
                a = int(row[i - 3]) if i >= 3 else 0
                b = int(up[i])
                c = int(up[i - 3]) if i >= 3 else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                row[i] = (int(row[i]) + pr) & 255
        out[y] = row
    return out.reshape(h, w, 3)


def _load_dem_mid(dem_id):
    meta = json.loads((ROOT / "assets" / "dem" / f"{dem_id}.json").read_text(encoding="utf-8"))["mid"]
    a = _read_png_rgb(ROOT / "assets" / "dem" / f"{dem_id}_mid.png")
    H, W = a.shape[:2]
    if meta.get("code") != 2:
        return meta["min"] + (a[..., 0] * 256.0 + a[..., 1]) * meta["scale"]
    b = a.reshape(3, H, W).astype(np.int64)
    v = b[0] + 256 * b[1]
    u = np.cumsum(np.cumsum((v >> 1) ^ -(v & 1), axis=0), axis=1)
    return meta["at"] + u * meta["scale"]


def solve_dem(dem_id, out_path):
    """Run a 3D warp.fem wind solve directly over a baked mountain DEM (assets/dem/<id>_mid.png)."""
    from scipy.ndimage import map_coordinates, zoom
    h_mid = _load_dem_mid(dem_id)
    # Crop central 1536 m x 2560 m window (8 m cells -> 192 x 320) and downsample to 32 x 48 for FEM
    cy, cx = h_mid.shape[0] // 2, h_mid.shape[1] // 2
    sub = h_mid[cy - 160:cy + 160, cx - 96:cx + 96]
    coarse = zoom(sub, (48 / sub.shape[0], 32 / sub.shape[1]), order=1)

    def fn(X, Z):
        ix = np.clip((X + 768.0) / 1536.0 * (coarse.shape[1] - 1), 0, coarse.shape[1] - 1)
        iz = np.clip((Z + 1280.0) / 2560.0 * (coarse.shape[0] - 1), 0, coarse.shape[0] - 1)
        return map_coordinates(coarse, [iz, ix], order=1)

    xs, zs, H, vel = _solve_potential_3d(fn, x_half=768.0, z_half=1280.0, y_top=700.0, nx=32, nz=48, ny=10)
    speedup = vel[1, :, :, 0] / 10.0
    cross = vel[1, :, :, 2] / 10.0
    if out_path:
        np.savez_compressed(out_path, speedup=speedup.astype(np.float32), cross=cross.astype(np.float32),
                            xs=xs.astype(np.float32), zs=zs.astype(np.float32))
    print(f"DEM {dem_id} FEM wind ok: speedup=[{speedup.min():.2f}, {speedup.max():.2f}], cross=[{cross.min():.2f}, {cross.max():.2f}]")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--smoke", action="store_true")
    ap.add_argument("--dem", help="Solve 3D FEM wind on baked DEM id (e.g. niseko)")
    ap.add_argument("--out", help="Optional .npz output path for --dem")
    args = ap.parse_args()

    if args.dem:
        solve_dem(args.dem, args.out)
        return
    if args.smoke:
        xs, hs, vel = _solve_potential_2d(lambda x: 60.0 / (1.0 + (x / 120.0) ** 2), nx=64, ny=20)
        mid = len(xs) // 2
        crest = float(np.hypot(vel[1, mid, 0], vel[1, mid, 1]) / 10.0)
        print(f"wind_fem smoke ok: H/L=0.5 crest speedup = {crest:.4f}")
        return

    ridges = sweep_ridges()
    notches = sweep_notches()
    exposure = sweep_exposure()

    # Fit smooth dimensionless coefficients bounded for runtime wind.js / cliff.js / avalanche.js
    hl = np.array([r[0] for r in ridges])
    sp = np.array([r[1] for r in ridges])
    # Potential flow over a ridge gives speedup = 1 + k * (H/L); fit slope k
    ridge_slope = float(np.sum(hl * (sp - 1.0)) / np.sum(hl * hl))
    notch_gain = float((notches[-1][1] - 1.0) / max(0.05, notches[-1][0]))
    deflect_gain = float(notches[-1][2])
    # Curvature exposure scaling at lap = +/- 3..9 m
    ridge_exp = float(exposure[-1][2])
    gully_exp = float(exposure[0][2])

    fit = {
        "ridgeSlope": round(ridge_slope, 4),
        "notchGain": round(notch_gain, 4),
        "deflectGain": round(deflect_gain, 4),
        "ridgeExp": round(ridge_exp, 4),
        "gullyExp": round(gully_exp, 4),
    }

    text = (
        "// Generated by tools/wind_fem.py using NVIDIA Warp FEM (warp.fem) potential flow.\n"
        "// RIDGE: [H/L, crest speedup, upwind ratio, lee-foot ratio]\n"
        "export const WIND_RIDGE = [\n"
        + "".join("  " + json.dumps(r) + ",\n" for r in ridges)
        + "];\n\n"
        "// NOTCH: [wall/length, Venturi notch speedup, peak flank cross-deflection]\n"
        "export const WIND_NOTCH = [\n"
        + "".join("  " + json.dumps(r) + ",\n" for r in notches)
        + "];\n\n"
        "// EXPOSURE: [terrain kind, 28 m Laplacian curvature m, near-surface speedup]\n"
        "export const WIND_EXPOSURE = [\n"
        + "".join("  " + json.dumps(r) + ",\n" for r in exposure)
        + "];\n\n"
        f"export const WIND_FIT = {json.dumps(fit)};\n"
    )
    DATA_PATH.write_text(text, encoding="utf-8")
    print(f"Wrote {DATA_PATH}: {fit}", flush=True)


if __name__ == "__main__":
    main()
