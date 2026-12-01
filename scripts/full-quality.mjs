import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {chromium,firefox,webkit,devices} from 'playwright';
import {PNG} from 'pngjs';
import pixelmatch from 'pixelmatch';
const require=createRequire(import.meta.url);
const mode=process.env.QA_MODE||'visual',engine=process.env.QA_ENGINE||'chromium';
const shard=Number(process.env.QA_SHARD||0),shards=Number(process.env.QA_SHARDS||1),width=Number(process.env.QA_WIDTH||390);
const baselineDir=process.env.QA_BASELINE_DIR||'/tmp/shopeasy-baseline';
const out='qa_full/'+mode+'-'+engine+'-'+width+'-'+shard;
fs.mkdirSync(out,{recursive:true});
const servers=[spawn('python3',['-m','http.server','8766','--bind','127.0.0.1'],{stdio:'ignore'})];
if(mode==='visual')servers.push(spawn('python3',['-m','http.server','8767','--bind','127.0.0.1','--directory',baselineDir],{stdio:'ignore'}));
let browser;const rows=[];
const base='http://127.0.0.1:8766',old='http://127.0.0.1:8767';
const fixed=new Date('2026-12-01T12:00:00Z');
async function ready(url){for(let i=0;i<80;i++){try{if((await fetch(url)).ok)return;}catch{}await new Promise(r=>setTimeout(r,150));}throw Error('Server unavailable '+url);}
async function createPage(origin,emulate=false){
 const options={viewport:{width,height:844},deviceScaleFactor:1,reducedMotion:'reduce',locale:'ka-GE',timezoneId:'Europe/Berlin',serviceWorkers:'block'};
 if(emulate&&engine!=='firefox'){Object.assign(options,engine==='webkit'?devices['iPhone 13']:devices['Pixel 7']);Object.assign(options,{viewport:{width,height:844},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block',locale:'ka-GE',timezoneId:'Europe/Berlin'});}
 else if(emulate)Object.assign(options,{hasTouch:true});
 const page=await browser.newPage(options);
 await page.clock.setFixedTime(fixed);
 await page.addInitScript(()=>{try{if(!localStorage.getItem('se_cart'))localStorage.setItem('se_cart',JSON.stringify({'portable-speaker':1}));}catch{}});
 await page.goto(origin+'/#/home',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.ShopEasyStudio?.state.items.length>=250&&document.querySelector('.ref-product'));
 return page;
}
const routePath=r=>r==='detail'?'detail?id=portable-speaker':r==='browse-category'?'browse-category?cat=fashion':r;
async function visit(page,origin,route){
 await page.goto(origin+'/#/'+routePath(route),{waitUntil:'domcontentloaded'});
 await page.waitForFunction(r=>window.ShopEasyStudio?.state.page===r&&!!document.querySelector('main.screen')&&window.ShopEasyStudio.state.items.length>=250,route);
 await page.evaluate(async()=>{await document.fonts.ready;const s=document.querySelector('main.screen');s.scrollTop=0;const top=s.getBoundingClientRect();const imgs=[...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.width>0&&r.height>0&&r.top<top.bottom&&r.bottom>0&&r.left<innerWidth&&r.right>0;});await Promise.race([Promise.all(imgs.map(i=>i.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,2500))]);});
}
async function stabilizeVisual(page){
 await page.evaluate(()=>{const api=window.ShopEasyStudio;if(!api)return;const s=api.state;if(s.page==='home'){s.promoPaused=true;s.promoIndex=0;api.render();}else if(s.page==='detail'){s.galleryPaused=true;s.detailSlide=0;api.render();}});
 await page.waitForTimeout(300);
 await page.evaluate(async()=>{await document.fonts.ready;const bounds=document.querySelector('main.screen').getBoundingClientRect();const imgs=[...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.width>0&&r.height>0&&r.top<bounds.bottom&&r.bottom>0&&r.left<innerWidth&&r.right>0;});await Promise.race([Promise.all(imgs.map(i=>i.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,2500))]);});
}
async function shot(page){return page.screenshot({animations:'disabled',caret:'hide',timeout:15000});}
try{
 await ready(base);if(mode==='visual')await ready(old);
 browser=await ({chromium,firefox,webkit}[engine]).launch({headless:true});
 const page=await createPage(base,mode==='browser');
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const routes=await page.evaluate(()=>Object.keys(window.ShopEasyStudio.views).sort());
 const other=mode==='visual'?await createPage(old):null;
 if(other){const original=await other.evaluate(()=>Object.keys(window.ShopEasyStudio.views).sort());assert.deepEqual(routes,original,'Route set changed');}
 const selected=routes.filter((_,i)=>i%shards===shard);
 if(mode==='accessibility')await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
 for(const route of selected){
  const row={route};const start=errors.length;
  try{
   await visit(page,base,route);await page.waitForTimeout(300);
   if(mode==='visual'){
    await visit(other,old,route);await other.waitForTimeout(300);
    await Promise.all([stabilizeVisual(page),stabilizeVisual(other)]);
    const [a,b]=await Promise.all([shot(other),shot(page)]);fs.writeFileSync(out+'/'+route+'-after.png',b);
    const x=PNG.sync.read(a),y=PNG.sync.read(b),diff=new PNG({width:x.width,height:x.height});
    let exact=0;for(let i=0;i<x.data.length;i+=4)if(x.data[i]!==y.data[i]||x.data[i+1]!==y.data[i+1]||x.data[i+2]!==y.data[i+2]||x.data[i+3]!==y.data[i+3])exact++;
    const perceptual=pixelmatch(x.data,y.data,diff.data,x.width,x.height,{threshold:.1,includeAA:false});
    row.exactPixels=exact;row.changedPixels=perceptual;row.totalPixels=x.width*x.height;row.percent=100*perceptual/row.totalPixels;
    if(exact){fs.writeFileSync(out+'/'+route+'-before.png',a);fs.writeFileSync(out+'/'+route+'-after.png',b);fs.writeFileSync(out+'/'+route+'-diff.png',PNG.sync.write(diff));}
   }else if(mode==='accessibility'){
    if(!await page.evaluate(()=>!!window.axe))await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
    const result=await page.evaluate(()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
    row.violations=result.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,help:v.help,helpUrl:v.helpUrl,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary,html:n.html.slice(0,500)}))}));
    row.incomplete=result.incomplete.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length}));row.passes=result.passes.length;
   }else{
    row.layout=await page.evaluate(()=>{const s=document.querySelector('main.screen');return {overflow:s.scrollWidth-s.clientWidth,screenWidth:s.clientWidth,visible:!!s.getBoundingClientRect().height,missingImages:[...document.images].filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.getAttribute('src')).slice(0,10)};});
    if(['home','detail','categories','cart','admin-dashboard','seller-dashboard','b2b-dashboard'].includes(route))fs.writeFileSync(out+'/'+route+'.png',await shot(page));
   }
  }catch(e){row.error=String(e);}
  row.pageErrors=errors.slice(start);rows.push(row);
 }
 const summary={mode,engine,width,shard,shards,totalRoutes:routes.length,checked:rows.length,errors:rows.filter(r=>r.error||r.pageErrors.length).length,visualDifferences:rows.filter(r=>r.changedPixels>0).length,exactDifferences:rows.filter(r=>r.exactPixels>0).length,accessibilityViolations:rows.reduce((n,r)=>n+(r.violations?.length||0),0),affectedRoutes:rows.filter(r=>r.violations?.length).length,overflowRoutes:rows.filter(r=>r.layout?.overflow>2).length,missingImageRoutes:rows.filter(r=>r.layout?.missingImages.length).length};
 fs.writeFileSync(out+'/report.json',JSON.stringify({summary,rows},null,2));
 console.log('FULL_QA '+JSON.stringify(summary));
 assert.equal(summary.errors,0,'Route runtime errors; see report');
 if(mode==='visual'&&process.env.QA_CAPTURE_BASELINE!=='1')assert.equal(summary.visualDifferences,0,'Visual regression; see diff artifacts');
 if(mode==='browser')assert.equal(summary.overflowRoutes,0,'Horizontal overflow; see report');
 await page.close();await other?.close();
}finally{await browser?.close();servers.forEach(s=>s.kill());}
