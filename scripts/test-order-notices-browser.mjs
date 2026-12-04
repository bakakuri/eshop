import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=resolve(new URL('../public/',import.meta.url).pathname),host='https://test.shop.dev';
const id='11111111-1111-4111-8111-111111111111',thread='33333333-3333-4333-8333-333333333333';
const user={id,role:'customer',name:'Fixture',email:'buyer@example.invalid'};
const notices=['purchase_new','purchase_paid','purchase_shipped','purchase_delivered','purchase_buyer_message'].map((purchase_state,i)=>({id:String(i+1),kind:'order',purchase_state,thread_id:thread,created_at:'2026-03-01T10:00:00Z',read_at:null,archived_at:null}));
const count=()=>notices.filter(n=>!n.read_at&&!n.archived_at).length;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];const writes=[];
try{
 const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(7500);page.on('pageerror',error=>errors.push(error.message));
 await page.route(host+'/**',async route=>{
  try{
   const req=route.request(),u=new URL(req.url()),path=u.pathname;
   if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'notices-test',products:[],categories:[]}});
   if(path==='/api/v1/categories')return route.fulfill({json:{categories:[]}});
   if(path==='/api/v1/auth/me')return route.fulfill({json:{user}});
   if(path==='/api/v1/account/commerce')return route.fulfill({json:{cart:{},wishes:[]}});
   if(path==='/api/v1/account/notifications'){
    if(req.method()==='POST'){
     const b=req.postDataJSON(),target=notices.find(n=>n.id===b.id);assert.equal(b.userId,id);
     writes.push(b);if(b.action==='read')target.read_at='2026-03-01T10:02:00Z';
    }else if(u.searchParams.get('userId')!==id)return route.fulfill({status:409,json:{error:'actor_mismatch'}});
    return route.fulfill({json:u.searchParams.has('count')?{unreadCount:count()}:{notices,unreadCount:count()}});
   }
   if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
   const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+'/'))return route.abort();
   const body=await readFile(file),contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
   return route.fulfill({body,contentType});
  }catch(error){if(error.code!=='ENOENT')errors.push(error.message);return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/home');
 await page.getByRole('button',{name:'შეტყობინებები, წაუკითხავი: 5'}).click();
 const expected=['ახალი შეკვეთა','გადახდა დადასტურებულია','შეკვეთა გაიგზავნა','შეკვეთა ჩაბარებულია','მყიდველის ახალი შეტყობინება'];
 for(const text of expected)await page.getByRole('heading',{name:text}).waitFor();
 const buyerMessage=page.locator('article').filter({has:page.getByRole('heading',{name:expected.at(-1),exact:true})});
 const anchor=buyerMessage.getByRole('link',{name:'ჩატის გახსნა'});
 assert.equal(await anchor.getAttribute('href'),'#/purchase-chat?id='+thread);
 const marked=page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/api/v1/account/notifications'));
 await anchor.tap();await marked;
 await page.waitForURL(host+'/#/purchase-chat?id='+thread);
 assert.equal(writes.length,1);assert.equal(writes[0].action,'read');assert.equal(writes[0].id,'5');
 assert.deepEqual(errors,[]);
 console.log('360px public notices: authenticated bell badge, five event titles, direct chat link and mark as read');
}finally{await browser.close();}
