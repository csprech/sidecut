// The generated snow surfaces: seamless height tiles, drawn once by the graphics card into the layers of one texture. Nothing here is a photograph.
// Each texel holds the slope (rg), the height (b) and one extra value (a) that means something else in every layer.
import * as THREE from 'three';
import { G, fsq, rt } from './shaders.js';

// layer order, metres one tile covers, and how it is packed into 8 bits: slope range, height range, height offset
export const TILES = {
  grain: { size: .85, pack: [1.4, .016, .5] }, // single grains and small clumps. a: how bright this grain happens to be
  crumb: { size: 3.2, pack: [2.0, .07, 0] }, // broken pieces of every size. a: how much loose snow it takes before this one shows
  tracks: { size: 16, pack: [1.2, .09, .55] }, // what other people's skis and boards cut. a: loose snow beside it
  skied: { size: 16, pack: [.8, .20, .42] }, // turns skidded through until the hard base shows: scrapes and the piles beside them. a: 0 scraped bare, .5 untouched, 1 piled
  wind: { size: 8, pack: [1.5, .30, .30] }, // snow carved by the wind, which blows along x: ledges and pointed ridges. a: how hard it is packed
  powder: { size: 3.4, pack: [.55, .062, .5] }, // new snow that has settled: velvety soft swells, and patches of crisp wind ripples
  crust: { size: 4, pack: [1.0, .08, .5] }, // melted by the sun and frozen again: shallow cups with a glazed skin. a: glaze
  sluff: { size: 12, pack: [.85, .18, .5] }, // loose snow that ran down a steep face. Down the slope is -y. a: loose snow beside and below it
  raked: { size: 13, pack: [1.0, .20, .45] }, // hard snow that a blade, a tiller or a rake was drawn over, along y: broken ridges, patches rubbed smooth, frozen crumbs. a: 0 shaved, .5 plain, 1 crumbs
};
export const NAMES = Object.keys(TILES), LAYER = Object.fromEntries(NAMES.map((k, i) => [k, i + '.']));

