const invalid=()=>Object.assign(Error('seller_trust_invalid'),{status:400});
const keyOk=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);

export async function storefrontSellerTrust(pool,search,transport){
 const fields=new Set(['productId','path','__route']);
 if([...search.keys()].some(k=>!fields.has(k)))throw invalid();
 const values=search.getAll('productId');
 if(transport&&typeof transport==='object'){
  if(Object.keys(transport).some(k=>!fields.has(k)))throw invalid();
  const raw=transport.productId;
  if(typeof raw==='string')values.push(raw);
  else if(Array.isArray(raw)&&raw.every(v=>typeof v==='string'))values.push(...raw);
  else if(raw!==undefined)throw invalid();
 }
 const unique=[...new Set(values)];
 if(unique.length!==1||!keyOk(unique[0]))throw invalid();
 const {rows:[row]}=await pool.query('SELECT shop.storefront_seller_trust($1) AS trust',[unique[0]]);
 return {trust:row?.trust??null};
}
