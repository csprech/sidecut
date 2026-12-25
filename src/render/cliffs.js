// Near cliff geometry (heightfield-conformed fractured strata outcrops, cliff-foot talus) and breakable overhanging snow cornices.
import * as THREE from 'three';
import { G, use, material, ROCKS } from './shaders.js';
import { plainDepth } from './build.js';
import { stoneOf } from './stone.js';
import { PW, PH } from '../terrain.js';
import { clamp, lerp, smooth, noise, rng } from '../util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const CLIFF_MAT = {
  side: THREE.FrontSide,
  vert: /* glsl */`attribute float aKind; varying vec3 vP, vN; varying float vKind;
void main(){ vP = position; vN = normal; vKind = aKind; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`,
  frag: /* glsl */`varying vec3 vP, vN; varying float vKind;
${ROCKS}
void main(){ vec3 V = normalize(uCam - vP), N = normalize(vN); if (N.y < -.15) N = normalize(vec3(N.x, -.15, N.z));
  float d = distance(uCam, vP), sv = sunVis(vP, N);
  // blend heightfield GI with local ambient so cliff outcrops match the surrounding rock wall tone seamlessly
  vec3 amb = mix(ambient(vP, N, sv), snowAmb(vP, N, N), .58);
  float cov = vKind > .5 ? -.10 : .04; // outcrops catch snow on flat upper strata shelves; talus stays dark and lightly dusted
  vec3 c = rockLit(vP, N, V, d, sv, amb, cov, 0.);
  gl_FragColor = vec4(applyFog(c, vP), 1.); }`,
};

const CORNICE_MAT = {
  side: THREE.DoubleSide,
  vert: /* glsl */`attribute vec3 aInfo; varying vec3 vP, vN, vInfo;
void main(){
  vec4 wp = vec4(position, 1.); vec3 wn = normal;
  #ifdef USE_INSTANCING
  wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
  #endif
  vP = wp.xyz; vN = normalize(wn); vInfo = aInfo;
  gl_Position = projectionMatrix*viewMatrix*wp; }`,
  frag: /* glsl */`varying vec3 vP, vN, vInfo;
void main(){ vec3 P = vP, V = normalize(uCam - P), Nm = normalize(gl_FrontFacing ? vN : -vN); float d = distance(uCam, P);
  float n1 = texture2D(uNoise, P.xz*.041 + P.y*.023).r - .5, n2 = texture2D(uNoise, P.xz*.19 - P.y*.11).r - .5;
  vec3 N = normalize(Nm + vec3(n1*.20 + n2*.12, n2*.07, (texture2D(uNoise, P.xz*.047 + .41).r - .5)*.20 + n2*.12)*smoothstep(220., 18., d));
  float sv = sunVis(P, Nm), ao = vInfo.x, thin = vInfo.y;
  vec3 amb = snowAmb(P, Nm, N)*mix(.56, 1.0, ao);
  vec3 tint = mix(vec3(.78, .88, .98), vec3(1., 1., 1.), smoothstep(.30, .86, ao));
  vec3 c = snowLit(P, N, Nm, V, d, sv, amb, ao, .85, tint);
  // thin overhanging cornice lip glows with subsurface transmission when backlit by the sun
  float back = pow(sat(dot(-V, uSun)), 3.)*thin*(.35 + .65*sv)*sat(uSun.y*3. + .2);
  c += uSunCol*gRed*vec3(.55, .74, .88)*back*.30;
  gl_FragColor = vec4(applyFog(c, P), 1.); }`,
};