const NOISE = /* glsl */`
uvec2 pcg(uvec2 v){ v = v*1664525u + 1013904223u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v >> 16u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v >> 16u; return v; }
vec2 rnd(ivec2 c, ivec2 per, int s){ c = ((c % per) + per) % per; return vec2(pcg(uvec2(c.x + s*977, c.y + s*3313)))/4294967295.; }
vec2 rnd(ivec2 c, int per, int s){ return rnd(c, ivec2(per), s); }
float gr(ivec2 c, vec2 f, ivec2 per, int s){ float a = rnd(c, per, s).x*6.2831853; return dot(vec2(cos(a), sin(a)), f); }
float gn(vec2 p, ivec2 per, int s){ p *= vec2(per); ivec2 i = ivec2(floor(p)); vec2 f = p - vec2(i), u = f*f*f*(f*(f*6. - 15.) + 10.); return 1.5*mix(mix(gr(i, f, per, s), gr(i + ivec2(1, 0), f - vec2(1., 0.), per, s), u.x), mix(gr(i + ivec2(0, 1), f - vec2(0., 1.), per, s), gr(i + ivec2(1, 1), f - 1., per, s), u.x), u.y); }
float gn(vec2 p, int per, int s){ return gn(p, ivec2(per), s); }
// low mounds with hollows between them. r rounds the hollows: where they were sharp creases, every mound had an outline and the snow looked stained
float mounds(vec2 p, int per, float r, int s){ float n = gn(p, per, s); return sqrt(n*n + r) - .30 - .5*r; }
// round grains packed side by side: x height, y a number that belongs to the grain
vec2 grains(vec2 p, int per, float R, int s){ vec2 q = p*float(per); ivec2 i = ivec2(floor(q)); vec2 f = q - vec2(i), best = vec2(0.); float cell = TS/float(per); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ ivec2 c = i + ivec2(x, y); vec2 r = rnd(c, per, s), r2 = rnd(c, per, s + 5); vec2 d = (f - vec2(x, y) - r)*cell; float k = R*(.55 + .6*r2.x), h = k*k - dot(d, d); if (h > 0.){ h = sqrt(h) + (r2.y - .5)*R*.5; if (h > best.x) best = vec2(h, rnd(c, per, s + 9).x); } } return best; }
// broken pieces: worn blocks of many sizes, tallest wins. y carries how much loose snow it takes before this one shows
vec2 chunks(vec2 p, int per, float size, float big, int s){ vec2 q = p*float(per); ivec2 i = ivec2(floor(q)); vec2 f = q - vec2(i), best = vec2(0., 1.); float cell = TS/float(per);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ ivec2 c = i + ivec2(x, y); vec2 r = rnd(c, per, s), r2 = rnd(c, per, s + 7), r3 = rnd(c, per, s + 13); vec2 d = (f - vec2(x, y) - .15 - .7*r)*cell; float R = size*(.35 + .65*r2.x*r2.x);
    float a = r3.x*6.2832, m = -9.; for (int k = 0; k < 5; k++){ float b = a + float(k)*1.2566 + (fract(r3.y*float(k + 3)*7.31) - .5)*.8; m = max(m, dot(d, vec2(cos(b), sin(b)))*(1. + .35*fract(r3.x*float(k + 2)*5.7))); }
    float l = mix(length(d), m*1.04, .35 + .5*r2.y)/R, h = l < 1. ? R*.78*pow(1. - l*l*l, .55) : 0.; h *= 1. + .3*dot(d, vec2(cos(a), sin(a)))/R; float t = clamp(mix(r2.y, 1., big), 0.02, 1.); if (h > best.x) best = vec2(h, t); }
  return best; }
// points carved by the wind: a steep nose that faces it (the wind comes from -x), a crest that runs back and dies away, one flank steeper than the other. L length, W half width, H height, metres
float points(vec2 p, ivec2 per, float L, float W, float H, int s){ vec2 q = p*vec2(per); ivec2 i = ivec2(floor(q)); vec2 f = q - vec2(i), cell = TS/vec2(per); float best = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -2; x <= 0; x++){ ivec2 c = i + ivec2(x, y); vec2 r = rnd(c, per, s), r2 = rnd(c, per, s + 3); vec2 d = (f - vec2(x, y) - r)*cell; float k = .45 + .55*r2.x, t = d.x/(L*k); if (t <= 0. || t >= 1.) continue;
    float w = W*k*pow(t, .42)*(1. + .5*t), v = d.y/w + (r2.y - .5)*.7*(1. - t), side = v*(r2.y < .5 ? 1. : -1.); if (abs(v) >= 1.) continue; float cs = side > 0. ? 1. - smoothstep(.0, .85, side) : pow(1. + side, .8); best = max(best, H*k*r2.x*smoothstep(0., .10, t)*pow(1. - t, 1.25)*cs); } return best; }
`;
const HEIGHTS = {
  grain: `vec2 k = p + vec2(gn(p, 21, 8), gn(p, 21, 9))*.010; vec2 a = grains(k, 330, .0021, 3), b = grains(p, 150, .0040, 7); float c = gn(p, 9, 1)*.0022 + gn(p, 23, 2)*.0022 + gn(p, 52, 4)*.0014 + gn(p, 110, 5)*.0007, cl = smoothstep(-.1, .45, gn(p, 14, 12)); float h = max(a.x*.8, b.x*cl*.9); return vec4(h + c, a.x > b.x*cl ? a.y : b.y, 0., 1.);`,
  crumb: `vec2 b = vec2(0., 1.); vec2 c = chunks(p, 11, .058, .74, 31); if (c.x > b.x) b = c; c = chunks(p, 23, .033, .46, 32); if (c.x > b.x) b = c; c = chunks(p, 47, .018, .16, 33); if (c.x > b.x) b = c; c = chunks(p, 101, .0092, 0., 34); if (c.x > b.x) b = c; float n = gn(p, 40, 41)*.4 + gn(p, 95, 42)*.35 + gn(p, 190, 43)*.25; return vec4(b.x*(1. + n*.20), b.y, 0., 1.);`,
  // paired skis and carved lines, the newest cutting the older ones. Each fades in and out where the rider was light on the snow
  tracks: `float h = 0., deb = 0.; float x = p.x*TS, z = p.y;
    for (int i = 0; i < 10; i++){ vec2 a = rnd(ivec2(i, 1), 997, 60), b = rnd(ivec2(i, 2), 997, 61), c = rnd(ivec2(i, 3), 997, 62), e = rnd(ivec2(i, 4), 997, 63); float m = a.y < .10 ? 1. : a.y < .20 ? -1. : 0., A = .4 + 1.9*b.x*b.x, B = (c.x < .5 ? .5 : .12)*b.y, w = 6.2831853, k3 = c.x < .5 ? 3. : 2.;
      float xc = a.x*TS + m*z*TS + A*sin(w*z + c.y*w) + B*sin(w*k3*z + e.x*w), dx = m*TS + A*w*cos(w*z + c.y*w) + B*w*k3*cos(w*k3*z + e.x*w); float s = x - xc; s -= TS*floor(s/TS + .5); s /= sqrt(1. + dx*dx/(TS*TS)); if (abs(s) > .8) continue;
      float on = smoothstep(-.32, .12, gn(vec2(.37 + float(i)*.0137, z), 4, 70 + i) + e.y*.35); if (on <= 0.) continue; float n = gn(p, 60, 53), n2 = gn(p, 150, 54), kind = e.x, wear = .55 + .45*a.x;
      if (kind < .62){ float sep = .09 + .16*b.y*b.y + .05*gn(vec2(a.x, z), 6, 80), lean = (e.y - .5)*2.; for (int k = -1; k <= 1; k += 2){ float o = s - float(k)*sep, u = abs(o) + n*.003, dp = .011*wear*on, in_ = smoothstep(.040, .031, u); h = mix(h, min(h, -dp*(1. - .5*lean*o/.035)), in_*on); h += .0045*on*wear*smoothstep(.030, .042, u)*smoothstep(.085, .042, u)*(.6 + n); deb = max(deb*(1. - in_*on), .30*on*smoothstep(.034, .05, u)*smoothstep(.14, .05, u)); } }
      else { float wd = .022 + .035*b.y, u = s/wd, sg = dx/sqrt(dx*dx + .10), dp = (.014 + .016*a.x)*on, in_ = smoothstep(1.15, .85, abs(u) + n*.12)*on; h = mix(h, min(h, -dp*(.55 + .45*clamp(u, -1., 1.)*sg)), in_); float o = abs(s) - wd, sd = .5 + .5*sg*sign(s); h += dp*.60*sd*smoothstep(-.004, .012, o)*exp(-max(o, 0.)/.035)*(.7 + 1.1*n); deb = max(deb*(1. - in_), .60*on*sd*smoothstep(-.005, .01, o)*exp(-max(o, 0.)/.08)); } }
    return vec4(h, clamp(deb, 0., 1.), 0., 1.);`,
  // skidded turns are crescents: the snow is scraped off the inside and lies in a bank along the outside, combed the way the edge went
  // Between the scrapes lie low mounds of three sizes with soft hollows between them: what is left of cut-up snow once it has been ridden all day
  skied: `float n0 = gn(p, 5, 20)*.6 + gn(p, 11, 21)*.4, h = n0*.050 + gn(p, 27, 22)*.008; { vec2 m = p + vec2(gn(p, 9, 24), gn(p, 9, 25))*.020; h += mounds(m, 13, .045, 26)*.070 + mounds(m, 29, .012, 27)*.017 + mounds(m, 61, .012, 28)*.0055 + gn(p, 131, 29)*.0024; } float al = .5 + n0*.10; vec2 P0 = p*TS; float n = gn(p, 7, 53)*.7 + gn(p, 23, 55)*.3, n2 = gn(p, 61, 56)*.6 + gn(p, 140, 54)*.4;
    for (int i = 0; i < 40; i++){ vec2 a = rnd(ivec2(i, 1), 997, 160), b = rnd(ivec2(i, 2), 997, 161), c = rnd(ivec2(i, 3), 997, 162); float R = 4. + 9.*b.x, sg = c.x < .5 ? -1. : 1., half_ = (1.2 + 2.6*c.y)/R, wd = .08 + .36*b.y*b.y; float tl = (fract(c.x*17.3) - .5)*1.3; vec2 ax = vec2(cos(tl), sin(tl))*sg, d = P0 - a*TS; d -= TS*floor(d/TS + .5); d += ax*R; float l = length(d), an = atan(d.y*ax.x - d.x*ax.y, dot(d, ax)); if (abs(an) > half_*1.1 || abs(l - R) > 1.4) continue;
      float t = an/half_, env = smoothstep(1., .35, abs(t))*(.6 + .4*fract(a.x*31.)), w = wd*env*(1. + .35*n), s = l - R; float in_ = smoothstep(.022, -.030, abs(s) - w + n2*.012)*smoothstep(.03, .30, env); float comb = gn(vec2(fract(l*.23), p.y + a.x), ivec2(64, 3), 90)*.0032 + gn(vec2(fract(l*.23), p.y), ivec2(190, 7), 91)*.0018; h = mix(h, h - .020*env + comb, in_*.94); al = mix(al, .02, in_*env);
      float q = s - w; float bank = env*smoothstep(-.02, .045, q + n2*.012)*exp(-max(q, 0.)/(.07 + .11*b.y)); h += .042*bank*(.6 + .9*n + .55*n2); al = mix(al, 1., clamp(bank*1.1, 0., 1.)); }
    return vec4(h, clamp(al, 0., 1.), 0., 1.);`,
  // the wind cuts layers back to hard ledges and leaves points that face into it, with feathered sastrugi ripples across exposed flanks. Size after Kochanski et al. 2019 (The Cryosphere 13), scaled down to what a board rides over
  wind: `vec2 w = vec2(gn(p, 5, 120), gn(p, 6, 121))*.014 + vec2(gn(p, 19, 122), gn(p, 23, 123))*.0045, q = p + w; float on = smoothstep(-.35, .30, gn(p, 2, 130) + .5*gn(p, 5, 131)), big = points(q, ivec2(4, 11), 2.3, .37, .145, 124), mid = points(q + .37, ivec2(8, 25), 1.05, .16, .068, 125), low = points(q + .71, ivec2(19, 60), .42, .064, .026, 126);
    float base = gn(p, 2, 127)*.032 + gn(p, ivec2(3, 7), 128)*.022, h = base + max(big, mid*.9)*on + low*(.35 + .65*on)*.78; float t = (h + gn(p, 9, 132)*.010 + gn(p, 21, 135)*.005)/.017, f = fract(t), led = (floor(t) + smoothstep(.0, .32, f))*.017; h = mix(h, led, .28*on*smoothstep(-.1, .35, gn(p, 6, 134)));
    // Scour cuts through thin layers. Each lower lip follows the same
    // contour a little further inside the hollow.
    float scoop = gn(q, ivec2(4, 13), 136) + gn(q, ivec2(8, 27), 137)*.23;
    float cut = smoothstep(.08, .19, scoop)*.014 + smoothstep(.21, .35, scoop)*.021 + smoothstep(.42, .51, scoop)*.009;
    cut *= on*(1. - smoothstep(.0, .045, h - base));
    // Feathered patches of crisp asymmetric wind-carved sastrugi ripples transitioning out of velvety snow.
    float rx = q.x + gn(q, ivec2(4, 9), 138)*.034 + gn(q, ivec2(11, 21), 139)*.010, rph = 6.2831853*(rx*22. + gn(q, ivec2(3, 6), 140)*.52);
    float ripMask = smoothstep(-.05, .52, gn(q, ivec2(3, 5), 141) + .35*gn(q, ivec2(7, 13), 142))*(.28 + .72*on);
    float rip = (sin(rph) - .28*sin(2.*rph) + .08*sin(3.*rph))*.0036*ripMask;
    float e = gn(q, ivec2(8, 84), 129)*.0024 + gn(q, ivec2(24, 210), 133)*.0010;
    return vec4(h + rip + e - cut, clamp(.34 + (h - base)*9. + .38*on + cut*5. + ripMask*.12, 0., 1.), 0., 1.);`,
  // Fine snow gathers in velvety swells that transition into short feathered trains of crisp asymmetric wind ripples.
  powder: `float swell = gn(p, ivec2(3, 2), 139)*.015 + gn(p, ivec2(6, 5), 140)*.0065;
    float fine = gn(p, 17, 141)*.0015 + gn(p, 41, 142)*.00075 + gn(p, 97, 164)*.00038 + gn(p, 211, 165)*.00018;
    float on = smoothstep(-.06, .54, gn(p, 3, 143) + .35*gn(p, 8, 144));
    float x = p.x + gn(p, 3, 145)*.045 + gn(p, 7, 146)*.015 + gn(p, 17, 147)*.0028;
    float phase = 6.2831853*(x*19. + gn(p, ivec2(4, 2), 148)*.44);
    float feather = .65 + .35*gn(p, ivec2(5, 13), 149);
    float crest = sin(phase) - .30*sin(2.*phase) + .08*sin(3.*phase);
    return vec4(swell + fine + crest*.0028*on*feather, on, 0., 1.);`,
  // Soft braided sluff channels: widen organically downslope with gentle powdery levees and fan-out debris lobes, avoiding scratchy razor lines.
  sluff: `vec2 P0 = p*TS; float n = gn(p, 28, 53), n2 = gn(p, 84, 54), n3 = gn(p, 180, 55), w6 = 6.2831853, al = 0.;
    float h = gn(p, 4, 170)*.015 + gn(p, 11, 171)*.0065 + gn(p, ivec2(52, 7), 172)*.0014*smoothstep(-.15, .45, gn(p, 3, 174)) + n2*.0010 + n3*.0004;
    for (int i = 0; i < 18; i++){ vec2 a = rnd(ivec2(i, 1), 997, 176), b = rnd(ivec2(i, 2), 997, 177), c = rnd(ivec2(i, 3), 997, 178);
      float len = TS*(.24 + .52*b.x), y = a.y*TS - P0.y; y -= TS*floor(y/TS); if (y > len + 1.5) continue; float t = min(y/len, 1.);
      float xc = a.x*TS + .26*sin(w6*(p.y + c.x)) + .09*sin(w6*(3.*p.y + c.y)) + .024*sin(w6*(7.*p.y + b.x)), s = P0.x - xc; s -= TS*floor(s/TS + .5); if (abs(s) > 1.8) continue;
      float w = (.09 + .32*b.y*b.y)*(.22 + .78*pow(max(t, 1e-5), .62)), on = smoothstep(0., .10, t)*smoothstep(1.04, .86, y/len), dp = (.008 + .028*b.y*b.y)*on, u = abs(s) + n*.024 + n2*.010;
      float in_ = smoothstep(w*1.38 + .035, w*.35, u)*on, comb = gn(p, ivec2(88, 6), 179)*.0014;
      h = mix(h, h*.65 - dp*(1. - .35*min(s*s/(w*w*1.4), 1.)) + comb, in_*.82); al *= 1. - in_*.72;
      float o = u - w*.95, bank = on*smoothstep(-.025, .09 + .24*w, o)*exp(-max(o, 0.)/(.095 + .65*w));
      h += (.0035 + .26*dp)*bank*(.65 + .60*n + .35*n2); al = max(al, .56*bank);
      vec2 e = vec2(s/(w*2.6 + .16), (y - len)/(w*4.2 + .34)); float r = exp(-dot(e, e)*1.1)*(.45 + .55*step(.20, c.y));
      h += r*(.010 + .34*(.008 + .028*b.y*b.y))*(.85 + .65*n + .40*n2); al = max(al, smoothstep(.10, .60, r)*.90); }
    for (int i = 0; i < 10; i++){ vec2 a = rnd(ivec2(i, 4), 997, 181), b = rnd(ivec2(i, 5), 997, 182); float len = .9 + 3.6*b.x*b.x, y = a.y*TS - P0.y; y -= TS*floor(y/TS); if (y > len + .25) continue; float s = P0.x - a.x*TS - .04*sin(y*2.6 + b.y*6.) - .014*sin(y*6.4); s -= TS*floor(s/TS + .5); if (abs(s) > .20) continue; float R = .018 + .044*b.y*b.y, t = min(y/len, 1.), st = .14 + R*2.4, f = abs(fract(y/st) - .5)*2.;
      h -= R*.18*t*smoothstep(R*1.45, R*.35, abs(s) + n2*.006)*smoothstep(.96, .30, f)*step(y, len); float q = R*R - s*s - (y - len)*(y - len); if (q > 0.) h = max(h, h*.55 + sqrt(q)*.95); }
    return vec4(h, clamp(al, 0., 1.), 0., 1.);`,
  // The teeth never run far: every ridge wavers, breaks off and starts again beside itself, and where the tool was lifted or a board slid over it there is a smooth patch
  raked: `vec2 q = p + vec2(gn(p, ivec2(6, 4), 190)*.0085 + gn(p, ivec2(17, 9), 191)*.0024, 0.); float on = smoothstep(-.32, .30, gn(p, 6, 192) + .55*gn(p, 15, 193)), hard = smoothstep(.10, .46, gn(p, ivec2(9, 5), 189) + .35*gn(p, 26, 188));
    float a = gn(q, ivec2(72, 6), 194), b = gn(q + .31, ivec2(158, 17), 195), c = gn(q, ivec2(370, 46), 196), n = gn(p, 90, 187), n2 = gn(p, 210, 186);
    float line = ((.42 - abs(a))*.0215 + (.36 - abs(b))*.0095)*(1. + n*.55) + c*.0020, swell = gn(p, 4, 197)*.030 + gn(p, 9, 198)*.040 + mounds(p, 21, .030, 199)*.034;
    float h = swell + line*(.22 + .78*on)*(1. - .85*hard) + (n*.0016 + n2*.0009)*(1. - .7*hard) - hard*.0040;
    float much = smoothstep(.02, .52, gn(p, 8, 185) + .5*gn(p, 19, 184))*(1. - hard); vec2 k = chunks(p, 67, .036, .30, 200), k2 = chunks(p + .5, 139, .019, .10, 201); float k1 = k.x*step(k.y, much*.62), kk = k2.x*step(k2.y, much*1.15); h += max(k1, kk)*.62;
    return vec4(h, clamp(.5 - .42*hard + .5*much*(.6 + .8*n), 0., 1.), 0., 1.);`,
  crust: `vec2 q = p + vec2(gn(p, 13, 150), gn(p, 13, 151))*.026 + vec2(gn(p, 37, 158), gn(p, 37, 159))*.005; float per = 21., sum = 0.; vec2 u = q*per; ivec2 i = ivec2(floor(u)); vec2 f = u - vec2(i); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ ivec2 c = i + ivec2(x, y); vec2 r = rnd(c, 21, 152); float z = rnd(c, 21, 160).x; vec2 d = f - vec2(x, y) - .08 - .84*r; sum += exp(-9.*(dot(d, d)*(.7 + .6*z) + .10*z)); }
    float cup = clamp(-log(max(sum, 1e-6))/9., -.05, .6), on = smoothstep(-.25, .45, gn(p, 3, 153) + .35*gn(p, 7, 161)), fine = gn(p, 60, 154)*.0010 + gn(p, 130, 155)*.0006, swell = gn(p, 4, 156)*.012 + gn(p, 10, 162)*.005; return vec4(swell + (cup - .12)*.060*on*(.6 + .6*gn(p, 9, 163)) + fine, clamp(.80 - cup*1.5 + .3*gn(p, 8, 157), 0., 1.), 0., 1.);`,
};

