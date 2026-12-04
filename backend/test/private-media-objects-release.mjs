import assert from 'node:assert/strict';
import {PNG} from 'pngjs';
export async function assertPrivateMediaObjects({root,req,founder,buyer,other,baseUrl}){
 const options={ESHOP_MEDIA_STORAGE_WRITE:'1',ESHOP_MEDIA_STORAGE_ORIGIN:'https://fixturetesting.supabase.co',ESHOP_MEDIA_STORAGE_BUCKET:'private-media',ESHOP_MEDIA_STORAGE_TOKEN:'sb_secret_fixture_only'};
 const old=Object.fromEntries(Object.keys(options).map(k=>[k,process.env[k]])),real=globalThis.fetch;
 const blobs=new Map();let writes=0,reads=0;
 const img=new PNG({width:540,height:432});
 for(let i=0;i<img.data.length;i+=4){img.data[i]=(i>>>4)%255;img.data[i+1]=222;img.data[i+2]=72;img.data[i+3]=i<540*4?0:255;}
 const picture=(filename)=>({entity:'media',action:'upload',data:{filename,base64:PNG.sync.write(img).toString('base64')}});
 const legacy=await root.query("SELECT hash,octet_length(content) AS size FROM shop.local_media WHERE seller_store_id IS NULL AND NOT archived AND content IS NOT NULL AND width<=360 AND height<=360 LIMIT 1");
 assert.ok(legacy.rowCount);
 Object.assign(process.env,options);
 globalThis.fetch=async (target,init={})=>{
  if(typeof target!=='string'||!target.startsWith(options.ESHOP_MEDIA_STORAGE_ORIGIN+'/')) return real(target,init);
  assert.equal(init.redirect,'error');
  const key=target.split('/').at(-1);
  if(init.method==='POST'){writes++;blobs.set(key,Buffer.from(init.body));return Response.json({});}
  reads++;
  return blobs.has(key)?new Response(blobs.get(key),{headers:{'content-type':'image/png'}}):Response.json({}, {status:404});
 };
 try{
  const owner=founder.user.id;
  const file='Offloaded staff fixture.png';
  const data=await req('/api/v1/admin',founder,{...picture(file),userId:owner});
  const staff=data.media.find(x=>x.filename===file);
  assert.ok(staff&&staff.hash);
  assert.equal(writes,2);
  const inline=await root.query('SELECT content,object_size,object_thumb_size FROM shop.local_media WHERE hash=$1',[staff.hash]);
  assert.equal(inline.rows[0].content,null);
  assert.ok(inline.rows[0].object_size>inline.rows[0].object_thumb_size);
  assert.equal(Number(staff.bytes),inline.rows[0].object_size);
  const load=(hash,thumb=false)=>real(baseUrl+'/assets/img/media/'+hash+'.png'+(thumb?'?thumb=1':''));
  async function width(r){assert.equal(r.status,200);return PNG.sync.read(Buffer.from(await r.arrayBuffer())).width;}
  assert.equal(await width(await load(staff.hash,true)),360);
  assert.equal(await width(await load(staff.hash)),540);
  const retry=await load(legacy.rows[0].hash,true);
  assert.equal((await retry.arrayBuffer()).byteLength,legacy.rows[0].size);
  assert.equal(reads,2);
  const sellerFile='Offloaded seller draft fixture.png';
  const service='/api/v1/seller/catalog';
  const owned=(await req(service,buyer,picture(sellerFile))).media.find(x=>x.filename===sellerFile);
  assert.ok(owned);
  assert.notEqual(owned.hash,staff.hash);
  assert.equal((await load(owned.hash,true)).status,404);
  assert.equal(reads,2,'RLS must deny before fetching a private draft');
  const preview=actor=>real(baseUrl+'/api/v1/seller/catalog/media?hash='+owned.hash,{headers:{cookie:'eshop_local_session='+actor.token}});
  assert.equal((await preview(other)).status,404);
  assert.equal(reads,2);
  assert.equal(await width(await preview(buyer)),540);
  assert.equal(reads,3);
  assert.equal(writes,4);
  console.log('PASS object-backed original and thumbnail, stable legacy URL, quota metadata and private draft ACL.');
 }finally{globalThis.fetch=real;for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
}
