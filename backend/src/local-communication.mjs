import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const id=v=>{if(!uuid(v))throw fail(400,'invalid_id');return v;};
const str=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max||v.includes('\0'))throw fail(400,'invalid_text');return v.trim();};
const cursor=v=>{if(typeof v!=='string'||!/^[1-9][0-9]{0,18}$/.test(v)||BigInt(v)>9223372036854775807n)throw fail(400,'invalid_cursor');return v;};
const allowed="(t.customer_id=$1 OR (t.kind='support' AND $2='admin') OR (t.kind='seller' AND EXISTS(SELECT 1 FROM shop.seller_stores s WHERE s.id=t.seller_id AND s.owner_id=$1)))";
async function thread(c,u,threadId,lock=false){
 const {rows:[t]}=await c.query('SELECT t.*,s.owner_id AS seller_owner,s.status AS seller_status,s.name AS seller_name FROM shop.communication_threads t LEFT JOIN shop.seller_stores s ON s.id=t.seller_id WHERE '+allowed+' AND t.id=$3'+(lock?' FOR UPDATE OF t':''),[u.id,u.role,id(threadId)]);
 if(!t)throw fail(404,'thread_not_found');return t;
}
async function report(c,u){
 const {rows:threads}=await c.query(`SELECT t.id,t.kind,t.subject,t.status,t.order_id,t.seller_id,s.name AS seller_name,t.created_at,
 COALESCE(r.archived,false) AS archived,
 (SELECT count(*)::int FROM shop.communication_messages m WHERE m.thread_id=t.id AND m.author_id<>$1 AND m.id>COALESCE(r.last_read,0)) AS unread,
 (SELECT max(m.created_at) FROM shop.communication_messages m WHERE m.thread_id=t.id) AS last_message
 FROM shop.communication_threads t LEFT JOIN shop.seller_stores s ON s.id=t.seller_id LEFT JOIN shop.communication_read_state r ON r.thread_id=t.id AND r.user_id=$1
 WHERE ${allowed} ORDER BY COALESCE((SELECT max(m.created_at) FROM shop.communication_messages m WHERE m.thread_id=t.id),t.created_at) DESC,t.id LIMIT 200`,[u.id,u.role]);
 const {rows:contexts}=await c.query(`SELECT DISTINCT o.id AS order_id,s.id AS seller_id,s.name AS seller_name
 FROM shop.seller_order_lines l JOIN shop.local_orders o ON o.id=l.order_id JOIN shop.seller_stores s ON s.id=l.seller_id
 WHERE (o.user_id=$1 OR s.owner_id=$1) AND s.status='approved' ORDER BY o.id,s.id LIMIT 200`,[u.id]);
 const {rows:notifications}=await c.query('SELECT id::text,kind,object_id,state,created_at,read_at,archived_at FROM shop.communication_notifications WHERE user_id=$1 AND archived_at IS NULL ORDER BY id DESC LIMIT 200',[u.id]);
 const {rows:archive}=await c.query('SELECT id::text,kind,object_id,state,created_at,read_at,archived_at FROM shop.communication_notifications WHERE user_id=$1 AND archived_at IS NOT NULL ORDER BY id DESC LIMIT 200',[u.id]);
 const unread=(await c.query('SELECT count(*)::int AS n FROM shop.communication_notifications WHERE user_id=$1 AND read_at IS NULL AND archived_at IS NULL',[u.id])).rows[0].n;
 return {threads,contexts,notifications,archive,unread};
}
async function messages(c,u,threadId,before){
 const t=await thread(c,u,threadId);
 const {rows}=await c.query(`SELECT m.id::text,m.body,m.created_at,(m.author_id=$1) AS mine,
 CASE WHEN m.author_id=t.customer_id THEN 'customer' WHEN t.kind='support' THEN 'admin' ELSE 'seller' END AS author
 FROM shop.communication_messages m JOIN shop.communication_threads t ON t.id=m.thread_id
 WHERE m.thread_id=$2 AND ($3::bigint IS NULL OR m.id<$3::bigint) ORDER BY m.id DESC LIMIT 101`,[u.id,t.id,before?cursor(before):null]);
 return {thread:{id:t.id,subject:t.subject,status:t.status,kind:t.kind,seller_name:t.seller_name},messages:rows.slice(0,100).reverse(),older:rows.length>100?rows[99].id:null};
}
async function send(c,u,t,body,request){
 const message=str(body,1500),requestId=id(request);
 const {rows:[old]}=await c.query('SELECT thread_id,body FROM shop.communication_messages WHERE author_id=$1 AND request_id=$2',[u.id,requestId]);
 if(old){if(old.thread_id!==t.id||old.body!==message)throw fail(409,'request_conflict');return;}
 if(t.status!=='open')throw fail(409,'thread_closed');
 if(t.kind==='seller'&&t.seller_status!=='approved')throw fail(403,'seller_unavailable');
 const {rows:[n]}=await c.query("SELECT count(*)::int AS n FROM shop.communication_messages WHERE author_id=$1 AND created_at>now()-interval '1 minute'",[u.id]);
 if(n.n>=30)throw fail(429,'message_rate_limit');
 await c.query('INSERT INTO shop.communication_messages(thread_id,author_id,request_id,body) VALUES($1,$2,$3,$4)',[t.id,u.id,requestId,message]);
}
export function localCommunication(pool){
 async function tx(actor,fn){
  const c=await pool.connect();try{
   await c.query('BEGIN');
   // Serialize actor requests without locking unrelated participants.
   const {rows:[u]}=await c.query('SELECT id,role,blocked FROM shop.local_users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
   if(!u||u.blocked)throw fail(403,'forbidden');
   const r=await fn(c,u);await c.query('COMMIT');return r;
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 return {
  get:(actor,query)=>tx(actor,(c,u)=>query.thread?messages(c,u,query.thread,query.before):report(c,u)),
  change:(actor,b)=>tx(actor,async(c,u)=>{
   let opened=null;
   if(b.action==='support_create'){
    const requestId=id(b.requestId),subject=str(b.subject,120);
    const {rows:[old]}=await c.query('SELECT thread_id FROM shop.communication_messages WHERE author_id=$1 AND request_id=$2',[u.id,requestId]);
    if(old){const t=await thread(c,u,old.thread_id,true);if(t.kind!=='support'||t.customer_id!==u.id||t.subject!==subject)throw fail(409,'request_conflict');await send(c,u,t,b.body,requestId);opened=t.id;}
    else{opened=randomUUID();await c.query("INSERT INTO shop.communication_threads(id,kind,customer_id,subject) VALUES($1,'support',$2,$3)",[opened,u.id,subject]);await send(c,u,await thread(c,u,opened,true),b.body,requestId);}
   }else if(b.action==='seller_open'){
    const orderId=id(b.orderId),sellerId=id(b.sellerId);
    const {rows:[ctx]}=await c.query("SELECT o.user_id,s.name FROM shop.local_orders o JOIN shop.seller_order_lines l ON l.order_id=o.id JOIN shop.seller_stores s ON s.id=l.seller_id WHERE o.id=$1 AND s.id=$2 AND s.status='approved' AND (o.user_id=$3 OR s.owner_id=$3) LIMIT 1",[orderId,sellerId,u.id]);
    if(!ctx)throw fail(404,'order_not_found');
    await c.query("INSERT INTO shop.communication_threads(id,kind,customer_id,seller_id,order_id,subject) VALUES($1,'seller',$2,$3,$4,$5) ON CONFLICT(order_id,seller_id) WHERE kind='seller' DO NOTHING",[randomUUID(),ctx.user_id,sellerId,orderId,'Order '+orderId]);
    opened=(await c.query("SELECT id FROM shop.communication_threads WHERE order_id=$1 AND seller_id=$2 AND kind='seller'",[orderId,sellerId])).rows[0].id;
   }else if(b.action==='send'){
    const t=await thread(c,u,b.threadId,true);await send(c,u,t,b.body,b.requestId);opened=t.id;
   }else if(b.action==='ticket_status'){
    const t=await thread(c,u,b.threadId,true);
    if(t.kind!=='support'||!['open','closed'].includes(b.status))throw fail(400,'invalid_status');
    await c.query('UPDATE shop.communication_threads SET status=$2 WHERE id=$1',[t.id,b.status]);opened=t.id;
   }else if(b.action==='thread_read'||b.action==='thread_archive'){
    const t=await thread(c,u,b.threadId);
    if(b.action==='thread_read'){
     // Use the last actually displayed message; don't mark concurrent arrivals as read.
     const last=cursor(b.lastRead);
     if(!(await c.query('SELECT 1 FROM shop.communication_messages WHERE thread_id=$1 AND id=$2',[t.id,last])).rowCount)throw fail(400,'invalid_cursor');
     await c.query('INSERT INTO shop.communication_read_state(user_id,thread_id,last_read) VALUES($1,$2,$3) ON CONFLICT(user_id,thread_id) DO UPDATE SET last_read=greatest(shop.communication_read_state.last_read,EXCLUDED.last_read)',[u.id,t.id,last]);
    }else{
     if(typeof b.archived!=='boolean')throw fail(400,'invalid_archive');
     await c.query('INSERT INTO shop.communication_read_state(user_id,thread_id,archived) VALUES($1,$2,$3) ON CONFLICT(user_id,thread_id) DO UPDATE SET archived=EXCLUDED.archived',[u.id,t.id,b.archived]);
    }
   }else if(b.action==='notification_read'||b.action==='notification_archive'){
    const notice=cursor(b.notificationId);if(typeof b.value!=='boolean')throw fail(400,'invalid_value');
    const column=b.action==='notification_read'?'read_at':'archived_at';
    if(!(await c.query('UPDATE shop.communication_notifications SET '+column+'=CASE WHEN $3 THEN COALESCE('+column+',now()) ELSE NULL END WHERE id=$1 AND user_id=$2',[notice,u.id,b.value])).rowCount)throw fail(404,'notification_not_found');
   }else if(b.action==='notifications_read_all'){
    await c.query('UPDATE shop.communication_notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL AND archived_at IS NULL',[u.id]);
   }else throw fail(400,'invalid_action');
   return {...await report(c,u),...(opened?{opened}: {})};
  })
 };
}
