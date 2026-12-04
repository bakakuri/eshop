import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PNG} from 'pngjs';
import {normalizeReviewPhoto,storefrontEngagement} from '../cloud/storefront-engagement.mjs';

const buyer={id:'11111111-1111-4111-8111-111111111111'}, other={id:'22222222-2222-4222-8222-222222222222'};
const founder={id:'33333333-3333-4333-8333-333333333333',founder:true}, seller={id:'44444444-4444-4444-8444-444444444444'};
const store='55555555-5555-4555-8555-555555555555',thread='66666666-6666-4666-8666-666666666666';
const qp=x=>new URLSearchParams(x||{}),png=PNG.sync.write({width:16,height:16,data:Buffer.alloc(1024,211)});

test('reject invalid PNG, noncanonical base64 and impossible dimensions before decode',()=>{
 assert.deepEqual(normalizeReviewPhoto(png.toString('base64')),png);
 assert.equal(normalizeReviewPhoto(null),null);
 for(const input of ['foo','data:image/png;base64,'+png.toString('base64'),' '+png.toString('base64'),Buffer.alloc(300000).toString('base64')])
  assert.throws(()=>normalizeReviewPhoto(input),{status:400});
 const oversize=Buffer.from(png);oversize.writeUInt32BE(20000,16);
 assert.throws(()=>normalizeReviewPhoto(oversize.toString('base64')),{status:400});
 const broken=Buffer.from(png);broken[broken.length-7]^=1;
 assert.throws(()=>normalizeReviewPhoto(broken.toString('base64')),{status:400});
});
test('reject anonymous, body actor spoof, duplicate query, customer moderation, invalid ratings',async()=>{
 const never={connect(){throw Error('must not use DB');},query(){throw Error('must not use DB');}};
 await assert.rejects(storefrontEngagement(never,null,qp(),{action:'subscribe',productId:'test'}),{status:401});
 await assert.rejects(storefrontEngagement(never,buyer,qp(),{action:'subscribe',productId:'test',actorId:other.id}),{status:400});
 for(const variantId of [1,'0001','9223372036854775808','-2','1e2',null]){
  await assert.rejects(storefrontEngagement(never,buyer,qp(),{action:'subscribe',productId:'test',variantId}),{status:400});
 }
 await assert.rejects(storefrontEngagement(never,buyer,qp(),{action:'review',productId:'test',rating:6,text:'test'}),{status:400});
 await assert.rejects(storefrontEngagement(never,buyer,qp(),{action:'moderate',reviewId:thread,decision:'approve'}),{status:403});
 await assert.rejects(storefrontEngagement(never,buyer,new URLSearchParams('productId=test&productId=another')),{status:400});
});

