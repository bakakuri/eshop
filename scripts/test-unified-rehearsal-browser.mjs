import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=new URL('../public/',import.meta.url),main='https://eshop-five-puce.vercel.app',session='cs_test_ProofFixtureOrder487532';
const storeId='11111111-1111-4111-8111-111111111111',orderId='22222222-2222-4222-8222-222222222222',actor='33333333-3333-4333-8333-333333333333';
const product={id:'rehearsal-fixture',title:'Vitrine fixture phone',category:'electronics',categoryId:'electronics',status:'active',stock:4,price:50,currency:'GEL',brand:'Fixture',sellerId:storeId,image:'brand-bags.png'};
const category={id:product.categoryId,root_id:product.categoryId,parent_id:null,title:'ელექტრონიკა',image:'brand-bags.png',enabled:true,position:0};
const proof='a'.repeat(64), checkout='https://checkout.stripe.com/c/pay/'+session, payment='/api/v1/account/storefront-rehearsal';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];const calls=[];let stage='unfulfilled',paid=false,handoffCode='';
const testCode='AB12CD34EF',expiresAt='2026-12-05T11:36:00Z';
const record=(role,code)=>({id:orderId,storeId,role,stripeMode:'sandbox',rehearsal:true,paymentStatus:'paid',fulfillmentStatus:stage,currency:'GEL',delivery:'courier',
 ...(stage==='shipped'&&role!=='admin'?{handoff:{active:!!handoffCode,expiresAt:handoffCode?expiresAt:null,...(code?{code}:{})}}:{}),
 totalMinor:5000,subtotalMinor:5000,shippingMinor:0,createdAt:'2026-12-05T11:25:00.000Z',items:[{id:product.id,title:product.title,quantity:1,unitMinor:5000,image:'brand-bags.png',selected:[{label:'ფერი',value:'შავი'}]}],events:[{kind:'payment_paid',at:'2026-12-05T11:25:00.000Z'}]});
