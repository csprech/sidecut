// The snowmobile you see. Its shape is made by tools/sled (Blender scripts) and kept in assets/sled. The whole machine is one mesh: every point knows the moving part it sits on, and springs and hoses
// go over from one part to another. The track is two pitches of belt that are laid round the wheels again and again. One shader holds all materials: paint, moulded plastic, bare and coated metal, rubber, vinyl, lamps, snow.
import * as THREE from 'three';
import { G, material } from './shaders.js'; import { png16 } from '../world.js'; import { clamp, lerp, damp, smooth } from '../util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), X = V(1, 0, 0), Z = V(0, 0, 1);

// what things are made of: colour, roughness, metal, clear coat, how it is worked out in the shader
const PLAIN = 0, PAINT = 1, MOULD = 2, BARE = 3, COATED = 4, RUBBER = 5, VINYL = 6, SHINY = 7, CLOTH = 8, LAMP = 9, TAIL = 10, GAUGE = 11, SNOWY = 12, GRIP = 13, TRACK = 14, MESH = 15, AMBER = 16;
const STUFF = {
  paint: [.74, .105, .012, .34, 0, 1, PAINT], white: [.78, .79, .78, .34, 0, 1, PAINT], plastic: [.021, .022, .024, .56, 0, 0, MOULD], satin: [.017, .018, .020, .40, 0, .15, MOULD], alu: [.60, .61, .63, .40, 1, 0, BARE], black: [.015, .015, .017, .42, 0, .2, COATED], steel: [.50, .50, .51, .30, 1, 0, SHINY], rubber: [.017, .017, .018, .74, 0, 0, RUBBER],
  vinyl: [.022, .022, .024, .50, 0, 0, VINYL], cloth: [.020, .020, .022, .90, 0, 0, CLOTH], lens: [1, 1, 1, .05, 0, 1, PLAIN], chrome: [.78, .79, .80, .10, 1, 0, SHINY], lamp: [.8, .82, .85, .08, 0, 1, LAMP], tail: [.42, .006, .006, .12, 0, 1, TAIL], gauge: [.006, .007, .009, .10, 0, 1, GAUGE], zinc: [.70, .52, .26, .34, 1, 0, SHINY], hot: [.32, .24, .18, .45, 1, 0, SHINY],
  accent: [.72, .10, .012, .40, 0, .5, COATED], slide: [.66, .10, .015, .46, 0, 0, PLAIN], dark: [.0045, .0045, .005, .9, 0, 0, PLAIN], snow: [.90, .92, .94, .95, 0, 0, SNOWY], grip: [.016, .016, .017, .70, 0, 0, GRIP], red: [.50, .012, .010, .42, 0, 0, MOULD], track: [.0165, .0165, .017, .70, 0, 0, TRACK], clip: [.46, .46, .47, .36, 1, 0, SHINY],
  gun: [.058, .062, .067, .46, 0, .25, COATED], mesh: [.012, .012, .013, .5, 0, 0, MESH], amber: [.62, .17, .008, .12, 0, 1, AMBER], pad: [.019, .019, .020, .78, 0, 0, RUBBER], vinylo: [.50, .070, .010, .50, 0, 0, VINYL],
};
const RECT = { side: [8, 8, 1000, 210], track: [1032, 8, 800, 200], tunnel: [8, 236, 1000, 157], flap: [1032, 236, 640, 176], ski: [1696, 236, 340, 66], hood: [8, 412, 800, 147], badge: [1900, 8, 128, 128], gauge: [832, 428, 512, 256], warn: [1368, 428, 372, 180], warn2: [8, 580, 440, 130], fuel: [472, 580, 250, 150], plate: [1368, 632, 350, 170], shock: [1760, 428, 270, 80], engine: [8, 740, 375, 100], digits: [832, 712, 480, 80] }; // the sheet of stickers, 2048 x 1024, made by tools/sled/decals.mjs
const SIDED = new Set(['spin', 'ski', 'larm', 'uarm', 'shock', 'shaft', 'sway']), K = 6, NM = Object.keys(STUFF).length; // parts that move on their own on each side; how many moments of the track are drawn at once when it is a blur

