import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin='https://release-readiness.test';
const actor='cccccccc-1111-4111-8111-111111111111',store='3168a7a4-b787-4401-adb8-eade9c4ba79c';
const terms='ონლაინ შეკვეთის ჩართვის შემდეგ ნივთის გატანა შესაძლებელი იქნება შეკვეთის დადასტურებიდან 24 საათის განმავლობაში, ახალ რუსთავში, მყიდველთან შეთანხმებულ ნებისმიერ ადგილზე.';
const products=['pickup-listing','ordinary-listing'].map((id,i)=>({
 id,title:'Product '+id,price:50,currency:'GEL',oldPrice:50,sellerId:store,stock:1,category:'electronics',
 categoryId:'electronics',image:'brand-bags.png',images:['brand-bags.png'],description:i?'Ordinary listing':terms,status:'active'
}));
const categories=[{id:'electronics',root_id:'electronics',parent_id:null,title:'ელექტრონიკა',enabled:true}];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
 page.setDefaultTimeout(7500);
 let founder=false,checks=0;
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.route(origin+'/**',async route=>{
  const req=route.request(),u=new URL(req.url()),path=u.pathname;
  const json=(data,status=200)=>route.fulfill({json:data,status});
  if(path==='/data.json')return json({localBackend:true,version:'release-readiness',products,categories});
  if(path==='/api/v1/categories')return json({categories});
  if(path==='/api/v1/auth/me')return json({user:{id:actor,name:'Fixture',role:founder?'admin':'customer',founder}});
  if(path==='/api/v1/admin')return founder?json({products:[],orders:[],categories,users:[],sellers:[],media:[],brands:[]}):json({},403);
  if(path==='/api/v1/admin/release-readiness'){
   assert.equal(req.method(),'GET');
   assert.equal(u.searchParams.get('userId'),actor);
   assert.equal(founder,true);
   checks++;
   return json({checkedAt:'2026-12-05T12:50:00Z',catalog:{availableListings:2,activeRoots:1},checkout:{hasOrderSchema:false}});
  }
  if(path.startsWith('/api/'))return json({},404);
  assert.match(path,/^\/[a-zA-Z0-9._/-]*$/);
  const local=path==='/'?'index.html':path.slice(1);
  try{return await route.fulfill({body:await readFile(new URL('../public/'+local,import.meta.url)),
      contentType:({'html':'text/html','js':'text/javascript','css':'text/css','png':'image/png'})[local.split('.').at(-1)]});
  }catch{return route.fulfill({status:404});}
 });
 await page.goto(origin+'/#/detail?id='+products[0].id);
 const pickup=page.locator('.se-detail-pickup');
 await pickup.getByText('ახალი რუსთავი · 24 საათში').waitFor();
 assert.equal(await pickup.locator('a,button,input').count(),0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.goto(origin+'/#/detail?id='+products[1].id);
 // A recommended-product heading can already contain the second item's name.
 // Wait for that item's detail title, not a card in the previous view.
 await page.getByRole('heading',{name:products[1].title,level:1,exact:true}).waitFor();
 assert.equal(await pickup.count(),0);
 await page.goto(origin+'/#/admin-dashboard');
 assert.equal(await page.locator('[data-release-readiness]').count(),0);
 assert.equal(checks,0);
 founder=true;
 await page.reload();
 const panel=page.locator('[data-release-readiness]');
 await panel.locator('summary').waitFor();
 assert.equal(checks,0);
 await panel.locator('summary').click();
 await panel.getByText('2 ხელმისაწვდომი განცხადება აქტიურ კატეგორიებში').waitFor();
 await panel.getByText('მოქმედი ბაზის სრული ასლი არ არის დადასტურებული.').waitFor();
 assert.equal(checks,1);
 assert.equal(await panel.locator('button,input,form').count(),0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(errors,[]);
 console.log('Compact confirmed pickup and founder-only release-readiness panel passed.');
}finally{await browser.close();}
