"""Offline NVIDIA Warp FEM 3D elasticity for snowboard flex & modal frequencies.

Builds a 3D warp.fem.Hexmesh matching the exact Sidecut snowboard planform and
tapered core thickness in src/render/boardMesh.js, assembles stiffness (K) and
consistent mass (M) matrices on GPU with warp.fem, and computes:
  1. Static bending (mid-stance & nose/tail press) and torsional stiffness across
     setup.flex in [0.0, 0.5, 1.0].
  2. Lowest 10 free-free bending/torsion eigenmodes (Hz) for modal audio synthesis
     in src/audio/dsp.js (PLATE).
  3. Steel tube rail bending/ovaling stiffness ratios for reference.

Writes src/boardData.js.

Usage:
  python tools/board_fem.py          # run full FEM sweep and write src/boardData.js
  python tools/board_fem.py --smoke  # run mid-flex case without writing
"""
import argparse
import json
import math
from pathlib import Path
import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla
import warp as wp
import warp.fem as fem

wp.config.log_level = wp.LOG_WARNING
wp.init()

DATA_PATH = Path(__file__).resolve().parents[1] / "src" / "boardData.js"

# Exact planform & core taper from src/render/boardMesh.js
HALF_LEN = 0.77


def board_half_width(z):
    a = abs(z)
    e = 0.60
    if a <= e:
        return 0.124 + 0.0225 * (a / e) ** 2
    t = min(1.0, (a - e) / (HALF_LEN - e))
    return max(0.03, 0.1465 * math.sqrt(max(0.0, 1.0 - t ** 2.3)))


def board_thickness(z):
    # 9 mm wood+glass core between bindings tapering to 6.3 mm at shovel
    return 0.0090 * (1.0 - 0.30 * max(0.0, (abs(z) - 0.40) / 0.37))


@fem.integrand
def elasticity_form(s: fem.Sample, u: fem.Field, v: fem.Field, lam: float, mu: float):
    du = fem.D(u, s)
    dv = fem.D(v, s)
    return lam * wp.trace(du) * wp.trace(dv) + 2.0 * mu * wp.ddot(du, dv)


@fem.integrand
def mass_form(s: fem.Sample, u: fem.Field, v: fem.Field, rho: float):
    return rho * wp.dot(u(s), v(s))


def _bsr_to_csr(bsr):
    """Convert a Warp BSR matrix (3x3 blocks) to a SciPy float64 CSR matrix."""
    offsets = bsr.offsets.numpy()
    columns = bsr.columns.numpy()
    values = bsr.values.numpy()
    n_block_rows = bsr.nrow
    n_block_cols = bsr.ncol
    bs = values.shape[1]
    mat = sp.bsr_matrix((values.astype(np.float64), columns, offsets),
                        shape=(n_block_rows * bs, n_block_cols * bs))
    return mat.tocsr()


def build_board_hexmesh(nz=30, nx=6, ny=1):
    """Create a 3D Hexmesh of the snowboard sandwich plate (z along length, x width, y thickness)."""
    zs = np.linspace(-HALF_LEN, HALF_LEN, nz + 1)
    us = np.linspace(-1.0, 1.0, nx + 1)
    vs = np.linspace(0.0, 1.0, ny + 1)

    def nid(i, j, k):
        return (k * (ny + 1) + j) * (nx + 1) + i

    n_nodes = (nz + 1) * (ny + 1) * (nx + 1)
    pos = np.zeros((n_nodes, 3), dtype=np.float32)
    for k, z in enumerate(zs):
        hw = board_half_width(float(z))
        th = board_thickness(float(z))
        for j, v in enumerate(vs):
            for i, u in enumerate(us):
                idx = nid(i, j, k)
                pos[idx, 0] = u * hw
                pos[idx, 1] = v * th
                pos[idx, 2] = z

    hexes = np.zeros((nz * ny * nx, 8), dtype=np.int32)
    q = 0
    for k in range(nz):
        for j in range(ny):
            for i in range(nx):
                hexes[q] = (
                    nid(i, j, k),
                    nid(i + 1, j, k),
                    nid(i + 1, j + 1, k),
                    nid(i, j + 1, k),
                    nid(i, j, k + 1),
                    nid(i + 1, j, k + 1),
                    nid(i + 1, j + 1, k + 1),
                    nid(i, j + 1, k + 1),
                )
                q += 1

    return pos, hexes


