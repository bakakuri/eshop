import {demoCommerce} from './demo-commerce.mjs';

const invalid=()=>Object.assign(Error('local_commerce_invalid'),{status:400});
const addressError=code=>Object.assign(Error('local_commerce_address_'+code),{status:code==='conflict'?409:400});
export function normalizeLocalDeliveryAddress(input){
 if(input===undefined||input===null)throw addressError('required');
 const fields=['recipient','street','phone','postalCode'];
 if(typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!fields.includes(k))||
   [...fields.slice(0,3)].some(k=>typeof input[k]!=='string')||
   input.postalCode!==undefined&&typeof input.postalCode!=='string')throw addressError('invalid');
 const recipient=input.recipient.trim(),street=input.street.trim(),rawPhone=input.phone.trim();
 const phone=rawPhone.replace(/[ ().-]/g,''),postalCode=input.postalCode?.trim()||'';
 if([recipient,street].some(v=>/[\x00-\x1f\x7f-\x9f]/.test(v))||
   [...recipient].length<2||[...recipient].length>80||[...street].length<5||[...street].length>160||
   !/^\+?[0-9][0-9 ().-]{6,23}$/.test(rawPhone)||!/^\+?[0-9]{7,15}$/.test(phone)||!/^(?:[0-9]{4})?$/.test(postalCode))
  throw addressError('invalid');
 return {recipient,street,phone,postalCode};
}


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

export async function localCommerce(pool,user,query,body=null,{stripeMode=null,stripeAftercare=false,stripeScopedWrites=false}={}){
 const addressProvided=body&&Object.hasOwn(body,'deliveryAddress');
 const courierCreate=body?.action==='create'&&body?.delivery==='courier';
 if(addressProvided&&!courierCreate)throw addressError('invalid');
 const destination=courierCreate?normalizeLocalDeliveryAddress(body.deliveryAddress):null;
 const normalized=localCommerceRequest(addressProvided?Object.fromEntries(Object.entries(body).filter(([key])=>key!=='deliveryAddress')):body);
 try {
  const result=await demoCommerce(pool,user,query,normalized,{localPayment:true,destination,stripeMode,stripeAftercare,stripeScopedWrites});
  return {...result,paymentProvider:'local',moneyMoved:false};
 } catch(error) {
  if(error.code==='PT427')throw Object.assign(Error('stripe_provider_required'),{status:409});
  if(error.code==='PT423')throw addressError('conflict');
  if(error.code==='PT424')throw addressError('required');
  if(error.code==='PT421')throw Object.assign(Error('local_commerce_stock_unverified'),{status:409});
  if(error.code==='PT422')throw Object.assign(Error('local_commerce_inventory_conflict'),{status:409});
  if(['40P01','55P03'].includes(error.code))throw Object.assign(Error('try_again_later'),{status:409});
  throw error;
 }
}