// Sculpt one heightfield-conformed fractured rock outcrop or talus boulder directly onto ter.ground(wx, wz).
// Because the rim always sinks smoothly below ter.ground(wx, wz), outcrops never float or expose dark undersides.
function sculptRock(bucket, T, cx, cz, rx, rz, R, W, H, seed, beds, dipX, dipZ, kind, nA, nR) {
  const rnd = rng(seed), sd = seed * 3.7, fx = -rz, fz = rx;
  // Cleavage planes cutting flat fractured facets across the rock body
  const F = [], nf = kind ? 10 : 12;
  for (let i = 0; i < nf; i++) {
    const a = (i / nf) * 6.2832 + (rnd() - .5) * .45;
    const r = i < 2 ? .10 + rnd() * .26 : Math.sqrt(.28 + rnd() * .66);
    const t = Math.sqrt(Math.max(.04, 1 - r * r)), ca = Math.cos(a), sa = Math.sin(a);
    const nx = ca * r / W, ny = t / H, nz = sa * r / R;
    const l = Math.hypot(nx, ny, nz);
    const px = ca * r * W, py = t * H, pz = sa * r * R;
    const d = (nx * px + ny * py + nz * pz) / l * (i < 2 ? .96 : lerp(.76, .95, rnd()));
    F.push([nx / ny, nz / ny, d * l / ny]);
  }
  // 2 natural fissure cracks with slight vertical offset
  const C = [];
  for (let i = 0; i < 2; i++) {
    const a = rnd() * Math.PI;
    C.push([Math.cos(a), Math.sin(a), (rnd() - .5) * .8 * Math.min(W, R), .05 + rnd() * .08, rnd() < .5 ? -1 : 1]);
  }
  const cols = nA + 1, pts = new Float32Array((nR + 1) * cols * 3);
  const st = Math.max(.35, H * (.34 - beds * .12));
  for (let j = 0; j <= nR; j++) {
    const fr = Math.pow(j / nR, .82);
    for (let i = 0; i <= nA; i++) {
      const a = (i / nA) * 6.2832, ca = Math.cos(a), sa = Math.sin(a);
      const outline = 1 + .18 * noise(ca * 1.9 + sd, sa * 1.9) + .08 * noise(ca * 4.5 + sd, sa * 4.5);
      const u = ca * fr * W * outline, v = sa * fr * R * outline;
      const wx = cx + rx * u + fx * v, wz = cz + rz * u + fz * v;
      const gy = T.ground(wx, wz);
      let h;
      if (j === nR) {
        h = -.35; // skirt anchored firmly beneath terrain
      } else {
        const rr = (u * u) / (W * W * 1.06) + (v * v) / (R * R * 1.06);
        h = H * 1.04 * Math.sqrt(Math.max(0, 1 - rr)) + .04;
        for (const f of F) h = Math.min(h, f[2] - f[0] * u - f[1] * v);
        for (const [cc, ss, w0, dn, sg] of C) {
          const q = (u * cc + v * ss - w0 + noise(u * 1.1 + sd, v * 1.1) * .28) * sg;
          h -= H * dn * smooth(0, .18, q) + Math.min(.22, H * .14) * Math.exp(-((q / .12) ** 2));
        }
        // Dipping strata ledges carved into rock sides
        const edge = smooth(.22, .85, fr);
        const yB = h + (wx * dipX + wz * dipZ) * .22;
        const q = yB / st, fl = Math.floor(q);
        h = lerp(h, h + ((fl + smooth(.22, .76, q - fl)) * st - yB), (.35 + .45 * beds) * edge);
        h += (noise(u * 1.7 + sd, v * 1.7) * .08 + noise(u * 4.1 + sd, v * 4.1) * .035) * Math.min(1.5, H) * (.3 + edge);
        h = lerp(h, -.28, smooth(.84, 1.0, fr));
      }
      const m = (j * cols + i) * 3;
      pts[m] = wx; pts[m + 1] = gy + h; pts[m + 2] = wz;
    }
  }
  const baseV = bucket.P.length / 3, nV = (nR + 1) * cols;
  const oP = bucket.P, oN = bucket.N, oK = bucket.K, oX = bucket.X;
  for (let i = 0; i < pts.length; i += 3) { oP.push(pts[i], pts[i + 1], pts[i + 2]); oN.push(0, 0, 0); oK.push(kind); }
  const xStart = oX.length;
  for (let j = 0; j < nR; j++) for (let i = 0; i < nA; i++) {
    const a = baseV + j * cols + i, b = a + cols;
    oX.push(a, a + 1, b, a + 1, b + 1, b); // facing up
  }
  // Accumulate area-weighted outward normals (guaranteed upward-biased on top, crisp around ledges)
  const e1 = V(), e2 = V(), fn = V();
  for (let t = xStart; t < oX.length; t += 3) {
    const a = oX[t], b = oX[t + 1], c = oX[t + 2];
    e1.set(oP[b * 3] - oP[a * 3], oP[b * 3 + 1] - oP[a * 3 + 1], oP[b * 3 + 2] - oP[a * 3 + 2]);
    e2.set(oP[c * 3] - oP[a * 3], oP[c * 3 + 1] - oP[a * 3 + 1], oP[c * 3 + 2] - oP[a * 3 + 2]);
    fn.crossVectors(e1, e2);
    if (fn.y < 0) fn.negate();
    for (const v of [a, b, c]) { oN[v * 3] += fn.x; oN[v * 3 + 1] += fn.y; oN[v * 3 + 2] += fn.z; }
  }
  for (let i = baseV; i < baseV + nV; i++) {
    const l = Math.hypot(oN[i * 3], oN[i * 3 + 1], oN[i * 3 + 2]) || 1;
    oN[i * 3] /= l; oN[i * 3 + 1] /= l; oN[i * 3 + 2] /= l;
  }
}

