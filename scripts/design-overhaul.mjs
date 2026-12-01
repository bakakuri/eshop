import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
const base='http://127.0.0.1:8765';
const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<40;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,150));}
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 mkdirSync('qa_screenshots',{recursive:true});
 for(const width of [320,390,768,1024,1440]){
  const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/#/home');
  await page.locator('.ref-product').first().waitFor();
  const metrics=await page.evaluate(()=>{const s=document.querySelector('.screen'),p=document.querySelector('.phone'),grid=document.querySelector('.shop-feed-batch');return {overflow:s.scrollWidth-s.clientWidth,width:p.clientWidth,columns:getComputedStyle(grid).gridTemplateColumns.split(/\s+/).length};});
  assert.ok(metrics.overflow<=2,JSON.stringify({width,metrics}));
  assert.ok(metrics.width>=width-2,JSON.stringify({width,metrics}));
  assert.equal(metrics.columns,width>=1280?5:width>=960?4:width>=650?3:2);
  const typography=await page.evaluate(()=>{const h=getComputedStyle(document.querySelector('.ref-home-intro h1')),c=getComputedStyle(document.querySelector('.ref-home-category-rail .ref-category-tile b')),p=getComputedStyle(document.querySelector('.ref-product-meta h3')),logo=getComputedStyle(document.querySelector('.ref-logo-figure img'));return {heading:parseFloat(h.fontSize),category:parseFloat(c.fontSize),product:parseFloat(p.fontSize),shadow:h.textShadow,animation:logo.animationName};});
  assert.ok(typography.heading<=23&&typography.category<=12&&typography.product<=13&&typography.shadow!=='none'&&typography.animation!=='none',JSON.stringify({width,typography}));
  const card=await page.locator('.ref-product').first().evaluate(el=>{const h=el.querySelector('h3'),img=el.querySelector('.ref-product-png'),cs=getComputedStyle(h),is=getComputedStyle(img);return {title:cs.whiteSpace,ellipsis:cs.textOverflow,fit:is.objectFit,transform:is.transform,extra:el.querySelectorAll('.ref-brand-mini,.ref-rating,.ref-bargain').length,price:!!el.querySelector('.shop-price-pair'),cart:!!el.querySelector('.ref-cart-add')};});
  assert.deepEqual(card,{title:'nowrap',ellipsis:'ellipsis',fit:'contain',transform:'none',extra:0,price:true,cart:true});
  for(let slide=0;slide<4;slide++){
   await page.waitForTimeout(220);
   const banner=await page.locator('.ref-hero').evaluate(el=>{const box=el.getBoundingClientRect(),cta=el.querySelector('.pill-cta').getBoundingClientRect(),controls=[...el.querySelectorAll('.ref-arrow,.shop-promo-toggle')].map(b=>b.getBoundingClientRect());const overlaps=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;return {ctaInside:cta.top>=box.top&&cta.bottom<=box.bottom+1&&cta.left>=box.left&&cta.right<=box.right+1,controlsSeparate:controls.every((a,i)=>controls.slice(i+1).every(b=>!overlaps(a,b))),ctaClear:controls.every(b=>!overlaps(cta,b))};});
   assert.ok(banner.ctaInside&&banner.controlsSeparate&&banner.ctaClear,JSON.stringify({width,slide,banner}));
   await page.locator('.ref-arrow-right').click();
  }
  await page.waitForFunction(()=>Number(document.querySelector('#refHomeProductGrid')?.dataset.loaded)>=100);
  await page.screenshot({path:'qa_screenshots/overhaul-home-'+width+'.png'});
  if(width===390){
   await page.waitForFunction(()=>Number(document.querySelector('#refHomeProductGrid')?.dataset.loaded)>=250);
   const count=await page.locator('.shop-feed-batch .ref-product').count();assert.ok(count<250,'Offscreen DOM not virtualized');
   await page.locator('.screen').evaluate(s=>s.scrollTop=s.scrollHeight);
   await page.waitForFunction(()=>document.querySelector('.shop-feed-batch:last-child')?.dataset.mounted==='1');
   assert.ok(await page.locator('.shop-feed-batch:last-child .ref-product').count()>0);
   await page.locator('.screen').evaluate(s=>s.scrollTop=0);
   await page.waitForFunction(()=>document.querySelector('.shop-feed-batch:first-child')?.dataset.mounted==='1');
   assert.equal(await page.locator('.shop-feed-batch:first-child .ref-product').count(),50);
  }
  for(const route of ['categories','detail?id=portable-speaker','cart','profile','checkout','admin-dashboard','seller-dashboard','b2b-dashboard']){
   await page.goto(base+'/#/'+route);
   await page.waitForFunction(name=>window.ShopEasyStudio?.state.page===name&&!!document.querySelector('main.screen'),route.split('?')[0]);
   await page.locator('main.screen').waitFor();
   const layout=await page.locator('main.screen').evaluate(s=>{const r=s.getBoundingClientRect();return {overflow:s.scrollWidth-s.clientWidth,offenders:[...s.querySelectorAll('*')].filter(el=>{if(el.closest('.ref-home-category-rail,.tree-cards-rail,.ref-related-products,.tree-breadcrumb,.ref-detail-thumbs'))return false;const b=el.getBoundingClientRect();return b.width>0&&b.right>r.right+2}).slice(0,8).map(el=>[el.tagName,el.className,Math.round(el.getBoundingClientRect().right-r.right)])};});
   assert.ok(layout.overflow<=2,route+' at '+width+'px has horizontal overflow '+JSON.stringify(layout));
   if(width===390||width===1440)await page.screenshot({path:'qa_screenshots/overhaul-'+route.split('?')[0]+'-'+width+'.png'});
  }
  assert.deepEqual(errors,[],'Browser errors at '+width);
  await page.close();
 }
 console.log('Overhaul responsive checks passed at 320, 390, 768, 1024, 1440 px');
}finally{await browser?.close();server.kill();}
