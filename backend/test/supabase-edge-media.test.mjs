import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {PNG} from 'pngjs';
import {verifyVercelToken,createMediaBridge} from '../../supabase/functions/easyshop-media/index.mjs';
import {withVercelMediaRequest} from '../cloud/supabase-edge-media.mjs';
import {mediaObjectAdapter} from '../cloud/private-media-objects.mjs';
const team='bakakuris-projects',issuer='https://oidc.vercel.com',host='vpkodmtdbosecblhyefr.supabase.co';
const prod={VERCEL:'1',VERCEL_ENV:'production',VERCEL_PROJECT_PRODUCTION_URL:'eshop-five-puce.vercel.app'};
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const fakeKey={...publicKey.export({format:'jwk'}),kid:'k',alg:'RS256',use:'sig'};
const now=Date.now(),t=Math.floor(now/1000);
const b64=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url');
function token(override={},header={},fake=false){
 const value=b64({typ:'JWT',alg:'RS256',kid:'k',...header})+'.'+b64({
  iss:issuer+'/'+team,aud:'https://vercel.com/'+team,owner:team,project:'eshop',
  project_id:'prj_jhkHyaYkc5BqvuyTc4iR3MubuOAc',owner_id:'team_T2nEecpd5io0CdjKYKIVM0ra',
  environment:'production',sub:'owner:'+team+':project:eshop:environment:production',iat:t,nbf:t,exp:t+7200,...override,
 });
 return value+'.'+(fake?Buffer.from('bad'):sign('RSA-SHA256',Buffer.from(value),privateKey)).toString('base64url');
}
test('Edge accepts only correctly signed scoped production Vercel workloads',async()=>{
 const seen=[];
 const mock=async(u,opts)=>{seen.push(u);assert.equal(opts.redirect,'error');return Response.json({keys:[fakeKey]});};
 assert.equal(await verifyVercelToken('Bearer '+token(),mock,now),true);
 assert.equal(await verifyVercelToken('Bearer '+token({iss:issuer}),mock,now),true);
 for(const claims of [{iss:'https://attacker.example'},{aud:'https://vercel.com/someone-else'},{environment:'preview'},{owner_id:'not-team'},{project_id:'wrong'},{sub:'wrong'},{exp:t},{nbf:t+120},{iat:t-100}]){
  assert.equal(await verifyVercelToken('Bearer '+token(claims),mock,now),false);
 }
 assert.equal(await verifyVercelToken('Bearer '+token({}, {alg:'none'}),mock,now),false);
 assert.equal(await verifyVercelToken('Bearer '+token({}, {},true),mock,now),false);
 assert.deepEqual(seen,[issuer+'/'+team+'/.well-known/jwks',issuer+'/.well-known/jwks']);
});
test('runtime authenticates to fixed bridge, then bridge reads/creates immutable PNGs only',async()=>{
 const png=PNG.sync.write(new PNG({width:2,height:2}));
 const hash='a'.repeat(64),jwks=async()=>Response.json({keys:[fakeKey]});
 let privateBucket=true, calls=[];const objects=new Map();
 const bridge=createMediaBridge({key:'fixture-role',validate:v=>verifyVercelToken(v,jwks,now),transport:async(u,opts)=>{
  const path=new URL(u).pathname;assert.equal(new URL(u).hostname,host);
  assert.equal(opts.headers.authorization,'Bearer fixture-role');
  calls.push(path);
  if(path==='/storage/v1/bucket/easyshop-media') return Response.json({id:'easyshop-media',public:!privateBucket});
  const name=path.split('/').at(-1);
  if(opts.method==='POST'){
   assert.equal(opts.headers['x-upsert'],'false');
   if(objects.has(name))return new Response(null,{status:409});
   objects.set(name,opts.body);return new Response(null,{status:201});
  }
  return new Response(objects.get(name),{headers:{'content-type':'image/png'},status:objects.has(name)?200:404});
 }});
 const envToken=token();
 const request=(u,o)=>new Request(u,o);
 assert.equal((await bridge(request('https://'+host+'?health=1'))).status,401);
 const bad=(await bridge(request('https://'+host+'?key=../../escape',{headers:{authorization:'Bearer '+envToken}})));
 assert.equal(bad.status,400);assert.equal(calls.length,0);
 assert.equal(mediaObjectAdapter(prod),null);
 await withVercelMediaRequest({headers:{'x-vercel-oidc-token':envToken}},async()=>{
  const adapter=mediaObjectAdapter(prod,async(u,o)=>{
   assert.equal(new URL(u).hostname,host);assert.equal(new URL(u).pathname,'/functions/v1/easyshop-media');assert.equal(o.redirect,'error');
   return bridge(request(u,o));
  });
  assert.equal(adapter.provider,'supabase-edge');
  assert.equal(await adapter.canWrite(),true);privateBucket=false;
  assert.equal(await adapter.canWrite(),false);privateBucket=true;
  await adapter.put(hash,false,png);await adapter.put(hash,false,png);
  assert.deepEqual(await adapter.get(hash,false,png.length),png);
  assert.equal(mediaObjectAdapter({...prod,ESHOP_MEDIA_STORAGE_WRITE:'0'}).writing,false);
  await assert.rejects(adapter.put(hash,false,Buffer.alloc(64)),{status:503});
 },prod);
 assert.equal(mediaObjectAdapter(prod),null);
});
