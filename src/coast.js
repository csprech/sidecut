// Where land and water meet, worked out on the heights alone: which hollows hold the lake, the strip that the tide keeps free of snow, and lakes that are frozen over.
// What a place says about its water, and all it has to say. Everything has a value of its own when it is left out:
//   water: { level: 0,            metres above the sea. Needed. Land below it is under water (sea, fjord), or only the hollow that holds the lake (lake)
//            kind: 'sea',         'sea': swell and long waves, 'fjord': short waves, no swell, 'lake': flat, only where the ground is a shallow hollow of at most 10 m (tools/dem/bake.py lays that floor)
//            ice: 0,              0 to 1. From .12 broken ice drifts on it and icebergs and floes stand in it, more the higher it is (.5: a fjord with a glacier in it). It also ices the stones of the shore
//            frozen: false,       lakes only: black ice under drifts that a board, boots and the snowmobile ride on. No waves, no icebergs
//            tint: 'coast',       a name from TINT in render/water.js ('ocean', 'coast', 'fjord', 'lake', 'milk' below a glacier, 'silt'; by kind when left out), or the colour of the deep as [r, g, b]
//            tide: .9,            metres above the level that stay free of snow (1.1 in a fjord, .1 at a lake)
//            swell: 1.1,          metres, the height of the long waves (only the sea has them)
//            at: [x, z] }         a spot that is in the lake for certain, when the lake is small or the ground knows several hollows
//   glacier: .85 or { amount, dir, elev }   how much bare ice shows blue where the snow is off; dir: which way it flows in radians, elev: only above this height. .6 when the place has crevasses and says nothing
//   crevasses: [...]             in place of those in places/slots.js, in the same form (see crevasse.js); [] for none. To find spots for a new place: node tools/dem/crevasses.mjs <id>
// After the build the terrain has: T.water (the level, or null), T.frozen, T.tide, T.pool(x, z) (in the lake or not; null at the sea), T.pond (the box round it), T.bergs, T.floes, T.crevasses. T.deep(x, z, T.bed(x, z)) is the depth of the water there.
import{clamp,lerp,smooth,noise}from'./util.js';
import{placeIce}from'./ice.js';
const PW=1024,PH=2048,MN=1024,MC=8,FN=512,FC=128; // the fields of terrain.js
export const TIDE={sea:.9,fjord:1.1,lake:.1}; // metres above the level where the snow ends
// Cells below the level that hang together and have the shallow floor that tools/dem/bake.py lays under a lake (9 m at most). The valley below the lake lies lower than that and stays dry. at: a cell that is in the lake for certain. Returns one byte per cell, one cell wider than the water, and the edges of what it found, or null
export function pools(H,n,L,least,at=-1){const seen=new Uint8Array(n*n),out=new Uint8Array(n*n),Q=new Int32Array(n*n);let x0=n,x1=-1,z0=n,z1=-1,cells=0;
 for(let s=0;s<n*n;s++){if(seen[s]||!(H[s]<L-.02))continue;let a=0,b=0,lo=H[s],hit=false;Q[b++]=s;seen[s]=1;while(a<b){const k=Q[a++],i=k%n,h=H[k];if(h<lo)lo=h;if(k===at)hit=true;if(i>0&&!seen[k-1]&&H[k-1]<L-.02){seen[k-1]=1;Q[b++]=k-1}if(i<n-1&&!seen[k+1]&&H[k+1]<L-.02){seen[k+1]=1;Q[b++]=k+1}if(k>=n&&!seen[k-n]&&H[k-n]<L-.02){seen[k-n]=1;Q[b++]=k-n}if(k<n*n-n&&!seen[k+n]&&H[k+n]<L-.02){seen[k+n]=1;Q[b++]=k+n}}
  if(b<least&&!hit||lo<L-10.5)continue;cells+=b;for(let q=0;q<b;q++){const k=Q[q],i=k%n,j=(k-i)/n;if(i<x0)x0=i;if(i>x1)x1=i;if(j<z0)z0=j;if(j>z1)z1=j;for(let e=Math.max(0,j-1);e<=Math.min(n-1,j+1);e++)for(let f=Math.max(0,i-1);f<=Math.min(n-1,i+1);f++)out[e*n+f]=255}}
 return cells?{mask:out,cells,box:[x0,z0,x1+1,z1+1]}:null}
// The coarse fields have a shore that runs in steps from cell to cell. Weighing each cell near it with its neighbours gives it back its curves
function round(H,n,L,s){const M=new Map(),w=k=>H[k]<L?1:0,G=[1,4,6,4,1];for(let j=2;j<n-2;j++)for(let i=2;i<n-2;i++){const k=j*n+i,a=w(k);if(Math.abs(H[k]-L)>9.2||w(k-1)===a&&w(k+1)===a&&w(k-n)===a&&w(k+n)===a&&w(k-2)===a&&w(k+2)===a&&w(k-2*n)===a&&w(k+2*n)===a)continue;let q=0;for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)q+=w(k+y*n+x)*G[y+2]*G[x+2];q=q/128-1;/* 1 deep in the water, -1 well on land */
  if(a)M.set(k,q>0?Math.min(L-.02,L-q*s*.13):L-q*s*.1);else if(q>0&&H[k]<L+3)M.set(k,L-q*s*.1);else if(q<=0)M.set(k,Math.max(H[k],L-q*s*.08+.02))}for(const[k,h]of M)H[k]=h}
