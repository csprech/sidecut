import { furniture, shops, sidewalk } from './street.js';
import { K, SHOP, SIGN } from './build.js';
import { DARK, WHITE } from './site.js';
import { rng } from '../util.js';

const steel = [.087, .113, .14], amber = [1, .48, .09], pink = [1, .024, .18], blue = [.015, .62, 1];
const paint = [[.57, .085, .035], [.08, .26, .25], [.83, .42, .08], [.68, .6, .42], [.26, .08, .06]];
const neon = [pink, blue, amber, [.65, .06, 1], [.055, 1, .65], [1, .11, .035]];
const rectangle = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];

function city(S, s) {
  const tokyo = s.park === 'tokyo', brook = s.park === 'brooklyn', town = !brook && !tokyo;
  const R = rng(s.base.seed * 37), pick = a => a[Math.floor(R() * a.length)];
  for (const { x, z, w, d, h, row } of s.blocks) {
    const F = S.at(x, z, 0, S.T.ground(x, z)), { g, p, box, bar } = F;
    const a = w / 2, b = d / 2, side = -Math.sign(x), edge = a * side;
    const col = town ? pick(paint) : brook ? pick([[.35, .1, .048], [.19, .067, .044], [.31, .195, .11]]) : pick([steel, [.29, .3, .33], [.075, .135, .19], [.21, .19, .22]]);
    const floors = Math.round(h / 3.5) + 1, pitch = town ? 3.1 : brook ? 2.8 : 2.2;
    const tile = town ? 3 : brook ? 2 : R()<.48 ? 0 : 1;
    g.pen(K.upper);
    const corners = [[-a, -b], [a, -b], [a, b], [-a, b]];
    corners.forEach(([u, v], i) => {
      const [l, r] = corners[(i + 1) % 4];
      g.quad(p(u, -4, v), p(l, -4, r), p(l, h, r), p(u, h, v), col, [tile%2,1-Math.floor(tile/2)], null, rectangle(Math.round((i % 2 ? d : w) / pitch), floors));
    });
    g.pen(K.frame); box(0, h, 0, w + .55, .46, d + .55, DARK);
    if (town) {
      for (const k of [-1, 1]) {
        g.pen(K.board);
        g.quad(p(k*a, h, -b), p(k*a, h, b), p(k*a, h+3.7, 0), p(k*a, h+3.7, 0), col, [.65, 0]);
        g.pen(K.snow);
        g.quad(p(-a-.48,h,k*(b+.5)), p(a+.48,h,k*(b+.5)), p(a+.48,h+4,0), p(-a-.48,h+4,0), WHITE, [.8,0]);
      }
      g.pen(K.stone); box(3, h + 3, 2, 1, 3, .86, steel);
      g.pen(K.frame);
      for (const k of [-1, 1]) bar([edge, h, b*k], [edge, h+3.7, 0], .17, WHITE);
    } else {
      g.pen(K.snow); box(0, h + .3, 0, w + .48, .17, d + .48, WHITE);
      g.pen(K.frame); box(1, h + 1.3, -1, 6, 2, 4, steel);
      if (brook && R() < .45) { // rooftop water tank and its trestle
        for (const u of [-2, 2]) for (const v of [-2, 2]) bar([u,h,v], [u*.7,h+4,v*.7], .15, DARK);
        g.pen(K.batten); g.tube([p(0,h+3),p(0,h+8)], 2.45, [.24,.15,.095], [.7,0], 12);
        g.pen(K.frame); for (const y of [3.2, 5.6, 7.8]) g.tube([p(0,h+y),p(0,h+y+.14)], 2.49, DARK, [.45,.5], 12);
        g.pen(K.snow); g.tube([p(0,h+8),p(0,h+9.6)], t => .02 + 2.8*(1-t), WHITE, [.8,0], 12);
      }
    }
    if (row > 1) continue;
    const front = edge, out = Math.sign(front);
    shops(F, front, d, s.park, R, row > 0);
    if (row===0) shops(F, -front, d, s.park, R, true);
    if (tokyo && R() < .74) {
      const H = 2.5 + R()*2.5, v = -b + 1, c = front + out*1.08;
      const left = c - H*.145, right = c + H*.145, y = 4.6;
      g.pen(K.frame); box(c, y+H/2, v, right-left+.08, H+.09, .29, DARK);
      for (const t of [.2,.86]) bar([front,y+t*H,v],[c,y+t*H,v],.065,steel);
      g.pen(K.snow); box(c,y+H+.088,v,right-left+.12,.11,.34,WHITE);
      g.pen(K.marquee);
      const [u, t, du, dy] = pick(SHOP);
      g.quad(p(left,y,v-.15), p(right,y,v-.15), p(right,y+H,v-.15), p(left,y+H,v-.15),
        pick(neon).map(x => .085+.53*x), [.3,0], null, rectangle(du,dy).map(([i,j]) => [u+i,t+j]));
    } else if (brook) {
      g.pen(K.frame);
      for (let y = 5; y < h-2; y += 3.6) {
        box(front+out*.7, y, 0, 1.5, .16, 6, DARK);
        bar([front+out*1.4,y+1,-3], [front+out*1.4,y+1,3], .06, DARK);
        for (const v of [-3,0,3]) bar([front+out*1.4,y,v],[front+out*1.4,y+1,v],.05,DARK);
        for (let i=-2.5;i<=2.5;i+=1) bar([front+out*1.4,y,i],[front+out*1.4,y+1,i],.023,DARK);
        if (y > 5) {
          for (const k of [.6,1.34]) bar([front+out*k,y-3.6,-2],[front+out*k,y,2],.066,DARK);
          for (let j=0; j<14; j++) box(front+out,y-3.6+j*3.6/14,-2+j*4/14,.88,.062,.32,steel);
        }
      }
    }
  }
  furniture(S); sidewalk(S,s);
  const w = s.street;
  for (const [x,z,h,r,kind] of s.posts) {
    if (kind === 'planter') continue;
    const side = Math.sign(x), F = S.at(x, z), { g, bar, box } = F;
    g.pen(K.frame); bar([0,-.4,0],[0,h,0],r,steel);
    if (kind === 'support') {
      if (brook) {
        box(0, 11, 0, 1.4, 1.1, 6, steel);
        for (const k of [-1,1]) bar([0,7.5,0],[k*4,11.75,0],.32,steel);
      }
      continue;
    }
    if (tokyo) {
      g.pen(K.neon);
      g.tube(Array.from({length:21},(_,i)=>F.p(.48*Math.sin(i*Math.PI/10),5.1+.48*Math.cos(i*Math.PI/10))),.071,[1,.85,.6],[.5,0],6);
      g.pen(K.frame); box(0,3.19,0,.42,.86,.31,steel);
      g.pen(K.neon); box(0,3.14,0,.44,.66,.33,[1,.64,.26]);
      g.pen(K.snow); box(0,3.66,0,.55,.09,.39,WHITE);
      continue;
    }
    bar([0,5.7,0],[-side*2.4,6.2,0],.072,steel);
    box(-side*2.3,6.18,0,1.2,.16,.52,DARK);
    g.pen(K.neon); box(-side*2.3,6.07,0,1.13,.08,.47, tokyo ? side*Math.sin(z*.13)>0 ? pink : blue : amber);
    S.heap(x, z, 1.1, .54);
  }
  for (const [i,z] of s.crossings.entries()) {
    const F = S.at(0,z), { g, box, bar, p } = F;
    if (brook) { // Elevated steel viaduct across the avenue.
      g.pen(K.frame); box(0,12,0,77,1.2,6,steel);
      for (const k of [-1,1]) {
        for (const y of [11.4,14.8]) box(0,y,k*3,77,.32,.34,DARK);
        for (let j = -12; j < 12; j++) bar([j*3, j%2 ? 14.8 : 11.4,k*3], [(j+1)*3,j%2 ? 11.4 : 14.8,k*3],.16,steel);
        box(0,11.35,k*2.8,74,.14,.18,amber);
      }
      g.pen(K.snow); box(0,12.7,0,77,.22,6,WHITE);
      g.pen(K.frame);
      for (const k of [-1,1]) box(0,12.9,k*.78,77,.16,.12,DARK);
      if (i % 3 === 0) for (const x of [-21,0,21]) {
        box(x,15,0,20.5,3.4,3.1,[.46,.49,.51]);
        box(x,14,0,20.6,.22,3.18,[.12,.22,.51]);
        g.pen(K.facade);
        for (const k of [-1,1]) g.quad(p(x-10,14.25,k*1.56),p(x+10,14.25,k*1.56),p(x+10,16.45,k*1.56),p(x-10,16.45,k*1.56),WHITE,[.38,0],null,rectangle(12,1));
        g.pen(K.snow); box(x,16.82,0,20.45,.24,3,WHITE);
        g.pen(K.frame);
        for (const axle of [-7,7]) box(x+axle,13.14,0,2.7,.43,2.45,DARK);
      }
    } else {
      const y = u => 9 + 4*(u/w)**2;
      g.pen(K.frame); g.tube(Array.from({length: 21}, (_,j) => p((j-10)*w*.12,y((j-10)*w*.12))), .038, DARK,[.6,0],5);
      if (tokyo) for (const side of [-1,1]) {
        const x = side*6; g.pen(K.frame); box(x,y(x)-.62,0,2.3,1.1,.55,DARK);
        for (let j = -1; j <= 1; j++) {
          g.pen(j === (i%4 ? 1 : -1) ? K.neon : K.frame);
          bar([x+.65*j,y(x)-.6,-.23],[x+.65*j,y(x)-.6,-.39],.24,j===1 ? [.01,1,.48] : j ? pink : amber,[.6,0],10);
        }
      } else {
        g.pen(K.neon); for (let x=-w; x<=w; x+=1.25) bar([x,y(x),0],[x,y(x)-.27,0], .11, amber);
      }
    }
  }
}

