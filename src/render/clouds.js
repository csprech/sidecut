// Clouds with a real body: heaps with flat bases when the sky is broken, a sheet with rolls in its underside when it is closed, and ice cloud high above.
// Shape from solid noise after A. Schneider, "The Real-time Volumetric Cloudscapes of Horizon Zero Dawn" (2015). Written for a picture that is drawn a strip at a time, so it can afford long looks towards the sun.
import * as THREE from 'three';
import { fsq, pass, COVER } from './shaders.js';
import { UP } from './air.js';

// solid noise that repeats: r = billows for the body, g = small cells that eat into the edges
export function volume(r, n) {
  const t = new THREE.WebGL3DRenderTarget(n, n, n, { type: THREE.UnsignedByteType, format: THREE.RGFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }); t.texture.wrapS = t.texture.wrapT = t.texture.wrapR = THREE.RepeatWrapping;
  const m = fsq(/* glsl */`uniform float z; uniform int n27; vec3 h3(vec3 p, float n){ p = mod(p, n); p = fract(p*vec3(.1031, .1030, .0973) + .013*n); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx)*p.zyx); }
    float cells(vec3 p, float n){ p *= n; vec3 i = floor(p), f = p - i; float d = 9.; for (int k = 0; k < n27; k++){ vec3 o = vec3(k % 3, k/3 % 3, k/9) - 1., v = o + h3(i + o, n) - f; d = min(d, dot(v, v)); } return clamp(1. - sqrt(d), 0., 1.); }
    float grad(vec3 p, float n){ p *= n; vec3 i = floor(p), f = p - i, u = f*f*f*(f*(f*6. - 15.) + 10.); float s = 0.; for (int k = 0; k < 8; k++){ vec3 o = vec3(k & 1, (k >> 1) & 1, k >> 2), w = mix(1. - u, u, o); s += w.x*w.y*w.z*dot(h3(i + o, n)*2. - 1., f - o); } return s; }
    void main(){ vec3 p = vec3(vUv, z); float g = clamp(.5 + (grad(p, 4.) + grad(p, 8.)*.5 + grad(p, 16.)*.25)*.62, 0., 1.), w = cells(p, 4.)*.6 + cells(p, 8.)*.28 + cells(p, 16.)*.12; gl_FragColor = vec4(clamp(w + g*(1. - w), 0., 1.), cells(p, 6.)*.58 + cells(p, 12.)*.28 + cells(p, 24.)*.14, 0., 1.); }`, { z: { value: 0 }, n27: { value: 27 } }); // loops as long as a uniform says are not written out by the shader compiler, which saves a tenth of a second at the start
  for (let i = 0; i < n; i++) { m.uniforms.z.value = (i + .5) / n; pass(r, m, t, i); } m.dispose(); return t;
}

