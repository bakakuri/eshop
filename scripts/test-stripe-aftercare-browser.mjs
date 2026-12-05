import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const source=await readFile(new URL('../public/demo-commerce-ui.js',import.meta.url));
const root='https://easyshop-aftercare.invalid',id='ba111111-1111-4111-8111-111111111111',rid='ba222222-2222-4222-8222-222222222222';
const createdAt=new Date().toISOString();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
let refund,activeDispute='needs_response',writes=0;
try{
 const page=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'}),errors=[];
 page.setDefaultTimeout(7500);
 page.on('pageerror',err=>errors.push(err.message));
 function order(role='buyer'){
  return {id,role,items:[{id:'p',title:'სატესტო მოწყობილობა',quantity:1,unitMinor:450000}],createdAt,
   currency:'GEL',paymentStatus:refund?.status==='succeeded'?'refunded':'paid',fulfillmentStatus:'unfulfilled',
   subtotalMinor:450000,shippingMinor:0,totalMinor:450000,discountMinor:0,delivery:'pickup',
   returns:[{id:rid,status:refund?.status==='succeeded'?'approved':'pending',amountMinor:450000,reason:'დაბრუნების მიზეზი'}],
   refundedMinor:refund?.status==='succeeded'?450000:0,
   settlement:{status:'ready',sellerMinor:400000},dispute:{status:'open',reason:'მიწოდება დაგვიანდა'},
   stripeAftercare:{mode:'sandbox',refunds:refund?[{...refund,decisionReason:role==='admin'?refund.decisionReason:null}]:[],
    cardDisputes:[{status:activeDispute}]}};
 }
 await page.route(root+'/**',async(route)=>{
  const req=route.request(),u=new URL(req.url());
  if(u.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div><script>
    window.ShopEasyPublicStore=true;const views={};
    function render(){document.querySelector('#app').innerHTML=views[location.hash.split('?')[0].slice(2)]?.()||'';}
    window.ShopEasyStudio={state:{localUserId:'fixture'},views,safe:s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'})[k]),pound:n=>'₾'+Number(n).toFixed(2),referenceCompactHeading:t=>'<h1>'+t+'</h1>',render};
    window.addEventListener('hashchange',render);
  </script><script src="/ui"></script><script>render()</script>`});
  if(u.pathname==='/ui')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:source});
  if(u.pathname!=='/api/v1/account/local-commerce')return route.fulfill({status:404});
  if(req.method()==='POST'){
   const b=req.postDataJSON();writes++;
   assert.equal(b.id,id);assert.equal(b.returnId,rid);assert.equal(b.decision,'approved');assert.equal(b.reason,'მართებული დაბრუნება');
   refund={returnId:rid,kind:'return',status:'pending',decisionReason:b.reason};
   return route.fulfill({json:{mode:'demo',order:order('admin'),providerOutcome:{state:'pending'}}});
  }
  return route.fulfill({json:{mode:'demo',order:order(u.searchParams.get('role'))}});
 });
 const show=role=>page.goto(root+'/#/demo-order?id='+id+'&role='+role);
 await show('admin');
 await page.getByText('Stripe Checkout · Sandbox').waitFor();
 await page.getByText('Stripe ითხოვს პასუხს',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'წილის აღრიცხვა'}).count(),0);
 await page.locator('[data-dco-form="refund"] textarea').fill('მართებული დაბრუნება');
 await page.getByRole('button',{name:'გადაწყვეტილების შენახვა'}).click();
 await page.getByRole('button',{name:'Stripe-ის სტატუსის გადამოწმება'}).waitFor();
 await page.getByRole('button',{name:'Stripe-ის სტატუსის გადამოწმება'}).click();
 await page.getByText('Stripe ამუშავებს დაბრუნებას',{exact:true}).first().waitFor();
 await show('buyer');
 await page.getByText('Stripe ამუშავებს დაბრუნებას',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Stripe-ის სტატუსის გადამოწმება'}).count(),0);
 assert.equal(await page.getByText('მართებული დაბრუნება',{exact:true}).count(),0);
 await show('seller');
 await page.getByText('Stripe ითხოვს პასუხს',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'გადაწყვეტილების შენახვა'}).count(),0);
 refund.status='succeeded';activeDispute='won';
 await show('buyer');
 const record=page.getByRole('link',{name:'გადახდის ჩანაწერის ნახვა',exact:true});
 await record.waitFor();
 assert.equal(await record.getAttribute('href'),'/api/v1/account/stripe-order-document?orderId='+id);
 assert.equal(await record.getAttribute('target'),'_blank');
 await page.getByText('Stripe-მა თანხის დაბრუნება დაადასტურა',{exact:true}).waitFor();
 await page.getByText('ბარათის დავა მოგებულია',{exact:true}).waitFor();
 assert.equal(writes,2);
 assert.deepEqual(errors,[]);
 console.log('PASS mobile Stripe aftercare: founder approval and retry only, buyer/seller status, no seller payout control.');
}finally{await browser.close();}
