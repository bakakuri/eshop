import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const publicRoot=new URL('../public/',import.meta.url),host='https://operations-fixture.invalid';
const html=await readFile(new URL('index.html',publicRoot),'utf8');
assert.match(html,/ShopEasyManagementAssets=/);
const actor='aa4a7575-bd12-4ca1-a1b0-0711da974600',storeId='a23a7575-bd12-4ca1-a1b0-0711da974666';
const id='11111111-1111-4111-8111-111111111111',second='22222222-2222-4222-8222-222222222222';
const third='33333333-3333-4333-8333-333333333333',foreign='44444444-4444-4444-8444-444444444444';
const pageAt='2026-11-21T11:00:00.000Z';
const store={id:storeId,name:'გიორგის მაღაზია',status:'approved'};
const tokens={admin:{id:actor,name:'დამაარსებელი',email:'founder@example.invalid',role:'customer',founder:true},
 seller:{id:actor,name:'მაღაზია',email:'seller@example.invalid',role:'customer'},
 buyer:{id:actor,name:'მყიდველი',email:'buyer@example.invalid',role:'customer'}};
const types={js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
const errors=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
function record(role,orderId,title,extra={}){
 return {id:orderId,storeId,role,stripeMode:'sandbox',paymentStatus:'paid',fulfillmentStatus:'unfulfilled',
  currency:'GEL',delivery:'courier',totalMinor:1250,shippingMinor:0,subtotalMinor:1250,createdAt:pageAt,
  items:[{id:'p',title,sku:'SLIP-SKU-12',quantity:1,unitMinor:1250,selected:[{label:'ფერი',value:'შავი'}]}],events:[],...extra};
}
async function run({role,mode,route,width=360,needsStore=true}){
 const context=await browser.newContext({viewport:{width,height:820},hasTouch:width<600,isMobile:width<600,reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(testMode=>{
  Object.defineProperty(window,'ShopEasyStripeOrdersOnly',{get:()=>true,set:()=>{}});
  Object.defineProperty(window,'ShopEasyStripeSandbox',{get:()=>testMode,set:()=>{}});
 },mode==='sandbox');
 const page=await context.newPage(), requests=[], writes=[];
 page.setDefaultTimeout(7500);
 page.on('pageerror',err=>errors.push(err.message));
 let stage='unfulfilled';
 await page.route(host+'/**',async r=>{
  const req=r.request(),url=new URL(req.url()),p=url.pathname,q=url.searchParams;
  const json=(data,status=200)=>r.fulfill({status,json:data});
  requests.push(req.method()+' '+p+url.search);
  if(p==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
  if(p==='/data.json')return json({products:[],categories:[],localBackend:true,version:'operations-fixture'});
  if(p==='/api/v1/auth/me')return role?json({user:tokens[role]}):json({error:'unauthorized'},401);
  if(p==='/api/v1/account/commerce')return json({cart:{},wishes:[]});
  if(p==='/api/v1/banners')return json({banners:[]});
  if(p==='/api/v1/stripe/mode')return json({mode});
  if(p==='/api/v1/seller/status')return json({store:role==='seller'&&needsStore?store:null});
  if(p==='/api/v1/seller/catalog')return json({store,products:[],categories:[],brands:[],media:[]});
  if(p==='/api/v1/seller/offers')return json({offers:[]});
  if(p==='/api/v1/admin/store-applications/count')return json({pending:2});
  if(p==='/api/v1/admin/taxonomy-requests')return json({requests:[],pending:1});
  if(p==='/api/v1/admin/release-readiness')return q.get('userId')!==actor?json({error:'account_changed'},409):json({
   checkedAt:pageAt,catalog:{availableListings:4},checkout:{hasOrderSchema:true,hasDeliverySchema:true,hasPickupAgreementSchema:true,hasReturnEvidenceSchema:false},
   recovery:'production_backup_not_verified'});
  if(p==='/api/v1/account/stripe-order-finance')return json({provider:'stripe',view:q.get('view'),mode,report:{currency:'GEL',
   orderCount:'1',capturedMinor:'1250',refundedMinor:'0',pendingRefundMinor:'120',netMinor:'1250',sellerDueMinor:'1150',unknownCommissionCount:'0'}});
  if(p==='/api/v1/account/local-commerce'){
   if(!['seller','admin'].includes(role))return json({error:'forbidden'},403);
   if(req.method()==='POST'){
    const body=req.postDataJSON();writes.push(body);
    if(role!=='seller'||body.role!==role||body.id!==id||body.action!=='fulfill'||body.status!=='preparing')return json({error:'forbidden'},403);
    stage='preparing';
   }else if(q.get('role')!==role)return json({error:'forbidden'},403);
   if(q.has('id')||req.method()==='POST'){
    return json({mode:'demo',order:record(role,id,'Stripe შეკვეთა <სურათი>',{fulfillmentStatus:stage,
     stripeAftercare:{mode:'sandbox',refunds:[],cardDisputes:[]},stripeDelivery:{method:'courier',stage,next:stage==='unfulfilled'?'preparing':'shipped',requiresTracking:true}})});
   }
   if(q.has('beforeId')){
    assert.equal(q.get('beforeId'),second);
    assert.equal(q.get('before'),pageAt);
    return json({mode:'demo',orders:[record(role,third,'Stripe მეორე გვერდი',{pendingReturn:true,delivery:'pickup',fulfillmentStatus:'shipped',stripePickup:{state:'overdue'}})]});
   }
   return json({mode:'demo',orders:[
    record(role,id,'Stripe შეკვეთა <სურათი>',{fulfillmentStatus:stage}),
    record(role,foreign,'სხვა მაღაზიის ჩანაწერი',{storeId:foreign}),
    record(role,second,'ძველი შეკვეთა',{stripeMode:null}),
    record(role,'55555555-5555-4555-8555-555555555555','სხვა რეჟიმის შეკვეთა',{stripeMode:'live'})
   ],next:{before:pageAt,beforeId:second}});
  }
  if(p.startsWith('/api/'))return json({error:'fixture_only'},404);
  if(!/^\/[A-Za-z0-9._/-]+$/.test(p)||p.includes('..'))return r.abort();
  try{return r.fulfill({contentType:types[p.split('.').at(-1)]||'application/octet-stream',
   body:await readFile(new URL(p.slice(1),publicRoot))});}catch{return r.fulfill({status:404});}
 });
 await page.goto(host+'/#/'+route);
 return {page,context,requests,writes};
}
const assertNoOverflow=async locator=>assert.ok(await locator.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
async function checkArt(page,scope,name){
 const art=scope.locator('.se-command-hero-image');
 await art.waitFor();await page.waitForFunction(()=>document.querySelector('.se-command-hero-image')?.naturalWidth===384);
 assert.equal(await art.getAttribute('src'),'/assets/img/workspace-'+name+'-v1.png');
 assert.equal(await art.getAttribute('alt'),'');
 const file=await readFile(new URL('assets/img/workspace-'+name+'-v1.png',publicRoot));
 assert.ok(file.includes(Buffer.from('tRNS'))||[4,6].includes(file[25]));
 assert.ok(file.length<65000);
}

try{
 let {page,context,requests,writes}=await run({role:'admin',mode:'off',route:'admin-dashboard',width:320});
 let admin=page.locator('[data-command-role=admin]');
 await admin.getByText('ონლაინ გადახდა გამორთულია',{exact:true}).waitFor();
 await checkArt(page,admin,'admin');
 assert.equal(await admin.locator('.se-command-icon-nav img').count(),6);
 if(process.env.ESHOP_VISUAL_QA)await page.screenshot({path:process.env.ESHOP_VISUAL_QA+'/admin-320.png'});
 await admin.getByRole('link',{name:'კატალოგი',exact:true}).click();
 await admin.getByRole('link',{name:/მთავარი გვერდის ბანერები/}).waitFor();
 await admin.getByRole('link',{name:'გუნდი',exact:true}).click();
 await admin.getByRole('link',{name:/როლები და უფლებები/}).waitFor();
 await admin.locator('.se-command-nav').getByRole('link',{name:'გაშვების მზაობა',exact:true}).click();
 await admin.getByText('წარმოების სრული სარეზერვო ასლი',{exact:true}).waitFor();
 await assertNoOverflow(admin);
 assert.ok(!requests.some(r=>r.includes('/api/v1/account/local-commerce')),'off must not render an empty order book as if checked');
 assert.deepEqual(writes,[]);
 await context.close();

 ({page,context,requests}=await run({role:'buyer',mode:'sandbox',route:'admin-dashboard?area=orders'}));
 await page.getByText('წვდომა შეზღუდულია',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-command-role=admin]').count(),0);
 assert.ok(!requests.some(r=>r.includes('/api/v1/stripe/mode')||r.includes('admin-command-center.js')));
 await context.close();

 ({page,context,requests}=await run({role:'seller',mode:'sandbox',route:'seller-dashboard',needsStore:false}));
 await page.getByRole('button',{name:'მაღაზიის განაცხადი',exact:true}).waitFor();
 assert.ok(!requests.some(r=>r.includes('/api/v1/account/local-commerce')));
 await context.close();

 ({page,context,writes}=await run({role:'seller',mode:'sandbox',route:'seller-dashboard?section=orders',width:360}));
 const seller=page.locator('.se-command-seller');
 await seller.getByRole('heading',{name:store.name,exact:true}).waitFor();
 await checkArt(page,seller,'store');
 assert.equal(await seller.locator('.se-command-icon-nav img').count(),3);
 if(process.env.ESHOP_VISUAL_QA){await seller.locator('.se-command-hero').evaluate(el=>el.scrollIntoView({block:'start'}));await page.screenshot({path:process.env.ESHOP_VISUAL_QA+'/seller-360.png'});}
 await seller.getByText('Stripe შეკვეთა <სურათი>',{exact:true}).waitFor();
 assert.equal(await seller.locator('.se-command-order').count(),1);
 assert.equal(await seller.getByText('სხვა მაღაზიის ჩანაწერი',{exact:true}).count(),0);
 assert.equal(await seller.getByText('სხვა რეჟიმის შეკვეთა',{exact:true}).count(),0);
 assert.equal(await seller.locator('.se-command-order img').count(),0);
 await seller.getByRole('button',{name:'შეფუთვის ფურცელი',exact:true}).click();
 const slip=page.getByRole('dialog',{name:'შეფუთვის ფურცელი',exact:true});
 await slip.getByText('ფერი: შავი',{exact:true}).waitFor();
 assert.equal(await slip.getByText('SLIP-SKU-12',{exact:true}).count(),1);
 assert.equal(await slip.getByText('საცდელი შეკვეთა · არ გააგზავნო',{exact:true}).count(),1);
 await page.emulateMedia({media:'print'});
 assert.equal(await page.locator('#app').isVisible(),false);
 await page.emulateMedia({media:'screen'});
 await slip.getByRole('button',{name:'დახურვა',exact:true}).click();
 await slip.waitFor({state:'detached'});
 assert.deepEqual(writes,[]);
 await seller.locator('[data-se-seller-center-action=more]').click();
 await seller.getByText('Stripe მეორე გვერდი',{exact:true}).waitFor();
 assert.match(await seller.locator('.se-command-order').first().textContent(),/Stripe მეორე გვერდი/);
 await seller.locator('[data-se-seller-center-filter=overdue]').click();
 assert.equal(await seller.locator('.se-command-order').count(),1);
 assert.equal(await seller.getByText('Stripe მეორე გვერდი',{exact:true}).count(),1);
 await seller.locator('[data-se-seller-center-filter=overdue]').click();
 await seller.locator('[data-se-seller-center-filter=returns]').click();
 assert.equal(await seller.locator('.se-command-order').count(),1);
 await seller.locator('[data-se-seller-center-filter=returns]').click();
 await assertNoOverflow(seller);
 await seller.locator('.se-command-order').filter({hasText:'Stripe შეკვეთა <სურათი>'}).getByRole('link',{name:'შეკვეთის დეტალები',exact:true}).click();
 await page.locator('form[data-dco-form=fulfill][data-dco-status=preparing] button[type=submit]').click();
 await page.locator('form[data-dco-form=fulfill][data-dco-status=shipped]').waitFor();
 assert.deepEqual(writes,[{action:'fulfill',id,role:'seller',status:'preparing'}]);
 await page.getByRole('link',{name:'სამუშაო რიგში დაბრუნება',exact:true}).click();
 await page.waitForURL(/seller-dashboard\?section=orders$/);
 await seller.getByText('Stripe შეკვეთა <სურათი>',{exact:true}).waitFor();
 await context.close();

 ({page,context,writes}=await run({role:'admin',mode:'sandbox',route:'admin-dashboard?area=orders',width:1024}));
 admin=page.locator('[data-command-role=admin]');
 await admin.getByText('Stripe შეკვეთა <სურათი>',{exact:true}).waitFor();
 await checkArt(page,admin,'admin');
 if(process.env.ESHOP_VISUAL_QA)await page.screenshot({path:process.env.ESHOP_VISUAL_QA+'/admin-1024.png'});
 assert.equal(await admin.getByText('სხვა რეჟიმის შეკვეთა',{exact:true}).count(),0);
 assert.equal(await admin.getByText('ძველი შეკვეთა',{exact:true}).count(),0);
 await admin.getByRole('button',{name:'შემდეგი გვერდის ჩატვირთვა'}).click();
 await admin.getByText('Stripe მეორე გვერდი',{exact:true}).waitFor();
 await admin.getByRole('link',{name:'ფინანსები',exact:true}).click();
 await admin.getByText('დადასტურებული გადახდები',{exact:true}).waitFor();
 assert.match(await admin.locator('.se-command-metrics').innerText(),/12[.,]50/);
 await assertNoOverflow(admin);
 assert.deepEqual(writes,[]);
 await context.close();
 assert.deepEqual(errors,[]);
 console.log('Command centers PASS: founder/store scope, guest denial, no false off totals, provider-mode isolation, canonical fulfillment, pagination, finance and mobile/desktop layout.');
}finally{await browser.close();}
