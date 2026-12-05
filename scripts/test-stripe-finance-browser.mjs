import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin='https://stripe-finance.test';
const files=['business-tools.css','stripe-order-finance-ui.js'];
const makePage=()=>`<!doctype html><html lang="ka"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body><div class="phone"><div id="app"></div></div><link rel="stylesheet" href="/business-tools.css"><script>
window.ShopEasyPublicStore=true;
const state={localUserId:'fixture',publicFounder:true,page:''};
const safe=v=>String(v??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'" :'&#39;'})[k]);
function render(){state.page=location.hash.replace(/^#\\/?/,'').split('?')[0];document.getElementById('app').innerHTML=api.views[state.page]?.()||'';}
const api=window.ShopEasyStudio={state,safe,views:{},render,referenceCompactHeading:t=>'<h1>'+safe(t)+'</h1>'};
window.addEventListener('hashchange',render);
window.setFounder=v=>{state.publicFounder=v;window.dispatchEvent(new Event('eshop-account-changed'));};
</script><script src="/stripe-order-finance-ui.js"></script><script>render()</script></body></html>`;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
 page.setDefaultTimeout(7500);
 let mode='off',lastScope='',adminHits=0;
 const err=[];page.on('pageerror',e=>err.push(e.message));
 await page.route(origin+'/**',async route=>{
  const req=route.request(),u=new URL(req.url()),path=u.pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:makePage()});
  if(files.includes(path.slice(1)))return route.fulfill({contentType:path.endsWith('.css')?'text/css':'text/javascript',body:await readFile(new URL('../public'+path,import.meta.url))});
  if(path!=='/api/v1/account/stripe-order-finance')return route.fulfill({status:404});
  assert.equal(req.method(),'GET');
  lastScope=u.searchParams.get('view');if(lastScope==='admin')adminHits++;
  return route.fulfill({json:{provider:'stripe',mode,view:lastScope,report:mode==='off'?null:{currency:'GEL',
   orderCount:'1',capturedMinor:'4150',refundedMinor:'1000',pendingRefundMinor:'120',refundCount:'1',netMinor:'3150',
   ...(lastScope==='buyer'?{}:{sellerDueMinor:'2025',unknownCommissionCount:'0'})}}});
 });
 await page.goto(origin+'/#/seller-stripe-finance');
 await page.getByText('Stripe ჯერ არ არის ჩართული.',{exact:false}).waitFor();
 assert.equal(lastScope,'seller');
 assert.equal(await page.getByText('₾',{exact:false}).count(),0);
 mode='sandbox';
 await page.getByRole('button',{name:'განახლება'}).click();
 await page.getByText('Stripe Sandbox',{exact:true}).waitFor();
 await page.locator('dd strong').filter({hasText:/20[,.]25/}).waitFor();
 assert.equal(await page.getByRole('link',{name:'ძველი ჩანაწერების არქივი'}).getAttribute('href'),'#/seller-business-finance');
 await page.goto(origin+'/#/stripe-finance');
 await page.locator('dd strong').filter({hasText:/31[,.]50/}).waitFor();
 assert.equal(lastScope,'buyer');
 assert.equal(await page.getByText('გამყიდველისთვის ჩასარიცხად გამოთვლილი თანხა',{exact:true}).count(),0);
 await page.evaluate(()=>window.setFounder(false));
 await page.goto(origin+'/#/admin-stripe-finance');
 await page.getByText('წვდომა მხოლოდ დამფუძნებელს აქვს.').waitFor();
 assert.equal(adminHits,0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(err,[]);
 console.log('PASS 320px Stripe finance: no totals while off, Sandbox labeling, exact GEL amounts, private role links and archive.');
}finally{await browser.close();}
