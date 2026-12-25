// The earth as a chart: black sea, white coast, grey relief, with the real line between day and night. Plain WebGL2 on a canvas of its own, so that it can also run in a worker
// (see chartWorker.js) and keep moving while the game builds a mountain. Coast, lakes and rivers: Natural Earth. Relief: Terrain Tiles. Both are made by tools/world.py.
export const RAD = Math.PI / 180, KM = 6371;
export const unit = (lat, lon) => { const c = Math.cos(lat); return [c * Math.cos(lon), c * Math.sin(lon), Math.sin(lat)]; };
// the frame of a view: x to the right, y up, z toward the eye. lat, lon: what lies in the middle. turn: which compass direction is up (radians)
export function frame(lat, lon, turn = 0) {
  const sl = Math.sin(lat), cl = Math.cos(lat), so = Math.sin(lon), co = Math.cos(lon), E = [-so, co, 0], N = [-sl * co, -sl * so, cl], s = Math.sin(turn), c = Math.cos(turn);
  return [E.map((e, i) => e * c - N[i] * s), E.map((e, i) => e * s + N[i] * c), [cl * co, cl * so, sl]];
}
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// where a place is drawn: x, y in the picture and z, which is below 0 on the far side
export const project = (F, v, p) => [v.cx + dot(F[0], p) * v.r, v.cy - dot(F[1], p) * v.r, dot(F[2], p)];

// lines packed by tools/world.py: steps in thousandths of a degree
function unpack(s) {
  const out = []; for (const w of s.split(' ')) {
    let i = 0, x = 0, y = 0, k = 0, p = null; const step = () => { let v = 0, b = 0, c; do { c = w.charCodeAt(i++) - 63; v |= (c & 31) << b; b += 5; } while (c & 32); return v & 1 ? ~(v >> 1) : v >> 1; };
    while (i < w.length) { x += step(); y += step(); const q = unit(y * RAD / 1000, x * RAD / 1000); if (p) out.push(p, q); p = q; k++; }
  } const a = new Float32Array(out.length * 3); out.forEach((q, i) => a.set(q, i * 3)); return a;
}

// Asking whether a shader is done makes the whole graphics process wait for it, and the game with it: a stop of two seconds for whoever starts to ride just then.
// So this only starts them, all side by side, and looks now and then whether they are done without waiting. program() then takes the ready ones.
const early = new WeakMap(), start = (gl, vs, fs) => {
  const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n' + s); gl.compileShader(h); gl.attachShader(p, h); p[t] = h; }
  gl.linkProgram(p); return p;
};
export async function begin(gl, list) {
  const X = gl.getExtension('KHR_parallel_shader_compile'); if (!X) return; let m = early.get(gl); if (!m) early.set(gl, m = new Map()); const P = list.map(([vs, fs]) => { const p = start(gl, vs, fs); m.set(vs + fs, p); return p; });
  while (!gl.isContextLost() && P.some(p => !gl.getProgramParameter(p, X.COMPLETION_STATUS_KHR))) await new Promise(r => setTimeout(r, 30));
}
export function program(gl, vs, fs, names) {
  const m = early.get(gl), p = m?.get(vs + fs) || start(gl, vs, fs); m?.delete(vs + fs); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) + '\n' + gl.getShaderInfoLog(p[gl.VERTEX_SHADER]) + '\n' + gl.getShaderInfoLog(p[gl.FRAGMENT_SHADER]));
  p.u = {}; for (const n of names) p.u[n] = gl.getUniformLocation(p, n); return p;
}
export const QUAD = 'void main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1)*4. - 1.; gl_Position = vec4(p, 0., 1.); }';

