const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const methods=['courier','post','express'],currencies=['GBP','EUR','GEL','USD'];
const place=(city,country)=>{
 if(typeof city!=='string'||typeof country!=='string'||city.length>100||!/^[A-Z]{2}$/.test(country)||/[\u0000-\u001f\u007f]/u.test(city))throw fail(400,'delivery_invalid_city');
 const label=city.normalize('NFC').trim().replace(/\s+/gu,' ');
 if(!label||label.length>100)throw fail(400,'delivery_invalid_city');
 return {city:label,key:label.toLowerCase(),country};
};
const validProduct=product=>{
 if(typeof product!=='string'||!/^[a-z0-9][a-z0-9_-]{0,159}$/.test(product))throw fail(400,'delivery_invalid_product');
 return product;
};
export async function cityDeliveryDestinations(pool,query){
 const product=validProduct(query.get('productId'));
 const {rows:[result]}=await pool.query('SELECT shop.store_city_delivery_destinations($1) AS delivery',[product]);
 return result.delivery;
}
export async function cityDeliveryQuote(pool,query){
 const product=validProduct(query.get('productId')),country=query.get('country'),city=query.get('city');
 const p=place(city,country);
 const {rows:[result]}=await pool.query('SELECT shop.store_city_delivery_quote($1,$2,$3) AS quote',[product,p.country,p.key]);
 return result.quote;
}
export async function storeDeliveryRates(pool,actor,storeId,body=null){
 if(!uuid(actor)||(storeId!==null&&!uuid(storeId)))throw fail(400,'delivery_invalid_store');
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SELECT set_config('eshop.city_rate_actor',$1,true)",[actor]);
  const {rows:[u]}=await c.query('SELECT role,is_founder FROM shop.local_users WHERE id=$1 AND NOT blocked',[actor]);
  if(!u)throw fail(403,'forbidden');
  const founder=u.role==='admin'&&u.is_founder;
  const {rows:stores}=await c.query("SELECT id,name FROM shop.seller_stores WHERE status='approved' AND ($1 OR owner_id=$2) ORDER BY name,id LIMIT 100",[founder,actor]);
  const active=storeId===null?(founder?null:stores[0]?.id):stores.find(s=>s.id===storeId)?.id;
  if((!founder&&!stores.length)||(storeId!==null&&!active)||(body&&!active))throw fail(403,'delivery_forbidden_store');
  if(body){
   if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['city','country','method','currency','feeMinor','minDays','maxDays','enabled'].includes(k)))throw fail(400,'delivery_invalid_rate');
   const {city,key,country}=place(body.city,body.country);
   const {method,currency,feeMinor,minDays,maxDays,enabled}=body;
   if(!methods.includes(method)||!currencies.includes(currency)||!Number.isInteger(feeMinor)||feeMinor<0||feeMinor>100000000||!Number.isInteger(minDays)||!Number.isInteger(maxDays)||minDays<0||maxDays<minDays||maxDays>365||typeof enabled!=='boolean')throw fail(400,'delivery_invalid_rate');
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,320026))',[active]);
   const {rows:[limit]}=await c.query(`SELECT count(*)::int AS n,
    bool_or(country=$2 AND city_key=$3 AND method=$4 AND currency=$5) AS known FROM shop.store_city_delivery_rates WHERE store_id=$1`,[active,country,key,method,currency]);
   if(limit.n>=200&&!limit.known)throw fail(409,'delivery_rate_limit');
   await c.query(`INSERT INTO shop.store_city_delivery_rates(store_id,country,city_key,city,method,currency,fee_minor,min_days,max_days,enabled)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(store_id,country,city_key,method,currency) DO UPDATE
    SET city=EXCLUDED.city,fee_minor=EXCLUDED.fee_minor,min_days=EXCLUDED.min_days,max_days=EXCLUDED.max_days,enabled=EXCLUDED.enabled`,[active,country,key,city,method,currency,feeMinor,minDays,maxDays,enabled]);
  }
  const {rows:rates}=active?await c.query(`SELECT city,country,method,currency,fee_minor AS "feeMinor",min_days AS "minDays",max_days AS "maxDays",enabled
   FROM shop.store_city_delivery_rates WHERE store_id=$1 ORDER BY country,city,method,currency`,[active]):{rows:[]};
  await c.query('COMMIT');return {stores,storeId:active??null,rates};
 }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
}
