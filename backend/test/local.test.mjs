import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createPool} from '../src/db.mjs';
import {createLocalServer} from '../src/local-server.mjs';
test('local catalog, static site and persistent authentication',async()=>{
 const pool=createPool(),server=createLocalServer(pool);
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const request=(path,body,cookie,origin=base)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Origin:origin,...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 try{
  assert.equal((await request('/')).status,200);
  assert.equal((await request('/backend/.env.local')).status,404);
  assert.equal((await request('/assets/img/../../backend/.env.local')).status,404);
  assert.equal((await (await request('/data.json')).json()).products.length,250);
  assert.equal((await request('/api/v1/auth/me')).status,401);
  const credentials={email:'local-test@example.test',password:'test-password-1234',name:'Local User'};
  assert.equal((await request('/api/v1/auth/register',credentials,undefined,'https://evil.test')).status,403);
  assert.equal((await request('/api/v1/auth/register',credentials)).status,201);
  assert.equal((await request('/api/v1/auth/login',{...credentials,password:'wrong'})).status,401);
  const login=await request('/api/v1/auth/login',credentials);assert.equal(login.status,200);
  const raw=login.headers.get('set-cookie');assert.match(raw,/HttpOnly/);assert.match(raw,/SameSite=Strict/);
  const cookie=raw.split(';')[0];
  assert.equal((await (await request('/api/v1/auth/me',undefined,cookie)).json()).user.email,credentials.email);
  const stored=(await pool.query('SELECT password_hash FROM shop.local_users WHERE email=$1',[credentials.email])).rows[0].password_hash;assert.notEqual(stored,credentials.password);
  assert.equal((await request('/api/v1/auth/logout',{},cookie)).status,200);
  assert.equal((await request('/api/v1/auth/me',undefined,cookie)).status,401);
 }finally{await new Promise(r=>server.close(r));await pool.end();}
});
