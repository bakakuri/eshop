const fail=(status,message)=>Object.assign(Error(message),{status});
export async function profilePage(pool,user,body){
 if(body===null)return {profile:{displayName:user.name,email:user.email}};
 const displayName=typeof body.displayName==='string'?body.displayName.trim():'';
 if(!displayName||[...displayName].length>100||/[\u0000-\u001f\u007f]/u.test(displayName)||Object.keys(body).some(k=>!['userId','displayName'].includes(k)))throw fail(400,'invalid_profile');
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SELECT set_config('eshop.profile_actor',$1,true)",[user.id]);
  const {rows:[result]}=await c.query('UPDATE shop.local_users SET display_name=$2 WHERE id=$1 AND NOT blocked RETURNING display_name AS "displayName",email',[user.id,displayName]);
  if(!result)throw fail(403,'forbidden');
  await c.query('COMMIT');
  return {profile:result};
 }catch(error){try{await c.query('ROLLBACK');}catch{}throw error;}finally{c.release();}
}
