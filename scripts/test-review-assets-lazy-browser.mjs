import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=new URL('../public/',import.meta.url), origin='https://review-assets.qa';
const actor='11111111-1111-4111-8111-111111111111', reviewId='22222222-2222-4222-8222-222222222222';
const p={id:'fixture-keyboard',title:'Fixture keyboard',category:'keyboard',categoryId:'keyboard',images:['brand-bags.png'],image:'brand-bags.png',price:89,stock:10,currency:'GEL',status:'active'};
const categories=[{id:'keyboard',root_id:'keyboard',parent_id:null,title:'კლავიატურები',enabled:true}];
const focusedAssets=['/review-votes-ui.js','/review-votes.css'].sort();
const retiredAssets=['/demo-product-reviews.css','/demo-product-reviews.js'];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
async function fixture(signedIn){
 const page=await browser.newPage({viewport:{width:390,height:820},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'}), assets=[];
 page.setDefaultTimeout(7500);
 page.on('pageerror',error=>errors.push(error.message));
 await page.route(origin+'/**',async route=>{
  const u=new URL(route.request().url()),path=u.pathname;
  if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'review-assets',products:[p],categories}});
  if(path==='/api/v1/categories')return route.fulfill({json:{categories}});
  if(path==='/api/v1/auth/me')return route.fulfill(signedIn?{json:{user:{id:actor,role:'customer',name:'QA Buyer'}}}:{status:401,json:{error:'unauthorized'}});
  if(path==='/api/v1/account/commerce')return route.fulfill({json:{cart:{},wishes:[]}});
  if(path==='/api/v1/storefront/engagement'){
   if(u.searchParams.get('view')==='review-votes')return route.fulfill({json:{votes:[{reviewId,up:2,down:1,mine:null}]}});
   return route.fulfill({json:{total:1,rating:4,reviews:[{id:reviewId,rating:4,text:'Sample review',createdAt:'2026-12-01'}]}});
  }
  if(path==='/api/v1/account/demo-product-reviews')errors.push('Private simulation review fetched by public storefront');
  if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
  if(focusedAssets.includes(path)||retiredAssets.includes(path))assets.push(path);
  const asset=path==='/'?'index.html':path.slice(1);
  try{
   return await route.fulfill({body:await readFile(new URL(asset,root)),contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2'}[extname(asset)]||'application/octet-stream'});
  }catch(error){if(error.code!=='ENOENT')errors.push(error.message);return route.fulfill({status:404});}
 });
 return {page,assets};
}
try{
 const guest=await fixture(false);
 await guest.page.goto(origin+'/#/home',{waitUntil:'networkidle'});
 assert.deepEqual(guest.assets,[]);
 await guest.page.evaluate(id=>location.hash='/detail?id='+id,p.id);
 await guest.page.getByText('Sample review',{exact:true}).waitFor();
 await guest.page.locator('.se-review-vote-static[data-vote-choice=up]').waitFor();
 assert.equal(await guest.page.locator('#se-demo-product-review').count(),0);
 assert.deepEqual(guest.assets.sort(),focusedAssets);
 await guest.page.close();

 const buyer=await fixture(true);
 await buyer.page.goto(origin+'/#/reviews?id='+p.id+'&demoReview=1');
 await buyer.page.getByText('Sample review',{exact:true}).waitFor();
 assert.equal(await buyer.page.locator('#se-demo-product-review').count(),0,'legacy deep link cannot open simulated feedback on the public store');
 await buyer.page.locator('button[data-vote-choice=up]').waitFor();
 assert.deepEqual(buyer.assets.sort(),focusedAssets);
 await buyer.page.evaluate(id=>location.hash='/detail?id='+id,p.id);
 await buyer.page.locator('button[data-vote-choice=down]').waitFor();
 assert.deepEqual(buyer.assets.sort(),focusedAssets,'no repeated asset download during navigation');
 await buyer.page.close();
 assert.deepEqual(errors,[]);
 console.log('PASS production review assets: excluded from mobile Home; vote controls on detail; retired simulator absent even on legacy links; shared assets loaded once.');
}finally{await browser.close();}
