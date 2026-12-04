import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PNG} from 'pngjs';

const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../',import.meta.url), css=await readFile(new URL('storefront-engagement.css',root),'utf8'),js=await readFile(new URL('storefront-engagement.js',root),'utf8');
const png=PNG.sync.write({width:24,height:24,data:Buffer.alloc(24*24*4,190)});
const id='11111111-1111-4111-8111-111111111111';
const product='isolated-good';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:360,height:720},reducedMotion:'reduce'});
const fixture=`<!DOCTYPE html><html><meta charset="utf-8"><main id="container"><div id="app"></div></main><script>
window.ShopEasyPublicStore=true;
const app=document.getElementById('app');
const state={localUserId:'customer',page:'detail',product:'${product}'};
const nav=()=>'<button data-act="route:notifications">შეტყობინებები</button>';
function repaint(){state.page=location.hash.replace(/^#\\/?/,'').split('?')[0];app.innerHTML=nav()+(state.page==='detail'?'<main class="ref-detail"><h1>Isolated product</h1><div class="ref-related-head">Related</div></main>':'<main><div class="se-account-actions">Notifications</div></main>');}
window.ShopEasyStudio={state,views:{},render:repaint,go:p=>location.hash='#/'+p,toast:t=>window.lastToast=t};
window.addEventListener('hashchange',repaint);repaint();
</script><link href="/style" rel="stylesheet"><script src="/module"></script></html>`;
let stock=false,waiting=false,status='',unread=0,foreignPayload=false;
let exactStock=false,exactUnread=0,exactWaiting=false;
const variantId='9223372036854775807', variantLabel='ზომა: L · ფერი: <script>ლურჯი</script>';
const reviews=[];
await page.route('https://fixture.invalid/**',async(route)=>{
 const url=new URL(route.request().url()),path=url.pathname,request=route.request();
 if(path==='/')return route.fulfill({contentType:'text/html',body:fixture});
 if(path==='/module')return route.fulfill({contentType:'text/javascript',body:js});
 if(path==='/style')return route.fulfill({contentType:'text/css',body:css});
 const json=x=>route.fulfill({json:x});
 if(path!=='/api/v1/storefront/engagement')throw Error('unexpected network request '+path);
 if(request.method()==='POST'){
  const x=request.postDataJSON();
  if(Object.keys(x).some(k=>['userId','actor','customerId'].includes(k)))foreignPayload=true;
  if(x.action==='review'){
   assert.equal(x.productId,product);assert.equal(x.rating,4);assert.equal(x.text,'<script>ისტორია</script>');
   assert.equal(PNG.sync.read(Buffer.from(x.photo,'base64')).width,24);status='pending';
  }
  if(x.variantId){
   assert.equal(x.variantId,variantId);
   if(x.action==='subscribe')exactWaiting=true;
   if(x.action==='unsubscribe'){exactWaiting=false;exactUnread=0;}
   if(x.action==='read')exactUnread=0;
   return json({ok:true});
  }
  if(x.action==='subscribe')waiting=true;
  if(x.action==='unsubscribe'){waiting=false;unread=0;}
  if(x.action==='read')unread=0;
  if(x.action==='moderate'){assert.equal(x.reviewId,id);status='approved';reviews.push({id,rating:4,text:'<script>ისტორია</script>',hasPhoto:true});}
  return json({ok:true});
 }
 if(url.searchParams.get('view')==='photo')return route.fulfill({contentType:'image/png',body:png});
 if(url.searchParams.get('view')==='moderation')return json({reviews:status==='pending'?[{id,productId:product,rating:4,title:'Isolated product',hasPhoto:true,text:'<script>ისტორია</script>'}]:[]});
 if(url.searchParams.get('view')==='inbox'){
  const exact={productId:product,title:'Isolated product',variantId,variantLabel,availableNow:exactStock,read:!exactUnread};
  return json({unread:unread+exactUnread,
   waiting:[...(waiting&&!stock?[{productId:product,title:'Isolated product'}]:[]),...(exactWaiting&&!exactStock?[exact]:[])],
   notices:[...(waiting&&stock?[{productId:product,title:'Isolated product',availableNow:true,read:!unread}]:[]),...(exactWaiting&&exactStock?[exact]:[])]});
 }
 return json({variantRestock:[{variantId,label:variantLabel,available:exactStock,subscription:exactWaiting?(exactStock?'notified':'waiting'):null}],canSubscribe:!stock,subscription:waiting?(stock?'notified':'waiting'):null,canReview:true,myReview:status||null,reviews,total:reviews.length,rating:reviews.length?4:null});
});
try {
 await page.goto('https://fixture.invalid/#/detail?id='+product);
 const panel=page.locator('.se-eng-panel');
 const variants=panel.getByLabel('ზომა, ფერი ან სხვა ვარიანტი');
 await variants.selectOption(variantId);
 assert.equal(await variants.locator('option').last().textContent(),variantLabel);
 await panel.getByRole('button',{name:'შემატყობინე ამ ვარიანტზე'}).click();
 await panel.getByText('შეტყობინება ჩართულია მხოლოდ ამ ვარიანტზე.').waitFor();
 assert.equal(await variants.inputValue(),variantId);
 await panel.getByRole('button',{name:'შემატყობინე მარაგის დაბრუნებაზე'}).click();
 await panel.getByText('შეტყობინება ჩართულია.',{exact:false}).waitFor();
 await panel.getByLabel('შეფასება',{exact:true}).selectOption('4');
 await panel.getByLabel('შენი გამოცდილება').fill('<script>ისტორია</script>');
 await panel.getByLabel('პროდუქტის ფოტო (არასავალდებულო)').setInputFiles({name:'review.png',mimeType:'image/png',buffer:png});
 await panel.getByRole('button',{name:'შეფასების გაგზავნა'}).click();
 await panel.getByText('შეფასება შემოწმების მოლოდინშია.',{exact:true}).waitFor();
 stock=true;unread=1;exactStock=true;exactUnread=1;
 await page.evaluate(()=>{window.ShopEasyStudio.state.localUserId='founder';window.ShopEasyStudio.state.publicFounder=true;window.ShopEasyStudio.state.localRole='admin';window.dispatchEvent(new Event('eshop-account-changed'));location.hash='#/notifications';});
 const pending=panel.getByRole('button',{name:'გამოქვეყნება',exact:true});await pending.waitFor();
 assert.equal(await panel.locator('script').count(),0);
 await pending.click();
 await panel.getByText('შესამოწმებელი შეფასება ჯერ არ არის.').waitFor();
 const exactNotice=panel.locator('article').filter({hasText:variantLabel});
 await exactNotice.getByRole('button',{name:'წაკითხულად მონიშვნა'}).click();
 await exactNotice.getByRole('button',{name:'წაკითხულად მონიშვნა'}).waitFor({state:'detached'});
 await exactNotice.getByRole('button',{name:'შეტყობინების წაშლა'}).click();
 await exactNotice.waitFor({state:'detached'});
 await panel.getByRole('button',{name:'წაკითხულად მონიშვნა'}).click();
 await panel.getByRole('button',{name:'წაკითხულად მონიშვნა'}).waitFor({state:'detached'});
 await panel.getByRole('button',{name:'შეტყობინების წაშლა'}).click();
 await panel.getByText('ახალი შეტყობინება ჯერ არ არის.').waitFor();
 await page.evaluate(pid=>{location.hash='#/detail?id='+pid;},product);
 await panel.getByText('<script>ისტორია</script>',{exact:true}).waitFor();
 assert.equal(await panel.locator('script').count(),0);
 assert.equal(await panel.getByRole('img',{name:'მყიდველის მიერ დამატებული პროდუქტის ფოტო'}).count(),1);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.equal(foreignPayload,false);
 console.log('360px review photo and approval, escaped text, product and exact-variant restock subscribe/read/remove, no horizontal overflow');
} finally {await browser.close();}
