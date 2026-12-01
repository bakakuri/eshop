import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { chromium } from 'playwright';
const PORT=8899;
const BASE='http://127.0.0.1:'+PORT;
const server=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
async function untilUp(){
  const probe=()=>new Promise(resolve=>{
    const req=request(BASE+'/data.json',{method:'HEAD'},res=>{res.resume();resolve(res.statusCode===200);});
    req.once('error',()=>resolve(false));req.setTimeout(850,()=>{req.destroy();resolve(false);});req.end();
  });
  for(let i=0;i<60;i++){
    if(await probe())return;
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  throw Error('Local web server did not start');
}
const errors=[];
try {
  await untilUp();
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'reduce'});
  page.on('pageerror',error=>errors.push(String(error.message)));
  await page.goto(BASE+'/#/home',{waitUntil:'domcontentloaded'});
  await page.locator('.ref-product').first().waitFor({timeout:15000});
  // A stale local catalog from the 62-product release must not hide the new JSON seed.
  await page.evaluate(()=>{
    localStorage.setItem('se_admin_catalog_products',JSON.stringify([{id:'stale-legacy-item',title:'ძველი დემო'}]));
    localStorage.setItem('se_catalog_seed_version',JSON.stringify('2026-11-old-demo'));
  });
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.ShopEasyStudio?.state.items.length>=250);
  assert.equal(await page.locator('.ref-product').first().count(),1,'Fresh catalog did not render after stale storage migration');
  assert.equal(await page.evaluate(()=>window.ShopEasyStudio.state.items.some(p=>p.id==='stale-legacy-item')),false,'Old local catalog incorrectly overrode new data.json');
  assert.equal(await page.locator('.statusbar').count(),0,'Fake iOS status bar was reintroduced');
  assert.equal(await page.locator('.ref-header').count(),1,'Sitewide header missing');
  assert.equal(await page.locator('.ref-slide-dots button').count(),4,'Four promo slides expected');
  const initialCatalogCategories=await page.locator('.ref-category-tile').count();
  assert.ok(initialCatalogCategories>=35,'Expanded home category rail missing core marketplace departments');
  assert.equal(await page.locator('.ref-home-category-rail img.ref-category-art').count(),initialCatalogCategories,'Every category needs an illustration');
  assert.ok(await page.locator('.ref-home-category-rail img.ref-category-art').evaluateAll(imgs=>imgs.every(img=>getComputedStyle(img).objectFit==='contain')),
    'Home rail must display each complete category PNG without cropping');
  assert.ok(await page.locator('.ref-product').count()>=6,'Featured catalog empty');
  mkdirSync('qa_screenshots',{recursive:true});
  await page.screenshot({path:'qa_screenshots/home-390.png'});
  const metrics=await page.evaluate(()=>{
    const hero=document.querySelector('.ref-hero');
    const card=document.querySelector('.ref-product');
    const cats=document.querySelector('.ref-category-tiles');
    return {overflow:document.documentElement.scrollWidth-window.innerWidth,
      heroHeight:Math.round(hero.getBoundingClientRect().height),
      productWidth:Math.round(card.getBoundingClientRect().width),
      railScroll:cats.scrollWidth>cats.clientWidth};
  });
  assert.ok(metrics.overflow<=1,'Horizontal overflow '+JSON.stringify(metrics));
  assert.ok(metrics.heroHeight>=180&&metrics.heroHeight<=210,'Hero proportions '+JSON.stringify(metrics));
  assert.ok(metrics.railScroll,'Expanded categories must scroll horizontally under რას ეძებ?');
  await page.locator('.ref-slide-dots button').nth(1).click();
  assert.ok(await page.locator('.ref-hero .ref-flash').count()===1,'Slide decoration disappeared');
  assert.ok((await page.locator('.ref-hero .banner-headphones').getAttribute('src')).includes('earbuds.png'),'Carousel did not switch product');
  await page.locator('.ref-slide-dots button').first().click();
  const firstProduct=page.locator('.ref-product').first();
  await firstProduct.scrollIntoViewIfNeeded();
  const screen=page.locator('.screen').first();
  await screen.evaluate(el=>el.scrollTop=215);
  const oldScroll=await screen.evaluate(el=>el.scrollTop);
  await firstProduct.locator('.ref-cart-add').click();
  assert.ok((await screen.evaluate(el=>el.scrollTop))>=oldScroll-30,'Adding to cart resets scroll');
  await page.locator('.ref-featured-heading button[data-act="browse-all"]').click();
  await page.waitForURL('**/#/results');
  await page.locator('.ref-product').first().waitFor({timeout:10000});
  assert.ok(await page.locator('.ref-product').count()>=6,'Browse all did not display results');
  await page.goto(BASE+'/#/categories',{waitUntil:'domcontentloaded'});
  await page.locator('.ref-bigcategory').first().waitFor();
  assert.equal(await page.locator('.ref-bigcategory').count(),initialCatalogCategories,'Expanded category list missing');
  assert.equal(await page.locator('.ref-category-visual img.ref-category-art').count(),initialCatalogCategories,'All category PNGs missing');
  assert.ok(await page.locator('.ref-category-visual img.ref-category-art').evaluateAll(imgs=>imgs.every(img=>getComputedStyle(img).objectFit==='contain')),
    'Large category cards must show complete PNG images without cropping');
  const categoryImages=await page.locator('.ref-category-visual img').evaluateAll(imgs=>imgs.map(img=>img.getAttribute('src')));
  assert.ok(categoryImages.every(src=>src.startsWith('assets/img/')&&src.endsWith('.png')),'Category illustrations must reference valid PNG assets');
  const completeAvatars=await page.locator('.ref-bigcategory').evaluateAll(cards=>cards.every(card=>{const img=card.querySelector('.ref-category-art'),visual=card.querySelector('.ref-category-visual'),caption=card.querySelector('b'),a=img.getBoundingClientRect(),v=visual.getBoundingClientRect(),t=caption.getBoundingClientRect();return getComputedStyle(img).objectFit==='contain'&&a.width>0&&a.height>0&&a.left>=v.left-1&&a.right<=v.right+1&&a.top>=v.top-1&&a.bottom<=t.top+1;}));
  assert.ok(completeAvatars,'Category images must remain inside their frames and above labels');
  assert.equal(new Set(categoryImages.filter(x=>x.includes('categories/v38/'))).size,39,'Original category avatars missing');
  assert.equal(await page.locator('.ref-categories-heading-text h1').innerText(),'კატეგორიები','Category title missing');
  assert.equal(await page.locator('.ref-categories-heading-text small').count(),0,'Category subtitle should be removed');
  const gridColumns=await page.locator('.ref-bigcategory-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length);
  assert.equal(gridColumns,2,'Expected two compact category columns');
  assert.ok((await page.request.get(BASE+'/assets/img/shop-category-sprite.png')).ok(),'User category sprite missing');
  await page.screenshot({path:'qa_screenshots/categories-390.png'});
  for(const name of ['notifications','orders','order-details','tracking']){
    await page.goto(BASE+'/#/'+name,{waitUntil:'domcontentloaded'});
    await page.locator('main.screen').first().waitFor({timeout:10000});
    assert.equal(await page.locator('.bottom-nav .navitem').count(),5,'Navigation disappears on '+name);
    assert.ok(await page.locator('.bottom-nav').isVisible(),'Bottom navigation is hidden on '+name);
    assert.ok(await page.locator('main.screen.has-nav').count()===1,'Screen content is not padded for navigation on '+name);
  }
  for(const name of ['electronics','fashion','home','beauty','fitness','toys','grocery','tools']){
    assert.ok((await page.request.get(BASE+'/assets/img/categories/'+name+'.png')).ok(),'Category PNG missing: '+name);
  }
  const pages=['home','categories','search','results','detail','cart','favorites','profile','checkout','login','register','notifications','orders','admin-dashboard','seller-dashboard','b2b-dashboard'];
  for(const name of pages){
    await page.goto(BASE+'/#/'+name,{waitUntil:'domcontentloaded'});
    await page.locator('main.screen').first().waitFor({timeout:10000});
    assert.equal(await page.locator('.ref-header').count(),1,'Sitewide header missing on '+name);
    assert.ok((await page.locator('main.screen').first().innerText()).trim().length>0,'Empty route '+name);
  }

  // Admin Studio: working local categories, storefront products, and seller publishing.
  const studio=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  studio.on('pageerror',error=>errors.push(String(error.message)));
  await studio.goto(BASE+'/#/home',{waitUntil:'domcontentloaded'});
  await studio.locator('.ref-product').first().waitFor();
  await studio.goto(BASE+'/#/admin-dashboard',{waitUntil:'domcontentloaded'});
  await studio.locator('.studio-hero').first().waitFor();
  assert.equal(await studio.locator('.p4-admin-nav button').count(),5,'Admin navigation missing');
  assert.ok(await studio.locator('.studio-metric').count()>=4,'Admin dashboard must display live catalog metrics');
  await studio.goto(BASE+'/#/admin-categories',{waitUntil:'domcontentloaded'});
  await studio.locator('.studio-category-row').first().waitFor();
  const initialCategories=await studio.locator('.studio-category-row').count();
  assert.ok(initialCategories>=35,'Global marketplace main categories missing: '+initialCategories);
  await studio.locator('[data-act="studio-cat-create"]').click();
  await studio.locator('#studioCategoryForm input[name="title"]').fill('საცდელი კატეგორია');
  await studio.locator('#studioCategoryForm input[name="slug"]').fill('qa-catalog');
  await studio.locator('#studioCategoryForm input[name="photo"]').setInputFiles({
    name:'category-qa.png',mimeType:'image/png',buffer:readFileSync('assets/img/categories/beauty.png')
  });
  await studio.locator('#studioCategoryForm button[type="submit"]').click();
  await studio.waitForFunction(n=>window.ShopEasyStudio?.getCategories()?.length===n+1,initialCategories);
  assert.equal(await studio.locator('.studio-category-row').count(),initialCategories+1,'Category creation failed');
  assert.ok(await studio.locator('.studio-category-row').last().locator('img').count()===1,'Category image preview missing');
  await studio.reload({waitUntil:'domcontentloaded'});
  await studio.locator('.studio-category-row').first().waitFor();
  assert.equal(await studio.locator('.studio-category-row').count(),initialCategories+1,'Category did not persist after reload');
  // Below-the-fold category images use native lazy loading. Scroll to the uploaded card.
  const storedCategory=studio.locator('.studio-category-row').filter({hasText:'qa-catalog'});
  await storedCategory.scrollIntoViewIfNeeded();
  await studio.waitForFunction(()=>[...document.querySelectorAll('.studio-category-row img')].some(img=>img.src.startsWith('blob:')&&img.complete&&img.naturalWidth>0),null,{timeout:15000});
  await studio.goto(BASE+'/#/home',{waitUntil:'domcontentloaded'});
  assert.equal(await studio.locator('.ref-home-category-rail button').count(),initialCategories+1,'New category not visible in store');
  await studio.goto(BASE+'/#/admin-categories',{waitUntil:'domcontentloaded'});
  await studio.locator('[data-act="studio-cat-edit:qa-catalog"]').click();
  await studio.locator('#studioCategoryForm input[name="title"]').fill('განახლებული კატეგორია');
  await studio.locator('#studioCategoryForm select[name="enabled"]').selectOption('false');
  await studio.locator('#studioCategoryForm button[type="submit"]').click();
  await studio.waitForFunction(()=>document.querySelector('.studio-category-row')?.textContent?.includes('განახლებული კატეგორია')||[...document.querySelectorAll('.studio-category-row')].some(x=>x.textContent.includes('განახლებული კატეგორია')));
  assert.ok((await studio.locator('.studio-category-row').allTextContents()).some(s=>s.includes('განახლებული კატეგორია')),'Category name update failed');
  await studio.goto(BASE+'/#/categories',{waitUntil:'domcontentloaded'});
  assert.equal(await studio.locator('.ref-bigcategory').count(),initialCategories,'Hidden category must not appear');
  await studio.goto(BASE+'/#/admin-categories',{waitUntil:'domcontentloaded'});
  studio.once('dialog',dialog=>dialog.accept());
  await studio.locator('[data-act="studio-cat-delete:qa-catalog"]').click();
  assert.equal(await studio.locator('.studio-category-row').count(),initialCategories,'Category removal failed');

  await studio.goto(BASE+'/#/admin-products',{waitUntil:'domcontentloaded'});
  await studio.locator('.studio-product-row').first().waitFor();
  const initialProductCount=await studio.locator('.studio-product-row').count();
  assert.ok(initialProductCount>=250,'Fresh JSON must provide the full catalog');
  await studio.locator('[data-act="studio-product-create"]').click();
  await studio.locator('#studioProductForm input[name="title"]').fill('სატესტო მაღაზიის პროდუქტი');
  await studio.locator('#studioProductForm select[name="category"]').selectOption('electronics');
  await studio.locator('#studioProductForm select[name="tree-level-0"]').selectOption('electronics--audio');
  await studio.locator('#studioProductForm select[name="tree-level-1"]').selectOption({label:'დინამიკები'});
  await studio.locator('#studioProductForm select[name="brandId"]').selectOption({label:'VioletSound'});
  await studio.locator('#studioProductForm input[name="price"]').fill('49.90');
  await studio.locator('#studioProductForm input[name="oldPrice"]').fill('59.90');
  await studio.locator('#studioProductForm textarea[name="description"]').fill('სატესტო პროდუქტის სრული აღწერა');
  for(const [name,path] of [['image1','beauty'],['image2','electronics'],['image3','tools']]){
    await studio.locator('#studioProductForm input[name="'+name+'"]').setInputFiles({
      name:'qa-'+name+'.png',mimeType:'image/png',buffer:readFileSync('assets/img/categories/'+path+'.png')
    });
  }
  await studio.locator('#studioProductForm button[type="submit"]').click();
  await studio.waitForFunction(expected=>document.querySelectorAll('.studio-product-row').length===expected,initialProductCount+1);
  assert.equal(await studio.locator('.studio-product-row').count(),initialProductCount+1,'Admin product creation failed');
  const addedCard=studio.locator('.studio-product-row').filter({hasText:'სატესტო მაღაზიის პროდუქტი'});
  assert.equal(await addedCard.locator('.studio-gallery-img').count(),3,'Product must show three uploaded PNG photos');
  assert.equal(await addedCard.locator('.studio-gallery-img.active').count(),1,'Gallery active photo missing');
  await addedCard.scrollIntoViewIfNeeded();
  await studio.locator('main.screen').evaluate(el=>{el.scrollTop=Math.max(0,el.scrollTop-105);});
  await addedCard.locator('.studio-gallery').click({position:{x:84,y:78}});
  assert.equal(await addedCard.locator('.studio-gallery').getAttribute('data-index'),'1','Gallery next button failed');
  await addedCard.locator('.studio-gallery').evaluate(node=>{
    node.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch',clientX:85,clientY:45}));
    node.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'touch',clientX:25,clientY:46}));
  });
  assert.equal(await addedCard.locator('.studio-gallery').getAttribute('data-index'),'2','Finger swipe failed');
  const fullImage=await addedCard.locator('.studio-gallery-img').first().evaluate(img=>getComputedStyle(img).objectFit);
  assert.equal(fullImage,'contain','Admin photos are cropped or zoomed');
  await studio.reload({waitUntil:'domcontentloaded'});
  await studio.waitForFunction(expected=>document.querySelectorAll('.studio-product-row').length===expected,initialProductCount+1);
  assert.equal(await studio.locator('.studio-product-row').count(),initialProductCount+1,'Admin product local persistence failed');
  await studio.waitForFunction(()=>[...document.querySelectorAll('.studio-product-row img')].some(img=>img.src.startsWith('blob:')&&img.complete&&img.naturalWidth>0));
  await studio.goto(BASE+'/#/results',{waitUntil:'domcontentloaded'});
  await studio.locator('.ref-product').first().waitFor();
  await studio.evaluate(()=>{const s=window.ShopEasyStudio.state;s.category='all';s.query='';s.discounted=false;s.order='default';window.ShopEasyStudio.render();});
  assert.ok(await studio.locator('.ref-product[aria-label="სატესტო მაღაზიის პროდუქტი"]').count()===1,'Published admin product missing from store');
  await studio.goto(BASE+'/#/seller-dashboard',{waitUntil:'domcontentloaded'});
  await studio.locator('.studio-seller-cta').waitFor();
  assert.ok(await studio.locator('.studio-action[data-act="route:seller-products"]').count()===1,'Seller quick links missing');
  await studio.locator('[data-act="p9-new-editor"]').first().click();
  await studio.locator('#p9ProductForm input[name="name"]').fill('გამყიდველის საცდელი პროდუქტი');
  await studio.locator('#p9ProductForm input[name="sku"]').fill('QA-SELLER-2026');
  await studio.locator('#p9ProductForm input[name="price"]').fill('66.50');
  await studio.locator('#p9ProductForm select[name="status"]').selectOption('active');
  for(const [name,path] of [['image1','electronics'],['image2','beauty']]){
    await studio.locator('#p9ProductForm input[name="'+name+'"]').setInputFiles({
      name:'seller-qa-'+name+'.png',mimeType:'image/png',buffer:readFileSync('assets/img/categories/'+path+'.png')
    });
  }
  await studio.locator('#p9ProductForm button[type="submit"]').click();
  await studio.waitForURL('**/#/seller-products');
  await studio.goto(BASE+'/#/results',{waitUntil:'domcontentloaded'});
  await studio.locator('.ref-product').first().waitFor();
  assert.ok(await studio.locator('.ref-product[aria-label="გამყიდველის საცდელი პროდუქტი"]').count()===1,'Seller active product not published locally');
  assert.equal(await studio.evaluate(()=>window.ShopEasyStudio.state.p8.sellerProducts===window.ShopEasyStudio.state.items),true,
    'Seller and Admin must share the identical product collection');
  // Offers page must contain discounted products only.
  await studio.goto(BASE+'/#/offers',{waitUntil:'domcontentloaded'});
  await studio.locator('.commerce-offers .ref-product').first().waitFor();
  assert.ok(await studio.locator('.commerce-offers .ref-product').count()>0,'Offer listings missing');
  assert.ok((await studio.locator('.commerce-offers').innerText()).includes('შემოთავაზებული პროდუქცია'),'Offer heading missing');
  assert.ok(await studio.locator('.commerce-offers .ref-pretitle').count()===0,'Old catalog heading must be removed');
  const offerIDs=await studio.locator('.commerce-offers .ref-product').evaluateAll(nodes=>nodes.map(el=>el.dataset.act.slice(8)));
  assert.ok(await studio.evaluate(ids=>ids.every(id=>{const p=window.ShopEasyStudio.state.items.find(x=>x.id===id);return p&&p.oldPrice>p.price;}),offerIDs),'Non-discounted products visible in offers');
  await studio.goto(BASE+'/#/popular',{waitUntil:'domcontentloaded'});
  await studio.locator('.commerce-popular .ref-product').first().waitFor();
  assert.equal(await studio.locator('.commerce-popular-title').count(),1,'Popular-only page missing');
  assert.equal(await studio.locator('.commerce-popular .p3-hero').count(),0,'Old hero should not appear on popular-only page');
  const popularCats=await studio.evaluate(()=>new Set([...document.querySelectorAll('.commerce-popular .ref-product')].map(e=>{
    const p=window.ShopEasyStudio.state.items.find(x=>x.id===e.dataset.act.slice(8));return p?.category;
  })).size);
  assert.ok(popularCats>=8,'Popular section must include all active categories');
  // Hero editor and nested catalog are accessible from the Admin Studio.
  await studio.goto(BASE+'/#/admin-banners',{waitUntil:'domcontentloaded'});
  await studio.locator('.commerce-banner-row').first().waitFor();
  assert.equal(await studio.locator('.commerce-banner-row').count(),4,'Editable default banners missing');
  await studio.locator('[data-act="banner-create"]').click();
  await studio.locator('#commerceBannerForm input[name="eyebrow"]').fill('QA შეთავაზება');
  await studio.locator('#commerceBannerForm textarea[name="title"]').fill('ბანერის სრული ტესტი');
  await studio.locator('#commerceBannerForm select[name="targetType"]').selectOption('popular');
  await studio.locator('#commerceBannerForm input[name="image"]').setInputFiles({
    name:'banner-qa.png',mimeType:'image/png',buffer:readFileSync('assets/img/categories/beauty.png')
  });
  await studio.locator('#commerceBannerForm button[type="submit"]').click();
  await studio.waitForFunction(()=>window.ShopEasyStudio.getBanners().length===5);
  assert.equal(await studio.locator('.commerce-banner-row').count(),5,'Banner creation failed');
  await studio.goto(BASE+'/#/admin-taxonomy',{waitUntil:'domcontentloaded'});
  await studio.locator('.tree-admin-row').first().waitFor();
  assert.ok(await studio.locator('.tree-admin-row').count()>=4,'Hierarchical admin tree empty');
  const taxonomyCount=await studio.evaluate(()=>window.ShopEasyTree?.countNodes());
  assert.ok(taxonomyCount>=700,'Expected large seeded marketplace taxonomy: '+taxonomyCount);
  await studio.locator('[data-act="tree-admin-add:electronics"]').click();
  await studio.locator('#treeAdminEditForm input[name="title"]').fill('ახალი QA ქვეტიპი');
  await studio.locator('#treeAdminEditForm input[name="image"]').setInputFiles({
    name:'tree-qa.png',mimeType:'image/png',buffer:readFileSync('assets/img/categories/beauty.png')
  });
  await studio.locator('#treeAdminEditForm button[type="submit"]').click();
  await studio.waitForFunction(()=>window.ShopEasyTree?.getTree().some(n=>n.title==='ახალი QA ქვეტიპი'));
  await studio.locator('.tree-admin-row').filter({hasText:'ახალი QA ქვეტიპი'}).first().waitFor();
  assert.ok((await studio.locator('.tree-admin-row').allTextContents()).some(t=>t.includes('ახალი QA ქვეტიპი')),'New nested subcategory not created');
  await studio.reload({waitUntil:'domcontentloaded'});
  await studio.locator('.tree-admin-row').first().waitFor();
  assert.ok((await studio.locator('.tree-admin-row').allTextContents()).some(t=>t.includes('ახალი QA ქვეტიპი')),'New nested subcategory was not persisted');
  const addedSubcategory=studio.locator('.tree-admin-row').filter({hasText:'ახალი QA ქვეტიპი'});
  await addedSubcategory.scrollIntoViewIfNeeded();
  await addedSubcategory.locator('.tree-admin-open').click();
  await studio.locator('.tree-admin-brands').waitFor();
  await studio.screenshot({path:'qa_screenshots/admin-taxonomy-390.png'});
  await studio.locator('[data-act^="tree-admin-brand-new:"]').click();
  await studio.locator('#treeAdminEditForm input[name="title"]').fill('QA Brand');
  await studio.locator('#treeAdminEditForm button[type="submit"]').click();
  assert.ok((await studio.locator('.tree-admin-brand b').allTextContents()).includes('QA Brand'),'Brand creation failed');
  await studio.reload({waitUntil:'domcontentloaded'});
  await studio.locator('.tree-admin-row').first().waitFor();
  await studio.locator('.tree-admin-row').filter({hasText:'ახალი QA ქვეტიპი'}).locator('.tree-admin-open').click();
  assert.ok((await studio.locator('.tree-admin-brand b').allTextContents()).includes('QA Brand'),'Brand was not persisted');
  await studio.goto(BASE+'/#/categories',{waitUntil:'domcontentloaded'});
  await studio.locator('[data-act="category:electronics"]').first().click();
  await studio.waitForURL(url=>url.hash.startsWith('#/browse-category'));
  await studio.locator('.tree-browse .tree-image-card').first().waitFor();
  assert.ok(await studio.locator('.tree-browse .tree-image-card').count()>=4,'Image-card category navigation missing');
  assert.equal(await studio.locator('.tree-browse .tree-card-art').first().evaluate(img=>getComputedStyle(img).objectFit),'contain',
    'Image cards must show complete original product illustration');
  await studio.goto(BASE+'/#/categories',{waitUntil:'domcontentloaded'});
  await studio.locator('[data-act="category:fashion"]').first().click();
  await studio.waitForURL(url=>url.hash.includes('cat=fashion'));
  await studio.locator('.tree-browse .tree-image-card').first().waitFor();
  const fashionAudience=await studio.locator('.tree-browse .tree-card-caption b').allTextContents();
  for(const segment of ['კაცი','ქალი','ბავშვი ბიჭი','ბავშვი გოგო']){
    assert.ok(fashionAudience.includes(segment),'Fashion audience missing: '+segment);
  }
  const compactRail=await studio.locator('.tree-cards-rail').first().evaluate(el=>{const r=el.querySelector('.tree-image-card').getBoundingClientRect();return {width:r.width,height:r.height,scroll:el.scrollWidth>el.clientWidth};});
  assert.ok(compactRail.width>compactRail.height&&compactRail.height<=120&&compactRail.scroll,'Compact landscape horizontal taxonomy cards missing');
  await studio.locator('[data-act="tree-see-all:categories"]').click();
  await studio.waitForURL(url=>url.hash.startsWith('#/tree-all')&&url.hash.includes('cat=fashion'));
  await studio.locator('.tree-all-grid .tree-all-card').first().waitFor();
  assert.equal(await studio.locator('.tree-all-card').count(),fashionAudience.length,'Full list must include every current subcategory');
  assert.equal(await studio.locator('.tree-all-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(/\s+/).length),2,'Full subcategory list must have two columns');
  assert.equal(await studio.locator('.bottom-nav .navitem').count(),5,'Full subcategory page lost bottom navigation');
  await studio.reload({waitUntil:'domcontentloaded'});
  await studio.locator('.tree-all-card').first().waitFor();
  await studio.locator('[data-act="tree-all-back"]').click();
  await studio.waitForURL(url=>url.hash.startsWith('#/browse-category')&&url.hash.includes('cat=fashion'));
  await studio.locator('[data-act="tree-open:fashion--women"]').click();
  await studio.waitForURL(url=>url.hash.includes('node=fashion--women'));
  await studio.locator('[data-act="tree-see-all:categories"]').click();
  await studio.waitForURL(url=>url.hash.startsWith('#/tree-all')&&url.hash.includes('node=fashion--women'));
  await studio.locator('.tree-all-grid [data-act="tree-open:fashion--women--shoes"]').click();
  await studio.waitForURL(url=>url.hash.includes('node=fashion--women--shoes'));
  await studio.locator('.tree-browse .tree-card-caption b').filter({hasText:'ბოტები'}).first().waitFor();
  assert.ok((await studio.locator('.tree-browse .tree-card-caption b').allTextContents()).includes('ბოტები'),
    'Third-level fashion shoe categories missing');
  await studio.screenshot({path:'qa_screenshots/fashion-women-shoes-390.png'});
  await studio.reload({waitUntil:'domcontentloaded'});
  await studio.locator('.tree-browse .tree-image-card').first().waitFor();
  assert.ok((await studio.locator('.tree-browse .tree-card-caption b').allTextContents()).includes('ბოტები'),
    'Deep category link not preserved on refresh');
  await studio.goto(BASE+'/#/detail?id=portable-speaker',{waitUntil:'domcontentloaded'});
  await studio.locator('.ref-detail-main').first().waitFor();
  assert.equal(await studio.evaluate(()=>window.ShopEasyStudio.state.product),'portable-speaker','Detail query ID not restored');
  await studio.locator('[data-act="detail-inc"]').first().click();
  await studio.reload({waitUntil:'domcontentloaded'});
  await studio.locator('.ref-detail-main').first().waitFor();
  assert.equal(await studio.evaluate(()=>window.ShopEasyStudio.state.product),'portable-speaker','Detail product lost on refresh');
  assert.equal(await studio.evaluate(()=>window.ShopEasyStudio.state.detailQty),2,'Detail quantity lost on refresh');
  await studio.close();

  await page.goto(BASE+'/#/detail',{waitUntil:'domcontentloaded'});
  await page.locator('.ref-detail-main').first().waitFor();
  await page.screenshot({path:'qa_screenshots/detail-390.png'});
  await page.goto(BASE+'/#/cart',{waitUntil:'domcontentloaded'});
  await page.locator('.ref-cart-item').first().waitFor();
  await page.screenshot({path:'qa_screenshots/cart-390.png'});
  await page.goto(BASE+'/#/profile',{waitUntil:'domcontentloaded'});
  await page.locator('.ref-profile-hero').first().waitFor();
  await page.screenshot({path:'qa_screenshots/profile-390.png'});
  await page.goto(BASE+'/#/checkout',{waitUntil:'domcontentloaded'});
  await page.locator('.ref-delivery').first().waitFor();
  await page.screenshot({path:'qa_screenshots/checkout-390.png'});
  await page.setViewportSize({width:360,height:780});
  await page.goto(BASE+'/#/home',{waitUntil:'domcontentloaded'});
  await page.locator('.ref-hero').first().waitFor();
  const narrow=await page.locator('.screen').first().evaluate(el=>el.scrollWidth-el.clientWidth);
  assert.ok(narrow<=1,'Horizontal overflow at 360px: '+narrow);
  await page.screenshot({path:'qa_screenshots/home-360.png'});

  // Palette regression: card shadows must be lilac and warm yellow, not black.
  const tone=await page.locator('.ref-product').first().evaluate(el=>getComputedStyle(el).boxShadow);
  assert.ok(tone.includes('151, 91, 217')&&tone.includes('246, 202, 111'),
    'Expected lavender/gold card shadow, received: '+tone);

  // History-aware return arrow: home -> categories -> back -> home.
  const backPage=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  backPage.on('pageerror',error=>errors.push(String(error.message)));
  await backPage.goto(BASE+'/#/home',{waitUntil:'domcontentloaded'});
  await backPage.locator('.bottom-nav .navitem[data-act="route:categories"]').click();
  await backPage.waitForURL('**/#/categories');
  await backPage.locator('.ref-back-button').first().click();
  await backPage.waitForURL('**/#/home');
  assert.equal(await backPage.locator('.ref-header').count(),1,'Header lost after return');

  // Contextual return: catalog -> product -> catalog.
  await backPage.locator('.ref-featured-heading [data-act="browse-all"]').click();
  await backPage.waitForURL('**/#/results');
  await backPage.locator('.ref-product').first().click();
  await backPage.waitForURL(url=>url.hash.startsWith('#/detail'));
  await backPage.locator('.ref-detail-toolbar .ref-back-button').click();
  await backPage.waitForURL('**/#/results');
  await backPage.screenshot({path:'qa_screenshots/back-results-390.png'});
  await backPage.close();

  // A directly-opened checkout must return to the safe cart screen, not an external page.
  const deepPage=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  deepPage.on('pageerror',error=>errors.push(String(error.message)));
  await deepPage.goto(BASE+'/#/checkout',{waitUntil:'domcontentloaded'});
  await deepPage.locator('.ref-back-button').first().click();
  await deepPage.waitForURL('**/#/cart');
  await deepPage.close();


  // New interactive experience checks (natural motion, not reduced motion).
  const ux=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'no-preference'});
  ux.on('pageerror',err=>errors.push(String(err.message)));
  await ux.goto(BASE+'/#/detail',{waitUntil:'domcontentloaded'});
  await ux.locator('.ref-detail-visual').waitFor();
  assert.equal(await ux.locator('.ref-detail-main').count(),1,'Gallery master image missing');
  assert.equal(await ux.locator('.ref-detail-thumbs button').count(),2,'Two authentic product angles required');
  assert.ok(await ux.locator('.ref-detail-expanded').count()>=2,'Product details missing');
  const src=await ux.locator('.ref-detail-main').getAttribute('src');
  // Automatic gallery rotation must show the second real PNG without zoom.
  await ux.waitForFunction(()=>document.querySelector('.ref-detail-visual')?.dataset.slide==='1',null,{timeout:7000});
  assert.notEqual(await ux.locator('.ref-detail-main').getAttribute('src'),src,'Automatic gallery rotation failed');
  assert.ok(await ux.locator('.ref-option-group').count()>=3,'Selectable electronics attributes missing');
  const firstGroup=ux.locator('.ref-option-group').first();
  if(await firstGroup.evaluate(el=>el.tagName==='DETAILS'&&!el.open))await firstGroup.locator('summary').click();
  const secondOption=firstGroup.locator('button:not(:disabled)').nth(1);
  await secondOption.click();
  assert.equal(await firstGroup.locator('button:not(:disabled)').nth(1).getAttribute('aria-pressed'),'true','Variant selection not persisted');
  const slideBefore=Number(await ux.locator('.ref-detail-visual').getAttribute('data-slide'));
  assert.equal(slideBefore,0,'Variant selection should reset gallery to first photograph');
  await ux.locator('.ref-gallery-next').click();
  assert.equal(Number(await ux.locator('.ref-detail-visual').getAttribute('data-slide')),(slideBefore+1)%2,'Gallery arrow not working');
  const hero=await ux.locator('.ref-detail-visual').boundingBox();
  await ux.mouse.move(hero.x+hero.width*.74,hero.y+hero.height*.56);
  await ux.mouse.down();
  await ux.mouse.move(hero.x+hero.width*.22,hero.y+hero.height*.56,{steps:9});
  await ux.mouse.up();
  assert.equal(Number(await ux.locator('.ref-detail-visual').getAttribute('data-slide')),(slideBefore+2)%2,'Swipe gesture did not advance');
  await ux.waitForTimeout(650);
  await ux.screenshot({path:'qa_screenshots/detail-new-390.png',fullPage:false});
  await ux.locator('.ref-header .ref-logo').click();
  await ux.waitForURL('**/#/home');
  await ux.locator('.ref-home-category-rail button').first().waitFor();
  const railWidth=await ux.locator('.ref-home-category-rail').evaluate(el=>({scroll:el.scrollWidth,client:el.clientWidth}));
  assert.ok(railWidth.scroll>railWidth.client,'Horizontal category rail is not scrollable');
  await ux.locator('.ref-home-category-rail').evaluate(el=>el.scrollLeft=el.scrollWidth);
  assert.ok((await ux.locator('.ref-home-category-rail').evaluate(el=>el.scrollLeft))>0,'Rail failed horizontal scroll');
  // A single viewed category: 60% electronics, 40% discovery from other categories.
  await ux.evaluate(()=>localStorage.setItem('se_categoryAffinity',JSON.stringify({electronics:10})));
  await ux.reload({waitUntil:'domcontentloaded'});
  await ux.locator('.ref-home .ref-product').first().waitFor();
  const feedIDs=await ux.locator('.ref-home .ref-product').evaluateAll(els=>els.slice(0,50).map(x=>x.dataset.act.split(':')[1]));
  const catalog=await (await ux.request.get(BASE+'/data.json')).json();
  const kinds=Object.fromEntries(catalog.products.map(p=>[p.id,p.category]));
  const familiar=feedIDs.filter(id=>kinds[id]==='electronics').length;
  const newFinds=feedIDs.filter(id=>kinds[id]!=='electronics').length;
  const catalogFamiliar=catalog.products.filter(p=>p.category==='electronics').length;
  assert.equal(familiar,Math.min(30,catalogFamiliar),'Personalized interest products must respect available stock: '+feedIDs);
  assert.equal(newFinds,50-familiar,'Missing discovery products in the first 50-item feed: '+feedIDs);

  // Phase 11: expanded catalog, real gallery images, 20-at-a-time feed, and details.
  assert.equal(catalog.products.length,catalog.productCount,'Catalog count mismatch');
  assert.ok(await ux.locator('.ref-home .ref-product').count()>=50,'Home should initially show at least 50 products');
  // No scroll or click required: the next batch loads on a timer.
  await ux.waitForFunction(()=>Number(document.querySelector('#refHomeProductGrid')?.dataset.loaded)>=100);
  // Allow the native document View Transition to finish replacing old/new DOM.
  await ux.waitForTimeout(1050);
  assert.ok(Number(await ux.locator('#refHomeProductGrid').getAttribute('data-loaded'))>=100,'Next 50 must load automatically');
  await ux.locator('.ref-featured-heading [data-act="browse-all"]').click();
  await ux.waitForURL('**/#/results');
  const productCard=ux.locator('.ref-product[data-act="product:portable-speaker"]').first();
  await productCard.waitFor();
  await productCard.click();
  await ux.waitForURL(url=>url.hash.startsWith('#/detail'));
  await ux.locator('.ref-detail-thumbs button').first().waitFor({timeout:15000});
  assert.equal(await ux.locator('.ref-detail-thumbs button').count(),2,'New products must use two real photo assets');
  // Returning to a previously visited product restores its last selected photo.
  await ux.locator('.ref-detail-thumbs button').first().click();
  assert.ok((await ux.locator('.ref-detail-main').getAttribute('src')).includes('portable-speaker-1.png'),'First image missing');
  assert.ok((await ux.locator('.ref-detail-expanded').filter({has:ux.getByRole('heading',{name:'პროდუქტის დეტალები',exact:true})}).innerText()).includes('დინამიკი'),'Product description missing');
  await ux.locator('.ref-gallery-next').click();
  assert.ok((await ux.locator('.ref-detail-main').getAttribute('src')).includes('portable-speaker-2.png'),'Gallery did not switch to second PNG');
  assert.ok((await ux.request.get(BASE+'/assets/img/catalog/portable-speaker-2.png')).ok(),'New PNG failed to load');

  await ux.waitForTimeout(530);
  await ux.screenshot({path:'qa_screenshots/home-rail-and-feed-390.png'});
  await ux.close();

  assert.equal(errors.length,0,'Browser errors: '+errors.join('; '));
  console.log('ShopEasy Reference Chromium smoke passed: homepage, cart, categories, all products and '+pages.length+' routes');
} finally {if(browser)await browser.close();server.kill();}
