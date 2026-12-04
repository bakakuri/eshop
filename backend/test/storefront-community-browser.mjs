import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.ESHOP_PLAYWRIGHT_MODULE||'playwright-core');
const root=new URL('../../public/',import.meta.url),host='https://shop.fixture.invalid';
const merchant='52ad623e-b73c-4f4a-af09-9bad748be2e3',company='9e2562ea-e208-4c8d-8635-2d21df746186',customer='aaa4562e-e208-4c8d-8635-2d21df746196';
const product={id:'fixture-shoes',title:'Fixture shoes',sku:'shoe-fixture',category:'fashion',categoryId:'fashion',
 image:'brand-bags.png',images:['brand-bags.png'],status:'active',stock:4,price:75,currency:'GEL',sellerId:company};
const category={id:'fashion',root_id:'fashion',parent_id:null,title:'ტანსაცმელი',image:'categories/fashion.png',enabled:true,position:0};
const mime={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',woff2:'font/woff2'};
let session={id:customer,name:'Customer'},status=null,following=false,answer=null,answerPublic=false;
const posted=[], errors=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 const page=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'});page.setDefaultTimeout(9000);
 page.on('pageerror',error=>errors.push(error.message));
 const iD='eee4562e-e208-4c8d-8635-2d21df746199',question='ეს მოდელი წყალგამძლეა?';
 await page.route(host+'/**',async route=>{
  const req=route.request(),u=new URL(req.url()),p=u.pathname,json=(data,code=200)=>route.fulfill({status:code,json:data});
  if(p==='/data.json')return json({localBackend:true,version:'community-fixture',products:[product],categories:[category]});
  if(p==='/api/v1/categories')return json({categories:[category]});
  if(p==='/api/v1/auth/me')return json({user:session});
  if(p==='/api/v1/marketplace/stores/'+company)return json({store:{id:company,name:'Fixture store',description:'Original text'},products:[product]});
  if(p==='/api/v1/storefront/community'){
   if(req.method()==='POST'){
    const op=req.postDataJSON();posted.push(op);
    if(op.action==='ask')status='pending';
    if(op.action==='publish_question')status='public';
    if(op.action==='reply')answer=op.text;
    if(op.action==='publish_answer')answerPublic=true;
    if(op.action==='follow')following=true;
    if(op.action==='unfollow')following=false;
    return json({ok:true});
   }
   const q={id:iD,question,status,productId:product.id,answer,answerStatus:answer&&!answerPublic?'pending':null};
   const owner=session?.id===merchant;
   if(u.searchParams.get('view')==='questions')return json({questions:status?[{...q,answer:owner||answerPublic?answer:null,answerStatus:owner?q.answerStatus:null}]:[],canAsk:!owner,canReply:owner});
   if(u.searchParams.get('view')==='store')return json({canFollow:!owner,following,stats:{averageFirstReplyMinutes:15,onTimeDispatchPct:80,dispatchCount:5}});
   if(u.searchParams.get('view')==='feed')return json({stores:following?[{id:company,name:'Fixture store'}]:[],products:following?[{...product,storeName:'Fixture store'}]:[]});
   if(u.searchParams.get('view')==='moderation')return json({queue:status==='pending'||answer&&!answerPublic?[q]:[]});
  }
  if(p.startsWith('/api/'))return json({error:'fixture_only'},404);
  if(!/^\/[A-Za-z0-9._/-]*$/.test(p)||p.includes('..'))return route.abort();
  try{return route.fulfill({contentType:mime[p.split('.').at(-1)]||(p==='/'?'text/html':'application/octet-stream'),body:await readFile(new URL(p==='/'?'index.html':p.slice(1),root))});}catch{return route.fulfill({status:404});}
 });
 const detail='/#/detail?id='+product.id,market='/#/marketplace-store?id='+company;
 await page.goto(host+detail);
 await page.getByLabel('კითხვის ტექსტი').fill(question);
 await page.getByRole('button',{name:'კითხვა მოდერაციაზე გაგზავნე'}).click();
 await page.getByText('კითხვა ელოდება მოდერაციას.').waitFor();
 await page.goto(host+market);
 await page.getByRole('button',{name:'მაღაზიის გამოწერა',exact:true}).click();
 await page.getByRole('button',{name:'გამოწერის გაუქმება',exact:true}).waitFor();
 await page.getByText('80% · 5 გაგზავნილი შეკვეთიდან',{exact:true}).waitFor();
 await page.getByRole('link',{name:'გამოწერილი მაღაზიები',exact:true}).click();
 await page.getByRole('link',{name:'Fixture shoes',exact:true}).waitFor();
 await page.getByRole('button',{name:'გამოწერის გაუქმება',exact:true}).click();
 await page.getByText('ჯერ არცერთი მაღაზია არ გამოგიწერია.').waitFor();
 session={id:'fef4562e-e208-4c8d-8635-2d21df746196',founder:true,name:'Founder'};
 await page.goto(host+'/#/product-question-moderation');await page.reload();
 await page.getByRole('button',{name:'კითხვის გამოქვეყნება'}).click();
 await page.getByText('მოდერაციის რიგი ცარიელია.').waitFor();
 session={id:merchant,name:'Seller'};await page.goto(host+detail);await page.reload();
 await page.getByLabel('პასუხი',{exact:true}).fill('კი, მხოლოდ წვიმის პირობებში.');
 await page.getByRole('button',{name:'პასუხის გაგზავნა'}).click();
 await page.getByText('პასუხი ელოდება მოდერაციას.').waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(posted.map(x=>x.action),['ask','follow','unfollow','publish_question','reply']);
 assert.deepEqual(errors,[]);
 console.log('360px community Q&A moderation and reply, store follow/feed/unfollow, sample store statistics pass.');
}finally{await browser.close();}
