// Female body, clothing & head proportion morphing and procedural 3D hair geometry.
// Standing bind-pose frame (metres): +X = rider's left, +Y = up, +Z = facing forward.
import { BI } from '../skeleton.js';
import { clamp, lerp, rng, smooth } from '../util.js';

// C1-continuous bell peaking at 1 at `peak` and vanishing outside `(lo, hi)`.
const bell = (lo, peak, hi, x) => smooth(lo, peak, x) * smooth(hi, peak, x);

// Hand bone axis (left hand; mirrored in X for right hand) from skeleton.js.
const HAND_OX = 0.58765, HAND_OY = 1.04557, HAND_OZ = 0.08089;
const HAND_DX = 0.60642, HAND_DY = -0.71219, HAND_DZ = 0.31289;

// ---------------------------------------------------------------------------
// Deliverable 1: Anatomically consistent female body / garment / head morph
// ---------------------------------------------------------------------------

/**
 * Returns a NEW Float32Array with smooth, C1-continuous female proportion morphing.
 * Never mutates input `P`.
 *
 * @param {string} partName - Part key ('jacket', 'pants', 'head', 'gaiterdown', 'gaiterup', 'boots', 'gloves', 'mitts', ...)
 * @param {Float32Array} P  - Bind-pose vertex positions (length = 3 * n)
 * @param {Float32Array|null} L - Optional local/standing coordinates
 * @param {object} [w]      - Wearing state ({ jw, pw, ... })
 * @returns {Float32Array}
 */
export function morphFemale(partName, P, L, w) {
  const out = new Float32Array(P.length);
  const jw = w?.jw ?? 0.74;
  const pw = w?.pw ?? 0.86;
  const tailor = 1 - 0.52 * jw;
  const legTailor = 1 - 0.48 * pw;

  if (partName === 'head') {
    for (let i = 0; i < P.length; i += 3) {
      let x = P[i], y = P[i + 1], z = P[i + 2];
      const ax = Math.abs(x), sx = x < 0 ? -1 : x > 0 ? 1 : 0;

      // Slim neck (y: 1.38..1.59) cleanly matching gaiter & jacket collar.
      const neckM = smooth(1.36, 1.44, y) * smooth(1.592, 1.525, y);
      if (neckM > 0) {
        x *= 1 - 0.088 * neckM;
        z = -0.010 + (z + 0.010) * (1 - 0.082 * neckM);
      }

      // Narrow lower jawline & lower cheeks (y: 1.545..1.675, z > -0.035),
      // fading completely to 0 below the eyes/goggles (y >= 1.68).
      const jawY = bell(1.545, 1.605, 1.676, y);
      const jawF = smooth(-0.035, 0.028, z);
      const jawM = jawY * jawF;
      if (jawM > 0) {
        x *= 1 - 0.086 * jawM;
        y += 0.0024 * bell(1.552, 1.586, 1.618, y) * smooth(0.020, 0.095, z);
      }

      // Softer, narrower feminine chin & gentle reduction of heavy male chin projection.
      const chinM = bell(1.550, 1.582, 1.618, y) * smooth(0.052, 0.108, z);
      if (chinM > 0) {
        x *= 1 - 0.095 * chinM;
        z -= 0.0038 * chinM;
      }

      // Gentle cheekbone sculpt (y: 1.632..1.682, |x| ~ 0.05..0.075, z > 0.035).
      const cheekY = bell(1.632, 1.658, 1.682, y);
      if (cheekY > 0 && z > 0.032) {
        const cd = (ax - 0.058) / 0.022;
        const cheekX = Math.exp(-(cd * cd));
        const cheekM = cheekY * cheekX * smooth(0.032, 0.084, z);
        x += sx * 0.0022 * cheekM;
        y += 0.0014 * cheekM;
        z += 0.0024 * cheekM;
      }

      // Subtle softening of heavy nose-tip / mid-face protrusion without shifting eye sockets.
      const noseM = bell(1.638, 1.658, 1.678, y) * smooth(0.026, 0.008, ax) * smooth(0.118, 0.148, z);
      if (noseM > 0) {
        z -= 0.0026 * noseM;
      }

      out[i] = x; out[i + 1] = y; out[i + 2] = z;
    }
    return out;
  }

  if (partName === 'boots') {
    for (let i = 0; i < P.length; i += 3) {
      let x = P[i], y = P[i + 1], z = P[i + 2];
      // Leave sole and ankle binding contact (y <= 0.14) completely untouched.
      const cuff = smooth(0.142, 0.245, y);
      if (cuff > 0) {
        const sx = x < 0 ? -1 : 1;
        const u = smooth(0.14, 0.30, y);
        const cx = sx * lerp(0.116, 0.110, u);
        const cz = lerp(-0.010, 0.006, u);
        x = cx + (x - cx) * (1 - 0.032 * cuff);
        z = cz + (z - cz) * (1 - 0.028 * cuff);
      }
      out[i] = x; out[i + 1] = y; out[i + 2] = z;
    }
    return out;
  }

  if (partName === 'gloves' || partName === 'mitts') {
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      const sx = x < 0 ? -1 : 1;
      const dx = x - sx * HAND_OX, dy = y - HAND_OY, dz = z - HAND_OZ;
      const ax = sx * HAND_DX, ay = HAND_DY, az = HAND_DZ;
      const proj = dx * ax + dy * ay + dz * az;
      // Radial bulk trim around local hand axis; keeps palm/grip center & reach exact.
      const m = 0.042 * smooth(-0.11, -0.02, proj) * smooth(0.155, 0.075, proj);
      const px = dx - proj * ax, py = dy - proj * ay, pz = dz - proj * az;
      out[i] = x - px * m;
      out[i + 1] = y - py * m;
      out[i + 2] = z - pz * m;
    }
    return out;
  }

  const isJacket = partName === 'jacket';
  const isPants = partName === 'pants';
  const isGaiter = partName === 'gaiterdown' || partName === 'gaiterup';

  if (isJacket || isPants || isGaiter) {
    for (let i = 0; i < P.length; i += 3) {
      let x = P[i], y = P[i + 1], z = P[i + 2];
      const ax = Math.abs(x);

      // Shared C1-continuous anatomical field across jacket, pants, and gaiters
      // so overlapping garments deform in exact lockstep with zero clipping.
      let sxScale = 0;
      let dz = 0;

      // 1. Narrow shoulders & upper chest (y: 1.22..1.56), fading smoothly to 0 past |x| > 0.34
      //    so forearms, wrists, and hands stay at exact skeleton grab/board coordinates.
      const armFade = smooth(0.40, 0.22, ax);
      const shY = bell(1.22, 1.42, 1.56, y);
      if (shY > 0 && armFade > 0) {
        sxScale -= (0.068 + 0.012 * tailor) * shY * armFade;
      }

      // 2. Feminine waist taper (y: 0.94..1.25, torso only |x| < 0.28).
      const waistY = bell(0.94, 1.09, 1.25, y);
      const waistX = smooth(0.28, 0.17, ax);
      const waistM = waistY * waistX;
      if (waistM > 0) {
        sxScale -= (0.065 + 0.055 * tailor) * waistM;
        dz -= (z - 0.015) * (0.040 + 0.035 * tailor) * waistM;
      }

      // 3. Subtle, athletic bust/chest contour on jacket front (y: 1.18..1.42, z > 0.015).
      if (isJacket && y > 1.13 && y < 1.43 && z > 0.012 && ax < 0.21) {
        const bustF = smooth(0.015, 0.085, z);
        const bustSpan = smooth(0.208, 0.115, ax);
        const bustY = bell(1.18, 1.31, 1.42, y);
        if (bustY > 0) {
          const md = (ax - 0.065) / 0.045;
          const mound = 0.62 + 0.38 * Math.exp(-(md * md));
          dz += (0.011 + 0.006 * tailor) * bustY * bustF * bustSpan * mound;
        }
        // Subtle under-bust drape back toward waist.
        const underY = bell(1.13, 1.19, 1.25, y);
        if (underY > 0) {
          dz -= 0.0028 * tailor * underY * bustF * bustSpan;
        }
      }

      // 4. Natural hip, seat & upper-thigh silhouette (y: 0.54..1.01, zero below 0.54).
      //    Applied identically to both pants and jacket lower hem for zero clipping.
      if (y > 0.53 && y < 1.02) {
        const hipX = smooth(0.34, 0.25, ax);
        const hipY = smooth(0.54, 0.85, y) * smooth(1.01, 0.87, y);
        if (hipY > 0 && hipX > 0) {
          sxScale += (0.045 + 0.022 * legTailor) * hipY * hipX;
        }
        if (z < -0.015) {
          const gluteY = bell(0.66, 0.86, 0.99, y);
          const gluteB = smooth(-0.015, -0.075, z);
          const gluteX = smooth(0.25, 0.14, ax);
          dz -= (0.008 + 0.004 * legTailor) * gluteY * gluteB * gluteX;
        }
      }

      // 5. Slimmer neck (jacket collar, gaiterdown, gaiterup: y: 1.46..1.62, |x| < 0.14).
      if (y > 1.45 && y < 1.67) {
        const neckX = smooth(0.145, 0.095, ax);
        const neckY = smooth(1.455, 1.520, y) * smooth(1.635, 1.565, y);
        const neckM = neckY * neckX;
        if (neckM > 0) {
          sxScale -= 0.072 * neckM;
          dz -= (z + 0.010) * 0.068 * neckM;
        }
        // Gaiter worn over nose/jaw smoothly follows the narrower feminine jawline.
        if (partName === 'gaiterup' && y > 1.555) {
          const maskJaw = bell(1.555, 1.610, 1.668, y) * smooth(0.01, 0.075, z);
          sxScale -= 0.064 * maskJaw;
        }
      }

      out[i] = x * (1 + sxScale);
      out[i + 1] = y;
      out[i + 2] = z + dz;
    }
    return out;
  }

  // Headwear / goggles / hardware / unrecognized parts stay exact copies.
  out.set(P);
  return out;
}