const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.Camera(), mesh = new THREE.Mesh(tri), sc = new THREE.Scene(); mesh.frustumCulled = false; sc.add(mesh);
// draw one full-screen pass into one layer of an array texture
export function toLayer(r, m, target, layer) { mesh.material = m; r.setRenderTarget(target, layer); r.render(sc, cam); }

// Shaders are built on other threads from the moment they are asked for. Asking early, while the mountain is being made, means that the first picture does not have to wait for them
// flat: materials for shapes without normals, lit: with them (three.js builds the two differently)
const wT = rt(4, 4), wG = new THREE.PlaneGeometry(2, 2); export function warm(r, flat, lit = []) { const s = new THREE.Scene(), t = r.getRenderTarget(); for (const m of flat) s.add(new THREE.Mesh(tri, m)); for (const m of lit) s.add(new THREE.Mesh(wG, m)); r.setRenderTarget(wT); r.compile(s, cam); r.setRenderTarget(t); }
const field = NAMES.map(k => fsq(`#define TS ${TILES[k].size.toFixed(2)}\n` + NOISE + `vec4 field(vec2 p){ ${HEIGHTS[k]} } void main(){ gl_FragColor = field(vUv); }`, {})), slopes = fsq(`uniform sampler2D t; uniform vec4 k;
#define A(x, y) texelFetch(t, ((p + ivec2(x, y)) + s) % s, 0)
      void main(){ ivec2 s = textureSize(t, 0), p = ivec2(gl_FragCoord.xy); vec4 c = A(0, 0); vec2 g = vec2(A(1, 0).r - A(-1, 0).r, A(0, 1).r - A(0, -1).r)*float(s.x)/(2.*k.x); gl_FragColor = vec4(clamp(g/k.y, -1., 1.)*.5 + .5, clamp(c.r/k.z + k.w, 0., 1.), c.g); }`, { t: { value: null }, k: { value: new THREE.Vector4() } });
export const tileMats = [...field, slopes];
export function bakeTiles(r, n) {
  const N = NAMES.length, opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, a = new THREE.WebGLRenderTarget(n, n, opt);
  const out = new THREE.WebGLArrayRenderTarget(n, n, N, { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.min(8, r.capabilities.getMaxAnisotropy()) });
  slopes.uniforms.t.value = a.texture; NAMES.forEach((k, i) => { const { size, pack: [S, H, O] } = TILES[k]; toLayer(r, field[i], a, 0); slopes.uniforms.k.value.set(size, S, H, O); out.texture.mipmapsAutoUpdate = i === N - 1; toLayer(r, slopes, out, i); });
  a.dispose(); r.setRenderTarget(null); return out;
}
G.uSnowT = { value: null };
