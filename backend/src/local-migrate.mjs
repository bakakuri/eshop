import {readFile} from 'node:fs/promises';
import {createPool} from './db.mjs';
const pool=createPool();
try{
 const c=await pool.connect();
 try{
  await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(405012)');
  await c.query('CREATE TABLE IF NOT EXISTS shop.schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  for(const name of ['002_catalog_normalized.sql','003_local_auth.sql','004_cart_wishlist.sql','005_local_orders.sql','006_local_admin.sql','007_local_media_variants.sql','008_local_marketplace.sql','009_local_finance.sql','010_local_logistics.sql','011_local_marketing.sql','012_local_communication.sql','013_local_b2b.sql','014_local_analytics.sql','015_category_brands.sql','016_taxonomy_management.sql','017_brand_photos.sql']){
   if((await c.query('SELECT 1 FROM shop.schema_migrations WHERE name=$1',[name])).rowCount)continue;
   await c.query(await readFile(new URL('../migrations/'+name,import.meta.url),'utf8'));
   await c.query('INSERT INTO shop.schema_migrations(name) VALUES($1)',[name]);
  }
  // Keep the schema readable without Storage configured in localhost/Termux as well.
  for(const media of ['062_private_media_objects','063_media_object_provider','072_media_edge_provider'])if(!(await c.query('SELECT 1 FROM shop.schema_migrations WHERE name=$1',[media])).rowCount){
   const sql=await readFile(new URL('../cloud/'+media+'.sql',import.meta.url),'utf8');
   await c.query(sql.replace(/^BEGIN;\s*/,'').replace(/COMMIT;\s*$/,''));
   await c.query('INSERT INTO shop.schema_migrations(name) VALUES($1)',[media]);
  }
  await c.query('COMMIT');
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}finally{await pool.end();}