// ---------------------------------------------------------------------------
// Deliverable 2: Lush, volumetric, rigged procedural 3D hair geometry
// ---------------------------------------------------------------------------

// Evaluate a Catmull-Rom spline through control points `pts` (`[[x,y,z], ...]`) at `u in [0, 1]`.
function evalSpline(pts, u, out) {
  const m = pts.length - 1;
  const s = clamp(u, 0, 1) * m;
  const i = Math.min(m - 1, Math.floor(s));
  const t = s - i;
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p3 = pts[Math.min(m, i + 2)];
  const t2 = t * t, t3 = t2 * t;
  for (let c = 0; c < 3; c++) {
    out[c] = 0.5 * (
      2 * p1[c]
      + (-p0[c] + p2[c]) * t
      + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2
      + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3
    );
  }
  return out;
}

function norm3(x, y, z) {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

function cross3(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

// Compute smooth integer bone weights (summing to 255) for a hair vertex.
// mode: 'face' (mostly head), 'back' (head->neck->spine2 down back), 'shoulder' (drapes over shoulder/chest).
function hairWeights(y, t, mode, wiOut, wwOut) {
  if (mode === 'face') {
    const neckFrac = smooth(1.565, 1.455, y) * smooth(0.35, 1.0, t) * 0.22;
    const wN = Math.round(255 * neckFrac);
    const wH = 255 - wN;
    wiOut[0] = BI.head; wiOut[1] = BI.neck; wiOut[2] = 0; wiOut[3] = 0;
    wwOut[0] = wH; wwOut[1] = wN; wwOut[2] = 0; wwOut[3] = 0;
    return;
  }
  if (mode === 'head') {
    wiOut[0] = BI.head; wiOut[1] = 0; wiOut[2] = 0; wiOut[3] = 0;
    wwOut[0] = 255; wwOut[1] = 0; wwOut[2] = 0; wwOut[3] = 0;
    return;
  }
  const yBlend = mode === 'shoulder' ? smooth(1.585, 1.38, y) : smooth(1.60, 1.34, y);
  const tBlend = mode === 'shoulder' ? smooth(0.18, 0.82, t) : smooth(0.20, 0.88, t);
  const d = clamp(Math.max(yBlend * 0.85, tBlend * 0.92), 0, 1);
  const maxSpine = mode === 'shoulder' ? 0.78 : 0.68;
  let wH = Math.round(255 * Math.pow(1 - d, 1.35));
  let wS = Math.round(255 * smooth(0.24, 0.94, d) * maxSpine);
  if (wH + wS > 255) wS = 255 - wH;
  const wN = 255 - wH - wS;
  wiOut[0] = BI.head; wiOut[1] = BI.neck; wiOut[2] = BI.spine2; wiOut[3] = 0;
  wwOut[0] = wH; wwOut[1] = wN; wwOut[2] = wS; wwOut[3] = 0;
}

class HairBuilder {
  constructor() {
    this.P = [];
    this.L = [];
    this.Q = [];
    this.wi = [];
    this.ww = [];
    this.ao = [];
    this.mat = [];
    this.n = 0;
  }

  pushVert(x, y, z, t, u, seed, aoVal, matId, wi4, ww4) {
    const idx = this.n++;
    this.P.push(x, y, z);
    this.L.push(t, u, seed);
    this.ao.push(clamp(Math.round(aoVal), 0, 255));
    this.mat.push(matId);
    this.wi.push(wi4[0], wi4[1], wi4[2], wi4[3]);
    this.ww.push(ww4[0], ww4[1], ww4[2], ww4[3]);
    return idx;
  }

  /**
   * Adds one sculpted volumetric lenticular ribbon lock along a 3D Catmull-Rom curve.
   * Uses Bishop parallel transport so tubes never twist/pinch, folded `u` for seamless
   * strand striations with smooth welded normals, and outward-facing CCW quad winding.
   */
  addLock(opts) {
    const {
      pts,
      rings = 9,
      sides = 6,
      rx = 0.014,
      ry = 0.0065,
      outRef = [0, 0, -1],
      waveAmp = 0.006,
      waveFreq = 1.6,
      wavePhase = 0,
      twist = 0.35,
      cup = 0.16,
      seed = 0.5,
      tStart = 0,
      tEnd = 1,
      aoRoot = 132,
      aoMid = 224,
      aoTip = 242,
      weightMode = 'back',
    } = opts;

    // Sample centerline with organic S-wave offset applied smoothly from root -> tip.
    const M = rings; // rings 0..M-1 + pointed tip at M
    const C = new Array(M + 1);
    for (let i = 0; i <= M; i++) {
      const f = i / M;
      // Concentrate last ring near tip for clean feather taper without abrupt pinch.
      const uCurve = i === M ? 1 : f * 0.94;
      const p = evalSpline(pts, uCurve, [0, 0, 0]);
      C[i] = p;
    }

    // Compute unit tangents along the curve.
    const T = new Array(M + 1);
    for (let i = 0; i <= M; i++) {
      const a = C[Math.max(0, i - 1)];
      const b = C[Math.min(M, i + 1)];
      T[i] = norm3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    }

    // Build right-handed Bishop frame (B1, B2, T) with B2 = outward normal, B1 = B2 x T, B1 x B2 = T.
    const B1 = new Array(M + 1);
    const B2 = new Array(M + 1);
    let r0 = outRef;
    let dot0 = r0[0] * T[0][0] + r0[1] * T[0][1] + r0[2] * T[0][2];
    let n0 = [r0[0] - dot0 * T[0][0], r0[1] - dot0 * T[0][1], r0[2] - dot0 * T[0][2]];
    if (Math.hypot(n0[0], n0[1], n0[2]) < 1e-4) {
      // Fallback orthogonal axis.
      const alt = Math.abs(T[0][0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
      dot0 = alt[0] * T[0][0] + alt[1] * T[0][1] + alt[2] * T[0][2];
      n0 = [alt[0] - dot0 * T[0][0], alt[1] - dot0 * T[0][1], alt[2] - dot0 * T[0][2]];
    }
    B2[0] = norm3(n0[0], n0[1], n0[2]);
    B1[0] = norm3(...cross3(B2[0], T[0]));

    for (let i = 1; i <= M; i++) {
      const prev = B2[i - 1], ti = T[i];
      const d = prev[0] * ti[0] + prev[1] * ti[1] + prev[2] * ti[2];
      let nx = prev[0] - d * ti[0], ny = prev[1] - d * ti[1], nz = prev[2] - d * ti[2];
      if (Math.hypot(nx, ny, nz) < 1e-4) {
        const c = cross3(ti, B1[i - 1]);
        nx = c[0]; ny = c[1]; nz = c[2];
      }
      B2[i] = norm3(nx, ny, nz);
      B1[i] = norm3(...cross3(B2[i], ti));
    }

    // Apply subtle organic multi-frequency S-wave along the lateral & outward axes.
    if (waveAmp > 0) {
      for (let i = 1; i <= M; i++) {
        const f = i / M;
        const env = smooth(0.05, 0.32, f) * (1 - 0.12 * f);
        const w1 = Math.sin(f * Math.PI * 2 * waveFreq + wavePhase);
        const w2 = Math.cos(f * Math.PI * 2 * (waveFreq * 0.65) + wavePhase * 1.7);
        const lat = waveAmp * env * w1;
        const out = waveAmp * 0.42 * env * w2;
        C[i][0] += B1[i][0] * lat + B2[i][0] * out;
        C[i][1] += B1[i][1] * lat + B2[i][1] * out;
        C[i][2] += B1[i][2] * lat + B2[i][2] * out;
      }
    }

    const wi4 = [0, 0, 0, 0], ww4 = [255, 0, 0, 0];
    const ringStarts = new Array(M);

    for (let i = 0; i < M; i++) {
      const f = i / M;
      const tVal = lerp(tStart, tEnd, f * 0.94);
      // Natural fullness profile: slightly narrower at root tuck, full mid-body, smooth feather taper.
      const swell = lerp(0.76, 1.0, smooth(0.0, 0.20, f));
      const taper = Math.pow(1 - f * 0.92, 0.72);
      const rxI = Math.max(0.0014, rx * swell * taper);
      const ryI = Math.max(0.0008, ry * swell * Math.pow(1 - f * 0.92, 0.82));

      // Gentle organic twist along lock (preserves right-handedness U x V = +T).
      const tw = twist * smooth(0.08, 0.95, f);
      const ct = Math.cos(tw), st = Math.sin(tw);
      const ux = ct * B1[i][0] + st * B2[i][0];
      const uy = ct * B1[i][1] + st * B2[i][1];
      const uz = ct * B1[i][2] + st * B2[i][2];
      const vx = -st * B1[i][0] + ct * B2[i][0];
      const vy = -st * B1[i][1] + ct * B2[i][1];
      const vz = -st * B1[i][2] + ct * B2[i][2];

      const baseAo = f < 0.5 ? lerp(aoRoot, aoMid, f * 2) : lerp(aoMid, aoTip, (f - 0.5) * 2);
      ringStarts[i] = this.n;

      for (let k = 0; k < sides; k++) {
        const ang = (k / sides) * Math.PI * 2;
        const cx = Math.cos(ang), sy = Math.sin(ang);
        const lx = rxI * cx;
        // Lenticular cupped ribbon with subtle silky multi-strand fluting.
        const ly = ryI * (sy - cup * cx * cx + 0.07 * Math.cos(3 * ang));
        const px = C[i][0] + ux * lx + vx * ly;
        const py = C[i][1] + uy * lx + vy * ly;
        const pz = C[i][2] + uz * lx + vz * ly;
        // Folded continuous u in [0, 1] -> seamless welded normals & artifact-free striations.
        const uVal = 1 - Math.abs((2 * k) / sides - 1);
        const sideShade = sy < 0 ? 18 * sy : 8 * sy;
        hairWeights(py, tVal, weightMode, wi4, ww4);
        this.pushVert(px, py, pz, tVal, uVal, seed, baseAo + sideShade, 0, wi4, ww4);
      }
    }

    // Feathered pointed tip vertex.
    const tipP = C[M];
    hairWeights(tipP[1], tEnd, weightMode, wi4, ww4);
    const tipIdx = this.pushVert(tipP[0], tipP[1], tipP[2], tEnd, 0.5, seed, aoTip, 0, wi4, ww4);

    // Connect rings with outward-facing CCW quads: (a, b, c, d) where (b-a) x (d-a) = e_theta x T = +e_r.
    for (let i = 0; i < M - 1; i++) {
      const r0Idx = ringStarts[i], r1Idx = ringStarts[i + 1];
      for (let k = 0; k < sides; k++) {
        const kn = (k + 1) % sides;
        this.Q.push(r0Idx + k, r0Idx + kn, r1Idx + kn, r1Idx + k);
      }
    }
    // Cap tip with outward-facing CCW triangles (a, b, tip, tip).
    const lastRing = ringStarts[M - 1];
    for (let k = 0; k < sides; k++) {
      const kn = (k + 1) % sides;
      this.Q.push(lastRing + k, lastRing + kn, tipIdx, tipIdx);
    }
  }

  /**
   * Adds a sleek elastic hair tie / band (`mat = 1`) as a double-wrapped torus.
   * Outward-facing CCW winding verified: (dP/dphi) x (dP/dpsi) = +N_out.
   */
  addElasticTie(center, axisDir, majorR = 0.021, minorR = 0.0052) {
    const A = norm3(axisDir[0], axisDir[1], axisDir[2]);
    const ref = Math.abs(A[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
    const d = ref[0] * A[0] + ref[1] * A[1] + ref[2] * A[2];
    const E1 = norm3(ref[0] - d * A[0], ref[1] - d * A[1], ref[2] - d * A[2]);
    const E2 = norm3(...cross3(A, E1)); // E1 x E2 = +A

    const wi4 = [BI.head, 0, 0, 0], ww4 = [255, 0, 0, 0];
    const segU = 12, segV = 6;

    // Two subtle adjacent wraps for a realistic hair elastic / mini scrunchie band.
    for (const wrapOff of [-minorR * 0.72, minorR * 0.72]) {
      const base = this.n;
      const cx = center[0] + A[0] * wrapOff;
      const cy = center[1] + A[1] * wrapOff;
      const cz = center[2] + A[2] * wrapOff;
      for (let i = 0; i < segU; i++) {
        const phi = (i / segU) * Math.PI * 2;
        const cp = Math.cos(phi), sp = Math.sin(phi);
        const rx = cp * E1[0] + sp * E2[0];
        const ry = cp * E1[1] + sp * E2[1];
        const rz = cp * E1[2] + sp * E2[2];
        const uVal = 1 - Math.abs((2 * i) / segU - 1);
        for (let j = 0; j < segV; j++) {
          const psi = (j / segV) * Math.PI * 2;
          const cq = Math.cos(psi), sq = Math.sin(psi);
          const rad = majorR + minorR * cq;
          const px = cx + rad * rx + minorR * sq * A[0];
          const py = cy + rad * ry + minorR * sq * A[1];
          const pz = cz + rad * rz + minorR * sq * A[2];
          const aoVal = 165 + 45 * Math.max(0, cq);
          this.pushVert(px, py, pz, 0.06, uVal, 0.5, aoVal, 1, wi4, ww4);
        }
      }
      for (let i = 0; i < segU; i++) {
        const in_ = (i + 1) % segU;
        for (let j = 0; j < segV; j++) {
          const jn = (j + 1) % segV;
          const a = base + i * segV + j;
          const b = base + in_ * segV + j;
          const c = base + in_ * segV + jn;
          const e = base + i * segV + jn;
          this.Q.push(a, b, c, e);
        }
      }
    }
  }

  finish() {
    const P = new Float32Array(this.P);
    const L = new Float32Array(this.L);
    const n = this.n;
    return {
      n,
      n0: n,
      quads: new Uint16Array(this.Q),
      quads0: null,
      wi: new Uint8Array(this.wi),
      ww: new Uint8Array(this.ww),
      ao: new Uint8Array(this.ao),
      mat: new Uint8Array(this.mat),
      nor: null,
      keys: { base: 1, L: 1 },
      shape(k) { return k === 'L' ? L : P; },
    };
  }
}

// Add lush face-framing cheek/temple strands (present on all styles, tuned per headMode).
function addFaceFraming(hb, rand, headMode, fullness = 1.0, extraHood = false) {
  const isBeanie = headMode === 1;
  const isHood = headMode === 2;
  // Tuck roots cleanly up beneath the helmet/beanie/hood rim & goggle temple so no floating top cut ever shows.
  const rootY = isBeanie ? 1.694 : isHood ? 1.690 : 1.692;

  // Per-side delicate layered cheek-framing locks.
  const templates = isHood && extraHood
    ? [
        // Front locks kept strictly inside the raised hood opening (zero hood-wall clipping).
        { xOff: 0.000, zOff: 0.006, len: 0.168, rx: 0.0082, ry: 0.0032, spread: 0.001, wave: 0.0030 },
        { xOff: 0.004, zOff: 0.000, len: 0.184, rx: 0.0088, ry: 0.0035, spread: 0.004, wave: 0.0036 },
        { xOff: -0.003, zOff: 0.010, len: 0.146, rx: 0.0068, ry: 0.0028, spread: -0.002, wave: 0.0026 },
        { xOff: 0.005, zOff: -0.004, len: 0.176, rx: 0.0078, ry: 0.0032, spread: 0.005, wave: 0.0032 },
      ]
    : fullness >= 0.8
    ? [
        // Slimmer, silky face-framing wisps for Ponytail / Loose.
        { xOff: 0.000, zOff: 0.006, len: 0.168, rx: 0.0078, ry: 0.0032, spread: 0.000, wave: 0.0032 },
        { xOff: 0.004, zOff: -0.002, len: 0.184, rx: 0.0086, ry: 0.0035, spread: 0.004, wave: 0.0038 },
        { xOff: -0.003, zOff: 0.010, len: 0.144, rx: 0.0064, ry: 0.0026, spread: -0.003, wave: 0.0026 },
        { xOff: 0.005, zOff: -0.006, len: 0.172, rx: 0.0074, ry: 0.0030, spread: 0.005, wave: 0.0032 },
      ]
    : [
        // Delicate 3-per-side athletic wisps for Tucked style.
        { xOff: 0.000, zOff: 0.006, len: 0.132, rx: 0.0070, ry: 0.0028, spread: 0.000, wave: 0.0024 },
        { xOff: 0.004, zOff: -0.002, len: 0.146, rx: 0.0076, ry: 0.0030, spread: 0.003, wave: 0.0028 },
        { xOff: -0.003, zOff: 0.010, len: 0.116, rx: 0.0056, ry: 0.0022, spread: -0.002, wave: 0.0020 },
      ];

  for (const side of [1, -1]) {
    for (let k = 0; k < templates.length; k++) {
      const tpl = templates[k];
      const seed = rand();
      const jx = (rand() - 0.5) * 0.002;
      const jz = (rand() - 0.5) * 0.0025;

      // Root hidden seamlessly beneath helmet/beanie/hood temple & behind goggle strap.
      const x0 = side * ((isHood ? 0.072 : isBeanie ? 0.080 : 0.078) + tpl.xOff * 0.45);
      const z0 = (isHood ? 0.062 : isBeanie ? 0.036 : 0.038) + tpl.zOff * 0.45;

      // Emerges smoothly below the goggle temple/earpad hugging the cheek.
      const x1 = side * ((isHood ? 0.078 : isBeanie ? 0.087 : 0.084) + tpl.xOff * 0.6 + jx);
      const y1 = rootY - 0.056;
      const z1 = (isHood ? 0.086 : 0.068) + tpl.zOff + jz;

      // Mid-jaw soft curve forward.
      const x2 = side * ((isHood ? 0.076 : 0.082) + tpl.spread + jx);
      const y2 = rootY - tpl.len * 0.62;
      const z2 = (isHood ? 0.102 : 0.084) + tpl.zOff * 0.6;

      // Gentle inward-feathered tip beside jaw / collarbone.
      const x3 = side * ((isHood ? 0.072 : 0.075) + tpl.spread * 1.05 + jx);
      const y3 = rootY - tpl.len;
      const z3 = (isHood ? 0.112 : 0.094) + tpl.zOff * 0.4;

      hb.addLock({
        pts: [[x0, rootY, z0], [x1, y1, z1], [x2, y2, z2], [x3, y3, z3]],
        rings: fullness >= 0.8 ? 9 : 8,
        sides: 8,
        rx: tpl.rx * (0.94 + rand() * 0.12),
        ry: tpl.ry,
        outRef: [side * 0.76, 0.08, 0.64],
        waveAmp: tpl.wave,
        waveFreq: 1.15 + rand() * 0.45,
        wavePhase: rand() * Math.PI * 2,
        twist: side * (0.22 + rand() * 0.18),
        cup: 0.16,
        seed,
        tStart: 0.0,
        tEnd: isHood ? 0.40 : (fullness >= 0.8 ? 0.76 : 0.60),
        aoRoot: 118,
        aoMid: 222,
        aoTip: 242,
        weightMode: 'face',
      });
    }
  }
}

// Style 0: Lush multi-lock layered low ponytail + elastic tie + nape sweep + face framing.
function buildPonytail(hb, rand, headMode, hasPack) {
  addFaceFraming(hb, rand, headMode, 1.0, true);
  if (headMode === 2) return; // Rear tail tucked neatly inside raised hood.

  const isBeanie = headMode === 1;
  const rimY = isBeanie ? 1.668 : 1.648;

  // Tie anchor:
  // - With pack: slightly right of center at nape (hood-dn is absent when hasPack=true)
  //   so tail sweeps cleanly over rider's right shoulder in front of backpack strap.
  // - Without pack: centered at nape just above lowered-hood lip so tail arches gracefully
  //   OVER the bunched lowered hood without a single triangle clipping it.
  const tie = hasPack ? [-0.032, 1.612, -0.106] : [0.0, 1.638, -0.122];
  const tieAxis = hasPack ? [-0.55, -0.45, 0.70] : [0.0, -0.42, -0.91];

  // 1. Gathered nape & behind-ear strands feeding smoothly from under helmet/beanie into the tie.
  const napeAngles = [-1.10, -0.72, -0.34, 0.0, 0.34, 0.72, 1.10]; // radians from straight back
  for (let i = 0; i < napeAngles.length; i++) {
    const a = napeAngles[i];
    const seed = rand();
    const rx0 = Math.sin(a) * (isBeanie ? 0.084 : 0.082);
    const rz0 = -Math.cos(a) * (isBeanie ? 0.084 : 0.088) + 0.008;
    const midX = lerp(rx0, tie[0], 0.56) * 0.96;
    const midY = lerp(rimY, tie[1], 0.45) - 0.008;
    const midZ = lerp(rz0, tie[2], 0.56) - 0.006;
    hb.addLock({
      pts: [[rx0, rimY, rz0], [midX, midY, midZ], [tie[0], tie[1], tie[2]]],
      rings: 5,
      sides: 6,
      rx: 0.0155,
      ry: 0.0055,
      outRef: [Math.sin(a), -0.15, -Math.cos(a)],
      waveAmp: 0.0015,
      waveFreq: 1.0,
      wavePhase: rand() * Math.PI * 2,
      twist: 0.1,
      cup: 0.14,
      seed,
      tStart: 0.0,
      tEnd: 0.12,
      aoRoot: 118,
      aoMid: 175,
      aoTip: 155,
      weightMode: 'head',
    });
  }

  // 2. Sleek elastic hair tie (`mat = 1`) right at the gather point.
  hb.addElasticTie(tie, tieAxis, 0.020, 0.0048);

  // 3. 16 overlapping volumetric ponytail locks (6 inner core + 10 outer wavy ribbons).
  const coreCount = 6, outerCount = 10, total = coreCount + outerCount;
  for (let i = 0; i < total; i++) {
    const isOuter = i >= coreCount;
    const ringIdx = isOuter ? i - coreCount : i;
    const ringTot = isOuter ? outerCount : coreCount;
    const phi = (ringIdx / ringTot) * Math.PI * 2 + (isOuter ? 0.31 : 0.0) + (rand() - 0.5) * 0.22;
    const cP = Math.cos(phi), sP = Math.sin(phi);
    const rad = isOuter ? 0.0165 + rand() * 0.005 : 0.0075 + rand() * 0.003;
    const lenScale = isOuter ? 0.80 + rand() * 0.24 : 0.88 + rand() * 0.14;
    const seed = rand();

    let pts, outRef, weightMode;
    if (hasPack) {
      // Routed cleanly to rider's right (-X) and forward OVER right shoulder & backpack strap
      // onto upper chest (z up to +0.23, clearing strap z=0.195 and jacket z=0.215).
      const spreadX = cP * rad * 1.45;
      const spreadZ = sP * rad * 1.25;
      const spreadY = sP * rad * 0.55;
      pts = [
        [tie[0] + cP * 0.006, tie[1] + sP * 0.006, tie[2]],
        [-0.088 + spreadX * 0.65, 1.584 + spreadY * 0.5, -0.056 + spreadZ * 0.55],
        [-0.136 + spreadX * 1.05, 1.516 + spreadY * 0.4, 0.068 + spreadZ * 0.90],
        [-0.146 + spreadX * 1.30, 1.418, 0.172 + spreadZ * 1.05],
        [-0.138 + spreadX * 1.45, lerp(1.418, 1.320, lenScale), 0.214 + spreadZ * 1.05],
        [-0.126 + spreadX * 1.35 + (rand() - 0.5) * 0.012, lerp(1.40, 1.235, lenScale), 0.236 + spreadZ * 0.90],
      ];
      outRef = [cP * 0.72 - 0.45, 0.15, sP * 0.65 + 0.55];
      weightMode = 'shoulder';
    } else {
      // Graceful S-curve arching OVER lowered hood (hood-dn back reaches z=-0.213 at y=1.52)
      // then cascading softly down upper back to y=1.23..1.29 with feathered volume.
      const sx = cP * rad * 1.55;
      const sz = sP * rad * 1.10;
      const swellMid = 1.65; // lush mid-ponytail bounce
      pts = [
        [tie[0] + cP * 0.006, tie[1] + sP * 0.006, tie[2]],
        [sx * 0.85, 1.616 + sP * 0.010, -0.184 - Math.max(0, -sP) * 0.012 + sz * 0.5],
        [sx * swellMid, 1.540 + sP * 0.008, -0.232 + sz * 0.95],
        [sx * (swellMid * 1.15), 1.448, -0.214 + sz * 1.05],
        [sx * (swellMid * 1.05), lerp(1.44, 1.335, lenScale), -0.178 + sz * 0.95],
        [sx * 0.92 + (rand() - 0.5) * 0.014, lerp(1.42, 1.225, lenScale), -0.168 + sz * 0.80 - (isOuter ? 0.008 : 0)],
      ];
      outRef = [cP * 0.75, 0.12, -0.68 + sP * 0.45];
      weightMode = 'back';
    }

    hb.addLock({
      pts,
      rings: 10,
      sides: 8,
      rx: (isOuter ? 0.0150 : 0.0185) * (0.90 + rand() * 0.22),
      ry: (isOuter ? 0.0062 : 0.0094) * (0.90 + rand() * 0.18),
      outRef,
      waveAmp: isOuter ? 0.0068 + rand() * 0.0035 : 0.0038,
      waveFreq: 1.35 + rand() * 0.55,
      wavePhase: phi + rand() * 1.4,
      twist: (cP >= 0 ? 1 : -1) * (0.40 + rand() * 0.35),
      cup: isOuter ? 0.18 : 0.12,
      seed,
      tStart: 0.08,
      tEnd: 1.0,
      aoRoot: isOuter ? 148 : 118,
      aoMid: isOuter ? 228 : 180,
      aoTip: isOuter ? 246 : 210,
      weightMode,
    });
  }
}

// Style 1: Flowing shoulder-length wavy hair (cohesive overlapping silky sheet over shoulders & back).
function buildLoose(hb, rand, headMode, hasPack) {
  const isBeanie = headMode === 1;
  const isHood = headMode === 2;
  const rimY = isBeanie ? 1.668 : isHood ? 1.660 : 1.652;

  // Front face-framing locks.
  addFaceFraming(hb, rand, headMode, 1.0, false);

  if (isHood) {
    // Hood up: keep ALL hair strictly inside the front hood opening (z >= 0.066, |x| <= 0.095)
    // cascading forward over the collar/chest so ZERO strand ever clips the hood side or back.
    for (const side of [1, -1]) {
      for (let k = 0; k < 4; k++) {
        const f = k / 3;
        const isOuter = k % 2 === 1;
        const seed = rand();
        const len = 0.195 + f * 0.040 + (rand() - 0.5) * 0.020;
        const x0 = side * lerp(0.074, 0.084, f);
        const z0 = lerp(0.074, 0.066, f);
        const x1 = side * lerp(0.078, 0.089, f);
        const z1 = lerp(0.096, 0.088, f);
        const x2 = side * lerp(0.084, 0.098, f);
        const z2 = lerp(0.124, 0.116, f);
        const x3 = side * lerp(0.092, 0.114, f);
        const z3 = lerp(0.160, 0.150, f);
        const x4 = side * lerp(0.095, 0.118, f) + (rand() - 0.5) * 0.008;
        const z4 = lerp(0.184, 0.174, f);
        hb.addLock({
          pts: [
            [x0, rimY, z0],
            [x1, rimY - 0.048, z1],
            [x2, rimY - 0.106, z2],
            [x3, rimY - len * 0.78, z3],
            [x4, rimY - len, z4],
          ],
          rings: 9,
          sides: 8,
          rx: (isOuter ? 0.0120 : 0.0145) * (0.92 + rand() * 0.14),
          ry: isOuter ? 0.0046 : 0.0058,
          outRef: [side * 0.55, 0.10, 0.83],
          waveAmp: 0.0045 + rand() * 0.0022,
          waveFreq: 1.25 + rand() * 0.4,
          wavePhase: rand() * Math.PI * 2,
          twist: side * (0.25 + rand() * 0.25),
          cup: 0.16,
          seed,
          tStart: 0.0,
          tEnd: 0.52,
          aoRoot: 130,
          aoMid: isOuter ? 228 : 196,
          aoTip: 244,
          weightMode: 'shoulder',
        });
      }
    }
    return;
  }

  // Helmet / Beanie: overlapping side shoulder-draping locks (6 per side) forming a cohesive
  // curtain of wavy hair sweeping smoothly down and forward over both shoulders.
  for (const side of [1, -1]) {
    for (let k = 0; k < 6; k++) {
      const f = k / 5; // 0 = behind temple, 1 = behind ear
      const isOuter = k % 2 === 1;
      const seed = rand();
      const ang = lerp(1.12, 2.15, f); // angle from +Z front toward -Z back
      const rHead = isBeanie ? 0.090 : 0.092;
      const x0 = side * Math.sin(ang) * rHead;
      const z0 = Math.cos(ang) * rHead + 0.012;
      const layerR = isOuter ? 0.007 : 0.0;
      const drop = 0.245 + f * 0.045 + (rand() - 0.5) * 0.022;

      const pts = [
        [x0, rimY + 0.016, z0],
        [side * (0.096 + f * 0.010 + layerR), rimY - 0.064, lerp(0.052, -0.042, f)],
        [side * (0.118 + f * 0.018 + layerR), 1.512, lerp(0.092, 0.032, f) + (hasPack ? 0.022 : 0)],
        [side * (0.132 + f * 0.018 + layerR), 1.428, lerp(0.156, 0.116, f) + (hasPack ? 0.020 : 0)],
        [side * (0.128 + f * 0.016 + layerR) + (rand() - 0.5) * 0.010, rimY - drop, lerp(0.194, 0.162, f)],
      ];

      hb.addLock({
        pts,
        rings: 9,
        sides: 8,
        rx: (isOuter ? 0.0205 : 0.0235) * (0.92 + rand() * 0.16),
        ry: isOuter ? 0.0062 : 0.0080,
        outRef: [side * 0.72, 0.10, 0.68],
        waveAmp: 0.0052 + rand() * 0.0025,
        waveFreq: 1.3 + rand() * 0.45,
        wavePhase: rand() * Math.PI * 2,
        twist: side * (0.28 + rand() * 0.25),
        cup: 0.18,
        seed,
        tStart: 0.0,
        tEnd: 1.0,
        aoRoot: 128,
        aoMid: isOuter ? 228 : 196,
        aoTip: 244,
        weightMode: 'shoulder',
      });
    }
  }

  // Rear locks (10 overlapping wide locks across the nape/back):
  // Part cleanly at the center back and sweep smoothly forward over BOTH shoulders/collarbones
  // (just as snowboarders pull loose hair out over a jacket hood or backpack straps), completely
  // eliminating any lowered-hood or backpack intersection!
  const backCount = 10;
  for (let i = 0; i < backCount; i++) {
    const u = (i + 0.5) / backCount * 2 - 1; // -0.9 .. +0.9
    const side = u >= 0 ? 1 : -1;
    const au = Math.abs(u);
    const isOuter = i % 2 === 0;
    const seed = rand();
    const ang = u * 0.96; // radians from straight back
    const rHead = isBeanie ? 0.086 : 0.089;
    const x0 = Math.sin(ang) * rHead;
    const z0 = -Math.cos(ang) * rHead + 0.008;
    const drop = 0.255 + (1 - au) * 0.042 + (rand() - 0.5) * 0.020;

    const sx = side * lerp(0.068, 0.114, au);
    const layer = isOuter ? 0.006 : 0.0;
    const pts = [
      [x0, rimY + 0.012, z0],
      [sx + side * layer, 1.608, lerp(-0.100, -0.062, au) - layer * 0.25],
      [side * (0.128 + au * 0.022 + layer), 1.522, lerp(0.038, 0.078, au)],
      [side * (0.140 + au * 0.018 + layer), 1.430, lerp(0.150, 0.168, au)],
      [side * (0.134 + au * 0.016 + layer) + (rand() - 0.5) * 0.009, rimY - drop, lerp(0.194, 0.208, au)],
    ];
    const outRef = [side * 0.70, 0.10, 0.70];
    const weightMode = 'shoulder';

    hb.addLock({
      pts,
      rings: 9,
      sides: 8,
      rx: (isOuter ? 0.0215 : 0.0245) * (0.92 + rand() * 0.16),
      ry: isOuter ? 0.0065 : 0.0084,
      outRef,
      waveAmp: 0.0052 + rand() * 0.0025,
      waveFreq: 1.3 + rand() * 0.45,
      wavePhase: rand() * Math.PI * 2,
      twist: side * (0.28 + rand() * 0.25),
      cup: 0.18,
      seed,
      tStart: 0.0,
      tEnd: 1.0,
      aoRoot: 122,
      aoMid: isOuter ? 226 : 190,
      aoTip: isOuter ? 242 : 212,
      weightMode,
    });
  }
}

// Style 2: Clean, athletic tucked hair — soft layered temple/cheekbone wisps + subtle nape tuft.
function buildTucked(hb, rand, headMode) {
  addFaceFraming(hb, rand, headMode, 0.5, false);
  if (headMode === 2) return; // Rear nape hidden inside raised hood.

  const isBeanie = headMode === 1;
  const rimY = isBeanie ? 1.668 : 1.648;
  const angles = [-0.72, -0.36, 0.0, 0.36, 0.72];

  for (let i = 0; i < angles.length; i++) {
    const a = angles[i];
    const seed = rand();
    const r0 = isBeanie ? 0.084 : 0.088;
    const x0 = Math.sin(a) * r0;
    const z0 = -Math.cos(a) * r0 + 0.008;
    const drop = 0.052 + (1 - Math.abs(a) * 0.5) * 0.016 + (rand() - 0.5) * 0.008;

    // Gentle curl peeking below helmet/beanie nape rim, staying cleanly above hood-dn & pack.
    hb.addLock({
      pts: [
        [x0, rimY, z0],
        [x0 * 1.06, rimY - drop * 0.48, z0 - 0.014],
        [x0 * 1.02, rimY - drop, z0 - 0.008],
      ],
      rings: 6,
      sides: 6,
      rx: 0.0145 * (0.90 + rand() * 0.18),
      ry: 0.0052,
      outRef: [Math.sin(a) * 0.65, -0.15, -Math.cos(a) * 0.76],
      waveAmp: 0.0025,
      waveFreq: 1.1,
      wavePhase: rand() * Math.PI * 2,
      twist: a * 0.25,
      cup: 0.15,
      seed,
      tStart: 0.0,
      tEnd: 0.45,
      aoRoot: 120,
      aoMid: 196,
      aoTip: 222,
      weightMode: 'head',
    });
  }
}

/**
 * Builds lush, volumetric, skeleton-rigged procedural 3D female hair as a Piece-compatible object.
 *
 * @param {number} style    - 0 = Ponytail, 1 = Loose, 2 = Tucked
 * @param {number} headMode - 0 = Helmet, 1 = Beanie, 2 = Hood up
 * @param {boolean} hasPack - Whether the rider is wearing a backpack
 */
export function buildFemaleHair(style = 0, headMode = 0, hasPack = false) {
  const s = style | 0;
  const hm = headMode | 0;
  const pack = !!hasPack;
  const rand = rng(90421 + s * 131 + hm * 17 + (pack ? 7 : 0));
  const hb = new HairBuilder();

  if (s === 1) buildLoose(hb, rand, hm, pack);
  else if (s === 2) buildTucked(hb, rand, hm);
  else buildPonytail(hb, rand, hm, pack);

  return hb.finish();
}