export const CLOUDS = UP + 'uniform float uCloud, uAlt, uHaze; uniform sampler2D uNoise;\n' + COVER + /* glsl */`
uniform highp sampler3D uVol; uniform sampler2D uAir; uniform vec4 uTile, uDeck; uniform vec2 uEvo; uniform int uFar; uniform vec3 uSun, uSunCol, uCloudO; // uDeck: height of the base over you, thickness, how closed the sheet is, the side where it breaks open
uniform sampler2D uTr; uniform vec3 uSunC; uniform vec4 uDay; // the sun as the clouds see it. uSunC: where it really stands, also when it has set down here. uDay: share of daylight, and moonlight
// Sunlight up there. A cloud looks over the edge of the world: it is still lit when the snow under it lies in shade, last of all in red, and the clouds towards the sun longest (table: air.js)
vec3 sunUp(vec3 x, float h){ if (uDay.x <= 0.) return uSunCol; float r = 6360e3 + h, mu = dot(normalize(vec3(x.x, 6360e3 + uAlt + x.y, x.z)), uSunC), H = 1132254.4, p = sqrt(max(0., h*(r + 6360e3))), b = r*mu, d = -b + sqrt(max(0., b*b + (6460e3 - r)*(6460e3 + r))), a = 6460e3 - r, k = -p/r; vec3 c = textureLod(uTr, (vec2((d - a)/max(p + H - a, 1.), p/H)*vec2(255., 63.) + .5)/vec2(256., 64.), 0.).rgb*smoothstep(k - .005, k + .005, mu)*uDay.x; float l = dot(c, vec3(.27, .67, .06)); return mix(c, l*vec3(.97, 1., 1.06), uDeck.z*.85) + uDay.yzw; }
uniform float uFine; const float RE = 6360e3, PI = 3.14159265; float n2(vec2 p){ return textureLod(uNoise, p, 0.).r; } float n2(vec2 p, float l){ return textureLod(uNoise, p, l).r; } // uFine: width of one point of this picture, as an angle
float shell(float y, float h){ float b = RE*y; return -b + sqrt(b*b + 2.*RE*h + h*h); }
float th;
float cover(vec2 x){ vec2 p = (x - uCloudO.xy)*.000052 + uCloudO.z; float c = coverAt(p) + n2(p*2.3, 4.)*.1, far = length(x), t = th; if (uDeck.z > .01) t += uDeck.z*.62*smoothstep(9e3, 42e3, far)*(.55 + .45*cos(atan(x.y, x.x) - uDeck.w)); return clamp((c - t)/.17, 0., 1.); }
// how dense the cloud is at x (h metres above you). px: how wide one point of the picture is out there, in metres; under zero the frayed edges are left out
float body(vec3 x, float h, float px){ float k = cover(x.xz); if (k <= 0.) return 0.; vec3 q = vec3(x.xz - uCloudO.xy - uEvo, h).xzy; float D = uDeck.z, roll = D > .01 ? (n2(q.xz*.00011 + 5.) - .5)*D : 0.; float y = (h - uDeck.x - roll*520.)/uDeck.y, top = mix(mix(.13, 1., k*sqrt(k)), .85, D); y /= top; if (y <= -.14 || y >= 1.) return 0.;
  // Broken cloud has a common condensation level, with ragged scud below the dense cores.
  // Use the same billows on the view and light rays so their undersides shade each other.
  vec4 v = textureLod(uVol, q/vec3(3900., 3300., 3900.), 0.);
  y += (1. - D)*(1. - smoothstep(.0, .38, y))*((v.r - .6)*.24 + (v.g - .45)*.10);
  if (y <= 0.) return 0.;
  float s = mix(sqrt(k), k, y)*smoothstep(0., mix(.13, .05, D), y)*(1. - smoothstep(mix(.35, .75, D), 1., y)); float n = mix(v.r, .5 + .5*v.r, D*.8), d = clamp((n - (1. - s))/max(s, .02), 0., 1.)*mix(sqrt(k), 1., D); if (d <= 0.) return 0.;
  if (px >= 0.){ float a = smoothstep(9., 34., px), b = smoothstep(45., 160., px), e = (b < 1. ? mix(textureLod(uVol, q/1270. + vec3(0., uEvo.x*.0004, 0.), 0.).g, .42, b) : .42)*.62 + (a < 1. ? mix(textureLod(uVol, q/390., 0.).g, .42, a) : .42)*.38; /* lumps smaller than a point of the picture would only comb it into stripes */ e = mix(e, 1. - e, clamp(y*4. - .1, 0., 1.)); e *= mix(.95, .6, D); d = clamp((d - e*(1. - d*.45))/(1. - e*.55), 0., 1.); } return d; }
float hg(float mu, float g){ return (1. - g*g)/(4.*PI*pow(1. + g*g - 2.*g*mu, 1.5)); }
vec4 heaps(vec3 d, vec3 sky, vec3 zen, float j){
  float t0 = shell(d.y, uDeck.x*.86), t1 = min(shell(d.y, uDeck.x + uDeck.y), 95e3); if (t0 >= t1 || uCloud < .02) return vec4(0., 0., 0., 1.); float D = uDeck.z, big = min((t1 - t0)/56., 900.), ds = big, t = t0 + big*j, T = 1., mu = dot(d, uSunC), up = max(uSun.y, .04), K = mix(.052, .024, D), w = 0., tm = 0.; int miss = 0; vec3 L = vec3(0.), sun = vec3(0.); bool in_ = false;
  float ph = hg(mu, .82)*.62 + hg(mu, .35)*.30 + hg(mu, -.22)*.18, ph2 = hg(mu, .45)*.6 + hg(mu, -.1)*.4; vec3 low = vec3(.62, .63, .64)*(uSunCol*up*mix(.7, .34, D) + zen*3.14159*.8)/PI; // the snow country underneath, lighting the clouds from below
  for (int i = 0; i < 132; i++){ if (t > t1 || T < .012) break; vec3 x = d*t; float h = x.y + dot(x.xz, x.xz)/(2.*RE), k = body(x, h, in_ ? t*uFine : -1.);
    if (!in_){ if (k > 0.){ float a = max(t - big, t0), b = t; for (int m = 0; m < 6; m++){ float c = (a + b)*.5; vec3 y = d*c; if (body(y, y.y + dot(y.xz, y.xz)/(2.*RE), -1.) > 0.) b = c; else a = c; } /* find the very edge, so that it needs no grain to hide the steps */ in_ = true; sun = sunUp(d*b, uAlt + uDeck.x + uDeck.y*.4); miss = 0; ds = max(big*.2, 26.); t = b + ds*.5; } else t += big; continue; }
    if (k <= 0.){ if (++miss > 6) { in_ = false; t += big*.5; } else t += ds; continue; } miss = 0;
    float od = 0., a0 = 0.; for (int m = 0; m < uFar; m++){ float a1 = m == 0 ? 35. : a0*2.15 + 25.; vec3 s = x + uSunC*(a0 + a1)*.5; od += body(s, h + uSunC.y*(a0 + a1)*.5, m < 2 ? t*uFine : -1.)*(a1 - a0); a0 = a1; } od *= K;
    float y = clamp((h - uDeck.x)/uDeck.y, 0., 1.), e = k*K, a = 1. - exp(-e*ds); // light straight from the sun, light passed on by many droplets, the sky above and the snow below
    float sy = uSunC.y + length(x.xz)*dot(normalize(x.xz + 1e-3), uSunC.xz)/RE, oth = exp(-max((sy > 0. ? uDeck.x + uDeck.y*.8 - h : max(h - uDeck.x, 0.))/max(abs(sy), .03) - 4000., 0.)*uCloud*1.9e-4*(1. - D)); // a low sun shines through many other clouds before it gets to this one: only the tops stay bright. Once it is below the horizon its light comes in under the clouds and paints their undersides
    vec3 c = sun*oth*(exp(-od)*ph + exp(-od*.32)*ph2*.4 + .135/(1. + .12*od)) + zen*(.16 + .62*y)*mix(1., .34, D) + low*(1. - y)*mix(.34, .42, D)*mix(1., .6, k);
    L += T*a*c; tm += T*a*t; w += T*a; T *= 1. - a; t += ds*(k < .15 ? 1.6 : 1.); }
  if (w < .002) return vec4(0., 0., 0., 1.); if (T < .02) T = 0.; tm /= w; float hm = uAlt + uDeck.x*.5; vec3 A = exp(-tm*(vec3(5.8e-6, 13.6e-6, 33.1e-6)*exp(-hm/8000.) + 4e-6*uHaze*exp(-hm/2600.))); A *= 1. - smoothstep(55e3, 92e3, tm); return vec4(L*A + sky*(1. - T)*(1. - A), T); }
// ice cloud, 8 km up: combed out by the wind, in patches, bright towards the sun
// Ice falls out of small dense heads and the wind draws it into long threads that all bend the same way: the threads are a sum along the stream (after B. Cabral and L. Leedom, "Imaging vector fields using line integral convolution", 1993)
float n3(vec2 p, float l){ l = floor(l + .5); vec2 z = vec2(textureSize(uNoise, int(l))); p = p*z - .5; vec2 i = floor(p), f = p - i, w0 = (1. - f)*(1. - f)*(1. - f)/6., w1 = 2./3. - f*f + f*f*f*.5, w3 = f*f*f/6., w2 = 1. - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, a = (i - .5 + w1/g0)/z, b = (i + 1.5 + w3/g1)/z; return g0.y*(g0.x*n2(a, l) + g1.x*n2(vec2(b.x, a.y), l)) + g1.y*(g0.x*n2(vec2(a.x, b.y), l) + g1.x*n2(b, l)); } // smooth between the points of the noise, or soft shapes show its grid
vec4 ice(vec3 d, vec3 sky){ float t = shell(d.y, 6500.), a = 1.1 + uCloudO.z*5.; mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a)); vec2 x = R*((d*t).xz - uCloudO.xy*1.7) + uCloudO.z*4e5; // along the wind, across it
  float bend = (n3(x/420e3 + .31, 6.) - .5)*46e3 + (n3(x/90e3 + .77, 6.) - .5)*3e3, m = smoothstep(.49, .70, n3(x/250e3 + .17, 4.)*.75 + n3(x/90e3, 4.)*.25 + uCloud*.09), s = 0., k = 0.; if (m <= 0.) return vec4(0., 0., 0., 1.); float L = mix(5e3, 15e3, smoothstep(.35, .65, n3(x/120e3 + .5, 5.))); vec2 q = vec2(x.x, x.y + bend);
  for (int i = 0; i < 14; i++){ float u = float(i)/13., g = exp(-2.6*u); vec2 y = q + vec2(-u*L, u*u*L*.24); s += g*smoothstep(.47, .70, n3(y/vec2(30e3, 17e3), 3.)*.62 + n3(y/vec2(11e3, 6.5e3) + .4, 3.)*.38); k += g; }
  float fw = log2(t*uFine) + 10., th = n3(q*vec2(.05, 1.)/7e3, max(fw - 12.4, 1.))*.5 + n3(q*vec2(.07, 1.)/2300. + .4, max(fw - 10.8, 1.))*.3 + n3(q*vec2(.11, 1.)/800. + .8, max(fw - 9.2, 1.))*.2, veil = smoothstep(.42, .75, n3(q*vec2(.35, 1.)/60e3 + .6, 3.));
  float o = m*(s/k*mix(.25, 1., smoothstep(.34, .66, th)) + veil*.10*(.6 + .8*th))*.42; float mu = dot(d, uSunC), tau = o*min(1./(d.y + .12), 3.), al = 1. - exp(-tau); float th22 = acos(clamp(mu, -1., 1.))*57.29578;
  vec3 halo = vec3(smoothstep(21.2, 22., th22), smoothstep(21.4, 22.3, th22), smoothstep(21.6, 22.6, th22))*exp(-max(th22 - 22., 0.)*vec3(.62, .55, .50)); vec3 c = sunUp(d*t, uAlt + 6500.)*(hg(mu, .88)*.45 + hg(mu, .55)*.45 + .035 + halo*.030) + sky*.55; float A = exp(-t*1.1e-5); return vec4((c*A + sky*(1. - A))*al, 1. - al); }
void main(){ vec3 d = normalize(upDir(uTile.xy + vUv*uTile.zw)); d.y = max(d.y, .0015); d = normalize(d); th = coverFrom(); vec3 sky = textureLod(uAir, upUV(d), 0.).rgb, zen = textureLod(uAir, vec2(.25, .85), 0.).rgb*.55 + (textureLod(uAir, vec2(.0, .35), 0.).rgb + textureLod(uAir, vec2(.33, .35), 0.).rgb + textureLod(uAir, vec2(.66, .35), 0.).rgb)*.15;
  float j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec4 a = heaps(d, sky, zen, j), b = ice(d, sky); gl_FragColor = vec4(a.rgb + b.rgb*a.a, a.a*b.a); }`;
// the sky as you see it: clear air with the two cloud pictures over it, each slid along with the wind since it was drawn
export const SHOW = UP + /* glsl */`
uniform sampler2D uAir, uA, uB; uniform vec4 uSlide; uniform vec2 uMix; // uMix: how far from the first picture to the second, height of the clouds
vec4 slid(sampler2D t, vec3 d, vec2 o){ float b = 6360e3*d.y, l = -b + sqrt(b*b + 12720e3*uMix.y); d = normalize(vec3(d.x*l - o.x, d.y*l, d.z*l - o.y)); return textureLod(t, upUV(d), 0.); }
vec4 cloudAt(vec3 d){ if (uMix.x <= 0.) return slid(uA, d, uSlide.xy); return mix(slid(uA, d, uSlide.xy), slid(uB, d, uSlide.zw), uMix.x); } vec3 airAt(vec3 d){ return textureLod(uAir, upUV(d), 0.).rgb; }\n`;
