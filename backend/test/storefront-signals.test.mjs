import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {signalsQuery,storefrontSignals} from '../cloud/storefront-signals.mjs';

const buyer={id:'11111111-1111-4111-8111-111111111111'}, other={id:'22222222-2222-4222-8222-222222222222'};
const founder={id:'33333333-3333-4333-8333-333333333333',founder:true}, seller={id:'44444444-4444-4444-8444-444444444444'};
const query=v=>new URLSearchParams(v||{});

test('rejects actor spoofing, ambiguous queries, bad reasons and anonymous mutations before SQL',async()=>{
 const never={connect(){throw Error('must not touch DB');},query(){throw Error('must not touch DB');}};
 await assert.rejects(storefrontSignals(never,null,query({view:'inbox'})),{status:401});
 await assert.rejects(storefrontSignals(never,buyer,query(),{action:'report',productId:'example',reporterId:other.id,reason:'other',details:'description'}),{status:400});
 await assert.rejects(storefrontSignals(never,buyer,query(),{action:'report',productId:'example',reason:'other',details:'no'}),{status:400});
 await assert.rejects(storefrontSignals(never,buyer,query(),{action:'report',productId:'example',reason:'unknown',details:'description'}),{status:400});
 await assert.rejects(storefrontSignals(never,buyer,query({view:'moderation'})),{status:403});
 await assert.rejects(storefrontSignals(never,buyer,query(),{action:'resolve',reportId:randomUUID(),outcome:'resolved'}),{status:403});
 assert.throws(()=>signalsQuery(new URLSearchParams('productId=one&productId=one'),{}),{status:400});
 assert.throws(()=>signalsQuery(query({productId:'one'}),{productId:'two'}),{status:400});
 assert.equal(signalsQuery(query({productId:'one'}),{productId:'one',path:['api','v1']}).get('productId'),'one');
});

