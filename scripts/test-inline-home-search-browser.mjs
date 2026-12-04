import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=resolve(fileURLToPath(new URL('../public/',import.meta.url))),host='http://localhost:19194';
const item=(id,title,brand,sku,category='electronics')=>({id,title,name:title,brand,sku,category,status:'active',stock:4,
 price:60,oldPrice:60,currency:'GEL',sellerId:'33333333-3333-4333-8333-333333333333',image:'brand-bags.png',images:['brand-bags.png']});
const keyboard=item('fixture-keyboard','მექანიკური კლავიატურა','Orivexa','KB-729');
const headphone={stockLevel:4,...item('fixture-headphones','უსადენო ყურსასმენი','Nivora','NV-732')};
const hidden=item('hidden-headphones','Nivora ფარული პროდუქტი','Nivora','DRAFT-9','fashion');
const many=Array.from({length:28},(_,idx)=>({...item('fixture-nivora-'+idx,'Nivora ბარათი '+idx,'Nivora','S-'+idx),stockLevel:idx%5,...(idx%5===0?{stock:0}:{})}));
const categories=[
 {id:'electronics',root_id:'electronics',parent_id:null,title:'ელექტრონიკა',image:'brand-bags.png',enabled:true,position:0},
 {id:'fashion',root_id:'fashion',parent_id:null,title:'ტანსაცმელი',image:'brand-bags.png',enabled:false,position:1}
];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
try {
 const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(7500);page.on('pageerror',err=>errors.push(err.message));
 let openPages;const pagesReleased=new Promise(done=>{openPages=done;});
 await page.route(host+'/**',async route=>{
  try{
   const url=new URL(route.request().url()),path=url.pathname;
   if(path==='/data.json'){
    const second=url.searchParams.has('catalogAfter');
    if(second)await pagesReleased;
    return route.fulfill({json:{localBackend:true,version:'inline-search-test',currency:'GEL',categories,
     nextCatalogAfter:second?null:'page-two',products:second?[headphone,hidden,...many]:[keyboard]}});
   }
   if(path==='/api/v1/categories')return route.fulfill({json:{categories}});
   if(path==='/api/v1/auth/me')return route.fulfill({status:401,json:{error:'unauthorized'}});
   if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
   const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+sep))return route.abort();
   const contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
   return route.fulfill({body:await readFile(file),contentType});
  }catch(error){if(error.code!=='ENOENT')errors.push(error.message);return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/home',{waitUntil:'domcontentloaded'});
 const search=page.getByRole('searchbox',{name:'პროდუქტის ძებნა'});
 const results=page.locator('#seHomeSearchResults');
 const cards=results.locator('.ref-product');
 await search.fill('KB-729');
 await search.fill('NV-732');
 assert.equal(await page.evaluate(()=>location.hash),'#/home');
 await results.getByText('პროდუქტები იძებნება…').waitFor();
 assert.equal(await cards.count(),0);
 openPages();
 await results.getByRole('link',{name:'უსადენო ყურსასმენი',exact:true}).waitFor();
 assert.equal(await cards.count(),1);
 assert.equal(await cards.locator('[data-se-compare]').count(),0);
 const type=await cards.first().evaluate(card=>{
  const name=getComputedStyle(card.querySelector('h3')),price=getComputedStyle(card.querySelector('.ref-new-price'));
  return {titleWeight:Number(name.fontWeight),priceWeight:Number(price.fontWeight),priceSize:parseFloat(price.fontSize)};
 });
 assert.deepEqual([type.titleWeight,type.priceWeight],[500,800]);
 assert.ok(type.priceSize>=12&&type.priceSize<15,'mobile price is compact and legible');
 await cards.getByRole('button',{name:/^შეიძინე:/}).waitFor();
 await cards.getByRole('button',{name:'კალათაში',exact:true}).waitFor();
 assert.equal(await cards.locator('.ref-product-price > .se-card-stock').getAttribute('data-stock-level'),'4');
 assert.ok(await cards.locator('.ref-product-price').evaluate(el=>{
  const price=el.querySelector('.ref-new-price').getBoundingClientRect(),pill=el.querySelector('.se-card-stock').getBoundingClientRect();
  return pill.left>=price.right&&pill.top<price.bottom&&pill.bottom>price.top;
 }));
 assert.equal(await search.inputValue(),'NV-732');
 assert.equal(await search.evaluate(x=>x===document.activeElement),true);
 await search.press('Enter');
 assert.equal(await page.evaluate(()=>location.hash),'#/home');
 await results.getByRole('link',{name:'უსადენო ყურსასმენი',exact:true}).click();
 await page.waitForURL(host+'/#/detail?id='+headphone.id);
 await page.goBack();
 await page.waitForURL(host+'/#/home');
 assert.equal(await search.inputValue(),'NV-732');
 await results.locator('.ref-product').first().waitFor();
 await search.fill('Nivora');
 await results.getByText('ნაპოვნია 29 პროდუქტი').waitFor();
 assert.equal(await cards.count(),24);
 await results.getByRole('button',{name:'მეტი პროდუქტის ჩვენება'}).click();
 assert.equal(await cards.count(),29);
 const colors=await cards.locator('.se-card-stock').evaluateAll(nodes=>Object.fromEntries(nodes.map(el=>[el.dataset.stockLevel,getComputedStyle(el).backgroundColor])));
 assert.deepEqual(colors,{'0':'rgb(240, 237, 243)','1':'rgb(255, 232, 238)','2':'rgb(255, 242, 186)','3':'rgb(255, 236, 217)','4':'rgb(225, 244, 232)'});
 await cards.locator('.se-card-stock[data-stock-level="0"]').getByText('ცარიელია',{exact:true}).first().waitFor();
 assert.equal(await cards.locator('.ref-cart-add:disabled').count(),6);
 assert.equal(await results.getByText(hidden.title).count(),0);
 await search.fill('nevermatching-9007');
 await results.getByText('პროდუქტი ვერ მოიძებნა').waitFor();
 await page.getByRole('button',{name:'ძებნის გასუფთავება'}).click();
 assert.equal(await search.inputValue(),'');
 assert.equal(await results.isVisible(),false);
 await page.locator('.se-catalog-feed').waitFor();
 assert.ok(await page.locator('main.ref-home').evaluate(x=>x.scrollWidth<=x.clientWidth));
 await page.goto(host+'/#/search');
 await page.getByRole('searchbox').fill('KB-729');
 await page.getByRole('searchbox').press('Enter');
 await page.waitForURL(host+'/#/results');
 await page.getByText(keyboard.title,{exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('360px home inline search: waits for all catalog pages, typing stays Home, Enter, product/back restore, more, no results, clear, direct search preserved.');
}finally{await browser.close();}
