import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin='https://stripe-admin.test';
const scripts=['local-admin-ui.js','business-tools-ui.js','admin-today-history.js'];
const makePage=()=>`<!doctype html><html lang="ka"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body><div id="app"></div><script>
window.ShopEasyPublicStore=true;
window.ShopEasyCloudBackend=true;
window.ShopEasyLocalBackend=true;
window.ShopEasyStripeOrdersOnly=true;
const state={localUserId:'founder-fixture',publicFounder:true,localRole:'admin',page:'admin-dashboard'};
const safe=v=>String(v??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'})[k]);
function render(){state.page=location.hash.replace(/^#\\/?/,'').split('?')[0];document.getElementById('app').innerHTML=api.views[state.page]?.()||'';}
const api=window.ShopEasyStudio={state,safe,pound:(value,c)=>String(value)+' '+c,views:{},render,referenceCompactHeading:t=>'<h1>'+safe(t)+'</h1>'};
window.addEventListener('hashchange',render);
document.addEventListener('click',e=>{const b=e.target.closest('[data-act^="route:"]');if(b)location.hash='/'+b.dataset.act.slice(6);});
window.setAdminTestMode=(sandbox,founder)=>{window.ShopEasyStripeSandbox=sandbox;state.publicFounder=founder;state.localRole=founder?'admin':'customer';render();};
</script>${scripts.map(name=>'<script src="/'+name+'"></script>').join('')}<script>render();</script></body></html>`;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'});
 page.setDefaultTimeout(7500);
 const errors=[];
 let mutations=0;
 page.on('pageerror',err=>errors.push(err.message));
 await page.route(origin+'/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:makePage()});
  if(scripts.includes(path.slice(1)))return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('..'+path,import.meta.url))});
  if(path==='/api/v1/admin'){
   if(req.method()==='POST')mutations++;
   return route.fulfill({json:{products:[],users:[],categories:[],sellers:[],orders:[{id:'legacy_fixture',email:'buyer@example.com',total_pence:100,currency:'GEL',status:'processing'}]}});
  }
  if(path==='/api/v1/admin/today')return route.fulfill({json:{pendingApplications:1,pendingReports:1,stalledCount:1,stallHours:24,
   stalled:[{id:'legacy-chat-fixture',kind:'chat',stage:'processing'}]}});
  if(path==='/api/v1/admin/store-applications/count')return route.fulfill({json:{pending:0}});
  return route.fulfill({status:404});
 });
 await page.goto(origin+'/#/admin-dashboard');
 const workspace=page.locator('.se-dash-order-workspace');
 await workspace.getByText('საბარათე გადახდა ჯერ არ არის ჩართული.',{exact:false}).waitFor();
 assert.equal(await workspace.getByRole('link',{name:'ონლაინ შეკვეთების სია'}).getAttribute('href'),'#/demo-admin-orders');
 assert.equal(await workspace.getByRole('link',{name:'სამუშაო რიგი'}).getAttribute('href'),'#/demo-order-queue');
 assert.equal(await workspace.getByRole('link',{name:'შეტყობინებები'}).getAttribute('href'),'#/order-notifications');
 await page.getByText('დღეს მოსაგვარებელი').waitFor();
 assert.equal(await page.locator('[data-founder-today] a[href^="#/purchase-chat"]').count(),0);
 assert.equal(await page.locator('[data-act="route:purchase-chats"]').count(),0);
 assert.equal(await workspace.getByRole('link',{name:'წინა მიმოწერა'}).count(),0);
 await workspace.locator('summary').click();
 assert.equal(await workspace.getByRole('link',{name:'წინა მიმოწერა'}).getAttribute('href'),'#/purchase-chats');
 await workspace.getByRole('link',{name:'ძველი შეკვეთები'}).click();
 await page.getByRole('heading',{name:'ძველი შეკვეთების არქივი'}).waitFor();
 await page.getByText('legacy_fixture',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-act^="local-admin-order:"]').count(),0);
 await page.evaluate(()=>{window.confirm=()=>true;const button=document.createElement('button');button.dataset.act='local-admin-order:legacy_fixture:cancelled';document.getElementById('app').append(button);button.click();});
 assert.equal(mutations,0);
 await page.evaluate(()=>window.setAdminTestMode(true,true));
 await page.goto(origin+'/#/admin-dashboard');
 await workspace.getByText('Stripe Checkout-ის სატესტო რეჟიმი. რეალური თანხა არ ჩამოიჭრება.',{exact:true}).waitFor();
 await page.goto(origin+'/#/business-tools');
 assert.equal(await page.getByRole('link',{name:/ონლაინ შეკვეთების მართვა/}).getAttribute('href'),'#/demo-admin-orders');
 await page.evaluate(()=>window.setAdminTestMode(false,false));
 assert.equal(await page.getByRole('link',{name:/ონლაინ შეკვეთების მართვა/}).count(),0);
 await page.goto(origin+'/#/admin-dashboard');
 await page.getByText('წვდომა შეზღუდულია',{exact:true}).waitFor();
 assert.equal(await workspace.count(),0);
 assert.deepEqual(errors,[]);
 console.log('360px admin workspace: honest off and Sandbox states; current navigation, separate read-only legacy archive and founder-only panels');
}finally{await browser.close();}
