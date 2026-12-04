import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {demoPayment} from '../cloud/demo-payment.mjs';

const db=new URL(process.env.DATABASE_URL);
if(!['127.0.0.1','localhost'].includes(db.hostname)||process.env.ESHOP_DISPOSABLE_DB!=='yes')
 throw Error('Requires explicitly disposable local PostgreSQL');
const root=new pg.Pool({connectionString:db.href});
const createApp=async()=>{
 await root.query(`CREATE SCHEMA shop; CREATE ROLE eshop_public_app; GRANT USAGE ON SCHEMA shop TO eshop_public_app;
  CREATE TABLE shop.local_users(id uuid primary key, blocked boolean NOT NULL DEFAULT false);
  CREATE FUNCTION shop.storefront_actor() RETURNS uuid LANGUAGE sql STABLE SET search_path=''
  AS $$ SELECT nullif(current_setting('eshop.storefront_actor',true),'')::uuid $$;
  CREATE TABLE shop.real_payment_guard (id integer primary key, amount bigint);
  INSERT INTO shop.real_payment_guard VALUES (91,4400);`);
 const migration=await readFile(new URL('../cloud/109_demo_payment.sql',import.meta.url));
 await root.query(migration.toString());
 await root.query(migration.toString());
 return {async connect(){
  const c=await root.connect();
  try{await c.query('SET ROLE eshop_public_app');}catch(e){c.release(true);throw e;}
  return {query:(...args)=>c.query(...args),release:()=>c.release(true)};
 }};
};
try{
 const app=await createApp(),me={id:randomUUID()},other={id:randomUUID()},blocked={id:randomUUID()};
 await root.query('INSERT INTO shop.local_users VALUES ($1,false),($2,false),($3,true)',[me.id,other.id,blocked.id]);
 const send=(b,u=me)=>demoPayment(app,u,b);
 await assert.rejects(send(null,blocked),{status:401});
 const id=randomUUID(),approve={action:'create',id,amountMinor:2500,outcome:'approve'};
 const created=await Promise.all([send(approve),send(approve)]);
 assert.deepEqual(created.map(d=>d.state),['pending','pending']);
 await assert.rejects(send({...approve,amountMinor:2000}),{status:409});
 await assert.rejects(send({action:'refund',id}),{status:409});
 await assert.rejects(send({action:'pay',id},other),{status:404});
 assert.equal((await send(null,other)).scenarios.length,0);
 const paid=await Promise.all([send({action:'pay',id}),send({action:'pay',id})]);
 assert.deepEqual(paid.map(d=>d.state),['paid','paid']);
 const refunded=await Promise.all([send({action:'refund',id}),send({action:'refund',id})]);
 assert.deepEqual(refunded.map(d=>d.state),['refunded','refunded']);
 assert.equal((await send({action:'pay',id})).state,'refunded');
 const declined={...approve,id:randomUUID(),outcome:'decline'};
 await send(declined);
 assert.equal((await send({action:'pay',id:declined.id})).state,'declined');
 await assert.rejects(send({action:'refund',id:declined.id}),{status:409});
 const d=await send(null);
 assert.equal(d.currency,'GEL');assert.equal(d.mode,'demo');
 assert.deepEqual(d.scenarios.find(s=>s.id===id).events.map(e=>e.kind),['created','paid','refunded']);
 assert.deepEqual(d.scenarios.find(s=>s.id===declined.id).events.map(e=>e.kind),['created','declined']);
 const restricted=await app.connect();
 try{
  await assert.rejects(restricted.query('SELECT * FROM shop.demo_payment_events'),{code:'42501'});
  assert.deepEqual((await restricted.query("SELECT shop.demo_payment_action('list',null,null,null) AS result")).rows[0].result,{error:'unauthorized'});
 }finally{restricted.release();}
 assert.deepEqual((await root.query('SELECT * FROM shop.real_payment_guard')).rows,[{id:91,amount:'4400'}]);
 console.log('Demo payment PostgreSQL isolation, state transitions and concurrency passed.');
}finally{await root.end();}
