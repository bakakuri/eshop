const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const bounded=(value,max,min=1)=>{
 if(typeof value!=='string'||value.length>max||/[\u0000-\u001f\u007f]/u.test(value))throw fail(400,'logistics_invalid');
 const clean=value.normalize('NFC').trim().replace(/\s+/gu,' ');
 if(clean.length<min||clean.length>max)throw fail(400,'logistics_invalid');
 return clean;
};
export function normalizeBusinessLogistics(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['action','id','storeId','kind','name','country','city','detail','enabled','version'].includes(k))
  ||value.action!=='save'||!uuid(value.storeId)||!['warehouse','courier'].includes(value.kind)||typeof value.enabled!=='boolean')throw fail(400,'logistics_invalid');
 const country=bounded(value.country,2,2).toUpperCase();
 if(!/^[A-Z]{2}$/.test(country))throw fail(400,'logistics_invalid');
 const out={action:'save',storeId:value.storeId,kind:value.kind,name:bounded(value.name,100),country,city:bounded(value.city,100),
  detail:bounded(value.detail,300,value.kind==='warehouse'?1:0),enabled:value.enabled};
 if(Object.hasOwn(value,'id')||Object.hasOwn(value,'version')){
  if(!uuid(value.id)||typeof value.version!=='string'||!/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value.version)||!Number.isFinite(Date.parse(value.version)))throw fail(400,'logistics_invalid');
  Object.assign(out,{id:value.id,version:value.version});
 }
 return out;
}
export async function businessLogistics(ownerPool,user,body=null){
 if(user?.founder!==true||!uuid(user.id))throw fail(403,'founder_required');
 if(!ownerPool)throw fail(503,'logistics_unavailable');
 const change=body===null?null:normalizeBusinessLogistics(body);
 let result;
 try{
  ({rows:[{result}]}=await ownerPool.query('SELECT shop.founder_business_logistics($1,$2::jsonb) AS result',[user.id,change]));
 }catch(e){if(e.code==='23505')throw fail(409,'logistics_duplicate');if(['22023','22P02','23502','23514'].includes(e.code))throw fail(400,'logistics_invalid');if(e.code==='42883')throw fail(503,'logistics_unavailable');throw e;}
 if(!result)throw fail(403,'founder_required');
 if(result.error)throw fail(409,result.error);
 return result;
}