async function open(role){
 const ctx=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce',isMobile:true,hasTouch:true,serviceWorkers:'block'}),p=await ctx.newPage();
 p.setDefaultTimeout(7500);p.on('pageerror',err=>errors.push(err.message));
 await p.clock.setFixedTime(new Date('2026-12-05T11:26:00Z'));
 await p.addInitScript(()=>{Object.defineProperty(window,'ShopEasyIntegratedTrial',{get:()=>true,set:()=>{}});window.ShopEasyTrialCheckout='fixture-only';});
 await p.route('**/*',async r=>{
  const rr=r.request(),url=new URL(rr.url()),path=url.pathname,json=(data,status=200)=>r.fulfill({status,json:data});
  if(url.href===checkout)return r.fulfill({contentType:'text/html',body:'<h1>Stripe Test Checkout fixture</h1>'});
  if(url.origin!==main)return r.abort();
  if(path==='/data.json')return json({localBackend:true,version:'unified-rehearsal',products:[product],categories:[category]});
  if(path==='/api/v1/auth/me')return role?json({user:{id:actor,role:'customer',founder:role==='admin',name:role,email:role+'@example.invalid'}}):json({error:'unauthorized'},401);
  if(path==='/api/v1/account/commerce')return json({wishes:[],cart:{}});
  if(path==='/api/v1/stripe/mode')return json({mode:'off',rehearsal:true});
  if(path==='/api/v1/seller/status')return json({store:role==='seller'?{id:storeId,name:'Fixture store',status:'approved'}:null});
  if(path===payment){
   const b=rr.postDataJSON();calls.push(b);
   if(role!=='buyer')return json({error:'unauthorized'},401);
   if(b.action==='start')return json({url:checkout});
   if(b.action==='status'){paid=true;return json({state:'paid',amount:5000,orders:[orderId]});}
  }
  if(path==='/api/v1/account/local-commerce'){
   if(rr.method()==='POST'){
    const b=rr.postDataJSON();
    if(role==='seller'&&b.action==='fulfill'&&b.id===orderId){stage=b.status;return json({mode:'demo',order:record(role)});}
    if(role==='buyer'&&b.action==='issue_handoff'&&b.id===orderId&&stage==='shipped'){handoffCode=testCode;return json({mode:'demo',order:record(role,testCode)});}
    if(role==='seller'&&b.action==='verify_handoff'&&b.id===orderId&&b.code===handoffCode){stage='delivered';return json({mode:'demo',order:record(role)});}
    return json({error:'forbidden'},403);
   }
   if(!paid)return json({mode:'demo',orders:[]});
   if(url.searchParams.get('id')===orderId)return json({mode:'demo',order:record(role)});
   return json({mode:'demo',orders:[record(role)]});
  }
  if(path==='/api/v1/account/demo-order-notices')return json({mode:'demo',unreadPayments:paid?1:0,unreadReplies:0,seenThrough:1,
   notices:paid?[{eventId:1,kind:'payment_paid',orderId,role,rehearsal:true,at:'2026-12-05T11:25:00.000Z',read:false}]:[]});
  if(path.startsWith('/api/'))return json({error:'fixture_only'},404);
  try{
   const file=new URL('.'+(path==='/'?'/index.html':path),root);if(!file.href.startsWith(root.href))return r.abort();
   return r.fulfill({body:await readFile(file),contentType:types[extname(file.pathname)]||'application/octet-stream'});
  }catch{return r.fulfill({status:404});}
 });
 return {p,ctx};
}
try{
 const guest=await open(null);
 await guest.p.goto(main+'/#/detail?id='+product.id);
 await guest.p.getByRole('button',{name:'სატესტო გადახდა',exact:true}).click();
 await guest.p.getByRole('heading',{name:'შედი შეკვეთის გასაფორმებლად',exact:true}).waitFor();
 assert.equal(calls.length,0);await guest.ctx.close();
 const buyer=await open('buyer');
 await buyer.p.goto(main+'/#/detail?id='+product.id);
 await buyer.p.getByRole('button',{name:'სატესტო გადახდა',exact:true}).click();
 await buyer.p.getByRole('button',{name:'გაგრძელება Stripe-ზე',exact:true}).click();
 await buyer.p.getByRole('heading',{name:'Stripe Test Checkout fixture'}).waitFor();
 assert.equal(buyer.p.url(),checkout);assert.deepEqual(calls[0].items,[{productId:product.id,quantity:1,options:[]}]);
 await buyer.p.goto(main+'/#/checkout-card?trial='+proof+'&session='+session);
 await buyer.p.getByRole('heading',{name:'სატესტო გადახდა წარმატებულია'}).waitFor();
 await buyer.p.getByRole('link',{name:'ჩემი შეკვეთები',exact:true}).click();
 await buyer.p.getByText(product.title,{exact:true}).waitFor();
 const seller=await open('seller');
 await seller.p.goto(main+'/#/seller-dashboard');
 await seller.p.locator('.se-command-order').getByText(product.title,{exact:true}).waitFor();
 const admin=await open('admin');
 await admin.p.goto(main+'/#/admin-dashboard?area=orders');
 await admin.p.locator('.se-command-row').getByText(product.title,{exact:true}).waitFor();
 for(const x of [seller,admin]){
  await x.p.goto(main+'/#/order-notifications');
  const alert=x.p.getByRole('link',{name:/საცდელი გადახდა დადასტურდა/});
  await alert.waitFor();assert.match(await alert.getAttribute('href'),new RegExp(orderId));
 }
 await seller.p.goto(main+'/#/demo-order?id='+orderId+'&role=seller');
 await seller.p.getByRole('heading',{name:'შეკვეთა მიღებულია',exact:true}).waitFor();
 assert.equal(await seller.p.locator('.se-dco-trial-note').count(),1);
 assert.equal(await seller.p.locator('.se-dco-trial-meta b').textContent(),'№ ES-22222222');
 assert.equal(await seller.p.locator('.se-dco-trial img[src="/assets/img/brand-bags.png"]').count(),0);
 assert.equal(await seller.p.locator('.se-dco-trial').evaluate(x=>x.scrollWidth<=x.clientWidth+1),true);
 await seller.p.getByRole('button',{name:'მომზადების დაწყება',exact:true}).click();
 await seller.p.getByRole('button',{name:'გაგზავნის მონიშვნა',exact:true}).click();
 await seller.p.getByRole('button',{name:'გაგზავნის მონიშვნა',exact:true}).waitFor({state:'detached'});
 assert.equal(stage,'shipped');
 await buyer.p.goto(main+'/#/demo-order?id='+orderId+'&role=buyer');
 await buyer.p.getByRole('button',{name:'ერთჯერადი კოდის მიღება',exact:true}).click();
 await buyer.p.getByText(testCode,{exact:true}).waitFor();
 assert.equal(await buyer.p.getByRole('button',{name:'კოდის კოპირება',exact:true}).count(),1);
 assert.equal(await seller.p.getByText(testCode,{exact:true}).count(),0);
 await seller.p.getByLabel('მყიდველის ერთჯერადი კოდი',{exact:true}).fill(testCode.toLowerCase());
 await seller.p.getByRole('button',{name:'კოდით დადასტურება',exact:true}).click();
 await seller.p.getByRole('heading',{name:'მიღება დადასტურებულია',exact:true}).waitFor();
 assert.equal(stage,'delivered');
 await buyer.p.getByRole('button',{name:'განახლება',exact:true}).click();
 await buyer.p.getByRole('heading',{name:'მიღება დადასტურებულია',exact:true}).waitFor();
 assert.equal(await buyer.p.getByText(testCode,{exact:true}).count(),0);
 await buyer.ctx.close();await seller.ctx.close();await admin.ctx.close();
 assert.deepEqual(errors,[]);
 console.log('360px main site: signed-in checkout, verified return, same buyer/store/founder order, inbox, preparation, shipping and receipt.');
}finally{await browser.close();}
