import assert from 'node:assert/strict';
import pg from 'pg';
import {readFile} from 'node:fs/promises';
import {addPublicStockLevels} from '../cloud/public-stock-levels.mjs';

const db=new URL(process.env.DATABASE_URL);
if(!['127.0.0.1','localhost'].includes(db.hostname)||process.env.ESHOP_DISPOSABLE_DB!=='yes')throw Error('Requires explicitly disposable local PostgreSQL');
const pool=new pg.Pool({connectionString:db.href});
const fixtures=['high','orange75','yellow50','red25','empty','target','hidden'];
const options={size:'M',color:'pink'};
try {
 await pool.query(`
 CREATE SCHEMA shop;
 CREATE ROLE eshop_public_app;
 CREATE TABLE shop.product_inventory(product_id text, on_hand int,reserved int);
 CREATE TABLE shop.product_details(product_id text,seller_id uuid);
 CREATE TABLE shop.seller_restock_queue(store_id uuid,product_id text,target int);
 CREATE TABLE shop.variants(id bigint,product_id text,options jsonb,enabled bool);
 CREATE TABLE shop.variant_inventory(variant_id bigint,product_id text,on_hand int,reserved int);
 CREATE TABLE shop.seller_stock_movements(product_id text,variant_id bigint,seller_id uuid,store_id uuid,from_stock int,to_stock int);
 CREATE FUNCTION shop.storefront_public_product(id text) RETURNS bool LANGUAGE sql AS 'SELECT id <> ''hidden''';
 GRANT USAGE ON SCHEMA shop TO eshop_public_app;
 `);
 const store='11111111-1111-4111-8111-111111111111';
 for(const [i,id] of fixtures.entries()){
  await pool.query('INSERT INTO shop.product_details VALUES($1,$2)',[id,store]);
  await pool.query('INSERT INTO shop.product_inventory VALUES($1,$2,$3)',[id,[95,80,50,25,5,40,50][i],[0,5,0,0,5,0,0][i]]);
  if(id!=='target')await pool.query('INSERT INTO shop.seller_stock_movements(product_id,variant_id,store_id,from_stock,to_stock) VALUES($1,NULL,$2,100,60)',[id,store]);
 }
 await pool.query("INSERT INTO shop.seller_restock_queue VALUES($1,'target',80)",[store]);
 await pool.query('INSERT INTO shop.variants VALUES(1,\'high\',$1,true),(2,\'high\',$1,false)',[JSON.stringify(options)]);
 await pool.query("INSERT INTO shop.variant_inventory VALUES(1,'high',2,0),(2,'high',100,0)");
 await pool.query("INSERT INTO shop.seller_stock_movements(product_id,variant_id,store_id,from_stock,to_stock) VALUES('high',1,$1,20,2)",[store]);
 await pool.query(await readFile(new URL('../cloud/111_public_stock_levels.sql',import.meta.url),'utf8'));
 const c=await pool.connect();
 try{
  await c.query('SET ROLE eshop_public_app');
  assert.equal((await c.query("SELECT has_table_privilege('shop.seller_stock_movements','select') AS allowed")).rows[0].allowed,false);
  const x=await addPublicStockLevels(c,fixtures.map(id=>({id,variants:id==='high'?[{options:{color:'pink',size:'M'}}]:[]})));
  assert.deepEqual(x.map(p=>p.stockLevel),[4,3,2,1,0,2,null]);
  assert.equal(x[0].variants[0].stockLevel,1);
  assert.deepEqual((await c.query('SELECT * FROM shop.public_stock_levels($1)',[['hidden','missing']])).rows,[]);
 }finally{c.release();}
 console.log('Stock bands derived from recorded peak: full / orange 75 / yellow 50 / critical / empty; variant and private history checks passed.');
}finally{await pool.end();}
