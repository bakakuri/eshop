import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../public/',import.meta.url),host='https://shop.fixture.invalid';
const html=await readFile(new URL('index.html',root),'utf8');
assert.match(html,/ShopEasyManagementAssets=/,'build with VERCEL_ENV=production first');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'}),errors=[],requests=[];
const id='transport-fixture',storeId='a23a7575-bd12-4ca1-a1b0-0711da974666';
const category={id:'fashion',root_id:'fashion',parent_id:null,title:'ტანსაცმელი',enabled:true,position:0,image:'brand-bags.png'};
const product={id,title:'Shipping test',name:'Shipping test',price:99,oldPrice:99,stock:5,sellerId:storeId,currency:'GEL',category:'fashion',categoryId:'fashion',image:'brand-bags.png',images:['brand-bags.png']};
const types={js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
let unblock;
const held=new Promise(resolve=>unblock=resolve);
page.on('pageerror',err=>errors.push(err.message));
await page.route(host+'/**',async route=>{
 const req=route.request(),u=new URL(req.url()),p=u.pathname;
 const json=(data,status=200)=>route.fulfill({status,json:data});
 if(p==='/')return route.fulfill({contentType:'text/html',body:html});
 if(p==='/data.json')return json({products:[product,{...product,id:'delivery-not-set'}],categories:[category],localBackend:true,version:'fixture',currency:'GEL'});
 if(p==='/api/v1/banners')return json({banners:[]});
 if(p==='/api/v1/marketplace/delivery-cities'){
  assert.equal(req.method(),'GET');
  return json({cities:u.searchParams.get('productId')===id?[{city:'თბილისი',country:'GE'},{city:'ბათუმი',country:'GE'}]:[]});
 }
 if(p==='/api/v1/marketplace/delivery-quote'){
  assert.equal(req.method(),'GET');
  const city=u.searchParams.get('city');requests.push(city);
  if(city==='თბილისი')await held;
  return json({status:'available',options:[city==='ბათუმი'?{method:'courier',currency:'GEL',fee:7.25,minDays:2,maxDays:4}:{method:'post',currency:'GEL',fee:1,minDays:1,maxDays:1}]});
 }
 if(p.startsWith('/api/'))return json({error:'fixture_only'},401);
 if(!/^\/[A-Za-z0-9._/-]+$/.test(p)||p.includes('..'))return route.abort();
 try{return route.fulfill({contentType:types[p.split('.').at(-1)]||'application/octet-stream',body:await readFile(new URL(p.slice(1),root))});}catch{return route.fulfill({status:404});}
});
try{
 await page.goto(host+'/#/detail?id='+id);
 const select=page.getByLabel('მიწოდების ქალაქი');
 await page.getByRole('option',{name:'ბათუმი'}).waitFor({state:'attached'});
 assert.equal(await page.locator('.ref-detail-cost + [data-city-quote]').count(),1);
 await select.selectOption('GE / თბილისი');
 await page.getByText('ტარიფი მოწმდება…').waitFor();
 await select.selectOption('GE / ბათუმი');
 const status=page.locator('[data-city-result]');
 await status.getByText(/7.25/).waitFor();unblock();
 assert.match(await status.textContent(),/2–4 დღე/);
 assert.equal(await page.getByText(/ფოსტა ·/).count(),0);
 assert.deepEqual(requests,['თბილისი','ბათუმი']);
 await page.evaluate(()=>location.hash='/detail?id=delivery-not-set');
 await page.getByText('გამყიდველს ამ პროდუქტისთვის ქალაქის ტარიფი არ აქვს მითითებული.',{exact:false}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('360px live bundle fixture: cities near the price, currency and ETA, stale quote ignored, no-rate fallback.');
}finally{unblock();await browser.close();}
