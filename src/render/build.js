// Everything people have built, drawn with one material: steel, plastic, timber, cloth, nets, printed signs and the big screens.
// `Geo` collects the pieces; `g.pen(K.net)` says what the next pieces are made of. Along with its colour every corner carries `tx`:
// what it is made of, metres along the piece, metres across it (or height above the snow for things that fold), and the radius of a round bar.
import * as THREE from 'three';
import { G, use, material } from './shaders.js'; import { WIND } from '../wind.js'; import { MATTER, MT } from './matterGlsl.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const K = { plain: 0, rail: 1, plastic: 2, plank: 3, log: 4, print: 5, flag: 6, net: 7, screen: 8, glass: 9, pole: 10, frame: 11, timber: 12, snow: 13, grate: 14, end: 15, bark: 16, stone: 17, shake: 18, batten: 19, board: 20, pane: 21, ice: 22, facade: 23, neon: 24, marquee: 25, shop: 26, upper: 27, crystal: 28, urban: 29, masonry: 30, asphalt: 31, home: 32, plaster: 33 };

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
    const base = this.count, k0 = this.k, thin = k0 === K.rail || k0 >= K.pole, o = k0 ? (base * .618) % 37 : 0;
    const last = pts.length - 1, loop = last > 2 && pts[0].distanceToSquared(pts[last]) < 1e-10;
    const rad = i => typeof r === 'function' ? r(i / last) : r;
    // Carry the cross-section around bends. Choosing a fresh up axis at each
    // sample twists elbows and collapses vertical loops at their crowns.
    const turn = last > 1 && new THREE.Quaternion();
    let run = 0, prev, s;
    pts.forEach((p, i) => {
      if (i) run += p.distanceTo(pts[i - 1]);
      const before = i ? i - 1 : loop ? last - 1 : 0, after = i < last ? i + 1 : loop ? 1 : last;
      const t = pts[after].clone().sub(pts[before]).normalize(), hh = this.h0 ? this.over(p) : null;
      if (!i) s = V().crossVectors(t, Math.abs(t.y) > .95 ? V(1, 0, 0) : V(0, 1, 0)).normalize();
      else if (turn) s.applyQuaternion(turn.setFromUnitVectors(prev, t));
      prev = t;
      const u = V().crossVectors(s, t);
      for (let k = 0; k <= seg; k++) { const a = k / seg * 6.28318, n = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a)); this.p.push(p.x + n.x * rad(i), p.y + n.y * rad(i), p.z + n.z * rad(i)); this.n.push(n.x, n.y, n.z); this.c.push(...(typeof col === 'function' ? col(i, k) : col)); this.m.push(...rm); this.t.push(k0, run + o, hh ?? (k0 === K.pole ? 0 : a * rad(i) + o), thin ? rad(i) : 0); } });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < seg; k++) { const a = base + i * (seg + 1) + k, b = a + seg + 1; this.x.push(a, a + 1, b, a + 1, b + 1, b); }
    if (cap && !loop) for (const e of [0, pts.length - 1]) { const k = this.count, n = pts[e].clone().sub(pts[e ? e - 1 : 1]).normalize(), hh = this.h0 ? this.over(pts[e]) : 0; this.p.push(pts[e].x, pts[e].y, pts[e].z); this.n.push(n.x, n.y, n.z); this.c.push(...(typeof col === 'function' ? col(e, 0) : col)); this.m.push(...rm); this.t.push(k0, o, hh, 0); for (let j = 0; j <= seg; j++) { const s = (base + e * (seg + 1) + j) * 3; this.p.push(this.p[s], this.p[s + 1], this.p[s + 2]); this.n.push(n.x, n.y, n.z); this.c.push(...(typeof col === 'function' ? col(e, 0) : col)); this.m.push(...rm); this.t.push(k0, o, hh, 0); if (j) e ? this.x.push(k, k + j, k + j + 1) : this.x.push(k, k + j + 1, k + j); } }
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
const SW = 2048, SH = 1536, cell = (x, y, w, h) => [(x + 1.5) / SW, 1 - (y + h - 1.5) / SH, (w - 3) / SW, (h - 3) / SH];
export const SIGN = { black: cell(0, 0, 1024, 160), white: cell(1024, 0, 1024, 160), start: cell(0, 160, 512, 160), finish: cell(512, 160, 512, 160), judges: cell(1024, 160, 512, 160), patrol: cell(1536, 160, 512, 160), vblack: cell(0, 320, 176, 704), vwhite: cell(176, 320, 176, 704), slow: cell(352, 320, 512, 160), park: cell(864, 320, 512, 160), closed: cell(1376, 320, 512, 160),
  green: cell(352, 480, 160, 160), blue: cell(512, 480, 160, 160), red: cell(672, 480, 160, 160), diamond: cell(832, 480, 160, 160), map: cell(352, 640, 576, 384), step: cell(992, 480, 512, 160), load: cell(1504, 480, 512, 160), flagB: cell(928, 640, 384, 256), flagW: cell(1312, 640, 384, 256), plain: cell(1700, 644, 40, 40), dark: cell(1750, 644, 40, 40), bound: cell(1800, 644, 240, 220), bound1: cell(1800, 664, 240, 80), bound2: cell(1800, 752, 240, 80), canyon: cell(928, 900, 512, 120), experts: cell(1444, 900, 440, 120) };
