import assert from 'node:assert/strict';
import {stripeDeliveryRate,stripeOrderDelivery} from '../cloud/stripe-order-delivery.mjs';

const store='https://eshop-five-puce.vercel.app';
const forbidden=()=>{throw new Error('Pickup must not request a courier rate');};
const never={query:forbidden};
assert.deepEqual(await stripeDeliveryRate(never,{productId:'fixture',delivery:'pickup',city:''}),
 {shippingMinor:0,minDays:null,maxDays:null,shippingSource:'pickup_arrange'});
const order={stripeAftercare:{mode:'sandbox'},delivery:'pickup',fulfillmentStatus:'preparing',paymentStatus:'paid'};
assert.deepEqual(stripeOrderDelivery(order,'seller'),
 {method:'pickup',stage:'preparing',next:'shipped',tracking:null,requiresTracking:false,window:null});
assert.deepEqual(stripeOrderDelivery({...order,fulfillmentStatus:'shipped'},'buyer'),
 {method:'pickup',stage:'ready_for_pickup',next:'delivered',tracking:null,requiresTracking:false,window:null});
assert.equal(stripeOrderDelivery({...order,paymentStatus:'pending'},'seller').next,null);
const rateFixture={query:async(sql,params)=>{
 assert.match(sql,/store_city_delivery_quote/);
 assert.deepEqual(params,['fixture','GE','თბილისი']);
 return {rows:[{quote:{status:'available',options:[{method:'courier',currency:'GEL',fee:'10.00',minDays:1,maxDays:7}]}}]};
}};
assert.deepEqual(await stripeDeliveryRate(rateFixture,{productId:'fixture',delivery:'courier',city:'თბილისი'}),
 {shippingMinor:1000,minDays:1,maxDays:7,shippingSource:'store_rate'});
await assert.rejects(stripeDeliveryRate({query:async()=>({rows:[{quote:{status:'unknown',options:[]}}]})},
 {productId:'fixture',delivery:'courier',city:'თბილისი'}),{status:409});
console.log('PASS isolated pickup handoff; configured courier quote and unavailable courier refusal');

if(process.argv.includes('--main-read-only')){
 const read=async pathname=>{
  const response=await fetch(new URL(pathname,store),{method:'GET',redirect:'error',signal:AbortSignal.timeout(12000),headers:{accept:'application/json'}});
  assert.equal(response.status,200,pathname);
  return response.json();
 };
 const search=new URLSearchParams({country:'GE',city:'თბილისი',productId:'product-easyshop-iphone-18-pro-max-256'});
 const [quote,checkout]=await Promise.all([read('/api/v1/marketplace/delivery-quote?'+search),read('/api/v1/stripe/mode')]);
 assert.equal(checkout.mode,'off','Main must remain off for real payments during this check');
 if(process.argv.includes('--expect-courier')){
  assert.equal(quote.status,'available');
  const rate=quote.options.find(r=>r.method==='courier'&&r.currency==='GEL');
  assert.ok(rate&&Number.isFinite(rate.fee)&&rate.fee>=0&&Number.isInteger(rate.minDays)&&
   Number.isInteger(rate.maxDays)&&rate.maxDays>=rate.minDays&&rate.minDays>=0&&rate.maxDays<=365,
   'Expected a well-formed configured rate and delivery window');
  console.log('PASS Main configured courier: ₾'+rate.fee+', '+rate.minDays+'–'+rate.maxDays+' days; payment mode off; no orders touched');
 }else{
  assert.deepEqual(quote,{status:'unavailable',options:[]},'Do not offer unconfirmed courier during the pickup pilot');
  console.log('PASS Main pickup pilot: unconfirmed courier unavailable; payment mode off; no orders touched');
 }
}