let FILE = null; // the unpacked file
export function loadSled() {
  return FILE ||= png16('./assets/sled/sled.png').then(({ a }) => { const buf = a.buffer, n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); h.data = new Uint8Array(buf, 4 + n); h.right = h.parts.length; h.all = [...h.parts]; h.left = h.parts.map((p, i) => SIDED.has(p) ? h.all.push(p + 'L') - 1 : i); h.stuff = new Float32Array(h.mats.length * 8); h.mats.forEach((m, i) => h.stuff.set([...STUFF[m], 0], i * 8)); return h; });
}
// One level of detail as arrays for the graphics card. Left halves are mirror images of the right ones
function unpack(h, g) {
  const D = h.data, at = g.at, R = g.pieces, n0 = R.reduce((s, r) => s + r[0], 0), nu = R.reduce((s, r) => s + (r[5] ? r[0] : 0), 0), n = g.points, P = new Int16Array(n * 4), N = new Int16Array(n * 2), U = new Uint16Array(n * 2), I = new Uint8Array(n * 4), S = new Uint8Array(n * 4), T = new Uint32Array(g.triangles * 3), nt = R.reduce((s, r) => s + r[1] * 3, 0);
  const num = (o, len, i) => { const z = D[o + i] | D[o + len + i] << 8; return z >> 1 ^ -(z & 1); }; let glass = [0, 0], v0 = 0, u0 = 0, i0 = 0, vo = 0, to = 0, solid = -1;
  for (const [np, tris, a, b, mat, dec, heat, fl] of R) {
    if (fl & 2 && solid < 0) solid = to; const v = vo; for (let c = 0; c < 3; c++) { let x = 0; const o = at.p, k = c * n0 + v0; for (let i = 0; i < np; i++) { x += num(o, n0 * 3, k + i); P[(v + i) * 4 + c] = x; } } for (let c = 0; c < 2; c++) { let x = 0; const k = c * n0 + v0; for (let i = 0; i < np; i++) { x += num(at.n, n0 * 2, k + i); N[(v + i) * 2 + c] = x * 16; } }
    if (dec) { for (let c = 0; c < 2; c++) { let x = 0; const k = c * nu + u0; for (let i = 0; i < np; i++) { x += num(at.uv, nu * 2, k + i); U[(v + i) * 2 + c] = x; } } u0 += np; }
    let w = 0, ao = 0, sn = 0, we = 0; for (let i = 0; i < np; i++) { const k = v0 + i, q = (v + i) * 4; w = w + D[at.w + k] & 255; ao = ao + D[at.ao + k] & 255; sn = sn + D[at.snow + k] & 255; we = we + D[at.wear + k] & 255; P[q + 3] = w * 128.5; I[q] = a; I[q + 1] = b; I[q + 2] = mat; I[q + 3] = dec; S[q] = ao; S[q + 1] = we; S[q + 2] = sn; S[q + 3] = heat; }
    let top = 0; for (let i = 0; i < tris * 3; i++) { const e = top - (D[at.i + i0 + i] | D[at.i + nt + i0 + i] << 8); T[to + i] = v + e; if (e + 1 > top) top = e + 1; } vo += np; to += tris * 3;
    if (fl & 1) { const m = vo; for (let i = 0; i < np; i++) { const s = v + i, d = m + i; P[d * 4] = -P[s * 4]; for (let c = 1; c < 4; c++) P[d * 4 + c] = P[s * 4 + c]; N[d * 2] = -N[s * 2]; N[d * 2 + 1] = N[s * 2 + 1]; U[d * 2] = dec ? 65535 - U[s * 2] : 0; U[d * 2 + 1] = U[s * 2 + 1]; I[d * 4] = h.left[a]; I[d * 4 + 1] = b === 255 ? b : h.left[b]; I[d * 4 + 2] = mat; I[d * 4 + 3] = dec; for (let c = 0; c < 4; c++) S[d * 4 + c] = S[s * 4 + c]; } for (let i = 0; i < tris * 3; i += 3) { const s = to - tris * 3 + i; T[to + i] = T[s] + np; T[to + i + 1] = T[s + 2] + np; T[to + i + 2] = T[s + 1] + np; } vo += np; to += tris * 3; }
    v0 += np; i0 += tris * 3;
  }
  if (solid < 0) solid = to; glass = [solid, to - solid]; const B = (x, s) => new THREE.BufferAttribute(x, s, true); return { attrs: { aP: B(P, 4), aN: B(N, 2), aU: B(U, 2), aI: B(I, 4), aS: B(S, 4) }, index: new THREE.BufferAttribute(T, 1), solid, glass };
}
const shape = (m, from, count, g = new THREE.BufferGeometry()) => { for (const k in m.attrs) g.setAttribute(k, m.attrs[k]); g.setIndex(m.index); g.setDrawRange(from, count); g.boundingSphere = new THREE.Sphere(V(), 3); return g; };

