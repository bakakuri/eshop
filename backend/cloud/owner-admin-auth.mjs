import {createHash,randomBytes} from 'node:crypto';
export const ownerCookie='__Host-eshop-owner-admin';
const h=(s)=>createHash('sha256').update(s).digest('hex');
const owner=(u)=>u?.founder===true&&typeof u.id==='string';
const tokenOK=t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
const fail=(status,message)=>Object.assign(new Error(message),{status});
export function ownerAdminAuth({pool}){
 async function scoped(sql,params){
  const c=await pool.connect();
  try{
   await c.query('BEGIN');
   await c.query("SELECT set_config('eshop.elevation_actor',$1,true),set_config('eshop.elevation_login',$2,true)",params.slice(0,2));
   const result=await c.query(sql,params);
   await c.query('COMMIT');
   return result;
  }catch(error){try{await c.query('ROLLBACK');}catch{}throw error;}finally{c.release();}
 }
 return {
  cookie(session,seconds=900){return ownerCookie+'='+session+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+seconds;},
  async unlock(user,publicToken){
   if(!owner(user)||!tokenOK(publicToken))throw fail(403,'founder_required');
   const token=randomBytes(32).toString('hex');
   await scoped("INSERT INTO shop.owner_admin_sessions(user_id,sign_in_hash,elevation_hash,expires_at) VALUES($1,$2,$3,now()+interval '15 minutes') ON CONFLICT(user_id,sign_in_hash) DO UPDATE SET elevation_hash=EXCLUDED.elevation_hash,expires_at=EXCLUDED.expires_at",[user.id,h(publicToken),h(token)]);
   return token;
  },
  async valid(user,publicToken,token){
   if(!owner(user)||!tokenOK(publicToken)||!tokenOK(token))return false;
   const {rowCount}=await scoped('SELECT 1 FROM shop.owner_admin_sessions WHERE user_id=$1 AND sign_in_hash=$2 AND elevation_hash=$3 AND expires_at>now()',[user.id,h(publicToken),h(token)]);
   return rowCount===1;
  },
  async lock(user,publicToken){
   if(!owner(user)||!tokenOK(publicToken))return;
   await scoped('DELETE FROM shop.owner_admin_sessions WHERE user_id=$1 AND sign_in_hash=$2',[user.id,h(publicToken)]);
  }
 };
}
