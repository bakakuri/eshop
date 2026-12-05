const classify=error=>{
 const code=error?.code||error?.message;
 return code==='stripe_permission_denied'?'permission_denied':
  ['stripe_session_mismatch','stripe_refund_mismatch','stripe_dispute_mismatch','stripe_session_not_bound',
   'stripe_refund_id_invalid','stripe_list_invalid','stripe_snapshot_invalid'].includes(code)?'mismatch':'provider_error';
};
function key(kind,row){return kind==='refund'?row.jobId:row.orderId;}
export function createStripeReconciler({provider,providerPool,now=()=>Date.now()}){
 if(provider?.mode!=='sandbox'||!providerPool)throw Error('Stripe reconciliation is sandbox-only at this stage');
 const result=async(text,values)=>(await providerPool.query(text,values)).rows[0]?.result;
 const finish=(kind,row,outcome)=>result('SELECT shop.stripe_finish_reconcile($1,$2,$3,$4) AS result',
  [kind,key(kind,row),row.lease,outcome]);
 async function reconcile(kind,row){
  if(kind==='checkout'){
   let sessionId=row.sessionId;
   if(!sessionId){
    const maybe=await provider.findCheckout(row);
    if(!maybe)return now()>Date.parse(row.expiresAt)+5*60e3?'not_visible':'checked';
    sessionId=maybe.sessionId;
    if(await result('SELECT shop.stripe_bind_session($1,$2,$3,$4) AS result',[row.orderId,row.attemptId,sessionId,new Date(maybe.expiresAt).toISOString()])!==true)
     return 'mismatch';
   }
   const s=await provider.status(row,sessionId);
   if(s.state==='pending')return 'checked';
   const local=await result('SELECT shop.stripe_apply_provider_result($1,$2,$3,$4,$5,NULL) AS result',
    [row.orderId,row.attemptId,sessionId,s.state,s.paymentIntentId??null]);
   return local?.state===s.state?'checked':'mismatch';
  }
  if(kind==='refund'){
   const r=row.providerId?await provider.readRefund(row,row.providerId):await provider.findRefund(row);
   // The worker never issues money-moving requests or guesses a status.
   if(!r)return now()>Date.parse(row.createdAt)+6*60e3?'not_visible':'checked';
   const local=await result('SELECT shop.stripe_apply_refund($1,$2,$3,$4,$5,$6) AS result',
    [row.jobId,r.providerId,r.status,r.paymentIntentId,r.amountMinor,r.currency]);
   return local?.state===r.status?'checked':'mismatch';
  }
  let outcome='checked';
  for(const d of await provider.listDisputes(row.paymentIntentId)){
   const local=await result('SELECT shop.stripe_sync_card_dispute($1,$2,$3) AS result',[d.disputeId,d.paymentIntentId,d.status]);
   if(local?.state!==d.status)outcome='mismatch';
  }
  return outcome;
 }
 async function once({limit=3}={}){
  if(!Number.isInteger(limit)||limit<1||limit>5)throw Error('Invalid reconciliation batch size.');
  const summary={checked:0,not_visible:0,provider_error:0,mismatch:0,permission_denied:0,lease_lost:0};
  for(const kind of ['checkout','refund','dispute']){
   const {rows}=await providerPool.query('SELECT shop.stripe_claim_reconcile($1,$2,$3) AS result',[kind,provider.mode,limit]);
   // Cap total lease exposure: tasks in each batch run in parallel, and each
   // Stripe request already has a short bounded timeout.
   await Promise.all(rows.map(async({result:row})=>{
    let outcome;try{outcome=await reconcile(kind,row);}catch(e){outcome=classify(e);}
    if(await finish(kind,row,outcome)===true)summary[outcome]++;
    else summary.lease_lost++;
   }));
  }
  return summary;
 }
 return {once};
}
