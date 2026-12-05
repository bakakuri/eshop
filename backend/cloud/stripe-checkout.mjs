import {createHmac,timingSafeEqual} from 'node:crypto';

const host='https://api.stripe.com';
const idRx=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const sessionRx=/^cs_(test|live)_[A-Za-z0-9]{10,250}$/;
const eventRx=/^evt_[A-Za-z0-9]{8,250}$/;
const intentRx=/^pi_[A-Za-z0-9]{8,250}$/;
const refundRx=/^re_[A-Za-z0-9]{8,250}$/;
// Stripe Dispute objects use du_ in both sandbox and live mode.
const disputeRx=/^du_[A-Za-z0-9]{8,250}$/;
const refundStates=new Set(['succeeded','pending','requires_action','failed','canceled']);
const disputeStates=new Set(['warning_needs_response','warning_under_review','warning_closed','needs_response','under_review','won','lost','prevented']);

const configRx=/^pmc_[A-Za-z0-9]{8,250}$/;
const enabledEvents=new Set(['checkout.session.completed','checkout.session.expired','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed']);
const fail=(code,status=400)=>Object.assign(new Error(code),{code,status});
const sandboxKey=/^(?:sk|rk|rkcs)_test_[A-Za-z0-9_-]{12,500}$/;
const liveKey=/^(?:sk|rk)_live_[A-Za-z0-9_-]{12,500}$/;

export function stripeCheckoutConfig(env){
 const mode=env.ESHOP_STRIPE_MODE||'off';
 if (mode==='off') return null;
 if(!['sandbox','live'].includes(mode)) throw fail('stripe_config_invalid',503);
 const live=mode==='live', key=env.ESHOP_STRIPE_SECRET_KEY||'', webhookSecret=env.ESHOP_STRIPE_WEBHOOK_SECRET||'';
 if(!(live?liveKey:sandboxKey).test(key)||!/^whsec_[A-Za-z0-9_-]{12,500}$/.test(webhookSecret))throw fail('stripe_config_invalid',503);
 if(live&&(env.ESHOP_STRIPE_LIVE_APPROVED!=='yes'||env.VERCEL_ENV!=='production'))
  throw fail('stripe_live_not_enabled',503);
 if(!live&&env.VERCEL_ENV==='production')throw fail('stripe_sandbox_in_production',503);
 const paymentMethodConfiguration=env.ESHOP_STRIPE_PAYMENT_METHOD_CONFIGURATION||'';
 if((live||paymentMethodConfiguration)&&!configRx.test(paymentMethodConfiguration))throw fail('stripe_config_invalid',503);
 // Pin the reviewed Stripe account API behavior explicitly at configuration.
 const apiVersion=env.ESHOP_STRIPE_API_VERSION||'';
 if(!/^\d{4}-\d{2}-\d{2}(?:\.[a-z][a-z0-9_-]{1,28})?$/.test(apiVersion))throw fail('stripe_config_invalid',503);
 return Object.freeze({live,key,webhookSecret,paymentMethodConfiguration,apiVersion});
}

function publicOrigin(input,live){
 let u;
 try{u=new URL(input);}catch{throw fail('stripe_origin_invalid');}
 const loopback=!live&&u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname);
 if((u.protocol!=='https:'&&!loopback)||u.username||u.password||u.pathname!=='/'||u.search||u.hash)
  throw fail('stripe_origin_invalid');
 return u.origin;
}

function orderSnapshot(data){
 const {orderId,attemptId,amountMinor,currency}=data||{};
 if(!idRx.test(orderId||'')||!idRx.test(attemptId||'')||!Number.isSafeInteger(amountMinor)||amountMinor<1||amountMinor>99_999_999||
    !['GEL','EUR'].includes(currency))throw fail('stripe_quote_invalid');
 return {orderId,attemptId,amountMinor,currency};
}

function checkSession(session,cfg,snapshot){
 const match=typeof session?.id==='string'&&session.id.match(sessionRx);
 if(!match||session.object!=='checkout.session'||session.mode!=='payment'||session.livemode!==cfg.live||
    (match[1]==='live')!==cfg.live||session.amount_total!==snapshot.amountMinor||session.currency!==snapshot.currency.toLowerCase()||
    session.client_reference_id!==snapshot.orderId||session.metadata?.easyshop_attempt!==snapshot.attemptId||
    session.metadata?.easyshop_kind!=='checkout_v1')
  throw fail('stripe_session_mismatch',409);
 return session;
}
function sessionResult(s){
 if(s.status==='complete'&&s.payment_status==='paid'&&typeof s.payment_intent==='string'&&intentRx.test(s.payment_intent))
  return {state:'paid',sessionId:s.id,paymentIntentId:s.payment_intent};
 if(s.status==='expired'&&s.payment_status==='unpaid')return {state:'expired',sessionId:s.id};
 if(['open','complete'].includes(s.status)&&s.payment_status==='unpaid')return {state:'pending',sessionId:s.id};
 throw fail('stripe_session_inconclusive',409);
}

