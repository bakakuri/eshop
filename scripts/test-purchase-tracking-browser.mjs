import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=resolve(new URL('../public/',import.meta.url).pathname),host='https://tracking.shop.test';
const actor='11111111-1111-4111-8111-111111111111',buyer='22222222-2222-4222-8222-222222222222',
 threadId='33333333-3333-4333-8333-333333333333',historicId='44444444-4444-4444-8444-444444444444';
let user={id:actor,role:'seller',name:'Fixture seller',email:'seller@example.invalid'};
const product={id:'fixture-tracking',title:'Fixture tracking item',category:'fashion',image:'brand-bags.png',quantity:1,price:12.15,currency:'GEL'};
let thread={id:threadId,milestone:'preparing',nextMilestone:'shipped',quote:{currency:'GEL',subtotal:12.15,shippingFee:3.25,total:15.40},product,
 participants:[{roles:['buyer'],mine:false},{roles:['seller'],mine:true},{roles:['founder'],mine:false}],canReply:true};
let orders=[],payload=null;
const historic={id:historicId,threadId:historicId,title:'Historic fixture',quantity:1,milestone:'delivered',deliveredAt:'2026-03-01T10:00:00Z',
 shipment:{carrier:'Old courier',tracking:'OLD-123',trackingUrl:'mailto:old@example.invalid'},items:[]};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(7500);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
 await page.route(host+'/**',async route=>{
  try{
   const req=route.request(),u=new URL(req.url()),path=u.pathname;
   if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'tracking-test',products:[product],categories:[]}});
   if(path==='/api/v1/categories')return route.fulfill({json:{categories:[]}});
   if(path==='/api/v1/auth/me')return route.fulfill({json:{user}});
   if(path==='/api/v1/account/commerce')return route.fulfill({json:{cart:{},wishes:[]}});
   if(path==='/api/v1/account/orders')return route.fulfill({json:{orders:[],chatOrders:orders}});
   if(path==='/api/v1/account/purchase-chats'){
    if(req.method()==='POST'){
     const body=req.postDataJSON();
     if(body.action==='read')return route.fulfill({json:{unread:0}});
     payload=body;
     thread={...thread,milestone:'shipped',nextMilestone:null,shipment:body.shipment};
     orders=[{...product,id:threadId,threadId,milestone:'shipped',shipment:body.shipment,shippedAt:'2026-03-02T10:00:00Z',items:[]},historic];
     return route.fulfill({json:{thread,messages:[]}});
    }
    if(u.searchParams.has('summary'))return route.fulfill({json:{unread:0}});
    if(u.searchParams.has('id'))return route.fulfill({json:{thread,messages:[]}});
    return route.fulfill({json:{threads:[]}});
   }
   if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
   const file=resolve(root,'.'+(path==='/'?'/index.html':path));
   if(!file.startsWith(root+'/'))return route.abort();
   const body=await readFile(file),contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
   return route.fulfill({body,contentType});
  }catch(error){if(error.code!=='ENOENT')errors.push(error.message);return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/purchase-chat?id='+threadId);
 await page.getByRole('button',{name:'გაგზავნილად მონიშვნა',exact:true}).click();
 await page.getByLabel('გადამზიდავი',{exact:true}).fill('Courier example');
 await page.getByLabel('გადამზიდავის ბმული',{exact:true}).fill('mailto:carrier@example.invalid');
 await page.getByRole('button',{name:'დადასტურება',exact:true}).click();
 await page.getByRole('alert').getByText(/მიუთითე სწორი გზავნილის ნომერი/).waitFor();
 assert.equal(payload,null);
 const trackingUrl='https://carrier.example.invalid/track?order=4&lang=ka';
 await page.getByLabel('გადამზიდავის ბმული',{exact:true}).fill(trackingUrl);
 await page.getByRole('button',{name:'დადასტურება',exact:true}).click();
 await page.locator('.se-chat-record .se-tracking-link').waitFor();
 assert.deepEqual(payload,{action:'milestone',status:'shipped',shipment:{carrier:'Courier example',tracking:'',trackingUrl},id:threadId});
 user={id:buyer,role:'customer',name:'Fixture buyer',email:'buyer@example.invalid'};
 await page.goto(host+'/?account=buyer#/orders?view=legacy');
 const block=page.locator('.se-chat-order-records');
 await block.getByRole('heading',{name:product.title}).waitFor();
 const link=block.getByRole('link',{name:/გადამზიდავის საიტზე ნახვა/});
 assert.equal(await link.getAttribute('href'),trackingUrl);
 assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
 await block.getByText('OLD-123',{exact:true}).waitFor();
 assert.equal(await block.locator('a[href^="mailto:"]').count(),0);
 await page.locator('[data-act="order-tab:shipped"]').click();
 assert.equal(await block.getByRole('heading',{name:'Historic fixture'}).count(),0);
 await page.locator('[data-act="order-tab:delivered"]').click();
 await block.getByText('OLD-123',{exact:true}).waitFor();
 assert.equal(await block.getByRole('heading',{name:product.title}).count(),0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 assert.deepEqual(errors,[]);
 console.log('360px seller shipping (link-only), buyer tabs and tracking, historic number and link validation PASS');
}finally{await browser.close();}