test('isolated DB: verified delivered reviewer, visibility and moderation; sellable-only single-owner restock alerts', {skip:!process.env.ESHOP_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(process.env.ESHOP_PGLITE_MODULE);
 const db=new PGlite();
 await db.exec(`
 CREATE ROLE eshop_public_app; CREATE SCHEMA shop; GRANT USAGE ON SCHEMA shop TO eshop_public_app;
 CREATE TABLE shop.local_users (id uuid PRIMARY KEY, is_founder boolean DEFAULT false, role text DEFAULT 'customer', blocked boolean DEFAULT false);
 CREATE TABLE shop.categories(id text PRIMARY KEY,parent_id text REFERENCES shop.categories(id),enabled boolean DEFAULT true);
 CREATE TABLE shop.catalog_products(id text PRIMARY KEY,payload jsonb,status text GENERATED ALWAYS AS (payload->>'status') STORED);
 CREATE TABLE shop.seller_stores (id uuid PRIMARY KEY,owner_id uuid REFERENCES shop.local_users,status text NOT NULL);
 CREATE TABLE shop.product_details (product_id text PRIMARY KEY REFERENCES shop.catalog_products,category_id text REFERENCES shop.categories,seller_id uuid REFERENCES shop.seller_stores,is_demo boolean DEFAULT false);
 CREATE TABLE shop.product_inventory(product_id text PRIMARY KEY REFERENCES shop.catalog_products,on_hand int DEFAULT 0,reserved int DEFAULT 0);
 CREATE TABLE shop.variants(id bigint PRIMARY KEY,product_id text REFERENCES shop.catalog_products,options jsonb,enabled boolean DEFAULT true,price numeric,UNIQUE(id,product_id));
 CREATE TABLE shop.variant_inventory(variant_id bigint REFERENCES shop.variants,product_id text REFERENCES shop.catalog_products,on_hand int DEFAULT 0,reserved int DEFAULT 0);
 CREATE TABLE shop.option_groups(product_id text,group_id text,label text DEFAULT 'ზომა',position int DEFAULT 0);
 CREATE TABLE shop.option_values(product_id text,group_id text,value text,stock_limit int);
 CREATE TABLE shop.purchase_chat_threads(id uuid PRIMARY KEY,buyer_id uuid REFERENCES shop.local_users,product_id text,milestone text,milestone_at timestamptz);
 CREATE TABLE shop.purchase_chat_messages(thread_id uuid REFERENCES shop.purchase_chat_threads,sender_id uuid,milestone text);
 CREATE TABLE shop.admin_audit(actor_id uuid,action text,target text);
 CREATE TABLE shop.public_auth_rate_limits(bucket text,window_start timestamptz,attempts int,PRIMARY KEY(bucket,window_start));
 GRANT SELECT,INSERT,UPDATE ON shop.public_auth_rate_limits TO eshop_public_app;
 INSERT INTO shop.local_users(id,is_founder,role) VALUES ('${buyer.id}',false,'customer'),('${other.id}',false,'customer'),('${seller.id}',false,'customer'),('${founder.id}',true,'admin');
 INSERT INTO shop.seller_stores VALUES('${store}','${seller.id}','approved');
 INSERT INTO shop.categories(id,parent_id) VALUES('base',NULL),('child','base');
 INSERT INTO shop.catalog_products(id,payload) VALUES (
  'test', '{"title":"Real fixture","price":3,"status":"active","currency":"GBP"}'
 ),(
  'demo-test','{"title":"[სატესტო] non-sale","price":3,"status":"active","currency":"GBP","testBatch":"fixture"}'
 ),(
  'options','{"title":"Options fixture","price":3,"status":"active","currency":"GBP","optionGroups":[{"id":"size","values":["m","l"],"unavailableValues":["l"]}]}'
 );
 INSERT INTO shop.product_details VALUES ('test','child','${store}',false),('demo-test','child','${store}',false),('options','child','${store}',false);
 INSERT INTO shop.product_inventory VALUES ('test',0,0),('demo-test',3,0),('options',2,0);
 INSERT INTO shop.variants VALUES (1,'options','{"size":"m"}',false,3),(2,'options','{"size":"l"}',true,3);
 INSERT INTO shop.variant_inventory VALUES (1,'options',2,0),(2,'options',2,0);
 INSERT INTO shop.option_groups VALUES ('options','size');
 INSERT INTO shop.option_values VALUES ('options','size','m',1),('options','size','l',1);
 INSERT INTO shop.purchase_chat_threads VALUES('${thread}','${buyer.id}','test','shipped',now());
 `);
 await db.exec(await readFile(new URL('../cloud/029_storefront_engagement.sql',import.meta.url),'utf8'));
 // Migration is additive and safe to rerun.
 await db.exec(await readFile(new URL('../cloud/029_storefront_engagement.sql',import.meta.url),'utf8'));
 for(let i=0;i<2;i++)await db.exec(await readFile(new URL('../cloud/048_variant_restock.sql',import.meta.url),'utf8'));
 const query=async (sql,args=[])=>{const r=await db.query(sql,args);for(const row of r.rows)if(row.value instanceof Uint8Array)row.value=Buffer.from(row.value);return {...r,rowCount:r.rows.length};};
 const pool={query,connect:async()=>({query,release(){}})};
 const asPublic=async fn=>{await db.exec('SET ROLE eshop_public_app');try{return await fn();}finally{await db.exec('RESET ROLE');}};
 const route=(actor,view,body)=>asPublic(()=>storefrontEngagement(pool,actor,qp(view),body));
 const product=async(actor,id='test')=>route(actor,{productId:id});
 const inbox=async actor=>route(actor,{view:'inbox'});
 const change=(actor,action,productId='test')=>route(actor,null,{action,productId});
 const review=(actor)=>route(actor,null,{action:'review',productId:'test',rating:4,text:'ამანათი მივიღე.',photo:png.toString('base64')});
 try{
  await assert.rejects(asPublic(()=>query('SELECT * FROM shop.storefront_reviews')),/permission denied/);
  assert.equal((await product(null)).total,0);
  assert.equal((await product(buyer)).canReview,false);
  await assert.rejects(review(buyer),{status:403});
  await db.exec(`UPDATE shop.purchase_chat_threads SET milestone='delivered' WHERE id='${thread}';
     INSERT INTO shop.purchase_chat_messages VALUES('${thread}','${seller.id}','delivered');`);
  await assert.rejects(review(buyer),{status:403});
  await db.exec(`UPDATE shop.purchase_chat_messages SET sender_id='${buyer.id}' WHERE thread_id='${thread}';`);
  await assert.rejects(review(seller),{status:403});
  await assert.rejects(review(other),{status:403});
  assert.equal((await review(buyer)).review,'pending');
  assert.equal((await product(buyer)).myReview,'pending');
  await assert.rejects(review(buyer),{status:409});
  assert.equal((await product(null)).reviews.length,0);
  await assert.rejects(route(buyer,{view:'moderation'}),{status:403});
  const pending=(await route(founder,{view:'moderation'})).reviews[0], reviewId=pending.id;
  assert.equal(pending.hasPhoto,true);
  assert.doesNotMatch(JSON.stringify(pending),new RegExp(buyer.id+'|'+thread));
  await assert.rejects(route(other,{view:'photo',id:reviewId}),{status:404});
  assert.deepEqual(Buffer.from(await route(founder,{view:'photo',id:reviewId})),png);
  await route(founder,null,{action:'moderate',reviewId,decision:'approve'});
  const pub=await product(null);
  assert.equal(pub.rating,4);assert.equal(pub.total,1);
  assert.doesNotMatch(JSON.stringify(pub),new RegExp(buyer.id+'|'+thread));
  assert.deepEqual(Buffer.from(await route(null,{view:'photo',id:reviewId})),png);
  await assert.rejects(change(buyer,'subscribe','demo-test'),{status:404});

  await change(buyer,'subscribe');await change(buyer,'subscribe');await change(other,'subscribe');await change(other,'unsubscribe');
  assert.equal((await inbox(buyer)).waiting.length,1);
  await db.exec("UPDATE shop.product_inventory SET on_hand=1,reserved=1 WHERE product_id='test'");
  assert.equal((await inbox(buyer)).unread,0);
  await db.exec("UPDATE shop.product_inventory SET reserved=0 WHERE product_id='test'");
  assert.equal((await db.query("SELECT count(*)::int AS n FROM shop.storefront_restock WHERE notified_at IS NOT NULL")).rows[0].n,1);
  assert.deepEqual((await inbox(buyer)).notices.map(x=>[x.productId,x.availableNow]),[['test',true]]);
  assert.equal((await inbox(other)).unread,0);
  await change(buyer,'read');assert.equal((await inbox(buyer)).unread,0);
  await assert.rejects(change(other,'subscribe'),{status:409});
  await db.exec("UPDATE shop.product_inventory SET reserved=1 WHERE product_id='test'");
  assert.equal((await inbox(buyer)).notices[0].availableNow,false);
  await change(buyer,'unsubscribe');assert.equal((await inbox(buyer)).notices.length,0);
  await change(buyer,'subscribe','options');
  assert.equal((await inbox(buyer)).unread,0);
  await db.exec("UPDATE shop.variants SET enabled=true WHERE id=1");
  assert.equal((await inbox(buyer)).unread,1);
  const exact=(actor,action,variantId='2',productId='options')=>route(actor,null,{action,productId,variantId});
  assert.deepEqual((await product(null,'options')).variantRestock,[{variantId:'2',available:false,label:'ზომა: l',subscription:null}]);
  await assert.rejects(exact(null,'subscribe'),{status:401});
  await assert.rejects(exact(buyer,'subscribe','2','test'),{status:404});
  await assert.rejects(exact(buyer,'subscribe','1'),{status:409});
  await assert.rejects(asPublic(()=>query('SELECT * FROM shop.storefront_variant_restock')),/permission denied/);
  await exact(buyer,'subscribe');await exact(buyer,'subscribe');
  assert.equal((await product(buyer,'options')).variantRestock[0].subscription,'waiting');
  assert.equal((await product(other,'options')).variantRestock[0].subscription,null);
  assert.deepEqual((await inbox(buyer)).waiting.map(x=>[x.variantId,x.variantLabel]),[['2','ზომა: l']]);
  assert.equal((await inbox(other)).waiting.length,0);
  // A different variant moves, while the exact opted-in size is still excluded.
  await db.exec("UPDATE shop.variant_inventory SET on_hand=3 WHERE variant_id=1");
  assert.equal((await inbox(buyer)).notices.filter(x=>x.variantId).length,0);
  // Ignore temporarily available intermediate inventory during an atomic stock edit.
  await db.exec(`BEGIN; UPDATE shop.catalog_products SET payload=payload #- '{optionGroups,0,unavailableValues}' WHERE id='options';
    UPDATE shop.variant_inventory SET on_hand=2,reserved=2 WHERE variant_id=2; COMMIT;`);
  assert.equal((await inbox(buyer)).notices.filter(x=>x.variantId).length,0);
  // Hidden category must not send a notice even if exact inventory returns.
  await db.exec("UPDATE shop.categories SET enabled=false WHERE id='base'; UPDATE shop.variant_inventory SET reserved=1 WHERE variant_id=2;");
  await assert.rejects(exact(other,'subscribe'),{status:404});
  assert.equal((await inbox(buyer)).notices.filter(x=>x.variantId).length,0);
  await db.exec("UPDATE shop.categories SET enabled=true WHERE id='base'; UPDATE shop.variant_inventory SET reserved=0 WHERE variant_id=2;");
  assert.equal((await db.query("SELECT count(*)::int AS n FROM shop.storefront_variant_restock WHERE notified_at IS NOT NULL")).rows[0].n,1);
  assert.deepEqual((await inbox(buyer)).notices.filter(x=>x.variantId).map(x=>[x.variantId,x.availableNow,x.read]),[['2',true,false]]);
  assert.equal((await inbox(buyer)).unread,2); // one legacy, one exact
  assert.equal((await inbox(other)).unread,0);
  await exact(other,'read');await exact(other,'unsubscribe');
  assert.equal((await inbox(buyer)).unread,2);
  await exact(buyer,'read'); assert.equal((await inbox(buyer)).unread,1);
  await exact(buyer,'unsubscribe');assert.equal((await inbox(buyer)).notices.length,1);
  await db.exec("UPDATE shop.categories SET enabled=false WHERE id='base'");
  await assert.rejects(product(null),{status:404});
  await assert.rejects(route(null,{view:'photo',id:reviewId}),{status:404});
  assert.equal((await inbox(buyer)).notices[0].availableNow,false);
 }finally{await db.close();}
});