// Waves cut a ledge into a steep bank. Without one the bank is steeper than the grid can show, and the edge of the water runs in teeth from triangle to triangle. up: how steep the ledge may be, wide: metres of it
function ledge(H,n,m,L,s,up,wide,inn){const E=new Uint8Array(n*m).fill(255);let any=false;for(let k=0;k<n*m;k++)if(H[k]<L&&(!inn||inn(k))){E[k]=0;any=true}if(!any)return;
 for(let j=1;j<m;j++)for(let i=1;i<n-1;i++){const k=j*n+i,a=Math.min(E[k-1]+5,E[k-n]+5,E[k-n-1]+7,E[k-n+1]+7);if(a<E[k])E[k]=a}for(let j=m-2;j>=0;j--)for(let i=n-2;i>0;i--){const k=j*n+i,a=Math.min(E[k+1]+5,E[k+n]+5,E[k+n+1]+7,E[k+n-1]+7);if(a<E[k])E[k]=a}
 for(let k=0;k<n*m;k++){const d=(E[k]-2.5)*s/5;if(d<=0||d>=wide*1.8)continue;const top=L+.06+up*d;if(H[k]>top)H[k]=lerp(top,H[k],smooth(wide,wide*1.8,d))}}
// the finer ground beside the field was measured against the shore as it was before
function calm(T,L){const K=T.skirt.h,W=896,H=1408;for(let j=0,k=0;j<H;j++)for(let i=0;i<W;i++,k++)if(K[k]){const m=T.midAt((i+.5)*2-W+T.ox,(j+.5)*2-H+T.oz);K[k]*=smooth(L+.5,L+5,Math.min(m,m+K[k]))}}
// called while the terrain is built, before features and trees are put on it. T.pool(x,z): is this spot part of the lake (null: everything below the level is water). T.pond: middle and half size of the box around it. T.tide: height of the strip without snow
export function*coast(T,spec){const W=spec.water;T.pool=T.pond=T.pools=null;T.tide=0;T.frozen=false;T.bergs=[];T.floes=[];if(!W||T.water===null)return;const L=T.water,kind=W.kind||'sea',N=T.base,S=T.surf,R=T.rock,own=R&&T.own;if(own){own.all||=own.snow.slice();own.snow.set(own.all)}if(T.shored!==T.mid){T.shored=T.mid;round(T.mid,MN,L,MC);round(T.far,FN,L,FC);if(kind!=='lake')ledge(T.mid,MN,MN,L,MC,.42,14);if(T.skirt)calm(T,L)}T.frozen=kind==='lake'&&(!!W.frozen||(W.ice||0)>=.9);T.tide=T.frozen?0:W.tide??TIDE[kind]??.9;
 yield; if(kind==='lake'){const cell=(n,c)=>W.at?clamp(Math.floor((W.at[1]-T.oz)/c+n/2),0,n-1)*n+clamp(Math.floor((W.at[0]-T.ox)/c+n/2),0,n-1):-1,m=pools(T.mid,MN,L,40,cell(MN,MC)),f=pools(T.far,FN,L,4,-1);if(!m&&!f){T.water=null;T.tide=0;T.frozen=false;return}
  T.pools={mid:m?.mask||null,far:f?.mask||null};const ox=T.ox,oz=T.oz;T.pool=(x,z)=>{x-=ox;z-=oz;const q=Math.max(Math.abs(x),Math.abs(z))<4000,M=q?T.pools.mid:T.pools.far,n=q?MN:FN,c=q?MC:FC,i=Math.floor(x/c+n/2),j=Math.floor(z/c+n/2);return!!M&&i>=0&&j>=0&&i<n&&j<n&&M[j*n+i]>0};
  let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const[q,n,s]of[[m,MN,MC],[f,FN,FC]])if(q){a=Math.min(a,(q.box[0]-n/2)*s);b=Math.min(b,(q.box[1]-n/2)*s);c=Math.max(c,(q.box[2]-n/2)*s);d=Math.max(d,(q.box[3]-n/2)*s)}T.pond=[(a+c)/2+ox,(b+d)/2+oz,(c-a)/2+40,(d-b)/2+40]}
 if(T.frozen){placeIce(T,spec);return}
 yield; ledge(N,PW,PH,L,1,.55,3.2,T.pool&&(k=>T.pool(k%PW+.5-T.ix,(k/PW|0)+.5-T.iz)));const tide=T.tide,top=L+tide*1.5+.2;yield;
 for(let j=0;j<PH;j++)for(let i=0;i<PW;i++){if(i===0&&(j&127)===127)yield;const k=j*PW+i,h=N[k];if(h>top)continue;const x=i+.5-T.ix,z=j+.5-T.iz;if(T.pool&&!T.pool(x,z))continue;
  const end=L+tide*(.72+.5*noise(x*.045,z*.045+5)+.22*noise(x*.19+3,z*.19)),t=1-smooth(end-.12,end,h);if(t<=0)continue;
  const gx=N[k+(i<PW-1?1:0)]-N[k-(i?1:0)],gz=N[k+(j<PH-1?PW:0)]-N[k-(j?PW:0)],steep=smooth(.55,.85,Math.hypot(gx,gz)/2);/* on a bank steeper than that the strip is narrower than one cell, and the picture draws it by its height */if(h>L){const q=own?Math.min(.8,own.snow[k]*.02):.3;N[k]=lerp(h,Math.max(h-q,Math.min(h,L+.04)),t)}if(R)R[k]=Math.max(R[k],255*t*(1-steep));if(own)own.snow[k]*=1-t*(1-steep);if(T.snow)T.snow[k]*=1-t*(1-steep);S[k*4+1]*=1-t;S[k*4]*=1-t}
 T.play.set(N);placeIce(T,spec)}