const DISC = /* glsl */`
uniform vec2 uC; uniform float uR, uDpr, uClip, uNear; uniform mat3 uF; uniform vec3 uSun, uInk, uBack; uniform sampler2D uRelief, uShore; out vec4 o;
float S(vec2 u, vec2 a, vec2 b){ return textureGrad(uRelief, u, a, b).r; }
float line(float v, float w){ return clamp(w*.5 + .5 - v, 0., 1.); }
void main(){
  vec2 q = (gl_FragCoord.xy - uC)/uR; float r2 = dot(q, q), cov = clamp((1. - sqrt(r2))*uR + .5, 0., 1.)*clamp(uClip - sqrt(r2)*uR + .5, 0., 1.); if (cov <= 0.){ o = vec4(uBack, 1.); return; }
  float z = sqrt(max(1. - r2, 1e-4)); vec3 n = vec3(q, z), w = n*uF; float cl = max(length(w.xy), 1e-4), lat = atan(w.z, cl), lon = atan(w.y, w.x); vec2 uv = vec2(lon/6.2831853 + .5, .5 - lat/3.14159265);
  // how the place on the map moves from one pixel to the next, without the jump at the date line
  vec3 dx = vec3(1., 0., -q.x/z)/uR*uF, dy = vec3(0., 1., -q.y/z)/uR*uF; vec2 gx = vec2((dx.y*w.x - dx.x*w.y)/(cl*cl)/6.2831853, -dx.z/cl/3.14159265), gy = vec2((dy.y*w.x - dy.x*w.y)/(cl*cl)/6.2831853, -dy.z/cl/3.14159265);
  float km = 6371./uR; vec3 east = vec3(-w.y, w.x, 0.)/cl, north = cross(w, east); vec2 e = max(vec2(1./4096., 1./2048.), .6*vec2(km/6371./6.2831853/cl, km/6371./3.14159265));
  float h = S(uv, gx, gy), hE = (S(uv + vec2(e.x, 0.), gx, gy) - S(uv - vec2(e.x, 0.), gx, gy))/(2.*e.x*6.2831853*cl), hN = (S(uv - vec2(0., e.y), gx, gy) - S(uv + vec2(0., e.y), gx, gy))/(2.*e.y*3.14159265);
  float day = smoothstep(-.10, .06, dot(w, uSun)), sh = (textureGrad(uShore, uv, gx, gy).r*255. - 128.)*2./km; // sh: pixels to the shore
  vec3 g = vec3(hE, hN, 0.)*.05; vec3 nn = normalize(w - east*g.x - north*g.y); vec3 lm = normalize(vec3(-.55, .60, .58))*uF; float rel = dot(nn, lm) - dot(w, lm);
  float land = clamp(sh + .5, 0., 1.), v = mix(.100, .34, day) + h*mix(.08, .38, day) + rel*mix(.50, 1.35, day)*(.35 + h); float sea = mix(.030, .115, day);
  float s = -sh/uDpr, wl = 0.; for (int i = 1; i < 5; i++){ float at = float(i)*(3.2 + float(i)*.55); wl = max(wl, line(abs(s - at)*uDpr, uDpr*.8)*(1. - float(i)*.21)); } sea += wl*mix(.10, .20, day)*(1. - uNear);
  float c = mix(sea, clamp(v, .06, .95), land); vec2 a = vec2(lat, lon)/radians(15.), f = abs(fract(a + .5) - .5), fw = vec2(length(vec2(gx.y, gy.y))*3.14159265, length(vec2(gx.x, gy.x))*6.2831853)/radians(15.);
  float gr = max(line(f.x/fw.x, uDpr*.75), line(f.y/fw.y, uDpr*.75)*step(cl, 1.)*smoothstep(.0, .1, cl)); c = mix(c, 1., gr*mix(.10, .17, day)); c *= mix(1., .80, smoothstep(.55, 1., r2)*(1. - uNear));
  o = vec4(mix(uBack, mix(uInk, vec3(.957), clamp((c - .04)/.92, 0., 1.)), cov), 1.); }`;

// lines on the ground and in the picture: each piece is a small quad, as wide as asked for plus half a pixel on both sides
const LINE_V = /* glsl */`
layout(location=0) in vec3 a; layout(location=1) in vec3 b; uniform vec2 uC, uS; uniform float uR, uW; uniform mat3 uF; out float vD, vZ;
void main(){ vec3 A = uF*a, B = uF*b; vec2 p = uC + A.xy*uR, q = uC + B.xy*uR, d = q - p; float L = max(length(d), 1e-4); d /= L; vec2 n = vec2(-d.y, d.x), k = vec2(gl_VertexID & 1, gl_VertexID >> 1); float s = (k.y*2. - 1.)*(uW*.5 + .75);
  vec2 at = mix(p - d*.3, q + d*.3, k.x) + n*s; vD = s; vZ = mix(A.z, B.z, k.x); gl_Position = min(A.z, B.z) < 0. ? vec4(2., 2., 2., 1.) : vec4(at/uS*2. - 1., 0., 1.); }`;
