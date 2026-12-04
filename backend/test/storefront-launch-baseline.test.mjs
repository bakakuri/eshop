import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLocalServer} from '../src/local-server.mjs';
import {readFile} from 'node:fs/promises';

test('public monitor is read-only, uncached, and fails closed on DB timeout',async()=>{
 let alive=true,checks=0;
 const hosts=[];
 const pool={query:async cfg=>{
  checks++;
  assert.equal(cfg.text,'SELECT 1 AS ok');
  assert.equal(cfg.query_timeout,2500);
  if(!alive)throw Error('fixture-only outage');
  return {rows:[{ok:1}]};
 }};
 const server=createLocalServer(pool,{cloud:true,publicCloud:true,hosts});
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const host='127.0.0.1:'+server.address().port;hosts.push(host);
  const u='http://'+host+'/api/v1/storefront/status';
  const healthy=await fetch(u);
  assert.equal(healthy.status,200);assert.equal(healthy.headers.get('cache-control'),'no-store');
  assert.deepEqual(await healthy.json(),{status:'ok',mode:'public-demo'});
  assert.equal((await fetch(u,{method:'HEAD'})).status,200);
  assert.equal((await fetch(u,{method:'POST'})).status,405);assert.equal(checks,2);
  alive=false;const degraded=await fetch(u);assert.equal(degraded.status,503);
  assert.deepEqual(await degraded.json(),{status:'unavailable',mode:'public-demo'});
 }finally{await new Promise(r=>server.close(r));}
});

test('loopback serves all declared frontend scripts and styles without serving backend source',async()=>{
 const local=createLocalServer({});
 try{
  await new Promise(r=>local.listen(0,'127.0.0.1',r));
  const u='http://127.0.0.1:'+local.address().port;
  const files=new Set([...((await readFile(new URL('../../index.html',import.meta.url),'utf8')).matchAll(/(?:src|href)="([^"?]+\.(?:js|css|webmanifest))(?:\?[^"]*)?"/g))].map(m=>m[1]));
  assert.ok(files.size>60);
  for(const name of files){const checked=await fetch(u+'/'+name,{method:'HEAD'});assert.equal(checked.status,200,name);}
  assert.equal((await fetch(u+'/backend/src/local-server.mjs',{method:'HEAD'})).status,404);
 }finally{await new Promise(r=>local.close(r));}
});
