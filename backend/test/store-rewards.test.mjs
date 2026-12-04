import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {storeRewards,storeRewardsAction} from '../cloud/store-rewards.mjs';
const id=n=>'11111111-1234-4321-8123-'+String(n).padStart(12,'0');
const buyer=id(1),owner=id(2),other=id(3),founder=id(4),store=id(5),store2=id(6),order=id(7),request=id(8);
const q=(v='')=>new URLSearchParams(v);
const draft={action:'credit_grant',storeId:store,requestId:request,buyerEmail:'BUYER@example.com',amountMinor:250,reason:'Loyal customer'};

test('accepts only scoped writes and authenticated reads',()=>{
 assert.throws(()=>storeRewardsAction(null,q(),null),{status:401});
 assert.throws(()=>storeRewardsAction({id:owner},q('view=manage&view=summary'),null),{status:400});
 assert.throws(()=>storeRewardsAction({id:owner},q('storeId='+store),null),{status:400});
 assert.throws(()=>storeRewardsAction({id:owner},q(),{...draft,buyerId:buyer}),{status:400});
 assert.throws(()=>storeRewardsAction({id:owner},q(),{...draft,amountMinor:2.5}),{status:400});
 assert.deepEqual(storeRewardsAction({id:owner},q(),draft).params.buyerEmail,'buyer@example.com');
});

test('sets authenticated actor in transaction and rolls back denied call',async()=>{
 const events=[],client={query:async(...a)=>{events.push(a);return{rows:[{result:{error:'forbidden'}}]};},release:()=>events.push(['released'])};
 await assert.rejects(storeRewards({connect:async()=>client},{id:buyer},q(),draft),{status:403});
 assert.deepEqual(events[1],["SELECT set_config('eshop.storefront_actor',$1,true)",[buyer]]);
 assert.deepEqual(events.slice(-2),[['ROLLBACK'],['released']]);
});

const pg=process.env.ESHOP_REWARDS_PGLITE_MODULE;
test('Postgres computes per-store net earning and enforces owner-scoped audit and grants',{skip:!pg},async()=>{
 const {PGlite}=await import(pathToFileURL(pg));
 const db=new PGlite();
 try{
 await db.exec(`CREATE SCHEMA shop; CREATE ROLE eshop_public_app; CREATE ROLE eshop_owner_runtime; CREATE ROLE eshop_app;
  GRANT USAGE ON SCHEMA shop TO eshop_public_app;
  CREATE TABLE shop.local_users(id uuid PRIMARY KEY,email text,blocked boolean);
  CREATE TABLE shop.seller_stores(id uuid PRIMARY KEY,owner_id uuid,status text,name text);
  CREATE TABLE shop.purchase_chat_threads(id uuid PRIMARY KEY,buyer_id uuid,seller_id uuid,founder_id uuid,store_id uuid,milestone text,product_id text,snapshot jsonb);
  CREATE TABLE shop.purchase_chat_commerce(thread_id uuid PRIMARY KEY,quote jsonb,cancellation jsonb,return_request jsonb);
  CREATE TABLE shop.purchase_chat_proposals(thread_id uuid PRIMARY KEY,items jsonb,buyer_confirmed_at timestamptz);
  CREATE TABLE shop.purchase_chat_messages(thread_id uuid,milestone text,sender_id uuid);
  CREATE TABLE shop.purchase_chat_line_returns(thread_id uuid,line_no smallint,quantity integer,status text);
  CREATE TABLE shop.catalog_products(id text PRIMARY KEY,payload jsonb);
  CREATE TABLE shop.product_details(product_id text PRIMARY KEY,is_demo boolean);
  CREATE FUNCTION shop.storefront_actor() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('eshop.storefront_actor',true),'')::uuid$$;
  INSERT INTO shop.local_users VALUES ('${buyer}','buyer@example.com',false),('${owner}','owner@example.com',false),('${other}','other@example.com',false),('${founder}','founder@example.com',false);
  INSERT INTO shop.seller_stores VALUES ('${store}','${owner}','approved','Store A'),('${store2}','${other}','approved','Store B');
  INSERT INTO shop.catalog_products VALUES ('actual','{}'),('seed','{"testBatch":true}');
  INSERT INTO shop.purchase_chat_threads VALUES ('${order}','${buyer}','${owner}','${founder}','${store}','delivered','actual','{}');
  INSERT INTO shop.purchase_chat_commerce VALUES ('${order}','{"currency":"GEL","subtotal":120,"shippingFee":5,"couponDiscount":9.41,"total":115.59}',null,null);
  INSERT INTO shop.purchase_chat_proposals VALUES ('${order}','[{"price":60,"quantity":2}]',now());
  INSERT INTO shop.purchase_chat_messages VALUES ('${order}','delivered','${buyer}');
 `);
 await db.exec(await readFile(new URL('../cloud/108_store_rewards.sql',import.meta.url),'utf8'));
 const action=async(actor,act,p={})=>{
  await db.exec('SET ROLE eshop_public_app');
  try{
   await db.query("SELECT set_config('eshop.storefront_actor',$1,false)",[actor]);
   const {rows:[row]}=await db.query('SELECT shop.store_rewards($1,$2) AS result',[act,JSON.stringify(p)]);
   return row.result;
  }finally{await db.exec('RESET ROLE');}
 };
 assert.equal((await action(buyer,'summary')).stores[0].pointsMinor,110);
 await db.query("INSERT INTO shop.purchase_chat_line_returns VALUES ($1,0,1,'approved')",[order]);
 assert.equal((await action(buyer,'summary')).stores[0].pointsMinor,55);
 await db.query("UPDATE shop.purchase_chat_threads SET product_id='seed' WHERE id=$1",[order]);
 assert.equal((await action(buyer,'summary')).stores.length,0);
 const grant={...draft,buyerEmail:'buyer@example.com'};
 assert.deepEqual(await action(other,'credit_grant',grant),{error:'forbidden'});
 assert.deepEqual(await action(other,'credit_grant',{...grant,storeId:store2}),{error:'account_not_found'});
 assert.deepEqual(await action(owner,'credit_grant',grant),{ok:true});
 assert.deepEqual(await action(owner,'credit_grant',grant),{ok:true});
 assert.deepEqual(await action(owner,'credit_grant',{...grant,amountMinor:300}),{error:'duplicate'});
 assert.equal((await action(buyer,'summary')).stores[0].creditMinor,250);
 assert.equal((await action(other,'summary')).stores.length,0);
 const campaign=await action(owner,'campaign_create',{storeId:store,title:'Summer rewards',description:'Store offer'});
 assert.equal((await action(buyer,'summary')).stores[0].campaigns[0].title,'Summer rewards');
 assert.deepEqual(await action(other,'campaign_set_enabled',{storeId:store2,campaignId:campaign.campaignId,enabled:false}),{error:'unavailable'});
 const update={storeId:store,campaignId:campaign.campaignId,enabled:false};
 await action(owner,'campaign_set_enabled',update);await action(owner,'campaign_set_enabled',update);
 assert.equal((await action(buyer,'summary')).stores[0].campaigns.length,0);
 assert.equal((await action(owner,'manage')).campaigns[0].enabled,false);
 assert.equal((await db.query('SELECT count(*)::integer AS n FROM shop.store_reward_campaign_events')).rows[0].n,2);
 await db.exec('SET ROLE eshop_public_app');
 await assert.rejects(db.query('SELECT * FROM shop.store_reward_ledger'),/permission denied/i);
 await assert.rejects(db.query('SELECT * FROM shop.store_reward_balance($1,$2)',[store,buyer]),/permission denied/i);
 }finally{await db.close();}
});
