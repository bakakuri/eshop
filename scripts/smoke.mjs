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
  assert.equal(await page.locator('.ref-category-tile').count(),4,'Home quick categories missing');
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
      columns:getComputedStyle(cats).gridTemplateColumns.split(' ').length};
  });
  assert.ok(metrics.overflow<=1,'Horizontal overflow '+JSON.stringify(metrics));
  assert.ok(metrics.heroHeight>=180&&metrics.heroHeight<=210,'Hero proportions '+JSON.stringify(metrics));
  assert.equal(metrics.columns,4,'Four compact category cards expected');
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
  await page.screenshot({path:'qa_screenshots/categories-390.png'});
  const pages=['home','categories','search','results','detail','cart','favorites','profile','checkout','login','register','admin-dashboard','seller-dashboard','b2b-dashboard'];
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

  assert.equal(errors.length,0,'Browser errors: '+errors.join('; '));
  console.log('ShopEasy Reference Chromium smoke passed: homepage, cart, categories, all products and '+pages.length+' routes');
} finally {if(browser)await browser.close();server.kill();}