// Pure terrain scan for 3D cliff strata outcrops and cliff-foot talus boulders. Returns spatial cell geometries.
export function buildCliffRocks(T, stone, density = 1) {
  if (density <= 0 || !T?.play) return [];
  const hasRock = !!T.rock, surf = T.surf, spawn = T.spec?.spawn || { x: 0, z: 990 }, water = T.water;
  const cells = new Map(), cellSz = 192;
  const bucketAt = (x, z) => {
    const cx = Math.floor((x + 512) / cellSz), cz = Math.floor((z + 1024) / cellSz), key = cx * 64 + cz;
    let b = cells.get(key);
    if (!b) cells.set(key, b = { P: [], N: [], K: [], X: [] });
    return b;
  };
  const blocked = (x, z) => {
    if (Math.abs(x) > 492 || Math.abs(z) > 1002) return true;
    const i = clamp(Math.floor(x + PW / 2), 0, PW - 1), j = clamp(Math.floor(z + PH / 2), 0, PH - 1);
    if (surf[(j * PW + i) * 4] > 18) return true;
    if (T.lines?.length && T.lineEdge(x, z) < 20) return true;
    if (Math.hypot(x - (spawn.x ?? 0), z - (spawn.z ?? 990)) < 22) return true;
    const near = T.near(x, z);
    if (near && near.some(o => (x - o.x) ** 2 + (z - o.z) ** 2 < (o.R + 7) ** 2)) return true;
    return false;
  };
  const rnd = rng(1031 + Math.round((T.lat ?? 46) * 17)), step = 13 / Math.sqrt(Math.max(.35, density));
  const dipX = stone.lean[0], dipZ = stone.lean[1];
  let nOut = 0, nTalus = 0, maxOut = Math.round(320 * density), maxTalus = Math.round(280 * density);
  for (let z = -986; z < 986; z += step) {
    for (let x = -484; x < 484; x += step) {
      const px = x + (rnd() - .5) * step * .85, pz = z + (rnd() - .5) * step * .85;
      if (blocked(px, pz)) continue;
      const h = T.ground(px, pz);
      if (water !== null && h < water + 1.2) continue;
      const gx = (T.ground(px + 2.5, pz) - T.ground(px - 2.5, pz)) * .2;
      const gz = (T.ground(px, pz + 2.5) - T.ground(px, pz - 2.5)) * .2;
      const slope = Math.hypot(gx, gz);
      const rk = hasRock ? T.rockAt(px, pz) : 0;
      // 1. Stratified cliff outcrop clusters anchored seamlessly into steep bare rock faces
      const isCliff = hasRock ? (rk > .46 && slope > .54) : (slope > .92);
      if (isCliff && nOut < maxOut && rnd() < .58 * Math.min(1, density)) {
        const hl = Math.hypot(gx, gz) || 1, rx = -gz / hl, rz = gx / hl; // strike across the face
        const b = bucketAt(px, pz);
        const cluster = 1 + (rnd() < .55 ? 1 : 0);
        for (let k = 0; k < cluster && nOut < maxOut; k++) {
          const off = k === 0 ? 0 : (rnd() < .5 ? -1 : 1) * (2.6 + rnd() * 2.2);
          const ox = px + rx * off + (rnd() - .5) * 1.4, oz = pz + rz * off + (rnd() - .5) * 1.4;
          if (blocked(ox, oz)) continue;
          const W = (2.4 + rnd() * 2.6) * (1 + stone.beds * .35);
          const R = 1.6 + rnd() * 1.6;
          const H = (.75 + rnd() * 1.05) * lerp(.85, 1.30, clamp((slope - .55) / .65));
          sculptRock(b, T, ox, oz, rx, rz, R, W, H, 100 + nOut * 17, stone.beds, dipX, dipZ, 0, 22, 9);
          nOut++;
        }
        continue;
      }
      // 2. Cliff-foot talus / scree boulders clustered on gentler snow aprons below steep rock walls
      if (!isCliff && slope > .12 && slope < .72 && rk < .28 && nTalus < maxTalus && rnd() < .58 * Math.min(1, density)) {
        const hl = Math.hypot(gx, gz) || 1, ux0 = gx / hl, uz0 = gz / hl; // uphill direction
        const upX = px + ux0 * 9, upZ = pz + uz0 * 9;
        const upRk = hasRock ? T.rockAt(upX, upZ) : 0;
        const upSl = Math.hypot((T.ground(upX + 2.5, upZ) - T.ground(upX - 2.5, upZ)) * .2, (T.ground(upX, upZ + 2.5) - T.ground(upX, upZ - 2.5)) * .2);
        if ((hasRock ? upRk > .45 : upSl > .94) && upSl > .66) {
          const b = bucketAt(px, pz), count = 1 + (rnd() < .5 ? 1 : 0);
          for (let q = 0; q < count && nTalus < maxTalus; q++) {
            const tx = px + (rnd() - .5) * 4.8, tz = pz + (rnd() - .5) * 4.8;
            if (blocked(tx, tz)) continue;
            let nearTree = false; T.treesNear(tx, tz, t => { if (Math.hypot(t.x - tx, t.z - tz) < 2.2) nearTree = true; });
            if (nearTree) continue;
            const a = rnd() * 6.2832, ca = Math.cos(a), sa = Math.sin(a);
            const W = .55 + rnd() * 1.05, R = .45 + rnd() * .90, H = .38 + rnd() * .68;
            sculptRock(b, T, tx, tz, ca, sa, R, W, H, 5000 + nTalus * 23, stone.beds * .5, dipX, dipZ, 1, 14, 6);
            nTalus++;
          }
        }
      }
    }
  }
  const out = [];
  for (const { P, N, K, X } of cells.values()) {
    if (!X.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 1));
    g.setIndex(X);
    g.computeBoundingSphere(); g.computeBoundingBox();
    out.push(g);
  }
  return out;
}

