const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const fail=(code,status)=>Object.assign(Error(code),{status});
const payStates=new Set(['queued','pending','requires_action','succeeded','failed','canceled']);
function result(r){
 if(!r)throw fail('stripe_aftercare_unavailable',503);
 if(r.error)throw fail('stripe_aftercare_'+r.error,({forbidden:403,invalid:400,not_found:404,conflict:409,provider_mismatch:409})[r.error]||409);
 return r;
}
export function createStripeAftercare({provider,providerPool}) {
 const call=async (sql,values)=>result((await providerPool.query(sql,values)).rows[0]?.result);
 const store=(job,p)=>call('SELECT shop.stripe_apply_refund($1,$2,$3,$4,$5,$6) AS result',
  [job.jobId,p.providerId,p.status,p.paymentIntentId,p.amountMinor,p.currency]);
 async function approve(user,body){
  if(user?.founder!==true)throw fail('founder_required',403);
  const kind=body.action==='refund'?'return':body.action==='adjudicate_dispute'?'dispute':null;
  const returnId=kind==='return'?body.returnId:null,reason=typeof body.reason==='string'?body.reason.trim():'';
  const fields=kind==='return'?['id','returnId','reason','decision','action']:['id','reason','decision','action'];
  if(!kind||!uuid(body.id)||(kind==='return'&&!uuid(returnId))||reason.length<3||reason.length>500||
   Object.keys(body).some(k=>!fields.includes(k))||body.decision!==(kind==='return'?'approved':'full_refund'))throw fail('stripe_aftercare_invalid',400);
  const job=await call('SELECT shop.stripe_prepare_refund($1,$2,$3,$4,$5) AS result',[user.id,body.id,returnId,kind,reason]);
  if(!uuid(job.jobId)||!payStates.has(job.status))throw fail('stripe_aftercare_unavailable',503);
  if(['succeeded','failed','canceled'].includes(job.status))return {state:job.status};
  const verified=job.providerId?await provider.readRefund(job,job.providerId):await provider.startRefund(job);
  return store(job,verified);
 }
 async function event(raw,signature){
  const e=provider.authenticatedAftercareEvent(raw,signature);
  if(!e)return null;
  if(e.type==='dispute'){
   const d=await provider.readDispute(e.id);
   return call('SELECT shop.stripe_sync_card_dispute($1,$2,$3) AS result',[d.disputeId,d.paymentIntentId,d.status]);
  }
  const job=await call('SELECT shop.stripe_read_refund_job($1) AS result',[e.jobId]);
  return store(job,await provider.readRefund(job,e.id));
 }
 return {approve,event};
}