// ---- how the parts hang together. All in the machine's own frame; `move` keeps, for every part, how it is turned and shifted from where it was modelled
class Rig {
  constructor(h) { this.h = h; this.P = Object.fromEntries(Object.entries(h.points).map(([k, v]) => [k, V(...v)])); this.id = Object.fromEntries(h.all.map((n, i) => [n, i])); this.a = new Float32Array(h.all.length * 8); for (let i = 3; i < this.a.length; i += 8) this.a[i] = 1; this.belt = new Float32Array(65 * 4); this.q = [Q(), Q(), Q(), Q(), Q()]; this.v = Array.from({ length: 12 }, () => V()); this.rest = {}; }
  put(n, q, from, to, left) { // turned by q, and the point `from` is now at `to`
    const o = this.id[n] * 8, a = this.a, t = this.v[11].copy(from).applyQuaternion(q); a[o] = q.x; a[o + 1] = left ? -q.y : q.y; a[o + 2] = left ? -q.z : q.z; a[o + 3] = q.w; a[o + 4] = left ? t.x - to.x : to.x - t.x; a[o + 5] = to.y - t.y; a[o + 6] = to.z - t.z;
  }
  at(n, p, out) { const o = this.id[n] * 8, a = this.a; return out.copy(p).applyQuaternion(this.q[4].set(a[o], a[o + 1], a[o + 2], a[o + 3])).add(this.v[10].set(a[o + 4], a[o + 5], a[o + 6])); } // where a point of a part is now
  side(k, up, steer, pitch) { // k: 1 right, -1 left. The arms swing round their inner ends, the ball joints keep the upright's length, the ski hangs on its foot
    const { P, q: [q0, q1, q2], v: [l1, u1, ax, sb, a, b, s1] } = this, S = k < 0 ? 'L' : '', L = P.lbj, U = P.ubj, Ax = (P.la0.x + P.la1.x) / 2, Ay = (P.la0.y + P.la1.y) / 2, Bx = (P.ua0.x + P.ua1.x) / 2, By = (P.ua0.y + P.ua1.y) / 2, rx = L.x - Ax, ry = L.y - Ay, r = Math.hypot(rx, ry), al = Math.asin(clamp((ry + up) / r, -.9, .9)) - Math.atan2(ry, rx);
    l1.set(Ax + rx * Math.cos(al) - ry * Math.sin(al), Ay + rx * Math.sin(al) + ry * Math.cos(al), L.z); const r2 = Math.hypot(U.x - Bx, U.y - By), kl = Math.hypot(U.x - L.x, U.y - L.y), dx = l1.x - Bx, dy = l1.y - By, d = Math.hypot(dx, dy), e = (r2 * r2 - kl * kl + d * d) / (2 * d), g = Math.sqrt(Math.max(0, r2 * r2 - e * e)); u1.set(Bx + (dx * e - dy * g) / d, By + (dy * e + dx * g) / d, U.z);
    a.set(Ax, Ay, L.z); this.put('larm' + S, q0.setFromAxisAngle(Z, al), a, a, k < 0); sb.copy(P.sb).sub(a).applyQuaternion(q0).add(a); s1.copy(P.sa).sub(a).applyQuaternion(q0).add(a); b.set(Bx, By, U.z); this.put('uarm' + S, q1.setFromAxisAngle(Z, Math.atan2(u1.y - By, u1.x - Bx) - Math.atan2(U.y - By, U.x - Bx)), b, b, k < 0);
    q1.setFromAxisAngle(Z, Math.atan2(u1.y - l1.y, u1.x - l1.x) - Math.atan2(U.y - L.y, U.x - L.x)); ax.copy(U).sub(L).normalize().applyQuaternion(q1); q0.setFromAxisAngle(ax, -steer * k).multiply(q1); this.put('spin' + S, q0, L, l1, k < 0); a.copy(P.ski).sub(L).applyQuaternion(q0).add(l1); this.put('ski' + S, q1.copy(q0).multiply(q2.setFromAxisAngle(X, pitch)), P.ski, a, k < 0);
    a.copy(P.sb).sub(P.st).normalize(); b.copy(sb).sub(P.st).normalize(); q2.setFromUnitVectors(a, b); this.put('shock' + S, q2, P.st, P.st, k < 0); this.put('shaft' + S, q2, P.sb, sb, k < 0); this.put('sway' + S, q2.setFromAxisAngle(X, clamp((s1.y - P.sa.y) / .127, -.9, .9)), P.sw, P.sw, k < 0);
  }
  skid(f, r, roll) { // f, r: how far the rails have come up in front and behind. The arms are of fixed length, so the rails also move back a little
    const { P, q: [q0, q1, q2], v: [m, a, b, c, d, e] } = this, pit = Math.asin(clamp((f - r) / .9, -.4, .4)), dy = (f + r) / 2; m.set(0, -.436, .5); q0.setFromAxisAngle(X, pit); a.copy(P.r1).sub(m).applyQuaternion(q0).add(m); a.y += dy; const l1 = Math.hypot(P.r1.y - P.c1.y, P.r1.z - P.c1.z), sh = P.c1.z + Math.sqrt(Math.max(.01, l1 * l1 - (a.y - P.c1.y) ** 2)) - a.z; b.set(0, m.y + dy, m.z + sh); this.put('rail', q0, m, b);
    const on = (p, o) => o.copy(p).sub(m).applyQuaternion(q0).add(b), turn = (n, p, x, y) => this.put(n, q1.setFromAxisAngle(X, Math.atan2(y.z - p.z, y.y - p.y) - Math.atan2(x.z - p.z, x.y - p.y)), p, p); a.z += sh; turn('farm', P.c1, P.r1, a);
    on(P.r2, c); { const la = P.e2.distanceTo(P.c2), lb = P.e2.distanceTo(P.r2), y = c.y - P.c2.y, z = c.z - P.c2.z, D = clamp(Math.hypot(y, z), Math.abs(la - lb) + .002, la + lb - .002), k = (la * la - lb * lb + D * D) / (2 * D), h = Math.sqrt(Math.max(0, la * la - k * k)), s = 1 / Math.hypot(y, z); d.set(0, P.c2.y + (y * k + z * h) * s, P.c2.z + (z * k - y * h) * s); if (this.rest.arm === undefined) this.rest.arm = d.distanceTo(P.e2) < .02 ? 1 : -1; if (this.rest.arm < 0) d.set(0, P.c2.y + (y * k - z * h) * s, P.c2.z + (z * k + y * h) * s); } turn('rarm', P.c2, P.e2, d); this.at('rarm', P.l2, e);
    const strut = (n, lo, t0, b0, t1, b1) => { a.copy(b0).sub(t0).normalize(); c.copy(b1).sub(t1).normalize(); q2.setFromUnitVectors(a, c); this.put(n, q2, t0, t1); this.put(lo, q2, b0, b1); }; on(P.f1, d); strut('fshock', 'fshaft', P.f0, P.f1, P.f0, d); on(P.q1, d); strut('rshock', 'rshaft', P.l2, P.q1, e, d);
    for (const [n, w, wr] of [['rear', 1, .097], ['bog1', 1, .0665], ['bog2', 1, .0665], ['idle', 0, .085], ['drive', 0, .082]]) { const p = P[n === 'idle' ? 'up' : n]; if (w) on(p, d); else d.copy(p); q1.setFromAxisAngle(X, (w ? pit : 0) - roll / wr % 6.283185307); this.put(n, q1, p, d); }
    const bow = .204; on(P.rear, a); on(c.set(0, -.430 + bow, .06), d); this.path([[a.z, a.y, .097], [d.z, d.y, bow], [P.drive.z, P.drive.y, .082], [P.up.z, P.up.y, .085]]);
  }
  path(C) { // the belt runs round circles, forwards on the ground, up in front and back on top: 64 points of equal distance on its inside, each with the way to the next
    const tan = (a, b) => { const z = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(z, y), s = (a[2] - b[2]) / l, c = Math.sqrt(Math.max(0, 1 - s * s)); return [(z * s - y * c) / l, (y * s + z * c) / l]; };
    { const n = tan(C[2], C[0]); if ((C[3][0] - C[2][0]) * n[0] + (C[3][1] - C[2][1]) * n[1] + C[3][2] < C[2][2]) C.length = 3; } // deep in its travel the belt lifts off the upper wheel
    const m = C.length, T = C.map((c, i) => tan(c, C[(i + 1) % m])), seg = []; let L = 0; for (let i = 0; i < m; i++) { const a = C[i], b = C[(i + 1) % m], n = T[i], n1 = T[(i + 1) % m], z = a[0] + n[0] * a[2], y = a[1] + n[1] * a[2], dz = b[0] + n[0] * b[2] - z, dy = b[1] + n[1] * b[2] - y, l = Math.hypot(dz, dy); seg.push([L, l, 0, z, y, dz / l, dy / l]); L += l; const h0 = Math.atan2(n[1], n[0]); let h1 = Math.atan2(n1[1], n1[0]); if (h1 > h0) h1 -= 6.283185307; seg.push([L, (h0 - h1) * b[2], 1, b[0], b[1], b[2], h0]); L += (h0 - h1) * b[2]; }
    const B = this.belt, h = L / 64; for (let i = 0, k = 0; i < 65; i++) { const s = i % 64 * h; if (i === 64) k = 0; while (k < seg.length - 1 && s >= seg[k + 1][0]) k++; const g = seg[k], t = s - g[0], o = i * 4; if (!g[2]) { B[o] = g[3] + g[5] * t; B[o + 1] = g[4] + g[6] * t; B[o + 2] = g[5] * h; B[o + 3] = g[6] * h; } else { const w = g[6] - t / g[5], c = Math.cos(w), q = Math.sin(w); B[o] = g[3] + c * g[5]; B[o + 1] = g[4] + q * g[5]; B[o + 2] = q * h; B[o + 3] = -c * h; } } this.len = L;
  }
}

