import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../public/',import.meta.url),host='https://shop.fixture.invalid';
const html=await readFile(new URL('index.html',root),'utf8');
assert.match(html,/ShopEasyManagementAssets=/);
const actor='aa4a7575-bd12-4ca1-a1b0-0711da974600', seller='e44a7575-bd12-4ca1-a1b0-0711da97461a';
const categories=[{id:'fashion',root_id:'fashion',parent_id:null,title:'ტანსაცმელი',image:'categories/fashion.png',enabled:true,position:0}];
const products=['guide-shoe','guide-case','guide-alternate'].map((id,i)=>({id,title:['Guide shoe','Guide case','Different size'][i],sku:'qa'+i,category:'fashion',
 categoryId:'fashion',brand:'Guide Brand',brandId:'1',image:'brand-bags.png',images:['brand-bags.png'],status:'active',stock:20,price:i===0?50:20,
 currency:'GEL',sellerId:seller,...(i===0?{sellerWarrantyPolicy:'12 თვე · მაღაზია <პირობები>'}:{}),...(i===2?{optionGroups:[{id:'size',label:'ზომა',values:['Medium','Large']}]}:{})}));
const guideResponse={history:[{observedAt:new Date().toISOString(),kind:'baseline',price:50,currency:'GEL'}],firstObservationAt:new Date().toISOString(),
 sizeGuide:{brand:'Guide Brand',category:'ტანსაცმელი',rows:[{size:'42 <literal>',foot:26.5}]},
 components:[{id:products[1].id,title:products[1].title,price:20,currency:'GEL',inStock:true,hasOptions:false},{id:products[2].id,title:products[2].title,price:24,currency:'GEL',inStock:true,hasOptions:true}]};
const type={js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2',webmanifest:'application/manifest+json'};
const writes=[],errors=[],calls=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
async function open(hash,user){
 const context=await browser.newContext({viewport:{width:360,height:800},reducedMotion:'reduce'}),page=await context.newPage();
 page.setDefaultTimeout(7500);page.on('pageerror',err=>errors.push(err.message));
 await page.route(host+'/**',async route=>{
  const request=route.request(),url=new URL(request.url()),p=url.pathname;
  const json=(data,status=200)=>route.fulfill({status,json:data});
  if(p==='/')return route.fulfill({contentType:'text/html',body:html});
  if(p==='/data.json')return json({products,categories,localBackend:true,version:'guides-fixture'});
  if(p==='/api/v1/categories')return json({categories});
  if(p==='/api/v1/auth/me')return user?json({user}):json({error:'not_authenticated'},401);
  if(p==='/api/v1/account/commerce')return json({cart:[],wishlist:[]});
  if(p==='/api/v1/storefront/product-guides')return json(guideResponse);
  if(p==='/api/v1/admin/product-guides'){
   calls.push(user?.founder??false);
   if(!user?.founder)return json({},403);
   const name=url.searchParams.get('type');
   if(request.method()==='POST'){writes.push(request.postDataJSON());return json({ok:true});}
   if(name==='options')return json({categories:[{id:'fashion',title:'ტანსაცმელი'}],brands:[{id:'1',title:'Guide Brand'}]});
   if(name==='size')return json({rows:[{size:'42',foot:26.5}]});
   if(name==='bundle')return json({componentIds:['guide-case']});
  }
  if(p==='/api/v1/admin')return json({products,categories,orders:[],brands:[],sellers:[],media:[],customers:[]});
  if(p==='/api/v1/banners')return json({banners:[]});
  if(p.startsWith('/api/'))return json({error:'fixture_only'},404);
  try{return route.fulfill({contentType:type[p.split('.').at(-1)]||'application/octet-stream',body:await readFile(new URL(p.slice(1),root))});}catch{return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/'+hash);
 await page.waitForFunction(()=>window.ShopEasyAccountLoading===false);
 return {page,context};
}
try{
 let {page,context}=await open('detail?id=guide-shoe',null);
 await page.getByText('გარანტიის პირობები',{exact:true}).click();
 const warranty=page.locator('[data-se-warranty]');
 await warranty.getByText('12 თვე · მაღაზია <პირობები>',{exact:true}).waitFor();
 assert.equal(await warranty.getByRole('link',{name:'მაღაზიის გვერდი'}).getAttribute('href'),'#/marketplace-store?id='+seller);
 await page.getByText('სრული სპეციფიკაციები',{exact:true}).click();
 await page.getByText('ფასის ისტორია · ბოლო 30 დღე',{exact:true}).click();
 await page.locator('[data-se-product-guides]').getByText(/პირველი ჩანაწერი/).first().waitFor();
 await page.getByText('ზომების გზამკვლევი (სმ)',{exact:true}).click();
 await page.getByRole('cell',{name:'42 <literal>'}).waitFor();
 await page.getByText('თავსებადი კომპლექტი',{exact:true}).click();
 await page.getByRole('checkbox',{name:'Guide case'}).check();
 assert.equal(await page.getByRole('checkbox',{name:'Different size'}).isDisabled(),true);
 await page.getByRole('button',{name:'პროდუქტი და არჩეული დამატებები კალათაში'}).click();
 const saved=await page.evaluate(()=>window.ShopEasyStudio.state.cart);
 assert.equal(saved['guide-shoe'],1);assert.equal(saved['guide-case'],1);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
 await page.goto(host+'/#/detail?id=guide-case');
 await page.getByText('გარანტიის პირობები',{exact:true}).click();
 await page.locator('[data-se-warranty]').getByText('ამ ნივთის საგარანტიო პირობები ჯერ არ არის მითითებული.').waitFor();
 await context.close();
 ({page,context}=await open('admin-products',{id:actor,name:'Founder',role:'customer',founder:true}));
 await page.getByText('ზომების გზამკვლევი და თავსებადი კომპლექტები',{exact:true}).click();
 await page.locator('[data-se-guide-size] [name=categoryId]').selectOption('fashion');
 await page.getByLabel('ბრენდი',{exact:true}).last().selectOption('1');
 const field=page.locator('[data-se-guide-size]').getByLabel('ტერფი',{exact:true});
 await field.fill('27');
 await page.getByRole('button',{name:'ცხრილის შენახვა'}).click();
 await page.getByText('შენახულია.',{exact:true}).waitFor();
 assert.deepEqual(writes[0],{type:'size',userId:actor,categoryId:'fashion',brandId:'1',rows:[{size:'42',foot:27}]});
 const bundle=page.locator('[data-se-guide-bundles]');
 await bundle.getByLabel('მთავარი პროდუქტი').selectOption('guide-shoe');
 await bundle.getByRole('checkbox',{name:'Guide case'}).waitFor();
 assert.equal(await bundle.getByRole('checkbox',{name:'Guide case'}).isChecked(),true);
 await bundle.getByRole('button',{name:'კომპლექტის შენახვა'}).click();
 await page.waitForFunction(()=>document.querySelector('[data-se-edit-information]').textContent==='შენახულია.');
 assert.deepEqual(writes[1],{type:'bundle',userId:actor,productId:'guide-shoe',componentIds:['guide-case']});
 assert.ok(calls.every(Boolean));assert.deepEqual(errors,[]);
 console.log('360px guide, observed price, component cart, and founder editor PASS');
 await context.close();
}finally{await browser.close();}
