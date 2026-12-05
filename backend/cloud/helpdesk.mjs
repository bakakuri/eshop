import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validId=v=>typeof v==='string'&&uuid.test(v);
const text=(value,n)=>{
 if(typeof value!=='string')throw fail(400,'invalid_support_text');
 const str=value.trim();
 if(!str||[...str].length>n||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(str))throw fail(400,'invalid_support_text');
 return str;
};
const fields=`id,subject,status,created_at AS "createdAt",updated_at AS "updatedAt",to_jsonb(t)->>'order_id' AS "orderId"`;
const idFilter=scope=>scope==='founder'?'':' AND owner_id=$2';
export function helpdesk(pool,scope){
 const founder=scope==='founder',archived=founder?'founder_archived':'customer_archived',read=founder?'founder_read':'customer_read';
 const counterparty=founder?'customer':'founder';
 async function scopeTx(actor,fn,mutating=false){
  const c=await pool.connect();try{
   await c.query('BEGIN');
   if(founder){
    if(!(await c.query("SELECT 1 FROM shop.local_users WHERE id=$1 AND role='admin' AND is_founder AND NOT blocked"+(mutating?' FOR SHARE':''),[actor])).rowCount)throw fail(403,'founder_required');
   }else{
    await c.query("SELECT set_config('eshop.support_actor',$1,true),set_config('eshop.profile_actor',$1,true)",[actor]);
    if(!(await c.query('SELECT 1 FROM shop.local_users WHERE id=$1 AND NOT blocked'+(mutating?' FOR SHARE':''),[actor])).rowCount)throw fail(403,'forbidden');
    if(mutating)await c.query("SELECT pg_advisory_xact_lock(hashtextextended('support-desk:'||$1::text,0))",[actor]);
   }
   const result=await fn(c);await c.query('COMMIT');return result;
  }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
 }
 async function ticket(c,actor,id,lock=false){
  if(!validId(id))throw fail(400,'invalid_support_ticket');
  const {rows:[row]}=await c.query('SELECT '+fields+','+archived+' AS archived FROM shop.support_tickets t WHERE id=$1'+idFilter(scope)+(lock?' FOR UPDATE':''),founder?[id]:[id,actor]);
  if(!row)throw fail(404,'support_ticket_missing');
  return row;
 }
 async function conversation(c,actor,id){
  const row=await ticket(c,actor,id);
  const {rows}=await c.query('SELECT id::text,author,body,created_at AS "createdAt" FROM shop.support_messages WHERE ticket_id=$1 ORDER BY id DESC LIMIT 200',[id]);
  return {ticket:row,messages:rows.reverse()};
 }
 async function list(c,actor,isArchived){
  const args=founder?[isArchived,counterparty]:[isArchived,counterparty,actor];
  const {rows:tickets}=await c.query('SELECT '+fields+',EXISTS(SELECT 1 FROM shop.support_messages m WHERE m.ticket_id=t.id AND m.author=$2 AND m.id>t.'+read+') AS unread FROM shop.support_tickets t WHERE '+archived+'=$1'+(founder?'':' AND owner_id=$3')+' ORDER BY updated_at DESC,id LIMIT 100',args);
  const {rows:[n]}=await c.query('SELECT count(*)::int AS unread FROM shop.support_tickets t WHERE NOT '+archived+(founder?'':' AND owner_id=$2')+' AND EXISTS(SELECT 1 FROM shop.support_messages m WHERE m.ticket_id=t.id AND m.author=$1 AND m.id>t.'+read+')',founder?[counterparty]:[counterparty,actor]);
  return {tickets,unread:n.unread};
 }
 async function addMessage(c,id,message){
  const {rows:[lim]}=await c.query('SELECT count(*)::int AS total,count(*) FILTER (WHERE author=$2 AND created_at>=now()-interval \'1 minute\')::int AS recent FROM shop.support_messages WHERE ticket_id=$1',[id,scope]);
  if(lim.total>=200)throw fail(409,'support_thread_limit');
  if(lim.recent>=12)throw fail(429,'support_rate_limit');
  await c.query(founder?"INSERT INTO shop.support_messages(ticket_id,body,author) VALUES ($1,$2,'founder')":'INSERT INTO shop.support_messages(ticket_id,body) VALUES ($1,$2)',[id,message]);
 }
 return {get:(actor,{id,archive=false})=>scopeTx(actor,c=>id?conversation(c,actor,id):list(c,actor,archive)),
 async change(actor,b){return scopeTx(actor,async c=>{
   if(b.action==='create'){
    if(founder)throw fail(403,'forbidden');
    const subject=text(b.subject,120),message=text(b.message,2000);
    const {rows:[limit]}=await c.query("SELECT count(*) FILTER (WHERE status='open')::int AS opened,count(*) FILTER (WHERE created_at>=now()-interval '1 day')::int AS today FROM shop.support_tickets WHERE owner_id=$1",[actor]);
    if(limit.opened>=8||limit.today>=20)throw fail(429,'support_rate_limit');
    const id=randomUUID();
    if(Object.hasOwn(b,'orderId')){
     if(!validId(b.orderId))throw fail(400,'invalid_support_order');
     if(!(await c.query("SELECT to_regprocedure('shop.support_order_is_owned(uuid)') IS NOT NULL AS enabled")).rows[0]?.enabled)
      throw fail(503,'support_order_context_unavailable');
     if(!(await c.query('SELECT shop.support_order_is_owned($1) AS allowed',[b.orderId])).rows[0]?.allowed)
      throw fail(404,'support_order_missing');
     await c.query('INSERT INTO shop.support_tickets(id,owner_id,subject,order_id) VALUES ($1,$2,$3,$4)',[id,actor,subject,b.orderId]);
    }else await c.query('INSERT INTO shop.support_tickets(id,owner_id,subject) VALUES ($1,$2,$3)',[id,actor,subject]);
    await addMessage(c,id,message);
    return conversation(c,actor,id);
   }
   const {id}=b,row=await ticket(c,actor,id,true);
   const scoped=(sql,params)=>c.query(sql+' WHERE id=$1'+(founder?'':' AND owner_id=$'+(params.length+1)),founder?params:[...params,actor]);
   if(b.action==='reply'){
    if(row.status!=='open')throw fail(409,'support_ticket_closed');
    await addMessage(c,id,text(b.message,2000));
    await scoped('UPDATE shop.support_tickets SET updated_at=now()',[id]);
   }else if(b.action==='close'){
    if(row.status!=='closed')await scoped("UPDATE shop.support_tickets SET status='closed',updated_at=now()",[id]);
   }else if(b.action==='archive'){
    if(row.status!=='closed'||typeof b.archived!=='boolean')throw fail(409,'support_archive_requires_closed');
    await scoped('UPDATE shop.support_tickets SET '+archived+'=$2',[id,b.archived]);
   }else if(b.action==='read'){
    if(typeof b.through!=='string'||!/^\d{1,18}$/.test(b.through)||!(await c.query('SELECT 1 FROM shop.support_messages WHERE id=$1 AND ticket_id=$2',[b.through,id])).rowCount)throw fail(400,'invalid_support_receipt');
    await scoped('UPDATE shop.support_tickets SET '+read+'=greatest('+read+',$2)',[id,b.through]);
   }else throw fail(400,'invalid_support_action');
   return conversation(c,actor,id);
  },true);}
 };
}
