import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
test('test payments, invoice, refund reversals, seller ledger and authorization',async()=>{
 const pool=createPool(),server=createLocalServer(pool);server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const req=(path,body,cookie,origin=base)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 async function account(email,role='customer'){
  const c={email,name:email,password:'test-password-1234'};assert.equal((await req('/api/v1/auth/register',c)).status,201);
  const a=(await pool.query('UPDATE shop.local_users SET role=$2 WHERE email=$1 RETURNING id',[email,role])).rows[0];
  const r=await req('/api/v1/auth/login',c);assert.equal(r.status,200);return {cookie:r.headers.get('set-cookie').split(';')[0],id:a.id};
 }
 const seller='/api/v1/seller',admin='/api/v1/admin',cart='/api/v1/account/commerce',orders='/api/v1/account/orders',finance='/api/v1/account/finance',staff='/api/v1/admin/finance';
 const change=(u,path,body)=>req(path,{userId:u.id,...body},u.cookie);
 const report=async(u,path=finance)=>(await req(path+'?userId='+u.id,undefined,u.cookie)).json();
 try{
  const a=await account('finance-admin@example.test','admin'),b=await account('finance-buyer@example.test'),c=await account('finance-seller@example.test'),other=await account('finance-other@example.test');
  const overview=await report(a,admin);
  const st=(await (await change(c,seller,{entity:'store',action:'apply',data:{name:'Finance QA Store'}})).json()).store;
  assert.equal((await change(a,admin,{entity:'seller',action:'review',data:{id:st.id,status:'approved',commissionBps:1000}})).status,200);
  const p={id:'finance-qa-product',title:'Finance QA Product',sku:'FIN-QA',price:100,oldPrice:100,stock:5,categoryId:'electronics',brandId:overview.brands[0].id,image:'brand-bags.png',status:'active'};
  assert.equal((await change(c,seller,{entity:'product',action:'save',data:p})).status,200);
  async function order(){assert.equal((await change(b,cart,{action:'add',key:p.id,quantity:1})).status,200);const r=await change(b,orders,{requestId:randomUUID(),lines:[{key:p.id,quantity:1}],shipping:'express',expectedTotal:11000});assert.equal(r.status,200);return (await r.json()).id;}
  const id=await order();
  assert.equal((await req(finance)).status,401);assert.equal((await req(staff+'?userId='+b.id,undefined,b.cookie)).status,403);
  const declined={action:'pay',orderId:id,outcome:'declined',requestId:randomUUID()};
  assert.equal((await change(b,finance,declined)).status,200);assert.equal((await report(b)).orders.find(o=>o.id===id).payment_status,'unpaid');
  const pay={action:'pay',orderId:id,outcome:'success',requestId:randomUUID(),amount:1};
  assert.equal((await change(other,finance,pay)).status,404);
  assert.equal((await req(finance,{userId:b.id,...pay},b.cookie,'https://evil.test')).status,403);
  const rs=await Promise.all([change(b,finance,pay),change(b,finance,pay)]);assert.deepEqual(rs.map(r=>r.status),[200,200]);
  assert.equal((await change(b,finance,{...pay,requestId:randomUUID()})).status,409);
  const f=await report(b),inv=f.orders.find(o=>o.id===id);assert.equal(inv.total_pence,'11000');assert.equal(inv.payment_status,'paid');assert.ok(inv.invoice_no);assert.equal(f.journal.length,1);assert.equal(f.attempts.length,2);
  assert.equal((await report(other)).orders.length,0);
  let sf=await report(c,seller);assert.equal(sf.finance.totals.pending_balance,'9000');assert.equal(sf.finance.totals.commission,'1000');
  assert.equal((await change(b,orders+'/cancel',{orderId:id})).status,200);assert.equal((await change(b,orders+'/cancel',{orderId:id})).status,200);
  assert.equal((await report(b)).orders.find(o=>o.id===id).payment_status,'refunded');assert.equal((await report(c,seller)).finance.totals.pending_balance,'0');
  const id2=await order();assert.equal((await change(b,finance,{action:'pay',orderId:id2,outcome:'success',requestId:randomUUID()})).status,200);
  for(const status of ['prepared','shipped','delivered'])assert.equal((await change(a,admin,{entity:'order',action:'status',data:{id:id2,status}})).status,200);
  sf=await report(c,seller);assert.equal(sf.finance.totals.delivered_balance,'9000');
  const before=(await pool.query('SELECT on_hand FROM shop.product_inventory WHERE product_id=$1',[p.id])).rows[0].on_hand;
  assert.equal((await change(b,finance,{action:'refund_request',orderId:id2,reason:'Test return'})).status,200);
  const ar=await report(a,staff),r=ar.refunds.find(x=>x.order_id===id2);assert.ok(r);
  assert.equal((await change(c,staff,{action:'review',requestId:r.id,status:'approved'})).status,403);
  assert.equal((await change(a,staff,{action:'review',requestId:r.id,status:'approved'})).status,200);assert.equal((await change(a,staff,{action:'review',requestId:r.id,status:'approved'})).status,200);
  assert.equal((await report(c,seller)).finance.totals.delivered_balance,'0');assert.equal((await report(b)).orders.find(o=>o.id===id2).payment_status,'refunded');
  assert.equal((await pool.query('SELECT on_hand FROM shop.product_inventory WHERE product_id=$1',[p.id])).rows[0].on_hand,before);
  const totals=(await report(a,staff)).totals;assert.equal(totals.captured,'22000');assert.equal(totals.refunded,'22000');assert.equal(totals.net,'0');assert.equal(totals.commission,'0');
  const id3=await order();assert.equal((await change(b,finance,{action:'pay',orderId:id3,outcome:'success',requestId:randomUUID()})).status,200);
  assert.equal((await change(a,admin,{entity:'order',action:'status',data:{id:id3,status:'cancelled'}})).status,200);
  assert.equal((await report(b)).orders.find(o=>o.id===id3).payment_status,'refunded');
  const id4=await order();assert.equal((await change(b,finance,{action:'pay',orderId:id4,outcome:'success',requestId:randomUUID()})).status,200);
  for(const status of ['prepared','shipped','delivered'])assert.equal((await change(a,admin,{entity:'order',action:'status',data:{id:id4,status}})).status,200);
  assert.equal((await change(b,finance,{action:'refund_request',orderId:id4,reason:'Test rejection'})).status,200);
  const reject=(await report(a,staff)).refunds.find(x=>x.order_id===id4);
  assert.equal((await change(a,staff,{action:'review',requestId:reject.id,status:'rejected'})).status,200);
  assert.equal((await change(a,staff,{action:'review',requestId:reject.id,status:'approved'})).status,409);
  assert.equal((await report(b)).orders.find(o=>o.id===id4).payment_status,'paid');
  assert.equal((await report(c,seller)).finance.totals.delivered_balance,'9000');
  await assert.rejects(pool.query("UPDATE shop.test_financial_events SET amount_pence=0 WHERE order_id=$1",[id]),e=>e.code==='23514');
 }finally{await new Promise(r=>server.close(r));await pool.end();}
});