import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT||'playwright-core');
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'esh-category-browser-'));
try{
 const source=await fs.readFile(new URL('../../category-readiness-ui.js',import.meta.url),'utf8');
 const file=path.join(temp,'fixture.html');
 await fs.writeFile(file,`<!doctype html><meta charset="UTF-8"><div id="app"><div data-founder-category-readiness></div></div><output id="result">running</output>
 <script>
 window.calls=[];window.posts=0;window.published=false;window.eventId='';
 window.ShopEasyPublicStore=true;
 window.ShopEasyStudio={
  state:{localRole:'catalog_manager',localUserId:'staff',publicFounder:false},
  safe:x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),
  toast:x=>{window.toast=x;}
 };
 window.addEventListener('shopeasy:category-published',e=>{window.eventId=e.detail.id;});
 window.fetch=async (url,options)=>{
  if(!url.includes('userId=founder')||options.cache!=='no-store')throw Error('wrong actor or cache');
  calls.push({url,...options});
  const one={id:'tech',title:'<shop>',enabled:published,count:1,previewToken:String(posts+1).repeat(64)};
  if(options.method==='POST'){
   const body=JSON.parse(options.body);if(body.previewToken!==String(posts+1).repeat(64)||body.confirm!==true||body.categoryId!=='tech')throw Error('bad confirmation');
   posts++;
   if(posts===1)return new Response('{"error":"category_readiness_changed"}',{status:409});
   published=true;return new Response(JSON.stringify({category:{...one,enabled:true}}));
  }
  return new Response(JSON.stringify({categories:[one,{id:'empty',title:'Empty',enabled:false,count:0,previewToken:'0'.repeat(64)}]}));
 };
 </script><script>${source}</script>
 <script>
 const q=s=>document.querySelector(s), wait=()=>new Promise(resolve=>setTimeout(resolve,25));
 function check(condition,message){if(!condition)throw Error(message);}
 (async()=>{
  check(calls.length===0,'staff received data');check(!q('[data-readiness-action]'),'staff controls visible');
  ShopEasyStudio.state={localRole:'admin',localUserId:'founder',publicFounder:true};
  q('#app').insertAdjacentHTML('beforeend','<span></span>');
  await wait();
  check(calls.length===1,'founder data not loaded');
  check(q('#app').textContent.includes('<shop>')&&!q('shop'),'title not escaped');
  check(!q('[data-category="empty"]'),'empty root can open');
  q('details').open=true;
  q('[data-readiness-action="preview"]').click();
  check(calls.length===1,'preview made a write');
  check(document.activeElement.dataset.readinessAction==='publish','confirmation not focused');
  q('[data-readiness-action="cancel"]').click();
  check(!q('[data-readiness-action="publish"]')&&calls.length===1,'cancel made a write');
  q('[data-readiness-action="preview"]').click();q('[data-readiness-action="publish"]').click();
  await wait();
  check(posts===1&&q('[role="status"]').textContent.includes('სია შეიცვალა'),'stale preview not reported');
  q('[data-readiness-action="preview"]').click();q('[data-readiness-action="publish"]').click();
  await wait();
  check(posts===2&&published&&eventId==='tech'&&toast.includes('გამოქვეყნდა'),'publication unverified');
  check(!q('[data-category="tech"]'),'published root still offers activation');
  q('#result').textContent='PASS';
 })().catch(error=>{q('#result').textContent=error.message;});
 </script>`);
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,args:['--disable-dev-shm-usage','--no-sandbox','--single-process']});
 try{
  const page=await browser.newPage();
  await page.goto(pathToFileURL(file).href);
  await page.waitForFunction(()=>document.querySelector('#result').textContent!=='running');
  assert.equal(await page.locator('#result').textContent(),'PASS');
  console.log('Founder readiness browser regression passed');
 }finally{await browser.close();}
}finally{await fs.rm(temp,{recursive:true,force:true});}
