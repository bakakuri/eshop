import {createHash} from 'node:crypto';
import {actorTxn} from './purchase-chats.mjs';

const error=(status,code)=>Object.assign(Error(code),{status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const event=v=>{
 const s=typeof v==='string'?v:Number.isSafeInteger(v)?String(v):'';
 return /^[1-9]\d{0,18}$/.test(s)&&BigInt(s)<=9007199254740991n?s:null;
};
const statuses={unauthorized:401,forbidden:403,invalid:400,not_found:404,conflict:409};
export async function demoOrderNotices(pool,user,query,body=null,{providerScope=null}={}){
 if(!uuid(user?.id))throw error(401,'demo_notice_unauthorized');
 const view=query.get('view')||'notices';let kind=view,data={};
 if(!['notices','summary','queue'].includes(view))throw error(400,'demo_notice_invalid');
 if(body!==null){
  if([...query.keys()].length||!body||typeof body!=='object'||Array.isArray(body))throw error(400,'demo_notice_invalid');
  kind=body.action;
  const field=kind==='read'?'eventId':kind==='read_all'?'seenThrough':'';
  if(!field||Object.keys(body).length!==2||!event(body[field]))throw error(400,'demo_notice_invalid');
  data={[field]:event(body[field])};
 }
 const bucket=createHash('sha256').update('eshop-demo-notices:'+user.id).digest('hex');
 if(!(await pool.query(`INSERT INTO shop.public_auth_rate_limits(bucket,window_start,attempts)
   VALUES($1,to_timestamp(floor(extract(epoch from statement_timestamp())/60)*60),1)
   ON CONFLICT(bucket,window_start) DO UPDATE SET attempts=shop.public_auth_rate_limits.attempts+1
   WHERE shop.public_auth_rate_limits.attempts<60 RETURNING attempts`,[bucket])).rowCount)throw error(429,'try_again_later');
 return actorTxn(pool,user.id,async c=>{
  await c.query("SELECT set_config('eshop.storefront_actor',$1,true),set_config('lock_timeout','3000',true)",[user.id]);
  if(body===null&&(providerScope==='stripe'||!providerScope)&&
    (await c.query("SELECT to_regprocedure('shop.stripe_pickup_remind()') IS NOT NULL AS enabled")).rows[0]?.enabled)
    await c.query('SELECT shop.stripe_pickup_remind()');
  const load=async(action,input={})=>{
   const r=(await c.query('SELECT shop.demo_order_notices($1,$2::jsonb) AS result',[action,JSON.stringify(input)])).rows[0]?.result;
   if(r?.error)throw error(Object.hasOwn(statuses,r.error)?statuses[r.error]:409,'demo_notice_'+r.error);
   if(!r||r.mode!=='demo')throw error(503,'demo_notice_unavailable');
   return r;
  };
  if(!providerScope)return load(kind,data);
  if(kind==='queue'&&!user.founder)throw error(403,'demo_notice_forbidden');
  if(['read','read_all'].includes(kind)&&(providerScope==='off'||kind==='read_all'))throw error(409,'demo_notice_conflict');
  if(providerScope==='off')return kind==='queue'?{mode:'demo',queue:[],counts:{}}:{mode:'demo',notices:[],unreadReplies:0,unreadPayments:0,seenThrough:null};
  const source=await load(kind==='queue'?'queue':'notices');
  const records=kind==='queue'?source.queue:source.notices;
  const {rows}=records.length?await c.query(`SELECT x.id,x.role,shop.stripe_order_aftercare(x.id,x.role) IS NOT NULL AS stripe
    FROM unnest($1::uuid[],$2::text[]) x(id,role)`,[records.map(x=>x.orderId),records.map(x=>kind==='queue'?'admin':x.role)]):{rows:[]};
  const matches=new Set(rows.filter(x=>x.stripe===(providerScope==='stripe')).map(x=>x.id+':'+x.role));
  const result=records.filter(x=>matches.has(x.orderId+':'+(kind==='queue'?'admin':x.role)));
  if(kind==='read'){
   if(!result.some(x=>String(x.eventId)===data.eventId))throw error(404,'demo_notice_not_found');
   return load(kind,data);
  }
  if(kind==='queue'){
   const counts={};for(const x of result)counts[x.kind]=(counts[x.kind]||0)+1;
   return {mode:'demo',queue:result,counts};
  }
  return {mode:'demo',notices:kind==='summary'?[]:result,unreadReplies:result.filter(x=>x.kind==='message'&&!x.read).length,
   unreadPayments:result.filter(x=>x.kind==='payment_paid'&&!x.read).length,seenThrough:null};

 });
}
