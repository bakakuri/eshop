import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../public/',import.meta.url),host='https://shop.fixture.invalid';
const html=await readFile(new URL('index.html',root),'utf8');
assert.match(html,/ShopEasyManagementAssets=/);
const actor='aa4a7575-bd12-4ca1-a1b0-0711da974600',store={id:'a23a7575-bd12-4ca1-a1b0-0711da974666',name:'Fixture seller',status:'approved'};
const product={id:'product-a',title:'Fixture private product',sku:'A',price:12,oldPrice:12,stock:5,status:'draft',image:'brand-bags.png',images:['brand-bags.png'],categoryId:'fixture',taxonomyNodeId:'fixture',currency:'GEL'};
const products=[product];
const categories=[{id:'fixture',title:'Fixture category',parent_id:null,terminal:true}];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium', args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'}),errors=[],actions=[];
let quality={issues:['photo_missing','variant_price','variant_stock','variant_photo'],suggestions:['specifications'],variantIssues:[{options:{color:'შავი'},issues:['variant_price','variant_stock','variant_photo']}]};
page.on('pageerror',err=>errors.push(err.message));
try{
 await page.route(host+'/**',async route=>{
  const request=route.request(),p=new URL(request.url()).pathname;
  const json=(data,status=200)=>route.fulfill({status,json:data});
  if(p==='/')return route.fulfill({contentType:'text/html',body:html});
  if(p==='/data.json')return json({products:[],categories,localBackend:true,version:'fixture'});
  if(p==='/api/v1/auth/me')return json({user:{id:actor,name:'Seller',role:'customer'}});
  if(p==='/api/v1/account/commerce')return json({cart:[],wishlist:[]});
  if(p==='/api/v1/banners')return json({banners:[]});
  if(p==='/api/v1/seller/status')return json({store});
  if(p==='/api/v1/seller/catalog'){
   let extra={};
   if(request.method()==='POST'){
    const b=request.postDataJSON();actions.push(b);
    if(b.action==='quality')extra={quality};
    if(b.action==='schedule')product.schedule={state:'pending',publishAt:b.data.publishAt};
    if(b.action==='duplicate'){products.push({...product,id:'product-b',sku:'B',title:'Private duplicate',stock:0,schedule:null});extra={duplicateId:'product-b'};}
    if(b.action==='preview')extra={bulkPreview:b.data.rows.map(x=>({...x,title:products.find(p=>p.id===x.id).title,currency:'GEL'}))};
    if(b.action==='update'){product.stock=b.data.rows[0].stock;extra={bulkUpdated:[product.id]};}
   }
   return json({store,products,categories,brands:[],categoryBrands:[],media:[],editorDraft:null,...extra});
  }
  if(p.startsWith('/api/'))return json({error:'fixture_only'},404);
  if(!/^\/[A-Za-z0-9._/-]+$/.test(p)||p.includes('..'))return route.abort();
  const types={js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2'};
  try{return route.fulfill({contentType:types[p.split('.').at(-1)]||'application/octet-stream',body:await readFile(new URL(p.slice(1),root))});}catch{return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/seller-products');
 const review=page.getByRole('button',{name:'გადახედვა და გამოქვეყნება'});
 await review.click();
 await page.getByText('ატვირთე მინიმუმ ერთი ფოტო',{exact:true}).waitFor();
 await page.getByText('რომელი ვარიანტებია შესავსები',{exact:true}).waitFor();
 await page.getByText('მიუთითე ვარიანტის სწორი დადებითი ფასი',{exact:true}).waitFor();
 await page.getByText('შეავსე ვარიანტის სრული მარაგი',{exact:true}).waitFor();
 await page.getByText('მიუბი ვარიანტს შესაბამისი ფოტო',{exact:true}).waitFor();
 await page.getByText('შავი',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-review-publish]').count(),0);
 await page.locator('[data-review-close]').click();
 quality={issues:[],suggestions:['specifications']};
 await review.click();
 await page.getByText('გამოქვეყნების შემოწმება გავლილია.').waitFor();
 const requested=new Date(Date.now()+3600_000);
 const pad=n=>String(n).padStart(2,'0');
 const dateInput=`${requested.getFullYear()}-${pad(requested.getMonth()+1)}-${pad(requested.getDate())}T${pad(requested.getHours())}:${pad(requested.getMinutes())}`;
 await page.locator('[name=publishAt]').fill(dateInput);
 await page.getByRole('button',{name:'გამოქვეყნების დაგეგმვა'}).click();
 await page.getByText('დაგეგმილია:',{exact:false}).waitFor();
 assert.equal(actions.at(-1).data.publishAt,new Date(dateInput).toISOString());
 await page.getByRole('button',{name:'ასლის შექმნა'}).click();
 await page.getByText('Private duplicate',{exact:true}).waitFor();
 await page.getByRole('button',{name:'ფასები / მარაგი ერთიანად'}).click();
 await page.locator('input[name="stock:product-a"]').fill('9');
 await page.getByRole('button',{name:'ცვლილებების გადამოწმება'}).click();
 await page.getByText('მარაგი: 5 → 9',{exact:true}).waitFor();
 assert.equal(actions.at(-1).action,'preview');
 await page.getByRole('button',{name:'ყველას შენახვა'}).click();
 await page.getByText('ცვლილებები შენახულია ყველა არჩეულ პროდუქტზე.').waitFor();
 assert.equal(actions.at(-1).action,'update');
 assert.deepEqual(errors,[]);
 console.log('360px seller listing quality, unpublished duplicate, schedule, and server-generated bulk review PASS');
}finally{await browser.close();}
