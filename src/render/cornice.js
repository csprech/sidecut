// Cornices: snow that the wind builds out over the edge of a ridge, on the side away from it. Seen from behind, the snow simply ends in a line with other light beyond it. From the side it is a shelf with a rounded lip, a hollow under it in blue shade, and layers, one for every storm.
// Pure geometry: only the terrain goes in. A line is { pts: [[x, y, z], ...], out: [x, z] away from the wind, size: [metres it stands out, ...] }, from the survey (T.cornices) or found here. Each line is cut into pieces of 5 to 9 m that can break off one by one.
import * as THREE from 'three';
import { PW, PH } from '../terrain.js';
import { clamp, lerp, smooth, noise, rng } from '../util.js';

// ridges with a gentle side toward the wind and a steep one away from it. wind: the angle it blows to, in x and z
export function findCornices(T, { wind = .6435, most = 26 } = {}) {
  if (T?.cornices?.length) return T.cornices; if (!T?.play) return [];
  const { ix: IX, iz: IZ } = T, ST = 4, W = Math.floor((PW - 48) / ST), H = Math.floor((PH - 48) / ST), P = T.play, S = T.surf, water = T.water ?? -1e9, sp = T.spec?.spawn || { x: 0, z: 990 }, line = (T.spec?.trees?.line ?? 1800) - 260, wood = (T.spec?.trees?.density ?? 0) > .3;
  const at = (x, z) => P[clamp(Math.floor(z + IZ), 0, PH - 1) * PW + clamp(Math.floor(x + IX), 0, PW - 1)], D = [-1, -.5, 0, .5, 1].map(a => [Math.cos(wind + a), Math.sin(wind + a), 1 - .25 * Math.abs(a)]), how = new Float32Array(W * H), dir = new Uint8Array(W * H), X = i => -IX + 24 + i * ST, Z = j => -IZ + 24 + j * ST;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = X(i), z = Z(j), k = Math.floor(z + IZ) * PW + Math.floor(x + IX), h = P[k]; if (S[k * 4] > 16 || h < water + 15 || wood && h < line) continue; let b = 0;
    for (let q = 0; q < 5; q++) { const [dx, dz, lee] = D[q], f = (h - at(x + dx * 6, z + dz * 6)) / 6; if (f < .5) continue; const g = (h - at(x + dx * 14, z + dz * 14)) / 14, u = (at(x - dx * 6, z - dz * 6) - h) / 6; if (g < .62 || u > .12 || at(x - dx * 22, z - dz * 22) > h + 1.5) continue; const s = (Math.min(f, 1.5) + .7 * Math.min(g, 1.6) - Math.max(u, -.4) * 1.3) * lee; if (s > b) { b = s; dir[j * W + i] = q; } }
    if (b && T.lines?.length && T.lineEdge(x, z) < 20 || Math.hypot(x - sp.x, z - sp.z) < 26) b = 0; how[j * W + i] = b;
  }
  // of the points across a ridge only the best one stays, then neighbours are joined to lines
  const best = new Uint8Array(W * H); for (let j = 3; j < H - 3; j++) for (let i = 3; i < W - 3; i++) { const k = j * W + i, b = how[k]; if (b < .95) continue; const [dx, dz] = D[dir[k]]; let ok = 1; for (const r of [-2.2, -1.1, 1.1, 2.2]) { const o = how[Math.round(j + dz * r) * W + Math.round(i + dx * r)]; if (o > b || o === b && r > 0) ok = 0; } best[k] = ok; }
  const used = new Uint8Array(W * H), seeds = []; for (let k = 0; k < W * H; k++) if (best[k]) seeds.push(k); seeds.sort((a, b) => how[b] - how[a]);
  const walk = (k, s) => { const L = []; let [ox, oz] = D[dir[k]]; for (let n = 0; n < 40; n++) { const i = k % W, j = k / W | 0; let q = -1, m = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const l = Math.hypot(a, b), c = k + b * W + a; if (!l || i + a < 3 || j + b < 3 || i + a > W - 4 || j + b > H - 4 || !best[c] || used[c]) continue; const t = (a * -oz + b * ox) * s / l, [px, pz] = D[dir[c]]; if (t < .55 || px * ox + pz * oz < .75) continue; const v = t / l + how[c] * .15; if (v > m) { m = v; q = c; } } if (q < 0) break; used[q] = 1; L.push(q); k = q; [ox, oz] = D[dir[k]]; } return L; };
  const out = []; for (const k0 of seeds) { if (used[k0] || out.length >= most) continue; used[k0] = 1; const L = [...walk(k0, -1).reverse(), k0, ...walk(k0, 1)]; if (L.length < 4) continue; for (const k of L) for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const c = k + b * W + a; if (c >= 0 && c < W * H) used[c] = 1; }
    let ox = 0, oz = 0; for (const k of L) { ox += D[dir[k]][0]; oz += D[dir[k]][1]; } const l = Math.hypot(ox, oz); ox /= l; oz /= l; const Q = L.map(k => [X(k % W), Z(k / W | 0), how[k]]);
    out.push({ out: [ox, oz], pts: Q.map((q, i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], x = (a[0] + 2 * q[0] + b[0]) / 4, z = (a[1] + 2 * q[1] + b[1]) / 4; return [x, T.ground(x, z), z]; }), size: Q.map(q => clamp((q[2] - .75) * 2.1, .7, 3.4)) }); }
  return out;
}

