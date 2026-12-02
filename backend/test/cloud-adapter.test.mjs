import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {request} from 'node:http';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
test('cloud adapter enforces host and HTTPS origin and uses secure cookies',async()=>{
 const pool=createPool(),host='eshop-preview.example.test',server=createLocalServer(pool,{cloud:true,hosts:[host]});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const call=(path,body,h=host,origin='https://'+host)=>new Promise((resolve,reject)=>{
  const raw=body===undefined?null:JSON.stringify(body);
  const req=request(base+path,{method:raw===null?'GET':'POST',headers:{Host:h,Origin:origin,'Content-Type':'application/json',...(raw===null?{}:{'Content-Length':Buffer.byteLength(raw)})}},res=>{
   const chunks=[];res.on('data',c=>chunks.push(c));res.on('error',reject);res.on('end',()=>resolve({status:res.statusCode,headers:{get:k=>Array.isArray(res.headers[k])?res.headers[k].join('; '):res.headers[k]},json:async()=>JSON.parse(Buffer.concat(chunks).toString('utf8'))}));
  });req.on('error',reject);req.end(raw===null?undefined:raw);
 });
 try{
  assert.equal((await call('/api/health')).status,200);
  assert.equal((await call('/api/health',undefined,'bad.example.test')).status,403);
  const c={email:'cloud-adapter@example.test',name:'Cloud QA',password:'test-password-only-123'};
  assert.equal((await call('/api/v1/auth/register',c,host,'http://'+host)).status,403);
  assert.equal((await call('/api/v1/auth/register',c)).status,201);
  const login=await call('/api/v1/auth/login',c);assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie');assert.match(cookie,/;\s*Secure/i);assert.match(cookie,/HttpOnly/i);assert.match(cookie,/SameSite=Strict/i);
  assert.equal((await call('/api/v1/products?limit=1')).status,200);
  assert.equal((await call('/api/v1/admin/analytics')).status,401);
  const catalog=await call('/data.json');assert.equal(catalog.status,200);assert.equal((await catalog.json()).localBackend,true);
 }finally{await new Promise(r=>server.close(r));await pool.end();}
});
