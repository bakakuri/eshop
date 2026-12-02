// Server-side verification via the official Supabase Auth user endpoint.
// Never decode an unverified JWT or trust user_metadata for roles.
export function createAuth({url,key,fetcher=fetch}={}){
 if(!url||!key)throw Error('SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY required');
 const endpoint=new URL(url);
 if(endpoint.protocol!=='https:'&&!(endpoint.protocol==='http:'&&['127.0.0.1','localhost'].includes(endpoint.hostname)))throw Error('HTTPS required');
 if(endpoint.username||endpoint.password||endpoint.search||endpoint.hash||endpoint.pathname!=='/')throw Error('Invalid Supabase origin');
 if(!key.startsWith('sb_publishable_'))throw Error('Use a modern publishable key, not service credentials');
 const base=endpoint.origin+'/auth/v1';
 async function call(path,{method='GET',body,token}={}){
  const headers={apikey:key,'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const r=await fetcher(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!r.ok) return {ok:false,status:r.status};
  return {ok:true,status:r.status,data:r.status===204?null:await r.json()};
 }
 return {
  async verify(token){
   if(typeof token!=='string'||token.length>8192||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(token))return null;
   const r=await call('/user',{token});
   if(!r.ok){if([400,401,403].includes(r.status))return null;throw Error('Auth unavailable');}
   const u=r.data;
   if(!u?.id||!u.email_confirmed_at||u.is_anonymous===true)return null;
   return {id:u.id,email:u.email};
  }
 };
}