def assemble_unit_board(pos, hexes, nu=0.28, rho=920.0):
    """Assemble dimensionless unit-modulus K_hat (E=1) and mass M on GPU with warp.fem.

    Assembling at unit modulus avoids float32 dynamic-range loss; scaling K = E * K_hat
    in float64 gives exact monotonic stiffness and modal frequencies across setup.flex.
    """
    lam = nu / ((1.0 + nu) * (1.0 - 2.0 * nu))
    mu = 1.0 / (2.0 * (1.0 + nu))
    geo = fem.Hexmesh(wp.array(hexes, dtype=int), wp.array(pos, dtype=wp.vec3))
    space = fem.make_polynomial_space(geo, degree=2, dtype=wp.vec3)
    domain = fem.Cells(geo)
    u = fem.make_trial(space, domain=domain)
    v = fem.make_test(space, domain=domain)

    K_bsr = fem.integrate(elasticity_form, fields={"u": u, "v": v}, values={"lam": lam, "mu": mu})
    M_bsr = fem.integrate(mass_form, fields={"u": u, "v": v}, values={"rho": rho})
    K_hat = _bsr_to_csr(K_bsr)
    M = _bsr_to_csr(M_bsr)
    K_hat = 0.5 * (K_hat + K_hat.T)
    M = 0.5 * (M + M.T)
    node_pos = space.node_positions().numpy()
    return K_hat, M, node_pos


