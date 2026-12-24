// Films plain riding through the follow camera, with the display on and no sound: node tools/ride.mjs <ffmpeg> out.mp4 [only these scenes, comma separated] [w] [h]
import { chromium } from 'playwright-core'; import { spawn, spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { once } from 'node:events';
const [ff, out, only, W = 1600, H = 900] = process.argv.slice(2), port = 5300 + 1000 * (process.env.LANE || 0) + Math.floor(Math.random() * 400), srv = spawn(process.execPath, ['serve.mjs'], { env: { ...process.env, PORT: port } }); await new Promise(r => srv.stdout.once('data', r));
// place, how to start, what the hands do on each frame, frames to run first, frames to film
const S = {
  carve: ['mammoth', `at(905,3,10)`, `i=>i<200?{lx:.62*Math.sin((i-20)/30)}:{lx:.3,lt:.9}`, 30, 245],
  jump: ['mammoth', `const k=g.T.features.filter(o=>o.f.t==='kicker')[3],h=k.f.r,d=45;g.drop({x:k.x-Math.sin(h)*d,z:k.z+Math.cos(h)*d,h,v:9})`, `(i,air,a)=>air?{rb:a>10&&a<56?1:0,rx:a>10&&a<56?1:0}:a?{lx:.45*Math.sin(i/24)}:{rt:.9}`, 70, 370],
  powder: ['baldface', `at(700,6,9)`, `i=>({lx:.6*Math.sin((i-10)/32)})`, 30, 220],
  fall: ['baldface', `at(560,6,12)`, `i=>{if(i===95)R.bail('Caught an edge');return i<95?{lx:.5*Math.sin(i/26)}:{}}`, 40, 190],
};
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ride')), parts = [];
for (const [k, [loc, start, hands, pre, n]] of Object.entries(S).filter(s => !only || only === 'all' || only.split(',').includes(s[0]))) {
  const p = await b.newPage({ viewport: { width: +W, height: +H } }); await p.goto(`http://localhost:${port}/?loc=${loc}&q=ultra&test=1`); await p.waitForFunction('window.ok', null, { timeout: 120000 });
  await p.evaluate(`(()=>{const g=window.g,I=window.I,R=g.rider;g.opt.assist='standard';g.mode='ride';g.cam.view=0;app.hud.show(true);const at=(z,u,v)=>g.drop({x:g.T.pathX[1024+z]+u,z,v});${start};let i=0,a=0;const f=${hands};window.go=()=>{for(const k in I)if(typeof I[k]==='number')I[k]=0;I.grab=false;const air=R.mode==='air';if(air)a++;const{rb,...o}=f(i++,air,a);Object.assign(I,o);I.grab=!!rb;g.frame(1/60,I);app.hud.update(1/60,I);const t=g.out.trick;if(t)app.hud.trick(t,[t])};for(let j=0;j<${pre};j++)go()})()`);
  const cdp = await p.context().newCDPSession(p), v = `${tmp}/${parts.length}.mp4`, enc = spawn(ff, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '60', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', v], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < n; i++) { await p.evaluate('go()'); const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, optimizeForSpeed: true }); if (!enc.stdin.write(Buffer.from(data, 'base64'))) await once(enc.stdin, 'drain'); }
  enc.stdin.end(); await once(enc, 'close'); parts.push(v); console.log(k, (n / 60).toFixed(1) + ' s'); await p.close();
}
fs.writeFileSync(`${tmp}/list.txt`, parts.map(f => `file '${f.replace(/\\/g, '/')}'`).join('\n')); spawnSync(ff, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${tmp}/list.txt`, '-c', 'copy', '-movflags', '+faststart', out], { stdio: 'inherit' }); await b.close(); srv.kill(); fs.rmSync(tmp, { recursive: true }); process.exit(0);
