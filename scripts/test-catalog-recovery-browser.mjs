import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=new URL('../public/',import.meta.url),host='https://catalog-recovery.invalid';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
const category={id:'electronics',root_id:'electronics',parent_id:null,title:'ელექტრონიკა',image:'brand-bags.png',enabled:true,position:0};
const categories=[category];
const product=(id,title,sku)=>({id,title,sku,category:'electronics',categoryId:'electronics',status:'active',stock:4,
 price:60,currency:'GEL',sellerId:'33333333-3333-4333-8333-333333333333',image:'brand-bags.png'});
const first=product('usb-keyboard','კლავიატურა','KB-729'),last=product('gel-headphones','უსადენო ყურსასმენები','NV-732');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
try {
 for(const [route,width,failOnFirst] of [['home',360,false],['detail?id=gel-headphones',320,true],['cart',390,true],['favorites',320,true],['categories',1024,true]]){
  const page=await browser.newPage({viewport:{width,height:800},reducedMotion:'reduce',isMobile:width<600,hasTouch:width<600,serviceWorkers:'block'});
  page.setDefaultTimeout(7500);page.on('pageerror',err=>errors.push(err.message));
  let page1=0,page2=0,navs=0,didFail=false;
  await page.route(host+'/**',async request=>{
   const url=new URL(request.request().url()),path=url.pathname;
   if(path==='/data.json'){
    const second=url.searchParams.has('catalogAfter');
    if(second)page2++;else page1++;
    if(second!==failOnFirst&&!didFail){didFail=true;return request.fulfill({status:503,json:{error:'fixture_offline'}});}
    return request.fulfill({json:{localBackend:true,version:'catalog-recovery',currency:'GEL',categories,
     nextCatalogAfter:second?null:'page-two',products:second?[last]:[first]}});
   }
   if(path==='/')navs++;
   if(path==='/api/v1/categories')return request.fulfill({json:{categories}});
   if(path.startsWith('/api/'))return request.fulfill({status:401,json:{error:'fixture_only'}});
   try{
    const file=new URL('.'+(path==='/'?'/index.html':path),root);
    if(!file.href.startsWith(root.href))return request.abort();
    return request.fulfill({body:await readFile(file),contentType:types[extname(file.pathname)]||'application/octet-stream'});
   }catch{return request.fulfill({status:404});}
  });
  const original=host+'/#/'+route;
  await page.goto(original,{waitUntil:'domcontentloaded'});
  let retry=page.locator('.se-catalog-retry').first();
  if(route==='home'){
   await page.getByRole('searchbox',{name:'პროდუქტის ძებნა'}).fill('NV-732');
   retry=page.locator('#seHomeSearchResults .se-catalog-retry');
  }
  await retry.waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(await page.getByText('პროდუქტი მიუწვდომელია',{exact:true}).count(),0);
  assert.equal(await page.getByRole('heading',{name:'კალათა ცარიელია'}).count(),0);
  if(route==='cart')await page.evaluate(id=>{window.ShopEasyStudio.state.cart[id]=1;window.ShopEasyStudio.save();},last.id);
  await retry.click();
  await page.waitForFunction(()=>window.ShopEasyStudio.state.catalogStatus==='ready');
  assert.equal(page.url(),original);
  assert.deepEqual([page1,page2,navs],[2,failOnFirst?1:2,1]);
  if(route==='home'){
   assert.equal(await page.getByRole('searchbox',{name:'პროდუქტის ძებნა'}).inputValue(),'NV-732');
   await page.locator('#seHomeSearchResults').getByRole('link',{name:last.title}).waitFor();
  }
  if(route.startsWith('detail'))await page.getByRole('heading',{name:last.title,exact:true}).waitFor();
  if(route==='cart')await page.getByRole('heading',{name:last.title,exact:true}).waitFor();
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('Catalog recovery passed 320–1024px: failed first/later request, no document reload, search/detail/cart retained, no false empty states.');
}finally{await browser.close();}
