import {actorTxn} from './purchase-chats.mjs';

export function createStripeOrderStore({publicPool,providerPool}) {
 if(!publicPool||!providerPool||publicPool===providerPool)throw Error('Stripe requires a separate privileged provider pool.');
 const query=async (pool,sql,params)=>(await pool.query(sql,params)).rows[0]?.result;
 return Object.freeze({
  readBuyerAttempt:(buyerId,checkoutId)=>actorTxn(publicPool,buyerId,async c=>{
   await c.query("SELECT set_config('eshop.storefront_actor',$1,true)",[buyerId]);
   return query(c,'SELECT shop.stripe_read_buyer_attempt($1) AS result',[checkoutId]);
  }),
  readWebhookAttempt:(checkoutId,attemptId)=>
   query(providerPool,'SELECT shop.stripe_read_provider_attempt($1,$2) AS result',[checkoutId,attemptId]),
  async bindSession({orderId,attemptId,sessionId,expiresAt}){
   const bound=await query(providerPool,'SELECT shop.stripe_bind_session($1,$2,$3,$4) AS result',
    [orderId,attemptId,sessionId,new Date(expiresAt).toISOString()]);
   if(bound!==true)throw Object.assign(Error('stripe_session_not_bound'),{status:409});
  },
  applyProviderResult:({orderId,attemptId,sessionId,state,paymentIntentId=null,eventId=null})=>
   query(providerPool,'SELECT shop.stripe_apply_provider_result($1,$2,$3,$4,$5,$6) AS result',
    [orderId,attemptId,sessionId,state,paymentIntentId,eventId])
 });
}
