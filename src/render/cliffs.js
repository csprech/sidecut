// Near cliff geometry (cliff-foot talus here, blocks on the walls in crags.js) and breakable overhanging snow cornices.
import * as THREE from 'three';
import { G, use, material, ROCKS } from './shaders.js';
import { plainDepth } from './build.js'; import { SNOWMAP, SNOWLOOK, snowMaps } from './snow.js';
import { stoneOf } from './stone.js'; import { Crags, cragTiles } from './crags.js'; import { Tips } from './tips.js'; import { findCornices, buildCornices, onPiece } from './cornice.js';
import { PW, PH } from '../terrain.js';
import { clamp, lerp, smooth, noise, rng } from '../util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const CLIFF_MAT = {
  side: THREE.FrontSide,
  vert: /* glsl */`attribute float aKind; varying vec3 vP, vN; varying float vKind;
void main(){ vP = position; vN = normal; vKind = aKind; gl_Position = projectionMatrix*(viewMatrix*vec4(position, 1.)); }`,
  frag: /* glsl */`varying vec3 vP, vN; varying float vKind;
${ROCKS}
void main(){ vec3 V = normalize(uCam - vP), Ns = normalize(vN);
  // Blend chiseled cleavage facets into boulder normals so talus reads as fractured alpine stone rather than smooth blobs
  vec3 Gf = cross(dFdx(vP), dFdy(vP)); float ga = length(Gf);
  if (ga > 1e-12){ Gf /= ga; if (dot(Gf, V) < 0.) Gf = -Gf; } else Gf = Ns;
  vec3 N = normalize(mix(Ns, Gf, vKind > .5 ? .52 : .38));
  if (N.y < -.15) N = normalize(vec3(N.x, -.15, N.z));
  float d = distance(uCam, vP), sv = sunVis(vP, N);
  // Crisp snow-apron seating: steep boulder flanks get dark contact contrast while flat upper shelves catch bright sky & snow caps
  float baseAO = mix(.78, 1.04, smoothstep(.05, .78, N.y));
  vec3 amb = mix(ambient(vP, N, sv), snowAmb(vP, Ns, N), .58)*baseAO;
  float cov = vKind > .5 ? -.06 : .04; // outcrops & flat talus tops hold crisp snow caps; steep fractured sides stay dark exposed stone
  vec3 c = rockLit(vP, N, V, d, sv, amb, cov, 0.);
  gl_FragColor = vec4(applyFog(c, vP), 1.); }`,
};

