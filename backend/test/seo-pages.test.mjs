import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer,request} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createSeoHandler,defaultCanonicalHost,seoCatalog} from '../cloud/seo-pages.mjs';

const host=defaultCanonicalHost;
const fakeProduct={id:'light',title:'A & B Lamp',brand:'Example',price:'12.50',currency:'GBP',image:'brand-bags.png',
 description:'A practical light for reading.',category_id:'lighting',category_title:'განათება',stock:true,varied:false};
const fakeCat={id:'lighting',root_id:'home',title:'განათება',parent_id:'home',parent_title:'სახლი',children:[],products:[fakeProduct]};
const repository={
 product:async(_,id)=>id===fakeProduct.id?fakeProduct:null,
 category:async(_,id)=>id===fakeCat.id?fakeCat:null,
 directory:async()=>[fakeCat],
 sitemap:async(_,page)=>page===7?{paths:[]}:{paths:['/categories','/categories/lighting','/products/light']}
};
const transport=async(handler,run)=>{
 const server=createServer(handler);await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  return await run((path,opts={})=>new Promise((resolve,reject)=>{
   const req=request({host:'127.0.0.1',port:server.address().port,path,method:opts.method||'GET',headers:{Host:opts.host||host}},res=>{
    let body='';res.setEncoding('utf8');res.on('data',x=>body+=x);
    res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));
   });req.on('error',reject);req.end();
  }),server);
 }finally{await new Promise(r=>server.close(r));}
};
const handler=(env={VERCEL_ENV:'production'},repo=repository)=>createSeoHandler({getPool:()=>({}),env,repository:repo});

