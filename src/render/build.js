// Everything people have built, drawn with one material: steel, plastic, timber, cloth, nets, printed signs and the big screens.
// `Geo` collects the pieces; `g.pen(K.net)` says what the next pieces are made of. Along with its colour every corner carries `tx`:
// what it is made of, metres along the piece, metres across it (or height above the snow for things that fold), and the radius of a round bar.
import * as THREE from 'three';
import { G, use, material } from './shaders.js'; import { WIND } from '../wind.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const K = { plain: 0, rail: 1, plastic: 2, plank: 3, log: 4, print: 5, flag: 6, net: 7, screen: 8, glass: 9, pole: 10, frame: 11, timber: 12, snow: 13, grate: 14, end: 15, bark: 16 };

export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.t = []; this.x = []; this.k = 0; this.h0 = null; }
  get count() { return this.p.length / 3; }
  pen(k = 0, h0 = null) { this.k = k; this.h0 = h0; return this; } // h0: for things that fold when somebody rides into them, a function that gives the height of the snow
  over(v) { return this.h0 ? Math.max(0, v.y - this.h0(v.x, v.z)) : 0; }
  quad(a, b, c, d, col, rm, n, uv) {
    const k = this.count, K0 = this.k; n ||= V(0, 0, 0).crossVectors(b.clone().sub(a), d.clone().sub(a)).normalize(); const L = a.distanceTo(b), W = a.distanceTo(d), o = K0 && !uv ? (k * .618) % 37 : 0, q = uv || (L >= W ? [[o, o], [o + L, o], [o + L, o + W], [o, o + W]] : [[o, o], [o, o + L], [o + W, o + L], [o + W, o]]); let i = 0;
    for (const v of [a, b, c, d]) { this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.c.push(...col); if (this.h0 && K0 === K.print) this.m.push(rm[0], this.over(v)); else this.m.push(...rm); this.t.push(K0, q[i][0], this.h0 && K0 !== K.print ? this.over(v) : q[i][1], 0); i++; } this.x.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  box(M, sx, sy, sz, col, rm = [.6, 0]) { const c = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => V(x * sx / 2, y * sy / 2, z * sz / 2).applyMatrix4(M)))); const f = [[4, 6, 7, 5], [0, 1, 3, 2], [2, 3, 7, 6], [0, 4, 5, 1], [1, 5, 7, 3], [0, 2, 6, 4]]; for (const q of f) this.quad(c[q[0]], c[q[1]], c[q[2]], c[q[3]], col, rm); }
  tube(pts, r, col, rm = [.35, 1], seg = 10, cap = true) { // pts: Vector3[]
    const base = this.count, k0 = this.k, thin = k0 === K.rail || k0 >= K.pole, o = k0 ? (base * .618) % 37 : 0; let up = V(0, 1, 0), run = 0; const rad = i => typeof r === 'function' ? r(i / (pts.length - 1)) : r;
    pts.forEach((p, i) => { if (i) run += p.distanceTo(pts[i - 1]); const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize(), hh = this.h0 ? this.over(p) : null; if (Math.abs(t.y) > .95) up = V(1, 0, 0); const s = V().crossVectors(t, up).normalize(), u = V().crossVectors(s, t); for (let k = 0; k <= seg; k++) { const a = k / seg * 6.28318, n = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a)); this.p.push(p.x + n.x * rad(i), p.y + n.y * rad(i), p.z + n.z * rad(i)); this.n.push(n.x, n.y, n.z); this.c.push(...(typeof col === 'function' ? col(i, k) : col)); this.m.push(...rm); this.t.push(k0, run + o, hh ?? (k0 === K.pole ? 0 : a * rad(i) + o), thin ? rad(i) : 0); } });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < seg; k++) { const a = base + i * (seg + 1) + k, b = a + seg + 1; this.x.push(a, a + 1, b, a + 1, b + 1, b); }
    if (cap) for (const e of [0, pts.length - 1]) { const k = this.count, n = pts[e].clone().sub(pts[e ? e - 1 : 1]).normalize(), hh = this.h0 ? this.over(pts[e]) : 0; this.p.push(pts[e].x, pts[e].y, pts[e].z); this.n.push(n.x, n.y, n.z); this.c.push(...(typeof col === 'function' ? col(e, 0) : col)); this.m.push(...rm); this.t.push(k0, o, hh, 0); for (let j = 0; j <= seg; j++) { const s = (base + e * (seg + 1) + j) * 3; this.p.push(this.p[s], this.p[s + 1], this.p[s + 2]); this.n.push(n.x, n.y, n.z); this.c.push(...(typeof col === 'function' ? col(e, 0) : col)); this.m.push(...rm); this.t.push(k0, o, hh, 0); if (j) e ? this.x.push(k, k + j, k + j + 1) : this.x.push(k, k + j + 1, k + j); } }
  }
  // cloth on a pole that the wind moves. at: foot of the sail, up: along the pole, len: how far it flies, stiff: 1 for a sail with a rod in its top, 0 for a flag that hangs down in still air
  flag(at, up, tall, len, cell, stiff = 0, nu = 7, nv = 5) {
    const [x, y, w, h] = cell, base = this.count; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, u = i / nu, e = stiff ? len * (v > .72 ? Math.sqrt(Math.max(0, 1 - ((v - .72) / .28) ** 2)) : .82 + .18 * Math.sin(v / .72 * 1.57)) : len, p = at.clone().addScaledVector(up, tall * v); this.p.push(p.x, p.y, p.z); this.n.push(u * e, this.h0 ? this.over(p) : 0, stiff); this.c.push(1, 1, 1); this.m.push(.85, 0); this.t.push(K.flag, x + w * u, y + h * v, 0); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + nu + 1; this.x.push(a, a + 1, b + 1, a, b + 1, b); }
  }
  sign(a, b, c, d, cell, rough = .7, col = [1, 1, 1]) { const [x, y, w, h] = cell, k = this.k; this.k = K.print; this.quad(a, b, c, d, col, [rough, 0], null, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]); this.k = k; } // corners: left bottom, right bottom, right top, left top
  build() { const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('rm', this.m, 2); f('tx', this.t, 4); g.setIndex(this.x); return g; }
}

