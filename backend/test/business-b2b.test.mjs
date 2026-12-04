import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {businessB2B,normalizeBusinessB2B} from '../cloud/business-b2b.mjs';

test('strict B2B body shape rejects impersonation and decimal/negative amounts',()=>{
 assert.deepEqual(normalizeBusinessB2B({action:'company_create',name:' Shop '}),['company_create',{name:'Shop'}]);
 assert.throws(()=>normalizeBusinessB2B({action:'budget_set',minor:13.12}),{status:400});
 assert.throws(()=>normalizeBusinessB2B({action:'budget_set',minor:-1}),{status:400});
 assert.throws(()=>normalizeBusinessB2B({action:'company_create',name:'Shop',actor:'external'}),{status:400});
 assert.throws(()=>normalizeBusinessB2B({action:'toString'}),{status:400});
});

test('disposable PostgreSQL B2B authorization and quote workflow',{skip:!process.env.ESHOP_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(process.env.ESHOP_PGLITE_MODULE);
 const db=new PGlite(),id=n=>'bb000000-0000-4000-8000-00000000000'+n,owner=id(1),founder=id(2),reviewer=id(3),seller=id(4),stranger=id(5),store=id(6);
 try{
 await db.exec(`
   CREATE ROLE eshop_public_app; CREATE ROLE eshop_owner_runtime; CREATE ROLE eshop_app;
   CREATE SCHEMA shop; GRANT USAGE ON SCHEMA shop TO eshop_public_app;
   CREATE TABLE shop.local_users(id uuid PRIMARY KEY, is_founder boolean,role text,blocked boolean, display_name text);
   CREATE TABLE shop.seller_stores(id uuid PRIMARY KEY,owner_id uuid REFERENCES shop.local_users(id));
   CREATE TABLE shop.catalog_products(id text PRIMARY KEY,currency text,title text);
   CREATE TABLE shop.product_details(product_id text, seller_id uuid);
   CREATE TABLE shop.growth_product_settings(product_id text,wholesale boolean);
   CREATE FUNCTION shop.storefront_actor() RETURNS uuid LANGUAGE SQL STABLE AS $$SELECT nullif(current_setting('eshop.storefront_actor',true),'')::uuid$$;
   CREATE FUNCTION shop.storefront_public_product(product text) RETURNS boolean LANGUAGE SQL STABLE AS
   $$SELECT EXISTS(SELECT 1 FROM shop.catalog_products p WHERE p.id=product)$$;
   CREATE FUNCTION shop.community_product_store(product text) RETURNS uuid LANGUAGE SQL STABLE AS
   $$SELECT seller_id FROM shop.product_details d WHERE d.product_id=product$$;
 `);
 await db.exec(`INSERT INTO shop.local_users VALUES ('${owner}',false,'customer',false,'Owner'),('${founder}',true,'admin',false,'Founder'),
  ('${reviewer}',false,'customer',false,'Reviewer'),('${seller}',false,'customer',false,'Seller'),('${stranger}',false,'customer',false,'Stranger');
  INSERT INTO shop.seller_stores VALUES('${store}','${seller}');
  INSERT INTO shop.catalog_products VALUES('test-one','GEL','Product');
  INSERT INTO shop.product_details VALUES('test-one','${store}');
  INSERT INTO shop.growth_product_settings VALUES('test-one',true);`);
 await db.exec(await readFile(new URL('../cloud/102_business_b2b.sql',import.meta.url),'utf8'));
 await db.exec('SET ROLE eshop_public_app');
 const act=(actor,body)=>businessB2B({connect:async()=>({query:db.query.bind(db),release:()=>{}})},{id:actor},body);
 await assert.rejects(db.query('SELECT * FROM shop.business_companies'),{code:'42501'});
 await act(owner,{action:'company_create',name:'Company'});
 const {company}=await act(owner);assert.equal(company.status,'pending');
 await assert.rejects(act(stranger,{action:'company_review',id:company.id,status:'approved'}),{status:403});
 await act(founder,{action:'company_review',id:company.id,status:'approved'});
 await act(owner,{action:'budget_set',minor:3000});
 await act(owner,{action:'invite_create',role:'approver'});
 const {invites}=await act(owner);assert.equal(invites.length,1);
 await act(reviewer,{action:'invite_accept',id:invites[0].id});
 await assert.rejects(act(stranger,{action:'invite_accept',id:invites[0].id}),{status:404});
 await act(owner,{action:'rfq_create',product:'test-one',quantity:2,note:'Two'});
 const {rfqs}=await act(owner);assert.equal(rfqs.length,1);
 assert.deepEqual((await act(stranger)).rfqs,[]);
 await assert.rejects(act(stranger,{action:'rfq_quote',id:rfqs[0].id,minor:1200}),{status:404});
 await act(seller,{action:'rfq_quote',id:rfqs[0].id,minor:1200});
 await act(owner,{action:'request_create',id:rfqs[0].id});
 const {requests}=await act(owner);assert.equal(requests[0].total_minor,2400);
 await assert.rejects(act(owner,{action:'request_review',id:requests[0].id,status:'approved'}),{status:403});
 await act(reviewer,{action:'request_review',id:requests[0].id,status:'approved'});
 assert.equal((await act(owner)).company.committed,2400);
 await assert.rejects(act(owner,{action:'budget_set',minor:100}),{status:409});
 await act(owner,{action:'request_cancel',id:requests[0].id});
 assert.equal((await act(owner)).company.committed,0);
 }finally{await db.close();}
});
