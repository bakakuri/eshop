import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {gzipSync} from 'node:zlib';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||process.env.PLAYWRIGHT_MODULE||'playwright');
const root=new URL('../public/',import.meta.url),host='https://catalog-pilot.invalid';
const store='11111111-1111-4111-8111-111111111111', color='group-color';
const category={id:'electronics',root_id:'electronics',parent_id:null,title:'ელექტრონიკა',image:'brand-bags.png',enabled:true,position:0};
const media=n=>'media/'+String(n).repeat(64)+'.png';
const fixture={
 id:'pilot-phone',title:'Apple iPhone 18 Pro Max',category:'electronics',categoryId:'electronics',status:'active',
 stock:8,price:50,oldPrice:70,currency:'GEL',brand:'Apple',sku:'A-1801',sellerId:store,image:media(1),images:[media(1)],
 specifications:{'ყუთის შიგთავსი':'• ტელეფონი\n- კაბელი; ინსტრუქცია；კაბელი'},
 optionGroups:[{id:color,label:'ფერი',values:['შავი','თეთრი','ლურჯი'],unavailableValues:['თეთრი']}],
 variants:[{options:{[color]:'შავი'},stock:4,images:[media(2),media(3),media(4)]},
  {options:{[color]:'თეთრი'},stock:4},{options:{[color]:'ლურჯი'},stock:4,price:60}],
};
const android={id:'android',title:'Android Smartphone 18',category:'electronics',categoryId:'electronics',status:'active',stock:1,price:89,
 oldPrice:89,currency:'GEL',brand:'Pocket',sku:'A-1810',sellerId:store,image:'brand-bags.png'};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
