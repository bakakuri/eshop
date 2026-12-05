import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin='https://stripe-rewards.test', store='33333333-3333-4333-8333-333333333333', buyer='22222222-2222-4222-8222-222222222222';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
 page.setDefaultTimeout(7500);
 let coupon=null,credits=0,attempt=[],fail=true;
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(origin+'/**',async r=>{
  const req=r.request(),u=new URL(req.url());
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="app"></div><script>
  window.ShopEasyPublicStore=true;window.ShopEasyStripeSandbox=!location.search.includes('off');
  function render(){const p=location.hash.slice(2);document.querySelector('#app').innerHTML=ShopEasyStudio.views[p]?.()||'';}
  const state={localUserId:'fixture'};window.ShopEasyStudio={state,safe:v=>String(v),pound:v=>'₾'+v.toFixed(2),views:{},render,referenceCompactHeading:t=>'<h1>'+t+'</h1>'};
  addEventListener('hashchange',render);</script><script src="/rewards.js"></script><script>render();</script>`});
  if(u.pathname==='/rewards.js')return r.fulfill({contentType:'text/javascript',body:await readFile(new URL('../public/stripe-store-rewards-ui.js',import.meta.url))});
  if(u.pathname!=='/api/v1/account/stripe-store-rewards')return r.fulfill({status:404});
  if(req.method()==='POST'){
   const b=req.postDataJSON();assert.equal(b.storeId,store);
   if(b.action==='coupon_create'){assert.equal(b.code,'SAVE10');assert.equal(b.minMinor,1200);coupon={...b,enabled:true};}
   if(b.action==='coupon_set_enabled'){assert.equal(b.enabled,false);coupon.enabled=b.enabled;}
   if(b.action==='credit_grant'){
    assert.equal(b.buyerId,buyer);assert.equal(b.amountMinor,250);attempt.push(b.id);
    if(fail){fail=false;return r.fulfill({status:503,json:{error:'stripe_rewards_unavailable'}});}
    credits+=b.amountMinor;
   }
   return r.fulfill({json:{mode:'sandbox',ok:true}});
  }
  return r.fulfill({json:u.searchParams.get('view')==='manage'?{mode:'sandbox',stores:[{id:store,name:'Fixture'}],storeId:store,coupons:coupon?[coupon]:[],buyers:[{id:buyer,name:'Buyer fixture'}]}:
   {mode:'sandbox',balances:[{storeId:store,storeName:'Fixture',points:42,creditMinor:credits}]}});
 });
 await page.goto(origin+'/#/seller-stripe-store-rewards');
 const code=page.getByLabel('კოდი',{exact:true});
 await code.fill('save10');
 await page.getByLabel('ფასდაკლება (%)').fill('10');
 await page.getByLabel('ნივთების მინიმალური ჯამი (₾)').fill('12');
 await page.getByLabel(/მოქმედების ბოლო დრო/).fill('2099-12-01T10:00');
 await page.getByRole('button',{name:'კუპონის შექმნა'}).click();
 await page.getByText('SAVE10',{exact:true}).waitFor();
 await page.getByRole('button',{name:'გამორთვა',exact:true}).click();
 await page.getByRole('button',{name:'ჩართვა',exact:true}).waitFor();
 const grant=async()=>{
  await page.getByLabel('მყიდველი',{exact:true}).selectOption(buyer);
  await page.getByLabel('კრედიტი (₾)',{exact:true}).fill('2,50');
  await page.getByRole('button',{name:'კრედიტის მინიჭება'}).click();
 };
 await grant();await page.getByRole('alert').waitFor();
 await grant();await page.getByText('შენახულია.',{exact:true}).waitFor();
 assert.equal(attempt.length,2);assert.equal(attempt[0],attempt[1]);assert.equal(credits,250);
 await page.goto(origin+'/#/stripe-store-rewards');
 await page.getByText(/42 ქულა · ₾2.50/).waitFor();
 await page.goto(origin+'/?off=1#/stripe-store-rewards');
 await page.getByText(/Stripe-ის ჩართვის შემდეგ/).waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS 320px Stripe rewards: seller create/disable, idempotent retry, buyer balances and provider-off state');
}finally{await browser.close();}