// Detect leeward ridge cornices automatically when a place does not ship pre-baked T.cornices (e.g. legacy places or pre-merge).
// Output schema matches w2-ground's assets/dem/<id>.json: [{ pts: [[x, y, z], ...], out: [ox, oz], size: [s0, ...] }]
export function detectCornices(T, opt = {}) {
  if (Array.isArray(T?.cornices) && T.cornices.length) return T.cornices;
  if (!T?.play) return [];
  const step = opt.step || 5, W = Math.floor((PW - 40) / step), H = Math.floor((PH - 40) / step);
  const surf = T.surf, hasRock = !!T.rock, spawn = T.spec?.spawn || { x: 0, z: 990 }, water = T.water;
  const lineY = (T.spec?.trees?.line ?? 1800) - 340;
  const wA = opt.windAngle ?? .6435, wx = Math.cos(wA), wz = Math.sin(wA);
  const DIRS = Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)]);
  const strength = new Float32Array(W * H), outX = new Float32Array(W * H), outZ = new Float32Array(W * H);
  for (let j = 3; j < H - 3; j++) {
    const z = -PH / 2 + 20 + j * step;
    for (let i = 3; i < W - 3; i++) {
      const x = -PW / 2 + 20 + i * step;
      const pi = clamp(Math.floor(x + PW / 2), 0, PW - 1), pj = clamp(Math.floor(z + PH / 2), 0, PH - 1);
      if (surf[(pj * PW + pi) * 4] > 16) continue; // never on groomed piste
      if (T.lines?.length && T.lineEdge(x, z) < 22) continue;
      if (Math.hypot(x - (spawn.x ?? 0), z - (spawn.z ?? 990)) < 26) continue;
      const h = T.ground(x, z);
      if (water !== null && h < water + 20) continue;
      if (h < lineY && (T.spec?.trees?.density ?? 0) > .35) continue;
      if (hasRock && T.rockAt(x, z) > .65) continue;
      // Search 8 compass azimuths so flat-topped ridge crests (local slope ~0) are found cleanly
      let best = 0, bdx = 0, bdz = 0;
      for (const [dx, dz] of DIRS) {
        const hFwd = T.ground(x + dx * 10, z + dz * 10), hBack = T.ground(x - dx * 10, z - dz * 10);
        const dropFwd = (h - hFwd) * .1, riseBack = (hBack - h) * .1;
        const convex = dropFwd - riseBack; // positive on a ridge lip / convex rollover
        if (dropFwd < .44 || convex < .16 || riseBack > .36) continue;
        const lee = .60 + .40 * clamp((dx * wx + dz * wz) * .75 + .5);
        const sc = (convex - .13) * 5.2 * lee * smooth(.38, .75, dropFwd);
        if (sc > best) { best = sc; bdx = dx; bdz = dz; }
      }
      if (best > .75) {
        const sz = clamp(best * (.85 + .35 * noise(x * .035, z * .035)), .85, 3.2);
        const k = j * W + i; strength[k] = sz; outX[k] = bdx; outZ[k] = bdz;
      }
    }
  }
  const used = new Uint8Array(W * H), ridges = [], seeds = [];
  for (let k = 0; k < W * H; k++) if (strength[k] > 1.05) seeds.push(k);
  seeds.sort((a, b) => strength[b] - strength[a]);
  const trace = (k0, dir) => {
    const pts = []; let k = k0, prevTx = -outZ[k] * dir, prevTz = outX[k] * dir;
    for (let s = 0; s < 32; s++) {
      let best = -1, bestScore = 0;
      const ci = k % W, cj = (k / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (ni < 2 || ni >= W - 2 || nj < 2 || nj >= H - 2) continue;
        const nk = nj * W + ni;
        if (used[nk] || strength[nk] < .80) continue;
        const dl = Math.hypot(di, dj), dot = (di / dl) * prevTx + (dj / dl) * prevTz;
        if (dot < .42) continue;
        const sc = strength[nk] * (.4 + .6 * dot);
        if (sc > bestScore) { bestScore = sc; best = nk; }
      }
      if (best < 0) break;
      const ni = best % W, nj = (best / W) | 0;
      const di = ni - ci, dj = nj - cj, dl = Math.hypot(di, dj);
      prevTx = lerp(prevTx, di / dl, .5); prevTz = lerp(prevTz, dj / dl, .5);
      const pl = Math.hypot(prevTx, prevTz) || 1; prevTx /= pl; prevTz /= pl;
      used[best] = 1; k = best; pts.push(best);
    }
    return pts;
  };
  for (const k0 of seeds) {
    if (used[k0] || ridges.length >= 24) continue;
    used[k0] = 1;
    const fwd = trace(k0, 1), bwd = trace(k0, -1).reverse();
    const chain = [...bwd, k0, ...fwd];
    if (chain.length < 4) continue;
    for (const k of chain) {
      const ci = k % W, cj = (k / W) | 0;
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
        const ni = ci + di, nj = cj + dj;
        if (ni >= 0 && ni < W && nj >= 0 && nj < H) used[nj * W + ni] = 1;
      }
    }
    let ox = 0, oz = 0;
    const raw = chain.map(k => {
      ox += outX[k]; oz += outZ[k];
      const x = -PW / 2 + 20 + (k % W) * step, z = -PH / 2 + 20 + ((k / W) | 0) * step;
      return [x, T.ground(x, z), z, strength[k]];
    });
    const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
    const pts = [], size = [];
    for (let i = 0; i < raw.length; i++) {
      const a = raw[Math.max(0, i - 1)], b = raw[i], c = raw[Math.min(raw.length - 1, i + 1)];
      const px = (a[0] + 2 * b[0] + c[0]) * .25, pz = (a[2] + 2 * b[2] + c[2]) * .25;
      const taper = smooth(0, 1.8, i) * smooth(0, 1.8, raw.length - 1 - i);
      pts.push([+px.toFixed(1), +T.ground(px, pz).toFixed(1), +pz.toFixed(1)]);
      size.push(+(Math.max(.45, b[3] * (.35 + .65 * taper))).toFixed(2));
    }
    ridges.push({ pts, out: [+ox.toFixed(3), +oz.toFixed(3)], size });
  }
  return ridges;
}

