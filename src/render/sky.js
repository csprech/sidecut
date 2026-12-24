// Atmosphere + ray-marched clouds baked into one HDR equirect map. It drives the visible sky, reflections, fog colour and ambient light.
import * as THREE from 'three';
import { G, use, fsq, pass, rt, material } from './shaders.js';

const ATMO = /* glsl */`
#define PI 3.14159265
uniform vec3 uSun; uniform float uAlt, uHaze;
const float Re = 6360e3, Ra = 6420e3;
float ray(vec3 o, vec3 d, float R){ float b = dot(o, d), c = dot(o, o) - R*R, h = b*b - c; return h < 0. ? -1. : -b + sqrt(h); }
vec3 dens(float h){ return vec3(exp(-h/8000.), exp(-h/1200.)*uHaze, max(0., 1. - abs(h - 25000.)/15000.)); }
const vec3 bR = vec3(5.8e-6, 13.6e-6, 33.1e-6), bO = vec3(.65e-6, 1.88e-6, .085e-6)*1.6; const float bM = 4.4e-6;
vec3 ext(vec3 od){ return exp(-(bR*od.x + bM*1.11*od.y + bO*od.z)); }
vec3 sunOD(vec3 p){ float L = ray(p, uSun, Ra), s = L/8.; vec3 a = vec3(0.); for (int i = 0; i < 8; i++){ vec3 q = p + uSun*s*(float(i) + .5); a += dens(max(0., length(q) - Re))*s; } return a; }
vec3 atmo(vec3 d){ vec3 o = vec3(0., Re + uAlt, 0.); float L = ray(o, d, Ra); if (d.y < 0.) { float b = dot(o, d), c = dot(o, o) - Re*Re, h = b*b - c; if (h > 0.) L = min(L, -b - sqrt(h)); }
  float mu = dot(d, uSun), pR = 3./(16.*PI)*(1. + mu*mu), g = .78, pM = 3./(8.*PI)*((1. - g*g)*(1. + mu*mu))/((2. + g*g)*pow(1. + g*g - 2.*g*mu, 1.5)); vec3 od = vec3(0.), S = vec3(0.), M = vec3(0.); float t = 0.;
  for (int i = 0; i < 28; i++){ float t1 = L*pow((float(i) + 1.)/28., 1.7), s = t1 - t; vec3 q = o + d*(t + s*.5); vec3 k = dens(max(0., length(q) - Re))*s; od += k; vec3 sh = ext(od + sunOD(q)); float up = smoothstep(-.12, .02, dot(normalize(q), uSun)); S += sh*(k.x*bR*pR + k.y*bM*pM)*up; M += ext(od*.42 + sunOD(q)*.22)*(k.x*bR + k.y*bM*1.6)/(4.*PI)*.62*up; t = t1; }
  return 22.*(S*1.15 + M); }
`;
// The sky is built from parts, so it can change while you ride: a small map of clear air, and pictures of the cloud layer taken a few seconds apart.
// Between two pictures the older one is slid along with the wind and faded into the newer, so clouds drift and grow without ever being drawn all at once.
const EQ = `uniform vec4 uTile; vec3 dirAt(vec2 uv){ float ph = (uv.x - .5)*2.*PI, th = (uv.y - .5)*PI; return vec3(cos(th)*cos(ph), sin(th), cos(th)*sin(ph)); }\n`;
const AIR = ATMO + EQ + /* glsl */`
uniform float uNight; uniform vec3 uSunCol;
void main(){ vec3 d = dirAt(vec2(vUv.x, .5 + vUv.y*.5)); d.y = max(d.y, .004); vec3 s = atmo(normalize(d)); s += uNight*vec3(.012, .02, .042)*(.5 + .5*(1. - d.y)); s += vec3(.92, 1., 1.12)*uSunCol.g*.022*(.4 + .6*uHaze)*exp(-d.y*8.)*(1. - uNight*.8); gl_FragColor = vec4(s, 1.); }`;
const CLOUDS = '#define PI 3.14159265\n' + EQ + /* glsl */`
uniform sampler2D uNoise, uAir; uniform float uCloud; uniform vec3 uSun, uSunCol, uCloudO; uniform vec2 uEvo;
float n2(vec2 p){ return textureLod(uNoise, p, 0.).r; }
float cov(vec3 q){ vec2 p = (q.xz - uCloudO.xy)*.000052 + uCloudO.z; return n2(p*.37)*.5 + n2(p*.83 + 3.)*.4 + n2(p*2.3)*.1; }
float cden(vec3 q, float lo, float hi){ float h = (q.y - lo)/(hi - lo); float c = cov(q); float th = mix(.67, .30, uCloud) - .32*smoothstep(.72, .95, uCloud); float s = smoothstep(th, th + .2, c + .02 - h*.24*(1.2 - uCloud)); float shape = smoothstep(0., .10, h)*smoothstep(1., .45, h); vec2 w = vec2(q.y*.00021, -q.y*.00017), e = q.xz - uCloudO.xy - uEvo;
  float d = n2(e*.00033 + w)*.5 + n2(e*.00094 - w*2.)*.3 + n2(e*.0027 + w*4.)*.2; return max(0., s*shape - d*.62*(1.1 - s*.35)); }
vec4 clouds(vec3 d, vec3 sky){ if (d.y < .015 || uCloud < .02) return vec4(0., 0., 0., 1.); float lo = 2700., hi = 4000.; float curve = 1./(d.y + .035); float t0 = lo*curve, t1 = hi*curve; float s = (t1 - t0)/40.; float T = 1.; vec3 L = vec3(0.); float mu = dot(d, uSun); float ph = mix(.35, 1.6*pow(max(mu, 0.), 6.) + .5*pow(max(mu, 0.), 40.)*3. + .28, .8); ph = mix(ph, .62, .85*smoothstep(.48, .74, uCloud));
  float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453);
  for (int i = 0; i < 40; i++){ vec3 q = d*(t0 + s*(float(i) + j)); q.y = lo + (hi - lo)*(float(i) + j)/40.; float k = cden(q, lo, hi); if (k > .002){ float od = 0.; for (int m = 1; m < 6; m++){ float st = 90.*float(m*m)*.5; od += cden(q + uSun*st, lo, hi)*st*.9; } float beer = exp(-od*.009)*.75 + exp(-od*.0016)*.28; float pw = 1. - exp(-k*14.); vec3 c = uSunCol*mix(.21, .085, smoothstep(.55, .85, uCloud))*beer*ph*(.45 + .55*pw) + sky*.55 + vec3(.5, .56, .66)*.10*uSunCol.g*max(uSun.y, .05); float a = exp(-k*s*.0105); L += T*(1. - a)*c; T *= a; if (T < .02) break; } }
  // high thin cirrus
  vec2 cp = d.xz/(d.y + .06)*.09 + uCloudO.z*3.; float ci = n2(cp*vec2(.5, 1.7))*.5 + n2(cp*vec2(1.3, 4.6))*.3 + n2(cp*vec2(3., 9.))*.2; ci = smoothstep(.5, .86, ci + uCloud*.1)*.5*smoothstep(.02, .2, d.y); L += T*ci*(uSunCol*.055*(.6 + 2.5*pow(max(mu, 0.), 9.)) + sky*.4); T *= 1. - ci*.55;
  float fade = smoothstep(.015, .12, d.y); return vec4(L*fade, mix(1., T, fade)); }
void main(){ vec2 uv = uTile.xy + vUv*uTile.zw; vec3 d = dirAt(vec2(uv.x, .5 + uv.y*.5)); d.y = max(d.y, .004); d = normalize(d); gl_FragColor = clouds(d, textureLod(uAir, uv, 0.).rgb); }`;
const JOIN = '#define PI 3.14159265\n' + EQ + /* glsl */`
uniform sampler2D uAir, uA, uB; uniform vec3 uSun, uSunCol, uMix; uniform vec4 uSlide; uniform float uNight, uCloud;
vec4 slid(sampler2D t, vec3 d, vec2 o){ float y = d.y; if (y > .015){ vec2 v = d.xz/(y + .035) - o/3100.; float m = dot(v, v), c = .035; float q = (-m*c + sqrt(max(0., 1. + m - m*c*c)))/(1. + m); d = normalize(vec3(v.x*(q + c), max(q, .004), v.y*(q + c))); }
  return textureLod(t, vec2(atan(d.z, d.x)/(2.*PI) + .5, asin(clamp(d.y, 0., 1.))/PI*2.), 0.); }
void main(){ float deck = smoothstep(.6, .9, uCloud); vec3 d = dirAt(vUv), u = normalize(vec3(d.x, max(d.y, .004), d.z)); vec3 s = textureLod(uAir, vec2(vUv.x, max(0., vUv.y*2. - 1.)), 0.).rgb; vec4 c = mix(slid(uA, u, uSlide.xy), slid(uB, u, uSlide.zw), uMix.x); float low = deck*smoothstep(.34, .09, d.y); if (low > .01 && d.y > -.3){ vec4 m = vec4(0.); for (int i = 0; i < 9; i++){ float a = (float(i) - 4.)*.11, e = .15 + .04*float((i*5)%9)/2.; vec3 v = normalize(vec3(d.x*cos(a) - d.z*sin(a), e, d.x*sin(a) + d.z*cos(a))); m += slid(uB, v, uSlide.zw); } c = mix(c, m/9., low); } s = s*c.a + c.rgb;
  if (d.y < 0.) s = mix(s, vec3(.62, .66, .72)*(uSunCol*max(uSun.y, 0.)/PI*.7 + s*.6), smoothstep(0., -.25, d.y));
  if (uNight > .0 && d.y > 0.){ vec2 g = vUv*vec2(900., 450.); vec2 id = floor(g); float h = fract(sin(dot(id, vec2(41.3, 289.1)))*43758.5); float st = smoothstep(.12, .0, length(fract(g) - .5))*step(.988, h); s += st*uNight*.35*c.a*fract(h*917.); }
  gl_FragColor = vec4(s, c.a); }`;

