import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../',import.meta.url), css=await readFile(new URL('storefront-search.css',root),'utf8'),js=await readFile(new URL('storefront-search.js',root),'utf8'),smart=await readFile(new URL('catalog-upgrades.js',root),'utf8');
const item='qa-listing',searchId='11111111-1111-4111-8111-111111111111';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:360,height:720},reducedMotion:'reduce'});
const fixture=`<!DOCTYPE html><html lang="ka"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div><script>
window.ShopEasyPublicStore=true;
const host=document.getElementById('app');
const state={localUserId:'customer-fixture',page:'results',query:'sensitive@example.invalid',category:'all',discounted:true,catalogStatus:'ready'};
const nav=()=>'<button data-act="route:notifications">შეტყობინებები</button>';
function repaint(){state.page=location.hash.replace(/^#\\/?/,'').split('?')[0];host.innerHTML=nav()+(state.page==='results'?'<main class="ref-results"><div class="ref-results-actions">Filters</div><div class="ref-empty">No matches</div></main>':state.page==='search'?'<main class="ref-search-page"><form><input type="search"></form></main>':'<main><div class="se-account-actions">Notifications</div><section data-eng-panel>Existing restock</section><section data-signal-panel>Existing favorite price alerts</section></main>');}
window.ShopEasyStudio={state,views:{},render:repaint,go:p=>location.hash==='#/'+p?repaint():location.hash='#/'+p,toast:t=>window.lastToast=t};
window.addEventListener('hashchange',repaint);repaint();
</script><link href="/style" rel="stylesheet"><script src="/smart"></script><script src="/module"></script></html>`;
let saved=null,delivered=false,unread=0;
const writes=[],reportReads=[];
await page.route('https://fixture.invalid/**',async(route)=>{
 const url=new URL(route.request().url()),path=url.pathname,request=route.request();
 if(path==='/')return route.fulfill({contentType:'text/html',body:fixture});
 if(path==='/smart')return route.fulfill({contentType:'text/javascript',body:smart});
 if(path==='/module')return route.fulfill({contentType:'text/javascript',body:js});
 if(path==='/style')return route.fulfill({contentType:'text/css',body:css});
 const json=x=>route.fulfill({json:x});
 assert.equal(path,'/api/v1/storefront/search-tools');
 if(request.method()==='POST'){
  const b=request.postDataJSON();writes.push(b);
  assert.equal(Object.keys(b).some(k=>['userId','actor','customerId','reporterId'].includes(k)),false);
  if(b.action==='save'){
   assert.deepEqual(b,{action:'save',query:'ლეპტოპი',category:'all',discounted:true,alerts:true});
   saved={id:searchId,categoryLabel:'ყველა კატეგორია',valid:true,...b};
  }
  if(b.action==='zero')assert.deepEqual(b,{action:'zero',topic:'laptop',category:'all',discounted:true});
  if(b.action==='alerts'){assert.equal(b.id,searchId);saved.alerts=b.enabled;if(!b.enabled)unread=0;}
  if(b.action==='seen'){assert.equal(b.id,searchId);assert.equal(b.productId,item);unread=0;}
  if(b.action==='remove'){assert.equal(b.id,searchId);saved=null;}
  return json({ok:true});
 }
 const view=url.searchParams.get('view');
 if(view==='summary')return json({unread});
 if(view==='saved')return json({unread,saved:saved?[saved]:[],
  notices:saved?.alerts&&delivered?[{searchId,productId:item,title:'Fixture laptop',query:'ლეპტოპი',read:!unread}]:[]});
 if(view==='analytics'){
  const days=Number(url.searchParams.get('days'));reportReads.push(days);
  return json({days,minimum:5,from:days===7?'2026-03-24':'2026-03-01',to:'2026-03-30',
   topics:[{topic:'console',category:'all',discounted:false,total:days===7?5:7}]});
 }
 throw Error('unexpected GET view '+view);
});
async function setQuery(term){await page.evaluate(q=>{const a=window.ShopEasyStudio;a.state.query=q;a.render();},term);}
try {
 await page.goto('https://fixture.invalid/#/results');
 const panel=page.locator('.se-search-tools');
 await panel.getByRole('button',{name:'ძიების შენახვა'}).waitFor();
 await page.waitForTimeout(1000);
 assert.equal(writes.length,0); // Free text never leaves this fixture through telemetry.
 await setQuery('ლეპტოპი');
 await page.waitForFunction(()=>window.ShopEasyStudio.state.query==='ლეპტოპი');
 await page.waitForTimeout(1050);
 assert.deepEqual(writes.map(x=>x.action),['zero']);
 const opt=panel.getByRole('checkbox',{name:'ახალი შედეგების შეტყობინება'});
 assert.equal(await opt.isChecked(),false);
 await opt.check();
 await panel.getByRole('button',{name:'ძიების შენახვა'}).click();
 await panel.getByText('ეს ძიება შენახულია.',{exact:true}).waitFor();
 assert.equal(await panel.getByRole('button',{name:'შეტყობინების გამორთვა'}).count(),1);
 await page.evaluate(()=>{location.hash='#/search';});
 await panel.getByRole('button',{name:'ძიების გახსნა'}).click();
 await page.waitForURL(/#\/results$/);
 assert.equal(await page.evaluate(()=>window.ShopEasyStudio.state.discounted),true);
 delivered=true;unread=1;
 await page.evaluate(()=>{location.hash='#/notifications';});
 const mark=panel.getByRole('button',{name:'წაკითხულად მონიშვნა'});
 await mark.waitFor();assert.equal(await page.locator('.se-search-tools-badge').count(),1);
 assert.equal(await page.locator('[data-eng-panel]').textContent(),'Existing restock');
 assert.equal(await page.locator('[data-signal-panel]').textContent(),'Existing favorite price alerts');
 await mark.click();await mark.waitFor({state:'detached'});
 assert.equal(await page.locator('.se-search-tools-badge').count(),0);
 assert.equal(await panel.getByRole('heading',{name:'უშედეგო ძიებები'}).count(),0);
 await page.evaluate(()=>{const a=window.ShopEasyStudio;a.state.localUserId='founder-fixture';a.state.publicFounder=true;a.state.localRole='admin';window.dispatchEvent(new Event('eshop-account-changed'));});
 await panel.getByRole('heading',{name:'უშედეგო ძიებები'}).waitFor();
 await panel.getByText('კონსოლი · ყველა კატეგორია').waitFor();
 await page.evaluate(()=>{location.hash='#/admin-dashboard';});
 await page.getByRole('region',{name:'უშედეგო ძიებების ანგარიში'}).waitFor();
 await panel.getByText('2026-03-01 — 2026-03-30 (UTC)',{exact:true}).waitFor();
 await panel.getByRole('button',{name:'7 დღე',exact:true}).click();
 await panel.getByText('2026-03-24 — 2026-03-30 (UTC)',{exact:true}).waitFor();
 assert.equal(await panel.locator('li b').textContent(),'5');
 assert.equal(reportReads.at(-1),7);
 await page.evaluate(()=>{const a=window.ShopEasyStudio;a.state.localUserId='new-customer';a.state.publicFounder=false;a.state.localRole='customer';window.dispatchEvent(new Event('eshop-account-changed'));});
 await page.getByRole('region',{name:'უშედეგო ძიებების ანგარიში'}).waitFor({state:'detached'});
 await page.evaluate(()=>{const a=window.ShopEasyStudio;a.state.localUserId='founder-fixture';a.state.publicFounder=true;a.state.localRole='admin';window.dispatchEvent(new Event('eshop-account-changed'));});
 await page.evaluate(()=>{location.hash='#/search';});
 await panel.getByRole('button',{name:'შეტყობინების გამორთვა'}).click();
 await panel.getByRole('button',{name:'შეტყობინების ჩართვა'}).waitFor();
 await panel.getByRole('button',{name:'ძიების წაშლა'}).click();
 await panel.getByText('შენახული ძიება ჯერ არ არის.').waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(writes.map(x=>x.action),['zero','save','seen','alerts','remove']);
 console.log('360px saved search, explicit opt-in, private alert read, founder-only analytics, no raw telemetry or existing inbox regression');
}finally{await browser.close();}
