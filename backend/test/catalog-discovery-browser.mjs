import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=resolve(fileURLToPath(new URL('../..',import.meta.url))),host='https://catalog-fixture.invalid';
const actor='11111111-1111-4111-8111-111111111111',storeId='22222222-2222-4222-8222-222222222222',listId='33333333-3333-4333-8333-333333333333',reviewId='44444444-4444-4444-8444-444444444444';
const user={id:actor,role:'customer',name:'Fixture',email:'fixture@example.invalid'};
const make=(id,title,price,extras)=>({id,title,name:title,sku:'sku-'+id,category:'electronics',categoryId:'electronics',status:'active',stock:4,price,oldPrice:price,currency:'GEL',brand:'Fixture',sellerId:storeId,image:'brand-bags.png',images:['brand-bags.png'],...extras});
const one=make('fixture-one','Fixture phone',95,{pickupAvailable:true,specifications:{'Model Number':'Exact-A12',Battery:'5000 mAh',Condition:'open-box','Box contents':'Phone; USB-C cable'},optionGroups:[{id:'memory',label:'Memory',values:['128 GB','256 GB']}],variants:[
 {id:'1',options:{memory:'128 GB'},price:95,oldPrice:95,stock:2},
 {id:'2',options:{memory:'256 GB'},price:125,oldPrice:125,stock:2}
]});
const two=make('fixture-two','Fixture phone Exact-A12 as descriptive text',100,{specifications:{Memory:'128 GB',Battery:'3200 mAh',Condition:'used'}});
const three=make('fixture-three','Fixture phone without stock',80,{stock:0,specifications:{Memory:'256 GB'}});
const categories=[{id:'electronics',root_id:'electronics',parent_id:null,title:'ელექტრონიკა',image:'brand-bags.png',enabled:true,position:0}];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'}), errors=[];const shareContext=await browser.newContext();const receiver=await shareContext.newPage();
const lists=[],photo={id:reviewId,rating:5,text:'Only photo review',hasPhoto:true},plain={id:'55555555-5555-4555-8555-555555555555',rating:5,text:'Text review',hasPhoto:false};
let account=user;
const route=async r=>{
 try{
  const req=r.request(),url=new URL(req.url()),path=url.pathname,body=req.method()==='POST'?req.postDataJSON():null;
  if(path==='/data.json')return r.fulfill({json:{localBackend:true,version:'catalog-test',currency:'GEL',products:[one,two,three],categories}});
  if(path==='/api/v1/categories')return r.fulfill({json:{categories}});
  if(path==='/api/v1/auth/me')return account?r.fulfill({json:{user:account}}):r.fulfill({status:401,json:{error:'unauthorized'}});
  if(path==='/api/v1/account/commerce')return r.fulfill({json:{cart:{},wishes:[]}});
  if(path==='/api/v1/account/wishlist-collections'){
   assert.equal(body?.userId||url.searchParams.get('userId'),actor);
   if(body?.action==='create')lists.push({id:listId,name:body.name,productIds:[]});
   if(body?.action==='add'){assert.equal(body.id,listId);lists[0].productIds.push(body.product);}
   if(body?.action==='rename')lists[0].name=body.name;
   if(body?.action==='remove')lists[0].productIds=[];
   if(body?.action==='delete')lists.length=0;
   return r.fulfill({json:{collections:lists}});
  }
  if(path==='/api/v1/storefront/engagement'){
   if(url.searchParams.get('view')==='photo-reviews')return r.fulfill({json:{reviews:[photo]}});
   return r.fulfill({json:{reviews:[plain],total:2,rating:5,variantRestock:[]}});
  }
  if(path.startsWith('/api/'))return r.fulfill({status:404,json:{error:'fixture_only'}});
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+'/'))return r.abort();
  let payload=await readFile(file);
  if(path==='/')payload=payload.toString().replace('<head>','<head><script>window.ShopEasyCloudBackend=true;window.ShopEasyLocalBackend=true;window.ShopEasyPublicStore=true;Object.defineProperty(navigator,"clipboard",{value:{writeText:async url=>window.copiedUrl=url}});</script>');
  const contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
  return r.fulfill({body:payload,contentType});
 }catch(error){if(error.code!=='ENOENT')errors.push(error.message);return r.fulfill({status:404});}
};
try{
 page.setDefaultTimeout(7500);page.on('pageerror',err=>errors.push(err.message));
 await page.route(host+'/**',route);await receiver.route(host+'/**',route);
 const go=async path=>{await page.evaluate(hash=>location.hash='#/'+hash,path);};
 const cards=()=>page.locator('main .ref-product');
 await page.goto(host+'/#/browse-category?cat=electronics');
 await cards().nth(2).waitFor();
 await page.locator('[data-catalog-quick=under100]').click();
 await page.waitForFunction(()=>document.querySelectorAll('main .ref-product').length===2);
 await page.locator('[data-catalog-quick=inStock]').click();
 await page.waitForFunction(()=>document.querySelectorAll('main .ref-product').length===1);
 await page.locator('[data-catalog-quick=pickup]').click();
 await page.locator('#seCatalogFilters summary').click();
 if(!await page.locator('[name=facet-memory]').isVisible())await page.locator('#seCatalogFilters summary').click();
 await page.locator('[name=facet-memory]').selectOption('256gb');
 await page.locator('#seCatalogFilterForm button[type=submit]').click();
 await page.getByText('შესაბამისი პროდუქტები ვერ მოიძებნა').waitFor();
 await page.locator('[data-catalog-quick=under100]').click();
 await cards().first().waitFor();
 await page.locator('[name=facet-battery]').selectOption('3200mah');
 await page.locator('#seCatalogFilterForm button[type=submit]').click();
 await page.getByText('შესაბამისი პროდუქტები ვერ მოიძებნა').waitFor();
 await go('browse-category?cat=electronics&q=exact-a12');
 await cards().nth(1).waitFor();
 assert.equal(await cards().first().getAttribute('data-act'),'product:'+one.id);
 for(const id of [one.id,two.id])await page.locator('[data-se-compare="'+id+'"]').click();
 await go('comparison');await page.locator('[data-se-compare-diff]').check();
 assert.equal(await page.locator('tbody th').getByText('ბრენდი',{exact:true}).count(),0);
 await page.locator('tbody th').getByText('მდგომარეობა',{exact:true}).waitFor();
 await go('detail?id='+one.id);
 await page.getByText('USB-C cable',{exact:true}).waitFor();
 await page.getByText('გახსნილი შეფუთვა',{exact:true}).first().waitFor();
 await page.locator('.shop-option-dropdown summary').click();
 await page.locator('[data-act="variant:0:1"]').click();
 await page.locator('[data-act=share]').click();
 const copied=await page.evaluate(()=>window.copiedUrl);
 assert.deepEqual(JSON.parse(new URLSearchParams(new URL(copied).hash.split('?')[1]).get('options')),[['memory','256 GB']]);
 await receiver.goto(copied);
 await receiver.locator('.shop-option-dropdown summary').getByText('256 GB').waitFor();
 await page.getByText('Text review',{exact:true}).waitFor();
 await page.locator('#se-eng-photo-only').click();
 await page.getByText('Only photo review',{exact:true}).waitFor();
 assert.equal(await page.getByText('Text review',{exact:true}).count(),0);
 await page.locator('#se-eng-photo-only').click();
 await page.getByText('Text review',{exact:true}).waitFor();
 await go('favorites');
 await page.locator('[data-se-recent] a').waitFor();
 await page.locator('[data-se-recent-clear]').click();
 await page.locator('[data-se-recent]').waitFor({state:'detached'});
 assert.equal(await page.evaluate(()=>localStorage.getItem('se_recently_viewed_v1')),null);
 await page.locator('[data-se-wishlist-form=create] input').fill('Purchases');
 await page.locator('[data-se-wishlist-form=create] button').click();
 await page.getByRole('heading',{name:'Purchases'}).waitFor();
 await go('detail?id='+one.id);
 await page.locator('[data-se-wishlist-form=add] select').selectOption(listId);
 await page.locator('[data-se-wishlist-form=add] button').click();
 await page.waitForFunction(()=>!document.querySelector('[data-se-wishlist-form=add] button')?.disabled);
 await go('favorites');
 await page.locator('[data-se-private-wishlist] a').getByText('Fixture phone',{exact:true}).waitFor();
 await page.locator('.se-extra-collection summary').click();
 await page.locator('[data-se-wishlist-form=rename] input').fill('Wishlist revised');
 await page.locator('[data-se-wishlist-form=rename] button').click();
 await page.getByRole('heading',{name:'Wishlist revised'}).waitFor();
 await page.locator('[data-se-wishlist-act=remove]').click();
 await page.locator('[data-se-wishlist-act=remove]').waitFor({state:'detached'});
 account=null;await page.reload();
 await page.locator('[data-se-private-wishlist] a[href="#/login"]').waitFor();
 assert.equal(await page.getByRole('heading',{name:'Wishlist revised'}).count(),0);
 assert.deepEqual(errors,[]);
 console.log('360px real facets and instant filters, exact model ranking, differences-only comparison, metadata, share deep-link in a fresh browser, photo review toggle, recent history and private wishlist UI passed');
}finally{await browser.close();}
