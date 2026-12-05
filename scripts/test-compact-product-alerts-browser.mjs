import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin='https://compact-shop.test';
const actor='cccccccc-1111-4111-8111-111111111111';
const store='cccccccc-2222-4222-8222-222222222222';
const p={id:'fixture-gadget',title:'Fixture gadget',sku:'ES-42',sellerId:store,price:45,oldPrice:45,currency:'GEL',stock:1,
 category:'electronics',categoryId:'electronics',status:'active',image:'brand-bags.png',images:['brand-bags.png']};
const categories=[{id:'electronics',root_id:'electronics',parent_id:null,title:'ელექტრონიკა',enabled:true}];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:320,height:780},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(7500);
 let founder=false,watching=false,restock=false;
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.route(origin+'/**',async r=>{
  const req=r.request(),u=new URL(req.url()),path=u.pathname;
  const json=(data,status=200)=>r.fulfill({json:data,status});
  if(path==='/data.json')return json({localBackend:true,version:'compact',products:[p],categories});
  if(path==='/api/v1/categories')return json({categories});
  if(path==='/api/v1/auth/me')return json({user:{id:actor,name:'Fixture',role:'customer',founder}});
  if(path==='/api/v1/admin')return founder?json({products:[],orders:[],categories,users:[],sellers:[],media:[],brands:[]}):json({},403);
  if(path==='/api/v1/storefront/seller-trust')return json({trust:{approved:true,buyerConfirmedDeliveries:17,averageFirstReplyMinutes:45,identityVerified:null,completedOrders:null,windowDays:90}});
  if(path==='/api/v1/storefront/signals'){
   if(req.method()==='POST'){assert.deepEqual(req.postDataJSON(),{action:'watch',productId:p.id});watching=true;return json({});}
   return json({watchEligible:true,favorite:true,watching,canReport:true});
  }
  if(path==='/api/v1/storefront/engagement'){
   if(req.method()==='POST'){assert.deepEqual(req.postDataJSON(),{action:'subscribe',productId:p.id,variantId:'42'});restock=true;return json({});}
   if(u.searchParams.get('view'))return json({unread:0,waiting:[],notices:[],reviews:[]});
   return json({variantRestock:[{variantId:'42',label:'შავი',available:false,subscription:restock?'waiting':null}],total:0,reviews:[]});
  }
  if(path==='/api/v1/account/demo-order-notices')return json({queue:[],counts:{},notices:[],unreadReplies:0});
  if(path==='/api/v1/account/local-commerce')return json({orders:[]});
  if(path.startsWith('/api/'))return json({},404);
  assert.match(path,/^\/[a-zA-Z0-9._/-]*$/);
  const local=path==='/'?'index.html':path.slice(1);
  try{
   return await r.fulfill({body:await readFile(new URL('../public/'+local,import.meta.url)),
      contentType:({'html':'text/html','js':'text/javascript','css':'text/css','png':'image/png'})[local.split('.').at(-1)]});
  }catch{return r.fulfill({status:404});}
 });
 await page.goto(origin+'/#/categories');
 await page.getByRole('button',{name:'ელექტრონიკა',exact:true}).waitFor();
 assert.equal(await page.locator('a[href="/model-catalog.html"]').count(),0);
 await page.goto(origin+'/#/detail?id='+p.id);
 const alerts=page.locator('details[data-detail-panel="product-alerts"]');
 const trust=page.getByRole('link',{name:/გამყიდველის პროფილი/});
 await trust.waitFor();
 await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-seller-trust-link]')).display==='inline-flex');
 assert.ok(await trust.evaluate(el=>el.offsetWidth < el.parentElement.clientWidth&&el.offsetHeight>=44));
 assert.equal(await alerts.getAttribute('open'),null);
 await alerts.locator('summary').click();
 const variant=alerts.getByLabel('ზომა, ფერი ან სხვა ვარიანტი');
 await variant.selectOption('42');
 await alerts.getByRole('button',{name:'შემატყობინე ამ ვარიანტზე'}).click();
 await alerts.getByText('შეტყობინება ჩართულია მხოლოდ ამ ვარიანტზე.').waitFor();
 await alerts.getByRole('button',{name:'ფასის კლებაზე შემატყობინე'}).click();
 await alerts.getByRole('button',{name:'ფასის შეტყობინების გამორთვა'}).waitFor();
 assert.equal(await variant.inputValue(),'42');
 assert.equal(await page.locator('[data-signal-panel]').getByRole('button',{name:'განცხადების შესახებ შეტყობინება'}).count(),1);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await trust.click();
 await page.getByRole('heading',{name:'გამყიდველის პროფილი'}).waitFor();
 await page.goto(origin+'/#/admin-dashboard');
 await page.getByText('წვდომა შეზღუდულია',{exact:true}).waitFor();
 assert.equal(await page.locator('.se-dash-order-workspace').count(),0);
 founder=true;
 await page.reload();
 const workspace=page.locator('.se-dash-order-workspace');
 await workspace.getByText('შეკვეთები ადგილობრივად დასტურდება. საბარათე გადახდა გამორთულია.').waitFor();
 await workspace.getByRole('link',{name:'სამუშაო რიგი'}).click();
 await page.getByRole('heading',{name:'შეკვეთების სამუშაო რიგი'}).waitFor();
 await page.goto(origin+'/#/admin-dashboard');
 await workspace.getByRole('link',{name:'ყველა შეკვეთა'}).click();
 await page.getByRole('heading',{name:'შეკვეთების მართვა'}).waitFor();
 await page.goto(origin+'/#/admin-dashboard');
 await workspace.getByRole('link',{name:'შეტყობინებები'}).click();
 await page.getByRole('heading',{name:'შეკვეთების შეტყობინებები'}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('320px compact alerts and seller badge, retained price + variant subscriptions, protected founder links');
} finally { await browser.close(); }
