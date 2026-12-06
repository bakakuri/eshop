import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||process.env.PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../public/',import.meta.url),host='https://eshop-five-puce.vercel.app';
const ids=['price','limited','empty','missing'];
const sellerId='aa111111-1111-4111-8111-111111111111',account={id:'ab111111-1111-4111-8111-111111111111',name:'Fixture',email:'fixture@example.invalid'};
const product=(id,price,stock)=>({id,title:'Fixture '+id,status:'active',category:'electronics',stock,price,currency:'GEL',sellerId,image:'brand-bags.png'});
const before=ids.map(id=>product(id,50,5)),after=[product('price',65,5),product('limited',50,1),product('empty',50,0)];
const cat={id:'electronics',root_id:'electronics',parent_id:null,title:'ელექტრონიკა',image:'brand-bags.png',enabled:true,position:0};
const fixtureCart={price:2,limited:3,empty:1,missing:1};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const signed of [false,true]){
  const page=await browser.newPage({viewport:{width:320,height:710},reducedMotion:'reduce',isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await page.addInitScript(()=>Object.defineProperty(window,'ShopEasyIntegratedTrial',{get:()=>false,set:()=>{}}));
  page.setDefaultTimeout(7500);
  let state={...fixtureCart},catalog=before,failedRemove=false,rejectRestore=false;
  await page.route(host+'/**',async r=>{
   const path=new URL(r.request().url()).pathname;
   if(path==='/data.json')return r.fulfill({json:{localBackend:true,version:'cart-change-test',currency:'GEL',products:catalog,categories:[cat]}});
   if(path==='/api/v1/auth/me')return r.fulfill({json:{user:signed?account:null}});
   if(path==='/api/v1/account/orders')return r.fulfill({json:{orders:[]}});
   if(path==='/api/v1/account/commerce'){
    assert.equal(signed,true);
    if(r.request().method()==='POST'){
     const {userId,action,key,quantity}=r.request().postDataJSON();assert.equal(userId,account.id);
     if(action==='remove'){
      if(failedRemove){failedRemove=false;return r.fulfill({status:503,json:{error:'fixture_failure'}});}
      const removedQuantity=state[key]||0;delete state[key];
      return r.fulfill({json:{cart:state,wishes:[],removedQuantity}});
     }
     if(action==='restore-cart-line'){
      assert.equal(key,'price');assert.equal(quantity,2);
      if(rejectRestore){rejectRestore=false;return r.fulfill({status:409,json:{error:'stock_limit'}});}
      assert.equal(Object.hasOwn(state,key),false);state[key]=quantity;
     }else throw Error('unexpected cart action '+action);
    }
    return r.fulfill({json:{cart:state,wishes:[]}});
   }
   if(path.startsWith('/api/'))return r.fulfill({status:404,json:{error:'fixture_only'}});
   try{
    const file=new URL('.'+(path==='/'?'/index.html':path),root);if(!file.href.startsWith(root.href))return r.abort();
    return r.fulfill({body:await readFile(file),contentType:types[extname(file.pathname)]||'application/octet-stream'});
   }catch{return r.fulfill({status:404});}
  });
  await page.goto(host+'/#/cart');
  if(!signed){
   await page.getByText('კალათა ცარიელია',{exact:true}).waitFor();
   await page.evaluate(cart=>localStorage.setItem('se_cart',JSON.stringify(cart)),fixtureCart);
   await page.reload();
  }
  await page.getByRole('heading',{name:'Fixture price'}).waitFor();
  assert.equal(await page.locator('[data-cart-issue]').count(),0);
  catalog=after;await page.reload();
  const price=page.locator('article').filter({has:page.getByRole('heading',{name:'Fixture price',exact:true})});
  const priceAlert=price.locator('[data-cart-issue=price]');
  await priceAlert.waitFor();
  assert.match(await priceAlert.textContent(),/₾50\.00 → ₾65\.00/);
  assert.match(await page.locator('[data-cart-issue=limited]').textContent(),/1/);
  assert.match(await page.locator('[data-cart-issue=unavailable]').textContent(),/კალათაში რჩება/);
  await page.getByRole('heading',{name:'მიუწვდომელი ნივთები'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.ShopEasyStudio.state.cart),fixtureCart);
  assert.equal(await page.locator('.se-cart-cta').isDisabled(),true);
  assert.equal(await page.evaluate(()=>window.ShopEasyStudio.checkoutFromCart()),null);
  for(const id of ['limited','empty'])await page.locator('[data-act="select:'+id+'"]').click();
  assert.equal(await page.locator('.se-cart-cta').isDisabled(),true);
  assert.equal(await page.evaluate(()=>window.ShopEasyStudio.checkoutFromCart()),null,'new price needs an explicit acknowledgement');
  await price.locator('[data-act="select:price"]').click();
  if(signed){
   failedRemove=true;await price.getByRole('button',{name:'წაშლა: Fixture price'}).click();
   await page.getByText('ცვლილება ვერ შეინახა',{exact:true}).waitFor();await price.waitFor();
   assert.equal(await page.locator('[data-act=cart-undo]').count(),0);
  }
  await price.getByRole('button',{name:'წაშლა: Fixture price'}).click();
  const undo=page.getByRole('button',{name:'დაბრუნება',exact:true});await undo.waitFor();
  assert.equal(await undo.evaluate(el=>el===document.activeElement),true);
  if(signed){
   rejectRestore=true;await undo.click();
   await page.getByText('ნივთი ვერ დაბრუნდა: ვარიანტი ან მარაგი შეიცვალა',{exact:true}).waitFor();
   assert.equal(state.price,undefined);await undo.waitFor();
  }
  await undo.click();await price.waitFor();
  assert.equal(await undo.count(),0);assert.equal(await price.locator('.ref-cart-qty strong').textContent(),'2');
  assert.equal(await price.locator('[data-act="select:price"]').getAttribute('aria-pressed'),'false');
  assert.match(await priceAlert.textContent(),/₾50\.00 → ₾65\.00/);
  await price.getByRole('button',{name:'ახალი ფასის დადასტურება',exact:true}).click();
  assert.equal(await priceAlert.count(),0);
  assert.equal(await price.locator('[data-act="select:price"]').evaluate(el=>el===document.activeElement),true);
  await price.locator('[data-act="select:price"]').click();
  assert.deepEqual(await page.evaluate(()=>window.ShopEasyStudio.checkoutFromCart()),{items:[{productId:'price',quantity:2,options:[]}]});
  await page.reload();await price.waitFor();assert.equal(await priceAlert.count(),0,'accepted price resets this browser session baseline');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  if(signed)assert.deepEqual(state,fixtureCart);
  else assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('se_cart'))),fixtureCart);
  await page.close();
  console.log('PASS '+(signed?'signed-in':'guest')+': price/stock/missing remain visible; blocked checkout; exact undo and selection');
 }
}finally{await browser.close();}
