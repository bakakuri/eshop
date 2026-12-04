import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {PNG} from 'pngjs';
import {mediaObjectAdapter,readMediaObject,resizeStorefrontPng} from '../cloud/private-media-objects.mjs';
function image(){
 const img=new PNG({width:720,height:448});
 for(let i=0;i<img.data.length;i+=4){img.data[i]=(i>>>4)%255;img.data[i+1]=170;img.data[i+2]=221;img.data[i+3]=i<720*4?0:255;}
 return img;
}
const env={ESHOP_MEDIA_STORAGE_WRITE:'1',ESHOP_MEDIA_STORAGE_ORIGIN:'https://fixturetesting.supabase.co',ESHOP_MEDIA_STORAGE_BUCKET:'private-media',ESHOP_MEDIA_STORAGE_TOKEN:'sb_secret_fixture_only'};
test('private Storage uses a pinned origin and never follows redirects',async()=>{
 const png=PNG.sync.write(image()),hash=createHash('sha256').update(png).digest('hex');
 const paths=[];
 const transport=async(url,o)=>{
  paths.push(url);assert.equal(o.headers.apikey,env.ESHOP_MEDIA_STORAGE_TOKEN);assert.equal(o.redirect,'error');
  return o.method==='POST'?Response.json({}):new Response(png,{headers:{'content-type':'image/png','content-length':String(png.length)}});
 };
 assert.equal(mediaObjectAdapter({}),null);
 assert.throws(()=>mediaObjectAdapter({...env,ESHOP_MEDIA_STORAGE_ORIGIN:'https://fixturetesting.supabase.co.evil.example'}),{status:503});
 assert.throws(()=>mediaObjectAdapter({ESHOP_MEDIA_STORAGE_WRITE:'1'}),{status:503});
 const adapter=mediaObjectAdapter(env,transport);
 await adapter.put(hash,false,png);
 assert.deepEqual(await readMediaObject({hash,object_size:png.length},{adapter}),png);
 assert.match(paths[0],/\/storage\/v1\/object\/private-media\/.+\.png$/);
 assert.match(paths[1],/\/storage\/v1\/object\/authenticated\/private-media\/.+\.png$/);
 assert.equal(await readMediaObject(null,{adapter}),null);
 assert.equal(paths.length,2,'no unauthorized object requests');
});
test('cards get smaller transparent thumbnails; authenticated legacy reads keep original and corrupted objects fail closed',async()=>{
 const img=image(),png=PNG.sync.write(img),thumb=resizeStorefrontPng(img,png.length);
 const sizing=PNG.sync.read(thumb);assert.equal(sizing.width,360);assert.equal(sizing.height,224);assert.ok(sizing.data[3]<255);
 assert.ok(thumb.length<png.length);
 let reads=[];const hash=createHash('sha256').update(png).digest('hex');
 const row={hash,object_size:png.length,object_thumb_size:thumb.length};
 const a={get:async(_hash,scaled)=>{reads.push(scaled);if(scaled)throw Error('optional thumbnail gone');return png;}};
 assert.deepEqual(await readMediaObject(row,{adapter:a,thumb:true}),png);
 assert.deepEqual(reads,[true,false]);
 assert.deepEqual(await readMediaObject({content:png},{adapter:a,thumb:true}),png);
 assert.equal(reads.length,2);
 await assert.rejects(readMediaObject({...row,hash:'f'.repeat(64)},{adapter:a}),{status:503});
});
test('private Storage can authenticate as a scoped machine account and reuse its token',async()=>{
 const png=PNG.sync.write(image()),hash=createHash('sha256').update(png).digest('hex');
 const {ESHOP_MEDIA_STORAGE_TOKEN:_unused,...base}=env;
 const anon='sb_publishable_test_key',email='fixture@example.invalid',password='disposable-super-strong-fixture-password';
 const access='eyJ'+('9'.repeat(43));let grants=0,objects=0;
 const adapter=mediaObjectAdapter({...base,ESHOP_MEDIA_STORAGE_ANON_KEY:anon,ESHOP_MEDIA_STORAGE_SERVICE_EMAIL:email,ESHOP_MEDIA_STORAGE_SERVICE_PASSWORD:password},async(url,o)=>{
  assert.equal(o.headers.apikey,anon);assert.equal(o.redirect,'error');
  if(url.includes('/auth/v1/token?')){
   grants++;assert.equal(o.method,'POST');assert.deepEqual(JSON.parse(o.body),{email,password});
   return Response.json({access_token:access,expires_in:3600});
  }
  objects++;assert.equal(o.headers.authorization,'Bearer '+access);
  if(o.method==='POST')return Response.json({});
  return new Response(png,{headers:{'content-type':'image/png'}});
 });
 await Promise.all([adapter.put(hash,false,png),adapter.put(hash,true,png)]);
 assert.deepEqual(await adapter.get(hash,false,png.length),png);
 assert.equal(grants,1);
 assert.equal(objects,3);
});
test('immutable uploads verify any retry conflict without UPDATE rights',async()=>{
 const png=PNG.sync.write(image()),hash=createHash('sha256').update(png).digest('hex');
 let collide=false;const adapter=mediaObjectAdapter(env,async(url,o)=>{
  if(o.method==='POST'){assert.equal(o.headers['x-upsert'],'false');return Response.json({statusCode:'409',error:'Duplicate'},{status:400});}
  return new Response(collide?Buffer.concat([png.subarray(0,-1),Buffer.from([1])]):png,{headers:{'content-type':'image/png'}});
 });
 await adapter.put(hash,false,png);
 collide=true;
 await assert.rejects(adapter.put(hash,false,png),{status:503});
});
test('private Vercel SDK adapter writes stable immutable filenames under a scoped prefix',async()=>{
 const {vercelMediaObjectAdapter}=await import('../cloud/vercel-private-media.mjs');
 const png=PNG.sync.write(image()),hash=createHash('sha256').update(png).digest('hex');
 const token='vercel_blob_rw_fixture_123abc';
 const exists=new Map();
 const args=[];
 const a=vercelMediaObjectAdapter({ESHOP_MEDIA_STORAGE_WRITE:'1',BLOB_READ_WRITE_TOKEN:token},{
  async put(path,b,opts){
   args.push(path);assert.equal(opts.access,'private');assert.equal(opts.token,token);assert.equal(opts.allowOverwrite,false);assert.equal(opts.addRandomSuffix,false);
   if(exists.has(path))throw Error('already exists');exists.set(path,b);
  },
  async get(path,opts){
   assert.equal(opts.access,'private');assert.equal(opts.token,token);const b=exists.get(path);
   return b?{statusCode:200,blob:{contentType:'image/png',size:b.length},stream:new Response(b).body}:null;
  }
 });
 await a.put(hash,false,png);await a.put(hash,false,png);
 assert.deepEqual(await a.get(hash,false,png.length),png);
 assert.equal(args[0],'easyshop-catalog/v1/'+hash+'.png');
 await assert.rejects(a.get(hash,true,png.length),{status:503});
 await assert.rejects(a.get(hash,false,png.length-5),{status:503});
 assert.throws(()=>mediaObjectAdapter({ESHOP_MEDIA_STORAGE_PROVIDER:'unexpected'}),{status:503});
});
test('legacy inline cards are resized without storing or changing the original bytes',async()=>{
 const png=PNG.sync.write(image()),hash=createHash('sha256').update(png).digest('hex');
 const row={hash,content:png};
 const thumb=await readMediaObject(row,{thumb:true});
 assert.equal(PNG.sync.read(thumb).width,360);assert.ok(thumb.length<png.length);
 assert.equal(await readMediaObject(row,{thumb:true}),thumb);
 assert.equal(await readMediaObject(row),png);assert.equal(PNG.sync.read(png).width,720);
});
