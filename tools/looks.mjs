// Pictures of the same few moments in play, to judge a change to the graphics: node tools/looks.mjs <out prefix> [scenes, comma separated] [quality] [w] [h]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process';
const [out, only, q = 'high', w = 1600, h = 900] = process.argv.slice(2), port = 5300 + 1000 * (process.env.LANE || 0) + Math.floor(Math.random() * 400), srv = spawn(process.execPath, ['serve.mjs'], { env: { ...process.env, PORT: port } }); await new Promise(r => srv.stdout.once('data', r));
// scene: place, view, how to get there
const S = {
  piste: ['mammoth', 0, `at(905,3,10);await go(150,i=>({lx:i<40?0:.62*Math.sign(Math.sin((i-40)/30))}))`], // riding the groomer
  skid: ['mammoth', 0, `at(905,3,12);await go(80,i=>({lx:i<30?0:.3,lt:i>44?.9:0}))`],
  lip: ['mammoth', 0, `const k=g.T.features.filter(o=>o.f.t==='kicker')[3],h=k.f.r,d=22;g.drop({x:k.x-Math.sin(h)*d,z:k.z+Math.cos(h)*d,h,v:9});await go(118,()=>({}))`],
  pipe: ['aspen', 0, `const k=g.T.features.find(o=>o.f.t==='pipe'),h=k.f.r,d=16;g.drop({x:k.x-Math.sin(h)*d,z:k.z+Math.cos(h)*d,h,v:4});await go(60,()=>({}))`],
  powder: ['baldface', 0, `at(700,6,9);await go(112,i=>({lx:i<30?0:.6*Math.sign(Math.sin((i-30)/34))}))`],
  air: ['mammoth', 1, `const k=g.T.features.filter(o=>o.f.t==='kicker')[3],h=k.f.r,d=45;g.drop({x:k.x-Math.sin(h)*d,z:k.z+Math.cos(h)*d,h,v:9});let a=0;await go(400,()=>{if(R.mode==='air')a++;return a>32?null:{rt:a?0:.9,rb:a>8?1:0,rx:a>8?1:0}})`],
  // close to the board, from the side
  xflat: ['mammoth', 0, `at(700,3,9);await go(70,()=>({}));look(2.2,-1.2,.7,.35)`],
  xcarve: ['mammoth', 0, `at(700,3,12);await go(100,i=>({lx:i<30?0:.75}));look(2.0,-1.0,.75,.3)`],
  xskid: ['mammoth', 0, `at(700,3,12);await go(76,i=>({lx:i<30?0:.3,lt:i>44?.95:0}));look(2.3,-.9,.8,.3)`],
  xpow: ['baldface', 0, `at(560,6,10);await go(90,i=>({lx:i<30?0:.6}));look(2.3,-1.4,.8,.3)`],
  xland: ['mammoth', 0, `at(640,3,9);let a=0;await go(200,()=>{if(R.mode==='air')a=1;else if(a)a++;return a>14?null:{rt:a?0:.95}});look(2.2,-1.5,.9,.25)`],
  fall: ['mammoth', 0, `at(800,3,13);await go(40,()=>({}));R.bail('Slipped');await go(95,()=>({}))`],
  fallpow: ['baldface', 0, `at(560,6,12);await go(40,()=>({}));R.bail('Slipped');await go(95,()=>({}))`],
  storm: ['niseko', 0, `at(800,0,9);await go(100,i=>({lx:.4*Math.sin(i/28)}))`],
};
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }); let last, p, n = 0;
for (const [k, [loc, view, js]] of Object.entries(S).filter(s => !only || only === 'all' || only.split(',').includes(s[0]))) {
  if (loc !== last) { await p?.close(); last = loc; p = await b.newPage({ viewport: { width: +w, height: +h } }); p.on('console', m => { if (m.type() !== 'log' && !/X4000|cloneUniforms|404|GPU stall/.test(m.text()) && n++ < 12) console.log('[' + m.type() + ']', m.text().slice(0, 1600)); }); p.on('pageerror', e => { if (n++ < 12) console.log('[pageerror]', e.stack.slice(0, 900)); }); await p.goto(`http://localhost:${port}/?loc=${loc}&q=${q}&test=1`); await p.waitForFunction('window.ok', null, { timeout: 120000 }); }
  await p.evaluate(`(async()=>{const g=window.g,I=window.I,R=g.rider;g.opt.assist='standard';g.mode='ride';g.cam.view=${view};const at=(z,u,v)=>g.drop({x:g.T.pathX[1024+z]+u,z,v});const look=(s,b,h,a)=>{const c=g.e.cam,p=R.p.clone().addScaledVector(R.r,s).addScaledVector(R.f,b);p.y=g.T.height(p.x,p.z)+h;c.position.copy(p);c.up.set(0,1,0);const t=R.p.clone();t.y+=a;c.lookAt(t);c.fov=50;c.updateProjectionMatrix();c.updateMatrixWorld();g.e.cut=true;for(let i=0;i<14;i++)g.e.render(0,g.focus,g.ground)};const go=async(n,f)=>{for(let i=0;i<n;i++){for(const k in I)if(typeof I[k]==='number')I[k]=0;I.grab=false;const c=f(i);if(!c)break;const{rb,...o}=c;Object.assign(I,o);I.grab=!!rb;g.frame(1/60,I);if(i%8===7)await new Promise(r=>requestAnimationFrame(r))}g.e.r.getContext().finish()};${js}})()`); await p.screenshot({ path: `${out}_${k}.png` });
}
await b.close(); srv.kill(); process.exit(0);
