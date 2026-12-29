export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
export const lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
export const damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
export const DEG=Math.PI/180;
export const wrap=a=>{a=(a+Math.PI)%(2*Math.PI);return a<0?a+Math.PI:a-Math.PI};
export function rng(seed){let s=seed>>>0||1;return()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const P=new Uint8Array(512);{const r=rng(1337),p=[...Array(256).keys()];for(let i=255;i>0;i--){const j=r()*(i+1)|0;[p[i],p[j]]=[p[j],p[i]]}for(let i=0;i<512;i++)P[i]=p[i&255]}
const G=[1,1,-1,1,1,-1,-1,-1,1,0,-1,0,0,1,0,-1];
export function noise(x,y){ // gradient noise, about -1..1
 const X=Math.floor(x),Y=Math.floor(y),fx=x-X,fy=y-Y,u=fx*fx*fx*(fx*(fx*6-15)+10),v=fy*fy*fy*(fy*(fy*6-15)+10);
 const a=P[(X&255)+P[Y&255]]&7,b=P[(X+1&255)+P[Y&255]]&7,c=P[(X&255)+P[Y+1&255]]&7,d=P[(X+1&255)+P[Y+1&255]]&7;
 const g=(h,x,y)=>G[h*2]*x+G[h*2+1]*y;
 const n0=g(a,fx,fy),n1=g(b,fx-1,fy),n2=g(c,fx,fy-1),n3=g(d,fx-1,fy-1);
 return(n0+(n1-n0)*u+(n2-n0+(n0-n1-n2+n3)*u)*v)*1.4}
export function fbm(x,y,o=5,g=.5){let s=0,a=1,n=0;for(let i=0;i<o;i++){s+=noise(x,y)*a;n+=a;a*=g;const t=x*1.6+y*1.2;y=-x*1.2+y*1.6;x=t+13.7}return s/n}
export function ridged(x,y,o=5,g=.5){let s=0,a=1,n=0,p=1;for(let i=0;i<o;i++){let v=1-Math.abs(noise(x,y));v*=v;s+=v*a*p;p=v;n+=a;a*=g;const t=x*1.6+y*1.2;y=-x*1.2+y*1.6;x=t+7.3}return s/n}
// Quadratic-smooth cubic B-spline sampling on a texel-centred grid. Must match bspline() in the shaders.
// Work in pieces: a generator that gives way when its share of a frame is used up. `all` runs it through at once
export const all = it => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
export function bspline(a,w,h,px,py,out){
 px-=.5;py-=.5;const ix=Math.floor(px),iy=Math.floor(py),x=px-ix,y=py-iy;
 const x2=x*x,x3=x2*x,y2=y*y,y3=y2*y;
 const wx0=(1-3*x+3*x2-x3)/6,wx1=(4-6*x2+3*x3)/6,wx2=(1+3*x+3*x2-3*x3)/6,wx3=x3/6;
 const wy0=(1-3*y+3*y2-y3)/6,wy1=(4-6*y2+3*y3)/6,wy2=(1+3*y+3*y2-3*y3)/6,wy3=y3/6,W=w-1,H=h-1;/* asked for hundreds of times per picture: no arrays, they were a third of all rubbish */
 let c0=ix-1,c1=ix,c2=ix+1,c3=ix+2;if(c0<0||c3>W){c0=c0<0?0:c0>W?W:c0;c1=c1<0?0:c1>W?W:c1;c2=c2<0?0:c2>W?W:c2;c3=c3<0?0:c3>W?W:c3}
 let r0=iy-1,r1=iy,r2=iy+1,r3=iy+2;if(r0<0||r3>H){r0=r0<0?0:r0>H?H:r0;r1=r1<0?0:r1>H?H:r1;r2=r2<0?0:r2>H?H:r2;r3=r3<0?0:r3>H?H:r3}r0*=w;r1*=w;r2*=w;r3*=w;
 return wy0*(a[r0+c0]*wx0+a[r0+c1]*wx1+a[r0+c2]*wx2+a[r0+c3]*wx3)+wy1*(a[r1+c0]*wx0+a[r1+c1]*wx1+a[r1+c2]*wx2+a[r1+c3]*wx3)+wy2*(a[r2+c0]*wx0+a[r2+c1]*wx1+a[r2+c2]*wx2+a[r2+c3]*wx3)+wy3*(a[r3+c0]*wx0+a[r3+c1]*wx1+a[r3+c2]*wx2+a[r3+c3]*wx3)}
export function b64enc(u8){let s='';for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));return btoa(s)}
export function b64dec(s){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
