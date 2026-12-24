import {chromium} from 'playwright-core';import fs from 'fs';
const [,,out,w,...files]=process.argv;
const b=await chromium.launch({channel:'chrome',headless:true});const p=await b.newPage({viewport:{width:1500,height:760}});
const h=files.map(f=>`<div style="display:inline-block;font:11px sans-serif;background:#c0c"><img style="width:${w}px;display:block" src="data:image/${f.endsWith('png')?'png':'jpeg'};base64,${fs.readFileSync(f).toString('base64')}">${f}</div>`).join('');
await p.setContent(`<body style="margin:0">${h}`);await p.screenshot({path:out,fullPage:true});await b.close();
