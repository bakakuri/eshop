const {chromium,devices}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {resolve,extname} from 'node:path';
const root=resolve(new URL('../public/',import.meta.url).pathname), host='https://shop.fixture.invalid';
const categories=[{id:'fashion',root_id:'fashion',parent_id:null,title:'ტანსაცმელი',image:'categories/fashion.png',enabled:true,position:0}];
const banners=[{id:'b1',discount:'Fixture first',eyebrow:'First',image:'shopping-bags.png',theme:'hero-sale',actionType:'categories',cta:'View categories',badge:'NEW',subline:'Fixture line',enabled:true},{id:'b2',discount:'Fixture second',eyebrow:'Second',image:'brand-bags.png',theme:'hero-bags',actionType:'offers',cta:'View sale',badge:'-10%',subline:'Second line',enabled:true}];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 for(const width of [360,1280]){
  const page=await browser.newPage({...(width===360?devices['iPhone SE']:{}),viewport:{width,height:800},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route(host+'/**',async route=>{
   const url=new URL(route.request().url()),path=url.pathname;
   if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'fixture-1',products:[],categories}});
   if(path==='/api/v1/banners')return route.fulfill({json:{banners}});
   if(path==='/api/v1/categories')return route.fulfill({json:{categories}});
   if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
   const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+'/'))return route.abort();
   try{const body=await readFile(file),type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';return route.fulfill({contentType:type,body});}
   catch{return route.fulfill({status:404});}
  });
  const a=page.locator('[data-storefront-carousel]');const title=a.locator('h2');
  await page.goto(host+'/#/categories');await a.getByText('Fixture first',{exact:true}).waitFor();await page.getByRole('group',{name:'ყველა კატეგორია'}).waitFor();
  assert.equal(await a.getAttribute('aria-label'),'კატეგორიების ბანერები');
  await a.getByRole('button',{name:'შემდეგი შეთავაზება'}).click();assert.equal(await title.textContent(),'Fixture second');
  const metrics=await a.evaluate(el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,overflow:el.closest('main').scrollWidth-el.closest('main').clientWidth}));
  assert.ok(metrics.height>=190&&metrics.width>200&&metrics.overflow<=1,JSON.stringify(metrics));
  await a.press('ArrowLeft');assert.equal(await title.textContent(),'Fixture first');
  await page.goto(host+'/#/home');await a.getByText('Fixture first',{exact:true}).waitFor();assert.equal(await a.getAttribute('aria-label'),'მთავარი გვერდის ბანერები');
  await a.getByRole('button',{name:'View categories'}).click();await page.waitForURL(/categories$/);
  assert.equal(await title.textContent(),'Fixture first');assert.deepEqual(errors,[]);
  console.log(width,'shared managed categories/home carousel + navigation PASS');await page.close();
 }
} finally {await browser.close();}