async function tab(width){
 const context=await browser.newContext({viewport:{width,height:800},isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce',serviceWorkers:'block'});
 const page=await context.newPage(), requests=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.setDefaultTimeout(7500);
 await page.route(host+'/**',async request=>{
  const url=new URL(request.request().url()),path=url.pathname;
  requests.push(path+url.search);
  const json=data=>request.fulfill({json:data});
  if(path==='/data.json')return json({localBackend:true,version:'pilot-fixture',currency:'GEL',products:[fixture,android],categories:[category]});
  if(path==='/api/v1/categories')return json({categories:[category]});
  if(/\/media\/[a-f0-9]{64}\.png$/.test(path))return request.fulfill({contentType:'image/png',body:await readFile(new URL('assets/img/brand-bags.png',root))});
  if(path.startsWith('/api/'))return request.fulfill({status:404,json:{error:'fixture_only'}});
  try{
   const file=new URL('.'+(path==='/'?'/index.html':path),root);
   if(!file.href.startsWith(root.href))return request.abort();
   return request.fulfill({body:await readFile(file),contentType:types[extname(file.pathname)]||'application/octet-stream'});
  }catch{return request.fulfill({status:404});}
 });
 return {page,context,requests};
}
try{
 const {page,context,requests}=await tab(360);
 const network=await context.newCDPSession(page);
 await network.send('Network.enable');
 await network.send('Network.setCacheDisabled',{cacheDisabled:true});
 await network.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200_000,uploadThroughput:90_000,connectionType:'cellular4g'});
 await page.goto(host+'/#/home');
 const search=page.locator('#seHomeSearch');
 await search.fill('აიფონი 18');
 const results=page.locator('#seHomeSearchResults');
 const iphone=results.getByRole('heading',{name:fixture.title,exact:true});
 await iphone.waitFor();
 assert.equal(await results.getByRole('heading',{name:android.title,exact:true}).count(),0);
 await search.fill('QZQZ');
 await results.getByText('პროდუქტი ვერ მოიძებნა',{exact:true}).waitFor();
 await results.getByRole('button',{name:'ძიების გასუფთავება'}).click();
 assert.equal(await search.inputValue(),'');
 assert.equal(await results.isVisible(),false);
 const initial=[...new Set(requests.map(x=>x.split('?')[0]))].filter(x=>/\.(?:js|css)$/.test(x));
 const bytes=(await Promise.all(initial.map(async p=>gzipSync(await readFile(new URL('.'+p,root))).length))).reduce((a,b)=>a+b,0);
 console.log('360px cold, throttled storefront fixture '+initial.length+' JS/CSS; '+bytes+' gzip bytes');
 await page.goto(host+'/#/browse-category?cat=electronics&q=%E1%83%90%E1%83%98%E1%83%A4%E1%83%9D%E1%83%9C%E1%83%98&minPrice=51&maxPrice=55');
 await page.getByText('შესაბამისი პროდუქტები ვერ მოიძებნა',{exact:true}).waitFor();
 await page.getByRole('button',{name:'მოშორება: მინ. ფასი: 51'}).click();
 await page.getByRole('heading',{name:fixture.title,exact:true}).waitFor();
 const hash=new URLSearchParams(new URL(page.url()).hash.split('?')[1]);
 assert.equal(hash.get('q'),'აიფონი');assert.equal(hash.get('maxPrice'),'55');assert.equal(hash.has('minPrice'),false);
 await page.goto(host+'/#/detail?id='+fixture.id);
 const detail=page.locator('main.ref-detail-upgraded');
 await detail.getByRole('heading',{name:fixture.title,exact:true}).waitFor();
 const main=detail.locator('.ref-detail-main');
 assert.equal(await main.getAttribute('fetchpriority'),'high');
 assert.equal(await main.getAttribute('loading'),'eager');
 assert.match(await main.getAttribute('src'),new RegExp(media(2)+'$'));
 assert.equal(await detail.locator('.ref-detail-thumb-image').first().getAttribute('fetchpriority'),'low');
 assert.match(await detail.locator('.ref-detail-thumb-image').nth(1).getAttribute('src'),/\?thumb=1$/);
 if(!requests.some(r=>r.endsWith(media(3)+'?thumb=1')))await page.waitForRequest(r=>r.url().endsWith(media(3)+'?thumb=1'));
 assert.equal(requests.some(r=>r.endsWith(media(3))),false,'cold load avoids downloading the second full PNG');
 assert.equal(await detail.getByRole('button',{name:/თეთრი.*მიუწვდომელია/}).isDisabled(),true);
 await detail.locator('details[data-detail-panel=spec] summary').click();
 assert.equal(await detail.getByRole('heading',{name:'რა მოყვება ყუთში',exact:true}).count(),1);
 assert.deepEqual(await detail.locator('.shop-detail-box li').allTextContents(),['ტელეფონი','კაბელი','ინსტრუქცია']);
 await detail.getByRole('button',{name:'ლურჯი',exact:true}).click();
 await detail.getByText('ნაჩვენებია საერთო ფოტო. ამ ფერის ფოტო ჯერ არ არის მითითებული.',{exact:true}).waitFor();
 const dialog=page.waitForEvent('dialog');
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true}));
 const copy=detail.getByRole('button',{name:'გაზიარება',exact:true}).click();
 const popped=await dialog,share=popped.defaultValue();
 await popped.dismiss();await copy;
 assert.deepEqual(JSON.parse(new URLSearchParams(new URL(share).hash.split('?')[1]).get('options')),[[color,'ლურჯი']]);
 const fresh=await tab(320);
 await fresh.page.goto(share);
 await fresh.page.getByRole('heading',{name:fixture.title,exact:true}).waitFor();
 assert.equal(await fresh.page.getByRole('button',{name:'ლურჯი',exact:true}).getAttribute('aria-pressed'),'true');
 assert.equal(await fresh.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await fresh.context.close();await context.close();
 for(const width of [320,390,900]){
  const layout=await tab(width);
  const p=layout.page;
  await p.goto(host+'/#/home');
  const card=p.locator('#refHomeProductGrid .se-luxe-card').first();
  await card.waitFor();
  assert.ok(layout.requests.some(path=>path==='/homepage-categories.css?v=42.19-compact-rails-shopper-ui'));
  await p.waitForFunction(()=>{const el=document.querySelector('.ref-home-intro');return el&&getComputedStyle(el).borderTopLeftRadius==='16px';});
  const photo=card.locator('.ref-product-png');
  assert.equal(await photo.evaluate(el=>getComputedStyle(el).objectFit),'contain');
  const buttons=await card.locator('.se-card-actions button').evaluateAll(nodes=>nodes.map(el=>{
    const rect=el.getBoundingClientRect();return {height:rect.height,width:rect.width,top:rect.top,right:rect.right,left:rect.left};
  }));
  assert.equal(buttons.length,2);
  assert.ok(buttons.every(x=>x.height>=44&&x.width>=44),JSON.stringify({width,buttons}));
  assert.ok(Math.abs(buttons[0].top-buttons[1].top)<1&&buttons[0].right<=buttons[1].left);
  const title=card.locator('h3');
  assert.equal(await title.evaluate(el=>getComputedStyle(el).webkitLineClamp),'2');
  await p.getByRole('button',{name:'ყველა კატეგორია'}).click();
  await p.getByRole('heading',{name:'კატეგორიები',exact:true}).waitFor();
  const heading=p.locator('.ref-simple-heading');
  const [back,label]=await Promise.all([heading.getByRole('button').boundingBox(),heading.getByRole('heading').boundingBox()]);
  assert.ok(label.x>=back.x+back.width&&label.x-(back.x+back.width)<=16);
  assert.equal(await p.locator('.ref-categories .se-luxe-card').count(),0);
  await p.getByRole('button',{name:'ელექტრონიკა',exact:true}).click();
  await p.locator('.tree-browse .se-luxe-card').first().waitFor();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await layout.context.close();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS 320/390/900px storefront stylesheet, uncropped product images, two-line titles, accessible side-by-side actions and category navigation.');
 console.log('PASS 320/360px matched variant media, missing-photo disclosure, unverified color unavailable, seller contents, Georgian/Latin search, independent filter removal and share in new context.');
}finally{await browser.close();}
