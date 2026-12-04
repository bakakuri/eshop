import {createHash} from 'node:crypto';
import {PNG} from 'pngjs';
import {vercelMediaObjectAdapter} from './vercel-private-media.mjs';
import {isEasyShopProduction,hasVercelMediaRequest,supabaseEdgeMediaAdapter} from './supabase-edge-media.mjs';
const hashPattern=/^[a-f0-9]{64}$/;
const fail=()=>Object.assign(Error('media_storage_unavailable'),{status:503});
const pngSig=Buffer.from([137,80,78,71,13,10,26,10]);
const maxBytes=8388608;
const tokenCache=new Map();
export function mediaObjectAdapter(env=process.env,fetchImpl=fetch,requiredProvider){
 const explicit=env.ESHOP_MEDIA_STORAGE_PROVIDER;
 const directSupabase=env.ESHOP_MEDIA_STORAGE_ORIGIN||env.ESHOP_MEDIA_STORAGE_BUCKET||env.ESHOP_MEDIA_STORAGE_TOKEN;
 const nativeEdge=isEasyShopProduction(env)&&!directSupabase&&hasVercelMediaRequest();
 const provider=requiredProvider??explicit??(nativeEdge?'supabase-edge':'supabase');
 if(provider==='supabase-edge')return supabaseEdgeMediaAdapter(env,fetchImpl);
 if(provider==='vercel')return vercelMediaObjectAdapter(env);
 if(provider!=='supabase')throw fail();
 const writing=env.ESHOP_MEDIA_STORAGE_WRITE==='1';
 const origin=env.ESHOP_MEDIA_STORAGE_ORIGIN??'';
 const bucket=env.ESHOP_MEDIA_STORAGE_BUCKET??'';
 const token=env.ESHOP_MEDIA_STORAGE_TOKEN??'';
 const anon=env.ESHOP_MEDIA_STORAGE_ANON_KEY??'';
 const serviceEmail=env.ESHOP_MEDIA_STORAGE_SERVICE_EMAIL??'';
 const servicePassword=env.ESHOP_MEDIA_STORAGE_SERVICE_PASSWORD??'';
 const passwordFlow=!!(anon||serviceEmail||servicePassword);
 if(!origin&&!bucket&&!token&&!passwordFlow){if(writing)throw fail();return null;}
 if(!/^https:\/\/[a-z0-9]{8,40}\.supabase\.co$/.test(origin)||
   !/^[a-z0-9][a-z0-9-]{2,62}$/.test(bucket)||
   (passwordFlow?!!token||!/^(?:sb_publishable_[a-zA-Z0-9_-]+|eyJ[a-zA-Z0-9_.-]+)$/.test(anon)||
      !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(serviceEmail)||serviceEmail.length>254||servicePassword.length<20||servicePassword.length>256 :
    !/^(?:sb_secret_[a-zA-Z0-9_-]+|eyJ[a-zA-Z0-9_.-]+)$/.test(token)))throw fail();
 const cacheKey=passwordFlow?createHash('sha256').update(JSON.stringify([origin,anon,serviceEmail,servicePassword])).digest('hex'):'';
 async function headers(force=false){
  if(!passwordFlow)return {apikey:token,...(token.startsWith('eyJ')?{authorization:'Bearer '+token}:{})};
  if(force)tokenCache.delete(cacheKey);
  let cached=tokenCache.get(cacheKey);
  if(!cached||(!cached.pending&&cached.expires<=Date.now()+30_000)){
   if(tokenCache.size>=8)tokenCache.delete(tokenCache.keys().next().value);
   cached={pending:(async()=>{
    const r=await fetchImpl(origin+'/auth/v1/token?grant_type=password',{method:'POST',
     headers:{apikey:anon,'content-type':'application/json'},
     body:JSON.stringify({email:serviceEmail,password:servicePassword}),redirect:'error',signal:AbortSignal.timeout(6000),cache:'no-store'});
    if(!r.ok){await r.body?.cancel();throw fail();}
    const result=await r.json();
    if(typeof result.access_token!=='string'||!/^eyJ[a-zA-Z0-9_.-]{30,7000}$/.test(result.access_token)||
       !Number.isSafeInteger(result.expires_in)||result.expires_in<60)throw fail();
    return {access:result.access_token,expires:Date.now()+Math.min(result.expires_in,3600)*1000};
   })()};
   tokenCache.set(cacheKey,cached);
  }
  if(cached.pending){
   try{const fresh=await cached.pending;if(tokenCache.get(cacheKey)===cached)tokenCache.set(cacheKey,fresh);cached=fresh;}
   catch{if(tokenCache.get(cacheKey)===cached)tokenCache.delete(cacheKey);throw fail();}
  }
  return {apikey:anon,authorization:'Bearer '+cached.access};
 }
 async function send(hash,thumb,bytes){
  if(!hashPattern.test(hash))throw fail();
  const key=hash+(thumb?'.360':'')+'.png';
  const base=origin+'/storage/v1/object/'+(bytes?'':'authenticated/')+bucket+'/'+key;
  try{
   const attempt=async force=>fetchImpl(base,{method:bytes?'POST':'GET',headers:{...await headers(force),...(bytes?{'content-type':'image/png','x-upsert':'false'}:{})},
    ...(bytes?{body:bytes}:{}),redirect:'error',signal:AbortSignal.timeout(6000),cache:'no-store'});
   const r=await attempt(false);
   if(passwordFlow&&r.status===401){await r.body?.cancel();return await attempt(true);}
   return r;
  }catch{throw fail();}
 }
 return {
  provider:'supabase',writing,
  async put(hash,thumb,bytes){
   if(!writing||!Buffer.isBuffer(bytes)||bytes.length<8||bytes.length>maxBytes)throw fail();
   const r=await send(hash,thumb,bytes);
   if(r.ok){await r.body?.cancel();return;}
   // Immutable keys make retries safe without granting the machine account UPDATE or DELETE.
   let conflict=r.status===409;
   if(r.status===400){
    try{
     if(Number(r.headers.get('content-length'))<=4096){
      const response=await r.json();conflict=String(response.statusCode)==='409'&&response.error==='Duplicate';
     }
    }catch{/* Unrecognized replies remain failures. */}
   }
   if(!r.bodyUsed)await r.body?.cancel();
   if(!conflict||!(await this.get(hash,thumb,bytes.length)).equals(bytes))throw fail();
  },
  async get(hash,thumb,size){
   if(!Number.isSafeInteger(size)||size<=0||size>maxBytes)throw fail();
   const r=await send(hash,thumb);
   if(!r.ok||r.headers.get('content-type')?.split(';')[0]!=='image/png'||!r.body){await r.body?.cancel();throw fail();}
   if(r.headers.has('content-length')&&Number(r.headers.get('content-length'))!==size){await r.body.cancel();throw fail();}
   const reader=r.body.getReader(),pieces=[];let total=0;
   try{while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>size){await reader.cancel();throw fail();}pieces.push(Buffer.from(value));}}
   catch{throw fail();}finally{reader.releaseLock();}
   const result=Buffer.concat(pieces,total);
   if(total!==size||!result.subarray(0,8).equals(pngSig))throw fail();
   return result;
  }
 };
}
export function resizeStorefrontPng(decoded,originalBytes){
 const {width:w,height:h,data}=decoded,scale=Math.min(1,360/Math.max(w,h));
 if(scale===1)return null;
 const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
 const image=new PNG({width,height});
 // Weighted area average with premultiplied alpha keeps transparent edges clean.
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const left=x*w/width,right=(x+1)*w/width,top=y*h/height,bottom=(y+1)*h/height;
  let r=0,g=0,b=0,a=0,sum=0;
  for(let sy=Math.floor(top);sy<Math.min(h,Math.ceil(bottom));sy++)for(let sx=Math.floor(left);sx<Math.min(w,Math.ceil(right));sx++){
   const weight=(Math.min(right,sx+1)-Math.max(left,sx))*(Math.min(bottom,sy+1)-Math.max(top,sy));
   const i=(sy*w+sx)*4,alpha=data[i+3]*weight; a+=alpha;sum+=weight;r+=data[i]*alpha;g+=data[i+1]*alpha;b+=data[i+2]*alpha;
  }
  const i=(y*width+x)*4;
  if(a){image.data[i]=Math.round(r/a);image.data[i+1]=Math.round(g/a);image.data[i+2]=Math.round(b/a);}
  image.data[i+3]=Math.round(a/sum);
 }
 const result=PNG.sync.write(image,{colorType:6,inputColorType:6});
 return result.length<originalBytes?result:null;
}
const legacyThumbs=new Map();
let legacyThumbBytes=0;
function readLegacyThumb(row){
 const orig=row.content;
 if(!hashPattern.test(row.hash)||orig.length<33||!orig.subarray(0,8).equals(pngSig))return orig;
 const w=orig.readUInt32BE(16),h=orig.readUInt32BE(20);
 if(w<1||h<1||w>2048||h>2048||Math.max(w,h)<=360)return orig;
 if(legacyThumbs.has(row.hash)){
  const cached=legacyThumbs.get(row.hash);
  legacyThumbs.delete(row.hash);legacyThumbs.set(row.hash,cached);
  return cached||orig;
 }
 let small=null;
 try{small=resizeStorefrontPng(PNG.sync.read(orig,{checkCRC:true}),orig.length);}catch{/* A historical image is still returned unmodified. */}
 if(small&&small.length>384_000)return small;
 legacyThumbs.set(row.hash,small);
 legacyThumbBytes+=small?.length||0;
 while(legacyThumbs.size>40||legacyThumbBytes>6_000_000){
  const [key,old]=legacyThumbs.entries().next().value;
  legacyThumbBytes-=old?.length||0;legacyThumbs.delete(key);
 }
 return small||orig;
}
// Authorization comes from the caller's existing SQL predicate before any Storage request.
export const mediaObjectColumns='hash,content,object_size,object_thumb_size,object_provider,seller_store_id';
export async function readMediaObject(row,{thumb=false,adapter=undefined}={}){
 if(!row)return null;
 if(Buffer.isBuffer(row.content))return thumb?readLegacyThumb(row):row.content;
 const storage=adapter??mediaObjectAdapter(process.env,fetch,row.object_provider??'supabase');
 if(!storage)throw fail();
 if(thumb&&row.object_thumb_size){
  try{return await storage.get(row.hash,true,row.object_thumb_size);}catch{/* Original remains available if a thumbnail cannot be read. */}
 }
 const result=await storage.get(row.hash,false,row.object_size);
 const digest=createHash('sha256');
 if(row.seller_store_id)digest.update('eshop:seller-media:v1:'+row.seller_store_id+':');
 if(digest.update(result).digest('hex')!==row.hash)throw fail();
 return result;
}
