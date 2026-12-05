import assert from 'node:assert/strict';
import pg from 'pg';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {founderStockVerification,founderStockVerificationSnapshot} from '../cloud/founder-stock-verification.mjs';

// Standalone, schema-shape harness: only mutate an explicitly disposable loopback database.
const url=new URL(process.env.DATABASE_URL);
if(process.env.ESHOP_DISPOSABLE_DB!=='yes'||!['127.0.0.1','localhost'].includes(url.hostname))
 throw Error('A disposable loopback database is required');
const root=new pg.Pool({connectionString:url.href});
const as=role=>{const target=new URL(url);target.username=role;return new pg.Pool({connectionString:target.href});};
const owner=as('eshop_owner_runtime'),ordinary=as('eshop_public_app');
const founder={id:randomUUID(),founder:true},buyer={id:randomUUID(),founder:false},store= randomUUID();
try{
 await root.query(`
 CREATE ROLE eshop_public_app LOGIN;
 CREATE ROLE eshop_owner_runtime LOGIN;
 CREATE SCHEMA shop;
 GRANT USAGE ON SCHEMA shop TO eshop_public_app,eshop_owner_runtime;
 CREATE TABLE shop.local_users (id uuid PRIMARY KEY, is_founder boolean, role text, blocked boolean NOT NULL DEFAULT false);
 CREATE TABLE shop.seller_stores (id uuid PRIMARY KEY, owner_id uuid, status text);
 CREATE TABLE shop.catalog_products (
   id text PRIMARY KEY, title text, payload jsonb, status text, currency text, price numeric);
 CREATE TABLE shop.product_details (product_id text PRIMARY KEY, sku text, seller_id uuid, is_demo boolean);
 CREATE TABLE shop.product_inventory (product_id text PRIMARY KEY,on_hand int,reserved int,verified bool,updated_at timestamptz);
 CREATE TABLE shop.variants (id bigint PRIMARY KEY, product_id text,options jsonb, enabled bool);
 CREATE TABLE shop.variant_inventory (variant_id bigint PRIMARY KEY,product_id text,on_hand int,reserved int,verified bool);
 CREATE FUNCTION shop.storefront_founder(a uuid) RETURNS bool LANGUAGE sql AS
 $$ SELECT EXISTS(SELECT 1 FROM shop.local_users WHERE id=a AND is_founder AND role='admin' AND NOT blocked) $$;
 CREATE FUNCTION shop.storefront_public_product(p_product text) RETURNS bool LANGUAGE sql AS
 $$ SELECT EXISTS(SELECT 1 FROM shop.catalog_products WHERE id=p_product AND status='active') $$;
 CREATE FUNCTION shop.publication_fingerprint(p jsonb) RETURNS text LANGUAGE sql AS $$ SELECT md5(p::text) $$;
 `);
 await root.query(await readFile(new URL('../cloud/124_founder_stock_verification.sql',import.meta.url),'utf8'));
 await root.query("INSERT INTO shop.local_users (id,is_founder,role) VALUES($1,true,'admin'),($2,false,'customer')",[founder.id,buyer.id]);
 await root.query("INSERT INTO shop.seller_stores VALUES($1,$2,'approved')",[store,buyer.id]);
 const add=async(id,payload,title='Real matching item')=>{
  await root.query("INSERT INTO shop.catalog_products VALUES($1,$2,$3,'active','GEL',12.15)",[id,title,payload]);
  await root.query("INSERT INTO shop.product_details VALUES($1,'SUPPLIER-SKU',$2,false)",[id,store]);
  await root.query("INSERT INTO shop.product_inventory VALUES($1,3,1,false,now())",[id]);
 };
 await add('actual-sku',{});
 await add('catalog-starter',{catalogStarter:true});
 await add('catalog-retired',{catalogRetired:true});
 await add('labeled-sample',{},' [TEST] sample unit');
 await root.query(`INSERT INTO shop.variants VALUES(2,'actual-sku','{"size":"M"}',true),(10,'actual-sku','{"size":"L"}',true),(14,'actual-sku','{"size":"S"}',false);
 INSERT INTO shop.variant_inventory VALUES(2,'actual-sku',1,1,false),(10,'actual-sku',2,0,false),(14,'actual-sku',1,0,false)`);
 await assert.rejects(ordinary.query("SELECT shop.founder_verify_stock($1,'actual-sku',null,null)",[founder.id]),{code:'42501'});
 await assert.rejects(founderStockVerificationSnapshot(owner,buyer,'actual-sku'),{status:403});
 await assert.rejects(founderStockVerificationSnapshot(owner,{...buyer,founder:true},'actual-sku'),{status:403});
 for(const id of ['catalog-starter','catalog-retired','labeled-sample'])
  await assert.rejects(founderStockVerificationSnapshot(owner,founder,id),{status:404});
 const snap=await founderStockVerificationSnapshot(owner,founder,'actual-sku');
 assert.deepEqual(snap.expected.variants.map(x=>x.id),['2','10']);
 assert.equal(snap.verified,false);
 const write=(expected,evidence='Packing sheet SKU count inspected')=>
  founderStockVerification(owner,founder,{productId:'actual-sku',expected,evidence});
 await assert.rejects(write(snap.expected,' '),{status:400});
 await root.query("UPDATE shop.variant_inventory SET on_hand=on_hand+1 WHERE variant_id=10");
 await assert.rejects(write(snap.expected),{status:409,message:'stock_verification_stock_changed'});
 const refreshed=await founderStockVerificationSnapshot(owner,founder,'actual-sku');
 assert.notDeepEqual(refreshed.expected.variants,snap.expected.variants);
 const body=structuredClone(refreshed.expected);
 body.variants.reverse();
 const accepted=await write(body);
 assert.deepEqual(accepted,{ok:true,productId:'actual-sku',verifiedVariants:2});
 assert.deepEqual((await root.query("SELECT on_hand,reserved,verified FROM shop.product_inventory WHERE product_id='actual-sku'")).rows,[{on_hand:3,reserved:1,verified:true}]);
 assert.deepEqual((await root.query("SELECT verified FROM shop.variant_inventory ORDER BY variant_id")).rows.map(x=>x.verified),[true,true,false]);
 assert.equal((await root.query('SELECT count(*)::int AS n FROM shop.founder_stock_verification_log WHERE actor_id=$1 AND product_id=$2',[founder.id,'actual-sku'])).rows[0].n,1);
 await assert.rejects(owner.query('SELECT evidence FROM shop.founder_stock_verification_log'),{code:'42501'});
 assert.ok(!JSON.stringify(await founderStockVerificationSnapshot(owner,founder,'actual-sku')).includes('Packing sheet'));
 await root.query("UPDATE shop.variant_inventory SET on_hand=on_hand+1 WHERE variant_id=10");
 assert.equal((await root.query("SELECT verified FROM shop.variant_inventory WHERE variant_id=10")).rows[0].verified,false);
 await root.query("UPDATE shop.product_details SET sku='REPLACEMENT-SKU' WHERE product_id='actual-sku'");
 assert.equal((await founderStockVerificationSnapshot(owner,founder,'actual-sku')).verified,false);
 await assert.rejects(write(body),{status:409});
 console.log('PASS founder stock verification: role scope, real listing, variant CAS, unchanged counts, private audit, verification invalidation');
}finally{await Promise.all([root.end(),owner.end(),ordinary.end()]);}
