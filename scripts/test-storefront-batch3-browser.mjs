const {chromium,devices}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const root=resolve(new URL('../public/',import.meta.url).pathname), host='https://test.shop.dev';
const actor='11111111-1111-4111-8111-111111111111',storeId='22222222-2222-4222-8222-222222222222',threadId='33333333-3333-4333-8333-333333333333',revision='44444444-4444-4444-8444-444444444444';
const product={id:'fixture-dress',sellerReturnsPolicy:'Actual seller returns',sellerWarrantyPolicy:'Actual seller warranty',title:'Fixture item',name:'Fixture item',sku:'qa-dress',category:'fashion',categoryId:'fashion',variantOptions:[],image:'brand-bags.png',images:['brand-bags.png'],status:'active',stock:4,price:42,oldPrice:42,currency:'GBP',sellerId:storeId};
const categories=[{id:'fashion',root_id:'fashion',parent_id:null,title:'ტანსაცმელი',image:'categories/fashion.png',enabled:true,position:0}];
const store={id:storeId,status:'approved',name:'Fixture Shop'}, user={id:actor,role:'customer',name:'Local Fixture',email:'seller@example.invalid'};
const th={id:threadId,createdAt:'2026-01-05T15:00:00Z',product:{...product,quantity:1,selected:[]},milestone:'awaiting_payment',quote:{total:45.25,shippingFee:3.25,subtotal:42,currency:'GBP'},participants:[{roles:['seller'],mine:true},{roles:['buyer'],mine:false}],agreement:{city:'თბილისი',country:'GE',method:'courier',conditions:'დარეკეთ მიღებამდე',etaEarliest:'2026-12-10',etaLatest:'2026-12-12'},canReply:true,nextMilestone:'paid'};
let draft=null,rate=null,applied=0;
const listings=[{...product,status:'draft',sku:'draft-fixture'}];const media=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 const page=await browser.newPage({...devices['iPhone SE'],viewport:{width:360,height:800},reducedMotion:'reduce'}), errors=[];page.setDefaultTimeout(10_000);page.on('pageerror',err=>errors.push(err.message));
 await page.route(host+'/**',async route=>{
  try {
   const req=route.request(),u=new URL(req.url()),path=u.pathname;
   if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'fixture-v1',products:[product],categories}});
   const d=req.method()==='POST'?req.postDataJSON():null;
   if(path==='/api/v1/auth/me')return route.fulfill({json:{user}});
   if(path==='/api/v1/account/commerce')return route.fulfill({json:{cart:{},wishes:[]}});
   if(path==='/api/v1/account/orders')return route.fulfill({json:{orders:[],chatOrders:[]}});
   if(path==='/api/v1/categories')return route.fulfill({json:{categories}});
   if(path==='/api/v1/seller/status')return route.fulfill({json:{store}});
   if(path==='/api/v1/seller/catalog'){
    assert.equal(u.searchParams.get('userId'),actor);
    const response={store,editorDraft:draft,products:listings,categories:categories.map(x=>({...x,terminal:true})),brands:[],media};
    if(d?.entity==='bulk'){
     assert.deepEqual(d.data.rows,[{id:product.id,expectedPrice:42,expectedOldPrice:42,expectedStock:4,price:38}]);
     if(d.action==='preview')return route.fulfill({json:{...response,bulkPreview:d.data.rows.map(row=>({...row,title:product.title,currency:product.currency}))}});
     assert.equal(d.action,'update');applied++;return route.fulfill({json:{...response,bulkUpdated:[product.id]}});
    }
    if(d?.entity==='product'&&d.action==='quality'){assert.deepEqual(d.data,{id:product.id});return route.fulfill({json:{...response,quality:{issues:[],suggestions:[]}}});}
    if(d?.entity==='product')throw Error('Must not publish user-facing fixture');

    if(d?.entity==='draft'){
     if(d.action==='save'){assert.equal(d.data.revision,draft?.revision??null);draft={revision,form:d.data.form,updatedAt:new Date().toISOString()};}
     else draft=null;
     return route.fulfill({json:{editorDraft:draft}});
    }
    if(d?.entity==='media'&&d.action==='upload'){
     assert.ok(d.data.base64.length>50);const hash=String(media.length+1).repeat(64),path='media/'+hash+'.png';
     const photo={path,hash,previewUrl:'/assets/img/brand-bags.png',filename:d.data.filename,archived:false};media.push(photo);
     return route.fulfill({json:{...response,uploadedMedia:photo}});
    }
    return route.fulfill({json:response});
   }
   if(path==='/api/v1/seller/delivery-rates'){
    assert.equal(u.searchParams.get('userId'),actor);
    if(d)rate=d;
    return route.fulfill({json:{stores:[store],storeId,rates:rate?[rate]:[]}});
   }
   if(path==='/api/v1/marketplace/delivery-cities'){
    assert.equal(u.searchParams.get('productId'),product.id);
    return route.fulfill({json:{cities:rate?.enabled?[{country:rate.country,city:rate.city}]:[]}});
   }
   if(path==='/api/v1/marketplace/delivery-quote'){
    assert.equal(u.searchParams.get('productId'),product.id);assert.equal(u.searchParams.get('country'),'GE');
    return route.fulfill({json:rate?.enabled&&u.searchParams.get('city')===rate.city?{status:'available',options:[{...rate,fee:rate.feeMinor/100}]}:{status:'not_configured',options:[]}});
   }
   if(path==='/api/v1/account/purchase-chats'){
    if(u.searchParams.has('summary'))return route.fulfill({json:{unread:0}});
    if(u.searchParams.has('id'))return route.fulfill({json:{thread:th,messages:[]}});
    return route.fulfill({json:{threads:[th]}});
   }
   if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
   const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+'/'))return route.abort();
   const body=await readFile(file),type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
   return route.fulfill({contentType:type,body});
  }catch(error){if(error.code!=='ENOENT')errors.push(error.message);return route.fulfill({status:404});}
 });
 const go=r=>page.goto(host+'/#/'+r);
 await go('seller-dashboard');
 await page.locator('[data-city-rates] summary').click();
 const form=page.locator('[data-city-manage-form]');await form.waitFor();
 for(const [k,v] of Object.entries({country:'GE',city:'თბილისი',fee:'3.25',minDays:'2',maxDays:'4'}))await form.locator('[name='+k+']').fill(v);
 await form.locator('[name=enabled]').check();
 await form.locator('button[type=submit]').click();
 await page.locator('[data-city-manage-status]').getByText('ტარიფი შენახულია.').waitFor();
 assert.equal(rate.feeMinor,325);
 await go('detail?id='+product.id);
 await page.getByText('მიწოდება და დაბრუნება',{exact:true}).click();
 const quote=page.locator('section[data-city-quote]');
 const city=quote.locator('[data-city-choose]');
 assert.equal(await quote.getAttribute('data-city-quote'),product.id);
 await city.selectOption({label:'თბილისი'});
 assert.equal(await city.inputValue(),'GE / თბილისი');
 await page.locator('[data-city-result]').getByText(/2–4 დღე/).waitFor();
 await go('purchase-chat?id='+threadId);
 await page.locator('.se-chat-agreement-pinned').getByText('დარეკეთ მიღებამდე',{exact:true}).waitFor();
 assert.ok(await page.locator('.se-chat-agreement-pinned summary').getByText(/45[.,]25/).count());
 await go('seller-products');
 await page.locator('[data-act^="local-seller-catalog-preview:"]').click();
 const savedDialog=page.locator('#seSellerPreview');
 await savedDialog.getByText('Actual seller warranty',{exact:true}).waitFor();
 await savedDialog.locator('[data-review-publish]').waitFor();
 assert.equal(await savedDialog.locator('[data-act],[data-city-quote]').count(),0);
 await savedDialog.locator('[data-review-close]').click();
 await page.locator('[data-act="local-seller-catalog-bulk-open"]').click();
 await page.locator('#seSellerBulkForm input[name="price:fixture-dress"]').fill('38');
 await page.locator('#seSellerBulkForm button[type=submit]').click();
 assert.equal(applied,0);
 await page.locator('[data-act="local-seller-catalog-bulk-apply"]').click();
 await page.waitForFunction(()=>document.body.textContent.includes('ცვლილებები შენახულია ყველა არჩეულ პროდუქტზე'));
 assert.equal(applied,1);

 await page.locator('[data-act=local-seller-catalog-new]').click();
 await page.locator('[data-act=local-seller-catalog-preview-edit]').click();
 const incomplete=page.locator('#seSellerPreview');
 await incomplete.getByText('გამოქვეყნებამდე შეავსე',{exact:true}).waitFor();
 assert.equal(await incomplete.locator('[data-review-publish]').count(),0);
 await incomplete.locator('[data-review-close]').click();

 await page.locator('#seSeller_title').fill('My incomplete item');
 const file=page.locator('#seSellerUploadFile');
 await file.setInputFiles({name:'one.png',mimeType:'image/png',buffer:await readFile(root+'/assets/img/brand-bags.png')});
 await page.locator('[data-act=local-seller-catalog-upload]').click();
 await page.waitForFunction(()=>document.querySelector('.se-seller-gallery-photo'));
 assert.equal(media.length,1);
 await page.locator('[data-act=local-seller-catalog-save-partial]').click();
 await page.waitForFunction(()=>document.body.textContent.includes('პირადი მონახაზი შენახულია'));
 assert.deepEqual(draft.form.images,[media[0].path]);
 await page.reload();
 await page.locator('[data-act=local-seller-catalog-resume-partial]').click();
 assert.equal(await page.locator('#seSeller_title').inputValue(),'My incomplete item');
 await page.locator('.se-seller-gallery-photo').first().waitFor();
 assert.deepEqual(errors,[]);
 console.log('360px seller private review, listed policy, bulk confirmation, previous delivery/agreements/draft gallery PASS');
}finally{await browser.close();}