function fantasy(S, s) {
  const R = rng(s.base.seed), orbit = s.park === 'orbit';
  for (const o of S.T.features) {
    const f = o.f;
    if (f.t === 'kicker') for (const side of [-1,1]) S.feather(f.x + side*7.5, f.z - 7, side > 0 ? SIGN.vwhite : SIGN.vblack, 5);
    if (o.rails[0]?.len > 90) {
      const rail = o.rails[0];
      const { g, p } = S.at(f.x, f.z, 0, 0);
      g.pen(K.neon);
      for (const side of [-1,1]) g.tube(rail.pts.map(([x,y,z]) => p(x-f.x+side*rail.r, y-.105, f.z-z)), .038, orbit ? blue : pink, [.4,0], 5);
    }
  }
  if (orbit) {
    for (let i = 0; i < 24; i++) {
      const z = 940 - i*82, { g, p } = S.at(0,z), col = i%3 ? blue : pink;
      const arc = (j,r,d) => p(Math.sin(j*Math.PI/32)*r, 7+Math.cos(j*Math.PI/32)*r,d);
      const loop = (r,d) => Array.from({length:65}, (_,j) => arc(j,r,d));
      g.pen(K.frame); g.tube(loop(17,0), .82, steel, [.31,.65], 8);
      for (let j=-20; j<=20; j+=4) {
        g.tube([arc(j-.19,17,0),arc(j+.19,17,0)], .94, DARK, [.36,.8], 8);
      }
      g.pen(K.neon); for (const d of [-.63,.63]) g.tube(loop(16.6,d),.24,col,[.4,0],6);
      for (const side of [-1,1]) {
        const tower = s.houses?.[2*i+(side+1)/2], x = side*80;
        const F = S.at(x,z,0,S.T.ground(x,z)), h = tower?.h ?? 22+R()*44;
        F.g.pen(K.frame); F.box(0,h/2-2.5,0,9,h+5,10,steel);
        // Recessed service decks and diagonal braces on the face toward the run.
        const edge = -side*4.55;
        for (let y = h-3; y > 5; y -= 8) {
          F.box(edge,y,0,.24,1.55,9,DARK);
          F.bar([edge,y-.8,-4],[edge,y-7,4],.21,steel);
          F.bar([edge,y-.8,4],[edge,y-7,-4],.21,steel);
          F.g.pen(K.neon); F.box(edge*1.04,y,0,.12,.32,7.4,col); F.g.pen(K.frame);
        }
        F.bar([0,h,0],[0,h+5,0],.14,steel);
        F.g.pen(K.neon); F.box(0,h+5,0,.48,.64,.48,amber);
        F.box(0,h,0,10,1,11,col); F.box(0,h/2, -5,1,h,1,col);
        F.g.pen(K.snow); F.box(0,h+.8,0,10,.6,11,WHITE);
      }
    }
  } else for (const { x, z, h, r } of s.spire) {
    const { g, p } = S.at(x,z);
    const lean = -Math.sign(x) * R() * 32, twist = R()*Math.PI, tilt = (R()-.5)*28;
    const tint = R()>.5 ? [.04,.52,.94] : [.44,.085,.86];
    const vertex = (j,t) => {
      const a = j*Math.PI/3 + twist, rad = r*(1 - .42*t), v = t*(.65+.12*Math.sin(a));
      return p(lean*v + rad*Math.sin(a), h*v-6, tilt*v + rad*Math.cos(a));
    };
    for (let j=0; j<6; j++) {
      const a = vertex(j,0), b = vertex(j+1,0), c = vertex(j+1,1), d = vertex(j,1), top = p(lean,h,tilt);
      const facet = tint.map(v => v*(.3+.65*R()));
      g.pen(K.crystal); g.quad(a,b,c,d,facet,[.18,.35]); g.quad(d,c,top,top,tint,[.12,.45]);
      if (!(j%2)) { g.pen(K.neon); g.tube([a,d,top],.13,tint,[.3,0],4); }
      // Short shards radiate from each cluster at the edge of the snow.
      const u = Math.sin(j*2.094+twist), v = Math.cos(j*2.094+twist), t = p(u*r*1.9,h*.33,v*r*1.9);
      if (j<3) for(let k=0; k<4; k++) {
        const foot = i => p(r*(u+.46*Math.sin(i*Math.PI/2)), -6, r*(v+.46*Math.cos(i*Math.PI/2)));
        g.pen(K.crystal); g.quad(foot(k),foot(k+1),t,t,facet,[.16,.36]);
      }
    }
  }
}

export function dressPark(S, s) {
  if (s.blocks) city(S, s); else fantasy(S, s);
}