test('direct JS-free product/category, clean canonicals, hash bridge and true 404',async()=>{
 await transport(handler(),async read=>{
  const product=await read('/products/light?source=customer');
  assert.equal(product.status,200);assert.equal(product.headers['x-robots-tag'],undefined);
  assert.match(product.body,/<html lang="ka">/);
  assert.match(product.body,/<h1>A &amp; B Lamp<\/h1>/);
  assert.ok(product.body.includes('href="https://'+host+'/products/light"'));
  assert.ok(product.body.includes('content="A practical light for reading."'));
  assert.ok(product.body.includes('href="/#/detail?id=light"'));
  assert.ok(product.body.includes('href="/categories/lighting"'));
  assert.ok(!product.body.includes('<script'));
  const category=await read('/categories/lighting');
  assert.equal(category.status,200);
  assert.ok(category.body.includes('href="/#/browse-category?cat=home&amp;node=lighting"'));
  assert.ok(category.body.includes('href="/products/light"'));
  assert.equal((await read('/categories')).status,200);
  assert.equal((await read('/api/seo-pages?__seo=product&__key=light')).status,200);
  assert.equal((await read('/api/seo-pages?__seo=product&__key=light&__key=other')).status,404);
  assert.equal((await read('/products/light',{method:'HEAD'})).body,'');
  assert.equal((await read('/products/light',{method:'POST'})).status,405);
  const slash=await read('/products/light/');assert.equal(slash.status,308);assert.equal(slash.headers.location,'/products/light');
  for(const path of ['/products/missing','/products/fake/extra','/categories/missing','/products/%26','/sitemaps/7.xml']){
   const absent=await read(path);assert.equal(absent.status,404);assert.equal(absent.headers['x-robots-tag'],'noindex, nofollow');
  }
  const sitemap=await read('/sitemap.xml');
  assert.match(sitemap.headers['content-type'],/application\/xml/);
  assert.ok(sitemap.body.includes('<loc>https://'+host+'/products/light</loc>'));
  const robots=await read('/robots.txt');
  assert.match(robots.body,/Allow: \/products\//);
  assert.ok(robots.body.includes('Sitemap: https://'+host+'/sitemap.xml'));
 });
});

test('renamed aliases redirect only to internal canonicals; archived pages are non-indexable and list related live stock',async()=>{
 const history=async(_pool,kind,id)=>({category:{old:'lighting',evil:'https://example.invalid/'},product:{archived:'lighting'}}[kind]?.[id]||null);
 await transport(handler({VERCEL_ENV:'production'},{...repository,history}),async read=>{
  const redirect=await read('/categories/old?ref=old');
  assert.equal(redirect.status,308);assert.equal(redirect.headers.location,'/categories/lighting');
  assert.equal((await read('/categories/evil')).status,404);
  assert.equal((await read('/categories/hidden-branch')).status,404);
  const old=await read('/products/archived');
  assert.equal(old.status,410);assert.equal(old.headers['x-robots-tag'],'noindex, nofollow');
  assert.match(old.body,/პროდუქტი აღარ იყიდება/);assert.match(old.body,/href="\/products\/light"/);
  assert.ok(!old.body.includes('rel="canonical"'));assert.equal((await read('/products/never-public')).status,404);
  assert.ok(!(await read('/sitemap.xml')).body.includes('/products/archived'));
 });
});

test('previews and production aliases never query catalog or expose indexable content',async()=>{
 for(const [env,requestHost] of [[{VERCEL_ENV:'preview'},host],[{VERCEL_ENV:'production'},'unlisted.vercel.app'],[{VERCEL_ENV:'development'},host]]){
  const blocked=createSeoHandler({env,getPool:()=>assert.fail('noncanonical must not query')});
  await transport(blocked,async read=>{
   const page=await read('/products/light',{host:requestHost});
   assert.equal(page.status,404);assert.equal(page.headers['x-robots-tag'],'noindex, nofollow');assert.ok(!page.body.includes('rel="canonical"'));
   assert.equal((await read('/robots.txt',{host:requestHost})).body,'User-agent: *\nDisallow: /\n');
   const map=await read('/sitemap.xml',{host:requestHost});assert.equal(map.status,200);assert.ok(!map.body.includes('<loc>'));
  });
 }
});

test('sitemap index uses its canonical host; database failure is nonindexable 503',async()=>{
 const config={VERCEL_ENV:'production',ESHOP_CANONICAL_HOST:'shopeasy.example'};
 await transport(handler(config,{...repository,sitemap:async()=>({pages:2}),product:async()=>{throw Error('down');}}),async read=>{
  const map=await read('/sitemap.xml',{host:config.ESHOP_CANONICAL_HOST});
  assert.ok(map.body.includes('<sitemapindex'));
  assert.ok(map.body.includes('<loc>https://shopeasy.example/sitemaps/2.xml</loc>'));
  const down=await read('/products/light',{host:config.ESHOP_CANONICAL_HOST});
  assert.equal(down.status,503);assert.equal(down.headers['retry-after'],'60');assert.equal(down.headers['x-robots-tag'],'noindex, nofollow');
 });
});

test('Vercel robots-header exception is limited to the public SEO path patterns',async()=>{
 const config=JSON.parse(await readFile(new URL('../../vercel.json',import.meta.url),'utf8'));
 const rule=config.headers.find(r=>r.headers.some(h=>h.key==='X-Robots-Tag'));
 const rx=new RegExp('^'+rule.source+'$');
 for(const path of ['/','/index.html','/api/seo-pages','/api/v1/account/orders','/admin','/categories/foo/hidden','/products/foo/hidden']){
  assert.equal(rx.test(path),true,path);
 }
 for(const path of ['/categories','/categories/home','/products/a1','/robots.txt','/sitemap.xml','/sitemaps/1.xml']){
  assert.equal(rx.test(path),false,path);
 }
 assert.ok(config.rewrites.find(r=>r.source==='/products/:key').destination.includes('__seo=product'));
});

test('Chromium 360px without JS: browsable direct page, no overflow, old hash CTA', {skip:!process.env.ESHOP_SEO_PLAYWRIGHT},async()=>{
 const {chromium}=await import(process.env.ESHOP_SEO_PLAYWRIGHT);
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:360,height:720},javaScriptEnabled:false});
  await page.route('https://'+host+'/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><h1>Existing storefront</h1>'});
   await transport(handler(),async read=>{
    const response=await read(path);return route.fulfill({status:response.status,headers:response.headers,body:response.body});
   });
  });
  await page.goto('https://'+host+'/products/light');
  await page.getByRole('heading',{name:'A & B Lamp'}).waitFor();
  assert.ok(page.url().endsWith('/products/light'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.getByRole('link',{name:'პროდუქტის გახსნა მაღაზიაში'}).click();
  assert.ok(page.url().endsWith('/#/detail?id=light'));
  await page.goBack();
  await page.getByRole('heading',{name:'A & B Lamp'}).waitFor();
  assert.ok(page.url().endsWith('/products/light'));
 }finally{await browser.close();}
});

