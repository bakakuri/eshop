const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const origin='https://demo-review.test',js=await readFile(new URL('../public/demo-product-reviews.js',import.meta.url),'utf8'),css=await readFile(new URL('../public/demo-product-reviews.css',import.meta.url),'utf8');
const writes=[],errors=[],browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(7500);
 await page.route(origin+'/**',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.pathname==='/api/v1/account/demo-product-reviews'){
   if(req.method()==='POST'){
    const obj=req.postDataJSON();writes.push(obj);
    return route.fulfill({json:{mode:'demo',eligible:true,review:{rating:obj.rating,comment:obj.comment,updatedAt:'2026-12-04T20:00:00Z'}}});
   }
   return route.fulfill({json:{mode:'demo',eligible:u.searchParams.get('productId')==='bought-item',review:null}});
  }
  if(u.pathname==='/js')return route.fulfill({contentType:'text/javascript',body:js});
  if(u.pathname==='/css')return route.fulfill({contentType:'text/css',body:css});
  return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/css"><div id="app"><main><div data-se-detail-engagement><label>საჯარო კომენტარი<textarea id="public"></textarea></label></div></main></div><script>
    window.ShopEasyPublicStore=true;
    window.ShopEasyStudio={state:{localUserId:'fixture',page:'detail'},safe:s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'})[k])};
  </script><script src="/js"></script>`});
 });
 await page.goto(origin+'/#/detail?id=bought-item&demoReview=1');
 const panel=page.locator('#se-demo-product-review');
 await panel.getByRole('heading',{name:'სატესტო შეფასება და კომენტარი'}).waitFor();
 await page.locator('#public').fill('keep public draft');
 await panel.getByText('4',{exact:true}).click();
 await panel.getByLabel('სატესტო კომენტარი (სურვილისამებრ)',{exact:true}).fill('<test> სასარგებლოა');
 await panel.getByRole('button',{name:'შეფასების შენახვა'}).click();
 await panel.getByText('სატესტო შეფასება შენახულია.').waitFor();
 assert.deepEqual(writes,[{action:'save',productId:'bought-item',rating:4,comment:'<test> სასარგებლოა'}]);
 assert.equal(await page.locator('#public').inputValue(),'keep public draft');
 await panel.getByLabel('სატესტო კომენტარი (სურვილისამებრ)',{exact:true}).fill('');
 await panel.getByRole('button',{name:'ცვლილებების შენახვა'}).click();
 await panel.getByText('სატესტო შეფასება შენახულია.').waitFor();
 assert.equal(writes[1].comment,'');
 assert.equal(await page.locator('test').count(),0);
 await page.evaluate(()=>location.hash='/detail?id=unbought-item');
 await panel.waitFor({state:'detached'});
 assert.equal(await page.locator('#public').inputValue(),'keep public draft');
 await page.evaluate(()=>{window.ShopEasyStudio.state.localUserId=null;window.dispatchEvent(new Event('eshop-account-changed'));location.hash='/detail?id=bought-item&demoReview=1';});
 await page.getByLabel('საჯარო კომენტარი').waitFor();
 assert.equal(await panel.count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS 360px eligible private rating + comment, unbought and guest gating, safe text and public review draft unchanged.');
}finally{await browser.close();}
