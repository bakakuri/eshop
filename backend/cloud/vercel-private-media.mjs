import {get,put} from '@vercel/blob';

const fail=()=>Object.assign(Error('media_storage_unavailable'),{status:503});
const pngSig=Buffer.from([137,80,78,71,13,10,26,10]);
const maxBytes=8388608;
async function boundedBlob(result,size){
 if(!result||result.statusCode!==200||!result.stream||result.blob.contentType?.split(';')[0]!=='image/png'||result.blob.size!==size){
  await result?.stream?.cancel();throw fail();
 }
 const reader=result.stream.getReader(),pieces=[];let total=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>size){await reader.cancel();throw fail();}pieces.push(Buffer.from(value));}}
 catch{throw fail();}finally{reader.releaseLock();}
 const content=Buffer.concat(pieces,total);
 if(total!==size||!content.subarray(0,8).equals(pngSig))throw fail();
 return content;
}
export function vercelMediaObjectAdapter(env=process.env,sdk={get,put}){
 const token=env.BLOB_READ_WRITE_TOKEN||'';
 if(!/^vercel_blob_rw_[A-Za-z0-9_]+$/.test(token)||token.length>2048)throw fail();
 const writing=env.ESHOP_MEDIA_STORAGE_WRITE==='1';
 function pathname(hash,thumb){
  if(!/^[a-f0-9]{64}$/.test(hash))throw fail();
  return 'easyshop-catalog/v1/'+hash+(thumb?'.360':'')+'.png';
 }
 return {provider:'vercel',writing,
  async put(hash,thumb,bytes){
   if(!writing||!Buffer.isBuffer(bytes)||bytes.length<8||bytes.length>maxBytes)throw fail();
   const key=pathname(hash,thumb);
   try{
    await sdk.put(key,bytes,{access:'private',token,contentType:'image/png',addRandomSuffix:false,allowOverwrite:false,abortSignal:AbortSignal.timeout(6000)});
   }catch{
    // An earlier attempt may already have stored the identical object; never overwrite it.
    if(!(await this.get(hash,thumb,bytes.length)).equals(bytes))throw fail();
   }
  },
  async get(hash,thumb,size){
   if(!Number.isSafeInteger(size)||size<=0||size>maxBytes)throw fail();
   try{
    return await boundedBlob(await sdk.get(pathname(hash,thumb),{access:'private',token,abortSignal:AbortSignal.timeout(6000)}),size);
   }catch{throw fail();}
  }
 };
}
