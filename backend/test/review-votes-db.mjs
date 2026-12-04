import assert from 'node:assert/strict';
import pg from 'pg';
import {readFile} from 'node:fs/promises';
const db=new URL(process.env.DATABASE_URL);
if(!['127.0.0.1','localhost'].includes(db.hostname)||process.env.ESHOP_DISPOSABLE_DB!=='yes')throw Error('Requires explicitly disposable local PostgreSQL');
const pool=new pg.Pool({connectionString:db.href});
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',blocked='33333333-3333-4333-8333-333333333333';
const ok='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',pending='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',hidden='cccccccc-cccc-4ccc-8ccc-cccccccccccc',reject='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
async function scoped(actor,fn){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query('SET LOCAL ROLE eshop_public_app');
  await c.query("SELECT set_config('eshop.storefront_actor',$1,true)",[actor||'']);
  const ans=await fn(c);await c.query('COMMIT');return ans;
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
const field=async(c,sql,args)=>(await c.query(sql,args)).rows[0].value;
const cast=(actor,id,direction)=>scoped(actor,c=>field(c,'SELECT shop.storefront_review_vote($1,$2) AS value',[id,direction]));
const read=(actor,p='public-product')=>scoped(actor,c=>field(c,'SELECT shop.storefront_review_votes($1) AS value',[p]));
try {
 await pool.query(`
 CREATE ROLE eshop_public_app;
 CREATE SCHEMA shop;
 GRANT USAGE ON SCHEMA shop TO eshop_public_app;
 CREATE TABLE shop.local_users(id uuid PRIMARY KEY,blocked boolean NOT NULL DEFAULT false);
 CREATE TABLE shop.storefront_reviews(id uuid PRIMARY KEY,product_id text,status text,created_at timestamptz NOT NULL DEFAULT now(),photo bytea);
 CREATE FUNCTION shop.storefront_actor() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('eshop.storefront_actor',true),'')::uuid$$;
 CREATE FUNCTION shop.storefront_public_product(text) RETURNS bool LANGUAGE sql STABLE AS $$SELECT $1='public-product'$$;
 INSERT INTO shop.local_users VALUES ('${a}',false),('${b}',false),('${blocked}',true);
 INSERT INTO shop.storefront_reviews (id,product_id,status) VALUES
  ('${ok}','public-product','approved'),('${pending}','public-product','pending'),('${reject}','public-product','rejected'),('${hidden}','hidden','approved');
 `);
 await pool.query(await readFile(new URL('../cloud/112_review_votes.sql',import.meta.url),'utf8'));
 assert.equal((await pool.query("SELECT has_table_privilege('eshop_public_app','shop.storefront_review_votes','select') AS allowed")).rows[0].allowed,false);
 assert.equal((await pool.query("SELECT has_function_privilege('eshop_public_app','shop.storefront_review_vote_summary(uuid,uuid)','execute') AS allowed")).rows[0].allowed,false);
 assert.deepEqual(await cast(null,ok,'up'),{error:'unauthorized'});
 assert.deepEqual(await cast(blocked,ok,'up'),{error:'unauthorized'});
 assert.deepEqual(await cast(a,ok,'other'),{error:'invalid'});
 for(const id of [pending,hidden,reject])assert.deepEqual(await cast(a,id,'up'),{error:'review_unavailable'});
 assert.deepEqual(await read(null,'hidden'),null);
 assert.deepEqual(await cast(a,ok,'up'),{reviewId:ok,up:1,down:0,mine:'up'});
 assert.deepEqual(await cast(a,ok,'up'),{reviewId:ok,up:1,down:0,mine:'up'});
 assert.deepEqual(await cast(a,ok,'down'),{reviewId:ok,up:0,down:1,mine:'down'});
 await Promise.all([cast(a,ok,'up'),cast(a,ok,'down'),cast(b,ok,'up')]);
 const after=await read(null);
 assert.equal(after.length,1);assert.equal(after[0].mine,null);
 assert.equal(after[0].up+after[0].down,2);assert.equal((await read(b))[0].mine,'up');
 await cast(a,ok,'clear');assert.deepEqual(await read(null),[{reviewId:ok,up:1,down:0,mine:null}]);
 await pool.query('UPDATE shop.storefront_reviews SET status=$2 WHERE id=$1',[ok,'rejected']);
 assert.deepEqual(await read(null),[]);assert.deepEqual(await cast(b,ok,'clear'),{error:'review_unavailable'});
 console.log('Review vote DB: signed-in/unblocked gate, no voter identity, one concurrent vote per account, atomic switch/clear, and public-approved-only.');
}finally{await pool.end();}
