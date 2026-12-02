// Browser/Node adapter: direct Supabase Auth calls, no passwords or tokens persisted by this module.
// The UI must keep tokens in memory or implement an audited session strategy. No service-role key.
export function createAuthClient({url,key,fetcher=fetch}){
 const u=new URL(url);
 if((u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))||u.pathname!=='/'||u.username||u.password||u.search||u.hash)throw Error('Invalid Auth origin');
 if(!key?.startsWith('sb_publishable_'))throw Error('Publishable key required');
 async function request(path,body,token){
  const headers={apikey:key,'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const r=await fetcher(u.origin+'/auth/v1'+path,{method:'POST',headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Object.assign(Error('Authentication request failed'),{status:r.status});
  return r.status===204||r.headers.get('content-length')==='0'?null:await r.json();
 }
 function credentials(email,password){
  if(typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password.length<1||password.length>256)throw Error('Invalid credentials');
  return {email:email.trim(),password};
 }
 return {
  async signUp(email,password){const c=credentials(email,password);if(password.length<12)throw Error('Use at least 12 characters');await request('/signup',c);return {confirmationRequired:true};},
  signIn(email,password){return request('/token?grant_type=password',credentials(email,password));},
  refresh(refreshToken){if(typeof refreshToken!=='string'||!refreshToken||refreshToken.length>8192)throw Error('Invalid refresh token');return request('/token?grant_type=refresh_token',{refresh_token:refreshToken});},
  signOut(accessToken){if(!accessToken)throw Error('Access token required');return request('/logout?scope=local',undefined,accessToken);},
  async recover(email){if(typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email))throw Error('Invalid email');await request('/recover',{email});return {requested:true};}
 };
}