const shops = ['東京駅前', '雪の街', '喫茶店', '居酒屋', '大雪', '音楽館', 'ゲーム', '寿司', '電気街', '深夜営業', '新雪', '映画館'];
export const SHOP = shops.map((_, i) => cell(160 * i, 1024, 160, 512));
let sheet = null;
export function signs() {
  if (sheet) return sheet; const c = document.createElement('canvas'); c.width = SW; c.height = SH; const g = c.getContext('2d'), t = sheet = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  const B = '#0b0b0c', W = '#f1f1ee', at = k => { const [x, y, w, h] = SIGN[k]; return [x * SW - 1.5, (1 - y - h) * SH - 1.5, w * SW + 3, h * SH + 3]; };
  const word = (k, s, fg, bg, fill = .80, turn = 0) => { const [x, y, w, h] = at(k); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = bg; g.fillRect(x, y, w, h); g.translate(x + w / 2, y + h / 2); if (turn) g.rotate(-Math.PI / 2); const lw = turn ? h : w, lh = turn ? w : h; g.font = '700 100px Heros, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const m = g.measureText(s), cap = 72, q = Math.min(lw * fill / m.width, lh * (turn ? .66 : .62) / cap); g.scale(q, q); g.fillStyle = fg; g.fillText(s, 0, cap / 2); g.restore(); };
  const draw = () => {
    g.fillStyle = '#888'; g.fillRect(0, 0, SW, SH); word('black', 'SIDECUT', W, B, .9); word('white', 'SIDECUT', B, W, .9); word('start', 'START', W, B); word('finish', 'FINISH', W, B); word('judges', 'JUDGES', B, W); word('patrol', 'SKI PATROL', W, '#a81420'); word('vblack', 'SIDECUT', W, B, .84, 1); word('vwhite', 'SIDECUT', B, W, .84, 1); word('slow', 'SLOW', B, '#e8a412'); word('park', 'SNOW PARK', W, B); word('closed', 'CLOSED', W, '#a81420'); word('step', 'STEP OFF', B, W); word('load', 'LOAD HERE', W, B); word('canyon', 'HEATHER CANYON', W, B, .88); word('experts', 'EXPERTS ONLY', B, '#e8a412', .86); { const [x, y, w, h] = at('bound'); g.fillStyle = B; g.fillRect(x, y, w, h); g.fillStyle = W; g.fillRect(x + 9, y + 9, w - 18, 5); g.fillRect(x + 9, y + h - 14, w - 18, 5); } word('bound1', 'SKI AREA', W, B, .86); word('bound2', 'BOUNDARY', W, B, .86); word('flagB', 'SIDECUT', W, B, .82); word('flagW', 'SIDECUT', B, W, .82);
    for (const [k, col, dia] of [['green', '#1d7a37', 0], ['blue', '#1b4ea0', 1], ['red', '#b3182a', 0], ['diamond', '#0b0b0c', 2]]) { const [x, y, w] = at(k); g.fillStyle = W; g.fillRect(x, y, w, w); g.fillStyle = col; g.save(); g.translate(x + w / 2, y + w / 2); if (dia === 2) g.rotate(Math.PI / 4); g.beginPath(); if (dia) g.rect(-w * (dia === 2 ? .30 : .36), -w * (dia === 2 ? .30 : .36), w * (dia === 2 ? .60 : .72), w * (dia === 2 ? .60 : .72)); else g.arc(0, 0, w * .40, 0, 7); g.fill(); g.restore(); }
    { const [x, y, w, h] = at('map'); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const s = g.createLinearGradient(0, y, 0, y + h); s.addColorStop(0, '#5f8fbd'); s.addColorStop(.4, '#c9dbe8'); s.addColorStop(1, '#eef3f6'); g.fillStyle = s; g.fillRect(x, y, w, h); let e = 7; const R = () => (e = (e * 16807) % 2147483647) / 2147483647, ridge = (n, y0, amp, seed) => { e = seed; let L = Array.from({ length: 5 }, () => R()); for (let k = 0; k < n; k++) L = L.flatMap((v, i) => i ? [(v + L[i - 1]) / 2 + (R() - .5) * .75 ** k * .62 * .5 ** (k * .55), v] : [v]); return L.map((v, i) => [x + i / (L.length - 1) * w, y + (y0 - amp * v) * h]); };
      for (const [y0, amp, seed, lit, dark] of [[.40, .22, 11, '#dfe9f2', '#a9c0d6'], [.56, .40, 29, '#f8fbfd', '#9db6cf']]) { const L = ridge(5, y0, amp, seed); g.fillStyle = lit; g.beginPath(); g.moveTo(x, y + h); for (const p of L) g.lineTo(...p); g.lineTo(x + w, y + h); g.fill(); g.fillStyle = dark; for (let i = 1; i < L.length; i++) if (L[i][1] > L[i - 1][1]) { const d = (L[i][1] - L[i - 1][1]) * (1.5 + 3 * R()) + 6; g.beginPath(); g.moveTo(...L[i - 1]); g.lineTo(...L[i]); g.lineTo(L[i][0] + d * .35, L[i][1] + d); g.lineTo(L[i - 1][0] + d * .10, L[i - 1][1] + d * .8); g.fill(); } }
      for (let i = 0; i < 2600; i++) { const a = R(), b = .60 + .40 * R() ** .8, lane = Math.min(...[0, 1, 2, 3].map(k => Math.abs(a - [.30, .42, .55, .62][k] - .05 * Math.sin((b - .25) / .68 * 12 + k * 2) - ((b - .25) / .68 - .5) * .12 * (k - 1.5)))); if (lane < .022 || Math.sin(a * 21 + b * 9) + R() * 1.3 < .2) continue; g.fillStyle = ['#2c4636', '#38543f', '#223a2e'][i % 3]; g.beginPath(); g.moveTo(x + a * w - 2, y + b * h); g.lineTo(x + a * w + 2, y + b * h); g.lineTo(x + a * w, y + b * h - 7); g.fill(); } g.lineWidth = 3; for (const [col, a, b] of [['#1d7a37', .30, 0], ['#1b4ea0', .42, 1], ['#b3182a', .55, 2], ['#0b0b0c', .62, 3]]) { g.strokeStyle = col; g.beginPath(); for (let i = 0; i <= 20; i++) g.lineTo(x + (a + .05 * Math.sin(i * .6 + b * 2) + (i / 20 - .5) * .12 * (b - 1.5)) * w, y + (.25 + i / 20 * .68) * h); g.stroke(); } g.fillStyle = B; g.fillRect(x, y + h * .9, w, h * .1); g.restore(); }
    for (const [k, col] of [['plain', W], ['dark', B]]) { const [x, y, w, h] = at(k); g.fillStyle = col; g.fillRect(x, y, w, h); }
    shops.forEach((word, i) => {
      const x = i * 160;
      g.fillStyle = '#070911'; g.fillRect(x, 1024, 160, 512);
      g.strokeStyle = g.fillStyle = '#ffffff'; g.lineWidth = 5; g.strokeRect(x + 9, 1033, 142, 494);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 106px "Yu Gothic", Meiryo, sans-serif';
      [...word].forEach((c, j) => g.fillText(c, x + 80, 1052 + (j + .5) * 456 / word.length));
    }); t.needsUpdate = true;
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
 vec3 e = uCam - w.xyz; if (tx.w > 0.){ float d = length(e), want = d*uPxl*.55; if (want > tx.w){ vA = tx.w/want; vec3 o = normalize(N); w.xyz += (o - e*max(dot(o, e), 0.)/(d*d))*(want - tx.w); } } // a bar thinner than a pixel is drawn a pixel wide and lets that much of what is behind it through (after E. Persson, "Phone-wire AA"). It never grows towards the eye: a pole behind a cloth would come through it
 vP = w.xyz; vN = N; vC = color; vR = rm; vT = tx; gl_Position = projectionMatrix*(viewMatrix*w); // in this order. The two matrices multiplied first mix the height above the sea into the depth: 3000 m up it was wrong by centimetres, and by a different amount in every frame
 if (k == 5. || k == 8.) gl_Position.z -= sign(dot(N, e))*3.6e-7*gl_Position.w; } // Print and screens lie a finger's width in front of what carries them, and far away the depth knows no finger's width. So they count as three of its steps nearer, and the print on the back as three further off`;
const BUILT_F = /* glsl */`varying vec3 vP, vN, vC; varying vec4 vT; varying vec2 vR; varying float vA; uniform sampler2D uSigns, uLive, uLiveE, uStore, uUpper, uUrban; uniform float uSnowLoad, uBias, uMs; uniform vec2 uWind; uniform vec3 uRockM;
${MATTER}
float ignB(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }
float nz(vec2 p){ return texture2D(uNoise, p).r; }
float bAo = 1., bLit = 1.; // open sky and sunlight that the small shapes of a scan leave
// A scan laid on a piece. q: metres along the picture and down it, X and Y: those two ways in the world. n: hexagons to a repeat that break it up, or, below 0, how many steps its rows may be shifted by, for walls built in courses. deep: how deep its relief is walked through
Matter skin(int i, vec2 q, vec3 X, vec3 Y, vec3 p1, vec3 p2, vec3 N, vec3 V, float n, float deep){ float s = uMt[i].x; vec2 dx = vec2(dot(p1, X), dot(p1, Y))*s, dy = vec2(dot(p2, X), dot(p2, Y))*s; q *= s; mtLong(q, dx, dy); if (mtLod(dx, dy) > 11.5) return Matter(vec3(1.), .5, vec2(0.), i == ${MT.enamel} ? .35 : .7, 1.);
  if (n < 0.) q.x += floor(hash1(vec2(floor(q.y), float(i)))*-n)/-n; int l = mtSize(i, dx, dy); Matter m;
  #if MT_POM > 0 && !defined(MT_NEED)
  if (deep > .02){ if (n > 0.) q = mtHex(q, n); float h, v = max(dot(V, N), .08); q = mtDeep(i, q, vec3(dot(V, X), dot(V, Y), v), deep, l, h); bLit *= mtShade(i, q, vec3(dot(uSun, X), dot(uSun, Y), dot(uSun, N)), deep, l, h); m = mtRead(i, q, dx, dy, l); } else
  #endif
  if (n > 0.) m = mtFree(i, q, n, dx, dy, l); else m = mtRead(i, q, dx, dy, l); bAo *= m.ao; return m; }
vec3 lean(vec3 N, vec3 X, vec3 Y, Matter m, float k){ return normalize(N + (X*m.n.x - Y*m.n.y)*k); }
// Hot-dip galvanised steel after some winters: zinc turns to a dull grey skin of carbonate that no longer mirrors the sky, crystals as large as a coin show through it, water leaves streaks down it, rust comes from the edges and the welds, and rime grows where the wind blows from
void steel(inout vec3 alb, inout float ro, inout float me, inout vec3 N, inout float sn, float near, vec3 T, vec3 B, float u, float v, float fw, Matter z, vec3 zX, vec3 zY, Matter o){
  vec2 p = vP.xz*vec2(.9, .9) + vP.y*vec2(.37, .71), q = (abs(N.y) > .7 ? vP.xz : vec2(dot(vP.xz, vec2(-N.z, N.x)), vP.y)); float shine = me, big = nz(q*.21 + .3), mid = nz(q*.9), fine = nz(q*4.7), run = nz(vec2(q.x*3.1, q.y*.10 + .4)), sp = 0.;
  if (fw < .012){ vec2 c = q*34., i0 = floor(c), f0 = c - i0; float a = 9., id = 0.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++){ vec2 o = vec2(float(x), float(y)), h = vec2(hash1(i0 + o), hash1(i0 + o + 7.3)); vec2 r = o + h - f0; float d2 = dot(r, r); if (d2 < a){ a = d2; id = h.x; } } sp = (id - .5)*smoothstep(.012, .003, fw); N = normalize(N + (T*sp + B*(fract(id*7.7) - .5)*smoothstep(.012, .003, fw))*.10); }
  float wall = 1. - smoothstep(.5, .9, abs(N.y)), rust = smoothstep(.70, .86, run*.55 + big*.35 + fine*.25)*(.35 + .65*wall); alb = mix(alb, vec3(dot(alb, vec3(.33))), .6)*vec3(1.04, 1., .95)*(.44 + .24*mid + .16*(big - .5) + .22*sp)*mix(1., .80 + .34*run, wall); alb = mix(alb, vec3(.20, .105, .055)*(.7 + .6*fine), rust*.45);
  alb *= mix(vec3(1.), z.c, .8*(1. - rust))*mix(vec3(1.), o.c, rust); N = lean(lean(N, zX, zY, z, .8*(1. - rust)), zX, zY, o, 1.5*rust); fine = mix(fine, z.r, .5);
  me = mix(.30, .16, mid)*shine/.55*(1. - rust); ro = clamp(.60 + .16*(fine - .5) - .5*sp*.2 + .2*rust, .4, .95); vec2 w = uWind; float lw = length(w); w = lw > .05 ? w/lw : vec2(0., 1.); float rime = smoothstep(.30, .85, -dot(N.xz, w)*.75 + (fine - .5)*.9 + (mid - .5)*.7)*(smoothstep(.80, 1., uSnowLoad)*.35 + .65*uWx.x)*wall; sn = max(sn, rime*.62); }
void main(){ int k = int(vT.x + .5); vec3 V = normalize(uCam - vP), N = normalize(vN); float face = dot(N, V); if (face < 0.) N = -N; float n = nz(vP.xz*.35 + vP.y*.2), al = vA, d = distance(uCam, vP), near = smoothstep(26., 5., d), ro = clamp(vR.x + (n - .5)*.16, .08, 1.), me = vR.y, sn = 0., wrap = 0., thru = 0.; vec3 alb = vC*(.86 + .28*n), glow = vec3(0.);
  vec3 p1 = dFdx(vP), p2 = dFdy(vP); vec2 u1 = dFdx(vT.yz), u2 = dFdy(vT.yz); vec3 T = cross(p2, N)*u1.x + cross(N, p1)*u2.x, B = cross(p2, N)*u1.y + cross(N, p1)*u2.y; T = dot(T, T) > 1e-16 ? normalize(T) : vec3(0.); B = dot(B, B) > 1e-16 ? normalize(B) : vec3(0.); float u = vT.y, v = vT.z, fw = max(length(u1), length(u2)); // T runs along the piece, B across
  // Which scan a piece is made of and how it is laid on. All of them are read in one place: with a call of its own in every branch the driver needed six times as long to build this shader
  float walk = smoothstep(1., .35, d*uMtK.z), sh = 1.7, sd = 0.; /* walk: how much of the relief is still walked through at this distance */ int si = -1; vec2 sq = vec2(u, v); vec3 sX = T, sY = B; bool rusty = false; float h1 = 0., h2 = 0.;
  if (k == 3 || k == 12){ bool lac = dot(vC, vec3(.333)) > .36; /* painted white: then it is the paint that one sees, not the grain */ si = lac ? ${MT.painted} : k == 3 ? ${MT.wood} : ${MT.timber}; sh = lac ? 0. : 1.3; sd = lac ? 0. : walk; }
  else if (k == 1){ si = ${MT.enamel}; rusty = true; }
  else if (k == 4){ si = ${MT.timber}; sh = 1.3; sd = walk*.6; }
  else if (k == 15){ si = ${MT.wood}; sh = 1.3; }
  else if (k == 16){ si = ${MT.bark}; sq = vec2(v, u); sX = B; sY = T; sh = 1.3; sd = walk; }
  else if (k == 17){ bool slab = abs(uRockM.y - ${MT.strata}.) < .5 && abs(uRockM.x - ${MT.basalt}.) < .5; /* where the mountain splits into slates, walls are piled up from them */ float z = slab ? .7 : .62; si = slab ? ${MT.stone} : ${MT.granite}; sq = vec2(u, -v)*z; sX = T*z; sY = -B*z; sh = -9.; sd = walk; }
  else if (k == 18){ float r = v/.25, ri = floor(r), ci = floor(u/.16 + ri*2.37 + .8*sin(ri*7.1)); h1 = hash1(vec2(ci, ri)); h2 = hash1(vec2(ri, ci) + 9.); si = ${MT.wood}; sq = vec2(v + h1*7.3, u + h2*5.1); sX = B; sY = T; sh = 0.; }
  else if (k == 19){ h1 = hash1(vec2(floor(u/.30), 3.)); si = ${MT.painted}; sq = vec2(v + h1*3.7, u + h1*1.9); sX = B; sY = T; sh = 0.; }
  else if (k == 20){ float bi = floor(v/.235); h1 = hash1(vec2(bi, floor(u/3.7 + bi*.37))); si = ${MT.painted}; sq = vec2(u + h1*3.7, v + h1*1.9); sh = 0.; }
  else if (k == 33){ si = ${MT.plaster}; sq = vec2(u, -v); sY = -B; sd = walk; }
  else if (k == 30 || k == 31 || k == 11 && me > .3){ bool flatly = k == 31 || abs(N.y) > .7; sX = flatly ? vec3(1., 0., 0.) : normalize(vec3(-N.z, 0., N.x)); sY = flatly ? vec3(0., 0., 1.) : vec3(0., -1., 0.); sq = vec2(dot(vP, sX), dot(vP, sY)); // laid out over the town, not over the piece
    if (k == 11){ si = ${MT.zinc}; rusty = true; } else if (k == 31){ si = ${MT.asphalt}; sd = walk; } else if (vR.y > .5){ si = vR.x > .5 ? ${MT.concrete} : ${MT.brick}; if (vR.x < .5){ sh = -5.; sd = walk; } } else if (vR.x > .5){ si = ${MT.cobble}; sh = -7.; sd = walk; }
    else { vec2 b = sq/vec2(.926, .463); float row = floor(b.y); b.x += .5*mod(row, 2.); vec2 id = vec2(floor(b.x), row); h1 = hash1(id); h2 = hash1(id + 5.3); float turned = h2 > .5 ? 1. : -1.; si = ${MT.boulder}; sq = (sq*turned + id.yx*1.37)*1.6; sX *= turned*1.6; sY *= turned*1.6; } } // sawn blocks in courses, each from another part of the quarry
  Matter m = Matter(vec3(1.), .5, vec2(0.), .7, 1.), o = m; if (si >= 0) m = skin(si, sq, sX, sY, p1, p2, N, V, sh, sd); if (rusty) o = skin(${MT.rust}, sq, sX, sY, p1, p2, N, V, 1.7, 0.);
  if (k == 1){ // painted steel that people slide on: the paint is gone on top, scratches run along it, and the sections are welded together
    float s = nz(vec2(u*.055, v*3.1)), s2 = nz(vec2(u*.17, v*11.)), big = nz(vec2(u*.11 + .3, .5)), wear = smoothstep(.42, .86, N.y + (s - .5)*.9 + (big - .5)*.7 + (s2 - .5)*.35), q = abs(fract(u/3. + .37) - .5)*3., bead = smoothstep(.013, .004, q)*step(fw, .03), heat = smoothstep(.07, .0, q); vec3 st = vec3(.56, .56, .57)*(.80 + .36*s2);
    alb = mix(alb*(.75 + .5*s2), st, wear); alb = mix(alb, vec3(.24, .20, .17)*(.7 + .6*s2), heat*.55); alb = mix(alb, vec3(.21, .095, .045), smoothstep(.70, .84, nz(vec2(u*1.9, v*3.7)) + (1. - wear)*.08 - .14*N.y)*.6*(1. - wear)); bAo = 1.; float bare = (1. - m.ao)*(1. - wear); alb = mix(alb*mix(1., m.c.g, .25), mix(st, vec3(.21, .095, .045)*o.c, smoothstep(.35, .75, s2)), bare); N = lean(N, T, B, m, .9*(1. - wear)); me = mix(vR.y, 1., max(wear, bare*.6)*(1. - heat*.4)); ro = mix(mix(.42, m.r, .5), .24 + .22*s2, wear); N = normalize(N + near*(B*((s2 - .5)*.55*wear + (n - .5)*.05) + T*bead*sign(fract(u/3. + .37) - .5)*.8)); sn = (1. - wear)*smoothstep(.56, .74, nz(vec2(u*.47, v*1.3))*.6 + s2*.4)*smoothstep(-.6, .2, N.y)*.55*sat(uSnowLoad); } // rime where no board rubs it off
  else if (k == 2){ // the plastic top of a box: scratched along its length, scuffed pale, screwed down in sheets
    float s = nz(vec2(u*.05, v*2.3)), s2 = nz(vec2(u*.21, v*9.)), big = nz(vec2(u*.07, v*.23 + .2)), scr = smoothstep(.56, .74, nz(vec2(u*.13 + s*.3, v*17.))), scuff = smoothstep(.40, .75, big + (s - .5)*.6 + (n - .5)*.5); alb = vC*(.9 + .2*n); float l = dot(alb, vec3(.33)); alb = mix(alb, mix(vec3(l), vec3(.78), l < .5 ? .30 : .0), scuff*.26 + scr*.24); alb *= 1. - .35*smoothstep(.70, .82, s)*(1. - scuff); ro = mix(.26, .55, sat(scuff*.7 + scr*.5)); N = normalize(N + near*B*(s2 - .5)*.35); me = 0.; float edge = vR.y > .05 ? min(v, vR.y - v) : .2, frost = smoothstep(.50, .78, scuff*.35 + big*.30 + s*.35); alb = mix(alb, vec3(.80, .82, .84), frost*.30*sat(uSnowLoad)); // snow ground into the scratches
    vec2 sc = vec2((abs(fract(u/.40) - .5))*.40, edge - .055); float r = length(sc); alb = mix(alb, vec3(.33, .33, .34)*(.6 + .8*s2), smoothstep(.0085, .0065, r)*smoothstep(.012, .003, fw)); sn = smoothstep(.055, .012, edge + (n + s2 - 1.)*.05)*.55*sat(uSnowLoad); float j = abs(fract(u/2.4) - .5)*2.4; alb *= 1. - .75*smoothstep(max(.004, fw), .0, j)*smoothstep(.03, .004, fw); }
  else if (k == 3 || k == 12){ // sawn timber: long grain, a different tone for every plank, grey where the weather has been at it
    float g1 = nz(vec2(u*.10, v*1.7)), g2 = nz(vec2(u*.33, v*7.)); m.c = mix(vec3(1.), m.c, si == ${MT.painted} ? .45 : .8); alb = vC*(.72 + .35*g2 + .25*(n - .5)); alb = mix(alb, vec3(dot(alb, vec3(.36)))*1.15, .28 + .3*g1)*m.c; ro = mix(.82, m.r, .7); N = lean(N, T, B, m, 1.); if (k == 3){ float w = smoothstep(.35, .7, N.y + (g1 - .5)); alb = mix(alb, alb*1.25 + .03, w); ro = mix(ro, .5, w); } }
  else if (k == 4){ // a peeled trunk, polished along the top by boards
    float g1 = nz(vec2(u*.08, v*1.1)), g2 = nz(vec2(u*.30, v*5.)), top = smoothstep(.30, .85, N.y + (g1 - .5)*.8), crack = smoothstep(.62, .70, nz(vec2(u*.045 + .6, v*3.7))); vec3 bare = vec3(.40, .275, .165)*(.65 + .6*g2), brk = vec3(.085, .062, .048)*(.5 + 1.1*g2); alb = mix(brk, bare, smoothstep(.12, .5, N.y*.7 + (g1 - .42)*2.2)); alb = mix(alb, vec3(.46, .34, .22)*(.8 + .35*g2), top*.8)*(1. - .7*crack); ro = mix(.9, .42, top); alb *= mix(vec3(1.), m.c, .85); N = normalize(N + near*(B*(g2 - .5)*mix(1.3, .35, top))); N = lean(N, T, B, m, mix(1., .45, top)); }
  else if (k == 5){ // print. On cloth (rough) it hangs in folds between its ties, on a panel the ink is knocked off here and there
    alb = texture2D(uSigns, vT.yz).rgb*vC; me = 0.; ro = vR.x; float c = nz(vP.xz*.9 + vP.y*.7), x = dot(vP, T), y = vP.y, cloth = step(.755, vR.x);
    vec2 a = texture2D(uNoise, vec2(x*.47 + y*.05, y*.10)).gb - .5, b = texture2D(uNoise, vec2(x*.19 + y*.24, y*.21 - x*.13)).gb - .5; vec3 up = cross(N, T); float fold = (a.x*1.5 + b.x*.9)*cloth;
    N = normalize(N + T*fold + up*(a.y*.25 + b.y*.7)*cloth + (c - .5)*.10*(1. - cloth)); wrap = .10*cloth; thru = .10*cloth; alb *= 1. - .16*abs(fold) - .10*cloth*c;
    float chip = smoothstep(.66, .74, nz(vec2(x*.9, y*2.3))*.6 + nz(vec2(x*3.7, y*5.3))*.4)*(1. - cloth); alb = mix(alb, vec3(.42, .42, .41), chip*.55); alb = mix(alb, vec3(dot(alb, vec3(.33)))*.9 + .035, .22 + .20*c); // the sun has bleached it
    if (vR.y > 0.){ float e = vR.y - .015 - .15*texture2D(uNoise, vec2(x*.045 + .2, .37)).r - (nz(vec2(x*.8, y*1.1)) - .5)*.05; sn = smoothstep(.022 + fw, -.006, e)*sat(uSnowLoad)*.92; } } // snow blown against the foot
  else if (k == 6){ alb = texture2D(uSigns, vT.yz).rgb; me = 0.; ro = .85; wrap = .12; thru = .42; vec2 a = texture2D(uNoise, vT.yz*vec2(2.3, 1.1)).gb - .5, b = texture2D(uNoise, vT.yz*vec2(7.1, 9.7) + .3).gb - .5; N = normalize(N + near*(T*(a.x*.8 + b.x*.4) + B*(a.y*.5 + b.y*.4))); alb = alb*(1. - .22*abs(a.x)) + .012; }
  else if (k == 7){ // safety net: knotted cord in diamonds. Once the cords are thinner than a pixel it is an even veil that covers just as much of what is behind it, and more of it seen along its length, because cords are round
    const float W = .074; vec2 q = vec2(u + v, u - v)/.085; q += (vec2(nz(vec2(u*.31, v*.27)), nz(vec2(u*.29 + .4, v*.33))) - .5)*.9*near; vec2 w = max(fwidth(vec2(u + v, u - v)/.085), 1e-4), a = .5 - abs(fract(q) - .5), l = (sat((W - a)/w + .5) - sat((-W - a)/w + .5))*step(a, W + w); vec2 e = min(l, 1.);
    float knot = smoothstep(.27 + .5*w.x, .19, length(a)), cord = max(max(e.x, e.y), knot), thick = min(W*2./max(abs(face), .30), .46), veil = 1. - (1. - thick)*(1. - thick), far = smoothstep(.22, .60, max(w.x, w.y)); al = mix(cord, veil, far); vec2 tw = e*(1. - far)*near;
    N = normalize(N + (T*(e.x*sign(fract(q.x) - .5) + e.y*sign(fract(q.y) - .5)) + B*(e.x*sign(fract(q.x) - .5) - e.y*sign(fract(q.y) - .5)))*.45*near*(1. - far)); alb = vC*mix(.92, .62 + .5*nz(vec2(u*1.7, v*1.9)) + .25*knot, (1. - far)*near); ro = .75; wrap = .22; thru = .25; sn = knot*smoothstep(.2, .7, uWx.x)*.6; }
  else if (k == 8){ // LED wall: shows what the cameras see. Between the lamps it is black
    vec3 c = texture(uLive, vT.yz, -.5).rgb; float lum = texture2D(uLiveE, vec2(.5)).r; float day = sat((uSunCol.r/max(uSunCol.b, 1e-4) - .8)*4.); c *= .335*(1. + .35*day)/(pow(max(lum, .001), .9) + .16)*exp2(uBias); /* by day the meter holds back for the snow: the wall makes up for it, here and in the light it gives */ c = 1. - exp(-c*1.15); c = max(mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.25), 0.); vec2 g = vT.yz*vC.xy*50.; float f = max(length(dFdx(g)), length(dFdy(g))); vec2 z = abs(fract(g) - .5); float dot_ = smoothstep(.40, .28, max(z.x, z.y))*1.9; glow = c*c*1.55*(1. + 2.2*day)*mix(dot_, 1., smoothstep(.25, .8, f)); alb = vec3(.012); ro = .5; }
  else if (k == 9){ alb = vec3(.012, .015, .017); ro = .05; }
  else if (k == 10){ float s = step(.5, fract(vT.y*1.4)); alb = vC*(.92 + .16*n); if (vC.b < .02 && vC.r > .5) alb = mix(alb, alb, s); wrap = .1; }
  else if (k == 14){ vec2 q = vec2(u/.12, v/.035), w = max(fwidth(q), 1e-4); vec2 a = smoothstep(.5 - .09 - w*.75, vec2(.5 - .09) + w*.25, abs(fract(q) - .5)); al = mix(max(a.x, a.y), .42, smoothstep(.4, 1., max(w.x, w.y))); }
  else if (k == 15){ float a = nz(vec2(u*.35, v*1.3)), rg = .5 + .5*sin(v*210. + a*9.), cr = smoothstep(.78, .86, nz(vec2(u*1.1, .3)))*smoothstep(.02, .09, v); alb = vC*(.62 + .30*rg + .35*(a - .3))*(1. - .6*cr); ro = .8; alb *= mix(vec3(1.), m.c, .5); N = lean(N, T, B, m, .7); } // rings in the cut end of a trunk
  else if (k == 16){ float g1 = nz(vec2(u*.35, v*1.3)), g2 = nz(vec2(u*.8, v*4.1)); alb = vC*(.72 + .4*g2)*(.8 + .4*g1)*m.c; ro = mix(.95, m.r, .5); N = lean(N, B, T, m, 1.2); }
  else if (k == 17){ // stones laid in mortar, as the masons of the place had them: slabs where the rock splits into slabs (uRockM), blocks fitted into each other where it does not. Snow stays on their shoulders
    float tone = nz(vec2(u, v)*.17), q = smoothstep(.42, .06, fw); N = lean(N, T, -B, m, 1.25); alb = vC*(.82 + .36*tone)*m.c; ro = mix(.93, m.r, .6); sn = smoothstep(.16, .42, m.n.y + (tone - .5)*.3)*sat(uSnowLoad*1.15)*q*.85*step(.2, abs(B.y))*smoothstep(.35, .55, m.h); }
  else if (k == 18){ // split cedar in courses: a shadow under every butt, no two the same grey, and a crust of snow where the wind has left one
    float r = v/.25, ri = floor(r), rf = r - ri, c = u/.16 + ri*2.37 + .8*sin(ri*7.1), cf = fract(c), h = h1, q = smoothstep(.17, .035, fw), g = nz(vec2(c*.9, v*.23)); alb = vC*mix(1., (.55 + .75*h)*(.72 + .56*g), q); alb = mix(alb, alb*vec3(1.25, 1.02, .80), step(.78, h2)*.5*q); alb *= mix(vec3(1.), m.c, q); N = lean(N, B, T, m, 1.1*q); alb *= mix(.90, mix(1., .30, smoothstep(.80 + .1*h2, .97, rf))*mix(1., .45, smoothstep(.07, .0, min(cf, 1. - cf))), q); ro = .92; N = normalize(N + q*(B*mix(.30, -.12, smoothstep(.0, .12, rf)) + T*(h - .5)*.22)); sn = smoothstep(.40, .66, nz(vec2(u*.11, v*.16))*.72 + .20*(1. - rf) + (g - .5)*.35 + (uSnowLoad - .75)*.5 + (N.y - .6)*.3)*step(-.1, N.y); }
  else if (k == 19){ // boards that stand up, with a batten over every joint, paint that has seen ninety winters
    float x = u/.30, bi = floor(x), bf = x - bi, h = h1, q = smoothstep(.11, .02, fw), on = smoothstep(.0, .02, bf)*smoothstep(.20, .18, bf), st = nz(vec2(u*1.9, v*.10)), g = nz(vec2(u*5.1, v*.6)); alb = vC*(.80 + .22*h)*(.78 + .40*st)*m.c; alb = mix(alb, vec3(.30, .27, .23)*(.6 + .8*g)*m.c, smoothstep(.60, .78, st*.6 + g*.4)*.45); alb *= 1. - q*.55*smoothstep(.30, .20, bf)*step(.20, bf); ro = mix(.8, m.r, .6); N = lean(N, B, T, m, 1.); N = normalize(N + q*T*(smoothstep(.17, .19, bf)*step(bf, .215) - smoothstep(.03, .0, bf))*.9 + near*T*(g - .5)*.3); }
  else if (k == 20){ // boards that lie down, each lapping over the one below
    float x = v/.235, bi = floor(x), bf = x - bi, h = h1, q = smoothstep(.14, .025, fw), st = nz(vec2(u*.21, v*1.3)), g = nz(vec2(u*.7, v*6.)); alb = vC*(.84 + .20*h)*(.80 + .36*st)*m.c; alb = mix(alb, vec3(.30, .27, .23)*(.6 + .8*g)*m.c, smoothstep(.62, .80, st*.5 + g*.5)*.4); alb *= 1. - q*.62*smoothstep(.86, .97, bf); ro = mix(.8, m.r, .6); N = lean(N, T, B, m, 1.); N = normalize(N + q*B*mix(-.55, .10, smoothstep(.0, .10, bf))); }
  else if (k == 21){ // a window: bars, panes that each lean a little their own way, lamps behind them, snow blown into the lower corners
    vec2 q = vec2(u, v), w = max(fwidth(q), 1e-4), a = abs(fract(q + .5) - .5), l = smoothstep(vec2(.055) + w*.8, max(vec2(.055) - w*.4, 0.), a); float bar = max(l.x, l.y), h = hash1(floor(q)), h2 = hash1(floor(q) + 5.); vec3 G = normalize(N + (T*(h - .5) + B*(h2 - .5))*.05), R = reflect(-V, G); float nv = max(dot(G, V), 0.), f = .07 + .93*pow(1. - nv, 5.); vec3 sky = R.y > .02 ? skyLod(R, 3.) : ambient(vP, R, 1.)*.8; glow = (sky*f + vec3(1., .56, .22)*vC.x*.030*(.5 + .8*h))*(1. - bar); alb = mix(vec3(.016, .017, .018), vec3(vC.y)*(.85 + .3*n), bar); ro = mix(.9, .7, bar); me = 0.; sn = smoothstep(.55, .12, v + (nz(vec2(u*.9, v*.9) + vP.xz) - .5)*1.3)*sat(uSnowLoad*1.2)*.9; }
  else if (k == 22){ ro = .10; wrap = .35; thru = .55; alb = vC*(.9 + .2*n); }
  else if (k == 28){ // translucent mineral bands seen through a polished outer facet
    vec3 ray = refract(-V,N,.73);
    vec3 inner = vP + ray*3.;
    vec2 uv = vec2(inner.x+inner.z*.68, inner.y + inner.x*.27 - inner.z*.18);
    float mist = nz(uv*.012), band = uv.y*.18 + mist*.72;
    float seam = abs(fract(band)-.5), rim = pow(1.-sat(dot(N,V)),3.);
    float vein = (1.-smoothstep(.01,.085,seam))*(1.-smoothstep(.05,.38,fwidth(band)));
    alb = mix(vC*.46,vC.brg*.26+vC*.68,mist);
    alb += vec3(.18,.24,.31)*vein;
    vec3 sky = skyLod(reflect(-V,N),2.);
    glow = sky*(.05+.48*rim) + vC*(.04+.11*mist+.14*vein)*uStreet.y;
    ro = .15+.09*mist; me = .13; wrap = .24; thru = .24;
  }
  else if (k == 32){ // the wall of a house seen from afar (homes.js): bays along it, storeys up it, a window in each, the ground floor in plaster or stone
    vec2 q = vec2(u, v), w = clamp(fwidth(q), 1e-4, .5), a = abs(fract(q) - vec2(.5, .55)), l = smoothstep(vec2(.20, .225) + w*.7, max(vec2(.20, .225) - w*.7, 0.), a), m = smoothstep(vec2(.25, .27) + w*.7, max(vec2(.25, .27) - w*.7, 0.), a); float up = step(0., v), pane = l.x*l.y*up, h = hash1(floor(q)), nv = max(dot(N, V), 0.);
    vec3 foot = vR.y > .7 ? vec3(.20, .183, .165) : vR.y < .3 ? vec3(.63, .61, .55) : vec3(.36, .355, .34); alb = mix(foot, vC, smoothstep(vR.x - w.y*.5 - .01, vR.x + w.y*.5 + .01, v))*(.86 + .28*nz(vec2(u, v)*.7)); alb = mix(alb, vec3(.10, .08, .065), max(0., m.x*m.y*up - pane)*.8); alb = mix(alb, vec3(.016, .017, .018), pane); vec3 R = reflect(-V, N); glow = pane*(skyLod(vec3(R.x, abs(R.y) + .05, R.z), 4.)*(.07 + .93*pow(1. - nv, 5.)) + vec3(1., .56, .22)*.030*(.5 + .8*h)); ro = mix(.85, .3, pane); me = 0.; }
  else if (k == 33){ float a = nz(vec2(u, v)*.11), b = nz(vec2(u, v)*.9), c = nz(vec2(u*.9, v*.05)); alb = vC*(.84 + .16*a + .12*b)*mix(1., .86 + .2*c, smoothstep(.45, .8, a)); ro = .92; N = normalize(N + near*(T*(b - .5) + B*(nz(vec2(v, u)*1.3) - .5))*.18); alb *= m.c; N = lean(N, T, -B, m, 1.); ro = mix(ro, m.r, .5); } // lime plaster on a house wall: trowelled by hand, and rain has run down it
  else if (k == 23){ // Facades use one quad per wall. Keep the mullions in screen space as the windows recede.
    vec2 grid = vT.yz, aa = min(vec2(.25), fwidth(grid)*.6 + .002), q = abs(fract(grid) - .5);
    vec2 width = vec2(vR.x, .32), pane = 1. - smoothstep(width - aa, width + aa, q);
    float mullion = smoothstep(.015 - aa.x, .015 + aa.x, q.x), glass = pane.x*pane.y*(.4 + .6*mullion);
    float h = hash1(floor(grid) + floor(vP.xz*.05)*7.), on = step(.53, h);
    vec3 lamp = mix(vec3(1., .53, .21), vec3(.47, .76, 1.), smoothstep(.8, .95, h)*vR.y);
    if (vR.y < .5 && vR.x > .25 && d < 65.) {
      vec2 brick = vec2(dot(vP.xz, vec2(1.)) * 3., vP.y * 8.);
      brick.x += mod(floor(brick.y), 2.) * .5;
      vec2 seam = abs(fract(brick)-.5);
      alb *= .84+.32*hash1(floor(brick));
      alb = mix(alb, vec3(.32,.28,.24), smoothstep(.43,.49,max(seam.x,seam.y)) * smoothstep(55.,12.,d));
    }
    alb = mix(alb, vec3(.025, .047, .075), glass);
    glow = glass*(skyLod(reflect(-V, N), 4.)*.18 + lamp*on*(.12 + .54*h)*(.75 + .25*fract(grid.y)));
    ro = mix(.83, .2, glass); me = 0.;
  }
  else if (k == 26) {
    vec3 shop = textureGrad(uStore, vT.yz, u1, u2).rgb;
    float pane = smoothstep(.02,.24,shop.r), fresnel = pow(1.-sat(dot(N,V)),4.);
    alb = shop*.55;
    vec3 reflection = skyLod(reflect(-V,N),3.)*(uSpotN > .5 ? .28 : 1.);
    float bay = hash1(floor(vP.xz*.14 + 3.1));
    float shopLit = uSpotN > .5 ? mix(.09, .42, step(.46, bay)) : mix(.72,.94,uStreet.y);
    glow = shop*shopLit*vC + reflection*(.035+.23*fresnel)*pane;
    ro = mix(.48,.18,pane); me = 0.;
  }
  else if (k == 27) {
    // The four upper-storey materials repeat on whole bays, even on a short return wall.
    vec2 tile = vT.yz/vec2(4.,3.);
    vec2 tex = vR*.5 + .005 + fract(tile)*.49;
    vec3 wall = textureGrad(uUpper,tex,u1/vec2(8.,6.),u2/vec2(8.,6.)).rgb;
    float frame = smoothstep(.04,.25,wall.r);
    if (vR.x > .5 && vR.y < .5 && wall.r > wall.g*1.65)
      wall = mix(wall, vC*wall.r*3.,.91);
    alb = wall*1.32;
    float lum = dot(wall, vec3(.299, .587, .114));
    float inside = smoothstep(.05,.24,wall.r-wall.b) * smoothstep(.24, .05, lum);
    float lamp = hash1(floor(vT.yz) + floor(vP.xz*.031)*9.);
    glow = wall*inside*step(.64, lamp)*mix(.08, .48, uStreet.y);
    ro = mix(.24,.79,frame); me = 0.;
  }
  else if (k == 29) {
    // Regional architectural facade atlas (SoCal school, Art Deco/civic limestone, Barcelona Raval, Old Quebec/Nordic stone).
    vec2 tile = vT.yz/vec2(3.,3.);
    vec2 tex = vR*.5 + .006 + fract(tile)*.488;
    vec3 wall = textureGrad(uUrban, tex, u1/vec2(6.,6.), u2/vec2(6.,6.)).rgb;
    float lum = dot(wall, vec3(.299, .587, .114));
    float chroma = max(wall.r, max(wall.g, wall.b)) - min(wall.r, min(wall.g, wall.b));
    // Strictly isolate dark neutral glass panes so tan/ochre/brick exterior walls NEVER glow at night!
    float darkGlass = (1. - smoothstep(.045, .135, lum)) * smoothstep(.11, .025, chroma);
    float lamp = hash1(floor(vT.yz) + floor(vP.xz*.037)*11.);
    vec3 tint = mix(vec3(1.), vC*1.22, .40);
    alb = wall * tint * 1.08;
    // Crisp architectural relief from texture luminance gradient
    float gx = dFdx(lum), gy = dFdy(lum);
    N = normalize(N - (T*gx + B*gy)*near*2.0*(1. - darkGlass*.8));
    vec3 refl = skyLod(reflect(-V, N), 3.)*(.04 + .22*pow(1. - sat(dot(N, V)), 4.))*(uSpotN > .5 ? .25 : 1.);
    float winLit = step(.76, lamp) * (.45 + .55*fract(lamp * 7.3));
    glow = darkGlass*(refl + vec3(1., .64, .28)*winLit*.30*uStreet.y);
    ro = mix(.82, .16, darkGlass); me = 0.;
  }
  else if (k == 30) {
    // Keep courses level across adjacent faces, even on narrow piers
    // where the automatic long axis of the quad points vertically.
    bool horizontal = abs(N.y) > .7;
    bool conc = vR.x > .5 && vR.y > .5, brick = vR.x < .5 && vR.y > .5;
    bool cobble = vR.x > .5 && vR.y < .5, gran = vR.x < .5 && vR.y < .5;
    vec2 plane = horizontal ? vP.xz : vec2(dot(vP.xz, normalize(vec2(-N.z, N.x))), vP.y);
    vec3 X = horizontal ? vec3(1., 0., 0.) : normalize(vec3(-N.z, 0., N.x)), Y = horizontal ? vec3(0., 0., 1.) : vec3(0., -1., 0.); vec2 q = vec2(dot(vP, X), dot(vP, Y));
    vec3 matC; // what each of them is on the whole. The scan only says how a spot differs from that
    if (brick){ matC = vec3(.212, .115, .083)*m.c; }
    else if (cobble){ matC = vec3(.142, .143, .133)*m.c; }
    else if (gran){ // sawn blocks in courses, each from another part of the quarry: the joints are worked out, not photographed, so they stay sharp however near you come
      vec2 b = q/vec2(.926, .463); b.x += .5*mod(floor(b.y), 2.); vec2 f = (.5 - abs(fract(b) - .5))*vec2(.926, .463); float h = h1, e = min(f.x, f.y), w = max(fw*.7, d*.0006), j = smoothstep(.004 + w, max(.004 - w, 0.), e)*sat(.008/max(w, .004)), turned = h2 > .5 ? 1. : -1.;
      m.n *= .35*turned; m.ao = mix(m.ao, 1., .5); matC = vec3(.452, .422, .365)*mix(.86, 1.14, h)*mix(vec3(.97, 1., 1.04), vec3(1.04, 1., .95), h2)*mix(vec3(1.), m.c, .45)*(1. - .62*j); N = normalize(N + (f.x < f.y ? X*sign(fract(b.x) - .5) : Y*sign(fract(b.y) - .5))*smoothstep(.012, .004, e)*smoothstep(.01, .002, w)*.5); }
    else { // poured concrete: the boards of the form are in the scan, its panels and the holes of its ties are worked out
      matC = vec3(.445, .439, .403)*m.c; if (!horizontal){ vec2 b = q/.9615, f = abs(fract(b) - .5)*.9615, a = .5 - abs(fract(b*.5) - .5); float w = max(d*.0006, .0005), r = length(f), hole = smoothstep(.022 + w, .022 - w, r), rim = smoothstep(.034 + w, .026, r) - hole, j = smoothstep(.005 + w, max(.005 - w, 0.), min(a.x, a.y)*1.923)*sat(.01/max(w, .005)); matC *= 1. - .55*hole - .10*rim - .45*j; } }
    N = lean(N, X, Y, m, 1.);
    float flatSurf = smoothstep(.65, .92, N.y);
    // Broom-finished paving has aggregate and brush streaks, no form ties.
    if (conc && horizontal) {
      float brush = nz(plane*vec2(.27, 5.2)) - .5;
      matC = vec3(.48,.465,.44) * (.82 + .34*n + .12*brush) + .22*(clamp(matC,.32,.64) - .48);
    }
    float macro = nz(vP.xz*.045 + .2)*.65 + nz(vP.xz*.16 + vP.y*.12)*.35;
    float grit = nz(vP.xz*3.6 + vP.y*3.2) - .5;
    float damp = smoothstep(.42, .78, nz(vP.xz*.09 + 1.7)*.7 + nz(vP.xz*.31)*.3) * flatSurf;
    alb = matC * vC * (.78 + .32*macro + .14*grit) * mix(1., .68, damp*.55);
    if (conc && flatSurf > .3) {
      vec2 j = abs(fract(vP.xz / 3.2) - .5);
      float seam = (1. - smoothstep(.0006, .0024 + min(.004, fw*.08), min(j.x, j.y))) * (1. - smoothstep(8., 46., d));
      alb *= 1. - seam * .34;
    }
    float lum = dot(matC, vec3(.299, .587, .114));
    ro = cobble ? mix(.63, .38, smoothstep(.10, .35, lum)) : gran ? mix(.6, .34, lum) : mix(.84, .50, lum); ro = clamp(ro + (m.r - .7)*.6, .2, .95);
    ro = mix(ro, .23, damp * .65);
    me = 0.;
    // Subtle windblown winter snow & slush dusting along edges without hiding the stone/concrete texture
    float frost = flatSurf * smoothstep(.58, .90, nz(vP.xz*.19 + .4)*.62 + nz(vP.xz*.63)*.38 + (uSnowLoad - .60)*.30);
    sn = frost * (cobble ? .26 : .34);
  }
  else if (k == 31) {
    // Wet aggregate, including patches of tar too smooth to hold snow.
    float wet = smoothstep(.35,.69,nz(vP.xz*.038)*.72 + n*.28);
    float chips = nz(vP.xz*5.1) - .5;
    alb = vC * (.14 + .11*chips + .045*n) * (1. - .42*wet);
    ro = mix(.81,.30,wet) + chips*.12;
    N = normalize(N + near*.16*(T*chips + B*(n - .5)));
    alb *= m.c; N = lean(N, vec3(1., 0., 0.), vec3(0., 0., 1.), m, 1. - .6*wet); ro = clamp(ro + (m.r - .8)*.5, .2, .95);
    me = 0.;
  }
  else if (k == 24 || k == 25){
    // Use the UV derivatives from before the material branches. At distance,
    // fade fine strokes into the average light of one panel, never neighbouring
    // words on the atlas. The panel itself stays luminous at grazing angles.
    vec3 ink = vec3(1.);
    if (k == 25) {
      float footprint = max(length(u1*vec2(2048.,1536.)),length(u2*vec2(2048.,1536.)));
      ink = textureGrad(uSigns,vT.yz,u1*1.2,u2*1.2).rgb;
      ink = mix(ink,vec3(.22),smoothstep(15.,52.,footprint));
    }
    alb = vC*ink*.32; glow = vC*(ink*2.55 + (k==25 ? .18 : .055)); me = 0.; ro = .68;
  }
  if (k == 11 || k == 12 || k == 16 || k == 19 || k == 20){ sn = smoothstep(.74, .93, N.y + (n - .5)*.42 + (uSnowLoad - .75)*.35); if (k == 11){ float g = nz(vec2(u*.4, v*2.)); alb *= .82 + .36*g; ro = clamp(ro + (g - .5)*.25, .1, 1.); if (me > .3){ steel(alb, ro, me, N, sn, near, T, B, u, v, max(fw, d*.0012), m, sX, sY, o); } } }
  if (k == 13) sn = 1.; else if (k != 7 && k != 8 && k != 14 && k != 21 && k != 22 && k != 28 && k != 30){ bool ridden = k == 1 || k == 2; float co = ridden ? uWx.x*.8 : max(uWx.x, smoothstep(.68, .84, uSnowLoad)); if (co > .01) sn = max(sn, co*smoothstep(.62, .88, N.y + (n - .5)*.5)); } // what has fallen lies on everything that is flat enough: signs, seats, barriers, and rails until somebody comes along
  #ifndef MIP
  if (al < .25 && uMs > .5){ if (al*4. <= ignB(gl_FragCoord.xy)) discard; al = .26; } // less than one of the four samples: some of the pixels get one, the rest none
  if (al < .99){ if (uMs < .5 || al < .02){ if (al <= ignB(gl_FragCoord.xy)) discard; al = 1.; } }
  #endif
  #ifndef MT_NEED
  float sv = sunVis(vP, N); vec3 am = ambient(vP, N, sv); vec3 c; if (k != 13) { c = lit(vP, N, V, alb*(1. - me), ro, mix(vec3(.04), k == 0 ? vC : alb, me), bAo, sv*bLit*mix(1., mtMicro(bAo, dot(N, uSun)), .8*smoothstep(60., 15., d)), am, wrap); if (thru > 0.) c += alb*uSunCol*sv*sat(-dot(N, uSun))*thru/PI; c += glow; }
  if (sn > .003){ float a = nz(vP.xz*.9), b = nz(vP.xz*2.7 + vP.y); vec3 S = normalize(N + vec3(a - .5, 0., b - .5)*.35); c = mix(c, snowLit(vP, S, N, V, d, sv, am, 1., .6, vec3(1.)), sn); }
  gl_FragColor = vec4(applyFog(c, vP), al);
  #endif
}`;
const uStore = { value: null }, uUpper = { value: null }, uUrban = { value: null };
export async function loadStreets() {
  if (uStore.value && uUpper.value && uUrban.value) return;
  const load = async (uniform, name) => {
    if (uniform.value) return;
    const map = await new THREE.TextureLoader().loadAsync('./assets/img/' + name + '.webp');
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    uniform.value = map;
  };
  await Promise.all([load(uStore,'storefronts'), load(uUpper,'upper-floors'), load(uUrban,'urban-facades')]);
}
export const propMaterial = () => material({ side: THREE.DoubleSide, alphaToCoverage: true, vert: BUILT_V, frag: BUILT_F, uniforms: { ...use('uWind', 'uWindM', 'uGust', 'uGustT', 'uBlow', 'uSnowLoad', 'uRockM'), ...own, uStore, uUpper, uUrban, uSigns: { value: signs() } } });
export const plainDepth = side => new THREE.ShaderMaterial({ side: side ?? THREE.DoubleSide, uniforms: { ...use('uWind', 'uWindM', 'uGust', 'uGustT', 'uBlow', 'uNoise', 'uTime'), uFocus: own.uFocus, uPxl: own.uPxl }, vertexShader: `${POSE} uniform float uTime; attribute vec2 rm; varying float vK; void main(){ mat4 M = modelMatrix;
 #ifdef USE_INSTANCING
 M = M*instanceMatrix;
 #endif
 vec3 p = position, n = normal; float k = floor(tx.x + .5), over = k == 7. || k == 10. ? tx.z : k == 5. ? rm.y : 0.; if (k == 6.) built(p, n, uTime, 0.); vec4 w = M*vec4(p, 1.); if (over > 0.) built(w.xyz, n, uTime, over); vK = k; gl_Position = projectionMatrix*(viewMatrix*w); }`, fragmentShader: `varying float vK; float ignB(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); } void main(){ int k = int(vK + .5); if ((k == 7 && ignB(gl_FragCoord.xy) > .3) || (k == 14 && ignB(gl_FragCoord.xy) > .45)) discard; gl_FragColor = vec4(1.); }` });
// once a frame: where the rider is, how large a pixel is, and what the big screens show
export function liveBuild(e, focus) { own.uFocus.value.copy(focus); own.uPxl.value = 2 * Math.tan(e.cam.fov * Math.PI / 360) / Math.max(1, e.h); own.uLive.value = e.led.texture; own.uLiveE.value = e.expo[0].texture; own.uBias.value = e.expBias + (e.evK || 0); own.uMs.value = (e.q?.msaa ?? 4) > 0 ? 1 : 0; }
