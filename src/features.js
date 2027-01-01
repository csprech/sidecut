// Feature catalogue. Every feature is an analytic height offset above the terrain (so physics and mesh agree exactly)
// and/or a set of rail lines. Local frame: v = along the feature (downhill at rot 0), u = to the right.
import {clamp,smooth,DEG,lerp,noise} from './util.js';import {airDensity} from './cliff.js';
const BANK=1.7; // side of a jump as a snowcat leaves it
const SIDE=2.4; // side wall steepness of shaped snow
const arc=(v,R)=>v<=0?0:R-Math.sqrt(Math.max(0,R*R-Math.min(v,R)**2));
const N=(k,label,min,max,step,def,unit='')=>({k,label,min,max,step,def,unit});
function kick(p){const th=p.ang*DEG,R=p.h/(1-Math.cos(th));return{th,R,L:R*Math.sin(th)}}
function softTop(t,r){return t<-r?0:t>r?t:(t+r)*(t+r)/(4*r)} // smooth ramp max(0,t)
// What a board can stand on from edge to edge: plastic, planks, flat steel and two tubes side by side. On anything else it balances on one line
export const FLAT={box:1,wood:1,bar:1};
const made=p=>({kind:p.w>.2?'box':'round',r:p.w/2}); // a narrow rail is a steel tube, a wide one a box
const range=(a,b,n)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);
// a section is {v, pts:[[u,off]...]}; off<0 is buried
function slab(vs,prof,half,side){return vs.map(v=>{const o=prof(v),w=half(v),s=side||SIDE,out=Math.max(0,o)/s+.12;return{v,pts:[[-w-out,-.18],...range(-w,w,10).map(u=>[u,o]),[w+out,-.18]]}})}
// The side of a shape made by a machine: over a rounded shoulder, down a straight bank, and out into the ground without a corner. h: height at the edge, d: metres beyond the edge, s: steepness
const ROUND=.22;
function flank(h,d,s){if(d<=0||h<=0)return Math.max(0,h);return softTop(h-s*softTop(d-ROUND,ROUND),Math.min(.3,h*.6))}
// Sections with columns down each side that end exactly where the shape does, taken from the same height the board rides on. So no corner of the mesh hangs in the air or folds over.
// 27 columns: a buried one, seven down the side, eleven across the top, and the same back
const DOWN=[.07,.15,.27,.44,.64,.84,1];
function banked(vs,off,half){const e=[8,18];return vs.map(v=>{const w=half(v),side=q=>{let a=0,b=.05;while(b<40&&off(q*(w+b),v)>0){a=b;b+=.25}if(a>0)for(let i=0;i<12;i++){const m=(a+b)/2;off(q*(w+m),v)>0?a=m:b=m}return[...DOWN.map(t=>[q*(w+t*b),t===1?0:off(q*(w+t*b),v)]),[q*(w+b+.15),-.18]]};
 return{v,e,pts:[...side(-1).reverse(),...range(-w,w,10).slice(1,-1).reduce((L,u)=>(L.push([u,off(u,v)]),L),[[-w,off(-w,v)]]),[w,off(w,v)],...side(1)]}})}
const GAP=1.5,HOP=.26,railRamp=p=>{const h=p.entry??((p.h0??p.h)-HOP);return p.ramp&&h>.1?{h,L:p.lead?2+h*9.5:1.5+h*8,gap:p.lead??GAP}:null}; // Standard ramps need an ollie. A built-in ride-on can specify a higher entry, and how close it leads up to it.

function railDef(o){return{cat:'Rails',rail:true,...o,
 off(p,c){const r=railRamp(p);if(!r&&!p.stairs)return null;const w=Math.max(.9,(p.w||.1)*.5+.7);
  return(u,v)=>{if(p.stairSpan && v>=0 && v<=p.len && u>=p.stairSpan[0] && u<=p.stairSpan[1]) return (p.h0-p.h1)*(1-v/p.len);
    if(p.stairs && v>=0 && v<=p.len && u*p.stairs>=0 && u*p.stairs<=1.96) return (p.h0-p.h1)*(1-v/p.len);
    if(!r)return 0;
    const t=v+r.L+r.gap;if(t<0||t>r.L)return 0;const x=t/r.L,h=r.h*(.5-.5*Math.cos(Math.PI*x));const rw=p.rampW||w;return flank(h,Math.abs(u)-rw,BANK)}},
 sections(p){const r=railRamp(p);if(!r)return[];const w=p.rampW||Math.max(.9,(p.w||.1)*.5+.7);
  const f=v=>{const x=clamp((v+r.L+r.gap)/r.L);return r.h*(.5-.5*Math.cos(Math.PI*x))};const off=(u,v)=>flank(f(v),Math.abs(u)-w,BANK),S=banked(range(-r.L-r.gap,-r.gap,12),off,()=>w);return[...S,{v:.01-r.gap,e:S[0].e,pts:S.at(-1).pts.map(q=>[q[0],-.18])}]},
 bound:p=>{const r=railRamp(p);return Math.max((p.len||4)+3+(r?r.L:0),(p.rampW||0)+3)}}}
