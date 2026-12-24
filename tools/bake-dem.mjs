// Bakes real elevation (AWS/Mapzen Terrain Tiles) into rotated local heightmaps. Fall line runs along -Z.
import fs from 'fs';import {PNG} from 'pngjs';
const LOC=[
 {id:'mammoth',lat:37.6425,lon:-119.0345,target:.25,r:900},
 {id:'laax',lat:46.8330,lon:9.2220,target:.27,r:1200},
 {id:'whistler',lat:50.0930,lon:-122.8950,target:.29,r:1200},
 {id:'niseko',lat:42.8640,lon:140.6800,target:.33,r:1200},
 {id:'thompson',lat:61.1650,lon:-145.6600,target:.56,r:3500,steep:1},
 {id:'jackson',lat:43.5960,lon:-110.8620,target:.42,r:1300},
 // contest venues lie along a surveyed line: [top, bottom], with the top at z = zt. `pts` prints other mapped points in local metres.
 {id:'livigno',line:[[46.5398,10.1507],[46.5387,10.1424]],zt:420},
 {id:'genting',line:[[40.95468,115.40990],[40.95936,115.41479]],zt:420},
 {id:'phoenix',line:[[37.57500,128.32300],[37.58100,128.32585]],zt:420,xo:200,pts:{pipeTop:[37.58152,128.31979],pipeEnd:[37.58332,128.32191]}},
 {id:'rosa',line:[[43.6530,40.3178],[43.6538,40.3256]],zt:420,xo:-100,pts:{pipeTop:[43.65038,40.32317],pipeEnd:[43.65243,40.32449]}},
 {id:'aspen',line:[[39.2008,-106.8640],[39.2050,-106.8605]],zt:420,pts:{pipeTop:[39.20331,-106.86385],pipeEnd:[39.20450,-106.86150]}},
 {id:'baldface',line:[[49.60309,-117.31741],[49.60309,-117.30078]],zt:800},
 {id:'selector',line:[[43.6079,-110.8413],[43.6002,-110.8325]],zt:900},
 {id:'montana',line:[[50.9511,-118.0681],[50.9497,-118.0880]],zt:900},
];
const cache={};
async function tile(z,x,y){const k=`${z}_${x}_${y}`;if(cache[k])return cache[k];const f=`tools/cache/${k}.png`;
 if(!fs.existsSync(f)){const r=await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`);if(!r.ok)throw Error(k+r.status);fs.writeFileSync(f,Buffer.from(await r.arrayBuffer()));}
 const p=PNG.sync.read(fs.readFileSync(f));const h=new Float32Array(65536);for(let i=0;i<65536;i++)h[i]=p.data[i*4]*256+p.data[i*4+1]+p.data[i*4+2]/256-32768;return cache[k]=h;}
const merc=(lat,lon,z)=>{const n=256*2**z,s=Math.sin(lat*Math.PI/180);return[(lon+180)/360*n,(.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n]};
async function prep(lat,lon,z,radius){ // stitched mosaic
 const mpp=156543.03*Math.cos(lat*Math.PI/180)/2**z,[cx,cy]=merc(lat,lon,z),R=radius/mpp+4;
 const x0=Math.floor((cx-R)/256),x1=Math.floor((cx+R)/256),y0=Math.floor((cy-R)/256),y1=Math.floor((cy+R)/256),W=(x1-x0+1)*256,H=(y1-y0+1)*256,a=new Float32Array(W*H);
 const jobs=[];for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)jobs.push([x,y]);
 for(let i=0;i<jobs.length;i+=16)await Promise.all(jobs.slice(i,i+16).map(async([x,y])=>{const t=await tile(z,x,y);for(let r=0;r<256;r++)a.set(t.subarray(r*256,r*256+256),((y-y0)*256+r)*W+(x-x0)*256)}));
 const c=(t)=>[(-t+2*t*t-t*t*t)/2,(2-5*t*t+3*t*t*t)/2,(t+4*t*t-3*t*t*t)/2,(-t*t+t*t*t)/2];
 return (e,n)=>{const px=cx+e/mpp-x0*256-.5,py=cy-n/mpp-y0*256-.5,ix=Math.floor(px),iy=Math.floor(py),wx=c(px-ix),wy=c(py-iy);let s=0;for(let j=0;j<4;j++)for(let i=0;i<4;i++)s+=a[Math.min(H-1,Math.max(0,iy+j-1))*W+Math.min(W-1,Math.max(0,ix+i-1))]*wx[i]*wy[j];return s}}
function save(file,h,n){let mn=1e9,mx=-1e9;for(const v of h){mn=Math.min(mn,v);mx=Math.max(mx,v)}const sc=(mx-mn)/65535;const p=new PNG({width:n,height:n,colorType:2});for(let i=0;i<n*n;i++){const v=Math.round((h[i]-mn)/sc);p.data[i*4]=v>>8;p.data[i*4+1]=v&255;p.data[i*4+2]=0;p.data[i*4+3]=255}
 fs.writeFileSync(file,PNG.sync.write(p,{colorType:2,deflateLevel:9}));return{min:mn,scale:sc}}
const only=process.argv[2];const meta=fs.existsSync('assets/dem/meta.json')?JSON.parse(fs.readFileSync('assets/dem/meta.json')):{};
for(const L of LOC){if(only&&!only.split(',').includes(L.id))continue;
 let best={sc:1e9};if(L.line){const [[a,b],[c,d]]=L.line,m=111320,k=m*Math.cos(a*Math.PI/180),n=(c-a)*m,e=(d-b)*k,len=Math.hypot(n,e),A=Math.atan2(e,n);const o=L.xo||0;L.lat=a+(Math.cos(A)*L.zt+Math.sin(A)*o)/m;L.lon=b+(Math.sin(A)*L.zt-Math.cos(A)*o)/k;L.r=0;best={sc:0,ce:0,cn:0,a:(A*180/Math.PI+360)%360};console.log(L.id,'line',len.toFixed(0),'m, z',L.zt,'to',(L.zt-len).toFixed(0));for(const q in L.pts||{}){const E=(L.pts[q][1]-L.lon)*k,N=(L.pts[q][0]-L.lat)*m;console.log('  ',q,'x',(E*Math.cos(A)-N*Math.sin(A)).toFixed(0),'z',(-(E*Math.sin(A)+N*Math.cos(A))).toFixed(0))}}
 const s0=await prep(L.lat,L.lon,14,L.r+7500);
 if(!L.line)for(let ce=-L.r;ce<=L.r;ce+=100)for(let cn=-L.r;cn<=L.r;cn+=100){if(Math.hypot(ce,cn)>L.r)continue;for(let a=0;a<360;a+=10){const th=a*Math.PI/180,dx=Math.sin(th),dy=Math.cos(th);let sc=0,ph=0;const hs=[];
  for(let k=0;k<=24;k++){const s=(k-12)*76;hs.push(s0(ce+dx*s,cn+dy*s));}
  if(hs[0]-hs[24]<200)continue;
  for(let k=1;k<=24;k++){const g=(hs[k-1]-hs[k])/76;sc+=(g-L.target)**2*(g<.1?4:1);if(g<0)sc+=.3}
  if(sc<best.sc){for(let k=2;k<24;k+=3){const s=(k-12)*76;const l=(s0(ce+dx*s+dy*60,cn+dy*s-dx*60)-s0(ce+dx*s-dy*60,cn+dy*s+dx*60))/120;sc+=l*l*.8}
   if(sc<best.sc)best={sc,ce,cn,a}}}}
 const th=best.a*Math.PI/180,dn=[Math.sin(th),Math.cos(th)],rt=[Math.cos(th),-Math.sin(th)];
 const at=(f,x,z)=>f(best.ce+rt[0]*x-dn[0]*z,best.cn+rt[1]*x-dn[1]*z);
 const N=1024,mid=new Float32Array(N*N);for(let j=0;j<N;j++)for(let i=0;i<N;i++)mid[j*N+i]=at(s0,(i-512+.5)*8,(j-512+.5)*8);
 const s1=await prep(L.lat,L.lon,10,48000);const F=512,far=new Float32Array(F*F);for(let j=0;j<F;j++)for(let i=0;i<F;i++)far[j*F+i]=at(s1,(i-256+.5)*128,(j-256+.5)*128);
 const lat=L.lat+best.cn/111320,lon=L.lon+best.ce/(111320*Math.cos(L.lat*Math.PI/180));
 meta[L.id]={lat,lon,bearing:best.a,mid:save(`assets/dem/${L.id}_mid.png`,mid,N),far:save(`assets/dem/${L.id}_far.png`,far,F)};
 // debug hillshade
 const im=new PNG({width:N,height:N});for(let j=0;j<N;j++)for(let i=0;i<N;i++){const g=(a,b)=>mid[Math.min(N-1,Math.max(0,b))*N+Math.min(N-1,Math.max(0,a))];const nx=(g(i-1,j)-g(i+1,j))/16,nz=(g(i,j-1)-g(i,j+1))/16,l=1/Math.hypot(nx,1,nz);let v=Math.max(0,(-.6*nx+.7-.4*nz)*l)*255;const x=(i-512)*8,z=(j-512)*8;const e=Math.abs(Math.abs(x)-512)<6&&Math.abs(z)<1024||Math.abs(Math.abs(z)-1024)<6&&Math.abs(x)<512;im.data.set(e?[255,60,0,255]:[v,v,v,255],(j*N+i)*4)}
 fs.writeFileSync(`shots/dem_${L.id}.png`,PNG.sync.write(im));
 const prof=[];for(let z=1000;z>=-1000;z-=100)prof.push(z+':'+Math.round(at(s0,0,z)));console.log(L.id,best.sc.toFixed(3),best.a,lat.toFixed(4),lon.toFixed(4),prof.join(' '));
}
fs.writeFileSync('assets/dem/meta.json',JSON.stringify(meta));
