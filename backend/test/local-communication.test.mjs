import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {WebSocket} from 'ws';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
test('scoped chat, ticket, notifications, socket authorization and logout', {timeout:30000}, async()=>{
 const pool=createPool(),server=createLocalServer(pool);server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port,wsBase=base.replace('http:','ws:');
 const req=(path,body,cookie)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{Origin:base,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 async function account(email,role='customer'){
  const c={email,name:email,password:'test-password-1234'};assert.equal((await req('/api/v1/auth/register',c)).status,201);
  const a=(await pool.query('UPDATE shop.local_users SET role=$2 WHERE email=$1 RETURNING id',[email,role])).rows[0];const r=await req('/api/v1/auth/login',c);assert.equal(r.status,200);return {cookie:r.headers.get('set-cookie').split(';')[0],id:a.id};
 }
 const admin='/api/v1/admin',seller='/api/v1/seller',cart='/api/v1/account/commerce',orders='/api/v1/account/orders',comm='/api/v1/account/communication';
 const change=(u,p,b)=>req(p,{userId:u.id,...b},u.cookie),report=async(u,p=comm,extra='')=>(await req(p+'?userId='+u.id+extra,undefined,u.cookie)).json();
 async function ok(r){assert.equal(r.status,200,await r.clone().text());return r.json();}
 const action=(u,b)=>change(u,comm,b);
 const sockets=[];
 function ws(u,origin=base,userId=u.id){const w=new WebSocket(wsBase+'/api/v1/communication/live?userId='+userId,{origin,headers:{Cookie:u.cookie}});w.on('error',()=>{});sockets.push(w);return w;}
 async function reject(w,status){const [request,response]=await once(w,'unexpected-response');assert.equal(response.statusCode,status);response.resume();w.terminate();}
 try{
  const a=await account('comm-admin@example.test','admin'),b=await account('comm-buyer@example.test'),c=await account('comm-seller@example.test'),d=await account('comm-other@example.test');
  assert.equal((await req(comm)).status,401);
  await reject(ws(b,'http://invalid.example'),403);await reject(ws(b,base,d.id),403);await reject(ws({id:b.id,cookie:''}),401);
  const overview=await report(a,admin);
  const st=(await ok(await change(c,seller,{entity:'store',action:'apply',data:{name:'Communication QA'}}))).store;
  await ok(await change(a,admin,{entity:'seller',action:'review',data:{id:st.id,status:'approved',commissionBps:1000}}));
  const p={id:'communication-qa-product',title:'Communication QA',sku:'COM-QA',price:100,oldPrice:100,stock:5,categoryId:'electronics',brandId:overview.brands[0].id,image:'brand-bags.png',status:'active'};
  await ok(await change(c,seller,{entity:'product',action:'save',data:p}));await ok(await change(b,cart,{action:'add',key:p.id,quantity:1}));
  const body={lines:[{key:p.id,quantity:1}],shipping:'courier'},quote=await ok(await change(b,orders+'/quote',body));
  const order=(await ok(await change(b,orders,{...body,requestId:randomUUID(),expectedTotal:quote.total}))).id;
  assert.ok((await report(b)).notifications.some(n=>n.kind==='order'&&n.object_id===order));
  assert.ok((await report(c)).notifications.some(n=>n.kind==='shipment'));
  assert.equal((await report(d)).notifications.length,0);
  assert.equal((await action(d,{action:'seller_open',orderId:order,sellerId:st.id})).status,404);
  const opened=await ok(await action(b,{action:'seller_open',orderId:order,sellerId:st.id})),tid=opened.opened;
  assert.equal((await ok(await action(c,{action:'seller_open',orderId:order,sellerId:st.id}))).opened,tid);
  const w=ws(c),initial=[];w.on('message',buf=>initial.push(JSON.parse(buf.toString()).type));await once(w,'open');
  for(let i=0;i<30&&!initial.includes('changed');i++)await new Promise(r=>setTimeout(r,100));assert.ok(initial.includes('changed'));initial.length=0;
  const send={action:'send',threadId:tid,body:'QA message <script>alert(1)</script>',requestId:randomUUID()};
  await ok(await action(b,send));await ok(await action(b,send));assert.equal((await action(b,{...send,body:'changed'})).status,409);
  for(let i=0;i<30&&!initial.includes('changed');i++)await new Promise(r=>setTimeout(r,100));assert.ok(initial.includes('changed'));
  const detail=await report(c,comm,'&thread='+tid);assert.equal(detail.messages.length,1);assert.equal(detail.messages[0].body,send.body);
  for(const u of [a,d])assert.equal((await req(comm+'?userId='+u.id+'&thread='+tid,undefined,u.cookie)).status,404);
  assert.equal((await action(d,{action:'send',threadId:tid,body:'forbidden',requestId:randomUUID()})).status,404);
  await ok(await action(c,{action:'thread_read',threadId:tid,lastRead:detail.messages[0].id}));assert.equal((await report(c)).threads.find(t=>t.id===tid).unread,0);
  const notice=(await report(c)).notifications.find(n=>n.kind==='message'&&n.object_id===tid);
  assert.equal((await action(d,{action:'notification_archive',notificationId:notice.id,value:true})).status,404);
  await ok(await action(c,{action:'notification_read',notificationId:notice.id,value:true}));
  await ok(await action(c,{action:'notification_archive',notificationId:notice.id,value:true}));assert.ok((await report(c)).archive.some(n=>n.id===notice.id));
  await ok(await action(c,{action:'notification_archive',notificationId:notice.id,value:false}));assert.ok((await report(c)).notifications.some(n=>n.id===notice.id));
  await ok(await action(c,{action:'thread_archive',threadId:tid,archived:true}));assert.equal((await report(b)).threads.find(t=>t.id===tid).archived,false);
  const ticket={action:'support_create',subject:'QA help',body:'Need support',requestId:randomUUID()};
  const t=(await ok(await action(b,ticket))).opened;assert.equal((await ok(await action(b,ticket))).opened,t);
  assert.equal((await req(comm+'?userId='+c.id+'&thread='+t,undefined,c.cookie)).status,404);
  await ok(await action(a,{action:'send',threadId:t,body:'Support answer',requestId:randomUUID()}));
  await ok(await action(a,{action:'ticket_status',threadId:t,status:'closed'}));assert.equal((await action(b,{action:'send',threadId:t,body:'After close',requestId:randomUUID()})).status,409);
  await ok(await action(b,{action:'ticket_status',threadId:t,status:'open'}));assert.equal((await report(b,comm,'&thread='+t)).messages.length,2);
  const closed=once(w,'close');await ok(await req('/api/v1/auth/logout',{},c.cookie));assert.equal((await closed)[0],1008);
 }finally{for(const w of sockets)w.terminate();await new Promise(r=>server.close(r));await pool.end();}
});
