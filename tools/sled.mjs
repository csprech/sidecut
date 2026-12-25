// The same pictures of the snowmobile each time: node tools/sled.mjs <out prefix> [scenes or all] [quality] [w] [h]
// Positions are in the machine's own metres: right, up (the snow is at -.48), back.
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process';
const [out, only, q = 'high', w = 1600, h = 900] = process.argv.slice(2), port = 5300 + 1000 * (process.env.LANE || 0) + Math.floor(Math.random() * 400), srv = spawn(process.execPath, ['serve.mjs'], { env: { ...process.env, PORT: port } }); await new Promise(r => srv.stdout.once('data', r));
// scene: place, how to get there. park(z, u, bare): stands on the run at z, u metres beside its middle. see(eye, at, fov): a still. ride(n, stick, cam): drives, filmed by the game or by cam(S) that gives eye and target
const S = {
  front: ['mammoth', `await park(350,3,1);see([1.75,.62,-2.75],[0,.02,-.12],40)`],
  side: ['mammoth', `await park(350,3,1);see([4.1,.35,.12],[0,.10,.12],42)`],
  rear: ['mammoth', `await park(350,3,1);see([-1.75,.95,3.05],[0,.02,.35],40)`],
  top: ['mammoth', `await park(350,3,1);see([1.6,2.6,1.3],[0,0,.1],44)`],
  nose: ['mammoth', `await park(350,3,1);see([.0,.42,-3.3],[0,.12,0],34)`],
  cockpit: ['mammoth', `await park(350,3,1);see([.22,1.14,.62],[0,.42,-.42],52)`],
  dash: ['mammoth', `await park(350,3,1);see([.10,.98,.16],[0,.52,-.42],40)`],
  susp: ['mammoth', `await park(350,3,1);see([1.25,.05,-1.95],[.30,-.22,-.88],36)`],
  track: ['mammoth', `await park(350,3,1);see([1.35,-.10,1.75],[0,-.24,.75],38)`],
  skid: ['mammoth', `await park(350,3,1);see([1.75,-.22,.45],[0,-.24,.45],38)`],
  tail: ['mammoth', `await park(350,3,1);see([.75,.62,2.35],[0,.0,1.2],40)`],
  rack: ['mammoth', `await park(350,3,1);see([1.5,.8,1.4],[.2,.06,.6],40)`],
  seated: ['mammoth', `await park(350,3);see([2.0,.75,-2.7],[0,.30,-.05],42)`],
  hands: ['mammoth', `await park(350,3);see([-.95,1.05,-.95],[-.05,.52,-.28],40)`],
  feet: ['mammoth', `await park(350,3);see([1.55,.35,.05],[.2,-.02,-.05],40)`],
  straight: ['mammoth', `await park(380,-30);await ride(190,()=>({rt:.85}),()=>[[2.9,.5,-1.7],[0,.18,.1],46])`],
  roost: ['baldface', `await park(180,-90);await ride(110,()=>({rt:1}),()=>[[3.1,.7,2.2],[0,.15,.2],50])`],
  hill: ['baldface', `await park(165,20,0,Math.PI/2);await ride(110,i=>({rt:.7,lx:-.25}),()=>[[2.4,.6,-2.6],[0,.2,0],48])`],
  jump: ['mammoth', `const k=g.T.features.filter(o=>o.f.t==='kicker')[3],a=k.f.r,d=60;await put(k.x-Math.sin(a)*d,k.z+Math.cos(a)*d,a);let n=0;await ride(500,()=>{if(M.airT>.05)n++;return n>30?null:{rt:.75}},()=>[[2.6,.1,-2.4],[0,.2,0],50])`],
  evening: ['mammoth', `sky({hour:16.4,cloud:.25,haze:1.2});await park(350,3);see([1.75,.62,-2.75],[0,.15,-.12],42)`],
  dusk: ['mammoth', `sky({hour:17.9,cloud:.25,haze:1.2,night:1});await park(350,3);see([2.3,.75,-3.0],[0,.12,-.3],42)`],
  storm: ['niseko', `await park(960,0);await ride(140,()=>({rt:.5}),()=>[[2.1,.7,-2.7],[0,.25,0],44])`],
  follow: ['mammoth', `await park(380,-30);await ride(200,i=>({rt:.8,lx:.35*Math.sin(i/30)}))`],
  followpow: ['baldface', `await park(180,-90);await ride(130,i=>({rt:.9,lx:.4*Math.sin(i/30)}))`],
  marks: ['mammoth', `await park(380,-30);await ride(130,i=>({rt:.6,lx:.35*Math.sin(i/26)}));see([.9,1.0,4.6],[0,-.4,1.9],46)`],
};
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }); let last, p, n = 0;
for (const [k, [loc, js]] of Object.entries(S).filter(s => !only || only === 'all' || only.split(',').includes(s[0])).sort((a, b) => a[1][0] < b[1][0] ? -1 : a[1][0] > b[1][0] ? 1 : 0)) {
  const key = loc + (/sky\(/.test(js) ? k : ''); if (key !== last) { await p?.close(); last = key; p = await b.newPage({ viewport: { width: +w, height: +h } }); p.on('console', m => { if (!/X4000|cloneUniforms|404|GPU stall/.test(m.text()) && n++ < 30) console.log('[' + m.type() + ']', m.text().slice(0, 1600)); }); p.on('pageerror', e => { if (n++ < 12) console.log('[pageerror]', e.stack.slice(0, 900)); }); await p.goto(`http://localhost:${port}/?loc=${loc}&q=${q}&test=1`); await p.waitForFunction('window.ok', null, { timeout: 120000 }); await p.evaluate('g.sled.mesh.ready.then(()=>0)'); }
  await p.evaluate(`(async()=>{const g=window.g,I=window.I,M=g.sled,c=g.e.cam,T=g.T;g.mode='ride';const own=g.cam.update;const raf=()=>new Promise(r=>requestAnimationFrame(r)),zero=()=>{for(const k in I)if(typeof I[k]==='number')I[k]=0};
    const aim=([e,t,f])=>{const p=M.world(...e),y=T.height(p.x,p.z)+.12;if(p.y<y)p.y=y;c.position.copy(p);c.up.set(0,1,0);c.lookAt(M.world(...t));c.fov=f;c.updateProjectionMatrix();c.updateMatrixWorld()};
    const put=async(x,z,h,bare)=>{g.arrive({x,z,h},'sled');zero();for(let i=0;i<70;i++){g.frame(1/60,I);if(i%8===7)await raf()}g.mesh.body.visible=!bare};
    const park=(z,u=0,bare=0,h)=>put(T.pathX[1024+z]+u,z,h??Math.atan2(T.pathX[1024+z-20]-T.pathX[1024+z],20),bare);
    const see=(e,t,f)=>{aim([e,t,f]);g.e.cut=true;for(let i=0;i<20;i++){aim([e,t,f]);g.e.render(0,g.focus,g.ground)}};
    const ride=async(n,f,cam)=>{if(cam)g.cam.update=()=>aim(cam(M));for(let i=0;i<n;i++){zero();const o=f(i);if(!o)break;Object.assign(I,o);g.frame(1/60,I);if(i%8===7)await raf()}g.cam.update=own};
    const sky=o=>{Object.assign(g.spec.env,o);g.light()};try{${js}}finally{g.cam.update=own}g.e.r.getContext().finish()})()`); await p.screenshot({ path: `${out}_${k}.png` });
}
await b.close(); srv.kill(); process.exit(0);