const HEAD = /* glsl */`attribute vec4 aP, aI, aS; attribute vec2 aN, aU; varying vec3 vP, vN, vL, vM; varying vec4 vS; varying vec2 vU; flat varying vec4 vA, vB; uniform vec4 uStuff[STUFFS]; uniform vec4 uCaked;
  vec3 turn(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
  vec3 oct(vec2 e){ vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); if (n.z < 0.) n.xy = (1. - abs(n.yx))*vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.); return normalize(n); }\n`;
const TAILV = /* glsl */`int m = int(aI.z*255. + .5)*2; vA = uStuff[m]; vB = vec4(uStuff[m + 1].xyz, floor(aI.w*255. + .5)); vS = aS; vU = aU*9. - 4.; vec4 w = modelMatrix*vec4(P, 1.); vP = w.xyz; vN = mat3(modelMatrix)*N; gl_Position = projectionMatrix*(viewMatrix*w); }`;
const BODYV = HEAD + /* glsl */`uniform vec4 uPart[PARTS]; void main(){ vec3 p = aP.xyz*2., n = oct(aN); int a = int(aI.x*255. + .5)*2, b = int(aI.y*255. + .5)*2; vec3 P = turn(uPart[a], p) + uPart[a + 1].xyz, N = turn(uPart[a], n); if (b > 508) P.y -= (1. - uCaked.x)*aP.w*.08; else if (a != b) P = mix(P, turn(uPart[b], p) + uPart[b + 1].xyz, aP.w); vL = p; vM = n; ` + TAILV;
const BELTV = HEAD + /* glsl */`uniform vec4 uBelt[65]; uniform vec3 uRoll, uLodRoll; attribute vec2 aLink; flat varying float vJ;
  void main(){ vec3 p = aP.xyz*2., n = oct(aN); if (aI.y > .99) p.y = mix(.004, p.y, uCaked.y); vJ = aLink.y; float s = p.z + aLink.x - uRoll.x - uLodRoll.x - uLodRoll.y*((aLink.y + uLodRoll.z)/float(MOMENTS) - .5); s = fract(s/BELT)*64.; int i = int(min(floor(s), 63.)); float f = s - float(i), g = f*f, h = g*f; vec4 A = uBelt[i], B = uBelt[i + 1];
    vec2 c = A.xy*(2.*h - 3.*g + 1.) + A.zw*(h - 2.*g + f) + B.xy*(3.*g - 2.*h) + B.zw*(h - g), d = normalize(A.xy*(6.*g - 6.*f) + A.zw*(3.*g - 4.*f + 1.) + B.xy*(6.*f - 6.*g) + B.zw*(3.*g - 2.*f)), o = vec2(-d.y, d.x); vec3 P = vec3(p.x, c.y + o.y*p.y, c.x + o.x*p.y), N = vec3(n.x, o.y*n.y + d.y*n.z, o.x*n.y + d.x*n.z); vL = vec3(p.x, p.y, p.z + mod(aLink.x, .7112)); vM = n; ` + TAILV.replace('vS = aS;', 'vS = aS; vS.x *= mix(1., .30, smoothstep(-.33, -.16, P.y)*smoothstep(1.36, .92, P.z)); vS.w = P.y;');