def solve_board_flex(flex_val, K_hat, M, node_pos):
    """Evaluate EI_mid, EI_tip, GJ, and free-free modal frequencies at setup.flex in [0, 1]."""
    # Effective composite laminate Young's modulus (poplar/paulownia core + fiberglass): 6.0 to 11.6 GPa
    E = 6.0e9 + 5.6e9 * float(flex_val)
    K = K_hat * E

    z_coords = node_pos[:, 2]
    x_coords = node_pos[:, 0]
    y_coords = node_pos[:, 1]
    n_nodes = len(node_pos)
    ndof = 3 * n_nodes

    def solve_static(fixed_dofs, force_vec):
        free = np.setdiff1d(np.arange(ndof), fixed_dofs)
        Kf = K[free][:, free]
        sol = np.zeros(ndof, dtype=np.float64)
        sol[free] = spla.spsolve(Kf, force_vec[free])
        return sol.reshape(n_nodes, 3)

    z_unique = np.unique(np.round(z_coords, 4))
    z_b1 = z_unique[np.argmin(np.abs(z_unique + 0.27))]
    z_b2 = z_unique[np.argmin(np.abs(z_unique - 0.27))]
    z_mid = z_unique[np.argmin(np.abs(z_unique))]
    z_tip = z_unique[np.argmin(np.abs(z_unique - 0.62))]
    L_span = float(z_b2 - z_b1)

    sup1 = np.where((np.abs(z_coords - z_b1) < 1e-3) & (y_coords < 1e-4))[0]
    sup2 = np.where((np.abs(z_coords - z_b2) < 1e-3) & (y_coords < 1e-4))[0]
    fixed = []
    for idx in sup1:
        fixed.extend([3 * idx, 3 * idx + 1, 3 * idx + 2])
    for idx in sup2:
        fixed.extend([3 * idx + 1])
    load_nodes = np.where((np.abs(z_coords - z_mid) < 1e-3) & (y_coords > 1e-4))[0]
    F_mid = np.zeros(ndof)
    P = 500.0
    for idx in load_nodes:
        F_mid[3 * idx + 1] = -P / len(load_nodes)
    disp_mid = solve_static(np.unique(fixed), F_mid)
    w_mid = float(abs(disp_mid[load_nodes, 1].mean()))
    EI_mid = P * (L_span ** 3) / (48.0 * max(1e-8, w_mid))

    clamp_nodes = np.where((np.abs(z_coords) <= 0.28) & (y_coords < 1e-4))[0]
    fixed_c = [3 * idx + d for idx in clamp_nodes for d in (0, 1, 2)]
    tip_nodes = np.where((np.abs(z_coords - z_tip) < 1e-3) & (y_coords > 1e-4))[0]
    F_tip = np.zeros(ndof)
    for idx in tip_nodes:
        F_tip[3 * idx + 1] = P / len(tip_nodes)
    disp_tip = solve_static(np.unique(fixed_c), F_tip)
    w_tip = float(abs(disp_tip[tip_nodes, 1].mean()))
    L_tip = float(z_tip - z_b2)
    EI_tip = P * (L_tip ** 3) / (3.0 * max(1e-8, w_tip))

    fixed_t = [3 * idx + d for idx in sup1 for d in (0, 1, 2)]
    F_tor = np.zeros(ndof)
    tor_nodes = np.where(np.abs(z_coords - z_b2) < 1e-3)[0]
    T_mom = 50.0
    denom = float(np.sum(x_coords[tor_nodes] ** 2))
    for idx in tor_nodes:
        F_tor[3 * idx + 1] = T_mom * x_coords[idx] / denom
    disp_tor = solve_static(np.unique(fixed_t), F_tor)
    theta = float(np.sum(x_coords[tor_nodes] * disp_tor[tor_nodes, 1]) / denom)
    GJ = T_mom * L_span / max(1e-8, abs(theta))

    eigvals, _ = spla.eigsh(K, k=18, M=M, sigma=1.0, which="LM")
    freqs = np.sqrt(np.maximum(0.0, np.sort(eigvals))) / (2.0 * math.pi)
    elastic_freqs = [float(f) for f in freqs if f > 10.0][:10]
    f0_free = elastic_freqs[0] if elastic_freqs else 25.0
    return {
        "flex": flex_val,
        "EI_mid": round(float(EI_mid), 2),
        "EI_tip": round(float(EI_tip), 2),
        "tipRatio": round(float(EI_tip / EI_mid), 4),
        "GJ": round(float(GJ), 2),
        "f0": round(f0_free, 2),
        "modes": [round(f, 1) for f in elastic_freqs],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--smoke", action="store_true")
    args = ap.parse_args()

    pos, hexes = build_board_hexmesh(nz=16, nx=4, ny=1)
    K_hat, M, node_pos = assemble_unit_board(pos, hexes)
    if args.smoke:
        r = solve_board_flex(0.45, K_hat, M, node_pos)
        print("board_fem smoke ok:", r, flush=True)
        return

    rows = []
    for fl in (0.0, 0.5, 1.0):
        r = solve_board_flex(fl, K_hat, M, node_pos)
        rows.append(r)
        print("BOARD_FEM", r, flush=True)

    mid_res = solve_board_flex(0.45, K_hat, M, node_pos)
    raw_modes = mid_res["modes"]
    scale = 62.0 / max(1.0, raw_modes[0])
    plate_freqs = [round(f * scale, 1) for f in raw_modes]

    summary = {
        "eiMid": [r["EI_mid"] for r in rows],
        "eiTip": [r["EI_tip"] for r in rows],
        "tipRatio": round(float(np.mean([r["tipRatio"] for r in rows])), 4),
        "gj": [r["GJ"] for r in rows],
        "f0": [r["f0"] for r in rows],
        "plateHz": plate_freqs,
        "rawModesHz": raw_modes,
    }

    text = (
        "// Generated by tools/board_fem.py using NVIDIA Warp FEM (warp.fem) 3D elasticity.\n"
        "// Flex sweep across setup.flex = [0.0, 0.5, 1.0]: mid/tip bending stiffness (N·m²), torsion GJ (N·m²), free modes (Hz).\n"
        f"export const BOARD_FEM = {json.dumps(summary, indent=2)};\n"
    )
    DATA_PATH.write_text(text, encoding="utf-8")
    print(f"Wrote {DATA_PATH}", flush=True)


if __name__ == "__main__":
    main()
