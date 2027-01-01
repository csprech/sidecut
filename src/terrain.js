import {clamp,lerp,smooth,noise,fbm,ridged,bspline,rng,b64enc,b64dec} from './util.js';
import {district} from './urban.js';
import {compile} from './features.js';
import {LOCATIONS} from './world.js';
import {Woods,standAt, crowns} from './woods.js';import {scour} from './scour.js';import{forms,formAt,skin} from './lay.js';import {pads,benches} from './pad.js';
import {pistes,follow,offPiste,trails} from './pistes.js';import {comb} from './comb.js';import {hash} from './field.js';
import {drifts,room} from './houses.js';
import {cover,bareAt,deepAt} from './cover.js';
import {coast} from './coast.js';import {crevasses} from './crevasse.js';
import {frozenSnow} from './ice.js';import {resetStructures,blockedByStructure,footprintDistance,solids} from './solid.js';
export const PW=1024,PH=2048,MN=1024,MC=8,FN=512,FC=128,BELT=384,BW=PW/2+BELT,BH=PH/2+BELT,OUT=336; // BELT: metres of ridable ground round the field, BW x BH cells of 2 m. OUT: so far beyond the field somebody comes and gets you
const SOLID=[],PLATE_HIT={d:{plate:true}};
export class Terrain{
 constructor(){this.play=new Float32Array(PW*PH);this.base=new Float32Array(PW*PH);this.surf=new Uint8Array(PW*PH*4);this.pathX=new Float32Array(PH);this.features=[];this.cells=new Map();this.trees=[];this.treeCells=new Map();this.ox=this.oz=0;this.ix=PW/2;this.iz=PH/2/* ox, oz: where the middle of the field lies on the mountain: 0, 0 at the place itself, elsewhere once you have ridden away from it (field.js). Every place handed in or out is in metres from the middle of the place, wherever the field lies; + ix, iz it is a cell of the field */}
 midAt(x,z){return bspline(this.mid,MN,MN,(x-this.ox)/MC+MN/2,(z-this.oz)/MC+MN/2)}
 farAt(x,z){return bspline(this.far,FN,FN,(x-this.ox)/FC+FN/2,(z-this.oz)/FC+FN/2)}
 // terrain without features. Where water stands on it, the water
 ground(x,z){const h=this.bed(x,z),w=this.water;return w!==null&&h<w&&(!this.pool||this.pool(x,z))?w:h}
 bed(x,z){const e=Math.min(PW/2-Math.abs(x-this.ox),PH/2-Math.abs(z-this.oz));if(e<2)return this.wide(x,z);const h=bspline(this.play,PW,PH,x+this.ix,z+this.iz);if(e>26)return h;return lerp(this.wide(x,z),h,smooth(2,26,e))}
 wide(x,z){const u=x-this.ox,v=z-this.oz,m=Math.max(Math.abs(u),Math.abs(v));if(m>4000)return this.farAt(x,z);let h=this.midAt(x,z);const K=this.skirt;if(K&&Math.abs(u)<PW/2+BELT&&Math.abs(v)<PH/2+BELT)h+=bspline(K.h,BW,BH,u/2+BW/2,v/2+BH/2);return m<3400?h:lerp(h,this.farAt(x,z),smooth(3400,4000,m))}
 // metres beyond the edge of the field, below 0 inside it. And what lies on the ground out there: snow in metres, the surveyed belt where there is one, elsewhere what the steepness lets lie
 beyond(x,z){return Math.max(Math.abs(x-this.ox)-PW/2,Math.abs(z-this.oz)-PH/2)}
 snowOut(x,z){const K=this.skirt,w=this.water;if(w!==null&&this.deep(x,z,this.wide(x,z)-(this.tide||0))>0)return 0;const e=this.beyond(x,z);if(K&&e<BELT-4){const u=(x-this.ox)/2+BW/2-.5,v=(z-this.oz)/2+BH/2-.5,X=Math.floor(u),Y=Math.floor(v),k=Y*BW+X,D=K.snow,a=D[k]+(D[k+1]-D[k])*(u-X);return(a+(D[k+BW]+(D[k+BW+1]-D[k+BW])*(u-X)-a)*(v-Y))*.02}return lerp(1,2.8,clamp(this.spec?.powder??.6))*(1-smooth(.75,1.3,Math.hypot(this.wide(x+4,z)-this.wide(x-4,z),this.wide(x,z+4)-this.wide(x,z-4))/8))}
 near(x,z){return this.cells.get(((x+16384)>>5)*4096+((z+16384)>>5))}
 plateOff(x,z,gnd){let best=0;const P=this.plates;for(let i=0;i<P.length;i++){const p=P[i],dx=x-p.x,dz=z-p.z,u=Math.abs(dx*p.c+dz*p.s),v=Math.abs(dx*p.s-dz*p.c);if(u>p.hw+.25||v>p.hd+.25)continue;const d=p.y-gnd;if(d<=best)continue;const e=(1-smooth(p.hw-.18,p.hw+.18,u))*(1-smooth(p.hd-.18,p.hd+.18,v)),o=d*e;if(o>best)best=o}return best}
 height(x,z){let h=this.ground(x,z),b=0;const L=this.near(x,z);this.hit=null;if(L){for(let i=0;i<L.length;i++){const o=L[i];if(!o.off)continue;const dx=x-o.x,dz=z-o.z;if(dx*dx+dz*dz>o.R*o.R)continue;const v=o.off(dx*o.c+dz*o.s,dx*o.s-dz*o.c),q=o.d.round&&v>0&&this.hit?.d.round?.5-Math.abs(v-b):0;if(v>b){b=v;this.hit=o}if(q>0)b+=q*q*.5/* pillows lying against each other run together */}}if(this.plates){const po=this.plateOff(x,z,h);if(po>b){b=po;this.hit=PLATE_HIT}}h+=b;const s=this.slides;return s&&s.raised?s.deck(x,z,h):h/* plates of a broken slab, and thick snow on its way down */}
 // metres of water over the ground here, 0 on dry land
 deep(x,z,h=this.wide(x,z)){const w=this.water;return w===null||w===undefined||h>=w||this.pool&&!this.pool(x,z)?0:w-h}
 // how bare the rock is here, 0 to 1, and how many metres of snow lie here, straight down (0 on rock and on boulders, a jump counts as snow)
 rockAt(x,z){return this.beyond(x,z)>0?1-smooth(.06,.28,this.snowOut(x,z)):bareAt(this,x,z)}
 depthAt(x,z){const b=this.height(x,z)-this.ground(x,z);if(this.hit?.d.rock||this.hit?.d.plate)return 0;if(this.beyond(x,z)>0)return this.snowOut(x,z)+(this.fresh||0)*.2;const r=bareAt(this,x,z);return (r>.5?0:deepAt(this,x,z)*(1-r))+b+(this.fresh||0)*.2}
 cover(r){cover(this,r)}
 surface(x,z,out){const y=this.height(x,z);/* sets hit for this exact spot */const i=clamp(Math.floor(x+this.ix),0,PW-1),j=clamp(Math.floor(z+this.iz),0,PH-1),k=(j*PW+i)*4,s=this.surf;out.groom=s[k]/255;out.powder=s[k+1]/255;out.ice=s[k+2]/255;const far=this.beyond(x,z);let dug=0;if(far>0){const p=this.spec||{},t=smooth(0,20,far);dug=this.snowOut(x,z);out.groom*=1-t;out.powder=lerp(out.powder,(p.powder??.6)*.95,t)*smooth(.05,.9,dug);out.ice=lerp(out.ice,p.ice??.08,t)}if(this.hit){const d=this.hit.d;if(d.plate){out.groom=1;out.powder=0;out.ice=.22;out.wall=false;out.rock=false}else if(d.snowpad){out.groom=.72;out.powder=.32;out.ice=.02;out.wall=false;out.rock=false}else{out.groom=d.soft?.1:1;out.powder=d.soft?Math.max(out.powder,.8):0;out.ice=d.pipe?.25:0;out.wall=!!d.wall;out.rock=!!d.rock}}else{out.wall=false;out.rock=far>0?dug<.17:!!this.rock&&bareAt(this,x,z)>.5}if(this.fresh>0&&!out.rock){const f=this.fresh*(this.hit?.4:1);out.powder+=(1-out.powder)*f*(.5-.28*out.groom);out.ice*=1-f;out.groom*=1-f*.6}const inW=y===this.water&&this.deep(x,z,this.bed(x,z))>0;if(this.frozen&&inW){const sn=frozenSnow(x,z,this.spec?.env?.seed||0);out.water=0;out.groom=0;out.rock=false;out.powder=sn*.52;out.ice=lerp(.96,.18,sn)}else{out.water=inW?y-this.bed(x,z):0;if(out.water>0){out.groom=out.ice=0;out.powder=1;out.rock=false}}if(this.slides?.raised)this.slides.lies(x,z,out);return out}
 setFeatures(list){this.defs=list;this.features=list.map(f=>compile(f,this));this.index()}
 index(){this.cells.clear();for(const o of this.features){const a=(o.x-o.R+16384)>>5,b=(o.x+o.R+16384)>>5,c=(o.z-o.R+16384)>>5,d=(o.z+o.R+16384)>>5;for(let i=a;i<=b;i++)for(let j=c;j<=d;j++){const k=i*4096+j;let L=this.cells.get(k);if(!L)this.cells.set(k,L=[]);L.push(o)}}}
 // -------- generation
 // all at once, or a slice at a time: `rest` is waited for whenever `ms` have been spent, so the picture goes on while a mountain is built
 build(spec){for(const _ of this.make(spec));}
 async raise(spec,rest,ms=20){let t=performance.now();for(const _ of this.make(spec))if(performance.now()-t>ms){await rest();t=performance.now()}}
 *make(spec){resetStructures(this);this.slides?.reset();const B=spec.base,Q=spec.part||null,ox=this.ox=Q?Q[0]:0,oz=this.oz=Q?Q[1]:0;this.ix=PW/2-ox;this.iz=PH/2-oz;this.spec=spec;this.trail8=null;const at=B.type==='real'&&!Q&&LOCATIONS[B.loc]||{},own=B.type==='real'?this.own:null;this.water=spec.water?.level??null;this.lines=at.lines||[];this.glade=at.set==='wild'?at.runs[0]:null;
  this.district=B.urban?district(B):null;
  if(B.type==='gen')this.generate(this.district?{...B,grade:220}:B);
  const w=spec.groom?.width??34;
  this.path(spec);const nat=this.base,N=noise;
  const prof=new Float32Array(PH);for(let j=0;j<PH;j++)prof[j]=this.midAt(this.pathX[j],j+.5-this.iz);
  this.blur(prof,spec.groom?.smooth??46);
  for(let j=PH-2;j>=0;j--)prof[j]=Math.max(prof[j],prof[j+1]*0+prof[j]); // keep as-is; monotonic pass below
  const sea=this.water??-1e9;for(let j=1;j<PH;j++)if(prof[j]<prof[j-1]+.045&&!(prof[j]<sea&&prof[j]>sea-10.5))prof[j]=prof[j-1]+.045; // always downhill toward -Z, but not out of the water
  const cut=new Float32Array(PH),lay=new Float32Array(PH).fill(1);if(this.glade){const{z,end}=this.glade,raw=new Float32Array(PH);for(let j=PH-1,p=1e9;j>=0;j--){const q=j+.5-this.iz,n=this.midAt(this.pathX[j],q);if(q<z+4&&q>end-30){p=Math.min(n,p-.15);cut[j]=Math.max(p,n-14)-n}raw[j]=n+cut[j]}this.blur(cut,12);this.blur(raw,12);for(let j=8;j<PH-8;j++)lay[j]=(raw[j+8]-raw[j-8])/16} // benches that would stop a rider dead lose a few metres
  this.prof=prof;const rough=(spec.rough??1),pw=spec.powder??.6,groomed=w>0;
  const CX=new Float64Array(PW*4),CI=new Int32Array(PW*4);for(let i=0;i<PW;i++){const px=(i+.5-PW/2)/MC+MN/2-.5,ix=Math.floor(px),x=px-ix,x2=x*x,x3=x2*x,o=i*4;CX[o]=(1-3*x+3*x2-x3)/6;CX[o+1]=(4-6*x2+3*x3)/6;CX[o+2]=(1+3*x+3*x2-3*x3)/6;CX[o+3]=x3/6;CI[o]=ix-1;CI[o+1]=ix;CI[o+2]=ix+1;CI[o+3]=ix+2}const M=this.mid; // midAt for two million cells in rows: the same sum as bspline(), with what repeats worked out once
  for(let j=0;j<PH;j++){if((j&31)===31)yield;const z=j+.5-this.iz,cx=this.pathX[j],py=(z-oz)/MC+MN/2-.5,iy=Math.floor(py),y=py-iy,y2=y*y,y3=y2*y,wy0=(1-3*y+3*y2-y3)/6,wy1=(4-6*y2+3*y3)/6,wy2=(1+3*y+3*y2-3*y3)/6,wy3=y3/6,r0=(iy-1)*MN,r1=iy*MN,r2=(iy+1)*MN,r3=(iy+2)*MN,fall=lay[j],calm=this.glade?lerp(.12,1,smooth(.08,.4,fall)):1,pack=this.glade?1-lerp(.42,1,smooth(.2,.36,fall)):0;for(let i=0;i<PW;i++){const x=i+.5-this.ix,k=j*PW+i,o=i*4,wx0=CX[o],wx1=CX[o+1],wx2=CX[o+2],wx3=CX[o+3],c0=CI[o],c1=CI[o+1],c2=CI[o+2],c3=CI[o+3];let h=wy0*(M[r0+c0]*wx0+M[r0+c1]*wx1+M[r0+c2]*wx2+M[r0+c3]*wx3)+wy1*(M[r1+c0]*wx0+M[r1+c1]*wx1+M[r1+c2]*wx2+M[r1+c3]*wx3)+wy2*(M[r2+c0]*wx0+M[r2+c1]*wx1+M[r2+c2]*wx2+M[r2+c3]*wx3)+wy3*(M[r3+c0]*wx0+M[r3+c1]*wx1+M[r3+c2]*wx2+M[r3+c3]*wx3);
    const e=Math.min(PW/2-Math.abs(x-ox),PH/2-Math.abs(z-oz)),ed=smooth(8,70,e),d=Math.abs(x-cx);if(own)h=Q?own.h[k]:lerp(h,own.h[k],smooth(2,40,e));
    if(B.spot)h=this.spotH(B,x,z);
    const wild=groomed?smooth(w*.5,w*.5+30,d):1;
    // wind-shaped detail the survey cannot see
    const amp=ed*wild,dr=amp?ridged(x*.021+3,z*.013,2,.45)-.45:0,ro=amp?N(x*.055,z*.05+9)*.5+N(x*.12+4,z*.11)*.16:0;/* none where the groomer went */
    const nat1=h+cut[j]*ed*(1-smooth(14,90,d))+ed*wild*rough*(own?.12*Math.min(1,own.snow[k]*.02):1)*(calm<1?lerp(calm,1,smooth(20,60,d)):1)*(dr*1.5+ro*.75);
    const t=groomed&&!this.district?1-smooth(w*.5,w*.5+34,d):0/* a street is even already */;nat[k]=lerp(nat1,prof[j],t*ed);
    const g=!groomed||d>w*.5+4?0:d<w*.5-5?1:1-smooth(w*.5-1.5,w*.5+1,d+N(x*.05,z*.05)*1.2);const s=k*4;
    this.surf[s]=g*255;this.surf[s+1]=(pack?1-pack*(1-smooth(16,44,d)):1)*clamp(pw*(1-g)*(.75+N(x*.02,z*.02)*.35))*255;this.surf[s+2]=clamp((spec.ice??.08)*(1+N(x*.03+7,z*.03)))*255;this.surf[s+3]=255;if(own){this.surf[s+1]*=smooth(.05,.9,own.snow[k]*.02)}}}
  yield;if(spec.pistes)pistes(this,spec);else this.pistes=null;if(spec.trails)yield*trails(this,spec);yield;yield*comb(this,spec);yield;if(spec.scour)scour(this,spec);yield;if(spec.houses||spec.mounds)drifts(this,spec);yield;this.ways=(at.runs||[]).filter(q=>q.pts).map(q=>q.pts);yield*this.grade();benches(this,spec);yield*skin(this,spec);this.play.set(nat);this.plates=spec.plates?.length?spec.plates.map(pl=>({x:pl.x,z:pl.z,hw:pl.w/2,hd:pl.d/2,c:Math.cos(pl.yaw||0),s:Math.sin(pl.yaw||0),y:this.ground(pl.x,pl.z)+(pl.h??.04)+.016})):null;yield*this.covers();if(!own)for(let k=0,D=this.snow,S=this.surf;k<D.length;k++)if(D[k]<45)S[k*4+1]*=smooth(.05,.9,D[k]*.02);yield;yield*coast(this,spec);crevasses(this,spec);yield;if(Q&&spec.home)yield*this.homely(spec.home);this.pads=at.drops?pads(this,at.drops):[];/* level ground for the helicopter */this.paintTrees=null;this.mask=null;if(spec.layout&&!spec.features?.length){this.features=[];this.cells.clear();spec.features=spec.layout(this)}
  if(spec.added){spec.features=[...(spec.features||[]),...spec.added];delete spec.added}
  if(spec.sculpt)this.applyDelta(spec.sculpt);if(spec.paint)this.applyPaint(spec.paint);if(spec.sculpt||spec.paint)yield*this.covers();yield;
  this.setFeatures(spec.features||=[]);yield;this.treeCells.clear();forms(this,spec);if(this.forms.length)this.setFeatures(spec.features);yield;yield*this.planting(spec)}
 *covers(){for(let j=0;j<PH;j+=64){this.cover([0,j,PW-1,j+63]);yield}}
 // where a field lies over the one of the place itself, the ground is that of the place, as it was built, ridden and dug there
 *homely(H){const{ox,oz}=this,i0=Math.max(0,-ox),i1=Math.min(PW,PW-ox),j0=Math.max(0,-oz),j1=Math.min(PH,PH-oz);if(i0>=i1||j0>=j1)return;for(let j=j0;j<j1;j++){if((j&63)===63)yield;for(let i=i0;i<i1;i++){const X=i+ox,Z=j+oz,t=smooth(30,84,Math.min(X,PW-X,Z,PH-Z));if(t<=0)continue;const k=j*PW+i,q=Z*PW+X,a=this.base[k];this.play[k]+=(H.play[q]-this.play[k])*t;this.base[k]=a+(H.base[q]-a)*t;for(let c=0;c<3;c++)this.surf[k*4+c]+=(H.surf[q*4+c]-this.surf[k*4+c])*t}}yield;for(let j=j0;j<j1;j+=64){this.cover([i0,j,i1-1,Math.min(j1-1,j+63)]);yield}}
 // built courses: strips graded into the hill, with cut and fill banks as wide as the height they have to make up
 *grade(){const L=this.lines,N=this.base,S=this.surf;if(!L.length)return;for(const l of L)if(l.y0===null)l.y0=this.midAt(l.x,l.z);
  const B=L.map(l=>{const q=[[-130,-1],[-130,1],[l.L+130,-1],[l.L+130,1]].map(([s,u])=>l.at(s,u*(l.w/2+130)));return[Math.min(...q.map(p=>p[0]))-1,Math.max(...q.map(p=>p[0]))+1,Math.min(...q.map(p=>p[1]))-1,Math.max(...q.map(p=>p[1]))+1]}),near=[];/* the box each strip can reach: most of the mountain is in none */
  for(let j=0;j<PH;j++){if((j&31)===31)yield;const z=j+.5-this.iz;near.length=0;let lo=1e9,hi=-1e9;for(let n=0;n<L.length;n++)if(z>=B[n][2]&&z<=B[n][3]){near.push(L[n]);lo=Math.min(lo,B[n][0]);hi=Math.max(hi,B[n][1])}if(!near.length)continue;for(let i=0;i<PW;i++){const x=i+.5-this.ix,k=j*PW+i;if(x<lo||x>hi)continue;let W=0,Y=0,e=1e9;for(const l of near){const a=x-l.x,b=z-l.z,s=a*l.sx+b*l.sz,u=b*l.sx-a*l.sz,du=Math.abs(u)-l.w/2,ds=Math.max(-s,s-l.L);if(du>130||ds>130)continue;const d=Math.hypot(Math.max(0,du),Math.max(0,ds));e=Math.min(e,Math.max(du,ds));const y=l.y(s),t=1-smooth(0,7+2.3*Math.abs(y-N[k]),d);if(t<=0)continue;const q=t/(1.000001-t);W+=q;Y+=q*y}
   if(W)N[k]=(N[k]+Y)/(1+W);if(e<4){const g=1-smooth(-1.5,1,e+noise(x*.05,z*.05)*1.2),q=k*4;S[q]=Math.max(S[q],g*255);S[q+1]*=1-g}}}}
 lineEdge(x,z){let e=1e9;for(const l of this.lines){const[s,u]=l.local(x,z);e=Math.min(e,l.edge(s,u))}return e}
 blur(a,s){const n=a.length,r=Math.round(s);for(let p=0;p<3;p++){const c=new Float64Array(n+2*r+1);let t=0;for(let i=0;i<n+2*r;i++){t+=a[clamp(i-r,0,n-1)];c[i+1]=t}for(let i=0;i<n;i++)a[i]=(c[i+2*r]-c[i])/(2*r)}}
 path(spec){const X=this.pathX;if(spec.part){X.fill(this.ox);return}let x=spec.groom?.x0??0,vx=0;for(let j=PH-1;j>=0;j--){const z=j+.5-this.iz;const sl=(this.midAt(x+40,z)-this.midAt(x-40,z))/80;vx=vx*.985-sl*.012-x*.000012;vx=clamp(vx,-.3,.3);if(spec.base.type==='gen')vx=0;x=clamp(x+vx,-260,260);X[j]=x}if(this.lines?.length){const l=this.lines[0];for(let j=0;j<PH;j++)X[j]=clamp(l.x+Math.tan(l.h)*(l.z-(j+.5-this.iz)),-260,260)}else this.blur(X,60);if(spec.path)follow(this,spec.path)}
 spotH(B,x,z){
  const base=B.elev??35; let h=base;
  if(B.terraces){
    for(const t of B.terraces){
      const e=t.edge??4;
      if(t.kind==='stepZ'){
        const fx=smooth(t.x0-e,t.x0,x)*(1-smooth(t.x1,t.x1+e,x));
        const fz=smooth(t.z0,t.z1,z);
        h+=t.h*fx*fz;
      }else if(t.kind==='plateau'){
        const fx=smooth(t.x0-e,t.x0,x)*(1-smooth(t.x1,t.x1+e,x));
        const fz=smooth(t.z0-e,t.z0,z)*(1-smooth(t.z1,t.z1+e,z));
        h+=t.h*fx*fz;
      }else if(t.kind==='slopeZ'){
        const fx=smooth(t.x0-e,t.x0,x)*(1-smooth(t.x1,t.x1+e,x));
        const fz=clamp((z-t.z0)/(t.z1-t.z0));
        const cap=t.z2!==undefined?1-smooth(t.z2,t.z2+e,z):1;
        h+=t.h*fx*fz*cap;
      }else if(t.kind==='slopeX'){
        const fz=smooth(t.z0-e,t.z0,z)*(1-smooth(t.z1,t.z1+e,z));
        const fx=clamp((x-t.x0)/(t.x1-t.x0));
        const cap=t.x2!==undefined?1-smooth(t.x2,t.x2+e,x):1;
        h+=t.h*fx*fz*cap;
      }
    }
  }
  const r=Math.hypot(x,z);
  const hz=B.horizon||'flat-city';
  if(r>260){
    const sd=(B.seed||1)*17.31;
    if(hz==='coastal-hills'){
      const f=smooth(600,2600,r), n=ridged(x*.00028+sd,z*.00028,5,.48);
      h+=f*n*190*(.35+.65*smooth(-800,1200,z));
    }else if(hz==='bay-hills'){
      const f=smooth(700,3200,r), n=ridged(x*.00024+sd,z*.00024,5,.45);
      h+=f*n*150*smooth(-200,1400,-x);
    }else if(hz==='nordic-hills'){
      const f=smooth(350,2200,r), n=ridged(x*.00034+sd,z*.00034,5,.5);
      h+=f*n*230*(.4+.6*smooth(-400,1000,z));
    }else{
      const f=smooth(800,3600,r);
      h+=f*(fbm(x*.00025+sd,z*.00025,4)+.3)*28;
    }
  }
  return h;
 }
 generate(B){const M=this.mid=new Float32Array(MN*MN),F=this.far=new Float32Array(FN*FN);
  if(B.spot){
   for(let j=0;j<MN;j++)for(let i=0;i<MN;i++)M[j*MN+i]=this.spotH(B,(i-MN/2+.5)*MC,(j-MN/2+.5)*MC);
   for(let j=0;j<FN;j++)for(let i=0;i<FN;i++)F[j*FN+i]=this.spotH(B,(i-FN/2+.5)*FC,(j-FN/2+.5)*FC);
   return;
  }
  const sl=Math.tan((B.steep??16)*Math.PI/180),sd=(B.seed||1)*17.31,R=(B.ridges??.5);
  const H=(x,z)=>{const r=Math.hypot(x,z),run=z*sl*(1-smooth(1500,5200,Math.abs(z))*.75);const v=smooth(200,1500,Math.abs(x));
   let h=1900+run;h+=(ridged(x*.0006+sd,z*.0006,6,.5)-.35)*(60+900*v*smooth(300,3800,r)+240*R*v);h+=fbm(x*.004+sd,z*.004,4)*26*(B.bumps??.4)*(.35+v);h+=v*v*70*(B.bowl??.5);return B.grade?lerp(1900+run,h,smooth(B.grade,B.grade+180,Math.abs(x))):h};
  for(let j=0;j<MN;j++)for(let i=0;i<MN;i++)M[j*MN+i]=H((i-MN/2+.5)*MC,(j-MN/2+.5)*MC);
  for(let j=0;j<FN;j++)for(let i=0;i<FN;i++){const x=(i-FN/2+.5)*FC,z=(j-FN/2+.5)*FC,r=Math.hypot(x,z);F[j*FN+i]=lerp(H(x,z),700+ridged(x*.00011+sd,z*.00011,7,.5)*1900,smooth(4200,9000,r))}}
 plant(spec){for(const _ of this.planting(spec));}
 *planting(spec){const T=spec.trees||{},line=T.line??1e9,den=T.density??0;this.trees=[];const r=rng((spec.base.seed||7)*31+5);const P=this.paintTrees,W=this.woods=new Woods(this,spec),S=spec.base.type==='real'&&this.own?.stand;
  if(den>0||P){const st=5.2;let row=0;const Q=spec.part,{ox,oz}=this,tall=Q&&this.wood?.tall,H=Q&&spec.home?.trees,zs=Q?Math.ceil((oz-1500)/st)*st:-1500,xs=Q?Math.ceil((ox-900)/st)*st:-900;if(H)for(const t of H)if(!t.f&&Math.abs(t.x)<740&&Math.abs(t.z)<1330&&Math.abs(t.x-ox)<900&&Math.abs(t.z-oz)<1500)this.trees.push({x:t.x,z:t.z,y:t.y,s:t.s,r:t.r,k:t.k})/* on the mountain round the place a tree belongs to its spot, whatever field you see it from */
   for(let z=zs;z<oz+1500;z+=st){if((++row&7)===0)yield;for(let x=xs;x<ox+900;x+=st){let a,b,c,d;if(Q){const I=Math.round(x/st),J=Math.round(z/st);a=hash(I,J,1);b=hash(I,J,2);c=hash(I,J,3);d=hash(I,J,4)}else{a=r();b=r();c=r();d=r()}const px=x+a*st*1.3,pz=z+b*st*1.3;if(H&&Math.abs(px)<742&&Math.abs(pz)<1332)continue;const lx=Math.abs(px-ox),lz=Math.abs(pz-oz),inside=lx<PW/2-2&&lz<PH/2-2;
    const h=this.ground(px,pz);let cl=fbm(px*.007+40,pz*.007,3)*.9+.32-smooth(line-140,line+40,h)*1.5;let q=S&&inside?standAt(S,px,pz)*clamp(.35+den*.6):den*clamp(cl*1.5);const seen=crowns(this.wood,px,pz);if(seen>=0)q=seen;
    if(inside&&seen<0){const j=Math.floor(pz+this.iz),dd=Math.abs(px-this.pathX[j]),w=(spec.groom?.width??34)*.5;q*=this.glade?smooth(7,34,dd):spec.groom?.width===0?smooth(5,16,dd):smooth(w+5,w+26,dd)}
    q*=(1-smooth(760,930,lx+noise(pz*.01,3)*60))*(1-smooth(1360,1530,lz+noise(px*.01,7)*60));if(this.lines.length)q*=smooth(5,22,this.lineEdge(px,pz));if(this.pistes)q*=smooth(3,15,offPiste(this,px,pz));if(this.trail8)q*=smooth(-1,5,this.offTrail(px,pz));if(inside)q=room(this,spec,px,pz,q);
    if(P&&inside){const v=P[(Math.floor(pz+this.iz)>>2)*(PW>>2)+(Math.floor(px+this.ix)>>2)];if(v)q=v===1?0:Math.max(q,(v-1)/254)}
    if(!inside&&seen<0&&!W.none)q=Math.max(q,W.at(px,pz)*smooth(-20,240,Math.max(lx-PW/2,lz-PH/2)+noise(px*.008,pz*.008)*110))*(1-smooth(800,900,lx))*(1-smooth(1390,1500,lz)); // beyond the slopes nobody can ride into a tree, and the real wood is closed there
    if(c>q||inside&&this.rockAt(px,pz)>.5||this.water!==null&&this.deep(px,pz,h-1.5)>0)continue;const sl=Math.abs(this.ground(px+3,pz)-h)+Math.abs(this.ground(px,pz+3)-h);if(sl>5.5||inside&&formAt(this,px,pz,1))continue;
    const near=this.near(px,pz);if(near&&near.some(o=>(px-o.x)**2+(pz-o.z)**2<(o.d.rail||o.d.off?o.R+3:2)**2&&this.inFeature(o,px,pz)))continue;
    const hi=tall?tall[Math.floor((pz-oz)/4+this.wood.h/2)*this.wood.w+Math.floor((px-ox)/4+this.wood.w/2)]:0,s=hi>0?clamp(hi*3*(.62+d*.5),2.6,38):(5+d*d*13)*(T.size??1)*lerp(1,.45,smooth(line-220,line,h));this.trees.push({x:px,z:pz,y:h,s,r:a*6.28,k:Math.floor(b*4)})}}}yield;
  for(const o of this.features)if(o.f.t==='tree')this.trees.push({x:o.x,z:o.z,y:this.ground(o.x,o.z),s:o.p.s,r:o.id,k:o.id&3,f:o});
  this.rootTrees()}
 rootTrees(){this.treeCells.clear();for(const t of this.trees){const k=((t.x+16384)>>3)*8192+((t.z+16384)>>3);let L=this.treeCells.get(k);if(!L)this.treeCells.set(k,L=[]);L.push(t)}}
 // metres from the edge of the nearest run or road of the mountain (pistes.js), under zero on it
 offTrail(x,z){const E=this.trail8,u=clamp((x+this.ix+BELT)/8-.5,0,222.999),v=clamp((z+this.iz+BELT)/8-.5,0,350.999),i=Math.floor(u),j=Math.floor(v),k=j*224+i,a=E[k]+(E[k+1]-E[k])*(u-i);return a+(E[k+224]+(E[k+225]-E[k+224])*(u-i)-a)*(v-j)}
 inFeature(o,x,z){const dx=x-o.x,dz=z-o.z,u=dx*o.c+dz*o.s,v=dx*o.s-dz*o.c;return v>-12&&v<o.R+4&&Math.abs(u)<(o.d.pipe?o.p.w/2+9:(o.p.w||4)/2+7)}
 // nearest place without a tree, a rail or a cliff. ride: you also have to be able to ride away from it, so not the bottom of a gap or the foot of a rock
 // how close the nearest rail passes, measured along its whole length
 railNear(x,z){let m=9;for(const o of this.near(x,z)||[])for(const R of o.rails)for(let i=1;i<R.pts.length;i++){const a=R.pts[i-1],b=R.pts[i],dx=b[0]-a[0],dz=b[2]-a[2],t=clamp(((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1));m=Math.min(m,Math.hypot(a[0]+dx*t-x,a[2]+dz*t-z)-R.r)}return m}
 // a place to stand, or with ride on a place to start riding from: the way straight down from it has to be free too, for `far` metres
 clearSpot(x,z,r=1,ride=false){
  const ok=(a,b,far,lax)=>{if(this.beyond(a,b)>OUT||this.water!==null&&!this.frozen&&this.height(a,b)===this.water)return false;if(this.rockAt(a,b)>.42||this.rockAt(a+.7,b)>.6||this.rockAt(a-.7,b)>.6||this.rockAt(a,b+.7)>.6||this.rockAt(a,b-.7)>.6)return false;let c=true;this.treesNear(a,b,t=>{if(Math.hypot(t.x-a,t.z-b)<r+.3+t.s*.012)c=false});if(!c||this.railNear(a,b)<r+.5)return false;
   for(const q of solids(this,a,b,r+.5,SOLID))if(footprintDistance(q,a,b)<r+.2)return false;
   if(Math.hypot(this.height(a+1,b)-this.height(a-1,b),this.height(a,b+1)-this.height(a,b-1))>=(ride?2.96:3.2))return false;if(!ride)return true;
   let px=a,pz=b,h=this.height(a,b),lo=h,vx=0,vz=-1,s0=null;for(let i=0;i<far;i++){const gx=this.height(px+.8,pz)-this.height(px-.8,pz),gz=this.height(px,pz+.8)-this.height(px,pz-.8),l=Math.hypot(gx,gz),k=i?.4:.9;if(l>.02){vx=vx*(1-k)-gx/l*k;vz=vz*(1-k)-gz/l*k}const m=Math.hypot(vx,vz)||1;vx/=m;vz/=m;px+=vx;pz+=vz;const q=this.height(px,pz),d=h-q;if(this.hit?.d.rock||i<8&&this.rockAt(px,pz)>.6||q>lo+.3||d>(lax?3.2:1.55)||!lax&&s0!==null&&(d-s0>.65||s0-d>.75))return false;s0=d;if((!lax||i<9)&&this.railNear(px,pz)<.75)return false;let t=false;if(!lax||i<6)this.treesNear(px,pz,e=>{if(Math.hypot(e.x-px,e.z-pz)<.8)t=true});if(t||blockedByStructure(this,px,pz,.8))return false;lo=Math.min(lo,q);h=q}return true};
  // A crystal can be wider than the usual 20 m search radius, even before sled clearance.
  const attempts=this.spec?.spire?160:90;
  for(const[far,n,lax]of ride?[[22,120,0],[15,170,0],[14,260,1]]:[[0,attempts,1]])for(let i=0;i<n;i++){const d=i*(ride?.12:.22),q=i*2.4,a=x+Math.cos(q)*d,b=z+Math.sin(q)*d;if(ok(a,b,far,lax))return{x:a,z:b}}return ride?this.clearSpot(x,z,r):{x:clamp(x,this.ox-PW/2-OUT,this.ox+PW/2+OUT),z:clamp(z,this.oz-PH/2-OUT,this.oz+PH/2+OUT)}}
 treesNear(x,z,f){const cx=(x+16384)>>3,cz=(z+16384)>>3;for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const L=this.treeCells.get((cx+i)*8192+cz+j);if(L)for(const t of L)f(t)}}
 // -------- editing
 brush(kind,x,z,r,amt,ref){const i0=clamp(Math.floor(x-r+this.ix),1,PW-2),i1=clamp(Math.ceil(x+r+this.ix),1,PW-2),j0=clamp(Math.floor(z-r+this.iz),1,PH-2),j1=clamp(Math.ceil(z+r+this.iz),1,PH-2),a=this.play,s=this.surf;
  const src=kind==='smooth'?a.slice(j0*PW-PW,(j1+2)*PW):null,o=j0*PW-PW;
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const d=Math.hypot(i+.5-this.ix-x,j+.5-this.iz-z)/r;if(d>=1)continue;const f=(1-d*d)**2*amt,k=j*PW+i;
   if(kind==='raise')a[k]+=f;else if(kind==='lower')a[k]-=f;
   else if(kind==='smooth'){const q=k-o;const m=(src[q-1]+src[q+1]+src[q-PW]+src[q+PW]+src[q-PW-1]+src[q-PW+1]+src[q+PW-1]+src[q+PW+1])/8;a[k]=lerp(a[k],m,clamp(f*3))}
   else if(kind==='flatten'){const t=ref.y+(j+.5-this.iz-ref.z)*ref.sz+(i+.5-this.ix-ref.x)*ref.sx;a[k]=lerp(a[k],t,clamp(f*.6))}
   else if(kind==='rough')a[k]+=f*(noise(i*.23,j*.23)+noise(i*.09,j*.09)*1.6);
   else if(kind==='groom'){s[k*4]=clamp(s[k*4]/255+f)*255;s[k*4+1]*=1-clamp(f)}
   else if(kind==='pack')s[k*4+1]*=1-clamp(f);
   else if(kind==='powder'){s[k*4+1]=clamp(s[k*4+1]/255+f)*255;s[k*4]*=1-clamp(f)}
   else if(kind==='ice')s[k*4+2]=clamp(s[k*4+2]/255+f)*255}
  if(kind==='groom'||kind==='powder'||kind==='ice'||kind==='pack'){const M=this.mask||(this.mask=new Uint8Array(PW*PH/4));for(let j=j0>>1;j<=j1>>1;j++)for(let i=i0>>1;i<=i1>>1;i++)if(Math.hypot(i*2+1-this.ix-x,j*2+1-this.iz-z)<r)M[j*512+i]=1}
  if(kind==='trees'||kind==='clear'){const P=this.paintTrees||(this.paintTrees=new Uint8Array((PW>>2)*(PH>>2)));for(let j=j0>>2;j<=j1>>2;j++)for(let i=i0>>2;i<=i1>>2;i++){const d=Math.hypot(i*4+2-this.ix-x,j*4+2-this.iz-z)/r;if(d<1){const k=j*(PW>>2)+i;P[k]=kind==='clear'?1:clamp(Math.max(P[k],1)+amt*90*(1-d),1,255)}}}
  else this.cover([i0-1,j0-1,i1+1,j1+1]);return[i0,j0,i1,j1]}
 // sparse RLE of quantised height deltas
 encodeDelta(){const q=this.kept||this;/* the first field, also while somebody is elsewhere on the mountain (roam.js) */if(q===this)this.slides?.hide(true);const s=rle(PW*PH,k=>clamp(Math.round((q.play[k]-q.base[k])*50),-32767,32767));if(q===this)this.slides?.hide(false);return s}
 applyDelta(s){unrle(s,(k,v)=>{this.play[k]=this.base[k]+v/50})}
 encodePaint(){if(this.kept)return this.encodePaint.call({...this.kept,slides:null,kept:null});this.slides?.hide(true);const s=this.surf,M=this.mask,r={a:M&&rle(PW*PH/4,k=>{if(!M[k])return 65535;const i=(k%512)*2,j=Math.floor(k/512)*2,q=(j*PW+i)*4;return(s[q]>>4)|(s[q+1]>>4)<<4|(s[q+2]>>4)<<8}),t:this.paintTrees?b64enc(packBytes(this.paintTrees)):null};this.slides?.hide(false);return r}
 applyPaint(p){if(p.a)unrle(p.a,(k,v)=>{if(v===65535)return;(this.mask||(this.mask=new Uint8Array(PW*PH/4)))[k]=1;const i=(k%512)*2,j=Math.floor(k/512)*2;for(let b=0;b<2;b++)for(let a=0;a<2;a++){const q=((j+b)*PW+i+a)*4;this.surf[q]=(v&15)*17;this.surf[q+1]=(v>>4&15)*17;this.surf[q+2]=(v>>8&15)*17}},true);if(p.t)this.paintTrees=unpackBytes(b64dec(p.t),(PW>>2)*(PH>>2));}
}
function rle(n,f){const o=[];let k=0;while(k<n){const v=f(k);let r=1;while(k+r<n&&r<65535&&f(k+r)===v)r++;o.push(r,v&65535);k+=r}return b64enc(new Uint8Array(new Uint16Array(o).buffer))}
function unrle(s,f,uns){const a=new Uint16Array(b64dec(s).buffer);let k=0;for(let i=0;i<a.length&&k<PW*PH;i+=2){let v=a[i+1];if(!uns&&v>32767)v-=65536;if(v||uns)for(let r=0;r<a[i]&&k+r<PW*PH;r++)f(k+r,v);k+=a[i]}}
function packBytes(a){const o=[];let k=0;while(k<a.length){let r=1;while(k+r<a.length&&r<255&&a[k+r]===a[k])r++;o.push(r,a[k]);k+=r}return new Uint8Array(o)}
function unpackBytes(a,n){const o=new Uint8Array(n);let k=0;for(let i=0;i<a.length;i+=2){o.fill(a[i+1],k,k+a[i]);k+=a[i]}return o}
