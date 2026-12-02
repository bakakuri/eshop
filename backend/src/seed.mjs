import {readFile} from 'node:fs/promises';
import {createPool} from './db.mjs';
const data=JSON.parse(await readFile(new URL('../../data.json',import.meta.url),'utf8'));
if (!Array.isArray(data.products) || !data.products.length ||
    new Set(data.products.map(p=>p.id)).size!==data.products.length ||
    data.products.some(p=>typeof p.id!=='string'||!p.id||p.demo!==true)) throw new Error('Invalid demo catalog');
const pool=createPool();
try {
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    let inserted=0;
    for(const p of data.products) {
      const result=await client.query('INSERT INTO shop.catalog_products(id,payload) VALUES ($1,$2::jsonb) ON CONFLICT(id) DO NOTHING',[p.id,JSON.stringify(p)]);
      inserted+=result.rowCount;
    }
    await client.query('COMMIT');
    console.log(JSON.stringify({inserted,sourceCount:data.products.length,version:data.version}));
  } catch(e) { await client.query('ROLLBACK'); throw e; }
  finally {client.release();}
} finally {await pool.end();}
