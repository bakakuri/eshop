import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
test('campaign limits, personal offers, gifts, points, cancellation and full refund',async()=>{
 const pool=createPool(),server=createLocalServer(pool);server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const req=(path,body,cookie)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{Origin:base,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 async function account(email,role='customer'){
  const c={email,name:email,password:'test-password-1234'};assert.equal((await req('/api/v1/auth/register',c)).status,201);
  const a=(await pool.query('UPDATE shop.local_users SET role=$2 WHERE email=$1 RETURNING id',[email,role])).rows[0];const r=await req('/api/v1/auth/login',c);assert.equal(r.status,200);return {cookie:r.headers.get('set-cookie').split(';')[0],id:a.id};
 }
 const admin='/api/v1/admin',marketing='/api/v1/admin/marketing',accountPath='/api/v1/account/marketing',cart='/api/v1/account/commerce',orders='/api/v1/account/orders',finance='/api/v1/account/finance',staff='/api/v1/admin/finance';
 const change=(u,p,b)=>req(p,{userId:u.id,...b},u.cookie),report=async(u,p)=>(await req(p+'?userId='+u.id,undefined,u.cookie)).json();
 async function ok(r){assert.equal(r.status,200,await r.clone().text());return r.json();}
 try{
  const a=await account('marketing-admin@example.test','admin'),b=await account('marketing-buyer@example.test'),c=await account('marketing-other@example.test');
  const overview=await report(a,admin);
  const p={id:'marketing-qa-product',title:'Marketing QA',sku:'MKT-QA',price:100,oldPrice:100,stock:10,categoryId:'electronics',brandId:overview.brands[0].id,image:'brand-bags.png',status:'active'};
  await ok(await change(a,admin,{entity:'product',action:'save',data:p}));
  const rule={name:'QA coupon',kind:'coupon',code:'QAONCE',discount_type:'percent',amount:1000,min_pence:0,starts_at:new Date(Date.now()-60000).toISOString(),ends_at:new Date(Date.now()+3600000).toISOString(),max_uses:1,per_user:1};
  const campaign=(u,d)=>change(u,marketing,{action:'campaign_create',data:d});
  assert.equal((await campaign(b,rule)).status,403);
  await ok(await campaign(a,rule));
  const setup=await ok(await campaign(a,{...rule,name:'QA personal',kind:'personal',target_user:b.id,amount:2000,max_uses:10,per_user:10}));
  assert.equal((await report(b,accountPath)).offers.some(x=>x.kind==='personal'),true);
  assert.equal((await report(c,accountPath)).offers.some(x=>x.kind==='personal'),false);
  const gift=(await ok(await change(a,marketing,{action:'gift_issue',data:{userId:b.id,label:'QA gift',value_pence:500,expires_at:rule.ends_at}}))).cards.find(g=>g.user_id===b.id);
  for(const u of [b,c])await ok(await change(u,cart,{action:'add',key:p.id,quantity:1}));
  const request={lines:[{key:p.id,quantity:1}],shipping:'courier',coupon:'QAONCE'};
  assert.equal((await change(c,orders+'/quote',{...request,giftId:gift.id})).status,409);
  assert.equal((await change(b,orders+'/quote',{...request,points:1})).status,409);
  const place=(u,r,total)=>change(u,orders,{...r,requestId:randomUUID(),expectedTotal:total});
  const result=await Promise.all([place(b,request,9000),place(c,request,9000)]);
  assert.deepEqual(result.map(r=>r.status).sort(),[200,409]);
  const winner=result[0].status===200?b:c,loser=winner===b?c:b;
  const first=(await result.find(r=>r.status===200).json()).id;
  await ok(await change(winner,orders+'/cancel',{orderId:first}));
  const second=await ok(await place(loser,request,9000));await ok(await change(loser,orders+'/cancel',{orderId:second.id}));
  await ok(await change(b,cart,{action:'add',key:p.id,quantity:1}));
  const auto={lines:[{key:p.id,quantity:1}],shipping:'courier',giftId:gift.id};
  const quote=await ok(await change(b,orders+'/quote',auto));assert.equal(quote.total,7500);assert.equal(quote.marketing.gift,500);
  const order=(await ok(await place(b,auto,7500))).id;
  await ok(await change(b,finance,{action:'pay',orderId:order,outcome:'success',requestId:randomUUID()}));
  let balance=await report(b,accountPath);assert.equal(balance.points,75);assert.equal(balance.cards.find(g=>g.id===gift.id).balance_pence,0);
  await ok(await change(b,cart,{action:'add',key:p.id,quantity:1}));
  const spent=(await ok(await place(b,{lines:[{key:p.id,quantity:1}],shipping:'courier',points:75},7925))).id;
  assert.equal((await report(b,accountPath)).points,0);
  await ok(await change(b,orders+'/cancel',{orderId:spent}));assert.equal((await report(b,accountPath)).points,75);
  for(const status of ['prepared','shipped','delivered'])await ok(await change(a,admin,{entity:'order',action:'status',data:{id:order,status}}));
  await ok(await change(b,finance,{action:'refund_request',orderId:order,reason:'QA refund'}));
  const refund=(await report(a,staff)).refunds.find(r=>r.order_id===order);
  await ok(await change(a,staff,{action:'review',requestId:refund.id,status:'approved'}));
  await ok(await change(a,staff,{action:'review',requestId:refund.id,status:'approved'}));
  balance=await report(b,accountPath);assert.equal(balance.points,0);assert.equal(balance.cards.find(g=>g.id===gift.id).balance_pence,500);
  const stats=await report(a,marketing);assert.equal(stats.campaigns.find(x=>x.code==='QAONCE').used,0);
  await ok(await campaign(a,{...rule,name:'Flash QA',kind:'flash',amount:3000,max_uses:10}));
  await ok(await campaign(a,{...rule,name:'Expired QA',kind:'automatic',amount:9000,starts_at:new Date(Date.now()-120000).toISOString(),ends_at:new Date(Date.now()-60000).toISOString(),max_uses:10}));
  await ok(await change(b,cart,{action:'add',key:p.id,quantity:1}));
  assert.equal((await ok(await change(b,orders+'/quote',{lines:[{key:p.id,quantity:1}],shipping:'courier'}))).total,7000);
 }finally{await new Promise(r=>server.close(r));await pool.end();}
});