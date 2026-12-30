// Atmosphere, clouds, sun and stars. The sky is built from parts, so it can change while you ride: a small map of clear air, and pictures of the clouds taken a few seconds apart.
// Between two pictures the older one is slid along with the wind and faded into the newer, so clouds drift and grow without ever being drawn all at once.
// What you see is put together from those parts at full sharpness; a small copy of the whole sphere drives reflections, fog colour and ambient light.
import * as THREE from 'three';
import { G, use, fsq, pass, rt, material } from './shaders.js';
import { Air, UP, SUN, sunThrough } from './air.js'; import { CLOUDS, SHOW, volume } from './clouds.js'; import { iceIn, motesIn } from './ice.js';

const JOIN = '#define PI 3.14159265\n' + SHOW + /* glsl */`
uniform vec3 uSun, uSunCol; uniform vec4 uDeck;
void main(){ float ph = (vUv.x - .5)*2.*PI, th = (vUv.y - .5)*PI; vec3 d = vec3(cos(th)*cos(ph), sin(th), cos(th)*sin(ph)), u = normalize(vec3(d.x, max(d.y, .003), d.z)); vec4 c = cloudAt(u); vec3 s = airAt(u)*c.a + c.rgb;
  if (d.y < 0.) s = mix(s, vec3(.62, .66, .72)*(uSunCol*max(uSun.y, 0.)/PI*mix(.7, .16, uDeck.z) + s*.6), smoothstep(0., -.25, d.y)); gl_FragColor = vec4(s, c.a); }`;