test('disposable PostgreSQL: saved favorite opt-in, transactional price notices, isolated reports and founder resolution',
 {skip:!process.env.ESHOP_EMBEDDED_POSTGRES_MODULE,timeout:60000},async()=>{
 const {default:EmbeddedPostgres}=await import(process.env.ESHOP_EMBEDDED_POSTGRES_MODULE);
 const base=await mkdtemp('/tmp/eshop-signal-db-');
 const db=new EmbeddedPostgres({databaseDir:base+'/data',user:'postgres',password:'isolated-test-only',
  port:Number(process.env.LOCAL_PGPORT||55491),persistent:false,postgresFlags:['-c','unix_socket_directories=','-c','listen_addresses=127.0.0.1'],onLog:line=>{if(process.env.ESHOP_TEST_DEBUG)process.stderr.write(line)},onError:console.error});
 let root;
 try{
  await db.initialise();await db.start();root=db.getPgClient();await root.connect();
  const version=(await root.query("SHOW server_version")).rows[0].server_version;
  console.log('Isolated PostgreSQL '+version);
  await root.query("CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN; CREATE EXTENSION IF NOT EXISTS pgcrypto; CREATE SCHEMA shop; CREATE TABLE shop.schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());");
  for(const directory of ['migrations','cloud']){
   const dir=fileURLToPath(new URL('../'+directory+'/',import.meta.url));
   for(const name of (await readdir(dir)).filter(n=>n.endsWith('.sql')&&!n.includes('supabase_auth')&&n!=='002_clean_catalog.sql'&&n!=='030_purchase_chat_expiration_hosted.sql').sort()){
    await root.query(await readFile(dir+name,'utf8'));
   }
  }
  await root.query(await readFile(new URL('../cloud/033_storefront_signals.sql',import.meta.url),'utf8'));
  const rootId='qa-category', storeId=randomUUID();
  await root.query("INSERT INTO shop.local_users(id,email,display_name,password_hash,role,is_founder) VALUES ($1,'buyer@example.invalid','Buyer','not-a-password','customer',false),($2,'other@example.invalid','Other','not-a-password','customer',false),($3,'founder@example.invalid','Founder','not-a-password','admin',true),($4,'seller@example.invalid','Seller Fixture','not-a-password','customer',false)",[buyer.id,other.id,founder.id,seller.id]);
  await root.query("INSERT INTO shop.seller_stores(id,owner_id,name,status) VALUES($1,$2,'Isolated Fixture Store','approved')",[storeId,seller.id]);
  await root.query("INSERT INTO shop.categories(id,parent_id,root_id,title,position) VALUES($1,NULL,$1,'QA Electronics',0)",[rootId]);
  for(const [id,title,isTest] of [['qa-product','Original listing',false],['qa-unwatched','Other listing',false],['qa-synthetic','[სატესტო] non-sale',true]]){
   const item={id,title,category:rootId,brand:'',status:'active',price:100,currency:'GBP',stock:4,...(isTest?{testBatch:'qa'}:{})};
   await root.query("INSERT INTO shop.catalog_products(id,payload) VALUES($1,$2)",[id,item]);
   await root.query("INSERT INTO shop.product_details(product_id,root_id,category_id,sku,is_demo,seller_id) VALUES($1,$2,$2,$3,false,$4)",[id,rootId,'sku-'+id,storeId]);
   await root.query("INSERT INTO shop.product_inventory(product_id,on_hand) VALUES($1,4)",[id]);
  }
  const prod='qa-product';
  // Test through a true per-connection SET ROLE; explicit sequencing keeps this fixture lightweight.
  const runtime=async fn=>{const c=db.getPgClient();await c.connect();try{await c.query('SET ROLE eshop_public_app');return await fn(c);}finally{await c.end();}};
  const pool={query:(...args)=>runtime(c=>c.query(...args)),async connect(){const c=db.getPgClient();await c.connect();await c.query('SET ROLE eshop_public_app');return {query:c.query.bind(c),release:()=>void c.end()};}};
  const api=(user,q,body)=>storefrontSignals(pool,user,query(q),body);
  const watch=(user,action='watch',productId=prod)=>api(user,null,{action,productId});
  const inbox=(user,view='inbox')=>api(user,{view});
  const listings=async()=>await root.query("SELECT account_id,new_price FROM shop.storefront_price_notice ORDER BY created_at");
  const price=async(n,id=prod,c='GBP')=>root.query("UPDATE shop.catalog_products SET payload=jsonb_set(jsonb_set(payload,'{price}',to_jsonb($1::numeric)),'{currency}',to_jsonb($2::text)) WHERE id=$3",[n,c,id]);
  const report=(user,productId=prod,reason='misleading',details='Listing claims a different condition.')=>api(user,null,{action:'report',productId,reason,details});
  await assert.rejects(runtime(c=>c.query('SELECT * FROM shop.storefront_listing_report')),{code:'42501'});
  await assert.rejects(runtime(c=>c.query('SELECT * FROM shop.storefront_price_notice')),{code:'42501'});
  await assert.rejects(runtime(c=>c.query("SELECT shop.storefront_price_refresh('qa-product',NULL)")),{code:'42501'});
  await assert.rejects(watch(buyer),{message:'signals_favorite_required'});
  await root.query("INSERT INTO shop.user_wishlist VALUES($1,$3),($2,$3),($1,'qa-synthetic')",[buyer.id,other.id,prod]);
  await assert.rejects(watch(buyer,'watch','qa-synthetic'),{status:404});
  await Promise.all([watch(buyer),watch(buyer)]);
  assert.deepEqual((await api(buyer,{view:'favorites'})).watched,[prod]);
  assert.deepEqual((await api(other,{view:'favorites'})).watched,[]);
  await price(95,'qa-unwatched');assert.equal((await listings()).rowCount,0);
  await price(95);await price(95);await price(105);await price(95);await price(98);
  assert.deepEqual((await listings()).rows,[{account_id:buyer.id,new_price:'95.00'}]);
  await watch(other); // Other opts in at 98 without retrospective notice.
  await price(87);
  assert.equal((await inbox(buyer,'summary')).unread,2);
  assert.equal((await inbox(other,'summary')).unread,1);
  const bought=(await inbox(buyer)).notices, separate=(await inbox(other)).notices;
  assert.equal(bought[0].previousPrice,95);assert.equal(separate[0].previousPrice,98);
  assert.doesNotMatch(JSON.stringify(bought),new RegExp(other.id));
  await assert.rejects(api(other,null,{action:'price-read',noticeId:bought[0].id}),{status:404});
  await api(buyer,null,{action:'price-read',noticeId:bought[0].id});
  assert.equal((await inbox(buyer)).unread,1);assert.equal((await inbox(other)).unread,1);
  await price(65,prod,'EUR');assert.equal((await listings()).rowCount,3);
  await price(60,prod,'EUR');assert.equal((await listings()).rowCount,5);
  await root.query('BEGIN');await price(52,prod,'EUR');await root.query('ROLLBACK');
  assert.equal((await listings()).rowCount,5);
  await price(42,prod,'EUR');
  assert.equal((await listings()).rowCount,7);
  await root.query("DELETE FROM shop.user_wishlist WHERE user_id=$1 AND product_id=$2",[other.id,prod]);
  assert.equal((await inbox(other)).unread,0);
  assert.deepEqual((await api(other,{view:'favorites'})).watched,[]);
  await assert.rejects(report(seller),{message:'signals_report_forbidden'});
  await assert.rejects(report(founder),{message:'signals_report_forbidden'});
  await report(buyer);
  await assert.rejects(report(buyer),{message:'signals_report_exists'});
  assert.equal((await api(buyer,{productId:prod})).reportStatus,'pending');
  assert.equal((await api(other,{productId:prod})).reportStatus,null);
  await report(other,prod,'other','ეს არის მეორე პირადი შეტყობინება.');
  const queue=(await api(founder,{view:'moderation'})).pending;
  assert.equal(queue.length,2);
  assert.equal(queue[0].snapshot.title,'Original listing');
  assert.equal(queue[0].snapshot.store,'Isolated Fixture Store');
  assert.doesNotMatch(JSON.stringify(queue),new RegExp(buyer.id+'|buyer@example.invalid|other@example.invalid|reporterId'));
  await root.query("UPDATE shop.catalog_products SET payload=payload||'{\"title\":\"Edited listing\",\"status\":\"archived\"}'::jsonb WHERE id=$1",[prod]);
  const after=(await api(founder,{view:'moderation'})).pending;
  assert.equal(after[0].snapshot.title,'Original listing');assert.equal(after[0].listed,false);
  assert.equal((await inbox(buyer)).unread,0);
  assert.equal((await inbox(buyer)).watches[0].title,null);assert.equal((await inbox(buyer)).watches[0].listed,false);
  await api(founder,null,{action:'resolve',reportId:queue[0].id,outcome:'resolved',note:'Checked with internal team'});
  await assert.rejects(api(founder,null,{action:'resolve',reportId:queue[0].id,outcome:'dismissed'}),{status:404});
  assert.equal((await api(founder,{view:'moderation'})).closed[0].status,'resolved');
  assert.equal((await root.query("SELECT count(*)::int AS n FROM shop.admin_audit WHERE action='storefront.report.resolved'")).rows[0].n,1);
  await root.query("UPDATE shop.catalog_products SET payload=payload||'{\"status\":\"active\"}'::jsonb WHERE id=$1",[prod]);
  assert.equal((await api(buyer,{productId:prod})).reportStatus,'resolved');
  assert.equal((await api(buyer,{productId:prod})).reportCooldown,true);
  assert.equal((await root.query('SELECT status FROM shop.catalog_products WHERE id=$1',[prod])).rows[0].status,'active');
  await watch(buyer,'unwatch');
  assert.equal((await inbox(buyer)).unread,0);
  assert.deepEqual((await api(buyer,{view:'favorites'})).watched,[]);
 }finally{
  try{await root?.end();}finally{try{await db.stop();}finally{await rm(base,{recursive:true,force:true});}}
 }
});
