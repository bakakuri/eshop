import assert from 'node:assert/strict';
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
  await page.locator('.premium-product').first().waitFor({timeout:15000});
  assert.equal(await page.locator('.statusbar').count(),0,'Fake iOS status bar was reintroduced');
  assert.equal(await page.locator('.premium-category').count(),4,'Home quick categories missing');
  assert.ok(await page.locator('.premium-product').count()>=6,'Featured catalog empty');
  const firstProduct=page.locator('.premium-product').first();
  const screen=page.locator('.screen').first();
  await screen.evaluate(el=>el.scrollTop=215);
  const oldScroll=await screen.evaluate(el=>el.scrollTop);
  await firstProduct.locator('.premium-add').click();
  assert.ok((await screen.evaluate(el=>el.scrollTop))>=oldScroll-30,'Adding to cart resets scroll');
  await page.locator('.premium-link[data-act="browse-all"]').click();
  await page.waitForURL('**/#/results');
  await page.locator('.result-item').first().waitFor({timeout:10000});
  assert.ok(await page.locator('.result-item').count()>=6,'Browse all did not display results');
  await page.goto(BASE+'/#/categories',{waitUntil:'domcontentloaded'});
  await page.locator('.premium-big-category').first().waitFor();
  assert.equal(await page.locator('.premium-big-category').count(),8,'Category list missing');
  const pages=['home','results','cart','profile','detail','checkout','admin-dashboard','seller-dashboard','b2b-dashboard'];
  for(const name of pages){
    await page.goto(BASE+'/#/'+name,{waitUntil:'domcontentloaded'});
    await page.locator('main.screen').first().waitFor({timeout:10000});
    assert.ok((await page.locator('main.screen').first().innerText()).trim().length>0,'Empty route '+name);
  }
  assert.equal(errors.length,0,'Browser errors: '+errors.join('; '));
  console.log('ShopEasy Chromium smoke passed: homepage, cart, categories, all products and '+pages.length+' routes');
} finally {if(browser)await browser.close();server.kill();}