export class Sky {
  constructor(renderer) {
    this.r = renderer; const V4 = () => new THREE.Vector4(0, 0, 1, 1); this.sunU = { value: new THREE.Vector3(0, 1, 0) }; const c = this.u = { ...use('uNoise', 'uCloud'), uSunCol: { value: new THREE.Vector3() }, uSun: this.sunU, uAlt: { value: 2200 }, uHaze: { value: 1 }, uNight: { value: 0 }, uTile: { value: V4() }, uAir: { value: null } };
    this.air = rt(512, 256, { wrapS: THREE.RepeatWrapping }); c.uAir.value = this.air.texture; this.mAir = fsq(AIR, c); this.mCloud = fsq(CLOUDS, { ...c, uCloudO: { value: new THREE.Vector3() }, uEvo: { value: new THREE.Vector2() } }); this.mJoin = fsq(JOIN, { ...c, uA: { value: null }, uB: { value: null }, uMix: { value: new THREE.Vector3() }, uSlide: { value: new THREE.Vector4() } }); this.size(2048);
    this.shRT = rt(64, 32, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.copy = fsq('uniform sampler2D t; void main(){ gl_FragColor = textureLod(t, vUv, 4.); }', { t: { value: null } });
    const geo = new THREE.SphereGeometry(1, 48, 24);
    this.mesh = new THREE.Mesh(geo, material({
      side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, uniforms: { uDisk: { value: 1 } },
      vert: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position, 1.); gl_Position = p.xyww; gl_Position.z = p.w*.9999999; }',
      frag: `varying vec3 vD; uniform float uDisk; void main(){ vec3 d = normalize(vD); vec3 c = textureLod(uSky, eq(d), 0.).rgb; float mu = dot(d, uSun), thin = textureLod(uSky, eq(d), 1.).a; thin *= thin; float a = smoothstep(.99994, .99998, mu); c += uSunCol*uDisk*thin*(a*260. + pow(max(mu, 0.), 2400.)*5. + pow(max(mu, 0.), 260.)*.32); float valley = uFog.w*smoothstep(.05, -.02, d.y); c = mix(c, skyLod(vec3(d.x, .12, d.z), 5.), valley*.8); if (uFog.x > .0002) c = mix(fogLight(d), c, exp(-(uFog.x - .0002)*mix(120., 520., smoothstep(.4, .8, uCloud))/(max(d.y, 0.) + .05))); gl_FragColor = vec4(min(c, vec3(900.)), 1.); }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 50;
  }
  size(w) {
    this.rt?.dispose(); this.w = w; this.rt = rt(w, w / 2, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping }); G.uSky.value = this.rt.texture;
    this.pic?.forEach(p => p.t.dispose()); this.pic = [0, 1, 2].map(() => ({ t: rt(w, w / 4, { wrapS: THREE.RepeatWrapping }), x: 0, z: 0 })); this.i = 0; // two shown, one being drawn
  }
  // real sun position for the mountain's latitude and compass bearing, on a mid-February day
  sunFor(lat, bearing, hour) {
    const dec = -12 * Math.PI / 180, la = lat * Math.PI / 180, H = (hour - 12) * 15 * Math.PI / 180;
    const sinEl = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H), el = Math.asin(sinEl);
    let az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) + Math.PI; // from north, clockwise
    const a = az - bearing * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(el), Math.sin(el), -Math.cos(a) * Math.cos(el));
  }
  // sun colour, haze and cover for the weather of this moment
  sun(env, alt) {
    const s = this.sunFor(env.lat ?? 46, env.bearing ?? 0, env.hour), y = s.y, night = env.night ? 1 : THREE.MathUtils.smoothstep(-y, -.02, .12); this.u.uNight.value = night;
    if (y < .035) { if (night > .5) s.set(-.45, .62, -.5).normalize(); else { s.y = .035; s.normalize(); } } G.uSun.value.copy(s);
    const od = 1 / (s.y + .15 * Math.pow(Math.max(.1, 93.885 - Math.acos(s.y) * 57.3), -1.253)), k = Math.exp(-alt / 8000), hz = (env.haze ?? 1) * .035 * Math.exp(-alt / 2600) * 3;
    const T = [5.8e-6, 13.6e-6, 33.1e-6].map((b, i) => Math.exp(-(b * 8000 * k + hz * .16 + [.02, .045, .004][i]) * od)); const S = THREE.MathUtils.smoothstep, cl = env.cloud ?? .3, dim = 1 - S(cl, .45, .82) * .985, top = 1 - S(cl, .5, .95) * .45; /* a closed deck of cloud swallows the sun itself but glows all over: hardly any shadow, still bright */
    const A = this.u.uSunCol.value; if (night > .5) A.set(.24, .33, .54); else A.set(T[0], T[1], T[2]).multiplyScalar(22); G.uSunCol.value.copy((this.direct ||= new THREE.Vector3()).copy(A).multiplyScalar(dim)); A.multiplyScalar(top);
    this.u.uAlt.value = alt; this.u.uHaze.value = env.haze ?? 1; G.uCloud.value = env.cloud ?? .3; G.uCloudO.value.z = env.seed ?? .31; if (night > .5) this.sunU.value.set(0, -.35, -1).normalize(); else this.sunU.value.copy(G.uSun.value); this.mesh.material.uniforms.uDisk.value = night > .5 ? .6 : 1;
  }
  tile(p, i, n) { // one upright strip of one cloud picture
    const t = p.t, W = this.w, H = W / 4, u = this.mCloud.uniforms, r = this.r, ac = r.autoClear; if (!i) { const o = G.uCloudO.value; p.x = o.x; p.z = o.y; p.e = (p.e || 0); } u.uCloudO.value.set(p.x, p.z, G.uCloudO.value.z); u.uEvo.value.set(p.x * .12, -p.z * .12);
    const a = Math.round(i * W / n), b = Math.round((i + 1) * W / n); u.uTile.value.set(a / W, 0, (b - a) / W, 1); r.autoClear = false; t.viewport.set(a, 0, b - a, H); pass(r, this.mCloud, t); t.viewport.set(0, 0, W, H); r.autoClear = ac;
  }
  join(k) { const o = G.uCloudO.value, [a, b] = this.pic, u = this.mJoin.uniforms; u.uA.value = a.t.texture; u.uB.value = b.t.texture; u.uMix.value.x = k; u.uSlide.value.set(o.x - a.x, o.y - a.z, o.x - b.x, o.y - b.z); pass(this.r, this.mJoin, this.rt); }
  // everything at once: a new place, or the editor
  update(env, alt) {
    this.sun(env, alt); pass(this.r, this.mAir, this.air); const [a, b] = this.pic; for (let i = 0; i < 8; i++) this.tile(b, i, 8); for (let i = 0; i < 8; i++) this.tile(a, i, 8); this.i = 0; this.join(0); this.sh();
  }
  // a little each frame. `strips`: how many frames one picture of the clouds takes
  flow(env, alt, strips) {
    this.sun(env, alt); const n = strips; if (this.i >= n) { const [a, b, c] = this.pic; this.pic = [b, c, a]; this.i = 0; } this.tile(this.pic[2], this.i++, n); const f = this.tick = (this.tick || 0) + 1;
    if (f % 30 === 0 && Math.abs((this.hz ?? -9) - this.u.uHaze.value - this.u.uSunCol.value.x) > .01) { this.hz = this.u.uHaze.value + this.u.uSunCol.value.x; pass(this.r, this.mAir, this.air); }
    if (f % (this.w < 1600 ? 8 : 4) === 0) this.join(this.i / n); if (f % 40 === 1) this.shSoon(); if (this.to) { for (let b = 0; b < 9; b++) G.uSH.value[b].lerp(this.to[b], .04); }
  }
  async shSoon() { // ambient light from the new sky, read back without making the graphics card wait
    if (this.busy) return; this.busy = true; this.copy.uniforms.t.value = this.rt.texture; pass(this.r, this.copy, this.shRT); const px = this.px ||= new Float32Array(64 * 32 * 4); try { await this.r.readRenderTargetPixelsAsync(this.shRT, 0, 0, 64, 32, px); this.to = this.harm(px); } catch { } this.busy = false;
  }
  sh() {
    const w = 64, h = 32, px = new Float32Array(w * h * 4); this.copy.uniforms.t.value = this.rt.texture; pass(this.r, this.copy, this.shRT); this.r.readRenderTargetPixels(this.shRT, 0, 0, w, h, px); this.to = null; this.harm(px).forEach((v, b) => G.uSH.value[b].copy(v));
  }
  harm(px) {
    const w = 64, h = 32;
    const c = Array.from({ length: 9 }, () => [0, 0, 0]);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const th = ((j + .5) / h - .5) * Math.PI, ph = ((i + .5) / w - .5) * 2 * Math.PI, x = Math.cos(th) * Math.cos(ph), y = Math.sin(th), z = Math.cos(th) * Math.sin(ph), dw = Math.cos(th) * Math.PI / h * 2 * Math.PI / w; if (y < -.02) continue;
      const B = [.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)], k = (j * w + i) * 4;
      for (let b = 0; b < 9; b++) for (let q = 0; q < 3; q++) c[b][q] += Math.min(60, px[k + q]) * B[b] * dw;
    }
    const A = [1, 2 / 3, 2 / 3, 2 / 3, .25, .25, .25, .25, .25], Y = [.282095, .488603, .488603, .488603, 1.092548, 1.092548, .315392, 1.092548, .546274]; return c.map((v, b) => new THREE.Vector3(...v.map(q => q * A[b] * Y[b])));
  }
}
