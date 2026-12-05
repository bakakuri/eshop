import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {gzipSync} from 'node:zlib';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||process.env.PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../public/',import.meta.url),host='https://route-assets.invalid';
const store='11111111-1111-4111-8111-111111111111';
const category={id:'electronics',root_id:'electronics',parent_id:null,title:'ელექტრონიკა',image:'brand-bags.png',enabled:true,position:0};
const product={id:'asset-fixture',title:'Asset fixture phone',category:'electronics',categoryId:'electronics',status:'active',stock:4,price:50,oldPrice:70,currency:'GEL',brand:'Fixture',sellerId:store,image:'brand-bags.png'};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const detailFiles=['/product-detail.css','/product-guides.js','/product-guides.css','/city-delivery-ui.js','/storefront-community.js','/storefront-community.css'];
const mainHost='https://eshop-five-puce.vercel.app',sandboxEndpoint='https://easyshop-stripe-sandbox.vercel.app/api/v1/storefront/test-payment';
const mainDeferred=['/checkout-flow.js','/checkout-flow.css','/seller-trust-ui.js','/seller-trust.css','/seller-order-pause-ui.js','/demo-order-notices.js','/demo-order-notices.css'];
const inactiveFiles=[...detailFiles,'/purchase-fulfillment-ui.js','/purchase-fulfillment.css','/review-complaints-ui.js','/review-complaints.css','/demo-cart-refresh.css'];
async function scenario(route,click,{origin=host,width=360}={}){
 const context=await browser.newContext({viewport:{width,height:800},isMobile:width===360,hasTouch:width===360,reducedMotion:'reduce',serviceWorkers:'block'});
 const page=await context.newPage(),requested=new Map(),errors=[];
 try{
  page.setDefaultTimeout(7500);
  page.on('pageerror',err=>errors.push(err.message));
  if(origin===mainHost)await page.clock.setFixedTime(new Date('2026-12-05T11:26:00Z'));
  await page.route(origin+'/**',async request=>{
   const path=new URL(request.request().url()).pathname;
   requested.set(path,(requested.get(path)||0)+1);
   const json=data=>request.fulfill({json:data});
   if(path==='/data.json')return json({localBackend:true,version:'test',currency:'GEL',products:[product],categories:[category]});
   if(path==='/api/v1/categories')return json({categories:[category]});
   if(path.startsWith('/api/'))return request.fulfill({status:404,json:{error:'fixture_only'}});
   try{
    const file=new URL('.'+(path==='/'?'/index.html':path),root);
    if(!file.href.startsWith(root.href))return request.abort();
    return request.fulfill({body:await readFile(file),contentType:types[extname(file.pathname)]||'application/octet-stream'});
   }catch{return request.fulfill({status:404});}
  });
  if(origin===mainHost){
   await page.route(sandboxEndpoint,async r=>{
    const cors={'access-control-allow-origin':mainHost,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'Content-Type'};
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
    const body=r.request().postDataJSON();assert.equal(r.request().headers().cookie,undefined);
    assert.deepEqual(Object.keys(body).sort(),['action','items','nonce']);assert.equal(body.action,'start');
    assert.deepEqual(body.items,[{productId:product.id,quantity:1,options:[]}]);
    requested.set('sandbox-request',1);
    return r.fulfill({headers:cors,json:{url:'https://checkout.stripe.com/c/pay/cs_test_abcdefghij123'}});});
   await page.route('https://checkout.stripe.com/**',r=>r.fulfill({body:'<h1>Isolated provider fixture</h1>',contentType:'text/html'}));
  }
  await page.goto(origin+'/#/'+route);
  await click(page,requested);
  assert.deepEqual(errors,[]);
 }finally{await context.close();}
}
async function assertDetail(page,requests){
 await page.locator('main.ref-detail-upgraded').waitFor();
 for(const path of detailFiles)assert.equal(requests.get(path),1,path+' loaded once');
 assert.ok(await page.locator('main [data-se-product-guides]').count(),'product guide hook present in cold render');
 assert.equal(await page.locator('main').evaluate(el=>el.scrollWidth>el.clientWidth),false);
}
try{
 await scenario('home',async(page,requests)=>{
  await page.locator('main article.se-luxe-card').filter({hasText:product.title}).waitFor();
  assert.ok(inactiveFiles.every(file=>!requests.has(file)),'home must not download route-only assets');
  const initial=[...requests].filter(([key])=>/\.(?:js|css)$/.test(key)).length;
  await page.evaluate(id=>{location.hash='#/detail?id='+id;},product.id);
  await assertDetail(page,requests);
  await page.evaluate(()=>{location.hash='#/home';});
  await page.locator('main.ref-home').waitFor();
  await page.evaluate(id=>{location.hash='#/detail?id='+id;},product.id);
  await assertDetail(page,requests);
  console.log('360px home: '+initial+' JS/CSS requests; route modules loaded on demand, once.');
 });
 await scenario('detail?id='+product.id,assertDetail);
 await scenario('cart',async(page,requests)=>{
  await page.locator('main.se-cart-compact').waitFor();
  assert.equal(requests.get('/demo-cart-refresh.css'),1);
  assert.equal(requests.has('/product-guides.js'),false);
 });
 for(const width of [320,360,1280]){
  await scenario('home',async(page,requests)=>{
   await page.locator('main article.se-luxe-card').filter({hasText:product.title}).waitFor();
   const home=page.locator('main.ref-home');await home.waitFor();
   assert.equal(await home.evaluate(el=>el.scrollWidth>el.clientWidth),false);
   assert.ok([...inactiveFiles,...mainDeferred].every(url=>!requests.has(url)),'main home must not request checkout or desk assets');
   const files=[...requests.keys()].filter(path=>/\.(?:js|css)$/.test(path));
   const bytes=(await Promise.all(files.map(async f=>gzipSync(await readFile(new URL('.'+f,root))).length))).reduce((a,b)=>a+b,0);
   assert.ok(files.length<=34,'initial JS/CSS request budget exceeded: '+files.length);
   assert.ok(bytes<390_000,'initial gzip program/style budget exceeded: '+bytes);
   await page.getByRole('button',{name:'დეტალები: '+product.title,exact:true}).click();
   await assertDetail(page,requests);
   const add=page.getByRole('button',{name:'კალათაში დამატება',exact:true});
   const trial=page.getByRole('button',{name:'სატესტო გადახდა',exact:true});
   const [payBox,cartBox]=await Promise.all([trial.boundingBox(),add.boundingBox()]);
   assert.ok(payBox&&cartBox,'both purchase actions visible');
   assert.ok(Math.abs(payBox.y-cartBox.y)<=1,'two actions share the same row at '+width);
   assert.ok(payBox.x+payBox.width<=cartBox.x&&Math.abs(payBox.width-cartBox.width)<=2);
   assert.ok(payBox.height>=44&&cartBox.height>=44);
   assert.equal(await page.getByText('მიწოდება და გამოხმაურება',{exact:true}).count(),0);
   assert.equal(await page.getByText('კითხე გამყიდველს',{exact:true}).count(),0);
   assert.equal(await page.getByRole('navigation',{name:'პროდუქტების შედარება'}).count(),0);
   assert.equal(await page.getByRole('button',{name:/შეფასებები და კომენტარები/}).count(),1);
   await add.click();
   assert.equal(await page.evaluate(()=>Object.values(window.ShopEasyStudio.state.cart)[0]),1);
   const bridge=page.getByRole('button',{name:'სატესტო გადახდა',exact:true});
   await bridge.click();
   await page.getByRole('heading',{name:'შენი არჩევანი',exact:true}).waitFor();
   assert.equal(new URL(page.url()).origin,mainHost);
   await page.getByText(product.title,{exact:true}).waitFor();
   await page.getByRole('button',{name:'გაგრძელება Stripe-ზე',exact:true}).click();
   await page.getByRole('heading',{name:'Isolated provider fixture'}).waitFor();
   assert.equal(requests.get('sandbox-request'),1);
   for(const path of mainDeferred.slice(0,5))assert.equal(requests.get(path),1,path+' loaded once after navigation');
   assert.ok(mainDeferred.slice(5).every(url=>!requests.has(url)),'no order-notices resources during catalog or checkout');
   assert.equal(requests.has('/api/v1/account/stripe-checkout'),false);
   console.log(width+'px main home: '+files.length+' JS/CSS requests and '+bytes+' gzip bytes; detail/cart candidate works and checkout stays isolated.');
  },{origin:mainHost,width});
 }
 await scenario('order-notifications',async(page,requests)=>{
  await page.getByText('შეკვეთების შეტყობინებები პირადია.').waitFor();
  assert.ok(mainDeferred.slice(5).every(url=>requests.get(url)===1),'cold order notifications load their own assets');
  assert.equal(requests.has('/checkout-flow.js'),false);
 },{origin:mainHost});
 console.log('PASS cold detail, cart and order notification routes use required assets without loading unrelated modules.');
}finally{await browser.close();}