// A line laid along the edge again, a point every metre: where the ground bends over most, without the corners of the survey. How far it stands out there: less where the lee is not steep, where the edge itself runs downhill, and nothing where the edge is bare rock
function lay(L, T) {
  const Q = L.pts, ol = Math.hypot(...L.out) || 1, OX = L.out[0] / ol, OZ = L.out[1] / ol, at = [0]; for (let i = 1; i < Q.length; i++) at.push(at[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][2] - Q[i - 1][2])); const len = at[at.length - 1], n = Math.round(len); if (n < 5) return null;
  let q = 1; const R = Array.from({ length: n + 1 }, (_, k) => { const s = k * len / n; while (q < Q.length - 1 && at[q] < s) q++; const t = clamp((s - at[q - 1]) / (at[q] - at[q - 1] || 1)); return [lerp(Q[q - 1][0], Q[q][0], t), lerp(Q[q - 1][2], Q[q][2], t), lerp(L.size?.[q - 1] ?? 1.8, L.size?.[q] ?? 1.8, t)]; });
  const soft = (c, k) => { for (; k--;) { const o = R.map(r => r[c]); for (let i = 1; i < n; i++) R[i][c] = (o[i - 1] + 2 * o[i] + o[i + 1]) / 4; } }, turn = () => { for (let i = 0; i <= n; i++) { const a = R[Math.max(0, i - 2)], b = R[Math.min(n, i + 2)]; let x = -(b[1] - a[1]), z = b[0] - a[0]; const l = Math.hypot(x, z) || 1; if (x * OX + z * OZ < 0) { x = -x; z = -z; } x = x / l * .6 + OX * .4; z = z / l * .6 + OZ * .4; const m = Math.hypot(x, z) || 1; R[i][3] = x / m; R[i][4] = z / m; } };
  soft(0, 6); soft(1, 6); soft(2, 3); turn(); for (const r of R) { let m = -1e9; for (let d = -3; d <= 3; d += .5) { const G = k => T.ground(r[0] + r[3] * (d + k), r[1] + r[4] * (d + k)), v = 2 * G(0) - G(-2.5) - G(2.5) - Math.abs(d) * .06; if (v > m) { m = v; r[5] = d; } } } soft(5, 5); for (const r of R) { r[0] += r[3] * r[5]; r[1] += r[4] * r[5]; } soft(0, 2); soft(1, 2); turn();
  for (const r of R) r[6] = T.ground(r[0], r[1]); for (let i = 0; i <= n; i++) { const r = R[i], G = k => T.ground(r[0] + r[3] * k, r[1] + r[4] * k), a = R[Math.max(0, i - 4)], b = R[Math.min(n, i + 4)], w = Math.max(1.2, r[2]); r[2] *= smooth(.45, 1, (r[6] - G(w)) / w) * smooth(.72, .38, Math.abs(b[6] - a[6]) / Math.hypot(b[0] - a[0], b[1] - a[1])) * smooth(.5, .2, Math.max(T.rockAt(r[0], r[1]), T.rockAt(r[0] - r[3] * 1.5, r[1] - r[4] * 1.5))) * smooth(1.05, .6, (G(-6) - r[6]) / 6) * smooth(0, 6, i) * smooth(0, 6, n - i); /* on an open face, steep above the edge as well as below, the wind builds no shelf */ } soft(2, 3);
  return { n, len: n, out: [OX, OZ], at: s => { const i = Math.min(n - 1, Math.floor(s)), t = s - i, a = R[i], b = R[i + 1]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[3], b[3], t), lerp(a[4], b[4], t), lerp(a[2], b[2], t)]; } };
}
const UNDER = 8, BACK = -1.6, TOP = [[BACK - .5, 0], [BACK, 0], [BACK / 2, 0], [0, 0], [0, .22], [0, .46], [0, .68], [0, .85], [0, .95]], ROWS = TOP.length + 2 + UNDER; // across: [metres, share of the reach]
// The meshes, one for each line, and all the pieces: { id, part, idxStart, idxCount, center, radius, out, size, len, mass, broken, pts, line: [[x, top, z, reach, out x, out z], ...] }. aInfo: open to the sky, how thin the snow is, metres under the top
export function buildCornices(lines, T) {
  const parts = [], pieces = [], V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), e1 = V(), e2 = V(), fn = V();
  lines.forEach((line0, ridgeId) => {
    const L = line0.pts?.length > 2 && lay(line0, T); if (!L) return; const P = [], N = [], I = [], X = [], len = L.len, rnd = rng(907 + ridgeId * 61), kk = ridgeId * 7.3;
    for (let s0 = 0; s0 < len - 1.5;) {
      const want = 5 + rnd() * 4, s1 = len - s0 - want < 3 ? len : s0 + want, n = Math.max(4, Math.round((s1 - s0) / .6)), big = .74 + .5 * rnd() * rnd() + (rnd() < .16 ? -.4 : 0), base = P.length / 3, idxStart = X.length, line = []; let cx = 0, cy = 0, cz = 0, avg = 0;
      for (let q = 0; q <= n; q++) {
        const s = lerp(s0, s1, q / n), [x0, z0, ox, oz, size] = L.at(Math.min(s, len - 1e-4)), G = r => T.ground(x0 + ox * r, z0 + oz * r), y0 = G(0), R = Math.max(.1, size * big * (.80 + .5 * noise(s * .11 + kk, 3.1) + .26 * noise(s * .37, kk) + .05 * noise(s * .9, kk + .5)));
        // the top goes on from the ridge behind the edge the way the wind swept it, before the ground bends down
        const yb = G(BACK), sl = clamp((yb - G(BACK - 2.5)) / 2.5, -.35, .12), top = r => { if (r <= BACK) return G(r) + lerp(-.08, .02, smooth(BACK - .5, BACK, r)); const y = yb + .02 + sl * (r - BACK) - .11 * Math.max(0, r) ** 2 / R + .03 * (noise(s * .5, r * .9 + kk) - .5) * R * smooth(0, .4, r); return r < 0 ? Math.max(G(r) + .02, y) : y; }, nose = .13 + .06 * noise(s * .4, 9.1), yn = top(R * .97), row = (r, y, ao, thin) => { P.push(x0 + ox * r, y, z0 + oz * r); N.push(0, 0, 0); I.push(ao, thin, Math.max(0, top(Math.min(r, R)) - y)); };
        for (const [m, k] of TOP) row(m + k * R, top(m + k * R), 1, k * k); row(R * 1.02, yn - nose * R * .35, .97, 1); row(R * 1.0, yn - nose * R, .86, .95);
        // the hollow: in under the lip, then down to the wall, which it meets no deeper than it stands out
        let ra = R * .24; const low = y0 - R * (.62 + .3 * noise(s * .23, 5.5)); while (ra > .05 && G(ra) < low) ra -= R * .02; const ya = Math.min(G(ra) - .1, yn - nose * R - .08); for (let u = 1; u <= UNDER; u++) { const t = u / UNDER; row(lerp(R * .985, ra - .05, Math.pow(t, .8)), lerp(yn - nose * R, ya, Math.pow(t, 1.9)), lerp(.72, .42, t), (1 - t) * .8); }
        line.push([x0, top(0), z0, R, ox, oz]); cx += x0 + ox * R * .5; cy += y0; cz += z0 + oz * R * .5; avg += R / (n + 1);
      }
      const l0 = line[0], ln = line[n], turn = (ln[0] - l0[0]) * -l0[5] + (ln[2] - l0[2]) * l0[4] < 0; for (let q = 0; q < n; q++) for (let k = 0; k < ROWS - 1; k++) { const a = base + q * ROWS + k, b = a + 1, c = a + ROWS, d = c + 1; if (turn) X.push(a, c, b, b, c, d); else X.push(a, b, c, b, d, c); }
      // where the next piece has gone, the cut goes through all the layers: closed from the top to the underside, strip by strip
      for (const [q, flip] of [[0, !turn], [n, turn]]) { const o = P.length / 3, f = base + q * ROWS; for (let k = 0; k < ROWS; k++) { P.push(P[(f + k) * 3], P[(f + k) * 3 + 1], P[(f + k) * 3 + 2]); N.push(0, 0, 0); I.push(.86, .1, I[(f + k) * 3 + 2]); }
        for (let a = 1, b = ROWS - 1; b - a > 1;) { const t = a / TOP.length <= (ROWS - 1 - b) / UNDER, c = t ? a + 1 : b - 1; if (flip) X.push(o + a, o + b, o + c); else X.push(o + a, o + c, o + b); if (t) a++; else b--; } }
      for (let t = idxStart; t < X.length; t += 3) { const a = X[t] * 3, b = X[t + 1] * 3, c = X[t + 2] * 3; e1.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]); e2.set(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]); fn.crossVectors(e1, e2); for (const k of [a, b, c]) { N[k] += fn.x; N[k + 1] += fn.y; N[k + 2] += fn.z; } }
      for (let k = base * 3; k < P.length; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; }
      const m = n + 1, L0 = s1 - s0; if (avg < .4) { X.length = idxStart; P.length = N.length = I.length = base * 3; } else pieces.push({ id: pieces.length, part: parts.length, ridgeId, center: V(cx / m, cy / m, cz / m), radius: L0 * .55 + avg, out: L.out, size: +avg.toFixed(2), len: +L0.toFixed(1), mass: Math.round(122 * L0 * avg * avg), broken: false, idxStart, idxCount: X.length - idxStart, pts: line.map(q => [q[0], q[1], q[2]]), line });
      s0 = s1;
    }
    if (!X.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(I, 3)); g.setIndex(X); g.computeBoundingSphere(); g.computeBoundingBox(); parts.push(g);
  });
  return { parts, pieces };
}
// where somebody is on a piece: metres out from the edge of the ridge as a share of its reach, the height of the ridge there, and the reach. null when he is not beside it
export function onPiece(p, x, z) { let b = null, m = 1.3; for (const q of p.line) { const dx = x - q[0], dz = z - q[2], along = Math.abs(-dx * q[5] + dz * q[4]); if (along < m) { m = along; b = [(dx * q[4] + dz * q[5]) / q[3], q[1], q[3]]; } } return b; }