// several Geos in one set of buffers, a part for each: any run of neighbours can then be drawn in a single call
export function join(list) {
  const n = list.reduce((s, g) => s + g.count, 0), m = list.reduce((s, g) => s + g.x.length, 0), all = new THREE.BufferGeometry(), A = [['position', 'p', 3], ['normal', 'n', 3], ['color', 'c', 3], ['rm', 'm', 2], ['tx', 't', 4]].map(([k, f, s]) => { const a = new Float32Array(n * s); let o = 0; for (const g of list) { a.set(g[f], o); o += g[f].length; } return [k, new THREE.BufferAttribute(a, s)]; }), X = new Uint32Array(m), ix = new THREE.BufferAttribute(X, 1);
  const part = (start = 0, count = 0) => { const g = new THREE.BufferGeometry(); for (const [k, a] of A) g.setAttribute(k, a); g.setIndex(ix); g.setDrawRange(start, count); return g; }; let v = 0, o = 0;
  return { part, parts: list.map(g => { const c = g.x.length, at = o, B = new THREE.Box3(), q = V(0, 0, 0); for (let i = 0; i < c; i++) X[o + i] = g.x[i] + v; v += g.count; o += c; for (let i = 0; i < g.p.length; i += 3) B.expandByPoint(q.set(g.p[i], g.p[i + 1], g.p[i + 2])); const b = part(at, c); b.boundingSphere = B.getBoundingSphere(new THREE.Sphere()); return { g: b, start: at, count: c }; }) };
}

