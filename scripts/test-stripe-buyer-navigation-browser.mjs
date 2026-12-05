import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=resolve(new URL('../public/',import.meta.url).pathname),host='https://stripe-buyer-flow.test';
const id='11111111-1111-4111-8111-111111111111',thread='33333333-3333-4333-8333-333333333333';
const user={id,role:'customer',name:'Fixture',email:'buyer@example.invalid'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 await page.addInitScript(()=>{window.ShopEasyStripeOrdersOnly=true;});
 page.setDefaultTimeout(7500);page.on('pageerror',error=>errors.push(error.message));
 await page.route(host+'/**',async route=>{
  try{
   const req=route.request(),u=new URL(req.url()),path=u.pathname;
   if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'buyer-stripe-test',products:[],categories:[]}});
   if(path==='/api/v1/categories')return route.fulfill({json:{categories:[]}});
   if(path==='/api/v1/auth/me')return route.fulfill({json:{user}});
   if(path==='/api/v1/account/commerce')return route.fulfill({json:{cart:{},wishes:[]}});
   if(path==='/api/v1/account/orders'||path==='/api/v1/account/local-commerce'||path==='/api/v1/account/stripe-checkout')return route.fulfill({json:{orders:[]}});
   if(path==='/api/v1/account/notifications'){
    const notices=[{id:'17',kind:'order',purchase_state:'purchase_paid',thread_id:thread,created_at:'2026-03-01T10:00:00Z',read_at:null,archived_at:null}];
    return route.fulfill({json:u.searchParams.has('count')?{unreadCount:1}:{notices,unreadCount:1}});
   }
   if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
   const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+'/'))return route.abort();
   const body=await readFile(file),contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
   return route.fulfill({body,contentType});
  }catch(error){if(error.code!=='ENOENT')errors.push(error.message);return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/profile');
 await page.getByText(user.email,{exact:true}).waitFor();
 const orders=page.getByRole('button',{name:'ჩემი შეკვეთები',exact:true});
 assert.equal(await orders.getAttribute('data-act'),'route:demo-orders');
 assert.equal(await page.getByRole('button',{name:'ყიდვის ჩატები',exact:true}).count(),0);
 await orders.click();
 await page.waitForURL(host+'/#/demo-orders');
 await page.goto(host+'/#/profile');
 await page.getByText(user.email,{exact:true}).waitFor();
 const older=page.getByRole('button',{name:'ძველი შეკვეთები',exact:true});
 assert.equal(await older.isVisible(),false);
 await page.getByText('არქივის გახსნა',{exact:true}).click();
 await older.click();
 await page.waitForURL(host+'/#/orders?view=legacy');
 await page.goto(host+'/#/notifications');
 await page.getByRole('heading',{name:'ძველი შეკვეთა · გადახდა დადასტურებულია',exact:true}).waitFor();
 assert.equal(await page.getByRole('link',{name:'ძველი ჩატის გახსნა',exact:true}).getAttribute('href'),'#/purchase-chat?id='+thread);
 assert.equal(await page.getByRole('link',{name:/შეკვეთების შეტყობინებები/}).getAttribute('href'),'#/order-notifications');
 assert.equal(await page.getByRole('button',{name:'ძველი ჩატების ნახვა',exact:true}).count(),0);
 await page.getByText('ძველი მიმოწერა',{exact:true}).click();
 await page.getByRole('button',{name:'ძველი ჩატების ნახვა',exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('360px buyer profile and notifications: card order shortcut, clearly separate legacy history and chat, no live payments');
}finally{await browser.close();}