const FRAG = /* glsl */`varying vec3 vP, vN, vL, vM; varying vec4 vS; varying vec2 vU; flat varying vec4 vA, vB; uniform vec4 uCaked, uLights, uDial, uRect[RECTS]; uniform sampler2D uDecal;
  #ifdef BELT
  flat varying float vJ; uniform vec3 uLodRoll;
  #endif
  vec3 bump(vec3 N, float h){ vec3 a = dFdx(vP), b = dFdy(vP), r = cross(b, N), s = cross(N, a); float d = dot(a, r); vec3 g = (dFdx(h)*r + dFdy(h)*s)*sign(d)/max(abs(d), 1e-14); return normalize(N - g*min(1., .7/max(length(g), 1e-6))); } // Mikkelsen 2010
  float ns(vec2 u){ return texture2D(uNoise, u).r; }
  void main(){
    #ifdef BELT
    if (uLodRoll.y > 0. && abs(min(floor(ign()*float(MOMENTS)), float(MOMENTS - 1)) - vJ) > .5) discard;
    #endif
    vec3 V = normalize(uCam - vP), N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 Ng = N, alb = vA.rgb, em = vec3(0.); float rough = vA.a, met = vB.x, coat = vB.y, ao = vS.x, wear = vS.y, load = vS.z, h = 0., d = distance(uCam, vP), near = smoothstep(6., 1.2, d), near2 = smoothstep(16., 5., d); int k = int(vB.z + .5);
    vec3 am = abs(vM); vec2 u = am.x > am.y && am.x > am.z ? vL.zy : am.y > am.z ? vL.xz : vL.xy; float n1 = ns(u*1.7 + .1), n2 = ns(u*7.3 + .4), n3 = ns(u*31.);
    if (k == ${PAINT}){ h += n1*.00035; float s = smoothstep(.66, .74, ns(u*vec2(2.1, 13.) + .7))*.5; rough += .10*n2 - .05; coat *= 1. - .25*s*near; alb *= .97 + .06*n1; float c = wear*smoothstep(.655, .675, ns(u*17.)*.6 + n2*.4 + wear*.012)*near; alb = mix(alb, vec3(.055, .05, .05), c*.8); coat *= 1. - c; }
    else if (k == ${MOULD}){ h += (n3*.00022 + ns(u*83.)*.00010)*near; rough += .18*(n2 - .5); alb *= .88 + .25*n1; alb += wear*smoothstep(.50, .70, n3)*.007; }
    else if (k == ${BARE}){ float br = ns(vec2(u.x*2.3, u.y*90.)), sc = smoothstep(.64, .75, ns(u.yx*vec2(3.7, 23.) + .2)); h += br*.00004*near; rough = clamp(rough + .22*(n1 - .5) + .10*(br - .5) - .06*sc, .16, .8); alb *= .86 + .20*n1 + .08*sc; alb = mix(alb, alb*vec3(.80, .81, .84), smoothstep(.45, .62, n1)*.5); }
    else if (k == ${COATED}){ h += n3*.00016*near; rough += .16*(n2 - .5); float c = wear*smoothstep(.635, .665, n2*.35 + ns(u*19.)*.65 + wear*.02)*near; alb = mix(alb, vec3(.48, .48, .49), c*.8); met = c*.8; coat *= 1. - c; }
    else if (k == ${RUBBER}){ rough += .16*(n2 - .5); alb *= .8 + .6*n1; h += n3*.0002*near; alb += wear*.012; }
    else if (k == ${TRACK}){ rough += .20*(n2 - .5); alb *= .75 + .7*n1; h += (n3*.0004 + .00055*smoothstep(-.2, .5, sin(vL.x*1450.))*step(abs(vL.y - .006), .0012))*near; alb += wear*.018; }
    else if (k == ${VINYL}){ float g = ns(u*21.); h += (smoothstep(.35, .62, g)*.00028 + ns(u*57. + .3)*.00016)*near; rough += .14*(n1 - .5); alb *= .9 + .3*n1; alb += wear*.010; }
    else if (k == ${SHINY}){ rough = clamp(rough + .25*(n2 - .5), .06, .8); alb *= .85 + .3*n1; }
    else if (k == ${CLOTH}){ vec2 q = vec2(vL.x + vL.z, vL.y + vL.z*.3)*620.; float w = sin(q.x)*sin(q.y); h += w*.00018*near; alb *= 1. + .5*w*near; }
    else if (k == ${GRIP}){ h += .0005*smoothstep(-.1, .5, sin(vL.x*900.)*sin((vL.y + vL.z)*900.))*near; alb *= .8 + .5*n1; }
    else if (k == ${MESH}){ vec2 q = u*vec2(170., 196.); vec2 a = mod(q, vec2(1., 1.7320508)) - vec2(.5, .8660254), b = mod(q + vec2(.5, .8660254), vec2(1., 1.7320508)) - vec2(.5, .8660254); vec2 g = dot(a, a) < dot(b, b) ? a : b; float e = .5 - max(abs(g.x), dot(abs(g), vec2(.5, .8660254))), w = fwidth(e) + .02, wire = 1. - smoothstep(.10 - w, .10 + w, e); wire = mix(wire, .34, smoothstep(.25, .6, w)); alb *= .06 + .94*wire; ao *= .25 + .75*wire; rough = mix(.9, rough, wire); h += wire*.0004*near; }
    if (vB.w > .5 && k != ${GAUGE}){ vec4 r = uRect[int(vB.w)]; vec2 q = vU, gx = dFdx(q)*r.zw, gy = dFdy(q)*r.zw; if (all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1.)))){ vec4 t = textureGrad(uDecal, r.xy + q*r.zw, gx, gy); float a = t.a; alb = mix(alb, t.rgb, a); met *= 1. - a; rough = mix(rough, .36, a); coat = max(coat, .35*a); } }
    if (h != 0.) N = bump(N, h);
    if (k == ${LAMP}){ if (vS.w > .5) { alb = vec3(.75); em = vec3(1., .98, .95)*uLights.x; } else { float c = sat(dot(N, V)); alb = vec3(.86); met = 1.; rough = .10; coat = 0.; em = vec3(1., .95, .86)*uLights.x*(.05 + .95*pow(c, 5.)); } }
    else if (k == ${TAIL}){ float r = .5 + .5*sin(vL.x*620.)*sin(vL.y*620.); alb *= .7 + .5*r; em = vec3(1., .022, .012)*uLights.y*(.35 + .65*r*sat(dot(Ng, V))); }
    else if (k == ${AMBER}){ float r = .5 + .5*sin(vL.y*700.)*sin(vL.z*700.); alb *= .55 + .8*r; em = alb*.08; }
    else if (k == ${GAUGE} && all(greaterThan(vU, vec2(0.))) && all(lessThan(vU, vec2(1.)))){ vec4 r = uRect[8]; vec2 q = vU, gx = dFdx(q), gy = dFdy(q); vec3 t = textureGrad(uDecal, r.xy + q*r.zw, gx*r.zw, gy*r.zw).rgb; float a = 0.;
      for (int i = 0; i < 3; i++){ vec2 w = (q - vec2(.28 + float(i)*.142, .42))/vec2(.138, .47); float n = floor(uDial.x/pow(10., float(2 - i)) + 1e-3); if (all(greaterThan(w, vec2(0.))) && all(lessThan(w, vec2(1.))) && (n > 0. || i == 2)) { vec4 R = uRect[15]; a += textureGrad(uDecal, R.xy + (vec2(mod(n, 10.)*.1, 0.) + w*vec2(.1, 1.))*R.zw, gx/vec2(1.38, .47)*R.zw, gy/vec2(1.38, .47)*R.zw).a; } }
      float x = (q.x*512. - 40.)/432., y = 70. - 26.*sin((x*18. + 2.)/22.*PI), b = step(0., x)*step(x, uDial.y)*step(y - 6., q.y*256.)*step(q.y*256., y + 21.)*step(.25, fract(x*54.)); t = mix(t, vec3(.95, .97, 1.), a); t = mix(t, x > .85 ? vec3(1., .14, .04) : vec3(1., .42, .08), b*.9); em = t*uLights.z; alb = vec3(.004); }
    // snow: a dusting of single grains everywhere it can lie, and cakes that grow out of the corners. Close to the engine it melts
    if (k != ${LAMP} && k != ${TAIL} && k != ${GAUGE} && k != ${MESH}){ float up = sat(vM.y*.75 + .45), lie = load*mix(1., up, .8), g = ns(u*47.)*.55 + ns(u*113. + .3)*.45, bed = n1*.55 + n2*.45, thin = max(lie, up*up*ao*.42);
      float dust = smoothstep(0., .035, g + (bed - .5)*.35 + (1. - ao)*.05 - .745 + .20*uCaked.y*thin)*near2, pile = bed + lie*.42 + (1. - ao)*.32*step(.05, load) - 1.08 + uCaked.x*.62 - vS.w*.6, m = smoothstep(-.015, .045, pile + (g - .5)*.26)*step(.02, load); if (k == ${SNOWY}) m = 1.;
      float all = max(m, dust*.9); if (all > 0.){ alb = mix(alb, vec3(.86, .885, .92), all); rough = mix(rough, .95, all); met *= 1. - all; coat *= 1. - all; em *= 1. - all*.8; N = normalize(mix(N, bump(Ng, clamp(pile, -.03, .12)*.055*m + (n3*.4 + g)*.0016), all*.85)); ao = mix(ao, min(1., ao*1.25 + .05), m); } }
    float sv = sunVis(vP, Ng); vec3 amb = ambient(vP, N, sv);
    #ifdef BELT
    float low = 1.;
    #else
    float low = mix(1., .42, sat(-vM.y*.8 + .35)*smoothstep(-.02, -.30, vL.y)*smoothstep(.62, .30, abs(vL.x))); // the snow under the machine lies in its shade
    #endif
    amb *= low; bool soft = met < .1 && rough > .85; vec3 c = lit(vP, N, V, alb*(1. - met), soft ? 1. : clamp(rough, .05, 1.), soft ? vec3(0.) : mix(vec3(.042), alb, met), ao, sv, amb, 0.);
    if (coat > 0.){ vec3 R = reflect(-V, Ng); float f = (.04 + .96*pow(1. - sat(dot(Ng, V)), 5.))*coat; vec3 e = skyLod(R.y < 0. ? vec3(R.x, .02, R.z) : R, 1.5); if (R.y < 0.) e = mix(e, .86*(uSunCol*uSun.y/PI*sv + amb), sat(-R.y*4.)); vec3 H = normalize(V + uSun); c = c*(1. - f) + e*f*mix(ao, 1., .2) + uSunCol*sv*D_ggx(sat(dot(Ng, H)), glossWidth(Ng, .014))*.012*coat*sat(dot(Ng, uSun)*8.); } // clear lacquer
    gl_FragColor = vec4(applyFog(c + em, vP), 0.); }`;