// ---------------------------------------------------------------- printed things: one sheet with the game's own name and the few words a venue needs
const SW = 2048, SH = 1024, cell = (x, y, w, h) => [(x + 1.5) / SW, 1 - (y + h - 1.5) / SH, (w - 3) / SW, (h - 3) / SH];
export const SIGN = { black: cell(0, 0, 1024, 160), white: cell(1024, 0, 1024, 160), start: cell(0, 160, 512, 160), finish: cell(512, 160, 512, 160), judges: cell(1024, 160, 512, 160), patrol: cell(1536, 160, 512, 160), vblack: cell(0, 320, 176, 704), vwhite: cell(176, 320, 176, 704), slow: cell(352, 320, 512, 160), park: cell(864, 320, 512, 160), closed: cell(1376, 320, 512, 160),
  green: cell(352, 480, 160, 160), blue: cell(512, 480, 160, 160), red: cell(672, 480, 160, 160), diamond: cell(832, 480, 160, 160), map: cell(352, 640, 576, 384), step: cell(992, 480, 512, 160), load: cell(1504, 480, 512, 160), flagB: cell(928, 640, 384, 256), flagW: cell(1312, 640, 384, 256), plain: cell(1700, 644, 40, 40), dark: cell(1750, 644, 40, 40) };
