// All measurements are in metres, in the local frame of the facade or feature.
import { K } from './build.js';
import { DARK, WHITE } from './site.js';
import { POSE } from './crowd.js';

const brass = [.32,.21,.095], wood = [.29,.122,.05], stone = [.23,.235,.24];
const warm = [1,.64,.32], iron = [.054,.056,.061];

export function furniture(S) {
  for (const o of S.T.features) {
    const { stairs, bench, coping, len, h0, h1, w } = o.p;
    if (!stairs && !bench && !coping) continue;
    const F = S.at(o.x, o.z, 0, S.T.ground(o.x, o.z)), { g, box, bar, p } = F;
    const drop = o.rails[0].pts.at(-1)[1] - o.rails[0].pts[0][1];
    const top = v => h0 + drop*v/len;
    if (bench) {
      g.pen(K.frame);
      for (const v of [.28,len-.28]) {
        const foot = F.snow(0,v);
        box(0,(foot+h0)/2-.09,v,w-.08,h0-foot+.06,.115,iron);
        box(0,foot+.04,v,w+.05,.085,.27,iron);
      }
      box(0,h0-.115,len/2,w,.095,len,iron);
      g.pen(K.plank);
      for (let i=0; i<5; i++) box((i-2)*w/5,h0-.036,len/2,w/5-.008,.072,len,wood);
      g.pen(K.rail);
      for (const k of [-1,1]) box(k*w/2,h0-.036,len/2,.022,.07,len,brass);
    } else if (stairs) {
      // A flight follows the same descent as the handrail. The board rides the
      // snow packed across the nosings while the exposed faces retain their steps.
      const steps = Math.round(-drop/.165), depth = len/steps;
      for (let i=0; i<steps; i++) {
        const v = (i+.5)*depth, y = top(v)-h1;
        g.pen(K.stone); box(stairs*.98,y-.47,v,1.96,.9,depth,stone);
        g.pen(K.snow); box(stairs*.98,y-.009,v,1.96,.056,depth,WHITE);
        g.pen(K.frame); box(stairs*.98,y-.044,v+depth*.5,1.96,.045,.02,iron);
      }
    } else {
      g.pen(K.stone);
      const n = 7;
      for (let i=0; i<n; i++) {
        const v = len*(i+.5)/n, y = top(v);
        box(0,y-.68,v,w,1.04,len/n-.008,stone);
      }
      g.pen(K.frame);
      box(0,top(len/2)-.076,len/2,w+.01,.15,Math.hypot(len,drop),[.37,.39,.43],[.34,.22],0,Math.atan2(drop,len));
      g.pen(K.rail);
      for (const k of [-1,1]) bar([k*w/2,h0-.02,0],[k*w/2,top(len)-.02,len],.02,iron);
    }
  }
}

