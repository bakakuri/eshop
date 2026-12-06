import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=new URL('../public/',import.meta.url),host='https://founder-operations.fixture.invalid';
const actor='aa4a7575-bd12-4ca1-a1b0-0711da974600',storeId='a23a7575-bd12-4ca1-a1b0-0711da974666';
const founder={id:actor,name:'დამაარსებელი',email:'founder@example.invalid',role:'customer',founder:true};
const empty={paidWithoutOrder:0,paidOrderWithoutCapture:0,captureMismatch:0,stuckPayment:0,lateDelivery:0,providerExceptions:0};
const types={js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
async function open(user){
 const context=await browser.newContext({viewport:{width:320,height:820},hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(()=>Object.defineProperty(window,'ShopEasyStripeOrdersOnly',{get:()=>true,set:()=>{}}));
 const page=await context.newPage(), requests=[],writes=[];
 page.setDefaultTimeout(7500);page.on('pageerror',error=>errors.push(error.message));
 let contact=false,simulation=true;
 await page.route(host+'/**',async r=>{
  const req=r.request(),url=new URL(req.url()),p=url.pathname,q=url.searchParams;
  const json=(data,status=200)=>r.fulfill({status,json:data});
  requests.push(p);
  if(p==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:await readFile(new URL('index.html',root))});
  if(p==='/data.json')return json({products:[],categories:[],localBackend:true,version:'founder-ops-fixture'});
  if(p==='/api/v1/auth/me')return json({user});
  if(p==='/api/v1/account/commerce')return json({cart:{},wishes:[]});
  if(p==='/api/v1/stripe/mode')return json(simulation?{mode:'off',rehearsal:true}:{mode:'sandbox'});
  if(p==='/api/v1/account/local-commerce')return json({mode:'demo',orders:[
   {id:'11111111-1111-4111-8111-111111111111',stripeMode:'sandbox',rehearsal:true,firstItemTitle:'Simulation only',paymentStatus:'paid',currency:'GEL'},
   {id:'22222222-2222-4222-8222-222222222222',stripeMode:'sandbox',firstItemTitle:'Provider Sandbox only',paymentStatus:'paid',currency:'GEL'}
  ]});
  if(p==='/api/v1/admin/release-readiness'){
   assert.equal(user.founder,true);assert.equal(q.get('userId'),actor);
   if(req.method()==='POST'){
    const b=req.postDataJSON();writes.push(b);assert.deepEqual(b,{storeId,kind:'contact',confirmed:!contact});contact=b.confirmed;
    return json({ok:true});
   }
   return json({checkedAt:'2026-11-21T11:00:00.000Z',catalog:{availableListings:4},
    checkout:{hasOrderSchema:true,hasDeliverySchema:true,hasPickupAgreementSchema:true,hasReturnEvidenceSchema:false},
    operations:{brokenPhotoReferences:2,simulationOrderCount:3,launch:{stores:[{id:storeId,name:'გიორგის მაღაზია <ტესტი>',
       contactConfirmed:contact,returnsConfirmed:false,deliveryConfigured:false,verifiedListings:4,acceptingOrders:true}],more:false},
     reconciliations:{live:{...empty,paidOrderWithoutCapture:1},sandbox:{...empty,paidWithoutOrder:2,lateDelivery:8}}}});
  }
  if(p.startsWith('/api/'))return json({error:'fixture_only'},404);
  if(!/^\/[A-Za-z0-9._/-]+$/.test(p)||p.includes('..'))return r.abort();
  try{return r.fulfill({contentType:types[p.split('.').at(-1)]||'application/octet-stream',
   body:await readFile(new URL(p.slice(1),root))});}catch{return r.fulfill({status:404});}
 });
 return {page,context,requests,writes,useSandbox:()=>{simulation=false;}};
}
try{
 const {page,context,writes,requests,useSandbox}=await open(founder);
 await page.goto(host+'/#/admin-dashboard?area=readiness');
 const store=page.getByRole('region',{name:'გიორგის მაღაზია <ტესტი>',exact:true});
 await store.getByText('ლარში მიწოდების ტარიფი',{exact:true}).waitFor();
 const contact=store.locator('.se-command-row').filter({hasText:'მყიდველისთვის საკონტაქტო ინფორმაცია'});
 await contact.getByRole('button',{name:'დადასტურება',exact:true}).click();
 await contact.getByRole('button',{name:'დადასტურების მოხსნა',exact:true}).waitFor();
 await contact.getByRole('button',{name:'დადასტურების მოხსნა',exact:true}).click();
 await contact.getByRole('button',{name:'დადასტურება',exact:true}).waitFor();
 assert.equal(writes.length,2);
 await page.getByRole('heading',{name:'ოპერაციული პრობლემები',exact:true}).waitFor();
 assert.equal(await page.getByText('დაზიანებული ან დაკარგული ფოტოს მითითებები',{exact:true}).count(),1);
 assert.match(await page.getByRole('region',{name:'Stripe Sandbox',exact:true}).locator('.se-command-metric').filter({hasText:'ვადაგადაცილებული მიწოდება'}).textContent(),/8/);
 assert.equal(await page.locator('[data-command-role=admin]').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 await page.getByRole('link',{name:'ფინანსები',exact:true}).click();
 const sim=page.locator('section.se-command-section').filter({has:page.getByRole('heading',{name:'EasyShop-ის საცდელი შეკვეთები'})});
 await sim.getByText('საცდელი შეკვეთები',{exact:true}).waitFor();
 assert.match(await sim.textContent(),/3/);
 assert.ok(!requests.includes('/api/v1/account/stripe-order-finance'));
 await page.locator('.se-command-nav').getByRole('link',{name:'შეკვეთები',exact:true}).click();
 await page.getByText('Simulation only',{exact:true}).waitFor();
 assert.equal(await page.getByText('Provider Sandbox only',{exact:true}).count(),0);
 useSandbox();
 await page.getByRole('button',{name:'განახლება',exact:true}).click();
 await page.getByText('Provider Sandbox only',{exact:true}).waitFor();
 assert.equal(await page.getByText('Simulation only',{exact:true}).count(),0);
 await context.close();
 const buyer=await open({...founder,founder:false});
 await buyer.page.goto(host+'/#/admin-dashboard?area=readiness');
 await buyer.page.getByText('წვდომა შეზღუდულია',{exact:true}).waitFor();
 assert.ok(!buyer.requests.includes('/api/v1/admin/release-readiness'));
 assert.deepEqual(errors,[]);
 await buyer.context.close();
 console.log('PASS founder operations 320px: stored checklist, genuine errors, mode-separated reconciliation and simulation reporting, no guest access.');
}finally{await browser.close();}
