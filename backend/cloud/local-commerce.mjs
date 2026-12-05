import {demoCommerce} from './demo-commerce.mjs';

const invalid=()=>Object.assign(Error('local_commerce_invalid'),{status:400});

// Public local adapter: never accepts card fields, a client-selected outcome,
// or invented credits. The existing private order engine handles locking,
// quotes, actor authorization and replay; its status codes are not bank events.
export function localCommerceRequest(body){
 if(body===null)return null;
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.hasOwn(body,'outcome'))throw invalid();
 if(!['quote','create'].includes(body.action))return body;
 if((body.coupon!=null&&body.coupon!=='')||(body.useCredit!==undefined&&body.useCredit!==false))throw invalid();
 return {...body,useCredit:false,...(body.action==='create'?{outcome:'approve'}:{})};
}

export async function localCommerce(pool,user,query,body=null){
 const normalized=localCommerceRequest(body);
 try {
  const result=await demoCommerce(pool,user,query,normalized,{localPayment:true});
  return {...result,paymentProvider:'local',moneyMoved:false};
 } catch(error) {
  if(error.code==='PT421')throw Object.assign(Error('local_commerce_stock_unverified'),{status:409});
  if(error.code==='PT422')throw Object.assign(Error('local_commerce_inventory_conflict'),{status:409});
  if(['40P01','55P03'].includes(error.code))throw Object.assign(Error('try_again_later'),{status:409});
  throw error;
 }
}
