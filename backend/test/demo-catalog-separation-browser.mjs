import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../public/',import.meta.url),host='https://demo-catalog.invalid';
const store='11111111-1111-4111-8111-111111111111';
const category={id:'electronics',root_id:'electronics',parent_id:null,title:'ელექტრონიკა',image:'brand-bags.png',enabled:true,position:0};
const item=(id,title,extras={})=>({id,title,category:'electronics',categoryId:'electronics',status:'active',stock:4,price:50,oldPrice:70,currency:'GEL',brand:'Fixture',sellerId:store,image:'brand-bags.png',...extras});
const normal=item('normal','Fixture retail product');
const tagged=item('tagged','Fixture batch product',{testBatch:'qa-batch'});
const branded=item('labelled','[სატესტო] Fixture label product');
const starter=item('starter','Fixture starter sample',{testBatch:'catalog-starter-v1',catalogStarter:true});
const catalog=[normal,tagged,branded,starter];
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:320,height:740},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
const artRequests=[];page.on('request',r=>{if(new URL(r.url()).pathname.includes('/workspace-'))artRequests.push(r.url());});
try{
 page.on('pageerror',err=>errors.push(err.message));
 page.setDefaultTimeout(7500);
 await page.route(host+'/**',async request=>{
  const url=new URL(request.request().url()),path=url.pathname,json=data=>request.fulfill({json:data});
  if(path==='/data.json')return json({localBackend:true,version:'test',currency:'GEL',products:catalog,categories:[category]});
  if(path==='/api/v1/categories')return json({categories:[category]});
  if(path==='/api/v1/marketplace/stores/'+store)return json({store:{id:store,name:'Fixture store',description:'Fixture'},products:catalog});
  if(path.startsWith('/api/'))return request.fulfill({status:404,json:{error:'fixture_only'}});
  try{
   const file=new URL('.'+(path==='/'?'/index.html':path),root);
   if(!file.href.startsWith(root.href))return request.abort();
   let data=await readFile(file);
   return request.fulfill({body:data,contentType:types[extname(path==='/'?'index.html':path)]||'application/octet-stream'});
  }catch{return request.fulfill({status:404});}
 });
 const go=async path=>page.evaluate(hash=>location.hash='#/'+hash,path);
 const cards=()=>page.locator('main article.se-luxe-card');
 const publicOnly=async()=>{
  await cards().filter({hasText:normal.title}).waitFor();
  assert.deepEqual(await cards().locator('h3').allTextContents(),[normal.title]);
 };
 await page.goto(host+'/#/home');
 await publicOnly();
 assert.equal(await page.locator('.se-public-demo-label').count(),0);
 assert.equal(await page.locator('main.ref-home .se-demo-catalog-note').count(),0);
 assert.equal(await page.getByRole('link',{name:'სატესტო კატალოგის ნახვა'}).count(),0);
 assert.equal(await page.locator('.ref-header').evaluate(e=>e.scrollWidth<=e.clientWidth),true);
 await page.locator('#seHomeSearch').fill('Fixture');
 await page.locator('#seHomeSearchResults article').filter({hasText:normal.title}).waitFor();
 assert.deepEqual((await page.locator('#seHomeSearchResults article h3').allTextContents()).sort(),[normal.title]);
 await go('results?q=Fixture');
 await page.locator('main.ref-results').waitFor();
 await publicOnly();
 await go('browse-category?cat=electronics');
 await publicOnly();
 await go('banner-products?type=offers');
 await publicOnly();
 assert.deepEqual(artRequests,[],'management artwork does not load on the main shopping pages');
 await go('marketplace-store?id='+store);
 await page.getByText(normal.title,{exact:true}).waitFor();
 assert.equal(await page.locator('.se-demo-shop-fold').count(),0);
 assert.equal(await page.getByText(tagged.title,{exact:true}).count(),0);
 const showcase=page.locator('.se-market-showroom');
 assert.equal(await showcase.getByRole('heading',{name:'Fixture store',exact:true}).count(),1);
 assert.equal(await showcase.getByText('დამტკიცებული მაღაზია',{exact:true}).count(),1);
 await page.waitForFunction(()=>document.querySelector('.se-market-showroom .se-command-hero-image')?.naturalWidth===384);
 assert.equal(await showcase.locator('.se-market-product').count(),1);
 assert.equal(await showcase.locator('.se-market-product-photo img').evaluate(el=>getComputedStyle(el).objectFit),'contain');
 assert.equal(await showcase.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 if(process.env.ESHOP_VISUAL_QA)await page.screenshot({path:process.env.ESHOP_VISUAL_QA+'/showroom-320.png'});
 await showcase.getByRole('link',{name:/Fixture retail product/}).click();
 await page.getByRole('heading',{name:normal.title,exact:true}).waitFor();

 await go('detail?id='+starter.id);
 await page.locator('main .ref-empty').waitFor();
 assert.equal(await page.locator('[data-act="purchase-chat-open"]:enabled').count(),0);
 assert.deepEqual(errors,[]);
 console.log('320px: home, inline/results search, category, offers and store separate test catalog without breaking product links');
}finally{await browser.close();}