const CORNICE_MAT = {
  side: THREE.DoubleSide,
  vert: /* glsl */`attribute vec3 aInfo; varying vec3 vP, vN, vInfo; void main(){ vec4 p = modelMatrix*vec4(position, 1.); vP = p.xyz; vN = mat3(modelMatrix)*normal; vInfo = aInfo; gl_Position = projectionMatrix*(viewMatrix*p); }`,
  // aInfo: how open to the sky, how thin, metres under the top. On top it is the snow of the ridge behind it, carved by the wind. Every storm left a layer of its own hardness: wind and sun eat the soft ones back, so they show as bands in the hollow and in a fresh break
  frag: /* glsl */`varying vec3 vP, vN, vInfo;
${SNOWMAP}${SNOWLOOK}
void main(){ vec3 P = vP, V = normalize(uCam - P), Nm = normalize(gl_FrontFacing ? vN : -vN); float d = distance(uCam, P), px = fwidth(vInfo.z) + 1e-4, up = smoothstep(.12, .5, Nm.y), side = 1. - up; const vec3 ALONG = vec3(-.6, 0., .8);
  vec2 q = vec2(dot(P, ALONG), P.y); vec2 tx = dFdx(P.xz), ty = dFdy(P.xz), sx = dFdx(q), sy = dFdy(q); vec3 A, B; if (up > .5){ q = P.xz; gX = tx; gY = ty; A = normalize(vec3(Nm.y, -Nm.x, 0.)); B = normalize(vec3(0., -Nm.z, Nm.y)); } else { gX = sx; gY = sy; A = normalize(ALONG - Nm*dot(ALONG, Nm)); B = normalize(vec3(0., 1., 0.) - Nm*Nm.y + 1e-4); }
  mat2 W = up > .5 ? WIND : mat2(1.); vec2 r = W*q; vec4 w = tile(r, W*gX, W*gY, T_wind, L_wind), g = tile(q, gX, gY, T_grain, L_grain), c4 = tile(RA*q, RA*gX, RA*gY, T_crumb, L_crumb);
  float n1 = texture2D(uNoise, P.xz*.041 + P.y*.023).r - .5, h = vInfo.z + n1*.12, al = q.x*.013;
  // Wind-sculpted storm-slab strata: protruding wind-packed crusts and recessed eroded bands inside the hollow
  float st1 = texture2D(uNoise, vec2(h*.38, al)).r - .5, st2 = texture2D(uNoise, vec2(h*1.45 + .37, al*2.8)).r - .5;
  float f1 = smoothstep(.55, .10, px*3.5), f2 = smoothstep(.55, .10, px*12.);
  float stepBand = sin(h*7.2 + st1*4.5)*.38*f1 + sin(h*18.5 + st2*3.2)*.22*f2;
  float shelfN = (cos(h*7.2 + st1*4.5)*.52*f1 + cos(h*18.5 + st2*3.2)*.34*f2)*side;
  float layer = (st1*.55*f1 + st2*.48*f2 + stepBand*.42)*side, near = smoothstep(220., 40., d), old = 1. - .8*uWx.x;
  float hollow = 1. - smoothstep(.34, .90, vInfo.x);
  Snow k; k.s = (w.xy*W*mix(.24, .88, up)*old + (c4.xy*RA)*side*.12)*near; k.g = g.xy*.8*smoothstep(16., 8., d); k.pack = k.dep = 0.; k.fluff = k.dim = k.glaze = 1.; k.sh = vec3(1.);
  k.hard = sat(.38*w.w*old + side*sat(stepBand + .25)*.35 + vInfo.y*.22); k.grain = mix(.5, g.w, smoothstep(16., 8., d));
  k.ao = clamp(vInfo.x*(1. + layer*.68 - smoothstep(-.1, .5, -stepBand)*.18*side)*mix(1., 1. + clamp(w.z, -.05, .04)*4., up), .18, 1.15);
  vec3 N = normalize(Nm - A*k.s.x - B*(k.s.y - layer*.95 - shelfN*.55)), G = normalize(N - A*k.g.x - B*k.g.y), H = normalize(V + uSun); float sv = sunVis(P, Nm)*turn(Nm);
  // Deep luminous icy blue-cyan under-lip hollow contrasting with crisp sunlit snow crest
  vec3 hollowAmb = snowAmb(P, Nm, N)*mix(vec3(1.), vec3(.58, .79, 1.04), hollow*.88);
  vec3 snowTint = mix(mix(vec3(1.), vec3(.95, .975, .995), k.hard), vec3(.62, .83, .99), hollow*(.82 + .18*sat(-stepBand)));
  vec3 c = snowShade(P, N, G, Nm, V, d, sv, hollowAmb, k, snowTint, 0., q, vec3(vec2(dot(H, A), dot(H, B))/max(dot(H, Nm), .05) - vec2(dot(N, A), dot(N, B))/max(dot(N, Nm), .2), 1.));
  // Backlit translucent thin-lip glow: razor-thin crest glows warm ivory-white grading through luminous icy cyan as snow thickens
  float back = sat(dot(-V, uSun)), thin = vInfo.y, lip = thin*thin;
  float rim = pow(1. - sat(dot(N, V)), 2.6)*sat(.35 - dot(Nm, uSun)*.65);
  vec3 transCol = mix(vec3(.46, .76, .96), vec3(1.0, .96, .89), smoothstep(.45, .98, thin));
  float sss = (pow(back, 2.5)*.40 + pow(back, 7.)*.72 + rim*.26)*thin*(.40 + .60*sv)*sat(uSun.y*3. + .2);
  c += uSunCol*gRed*transCol*sss*mix(.42, .64, lip);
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

// Pure terrain scan for cliff-foot talus boulders. Returns spatial cell geometries.
export function buildCliffRocks(T, stone, density = 1) {
  if (density <= 0 || !T?.play) return [];
  const hasRock = !!T.rock, surf = T.surf, spawn = T.spec?.spawn || { x: 0, z: 990 }, water = T.water;
  const cells = new Map(), cellSz = 192;
  const bucketAt = (x, z) => {
    const cx = Math.floor((x + T.ix) / cellSz), cz = Math.floor((z + T.iz) / cellSz), key = cx * 64 + cz;
    let b = cells.get(key);
    if (!b) cells.set(key, b = { P: [], N: [], K: [], X: [] });
    return b;
  };
  const blocked = (x, z) => {
    if (T.beyond(x, z) > -20) return true;
    const i = clamp(Math.floor(x + T.ix), 0, PW - 1), j = clamp(Math.floor(z + T.iz), 0, PH - 1);
    if (surf[(j * PW + i) * 4] > 18) return true;
    if (T.lines?.length && T.lineEdge(x, z) < 20) return true;
    if (Math.hypot(x - (spawn.x ?? 0), z - (spawn.z ?? 990)) < 22) return true;
    const near = T.near(x, z);
    if (near && near.some(o => (x - o.x) ** 2 + (z - o.z) ** 2 < (o.R + 7) ** 2)) return true;
    return false;
  };
  const seed = 1031 + Math.round((T.lat ?? 46) * 17), step = 13 / Math.sqrt(Math.max(.35, density));
  const dipX = stone.lean[0], dipZ = stone.lean[1];
  let nTalus = 0; const maxTalus = Math.round(280 * density);
  for (let j = Math.ceil((T.oz - 986) / step); j * step < T.oz + 986; j++) {
    for (let i = Math.ceil((T.ox - 484) / step); i * step < T.ox + 484; i++) { const x = i * step, z = j * step, rnd = rng(seed ^ Math.imul(i, 73856093) ^ Math.imul(j, 19349663)); // the stones of a square belong to it, whatever field it is seen from
      const px = x + (rnd() - .5) * step * .85, pz = z + (rnd() - .5) * step * .85;
      if (blocked(px, pz)) continue;
      const h = T.ground(px, pz);
      if (water !== null && h < water + 1.2) continue;
      const gx = (T.ground(px + 2.5, pz) - T.ground(px - 2.5, pz)) * .2;
      const gz = (T.ground(px, pz + 2.5) - T.ground(px, pz - 2.5)) * .2;
      const slope = Math.hypot(gx, gz);
      const rk = hasRock ? T.rockAt(px, pz) : 0;
      const isCliff = hasRock ? (rk > .46 && slope > .54) : (slope > .92); // the walls themselves are the work of crags.js
      // Cliff-foot talus / scree boulders clustered on gentler snow aprons below steep rock walls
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

export class Cliffs {
  constructor(engine) {
    this.e = engine;
    this.dep = plainDepth();
    this.rockMat = material({ ...CLIFF_MAT, uniforms: use('uRock', 'uRockN', 'uRockTint', 'uRockA', 'uRockB', 'uRockP', 'uRockS', 'uRockW') });
    this.corniceMat = material({ ...CORNICE_MAT, uniforms: snowMaps() });
    this.crags = new Crags(engine); // real blocks on the walls near the camera
    this.tips = new Tips(engine); // stones that reach through thin snow
    this.rockChunks = [];
    this.cornices = [];
    this.onCorniceBreak = null; // optional hook for lane `slides`: (piece, impactPos) => void
    this.density = 1;
    this.cornicesOn = 1;

    this.edges = []; // one mesh for each line of cornices: { m, cast, whole: its triangles before anything broke }
    this.falls = Array.from({ length: 3 }, () => { const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['aInfo', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n), n)); const m = new THREE.Mesh(g, this.corniceMat); m.frustumCulled = m.matrixAutoUpdate = m.matrixWorldAutoUpdate = m.visible = false; engine.scene.add(m); return { m, p: V(), v: V(), a: 0, w: 0, t: 0, piece: null }; }); // pieces on their way down, still whole
    this._v = V(); this._s = V();
  }

  clearRocks() {
    for (const c of this.rockChunks) { this.e.scene.remove(c.m); this.e.uncast(c.cast); c.m.geometry.dispose(); }
    this.rockChunks = [];
  }

  setQuality(q) {
    const d = q?.cliffs ?? 1, co = q?.cornices ?? 1;
    const changed = d !== this.density;
    this.density = d;
    this.crags.setQuality(d); this.tips.setQuality(d); if (changed && this.T) this.crags.load(this.T);
    this.cornicesOn = co;
    for (const c of this.edges) c.m.visible = co > 0;
    if (changed && this.T) this.rebuildRocks(this.T);
    else for (const c of this.rockChunks) c.m.visible = d > 0;
  }

  rebuildRocks(T, made) {
    this.clearRocks();
    if (this.density <= 0) return;
    const geos = made || buildCliffRocks(T, stoneOf(T), this.density);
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

  // the parts of it that take long, before it is shown
  *make(T) { const rocks = this.density > 0 ? buildCliffRocks(T, stoneOf(T), this.density) : []; yield; const tiles = this.crags.reach ? cragTiles(T) : null; yield; const line = findCornices(T); yield; return { rocks, tiles, edge: buildCornices(line, T), density: this.density }; }
  load(T, made) {
    this.T = T; if (made?.density !== this.density) made = null;
    this.rebuildRocks(T, made?.rocks);
    this.crags.load(T, made?.tiles); this.tips.load(T);
    for (const c of this.edges) { this.e.scene.remove(c.m); this.e.uncast(c.cast); c.m.geometry.dispose(); } this.still();
    const { parts, pieces } = made?.edge || buildCornices(findCornices(T), T); this.cornices = pieces;
    this.edges = parts.map(g => { const m = new THREE.Mesh(g, this.corniceMat); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.userData.still = true; m.visible = this.cornicesOn > 0; this.e.scene.add(m); return { m, cast: this.e.caster(m, this.dep, 2), whole: g.index.array.slice() }; });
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

  // A piece breaks off along its root, tips outward and falls as a whole. Where it strikes the slope it goes to blocks, which tumble on with the snow that slides, and may set more of it going
  breakCornice(pieceOrId) {
    const p = typeof pieceOrId === 'number' ? this.cornices[pieceOrId] : pieceOrId; if (!p || p.broken) return false; p.broken = true; const E = this.edges[p.part], ix = E.m.geometry.index, S = this.T?.slides;
    ix.array.fill(0, p.idxStart, p.idxStart + p.idxCount); ix.addUpdateRange(p.idxStart, p.idxCount); ix.needsUpdate = true; let f = this.falls.find(f => !f.piece); if (!f) { f = this.falls.reduce((a, b) => a.t > b.t ? a : b); this.crumble(f, null); }
    const o = E.m.geometry.attributes, I = E.whole.slice(p.idxStart, p.idxStart + p.idxCount), lo = I.reduce((a, b) => Math.min(a, b)), hi = I.reduce((a, b) => Math.max(a, b)) + 1, g = f.m.geometry; for (const k of ['position', 'normal', 'aInfo']) g.setAttribute(k, new THREE.BufferAttribute(o[k].array.slice(lo * 3, hi * 3), 3)); g.setIndex(new THREE.BufferAttribute(I.map(i => i - lo), 1));
    f.piece = p; f.p.set(p.center.x, p.center.y - p.size * .25, p.center.z); f.o = f.p.clone(); f.v.set(p.out[0] * .4, -.2, p.out[1] * .4); f.a = 0; f.w = .35; f.t = 0; this.pose(f); f.m.visible = this.cornicesOn > 0;
    if (S) { S.events.push({ type: 'cornice', x: p.center.x, z: p.center.z, mass: p.mass }); for (const q of p.line) if (Math.hypot(q[0] - p.center.x, q[2] - p.center.z) < p.len * .5 - .3) S.scars.push({ x: q[0] - q[4] * .3, z: q[2] - q[5] * .3, dx: q[4], dz: q[5], r: .7, dep: .06, rim: 0, deb: .5, pack: .5, skid: .3 }); } this.onCorniceBreak?.(p, null); return true;
  }
  pose(f) { const u = f.piece.out, M = f.m.matrixWorld.makeRotationAxis(this._s.set(u[1], 0, -u[0]), f.a), c = this._v.copy(f.o).applyMatrix4(M); M.setPosition(f.p.x - c.x, f.p.y - c.y, f.p.z - c.z); }
  crumble(f, T) {
    const p = f.piece, rnd = rng(701 + p.id * 37), n = Math.min(46, Math.max(8, Math.round(p.len * p.size * 2.4))), [ox, oz] = p.out, S = T?.slides; f.piece = null; f.m.visible = false; if (!S) return; this.onCorniceBreak?.(p, f.p.clone());
    for (let i = 0; i < n; i++) { const u = (rnd() - .5) * p.len, r = (rnd() - .4) * p.size * 1.1, x = f.p.x - oz * u + ox * r, z = f.p.z + ox * u + oz * r, k = (.05 + .30 * rnd() ** 3) * clamp(p.size * .6, .6, 1.3); S.blocks.push({ x, y: Math.max(f.p.y + (rnd() - .4) * p.size * .5, T.height(x, z) + k * .7), z, vx: f.v.x + ox * rnd() * 2 + (rnd() - .5) * 1.6, vy: f.v.y * (.2 + .5 * rnd()), vz: f.v.z + oz * rnd() * 2 + (rnd() - .5) * 1.6, r: k, sx: 1 + .6 * rnd(), sy: .55 + .4 * rnd(), sz: .8 + .5 * rnd(), yaw: rnd() * 6.283 }); }
    if (S.mode === 'off') return; const v = clamp(-f.v.y * .5, 1, 5), k = Math.max(3, Math.round(p.len)), one = Math.min(.45, p.mass / 200 / (k * 3)); // it lands as loose snow, 200 kg/m3, over three metres of slope
    for (let i = 0; i < k; i++) for (let r = 0; r < 3; r++) { const u = ((i + .5) / k - .5) * p.len; S.add(f.p.x - oz * u + ox * r, f.p.z + ox * u + oz * r, one, ox * v, oz * v, false); } if (S.mode === 'real') S.triggerSlab(f.p.x + ox * 3, f.p.z + oz * 3);
  }
  // Whoever stands on the overhang, or runs into it from below, brings it down
  weigh(R) { const p = R.p; for (const c of this.cornices) { if (c.broken || Math.abs(p.x - c.center.x) > c.radius + 2 || Math.abs(p.z - c.center.z) > c.radius + 2) continue; const s = onPiece(c, p.x, p.z); if (s && s[0] > -.12 && s[0] < 1.05 && p.y < s[1] + .1 && p.y > s[1] - 2.2 - s[2]) this.breakCornice(c); } }

  resetCornices() {
    for (const c of this.edges) { const ix = c.m.geometry.index; ix.array.set(c.whole); ix.clearUpdateRanges(); ix.needsUpdate = true; } for (const p of this.cornices) p.broken = false; this.still();
  }
  still() { for (const f of this.falls) { f.piece = null; f.m.visible = false; } }

  // R: the rider, while somebody rides
  update(dt, T, fx, R) {
    if (R && this.cornicesOn && this.cornices.length) this.weigh(R);
    for (const f of this.falls) { if (!f.piece || !dt) continue; f.t += dt; f.v.y -= 9.81 * dt; f.p.addScaledVector(f.v, dt); f.w += dt * 2.2; f.a += f.w * dt; this.pose(f); const s = f.piece.size, h = Math.max(T.height(f.p.x, f.p.z), T.height(f.p.x + f.piece.out[0] * s * .4, f.p.z + f.piece.out[1] * s * .4)); if (f.p.y + s * .1 < h || f.t > 5) { fx?.burst(f.p, this._v.set(f.piece.out[0] * .5, 1, f.piece.out[1] * .5).normalize(), f.v, .4, .8); this.crumble(f, T); } }
  }
}
