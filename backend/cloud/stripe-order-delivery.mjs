const courierUnavailable=()=>Object.assign(Error('local_commerce_shipping_unavailable'),{status:409});
const safeWindow=(min,max)=>Number.isInteger(min)&&Number.isInteger(max)&&min>=0&&max>=min&&max<=365;
const validTracking=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,79}$/.test(x);
export async function stripeDeliveryRate(c,{productId,delivery,city}){
 if(delivery==='pickup')return {shippingMinor:0,minDays:null,maxDays:null,shippingSource:'pickup_arrange'};
 if(delivery!=='courier'||typeof city!=='string'||!city.trim())throw courierUnavailable();
 const {rows:[r]}=await c.query('SELECT shop.store_city_delivery_quote($1,$2,$3) AS quote',[productId,'GE',city.toLowerCase()]);
 const rate=r?.quote?.status==='available'&&Array.isArray(r.quote.options)?r.quote.options.find(o=>o.method==='courier'&&o.currency==='GEL'):null;
 if(!rate||(typeof rate.fee!=='number'&&typeof rate.fee!=='string')||
  !/^\d{1,8}(?:\.\d{1,2})?$/.test(String(rate.fee))||!safeWindow(rate.minDays,rate.maxDays))throw courierUnavailable();
 const [major,minor='']=String(rate.fee).split('.');
 const shippingMinor=Number(major)*100+Number(minor.padEnd(2,'0'));
 if(!Number.isSafeInteger(shippingMinor)||shippingMinor<0||shippingMinor>100000000)throw courierUnavailable();
 return {shippingMinor,minDays:rate.minDays,maxDays:rate.maxDays,shippingSource:'store_rate'};
}

export function stripeOrderDelivery(order,role){
 if(!['sandbox','live'].includes(order?.stripeAftercare?.mode)||!['buyer','seller','admin'].includes(role)||
  !['pickup','courier'].includes(order.delivery)||order.kind==='marketplace_batch')return null;
 const method=order.delivery,s=order.fulfillmentStatus;
 const ready=['paid','partially_refunded'].includes(order.paymentStatus);
 let next=null;
 if(ready&&role==='buyer'&&s==='shipped')next='delivered';
 if(ready&&['seller','admin'].includes(role)){
  next=({unfulfilled:'preparing',preparing:'shipped',shipped:'delivered'})[s]||null;
 }
 const current=method==='pickup'&&s==='shipped'?'ready_for_pickup':s;
 const tracking=method==='courier'&&validTracking(order.tracking)?order.tracking:null;
 return {method,stage:current,next,tracking,requiresTracking:next==='shipped'&&method==='courier',
  window:method==='courier'&&safeWindow(order.minDays,order.maxDays)?{minDays:order.minDays,maxDays:order.maxDays}:null};
}
