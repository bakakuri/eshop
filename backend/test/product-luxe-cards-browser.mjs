import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,extname,resolve} from 'node:path';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=resolve('public'),host='https://luxe-fixture.invalid';
const opaque='7a85b97ad3e25762e32a98d6a31e43234d403142fa8e2e8f109b2a1ad16a6406';
const make=(id,x)=>({id,name:'სატესტო მოწყობილობა',title:'სატესტო მოწყობილობა',category:'electronics',status:'active',stock:15,price:89.9,oldPrice:109.9,rating:4.8,reviews:12,currency:'GEL',image:'brand-bags.png',images:['brand-bags.png','watch-yellow.png','headphones-purple.png'],sellerId:'sample-seller',...x});
const one=make('luxe-one',{optionGroups:[{id:'color',label:'ფერი',values:['იასამნისფერი','შავი'],imagesByValue:{'შავი':['headphones-black.png']}}],variants:[
 {id:'lavender',options:{color:'იასამნისფერი'},price:89.9,oldPrice:109.9,stock:3},
 {id:'noir',options:{color:'შავი'},price:118,oldPrice:118,stock:1}
]});
const two=make('luxe-two',{title:'საღამოს კაბა',image:'media/'+opaque+'.png',images:['media/'+opaque+'.png'],rating:0,reviews:0,stock:0,price:3400,oldPrice:3400});
const products=[one,two],categories=[{id:'electronics',root_id:'electronics',title:'ელექტრონიკა',image:'brand-bags.png',enabled:true}];
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
try{
 for(const width of [320,390,960]){
  const page=await browser.newPage({viewport:{width,height:820},reducedMotion:'reduce'});
  page.setDefaultTimeout(7500);page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async r=>{
   const url=new URL(r.request().url()),path=url.pathname;
   if(url.origin!==host)return r.abort();
   if(path==='/data.json')return r.fulfill({json:{localBackend:true,version:'luxe-fixture',currency:'GEL',products,categories}});
   if(path==='/api/v1/categories')return r.fulfill({json:{categories}});
   if(path.startsWith('/api/'))return r.fulfill({status:401,json:{error:'fixture_only'}});
   if(path.includes('/assets/img/media/'))return r.fulfill({body:await readFile(join(root,'assets/img/brand-bags.png')),contentType:'image/png'});
   const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+'/'))return r.abort();
   try{return await r.fulfill({body:await readFile(file),contentType:mime[extname(file)]||'application/octet-stream'});}
   catch{return r.fulfill({status:404});}
  });
  const a=page.locator('.se-luxe-card').filter({hasText:'სატესტო მოწყობილობა'}),b=page.locator('.se-luxe-card').filter({hasText:'საღამოს კაბა'});
  await page.goto(host+'/#/home');await a.waitFor();await b.waitFor();
  assert.match(await a.innerText(),/₾89\.90/);assert.match(await a.innerText(),/−18%/);
  assert.match(await a.innerText(),/12 შეფასება/);assert.doesNotMatch(await b.innerText(),/შეფასება|−\d+%/);
  assert.match(await b.innerText(),/ამოწურულია/);
  assert.ok(await b.getByRole('button',{name:'კალათაში დამატება'}).isDisabled());
  assert.equal(await b.locator('img.ref-product-png').getAttribute('src'),'/assets/img/card-cutouts/'+opaque+'.webp');
  await page.waitForFunction(()=>[...document.querySelectorAll('.se-luxe-card img.ref-product-png')].every(x=>x.complete&&x.naturalWidth>0));
  for(const l of [a,b]){
   assert.ok(await l.evaluate(card=>{
    const media=card.querySelector('.ref-product-image'),image=card.querySelector('.ref-product-png'),cta=card.querySelector('.se-card-buy'),bounds=card.getBoundingClientRect();
    const parent=card.closest('.screen');
    return card.scrollWidth<=card.clientWidth+1&&bounds.right<=parent.getBoundingClientRect().right+1&&getComputedStyle(image).objectFit==='contain'&&getComputedStyle(media).backgroundImage.includes('linear-gradient')&&cta.getBoundingClientRect().right<=bounds.right;
   }));
  }
  assert.ok(await a.getByRole('button',{name:'რჩეულებში დამატება'}).evaluate(el=>el.closest('.ref-product-image')!==null));
  assert.ok(await a.getByRole('button',{name:'მიწოდების პირობები'}).evaluate(el=>el.closest('.ref-product-image')!==null));
  assert.ok(await a.evaluate(el=>{
    const buy=el.querySelector('.se-card-buy').getBoundingClientRect(),cart=el.querySelector('.ref-cart-add').getBoundingClientRect();
    const arrows=el.querySelector('.se-home-photo-controls').getBoundingClientRect(),photo=el.querySelector('.ref-product-image').getBoundingClientRect();
    return Math.abs(buy.top-cart.top)<1&&buy.right<cart.left&&arrows.top-photo.top<10;
  }));
  await a.getByRole('button',{name:'შემდეგი ფოტო'}).click();
  await page.waitForFunction(()=>document.querySelector('.se-home-photo-count')?.textContent==='2 / 3');
  await a.getByRole('button',{name:'რჩეულებში დამატება'}).click();
  assert.equal(await a.getByRole('button',{name:'რჩეულებიდან წაშლა'}).getAttribute('aria-pressed'),'true');
  await a.getByRole('button',{name:'შავი'}).click();
  await a.getByText('₾118.00').waitFor();
  assert.equal(await a.locator('.se-card-sale').count(),0);
  assert.match(await a.locator('img.ref-product-png').getAttribute('src'),/headphones-black/);
  await a.getByRole('button',{name:'კალათაში დამატება'}).click();
  const cart=await page.evaluate(()=>JSON.parse(localStorage.getItem('se_cart')||'{}'));
  assert.ok(Object.entries(cart).some(([key,n])=>n===1&&decodeURIComponent(key).includes('შავი')));
  if(width===390&&process.env.ESHOP_CARD_SCREENSHOT){
   await page.evaluate(()=>document.querySelector('.se-luxe-card').scrollIntoView());
   await page.screenshot({path:process.env.ESHOP_CARD_SCREENSHOT});
  }
  await a.getByRole('button',{name:/შეიძინე ახლა/}).click();
  await page.waitForURL(/#\/detail\?id=luxe-one/);
  await page.locator('.se-purchase-cta').waitFor();
  if(width===390){
   await page.goto(host+'/#/browse-category?cat=electronics');
   await a.waitFor();
   await a.getByRole('button',{name:'მიწოდების პირობები'}).click();
   await page.waitForURL(/section=delivery/);
   await page.waitForFunction(()=>document.activeElement?.textContent==='მიწოდება და მომსახურება');
   await page.goto(host+'/#/browse-category?cat=electronics');
   await a.waitFor();
   await a.getByRole('button',{name:'იასამნისფერი'}).click();
   await a.getByRole('button',{name:'შემდეგი ფოტო'}).click();
   await page.waitForFunction(()=>document.querySelector('.se-home-photo-count')?.textContent==='2 / 3');
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS 320/390/960px: transparent cutout, responsive waves, exact variant price and media, gallery, favorite, exact cart selection, stock and purchase routing');
}finally{await browser.close();}