// the windscreen and the glass of the lamp: what is behind them is already drawn, so only what they add and take away. The fourth value stays as it was, because it says what the camera follows
const GLASS = /* glsl */`varying vec3 vP, vN, vL, vM; varying vec4 vS; varying vec2 vU; flat varying vec4 vA, vB; uniform vec4 uCaked; float ns(vec2 u){ return texture2D(uNoise, u).r; }
  void main(){ vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N; float sv = sunVis(vP, N); vec3 amb = ambient(vP, N, sv); vec2 u = vec2(vL.x, vL.y - vL.z*.5); vec3 R = reflect(-V, N); float f = .04 + .96*pow(1. - sat(dot(N, V)), 5.); f = min(1., f*1.9); vec3 e = skyLod(R.y < 0. ? vec3(R.x, .02, R.z) : R, 1.5); if (R.y < 0.) e = mix(e, .86*(uSunCol*uSun.y/PI*sv + amb), sat(-R.y*4.)); vec3 H = normalize(V + uSun); vec3 c = e*f + uSunCol*sv*D_ggx(sat(dot(N, H)), glossWidth(N, .02))*.02*sat(abs(dot(N, uSun))*4.);
    float hz = .015 + .05*smoothstep(.5, .7, ns(u*2.3)) + .05*smoothstep(.66, .74, ns(u*vec2(19., 3.))), g = ns(u*31.)*.55 + ns(u*77. + .3)*.45, sn = smoothstep(.62, .70, g + (ns(u*3.) - .5)*.5 - .24 + vS.z*.4*uCaked.y)*uCaked.y; vec3 w = (uSunCol*sv*.5*abs(dot(N, uSun))/PI + amb)*.8; float a = f + hz + .03; c += w*hz; c = mix(c, w*1.1, sn*.9); a = mix(a, 1., sn*.9); c *= 1.; gl_FragColor = vec4(applyFog(c, vP)*1., sat(a)); }`;

