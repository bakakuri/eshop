let encoder;

const sizes=new Map([['card-v1',256],['banner-v1',720]]);
const cache=new Map();
const inFlight=new Map();
let cachedBytes=0;
const budget=6_000_000;
const maxDistinctJobs=4;

export function isStorefrontRendition(name){return sizes.has(name);}

// Call only after the same visibility predicate used for an original has allowed it.
export async function storefrontMediaRendition(original,hash,name){
 const fallback={content:original,type:'image/png'};
 const limit=sizes.get(name);
 if(!limit||!Buffer.isBuffer(original)||original.length<33||original.length>12_000_000||
    original.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')return fallback;
 const width=original.readUInt32BE(16),height=original.readUInt32BE(20);
 if(!width||!height||width>3072||height>3072||width*height>8_000_000)return fallback;
 const key=hash+':'+name;
 if(cache.has(key)){
  const cached=cache.get(key);
  cache.delete(key);cache.set(key,cached);
  return cached||fallback;
 }
 if(inFlight.has(key))return (await inFlight.get(key))||fallback;
 // Limit expensive jobs on cold workers; a busy worker still serves the original.
 if(inFlight.size>=maxDistinctJobs)return fallback;
 const job=(async()=>{
  let result=null;
  try{
   const {default:sharp}=await (encoder??=import("sharp"));
   const content=await sharp(original,{limitInputPixels:8_000_000,failOn:'error'})
    .resize({width:limit,height:limit,fit:'inside',withoutEnlargement:true})
    .webp({quality:82,alphaQuality:100,effort:3}).toBuffer();
   if(content.length<original.length)result={content,type:'image/webp'};
  }catch{/* Leave the original available if the historical upload cannot be encoded. */}
  cachedBytes+=result?.content.length||0;
  cache.set(key,result);
  while(cachedBytes>budget||cache.size>140){
   const [old,value]=cache.entries().next().value;
   cachedBytes-=value?.content.length||0;cache.delete(old);
  }
  return result;
 })();
 inFlight.set(key,job);
 try{return (await job)||fallback;}finally{inFlight.delete(key);}
}
