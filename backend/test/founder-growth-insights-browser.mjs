import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../public/',import.meta.url),host='https://shop.fixture.invalid';
const html=await readFile(new URL('index.html',root),'utf8');
assert.match(html,/ShopEasyManagementAssets=/);
const actor='53a4a9ea-7994-49e3-8651-7dc7cfb4ffba',buyer='691cb2b8-8bfd-4a43-9964-affc6f4a8f4b';
const product={id:'fixture-galaxy',category:'phones',categoryId:'phones',title:'Fixture Galaxy',sku:'qa-galaxy',price:10,currency:'GEL',stock:10,status:'active',image:'brand-bags.png'};
const productCategory={id:'phones',root_id:'phones',parent_id:null,title:'ტელეფონები',enabled:true,position:0,image:'brand-bags.png'};
const row={entryKey:'a00000000000000000005',entity:'access',target:'fixture',operation:'update',actorRole:'admin',actorName:'Test <name>',before:{role:'customer'},after:{role:'catalog_manager'},changedAt:'2026-03-01T10:00:00Z'};
const requests=[],errors=[];
const mime={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 const open=async(isFounder,route)=>{
  const page=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'});page.setDefaultTimeout(11000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.route(host+'/**',async requestRoute=>{
   const req=requestRoute.request(),u=new URL(req.url()),p=u.pathname;
   const body=(d,status=200)=>requestRoute.fulfill({status,json:d});
   try{
    if(p==='/')return requestRoute.fulfill({contentType:'text/html',body:html});
    if(p==='/data.json')return body({products:[product],categories:[productCategory],localBackend:true,version:'fixture'});
    if(p==='/api/v1/categories')return body({categories:[productCategory]});
    if(p==='/api/v1/auth/me')return body({user:{id:isFounder?actor:buyer,name:'Fixture',role:'customer',...(isFounder?{founder:true}:{})}});
    if(p==='/api/v1/account/commerce')return body({cart:{},wishes:[]});
    if(p==='/api/v1/catalog/product-open'){requests.push({product:req.postDataJSON()});return requestRoute.fulfill({status:204});}
    if(p==='/api/v1/admin/growth-insights'){
     requests.push({view:u.searchParams.get('view'),days:u.searchParams.get('days'),kind:u.searchParams.get('kind')});
     if(!isFounder)return body({error:'forbidden'},403);
     return body(u.searchParams.get('view')==='funnel'?{open:8,cart:4,chat:2,confirmed:1,since:'2026-03-01T10:00:00Z'}:{entries:[row]});
    }
    if(p==='/api/v1/admin')return body({products:[{...product,reserved:0}],categories:[productCategory],orders:[],brands:[],sellers:[],media:[],users:[{id:actor}],customers:[]});
    if(p==='/api/v1/admin/store-applications/count')return body({pending:2});
    if(p==='/api/v1/admin/taxonomy-requests')return body({requests:[],pending:1});
    if(p==='/api/v1/admin/today')return body({pendingApplications:2,pendingReports:3,stalledCount:0,stallHours:72,stalled:[]});
    if(p==='/api/v1/admin/catalog-history')return body({entries:[]});
    if(p.startsWith('/api/'))return body({error:'fixture_only'},404);
    if(!/^\/[A-Za-z0-9._/-]+$/.test(p)||p.includes('..'))return requestRoute.abort();
    return requestRoute.fulfill({contentType:mime[p.split('.').at(-1)]||'application/octet-stream',body:await readFile(new URL(p.slice(1),root))});
   }catch(e){if(e.code!=='ENOENT')errors.push(e.message);return requestRoute.fulfill({status:404});}
  });
  await page.goto(host+'/#/'+route);return page;
 };
 const founder=await open(true,'admin-dashboard');
 const hub=founder.locator('main.se-dash');
 await hub.getByRole('heading',{name:'განაცხადები და სწრაფი მოქმედებები'}).waitFor();
 await hub.getByText('შეფერხებული შეკვეთა ვერ მოიძებნა.',{exact:true}).waitFor();
 assert.equal(await hub.locator('.se-dash-metric').count(),4);
 assert.equal(await hub.locator('.se-dash-today-link strong').allTextContents().then(x=>x.join(',')),'2,3');
 assert.equal(await hub.locator('.se-dash-shortcuts [data-act="route:admin-requests?filter=pending"]').count(),1);
 assert.equal(await hub.locator('[data-dash-report]').getAttribute('open'),null);
 assert.ok(await hub.evaluate(x=>x.scrollWidth<=x.clientWidth+1&&x.querySelector('.se-dash-primary').getBoundingClientRect().top<x.querySelector('.se-dash-directory').getBoundingClientRect().top));
 if(process.env.ESHOP_ADMIN_SCREENSHOT)await founder.screenshot({path:process.env.ESHOP_ADMIN_SCREENSHOT});
 await hub.getByText('ანალიტიკა და მიწოდება',{exact:true}).click();
 const funnel=founder.locator('[data-founder-growth=funnel]');
 await funnel.getByRole('heading',{name:'გაყიდვების გზა'}).waitFor();
 await funnel.getByText('50% წინა საფეხურიდან',{exact:true}).first().waitFor();
 assert.equal(await funnel.locator('li').count(),4);
 await funnel.getByRole('combobox').selectOption('7');
 await founder.waitForFunction(()=>document.querySelector('[data-founder-growth=funnel] select')?.value==='7');
 assert.ok(requests.some(r=>r.days==='7')||await founder.waitForResponse(r=>r.url().includes('days=7')));
 await founder.goto(host+'/#/admin-menu');
 await founder.getByRole('heading',{name:'მართვის მენიუ',exact:true}).waitFor();
 assert.equal(await founder.locator('main .se-admin-group').count(),3);
 await founder.goto(host+'/#/admin-dashboard');
 await founder.locator('.se-dash-shortcuts [data-act="local-admin-new-product"]').click();
 await founder.waitForURL(/#\/admin-products$/);
 await founder.locator('#localAdminForm').waitFor();
 await founder.goto(host+'/#/admin-audit');
 const journal=founder.locator('[data-founder-growth=journal]');
 await journal.getByText(/Test <name>/).waitFor();
 assert.equal(await journalist(journal),true);
 await journal.getByRole('combobox').selectOption('access');
 await journal.getByText('კატალოგის მმართველი',{exact:true}).waitFor();
 assert.equal(await founder.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await founder.close();
 const visitor=await open(false,'admin-audit');
 await visitor.getByRole('heading',{name:'წვდომა შეზღუდულია'}).waitFor();await visitor.close();
 const customer=await open(false,'detail?id='+product.id);
 await customer.getByRole('heading',{name:product.title}).waitFor();
 if(!requests.some(r=>r.product?.productId===product.id))await customer.waitForResponse(r=>r.url().includes('/catalog/product-open'));
 assert.equal(requests.filter(r=>r.product?.productId===product.id).length,1);
 assert.deepEqual(errors,[]);
 console.log('360px admin dashboard layout and statistics, modules and add product, founder funnel and journal, restricted access PASS');
}finally{await browser.close();}
async function journalist(j){return (await j.locator('del').textContent())==='მომხმარებელი'&&(await j.locator('ins').textContent())==='კატალოგის მმართველი';}