// Build overhanging snow cornice mesh segmented into breakable chunks.
// Returns { geo, pieces } where each piece holds its index range [idxStart, idxCount] for O(1) breaking.
export function buildCorniceChunks(ridges, T) {
  const P = [], N = [], I = [], X = [], pieces = [];
  if (!ridges?.length) return { geo: new THREE.BufferGeometry(), pieces };
  // Cross-section profile: [reachMul, yMul, ao, thin]
  // Anchored into windward snow (0), sweeps up into overhanging curling lip (1-5), hollows underneath (6-7), anchors into lee face (8).
  const PROF = [
    [-1.40, -.16, 1.00, .00],
    [-.65, .14, 1.00, .06],
    [.05, .38, 1.00, .24],
    [.68, .42, 1.00, .62],
    [1.04, .24, .95, 1.00],
    [.98, .02, .68, .82],
    [.50, -.26, .36, .32],
    [.12, -.66, .28, .05],
    [-.32, -1.20, .56, .00],
  ];
  const K = PROF.length;
  const gAt = (x, z, fallback) => T?.ground ? T.ground(x, z) : fallback;
  let nextId = 0;

  ridges.forEach((ridge, ridgeId) => {
    const pts = ridge.pts, sz = ridge.size, out = ridge.out || [1, 0];
    if (!pts || pts.length < 3) return;
    const ol = Math.hypot(out[0], out[1]) || 1, ox = out[0] / ol, oz = out[1] / ol;
    const chunkLen = 3;
    for (let s0 = 0, cIdx = 0; s0 < pts.length - 1; s0 += chunkLen, cIdx++) {
      const s1 = Math.min(pts.length - 1, s0 + chunkLen);
      if (s1 - s0 < 1) break;
      const subPts = [];
      for (let m = s0; m <= s1; m++) {
        subPts.push([pts[m][0], pts[m][1], pts[m][2], sz?.[m] ?? 1.8]);
        if (m < s1) {
          const a = pts[m], b = pts[m + 1], sa = sz?.[m] ?? 1.8, sb = sz?.[m + 1] ?? 1.8;
          const mx = (a[0] + b[0]) * .5, mz = (a[2] + b[2]) * .5;
          subPts.push([mx, gAt(mx, mz, (a[1] + b[1]) * .5), mz, (sa + sb) * .5]);
        }
      }
      const baseV = P.length / 3, idxStart = X.length, nS = subPts.length;
      let cx = 0, cy = 0, cz = 0, avgS = 0, arcLen = 0;
      for (let s = 0; s < nS; s++) {
        const [x, yRaw, z, reach0] = subPts[s];
        const y0 = gAt(x, z, yRaw);
        cx += x; cy += y0; cz += z; avgS += reach0;
        if (s > 0) arcLen += Math.hypot(x - subPts[s - 1][0], z - subPts[s - 1][2]);
        const endPinch = (s === 0 && s0 > 0 || s === nS - 1 && s1 < pts.length - 1) ? .95 : 1;
        const wave = (1 + .16 * noise(x * .14 + 3, z * .14 + 7)) * endPinch;
        const r = reach0 * wave;
        for (let k = 0; k < K; k++) {
          const [rm, ym, ao, thin] = PROF[k];
          const px = x + ox * (rm * r), pz = z + oz * (rm * r);
          let py = y0 + ym * r;
          if (k === 0) py = gAt(px, pz, y0) - .20;
          else if (k === 1) py = Math.max(py, gAt(px, pz, y0) + .03);
          else if (k === K - 1) py = Math.min(py, gAt(px, pz, y0) - .18);
          P.push(px, py, pz); N.push(0, 1, 0); I.push(ao, thin, s / Math.max(1, nS - 1));
        }
      }
      const flip = ((subPts[nS - 1][0] - subPts[0][0]) * (-oz) + (subPts[nS - 1][2] - subPts[0][2]) * ox) < 0;
      for (let s = 0; s < nS - 1; s++) {
        for (let k = 0; k < K - 1; k++) {
          const a = baseV + s * K + k, b = a + 1, c = a + K, d = c + 1;
          if (flip) X.push(a, c, b, b, c, d); else X.push(a, b, c, b, d, c);
        }
      }
      // Solid end caps with split vertices so fracture crown walls catch crisp light when a neighbor chunk drops
      const cap = (s, rev) => {
        const capBase = P.length / 3;
        let mx = 0, my = 0, mz = 0;
        for (let k = 0; k < K; k++) { const v = (baseV + s * K + k) * 3; mx += P[v]; my += P[v + 1]; mz += P[v + 2]; }
        mx /= K; my /= K; mz /= K;
        const cV = capBase; P.push(mx, my, mz); N.push(0, 0, 0); I.push(.84, .18, .5);
        for (let k = 0; k < K; k++) {
          const v = (baseV + s * K + k) * 3;
          P.push(P[v], P[v + 1], P[v + 2]); N.push(0, 0, 0); I.push(.84, .18, .5);
        }
        for (let k = 0; k < K; k++) {
          const a = capBase + 1 + k, b = capBase + 1 + ((k + 1) % K);
          if (rev) X.push(cV, b, a); else X.push(cV, a, b);
        }
      };
      cap(0, !flip); cap(nS - 1, flip);
      const e1 = V(), e2 = V(), fn = V();
      for (let i = baseV; i < P.length / 3; i++) { N[i * 3] = 0; N[i * 3 + 1] = 0; N[i * 3 + 2] = 0; }
      for (let t = idxStart; t < X.length; t += 3) {
        const a = X[t], b = X[t + 1], c = X[t + 2];
        e1.set(P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]);
        e2.set(P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]);
        fn.crossVectors(e1, e2);
        for (const v of [a, b, c]) { N[v * 3] += fn.x; N[v * 3 + 1] += fn.y; N[v * 3 + 2] += fn.z; }
      }
      for (let i = baseV; i < P.length / 3; i++) {
        const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1;
        N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l;
      }
      avgS /= nS;
      const center = V(cx / nS + ox * avgS * .45, cy / nS + avgS * .2, cz / nS + oz * avgS * .45);
      const radius = Math.max(2.5, arcLen * .55 + avgS);
      const mass = Math.round(Math.max(400, arcLen * avgS * avgS * 380));
      pieces.push({ id: nextId++, ridgeId, idx: cIdx, center, radius, out: [ox, oz], size: +avgS.toFixed(2), len: +arcLen.toFixed(1), mass, broken: false, idxStart, idxCount: X.length - idxStart, pts: subPts.map(q => [q[0], q[1], q[2]]) });
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(I, 3));
  geo.setIndex(X);
  geo.computeBoundingSphere();
  return { geo, pieces };
}

