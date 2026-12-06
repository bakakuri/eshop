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

test('public card and banner renditions preserve alpha, originals and visibility checks',async()=>{
 const {default:sharp}=await import('sharp');
 const {createHash}=await import('node:crypto');
 const raw=Buffer.alloc(1024*512*4);
 for(let i=0;i<raw.length;i+=4){
  raw[i]=0x98;raw[i+1]=Math.floor(i/4096)%256;raw[i+2]=0x51;
  raw[i+3]=i%4096<1024?0:255;
 }
 const source=await sharp(raw,{raw:{width:1024,height:512,channels:4}}).png().toBuffer();
 const hash=createHash('sha256').update(source).digest('hex');
 let visible=true;
 let checks=0;
 const pool={query:async(sql,params)=>{
  checks++;
  assert.match(sql,/FROM shop\.local_media m WHERE m\.hash=\$1.*seller_store_id/s);
  assert.deepEqual(params,[hash]);
  return {rows:visible?[{hash,content:source}]:[]};
 }};
 const hosts=[];
 const local=createLocalServer(pool,{cloud:true,publicCloud:true,hosts});
 try{
  await new Promise(r=>local.listen(0,'127.0.0.1',r));
  const host='127.0.0.1:'+local.address().port;hosts.push(host);
  const u='http://'+host+'/assets/img/media/'+hash+'.png';
  for(const [name,max] of [['card-v1',256],['banner-v1',720]]){
   const variant=await fetch(u+'?rendition='+name);
   assert.equal(variant.status,200);
   assert.equal(variant.headers.get('content-type'),'image/webp');
   assert.equal(variant.headers.get('cache-control'),'no-store');
   const bytes=Buffer.from(await variant.arrayBuffer());
   assert.ok(bytes.length<source.length);
   const meta=await sharp(bytes).metadata();
   assert.equal(meta.width,max);assert.equal(meta.height,max/2);
   assert.equal(meta.hasAlpha,true);
  }
  for(const query of ['', '?rendition=unsupported']){
   const image=await fetch(u+query);
   assert.equal(image.headers.get('content-type'),'image/png');
   assert.deepEqual(Buffer.from(await image.arrayBuffer()),source);
  }
  visible=false;
  assert.equal((await fetch(u+'?rendition=card-v1')).status,404);
  assert.equal(checks,5);
 }finally{await new Promise(r=>local.close(r));}
});
