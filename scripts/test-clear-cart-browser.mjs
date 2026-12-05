import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||process.env.PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../public/',import.meta.url),host='https://eshop-five-puce.vercel.app';
const p={id:'cart-clear-phone',title:'Available fixture phone',status:'active',category:'electronics',stock:4,price:50,currency:'GEL',sellerId:'aa111111-1111-4111-8111-111111111111',image:'brand-bags.png'};
const category={id:'electronics',root_id:'electronics',parent_id:null,title:'ელექტრონიკა',image:'brand-bags.png',enabled:true,position:0};
const signed={id:'ab111111-1111-4111-8111-111111111111',name:'Test only',email:'example@example.invalid'};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const open='კალათის გასუფთავება',title='გავასუფთავოთ კალათა?',confirm='გაასუფთავე კალათა',empty='კალათა ცარიელია';
try{
 for(const [width,account] of [[320,null],[360,signed]]){
  const page=await browser.newPage({viewport:{width,height:720},reducedMotion:'reduce',isMobile:true,hasTouch:true,serviceWorkers:'block'});
  page.setDefaultTimeout(7500);
  const guestCart={...(!account?{[p.id]:1}:{}),'retired-fixture':2};let persisted={'retired-fixture':2};
  let clears=0,nextFailure=!!account;
  await page.addInitScript(cart=>{
   if(!sessionStorage.getItem('test-clear-init')){localStorage.setItem('se_cart',JSON.stringify(cart));sessionStorage.setItem('test-clear-init','1');}
  },guestCart);
  await page.route(host+'/**',async r=>{
   const path=new URL(r.request().url()).pathname;
   if(path==='/data.json')return r.fulfill({json:{localBackend:true,version:'clear-cart-test',currency:'GEL',products:[p],categories:[category]}});
   if(path==='/api/v1/auth/me')return r.fulfill({json:{user:account}});
   if(path==='/api/v1/account/commerce'){
    if(r.request().method()==='POST'){
     assert.ok(account);assert.deepEqual(r.request().postDataJSON(),{userId:account.id,action:'clear-cart'});++clears;
     if(nextFailure){nextFailure=false;return r.fulfill({status:503,json:{error:'fixture_failure'}});}
     persisted={};
    }
    return r.fulfill({json:{cart:persisted,wishes:[p.id]}});
   }
   if(path==='/api/v1/account/orders')return r.fulfill({json:{orders:[]}});
   if(path.startsWith('/api/'))return r.fulfill({status:404,json:{error:'fixture_only'}});
   try{
    const file=new URL('.'+(path==='/'?'/index.html':path),root);
    if(!file.href.startsWith(root.href))return r.abort();
    return r.fulfill({body:await readFile(file),contentType:types[extname(file.pathname)]||'application/octet-stream'});
   }catch{return r.fulfill({status:404});}
  });
  // Enter as a refresh once so the real new-document reset does not clear
  // intentionally prefilled guest fixture storage ahead of the test action.
  await page.goto(host+'/#/cart');
  if(!account){
   await page.getByRole('heading',{name:empty,exact:true}).waitFor();
   await page.evaluate(cart=>localStorage.setItem('se_cart',JSON.stringify(cart)),guestCart);
   await page.reload();
  }
  await page.getByRole('heading',{name:'მიუწვდომელი ნივთები'}).waitFor();
  if(!account)await page.getByRole('heading',{name:p.title}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const openButton=page.getByRole('button',{name:open,exact:true});
  await openButton.click();
  const dialog=page.getByRole('dialog',{name:title});
  await dialog.waitFor();
  assert.equal(await dialog.getByRole('button',{name:'დატოვე კალათა'}).evaluate(el=>el===document.activeElement),true);
  assert.equal(await dialog.evaluate(el=>el.scrollWidth>el.clientWidth),false);
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert.equal(clears,0);
  assert.equal(await openButton.evaluate(el=>el===document.activeElement),true);
  await openButton.click();
  if(account){
   await dialog.getByRole('button',{name:confirm}).click();
   await page.getByText('ცვლილება ვერ შეინახა',{exact:true}).waitFor();
   assert.deepEqual(persisted,{'retired-fixture':2});
   assert.equal(await dialog.isVisible(),true);
  }
  await dialog.getByRole('button',{name:confirm}).click();
  await page.getByRole('heading',{name:empty,exact:true}).waitFor();
  assert.equal(await page.getByRole('heading',{name:empty,exact:true}).evaluate(el=>el===document.activeElement),true);
  if(account){assert.equal(clears,2);assert.deepEqual(persisted,{});assert.deepEqual(await page.evaluate(()=>[...window.ShopEasyStudio.state.wishes]),[p.id]);}
  else {assert.equal(clears,0);assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('se_cart'))),{});}
  await page.reload();await page.getByRole('heading',{name:empty,exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:open,exact:true}).count(),0);
  console.log(`PASS ${width}px ${account?'signed-in only-stale cart':'guest cart'}: cancel, confirm, focus, persistence and no overflow`);
  await page.close();
 }
}finally{await browser.close();}
