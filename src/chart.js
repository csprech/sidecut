// A place as a map seen from straight above: contour lines, relief, bare rock, water, and how steep it is. Black paper and white ink like the globe, on the same canvas (plotterWork.js).
// Heights come from the files the mountain is built from: one metre in the field, 8 m out to 4 km, 128 m out to 32 km. A cubic B-spline (the same as in terrain.js) gives height and slope of every pixel, so the lines are as thin as they should be at any scale.
import { program, QUAD } from './globe.js'; import { unpng, heights } from './dem.js';

// for the map in the game too (mapInk.js). sp: height, and its change per cell to both sides. iso: how much of a contour line covers this pixel; s: metres of height from one pixel to the next. dots: a printer's screen, one size of dot per five degrees
export const INKLIB = /* glsl */`
vec4 bw(float f){ float g = f*f, h = g*f; return vec4(1. - 3.*f + 3.*g - h, 4. - 6.*g + 3.*h, 1. + 3.*f + 3.*g - 3.*h, h)/6.; }
vec4 bd(float f){ float g = f*f; return vec4(-.5 + f - .5*g, -2.*f + 1.5*g, .5 + f - 1.5*g, .5*g); }
vec3 sp(highp sampler2D t, vec2 p){ p -= .5; ivec2 n = textureSize(t, 0) - 1, i = ivec2(floor(p)); vec2 f = p - vec2(i); vec4 a = bw(f.x), b = bw(f.y), da = bd(f.x), db = bd(f.y); vec3 r = vec3(0.); float base = 0.;
  // Interpolate local differences. A constant patch then has exactly zero slope,
  // even when its elevation is an exact multiple of the contour interval.
  for (int y = 0; y < 4; y++){ vec4 q; for (int x = 0; x < 4; x++) q[x] = texelFetch(t, clamp(i + ivec2(x - 1, y - 1), ivec2(0), n), 0).r;
    if (y == 0) base = q.x; q -= base; float v = dot(q, a); r += vec3(v*b[y], dot(q, da)*b[y], v*db[y]); } r.x += base; return r; }
float iso(float h, float s, float I, float w){
  // A plateau is not a line. Fade out before the height change per pixel
  // becomes smaller than the precision of the elevation.
  float eps = max(1e-5, abs(h)*1.2e-7);
  if (s <= eps) return 0.;
  float gap = I/s, d = abs(h - floor(h/I + .5)*I)/s;
  return smoothstep(eps, 3.*eps, s)*clamp(w*.5 + .5 - d, 0., 1.)*clamp(gap*.4 - .7, 0., 1.);
}
float steps(float slope){ return slope < .5774 ? 0. : slope < .7002 ? .8 : slope < .8391 ? 1.3 : slope < 1. ? 1.8 : slope < 1.1918 ? 2.3 : 9.; }
vec2 mid(vec2 f, float p){ mat2 m = mat2(.70711, .70711, -.70711, .70711); return (floor(m*f/p) + .5)*p*m; }
`;
const MAP = INKLIB + /* glsl */`
uniform highp sampler2D uP, uQ, uM, uFa; uniform sampler2D uRk; uniform vec2 uC, uRot; uniform vec4 uAt, uIv[3], uSea; uniform vec3 uInk; uniform float uCell, uOwn, uSteep, uDpr, uK, uDay, uEdge, uTop; out vec4 o;
vec3 far(vec2 p){ vec3 r = sp(uFa, p/128. + 256.); r.yz /= 128.; return r; } vec3 near(vec2 p){ vec3 r = sp(uM, p/8. + 512.); r.yz /= 8.; return r; }
vec3 land(vec2 p){ float m = max(abs(p.x), abs(p.y)), e = min(512. - abs(p.x), 1024. - abs(p.y)); if (m >= 4000.) return far(p); if (m > 3400.) return mix(near(p), far(p), smoothstep(3400., 4000., m)); if (uOwn < .5 || e < 2.) return near(p);
  vec3 r = sp(uP, (p + vec2(512., 1024.))/uCell); r.yz /= uCell; return e > 26. ? r : mix(near(p), r, smoothstep(2., 26., e)); }
float steep(vec2 p){ if (uOwn > .5 && abs(p.x) < 508. && abs(p.y) < 1020.) return length(sp(uQ, (p + vec2(512., 1024.))/4.).yz)/4.; return length(land(p).yz); }
vec2 place(vec2 f){ vec2 q = (f - uC)*uAt.z; return vec2(-q.x*uRot.x - q.y*uRot.y, q.y*uRot.x - q.x*uRot.y); } // uphill is up on the paper, so x runs to the left
void main(){
  vec2 f = gl_FragCoord.xy, q = place(f), p = uAt.xy + q; float zoom = 1., r = length(p), A = uEdge > .5 ? 1. - smoothstep(24000., 31500., r) : 1.; if (A <= 0.) discard; vec3 g = land(p);
  if (uAt.w > 0.) for (int i = 0; i < 3; i++){ zoom = 1. - (g.x - uTop)*uAt.w; p = uAt.xy + q*zoom; g = land(p); }
  float mpp = uAt.z*zoom, s = length(g.yz)*mpp, wet = uSea.y > .5 ? clamp((uSea.x + .4 - g.x)/max(s, .02) + .5, 0., 1.) : 0.; vec2 e = vec2(-g.y*uRot.x - g.z*uRot.y, g.z*uRot.x - g.y*uRot.y); // slope as it lies on the paper
  vec3 n = normalize(vec3(-e*uSea.z, 1.)), L = vec3(-.55, .60, .58); float rel = dot(n, L) - L.z, c = mix(.07, .30, uDay) + sqrt(max(g.x, 0.)/7000.)*mix(.05, .30, uDay) + rel*mix(.30, .80, uDay); c = clamp(c, .035, .9);
  float in1 = uOwn > .5 ? step(abs(p.x), 511.)*step(abs(p.y), 1023.) : 0., rock = in1 > .5 ? textureGrad(uRk, (p + vec2(512., 1024.))/vec2(1024., 2048.), vec2(mpp/1024., 0.), vec2(0., mpp/2048.)).r : smoothstep(1.12, 1.35, length(g.yz)); rock = smoothstep(.4, .6, rock)*(1. - wet);
  float see = clamp((uK*1.3 - (uC.y + 1024./uAt.z - f.y)*uAt.z/2048.)*6., 0., 1.); if (uEdge > .5) see = uK; float hatch = clamp(.95 - abs(fract((f.x - f.y)/(uDpr*4.2)) - .5)*uDpr*4.2 + .1, 0., 1.); if (uDpr < 1.5) hatch = clamp(1. - abs(fract((f.x - f.y)/5.) - .5)*3.6, 0., 1.);
  float ink = 0., st = 0.; if (uSteep > .01 && wet < .5){ float P = uDpr*5.; vec2 m = mid(f, P); float k = steps(steep(uAt.xy + place(m)*zoom)); st = k > 8. ? 1. : k > 0. ? clamp(k*uDpr + .5 - distance(f, m), 0., 1.) : 0.; ink = st*.92*uSteep; }
  ink = max(ink, rock*hatch*.62*(1. - uSteep)*smoothstep(40., 12., uAt.z)); float ln = 0.; for (int i = 0; i < 3; i++) if (uIv[i].z > 0.) ln = max(ln, iso(g.x, s, uIv[i].x, uIv[i].y*uDpr)*uIv[i].z*(i == 0 ? 1. - rock*.75 : 1.)); ln *= 1. - wet; ink = mix(ink, uSteep > .5 && ink > .5 ? 0. : max(ink, ln), ln);
  if (wet > 0.){ float w = clamp(1. - abs(fract(f.y/(uDpr*5.)) - .5)*uDpr*5./(.5*uDpr + .5) + .35, 0., 1.); c = mix(c, .03, wet); ink = max(ink*(1. - wet), wet*w*.30); float d = abs(g.x - uSea.x - .4)/max(s, .02); ink = max(ink, clamp(1.2*uDpr*.5 + .5 - d, 0., 1.)*.95*step(s, 60.)); }
  o = vec4(mix(uInk, vec3(.957), clamp((c - .04)/.92 + (1. - c)*ink*see, 0., 1.)), 1.)*A; }`;

