// Converts the CC0 source textures to compact webp and packs twig colour + alpha together.
import {chromium} from 'playwright-core';import fs from 'fs';
const b=await chromium.launch({channel:'chrome',headless:true}),p=await b.newPage();const d=f=>'data:image/jpeg;base64,'+fs.readFileSync('raw/'+f).toString('base64');
async function out(name,fn,args,q){const r=await p.evaluate(async([fn,args,q])=>{const im=await Promise.all(args.map(async s=>{const i=new Image();i.src=s;await i.decode();return i}));const c=document.createElement('canvas');const x=c.getContext('2d',{willReadFrequently:true});await(new Function('im','c','x',fn))(im,c,x);const bl=await new Promise(r=>c.toBlob(r,'image/webp',q));const u=new Uint8Array(await bl.arrayBuffer());let s='';for(const v of u)s+=String.fromCharCode(v);return btoa(s)},[fn,args,q]);fs.writeFileSync('assets/tex/'+name,Buffer.from(r,'base64'));console.log(name,fs.statSync('assets/tex/'+name).size)}
const copy=n=>`c.width=c.height=${n};x.drawImage(im[0],0,0,${n},${n});`;
await out('rock.webp',copy(1024),[d('rock_face_03_Diffuse.jpg')],.82);await out('rock_n.webp',copy(1024),[d('rock_face_03_nor_gl.jpg')],.86);
await out('snow_n.webp',copy(1024),[d('snow_field_aerial_nor_gl.jpg')],.92);
// twig atlas: crop the region holding the three big sprays, bleed colour stays, alpha from the mask
await out('twig.webp',`c.width=c.height=1024;x.drawImage(im[0],0,0);const a=x.getImageData(0,0,1024,1024);x.clearRect(0,0,1024,1024);x.drawImage(im[1],0,0);const m=x.getImageData(0,0,1024,1024);for(let i=0;i<a.data.length;i+=4)a.data[i+3]=Math.max(3,m.data[i]);x.putImageData(a,0,0);const t=document.createElement('canvas');t.width=704;t.height=1024;t.getContext('2d').putImageData(a,-320,0);c.width=512;c.height=768;x.drawImage(t,0,0,704,1024,0,0,512,768);`,[d('fir_tree_01_twig_diff.jpg'),d('fir_tree_01_twig_alpha.jpg')],.9);
await b.close();
