// How rock breaks. It parts along three sets of faces: the beds, and two sets of joints that stand across them. What frost has left of a wall is a pattern of blocks that stand out by different amounts, with ledges on top of them and dark corners beside them.
// The pattern is one of bricks in space, so every wall that cuts through it shows other lines. The same numbers shape the real blocks near the camera (crags.js), draw them where they are only drawn (shaders.js), and give the edge between rock and snow (ground.js); the last one in plain JavaScript too, because the board has to meet the rock where the eye sees it.
import { smooth } from './util.js';
export const BLOCKS = /* glsl */`
vec3 bkHash(vec3 p){ p = fract(p*vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx)*p.zyx); }
vec2 bkA(){ return normalize(vec2(uRockS.w, -uRockS.z) + vec2(.19, .27)); }
vec3 bkAt(vec3 P, float n, float n3){ vec2 a = bkA(), b = a*.56 + vec2(-a.y, a.x)*.83; n -= .5; n3 -= .5; return vec3(dot(P.xz, a) + P.y*.18 + n*2.2 + n3*.24, P.y + dot(P.xz, uRockS.zw) + n3*.20 - n*1.3, dot(P.xz, b) - P.y*.12 - n*1.8 + n3*.26); } // x and z: metres across the joints, y: metres across the beds
vec3 bkSize(){ return vec3(uRockP.z*2.6 + 1.5, 1./abs(uRockP.y), uRockP.z*3.4 + 1.5)*vec3(1. + .6*uRockP.x, 1., 1. + .8*uRockP.x); } // the big blocks. The next smaller ones are a quarter of that, and in lava that cooled slowly (step below 0) columns as high as the bed
#define BK2 (uRockP.y < 0. ? vec3(.125, 1., .098) : vec3(.27, .23, .31))
float bkAmp(vec3 S){ return .24*min(S.x, S.y*1.3); } // metres by which they stand out
vec3 bkId(vec3 q, vec3 S, out vec3 f){ vec3 u = q/S; float row = floor(u.y); u.xz += fract(row*vec2(.618034, .414214)); f = fract(u); return floor(u); }
float bkOut(vec3 q, vec3 S){ vec3 f; return bkHash(bkId(q, S, f)).x; }
float bkRise(vec3 q, vec3 S){ vec3 f, r = bkHash(bkId(q, S, f)); return bkAmp(S)*r.x + dot((f - .5)*S, r.yzx - .5)*.42; }
float bkBare(float rock, float wide, vec3 q, float n2, float n3, float px){ vec3 S = bkSize(); float a = rock*.55 + wide*.45; return a + min(1., min(a, 1. - a)*5.)*((bkOut(q, S) - .5)*.50*smoothstep(.5, .2, px/S.y) + (bkOut(q, S*BK2) - .5)*.26*smoothstep(.5, .2, px/S.y/BK2.y) + (n2 - .5)*.12 + (n3 - .5)*.16); } // bare where this is more than a half. px: metres covered by one pixel
`;
// drawn blocks. h: metres that this spot stands out, g: how that changes from place to place, cav: 1 in the open, less in cracks and corners, led: snow lying on a ledge, tone: blocks differ a little in colour
export const DRAWN = /* glsl */`
struct Crag { float h, cav, led, tone, edge; vec3 g; };
void bkDraw(vec3 q, vec3 S, float px, float geo, inout Crag c){ float on = smoothstep(.42, .13, px/min(S.x, S.y)); if (on < .01) return; vec3 f, id = bkId(q, S, f), r = bkHash(id), s = step(.5, f)*2. - 1., b = (.5 - abs(f - .5))*S, g; float A = bkAmp(S), w = .05 + .02*A;
  vec3 g2, up = vec3(q.x, q.y + s.y*b.y*1.02, q.z); vec3 dh = (r.x - vec3(bkHash(id + vec3(s.x, 0., 0.)).x, bkHash(bkId(up, S, g2)).x, bkHash(id + vec3(0., 0., s.z)).x))*A, hi = max(dh, 0.), lo = max(-dh, 0.); w = max(w, px*1.2);
  c.g += on*((r.yzx - .5)*.42*(1. - geo) - s*smoothstep(vec3(w*2.2), vec3(0.), b)*sat(hi/(.25*A))*vec3(1., s.y > 0. ? .9 : 1.1, 1.)); // the lean of its face, and worn edges where it stands out over the next one
  vec3 k = exp(-b/(.34*lo + .02 + px))*sat(lo/(.2*A)); c.cav *= 1. - on*.62*max(k.x, max(k.z, s.y > 0. ? k.y : 0.)); // dark in the corner beside a block that stands further out, and under one
  vec3 j = smoothstep(vec3(.045 + px), vec3(.006), b)*smoothstep(.06, .6, abs(dh)/A); c.cav *= 1. - on*.55*smoothstep(.65, .12, px)*max(j.x, max(j.y, j.z)); // joints. From far away a crack is thinner than a pixel: drawn as wide as one, a wall looked tiled
  float L = s.y > 0. ? hi.y*.42 : lo.y*.62; c.led = max(c.led, on*smoothstep(.03, .16, L)*smoothstep(L, L*.45, b.y + (r.y - .5)*.1)); c.edge = max(c.edge, on*sat(hi.x + hi.z)/A*smoothstep(.5, .0, min(b.x, b.z)));
  c.tone += on*(r.z - .5); c.h += on*(A*r.x + dot((f - .5)*S, r.yzx - .5)*.42); }
`;
// the twin of bkBare for the physics. k: what the place is made of (stoneOf), ns: the noise the shaders read
const F = Math.fround, fr = v => { v = F(v); return F(v - Math.floor(v)); };
function hash(x, y, z) { x = fr(F(x) * F(.1031)); y = fr(F(y) * F(.1030)); z = fr(F(z) * F(.0973)); const d = F(F(x * F(y + F(33.33))) + F(F(y * F(x + F(33.33))) + F(z * F(z + F(33.33))))); x = F(x + d); y = F(y + d); z = F(z + d); return fr(F(F(x + y) * z)); }
const out = (q, S) => { const y = q[1] / S[1], row = Math.floor(y); return hash(Math.floor(q[0] / S[0] + fr(row * .618034)), row, Math.floor(q[2] / S[2] + fr(row * .414214))); };
export function bareIn(k, rock, wide, x, y, z, ns) {
  const [lx, lz] = k.lean, l = Math.hypot(lz + .19, -lx + .27) || 1, ax = (lz + .19) / l, az = (-lx + .27) / l, bx = ax * .56 - az * .83, bz = az * .56 + ax * .83, n = ns(x * .031 + y * .017, z * .031 + y * .017) - .5, n2 = ns(x * .021 + .3, z * .021 + .3) - .5, n3 = ns(x * .083 - y * .047 + .19, z * .083 - y * .047 + .19) - .5;
  const q = [x * ax + z * az + y * .18 + n * 2.2 + n3 * .24, y + x * lx + z * lz + n3 * .20 - n * 1.3, x * bx + z * bz - y * .12 - n * 1.8 + n3 * .26], S = [(k.joint * 2.6 + 1.5) * (1 + .6 * k.beds), k.step || 5, (k.joint * 3.4 + 1.5) * (1 + .8 * k.beds)];
  const a = rock * .55 + wide * .45; return smooth(.40, .60, a + Math.min(1, a * 5, 5 - a * 5) * ((out(q, S) - .5) * .50 + (out(q, k.columns ? [S[0] * .125, S[1], S[2] * .098] : [S[0] * .27, S[1] * .23, S[2] * .31]) - .5) * .26 + n2 * .12 + n3 * .16));
}
