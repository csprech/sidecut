// Flutings: on faces too steep for snow to rest, what slides down all winter cuts runnels, and between them thin crests stay standing. Worked out once per place on the net of the field (1 m), and added to its normal map.
// Waves across the slope whose crests run down it, bend with it and join where the runnels do. Sums of short waves after C. John, Eroded Terrain Noise (2018); every cell has its own spacing and strength, or they line up in rows.
// Out: the slope they add (east, south) and where in a wave the spot lies: 1 crest, -1 runnel
export const FLUTES = /* glsl */`uniform highp sampler2D h; uniform sampler2D rk, uNoise; uniform float on;
float a(vec2 p){ return texelFetch(h, ivec2(clamp(p, vec2(0.), vec2(1023., 2047.))), 0).r; }
vec2 gr(vec2 p, float e){ return vec2(a(p + vec2(e, 0.)) - a(p - vec2(e, 0.)), a(p + vec2(0., e)) - a(p - vec2(0., e)))/(2.*e); }
vec2 h22(vec2 p){ vec3 q = fract(p.xyx*vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz)*q.zy); }
float rill(vec2 q, vec2 d, float spread){ vec2 i = floor(q), f = q - i, dn = vec2(d.y, -d.x), z = vec2(0.); for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++){ vec2 o = vec2(x, y), k = h22(i + o), r = f - o - (k - .5)*.92; float rc = dot(r, d), rd = dot(r, dn), w = max(0., 1. - (rc*rc*1.45 + rd*rd)*.44), t = rc*(5.2 + spread*fract(k.x*7.3 + k.y*3.1))*1.65; z += w*w*(.42 + 1.15*fract(k.x*3.7 + k.y*9.1))*vec2(cos(t), sin(t)); } return atan(z.y, z.x); }
void main(){ vec2 p = gl_FragCoord.xy, g = (gr(p, 5.)*2. + gr(p, 9.) + gr(p, 14.))*.25; float s = length(g), edge = min(min(p.x, 1024. - p.x), min(p.y, 2048. - p.y)), m = smoothstep(.72, 1.15, s)*smoothstep(4., 40., edge);
  if (on > .5){ float r = 0.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) r += texelFetch(rk, ivec2(clamp(p + vec2(i, j)*3., vec2(0.), vec2(1023., 2047.))), 0).r/9.; m *= 1. - smoothstep(.10, .45, r); } else m *= smoothstep(1.35, 1.0, s);
  vec2 sum = vec2(0.); float sig = 0., ws = 1e-3; if (m > .01){ float n = textureLod(uNoise, p*.0036, 0.).r, n2 = textureLod(uNoise, p*.0083 + .37, 0.).r, big = smoothstep(.88, 1.65, s); vec2 q = g;
    // Three organic rib scales: broad sweeping primary spines, secondary branching ribs, and crisp fine creases.
    // Profile (0.50 + 0.78*u)*(1 - u^2) yields a sharp-peaked crest with full pillowy convex walls curving smoothly into the runnel.
    for (int i = 0; i < 3; i++){ float l = i == 0 ? 17.5 : i == 1 ? 8.4 : 4.1, w = i == 0 ? 1. : i == 1 ? .56 : .24*big, sp = i == 0 ? 2.4 : i == 1 ? 3.2 : 3.6;
      vec2 d = vec2(-q.y, q.x)/max(length(q), .1); float t = rill(p/(l*1.65) + float(i)*17.3, d, sp), u = abs(t)/3.14159265, prof = (.50 + .78*u)*(1. - u*u);
      float vary = .30 + 1.40*smoothstep(.26, .70, mix(n, n2, i == 0 ? .22 : .55)), am = m*mix(.016, .048, big)*vary*w;
      vec2 e = d*am*(-8.4*prof*sign(t)); sum += e; q += e*(i == 0 ? .85 : .55); sig += w*cos(t)*m; ws += w; } sig /= ws; }
  gl_FragColor = vec4(clamp(vec3(sum, sig), -1., 1.)*127./255. + 128./255., 1.); }`;
