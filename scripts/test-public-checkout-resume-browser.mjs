import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=new URL('../public/',import.meta.url),main='https://eshop-five-puce.vercel.app',session='cs_test_ProofFixtureOrder487532';
const storeId='11111111-1111-4111-8111-111111111111',orderId='22222222-2222-4222-8222-222222222222',actor='33333333-3333-4333-8333-333333333333';
const product={id:'rehearsal-fixture',title:'Vitrine fixture phone',category:'electronics',categoryId:'electronics',status:'active',stock:4,price:50,currency:'GEL',brand:'Fixture',sellerId:storeId,sellerName:'სატესტო მაღაზია',image:'brand-bags.png'};
const category={id:product.categoryId,root_id:product.categoryId,parent_id:null,title:'ელექტრონიკა',image:'brand-bags.png',enabled:true,position:0};
const proof='a'.repeat(64), checkout='https://checkout.stripe.com/c/pay/'+session, payment='/api/v1/account/storefront-rehearsal';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[],starts=[],quotes=[];
try{
 const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce',isMobile:true,hasTouch:true,serviceWorkers:'block'}),p=await ctx.newPage();
 p.setDefaultTimeout(9500);p.on('pageerror',err=>errors.push(err.message));
 await p.addInitScript(()=>Object.defineProperty(window,'ShopEasyIntegratedTrial',{get:()=>true,set:()=>{}}));
 await p.route('**/*',async r=>{
  const rr=r.request(),url=new URL(rr.url()),path=url.pathname,json=(data,status=200)=>r.fulfill({status,json:data});
  if(url.href===checkout)return r.fulfill({contentType:'text/html',body:'<h1>Stripe Test Checkout fixture</h1>'});
  if(url.origin!==main)return r.abort();
  if(path==='/data.json')return json({localBackend:true,version:'unified-rehearsal',products:[product],categories:[category]});
  if(path==='/api/v1/auth/me')return json({user:{id:actor,role:'customer',name:'Buyer fixture',email:'buyer@example.invalid'}});
  if(path==='/api/v1/account/commerce')return json({wishes:[],cart:{}});
  if(path==='/api/v1/stripe/mode')return json({mode:'off',rehearsal:true});
  if(path==='/api/v1/marketplace/delivery-cities')return json({cities:[{country:'GE',city:'თბილისი'}]});
  if(path==='/api/v1/marketplace/delivery-quote'){
   assert.equal(rr.headers().cookie,undefined);
   quotes.push(Object.fromEntries(url.searchParams));
   return json({status:'available',options:[{method:'courier',currency:'GEL',fee:7.5,minDays:2,maxDays:3}]});
  }
  if(path===payment){
   const b=rr.postDataJSON();
   if(b.action==='start'){starts.push(b);return json({url:checkout});}
   if(b.action==='status')return json({state:'paid',amount:5000,orders:[orderId]});
  }
  if(path.startsWith('/api/'))return json({error:'fixture_only'},404);
  try{
   const file=new URL('.'+(path==='/'?'/index.html':path),root);if(!file.href.startsWith(root.href))return r.abort();
   return r.fulfill({body:await readFile(file),contentType:types[extname(file.pathname)]||'application/octet-stream'});
  }catch{return r.fulfill({status:404});}
 });
 await p.goto(main+'/#/detail?id='+product.id);
 await p.getByRole('button',{name:'სატესტო გადახდა',exact:true}).click();
 await p.getByLabel('მიწოდების ქალაქი',{exact:true}).selectOption('GE|თბილისი');
 await p.getByText(/კურიერი · .*7.50 · 2–3 დღე/).waitFor();
 await p.getByText('₾50.00',{exact:true}).last().waitFor();
 assert.equal(quotes.at(-1)?.city,'თბილისი');
 assert.equal(starts.length,0);
 await p.getByRole('button',{name:'გაგრძელება Stripe-ზე',exact:true}).click();
 await p.getByRole('heading',{name:'Stripe Test Checkout fixture'}).waitFor();
 await p.goto(main+'/#/checkout-card?testCanceled=1');
 await p.getByRole('heading',{name:'განაგრძე დაწყებული გადახდა'}).waitFor();
 await p.getByRole('button',{name:'იგივე გადახდის გაგრძელება'}).click();
 await p.getByRole('heading',{name:'Stripe Test Checkout fixture'}).waitFor();
 assert.equal(starts.length,1);assert.deepEqual(starts[0].items,[{productId:product.id,quantity:1,options:[]}]);
 await p.goto(main+'/#/checkout-card?trial='+proof+'&session='+session);
 await p.getByRole('heading',{name:'სატესტო გადახდა წარმატებულია'}).waitFor();
 const saved=await p.evaluate(()=>sessionStorage.getItem('se_trial_selection_v2'));
 assert.equal(saved,null);
 assert.deepEqual(errors,[]);
 console.log('360px public simulation: published tariff preview excluded from amount, resumes same provider session without a duplicate, clears resume on completion.');
}finally{await browser.close();}
