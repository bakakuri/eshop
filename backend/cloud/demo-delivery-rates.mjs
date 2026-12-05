const defaultWindow=(delivery,city)=>delivery==='pickup'?[0,1]:city==='თბილისი'?[1,2]:[2,3];
export async function demoDeliveryRate(c,{productId,delivery,city}){
 const [minDays,maxDays]=defaultWindow(delivery,city);
 if(delivery==='pickup')return {shippingMinor:0,minDays,maxDays,shippingSource:'pickup_demo'};
 const simulated={shippingMinor:500,minDays,maxDays,shippingSource:'simulation'};
  const {rows:[r]}=await c.query('SELECT shop.store_city_delivery_quote($1,$2,$3) AS quote',[productId,'GE',city.toLowerCase()]);
  const rate=Array.isArray(r?.quote?.options)?r.quote.options.find(o=>o.method==='courier'&&o.currency==='GEL'):null;
  const shippingMinor=Math.round(Number(rate?.fee)*100);
  if(!rate||!Number.isSafeInteger(shippingMinor)||shippingMinor<0||shippingMinor>10_000_000||
     !Number.isInteger(rate.minDays)||rate.minDays<1||!Number.isInteger(rate.maxDays)||rate.maxDays<rate.minDays||rate.maxDays>30)return simulated;
  return {shippingMinor,minDays:rate.minDays,maxDays:rate.maxDays,shippingSource:'store_rate'};
}
