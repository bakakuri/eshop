import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PNG} from 'pngjs';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const scanner=(await import(process.env.ESHOP_QR_SCANNER_MODULE||'jsqr')).default;
const root=new URL('../../public/',import.meta.url),host='https://shop.fixture.invalid';
const html=await readFile(new URL('index.html',root),'utf8');
assert.match(html,/ShopEasyManagementAssets=/);
const actor='aa4a7575-bd12-4ca1-a1b0-0711da974600',store={id:'a23a7575-bd12-4ca1-a1b0-0711da974666',name:'Fixture seller',status:'approved'};
const product={id:'product-a',title:'Fixture public product',sku:'A',price:12,oldPrice:12,stock:5,status:'active',image:'brand-bags.png',images:['brand-bags.png'],description:'Original text',categoryId:'fixture',taxonomyNodeId:'fixture',currency:'GEL'};
const products=[product];
const categories=[{id:'fixture',title:'Fixture category',parent_id:null,terminal:true}];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium', args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'}),errors=[],actions=[];
page.on('pageerror',err=>errors.push(err.message));
const selected='media/'+'a'.repeat(64)+'.png';
const listing={store,products,categories,brands:[],categoryBrands:[],media:[{path:selected,filename:'Fixture uploaded photo',previewUrl:'/assets/img/brand-bags.png'}],editorDraft:null};
const uri='https://eshop-five-puce.vercel.app/#/detail?id='+product.id;
let draft=null;
const publishRevision='8f8a305e-354f-4702-ac70-c024023ffc0b';
try{
 await page.route(host+'/**',async route=>{
  const request=route.request(),p=new URL(request.url()).pathname;
  const json=(data,status=200)=>route.fulfill({status,json:data});
  if(p==='/')return route.fulfill({contentType:'text/html',body:html});
  if(p==='/data.json')return json({products, categories, localBackend:true,version:'fixture'});
  if(p==='/api/v1/auth/me')return json({user:{id:actor,name:'Seller',role:'customer'}});
  if(p==='/api/v1/account/commerce')return json({cart:[],wishlist:[]});
  if(p==='/api/v1/banners')return json({banners:[]});
  if(p==='/api/v1/seller/status')return json({store});
  if(p==='/api/v1/seller/catalog'){
   if(request.method()==='POST'){
    const b=request.postDataJSON();actions.push(b);
    if(b.entity==='revision'){
     const state=()=>({current:{base:'f'.repeat(64),description:product.description,images:product.images},draft,stale:false});
     if(b.action==='save')draft={base:b.data.base,description:b.data.description,images:b.data.images,revision:publishRevision};
     if(b.action==='publish'){product.description=draft.description;product.images=draft.images;draft=null;return json({liveRevision:{published:true}});}
     if(b.action==='qr')return json({liveRevision:{url:uri}});
     return json({liveRevision:state()});
    }
   }
   return json(listing);
  }
  if(p.startsWith('/api/'))return json({error:'fixture_only'},404);
  if(!/^\/[A-Za-z0-9._/-]+$/.test(p)||p.includes('..'))return route.abort();
  const types={js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2'};
  try{return route.fulfill({contentType:types[p.split('.').at(-1)]||'application/octet-stream',body:await readFile(new URL(p.slice(1),root))});}catch{return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/seller-products');
 const revision=page.getByRole('button',{name:'ახალი ვერსიის მონახაზი'});
 await revision.click();
 const modal=page.getByRole('dialog',{name:'საჯარო პროდუქტის ახალი ვერსია'});
 await modal.getByLabel('აღწერა').fill('Revised text <literal>');
 await modal.getByLabel('ფოტო ბიბლიოთეკიდან').selectOption(selected);
 await modal.getByRole('button',{name:'ფოტოს დამატება'}).click();
 await modal.locator('li').nth(1).getByRole('button',{name:'მთავარი'}).click();
 await modal.getByRole('button',{name:'მონახაზის შენახვა'}).click();
 await modal.getByText('მონახაზი შენახულია. საჯარო პროდუქტი უცვლელია.').waitFor();
 assert.equal(actions.at(-1).data.images[0],selected);
 assert.equal(product.description,'Original text');
 await modal.getByRole('button',{name:'დახურვა'}).click();
 await revision.click();
 await modal.getByRole('button',{name:'ახალი ვერსიის გამოქვეყნება'}).waitFor();
 assert.equal(await modal.getByLabel('აღწერა').inputValue(),'Revised text <literal>');
 page.once('dialog',d=>d.accept());
 await modal.getByRole('button',{name:'ახალი ვერსიის გამოქვეყნება'}).click();
 await modal.waitFor({state:'hidden'});
 assert.equal(actions.at(-1).data.revision,publishRevision);
 assert.equal(product.description,'Revised text <literal>');
 const downloaded=page.waitForEvent('download');
 await page.getByRole('button',{name:'QR კოდის ჩამოტვირთვა'}).click();
 const file=await downloaded;
 assert.equal(file.suggestedFilename(),'easyshop-product-a-qr.png');
 const png=PNG.sync.read(await readFile(await file.path()));
 const qr=scanner(Uint8ClampedArray.from(png.data),png.width,png.height);
 assert.equal(qr.data,uri);
 assert.deepEqual(errors,[]);
 console.log('360px seller creates, saves, resumes and publishes revision; PNG QR decodes offline to exact URL.');
}finally{await browser.close();}
