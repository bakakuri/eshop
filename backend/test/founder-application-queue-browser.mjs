import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../public/',import.meta.url),host='https://shop.fixture.invalid';
const html=await readFile(new URL('index.html',root),'utf8');
assert.match(html,/ShopEasyManagementAssets=/,'build with VERCEL_ENV=production first');
const type={js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
const founder={id:'a23a7575-bd12-4ca1-a1b0-0711da974666',name:'Founder',role:'customer',founder:true};
const staff={id:'166b1a76-5ebc-430e-ab66-2e5ad4012429',name:'Staff',assignedRole:'catalog_manager'};
const applicant={id:'9cc9788a-5f01-4ae7-b2a7-a7fe3296cdb9',name:'Applicant',role:'customer'};
const store={id:'1bc98680-dd48-491f-85a4-abd1a7934744',name:'Fixture Store Application',status:'pending',commission_bps:1000,created_at:'2026-01-02T03:04:00Z',updated_at:'2026-01-02T03:04:00Z'};
const category={id:'e3b2cc02-8703-4ad9-aabc-002c34e00514',parentId:'root',storeName:'Approved Boutique',segments:['Category only fixture'],brand:'',status:'pending',createdAt:'2026-01-02T03:04:00Z'};
const brand={id:'257b2ecb-ad26-482f-a36b-c279dcc162c8',parentId:'root',storeName:'Approved Boutique',segments:[],brand:'Brand Only Fixture',status:'pending',createdAt:'2026-01-02T03:04:00Z'};
const reason='დაწვრილებითი ინფორმაცია დაამატეთ <img src=nope>';
const errors=[],requests=[],changes=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium', args:['--no-sandbox']});
async function open(hash,session){
 const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'}),page=await context.newPage();
 page.on('pageerror',err=>errors.push(err.message));
 page.on('dialog',d=>d.accept());
 await page.route(host+'/**',async route=>{
  const request=route.request(),url=new URL(request.url()),p=url.pathname,q=url.searchParams;
  requests.push(p);
  const json=(data,status=200)=>route.fulfill({status,json:data});
  if(p==='/')return route.fulfill({contentType:'text/html',body:html});
  if(p==='/data.json')return json({products:[],categories:[],localBackend:true,version:'fixture'});
  if(p==='/api/v1/auth/me')return session?json({user:session}):json({error:'not_authenticated'},401);
  if(p==='/api/v1/auth/logout')return json({ok:true});
  if(p==='/api/v1/account/commerce')return json({cart:[],wishlist:[]});
  if(p==='/api/v1/account/orders')return json({orders:[]});
  if(p==='/api/v1/banners')return json({banners:[]});
  if(p==='/api/v1/seller/status')return json({store:{...store,rejectionReason:store.rejection_reason}});
  if(p.startsWith('/api/v1/admin/')&&!session?.founder)return json({error:'founder_required'},403);
  if(p==='/api/v1/admin/store-applications/count')return json({pending:Number(store.status==='pending')});
  if(p==='/api/v1/admin/store-applications'){
   if(request.method()==='POST'){
    const body=request.postDataJSON();changes.push(body);
    if(body.id!==store.id||body.userId!==founder.id||!body.rejectionReason)return json({error:'invalid_seller_review'},400);
    Object.assign(store,{status:body.status,rejection_reason:body.rejectionReason,updated_at:'2026-01-02T03:05:00Z'});
   }
   const filter=q.get('status')||'all';
   const counts={all:1,pending:0,approved:0,rejected:0,suspended:0}; counts[store.status]=1;
   return json({applications:filter==='all'||filter===store.status?[store]:[],counts,total:counts[filter],...(request.method()==='POST'?{application:store}:{})});
  }
  if(p.endsWith('/taxonomy-requests')){
   if(request.method()==='POST'){
    const body=request.postDataJSON();changes.push(body);
    const item=[category,brand].find(x=>x.id===body.id);
    if(!item||!body.note)return json({error:'invalid_taxonomy_request'},400);
    Object.assign(item,{status:body.status,reviewNote:body.note});
   }
   const filter=q.get('queueStatus')||'all',kind=q.get('queueKind')||'all';
   const all=[category,brand];
   const rows=all.filter(x=>(filter==='all'||x.status===filter)&&(kind==='all'||kind==='category'&&x.segments.length||kind==='brand'&&x.brand));
   return json({requests:rows,total:rows.length,pending:all.filter(x=>x.status==='pending').length,categories:[{id:'root',name:'Root fixture'}],brands:[]});
  }
  if(p.startsWith('/api/'))return json({error:'fixture_only'},404);
  if(!/^\/[A-Za-z0-9._/-]+$/.test(p)||p.includes('..'))return route.abort();
  try{return route.fulfill({contentType:type[p.split('.').at(-1)]||'application/octet-stream',body:await readFile(new URL(p.slice(1),root))});}catch{return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/'+hash);
 await page.waitForFunction(()=>window.ShopEasyAccountLoading===false);
 return {page,context};
}
try{
 let {page,context}=await open('admin-requests',founder);
 await page.getByRole('heading',{name:'Fixture Store Application'}).waitFor();
 await page.getByText('Brand Only Fixture',{exact:false}).first().waitFor();
 await page.getByRole('heading',{name:/Category only fixture/}).waitFor();
 assert.equal(await page.locator('.se-unified-queue-section').count(),2);
 assert.ok(await page.locator('.se-unified-queue').evaluate(e=>e.scrollWidth<=e.clientWidth));
 await page.getByRole('button',{name:'ბრენდები',exact:true}).click();
 await page.getByText('Brand Only Fixture',{exact:false}).first().waitFor();
 assert.equal(await page.getByRole('heading',{name:/Category only fixture/}).count(),0);
 assert.equal(await page.getByRole('heading',{name:'Fixture Store Application'}).count(),0);
 await page.getByRole('button',{name:'განხილვა',exact:true}).click();
 await page.getByRole('button',{name:'უარყოფა',exact:true}).click();
 assert.equal(changes.length,0);
 await page.getByLabel(/გადაწყვეტილების კომენტარი/).fill(reason);
 await page.getByRole('button',{name:'უარყოფა',exact:true}).click();
 await page.getByText('გადაწყვეტილება შენახულია.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'უარყოფილი',exact:true}).click();
 await page.getByText(reason,{exact:false}).waitFor();
 assert.equal(await page.locator('.se-unified-queue img[src=nope]').count(),0);
 await page.getByRole('button',{name:'ყველა სახეობა',exact:true}).click();
 await page.getByRole('button',{name:'განსახილველი',exact:true}).click();
 await page.getByRole('heading',{name:'Fixture Store Application'}).waitFor();
 await page.locator('.se-store-card').getByRole('button',{name:'უარყოფა',exact:true}).click();
 await page.getByLabel(/უარის მიზეზი/).fill(reason);
 await page.getByRole('button',{name:'დადასტურება',exact:true}).click();
 await page.getByText('განაცხადი უარყოფილია.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'უარყოფილი',exact:true}).click();
 await page.locator('.se-store-card').getByText(reason,{exact:false}).waitFor();
 assert.equal(await page.locator('.se-unified-queue img[src=nope]').count(),0);
 await context.close();

 ({page,context}=await open('store-application',applicant));
 await page.getByRole('heading',{name:'უარის მიზეზი',exact:true}).waitFor();
 await page.getByText(reason,{exact:true}).waitFor();
 assert.equal(await page.locator('img[src=nope]').count(),0);
 await context.close();

 requests.length=0;
 ({page,context}=await open('admin-requests',staff));
 await page.getByRole('heading',{name:'წვდომა შეზღუდულია',exact:true}).waitFor();
 assert.equal(requests.filter(p=>p.endsWith('taxonomy-requests')||p.includes('store-applications')).length,0);
 assert.deepEqual(errors,[]);
 console.log('360px founder queue: combined lists, kind/status filters, both real UI review flows, rejection reason rendering/escaping and founder boundary.');
}finally{await browser.close();}
