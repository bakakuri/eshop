import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../public/',import.meta.url),host='https://shop.fixture.invalid';
const html=await readFile(new URL('index.html',root),'utf8');
assert.match(html,/ShopEasyManagementAssets=/);
const actor='aa4a7575-bd12-4ca1-a1b0-0711da974600',token='test-precise-preview',assetId='a'.repeat(64),posts=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium', args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
const stockPosts=[],stockExpected={revision:'b'.repeat(64),onHand:3,reserved:1,variants:[{id:'22',onHand:3,reserved:1}]};
async function setup(founder){
 const page=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'});
 page.on('pageerror',err=>errors.push(err.message));
 await page.route(host+'/**',async route=>{
  const r=route.request(),u=new URL(r.url()),p=u.pathname;
  const json=(data,status=200)=>route.fulfill({status,json:data});
  if(p==='/')return route.fulfill({contentType:'text/html',body:html});
  if(p==='/data.json')return json({products:[],categories:[],localBackend:true,version:'fixture'});
  if(p==='/api/v1/auth/me')return json({user:founder?{id:actor,name:'Founder',role:'customer',founder:true}:{id:actor,name:'Staff',assignedRole:'catalog_manager'}});
  if(p==='/api/v1/admin/stock-verification'){
   assert.equal(u.searchParams.get('userId'),actor);
   if(!founder)return json({error:'founder_required'},403);
   if(r.method()==='POST'){stockPosts.push(r.postDataJSON());return json({ok:true,productId:'p-test',verifiedVariants:1});}
   assert.equal(u.searchParams.get('productId'),'p-test');
   return json({ok:true,productId:'p-test',expected:stockExpected});
  }
  if(p==='/api/v1/admin/catalog-ops'){
   assert.equal(u.searchParams.get('userId'),actor);
   if(!founder)return json({error:'founder_required'},403);
   if(r.method()==='POST'){
    const body=r.postDataJSON();posts.push(body);
    if(body.action==='apply')return json({changed:2,impacted:0});
    if(body.entity==='price')return json({entity:'price',token,changes:[{id:body.edits[0].id,title:'Fixture price',currency:'GEL',
     before:20,after:body.edits[0].price,beforeOldPrice:20,afterOldPrice:body.edits[0].price}],impacts:[]});
    return json({entity:body.entity,token,changes:[
     {id:'fixture-one',before:'ძველი 1',after:body.edits[0].title},
     {id:'fixture-two',before:'ძველი 2',after:body.edits[1].title},
    ],impacts:[]});
   }
   const v=u.searchParams.get('view');
   if(v==='storage')return json({rows:[{provider:'db-total',bytes:98000,limit:100000,remaining:2000,warning:true}]});
   if(v==='homepage-preview')return json({items:[{id:'one',title:'Private preview <b>',description:'შეთავაზება',enabled:false,theme:'hero-tech',cta:'დეტალები',image:'blank.png'},{id:'two',title:'Second card',enabled:true,theme:'hero-sale'}]});
   if(v==='diagnostics')return json(u.searchParams.get('term')?{event:{area:'upload',classification:'stale',day:'2026-12-04'}}:{trends:[{day:'2026-12-04',area:'upload',classification:'stale',count:3}]});
   if(v==='batch'){assert.equal(u.searchParams.get('entity'),'product');assert.equal(u.searchParams.get('term'),'fixture');return json({items:[{id:'fixture-one',title:'ძველი 1'}]});}
   if(v==='duplicates'&&u.searchParams.get('filter')==='model')return json({rows:[{type:'model',value:'ab12',total:2,items:[{id:'one',title:'ტელეფონი'},{id:'two',title:'ტელეფონი S'}]}],total:1,next:null});
   if(v==='duplicates')return json({rows:[{type:'code',value:'0123',total:2,items:[{id:'one',title:'ტელეფონი'},{id:'two',title:'ტელეფონი S'}]}],total:1,next:null});
   if(v==='readiness')return json({rows:[{id:'p-test',title:'აღწერის გარეშე <img>',price:'48',currency:'GEL',stock:2,issues:['description']}],next:null,total:1,stats:{listed:1,issues:1,demoExcluded:10}});
   if(v==='health'&&u.searchParams.get('filter')==='evidence')return json({rows:[{type:'evidence',kind:'product',id:'missing-evidence',title:'დასტურის მაგალითი',reason:'aged',verifiedAt:'2026-10-10T12:00:00Z'}],total:1,next:null,stats:{images:0,empty:1,brands:0,evidence:1},evidenceAvailable:true,evidenceMaxAgeDays:30});
   if(v==='health')return json({rows:[{type:'empty',kind:'category',id:'empty-example',title:'ცარიელი მაგალითი',value:''}],total:1,next:null,stats:{images:0,empty:1,brands:0}});
   return json({rows:[{filename:'ფოტო <img>',hash:assetId,bytes:1024,count:2,scope:'staff',references:[{kind:'chat',count:2}]}],total:1,next:null,stats:{count:1,totalBytes:1024,staffBytes:1024,sellerBytes:0,dbBytes:1200000,unusedCount:0,unusedBytes:0}});
  }
  if(p==='/api/v1/account/commerce')return json({cart:[],wishlist:[]});
  if(p==='/api/v1/admin/store-applications/count')return json({pending:0});
  if(p==='/api/v1/admin/taxonomy-requests')return json({requests:[],pending:0});
  if(p.startsWith('/api/'))return json({error:'fixture_only'},404);
  if(!/^\/[A-Za-z0-9._/-]+$/.test(p)||p.includes('..'))return route.abort();
  const type={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2'}[p.split('.').at(-1)];
  try{return route.fulfill({contentType:type||'application/octet-stream',body:await readFile(new URL(p.slice(1),root))});}catch{return route.fulfill({status:404});}
 });
 await page.goto(host+'/#/admin-catalog-ops');
 return page;
}
try{
 const page=await setup(true);page.setDefaultTimeout(10_000);
 await page.getByText('ფოტო <img>',{exact:true}).waitFor();
 await page.getByText('სად გამოიყენება',{exact:true}).click();
 await page.getByText('შეკვეთის ჩატი: 2',{exact:true}).waitFor();
 assert.equal(await page.locator('.se-ops-row img').count(),0);
 await page.getByRole('button',{name:'მსგავსი განცხადებები'}).click();
 await page.getByText('SKU: 0123',{exact:true}).waitFor();
 await page.getByRole('button',{name:'მოდელის კოდი',exact:true}).click();
 await page.getByText('მოდელის კოდი: ab12',{exact:true}).waitFor();
 await page.getByRole('button',{name:'კატალოგის შემოწმება'}).click();
 await page.getByText('ცარიელი მაგალითი',{exact:true}).waitFor();
 await page.getByRole('button',{name:'გადასამოწმებელი მარაგი',exact:true}).click();
 await page.getByText('მარაგის დასტური მოძველდა',{exact:true}).waitFor();
 await page.getByText(/ბოლო გადამოწმება:/).waitFor();
 await page.getByRole('button',{name:'გასაყიდად მზადყოფნა'}).click();
 await page.getByText('აღწერა აკლია ან ძალიან მოკლეა',{exact:true}).waitFor();
 await page.getByText('აღწერის გარეშე <img>',{exact:true}).waitFor();
 assert.equal(await page.locator('.se-ops-row img').count(),0);
 await page.getByRole('button',{name:'აკლია მონაცემები'}).click();
 await page.getByRole('link',{name:'პროდუქტის ნახვა'}).waitFor();
 assert.equal(posts.length,0);
 await page.getByText('ფიზიკური მარაგის დადასტურება',{exact:true}).click();
 await page.getByRole('button',{name:'მიმდინარე მარაგის ნახვა'}).click();
 const evidence=page.getByRole('textbox',{name:'დადასტურების წყარო'});
 await evidence.fill('საწყობის გადათვლის ჩანაწერი №24');
 assert.equal(stockPosts.length,0,'viewing current quantities does not confirm stock');
 await page.getByRole('button',{name:'მარაგის დადასტურება',exact:true}).click();
 await page.getByText('მარაგი დადასტურებულია. რაოდენობა არ შეცვლილა.',{exact:true}).waitFor();
 assert.deepEqual(stockPosts,[{productId:'p-test',expected:stockExpected,evidence:'საწყობის გადათვლის ჩანაწერი №24'}]);

 await page.getByRole('button',{name:'მასობრივი რედაქტირება'}).click();
 await page.getByRole('searchbox').fill('fixture');
 await page.getByRole('button',{name:'მოძებნე ჩანაწერი'}).click();
 await page.getByRole('button',{name:'სიაში ჩასმა'}).click();
 assert.match(await page.getByRole('textbox',{name:/თითო ხაზზე/}).getAttribute('name'),/^rows$/);
 await page.getByRole('textbox',{name:/თითო ხაზზე/}).fill('fixture-one | ახალი 1 <b>\nfixture-two | ახალი 2');
 await page.getByRole('button',{name:'ცვლილებების გადახედვა'}).click();
 await page.getByText('ახალი 1 <b>',{exact:true}).waitFor();
 assert.equal(posts.length,1);assert.equal(posts[0].action,'preview');
 await page.getByRole('button',{name:'დაადასტურე შენახვა'}).click();
 await page.getByText('შენახულია 2 ჩანაწერი.',{exact:true}).waitFor();
 assert.deepEqual(posts[1],{...posts[0],action:'apply',confirm:true,token});
 await page.getByLabel('ჩანაწერის ტიპი').selectOption('price');
 await page.getByRole('textbox',{name:/თითო ხაზზე/}).fill('fixture-one | 31,50');
 await page.getByRole('button',{name:'ცვლილებების გადახედვა'}).click();
 const moneyPreview=page.getByRole('region',{name:'ცვლილებების გადახედვა'});
 await moneyPreview.getByText('Fixture price',{exact:true}).waitFor();
 assert.deepEqual(posts[2],{action:'preview',entity:'price',edits:[{id:'fixture-one',price:31.5}]});
 await moneyPreview.getByRole('button',{name:'გაუქმება',exact:true}).click();
 assert.equal(posts.length,3,'cancel must not apply price');
 await page.getByText('საცავის გამოყენებამ 80%-ს გადააჭარბა.',{exact:false}).waitFor();
 await page.getByRole('button',{name:'მობილური გადახედვა'}).click();
 await page.getByRole('heading',{name:'Private preview <b>'}).waitFor();
 await page.getByRole('button',{name:'შემდეგი'}).click();
 await page.getByRole('heading',{name:'Second card'}).waitFor();
 assert.equal(posts.length,3,'mobile preview must not write');
 await page.getByRole('button',{name:'შეცდომები'}).click();
 await page.getByRole('textbox',{name:'შეცდომის 12-სიმბოლოიანი კოდი'}).fill('A0B1C2D3E4F5');
 await page.getByRole('button',{name:'შემოწმება',exact:true}).click();
 await page.getByText('ატვირთვა · მოძველებული მონაცემები · 2026-12-04',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.close();
 const staff=await setup(false);
 await staff.getByRole('heading',{name:'წვდომა შეზღუდულია'}).waitFor();
 assert.equal(await staff.locator('[data-founder-catalog-ops]').count(),0);
 assert.deepEqual(errors,[]);
 console.log('360px founder catalog tools: immutable preview, confirmation, escaped text, storage warning, mobile preview, trace lookup, nonfounder denial.');
}finally{await browser.close();}
