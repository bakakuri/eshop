import {readFile} from 'node:fs/promises';
import {createPool} from './db.mjs';
const pool=createPool();
try {
  const sql=await readFile(new URL('../migrations/001_catalog.sql',import.meta.url),'utf8');
  const client=await pool.connect();
  try { await client.query('BEGIN'); await client.query(sql); await client.query('COMMIT'); }
  catch(e) { await client.query('ROLLBACK'); throw e; }
  finally { client.release(); }
  console.log('Catalog migration complete');
} finally { await pool.end(); }
