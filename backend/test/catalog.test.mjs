import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createPool} from '../src/db.mjs';
import {createApi} from '../src/server.mjs';
test('catalog API integration against seeded PostgreSQL',async()=>{
  const pool=createPool();
  const server=createApi(pool,{origin:'https://example.test'});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  try {
    const get=async(path,options)=>{const response=await fetch(base+path,options);return [response,await response.json()];};
    let [r,b]=await get('/api/health');assert.equal(r.status,200);assert.equal(b.status,'ok');
    [r,b]=await get('/api/v1/products?limit=50');assert.equal(r.status,200);assert.equal(b.total,250);assert.equal(b.products.length,50);
    const first=b.products.map(p=>p.id);
    [r,b]=await get('/api/v1/products?limit=50&offset=50');assert.equal(b.products.length,50);assert.ok(b.products.every(p=>!first.includes(p.id)));
    [r,b]=await get('/api/v1/products/portable-speaker');assert.equal(r.status,200);assert.equal(b.product.id,'portable-speaker');assert.equal(b.product.currency,'GBP');assert.ok(b.product.optionGroups.length);
    [r,b]=await get('/api/v1/products?category=fashion&sort=price_asc');assert.equal(b.total,207);assert.ok(b.products.every(p=>p.category==='fashion'));assert.ok(b.products.every((p,i,a)=>i===0||p.price>=a[i-1].price));
    [r,b]=await get('/api/v1/products?q='+encodeURIComponent("' OR 1=1 --"));assert.equal(b.total,0);
    [r,b]=await get('/api/v1/products?limit=101');assert.equal(r.status,400);
    [r,b]=await get('/api/v1/products?sort=constructor');assert.equal(r.status,400);
    [r,b]=await get('/api/v1/products/missing-item');assert.equal(r.status,404);
    [r,b]=await get('/api/v1/categories');assert.equal(r.status,200);assert.equal(b.categories.length,13);
    [r,b]=await get('/api/v1/products',{method:'POST'});assert.equal(r.status,405);
    [r,b]=await get('/api/v1/products',{headers:{Origin:'https://example.test'}});assert.equal(r.headers.get('access-control-allow-origin'),'https://example.test');
  } finally {await new Promise(resolve=>server.close(resolve));await pool.end();}
});
