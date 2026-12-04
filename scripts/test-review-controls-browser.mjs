import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {extname,resolve,sep} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=resolve(fileURLToPath(new URL('../public/',import.meta.url))),host='http://localhost:19194';
const reviewId='11111111-1111-4111-8111-111111111111';
const id='22222222-2222-4222-8222-222222222222';
const product={id:'review-product',title:'Verified rating fixture',image:'brand-bags.png',images:['brand-bags.png'],category:'electronics',status:'active',price:5,currency:'GEL',stock:10,rating:3.4,reviews:7,sellerId:id};
const cats=[{id:'electronics',root_id:'electronics',parent_id:null,title:'ელექტრონიკა',image:'brand-bags.png',enabled:true}];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
try{
 for(const role of ['guest','buyer','other','seller']){
  const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(7500);page.on('pageerror',e=>errors.push(e.message));
  let mine=null,lastVote=null;
  await page.route(host+'/**',async route=>{
   try{
    const req=route.request(),u=new URL(req.url()),path=u.pathname;
    if(path==='/data.json')return route.fulfill({json:{localBackend:true,version:'review-ui',products:[product],categories:cats}});
    if(path==='/api/v1/categories')return route.fulfill({json:{categories:cats}});
    if(path==='/api/v1/auth/me')return role==='guest'?route.fulfill({status:401,json:{error:'unauthorized'}}):route.fulfill({json:{user:{id,name:'Fixture',role:'customer'}}});
    if(path==='/api/v1/account/commerce')return route.fulfill({json:{cart:{},wishes:[]}});
    if(path==='/api/v1/account/review-complaints')return route.fulfill({json:{canReport:role==='seller',complaints:[],reviewIds:role==='seller'?[reviewId]:[]}});
    if(path==='/api/v1/storefront/engagement'){
     if(u.searchParams.get('view')==='inbox')return route.fulfill({json:{notices:[],waiting:[],unread:0}});
     const snapshot=()=>({reviewId,up:Number(mine==='up'),down:Number(mine==='down'),mine});
     if(u.searchParams.get('view')==='review-votes')return route.fulfill({json:{votes:[snapshot()]}});
     if(req.method()==='POST'){
      const b=req.postDataJSON();if(b.action==='review-vote'){lastVote=b.direction;mine=b.direction==='clear'?null:b.direction;return route.fulfill({json:{vote:snapshot()}});}
     }
     return route.fulfill({json:{total:1,rating:4,reviews:[{id:reviewId,rating:4,text:'A genuine purchase.',hasPhoto:false,createdAt:'2026-03-01T10:00:00Z'}],canReview:role==='buyer',variantRestock:[]}});
    }
    if(path.startsWith('/api/'))return route.fulfill({status:404,json:{error:'fixture_only'}});
    const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+sep))return route.abort();
    const contentType={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'}[extname(file)]||'application/octet-stream';
    return await route.fulfill({body:await readFile(file),contentType});
   }catch(e){if(e.code!=='ENOENT')errors.push(e.message);return route.fulfill({status:404});}
  });
  await page.goto(host+'/#/home');
  const card=page.locator('.se-luxe-card').filter({hasText:product.title}).first();
  const stars=card.getByRole('img',{name:'რეიტინგი 3.4 / 5 · 7 შეფასება'});
  await stars.waitFor();
  assert.equal(await stars.locator('.se-card-review-stars > span').count(),5);
  assert.equal(await stars.locator('.se-card-review-stars > span').nth(3).evaluate(e=>e.style.getPropertyValue('--star-fill')),'40%');
  await card.getByRole('link',{name:product.title,exact:true}).click();
  await page.locator('[data-act=detail-reviews]').click();
  await page.getByRole('heading',{name:'შეფასებები და კომენტარები'}).waitFor();
  await page.getByText('A genuine purchase.',{exact:true}).waitFor();
  assert.equal(await page.locator('#se-eng-review').count(),role==='buyer'?1:0);
  assert.equal(await page.locator('.se-review-comment .se-review-stars i').count(),5);
  assert.equal(await page.locator('.se-review-score strong').innerText(),'4.0 / 5');
  if(role==='buyer'){
   await page.locator('.se-review-picker label').nth(3).click();
   assert.equal(await page.locator('.se-review-picker input:checked').getAttribute('value'),'4');
  }
  const buttons=page.locator('button[data-vote-choice]');
  if(role==='guest'){
   await page.locator('.se-review-vote-static').first().waitFor();
   assert.equal(await buttons.count(),0);
  }else{
   await buttons.first().waitFor();
   assert.equal(await buttons.count(),2);
  }
  if(role==='other'){
   const up=buttons.filter({hasText:'0'}).first();
   await up.click();
   await page.locator('[data-vote-choice=up][aria-pressed=true]').waitFor();
   assert.equal(lastVote,'up');
   await page.locator('[data-vote-choice=down]').click();
   await page.locator('[data-vote-choice=down][aria-pressed=true]').waitFor();
   assert.equal(lastVote,'down');
   assert.equal(await page.locator('[data-vote-choice=up]').getAttribute('aria-pressed'),'false');
  }
  if(role==='seller')await page.getByText('საჩივრის გაგზავნა',{exact:true}).waitFor();
  else assert.equal(await page.locator('form[data-review-report]').count(),0);
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('360px verified reviews: full star row, approved comment visible, buyer-only editor, signed-in exclusive vote, seller-only complaint controls.');
}finally{await browser.close();}
