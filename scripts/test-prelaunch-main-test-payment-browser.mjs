import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';

const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||process.env.PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../public/',import.meta.url);
const main='https://eshop-five-puce.vercel.app', provider='https://checkout.stripe.com';
const trial='https://easyshop-stripe-sandbox.vercel.app/api/v1/storefront/test-payment';
const product={id:'prelaunch-payment-fixture',title:'Prelaunch fixture phone',category:'electronics',
 categoryId:'electronics',status:'active',stock:4,price:50,currency:'GEL',brand:'Fixture',
 sellerId:'11111111-1111-4111-8111-111111111111',image:'brand-bags.png'};
const category={id:product.categoryId,root_id:product.categoryId,parent_id:null,title:'ელექტრონიკა',
 image:'brand-bags.png',enabled:true,position:0};
const session='cs_test_abcdefghij123',proof='a'.repeat(64), checkout=provider+'/c/pay/'+session;
const selection=[{productId:product.id,quantity:1,options:[]}];
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css',
 '.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
const cors={'access-control-allow-origin':main,'access-control-allow-methods':'POST, OPTIONS',
 'access-control-allow-headers':'Content-Type'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
 args:['--no-sandbox','--disable-dev-shm-usage']});

try{
 const context=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,
  reducedMotion:'reduce',serviceWorkers:'block'});
 const page=await context.newPage(), mainWrites=[], mainRequests=[], trialRequests=[], errors=[];
 let providerPaid=false;
 page.setDefaultTimeout(7500);
 page.on('pageerror',err=>errors.push(err.message));
 // The public bridge is intentionally time limited. No real network traffic is
 // needed to exercise the exact production build and its hash routes.
 await page.clock.setFixedTime(new Date('2026-12-05T11:26:00Z'));
 await context.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url());
  const json=(data,status=200,headers={})=>r.fulfill({json:data,status,headers});
  if(url.href===trial){
   if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
   const body=req.postDataJSON();
   trialRequests.push({method:req.method(),headers:req.headers(),body});
   if(body?.action==='start')return json({url:checkout},200,cors);
   if(body?.action==='status'){
    return json({state:providerPaid?'paid':'pending',amount:5000},200,cors);
   }
   return json({error:'unexpected_fixture_action'},400,cors);
  }
  if(url.href===checkout)return r.fulfill({body:'<h1>Isolated provider fixture</h1>',contentType:'text/html'});
  if(url.origin!==main)return r.abort();
  const path=url.pathname;
  mainRequests.push(path);
  if(req.method()!=='GET'){
   mainWrites.push([req.method(),path]);return json({error:'main_writes_disallowed'},405);
  }
  if(path==='/data.json')return json({localBackend:true,version:'prelaunch-fixture',currency:'GEL',
   products:[product],categories:[category]});
  if(path==='/api/v1/categories')return json({categories:[category]});
  if(path.startsWith('/api/'))return json({error:'fixture_only'},404);
  try{
   const file=new URL('.'+(path==='/'?'/index.html':path),root);
   if(!file.href.startsWith(root.href))return r.abort();
   return r.fulfill({body:await readFile(file),contentType:types[extname(file.pathname)]||'application/octet-stream'});
  }catch{return r.fulfill({status:404});}
 });

 await page.goto(main+'/#/detail?id='+product.id);
 await page.getByText('ონლაინ გადახდა ჯერ არ არის ჩართული.',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'სატესტო გადახდა',exact:true}).count(),0);
 await page.goto(main+'/#/checkout-card?trial='+proof+'&session='+session);
 await page.getByRole('heading',{name:'ონლაინ გადახდა ჯერ არ არის ჩართული',exact:true}).waitFor();
 assert.deepEqual(trialRequests,[]);
 await page.addInitScript(url=>{Object.defineProperty(window,'ShopEasyIntegratedTrial',{get:()=>false,set:()=>{}});window.ShopEasyTrialCheckout=url;},trial);
 await page.goto(main+'/?fixture=legacy#/detail?id='+product.id);
 const trialButton=()=>page.getByRole('button',{name:'სატესტო გადახდა',exact:true});
 await trialButton().click();
 await page.getByRole('heading',{name:'შენი არჩევანი'}).waitFor();
 await page.getByText(product.title,{exact:true}).waitFor();
 await page.getByRole('button',{name:'გაგრძელება Stripe-ზე',exact:true}).click();
 await page.getByRole('heading',{name:'Isolated provider fixture'}).waitFor();
 assert.equal(page.url(),checkout);

 await page.goto(main+'/#/checkout-card?trial='+proof+'&session='+session);
 await page.getByRole('heading',{name:'გადახდა ჯერ არ დასრულებულა'}).waitFor();
 providerPaid=true;
 await page.getByRole('button',{name:'სტატუსის განახლება'}).click();
 const paid=page.getByRole('heading',{name:'სატესტო გადახდა წარმატებულია'});
 await paid.waitFor();
 await page.getByText(/რეალური შეკვეთა არ შექმნილა/).waitFor();
 assert.equal(await page.getByRole('link',{name:/შეკვეთის/}).count(),0);
 await page.getByRole('link',{name:'პროდუქტზე დაბრუნება'}).click();
 await trialButton().waitFor();
 assert.equal(new URL(page.url()).hash,'#/detail?id='+product.id);

 assert.ok(trialRequests.length>=3);
 assert.equal(trialRequests.filter(x=>x.body?.action==='start').length,1);
 const [start,...statuses]=trialRequests;
 assert.deepEqual(Object.keys(start.body).sort(),['action','items','nonce']);
 assert.equal(start.body.action,'start');assert.deepEqual(start.body.items,selection);
 assert.match(start.body.nonce,/^[a-f0-9-]{36}$/i);
 for(const check of statuses)assert.deepEqual(check.body,{action:'status',session,proof});
 for(const r of trialRequests){
  assert.equal(r.method,'POST');
  for(const name of ['cookie','authorization','referer'])assert.equal(r.headers[name],undefined,name);
 }
 assert.deepEqual(mainWrites,[]);
 assert.equal(mainRequests.includes('/api/v1/account/stripe-checkout'),false);
 assert.equal(mainRequests.includes('/api/v1/account/local-commerce'),false);
 assert.deepEqual(errors,[]);
 console.log('PASS 360px main test payment: exact selected item, isolated provider fixture, pending → retry → sandbox paid, returns to original product, zero main order writes.');
}finally{await browser.close();}