test('PostgreSQL public role: disabled ancestry, drafts, synthetic test products and suspended sellers excluded', {skip:!process.env.ESHOP_SEO_TEST_DB},async()=>{
 const u=new URL(process.env.ESHOP_SEO_TEST_DB);
 if(process.env.ESHOP_DISPOSABLE_DB!=='yes'||!['127.0.0.1','localhost'].includes(u.hostname))throw Error('Requires disposable local PostgreSQL');
 const {default:pg}=await import('pg');
 const root=new pg.Pool({connectionString:u.href});
 try{
  for(const name of ['001_runtime_role','003_public_auth_rate_limits','004_public_runtime_role']){
   await root.query(await readFile(new URL('../cloud/'+name+'.sql',import.meta.url),'utf8'));
  }
  await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,image,position,enabled) VALUES('home',NULL,'home','Home','',0,true),('lighting','home','home','Lighting','',0,true),('disabled','home','home','Disabled','',1,false),('hidden-child','disabled','home','Hidden','',0,true)");
  await root.query("INSERT INTO shop.brands(name) VALUES('Fixture')");
  const {rows:[brand]}=await root.query("SELECT id FROM shop.brands WHERE name='Fixture'");
  await root.query("INSERT INTO shop.local_users(id,email,display_name,password_hash) VALUES('10000000-0000-0000-0000-000000000001','fixture@example.invalid','Fixture','not-a-password')");
  const seller='10000000-0000-0000-0000-000000000002';
  await root.query("INSERT INTO shop.seller_stores(id,owner_id,name,status) VALUES($1,'10000000-0000-0000-0000-000000000001','Fixture','suspended')",[seller]);
  for(const [id,title,category,status,metadata,assigned] of [
   ['live','Eligible item','lighting','active',{},null],['draft','Draft','lighting','draft',{},null],
   ['fixture','Fixture product','lighting','active',{testBatch:'qa'},null],['word','[სატესტო] product','lighting','active',{},null],
   ['demo','Demo','lighting','active',{demo:true},null],['below-disabled','Hidden','hidden-child','active',{},null],
   ['unapproved-store','Suspended product','lighting','active',{},seller]
  ]){
   const payload={id,title,category:'home',status,currency:'GBP',brand:'Fixture',price:12,stock:4,...metadata};
   await root.query('INSERT INTO shop.catalog_products(id,payload) VALUES($1,$2)',[id,payload]);
   await root.query("INSERT INTO shop.product_details(product_id,category_id,root_id,brand_id,sku,is_demo,seller_id) VALUES($1,$2,'home',$3,$1,false,$4)",[id,category,brand.id,assigned]);
   await root.query("INSERT INTO shop.product_inventory(product_id,on_hand) VALUES($1,4)",[id]);
  }
  const client=await root.connect();
  try{
   await client.query('BEGIN READ ONLY');await client.query('SET LOCAL ROLE eshop_public_app');
   assert.equal((await seoCatalog.product(client,'live')).title,'Eligible item');
   for(const id of ['draft','fixture','word','demo','below-disabled','unapproved-store','missing']){
    assert.equal(await seoCatalog.product(client,id),null,id);
   }
   assert.deepEqual((await seoCatalog.category(client,'home')).products,[{id:'live',title:'Eligible item'}]);
   assert.equal(await seoCatalog.category(client,'hidden-child'),null);
   assert.deepEqual((await seoCatalog.sitemap(client)).paths,['/categories','/categories/home','/categories/lighting','/products/live']);
  }finally{await client.query('ROLLBACK');client.release();}
 }finally{await root.end();}
});
