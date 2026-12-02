import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
test('address isolation, rates, seller shipments, stock and return inspection',async()=>{
 const pool=createPool(),server=createLocalServer(pool);server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const req=(path,body,cookie)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{Origin:base,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 async function account(email,role='customer'){
  const c={email,name:email,password:'test-password-1234'};assert.equal((await req('/api/v1/auth/register',c)).status,201);
  const a=(await pool.query('UPDATE shop.local_users SET role=$2 WHERE email=$1 RETURNING id',[email,role])).rows[0];const r=await req('/api/v1/auth/login',c);assert.equal(r.status,200);return {cookie:r.headers.get('set-cookie').split(';')[0],id:a.id};
 }
 const admin='/api/v1/admin',seller='/api/v1/seller',cart='/api/v1/account/commerce',orders='/api/v1/account/orders',finance='/api/v1/account/finance',staff='/api/v1/admin/finance';
 const path=s=>'/api/v1/'+s+'/logistics',change=(u,p,b)=>req(p,{userId:u.id,...b},u.cookie),report=async(u,p)=>(await req(p+'?userId='+u.id,undefined,u.cookie)).json();
 async function ok(r){assert.equal(r.status,200,await r.clone().text());return r.json();}
 const log=(u,scope,action,data)=>change(u,path(scope),{action,data});
 try{
  const a=await account('logistics-admin@example.test','admin'),b=await account('logistics-buyer@example.test'),c=await account('logistics-seller@example.test'),d=await account('logistics-other@example.test');
  const overview=await report(a,admin);
  const st=(await ok(await change(c,seller,{entity:'store',action:'apply',data:{name:'Logistics QA'}}))).store;
  await ok(await change(a,admin,{entity:'seller',action:'review',data:{id:st.id,status:'approved',commissionBps:1000}}));
  const p={id:'logistics-qa-seller',title:'Seller QA',sku:'LOG-S',price:100,oldPrice:100,stock:5,categoryId:'electronics',brandId:overview.brands[0].id,image:'brand-bags.png',status:'active'};
  const p2={...p,id:'logistics-qa-platform',sku:'LOG-P',title:'Platform QA',price:80,oldPrice:80};
  await ok(await change(c,seller,{entity:'product',action:'save',data:p}));await ok(await change(a,admin,{entity:'product',action:'save',data:p2}));
  const ad=(await ok(await log(b,'account','address_save',{recipient:'Test Recipient',street:'Example Street 1',city:'Test City',postal_code:'00000',country:'DE'}))).addresses[0];
  assert.equal((await log(d,'account','address_archive',{id:ad.id})).status,404);
  assert.equal((await report(d,path('account'))).addresses.length,0);
  assert.equal((await log(b,'admin','zone_save',{name:'Invalid',country:'DE',active:true})).status,403);
  const z=(await ok(await log(a,'admin','zone_save',{name:'QA DE',country:'DE',active:true}))).zones.find(z=>z.country==='DE');
  await ok(await log(a,'admin','rate_save',{zoneId:z.id,method:'courier',pence:750,active:true}));
  const w=(await ok(await log(a,'admin','warehouse_save',{name:'QA Warehouse',address:'Test warehouse',active:true}))).warehouses.find(w=>w.name==='QA Warehouse');
  const k=(await ok(await log(a,'admin','courier_save',{name:'QA Courier',active:true}))).couriers.find(k=>k.name==='QA Courier');
  for(const key of [p.id,p2.id])await ok(await change(b,cart,{action:'add',key,quantity:1}));
  const request={lines:[{key:p.id,quantity:1},{key:p2.id,quantity:1}],shipping:'courier',addressId:ad.id};
  const q=await ok(await change(b,orders+'/quote',request));assert.equal(q.total,18750);
  assert.equal((await change(b,orders,{...request,requestId:randomUUID(),expectedTotal:18000})).status,409);
  const order=(await ok(await change(b,orders,{...request,requestId:randomUUID(),expectedTotal:q.total}))).id;
  await ok(await log(b,'account','address_save',{...ad,street:'Changed street'}));
  const sh=(await report(b,path('account'))).shipments.filter(x=>x.order_id===order);assert.equal(sh.length,2);assert.notEqual(sh[0].tracking,sh[1].tracking);assert.equal(sh[0].address_snapshot.street,'Example Street 1');
  const own=sh.find(x=>x.seller_id===st.id),platform=sh.find(x=>!x.seller_id);
  assert.equal((await report(c,path('seller'))).shipments.filter(x=>x.order_id===order).length,1);
  assert.equal((await report(d,path('account'))).shipments.length,0);
  assert.equal((await log(c,'seller','shipment_status',{id:platform.id,status:'prepared'})).status,404);
  await ok(await log(a,'admin','shipment_assign',{id:own.id,warehouseId:w.id,courierId:k.id}));
  await ok(await log(c,'seller','shipment_status',{id:own.id,status:'prepared'}));await ok(await log(c,'seller','shipment_status',{id:own.id,status:'shipped'}));
  assert.equal((await pool.query('SELECT on_hand FROM shop.product_inventory WHERE product_id=$1',[p.id])).rows[0].on_hand,4);
  assert.equal((await pool.query('SELECT on_hand FROM shop.product_inventory WHERE product_id=$1',[p2.id])).rows[0].on_hand,5);
  assert.equal((await change(b,orders+'/cancel',{orderId:order})).status,409);
  await ok(await log(c,'seller','shipment_status',{id:own.id,status:'shipped'}));
  await ok(await log(c,'seller','shipment_status',{id:own.id,status:'delivered'}));
  await ok(await change(b,finance,{action:'pay',orderId:order,outcome:'success',requestId:randomUUID()}));
  assert.equal((await report(c,seller)).finance.totals.delivered_balance,'9000');
  assert.equal((await pool.query('SELECT status FROM shop.local_orders WHERE id=$1',[order])).rows[0].status,'processing');
  for(const status of ['prepared','shipped','delivered'])await ok(await log(a,'admin','shipment_status',{id:platform.id,status}));
  assert.equal((await pool.query('SELECT status FROM shop.local_orders WHERE id=$1',[order])).rows[0].status,'delivered');
  await ok(await change(b,finance,{action:'refund_request',orderId:order,reason:'Test return'}));
  const refund=(await report(a,staff)).refunds.find(r=>r.order_id===order);
  await ok(await change(a,staff,{action:'review',requestId:refund.id,status:'approved'}));
  await ok(await log(a,'admin','inspect_return',{orderId:order,lineKey:p.id,condition:'resellable',quantity:1}));
  assert.equal((await log(a,'admin','inspect_return',{orderId:order,lineKey:p.id,condition:'resellable',quantity:1})).status,409);
  await ok(await log(a,'admin','inspect_return',{orderId:order,lineKey:p2.id,condition:'damaged',quantity:0}));
  assert.equal((await pool.query('SELECT on_hand FROM shop.product_inventory WHERE product_id=$1',[p.id])).rows[0].on_hand,5);
  assert.equal((await pool.query('SELECT on_hand FROM shop.product_inventory WHERE product_id=$1',[p2.id])).rows[0].on_hand,4);
  assert.equal((await report(b,path('account'))).shipments.find(x=>x.id===own.id).events.length,5);
 }finally{await new Promise(r=>server.close(r));await pool.end();}
});