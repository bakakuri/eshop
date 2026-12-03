import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../',import.meta.url), css=await readFile(new URL('storefront-signals.css',root),'utf8'),js=await readFile(new URL('storefront-signals.js',root),'utf8');
const item='qa-listing', reportId='11111111-1111-4111-8111-111111111111', noticeId='22222222-2222-4222-8222-222222222222';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:360,height:720},reducedMotion:'reduce'});
const fixture=`<!DOCTYPE html><html lang="ka"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div><script>
window.ShopEasyPublicStore=true;
const host=document.getElementById('app');
const state={localUserId:'customer-fixture',page:'detail',product:'${item}',wishes:new Set(['${item}']),items:[{id:'${item}',sellerId:'example',title:'Real fixture'},{id:'test-listing',sellerId:'example',title:'[სატესტო] mock',testBatch:'test'}]};
const nav=()=>'<button data-act="route:notifications">შეტყობინებები</button>';
function repaint(){state.page=location.hash.replace(/^#\\/?/,'').split('?')[0];host.innerHTML=nav()+(state.page==='detail'?'<main class="ref-detail"><h1>Isolated listing</h1><div class="ref-related-head">Related</div></main>':state.page==='favorites'?'<main><div class="ref-product-grid"><article class="ref-product"><button data-act="wish:${item}">Saved favorite</button></article><article class="ref-product"><button data-act="wish:test-listing">Synthetic listing</button></article></div></main>':'<main><div class="se-account-actions">Notifications</div><section data-eng-panel>Existing restock</section></main>');}
window.ShopEasyStudio={state,views:{},render:repaint,go:p=>location.hash='#/'+p,toast:t=>window.lastToast=t};
window.addEventListener('hashchange',repaint);repaint();
</script><link href="/style" rel="stylesheet"><script src="/module"></script></html>`;
let watching=false,delivered=false,reportState=null,unread=0;
const writes=[];
await page.route('https://fixture.invalid/**',async(route)=>{
 const url=new URL(route.request().url()),path=url.pathname,request=route.request();
 if(path==='/')return route.fulfill({contentType:'text/html',body:fixture});
 if(path==='/module')return route.fulfill({contentType:'text/javascript',body:js});
 if(path==='/style')return route.fulfill({contentType:'text/css',body:css});
 const json=x=>route.fulfill({json:x});
 assert.equal(path,'/api/v1/storefront/signals');
 if(request.method()==='POST'){
  const b=request.postDataJSON();writes.push(b);
  assert.equal(Object.keys(b).some(k=>['userId','actor','customerId','reporterId'].includes(k)),false);
  if(b.action==='watch'){assert.equal(b.productId,item);watching=true;}
  if(b.action==='unwatch'){assert.equal(b.productId,item);watching=false;unread=0;}
  if(b.action==='report'){
   assert.deepEqual({productId:b.productId,reason:b.reason,details:b.details},{productId:item,reason:'other',details:'<script>მიზეზი</script>'});
   reportState='pending';
  }
  if(b.action==='price-read'){assert.equal(b.noticeId,noticeId);unread=0;}
  if(b.action==='resolve'){
   assert.equal(b.reportId,reportId);assert.equal(b.note,'გადამოწმდა');reportState=b.outcome;
  }
  return json({ok:true});
 }
 const view=url.searchParams.get('view');
 if(view==='favorites')return json({watched:watching?[item]:[]});
 if(view==='summary')return json({unread});
 if(view==='inbox')return json({unread,watches:watching?[{productId:item,title:'Isolated listing',listed:true}]:[],
  notices:watching&&delivered?[{id:noticeId,productId:item,title:'Isolated listing',currency:'GBP',previousPrice:100,newPrice:80,read:!unread,listed:true}]:[]});
 if(view==='moderation'){
  const row={id:reportId,productId:item,reason:'other',details:'<script>მიზეზი</script>',snapshot:{title:'Original listing',price:100,currency:'GBP'},status:reportState,listed:true};
  return json({pending:reportState==='pending'?[row]:[],closed:reportState==='resolved'?[row]:[]});
 }
 assert.equal(url.searchParams.get('productId'),item);
 return json({favorite:true,watching,watchEligible:true,canReport:true,reportStatus:reportState,reportCooldown:!!reportState});
});
try {
 await page.goto('https://fixture.invalid/#/favorites');
 const card=page.locator('article.ref-product').first();
 await card.getByRole('button',{name:'ფასის კლებაზე შემატყობინე'}).click();
 await card.getByRole('button',{name:'ფასის შეტყობინების გამორთვა'}).waitFor();
 assert.equal(await page.locator('article.ref-product').last().locator('[data-signal-favorite]').count(),0);
 await page.evaluate(pid=>{location.hash='#/detail?id='+pid;},item);
 const panel=page.locator('.se-signal-panel');
 await panel.getByRole('button',{name:'განცხადების შესახებ შეტყობინება',exact:true}).click();
 await panel.getByLabel('მიზეზი',{exact:true}).selectOption('other');
 await panel.getByLabel('დეტალები (სავალდებულო)').fill('<script>მიზეზი</script>');
 await page.evaluate(()=>window.ShopEasyStudio.render()); // A catalog rerender must not discard the report draft.
 assert.equal(await panel.getByLabel('დეტალები (სავალდებულო)').inputValue(),'<script>მიზეზი</script>');
 await panel.getByRole('button',{name:'შეტყობინების გაგზავნა'}).click();
 await panel.getByText('შენი შეტყობინება: განხილვის მოლოდინშია.',{exact:true}).waitFor();
 delivered=true;unread=1;
 await page.evaluate(()=>{location.hash='#/notifications';});
 const mark=panel.getByRole('button',{name:'წაკითხულად მონიშვნა'});
 await mark.waitFor();assert.equal(await page.locator('.se-signal-notice-dot').count(),1);
 assert.equal(await page.locator('[data-eng-panel]').textContent(),'Existing restock');
 await mark.click();await mark.waitFor({state:'detached'});
 assert.equal(await page.locator('.se-signal-notice-dot').count(),0);
 assert.equal(await panel.getByRole('heading',{name:'განცხადებებზე შეტყობინებები'}).count(),0);
 await page.evaluate(()=>{const a=window.ShopEasyStudio;a.state.localUserId='founder-fixture';a.state.publicFounder=true;a.state.localRole='admin';window.dispatchEvent(new Event('eshop-account-changed'));});
 const summary=panel.locator('[data-signal-report] summary').filter({hasText:'Original listing'});
 await summary.click();
 assert.equal(await panel.locator('script').count(),0);
 await panel.getByLabel('შიდა ჩანაწერი (არასავალდებულო)').fill('გადამოწმდა');
 await panel.getByRole('button',{name:'განხილულად მონიშვნა'}).click();
 await panel.getByText('განსახილველი შეტყობინება არ არის.',{exact:true}).waitFor();
 await panel.getByText('ჩართული შეტყობინებების მართვა',{exact:true}).click();
 await panel.getByRole('button',{name:'ფასის შეტყობინების გამორთვა'}).click();
 await panel.getByText('ფასის კლების შეტყობინება ჯერ არ არის.').waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(writes.map(x=>x.action),['watch','report','price-read','resolve','unwatch']);
 console.log('360px favorites opt-in, report + draft retention, private notice badge and read, founder resolution, restock untouched, no overflow');
}finally{await browser.close();}
