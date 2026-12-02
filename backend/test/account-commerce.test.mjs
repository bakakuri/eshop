import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
test('account cart/wishlist persistence, isolation, stock and concurrency',async()=>{
 const pool=createPool(),server=createLocalServer(pool);server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const request=(path,body,cookie,origin=base)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 async function account(email){
  const creds={email,name:email,password:'test-password-1234'};
  assert.equal((await request('/api/v1/auth/register',creds)).status,201);
  const r=await request('/api/v1/auth/login',creds);assert.equal(r.status,200);
  return {cookie:r.headers.get('set-cookie').split(';')[0],id:(await r.json()).user.id,creds};
 }
 try{
  const a=await account('cart-a@example.test'),b=await account('cart-b@example.test');
  const route='/api/v1/account/commerce';
  assert.equal((await request(route)).status,401);
  const p=(await (await request('/api/v1/products/portable-speaker')).json()).product;
  const key=p.id+'~variant~'+encodeURIComponent(JSON.stringify(p.optionGroups.map(g=>[g.id,g.values[0]])));
  const change=(u,action,k,quantity=1)=>request(route,{userId:u.id,action,key:k,quantity},u.cookie);
  assert.equal((await change(a,'add',key,p.stock+1)).status,409);
  assert.equal((await change(a,'add',p.id)).status,400);
  assert.equal((await request(route,{userId:b.id,action:'wish',key:p.id},a.cookie)).status,409);
  assert.equal((await request(route,{userId:a.id,action:'wish',key:p.id},a.cookie,'https://evil.test')).status,403);
  const concurrent=await Promise.all([change(a,'add',key,p.stock),change(a,'add',key,1)]);
  assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
  assert.equal((await change(a,'wish',p.id)).status,200);
  assert.deepEqual(await (await request(route,undefined,b.cookie)).json(),{cart:{},wishes:[]});
  assert.equal((await request(route+'?userId='+a.id,undefined,b.cookie)).status,409);
  assert.equal((await change(a,'dec',key)).status,200);
  const fresh=await request('/api/v1/auth/login',a.creds);
  const cookie=fresh.headers.get('set-cookie').split(';')[0];
  const saved=await (await request(route,undefined,cookie)).json();
  assert.ok((saved.cart[key]||0)>=0);assert.deepEqual(saved.wishes,[p.id]);
  assert.equal((await change(a,'remove',key)).status,200);
  assert.deepEqual((await (await request(route,undefined,cookie)).json()).cart,{});
 }finally{await new Promise(r=>server.close(r));await pool.end();}
});