export class SledMesh {
  constructor(engine) {
    this.e = engine; this.on = false; this.lv = -1; this.snow = V(.25, .5, 0); this.roll = 0; this.drawn = 0; this.near = 0; const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true; this.level = [0, 1, 2]; this.dist = [7, 28];
    const u = this.u = { uStuff: { value: new Float32Array(NM * 8) }, uPart: { value: new Float32Array(40 * 8) }, uBelt: { value: new Float32Array(65 * 4) }, uRoll: { value: V() }, uLodRoll: { value: V() }, uCaked: { value: new THREE.Vector4(.3, .6, 0, 0) }, uLights: { value: new THREE.Vector4(6, .5, 0, 0) }, uDial: { value: new THREE.Vector4() }, uRect: { value: new Float32Array(16 * 4) }, uDecal: { value: blank } }; for (const a of [u.uStuff.value, u.uPart.value, u.uBelt.value, u.uRect.value]) a[0] = 1e-9;
    Object.values(RECT).forEach((r, i) => u.uRect.value.set([r[0] / 2048, r[1] / 1024, r[2] / 2048, r[3] / 1024], i * 4 + 4)); const D = { STUFFS: NM * 2, PARTS: 80, RECTS: 16, MOMENTS: K }, side = THREE.DoubleSide, cast = (vertexShader, defines) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }', uniforms: u, defines, side }), belt = BELTV.replaceAll('s/BELT)', 's/3.9116)');
    this.mat = material({ vert: BODYV, frag: FRAG, uniforms: u, defines: D, side }); this.bmat = material({ vert: belt, frag: FRAG, uniforms: u, defines: { ...D, BELT: 1 }, side }); this.gmat = material({ vert: BODYV, frag: GLASS, uniforms: u, defines: D, side, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); this.dep = cast(BODYV, D); this.bdep = cast(belt, { ...D, BELT: 1 });
    const stub = () => { const g = new THREE.BufferGeometry(), z = new Float32Array(12); for (const [k, n] of [['aP', 4], ['aN', 2], ['aU', 2], ['aI', 4], ['aS', 4], ['aLink', 2]]) g.setAttribute(k, new THREE.BufferAttribute(z.slice(0, n * 3), n)); g.setIndex([0, 1, 2]); return g; }, mk = m => { const q = new THREE.Mesh(stub(), m); q.matrixAutoUpdate = false; q.matrixWorldAutoUpdate = false; q.frustumCulled = false; q.visible = false; engine.scene.add(q); return q; };
    this.body = mk(this.mat); this.track = mk(this.bmat); this.glass = mk(this.gmat); this.M = this.body.matrixWorld; this.track.matrixWorld = this.glass.matrixWorld = this.M; const c = (dep, a, b) => engine.caster({ geometry: stub(), matrixWorld: this.M, visible: false }, dep, b, a); this.casts = [c(this.dep, 0, 0), c(this.dep, 1, 2), c(this.bdep, 0, 0), c(this.bdep, 1, 2)];
    this.ready = Promise.all([loadSled(), new THREE.TextureLoader().loadAsync('./assets/sled/decals.webp')]).then(([h, t]) => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; u.uDecal.value = t; return this.fill(h); });
  }
  fill(h) {
    this.h = h; this.rig = new Rig(h); this.u.uStuff.value.set(h.stuff); this.shapes = [0, 1, 2].map(i => { const m = unpack(h, h.levels[i]); return { body: shape(m, 0, m.solid), glass: shape(m, ...m.glass) }; }); const n = h.belt.count / 2, p = h.belt.pitch * 2, L = new Float32Array(n * K * 2); for (let j = 0; j < K; j++) for (let i = 0; i < n; i++) { L[(j * n + i) * 2] = i * p; L[(j * n + i) * 2 + 1] = j; } const link = new THREE.InstancedBufferAttribute(L, 2); this.links = n;
    this.belts = [0, 1, 2].map(i => { const m = unpack(h, h.tracks[i]); return [1, K].map(k => { const g = shape(m, 0, m.solid, new THREE.InstancedBufferGeometry()); g.setAttribute('aLink', link); g.instanceCount = n * k; return g; }); }); this.rigged = true; this.pose({ steer: 0, comp: [0, 0], skid: [0, 0], tip: [0, 0], brake: 0, thr: 0 }); this.pick(0); if (this.want) this.visible = true; return this;
  }
  quality(p) { this.level = p.sledLevels || [0, 1, 2]; this.dist = p.sledFar || [7, 28]; this.blur = p.sledBlur ?? (p.up ? 1 : 0); this.lv = -1; }
  pick(d) { // the level of detail for a distance
    const [a, b] = this.dist, k = d < a * (this.near === 0 ? 1.1 : 1) ? 0 : d < b * (this.near === 1 ? 1.1 : 1) ? 1 : 2; if (k === this.near && this.lv === this.level[k] && this.fast === this.wasFast) return; this.near = k; this.lv = this.level[k]; this.wasFast = this.fast; const s = this.shapes, l = this.lv, lo = Math.min(2, l + 1), b0 = this.belts; this.body.geometry = s[l].body; this.glass.geometry = s[l].glass; this.track.geometry = b0[this.fast ? Math.max(l, 1) : l][this.fast ? 1 : 0];
    this.casts[0].m.geometry = s[lo].body; this.casts[1].m.geometry = s[2].body; this.casts[2].m.geometry = b0[lo][0]; this.casts[3].m.geometry = b0[2][0];
  }
  set visible(v) { this.want = v; v = v && !!this.rigged; this.on = v; for (const m of [this.body, this.track, this.glass]) m.visible = v; for (const c of this.casts) c.mesh.visible = v; }
  get visible() { return this.on; }
  pose(s) { // s: steer, comp (skis up, left and right), skid (rails up, front and rear), tip (skis nose up), brake, thr
    const R = this.rig; if (!R) return; R.side(1, s.comp[1], s.steer, s.tip[1]); R.side(-1, s.comp[0], s.steer, s.tip[0]); R.skid(s.skid[0], s.skid[1], this.roll);
    const { P, q: [q0, q1, q2], v: [ax, a, b] } = R; ax.copy(P.post1).sub(P.post0).normalize(); q0.setFromAxisAngle(ax, -s.steer * 1.2); R.put('bars', q0, P.post0, P.post0); for (const [n, p, r] of [['brake', P.brake, -.20 * s.brake], ['throttle', P.thr, .34 * s.thr]]) { R.at('bars', p, a); R.put(n, q1.copy(q0).multiply(q2.setFromAxisAngle(ax, r)), p, a); }
    R.put('flap', q1.setFromAxisAngle(X, -(s.flap || 0)), P.flap, P.flap); const u = this.u; u.uPart.value.set(R.a); u.uBelt.value.set(R.belt); if (s.cake !== undefined) u.uCaked.value.set(s.cake, s.dust, 0, 0); u.uDial.value.set(Math.round((s.speed || 0) * 3.6), .10 + (s.rpm || 0) * .8, 0, 0); u.uLights.value.set(6, .35 + 4 * s.brake, 1.5, 0);
  }
  grip(k, o) { const v = this.v ||= V(); v.set(.292 * k, .5955, -.4405); return this.rig ? this.rig.at('bars', v, o) : o.copy(v); } // where the middle of a grip is, in the machine's frame: k 1 right, -1 left
  // p, q: where the machine is. v: speed of the track. dt: time since the last picture
  place(p, q, s, v, dt) {
    this.M.compose(p, q, ONE); this.body.matrix.copy(this.M); if (!this.on) return; const step = v * dt, P2 = .1778, a = Math.abs(step) / P2; this.fast = !!this.blur && a > .27; const len = this.fast ? lerp(.135, 1, smooth(.27, .44, a)) * P2 : 0, u = this.u; this.roll += step; const L = 3.9116, r = ((this.roll % L) + L) % L;
    if (this.fast) { u.uLodRoll.value.set((((r - u.uRoll.value.x) % L) + L) % L, len, (this.drawn++ * .618034) % 1); } else { u.uRoll.value.set(r, 0, 0); u.uLodRoll.value.set(0, 0, 0); } this.pose(s); this.pick(this.e.cam.position.distanceTo(p));
  }
}
const ONE = V(1, 1, 1);
