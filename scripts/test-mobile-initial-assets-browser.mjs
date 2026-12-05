import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||process.env.PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../public/',import.meta.url),host='https://route-assets.invalid';
const store='11111111-1111-4111-8111-111111111111';
const category={id:'electronics',root_id:'electronics',parent_id:null,title:'ელექტრონიკა',image:'brand-bags.png',enabled:true,position:0};
const product={id:'asset-fixture',title:'Asset fixture phone',category:'electronics',categoryId:'electronics',status:'active',stock:4,price:50,oldPrice:70,currency:'GEL',brand:'Fixture',sellerId:store,image:'brand-bags.png'};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const detailFiles=['/product-detail.css','/product-guides.js','/product-guides.css','/city-delivery-ui.js','/storefront-community.js','/storefront-community.css'];
const inactiveFiles=[...detailFiles,'/purchase-fulfillment-ui.js','/purchase-fulfillment.css','/review-complaints-ui.js','/review-complaints.css','/demo-cart-refresh.css'];
async function scenario(route,click){
 const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce',serviceWorkers:'block'});
 const page=await context.newPage(),requested=new Map(),errors=[];
 try{
  page.setDefaultTimeout(7500);
  page.on('pageerror',err=>errors.push(err.message));
  await page.route(host+'/**',async request=>{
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
  await page.goto(host+'/#/'+route);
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
 console.log('PASS cold detail and cart routes use the required assets without loading unrelated modules.');
}finally{await browser.close();}
