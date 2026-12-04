import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../public/',import.meta.url),host='https://profile.fixture.invalid';
const html=await readFile(new URL('index.html',root),'utf8');
assert.match(html,/ShopEasyManagementAssets=/,'build with VERCEL_ENV=production first');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const mime={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
const actor='aa4a7575-bd12-4ca1-a1b0-0711da974600',store={id:'a23a7575-bd12-4ca1-a1b0-0711da974666',name:'Test Shop',status:'approved'};
const errors=[];
async function open(session,width=360,seller=false){
 const context=await browser.newContext({viewport:{width,height:790},reducedMotion:'reduce'}),page=await context.newPage(),requests=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.route(host+'/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  requests.push(path);
  const json=(data,status=200)=>route.fulfill({status,json:data});
  if(path==='/')return route.fulfill({contentType:'text/html',body:html});
  if(path==='/data.json')return json({products:[],categories:[],localBackend:true,version:'fixture'});
  if(path==='/api/v1/auth/me')return session?json({user:session}):json({error:'not_authenticated'},401);
  if(path==='/api/v1/auth/logout'){session=null;return json({ok:true});}
  if(path==='/api/v1/account/commerce')return json({cart:[],wishlist:[]});
  if(path==='/api/v1/account/orders')return json({orders:[]});
  if(path==='/api/v1/banners')return json({banners:[]});
  if(path==='/api/v1/admin')return json({products:[],categories:[],orders:[],brands:[],sellers:[],media:[],customers:[]});
  if(path==='/api/v1/admin/store-applications/count')return json({pending:2});
  if(path==='/api/v1/admin/taxonomy-requests')return json({requests:[],pending:0});
  if(path==='/api/v1/admin/today')return json({applications:[],reports:[],stalled:[]});
  if(path==='/api/v1/seller/status')return json({store:seller?store:null});
  if(path==='/api/v1/seller/offers')return json({offers:[]});
  if(path.startsWith('/api/'))return json({error:'fixture_only'},404);
  if(!/^\/[A-Za-z0-9._/-]+$/.test(path)||path.includes('..'))return route.abort();
  try{return route.fulfill({contentType:mime[path.split('.').at(-1)]||'application/octet-stream',body:await readFile(new URL(path.slice(1),root))});}catch{return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/profile');
 await page.waitForFunction(()=>window.ShopEasyAccountLoading===false);
 await page.locator('.se-profile-v2').waitFor();
 return {page,context,requests};
}
const founder={id:actor,name:'გიორგი ტესტი',email:'founder@example.invalid',role:'customer',founder:true};
const customer={id:actor,name:'მყიდველი',email:'buyer@example.invalid',role:'customer'};
const manager={...customer,assignedRole:'catalog_manager'};
try{
 let {page,context,requests}=await open(null,320);
 await page.locator('.se-profile-signin').waitFor();
 assert.equal(await page.locator('[data-act=logout],.se-profile-management,[data-sops-profile]').count(),0);
 assert.equal(await page.locator('.se-profile-identity .se-profile-portrait img').evaluate(img=>img.complete&&img.naturalWidth>0),true);
 assert.equal(requests.some(p=>p.startsWith('/api/v1/admin')),false);
 await page.locator('.se-profile-signin').click();
 await page.waitForURL(/#\/login$/);
 await context.close();

 ({page,context,requests}=await open(customer));
 await page.getByText('buyer@example.invalid',{exact:true}).waitFor();
 assert.equal(await page.locator('.se-profile-management').count(),0);
 assert.equal(await page.locator('[data-sops-profile]').count(),1);
 assert.equal(await page.locator('[data-se-compare-count]').textContent(),'0 / 3');
 assert.equal(requests.some(p=>p.startsWith('/api/v1/admin')),false);
 await page.locator('[data-se-a11y=large]').check();
 assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('se-a11y-large')),true);
 await page.reload();
 await page.waitForFunction(()=>window.ShopEasyAccountLoading===false);
 assert.equal(await page.locator('[data-se-a11y=large]').isChecked(),true);
 await page.locator('[data-act="route:edit-profile"]').click();
 await page.getByRole('heading',{name:'პროფილის რედაქტირება'}).waitFor();
 assert.equal(await page.locator('[name=displayName]').inputValue(),customer.name);
 await page.locator('.se-account-toolbar [data-act="route:profile"]').click();
 await page.locator('.se-profile-signout').click();
 await page.locator('.se-profile-signin').waitFor();
 assert.equal(await page.getByText('buyer@example.invalid',{exact:true}).count(),0);
 await context.close();

 ({page,context}=await open({...customer,id:'aa4a7575-bd12-4ca1-a1b0-0711da974603'},390,true));
 await page.locator('[data-act="route:seller-dashboard"]').click();
 await page.getByRole('heading',{name:store.name,exact:true}).waitFor();
 await context.close();

 ({page,context,requests}=await open(manager,390));
 assert.equal(await page.locator('.se-profile-management [data-act="route:admin-dashboard"]').count(),1);
 assert.equal(await page.locator('.se-profile-queues,.se-owner-inbox').count(),0);
 assert.equal(requests.some(p=>p.includes('store-applications/count')),false);
 await context.close();

 ({page,context}=await open(founder,390));
 await page.getByText('დამაარსებელი',{exact:true}).waitFor();
 await page.locator('.se-profile-queues .se-owner-inbox').waitFor();
 await page.locator('.se-profile-queues .se-admin-shortcut').waitFor();
 assert.equal(await page.locator('.se-profile-management [data-act="route:growth-founder"]').count(),1);
 assert.equal(await page.locator('.se-profile-management [data-act="route:product-question-moderation"]').count(),1);
 const overflow=await page.locator('.se-profile-v2').evaluate(x=>x.scrollWidth>x.clientWidth+1);
 assert.equal(overflow,false);
 if(process.env.ESHOP_PROFILE_SCREENSHOT)await page.screenshot({path:process.env.ESHOP_PROFILE_SCREENSHOT});
 await page.locator('[data-act=owner-admin]').click();
 await page.getByRole('heading',{name:'მართვის პანელი',exact:true}).waitFor();
 await context.close();
 assert.deepEqual(errors,[]);
 console.log('PASS guest, buyer, approved seller, catalog staff and founder profiles; account routes, role gates, persistent accessibility and no mobile overflow.');
}finally{await browser.close();}