// Faceted snow block mesh for tumbling debris when a cornice breaks
function makeDebrisGeo() {
  const rnd = rng(313), planes = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.2832 + (rnd() - .5) * .4, el = (rnd() - .5) * 2.2;
    planes.push([Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el), .58 + rnd() * .32]);
  }
  const nU = 10, nV = 6, raw = [], ix = [];
  for (let j = 0; j <= nV; j++) for (let i = 0; i <= nU; i++) {
    const ph = j / nV * Math.PI, th = i / nU * 6.2832;
    const dx = Math.sin(ph) * Math.cos(th), dy = Math.cos(ph), dz = Math.sin(ph) * Math.sin(th);
    let r = 1.4;
    for (const [px, py, pz, pd] of planes) { const d = dx * px + dy * py + dz * pz; if (d > .05) r = Math.min(r, pd / d); }
    raw.push(dx * r, dy * r, dz * r);
  }
  const W = nU + 1;
  for (let j = 0; j < nV; j++) for (let i = 0; i < nU; i++) {
    const a = j * W + i, b = a + W;
    if (j > 0) ix.push(a, b, a + 1);
    if (j < nV - 1) ix.push(a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(raw, 3));
  g.setIndex(ix); g.computeVertexNormals();
  const n = raw.length / 3, info = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { info[i * 3] = .82; info[i * 3 + 1] = .25; info[i * 3 + 2] = .5; }
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
  return g;
}

