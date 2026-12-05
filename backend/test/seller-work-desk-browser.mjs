import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../public/',import.meta.url),host='https://shop.fixture.invalid';
const html=await readFile(new URL('index.html',root),'utf8');
assert.match(html,/ShopEasyManagementAssets=/,'build with VERCEL_ENV=production first');
const type={js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
const actor='aa4a7575-bd12-4ca1-a1b0-0711da974600',id='a23a7575-bd12-4ca1-a1b0-0711da974666';
const store={id,name:'Fixture Seller',status:'approved'};
let session={id:actor,name:'Seller',role:'customer'},fail=true;
const requests=[],errors=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined, args:['--no-sandbox']});
async function open(hash,{cardOrders=false}={}){
 const context=await browser.newContext({viewport:{width:Number(process.env.WORK_DESK_VIEWPORT||360),height:800},reducedMotion:'reduce',isMobile:true,hasTouch:true}),page=await context.newPage();
 await context.addInitScript(cardOrders=>{Object.defineProperty(window,'ShopEasyStripeOrdersOnly',{get:()=>cardOrders,set:()=>{}});},cardOrders);
 page.on('pageerror',err=>errors.push(err.message));
 await page.route(host+'/**',async route=>{
  const request=route.request(),p=new URL(request.url()).pathname;
  requests.push(request.method()+' '+p);
  const json=(data,status=200)=>route.fulfill({status,json:data});
  if(p==='/')return route.fulfill({contentType:'text/html',body:html});
  if(p==='/data.json')return json({products:[],categories:[],localBackend:true,version:'fixture'});
  if(p==='/api/v1/auth/me')return session?json({user:session}):json({error:'not_authenticated'},401);
  if(p==='/api/v1/account/commerce')return json({cart:[],wishlist:[]});
  if(p==='/api/v1/account/orders')return json({orders:[]});
  if(p==='/api/v1/banners')return json({banners:[]});
  if(p==='/api/v1/account/local-commerce')return json({mode:'demo',orders:[]});
  if(p==='/api/v1/account/demo-order-notices')return json({notices:[],unreadReplies:0});
  if(p==='/api/v1/seller/status')return json({store});
  if(p==='/api/v1/seller/catalog')return json({store,products:[],categories:[],brands:[]});
  if(p==='/api/v1/seller/offers')return json({offers:[]});
  if(p==='/api/v1/seller/taxonomy-requests')return json({requests:[],pending:0});
  if(p==='/api/v1/account/purchase-worklists'){
   assert.equal(new URL(request.url()).searchParams.get('userId'),actor);
   if(fail)return json({error:'fixture_only'},503);
   return json({buyer:{active:[],total:0},unread:{stageUpdates:0,replies:0},seller:{
    needsReply:[{id,title:'A buyer question',stage:'requested'}],
    send:[{id,title:'An order to send',stage:'preparing'}],acceptPayment:[],
    totals:{needsReply:1,send:1,acceptPayment:0}
   },stock:{threshold:5,total:1,low:[{id:'p',title:'Special <b>camera</b>',variantLabel:'Colour: Red',sku:'CAM',available:0}]}});
  }
  if(p.startsWith('/api/'))return json({error:'fixture_only'},404);
  if(!/^\/[A-Za-z0-9._/-]+$/.test(p)||p.includes('..'))return route.abort();
  try{return route.fulfill({contentType:type[p.split('.').at(-1)]||'application/octet-stream',body:await readFile(new URL(p.slice(1),root))});}catch{return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/'+hash);
 await page.waitForFunction(()=>window.ShopEasyAccountLoading===false);
 return {page,context};
}
try{
 let {page,context}=await open('seller-dashboard');
 const desk=page.locator('[data-purchase-worklist="seller"]');
 const retry=desk.getByRole('button',{name:'ხელახლა ცდა'});
 await retry.waitFor();
 fail=false;
 await retry.click();
 for(const key of ['needsReply','send','stock']){
  const detail=desk.locator('[data-work-queue="'+key+'"]');
  await detail.locator('summary').tap({timeout:3000});
  await desk.locator('[data-work-queue="'+key+'"][open]').waitFor({timeout:3000});
 }
 const question=desk.getByRole('link',{name:/A buyer question/});
 await question.waitFor();
 assert.equal(await question.getAttribute('href'),'#/purchase-chat?id='+id);
 const shipment=desk.getByRole('link',{name:/An order to send/});
 assert.match(await shipment.textContent(),/გააგზავნე მომზადების შემდეგ/);
 assert.equal(await shipment.getAttribute('href'),'#/purchase-chat?id='+id);
 await desk.getByText('Special <b>camera</b>',{exact:true}).waitFor();
 assert.equal(await desk.locator('b').count(),0);
 await desk.getByText('ამოწურულია',{exact:true}).waitFor();
 const stockLink=desk.getByRole('link',{name:'პროდუქტებისა და მარაგის მართვა'});
 assert.equal(await stockLink.getAttribute('href'),'#/seller-products');
 assert.equal(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
 await stockLink.tap({timeout:3500});
 await page.waitForURL(/seller-products/,{timeout:3500});
 await desk.waitFor({state:'detached'});
 await page.getByRole('heading',{name:'პროდუქტების მართვა',exact:true}).waitFor();
 assert.ok(!requests.some(p=>/^(POST|PATCH|DELETE) /.test(p)),'desk must never mutate account state');
 await context.close();

 ({page,context}=await open('seller-dashboard',{cardOrders:true}));
 const workspace=page.locator('.se-workspace');
 await workspace.waitFor();
 assert.equal(await workspace.locator('[data-seller-worklist-slot]').count(),0);
 assert.equal(await workspace.getByRole('button',{name:/ყიდვის ჩატები/}).count(),0);
 await workspace.locator('[data-seller-fold="archive"] summary').tap();
 await workspace.getByRole('button',{name:/ძველი მიმოწერები/}).tap();
 await page.waitForURL(/seller-messages$/);
 await page.getByText('აქ არის ადრინდელი მიმოწერები, რომლებშიც მონაწილეობ. ახალი მიმოწერა შესაბამის შეკვეთაში გახსენი.').waitFor();
 await page.getByRole('button',{name:'ახალი შეკვეთები',exact:true}).tap();
 await page.waitForURL(/demo-seller-orders$/);
 await page.getByRole('heading',{name:'მაღაზიის შეკვეთები',exact:true}).waitFor();
 await context.close();

 session=null;
 ({page,context}=await open('seller-dashboard'));
 await page.getByRole('button',{name:'შესვლა',exact:true}).waitFor();
 assert.equal(await page.locator('[data-purchase-worklist]').count(),0);
 await context.close();
 assert.deepEqual(errors,[]);
 console.log('Seller work desk: mobile layout, read-only legacy queues, retry, safe text, card-order navigation and archive, signed-out boundary passed.');
}finally{await browser.close();}