let sheet = null;
export function signs() {
  if (sheet) return sheet; const c = document.createElement('canvas'); c.width = SW; c.height = SH; const g = c.getContext('2d'), t = sheet = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  const B = '#0b0b0c', W = '#f1f1ee', at = k => { const [x, y, w, h] = SIGN[k]; return [x * SW - 1.5, (1 - y - h) * SH - 1.5, w * SW + 3, h * SH + 3]; };
  const word = (k, s, fg, bg, fill = .80, turn = 0) => { const [x, y, w, h] = at(k); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = bg; g.fillRect(x, y, w, h); g.translate(x + w / 2, y + h / 2); if (turn) g.rotate(-Math.PI / 2); const lw = turn ? h : w, lh = turn ? w : h; g.font = '700 100px Heros, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const m = g.measureText(s), cap = 72, q = Math.min(lw * fill / m.width, lh * (turn ? .66 : .62) / cap); g.scale(q, q); g.fillStyle = fg; g.fillText(s, 0, cap / 2); g.restore(); };
  const draw = () => {
    g.fillStyle = '#888'; g.fillRect(0, 0, SW, SH); word('black', 'SIDECUT', W, B, .9); word('white', 'SIDECUT', B, W, .9); word('start', 'START', W, B); word('finish', 'FINISH', W, B); word('judges', 'JUDGES', B, W); word('patrol', 'SKI PATROL', W, '#a81420'); word('vblack', 'SIDECUT', W, B, .84, 1); word('vwhite', 'SIDECUT', B, W, .84, 1); word('slow', 'SLOW', B, '#e8a412'); word('park', 'SNOW PARK', W, B); word('closed', 'CLOSED', W, '#a81420'); word('step', 'STEP OFF', B, W); word('load', 'LOAD HERE', W, B); word('flagB', 'SIDECUT', W, B, .82); word('flagW', 'SIDECUT', B, W, .82);
    for (const [k, col, dia] of [['green', '#1d7a37', 0], ['blue', '#1b4ea0', 1], ['red', '#b3182a', 0], ['diamond', '#0b0b0c', 2]]) { const [x, y, w] = at(k); g.fillStyle = W; g.fillRect(x, y, w, w); g.fillStyle = col; g.save(); g.translate(x + w / 2, y + w / 2); if (dia === 2) g.rotate(Math.PI / 4); g.beginPath(); if (dia) g.rect(-w * (dia === 2 ? .30 : .36), -w * (dia === 2 ? .30 : .36), w * (dia === 2 ? .60 : .72), w * (dia === 2 ? .60 : .72)); else g.arc(0, 0, w * .40, 0, 7); g.fill(); g.restore(); }
    { const [x, y, w, h] = at('map'); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const s = g.createLinearGradient(0, y, 0, y + h); s.addColorStop(0, '#5f8fbd'); s.addColorStop(.4, '#c9dbe8'); s.addColorStop(1, '#eef3f6'); g.fillStyle = s; g.fillRect(x, y, w, h); let e = 7; const R = () => (e = (e * 16807) % 2147483647) / 2147483647, ridge = (n, y0, amp, seed) => { e = seed; let L = Array.from({ length: 5 }, () => R()); for (let k = 0; k < n; k++) L = L.flatMap((v, i) => i ? [(v + L[i - 1]) / 2 + (R() - .5) * .75 ** k * .62 * .5 ** (k * .55), v] : [v]); return L.map((v, i) => [x + i / (L.length - 1) * w, y + (y0 - amp * v) * h]); };
      for (const [y0, amp, seed, lit, dark] of [[.40, .22, 11, '#dfe9f2', '#a9c0d6'], [.56, .40, 29, '#f8fbfd', '#9db6cf']]) { const L = ridge(5, y0, amp, seed); g.fillStyle = lit; g.beginPath(); g.moveTo(x, y + h); for (const p of L) g.lineTo(...p); g.lineTo(x + w, y + h); g.fill(); g.fillStyle = dark; for (let i = 1; i < L.length; i++) if (L[i][1] > L[i - 1][1]) { const d = (L[i][1] - L[i - 1][1]) * (1.5 + 3 * R()) + 6; g.beginPath(); g.moveTo(...L[i - 1]); g.lineTo(...L[i]); g.lineTo(L[i][0] + d * .35, L[i][1] + d); g.lineTo(L[i - 1][0] + d * .10, L[i - 1][1] + d * .8); g.fill(); } }
      for (let i = 0; i < 2600; i++) { const a = R(), b = .60 + .40 * R() ** .8, lane = Math.min(...[0, 1, 2, 3].map(k => Math.abs(a - [.30, .42, .55, .62][k] - .05 * Math.sin((b - .25) / .68 * 12 + k * 2) - ((b - .25) / .68 - .5) * .12 * (k - 1.5)))); if (lane < .022 || Math.sin(a * 21 + b * 9) + R() * 1.3 < .2) continue; g.fillStyle = ['#2c4636', '#38543f', '#223a2e'][i % 3]; g.beginPath(); g.moveTo(x + a * w - 2, y + b * h); g.lineTo(x + a * w + 2, y + b * h); g.lineTo(x + a * w, y + b * h - 7); g.fill(); } g.lineWidth = 3; for (const [col, a, b] of [['#1d7a37', .30, 0], ['#1b4ea0', .42, 1], ['#b3182a', .55, 2], ['#0b0b0c', .62, 3]]) { g.strokeStyle = col; g.beginPath(); for (let i = 0; i <= 20; i++) g.lineTo(x + (a + .05 * Math.sin(i * .6 + b * 2) + (i / 20 - .5) * .12 * (b - 1.5)) * w, y + (.25 + i / 20 * .68) * h); g.stroke(); } g.fillStyle = B; g.fillRect(x, y + h * .9, w, h * .1); g.restore(); }
    for (const [k, col] of [['plain', W], ['dark', B]]) { const [x, y, w, h] = at(k); g.fillStyle = col; g.fillRect(x, y, w, h); } t.needsUpdate = true;
  };
  draw(); document.fonts?.load('700 100px Heros').then(draw, () => { }); return t;
}

// ---------------------------------------------------------------- material
export const focusU = { value: V(0, -1e4, 0) };
const own = { uFocus: focusU, uPxl: { value: .001 }, uLive: { value: null }, uLiveE: { value: null }, uBias: { value: 0 }, uMs: { value: 1 } };
const POSE = /* glsl */`attribute vec4 tx; uniform sampler2D uNoise; uniform vec2 uWind; uniform float uBlow; ${WIND}uniform vec3 uFocus; uniform float uPxl;
// Things that give way (nets, poles, banners, flags) lie down when the rider comes through them; cloth on a pole flies with the wind
void built(inout vec3 P, inout vec3 N, float t, float over){ float k = floor(tx.x + .5);
  if (k == 6.){ float u = N.x, stiff = N.z, y = N.y; vec2 d = windAt(P.xz, 4.); float w = length(d), ph = dot(P.xz, vec2(.31, .17)), s = w + .5 + .3*sin(t*.63 + ph); d = w > .01 ? d/w : vec2(1., 0.); float yaw = .35*sin(t*.41 + ph*1.7)/(1. + w*.35); d = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw))*d;
    float lie = mix(smoothstep(.2, 7.5, s), 1., stiff), hx = mix(.18, 1., lie), hy = -sqrt(max(0., 1. - hx*hx)); vec2 q = vec2(-d.y, d.x); float a = (.05 + .10*smoothstep(0., 6., s))*mix(1., .55, stiff), f = uBlow + ph*7., k1 = 5.2, k2 = 10.7, e = 1. - exp(-u*3.);
    float o = (sin(u*k1 - f + P.y*.9)*a + sin(u*k2 - f*1.9 + P.y*2.3)*a*.35)*u, dv = (cos(u*k1 - f + P.y*.9)*k1*a + cos(u*k2 - f*1.9 + P.y*2.3)*k2*a*.35)*u*e;
    P += vec3(d.x*hx, hy, d.y*hx)*u + vec3(q.x, 0., q.y)*o; N = normalize(vec3(q.x, 0., q.y) - vec3(d.x, 0., d.y)*dv); over = y; }
  if (over > 0.){ vec2 v = P.xz - uFocus.xz; float d = length(v), r = (1. - smoothstep(.5, 2.1, d))*step(abs(P.y - uFocus.y), 4.); if (r > 0.){ vec2 o = v/max(d, .05); P.y -= over*r*.93; P.xz += o*over*r*.6; } } }`;
const BUILT_V = `${POSE} uniform float uTime; uniform vec3 uCam; attribute vec3 color; attribute vec2 rm; varying vec3 vP, vN, vC; varying vec4 vT; varying vec2 vR; varying float vA; void main(){ mat4 M = modelMatrix;
 #ifdef USE_INSTANCING
 M = M*instanceMatrix;
 #endif
 vec3 p = position, n = normal; float k = floor(tx.x + .5), over = k == 7. || k == 10. ? tx.z : k == 5. ? rm.y : 0.; bool flies = k == 6.; if (flies) built(p, n, uTime, 0.);
 vec4 w = M*vec4(p, 1.); vec3 N = flies ? n : mat3(M)*n; if (over > 0.) built(w.xyz, N, uTime, over); vA = 1.;
 if (tx.w > 0.){ float d = distance(uCam, w.xyz), want = d*uPxl*.55; if (want > tx.w){ vA = tx.w/want; w.xyz += normalize(N)*(want - tx.w); } } // a bar thinner than a pixel is drawn a pixel wide and lets that much of what is behind it through (after E. Persson, "Phone-wire AA")
 vP = w.xyz; vN = N; vC = color; vR = k == 5. ? vec2(rm.x, 0.) : rm; vT = tx; gl_Position = projectionMatrix*viewMatrix*w; }`;
const BUILT_F = /* glsl */`varying vec3 vP, vN, vC; varying vec4 vT; varying vec2 vR; varying float vA; uniform sampler2D uSigns, uLive, uLiveE; uniform float uSnowLoad, uBias, uMs;
float ignB(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }
float nz(vec2 p){ return texture2D(uNoise, p).r; }
void main(){ int k = int(vT.x + .5); vec3 V = normalize(uCam - vP), N = normalize(vN); float face = dot(N, V); if (face < 0.) N = -N; float n = nz(vP.xz*.35 + vP.y*.2), al = vA, d = distance(uCam, vP), near = smoothstep(26., 5., d), ro = clamp(vR.x + (n - .5)*.16, .08, 1.), me = vR.y, sn = 0., wrap = 0., thru = 0.; vec3 alb = vC*(.86 + .28*n), glow = vec3(0.);
  vec3 p1 = dFdx(vP), p2 = dFdy(vP); vec2 u1 = dFdx(vT.yz), u2 = dFdy(vT.yz); vec3 T = cross(p2, N)*u1.x + cross(N, p1)*u2.x, B = cross(p2, N)*u1.y + cross(N, p1)*u2.y; T = dot(T, T) > 1e-16 ? normalize(T) : vec3(0.); B = dot(B, B) > 1e-16 ? normalize(B) : vec3(0.); float u = vT.y, v = vT.z, fw = max(length(u1), length(u2)); // T runs along the piece, B across
  if (k == 1){ // painted steel that people slide on: the paint is gone on top, scratches run along it, and the sections are welded together
    float s = nz(vec2(u*.055, v*3.1)), s2 = nz(vec2(u*.17, v*11.)), big = nz(vec2(u*.11 + .3, .5)), wear = smoothstep(.42, .86, N.y + (s - .5)*.9 + (big - .5)*.7 + (s2 - .5)*.35), q = abs(fract(u/3. + .37) - .5)*3., bead = smoothstep(.013, .004, q)*step(fw, .03), heat = smoothstep(.07, .0, q); vec3 st = vec3(.56, .56, .57)*(.80 + .36*s2);
    alb = mix(alb*(.75 + .5*s2), st, wear); alb = mix(alb, vec3(.24, .20, .17)*(.7 + .6*s2), heat*.55); alb = mix(alb, vec3(.21, .095, .045), smoothstep(.70, .84, nz(vec2(u*1.9, v*3.7)) + (1. - wear)*.08 - .14*N.y)*.6*(1. - wear)); me = mix(vR.y, 1., wear*(1. - heat*.4)); ro = mix(.42, .24 + .22*s2, wear); N = normalize(N + near*(B*((s2 - .5)*.55*wear + (n - .5)*.05) + T*bead*sign(fract(u/3. + .37) - .5)*.8)); }
  else if (k == 2){ // the plastic top of a box: scratched along its length, scuffed pale, screwed down in sheets
    float s = nz(vec2(u*.05, v*2.3)), s2 = nz(vec2(u*.21, v*9.)), big = nz(vec2(u*.07, v*.23 + .2)), scr = smoothstep(.56, .74, nz(vec2(u*.13 + s*.3, v*17.))), scuff = smoothstep(.40, .75, big + (s - .5)*.6 + (n - .5)*.5); alb = vC*(.9 + .2*n); float l = dot(alb, vec3(.33)); alb = mix(alb, mix(vec3(l), vec3(.78), l < .5 ? .30 : .0), scuff*.26 + scr*.24); alb *= 1. - .35*smoothstep(.70, .82, s)*(1. - scuff); ro = mix(.26, .55, sat(scuff*.7 + scr*.5)); N = normalize(N + near*B*(s2 - .5)*.35); float j = abs(fract(u/2.4) - .5)*2.4; alb *= 1. - .75*smoothstep(max(.004, fw), .0, j)*smoothstep(.03, .004, fw); }
  else if (k == 3 || k == 12){ // sawn timber: long grain, a different tone for every plank, grey where the weather has been at it
    float g1 = nz(vec2(u*.10, v*1.7)), g2 = nz(vec2(u*.33, v*7.)), rg = .5 + .5*sin((v*95. + g1*26.)); alb = vC*(.62 + .55*g2 + .22*rg*near + .25*(n - .5)); alb = mix(alb, vec3(dot(alb, vec3(.36)))*1.15, .28 + .3*g1); ro = .82; N = normalize(N + near*B*((g2 - .5)*.7 + (rg - .5)*.12)); if (k == 3){ float w = smoothstep(.35, .7, N.y + (g1 - .5)); alb = mix(alb, alb*1.25 + .03, w); ro = mix(ro, .5, w); } }
  else if (k == 4){ // a peeled trunk, polished along the top by boards
    float g1 = nz(vec2(u*.08, v*1.1)), g2 = nz(vec2(u*.30, v*5.)), top = smoothstep(.30, .85, N.y + (g1 - .5)*.8), crack = smoothstep(.62, .70, nz(vec2(u*.045 + .6, v*3.7))); vec3 bare = vec3(.40, .275, .165)*(.65 + .6*g2), brk = vec3(.085, .062, .048)*(.5 + 1.1*g2); alb = mix(brk, bare, smoothstep(.12, .5, N.y*.7 + (g1 - .42)*2.2)); alb = mix(alb, vec3(.46, .34, .22)*(.8 + .35*g2), top*.8)*(1. - .7*crack); ro = mix(.9, .42, top); N = normalize(N + near*(B*(g2 - .5)*mix(1.3, .35, top))); }
  else if (k == 5){ alb = texture2D(uSigns, vT.yz).rgb*vC; me = 0.; float c = nz(vP.xz*.9 + vP.y*.7); ro = vR.x; N = normalize(N + (c - .5)*.10); }
  else if (k == 6){ alb = texture2D(uSigns, vT.yz).rgb; me = 0.; ro = .85; wrap = .12; thru = .42; }
  else if (k == 7){ // safety net: a diamond mesh that dissolves into an even veil once its cords are thinner than a pixel
    vec2 q = vec2(u + v, u - v)/.085, w = max(fwidth(q), 1e-4); vec2 a = abs(fract(q) - .5), l = smoothstep(.5 - .07 - w*.75, vec2(.5 - .07) + w*.25, a); float cord = max(l.x, l.y), veil = .13; al = mix(cord, veil, smoothstep(.16, .45, max(w.x, w.y))); wrap = .15; thru = .2; alb = vC; }
  else if (k == 8){ // LED wall: shows what the cameras see. Between the lamps it is black
    vec3 c = texture2D(uLive, vT.yz).rgb; float lum = texture2D(uLiveE, vec2(.5)).r; c *= .335/(pow(max(lum, .001), .9) + .16)*exp2(uBias); c = 1. - exp(-c*1.15); c = max(mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.25), 0.); vec2 g = vT.yz*vC.xy*50.; float f = max(length(dFdx(g)), length(dFdy(g))); vec2 z = abs(fract(g) - .5); float dot_ = smoothstep(.40, .28, max(z.x, z.y))*1.9; glow = c*c*1.55*mix(dot_, 1., smoothstep(.25, .8, f)); alb = vec3(.012); ro = .5; }
  else if (k == 9){ alb = vec3(.012, .015, .017); ro = .05; }
  else if (k == 10){ float s = step(.5, fract(vT.y*1.4)); alb = vC*(.92 + .16*n); if (vC.b < .02 && vC.r > .5) alb = mix(alb, alb, s); wrap = .1; }
  else if (k == 14){ vec2 q = vec2(u/.12, v/.035), w = max(fwidth(q), 1e-4); vec2 a = smoothstep(.5 - .09 - w*.75, vec2(.5 - .09) + w*.25, abs(fract(q) - .5)); al = mix(max(a.x, a.y), .42, smoothstep(.4, 1., max(w.x, w.y))); }
  else if (k == 15){ float a = nz(vec2(u*.35, v*1.3)), rg = .5 + .5*sin(v*210. + a*9.), cr = smoothstep(.78, .86, nz(vec2(u*1.1, .3)))*smoothstep(.02, .09, v); alb = vC*(.62 + .30*rg + .35*(a - .3))*(1. - .6*cr); ro = .8; } // rings in the cut end of a trunk
  else if (k == 16){ float g1 = nz(vec2(u*.35, v*1.3)), g2 = nz(vec2(u*.8, v*4.1)); alb = vC*(.35 + 1.1*g2)*(.7 + .7*g1); ro = .95; N = normalize(N + near*(B*(g2 - .5)*1.9 + T*(g1 - .5)*.5)); }
  if (k == 11 || k == 12 || k == 16){ sn = smoothstep(.74, .93, N.y + (n - .5)*.42 + (uSnowLoad - .75)*.35); if (k == 11){ float g = nz(vec2(u*.4, v*2.)); alb *= .82 + .36*g; ro = clamp(ro + (g - .5)*.25, .1, 1.); } }
  if (k == 13) sn = 1.; else if (k != 7 && k != 8 && k != 14){ bool ridden = k == 1 || k == 2; float co = ridden ? uWx.x*.8 : max(uWx.x, smoothstep(.68, .84, uSnowLoad)); if (co > .01) sn = max(sn, co*smoothstep(.62, .88, N.y + (n - .5)*.5)); } // what has fallen lies on everything that is flat enough: signs, seats, barriers, and rails until somebody comes along
  #ifndef MIP
  if (al < .25 && uMs > .5){ if (al*4. <= ignB(gl_FragCoord.xy)) discard; al = .26; } // less than one of the four samples: some of the pixels get one, the rest none
  if (al < .99){ if (uMs < .5 || al < .02){ if (al <= ignB(gl_FragCoord.xy)) discard; al = 1.; } }
  #endif
  float sv = sunVis(vP, N); vec3 am = ambient(vP, N, sv); vec3 c; if (k != 13) { c = lit(vP, N, V, alb*(1. - me), ro, mix(vec3(.04), k == 0 ? vC : alb, me), 1., sv, am, wrap); if (thru > 0.) c += alb*uSunCol*sv*sat(-dot(N, uSun))*thru/PI; c += glow; }
  if (sn > .003){ float a = nz(vP.xz*.9), b = nz(vP.xz*2.7 + vP.y); vec3 S = normalize(N + vec3(a - .5, 0., b - .5)*.35); c = mix(c, snowLit(vP, S, N, V, d, sv, am, 1., .6, vec3(1.)), sn); }
  gl_FragColor = vec4(applyFog(c, vP), al); }`;
export const propMaterial = () => material({ side: THREE.DoubleSide, alphaToCoverage: true, vert: BUILT_V, frag: BUILT_F, uniforms: { ...use('uWind', 'uWindM', 'uGust', 'uBlow', 'uSnowLoad'), ...own, uSigns: { value: signs() } } });
export const plainDepth = side => new THREE.ShaderMaterial({ side: side ?? THREE.DoubleSide, uniforms: { ...use('uWind', 'uWindM', 'uGust', 'uBlow', 'uNoise', 'uTime'), uFocus: own.uFocus, uPxl: own.uPxl }, vertexShader: `${POSE} uniform float uTime; attribute vec2 rm; varying float vK; void main(){ mat4 M = modelMatrix;
 #ifdef USE_INSTANCING
 M = M*instanceMatrix;
 #endif
 vec3 p = position, n = normal; float k = floor(tx.x + .5), over = k == 7. || k == 10. ? tx.z : k == 5. ? rm.y : 0.; if (k == 6.) built(p, n, uTime, 0.); vec4 w = M*vec4(p, 1.); if (over > 0.) built(w.xyz, n, uTime, over); vK = k; gl_Position = projectionMatrix*viewMatrix*w; }`, fragmentShader: `varying float vK; float ignB(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); } void main(){ int k = int(vK + .5); if ((k == 7 && ignB(gl_FragCoord.xy) > .3) || (k == 14 && ignB(gl_FragCoord.xy) > .45)) discard; gl_FragColor = vec4(1.); }` });
// once a frame: where the rider is, how large a pixel is, and what the big screens show
export function liveBuild(e, focus) { own.uFocus.value.copy(focus); own.uPxl.value = 2 * Math.tan(e.cam.fov * Math.PI / 360) / Math.max(1, e.h); own.uLive.value = (e.q?.up && e.out ? e.out : e.comp).texture; own.uLiveE.value = e.expo[0].texture; own.uBias.value = e.expBias + (e.evK || 0); own.uMs.value = (e.q?.msaa ?? 4) > 0 ? 1 : 0; }