export class Sky {
  constructor(renderer) {
    this.r = renderer; const V4 = () => new THREE.Vector4(0, 0, 1, 1), V3 = () => new THREE.Vector3(); this.sunU = { value: V3() }; this.air = new Air(renderer, this.sunU, { value: 1 }); const c = this.u = { uSunCol: { value: V3() }, uHaze: this.air.u.uHaze, uAlt: this.air.u.uAlt, uNight: this.air.u.uNight, uDeck: { value: V4() }, uAir: { value: this.air.map.texture }, uA: { value: null }, uB: { value: null }, uMix: { value: new THREE.Vector2(0, 2000) }, uSlide: { value: V4() }, uTr: { value: this.air.tr.texture }, uSunC: { value: V3() }, uDay: { value: V4() } };
    this.mCloud = fsq(CLOUDS, { ...use('uNoise', 'uCloud', 'uSun'), ...c, uVol: { value: null }, uTile: { value: V4() }, uCloudO: { value: V3() }, uFar: { value: 6 }, uFine: { value: .0015 }, uEvo: { value: new THREE.Vector2() } }); this.mJoin = fsq(JOIN, { ...use('uSun'), ...c }); this.rt = rt(1024, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping }); G.uSky.value = this.rt.texture; this.size(2048);
    this.shRT = rt(64, 32, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.copy = fsq('uniform sampler2D t; void main(){ gl_FragColor = textureLod(t, vUv, 4.); }', { t: { value: null } });
    const geo = new THREE.SphereGeometry(1, 48, 24);
    this.mesh = new THREE.Mesh(geo, material({
      side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, uniforms: { uDisk: { value: 1 }, uNight: c.uNight, uAir: c.uAir, uA: c.uA, uB: c.uB, uMix: c.uMix, uSlide: c.uSlide, uIce: G.uIce, uPix: G.uPix },
      vert: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position, 1.); gl_Position = p.xyww; gl_Position.z = p.w*.9999999; }',
      frag: SHOW + `varying vec3 vD; uniform float uDisk, uNight, uIce, uPix;
        // stars: every row of cells round the sky has as many cells as fit, and in some of them a star stands anywhere. Few are bright, most are faint, and the faint ones crowd along the Milky Way. At dusk the bright ones come out first; near the horizon the thick air dims them and makes them flicker
        vec3 stars(vec3 d, float band){ vec3 s = vec3(0.); float w = max(uPix*.62, .0004); for (int k = 0; k < 2; k++){ float R = k == 0 ? 60. : 150., th = asin(d.y)*R*.63661977, j = floor(th), n = max(floor(R*4.*cos((j + .5)/R*1.5707963)), 1.), ph = (atan(d.z, d.x)/6.2831853 + .5)*n, i = floor(ph); vec3 h = hash3(vec3(i + .5, j + float(k)*311., 7.7)), g = hash3(vec3(j + .5, i + 53.1, float(k)*9.3 + 2.1)); if (h.z > (k == 0 ? .16 : .14 + .6*band)) continue;
            float a = (j + .12 + .76*h.x)/R*1.5707963, b = ((i + .12 + .76*h.y)/n - .5)*6.2831853; vec3 e = d - vec3(cos(a)*cos(b), sin(a), cos(a)*sin(b)); float m = k == 0 ? .035 + 1.5*pow(g.x, 14.) : .008 + .085*g.x*g.x*g.x; m = max(0., m - pow(1. - uNight, 1.5)*1.3)*mix(.25, 1., smoothstep(.0, .35, d.y)); s += exp(-dot(e, e)/(w*w))*m*mix(vec3(1., .86, .70), vec3(.78, .88, 1.1), g.y)*(1. - .35*(1. - d.y)*(1. - d.y)*sin(uTime*(3. + 5.*g.z) + g.y*40.)); } return s; }
        // The cloud pictures are coarser than the screen. Where a heap thins out from solid to clear, small billows that travel with the picture move its edge in and out a little and draw it sharper. Ice cloud is too thin to be touched by this
        vec4 round_(sampler2D t, vec2 p){ vec2 z = vec2(textureSize(t, 0)); p = p*z - .5; vec2 i = floor(p), f = p - i, w0 = (1. - f)*(1. - f)*(1. - f)/6., w1 = 2./3. - f*f + f*f*f*.5, w3 = f*f*f/6., g0 = w0 + w1, g1 = 1. - g0, a = (i - .5 + w1/g0)/z, b = (i + 1.5 + w3/g1)/z; return g0.y*(g0.x*textureLod(t, a, 0.) + g1.x*textureLod(t, vec2(b.x, a.y), 0.)) + g1.y*(g0.x*textureLod(t, vec2(a.x, b.y), 0.) + g1.x*textureLod(t, b, 0.)); } // a hard edge blown up to the screen shows its stairs. A soft curve through the points hides them, and the billows below bring the sharpness back
        vec4 curl(sampler2D t, vec3 d, vec2 o){ float b = 6360e3*d.y, l = -b + sqrt(b*b + 12720e3*uMix.y); d = normalize(vec3(d.x*l - o.x, d.y*l, d.z*l - o.y)); vec2 u = upUV(d); vec4 k = textureLod(t, u, 0.); if (k.a > .02 && k.a < .98) k = round_(t, u); float al = 1. - k.a, g = smoothstep(.34, .72, al)*smoothstep(.015, .09, d.y)*(1. - smoothstep(.70, .82, uCloud)); if (g <= 0. || al > .995) return k;
          vec2 p = d.xz/(1. + d.y); float lod = max(log2(uPix*1024.), 0.), a = textureLod(uNoise, p*1.7, lod + .77).a, c = textureLod(uNoise, p*.62 + .31, lod).a, n = mix(a, c*.6 + a*.4, smoothstep(.10, .42, d.y)) - .42, r = clamp((al + n*1.5*al*(1. - al)*g - .5)*(1. + .45*g) + .5, 0., 1.); return vec4(k.rgb*(r/al), 1. - r); }
        void main(){ vec3 d = normalize(vD), u = normalize(vec3(d.x, max(d.y, .0015), d.z)); vec4 k;
        #ifdef GLINTS
          k = uMix.x <= 0. ? curl(uA, u, uSlide.xy) : mix(curl(uA, u, uSlide.xy), curl(uB, u, uSlide.zw), uMix.x);
        #else
          k = cloudAt(u);
        #endif
        vec3 c = airAt(u)*k.a + k.rgb; float mu = dot(d, uSun), thin = k.a*k.a, m = max(mu, 0.);
        c += uSunCol*uDisk*thin*(smoothstep(.99998, .999993, mu)*260. + pow(m, 9000.)*7. + pow(m, 1300.)*.55 + pow(m, 160.)*.06);
        if (uIce > .01){ float a = acos(clamp(mu, -1., 1.))*57.29578; vec3 ring = smoothstep(vec3(20.9, 21.1, 21.3), vec3(22.8, 23.1, 23.4), vec3(a))*exp(-max(a - 22.4, 0.)*vec3(.36, .33, .30)); float side = exp(-pow((d.y - uSun.y)*21., 2.))*smoothstep(21.2, 23., a)*exp(-max(a - 22.6, 0.)*.42); c += uSunCol*uIce*k.a*(ring*.0065 + side*vec3(.030, .024, .022))*exp(-max(d.y, 0.)*1.2); } // ice in the air
        if (uIce > .01 && uSun.y < .22){ float az = acos(clamp(dot(normalize(d.xz + 1e-5), normalize(uSun.xz + 1e-5)), -1., 1.))*57.29578*cos(asin(clamp(d.y, -1., 1.))), el = (asin(clamp(d.y, -1., 1.)) - asin(uSun.y))*57.29578, wd = .55 + .045*abs(el); c += uSunCol*uIce*k.a*exp(-az*az/(wd*wd) - abs(el)*(el > 0. ? .21 : .40))*smoothstep(.22, .06, uSun.y)*.10; } // a pillar over a low sun: plates of ice lying flat as they sink, each a small mirror (W. Tape, Atmospheric Halos)
        if (uNight > 0. && d.y > 0.){ float q = dot(d, vec3(.533, .372, -.760)), n = textureLod(uNoise, eq(d)*vec2(2., 1.) + .13, 1.).r, n2 = textureLod(uNoise, eq(d)*vec2(5., 2.5) + .57, 1.).r, band = exp(-q*q*(14. + 18.*n))*smoothstep(.0, .3, d.y); c += uNight*uNight*k.a*(stars(d, band)*(uSpotN > .5 ? .22 : .75) + vec3(.011, .012, .016)*band*(.35 + 1.3*n2)*smoothstep(.62, .40, n2*exp(-q*q*160.) + .2*n)); }
        if (uSpotN > .5) c += vec3(.020, .0135, .0085)*(exp(-max(d.y, 0.)*4.5) + .5*(1. - k.a)); // a lit town glows on the air over it and on the clouds, and hides all but the bright stars
        if (uFog.w > .001 && d.y < .4) c = mix(valleyCloud(c, d, 65000., fogLight(d)), c, smoothstep(.0, .4, d.y));
        if (uFog.x > .0002) c = mix(fogLight(d), c, exp(-(uFog.x - .0002)*mix(120., 520., smoothstep(.4, .8, uCloud))/(max(d.y, 0.) + .05))); gl_FragColor = vec4(min(c, vec3(900.)), 1.); }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 50;
  }
  size(w) {
    this.w = w; this.h = w * 5 / 32; this.mCloud.uniforms.uFine.value = Math.PI * 2 / w; const n = w < 2048 ? 64 : 128; if (this.vol?.width !== n) { this.vol?.dispose(); this.vol = volume(this.r, n); this.mCloud.uniforms.uVol.value = this.vol.texture; }
    this.pic?.forEach(p => p.t.dispose()); this.pic = [0, 1, 2].map(() => ({ t: rt(w, this.h, { wrapS: THREE.RepeatWrapping }), x: 0, z: 0 })); this.i = 0; // two shown, one being drawn
  }
  // real sun position for the mountain's latitude and compass bearing, on a mid-February day unless the place says how far north the sun stands (`dec` in degrees: +8 in the middle of April, -23 at Christmas)
  sunFor(lat, bearing, hour, north = -12) {
    const dec = north * Math.PI / 180, la = lat * Math.PI / 180, H = (hour - 12) * 15 * Math.PI / 180;
    const sinEl = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H), el = Math.asin(sinEl);
    let az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) + Math.PI; // from north, clockwise
    const a = az - bearing * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(el), Math.sin(el), -Math.cos(a) * Math.cos(el));
  }
  // sun colour, haze and cover for the weather of this moment
  sun(env, alt) {
    const s = this.sunFor(env.lat ?? 46, env.bearing ?? 0, env.hour, env.dec), y = s.y, moon = env.night || y < -.05, dark = this.dark = env.night ? 1 : THREE.MathUtils.smoothstep(-y, .05, .17), night = moon ? 1 : 0; this.u.uNight.value = dark; this.sunU.value.copy(s);
    // After sunset the sky glows on for the better part of an hour while the eye opens up: the sun goes on lighting the high air from below the horizon (its strength falls ten thousandfold until dark, here only threefold), its last red light leaves the peaks, and then the moon takes over
    this.air.u.uGain.value = env.night ? 1 : Math.exp(52 * Math.min(.155, Math.max(0, -y - .015))); const key = moon ? env.night ? 1 : THREE.MathUtils.smoothstep(-y, .05, .16) : THREE.MathUtils.smoothstep(y, -.05, .015); this.red = moon ? dark : key;
    if (moon) s.set(-.45, .62, -.5).normalize(); else if (y < .035) { s.y = .035; s.normalize(); } G.uSun.value.copy(s);
    const hz = (env.haze ?? 1) * (1 + 5 * (env.dust || 0)); // dust hangs in the whole height of the air, not only over the ground: the sky gets six times as much of it
    const T = sunThrough(s.y, alt, hz, env.dust), S = THREE.MathUtils.smoothstep, L = THREE.MathUtils.lerp, cl = env.cloud ?? .3, dim = 1 - S(cl, .45, .82) * .985, deck = S(cl, .62, .82); // a closed deck of cloud swallows the sun itself but glows all over: hardly any shadow, still bright
    { const a = sunThrough(s.y, alt + 700, hz, env.dust), b = sunThrough(s.y, Math.max(0, alt - 700), hz, env.dust); G.uLow.value.set(...a.map((v, i) => night > .5 ? 0 : Math.log(v / Math.max(b[i], 1e-9)) / 1400)); } G.uIce.value = night > .5 ? 0 : iceIn(env, env.hour ?? 12, alt); this.ice?.show(G.uIce.value, night > .5 ? 0 : motesIn(env));
    const A = this.u.uSunCol.value; if (moon) A.set(.24, .33, .54).multiplyScalar(key); else A.set(...T).multiplyScalar(SUN * key); G.uSunCol.value.copy((this.direct ||= new THREE.Vector3()).copy(A).multiplyScalar(dim)); { const l = A.x * .27 + A.y * .67 + A.z * .06; A.set(L(A.x, l * .97, deck * .85), L(A.y, l, deck * .85), L(A.z, l * 1.06, deck * .85)); } /* sheet cloud stirs sun and sky together into white */ const D = this.u.uDeck.value.set(L(1700, 1050, deck), L(L(850, 1700, S(cl, .05, .5)), 950, deck), deck, (env.seed ?? .31) * 40); this.u.uMix.value.y = D.x + D.y * .35;
    this.u.uAlt.value = alt; this.u.uHaze.value = hz; this.air.u.uDust.value = env.dust || 0; G.uCloud.value = cl; G.uCloudO.value.z = env.seed ?? .31; if (env.night) this.sunU.value.set(0, -.35, -1).normalize(); else if (y > 0 && y < .035) this.sunU.value.copy(G.uSun.value).setY(y).normalize(); { const d = env.night ? 0 : SUN * this.air.u.uGain.value * THREE.MathUtils.smoothstep(y, -.062, -.045); this.u.uDay.value.set(d, moon ? .24 * key : 0, moon ? .33 * key : 0, moon ? .54 * key : 0); this.u.uSunC.value.copy(d > 0 ? this.sunU.value : G.uSun.value); }
    this.mesh.material.uniforms.uDisk.value = moon ? .6 * key : y > -.01 ? 1 : 0;
  }
  tile(p, i, n) { // one upright strip of one cloud picture
    const t = p.t, W = this.w, H = this.h, u = this.mCloud.uniforms, r = this.r, ac = r.autoClear; if (!i) { const o = G.uCloudO.value; p.x = o.x; p.z = o.y; } u.uCloudO.value.set(p.x, p.z, G.uCloudO.value.z); u.uEvo.value.set(p.x * .12, -p.z * .12);
    const a = Math.round(i * W / n), b = Math.round((i + 1) * W / n); u.uTile.value.set(a / W, 0, (b - a) / W, 1); r.autoClear = false; t.viewport.set(a, 0, b - a, H); pass(r, this.mCloud, t); t.viewport.set(0, 0, W, H); r.autoClear = ac;
  }
  // which two pictures you see, and how far the wind has taken them
  show(k) { const o = G.uCloudO.value, b = this.pic[1], a = this.one ? b : this.pic[0], u = this.u; u.uA.value = a.t.texture; u.uB.value = b.t.texture; u.uMix.value.x = k; u.uSlide.value.set(o.x - a.x, o.y - a.z, o.x - b.x, o.y - b.z); }
  join() { pass(this.r, this.mJoin, this.rt); }
  // everything at once: a new place, or the editor. One picture is enough to begin with
  update(env, alt) { this.sun(env, alt); this.air.draw(); for (let i = 0; i < 16; i++) this.tile(this.pic[1], i, 16); this.one = true; this.i = 0; this.show(0); this.join(); this.sh(); }
  // a little each frame. `strips`: how many frames one picture of the clouds takes. A narrow strip takes the graphics card as long as a wide one, so where time is short a wide one is drawn every eighth frame
  flow(env, alt, strips) {
    this.sun(env, alt); const n = strips, s = n > 900 ? 8 : 1; if (this.i >= n) { const [a, b, c] = this.pic; this.pic = [b, c, a]; this.one = false; this.i = 0; } if (this.i % s === 0) this.tile(this.pic[2], this.i / s, n / s); this.i++; const f = this.tick = (this.tick || 0) + 1;
    if (f % 30 === 0 && Math.abs((this.hz ?? -9) - this.u.uHaze.value - this.u.uSunCol.value.x) > .01) { this.hz = this.u.uHaze.value + this.u.uSunCol.value.x; this.air.draw(); }
    this.show(this.i / n); if (f % 8 === 0) this.join(); if (f % 40 === 1) this.shSoon(); if (this.to) { for (let b = 0; b < 9; b++) G.uSH.value[b].lerp(this.to[b], .04); }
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
