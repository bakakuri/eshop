import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../public/',import.meta.url),host='https://shop.fixture.invalid';
const html=await readFile(new URL('index.html',root),'utf8');
assert.match(html,/ShopEasyManagementAssets=/,'build with VERCEL_ENV=production first');
const managed=/^\/(?:local-(?:admin|seller)-ui\.js|seller-(?:catalog\.css|(?:taxonomy|offers)(?:-ui\.js|\.css))|admin-(?:today-history\.js|inbox\.css))$/;
const errors=[],requests=[],methods=[];
const type={js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
const storeId='a23a7575-bd12-4ca1-a1b0-0711da974666';
const actor='aa4a7575-bd12-4ca1-a1b0-0711da974600';
const store={id:storeId,name:'Fixture Seller',status:'approved'};
let session=null,failScript=null,categoryEnabled=false,categoryPosts=0;
const categoryRows=()=>[
 {id:'ready',title:'მზა კატეგორია',parent_id:null,enabled:categoryEnabled},
 {id:'empty',title:'ცარიელი კატეგორია',parent_id:null,enabled:false}
];
const previewToken='a'.repeat(64);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium', args:['--no-sandbox']});
async function open(hash){
 const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'}),page=await context.newPage();
 page.on('pageerror',err=>errors.push(err.message));
 await page.route(host+'/**',async route=>{
  const request=route.request(),p=new URL(request.url()).pathname;
  requests.push(p);methods.push(request.method());
  const json=(data,status=200)=>route.fulfill({status,json:data});
  if(p==='/')return route.fulfill({contentType:'text/html',body:html});
  if(p==='/data.json')return json({products:[],categories:[],localBackend:true,version:'fixture'});
  if(p==='/api/v1/auth/me')return session?json({user:session}):json({error:'not_authenticated'},401);
  if(p==='/api/v1/auth/logout')return json({ok:true});
  if(p==='/api/v1/account/commerce')return json({cart:[],wishlist:[]});
  if(p==='/api/v1/account/orders')return json({orders:[]});
  if(p==='/api/v1/banners')return json({banners:[]});
  if(p==='/api/v1/marketplace/stores')return json({stores:[store]});
  if(p==='/api/v1/seller/status')return json({store});
  if(p==='/api/v1/admin')return json({products:[],categories:categoryRows(),orders:[],brands:[],sellers:[],media:[],customers:[]});
  if(p==='/api/v1/admin/category-readiness'){
   assert.equal(new URL(request.url()).searchParams.get('userId'),actor);
   if(!session?.founder)return json({error:'founder_required'},403);
   const categories=categoryRows().map(x=>({...x,count:x.id==='ready'?1:0,previewToken}));
   if(request.method()==='POST'){
    assert.deepEqual(request.postDataJSON(),{categoryId:'ready',confirm:true,previewToken});
    categoryPosts++;categoryEnabled=true;return json({category:{...categories[0],enabled:true}});
   }
   return json({categories});
  }
  if(p==='/api/v1/admin/store-applications/count')return json({pending:0});
  if(p==='/api/v1/admin/taxonomy-requests'||p==='/api/v1/seller/taxonomy-requests')return json({requests:[],pending:0});
  if(p==='/api/v1/seller/offers')return json({offers:[]});
  if(p==='/api/v1/admin/today')return json({applications:[],reports:[],stalled:[]});
  if(p.startsWith('/api/'))return json({error:'fixture_only'},404);
  if(p===failScript){failScript=null;return route.fulfill({status:503,body:'test failure'});}
  if(!/^\/[A-Za-z0-9._/-]+$/.test(p)||p.includes('..'))return route.abort();
  try{return route.fulfill({contentType:type[p.split('.').at(-1)]||'application/octet-stream',body:await readFile(new URL(p.slice(1),root))});}catch{return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/'+hash);
 await page.waitForFunction(()=>window.ShopEasyAccountLoading===false);
 return {page,context};
}
const routes=(page,route)=>page.evaluate(r=>{location.hash='/'+r;},route);
try{
 let {page,context}=await open('home');
 await page.locator('main h1').waitFor();
 assert.equal(requests.filter(p=>managed.test(p)).length,0);
 assert.equal(requests.filter(p=>p.startsWith('/api/v1/admin')).length,0);
 await routes(page,'admin-subcategories');
 await page.getByRole('heading',{name:'წვდომა შეზღუდულია'}).waitFor();
 assert.equal(requests.filter(p=>managed.test(p)).length,0);
 await routes(page,'seller-products');
 await page.getByRole('button',{name:'შესვლა',exact:true}).waitFor();
 assert.equal(requests.filter(p=>managed.test(p)).length,0);
 await routes(page,'marketplace');
 await page.getByText('Fixture Seller',{exact:true}).waitFor();
 assert.equal(new Set(requests.filter(p=>managed.test(p))).size,9);
 assert.equal(requests.filter(p=>p.startsWith('/api/v1/admin')).length,0);
 await routes(page,'admin-taxonomy-requests');
 await page.getByRole('heading',{name:'წვდომა შეზღუდულია'}).waitFor();
 await context.close();

 requests.length=0;session={id:actor,name:'Buyer',role:'customer'};
 ({page,context}=await open('seller-dashboard'));
 await page.getByRole('heading',{name:'Fixture Seller'}).waitFor();
 assert.equal(await page.locator('.se-seller-dash').count(),1);
 assert.equal(await page.locator('[aria-current=page][data-act="route:profile"]').count(),1);
 assert.equal(requests.filter(p=>p.startsWith('/api/v1/admin')).length,0);
 await context.close();

 requests.length=0;session={id:actor,name:'Founder',role:'customer',founder:true};
 ({page,context}=await open('admin-categories?mode=subcategory'));
 await page.getByRole('heading',{name:'ქვეკატეგორიები',exact:true}).waitFor();
 assert.ok(requests.includes('/api/v1/admin'));
 await routes(page,'admin-categories');
 const empty=page.getByRole('button',{name:'ჩართვა: ცარიელი კატეგორია',exact:true});
 const ready=page.getByRole('button',{name:'ჩართვა: მზა კატეგორია',exact:true});
 await empty.click();
 await page.locator('[data-readiness-inline]').getByText(/მინიმუმ ერთი ყიდვადი პროდუქტი/).waitFor();
 assert.equal(await page.locator('[data-readiness-inline] [data-readiness-action=publish]').count(),0);
 assert.equal(categoryPosts,0);
 await page.locator('[data-readiness-inline]').getByRole('button',{name:'დახურვა',exact:true}).click();
 await ready.click();
 const publish=page.locator('[data-readiness-inline]').getByRole('button',{name:'დაადასტურე ჩართვა',exact:true});
 await publish.waitFor();
 assert.equal(categoryPosts,0);
 await page.locator('[data-readiness-inline]').getByRole('button',{name:'გაუქმება',exact:true}).click();
 await publish.waitFor({state:'detached'});
 assert.equal(categoryPosts,0);
 await ready.click();
 const reload=page.waitForRequest(r=>new URL(r.url()).pathname==='/data.json');
 await publish.click();
 await reload;
 await page.locator('.p4-setting-row').filter({hasText:'მზა კატეგორია'}).getByRole('button',{name:'გამორთვა',exact:true}).waitFor();
 assert.equal(categoryPosts,1);
 await routes(page,'admin-helpdesk');
 await page.getByRole('heading',{name:'მხარდაჭერის მიმართვები'}).waitFor();
 await routes(page,'admin-dashboard');
 await page.getByRole('heading',{name:'მართვის პანელი'}).waitFor();
 assert.ok(await page.locator('[data-founder-today]').count());
 await routes(page,'profile');
 assert.ok(await page.locator('.se-owner-inbox').count()||await page.locator('[data-act=owner-admin]').count());
 await context.close();

 requests.length=0;session={id:actor,name:'Catalog',assignedRole:'catalog_manager'};
 ({page,context}=await open('admin-categories'));
 await page.getByRole('heading',{name:'ძირითადი კატეგორიები'}).waitFor();
 await page.getByText('ცარიელი კატეგორია',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-readiness-entry]').count(),0);
 assert.equal(requests.filter(p=>p.endsWith('/category-readiness')).length,0);
 await routes(page,'admin-customers');
 await page.getByRole('heading',{name:'წვდომა შეზღუდულია'}).waitFor();
 assert.equal(requests.filter(p=>p.includes('store-applications/count')).length,0);
 await context.close();

 requests.length=0;session=null;failScript='/local-seller-ui.js';
 ({page,context}=await open('marketplace'));
 await page.getByRole('button',{name:'ხელახლა ცდა'}).click();
 await page.getByText('Fixture Seller',{exact:true}).waitFor();
 assert.equal(requests.filter(p=>p==='/local-admin-ui.js').length,1);
 assert.equal(requests.filter(p=>p==='/local-seller-ui.js').length,2);
 await context.close();
 assert.deepEqual(errors,[]);
 console.log('Production management lazy load: visitor payload and denial, public marketplace, approved seller deep link, founder taxonomy/helpdesk/badges, catalog role denial, one-file retry; no JS exceptions.');
}finally{await browser.close();}
