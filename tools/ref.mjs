import {chromium} from 'playwright-core';
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1280,height:720}});
await p.goto('https://games.appbrain.com/game/ski');await p.waitForTimeout(12000);
await p.screenshot({path:'shots/ref1.png'});
console.log(p.frames().map(f=>f.url()));
for(const f of p.frames()){try{console.log((await f.evaluate(()=>document.body.innerText)).slice(0,900))}catch{}}
console.log(await p.evaluate(()=>{const g=document.createElement('canvas').getContext('webgl2');const e=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(e.UNMASKED_RENDERER_WEBGL)}));
await b.close();
