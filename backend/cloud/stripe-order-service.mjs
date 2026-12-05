const fail=(code,status)=>Object.assign(new Error(code),{code,status});
/**
 * Stripe side of the order state machine. A durable store must implement the
 * operations below before this service can be enabled in the storefront.
 *
 * readBuyerAttempt verifies the buyer and returns only a server-priced, reserved
 * order plus a previously committed attempt. bindSession is a compare-and-set
 * on order+attempt and is idempotent for the same provider session.
 * readWebhookAttempt is an internal-only lookup and never accepts a viewer.
 * applyProviderResult must lock the order/stock, deduplicate eventId, and atomically
 * apply the checked state. Expired and paid are terminal: a conflict must enter a
 * reconciliation queue, not generate a second fulfillment or release.
 */
export function createStripeOrderService({provider,store,origin}){
 if(!provider||!store||typeof origin!=='string')throw fail('stripe_order_service_unconfigured',503);
 function scoped(row,orderId,attemptId){
  if(!row||row.orderId!==orderId||typeof row.attemptId!=='string'||attemptId&&row.attemptId!==attemptId)
   throw fail('stripe_attempt_missing',404);
  if(row.providerMode!==provider.mode)throw fail('stripe_attempt_mode_mismatch',409);
  return row;
 }
 async function start(buyerId,orderId){
  const row=scoped(await store.readBuyerAttempt(buyerId,orderId),orderId);
  if(row.state!=='reserved')throw fail('stripe_attempt_closed',409);
  if(row.sessionId)return {url:(await provider.resume(row,row.sessionId)).url};
  // Fixed persisted expiry/quote and the attempt id form the idempotent request.
  const link=await provider.start(row,{origin,expiresAt:row.expiresAt});
  await store.bindSession({orderId,attemptId:row.attemptId,sessionId:link.sessionId,expiresAt:link.expiresAt});
  return {url:link.url};
 }
 async function refresh(buyerId,orderId){
  const row=scoped(await store.readBuyerAttempt(buyerId,orderId),orderId);
  if(!row.sessionId)return {state:'pending'};
  const confirmed=await provider.status(row,row.sessionId);
  return store.applyProviderResult({orderId,attemptId:row.attemptId,...confirmed});
 }
 async function cancel(buyerId,orderId){
  const row=scoped(await store.readBuyerAttempt(buyerId,orderId),orderId);
  // A concurrent provider session might still be getting created. Without a
  // bound session we cannot promise it won't collect payment; keep the hold.
  if(!row.sessionId)throw fail('stripe_attempt_not_yet_bound',409);
  const confirmed=await provider.expire(row,row.sessionId);
  return store.applyProviderResult({orderId,attemptId:row.attemptId,...confirmed});
 }
 async function receive(raw,signature){
  const event=provider.authenticatedEvent(raw,signature);
  if(!event)return {ignored:true};
  const row=scoped(await store.readWebhookAttempt(event.orderId,event.attemptId),event.orderId,event.attemptId);
  if(!row.sessionId)throw fail('stripe_attempt_not_yet_bound',503);
  if(row.sessionId!==event.sessionId)throw fail('stripe_session_mismatch',409);
  const confirmed=await provider.status(row,row.sessionId);
  return store.applyProviderResult({eventId:event.eventId,orderId:event.orderId,attemptId:event.attemptId,...confirmed});
 }
 return Object.freeze({start,refresh,cancel,receive});
}
