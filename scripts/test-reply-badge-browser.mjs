import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, resolve } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../public/', import.meta.url));
const host = 'http://localhost:19191';
const id = '11111111-1111-4111-8111-111111111111';
const user = { id, role: 'customer', name: 'Test customer', email: 'account@example.invalid' };
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
try {
 const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(7500);
 page.on('pageerror',error=>errors.push(error.message));
 let replies=2;
 await page.route(host+'/**',async route=>{
  const u=new URL(route.request().url()),path=u.pathname;
  if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'badge-test',products:[],categories:[]}});
  if(path==='/api/v1/categories')return route.fulfill({json:{categories:[]}});
  if(path==='/api/v1/auth/me')return route.fulfill({json:{user}});
  if(path==='/api/v1/account/commerce')return route.fulfill({json:{cart:{},wishes:[]}});
  if(path==='/api/v1/account/purchase-worklists')return route.fulfill({json:{
   buyer:{active:[],total:0},seller:{},unread:{stageUpdates:7,replies,total:7+replies}
  }});
  if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root))return route.abort();
  const contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
  try{return await route.fulfill({body:await readFile(file),contentType});}
  catch(error){if(error.code!=='ENOENT')errors.push(error.message);return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/profile');
 const badge=page.locator('.se-profile-tile[data-act="route:purchase-chats"] .se-purchase-unread-count');
 await badge.waitFor();
 assert.equal(await badge.innerText(),'2');
 assert.equal(await badge.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(180, 35, 66)');
 assert.ok((await badge.boundingBox()).height<=20);
 for(const [n,expected] of [[107,'99+'],[0,null]]){
  replies=n;
  await page.evaluate(()=>window.ShopEasyStudio.purchaseWorklistChanged());
  if(expected)await badge.filter({hasText:expected}).waitFor();
  else await badge.waitFor({state:'detached'});
 }
 await page.locator('.se-profile-tile[data-act="route:purchase-chats"]').click();
 await page.waitForURL(host+'/#/purchase-chats');
 assert.deepEqual(errors,[]);
 console.log('360px reply badge: compact red count, excludes status updates, caps at 99+, hides at zero, chat opens.');
}finally{await browser.close();}
