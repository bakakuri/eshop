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
  await page.locator('.ae-product').first().waitFor({timeout:15000});
  assert.equal(await page.locator('.statusbar').count(),0,'Fake iOS status bar was reintroduced');
  assert.equal(await page.locator('.ae-category').count(),4,'Home quick categories missing');
  assert.ok(await page.locator('.ae-product').count()>=6,'Featured catalog empty');
  mkdirSync('qa_screenshots',{recursive:true});
  await page.screenshot({path:'qa_screenshots/home-390.png'});
  const metrics=await page.evaluate(()=>{
    const hero=document.querySelector('.ae-hero');
    const card=document.querySelector('.ae-product');
    const cats=document.querySelector('.ae-categories');
    return {overflow:document.documentElement.scrollWidth-window.innerWidth,
      heroHeight:Math.round(hero.getBoundingClientRect().height),
      productWidth:Math.round(card.getBoundingClientRect().width),
      columns:getComputedStyle(cats).gridTemplateColumns.split(' ').length};
  });
  assert.ok(metrics.overflow<=1,'Horizontal overflow '+JSON.stringify(metrics));
  assert.ok(metrics.heroHeight>=180&&metrics.heroHeight<=210,'Hero proportions '+JSON.stringify(metrics));
  assert.equal(metrics.columns,4,'Four compact category cards expected');
  await page.locator('.ae-pager button').nth(1).click();
  assert.ok(await page.locator('.ae-hero .ae-purple-dot').count()===1,'Slide decoration disappeared');
  assert.ok((await page.locator('.ae-hero .banner-headphones').getAttribute('src')).includes('earbuds.png'),'Carousel did not switch product');
  await page.locator('.ae-pager button').first().click();
  const firstProduct=page.locator('.ae-product').first();
  const screen=page.locator('.screen').first();
  await screen.evaluate(el=>el.scrollTop=215);
  const oldScroll=await screen.evaluate(el=>el.scrollTop);
  await firstProduct.locator('.ae-add').click();
  assert.ok((await screen.evaluate(el=>el.scrollTop))>=oldScroll-30,'Adding to cart resets scroll');
  await page.locator('.ae-products-title button[data-act="browse-all"]').click();
  await page.waitForURL('**/#/results');
  await page.locator('.result-item').first().waitFor({timeout:10000});
  assert.ok(await page.locator('.result-item').count()>=6,'Browse all did not display results');
  await page.goto(BASE+'/#/categories',{waitUntil:'domcontentloaded'});
  await page.locator('.ae-category-large').first().waitFor();
  assert.equal(await page.locator('.ae-category-large').count(),8,'Category list missing');
  await page.screenshot({path:'qa_screenshots/categories-390.png'});
  const pages=['home','results','cart','profile','detail','checkout','admin-dashboard','seller-dashboard','b2b-dashboard'];
  for(const name of pages){
    await page.goto(BASE+'/#/'+name,{waitUntil:'domcontentloaded'});
    await page.locator('main.screen').first().waitFor({timeout:10000});
    assert.ok((await page.locator('main.screen').first().innerText()).trim().length>0,'Empty route '+name);
  }
  assert.equal(errors.length,0,'Browser errors: '+errors.join('; '));
  console.log('ShopEasy Atelier Chromium smoke passed: homepage, cart, categories, all products and '+pages.length+' routes');
} finally {if(browser)await browser.close();server.kill();}
