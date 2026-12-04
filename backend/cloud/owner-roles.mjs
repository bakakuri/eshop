const permitted=new Set(['customer','catalog_manager','order_manager']);
const uuid=id=>typeof id==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);
const fail=(status,message)=>Object.assign(new Error(message),{status});
export async function assignOwnerRole(pool,actor,data){
 const id=data?.id, role=data?.role;
 if(!uuid(actor)||!uuid(id)||id===actor||!permitted.has(role))throw fail(400,'invalid_role_assignment');
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  const self=await c.query("SELECT 1 FROM shop.local_users WHERE id=$1 AND is_founder AND role='admin' AND NOT blocked FOR SHARE",[actor]);
  if(!self.rowCount)throw fail(403,'founder_required');
  await c.query("SELECT set_config('eshop.admin_history_actor',$1,true)",[actor]);
  const change=await c.query("UPDATE shop.local_users SET role=$2 WHERE id=$1 AND NOT is_founder AND role IN ('customer','catalog_manager','order_manager') RETURNING id",[id,role]);
  if(!change.rowCount)throw fail(404,'assignable_account_not_found');
  await c.query('DELETE FROM shop.local_sessions WHERE user_id=$1',[id]);
  await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actor,'user.assign-role:'+role,id]);
  await c.query('COMMIT');
 }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
}
