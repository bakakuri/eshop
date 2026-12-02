import {randomBytes,randomUUID,scrypt,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt);
const hashToken=t=>createHash('sha256').update(t).digest('hex');
const options={N:32768,r:8,p:1,maxmem:64*1024*1024};
const salt=()=>randomBytes(16).toString('hex');
async function hashPassword(password,s=salt()){
 const key=await derive(password,s,64,options);
 return s+':'+key.toString('hex');
}
async function matchPassword(password,stored){
 const [s,h]=stored.split(':');
 const result=Buffer.from((await hashPassword(password,s)).split(':')[1],'hex');
 return timingSafeEqual(result,Buffer.from(h,'hex'));
}
const fail=(status,message)=>Object.assign(Error(message),{status});
function credentials(body){
 const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
 const password=body.password;
 if(email.length>254||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password.length<1||password.length>256)throw fail(400,'invalid_credentials');
 return {email,password};
}
export function localAuth(pool,{publicCloud=false}={}){
 const founder=u=>publicCloud&&u?.is_founder===true&&u.role==='admin';
 const account=u=>({id:u.id,email:u.email,name:u.name,role:publicCloud?'customer':u.role,...(founder(u)?{founder:true}:staff(u)?{assignedRole:u.role}:{})});
 const founderHash=t=>hashToken('eshop-public-founder-v1:'+t);
 const staff=u=>publicCloud&&['catalog_manager','order_manager'].includes(u?.role);
 // Scope founder visibility to this query transaction, including under Supavisor.
 const sessionQuery=async(sql,params)=>{
  if(!publicCloud)return pool.query(sql,params);
  const c=await pool.connect();
  try{
   await c.query('BEGIN');
   await c.query("SELECT set_config('eshop.public_founder_v1','on',true)");
   const result=await c.query(sql,params);
   await c.query('COMMIT');
   return result;
  }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
 };
 let attempts=[],active=0;
 const limit=async fn=>{
  attempts=attempts.filter(t=>Date.now()-t<60000);
  if(attempts.length>=30||active>=2)throw fail(429,'try_again_later');
  attempts.push(Date.now());active++;
  try{return await fn();}finally{active--;}
 };
 return {
  async register(body){return limit(async()=>{
   const {email,password}=credentials(body);
   const name=typeof body.name==='string'?body.name.trim():'';
   if(name.length<1||name.length>100||password.length<12)throw fail(400,'invalid_registration');
   try{await pool.query('INSERT INTO shop.local_users(id,email,display_name,password_hash) VALUES($1,$2,$3,$4)',[randomUUID(),email,name,await hashPassword(password)]);}
   catch(e){if(e.code==='23505')throw fail(409,'registration_failed');throw e;}
  });},
  async login(body){return limit(async()=>{
   const {email,password}=credentials(body);
   const {rows:[u]}=await sessionQuery('SELECT id,email,display_name AS name,password_hash,role,blocked'+(publicCloud?',is_founder':'')+' FROM shop.local_users WHERE email=$1',[email]);
   const valid=await matchPassword(password,u?.password_hash||'00000000000000000000000000000000:'+('00'.repeat(64)));
   if(!u||!valid||u.blocked||(publicCloud&&u.role!=='customer'&&!founder(u)&&!staff(u)))throw fail(401,'invalid_credentials');
   const token=randomBytes(32).toString('hex');
   await pool.query('DELETE FROM shop.local_sessions WHERE expires_at<=now()');
   await pool.query("INSERT INTO shop.local_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '24 hours')",[(founder(u)||staff(u))?founderHash(token):hashToken(token),u.id]);
   return {token,user:account(u)};
  });},
  async verifyFounderPassword(user,password){
   if(!publicCloud||user?.founder!==true||typeof password!=='string'||password.length<1||password.length>256)return false;
   return limit(async()=>{
    const {rows:[row]}=await sessionQuery("SELECT password_hash FROM shop.local_users WHERE id=$1 AND is_founder AND role='admin' AND NOT blocked",[user.id]);
    return !!row&&await matchPassword(password,row.password_hash);
   });
  },
  async me(token){
   if(!/^[a-f0-9]{64}$/.test(token||''))return null;
   const common=' FROM shop.local_sessions s JOIN shop.local_users u ON u.id=s.user_id WHERE s.expires_at>now() AND NOT u.blocked AND ';
   const {rows:[u]}=publicCloud
    ?await sessionQuery('SELECT u.id,u.email,u.display_name AS name,u.role,u.is_founder'+common+"((s.token_hash=$1 AND u.role='customer') OR (s.token_hash=$2 AND ((u.role='admin' AND u.is_founder) OR u.role IN ('catalog_manager','order_manager'))))",[hashToken(token),founderHash(token)])
    :await pool.query('SELECT u.id,u.email,u.display_name AS name,u.role'+common+'s.token_hash=$1',[hashToken(token)]);
   return u?account(u):null;
  },
  async logout(token){
   if(!/^[a-f0-9]{64}$/.test(token||''))return;
   if(publicCloud)await sessionQuery("DELETE FROM shop.local_sessions s USING shop.local_users u WHERE s.user_id=u.id AND ((s.token_hash=$1 AND u.role='customer') OR (s.token_hash=$2 AND ((u.role='admin' AND u.is_founder) OR u.role IN ('catalog_manager','order_manager'))))",[hashToken(token),founderHash(token)]);
   else await pool.query('DELETE FROM shop.local_sessions WHERE token_hash=$1',[hashToken(token)]);
  }
 };
}
