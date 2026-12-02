import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
test('order quote, idempotency, ownership, competing reservations and cancellation',async()=>{
 const pool=createPool(),server=createLocalServer(pool);server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const req=(path,body,cookie)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{Origin:base,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 async function account(email){
  const c={email,name:email,password:'test-password-1234'};assert.equal((await req('/api/v1/auth/register',c)).status,201);
  const r=await req('/api/v1/auth/login',c);assert.equal(r.status,200);return {cookie:r.headers.get('set-cookie').split(';')[0],id:(await r.json()).user.id};
 }
 try{
  const a=await account('order-a@example.test'),b=await account('order-b@example.test');
  const p=(await (await req('/api/v1/products/portable-speaker')).json()).product;
  const key=p.id+'~variant~'+encodeURIComponent(JSON.stringify(p.optionGroups.map(g=>[g.id,g.values[0]])));
  const route='/api/v1/account/orders';
  assert.equal((await req(route)).status,401);
  for(const u of [a,b])assert.equal((await req('/api/v1/account/commerce',{userId:u.id,action:'add',key,quantity:p.stock},u.cookie)).status,200);
  const body={lines:[{key,quantity:p.stock}],shipping:'express'};
  async function quote(u){const r=await req(route+'/quote',{userId:u.id,...body},u.cookie);assert.equal(r.status,200);return (await r.json()).total;}
  const qa=await quote(a),qb=await quote(b);
  assert.equal(qa,Math.round(p.price*100)*p.stock-(p.price*p.stock>=500?6000:0)+1000);
  assert.equal((await req(route,{userId:a.id,...body,requestId:randomUUID(),expectedTotal:1},a.cookie)).status,409);
  const ba={userId:a.id,...body,requestId:randomUUID(),expectedTotal:qa},bb={userId:b.id,...body,requestId:randomUUID(),expectedTotal:qb};
  const results=await Promise.all([req(route,ba,a.cookie),req(route,bb,b.cookie)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const i=results.findIndex(r=>r.status===200),winner=[a,b][i],loser=[b,a][i],payload=[ba,bb][i],order=(await results[i].json()).id;
  assert.equal((await (await req(route,payload,winner.cookie)).json()).id,order);
  assert.equal((await (await req(route+'?userId='+loser.id,undefined,loser.cookie)).json()).orders.length,0);
  assert.equal((await req(route+'/cancel',{userId:loser.id,orderId:order},loser.cookie)).status,404);
  assert.equal((await req(route+'/cancel',{userId:winner.id,orderId:order},winner.cookie)).status,200);
  assert.equal((await req(route+'/cancel',{userId:winner.id,orderId:order},winner.cookie)).status,200);
  assert.equal((await pool.query('SELECT reserved FROM shop.product_inventory WHERE product_id=$1',[p.id])).rows[0].reserved,0);
  assert.equal((await pool.query('SELECT count(*) FROM shop.local_order_events WHERE order_id=$1',[order])).rows[0].count,'2');
  const retry=await req(route,{...[bb,ba][i]},loser.cookie);assert.equal(retry.status,200);
 }finally{await new Promise(r=>server.close(r));await pool.end();}
});