const MAX_DEBRIS = 96;

export class Cliffs {
  constructor(engine) {
    this.e = engine;
    this.dep = plainDepth();
    this.rockMat = material({ ...CLIFF_MAT, uniforms: use('uRock', 'uRockN', 'uRockTint', 'uRockA', 'uRockB', 'uRockP', 'uRockS', 'uRockW') });
    this.corniceMat = material({ ...CORNICE_MAT, uniforms: {} });
    this.rockChunks = [];
    this.cornices = [];
    this.origIndex = null;
    this.onCorniceBreak = null; // optional hook for lane `slides`: (piece, impactPos) => void
    this.density = 1;
    this.cornicesOn = 1;

    this.corniceMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.corniceMat);
    this.corniceMesh.frustumCulled = false;
    this.corniceMesh.visible = false;
    engine.scene.add(this.corniceMesh);
    this.corniceCast = engine.caster(this.corniceMesh, this.dep, 2);

    this.debris = [];
    this.debrisMesh = new THREE.InstancedMesh(makeDebrisGeo(), this.corniceMat, MAX_DEBRIS);
    this.debrisMesh.count = 0;
    this.debrisMesh.frustumCulled = false;
    this.debrisMesh.visible = false;
    engine.scene.add(this.debrisMesh);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = V(); this._s = V(); this._e = new THREE.Euler();
  }

  clearRocks() {
    for (const c of this.rockChunks) { this.e.scene.remove(c.m); this.e.uncast(c.cast); c.m.geometry.dispose(); }
    this.rockChunks = [];
  }

  setQuality(q) {
    const d = q?.cliffs ?? 1, co = q?.cornices ?? 1;
    const changed = d !== this.density;
    this.density = d;
    this.cornicesOn = co;
    this.corniceMesh.visible = !!(co && this.cornices.length);
    if (changed && this.T) this.rebuildRocks(this.T);
    else for (const c of this.rockChunks) c.m.visible = d > 0;
  }

  rebuildRocks(T) {
    this.clearRocks();
    if (this.density <= 0) return;
    const stone = stoneOf(T), geos = buildCliffRocks(T, stone, this.density);
    for (const g of geos) {
      const m = new THREE.Mesh(g, this.rockMat);
      m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;
      m.userData.still = true;
      m.frustumCulled = true;
      this.e.scene.add(m);
      const cast = this.e.caster(m, this.dep, 2);
      this.rockChunks.push({ m, cast });
    }
  }

  load(T) {
    this.T = T;
    this.debris.length = 0;
    this.debrisMesh.count = 0;
    this.debrisMesh.visible = false;
    this.rebuildRocks(T);
    const ridges = detectCornices(T);
    const { geo, pieces } = buildCorniceChunks(ridges, T);
    this.corniceMesh.geometry.dispose();
    this.corniceMesh.geometry = geo;
    this.corniceCast.m.geometry = geo;
    this.origIndex = geo.index ? geo.index.array.slice() : null;
    this.cornices = pieces;
    this.corniceMesh.visible = !!(this.cornicesOn && pieces.length);
  }

  // Query nearest unbroken cornice piece within radius (for rider weight / ski cut / slides trigger)
  corniceAt(x, z, r = 4) {
    let best = null, bestD = r;
    for (const p of this.cornices) {
      if (p.broken) continue;
      const d = Math.hypot(p.center.x - x, p.center.z - z) - p.radius * .45;
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  // Detach one cornice piece cleanly, reveal the solid snow crown face, and tumble snow blocks down the lee slope
  breakCornice(pieceOrId, impulse = 1) {
    const p = typeof pieceOrId === 'number' ? this.cornices[pieceOrId] : pieceOrId;
    if (!p || p.broken) return false;
    p.broken = true;
    const ix = this.corniceMesh.geometry.index;
    if (ix) {
      const a = ix.array;
      for (let i = p.idxStart; i < p.idxStart + p.idxCount; i++) a[i] = 0;
      ix.needsUpdate = true;
    }
    const rnd = rng(701 + p.id * 37), n = Math.min(8, Math.max(4, Math.round(p.len * .65)));
    for (let i = 0; i < n; i++) {
      if (this.debris.length >= MAX_DEBRIS) this.debris.shift();
      const pt = p.pts[Math.floor((i + .5) / n * p.pts.length)] || [p.center.x, p.center.y, p.center.z];
      const sc = (.35 + rnd() * .55) * clamp(p.size * .45, .45, 1.3);
      this.debris.push({
        piece: p, notified: i > 0,
        p: V(pt[0] + p.out[0] * p.size * (.45 + rnd() * .4), pt[1] + .15, pt[2] + p.out[1] * p.size * (.45 + rnd() * .4)),
        v: V(p.out[0] * (1.2 + rnd() * 2.2) * impulse, .3 + rnd() * .8, p.out[1] * (1.2 + rnd() * 2.2) * impulse),
        r: V(rnd() * 6, rnd() * 6, rnd() * 6),
        w: V((rnd() - .5) * 4, (rnd() - .5) * 3, (rnd() - .5) * 4),
        s: V(sc * (1.1 + rnd() * .5), sc * (.65 + rnd() * .4), sc * (.9 + rnd() * .5)),
        life: 9 + rnd() * 4, hits: 0,
      });
    }
    this.debrisMesh.visible = this.debris.length > 0;
    this.onCorniceBreak?.(p, null);
    return true;
  }

  resetCornices() {
    if (!this.origIndex || !this.corniceMesh.geometry.index) return;
    this.corniceMesh.geometry.index.array.set(this.origIndex);
    this.corniceMesh.geometry.index.needsUpdate = true;
    for (const p of this.cornices) p.broken = false;
    this.debris.length = 0;
    this.debrisMesh.count = 0;
    this.debrisMesh.visible = false;
  }

  update(dt, T, fx) {
    if (!this.debris.length) return;
    const M = this._m, Q = this._q, E = this._e;
    let alive = 0;
    for (let i = 0; i < this.debris.length; i++) {
      const b = this.debris[i];
      b.life -= dt;
      if (b.life <= 0) continue;
      b.v.y -= 9.81 * dt;
      b.p.addScaledVector(b.v, dt);
      b.r.addScaledVector(b.w, dt);
      const gy = T.height(b.p.x, b.p.z), rad = b.s.y * .55;
      if (b.p.y - rad < gy) {
        b.p.y = gy + rad;
        const gx = (T.ground(b.p.x + 1, b.p.z) - T.ground(b.p.x - 1, b.p.z)) * .5;
        const gz = (T.ground(b.p.x, b.p.z + 1) - T.ground(b.p.x, b.p.z - 1)) * .5;
        const nl = Math.hypot(gx, 1, gz), nx = -gx / nl, ny = 1 / nl, nz = -gz / nl;
        const vn = b.v.x * nx + b.v.y * ny + b.v.z * nz;
        if (vn < -1.2) {
          b.hits++;
          if (fx && b.hits <= 4) fx.burst(b.p, this._v.set(nx, ny, nz), b.v, clamp(-vn / 14, .25, 1), .85);
          if (!b.notified) { b.notified = true; this.onCorniceBreak?.(b.piece, b.p.clone()); }
        }
        if (vn < 0) {
          b.v.x -= (1.18 * vn) * nx; b.v.y -= (1.18 * vn) * ny; b.v.z -= (1.18 * vn) * nz;
          b.v.multiplyScalar(.82);
          b.w.multiplyScalar(.88);
          b.w.x += nz * .8 * dt; b.w.z -= nx * .8 * dt;
        }
      }
      const fade = smooth(0, 1.8, b.life);
      E.set(b.r.x, b.r.y, b.r.z); Q.setFromEuler(E);
      M.compose(b.p, Q, this._s.copy(b.s).multiplyScalar(fade));
      this.debrisMesh.setMatrixAt(alive, M);
      this.debris[alive++] = b;
    }
    this.debris.length = alive;
    this.debrisMesh.count = alive;
    this.debrisMesh.visible = alive > 0;
    if (alive) this.debrisMesh.instanceMatrix.needsUpdate = true;
  }
}
