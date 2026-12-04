import {reviewSeller} from '../src/local-marketplace.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const statuses=['pending','approved','rejected','suspended'];
const projection=`s.id,s.name,s.description,s.status,s.commission_bps,s.created_at,s.updated_at,CASE WHEN s.status='rejected' THEN d.rejection_reason END AS rejection_reason,u.display_name AS applicant_name,u.email,u.created_at AS applicant_created_at`;
const source='shop.seller_stores s JOIN shop.local_users u ON u.id=s.owner_id LEFT JOIN shop.store_application_decisions d ON d.store_id=s.id';
const visible=row=>({...row,application_verification:row.status,email_verification:'not_configured'});
const limitInt=(value,defaultValue,max)=>{
 if(value===null)return defaultValue;
 if(typeof value!=='string'||!/^\d{1,5}$/.test(value)||Number(value)>max)throw fail(400,'invalid_seller_filter');
 return Number(value);
};
export function founderStoreInbox(pool){
 async function run(actor,operation,mutating=false){
  const c=await pool.connect();try{
   await c.query('BEGIN');
   // Mutations share the existing checkout/admin lock; read-only queue loads never acquire it.
   if(mutating)await c.query('SELECT pg_advisory_xact_lock(406000)');
   const allowed=await c.query("SELECT 1 FROM shop.local_users WHERE id=$1 AND role='admin' AND is_founder AND NOT blocked"+(mutating?' FOR SHARE':''),[actor]);
   if(!allowed.rowCount)throw fail(403,'founder_required');
   await c.query("SELECT set_config('eshop.application_founder',$1,true)",[actor]);
   const result=await operation(c);await c.query('COMMIT');return result;
  }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
 }
 async function counts(c){
  const {rows:[result]}=await c.query("SELECT count(*)::int AS all,count(*) FILTER (WHERE status='pending')::int AS pending,count(*) FILTER (WHERE status='approved')::int AS approved,count(*) FILTER (WHERE status='rejected')::int AS rejected,count(*) FILTER (WHERE status='suspended')::int AS suspended FROM shop.seller_stores");
  return result;
 }
 return {
  list(actor,query){return run(actor,async c=>{
   const status=query.get('status')||'all';
   if(!['all',...statuses].includes(status))throw fail(400,'invalid_seller_filter');
   const limit=limitInt(query.get('limit'),50,100),offset=limitInt(query.get('offset'),0,10000);
   if(limit<1)throw fail(400,'invalid_seller_filter');
   // Keep count and result in one snapshot so pagination cannot contradict a concurrent approval.
   const {rows:[result]}=await c.query("WITH selected AS (SELECT "+projection+" FROM "+source+" WHERE ($1='all' OR s.status=$1) ORDER BY s.created_at DESC,s.id LIMIT $2 OFFSET $3) SELECT coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC,a.id) FROM selected a),'[]'::jsonb) AS applications,count(*)::int AS all,count(*) FILTER (WHERE status='pending')::int AS pending,count(*) FILTER (WHERE status='approved')::int AS approved,count(*) FILTER (WHERE status='rejected')::int AS rejected,count(*) FILTER (WHERE status='suspended')::int AS suspended FROM shop.seller_stores",[status,limit,offset]);
   const {applications,...summary}=result;
   return {applications:applications.map(visible),counts:summary,total:summary[status],limit,offset};
  });},
  review(actor,body){return run(actor,async c=>{
   const {id,status,commissionBps,rejectionReason}=body;
   if(Object.keys(body).some(k=>!['userId','id','status','commissionBps','rejectionReason'].includes(k))||typeof id!=='string'||!uuid.test(id)||!['approved','rejected','suspended'].includes(status))throw fail(400,'invalid_seller_review');
   if(commissionBps!==undefined&&(!Number.isInteger(commissionBps)||commissionBps<0||commissionBps>10000))throw fail(400,'invalid_seller_review');
   if(rejectionReason!==undefined&&(status!=='rejected'||typeof rejectionReason!=='string'||[...rejectionReason].length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(rejectionReason)))throw fail(400,'invalid_seller_review');
   const reason=rejectionReason?.trim().normalize('NFC')||'';
   const {rows:[before]}=await c.query('SELECT s.status,s.commission_bps,d.rejection_reason FROM shop.seller_stores s LEFT JOIN shop.store_application_decisions d ON d.store_id=s.id WHERE s.id=$1',[id]);
   if(!before)throw fail(404,'seller_not_found');
   if(status==='rejected'&&!reason)throw fail(400,'application_rejection_reason_required');
   if(status==='rejected'&&before.status==='rejected'&&before.rejection_reason!==reason)throw fail(409,'application_already_rejected');
   // Omitting commission explicitly preserves the current rate. Repeated exact outcomes are idempotent.
   const commission=status==='approved'&&commissionBps!==undefined?commissionBps:before.commission_bps;
   if(before.status!==status||before.commission_bps!==commission){
    await reviewSeller(c,{id,status,commissionBps:commission});
    if(status==='rejected')await c.query('INSERT INTO shop.store_application_decisions(store_id,rejection_reason) VALUES($1,$2)',[id,reason]);
    await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actor,'seller.review',id]);
   }
   const {rows:[application]}=await c.query('SELECT '+projection+' FROM '+source+' WHERE s.id=$1',[id]);
   return {application:visible(application),counts:await counts(c)};
  },true);}
 };
}