const line=(len,f,n=Math.max(2,Math.ceil(len/.5)))=>range(0,len,n).map(v=>f(v));
export const CATALOG={
 kicker:{name:'Tabletop',cat:'Jumps',params:[N('h','Lip height',.6,8,.1,2.6,'m'),N('ang','Lip angle',12,60,1,32,'°'),N('w','Width',2,14,.5,5,'m'),N('gap','Table length',0,34,.5,9,'m'),N('land','Landing steepness',4,28,1,16,'°'),N('skew','Turn of the lip',-20,20,1,0,'°')],
  geo(p){const k=kick(p);let D0,D=D0=p.h-Math.min(1.1,p.h*.28),t=Math.tan(p.land*DEG),LL=D/t;const want=5+p.gap*.32;if(LL<want){/* a real landing is long enough to miss by a few metres: the table is built up toward its end, and the slope below it carries on */D+=Math.min(p.gap*.06,(want-LL)*t);LL=want;t=D/LL}return{...k,D,up:D-D0,t,LL,v1:k.L+p.gap,v2:k.L+p.gap+LL,W2:p.w*.5+3.2}},
  prof(g,v){if(v<=0)return 0;if(v<=g.L)return arc(v,g.R);const r=Math.min(3,g.LL*.3);const d=v-g.v1;const a=g.D-softTop(d,r)*g.t-Math.max(0,1-(v-g.L)/Math.max(1,g.v1-g.L))*g.up;const e=v-g.v2;return Math.max(0,d>g.LL*.5?softTop(-e,r)*g.t:a)},
  off(p){const g=this.geo(p),hw=p.w/2,q=(p.skew||0)*DEG;if(q){const sn=Math.sin(q),cs=Math.cos(q);return(u,v)=>{if(v<-8||v>g.v2+4)return 0;const d=v-g.L,rv=g.L+u*sn+d*cs,ru=u*cs-d*sn;if(rv<=g.L)return rv<=0?0:flank(arc(rv,g.R),Math.abs(ru)-hw,BANK);const k=smooth(0,5,rv-g.L);return flank(this.prof(g,Math.max(v,g.L+.01)),Math.abs(u)-lerp(hw,g.W2,k),lerp(BANK,.9,k))}}
   return(u,v)=>{if(v<=0||v>g.v2+4)return 0;const k=smooth(g.L,g.L+5,v);/* from the lip on the body grows wider and its sides lie back. Both begin at nothing: when they changed at once, a flat wedge stood out beside the lip */return flank(this.prof(g,v),Math.abs(u)-lerp(hw,g.W2,k),lerp(BANK,.9,k))}},
  sections(p){const g=this.geo(p),off=this.off({...p,skew:0}),A=banked(range(0,g.L,28),off,()=>p.w/2),B=banked([g.L+.015,...range(g.L+.4,g.v2+3,46)],off,v=>lerp(p.w/2,g.W2,smooth(g.L,g.L+5,v))),q=(p.skew||0)*DEG;
   if(q){const sn=Math.sin(q),cs=Math.cos(q),tn=Math.tan(q);for(const s of A)s.pts=s.pts.map(([u,o])=>[u*cs+(s.v-g.L)*sn,o,g.L-u*sn+(s.v-g.L)*cs]);for(const s of B){const k=1-smooth(g.L,g.L+7,s.v);s.pts=s.pts.map(([u,o])=>[u,o,s.v-u*tn*k])}}return[...A,...B]},
  bound(p){const g=this.geo(p);return Math.max(g.v2+4,g.W2+p.h*2)},lip(p){const g=this.geo(p);return{v:g.L,h:p.h,th:g.th,far:g.v1+Math.min(3,g.LL*.3),end:g.v2,turn:(p.skew||0)*DEG}}},
 stepup:{name:'Step-up',cat:'Jumps',params:[N('h','Lip height',.8,6,.1,2.6,'m'),N('ang','Lip angle',20,60,1,42,'°'),N('w','Width',2,12,.5,5,'m'),N('gap','Gap',2,16,.5,6,'m'),N('top','Landing height',1,8,.1,3.4,'m'),N('land','Landing steepness',4,28,1,12,'°')],
  geo(p){const k=kick(p),t=Math.tan(p.land*DEG),v0=k.L+p.gap;return{...k,t,v0,D:p.top,v1:v0+3,LL:p.top/t,v2:v0+3+p.top/t,W2:p.w*.5+3}},
  prof(g,v){if(v<=0)return 0;if(v<=g.L)return arc(v,g.R);if(v<g.v0-g.D*.7)return 0;if(v<g.v0)return g.D-(g.v0-v)/.7;const d=v-g.v1,r=2.5;return Math.max(0,d>g.LL*.5?softTop(g.v2-v,r)*g.t:g.D-softTop(d,r)*g.t)},
  off(p){const g=this.geo(p);return(u,v)=>{if(v<=0||v>g.v2+4)return 0;const up=v<=g.L;return flank(this.prof(g,v),Math.abs(u)-(up?p.w/2:g.W2),up?BANK:.9)}},
  sections(p){const g=this.geo(p),off=this.off(p);return[...banked(range(0,g.L,24),off,()=>p.w/2),...banked([g.L+.015,g.v0-g.D*.7,...range(g.v0-g.D*.7+.05,g.v0,5),...range(g.v0+.3,g.v2+3,36)],off,()=>g.W2)]},
  bound(p){const g=this.geo(p);return Math.max(g.v2+4,g.W2+p.top*2)},lip(p){const g=this.geo(p);return{v:g.L,h:p.h,th:g.th,far:g.v1+1,end:g.v2}}},
 lip:{name:'Kicker only',cat:'Jumps',params:[N('h','Lip height',.3,5,.1,1.4,'m'),N('ang','Lip angle',10,75,1,34,'°'),N('w','Width',1.5,12,.5,3.5,'m')],
  geo:kick,off(p){const g=kick(p);return(u,v)=>v<=0||v>g.L?0:flank(arc(v,g.R),Math.abs(u)-p.w/2,BANK)},
  sections(p){const g=kick(p),s=banked(range(0,g.L,24),this.off(p),()=>p.w/2);return[...s,{v:g.L+.35,e:s[0].e,pts:s[s.length-1].pts.map(q=>[q[0]*1.03,-.18])}]},
  bound(p){return kick(p).L+p.w+p.h},lip(p){const g=kick(p);return{v:g.L,h:p.h,th:g.th,far:g.L+3,end:g.L+40}}},
 hip:{name:'Hip',cat:'Jumps',params:[N('h','Lip height',1,6,.1,2.6,'m'),N('ang','Lip angle',20,60,1,38,'°'),N('w','Width',3,12,.5,5,'m'),N('len','Hip length',6,40,1,20,'m'),N('land','Side steepness',15,40,1,27,'°')],
  geo(p){const k=kick(p);return{...k,D:p.h*.85,t:Math.tan(p.land*DEG),v2:k.L+p.len}},
  h(p,g,u,v){if(v<=0||v>g.v2+g.D*2)return 0;const a=Math.abs(u);if(v<=g.L){/* the sides lie back toward the lip until they are as wide as the body behind it, or its end stood there as a wall */const wide=g.D/g.t+1-p.w/2;return flank(arc(v,g.R),a-p.w/2,lerp(BANK,wide>.1?clamp(p.h/wide,.5,BANK):BANK,smooth(0,g.L,v)))}const D=g.D-(v>g.v2?(v-g.v2)*.5:0);return D>0?softTop(D-softTop(a-1,1)*g.t,Math.min(.3,D*.6)):0},
  off(p){const g=this.geo(p);return(u,v)=>this.h(p,g,u,v)},
  sections(p){const g=this.geo(p),off=this.off(p);return banked([...range(0,g.L,24),g.L+.015,...range(g.L+.4,g.v2+g.D*2,28)],off,()=>p.w/2)},
  bound(p){const g=this.geo(p);return g.v2+g.D*2+6},lip(p){const g=this.geo(p);return{v:g.L,h:p.h,th:g.th,far:g.L+3,end:g.v2}}},
 roller:{name:'Rollers',cat:'Jumps',params:[N('h','Height',.3,3,.1,1,'m'),N('len','Spacing',5,24,.5,11,'m'),N('n','Count',1,8,1,3),N('w','Width',4,30,1,12,'m')],
  h(p,v){return v<0||v>p.len*p.n?0:p.h*(.5-.5*Math.cos(v/p.len*2*Math.PI))},
  off(p){return(u,v)=>flank(this.h(p,v),Math.abs(u)-p.w/2,.7)},
  sections(p){return banked(range(0,p.len*p.n,16*p.n),this.off(p),()=>p.w/2)},bound:p=>p.len*p.n+p.w},
 bank:{name:'Side hit',cat:'Jumps',params:[N('h','Height',.8,5,.1,2,'m'),N('ang','Steepness',20,75,1,50,'°'),N('len','Length',4,40,1,14,'m')],
  geo:kick,h(p,g,u,v){const e=smooth(0,4,v)*smooth(0,4,p.len-v);if(u<=0)return 0;const o=u<g.L?arc(u,g.R):p.h-Math.max(0,u-g.L-1.2)*.8;return Math.max(0,o*e)},
  off(p){const g=kick(p);return(u,v)=>v<0||v>p.len?0:this.h(p,g,u,v)},
  sections(p){const g=kick(p),us=[...range(0,g.L,16),...range(g.L+.4,g.L+1.3+p.h/.8,8)];return range(0,p.len,24).map(v=>({v,pts:us.map((u,i)=>{const o=this.h(p,g,u,v);return[u,i===us.length-1||v<=0||v>=p.len?-.18:o]})}))},bound:p=>p.len+p.h*3+4},
 pipe:{name:'Halfpipe',cat:'Transition',params:[N('h','Wall height',1.5,8,.1,6.7,'m'),N('w','Width',8,24,.5,19,'m'),N('len','Length',30,220,5,150,'m'),N('ang','Lip angle',60,86,1,82,'°'),N('flat','Flat bottom',1,10,.5,4,'m')],
  geo(p){const run=(p.w-p.flat)/2,th=p.ang*DEG;/* ellipse quarter scaled so slope at lip = ang */const a=run/Math.sin(th),b=p.h/(1-Math.cos(th));return{run,th,a,b,f:p.flat/2,W:p.w/2}},
  h(p,g,u,v){const e=smooth(0,14,v)*smooth(-3,4,p.len-v),x=Math.abs(u)-g.f;if(e<=0)return 0;if(x<=0)return 0;if(x<=g.run){const s=x/g.a;return g.b*(1-Math.sqrt(1-s*s))*e}const d=Math.abs(u)-g.W;return Math.max(0,p.h*e-Math.max(0,d-4)*.6)},
  off(p){const g=this.geo(p);return(u,v)=>v<0||v>p.len+3?0:this.h(p,g,u,v)},
  // The top is a level deck, a shoulder and a straight bank that ends where the board says it ends, however low the wall still is there. The first and the last row lie just under the snow in front of the pipe
  sections(p){const g=this.geo(p),wall=[...range(0,g.f,3),...range(1/22,1,21).map(t=>g.f+g.a*Math.sin(t*g.th))],vs=[...range(0,2,4),...range(3,p.len-5,Math.ceil(p.len/1.5)),...range(p.len-4.5,p.len+3,15)],n=vs.length-1;
   return vs.map((v,i)=>{const H=this.h(p,g,g.W+1,v),D=4+H/.6,r=Math.min(.45,H*.5),half=[...wall,...[.25,2,4-r,4,4+r,lerp(4+r,D,.5),D,D+.3].map(d=>g.W+d)],us=[...half.slice(1).map(x=>-x).reverse(),...half];
    return{v,pts:us.map((u,j)=>[u,i===0||i===n?-.02:j===0||j===us.length-1?-.18:this.h(p,g,u,v)+.004])}})},bound:p=>Math.hypot(p.len+4,p.w/2+6+p.h*2),pipe:true},
 quarter:{name:'Quarterpipe',cat:'Transition',params:[N('h','Height',1.5,8,.1,3.6,'m'),N('ang','Lip angle',50,86,1,78,'°'),N('w','Width',3,24,.5,9,'m')],
  geo:kick,h(p,g,v){return v<=0?0:v<=g.L?arc(v,g.R):Math.max(0,p.h-Math.max(0,v-g.L-2.5)*.7)},
  off(p){const g=kick(p);return(u,v)=>Math.max(0,this.h(p,g,v)-Math.max(0,Math.abs(u)-p.w/2)*SIDE)},
  sections(p){const g=kick(p);return slab([...range(0,1,26).map(t=>g.R*Math.sin(t*g.th)),g.L+.2,g.L+2.5,...range(g.L+3,g.L+2.5+p.h/.7+.3,6)],v=>this.h(p,g,Math.min(v,Math.abs(v-g.L)<1e-6?g.L-1e-5:v)),()=>p.w/2)},bound:p=>kick(p).L+p.h*2+p.w,lip(p){const g=kick(p);return{v:g.L,h:p.h,th:g.th,far:g.L,end:g.L+4}}},
 spine:{name:'Spine',cat:'Transition',params:[N('h','Height',1,5,.1,2.4,'m'),N('ang','Steepness',35,75,1,58,'°'),N('len','Length',6,50,1,18,'m')],
  geo:kick,h(p,g,u,v){const e=smooth(0,5,v)*smooth(0,5,p.len-v),x=g.L+.25-Math.abs(u);return x<=0?0:(x>=g.L?p.h:arc(x,g.R))*e},
  off(p){const g=kick(p);return(u,v)=>v<0||v>p.len?0:this.h(p,g,u,v)},
  sections(p){const g=kick(p),h=[...range(0,g.L,14)].map(x=>g.L+.25-x),us=[...h.map(x=>-x),...h.reverse()];return range(0,p.len,24).map(v=>({v,pts:us.map((u,i)=>[u,i===0||i===us.length-1||v<=0||v>=p.len?-.18:this.h(p,g,u,v)])}))},bound:p=>p.len+p.h*3},
 rail:railDef({name:'Round rail',params:[N('len','Length',3,24,.5,8,'m'),N('h0','Start height',.2,2.5,.05,.55,'m'),N('h1','End height',.2,2.5,.05,.55,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>[{kind:'round',r:.05,pts:line(p.len,v=>[0,lerp(p.h0,p.h1,v/p.len),v],2)}]}),
 box:railDef({name:'Box',params:[N('len','Length',2,16,.5,6,'m'),N('w','Width',.25,1.6,.05,.6,'m'),N('h0','Start height',.15,1.6,.05,.4,'m'),N('h1','End height',.15,1.6,.05,.4,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>[{kind:'box',r:p.w/2,pts:line(p.len,v=>[0,lerp(p.h0,p.h1,v/p.len),v],2)}]}),
 kink:railDef({name:'Kinked rail',params:[N('len','Length',6,24,.5,12,'m'),N('h0','Start height',.4,3,.05,1.5,'m'),N('h1','End height',.2,2,.05,.45,'m'),N('kinks','Kinks',1,2,1,1),N('w','Width',.08,.6,.02,.1,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>{const m=lerp(p.h0,p.h1,.5);return[{...made(p),pts:p.kinks===2?[[0,p.h0,0],[0,p.h0,p.len*.16],[0,m,p.len*.42],[0,m,p.len*.58],[0,p.h1,p.len*.84],[0,p.h1,p.len]]:[[0,p.h0,0],[0,p.h0,p.len*.3],[0,p.h1,p.len*.7],[0,p.h1,p.len]]}]}}),
 rainbow:railDef({name:'Rainbow',params:[N('len','Length',3,16,.5,7,'m'),N('h0','End height',.15,1.2,.05,.35,'m'),N('rise','Arch',.3,3,.1,1.1,'m'),N('w','Width',.08,.8,.02,.3,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>[{...made(p),pts:line(p.len,v=>[0,p.h0+p.rise*Math.sin(v/p.len*Math.PI),v],18)}]}),
 curve:railDef({name:'Curved rail',params:[N('len','Length',5,24,.5,12,'m'),N('bend','Bend',-90,90,5,45,'°'),N('h0','Height',.2,2,.05,.55,'m'),N('w','Width',.08,.6,.02,.1,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>{const n=20,a=p.bend*DEG,pts=[[0,p.h0,0]];let u=0,v=0;for(let i=1;i<=n;i++){const t=((i-.5)/n)**1.5*a;/* starts straight, so there is something to land on */u+=Math.sin(t)*p.len/n;v+=Math.cos(t)*p.len/n;pts.push([u,p.h0,v])}return[{...made(p),pts}]}}),
 cannon:railDef({name:'Cannon tube',params:[N('len','Length',3,14,.5,6,'m'),N('h0','Start height',.1,1,.05,.3,'m'),N('h1','End height',.5,4,.1,1.7,'m'),N('w','Diameter',.2,.9,.05,.45,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>[{kind:'tube',r:p.w/2,pts:line(p.len,v=>[0,lerp(p.h0,p.h1,v/p.len),v],2)}]}),
 table:railDef({name:'Picnic table',params:[N('h0','Height',.5,1.2,.05,.75,'m'),N('len','Length',1.8,4,.1,2.2,'m'),N('w','Width',.6,1.2,.05,.8,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>[{kind:'wood',r:p.w/2,pts:line(p.len,v=>[0,p.h0,v],1)}]}),
 flatbar:railDef({name:'Flat bar',params:[N('len','Length',3,24,.5,9,'m'),N('h0','Start height',.2,2.5,.05,.5,'m'),N('h1','End height',.2,2.5,.05,.5,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>[{kind:'bar',r:.055,pts:line(p.len,v=>[0,lerp(p.h0,p.h1,v/p.len),v],2)}]}),
 twin:railDef({name:'Double-barrel rail',params:[N('len','Length',3,24,.5,10,'m'),N('h0','Start height',.25,2.5,.05,.6,'m'),N('h1','End height',.25,2.5,.05,.6,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>[{kind:'bar',r:.115,pts:line(p.len,v=>[0,lerp(p.h0,p.h1,v/p.len),v],2)}]}),
 updown:railDef({name:'Up-flat-down',params:[N('len','Length',5,20,.5,10,'m'),N('h0','End height',.2,1.5,.05,.45,'m'),N('rise','Rise',.3,2.5,.1,1,'m'),N('flat','Flat on top',0,10,.5,3,'m'),N('w','Width',.08,.8,.02,.1,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>{const f=Math.min(p.flat,p.len*.7),a=(p.len-f)/2,y=p.h0+p.rise;return[{...made(p),pts:[[0,p.h0,0],[0,y,a],...(f>.2?[[0,y,a+f]]:[]),[0,p.h0,p.len]]}]}}),
 battle:railDef({name:'Battleship box',params:[N('len','Length',7,20,.5,12,'m'),N('w','Width',.3,1.2,.05,.6,'m'),N('h0','End height',.2,1.2,.05,.4,'m'),N('rise','Rise',.2,1.6,.05,.65,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>{const y=p.h0+p.rise;return[{kind:'box',r:p.w/2,pts:[[0,p.h0,0],[0,p.h0,.15],[0,y,.38],[0,y,.62],[0,p.h0,.85],[0,p.h0,1]].map(q=>[0,q[1],q[2]*p.len])}]}}),
 wave:railDef({name:'Wave rail',params:[N('len','Length',6,24,.5,13,'m'),N('h0','Height',.3,1.2,.05,.45,'m'),N('rise','Waves are high',.2,1.2,.05,.55,'m'),N('n','Waves',1,4,1,2),N('w','Width',.08,.6,.02,.1,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>[{...made(p),pts:line(p.len,v=>[0,p.h0+p.rise*(.5-.5*Math.cos(v/p.len*p.n*2*Math.PI)),v],p.n*14)}]}),
 snake:railDef({name:'S-rail',params:[N('len','Length',6,24,.5,16,'m'),N('bend','Steps across',-5,5,.25,2,'m'),N('h0','Height',.2,2,.05,.55,'m'),N('w','Width',.08,.8,.02,.1,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>[{...made(p),pts:line(p.len,v=>{const t=v/p.len;/* straight at both ends, so there is something to land on and to leave from */return[p.bend*(t-Math.sin(2*Math.PI*t)/(2*Math.PI)),p.h0,v]},26)}]}),
 gaprail:railDef({name:'Gap rail',params:[N('len','Length',7,24,.5,13,'m'),N('gap','Gap',.5,5,.25,2,'m'),N('h0','First height',.3,2,.05,.8,'m'),N('h1','Second height',.2,1.5,.05,.5,'m'),N('w','Width',.08,.6,.02,.1,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>{const a=(p.len-p.gap)/2;return[[0,a,p.h0],[a+p.gap,p.len,p.h1]].map(([v0,v1,h])=>({...made(p),pts:range(v0,v1,2).map(v=>[0,h,v])}))}}),
 floor:railDef({name:'Dance floor',params:[N('len','Length',2.5,12,.5,6,'m'),N('w','Width',1.6,4,.1,2.6,'m'),N('h0','Start height',.15,1,.05,.3,'m'),N('h1','End height',.15,1,.05,.3,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>[{kind:'box',r:p.w/2,pts:line(p.len,v=>[0,lerp(p.h0,p.h1,v/p.len),v],2)}]}),
 culvert:railDef({name:'Culvert pipe',params:[N('len','Length',3,16,.5,8,'m'),N('w','Diameter',.4,1.2,.05,.8,'m'),N('h0','Start height',.25,1.6,.05,.6,'m'),N('h1','End height',.25,1.6,.05,.6,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>[{kind:'tube',r:p.w/2,pts:line(p.len,v=>[0,lerp(p.h0,p.h1,v/p.len),v],2)}]}),
 // something to tap on the way past. The snow leads right up to its top: whoever just rides on taps it, and an ollie goes over it. What it is made of decides how it sounds and how it holds
 bonk:(d=>{const own=p=>({...p,entry:p.h0+.02,lead:.35});return{...d,off:p=>d.off(own(p)),sections:p=>d.sections(own(p)),bound:p=>d.bound(own(p))}})(railDef({name:'Bonk',params:[{...N('look','What',0,3,1,0),names:['Barrel','Stump','Cable drum','Gas tank']},N('h0','Height',.4,1.4,.05,.8,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>{const[kind,r,l,full]=[['bar',.29,.52,'barrel'],['wood',.27,.48,'stump'],['wood',.55,1,'cable drum'],['tube',.38,1.9,'gas tank']][p.look]||['bar',.29,.52,'barrel'];return[{kind,r,full,pts:[[0,p.h0,0],[0,p.h0,l]]}]}})),
 // a hump of snow with a box or a rail over its back
 funbox:{name:'Fun box',cat:'Rails',rail:true,params:[N('len','Length',4,14,.5,8,'m'),N('rise','Hump',.4,2.5,.1,1.2,'m'),N('h0','Height over the snow',.15,.9,.05,.25,'m'),N('w','Width',.08,1.2,.02,.5,'m')],
  geo:p=>{const a=p.rise*4.5+1;return{a,k:a+p.len*.32,W:Math.max(1.7,p.w/2+1.4)}},h(p,g,v){return p.rise*smooth(-g.a,g.k-g.a,v)*smooth(-g.a,g.k-g.a,p.len-v)},
  off(p){const g=this.geo(p);return(u,v)=>flank(this.h(p,g,v),Math.abs(u)-g.W,.8)},
  sections(p){const g=this.geo(p);return banked(range(-g.a,p.len+g.a,32),this.off(p),()=>g.W)},
  rails(p){const g=this.geo(p);return[{...made(p),pts:line(p.len,v=>[0,this.h(p,g,v)+p.h0,v],16)}]},bound:p=>p.len+p.rise*4.5+5},
 // steps of planks between two ledges, with a handrail down the middle, and a deck of snow to come in on
 stairset:{name:'Stair set',cat:'Rails',rail:true,params:[N('len','Length',4,16,.5,8,'m'),N('w','Width',2.5,8,.5,4.5,'m'),N('rise','Height of the steps',.4,1.6,.1,.8,'m'),N('h0','Rail height',.3,.9,.05,.35,'m')],
  L:p=>1.5+p.rise*8,ledge:p=>p.w/2+.22,deck(p,v){const L=this.L(p);return v<=-L?0:p.rise*(.5-.5*Math.cos(Math.PI*Math.min(1,(v+L)/L)))},
  off(p){const W=p.w/2;return(u,v)=>{const a=Math.abs(u);return v<=0?flank(this.deck(p,v),a-W-1,BANK):v<p.len&&a<=W?p.rise*(1-v/p.len):0}},
  sections(p){const S=banked(range(-this.L(p),0,16),this.off(p),()=>p.w/2+1);return[...S,{v:.01,e:S[0].e,pts:S.at(-1).pts.map(q=>[q[0],-.18])}]},
  rails(p){const e=this.ledge(p);return[...[-1,1].map(k=>({kind:'box',r:.2,pts:[[k*e,p.rise+.3,0],[k*e,.3,p.len]]})),{kind:'round',r:.05,pts:[[0,p.rise+p.h0,-.2],[0,p.h0,p.len+.2]]}]},bound(p){return Math.max(this.L(p),p.len)+p.w/2+4}},
 log:railDef({name:'Log slide',params:[N('len','Length',3,20,.5,9,'m'),N('h0','Start height',.15,1.5,.05,.4,'m'),N('h1','End height',.15,2,.05,.55,'m'),N('w','Diameter',.2,.8,.05,.4,'m'),N('ramp','Snow ramp',0,1,1,1)],cat:'Nature',
  rails:p=>[{kind:'log',r:p.w/2,pts:line(p.len,v=>[0,lerp(p.h0,p.h1,v/p.len),v],2)}]}),
 aframe:railDef({name:'Log A-frame',params:[N('len','Length',5,18,.5,10,'m'),N('h0','End height',.2,1,.05,.35,'m'),N('rise','Rise',.3,2.2,.1,.9,'m'),N('w','Diameter',.2,.7,.05,.38,'m'),N('ramp','Snow ramp',0,1,1,1)],cat:'Nature',
  rails:p=>[{kind:'log',r:p.w/2,pts:[[0,p.h0,0],[0,p.h0+p.rise,p.len/2],[0,p.h0,p.len]]}]}),
 wallride:{name:'Wallride',cat:'Transition',params:[N('h','Height',1.5,5,.1,2.6,'m'),N('ang','Steepness',35,78,1,62,'°'),N('len','Length',3,14,.5,6,'m')],wall:true,
  geo(p){return{run:p.h/Math.tan(p.ang*DEG)}},h(p,g,u){return u<=-.8?0:u<.8?((u+.8)**2)/3.2*p.h/g.run*.999:Math.min(p.h,u*p.h/g.run)},
  off(p){const g=this.geo(p);return(u,v)=>v<0||v>p.len||u>g.run+.1?0:this.h(p,g,u,v)},
  sections:()=>[],bound:p=>p.len+p.h},
 roof:railDef({name:'Roof ridge',params:[N('len','Length',5,16,.5,9,'m'),N('h0','Ridge height',1.2,3.2,.1,2,'m'),N('w','Ridge width',.2,1,.05,.5,'m'),N('ramp','Snow ramp',0,1,1,1)],
  rails:p=>[{kind:'box',r:p.w/2,pts:line(p.len,v=>[0,p.h0,v],2)}]}),
 deck:{name:'Log platform',cat:'Jumps',soft:true,params:[N('h','Drop',.6,5,.1,2.2,'m'),N('w','Width',2,10,.5,4,'m'),N('len','Length',3,14,.5,7,'m')],
  h(p,v){return v<=0||v>p.len?0:p.h*(v/p.len)*smooth(-p.len*.25,p.len*.3,v)},
  off(p){return(u,v)=>v<=0||v>p.len?0:Math.max(0,this.h(p,v)-Math.max(0,Math.abs(u)-p.w/2)*6)},
  sections(p){const s=slab(range(0,p.len,14),v=>this.h(p,v),()=>p.w/2,6);return[...s,{v:p.len+.12,pts:s.at(-1).pts.map(q=>[q[0],-.18])}]},
  bound:p=>p.len+p.w+1,lip:p=>({v:p.len,h:p.h,th:Math.atan(p.h/p.len),far:p.len+3,end:p.len+30})},
 // Street-snowboarding packed-snow drop-in roll-in ramp on scaffolding/plywood deck: smoothly accelerates a rider onto flat ground
 dropin:{name:'Snow drop-in',cat:'Transition',params:[N('h','Height',1.5,8,.2,4.8,'m'),N('len','Transition length',8,28,1,16,'m'),N('w','Width',2.5,9,.5,4.6,'m'),N('deck','Top deck',2,6,.5,3.5,'m')],
  h(p,v){const D=p.deck||3.5,L=p.len||16,m0=.26;if(v<-1.2||v>D+L)return 0;if(v<0)return p.h*(1+v/1.2);const y0=Math.max(.5,p.h-m0*D);if(v<=D)return p.h-m0*v;const t=(v-D)/L,t2=t*t,t3=t2*t;return Math.max(0,(2*t3-3*t2+1)*y0+(t3-2*t2+t)*(-m0*L))},
  off(p){const D=p.deck||3.5,L=p.len||16;return(u,v)=>v<-1.2||v>D+L?0:Math.max(0,this.h(p,v)-Math.max(0,Math.abs(u)-p.w/2)*3.2)},
  sections(p){const D=p.deck||3.5,L=p.len||16,vs=[-.05,...range(0,D,4),...range(D+L/22,D+L,22)];return[{v:-.2,pts:slab([0],v=>this.h(p,v),()=>p.w/2,3.2)[0].pts.map(q=>[q[0],-.18])},...slab(vs,v=>this.h(p,v),()=>p.w/2,3.2)]},
  bound:p=>(p.deck||3.5)+(p.len||16)+p.w+2},
 // Shovelled packed-snow street landing pad & approach carpet with organic hand-shovelled edges laid smoothly over concrete/brick/granite
 snowpad:{name:'Snow landing',cat:'Transition',snowpad:true,params:[N('w','Width',2,26,.5,7,'m'),N('len','Length',3,48,.5,14,'m'),N('h','Depth',.08,.45,.02,.22,'m')],
  h(p,v){const e=Math.min(2.6,p.len*.28);return v<=0||v>=p.len?0:p.h*smooth(0,e,v)*smooth(0,e,p.len-v)},
  off(p){const hw=p.w/2,se=Math.min(1.9,hw*.48);return(u,v)=>{const wav=.62*noise(v*.23+p.w*.7,u*.19+p.len*.3);const hv=this.h(p,v+wav*.65);return hv<=0?0:hv*smooth(0,se,hw+wav-Math.abs(u))}},
  sections(p){const hw=p.w/2,se=Math.min(1.9,hw*.48),n=Math.max(12,Math.ceil(p.len/1.1)),us=range(-hw-.85,hw+.85,18),fn=this.off(p);
   return range(-.6,p.len+.6,n).map(v=>({v,pts:us.map(u=>{const o=fn(u,v);return[u,o>.004?o:-.07]})}))},
  bound:p=>Math.max(p.len,p.w)+4},
 // deep snow over a boulder: level on top, rolling over into a steep front, and round the foot a fan of what slid off it, so that it grows out of the slope. No two sag alike
 pillow:{name:'Snow pillow',cat:'Nature',soft:true,round:true,params:[N('h','Height',.5,4,.1,1.6,'m'),N('w','Width',2,12,.5,6,'m'),N('len','Length',2,12,.5,6,'m')],
  foot:p=>(1.2+1.2*p.h)/(p.w+p.len),edge:(p,c,d)=>1+.16*noise(p.h*7.31+p.w*3.17+c*.9,p.len*1.73-d*.9),
  off(p){const rw=p.w/2,rl=p.len/2,e=this.foot(p),s=p.h*7.31+p.w*3.17+p.len*1.73;return(u,v)=>{const a=u/rw,b=v/rl-1,q=Math.hypot(a,b);if(q>1.2+1.2*e)return 0;const r=q/this.edge(p,a/(q+.01),b/(q+.01)),F=.26*Math.max(0,1-Math.max(0,r-1+.5*e)/(1.5*e))**2;if(F<=0)return 0;
   const B=r<1?(1-r**5)**.6:0,k=.9*F-Math.abs(B-F);return p.h*(.66+.34*Math.min(b,1))*smooth(-1.05,.25,b)*(1+.14*noise(u*.42+s,v*.42-s))*(Math.max(B,F)+(k>0?k*k/(3.6*F):0))}},
  sections:()=>[],bound:p=>p.len*1.1+p.w/2+1+p.h*.4},
 wall:{name:'Battlement wall',cat:'Props',params:[N('len','Length',6,60,1,24,'m'),N('h','Height',1,5,.1,3,'m')],
  off(p){return(u,v)=>v<0||v>p.len?0:Math.max(0,p.h-Math.max(0,Math.abs(u)-1.1)*4)},
  sections(p){return slab([0,.01,...range(.5,p.len-.5,Math.ceil(p.len/2)),p.len-.01],()=>p.h,()=>1.1,4).map((s,i,a)=>i&&i<a.length-1?s:{v:s.v,pts:s.pts.map(q=>[q[0],-.18])})},bound:p=>p.len+3},
 tree:{name:'Tree',cat:'Nature',params:[N('s','Height',3,28,.5,12,'m')],sections:()=>[],bound:()=>2,solid:p=>({r:.14+p.s*.012,h:p.s})},
 rock:{name:'Rock',cat:'Nature',params:[N('s','Size',.6,7,.1,2.4,'m'),N('flat','Flatness',.3,1,.05,.65),N('seed','Shape',1,20,1,3)],
  off(p){return(u,v)=>{const d=(u*u+v*v)/(p.s*p.s*.62);return d>=1?0:p.s*p.flat*.8*Math.sqrt(1-d)}},sections:()=>[],bound:p=>p.s*1.2,rock:true},
 gate:{name:'Start gate',cat:'Props',params:[N('w','Width',3,10,.5,5,'m')],sections:()=>[],bound:p=>p.w},
 flags:{name:'Marker flags',cat:'Props',params:[N('w','Spacing',1.5,14,.5,5,'m')],sections:()=>[],bound:p=>p.w},
 fence:{name:'Safety fence',cat:'Props',params:[N('len','Length',4,60,1,20,'m')],sections:()=>[],bound:p=>p.len},
 sign:{name:'Trail sign',cat:'Props',params:[N('d','Difficulty',0,3,1,2)],sections:()=>[],bound:()=>2},
 cannonball:{name:'Snow gun',cat:'Props',params:[N('on','Running',0,1,1,1)],sections:()=>[],bound:()=>3},
};
// More shapes of snow, made from the ones above.
// A takeoff all the way round: a cone with a hollow in its top, or a pyramid with four faces (`n` is how square it is: 2 is a circle). x: metres in from its foot
const cone={cat:'Jumps',params:[N('h','Height',.6,4,.1,1.8,'m'),N('ang','Lip angle',20,50,1,36,'°'),N('top','Top width',1,8,.5,3,'m')],
 far(a,b){return this.n===2?Math.hypot(a,b):(a**this.n+b**this.n)**(1/this.n)},
 geo(p){const k=kick(p),r=p.top/2;return{...k,r,B:k.L+r,dish:Math.min(.3,p.top*(this.n===2?.09:.03))}},
 h(p,g,x){return x<=0?0:x<=g.L?arc(x,g.R):p.h-g.dish*(1-((g.B-x)/g.r)**2)},
 off(p){const g=this.geo(p);return(u,v)=>{const a=Math.abs(u),b=Math.abs(v-g.B);return a>=g.B||b>=g.B?0:this.h(p,g,g.B-this.far(a,b))}},
 // rings from the foot to the middle, each beginning at the side it is ridden from. `plan`: the pattern on the snow lies as on the run round it; `ring`: the last column closes on the first
 sections(p){const g=this.geo(p),ring=(x,o)=>({v:x,plan:1,ring:1,pts:range(0,2*Math.PI,64).map(t=>{const c=Math.cos(t),s=Math.sin(t),k=(g.B-x)/this.far(Math.abs(c),Math.abs(s));return[s*k,o??this.h(p,g,x),g.B-c*k]})});
  return[ring(-.15,-.12),...range(0,g.L,20).map(x=>ring(x)),ring(g.L),...[.2,.45,.72,.985].map(f=>ring(g.L+f*g.r))]},
 bound(p){return this.geo(p).B*2.1},lip(p){const g=this.geo(p);return{v:g.L,h:p.h,th:g.th,far:g.L+p.top+g.L*.6,end:g.B*2}}};
Object.assign(CATALOG,{
 // the takeoff stands alone and the landing is a hill of its own: between the two there is nothing
 gapjump:{...CATALOG.stepup,name:'Gap jump',params:[N('h','Lip height',.8,6,.1,2.6,'m'),N('ang','Lip angle',20,55,1,34,'°'),N('w','Width',2,12,.5,6,'m'),N('gap','Gap',4,28,.5,12,'m'),N('top','Landing height',.6,6,.1,2,'m'),N('land','Landing steepness',4,28,1,14,'°')]},
 volcano:{...cone,name:'Volcano',n:2},
 pyramid:{...cone,name:'Pyramid',n:9,params:[N('h','Height',.6,4,.1,1.6,'m'),N('ang','Lip angle',20,50,1,32,'°'),N('top','Top width',1,8,.5,4,'m')]},
 // a spine that grows out of the run and breaks off at its highest point
 fin:{...CATALOG.spine,cat:'Jumps',name:'Shark fin',params:[N('h','Height',1,4,.1,2,'m'),N('ang','Steepness',30,70,1,52,'°'),N('len','Length',6,30,1,15,'m')],
  h(p,g,u,v){const x=g.L+.25-Math.abs(u);return x<=0?0:(x>=g.L?p.h:arc(x,g.R))*smooth(-p.len*.12,p.len*.8,v)*smooth(0,1.5,v)*smooth(0,p.len*.16,p.len-v)},
  sections(p){const g=kick(p),h=range(0,g.L,14).map(x=>g.L+.25-x),us=[...h.map(x=>-x),...h.reverse()],vs=[...range(0,1.5,4),...range(2.2,p.len*.8,16),...range(p.len*.82,p.len,12)];return vs.map((v,j)=>({v,pts:us.map((u,i)=>[u,i===0||i===us.length-1||j===0||j===vs.length-1?-.18:this.h(p,g,u,v)])}))}},
 // a bank on the outside of a bend. d: metres out from the line that is ridden, s: metres along it
 berm:{name:'Banked turn',cat:'Transition',params:[N('h','Height',.6,4,.1,1.8,'m'),N('ang','Steepness',25,65,1,50,'°'),N('rad','Radius',8,40,1,16,'m'),N('turn','Turn',-120,120,5,50,'°')],
  geo(p){const k=kick(p),A=Math.max(5,Math.abs(p.turn))*DEG;return{...k,q:p.turn<0?-1:1,A,S:A*p.rad,T:k.L+.7}},
  h(p,g,d,s){if(d<=0||s<=0||s>=g.S)return 0;const r=Math.min(6,g.S*.4);return flank((d<g.L?arc(d,g.R):p.h)*smooth(0,r,s)*smooth(0,r,g.S-s),d-g.T,1)},
  off(p){const g=this.geo(p);return(u,v)=>{const a=p.rad-u*g.q,t=Math.atan2(v,a);return t<=0||t>=g.A?0:this.h(p,g,Math.hypot(a,v)-p.rad,t*p.rad)}},
  sections(p){const g=this.geo(p),ds=[-.9,0,...range(0,g.L,14).slice(1),g.L+.3,...range(g.T,g.T+ROUND+p.h+.3,8),g.T+p.h+.9],end=ds.length-1,n=Math.ceil(g.S/.8);
   return range(0,g.S,n).map((s,j)=>{const t=s/p.rad,c=Math.cos(t),q=Math.sin(t);return{v:s,dye:ds.map(d=>d-g.L),pts:ds.map((d,i)=>[(p.rad-(p.rad+d)*c)*g.q,i===end?-.18:i===0?-.06:j===0||j===n?-.02:this.h(p,g,d,s),(p.rad+d)*q])}})},
  bound(p){const g=this.geo(p);return g.S+g.T+p.h+3}},
});
// Editable street pieces use the same grind surfaces as boxes and rails.
// Keep construction flags and ride-on ramp heights derived from the sliders.
function streetPiece(name, style, len, width, height, extra = {}) {
 const round = style === 'stairs' || style === 'guardrail';
 const params = [
  N('len','Length',style === 'bench' ? 1.5 : 3,style === 'bench' ? 6 : 24,.5,len,'m'),
  N('h0',style === 'stairs' ? 'Rail height' : 'Height',round ? .5 : .3,1.4,.05,height,'m'),
 ];
 if (style === 'stairs') params.push(N('rise','Stair drop',.2,1.2,.05,.65,'m'),N('left','Steps on left',0,1,1,0));
 if (extra.width) params.push(N('w','Width',...extra.width,.05,width,'m'));
 params.push(N('ramp','Snow ramp',0,1,1,1));
 return railDef({
  cat:'Street', name, params,
  prepare(p,groundDrop) {
   p[style] = true;
   p.w ??= width;
   p.h1 = p.h0;
   if (style === 'bench') p.h1 += groundDrop;
   if (style === 'stairs') { p.stairs = p.left ? -1 : 1; p.h0 += p.rise; }
   p.entry = p.h0 + (style === 'bench' ? .1 : .16);
  },
  rails:p => [{kind:round ? 'round' : 'box', r:(p.w ?? width)/2,
   pts:line(p.len,v=>[0,lerp(p.h0,p.h1 ?? p.h0,v/p.len),v],2)}]
 });
}
Object.assign(CATALOG, {
 stairs:streetPiece('Stair rail','stairs',7,.1,.8),
 bench:streetPiece('Bench','bench',3,.6,.4,{width:[.4,.9]}),
 guardrail:streetPiece('Guardrail','guardrail',10,.1,.55),
 ledge:streetPiece('Stone ledge','coping',8,.4,.45,{width:[.3,1.2]}),
 barrier:streetPiece('Jersey barrier','jersey',6,.26,.75),
 planter:streetPiece('Lit planter','planterBox',8,1.2,.55,{width:[.6,2]}),
 container:streetPiece('Container','container',12,2.4,.8),
 dock:streetPiece('Loading dock','dock',12,2.5,.8,{width:[1.5,4]}),
 dumpster:streetPiece('Dumpster','dumpster',5,1.65,.9),
});
export const defaults=t=>Object.fromEntries(CATALOG[t].params.map(p=>[p.k,p.def]));
let uid=1;
export function compile(f,ter){ // f:{t,x,z,r,p}
 const d=CATALOG[f.t],p={...defaults(f.t),...f.p},c=Math.cos(f.r||0),s=Math.sin(f.r||0);
 if(d.prepare)d.prepare(p,ter.ground(f.x,f.z)-ter.ground(f.x+s*p.len,f.z-c*p.len));
 const o={id:f.id||(f.id=uid++),f,d,p,c,s,x:f.x,z:f.z,R:d.bound(p)+1,off:d.off?d.off(p):null,solid:d.solid?d.solid(p):null,rails:[]};
 o.world=(u,v)=>[f.x+u*c+v*s,f.z+u*s-v*c];
 if(d.rails)for(const r of d.rails(p)){const pts=r.pts.map(q=>{const[x,z]=o.world(q[0],q[2]);return[x,0,z,q[1]]});
  // follow the ground between the two ends so rails stay straight on bumpy snow
  const g=q=>ter.ground(q[0],q[2]);const a=pts[0],b=pts[pts.length-1],ga=g(a),gb=g(b);const Lh=Math.hypot(b[0]-a[0],b[2]-a[2])||1;
  for(const q of pts){const t=clamp(((q[0]-a[0])*(b[0]-a[0])+(q[2]-a[2])*(b[2]-a[2]))/(Lh*Lh));q[1]=lerp(ga,gb,t)+q[3]}
  let sm=0;const S=[0];for(let i=1;i<pts.length;i++){sm+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1],pts[i][2]-pts[i-1][2]);S.push(sm)}
  o.rails.push({kind:r.kind,r:r.r,pts,S,len:sm,owner:o,full:r.full||''})} // full: what it is, if it is solid from its top down to the snow
 return o}

// Take-off speed (m/s) that carries a rider from the lip to the sweet spot of the landing, plus the arc itself.
export function lipState(o,ter){if(!o.d.lip)return null;const l=o.d.lip(o.p),[x,z]=o.world(0,l.v),[x1,z1]=o.world(Math.sin(l.turn||0),l.v+Math.cos(l.turn||0)),g=ter.ground(x,z),sl=ter.ground(x1,z1)-g;const a=Math.atan(Math.tan(l.th)+sl);return{x,y:g+l.h,z,ang:a,dx:x1-x,dz:z1-z,l}}
export function arcFrom(L,v,ter,step=.04){const pts=[];let t=0,h=v*Math.cos(L.ang),vy=v*Math.sin(L.ang),x=L.x,y=L.y,z=L.z;const air=.28*airDensity(y)/76*step;/* .56 m2 of rider side on, as in flight */for(;t<6;t+=step){pts.push([x,y,z]);vy-=9.81*step;{const d=1-air*Math.hypot(h,vy);h*=d;vy*=d}x+=L.dx*h*step;z+=L.dz*h*step;y+=vy*step;if(t>.08&&y<=ter.height(x,z))break}
 const e=.5,n=[-(ter.height(x+e,z)-ter.height(x-e,z)),1,-(ter.height(x,z+e)-ter.height(x,z-e))],nl=Math.hypot(...n);return{pts,air:t,dist:Math.hypot(x-L.x,z-L.z),impact:-(L.dx*h*n[0]+vy*n[1]+L.dz*h*n[2])/nl,v}}
export function idealSpeed(o,ter){const L=lipState(o,ter);if(!L)return null;const want=L.l.far-L.l.v;if(L.ang>1.15)return null;for(let v=3;v<42;v+=.25){const a=arcFrom(L,v,ter,.05);if(a.dist>=want)return a}return null}
