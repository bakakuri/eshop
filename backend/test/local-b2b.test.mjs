import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
test('B2B company isolation, invite consent, tiers, RFQs and atomic budget approvals', {timeout:30000}, async()=>{
 const pool=createPool(),server=createLocalServer(pool);server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const req=(path,body,cookie)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{Origin:base,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 async function account(email,role='customer'){
  const c={email,name:email,password:'test-password-1234'};assert.equal((await req('/api/v1/auth/register',c)).status,201);
  const a=(await pool.query('UPDATE shop.local_users SET role=$2 WHERE email=$1 RETURNING id',[email,role])).rows[0];const r=await req('/api/v1/auth/login',c);assert.equal(r.status,200);return {cookie:r.headers.get('set-cookie').split(';')[0],id:a.id,email};
 }
 const route='/api/v1/account/b2b',staff='/api/v1/admin/b2b',admin='/api/v1/admin';
 const action=(u,p,action,data)=>req(p,{userId:u.id,action,data},u.cookie);
 const change=(u,a,d)=>action(u,route,a,d),manage=(u,a,d)=>action(u,staff,a,d);
 const report=async(u,p=route)=>(await req(p+'?userId='+u.id,undefined,u.cookie)).json();
 async function ok(r){assert.equal(r.status,200,await r.clone().text());return r.json();}
 try{
  const a=await account('b2b-admin@example.test','admin'),o=await account('b2b-owner@example.test'),b=await account('b2b-buyer@example.test'),v=await account('b2b-viewer@example.test'),other=await account('b2b-other@example.test');
  const overview=await report(a,admin);
  const p={id:'b2b-qa-product',title:'Wholesale QA',sku:'B2B-QA',price:100,oldPrice:100,stock:20,categoryId:'electronics',brandId:overview.brands[0].id,image:'brand-bags.png',status:'active'};
  await ok(await req(admin,{userId:a.id,entity:'product',action:'save',data:p},a.cookie));
  assert.equal((await req(route)).status,401);
  const company=(await ok(await change(o,'company_create',{name:'Wholesale QA Company'}))).company;
  assert.equal(company.status,'pending');
  assert.equal((await manage(o,'company_review',{companyId:company.id,status:'approved'})).status,403);
  await ok(await manage(a,'company_review',{companyId:company.id,status:'approved'}));
  await ok(await manage(a,'budget_save',{companyId:company.id,budgetPence:17000}));
  for(const [minQty,unitPence] of [[5,1000],[10,800]])await ok(await manage(a,'tier_save',{productId:p.id,minQty,unitPence,active:true}));
  await ok(await change(o,'member_invite',{email:b.email,role:'buyer'}));await ok(await change(o,'member_invite',{email:v.email,role:'viewer'}));
  assert.equal((await report(b)).company.membership_status,'invited');
  assert.equal((await change(o,'member_update',{userId:b.id,role:'buyer',status:'active'})).status,404);
  assert.equal((await change(b,'rfq_create',{productId:p.id,quantity:10})).status,403);
  await ok(await change(b,'invite_accept',{}));await ok(await change(v,'invite_accept',{}));
  assert.equal((await report(other)).company,null);
  assert.equal((await change(v,'rfq_create',{productId:p.id,quantity:10})).status,403);
  assert.equal((await change(b,'member_invite',{email:other.email,role:'buyer'})).status,403);
  const q=await ok(await req(route+'/quote',{userId:b.id,productId:p.id,quantity:10},b.cookie));assert.equal(q.unit_pence,'800');assert.equal(q.total_pence,'8000');
  assert.equal((await req(route+'/quote',{userId:b.id,productId:p.id,quantity:4},b.cookie)).status,409);
  const d={requestId:randomUUID(),productId:p.id,quantity:10,expectedTotal:'8000'};
  assert.equal((await change(b,'purchase_create',{...d,expectedTotal:'1'})).status,409);
  const one=(await ok(await change(b,'purchase_create',d))).purchases[0];
  assert.equal((await ok(await change(b,'purchase_create',d))).purchases.length,1);
  assert.equal((await change(b,'purchase_review',{purchaseId:one.id,status:'approved'})).status,403);
  const two=(await ok(await change(b,'purchase_create',{...d,requestId:randomUUID(),quantity:15,expectedTotal:'12000'}))).purchases.find(x=>x.id!==one.id);
  const approved=await Promise.all([change(o,'purchase_review',{purchaseId:one.id,status:'approved'}),change(o,'purchase_review',{purchaseId:two.id,status:'approved'})]);
  assert.deepEqual(approved.map(r=>r.status).sort(),[200,409]);
  const current=await report(o),winner=current.purchases.find(p=>p.status==='approved');
  assert.equal(current.company.committed_pence,winner.total_pence);
  assert.equal((await manage(a,'budget_save',{companyId:company.id,budgetPence:0})).status,409);
  await ok(await change(o,'purchase_cancel',{purchaseId:winner.id}));assert.equal((await report(o)).company.committed_pence,'0');
  const rfq=(await ok(await change(b,'rfq_create',{productId:p.id,quantity:20,note:'QA offer'}))).rfqs[0];
  await ok(await manage(a,'rfq_review',{rfqId:rfq.id,status:'quoted',unitPence:600,expiresAt:new Date(Date.now()+3600000).toISOString()}));
  const offer={rfqId:rfq.id,requestId:randomUUID(),expectedTotal:'12000'};
  const po=(await ok(await change(b,'purchase_create',offer))).purchases.find(p=>p.rfq_id===rfq.id);
  assert.equal(po.unit_pence,'600');assert.equal((await change(b,'purchase_create',{...offer,requestId:randomUUID()})).status,409);
  const oc=(await ok(await change(other,'company_create',{name:'Other Company'}))).company;
  await ok(await manage(a,'company_review',{companyId:oc.id,status:'approved'}));
  assert.equal((await change(other,'purchase_review',{purchaseId:po.id,status:'approved'})).status,404);
  await ok(await change(o,'purchase_review',{purchaseId:po.id,status:'approved'}));
  assert.equal((await report(o)).company.committed_pence,'12000');
  assert.equal((await pool.query('SELECT on_hand FROM shop.product_inventory WHERE product_id=$1',[p.id])).rows[0].on_hand,20);
  await ok(await change(o,'member_update',{userId:b.id,role:'buyer',status:'revoked'}));assert.equal((await report(b)).company,null);
  assert.equal((await change(b,'purchase_create',{...d,requestId:randomUUID()})).status,403);
 }finally{await new Promise(r=>server.close(r));await pool.end();}
});
