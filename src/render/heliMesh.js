// The helicopter as you see it: shapes from assets/heli/heli.png (made by tools/heli/model.py), painted, glazed and lit here.
// Paint is a dark or white base under a clear coat. What the coat and the glass mirror is worked out for each pixel: the real sky, a row of mountains along the horizon, and the snow below with the machine's own shade on it.
// Panel gaps, rivets and the edge of the white paint come from a picture of distances (tools/heli/decals.py), so they stay sharp from a hand's breadth away.
import * as THREE from 'three';
import { material, use } from './shaders.js'; import { signs, SIGN } from './build.js'; import { png16 } from '../world.js'; import { clamp, smooth } from '../util.js';
const AT = new URL('../../assets/heli/', import.meta.url), M4 = () => new THREE.Matrix4(), SPAN = 5.345, TAIL = .93;

let file = null;
async function read() {
  const b = (await png16(new URL('heli.png', AT))).a.buffer, n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n, P = {};
  for (const e of H.parts) P[e.name] = { n: e.n, m: e.m, p: new Int16Array(b, o + e.p, e.n * 3), q: new Int8Array(b, o + e.q, e.n * 3), k: new Uint8Array(b, o + e.k, e.n), a: new Uint8Array(b, o + e.a, e.n), x: new (e.wide ? Uint32Array : Uint16Array)(b, o + e.x, e.m * 3) }; return { ...H, P };
}
// several parts in one shape. nm: normal and what it is made of. oc: light that corners get, then what the part belongs to
function shape(F, list) {
  let n = 0, m = 0; for (const [k] of list) { n += F.P[k].n; m += F.P[k].m; } const p = new Float32Array(n * 3), q = new Int8Array(n * 4), a = new Uint8Array(n * 4), x = new Uint32Array(m * 3), S = F.scale / 32767; let v = 0, i = 0;
  for (const [k, kind = 0, turn = 0] of list) { const A = F.P[k], N = A.n; for (let j = 0; j < N; j++) { const o = v + j; for (let c = 0; c < 3; c++) { p[o * 3 + c] = A.p[c * N + j] * S; q[o * 4 + c] = A.q[c * N + j]; } q[o * 4 + 3] = A.k[j]; a[o * 4] = A.a[j]; a[o * 4 + 1] = kind; a[o * 4 + 2] = turn; } for (let j = 0; j < A.m * 3; j++) x[i + j] = A.x[j] + v; v += N; i += A.m * 3; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('nm', new THREE.BufferAttribute(q, 4, true)); g.setAttribute('oc', new THREE.BufferAttribute(a, 4, true)); g.setIndex(new THREE.BufferAttribute(n > 65535 ? x : Uint16Array.from(x), 1)); return g;
}

const BODY_V = 'attribute vec4 nm, oc; uniform vec3 uDoor; varying vec3 vP, vN, vO, vM; varying float vA; flat varying float vK;\nvoid main(){ vec3 p = position + uDoor*step(.002, oc.y); vO = p; vM = nm.xyz; vK = floor(nm.w*127. + .5); vA = oc.x; vec4 w = modelMatrix*vec4(p, 1.); vP = w.xyz; vN = mat3(modelMatrix)*nm.xyz; gl_Position = projectionMatrix*(viewMatrix*w); }';
// what turns: 1 the head, 2 a blade of the main rotor, 3 the tail rotor. uTurn: angle of each, uBend: flapping fore and aft, flapping sideways, how far the blades cone up, how far they hang down at the tip
const TURN = /* glsl */`uniform vec2 uTurn; uniform vec4 uBend; uniform vec3 uHub, uTail; mat2 rot(float a){ float s = sin(a), c = cos(a); return mat2(c, s, -s, c); }
void turned(inout vec3 p, inout vec3 n, float kind, float place){ if (kind > 2.5){ mat2 R = rot(uTurn.y); p.yz = R*p.yz; n.yz = R*n.yz; p += uTail; return; }
  float a = uTurn.x + place*2.0943951; if (kind > 1.5){ float r = -p.z, q = max(r - .6, 0.)/4.745, up = uBend.z*q - uBend.w*q*q*(1.4 - .4*q), s = (uBend.z - uBend.w*q*(2.8 - 1.2*q))/4.745; p.y += up; n.z += n.y*s; n = normalize(n); }
  mat2 R = rot(a); p.xz = R*p.xz; n.xz = R*n.xz; float r = length(p.xz); p.y += smoothstep(.2, 1.2, r)*(p.z*uBend.x + p.x*uBend.y); p += uHub; }`;
const ROTOR_V = `attribute vec4 nm, oc; ${TURN} varying vec3 vP, vN, vO, vM; varying float vA; flat varying float vK;\nvoid main(){ vec3 p = position, n = nm.xyz; vO = p; vM = n; float k = floor(oc.y*255. + .5); turned(p, n, k, floor(oc.z*255. + .5)); vK = floor(nm.w*127. + .5); vA = oc.x; vec4 w = modelMatrix*vec4(p, 1.); vP = w.xyz; vN = mat3(modelMatrix)*n; gl_Position = projectionMatrix*(viewMatrix*w); }`;

// what a mirror sees. uBelow: height of the snow under the machine, how much of the machine's own shade falls on it, and where the middle of the machine is over it
const ROUND = /* glsl */`uniform highp mat4 modelMatrix; uniform vec4 uBelow;
float own(vec3 Q, float y){ vec3 S = Q + uSun*((y - Q.y)/max(uSun.y, .15)), l = transpose(mat3(modelMatrix))*(S - modelMatrix[3].xyz); vec2 e = l.xz/vec2(1.15, 2.7) - vec2(0., .10); float c = 1. - smoothstep(.55, 1.25, length(e)), b = (1. - smoothstep(.15, .55, abs(l.x)))*smoothstep(1.5, 2.2, l.z)*(1. - smoothstep(6.8, 7.6, l.z)); return 1. - .92*max(c, b)*uBelow.y; }
vec3 round3(vec3 P, vec3 R, float rough, vec3 amb){ float az = atan(R.z, R.x)/(2.*PI), w = .012 + rough*.5, n = textureLod(uNoise, vec2(az*2., .31), 2.).r*.62 + textureLod(uNoise, vec2(az*9., .77), 1.).r*.38, hz = clamp((n - .40)*.42, -.02, .13);
  vec3 sun = uSunCol*gRed*max(uSun.y, .03)/PI, sky = skyLod(vec3(R.x, max(R.y, .012), R.z), 1. + rough*6.); vec3 edge = skyLod(normalize(vec3(R.x, .05, R.z)), 5.);
  float f = textureLod(uNoise, vec2(az*17., R.y*7. + .2), 2. + rough*4.).r, li = smoothstep(.36, .62, f - .25*dot(normalize(R.xz + 1e-4), uSun.xz)); vec3 far = mix(.9*(uUp*.75 + sun*1.1*li*gCl), edge, .42);
  vec3 c = mix(far, sky, smoothstep(hz - w, hz + w, R.y)); if (R.y < .03 + w){ float h = max(P.y - uBelow.x, .02), t = h/max(-R.y, .004); vec3 Q = P + R*min(t, 400.), g = uUp*.92; float s = gCl; if (inPlay(Q.xz)){ vec4 q = fieldQ(playUV(Q.xz), vec2(1.)); s *= min(q.r, q.g); g *= .35 + .65*q.b; } float o = own(Q, P.y), k = textureLod(uNoise, Q.xz*.21, log2(1. + t*(.6 + rough*8.))).r;
    vec3 snow = .9*(g*mix(.55, 1., o) + sun*s*o)*(.86 + .28*k); c = mix(c, mix(snow, far, smoothstep(60., 500., t)), smoothstep(w*.5, -w, R.y)); } return c; }
float glint(vec3 N, vec3 V, float a){ a = glossWidth(N, a); vec3 H = normalize(V + uSun); float nh = sat(dot(N, H)), a2 = a*a, d = nh*nh*(a2 - 1.) + 1.; return min(a2/(PI*d*d), 4000.)*.25*step(0., dot(N, uSun)); }
`;
const BODY_F = ROUND + /* glsl */`
uniform sampler2D uSkin, uSigns; uniform vec4 uLamp; uniform vec2 uFull; uniform vec4 uWord[2]; varying vec3 vP, vN, vO, vM; varying float vA; flat varying float vK;
vec4 skin(vec2 p){ return textureLod(uSkin, vec2((p.x + 7.72)/11.14, (p.y - .36)/2.785), 0.)*.064; }
// a word on the paint: from x to x.y along the machine, y0 to y1 up. It reads forward on one side and backward on the other, as painted words do
float word(vec2 p, vec4 r, float side, float fw){ vec2 u = vec2((p.x - r.x)/(r.y - r.x), (p.y - r.z)/(r.w - r.z)); if (side < 0.) u.x = 1. - u.x; if (any(lessThan(u, vec2(0.))) || any(greaterThan(u, vec2(1.)))) return 0.; return smoothstep(.25, .6, textureLod(uSigns, uWord[0].xy + u*uWord[0].zw, log2(max(1., fw*1024./(r.y - r.x)))).g); }
void main(){ float d = distance(uCam, vP), id = vK; vec3 V = (uCam - vP)/d, N = normalize(vN), n = normalize(vM); if (dot(N, V) < 0. && id != 0. && id != 1.){ N = -N; n = -n; }
  vec3 alb = vec3(.02), f0 = vec3(.04), glow = vec3(0.); float rough = .6, coat = 0., ao = vA, fw = max(length(fwidth(vO)), 1e-4); vec2 p = vec2(-vO.z, vO.y); float side = sign(n.x), flat1 = smoothstep(.22, .42, abs(n.x)); vec3 bend = vec3(0.);
  float g1 = textureLod(uNoise, vO.zy*.9 + vO.x*.31, 0.).r, g2 = textureLod(uNoise, vO.zy*5.3 + vO.x*2.7, 0.).r;
  if (id < 1.5 || id == 25.){ vec4 s = skin(p); float white = id == 25. ? 1. : id == 1. ? 0. : smoothstep(-fw*.6 - .0006, fw*.6 + .0006, .032 - s.a), line = id == 0. ? smoothstep(-fw*.6 - .0006, fw*.6 + .0006, .0032 - abs(s.a - .049)) : 0.; // blue and alpha are half way where the edge is, and count half
    float t = 0.; if (id == 0.){ t = word(p, vec4(-4.56, -2.70, 1.765, 2.056), side, fw)*smoothstep(.25, .5, abs(n.x)); t = max(t, word(p, vec4(.79, 1.63, 1.005, 1.136), side, fw)); }
    white = max(max(white, line), t); if (id == 0. && n.y < -.5){ vec2 u = vec2((1.55 - p.x)/3.1, (.242 - vO.x)/.484); if (all(greaterThan(u, vec2(0.))) && all(lessThan(u, vec2(1.)))) white *= 1. - smoothstep(.75, .4, textureLod(uSigns, uWord[1].xy + u*uWord[1].zw, log2(max(1., fw*330.))).g)*smoothstep(.5, .7, -n.y); }
    alb = mix(vec3(.0085, .0088, .0098), vec3(.80, .80, .785), white); coat = 1.; rough = .55; f0 = vec3(.006);
    #ifdef NEAR
    if (d < 40.){ // gaps between the panels, rivets, and sheet metal that is never quite flat
      float a = flat1*(id == 25. ? step(5.8, vO.z) : 1.), gap = (1. - smoothstep(.0016, .0016 + max(fw, .0011), s.r))*min(1., .0045/fw)*a*step(id, 1.5), near = smoothstep(14., 5., d)*a; vec2 e = vec2(.00544, 0.); vec4 sx = skin(p + e) - skin(p - e), sy = skin(p + e.yx) - skin(p - e.yx); vec2 gr = vec2(sx.r, sy.r)/.01088, gv = vec2(sx.g, sy.g)/.01088;
      float head = (1. - smoothstep(.0026, .0026 + max(fw, .0007), s.g))*min(1., .0065/fw), ring = smoothstep(.0055, .0032, s.g)*near; vec2 b = -gr*smoothstep(.0075, .0015, s.r)*.16*near*step(id, 1.5) + gv*ring*.30*smoothstep(.0002, .0026, s.g); bend += vec3(0., b.y, -b.x);
      alb = mix(alb, vec3(.004), gap*.92); ao *= 1. - .55*smoothstep(.011, .001, s.r)*a*step(id, 1.5); alb *= 1. - head*a*.28; coat *= 1. - gap;
      vec2 q = vO.zy*.62 + vO.x*.4; float h0 = textureLod(uNoise, q, 3.).r; bend += vec3(0., textureLod(uNoise, q + vec2(0., .03), 3.).r - h0, textureLod(uNoise, q + vec2(.03, 0.), 3.).r - h0)*.075*step(id, 1.5);
      // years outdoors: dust low down and in the corners, soot behind the exhaust, scratches where people climb in
      float low = smoothstep(.95, .45, vO.y), soot = smoothstep(1.4, 3.2, vO.z)*smoothstep(7.6, 3.4, vO.z)*smoothstep(.35, .95, n.y)*smoothstep(1.9, 2.1, vO.y); float dirt = clamp(low*.42*smoothstep(.35, .7, g1 + .3*g2) + (1. - ao)*.18*g2 + .05*g1, 0., .7);
      alb = mix(alb, vec3(.23, .235, .24), dirt*.30); alb = mix(alb, vec3(.02), soot*(.45 + .4*g1)); coat *= 1. - .6*dirt - .7*soot; rough = mix(rough, .75, dirt); }
    #else
    { float win = id == 0. ? smoothstep(fw*.5, -fw*.5, s.b - .032)*step(abs(n.y), .93)*step(vO.z, .45) : 0.; alb = mix(alb, vec3(.010, .012, .013), win); alb = mix(alb, vec3(.004), (1. - smoothstep(.001, .003 + fw, s.r))*min(1., .004/fw)*flat1*step(id, 1.5)); }
    #endif
  } else if (id == 3.) { alb = vec3(.016); rough = .75; } else if (id == 4.) { alb = vec3(.02); f0 = vec3(.62, .63, .65)*(.75 + .25*g2); rough = .34 + .2*g1; } else if (id == 5.) { alb = vec3(.02); f0 = vec3(.42, .42, .43)*(.65 + .35*g2); rough = .42; } else if (id == 6.) { alb = vec3(.022); rough = .52; coat = .25; }
  else if (id == 7.) { alb = vec3(.105, .107, .11); rough = .85; } else if (id == 8.) { float weave = textureLod(uNoise, vO.xy*7. + vO.z*7., 0.).r; alb = vec3(.040, .041, .044)*(.7 + .6*weave); rough = .85; }
  else if (id == 9.) { vec2 q = vec2(fract(vO.x*8.6 + .15), fract((vO.y + vO.z*.35)*8.2)); float a = step(.12, q.x)*step(q.x, .88)*step(.12, q.y)*step(q.y, .88), hz = step(.5 + (q.x - .5)*.12, q.y), tick = step(.86, fract(q.y*7.))*step(abs(q.x - .5), .12), tape = step(.33, abs(q.x - .5))*step(.5, fract(q.y*9.)); glow = a*mix(mix(vec3(.16, .085, .03), vec3(.03, .15, .42), hz), vec3(.75), max(tick, tape*.35))*1.5*uLamp.w; alb = vec3(.01); rough = .15; coat = .6; }
  else if (id == 10.) { bool pos = vO.z < 5. && vO.z > 4.; glow = vec3(9., .25, .12)*(pos ? uLamp.x : uLamp.y*9.); alb = vec3(.35, .012, .01); rough = .15; coat = 1.; } else if (id == 11.) { glow = vec3(.1, 5., 1.6)*uLamp.x; alb = vec3(.01, .28, .10); rough = .15; coat = 1.; } else if (id == 12.) { glow = vO.z > 7. ? vec3(6.)*uLamp.x : vec3(0.); alb = vec3(.62); rough = .35; coat = .6; }
  else if (id == 13.) { glow = vec3(38., 35., 29.)*uLamp.z*pow(sat(-dot(V, modelMatrix[2].xyz)), 3.); alb = vec3(.35); f0 = vec3(.6); rough = .12; coat = 1.; }
  else if (id == 14.) { alb = vec3(.02); f0 = mix(vec3(.50, .40, .31), vec3(.30, .27, .29), g1); rough = .42; } else if (id == 15.) { float tip = length(vO.xz); alb = tip > 5.18 || abs(vO.y) > .80 && abs(vO.y) < 1. && tip < .3 ? vec3(.62, .62, .60) : vec3(.040, .041, .043); rough = .46; coat = .12; }
  else if (id == 16.) { alb = vO.z > -.62 ? (vO.x > .4 ? vec3(.20, .22, .20) : vec3(.045, .07, .095)) : vec3(.030, .032, .038); alb *= .8 + .4*g2; rough = .8; } else if (id == 17.) { alb = vec3(.030, .031, .034)*(.8 + .4*g2); rough = .85; } else if (id == 18.) { alb = vec3(.50, .31, .225); rough = .5; } else if (id == 19.) { alb = vec3(.70); rough = .35; coat = .8; } else if (id == 20.) { alb = vec3(.006); rough = .1; coat = 1.; f0 = vec3(.10, .08, .06); }
  else if (id == 21.) { alb = fract(vO.x*9.3) < .5 ? vec3(.55, .54, .51) : vec3(.02); rough = .3; coat = .7; }
  else if (id == 22.) { vec2 q = abs(n.y) > .7 ? vO.xz : abs(n.x) > .7 ? vO.zy : vO.xy; vec2 c = abs(fract(q/.028 + vec2(0., .5)) - .5); float hole = length((fract(q/.026) - .5)); if (vO.x < -.98 && vO.y < 1.) { if (fw < .02) { if (hole < .36) discard; } else if (ign() < .40) discard; } alb = vec3(.03); f0 = vec3(.10); rough = .5; } else if (id == 23.) { alb = vec3(.06); rough = .8; }
  N = normalize(N + mat3(modelMatrix)*(bend - n*dot(bend, n))); float sv = sunVis(vP, N), nv = max(dot(N, V), .01); vec3 amb = ambient(vP, N, sv);
  if (id == 24.) { gl_FragColor = vec4(applyFog(snowLit(vP, N, N, V, d, sv, amb, ao, .6, vec3(1.)), vP), 1.); return; }
  float fr = .04 + .96*pow(1. - nv, 5.), k = coat*fr; vec3 R = reflect(-V, N), c = lit(vP, N, V, alb*(1. - k*.6), rough, f0, ao, sv, amb, .0);
  if (coat > .01){ float open = sat(ao*1.35 - .12); c += k*round3(vP, R, .03, amb)*open + coat*uSunCol*gRed*sv*(.04 + .96*pow(1. - sat(dot(V, normalize(V + uSun))), 5.))*glint(N, V, .035); } if (f0.r > .25) c += f0*(round3(vP, R, rough, amb) - amb)*ao*.55;
  gl_FragColor = vec4(applyFog(c + glow, vP), 1.); }`;
// clear acrylic: what it mirrors lies over what is behind it
const GLASS_F = ROUND + /* glsl */`varying vec3 vP, vN, vO, vM; varying float vA; flat varying float vK;
void main(){ float d = distance(uCam, vP); vec3 V = (uCam - vP)/d, N = normalize(vN); if (dot(N, V) < 0.) N = -N; float nv = max(dot(N, V), .01), f1 = .04 + .96*pow(1. - nv, 5.), F = 2.*f1/(1. + f1); vec2 q = vO.zy*.45 + vO.x*.3; float h0 = textureLod(uNoise, q, 3.5).r; N = normalize(N + mat3(modelMatrix)*vec3(0., textureLod(uNoise, q + vec2(0., .04), 3.5).r - h0, textureLod(uNoise, q + vec2(.04, 0.), 3.5).r - h0)*.05);
  float sv = sunVis(vP, N); vec3 amb = ambient(vP, N, sv), R = reflect(-V, N), c = F*round3(vP, R, .01, amb) + uSunCol*gRed*sv*(.04 + .96*pow(1. - sat(dot(V, normalize(V + uSun))), 5.))*glint(N, V, .02);
  float n = textureLod(uNoise, vO.zy*1.7, 0.).r, m = textureLod(uNoise, vO.zy*9.1 + .4, 0.).r, dust = .010 + .018*smoothstep(.45, .8, n)*m; c += dust*.8*(amb + uSunCol*sv*(.10 + .5*pow(sat(dot(-V, uSun)), 8.))); float a = 1. - (1. - F)*(1. - dust)*.90; gl_FragColor = vec4(c, a); }`;

// a rotor at speed: no single blade can be seen, only the share of the time one covers a place. That share grows towards the hub and where you look along the disc; the three blades still show as a faint, wide wedge
const DISC_V = `attribute vec3 at; ${TURN} varying vec3 vP, vN, vO; varying vec2 vS; void main(){ float r = at.x, a = at.y; bool tail = at.z > .5; vec3 p, n, s; vS = vec2(r, a); vO = at;
  if (tail){ p = vec3(0., r*cos(a), r*sin(a)); n = vec3(1., 0., 0.); s = normalize(p); p += uTail; } else { float q = max(r - .6, 0.)/4.745; p = vec3(-r*sin(a), uBend.z*q - .16*uBend.w*q*q, -r*cos(a)); s = normalize(vec3(p.x, 0., p.z)); p.y += smoothstep(.2, 1.2, r)*(p.z*uBend.x + p.x*uBend.y); n = normalize(vec3(-uBend.y, 1., -uBend.x) - s*uBend.z*.2); p += uHub; }
  vec4 w = modelMatrix*vec4(p, 1.); vP = w.xyz; vN = mat3(modelMatrix)*n; gl_Position = projectionMatrix*(viewMatrix*w); }`;
const DISC_F = /* glsl */`uniform vec2 uFull, uTurn; varying vec3 vP, vN, vO; varying vec2 vS; uniform highp mat4 modelMatrix;
void main(){ bool tail = vO.z > .5; float r = vS.x, k = tail ? uFull.y : uFull.x, R = tail ? ${TAIL.toFixed(3)} : ${SPAN.toFixed(3)}; if (k < .01 || r > R) discard; vec3 V = normalize(uCam - vP), N = normalize(vN); float up = dot(N, V), nv = abs(up), side = sign(up); N *= side;
  float nb = tail ? 2. : 3., ch = tail ? mix(.07, .185, smoothstep(.10, .30, r)) : mix(.10, .35, smoothstep(.7, 1.6, r)), th = tail ? .02 : .042, tilt = tail ? .16 : .14, see = ch*nv*.985 + (ch*tilt + th)*sqrt(max(0., 1. - nv*nv)), c = nb*see/(2.*PI*max(r, .05)*max(nv, .035)); c = min(c, .92)*smoothstep(R, R - .03, r)*smoothstep(tail ? .05 : .16, tail ? .09 : .24, r);
  vec3 s = mat3(modelMatrix)*(tail ? vec3(0., cos(vS.y), sin(vS.y)) : vec3(-sin(vS.y), 0., -cos(vS.y))), H = normalize(V + uSun); float w = .5 + .5*cos(nb*(vS.y + (tail ? -uTurn.y : uTurn.x)) ); c *= tail ? .82 + .36*w*w : .60 + 2.3*w*w*w; float tip = tail ? smoothstep(.79, .82, r) : smoothstep(5.14, 5.20, r); vec3 alb = mix(vec3(.040, .041, .043), vec3(tail ? .5 : .34), tip);
  float sv = sunVis(vP, N); vec3 amb = ambient(vP, N, sv); float nl = max(dot(N, uSun), 0.), along = dot(H, s), f = .04 + .96*pow(1. - nv, 5.);
  vec3 L = alb*(amb + uSunCol*gRed*sv*(nl*.9 + .06)/PI) + .055*amb*(1. + 2.*f) + uSunCol*gRed*sv*exp(-along*along*900.)*(.04 + .5*pow(1. - sat(dot(V, H)), 5.))*smoothstep(-.1, .3, dot(N, uSun))*1.6; c *= k; gl_FragColor = vec4(applyFog(L, vP)*c, c); }`;
// lamps from far away: never smaller than a pixel or two, and as much dimmer as they are drawn too large
const LAMP_V = 'attribute vec4 at; attribute vec3 col; attribute vec2 q; uniform vec4 uLamp; uniform float uPix; uniform vec3 uCam; varying vec2 vQ; varying vec3 vC; void main(){ vec4 w = modelMatrix*vec4(at.xyz, 1.); vec3 v = w.xyz - uCam; float d = length(v), k = floor(at.w + .5), on = k < .5 ? uLamp.x : k < 1.5 ? uLamp.y : k < 2.5 ? uLamp.z : uLamp.y, s = max(k > .5 ? .16 : .07, d*uPix*1.6), a = k > 1.5 && k < 2.5 ? pow(max(dot(normalize(mat3(modelMatrix)*vec3(0., 0., 1.)), v/d), 0.), 24.) : 1.; vC = col*on*a*min(1., .02/(s*s))*smoothstep(1., 9., d); vQ = q; vec4 e = viewMatrix*vec4(w.xyz - v/d*min(.25, d*.2), 1.); e.xy += q*s; gl_Position = projectionMatrix*e; if (on*a < .002) gl_Position = vec4(2., 2., 2., 1.); }';
const LAMP_F = 'varying vec2 vQ; varying vec3 vC; void main(){ float r = dot(vQ, vQ); if (r > 1.) discard; gl_FragColor = vec4(vC*exp(-r*4.5)*(1. - r), 0.); }';
const HULL_D = 'attribute vec4 oc; uniform vec3 uDoor; void main(){ gl_Position = projectionMatrix*(modelViewMatrix*vec4(position + uDoor*step(.002, oc.y), 1.)); }', ROTOR_D = `attribute vec4 oc, nm; ${TURN} void main(){ vec3 p = position, n = nm.xyz; turned(p, n, floor(oc.y*255. + .5), floor(oc.z*255. + .5)); gl_Position = projectionMatrix*(modelViewMatrix*vec4(p, 1.)); }`;

function discs() { // rings of the main and the tail rotor
  const at = [], x = []; for (const [t, R, n, rs] of [[0, SPAN, 72, [.16, .3, .6, 1.1, 2, 3, 4, 4.9, 5.18, SPAN]], [1, TAIL, 36, [.05, .2, .4, .65, .8, TAIL]]]) { const o = at.length / 3, m = rs.length; for (const r of rs) for (let i = 0; i <= n; i++) at.push(r === R ? r * 1.001 : r, i / n * 6.2831853, t); for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) { const a = o + j * (n + 1) + i, b = a + n + 1; x.push(a, b, a + 1, a + 1, b, b + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('at', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(x); return g;
}
const LAMPS = [[-1.29, 1.86, 4.6, 0, 9, .3, .15], [1.29, 1.86, 4.6, 0, .1, 6, 2], [0, 2.66, 7.32, 0, 6, 6, 6], [0, 3.2, 7.18, 1, 160, 5, 2.4], [0, .44, 1.05, 1, 160, 5, 2.4], [-.42, .53, -2.5, 2, 420, 390, 330], [.42, .53, -2.5, 2, 420, 390, 330]];
function lamps() { const at = [], col = [], q = [], x = []; for (const [i, L] of LAMPS.entries()) { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(...L.slice(0, 4)); col.push(...L.slice(4)); q.push(a, b); } x.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); } const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['at', at, 4], ['position', at.filter((_, i) => i % 4 < 3), 3], ['col', col, 3], ['q', q, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(x); return g; }

export class HeliMesh {
  constructor(engine) {
    const e = this.e = engine, V4 = () => ({ value: new THREE.Vector4() }), V3 = () => ({ value: new THREE.Vector3() }), V2 = () => ({ value: new THREE.Vector2() }); this.live = false; this.ready = false; this.near = 70; this.mid = 240; this.M = M4();
    const u = this.u = { uDoor: V3(), uTurn: V2(), uBend: V4(), uHub: V3(), uTail: V3(), uBelow: V4(), uFull: V2(), uLamp: V4(), uSkin: { value: null }, uSigns: { value: null }, uWord: { value: [SIGN.black, SIGN.white].map(s => new THREE.Vector4(...s)) } }, over = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
    const body = near => material({ side: THREE.DoubleSide, vert: BODY_V, frag: BODY_F, defines: near ? { NEAR: 1 } : {}, uniforms: u }), one = (mat, order = 0, still = false) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.matrix = this.M; m.matrixWorld = this.M; m.frustumCulled = false; m.visible = false; m.renderOrder = order; m.userData.still = still; m.userData.late = true; e.scene.add(m); return m; };
    this.hull = one(body(true)); this.far = [one(body(false)), one(body(false))]; this.rotor = one(material({ side: THREE.DoubleSide, vert: ROTOR_V, frag: BODY_F, defines: { NEAR: 1 }, uniforms: u }));
    this.glass = one(material({ side: THREE.DoubleSide, vert: BODY_V, frag: GLASS_F, uniforms: u, ...over }), 60, true); this.disc = one(material({ side: THREE.DoubleSide, vert: DISC_V, frag: DISC_F, uniforms: u, ...over }), 61, true); this.lamp = one(material({ light: false, side: THREE.DoubleSide, vert: LAMP_V, frag: LAMP_F, uniforms: { uLamp: u.uLamp, ...use('uPix', 'uCam') }, ...over }), 62, true);
    const dep = v => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: v, fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }' }); this.dh = dep(HULL_D); this.dr = dep(ROTOR_D); this.all = [this.hull, ...this.far, this.rotor, this.glass, this.disc, this.lamp];
  }
  // the shapes are fetched once, while the mountain is being read
  load() {
    return this.wait ||= Promise.all([file ||= read(), new THREE.TextureLoader().loadAsync(new URL('skin.png', AT).href)]).then(([F, t]) => {
      t.flipY = true; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.premultiplyAlpha = false; t.colorSpace = THREE.NoColorSpace; const u = this.u, e = this.e; u.uSkin.value = t; u.uSigns.value = signs(); u.uHub.value.set(...F.hub); u.uTail.value.set(...F.tail); this.F = F;
      const set = (m, g) => { m.geometry.dispose(); m.geometry = g; m.userData.late = false; }, rg = shape(F, [['hub', 1], ['tailhub', 3], ['arms', 1], ['blade', 2, 0], ['blade', 2, 1], ['blade', 2, 2], ['tailarms', 3]]), rs = new THREE.BufferGeometry(); for (const k in rg.attributes) rs.setAttribute(k, rg.attributes[k]); rs.setIndex(rg.index); set(this.hull, shape(F, [['body'], ['cabin'], ['crew'], ['riders'], ['door', 1]])); set(this.glass, shape(F, [['glass'], ['doorglass', 1]])); set(this.far[0], shape(F, [['mid']])); set(this.far[1], shape(F, [['far']])); set(this.rotor, rg); set(this.disc, discs()); set(this.lamp, lamps());
      this.cast = [e.caster(this.hull, this.dh, 1), e.caster(this.far[0], this.dh, 3, 0), e.caster(this.rotor, this.dr, 2)]; this.cast[2].m.geometry = rs; this.ready = true;
    });
  }
  set visible(v) { this.live = v; if (!v) for (const m of this.all) m.visible = false; }
  // S: p, q of the machine (its mast stands on p, skids at p.y), turn and tail in radians, spin (1 full speed), bend [fore-aft, side, cone], door 0 to 1, lamps; ground: height of the snow below; cam: where it is seen from
  draw(S, cam, ground, time) {
    if (!this.ready) return; const u = this.u, d = cam.position.distanceTo(S.p) * Math.tan(cam.fov * .00872665) / .6, near = d < this.near, w = S.spin; this.live = true; this.M.compose(S.p, S.q, ONE);
    u.uDoor.value.set(-.075 * smooth(0, .12, S.door), 0, 1.06 * smooth(.06, 1, S.door)); u.uTurn.value.set(S.turn, S.tail); const load = S.bend[2]; u.uBend.value.set(S.bend[0], S.bend[1], .203 * load, .35 * (1 - clamp(w * w * 1.25))); u.uFull.value.set(smooth(.22, .55, w), smooth(.22, .55, w)); u.uBelow.value.set(ground, smooth(30, 6, S.p.y - ground), 0, 0);
    const b = time % 1.15; u.uLamp.value.set(S.lamps ? 1 : 0, S.lamps * (b < .07 || b > .17 && b < .22 ? 1 : 0), S.landing || 0, S.lamps ? 1 : 0);
    this.hull.visible = near; this.glass.visible = near; this.far[0].visible = !near && d < this.mid; this.far[1].visible = !near && d >= this.mid; this.rotor.visible = d < this.near * 1.6; this.disc.visible = w > .2; this.lamp.visible = S.lamps > 0; const g = this.rotor.geometry; g.setDrawRange(0, Infinity); if (w > .55) { const F = this.F.P; g.setDrawRange(0, (F.hub.m + F.tailhub.m) * 3); } // at full speed only the head is drawn as a solid thing
    const m = this.cast[1]; m.mesh = near ? this.hull : this.far[d < this.mid ? 0 : 1]; m.minC = near ? 2 : 0;
  }
}
const ONE = new THREE.Vector3(1, 1, 1);
