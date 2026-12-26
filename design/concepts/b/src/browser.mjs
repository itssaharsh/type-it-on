// One local server and one Chrome for every block-out run. Usage: flock /tmp/tio-browser.lock nice -n 10 node browser.mjs '<json jobs>'
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';
const R='/home/saharsh/contri/hackathons/hackthefashion',SP='/home/saharsh/contri/hackathons/_private/hackthefashion/spike';
const {chromium}=createRequire(R+'/package.json')('playwright-core');
const T={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.ttf':'font/ttf','.wasm':'application/wasm','.css':'text/css'};
const srv=http.createServer((q,s)=>{const u=decodeURIComponent(new URL(q.url,'http://x').pathname);const f=path.normalize(u.startsWith('/spike/')?SP+u.slice(6):R+u);
  if(!f.startsWith(R)&&!f.startsWith(SP)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){s.writeHead(404);return s.end()}
  s.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(s)});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+srv.address().port;
const b=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try{for(const j of JSON.parse(process.argv[2])){const t=Date.now(),p=await b.newPage({viewport:{width:j.w||1440,height:j.h||900},deviceScaleFactor:j.dpr||1});
  p.on('console',m=>{if(m.type()!=='warning'||/error/i.test(m.text()))console.log('['+m.type()+']',m.text().slice(0,400))});p.on('pageerror',e=>console.log('PAGEERROR',String(e.stack).slice(0,800)));
  await p.goto(base+j.url);await p.waitForFunction('window.__ready===true',null,{timeout:150000}).catch(e=>console.log('NOT READY',j.url));
  if(j.save){const d=await p.evaluate(j.save);fs.writeFileSync(j.out,Buffer.from(d.split(',')[1],'base64'))}else await p.screenshot({path:j.out});
  console.log(j.out.split('/').slice(-2).join('/'),((Date.now()-t)/1000).toFixed(1)+' s');await p.close()}}finally{await b.close();srv.close()}