const LINE_F = 'uniform vec4 uCol; uniform vec2 uC; uniform float uW, uClip; in float vD, vZ; out vec4 o; void main(){ float a = clamp(uW*.5 + .5 - abs(vD), 0., 1.)*uCol.a*smoothstep(.0, .22, vZ)*clamp(uClip - distance(gl_FragCoord.xy, uC) + .5, 0., 1.); o = vec4(uCol.rgb*a, a); }';
// strokes in the picture: from and to, width, colour outside the disc and on it
const INK_V = /* glsl */`
layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform vec2 uS; out float vD; flat out vec4 vB;
void main(){ vec2 p = a.xy, q = a.zw, d = q - p; float L = max(length(d), 1e-4); d /= L; vec2 n = vec2(-d.y, d.x), k = vec2(gl_VertexID & 1, gl_VertexID >> 1); float s = (k.y*2. - 1.)*(b.x*.5 + .75); vec2 at = mix(p, q, k.x) + n*s; vD = s; vB = b; gl_Position = vec4(at.x/uS.x*2. - 1., 1. - at.y/uS.y*2., 0., 1.); }`;
const INK_F = 'uniform vec2 uC; uniform float uR; uniform vec3 uInk; in float vD; flat in vec4 vB; out vec4 o; void main(){ float on = clamp(uR - distance(gl_FragCoord.xy, uC) + .5, 0., 1.), a = clamp(vB.x*.5 + .5 - abs(vD), 0., 1.)*vB.y; o = vec4(mix(uInk, vec3(.957), on)*a, a); }';
// marks: a round one for a park, a square for a contest, a triangle for a big mountain. b: size, shape, look (0 plain, 1 chosen, 2 the rider's own), strength
const MARK_V = /* glsl */`
layout(location=0) in vec2 a; layout(location=1) in vec4 b; uniform vec2 uS; out vec2 vP; flat out vec4 vB;
void main(){ vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1)*2. - 1.; float s = b.x*2.6 + 3.; vP = k*s; vB = b; vec2 at = a + k*s; gl_Position = vec4(at.x/uS.x*2. - 1., 1. - at.y/uS.y*2., 0., 1.); }`;
const MARK_F = /* glsl */`
uniform vec3 uInk, uYou; uniform float uDpr; in vec2 vP; flat in vec4 vB; out vec4 o;
float shape(vec2 p, float r, float k){ if (k < .5) return length(p) - r; if (k < 1.5){ vec2 q = abs(p) - r*.86; return max(q.x, q.y); } vec2 q = vec2(abs(p.x), p.y - r*.18); return max(q.x*.866 + q.y*-.5 - r*.60, q.y - r*.62); }
void main(){ float d = shape(vP, vB.x, vB.y), in1 = clamp(.5 - d, 0., 1.), rim = clamp(1.6*uDpr + .5 - d, 0., 1.); vec3 c = mix(uInk, vB.z > 1.5 ? uYou : vec3(.957), in1); float a = rim;
  if (vB.z > .5 && vB.z < 1.5 || vB.w > 1.5){ float g = abs(shape(vP, vB.x + 4.5*uDpr, vB.y)) - .8*uDpr; float k = clamp(.5 - g, 0., 1.); c = mix(c, vec3(.957), k*(1. - in1)); a = max(a, k); } a *= min(vB.w, 1.); o = vec4(c*a, a); }`;

