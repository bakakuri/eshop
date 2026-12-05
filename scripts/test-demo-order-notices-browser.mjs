const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
import {readFile} from 'node:fs/promises';
import {strict as a} from 'node:assert';
const js=await readFile(new URL('../public/demo-order-notices.js',import.meta.url),'utf8');
const css=await readFile(new URL('../public/demo-order-notices.css',import.meta.url),'utf8');
const origin='https://demo-notices.test',id='50000000-0000-4000-8000-000000000000',now=new Date().toISOString();
const notes=[{eventId:2,orderId:id,role:'buyer',kind:'fulfillment_shipped',at:now,read:false},{eventId:1,orderId:id,role:'buyer',kind:'message',at:now,read:false}];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const err=[];page.on('pageerror',e=>err.push(e.message));page.setDefaultTimeout(7500);
 await page.route(origin+'/**',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/css"><div id="app"></div><script>
    window.ShopEasyPublicStore=true;const views={'demo-order':()=>'<h1>Order fixture</h1>'};function render(){document.querySelector('#app').innerHTML='<a href="#/order-notifications" data-demo-notice-link>ჩათები</a>'+(views[location.hash.split('?')[0].slice(2)]?.()||'')}window.ShopEasyStudio={state:{localUserId:'fixture'},views,safe:s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'})[k]),referenceCompactHeading:t=>'<h1>'+t+'</h1>',render,go:p=>{location.hash='/'+p}};window.addEventListener('hashchange',render);
  </script><script src="/js"></script><script>render()</script>`});
  if(u.pathname==='/css')return route.fulfill({contentType:'text/css',body:css});
  if(u.pathname==='/js')return route.fulfill({contentType:'text/javascript',body:js});
  if(u.pathname!=='/api/v1/account/demo-order-notices')return route.fulfill({status:404});
  if(req.method()==='POST'){
   const b=req.postDataJSON();
   for(const n of notes){if(b.action==='read'&&n.eventId===b.eventId||b.action==='read_all'&&n.eventId<=b.seenThrough)n.read=true;}
   return route.fulfill({json:{mode:'demo',read:true}});
  }
  if(u.searchParams.get('view')==='queue')return route.fulfill({json:{mode:'demo',queue:[{orderId:id,kind:'dispute',at:now}],counts:{dispute:1}}});
  return route.fulfill({json:{mode:'demo',notices:u.searchParams.get('view')==='summary'?[]:notes,seenThrough:2,unreadReplies:notes.filter(n=>!n.read&&n.kind==='message').length}});
 });
 await page.goto(origin+'/#/order-notifications');
 await page.getByRole('heading',{name:'შეკვეთების შეტყობინებები'}).waitFor();
 a.equal(await page.getByText('სატესტო',{exact:false}).count(),0);
 await page.getByText('შეკვეთა გაიგზავნა').waitFor();
 await page.locator('.se-don-count').getByText('1').waitFor();
 a.equal(await page.locator('.se-don-list [data-unread]').count(),2);
 await page.getByRole('button',{name:'ყველას წაკითხულად მონიშვნა'}).click();
 await page.locator('.se-don-count').waitFor({state:'detached'});
 a.equal(await page.locator('.se-don-list [data-unread]').count(),0);
 await page.goto(origin+'/#/demo-order-notices');
 await page.getByRole('heading',{name:'შეკვეთების შეტყობინებები'}).waitFor();
 await page.goto(origin+'/#/demo-order-queue');
 await page.getByRole('link',{name:/დავის განხილვა/}).click();
 await page.waitForURL('**/#/demo-order?id='+id+'&role=admin');
 a.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 a.deepEqual(err,[]);
 console.log('360px notification read-all, reply-only badge, founder working queue PASS');
}finally{await browser.close();}
