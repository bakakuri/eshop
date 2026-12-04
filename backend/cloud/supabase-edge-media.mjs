import {AsyncLocalStorage} from 'node:async_hooks';
const current=new AsyncLocalStorage();
const endpoint='https://vpkodmtdbosecblhyefr.supabase.co/functions/v1/easyshop-media';
const fail=()=>Object.assign(Error('media_storage_unavailable'),{status:503});
const pngSig=Buffer.from([137,80,78,71,13,10,26,10]);
const maxBytes=8*1024*1024;
const hashPattern=/^[a-f0-9]{64}$/;
export function isEasyShopProduction(env=process.env){
 return env.VERCEL==='1'&&env.VERCEL_ENV==='production'&&env.VERCEL_PROJECT_PRODUCTION_URL==='eshop-five-puce.vercel.app';
}
export function withVercelMediaRequest(req,callback,env=process.env){
 // Vercel Vercel Functions inject this reserved, signed request-context header.
 // The remote service still checks the signature and the exact production project.
 const token=isEasyShopProduction(env)?req.headers['x-vercel-oidc-token']:null;
 return current.run(typeof token==='string'&&/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/.test(token)&&token.length<8192?token:null,callback);
}
export function hasVercelMediaRequest(){return !!current.getStore();}
export function supabaseEdgeMediaAdapter(env,transport=fetch){
 if(!isEasyShopProduction(env)||!hasVercelMediaRequest())return null;
 const writing=env.ESHOP_MEDIA_STORAGE_WRITE!=='0';
 async function send(query,bytes){
  const token=current.getStore();
  if(!token)throw fail();
  try{return await transport(endpoint+'?'+query,{method:bytes?'POST':'GET',headers:{
    authorization:'Bearer '+token,...(bytes?{'content-type':'image/png'}:{})},
    ...(bytes?{body:bytes}:{}),redirect:'error',signal:AbortSignal.timeout(8000),cache:'no-store'});
  }catch{throw fail();}
 }
 function query(hash,thumb){
  if(typeof hash!=='string'||!hashPattern.test(hash))throw fail();
  return 'key='+hash+(thumb?'.360':'')+'.png';
 }
 return {provider:'supabase-edge',writing,
  async canWrite(){
   if(!writing)return false;
   try{const r=await send('health=1');await r.body?.cancel();return r.status===204;}catch{return false;}
  },
  async put(hash,thumb,bytes){
   if(!writing||!Buffer.isBuffer(bytes)||bytes.length<33||bytes.length>maxBytes)throw fail();
   const r=await send(query(hash,thumb),bytes);await r.body?.cancel();
   if(r.status===204)return;
   if(r.status!==409||!(await this.get(hash,thumb,bytes.length)).equals(bytes))throw fail();
  },
  async get(hash,thumb,size){
   if(!Number.isSafeInteger(size)||size<=0||size>maxBytes)throw fail();
   const r=await send(query(hash,thumb));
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