export function createStripeCheckout(env,{fetchImpl=fetch,now=()=>Date.now()}={}){
 const cfg=stripeCheckoutConfig(env);
 if(!cfg)return null;
 async function call(path,{form,idempotencyKey,endpoint='/v1/checkout/sessions'}={}){
  const headers={Authorization:'Bearer '+cfg.key,'Stripe-Version':cfg.apiVersion};
  if(idempotencyKey)headers['Idempotency-Key']=idempotencyKey;
  if(form)headers['Content-Type']='application/x-www-form-urlencoded';
  let response;
  try{
   response=await fetchImpl(host+endpoint+path,{method:form?'POST':'GET',headers,body:form,signal:AbortSignal.timeout(8000),redirect:'error'});
  }catch{throw fail('stripe_unreachable',502);}
  if(response.status===401||response.status===403)throw fail('stripe_permission_denied',502);
  if(!response.ok)throw fail('stripe_request_failed',502);
  try{return await response.json();}catch{throw fail('stripe_response_invalid',502);}
 }
 async function start(snapshot,{origin,expiresAt}={}){
  const data=orderSnapshot(snapshot), base=publicOrigin(origin,cfg.live);
  // Stripe needs >=30 minutes; leave a short clock/network margin. The
  // reservation must outlive the session and be reconciled before release.
  const exp=Date.parse(expiresAt), secs=Math.floor((exp-now())/1000);
  if(secs<31*60||secs>23*60*60||!Number.isFinite(secs))throw fail('stripe_hold_deadline_invalid',409);
  const form=new URLSearchParams({
   mode:'payment', client_reference_id:data.orderId,
   'metadata[easyshop_attempt]':data.attemptId,'metadata[easyshop_kind]':'checkout_v1',
   'payment_intent_data[metadata][easyshop_attempt]':data.attemptId,
   'payment_intent_data[metadata][easyshop_kind]':'checkout_v1',
   'line_items[0][price_data][currency]':data.currency.toLowerCase(),
   'line_items[0][price_data][unit_amount]':String(data.amountMinor),
   'line_items[0][price_data][product_data][name]':'EasyShop order',
   'line_items[0][quantity]':'1', expires_at:String(Math.floor(exp/1000)),
   success_url:base+'/#/stripe-return?order='+data.orderId,
   cancel_url:base+'/#/stripe-return?order='+data.orderId+'&cancelled=1',
  });
  if(cfg.paymentMethodConfiguration)form.set('payment_method_configuration',cfg.paymentMethodConfiguration);
  const s=checkSession(await call('',{form,idempotencyKey:'easyshop-checkout-v1-'+data.attemptId}),cfg,data);
  return redirect(s,exp);
 }
 function redirect(s,expiry){
  let u;try{u=new URL(s.url);}catch{throw fail('stripe_redirect_invalid',502);}
  if(u.origin!=='https://checkout.stripe.com'||u.username||u.password||!['/c/pay/'+s.id,'/g/pay/'+s.id].includes(u.pathname))
   throw fail('stripe_redirect_invalid',502);
  return {sessionId:s.id,url:u.href,expiresAt:expiry};
 }
 async function resume(snapshot,sessionId){
  const data=orderSnapshot(snapshot),match=typeof sessionId==='string'&&sessionId.match(sessionRx);
  if(!match||(match[1]==='live')!==cfg.live)throw fail('stripe_session_invalid');
  const s=checkSession(await call('/'+encodeURIComponent(sessionId)),cfg,data);
  if(s.id!==sessionId||s.status!=='open'||s.payment_status!=='unpaid')throw fail('stripe_checkout_closed',409);
  return redirect(s,Number(s.expires_at)*1000);
 }
 async function status(snapshot,sessionId){
  const data=orderSnapshot(snapshot),match=typeof sessionId==='string'&&sessionId.match(sessionRx);
  if(!match||(match[1]==='live')!==cfg.live)throw fail('stripe_session_invalid');
  const s=checkSession(await call('/'+encodeURIComponent(sessionId)),cfg,data);
  if(s.id!==sessionId)throw fail('stripe_session_mismatch',409);
  return sessionResult(s);
 }
 async function expire(snapshot,sessionId){
  const current=await status(snapshot,sessionId);
  if(current.state!=='pending')return current;
  try {
   const s=checkSession(await call('/'+encodeURIComponent(sessionId)+'/expire',{
    form:new URLSearchParams(),idempotencyKey:'easyshop-expire-v1-'+snapshot.attemptId
   }),cfg,orderSnapshot(snapshot));
   if(s.id!==sessionId)throw fail('stripe_session_mismatch',409);
   return sessionResult(s);
  }catch(error){
   // Checkout may complete while an expiration request is in flight.
   const latest=await status(snapshot,sessionId);
   if(latest.state!=='pending')return latest;
   throw error;
  }
 }
 function verifyEvent(raw,signature){
  if(!Buffer.isBuffer(raw)||raw.length<1||raw.length>262144||
    typeof signature!=='string'||signature.length>2048)throw fail('stripe_signature_invalid');
  let timestamp;const signatures=[];
  for(const field of signature.split(',')){
   const [k,v]=field.trim().split('=');
   if(k==='t'){
    if(timestamp!==undefined||!/^\d{1,12}$/.test(v||''))throw fail('stripe_signature_invalid');
    timestamp=v;
   }
   if(k==='v1'&&/^[a-f0-9]{64}$/i.test(v||''))signatures.push(Buffer.from(v,'hex'));
  }
  if(!timestamp||Math.abs(Math.floor(now()/1000)-Number(timestamp))>300||!signatures.length)throw fail('stripe_signature_invalid');
  const expected=createHmac('sha256',cfg.webhookSecret).update(timestamp+'.').update(raw).digest();
  if(!signatures.some(s=>timingSafeEqual(s,expected)))throw fail('stripe_signature_invalid');
  let event;try{event=JSON.parse(raw.toString('utf8'));}catch{throw fail('stripe_event_invalid');}
  if(!eventRx.test(event?.id||'')||event.livemode!==cfg.live)throw fail('stripe_event_invalid');
  return event;
 }
 function authenticatedEvent(raw,signature){
  const event=verifyEvent(raw,signature);
  if(!enabledEvents.has(event.type))return null;
  const s=event.data?.object, m=s?.metadata;
  const match=typeof s?.id==='string'&&s.id.match(sessionRx);
  if(!match||(match[1]==='live')!==cfg.live||s.object!=='checkout.session'||s.livemode!==cfg.live)throw fail('stripe_event_invalid');
  if(m?.easyshop_kind!=='checkout_v1')return null;
  if(!idRx.test(s.client_reference_id||'')||!idRx.test(m?.easyshop_attempt||''))throw fail('stripe_event_invalid');
  return {eventId:event.id,type:event.type,orderId:s.client_reference_id,attemptId:m.easyshop_attempt,sessionId:s.id};
 }
 function authenticatedAftercareEvent(raw,signature){
  const event=verifyEvent(raw,signature),value=event.data?.object;
  if(['refund.created','refund.updated','refund.failed'].includes(event.type)){
   if(value?.object!=='refund'||!refundRx.test(value.id||''))throw fail('stripe_event_invalid');
   if(value.metadata?.easyshop_kind!=='refund_v1')return null;
   if(!idRx.test(value.metadata.easyshop_refund_job||''))throw fail('stripe_event_invalid');
   return {type:'refund',id:value.id,jobId:value.metadata.easyshop_refund_job};
  }
  if(['charge.dispute.created','charge.dispute.updated','charge.dispute.closed','charge.dispute.funds_withdrawn','charge.dispute.funds_reinstated'].includes(event.type)){
   if(value?.object!=='dispute'||!disputeRx.test(value.id||''))throw fail('stripe_event_invalid');
   return {type:'dispute',id:value.id};
  }
  return null;
 }
 function refundCheck(job){
  if(!idRx.test(job?.jobId||'')||!intentRx.test(job?.paymentIntentId||'')||
    !Number.isSafeInteger(job.amountMinor)||job.amountMinor<1||job.amountMinor>99_999_999||
    !['GEL','EUR'].includes(job.currency)|| (job.providerMode==='live')!==cfg.live||
    !['sandbox','live'].includes(job.providerMode))throw fail('stripe_refund_job_invalid');
 }
 function checkedRefund(job,r,expected){
  if(r?.object!=='refund'||!refundRx.test(r.id||'')||expected&&expected!==r.id||
   r.payment_intent!==job.paymentIntentId||r.amount!==job.amountMinor||r.currency!==job.currency.toLowerCase()||
   !refundStates.has(r.status)||r.metadata?.easyshop_refund_job!==job.jobId||r.metadata?.easyshop_kind!=='refund_v1')
   throw fail('stripe_refund_mismatch',409);
  return {providerId:r.id,status:r.status,paymentIntentId:r.payment_intent,amountMinor:r.amount,currency:job.currency};
 }
 async function startRefund(job){
  refundCheck(job);
  if(cfg.live||!job.canRetryCreate)throw fail('stripe_refund_create_disabled',409);
  const form=new URLSearchParams({payment_intent:job.paymentIntentId,amount:String(job.amountMinor),
   'metadata[easyshop_refund_job]':job.jobId,'metadata[easyshop_kind]':'refund_v1'});
  return checkedRefund(job,await call('',{form,endpoint:'/v1/refunds',idempotencyKey:'easyshop-refund-v1-'+job.jobId}));
 }
 async function readRefund(job,id){
  refundCheck(job);
  if(!refundRx.test(id||''))throw fail('stripe_refund_id_invalid');
  return checkedRefund(job,await call('/'+encodeURIComponent(id),{endpoint:'/v1/refunds'}),id);
 }
 async function readDispute(id){
  if(!disputeRx.test(id||''))throw fail('stripe_dispute_id_invalid');
  const d=await call('/'+encodeURIComponent(id),{endpoint:'/v1/disputes'});
  if(d?.object!=='dispute'||d.id!==id||d.livemode!==cfg.live||!intentRx.test(d.payment_intent||'')||!disputeStates.has(d.status))
   throw fail('stripe_dispute_mismatch',409);
  return {disputeId:d.id,paymentIntentId:d.payment_intent,status:d.status};
 }
 async function listBounded(endpoint,params,validId){
  const found=[];const q=new URLSearchParams({...params,limit:'35'});
  for(let page=0;page<3;page++){
   const j=await call('?'+q.toString(),{endpoint});
   if(j?.object!=='list'||!Array.isArray(j.data)||j.data.length>35||typeof j.has_more!=='boolean')
    throw fail('stripe_list_invalid',409);
   found.push(...j.data);
   if(!j.has_more)return found;
   const before=j.data.at(-1)?.id;
   if(!validId.test(before||'')||before===q.get('starting_after'))throw fail('stripe_list_invalid',409);
   q.set('starting_after',before);
  }
  throw fail('stripe_list_incomplete',503);
 }
 async function findCheckout(snapshot){
  const data=orderSnapshot(snapshot),made=Date.parse(snapshot.createdAt),expiry=Date.parse(snapshot.expiresAt);
  if(!Number.isFinite(made)||!Number.isFinite(expiry)||expiry<made||expiry-made>60*60e3)throw fail('stripe_snapshot_invalid',409);
  const items=await listBounded('/v1/checkout/sessions',{'created[gte]':String(Math.floor(made/1000)-30),
   'created[lte]':String(Math.ceil(expiry/1000)+30)},sessionRx);
  const matches=items.filter(s=>s.client_reference_id===data.orderId&&s.metadata?.easyshop_attempt===data.attemptId);
  if(matches.length>1)throw fail('stripe_session_mismatch',409);
  if(!matches.length)return null;
  const s=checkSession(matches[0],cfg,data);
  if(s.expires_at!==Math.floor(expiry/1000))throw fail('stripe_session_mismatch',409);
  return {sessionId:s.id,expiresAt:expiry};
 }
 async function findRefund(job){
  refundCheck(job);
  const items=await listBounded('/v1/refunds',{payment_intent:job.paymentIntentId},refundRx);
  const matches=items.filter(r=>r.metadata?.easyshop_refund_job===job.jobId);
  if(matches.length>1)throw fail('stripe_refund_mismatch',409);
  return matches.length?checkedRefund(job,matches[0],matches[0].id):null;
 }
 async function listDisputes(paymentIntentId){
  if(!intentRx.test(paymentIntentId||''))throw fail('stripe_dispute_id_invalid');
  const disputes=await listBounded('/v1/disputes',{payment_intent:paymentIntentId},disputeRx);
  return disputes.map(d=>{
   if(d?.object!=='dispute'||!disputeRx.test(d.id||'')||d.livemode!==cfg.live||
    d.payment_intent!==paymentIntentId||!disputeStates.has(d.status))throw fail('stripe_dispute_mismatch',409);
   return {disputeId:d.id,paymentIntentId:d.payment_intent,status:d.status};
  });
 }
 return Object.freeze({mode:cfg.live?'live':'sandbox',start,resume,status,expire,authenticatedEvent,authenticatedAftercareEvent,
  startRefund,readRefund,readDispute,findCheckout,findRefund,listDisputes});

}
