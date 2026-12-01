import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
const PORT=8899;
const BASE='http://127.0.0.1:'+PORT;
const server=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
async function untilUp(){
  for(let i=0;i<60;i++){
    try {const response=await fetch(BASE+'/data.json');if(response.ok)return;}catch{}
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
  assert.equal(await page.locator('.statusbar').count(),0,'Fake iOS status bar was reintroduced');
  assert.equal(await page.locator('.ref-header').count(),1,'Sitewide header missing');
  assert.equal(await page.locator('.ref-slide-dots button').count(),4,'Four promo slides expected');
  assert.equal(await page.locator('.ref-category-tile').count(),8,'Home category rail should contain all 8 categories');
  assert.equal(await page.locator('.ref-home-category-rail img.ref-category-art').count(),8,'Home rail must reuse the exact eight category illustrations');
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
  assert.ok(metrics.railScroll,'Eight categories must scroll horizontally under რას ეძებ?');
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
  assert.equal(await page.locator('.ref-bigcategory').count(),8,'Category list missing');
  assert.equal(await page.locator('.ref-category-visual img.ref-category-art').count(),8,'Eight full-bleed category PNGs missing');
  assert.ok(await page.locator('.ref-category-visual img.ref-category-art').evaluateAll(imgs=>imgs.every(img=>getComputedStyle(img).objectFit==='contain')),
    'Large category cards must show complete PNG images without cropping');
  const categoryImages=await page.locator('.ref-category-visual img').evaluateAll(imgs=>imgs.map(img=>img.getAttribute('src')));
  assert.ok(categoryImages.every(src=>src.startsWith('assets/img/categories/')&&src.endsWith('.png')),'Category cards must use individual transparent PNG images');
  const fullBleed=await page.locator('.ref-bigcategory').first().evaluate(card=>{const img=card.querySelector('.ref-category-art'),visual=card.querySelector('.ref-category-visual'),caption=card.querySelector('b'),a=img.getBoundingClientRect(),v=visual.getBoundingClientRect(),t=caption.getBoundingClientRect();return a.width/v.width>0.98&&a.height/v.height>0.98&&a.bottom<=t.top+1;});
  assert.ok(fullBleed,'Category imagery does not fill the card up to its bottom label');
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
  await backPage.waitForURL('**/#/detail');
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
  assert.equal(await ux.locator('.ref-detail-thumbs button').count(),3,'Three gallery views missing');
  assert.ok(await ux.locator('.ref-detail-expanded').count()>=2,'Product details missing');
  const src=await ux.locator('.ref-detail-main').getAttribute('src');
  // The gallery is truly automatic without any thumbnail click.
  await ux.waitForFunction(()=>document.querySelector('.ref-detail-visual')?.dataset.slide==='1',null,{timeout:7000});
  await ux.locator('[data-act="color:pink"]').click();
  assert.equal(await ux.locator('.ref-detail-visual').getAttribute('data-tone'),'pink','Pink variant not applied');
  assert.equal(await ux.locator('.ref-detail-main').getAttribute('src'),src,'Changing color swapped the product/photo');
  assert.equal(await ux.locator('.ref-current-color').innerText(),'ვარდისფერი','Color text not updated');
  const slideBefore=Number(await ux.locator('.ref-detail-visual').getAttribute('data-slide'));
  await ux.locator('.ref-gallery-next').click();
  assert.equal(Number(await ux.locator('.ref-detail-visual').getAttribute('data-slide')),(slideBefore+1)%3,'Gallery arrow not working');
  assert.equal(await ux.locator('.ref-detail-visual').getAttribute('data-tone'),'pink','Slide change lost chosen color');
  const hero=await ux.locator('.ref-detail-visual').boundingBox();
  await ux.mouse.move(hero.x+hero.width*.74,hero.y+hero.height*.56);
  await ux.mouse.down();
  await ux.mouse.move(hero.x+hero.width*.22,hero.y+hero.height*.56,{steps:9});
  await ux.mouse.up();
  assert.equal(Number(await ux.locator('.ref-detail-visual').getAttribute('data-slide')),(slideBefore+2)%3,'Swipe gesture did not advance');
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
  const feedIDs=await ux.locator('.ref-home .ref-product').evaluateAll(els=>els.map(x=>x.dataset.act.split(':')[1]));
  const catalog=await (await ux.request.get(BASE+'/data.json')).json();
  const kinds=Object.fromEntries(catalog.products.map(p=>[p.id,p.category]));
  const familiar=feedIDs.filter(id=>kinds[id]==='electronics').length;
  const newFinds=feedIDs.filter(id=>kinds[id]!=='electronics').length;
  assert.equal(familiar,12,'60% interest feed incorrect: '+feedIDs);
  assert.equal(newFinds,8,'40% discovery feed incorrect: '+feedIDs);

  // Phase 11: expanded catalog, real gallery images, 20-at-a-time feed, and details.
  assert.equal(catalog.products.length,62,'Expected 62 demo products');
  assert.equal(await ux.locator('.ref-home .ref-product').count(),20,'Home should initially show 20 products');
  await ux.evaluate(()=>document.querySelector('[data-act="more-products"]')?.click());
  await ux.waitForFunction(()=>document.querySelectorAll('.ref-home .ref-product').length>=40);
  assert.equal(await ux.locator('.ref-home .ref-product').count(),40,'The next batch should add 20 products');
  await ux.locator('.ref-featured-heading [data-act="browse-all"]').click();
  await ux.waitForURL('**/#/results');
  const productCard=ux.locator('.ref-product[data-act="product:portable-speaker"]').first();
  await productCard.waitFor();
  await productCard.click();
  await ux.waitForURL('**/#/detail');
  await ux.locator('.ref-detail-thumbs button').first().waitFor({timeout:15000});
  assert.equal(await ux.locator('.ref-detail-thumbs button').count(),2,'New products must use two real photo assets');
  assert.ok((await ux.locator('.ref-detail-main').getAttribute('src')).includes('portable-speaker-1.png'),'First image missing');
  assert.ok((await ux.locator('.ref-detail-expanded').first().innerText()).includes('დინამიკი'),'Product description missing');
  await ux.locator('.ref-gallery-next').click();
  assert.ok((await ux.locator('.ref-detail-main').getAttribute('src')).includes('portable-speaker-2.png'),'Gallery did not switch to second PNG');
  assert.ok((await ux.request.get(BASE+'/assets/img/catalog/portable-speaker-2.png')).ok(),'New PNG failed to load');

  await ux.waitForTimeout(530);
  await ux.screenshot({path:'qa_screenshots/home-rail-and-feed-390.png'});
  await ux.close();

  assert.equal(errors.length,0,'Browser errors: '+errors.join('; '));
  console.log('ShopEasy Reference Chromium smoke passed: homepage, cart, categories, all products and '+pages.length+' routes');
} finally {if(browser)await browser.close();server.kill();}
