import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, resolve } from 'node:path';

const { chromium }=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=fileURLToPath(new URL('../public/',import.meta.url));
const host='http://localhost:19194';
const sellerId='22222222-2222-4222-8222-222222222222';
const categories=[{id:'keyboard',root_id:'keyboard',parent_id:null,title:'კლავიატურები',enabled:true}];
const p={id:'fixture-keyboard',title:'Orivexa Desk D2 · მექანიკური კლავიატურა',sku:'ES-KEY-332',description:'კომპაქტური კლავიატურა ალუმინის კორპუსით.',specifications:{ტიპი:'მექანიკური',კავშირი:'USB-C',განლაგება:'75% ANSI',ფერი:'გრაფიტისფერი'},category:'keyboard',categoryId:'keyboard',brand:'Orivexa Desk',images:['catalog/mechanical-keyboard-1.png','catalog/mechanical-keyboard-2.png'],image:'catalog/mechanical-keyboard-1.png',price:89.90,oldPrice:109.90,stock:10,currency:'GEL',status:'active',sellerId};
const products=[p,{...p,id:'fixture-related',title:'მსგავსი კლავიატურა',price:75}];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
try {
 for(const width of [320,390,1100]){
  const page=await browser.newPage({viewport:{width,height:820},deviceScaleFactor:1,isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce'});
  page.setDefaultTimeout(7500);
  page.on('pageerror',error=>errors.push(error.message));
  await page.route(host+'/**',async route=>{
   try{
    const path=new URL(route.request().url()).pathname;
    if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'detail-studio',products,categories}});
    if(path==='/api/v1/categories')return route.fulfill({json:{categories}});
    if(path==='/api/v1/auth/me')return route.fulfill({status:401,json:{error:'unauthorized'}});
    if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
    const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root))return route.abort();
    const contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
    return await route.fulfill({body:await readFile(file),contentType});
   }catch(error){if(error.code!=='ENOENT')errors.push(error.message);return route.fulfill({status:404});}
  });
  await page.goto(host+'/#/detail?id='+p.id);
  const detail=page.locator('.se-detail-studio');
  await detail.getByRole('heading',{name:p.title}).waitFor();
  assert.equal(await detail.locator('.ref-detail-main').evaluate(e=>e.complete&&e.naturalWidth>0),true);
  assert.match(await detail.locator('.ref-detail-cost strong').innerText(),/89[.,]90/);
  assert.equal(await detail.locator('.shop-detail-keyfacts dd').count(),4);
  assert.equal(await detail.getByRole('heading',{name:'შესაძლოა მოგეწონოს'}).count(),1);
  assert.equal(await detail.evaluate(e=>[...e.querySelectorAll('h1,h2,.ref-detail-cost')].every(x=>x.scrollWidth<=x.clientWidth+1)),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
  if(process.env.DETAIL_TEST_SCREENSHOTS)await page.screenshot({path:'/tmp/easy-detail-'+width+'.png'});
  const specs=detail.locator('details[data-detail-panel=spec]');
  assert.equal(await specs.getAttribute('open'),null);
  await specs.locator('summary').click();
  assert.equal(await specs.getByText('ES-KEY-332',{exact:true}).isVisible(),true);
  assert.equal(await specs.getByText('USB-C',{exact:true}).count(),0);
  await detail.locator('[data-act=detail-reviews]').click();
  assert.equal(await page.locator('#se-product-reviews').evaluate(el=>el===document.activeElement),true);
  assert.equal(await detail.locator('[data-se-detail-engagement]').count(),1);
  await detail.locator('[data-act=detail-inc]').click();
  assert.equal(await detail.locator('.ref-stepper span').innerText(),'2');
  const dialog=page.locator('dialog.shop-gallery-dialog');
  await detail.getByRole('button',{name:'ფოტოს სრულად ნახვა'}).click();
  await dialog.waitFor();
  assert.equal(await dialog.locator('[data-zoom-count]').innerText(),'1 / 2');
  const stage=await dialog.locator('.shop-zoom-stage').boundingBox();
  const prev=dialog.getByRole('button',{name:'წინა ფოტო',exact:true});
  const next=dialog.getByRole('button',{name:'შემდეგი ფოტო',exact:true});
  const left=await prev.boundingBox(),right=await next.boundingBox();
  assert.ok(left.x-stage.x<12&&stage.x+stage.width-(right.x+right.width)<12&&right.x>left.x+stage.width/2);
  assert.match(await next.evaluate(e=>getComputedStyle(e).backgroundColor),/rgba.*0\.32/);
  if(process.env.DETAIL_TEST_SCREENSHOTS)await page.screenshot({path:'/tmp/easy-detail-zoom-'+width+'.png'});
  await next.click();
  assert.equal(await dialog.locator('[data-zoom-count]').innerText(),'2 / 2');
  await prev.click();
  assert.equal(await dialog.locator('[data-zoom-count]').innerText(),'1 / 2');
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert.equal(await page.locator('.se-detail-dock [data-act=purchase-chat-open]').isEnabled(),true);
  assert.equal(await page.locator('.se-detail-dock .se-purchase-cart').isEnabled(),true);
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('320, 390, 1100px detail studio: images, price, no overflow, quick facts, specs, quantity, zoom navigation and purchase controls PASS');
}finally{await browser.close();}
