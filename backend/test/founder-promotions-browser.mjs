import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=resolve('public'),host='https://test.shop.dev';
const id='22222222-2222-4222-8222-222222222222',offer='33333333-3333-4333-8333-333333333333',
 actor='11111111-1111-4111-8111-111111111111';
const product={id:'fixture-gift',title:'Fixture gift',currency:'GEL',price:99.95,image:'brand-bags.png'};
const data={banners:[{id,title:'Fixture banner'}],offers:[{id:offer,title:'Fixture seller offer'}],products:[product],campaigns:[],collections:[]};
let found=true,browser,seen=[];
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(7500);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route(host+'/**',async route=>{
  const request=route.request(),u=new URL(request.url()),path=u.pathname;
  if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'promos-fixture',products:[],categories:[]}});
  if(path==='/api/v1/auth/me')return route.fulfill({json:{user:found?{id:actor,role:'admin',founder:true,name:'Founder'}:{id:actor,role:'customer',name:'Buyer'}}});
  if(path==='/api/v1/admin/promotions'){
   if(!found)return route.fulfill({status:403,json:{error:'forbidden'}});
   if(request.method()==='POST'){
    const b=request.postDataJSON();seen.push(b);
    if(b.action==='campaign-save')data.campaigns=[{...b,offer:b.target,status:'scheduled'}];
    if(b.action==='collection-save')data.collections=[b];
   }
   return route.fulfill({json:data});
  }
  if(path==='/api/v1/collections'&&u.searchParams.get('slug')==='gifts-under-100'){
   return route.fulfill({json:{collection:{...data.collections[0],products:[product]}}});
  }
  if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+'/'))return route.abort();
  const contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
  try{return route.fulfill({body:await readFile(file),contentType});}catch{return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/admin-promotions');
 await page.getByRole('heading',{name:'აქციების კალენდარი'}).waitFor();
 const calendar=page.locator('[data-promo-calendar]');
 await calendar.getByLabel('შიდა დასახელება').fill('Unified date fixture');
 await calendar.getByLabel('ბანერი',{exact:true}).selectOption(id);
 await calendar.getByLabel('დაკავშირებული პროდუქტი ან მაღაზიის შეთავაზება').selectOption({label:'Fixture seller offer'});
 await calendar.getByLabel('ჩართვის დრო').fill('2040-01-03T10:00');
 await calendar.getByLabel('დასრულების დრო').fill('2040-01-03T18:00');
 await calendar.getByRole('button',{name:'კამპანიის დაგეგმვა'}).click();
 await page.getByText('Unified date fixture',{exact:true}).waitFor();
 assert.equal(seen[0].startsAt,'2040-01-03T06:00:00.000Z');
 assert.equal(seen[0].endsAt,'2040-01-03T14:00:00.000Z');
 assert.equal(seen[0].kind,'seller');
 assert.equal(seen[0].target,offer);
 const collections=page.locator('[data-promo-collection]');
 await collections.locator('input[name=slug]').fill('gifts-under-100');
 await collections.getByLabel('სათაური',{exact:true}).fill('Gifts under 100');
 await collections.getByLabel('აღწერა').fill('<literal>');
 await collections.getByLabel('ვალუტა ფასის ფილტრისთვის').selectOption('GEL');
 await collections.getByLabel('მაქსიმალური ფასი').fill('100');
 await collections.getByLabel('Fixture gift',{exact:false}).check();
 await collections.getByLabel('საჯაროდ გამოქვეყნება').check();
 await collections.getByRole('button',{name:'კოლექციის შენახვა'}).click();
 await page.getByRole('link',{name:'გახსნა'}).click();
 await page.getByRole('heading',{name:'Gifts under 100'}).waitFor();
 await page.getByText('<literal>',{exact:true}).waitFor();
 assert.equal(await page.getByRole('link',{name:/Fixture gift/}).getAttribute('href'),'#/detail?id=fixture-gift');
 assert.equal(seen[1].maxMinor,10000);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 found=false;await page.goto(host+'/#/admin-promotions');await page.reload();
 await page.getByRole('heading',{name:'წვდომა შეზღუდულია'}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('360px founder synchronized calendar and reusable curated collection link, requested currency and price, public card and role denial PASS');
}finally{await browser?.close();}
