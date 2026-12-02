import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
import {analyticsRange} from '../src/local-analytics.mjs';
test('analytics date bounds, authorization, event reconciliation and conversion', {timeout:30000}, async()=>{
 const pool=createPool(),server=createLocalServer(pool);server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const req=(path,body,cookie)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{Origin:base,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 async function account(email,role='customer'){
  const c={email,name:email,password:'test-password-1234'};assert.equal((await req('/api/v1/auth/register',c)).status,201);
  const a=(await pool.query('UPDATE shop.local_users SET role=$2 WHERE email=$1 RETURNING id',[email,role])).rows[0];const r=await req('/api/v1/auth/login',c);assert.equal(r.status,200);return {cookie:r.headers.get('set-cookie').split(';')[0],id:a.id};
 }
 async function ok(r){assert.equal(r.status,200,await r.clone().text());return r.json();}
 const day=new Date().toISOString().slice(0,10),path='/api/v1/admin/analytics',query=(u,from=day,to=day)=>path+'?'+new URLSearchParams({userId:u.id,from,to});
 try{
  assert.equal(analyticsRange('2024-02-29','2024-03-01').days,2);assert.throws(()=>analyticsRange('2025-02-29','2025-03-01'));assert.throws(()=>analyticsRange('2024-01-01','2026-01-01'));
  const a=await account('analytics-admin@example.test','admin'),b=await account('analytics-buyer@example.test');
  assert.equal((await req(query(a))).status,401);assert.equal((await req(query(b),undefined,b.cookie)).status,403);assert.equal((await req(query(b),undefined,a.cookie)).status,409);
  assert.equal((await req(query(a,'2025-02-30',day),undefined,a.cookie)).status,400);
  const empty=await ok(await req(query(a,'2001-01-01','2001-01-02'),undefined,a.cookie));assert.equal(empty.orders.placed,'0');assert.equal(empty.finance.net,'0');assert.equal(empty.activity.conversion_percent,null);assert.equal(empty.daily.length,2);
  const before=await ok(await req(query(a),undefined,a.cookie));
  const post=(path,d)=>req(path,{userId:b.id,...d},b.cookie);
  const product='logistics-qa-platform';
  await ok(await post('/api/v1/account/commerce',{action:'add',key:product,quantity:1}));
  const request={lines:[{key:product,quantity:1}],shipping:'courier'};
  const q=await ok(await post('/api/v1/account/orders/quote',request));
  const o=await ok(await post('/api/v1/account/orders',{...request,requestId:randomUUID(),expectedTotal:q.total}));
  await ok(await post('/api/v1/account/finance',{action:'pay',orderId:o.id,outcome:'success',requestId:randomUUID()}));
  const after=await ok(await req(query(a),undefined,a.cookie));
  assert.equal(BigInt(after.orders.placed)-BigInt(before.orders.placed),1n);
  assert.equal(BigInt(after.finance.captured)-BigInt(before.finance.captured),BigInt(q.total));
  assert.equal(BigInt(after.activity.quote_accounts)-BigInt(before.activity.quote_accounts),1n);
  assert.equal(BigInt(after.activity.converted_accounts)-BigInt(before.activity.converted_accounts),1n);
  assert.equal(after.daily[0].net,after.finance.net);
  assert.equal(BigInt(after.finance.net),BigInt(after.finance.platform)+BigInt(after.finance.sellers));
  assert.ok(after.products.some(p=>p.product_id===product));
  await ok(await post('/api/v1/account/orders/cancel',{orderId:o.id}));
  const cancelled=await ok(await req(query(a),undefined,a.cookie));
  assert.equal(BigInt(cancelled.finance.refunded)-BigInt(before.finance.refunded),BigInt(q.total));
  assert.equal(cancelled.finance.net,before.finance.net);
  assert.equal(BigInt(cancelled.orders.cancelled)-BigInt(before.orders.cancelled),1n);
  assert.equal(cancelled.activity.converted_accounts,after.activity.converted_accounts);
  assert.equal(cancelled.inventorySummary.available,String(cancelled.inventory.reduce((sum,p)=>sum+BigInt(p.available),0n)));
  assert.equal(cancelled.sellerPerformance.reduce((sum,p)=>sum+BigInt(p.commission),0n),BigInt(cancelled.finance.commission));
  assert.ok(!JSON.stringify(cancelled).includes(b.id));
 }finally{await new Promise(r=>server.close(r));await pool.end();}
});
