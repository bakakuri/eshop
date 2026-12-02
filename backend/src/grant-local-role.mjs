import {createPool} from './db.mjs';
const [email,role='admin']=process.argv.slice(2);
if(!email||!['admin','catalog_manager','order_manager','customer'].includes(role)){console.error('Usage: grant-local-role.mjs EMAIL ROLE');process.exit(1);}
const p=createPool(),c=await p.connect();
try{
 await c.query('BEGIN');
 const r=await c.query('UPDATE shop.local_users SET role=$2 WHERE email=$1 RETURNING id,email,role',[email.trim().toLowerCase(),role]);
 if(!r.rowCount)throw Error('Register the local account first');
 await c.query('DELETE FROM shop.local_sessions WHERE user_id=$1',[r.rows[0].id]);
 await c.query('COMMIT');console.log('Role updated: '+r.rows[0].email+' → '+role+'. Sign in again.');
}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();await p.end();}
