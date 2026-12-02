import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
test('admin roles, catalog CRUD, audit, user blocks, stock and order transitions',async()=>{
 const pool=createPool(),server=createLocalServer(pool);server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const req=(path,body,cookie)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{Origin:base,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 async function account(email,role='customer'){
  const c={email,name:email,password:'test-password-1234',role:'admin'};assert.equal((await req('/api/v1/auth/register',c)).status,201);
  const a=(await pool.query('SELECT id,role FROM shop.local_users WHERE email=$1',[email])).rows[0];assert.equal(a.role,'customer');
  await pool.query('UPDATE shop.local_users SET role=$2 WHERE id=$1',[a.id,role]);
  const r=await req('/api/v1/auth/login',c);assert.equal(r.status,200);return {cookie:r.headers.get('set-cookie').split(';')[0],id:a.id};
 }
 try{
  const a=await account('admin-v406@example.test','admin'),b=await account('customer-v406@example.test'),m=await account('manager-v406@example.test','catalog_manager');
  const route='/api/v1/admin',get=u=>req(route+'?userId='+u.id,undefined,u.cookie),change=(u,entity,action,data)=>req(route,{userId:u.id,entity,action,data},u.cookie);
  assert.equal((await req(route)).status,401);assert.equal((await get(b)).status,403);
  const overview=await (await get(a)).json();assert.ok(overview.products.length>=250);assert.ok(overview.users.length>=3);
  assert.equal((await get(m)).status,200);assert.equal((await change(m,'user','block',{id:b.id,blocked:true})).status,403);
  assert.equal((await change(a,'category','save',{id:'qa-local-cat',title:'QA category',enabled:true,image:'brand-bags.png'})).status,200);
  const br=await (await change(a,'brand','save',{name:'QA brand',enabled:true})).json();const brand=br.brands.find(x=>x.name==='QA brand');
  const product={id:'qa-local-product',title:'QA product',sku:'QA-SKU',price:12.34,oldPrice:15,stock:2,categoryId:'qa-local-cat',brandId:brand.id,image:'brand-bags.png',status:'active'};
  assert.equal((await change(m,'product','save',product)).status,200);
  assert.equal((await change(a,'category','save',{id:'qa-local-cat',title:'Renamed QA',enabled:true,image:'brand-bags.png'})).status,200);
  assert.equal((await change(a,'brand','save',{id:brand.id,name:'Renamed brand',enabled:true})).status,200);
  assert.equal((await req('/api/v1/account/commerce',{userId:b.id,action:'add',key:product.id,quantity:1},b.cookie)).status,200);
  const order=await req('/api/v1/account/orders',{userId:b.id,requestId:randomUUID(),lines:[{key:product.id,quantity:1}],shipping:'courier',expectedTotal:1234},b.cookie);
  assert.equal(order.status,200);const id=(await order.json()).id;
  assert.equal((await change(m,'product','save',{...product,stock:0})).status,409);
  assert.equal((await change(a,'order','status',{id,status:'delivered'})).status,409);
  assert.equal((await change(a,'order','status',{id,status:'prepared'})).status,200);
  assert.equal((await change(a,'order','status',{id,status:'shipped'})).status,200);
  assert.equal((await req('/api/v1/account/orders/cancel',{userId:b.id,orderId:id},b.cookie)).status,409);
  assert.equal((await change(a,'order','status',{id,status:'delivered'})).status,200);
  assert.deepEqual((await pool.query('SELECT on_hand,reserved FROM shop.product_inventory WHERE product_id=$1',[product.id])).rows[0],{on_hand:1,reserved:0});
  assert.equal((await change(a,'product','archive',{id:product.id})).status,200);
  assert.equal((await change(a,'user','block',{id:b.id,blocked:true})).status,200);
  assert.equal((await req('/api/v1/auth/me',undefined,b.cookie)).status,401);
  assert.equal((await change(a,'user','block',{id:b.id,blocked:false})).status,200);
  assert.ok((await (await get(a)).json()).audit.length>=10);
 }finally{await new Promise(r=>server.close(r));await pool.end();}
});