// Each frontage is stepped into the hillside at the height of its own entrance.
export function shops(F, face, d, type, R, secondary) {
  const { g, p, box, bar, snow } = F, dir = Math.sign(face), n = Math.max(1,Math.round(d/8));
  for (let i=0; i<n; i++) {
    const v = (i+.5)*d/n-d/2, y = snow(face,v), a = d/n/2-.09;
    const tile = (type === 'tokyo' ? R()*4 : (type === 'brooklyn' ? 4 : 6) + R()*2) | 0;
    const tx = (tile%2)*.5+.005, ty = .75-Math.floor(tile/2)*.25+.003;
    const height = 3.72 + R()*.55, roof = y+height, lip = face+dir*.45;
    g.pen(K.frame);
    box(face,y+1.32,v,.78,5.1,2*a+.14,iron);
    g.pen(K.shop);
    const Q = (x,h) => p(lip,h,v+dir*x);
    g.quad(Q(-a,y-.18), Q(a,y-.18), Q(a,roof), Q(-a,roof), [1,.96,.9],[.4,0],null,
      [[tx,ty],[tx+.49,ty],[tx+.49,ty+.244],[tx,ty+.244]]);
    g.pen(K.frame);
    for (const k of [-1,1]) box(lip,y+1.5,v+k*a,.32,5,.16,iron);
    box(lip,roof-.03,v,.8,.16,2*a+.12,iron);
    g.pen(K.snow); box(lip,roof+.08,v,.82,.115,2*a+.14,WHITE);
    if (secondary) continue;
    g.pen(K.frame);
    const awning = tile===2 || tile===5 || R()<.3, depth = awning ? 1.22 : .38;
    const beam = lip+dir*depth;
    box(lip+dir*depth/2,roof-1.15,v,depth,.085,2*a,iron);
    box(beam,roof-1.215,v,.09,.19,2*a,awning ? [wood,iron,[.28,.035,.025]][tile%3] : iron);
    g.pen(K.snow); box(lip+dir*depth/2,roof-1.08,v,depth+.045,.085,2*a,WHITE);
    g.pen(K.neon);
    for (const j of [-.66,0,.66]) box(beam-dir*.12,roof-1.205,v+j*a,.13,.035,.22,warm);
    g.pen(K.frame);
    bar([lip+dir*.18,y-.6,v+a-.12],[lip+dir*.18,roof+2,v+a-.12],.06,iron);
    if (tile===2 || tile===3) {
      const u = lip+dir*.84;
      for (let j=-1; j<=1; j++) {
        const t = v+j*a*.61;
        bar([u,roof-1,t],[u,roof-1.45,t],.025,iron);
        g.pen(K.neon);
        g.tube([p(u,roof-1.63,t),p(u,roof-1.56,t),p(u,roof-1.3,t),p(u,roof-1.23,t)],
          q => .105+.07*Math.sin(q*Math.PI),tile===2 ? [.92,.12,.035] : warm,[.66,0],8);
        g.pen(K.frame);
      }
    }
  }
}

export function sidewalk(S, s) {
  const R = S.r;
  for (const {x,z,tree} of s.sidewalk) {
    const side = Math.sign(x);
    const {g,p,box,bar} = S.at(x,z);
    // Small drifts, planters and winter street trees.
    S.heap(x+.45*side,z,.67,.22);
    if (tree) {
      g.pen(K.frame); box(0,.18,0,.72,.65,.91,iron);
      g.pen(K.snow); box(0,.55,0,.78,.12,.98,WHITE);
      const root = p(0,.46), tree = p(-.24*side,2.45);
      g.pen(K.bark); g.tube([root,tree],t=>.11-.055*t,[.088,.063,.044],[.88,0],6);
      for (let j=0; j<8; j++) {
        const a = R()*6.28, r = .65+R()*1.35;
        const u = Math.cos(a)*r-side*.82, v = Math.sin(a)*r, h = 4.1+R()*2.7;
        const fork = [u*.55,h*.68+.84,v*.48], tip = [u,h,v];
        g.pen(K.bark); bar([-.24*side,2.44,0],fork,.038,iron); bar(fork,tip,.023,iron);
        for (const k of [-1,1]) {
          const end = [u+k*.64,h+.24*R(),v+k*.55];
          bar(fork,end,.018,iron);
          for (let t=0; t<3; t++) {
            const start = fork.map((value,i)=>value+(end[i]-value)*(.45+t*.18));
            bar(start,[start[0]+k*.43,start[1]+.32,start[2]+(t-1)*.4],.009,iron);
          }
        }
        g.pen(K.snow); bar([-.24*side,2.49,0],[fork[0],fork[1]+.04,fork[2]],.026,WHITE);
      }
    } else {
      const yaw = -side*1.57+R()-.5;
      S.stand(x,z,yaw,R()<.45 ? POSE.phone : POSE.pockets, .2, S.T.ground(x,z));
      if (s.park === 'tokyo') {
        const col = R()<.6 ? [.48,.48,.46] : iron;
        g.pen(K.frame); bar([-.22*side,1.08,0],[-.22*side,2.22,0],.013,DARK);
        for (let i=0; i<10; i++) {
          const q = j=>p(-side*.22+.65*Math.cos(j*Math.PI/5),1.89,.65*Math.sin(j*Math.PI/5));
          const cap = p(-side*.22,2.21);
          g.quad(q(i),q(i+1),cap,cap,col,[.85,0]);
        }
      }
    }
  }
}
