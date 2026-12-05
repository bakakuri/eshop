import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {localCommerce} from '../cloud/local-commerce.mjs';
import {stripeStoreRewards} from '../cloud/stripe-store-rewards.mjs';

export async function assertStripeStoreRewards({root,publicPool,providerPool,buyer,seller,outsider,founder,productId,storeId}){
 const asUser=x=>x.user??x;
 const q=(actor,body)=>localCommerce(publicPool,asUser(actor),new URLSearchParams(),body,{promotionMode:'sandbox',stripeAftercare:true,stripeScopedWrites:true});
 const legacy=(actor,body)=>localCommerce(publicPool,asUser(actor),new URLSearchParams(),body);
 const dash=(actor,body,query='')=>stripeStoreRewards(publicPool,asUser(actor),new URLSearchParams(query),body??null);
 const balance=async()=>((await dash(buyer)).balances.find(x=>x.storeId===storeId)??{points:0,creditMinor:0});
 const suffix=()=>randomUUID().replaceAll('-','');
 const fixture={delivery:'pickup',items:[{productId,quantity:2,options:[]}]};
 const basePoints=(await balance()).points;
 const unrelatedBefore=(await dash(outsider)).balances;
 const withPromo={...fixture,coupon:'SBOX20'};
 const create=async(body,quote)=>localCommerce(publicPool,asUser(buyer),new URLSearchParams(),
  {...body,action:'create',id:randomUUID(),expected:quote.token},{stripeMode:'sandbox'});
 const bind=async(id,state)=>{
  const {rows:[t]}=await root.query('SELECT attempt_id,amount_minor,expires_at FROM shop.stripe_order_attempts WHERE checkout_id=$1',[id]);
  const sid='cs_test_'+suffix(), pi=state==='paid'?'pi_'+suffix():null, event='evt_'+suffix();
  assert.equal((await providerPool.query('SELECT shop.stripe_bind_session($1,$2,$3,$4) AS ok',[id,t.attempt_id,sid,t.expires_at])).rows[0].ok,true);
  const apply=async()=> (await providerPool.query('SELECT shop.stripe_apply_provider_result($1,$2,$3,$4,$5,$6) AS result',[id,t.attempt_id,sid,state,pi,event])).rows[0].result;
  assert.equal((await apply()).state,state);assert.equal((await apply()).duplicate,true);
  return {...t,pi};
 };
 const createCoupon={action:'coupon_create',storeId,code:'SBOX20',percent:20,minMinor:0,endsAt:new Date(Date.now()+3600000).toISOString()};
 await assert.rejects(dash(outsider,createCoupon),{status:403});
 await assert.rejects(dash(outsider,null,'view=manage&storeId='+storeId),{status:403});
 const grant={action:'credit_grant',storeId,buyerId:asUser(buyer).id,id:randomUUID(),amountMinor:400};
 await assert.rejects(dash(seller,{...grant,buyerId:asUser(outsider).id}),{status:404},'seller can grant credit only to prior verified Stripe buyer for that store');
 assert.equal((await dash(seller,createCoupon)).ok,true);
 assert.equal((await dash(seller,null,'view=manage')).coupons.find(x=>x.code==='SBOX20').percent,20);
 await assert.rejects(legacy(buyer,{action:'quote',...withPromo}),{status:400});
 await assert.rejects(q(buyer,{action:'quote',...withPromo,useCredit:true}),{status:400});
 await assert.rejects(q(buyer,{action:'quote',...fixture,coupon:'DEMO5'}),{status:409,message:'stripe_rewards_coupon_unavailable'});
 await assert.rejects(q(buyer,{action:'quote',...fixture,useCredit:true}),{status:409,message:'stripe_rewards_credit_unavailable'});
 const {quote}=await q(buyer,{action:'quote',...withPromo});
 assert.equal(quote.discountMinor,Math.floor(quote.subtotalMinor/5));
 const change={action:'coupon_set_enabled',storeId,code:'SBOX20',enabled:false};
 await dash(seller,change);
 await assert.rejects(create(withPromo,quote),{status:409});
 await dash(seller,{...change,enabled:true});
 const paid=(await create(withPromo,quote)).order;
 const charge=await bind(paid.id,'paid');
 assert.equal(charge.amount_minor,quote.totalMinor);
 assert.equal((await balance()).points,basePoints);
 assert.equal((await dash(seller,grant)).ok,true);
 assert.equal((await dash(seller,grant)).ok,true);
 await assert.rejects(dash(seller,{...grant,amountMinor:401}),{status:409});
 assert.equal((await balance()).creditMinor,400);
 const single={...fixture,items:fixture.items.map(x=>({...x,quantity:1})),useCredit:true};
 const creditQuote=(await q(buyer,{action:'quote',...single})).quote;
 assert.equal(creditQuote.creditMinor,400);
 const competing=await Promise.allSettled([create(single,creditQuote),create(single,creditQuote)]);
 assert.equal(competing.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(competing.find(x=>x.status==='rejected').reason.status,409);
 const pending=competing.find(x=>x.status==='fulfilled').value.order;
 assert.equal((await balance()).creditMinor,0);
 await bind(pending.id,'expired');
 assert.equal((await balance()).creditMinor,400,'unused credit released after verified expiry');
 for(const status of ['preparing','shipped','delivered']){
  await q(status==='delivered'?founder:seller,{action:'fulfill',id:paid.id,status,role:status==='delivered'?'admin':'seller'});
 }
 assert.equal((await balance()).points,basePoints,'buyer receipt not yet confirmed');
 await q(buyer,{action:'confirm_receipt',id:paid.id});
 await q(buyer,{action:'confirm_receipt',id:paid.id});
 assert.equal((await balance()).points,basePoints+Math.floor(quote.totalMinor/100));
 const lines=[{line:0,quantity:1}];
 const rq=(await q(buyer,{action:'return_quote',id:paid.id,lines})).quote;
 const pendingReturn=(await q(buyer,{action:'return_lines',id:paid.id,lines,expected:rq.token,reason:'Disposable Stripe rewards fixture return'})).order.returns[0];
 const {rows:[r]}=await providerPool.query("SELECT shop.stripe_prepare_refund($1,$2,$3,'return',$4) AS result",[asUser(founder).id,paid.id,pendingReturn.id,'Verified sandbox partial return']);
 assert.equal(r.result.amountMinor,rq.amountMinor);
 const rid='re_'+suffix();
 const apply=async()=> (await providerPool.query("SELECT shop.stripe_apply_refund($1,$2,'succeeded',$3,$4,'GEL') AS result",[r.result.jobId,rid,charge.pi,rq.amountMinor])).rows[0].result;
 assert.equal((await apply()).state,'succeeded');
 assert.equal((await apply()).state,'succeeded');
 assert.equal((await balance()).points,basePoints+Math.floor((quote.totalMinor-rq.amountMinor)/100));
 const {order:visible}=await localCommerce(publicPool,asUser(buyer),new URLSearchParams({id:paid.id,role:'buyer'}),null,{stripeAftercare:true});
 assert.equal(visible.points,(await balance()).points-basePoints);
 assert.deepEqual((await dash(outsider)).balances,unrelatedBefore);
 // Only cash paid goes back through Stripe; credit returns to the same sandbox store balance.
 const creditSelection={...fixture,useCredit:true};
 const creditPaidQuote=(await q(buyer,{action:'quote',...creditSelection})).quote;
 const creditPaid=(await create(creditSelection,creditPaidQuote)).order;
 const creditPayment=await bind(creditPaid.id,'paid');
 assert.equal(creditPayment.amount_minor,creditPaidQuote.subtotalMinor-400);
 assert.equal((await balance()).creditMinor,0);
 const estimate=(await q(buyer,{action:'return_quote',id:creditPaid.id,lines})).quote;
 const creditReturn=(await q(buyer,{action:'return_lines',id:creditPaid.id,lines,expected:estimate.token,reason:'Disposable Stripe credit fixture return'})).order.returns[0];
 const {rows:[creditJob]}=await providerPool.query("SELECT shop.stripe_prepare_refund($1,$2,$3,'return',$4) AS result",[asUser(founder).id,creditPaid.id,creditReturn.id,'Verified sandbox credit return']);
 assert.equal(creditJob.result.amountMinor,Math.floor(creditPayment.amount_minor/2));
 assert.equal((await balance()).creditMinor,0,'refund approval alone does not restore promotional credit');
 const applied=(await providerPool.query("SELECT shop.stripe_apply_refund($1,$2,'succeeded',$3,$4,'GEL') AS result",[
  creditJob.result.jobId,'re_'+suffix(),creditPayment.pi,creditJob.result.amountMinor])).rows[0].result;
 assert.equal(applied.state,'succeeded');
 assert.equal((await balance()).creditMinor,200);

 await assert.rejects(publicPool.query('SELECT * FROM shop.stripe_store_credit_grants'),{code:'42501'});
 console.log('PASS Stripe Sandbox rewards: store-only coupon/grants, no stacking or legacy, signed-provider amount, credit replay/expiry, receipt-only 1% and verified partial refund adjustment');
}
