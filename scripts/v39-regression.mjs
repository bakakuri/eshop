import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const base='http://127.0.0.1:8898',server=spawn('python3',['-m','http.server','8898','--bind','127.0.0.1'],{stdio:'ignore'});let browser;
try{
 for(let i=0;i<80;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,150));}
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/#/home');await page.locator('.ref-product').first().waitFor();
 const fixture=await page.evaluate(()=>{const api=window.ShopEasyStudio,s=api.state,p={id:'v39-fixture',title:'V39 Test',price:20,oldPrice:30,stock:100,image:'headphones-purple.png',images:['headphones-purple.png','headphones-black.png'],category:'electronics',status:'active',optionGroups:[{id:'color',label:'ფერი',values:['purple','black']},{id:'size',label:'ზომა',values:['S','M']}],variants:[{options:{color:'purple',size:'M'},stock:0},{options:{color:'black',size:'M'},stock:60,price:25,images:['headphones-black.png']}]};s.items.push(p);s.cart={};s.cartSelected={};return p.id;});
 await page.evaluate(id=>{location.hash='/detail?id='+id;},fixture);await page.locator('.shop-option-size').waitFor();
 assert.equal(await page.locator('.shop-option-size button[aria-label^="M"]').isDisabled(),true);
 await page.locator('.shop-option-color button[aria-label="black"]').click();
 assert.equal(await page.locator('.shop-option-size button[aria-label="M"]').isDisabled(),false);
 await page.locator('.shop-option-size button[aria-label="M"]').click();
 assert.ok((await page.locator('.ref-detail-cost').innerText()).includes('25.00'));
 assert.ok((await page.locator('.ref-detail-main').getAttribute('src')).endsWith('headphones-black.png'));
 await page.evaluate(()=>{const s=window.ShopEasyStudio.state;s.detailQty=20;window.ShopEasyStudio.render();});
 await page.locator('[data-act="detail-inc"]').click();assert.equal(await page.evaluate(()=>window.ShopEasyStudio.state.detailQty),21);
 const gallery=await page.locator('.ref-detail-visual').evaluate(el=>{const f=el.querySelector('.ref-product-figure').getBoundingClientRect();return [...el.querySelectorAll('.ref-gallery-prev,.ref-gallery-next,.shop-gallery-toggle,.ref-gallery-indicator')].every(x=>x.getBoundingClientRect().top>=f.bottom-1);});assert.ok(gallery,'Gallery controls overlap image frame');
 await page.evaluate(()=>{const s=window.ShopEasyStudio.state;s.cart={'portable-speaker':1,'headphones':1};s.cartSelected={'headphones':false};location.hash='/checkout';});
 await page.locator('[data-act="place-order"]').waitFor();await page.locator('[data-act="place-order"]').click();
 await page.waitForFunction(()=>window.ShopEasyStudio.state.page==='success');
 assert.deepEqual(await page.evaluate(()=>window.ShopEasyStudio.state.cart),{headphones:1},'Unselected item removed');
 await page.evaluate(()=>{location.hash='/home';});await page.locator('.ref-product').first().waitFor();
 await page.evaluate(()=>{window.v39Screen=document.querySelector('main.screen');});
 await page.locator('.ref-product .ref-heart').first().click();assert.ok(await page.evaluate(()=>window.v39Screen===document.querySelector('main.screen')),'Wishlist rebuilt page');

 // Verify the price line on the full existing catalog, not just the first card.
 for(const width of [320,390]){
   await page.setViewportSize({width,height:844});await page.evaluate(()=>{const api=window.ShopEasyStudio,s=api.state;s.query='';s.category='all';s.discounted=false;location.hash='/results';api.render();});
   await page.waitForFunction(()=>document.querySelectorAll('.ref-results .ref-product').length>=250);
   const failures=await page.locator('.ref-results .ref-product').evaluateAll(cards=>cards.filter(c=>{const pair=c.querySelector('.shop-price-pair'),cart=c.querySelector('.ref-cart-add'),last=pair.lastElementChild;return pair.scrollWidth>pair.clientWidth+2||last.getBoundingClientRect().right>cart.getBoundingClientRect().left+1;}).map(c=>c.dataset.act));
   assert.deepEqual(failures,[],'Price rows overlap at '+width+'px');
 }
 // Exercise the new visual option definitions and exact combination form against an existing product.
 await page.evaluate(()=>{location.hash='/admin-products';});await page.locator('[data-act="studio-product-edit:portable-speaker"]').click();
 const form=page.locator('#studioProductForm');
 await form.locator('.shop-definition-editor summary').click();await form.locator('[data-group-add]').click();
 const group=form.locator('.shop-definition-row').last();await group.locator('[data-group-id]').fill('qa-finish');await group.locator('[data-group-label]').fill('საფარი');await group.locator('[data-group-values]').fill('A\nB');
 await form.locator('[data-group-apply]').click();
 assert.ok(JSON.parse(await form.locator('[name=optionGroups]').inputValue()).some(g=>g.id==='qa-finish'));
 await form.locator('.shop-combination-editor summary').click();await form.locator('[data-combo-add]').click();
 const combo=form.locator('.shop-combination-row').last();await combo.locator('[data-combo-group="qa-finish"]').selectOption('B');await combo.locator('[data-combo-stock]').fill('3');await combo.locator('[data-combo-price]').fill('42');
 await form.locator('button[type=submit]').click();
 await page.waitForFunction(()=>window.ShopEasyStudio.state.items.find(p=>p.id==='portable-speaker')?.variants?.some(v=>v.options['qa-finish']==='B'&&v.stock===3&&v.price===42));
 // Check the actual service worker offline shell and the original 39 category PNGs.
 const offline=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'allow',reducedMotion:'reduce'});const offlinePage=await offline.newPage();
 await offlinePage.goto(base+'/#/categories');await offlinePage.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:30000});
 await offline.setOffline(true);await offlinePage.reload({waitUntil:'domcontentloaded'});await offlinePage.waitForFunction(()=>document.querySelectorAll('.ref-bigcategory').length===39);
 const images=await offlinePage.locator('.ref-bigcategory img.ref-category-art').evaluateAll(async imgs=>Promise.all(imgs.map(async img=>{img.loading='eager';try{await img.decode();return img.naturalWidth>0;}catch{return false;}})));
 assert.equal(images.length,39);assert.ok(images.every(Boolean),'Offline category PNG missing');await offline.close();
 assert.deepEqual(errors,[]);console.log('V39 cart, combination, price, image, quantity, gallery, wish, full catalog, admin editor and offline regression tests passed');
}finally{await browser?.close();server.kill();}
