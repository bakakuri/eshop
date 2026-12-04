const slug='bakakuris-projects';
const issuer='https://oidc.vercel.com';
const fixedClaims={
 aud:'https://vercel.com/'+slug,owner:slug,
 owner_id:'team_T2nEecpd5io0CdjKYKIVM0ra',
 project_id:'prj_jhkHyaYkc5BqvuyTc4iR3MubuOAc',environment:'production'
};
const origin='https://vpkodmtdbosecblhyefr.supabase.co';
const bucket='easyshop-media';
const keyPattern=/^[a-f0-9]{64}(?:\.360)?\.png$/;
const maxBytes=8*1024*1024;
const pngSig=[137,80,78,71,13,10,26,10];
const cache=new Map();
const empty=(status,headers={})=>new Response(null,{status,headers:{'cache-control':'no-store',...headers}});
const decode=(s)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=(s)=>JSON.parse(new TextDecoder().decode(decode(s)));
async function verificationKeys(iss,fetchImpl,now){
 let cached=cache.get(iss);
 if(!cached||now>=cached.until){
  cached={until:now+60_000,pending:(async()=>{
   const r=await fetchImpl(iss+'/.well-known/jwks',{redirect:'error',signal:AbortSignal.timeout(3000)});
   if(!r.ok||Number(r.headers.get('content-length'))>65536)throw Error('jwks_unavailable');
   const {keys}=await r.json();if(!Array.isArray(keys)||keys.length>32)throw Error('jwks_unavailable');return keys;
  })()};
  cache.set(iss,cached);
 }
 try{return await cached.pending;}catch(e){if(cache.get(iss)===cached)cache.delete(iss);throw e;}
}
export async function verifyVercelToken(bearer,fetchImpl=fetch,now=Date.now()){
 try{
  if(typeof bearer!=='string'||bearer.length>8192||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(bearer))return false;
  const [headerPart,payloadPart,signature]=bearer.slice(7).split('.');
  const {alg,kid,typ,crit}=json(headerPart),claims=json(payloadPart),seconds=Math.floor(now/1000);
  if(alg!=='RS256'||typ!=='JWT'||crit!==undefined||typeof kid!=='string'||kid.length>128||
     ![issuer,issuer+'/'+slug].includes(claims.iss)||
     Object.entries(fixedClaims).some(([k,v])=>claims[k]!==v)||
     typeof claims.project!=='string'||!/^[a-zA-Z0-9_.-]{1,100}$/.test(claims.project)||
     claims.sub!=='owner:'+slug+':project:'+claims.project+':environment:production'||
     !['iat','nbf','exp'].every(k=>Number.isSafeInteger(claims[k]))||
     claims.iat>seconds+15||claims.nbf>seconds+15||claims.exp<=seconds||
     claims.nbf>=claims.exp||claims.iat>=claims.exp||claims.exp-claims.iat>7200)return false;
  const jwk=(await verificationKeys(claims.iss,fetchImpl,now)).find(k=>k.kid===kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
  if(!jwk)return false;
  const algorithm={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'};
  const key=await crypto.subtle.importKey('jwk',jwk,algorithm,false,['verify']);
  return await crypto.subtle.verify(algorithm,key,decode(signature),new TextEncoder().encode(headerPart+'.'+payloadPart));
 }catch{return false;}
}
async function boundedBody(req){
 const reader=req.body?.getReader();
 if(!reader)return null;
 const parts=[];let total=0;
 try{
  while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;
   if(total>maxBytes){await reader.cancel();return null;}parts.push(value);}
 }finally{reader.releaseLock();}
 if(total<33)return null;
 const result=new Uint8Array(total);let offset=0;
 for(const part of parts){result.set(part,offset);offset+=part.byteLength;}
 const dims=new DataView(result.buffer),w=dims.getUint32(16),h=dims.getUint32(20);
 return pngSig.every((b,i)=>result[i]===b)&&dims.getUint32(8)===13&&dims.getUint32(12)===0x49484452&&w>0&&h>0&&w<=2048&&h<=2048?result:null;
}
export function createMediaBridge({key,transport=fetch,validate=verifyVercelToken}={}){
 async function storage(path,opts={}){
  return transport(origin+'/storage/v1/'+path,{...opts,headers:{apikey:key,authorization:'Bearer '+key,...opts.headers},redirect:'error',signal:AbortSignal.timeout(6000)});
 }
 return async req=>{
  try{
   if(!['GET','POST'].includes(req.method))return empty(405,{allow:'GET, POST'});
   if(!await validate(req.headers.get('authorization')))return empty(401);
   if(!key)return empty(503);
   const p=new URL(req.url).searchParams;
   if(p.size!==1)return empty(400);
   if(req.method==='GET'&&p.get('health')==='1'){
    const r=await storage('bucket/'+bucket);
    if(!r.ok){await r.body?.cancel();return empty(503);}
    const b=await r.json();return empty(b.id===bucket&&b.public===false?204:503);
   }
   const name=p.get('key');
   if(!name||!keyPattern.test(name))return empty(400);
   if(req.method==='GET'){
    const r=await storage('object/authenticated/'+bucket+'/'+name);
    if(!r.ok||!r.body||r.headers.get('content-type')?.split(';')[0]!=='image/png'){
     await r.body?.cancel();return empty(r.status===404?404:503);
    }
    const length=r.headers.get('content-length');
    if(length!==null&&(!/^[1-9][0-9]{0,7}$/.test(length)||+length>maxBytes)){await r.body.cancel();return empty(503);}
    return new Response(r.body,{headers:{'cache-control':'no-store','content-type':'image/png',...(length?{'content-length':length}:{})}});
   }
   const length=req.headers.get('content-length');
   if(req.headers.get('content-type')!=='image/png'||(length!==null&&(!/^[1-9][0-9]{0,7}$/.test(length)||+length>maxBytes)))return empty(400);
   const body=await boundedBody(req);
   if(!body||(length!==null&&+length!==body.byteLength))return empty(400);
   const r=await storage('object/'+bucket+'/'+name,{method:'POST',headers:{'content-type':'image/png','x-upsert':'false'},body});
   if(r.ok){await r.body?.cancel();return empty(204);}
   const duplicate=r.status===409||(r.status===400&&Number(r.headers.get('content-length'))<=4096&&
    await r.json().then(x=>String(x.statusCode)==='409'&&x.error==='Duplicate').catch(()=>false));
   if(!r.bodyUsed)await r.body?.cancel();
   return empty(duplicate?409:503);
  }catch{return empty(503);}
 };
}
