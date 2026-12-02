import {readFile} from 'node:fs/promises';
import {createPool} from './db.mjs';
const pool=createPool();
try {
 const c=await pool.connect();
 try {
  await c.query('BEGIN');
  await c.query('SELECT pg_advisory_xact_lock(405012)');
  await c.query('CREATE TABLE IF NOT EXISTS shop.schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  for(const name of ['002_catalog_normalized.sql','003_supabase_auth.sql']){
   if((await c.query('SELECT 1 FROM shop.schema_migrations WHERE name=$1',[name])).rowCount)continue;
   await c.query(await readFile(new URL('../migrations/'+name,import.meta.url),'utf8'));
   await c.query('INSERT INTO shop.schema_migrations(name) VALUES($1)',[name]);
  }
  await c.query('COMMIT');
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 console.log('V40.1/V40.2 migrations complete');
}finally{await pool.end();}
