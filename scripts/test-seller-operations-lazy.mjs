import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=new URL('../public/',import.meta.url), host='https://seller-operations.qa';
const actor='11111111-1111-4111-8111-111111111111',storeId='22222222-2222-4222-8222-222222222222',threadId='33333333-3333-4333-8333-333333333333';
const user={id:actor,role:'customer',name:'QA Seller'};
const store={id:storeId,status:'approved',name:'QA Store',description:'Fixture only'};
const hours={zone:'Asia/Tbilisi',days:[['09:30','16:00'],null,null,null,null,null,null]};
const templates=[{id:storeId,label:'Reply template',body:'Fixture reply.'}];
const product={id:'fixture',title:'Fixture item',image:'brand-bags.png',sku:'qa-sku',price:42,currency:'GEL',stock:4};
const thread={id:threadId,createdAt:'2026-01-05T15:00:00Z',product:{...product,quantity:1,selected:[]},milestone:'awaiting_payment',participants:[{roles:['seller'],mine:true},{roles:['buyer'],mine:false}],canReply:true,nextMilestone:'paid'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
let unblockChatScript;const blockedChatScript=new Promise(resolve=>{unblockChatScript=resolve;});
async function pageFixture(mode){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'}), assets=[];
 page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(10_000);
 await page.route(host+'/**',async route=>{
  const u=new URL(route.request().url()),path=u.pathname;
  if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'qa',products:[],categories:[]}});
  if(path==='/api/v1/auth/me')return route.fulfill({json:{user:mode==='public'?null:user}});
  if(path==='/api/v1/account/commerce')return route.fulfill({json:{cart:{},wishes:[]}});
  if(path==='/api/v1/seller/status')return route.fulfill({json:{store}});
  if(path==='/api/v1/seller/operations')return route.fulfill({json:{workspace:{products:[],templates,hours,staff:[],movements:[]},manifest:{stores:[store],orders:[]}}});
  if(path==='/api/v1/marketplace/stores/'+storeId)return route.fulfill({json:{store,products:[]}});
  if(path==='/api/v1/storefront/seller-hours')return route.fulfill({json:{hours}});
  if(path==='/api/v1/seller/reply-templates')return route.fulfill({json:{templates}});
  if(path==='/api/v1/account/purchase-chats'){
   if(u.searchParams.has('summary'))return route.fulfill({json:{unread:0}});
   if(u.searchParams.has('id'))return route.fulfill({json:{thread,messages:[]}});
   return route.fulfill({json:{threads:[thread]}});
  }
  if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
  if(['/seller-operations-ui.js','/seller-operations.css'].includes(path))assets.push(path);
  if(mode==='chat'&&path==='/seller-operations-ui.js')await blockedChatScript;
  const file=path==='/'?'index.html':path.slice(1);
  try{
   return await route.fulfill({body:await readFile(new URL(file,root)),contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream'});
  }catch(error){if(error.code!=='ENOENT')errors.push(error.message);return route.fulfill({status:404});}
 });
 return {page,assets};
}
try{
 const {page,assets}=await pageFixture('seller');
 await page.goto(host+'/#/home',{waitUntil:'networkidle'});
 assert.deepEqual(assets,[],'home must not download seller operations');
 await page.evaluate(()=>location.hash='/profile');
 await page.locator('[data-act="route:shop-operations"]').click();
 await page.locator('[data-sops="tab"][data-sops-id="hours"]').click();
 await page.getByText('საჯარო სამუშაო საათები',{exact:true}).waitFor();
 assert.deepEqual([...assets].sort(),['/seller-operations-ui.js','/seller-operations.css']);
 await page.close();

 const guest=await pageFixture('public');
 await guest.page.goto(host+'/#/marketplace-store?id='+storeId);
 await guest.page.locator('[data-sops-hours]').getByText(/09:30/).waitFor();
 await guest.page.close();

 const chat=await pageFixture('chat');
 await chat.page.goto(host+'/#/purchase-chat?id='+threadId);
 const box=chat.page.locator('#sePurchaseChatText');
 await box.fill('Unsubmitted draft');
 unblockChatScript();
 const picker=chat.page.locator('[data-sops-chat-reply]');
 await picker.selectOption({label:'Reply template'});
 assert.equal(await box.inputValue(),'Unsubmitted draft\nFixture reply.');
 await chat.page.close();
 assert.deepEqual(errors,[]);
 console.log('PASS production seller-operations lazy assets: eager home exclusion, profile launch, hours, and seller chat draft retention.');
}finally{unblockChatScript();await browser.close();}
