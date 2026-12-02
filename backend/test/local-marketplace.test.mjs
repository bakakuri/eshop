import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
test('seller approvals, ownership, order split, commission snapshots and suspension',async()=>{
 const pool=createPool(),server=createLocalServer(pool);server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const req=(path,body,cookie)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{Origin:base,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 async function account(email,role='customer'){
  const c={email,name:email,password:'test-password-1234'};assert.equal((await req('/api/v1/auth/register',c)).status,201);
  const a=(await pool.query('UPDATE shop.local_users SET role=$2 WHERE email=$1 RETURNING id',[email,role])).rows[0];
  const r=await req('/api/v1/auth/login',c);assert.equal(r.status,200);return {cookie:r.headers.get('set-cookie').split(';')[0],id:a.id};
 }
 const seller='/api/v1/seller',admin='/api/v1/admin',cart='/api/v1/account/commerce',orders='/api/v1/account/orders';
 const change=(u,path,entity,action,data)=>req(path,{userId:u.id,entity,action,data},u.cookie);
 const get=u=>req(seller+'?userId='+u.id,undefined,u.cookie).then(r=>r.json());
 try{
  const a=await account('market-admin@example.test','admin'),b=await account('market-seller-a@example.test'),c=await account('market-seller-b@example.test'),buyer=await account('market-buyer@example.test');
  const overview=await (await req(admin+'?userId='+a.id,undefined,a.cookie)).json();
  const product={id:'market-qa-a',title:'Market QA A',sku:'MARKET-A',price:300,oldPrice:300,stock:5,categoryId:'electronics',brandId:overview.brands[0].id,image:'brand-bags.png',status:'active'};
  assert.equal((await req(seller)).status,401);
  assert.equal((await change(b,seller,'product','save',product)).status,403);
  const x=await (await change(b,seller,'store','apply',{name:'Store A'})).json(),y=await (await change(c,seller,'store','apply',{name:'Store B'})).json();
  assert.equal(x.store.status,'pending');assert.equal((await change(b,admin,'seller','review',{id:x.store.id,status:'approved',commissionBps:1000})).status,403);
  for(const [s,rate] of [[x,1000],[y,2000]])assert.equal((await change(a,admin,'seller','review',{id:s.store.id,status:'approved',commissionBps:rate})).status,200);
  const p2={...product,id:'market-qa-b',sku:'MARKET-B',title:'Market QA B',price:200,oldPrice:200};
  for(const [u,p] of [[b,product],[c,p2]]){const r=await change(u,seller,'product','save',p);assert.equal(r.status,200,await r.text());}
  assert.equal((await change(c,seller,'product','save',product)).status,404);
  assert.equal((await change(c,seller,'product','archive',{id:product.id})).status,404);
  assert.equal((await change(b,seller,'product','archive',{id:'portable-speaker'})).status,404);
  assert.equal((await get(b)).products.length,1);assert.equal((await get(c)).products[0].id,p2.id);
  assert.equal((await req(seller+'?userId='+c.id,undefined,b.cookie)).status,409);
  assert.equal((await (await req('/api/v1/marketplace/stores/'+x.store.id)).json()).products.length,1);
  for(const p of [product,p2])assert.equal((await req(cart,{userId:buyer.id,action:'add',key:p.id,quantity:1},buyer.cookie)).status,200);
  const order=await req(orders,{userId:buyer.id,requestId:randomUUID(),lines:[{key:product.id,quantity:1},{key:p2.id,quantity:1}],shipping:'courier',expectedTotal:44000},buyer.cookie);assert.equal(order.status,200);
  const id=(await order.json()).id;
  const sa=await get(b),sb=await get(c);assert.equal(sa.orders.length,1);assert.equal(sb.orders.length,1);assert.equal(sa.stats.discount,3600);assert.equal(sb.stats.discount,2400);assert.equal(sa.stats.commission,2640);assert.equal(sb.stats.commission,3520);assert.equal(sa.stats.net,23760);assert.equal(sa.orders[0].email,undefined);
  assert.equal((await change(a,admin,'seller','review',{id:x.store.id,status:'approved',commissionBps:5000})).status,200);
  assert.equal((await get(b)).stats.commission,2640);
  assert.equal((await req(orders+'/cancel',{userId:buyer.id,orderId:id},buyer.cookie)).status,200);assert.equal((await get(b)).stats.net,0);
  assert.equal((await change(a,admin,'seller','review',{id:x.store.id,status:'suspended',commissionBps:5000})).status,200);
  assert.equal((await change(b,seller,'product','save',product)).status,403);
  assert.equal((await req('/api/v1/marketplace/stores/'+x.store.id)).status,404);
  assert.equal((await req('/api/v1/products/'+product.id)).status,404);
  assert.equal((await req(cart,{userId:buyer.id,action:'add',key:product.id,quantity:1},buyer.cookie)).status,404);
  assert.equal((await get(b)).orders.length,1);
 }finally{await new Promise(r=>server.close(r));await pool.end();}
});