export const canvasGL = c => c.getContext('webgl2', { alpha: false, antialias: false, depth: true, powerPreference: 'high-performance' });
export class Globe {
  static get shaders() { return [[QUAD, DISC], [LINE_V, LINE_F], [INK_V, INK_F], [MARK_V, MARK_F]]; }
  constructor(canvas, gl) {
    this.c = canvas; gl ||= canvasGL(canvas); if (!gl) throw new Error('no WebGL2'); this.gl = gl;
    this.disc = program(gl, QUAD, DISC, ['uC', 'uR', 'uDpr', 'uClip', 'uNear', 'uF', 'uSun', 'uInk', 'uBack', 'uRelief', 'uShore']); this.pl = program(gl, LINE_V, LINE_F, ['uC', 'uS', 'uR', 'uW', 'uF', 'uCol', 'uClip']); this.pi = program(gl, INK_V, INK_F, ['uC', 'uS', 'uR', 'uInk']); this.pm = program(gl, MARK_V, MARK_F, ['uS', 'uInk', 'uYou', 'uDpr']);
    this.none = gl.createVertexArray(); this.sets = {}; this.live = { ink: this.set(4, 4), mark: this.set(2, 4) }; this.ready = false;
  }
  set(m, n) { const gl = this.gl, s = { vao: gl.createVertexArray(), buf: gl.createBuffer(), n: 0 }; gl.bindVertexArray(s.vao); gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); for (const [i, c, at] of [[0, m, 0], [1, n, m * 4]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, c, gl.FLOAT, false, (m + n) * 4, at); gl.vertexAttribDivisor(i, 1); } s.w = m + n; return s; }
  fill(s, a, use) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); gl.bufferData(gl.ARRAY_BUFFER, a, use || gl.DYNAMIC_DRAW); s.n = a.length / s.w; }
  image(im) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
  async load(base) {
    const pic = async f => createImageBitmap(await (await fetch(base + f)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), [L, a, b] = await Promise.all([fetch(base + 'lines.json').then(r => r.json()), pic('relief.webp'), pic('shore.png')]);
    for (const k of ['coast', 'near', 'lakes', 'rivers']) { const s = this.set(3, 3); this.fill(s, unpack(L[k]), this.gl.STATIC_DRAW); this.sets[k] = s; } this.relief = this.image(a); this.shore = this.image(b); a.close(); b.close(); this.ready = true;
  }
  size(w, h) { if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; } }
  // v: cx, cy, r (pixels), lat, lon, turn, sun (unit vector), back and ink (colours), dpr, marks: [[place, size, shape, look, strength], ...], ink: strokes [x0, y0, x1, y1, width, strength, 0, 0, ...]
  draw(v) {
    const gl = this.gl, W = this.c.width, H = this.c.height, F = frame(v.lat, v.lon, v.turn || 0), M = new Float32Array([F[0][0], F[1][0], F[2][0], F[0][1], F[1][1], F[2][1], F[0][2], F[1][2], F[2][2]]), cy = H - v.cy, near = Math.min(1, Math.max(0, Math.log2(v.r / H) / 3));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    if (!this.ready) { gl.clearColor(...v.back, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
    let p = this.disc, u = p.u; gl.useProgram(p); gl.bindVertexArray(this.none); gl.uniform2f(u.uC, v.cx, cy); gl.uniform1f(u.uR, v.r); gl.uniform1f(u.uClip, v.clip || 1e9); gl.uniform1f(u.uDpr, v.dpr); gl.uniform1f(u.uNear, near); gl.uniformMatrix3fv(u.uF, false, M); gl.uniform3fv(u.uSun, v.sun); gl.uniform3fv(u.uInk, v.ink); gl.uniform3fv(u.uBack, v.back);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.relief); gl.uniform1i(u.uRelief, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.shore); gl.uniform1i(u.uShore, 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); p = this.pl; u = p.u; gl.useProgram(p); gl.uniform2f(u.uC, v.cx, cy); gl.uniform2f(u.uS, W, H); gl.uniform1f(u.uR, v.r); gl.uniform1f(u.uClip, v.clip || 1e9); gl.uniformMatrix3fv(u.uF, false, M);
    const fine = Math.min(1, Math.max(0, (v.r - 4500) / 4500)); for (const [k, w, a] of [['rivers', .7, .5 * near], ['lakes', .8, .6 * near], ['coast', 1, .82 * (1 - fine)], ['near', 1, .82 * fine]]) if (a > .02) { const s = this.sets[k]; gl.uniform1f(u.uW, w * v.dpr); gl.uniform4f(u.uCol, .957, .957, .957, a); gl.bindVertexArray(s.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.n); }
    if (v.strokes?.length) { p = this.pi; u = p.u; gl.useProgram(p); gl.uniform2f(u.uC, v.cx, cy); gl.uniform2f(u.uS, W, H); gl.uniform1f(u.uR, Math.min(v.r, v.clip || 1e9)); gl.uniform3fv(u.uInk, v.ink); this.fill(this.live.ink, new Float32Array(v.strokes)); gl.bindVertexArray(this.live.ink.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.live.ink.n); }
    if (v.marks?.length) { p = this.pm; u = p.u; gl.useProgram(p); gl.uniform2f(u.uS, W, H); gl.uniform3fv(u.uInk, v.ink); gl.uniform3f(u.uYou, 1, .357, .122); gl.uniform1f(u.uDpr, v.dpr); this.fill(this.live.mark, new Float32Array(v.marks)); gl.bindVertexArray(this.live.mark.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.live.mark.n); }
  }
}
