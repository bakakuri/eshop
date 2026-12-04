import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {businessRewards,rewardsAction} from '../cloud/business-rewards.mjs';
const a='11111111-1234-4321-8123-333333333333';
const b='11111111-1234-4321-8123-333333333334';
const f='11111111-1234-4321-8123-333333333335';
const id='11111111-1234-4321-8123-222222222222';
const q=(v='')=>new URLSearchParams(v);
test('strict route, view, founder and payload boundaries',()=>{
 assert.throws(()=>rewardsAction(null,q(),null),{status:401});
 assert.throws(()=>rewardsAction({id:a},q('view=admin'),null),{status:403});
 assert.throws(()=>rewardsAction({id:a},q('view=summary&view=admin'),null),{status:400});
 assert.throws(()=>rewardsAction({id:a},q(),{action:'coupon_preview',code:'TEST',productId:'listing',quantity:1,discountMinor:99999}),{status:400});
 assert.throws(()=>rewardsAction({id:f,founder:true},q(),{action:'coupon_create',code:'TEST',name:'Name',percent:30,minimumMinor:0,endsAt:'2027-02-31T12:00:00.000Z'}),{status:400});
 assert.deepEqual(rewardsAction({id:a},q(),{action:'coupon_preview',code:'ABC',productId:'listing',quantity:1}),{action:'coupon_preview',params:{code:'ABC',productId:'listing',quantity:1}});
});
test('service binds authenticated identity and rolls back denied action',async()=>{
 const log=[],client={query:async(...a)=>{log.push(a);return{rows:[{result:{error:'forbidden'}}]};},release:()=>log.push(['release'])};
 await assert.rejects(businessRewards({connect:async()=>client},{id:a},q(),null),{status:403});
 assert.deepEqual(log,[['BEGIN'],["SELECT set_config('eshop.storefront_actor',$1,true)",[a]],['SELECT shop.business_rewards($1,$2::jsonb) AS result',['summary','{}']],['ROLLBACK'],['release']]);
});
const pg=process.env.ESHOP_REWARDS_PGLITE_MODULE;
test('Postgres actor scoping, coupon estimates and idempotent noncash credit',{skip:!pg}, async()=>{
 const {PGlite}=await import(pathToFileURL(pg));
 const db=new PGlite();
 try{
 await db.exec(`CREATE SCHEMA shop; CREATE ROLE eshop_public_app; CREATE ROLE eshop_owner_runtime; CREATE ROLE eshop_app;
  GRANT USAGE ON SCHEMA shop TO eshop_public_app;
  CREATE TABLE shop.local_users(id uuid PRIMARY KEY,email text,is_founder boolean,role text,blocked boolean);
  CREATE TABLE shop.purchase_chat_threads(id uuid PRIMARY KEY,buyer_id uuid,seller_id uuid,milestone text);
  CREATE TABLE shop.purchase_chat_commerce(thread_id uuid PRIMARY KEY,cancellation jsonb,return_request jsonb);
  CREATE TABLE shop.purchase_chat_line_returns(id uuid PRIMARY KEY,thread_id uuid,status text);
  CREATE TABLE shop.catalog_products(id text PRIMARY KEY,price numeric,stock integer,currency text,visible boolean);
  CREATE FUNCTION shop.storefront_actor() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('eshop.storefront_actor',true),'')::uuid$$;
  CREATE FUNCTION shop.storefront_public_product(text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT visible FROM shop.catalog_products WHERE id=$1$$;
  INSERT INTO shop.local_users VALUES ('${a}','a@example.org',false,'customer',false),('${b}','b@example.org',false,'customer',false),('${f}','founder@example.org',true,'admin',false);
  INSERT INTO shop.catalog_products VALUES ('listing',10.50,5,'GEL',true),('private',14,5,'GEL',false),('foreign',8,5,'EUR',true);
  INSERT INTO shop.purchase_chat_threads VALUES ('${id}','${a}','${b}','delivered');`);
 await db.exec(await readFile(new URL('../cloud/103_business_rewards.sql',import.meta.url),'utf8'));
 const action=async(actor,act,p={})=>{
  await db.exec('SET ROLE eshop_public_app');
  try{
   await db.query("SELECT set_config('eshop.storefront_actor',$1,false)",[actor]);
   const {rows:[row]}=await db.query('SELECT shop.business_rewards($1,$2) AS result',[act,JSON.stringify(p)]);
   return row.result;
  }finally{await db.exec('RESET ROLE');}
 };
 assert.deepEqual(await action(a,'admin'),{error:'forbidden'});
 assert.deepEqual(await action(a,'credit_grant',{email:'b@example.org'}),{error:'forbidden'});
 assert.equal((await action(a,'summary')).points,1);
 assert.equal((await action(b,'summary')).points,0);
 await db.query("INSERT INTO shop.purchase_chat_line_returns VALUES ($1,$2,'approved')",[a,id]);
 assert.equal((await action(a,'summary')).points,0);
 assert.deepEqual(await action(f,'coupon_create',{code:'WINTER10',name:'Winter',percent:10,minimumMinor:1050,endsAt:new Date(Date.now()+86400000).toISOString()}),{ok:true});
 const args={code:'WINTER10',productId:'listing',quantity:2};
 assert.deepEqual(await action(a,'coupon_preview',args),{code:'WINTER10',name:'Winter',percent:10,subtotalMinor:2100,discountMinor:210,projectedMinor:1890,currency:'GEL',eligible:true,applied:false});
 for(const productId of ['private','foreign'])assert.deepEqual(await action(a,'coupon_preview',{...args,productId}),{error:'unavailable'});
 await action(f,'coupon_set_enabled',{code:args.code,enabled:false});
 assert.deepEqual(await action(a,'coupon_preview',args),{error:'unavailable'});
 const grant={id,amountMinor:1000,email:'a@example.org',note:'Promo'};
 for(let i=0;i<2;i++)assert.deepEqual(await action(f,'credit_grant',grant),{ok:true});
 assert.deepEqual(await action(f,'credit_grant',{...grant,amountMinor:1001}),{error:'duplicate'});
 assert.equal((await action(a,'summary')).creditMinor,1000);
 assert.equal((await action(b,'summary')).creditMinor,0);
 assert.equal((await action(a,'summary')).redeemable,false);
 await action(f,'credit_revoke',{id});
 assert.equal((await action(a,'summary')).creditMinor,0);
 await db.exec('SET ROLE eshop_public_app');
 await assert.rejects(db.query('SELECT * FROM shop.business_reward_credits'),/permission denied/i);
 }finally{await db.close();}
});
