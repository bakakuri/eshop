import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readReturnEvidence} from '../backend/cloud/stripe-return-evidence.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const source=await readFile(new URL('../demo-commerce-ui.js',import.meta.url));
const support=await readFile(new URL('../support-desk.js',import.meta.url));
const root='https://easyshop-return.invalid',id='ba111111-1111-4111-8111-111111111111',rid='ba222222-2222-4222-8222-222222222222';
const ticketId='ba333333-3333-4333-8333-333333333333',createdAt=new Date().toISOString();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
let photo=null,uploaded=null,ticket=null,requestCount=0;
try{
 const page=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'}),errors=[];
 page.setDefaultTimeout(7500);page.on('pageerror',err=>errors.push(err.message));
 function order(role='buyer'){
  return {id,role,items:[{id:'p',title:'მოწყობილობა',quantity:1,unitMinor:450000}],createdAt,
   currency:'GEL',paymentStatus:'paid',fulfillmentStatus:'delivered',subtotalMinor:450000,shippingMinor:0,totalMinor:450000,discountMinor:0,delivery:'pickup',
   returns:uploaded?[{id:rid,status:'pending',amountMinor:450000,reason:uploaded.reason,hasEvidence:true,lines:[{title:'მოწყობილობა',quantity:1,amountMinor:450000}]}]:[],
   chat:[],stripeAftercare:{mode:'sandbox',refunds:[],cardDisputes:[]},
   returnLineEligibility:{canRequest:!uploaded,available:[{line:0,quantity:1}]}};
 }
 await page.route(root+'/**',async(route)=>{
  const req=route.request(),u=new URL(req.url());
  if(u.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div><script>
    window.ShopEasyPublicStore=true;window.ShopEasyStripeSandbox=true;const views={};
    function render(){document.querySelector('#app').innerHTML=views[location.hash.split('?')[0].slice(2)]?.()||'';}
    window.ShopEasyStudio={state:{localUserId:'fixture'},views,safe:s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'})[k]),pound:n=>'₾'+Number(n).toFixed(2),referenceCompactHeading:t=>'<h1>'+t+'</h1>',render,go:r=>{location.hash='/'+r;}};
    window.addEventListener('hashchange',render);
  </script><script src="/ui"></script><script src="/support.js"></script><script>render()</script>`});
  if(u.pathname==='/ui'||u.pathname==='/support.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:u.pathname==='/ui'?source:support});
  if(u.pathname==='/api/v1/account/support'){
   if(req.method()==='POST'){
    const b=req.postDataJSON();assert.equal(b.action,'create');assert.equal(b.orderId,id);
    assert.equal(b.message,'დახმარება მჭირდება');
    ticket={id:ticketId,subject:b.subject,orderId:b.orderId,status:'open',updatedAt:createdAt};
    return route.fulfill({status:201,json:{ticket,messages:[]}});
   }
   return route.fulfill({json:u.searchParams.has('id')?{ticket,messages:[]}:{tickets:[],unread:0}});
  }
  if(u.pathname!=='/api/v1/account/local-commerce')return route.fulfill({status:404});
  if(u.searchParams.has('returnEvidence')){
   assert.equal(u.searchParams.get('id'),id);assert.equal(u.searchParams.get('role'),'buyer');assert.equal(u.searchParams.get('returnEvidence'),rid);requestCount++;
   return route.fulfill({json:{jpeg:uploaded.evidenceJpeg}});
  }
  if(req.method()==='POST'){
   const b=req.postDataJSON();assert.equal(b.id,id);assert.deepEqual(b.lines,[{line:0,quantity:1}]);
   if(b.action==='return_quote'){
    assert.equal(b.evidenceJpeg,undefined);return route.fulfill({json:{mode:'demo',quote:{amountMinor:450000,token:'a'.repeat(32)}}});
   }
   assert.equal(b.action,'return_lines');assert.equal(b.reason,'დაზიანებულია');assert.equal(b.expected,'a'.repeat(32));photo=readReturnEvidence(b.evidenceJpeg);
   uploaded=b;return route.fulfill({json:{mode:'demo',order:order()}});
  }
  return route.fulfill({json:{mode:'demo',order:order(u.searchParams.get('role'))}});
 });
 await page.goto(root+'/#/demo-order?id='+id+'&role=buyer');
 const canvasPng=await page.evaluate(()=>{
  const can=document.createElement('canvas');can.width=128;can.height=64;
  const c=can.getContext('2d');c.fillStyle='purple';c.fillRect(0,0,128,64);return can.toDataURL('image/png').split(',')[1];
 });
 await page.locator('[data-dco-return-line]').fill('1');
 await page.getByLabel('დაბრუნების მიზეზი').fill('დაზიანებულია');
 const input=page.locator('[data-dco-evidence]');
 await input.setInputFiles({name:'evidence.png',mimeType:'image/png',buffer:Buffer.from(canvasPng,'base64')});
 await page.getByAltText('დაბრუნების ფოტოს წინასწარი ნახვა').waitFor();
 await page.locator('[data-dco-quote]').click();
 await page.getByAltText('დაბრუნების ფოტოს წინასწარი ნახვა').waitFor();
 await page.locator('[data-dco-confirm]').click();
 await page.getByText('მოთხოვნა გაიგზავნა.').waitFor();
 assert.equal(requestCount,0,'photo is retrieved only on demand');
 const photoButton=page.getByRole('button',{name:'თანდართული ფოტოს ნახვა'});
 await photoButton.click();
 assert.ok(await page.getByAltText('დაბრუნების მოთხოვნის ფოტო').evaluate(async image=>{await image.decode();return image.naturalWidth===128;}));
 assert.equal(requestCount,1);assert.ok(photo.length>24);
 await page.getByRole('button',{name:'ფოტოს დამალვა'}).click();
 assert.equal(await page.getByAltText('დაბრუნების მოთხოვნის ფოტო').count(),0);
 await page.getByRole('link',{name:'დახმარება ამ შეკვეთაზე'}).click();
 await page.getByText('ნომერი ავტომატურად დაერთვება.',{exact:false}).waitFor();
 await page.getByText('შეკვეთის ეტაპი: ჩაბარებულია',{exact:true}).waitFor();
 await page.getByLabel('შეტყობინება').fill('დახმარება მჭირდება');
 await page.getByRole('button',{name:'მიმართვის გაგზავნა'}).click();
 await page.getByText('მიმართვა ღიაა.',{exact:true}).waitFor();
 await page.getByText('შეკვეთის ეტაპი: ჩაბარებულია',{exact:true}).waitFor();
 assert.equal(await page.getByRole('link',{name:'შეკვეთა ES-'+id.toUpperCase()}).getAttribute('href'),'#/demo-order?id='+id+'&role=buyer');
 assert.deepEqual(errors,[]);
 console.log('PASS actual mobile order UI: resize, quote without image, submit, private evidence retrieval, linked in-site support.');
}finally{await browser.close();}