const LODS = [1, 2, 4];
export class Chart {
  static get shaders() { return [[QUAD, MAP]]; }
  constructor(gl) { this.gl = gl; this.P = new Map(); this.none = gl.createVertexArray(); this.p = program(gl, QUAD, MAP, ['uP', 'uQ', 'uM', 'uFa', 'uRk', 'uC', 'uRot', 'uAt', 'uIv', 'uSea', 'uInk', 'uCell', 'uOwn', 'uSteep', 'uDpr', 'uK', 'uDay', 'uEdge', 'uTop']); }
  tex(w, h, a, rock) {
    const gl = this.gl, t = gl.createTexture(), F = gl.TEXTURE_2D; gl.bindTexture(F, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); if (rock) { gl.texImage2D(F, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, a); gl.generateMipmap(F); } else gl.texImage2D(F, 0, gl.R32F, w, h, 0, gl.RED, gl.FLOAT, a);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, rock ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, rock ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(F, k, v); return t;
  }
  // the files of a place, once. Two places are kept
  load(id, own, base) {
    let P = this.P.get(id); if (P) { this.P.delete(id); this.P.set(id, P); return P.done; } P = { id, own: false }; this.P.set(id, P); while (this.P.size > 3) { const [k, q] = this.P.entries().next().value; this.P.delete(k); for (const t of q.T || []) this.gl.deleteTexture(t); q.T = null; q.gone = true; }
    const get = async f => { const r = await fetch(base + 'dem/' + f); if (!r.ok) throw new Error(f + ' is missing'); return r; };
    return P.done = (async () => {
      const m = own ? await (await get(id + '.json')).json() : (this.meta ||= await (await get('meta.json')).json())[id], pic = async k => heights(await unpng(new Uint8Array(await (await get(`${id}_${k}.png`)).arrayBuffer())), m[k]);
      const [far, mid, play] = await Promise.all([pic('far'), pic('mid'), m.play ? pic('play') : null]); if (P.gone) return; Object.assign(P, { far: this.tex(512, 512, far.h), mid: this.tex(1024, 1024, mid.h), T: [], cpu: mid.h, water: m.water ?? null }); P.T.push(P.far, P.mid);
      if (play) { // three sizes: a pixel of the map should not be much bigger than a cell
        let a = play.h, w = 1024, h = 2048; P.lod = LODS.map(k => { if (k > 1) { const b = new Float32Array(w * h / 4), W = w; w /= 2; h /= 2; for (let j = 0, o = 0; j < h; j++) for (let i = 0, n = j * 2 * W; i < w; i++, n += 2) b[o++] = (a[n] + a[n + 1] + a[n + W] + a[n + W + 1]) / 4; a = b; } const t = this.tex(w, h, a); P.T.push(t); return t; }); P.fine = a;
        const s = play.snow, r = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) r[i] = 255 - Math.max(0, Math.min(255, (s[i] - 2) * 19.6)); P.rock = this.tex(1024, 2048, r, true); P.T.push(P.rock); P.own = true;
      }
    })();
  }
  // height on the other side of the shader, for the numbers at the edge of the map
  at(P, x, z) { const g = (a, w, u, v) => { u = Math.max(0, Math.min(w - 1.001, u - .5)); v = Math.max(0, Math.min(a.length / w - 1.001, v - .5)); const i = Math.floor(u), j = Math.floor(v), k = j * w + i, p = a[k] + (a[k + 1] - a[k]) * (u - i); return p + (a[k + w] + (a[k + w + 1] - a[k + w]) * (u - i) - p) * (v - j); }; return P.fine && Math.abs(x) < 500 && Math.abs(z) < 1012 ? g(P.fine, 256, (x + 512) / 4, (z + 1024) / 4) : g(P.cpu, 1024, x / 8 + 512, z / 8 + 512); }
  // v: x, y, w, h (where, in pixels, y down), cx, cz (what lies in the middle), mpp (metres per pixel), up (how far the paper is turned, radians), iv: [[interval, width, strength], ...], steep, k (0 to 1: how much is drawn), day, over (on top of the globe), eye and top (seen from this high above that height)
  draw(id, v) {
    const P = this.P.get(id), gl = this.gl, H = this.c?.height ?? gl.drawingBufferHeight, p = this.p, u = p.u; if (!P?.far || P.gone) return false; const c = LODS.findIndex((k, i) => k * 1.7 > v.mpp || i === 2), T = [P.lod?.[c] || P.mid, P.lod?.[2] || P.mid, P.mid, P.far, P.rock || P.mid];
    gl.useProgram(p); gl.bindVertexArray(this.none); T.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[['uP', 'uQ', 'uM', 'uFa', 'uRk'][i]], i); }); gl.uniform2f(u.uC, v.x + v.w / 2, H - v.y - v.h / 2); gl.uniform2f(u.uRot, Math.cos(v.up || 0), Math.sin(v.up || 0)); gl.uniform4f(u.uAt, v.cx || 0, v.cz || 0, v.mpp, v.eye ? 1 / v.eye : 0);
    const I = new Float32Array(12); (v.iv || [[20, 1, .5], [100, 1.7, .9]]).forEach((q, i) => I.set(q, i * 4)); gl.uniform4fv(u.uIv, I); gl.uniform4f(u.uSea, P.water ?? 0, P.water !== null || v.over ? 1 : 0, v.mpp > 200 ? 3 : 1.15, 0); gl.uniform3fv(u.uInk, v.ink); gl.uniform1f(u.uCell, LODS[c]); gl.uniform1f(u.uOwn, P.own ? 1 : 0); gl.uniform1f(u.uSteep, +v.steep || 0); gl.uniform1f(u.uDpr, v.dpr); gl.uniform1f(u.uK, v.k ?? 1); gl.uniform1f(u.uDay, v.day || 0); gl.uniform1f(u.uEdge, v.over ? 1 : 0); gl.uniform1f(u.uTop, v.top || 0);
    if (v.over) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND); gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.round(v.x), Math.round(H - v.y - v.h), Math.round(v.w), Math.round(v.h)); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); return true;
  }
}
