const failure=(status,key)=>Object.assign(Error(key),{status});
const invalid=()=>failure(400,'stock_verification_invalid');
const textId=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,159}$/.test(x);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const keys=(x,fields)=>object(x)&&Object.keys(x).length===fields.length&&fields.every(k=>Object.hasOwn(x,k));
const units=x=>Number.isSafeInteger(x)&&x>=0&&x<=2147483647;
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const verifyIdentity=user=>{if(user?.founder!==true||!uuid(user.id))throw failure(403,'founder_required');};

export function parseFounderStockVerification(body){
 if(!keys(body,['productId','expected','evidence'])||!textId(body.productId)||
   typeof body.evidence!=='string'||/[\u0000-\u001f\u007f-\u009f]/.test(body.evidence))throw invalid();
 const evidence=body.evidence.trim();
 if([...evidence].length<5||[...evidence].length>300)throw invalid();
 const expected=body.expected;
 if(!keys(expected,['revision','onHand','reserved','variants'])||
   typeof expected.revision!=='string'||!/^[a-f0-9]{64}$/.test(expected.revision)||
   !units(expected.onHand)||!units(expected.reserved)||expected.reserved>expected.onHand||
   !Array.isArray(expected.variants)||expected.variants.length>200)throw invalid();
 const variants=expected.variants.map(item=>{
  if(!keys(item,['id','onHand','reserved'])||!units(item.onHand)||!units(item.reserved)||
    item.reserved>item.onHand||(typeof item.id!=='string'&&!Number.isSafeInteger(item.id)))throw invalid();
  const id=String(item.id);
  if(!/^[1-9]\d{0,18}$/.test(id)||BigInt(id)>9223372036854775807n)throw invalid();
  return {id,onHand:item.onHand,reserved:item.reserved};
 }).sort((a,b)=>a.id.length-b.id.length||a.id.localeCompare(b.id,'en'));
 if(new Set(variants.map(x=>x.id)).size!==variants.length)throw invalid();
 return {productId:body.productId,evidence,expected:{revision:expected.revision,onHand:expected.onHand,reserved:expected.reserved,variants}};
}

async function apply(pool,user,id,expected,evidence){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SELECT set_config('lock_timeout','3000',true)");
  const {rows:[row]}=await c.query('SELECT shop.founder_verify_stock($1,$2,$3::jsonb,$4) AS result',
    [user.id,id,expected===null?null:JSON.stringify(expected),evidence]);
  const r=row?.result;
  if(r?.ok!==true){
   const code=r?.error;
   if(code==='founder_required')throw failure(403,'founder_required');
   if(code==='invalid')throw invalid();
   if(code==='not_found')throw failure(404,'stock_verification_not_found');
   if(['stock_changed','stock_data_missing','variant_limit','no_stock'].includes(code))
    throw failure(409,'stock_verification_'+code);
   throw failure(503,'stock_verification_unavailable');
  }
  await c.query('COMMIT');
  return r;
 }catch(error){
  try{await c.query('ROLLBACK');}catch{}
  if(['55P03','40P01'].includes(error?.code))throw failure(409,'stock_verification_stock_changed');
  throw error;
 }finally{c.release();}
}

export async function founderStockVerification(pool,user,body){
 verifyIdentity(user);
 const {productId,expected,evidence}=parseFounderStockVerification(body);
 return apply(pool,user,productId,expected,evidence);
}
export async function founderStockVerificationSnapshot(pool,user,productId){
 verifyIdentity(user);
 if(!textId(productId))throw invalid();
 return apply(pool,user,productId,null,null);
}
