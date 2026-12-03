import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(Error(message),{status});
const bad=()=>{throw fail(400,'seller_editor_draft_invalid');};
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const path=/^media\/([a-f0-9]{64})\.png$/;
const plainFields={title:160,description:2000,price:64,oldPrice:64,stock:64,weightGrams:64,categoryId:160,brandId:160,specText:9600,sellerReturnsPolicy:1000,sellerWarrantyPolicy:1000};
const clean=(value,n)=>{if(typeof value!=='string'||value.length>n||value.includes('\0'))bad();return value;};
function photos(values,max=5){
 if(!Array.isArray(values)||values.length>max||values.some(v=>typeof v!=='string'||!path.test(v))||new Set(values).size!==values.length)bad();
 return values;
}
export function checkSellerEditorRevision(data,nullable=false){
 if((nullable&&data===null)||(typeof data==='string'&&uuid.test(data)))return data;
 return bad();
}
export function checkSellerEditorForm(data){
 if(!record(data)||Object.keys(data).some(k=>!Object.hasOwn(plainFields,k)&&!['images','groups','variants'].includes(k)))bad();
 const form=Object.fromEntries(Object.entries(plainFields).map(([k,n])=>[k,clean(k.startsWith('seller')?(data[k]??''):data[k],n)]));
 form.images=photos(data.images);
 if(!Array.isArray(data.groups)||data.groups.length>20||!Array.isArray(data.variants)||data.variants.length>150)bad();
 form.groups=data.groups.map(x=>{
  if(!record(x)||Object.keys(x).some(k=>!['id','label','valuesText'].includes(k))||typeof x.id!=='string'||!/^group-[a-z0-9-]{1,70}$/i.test(x.id))bad();
  return {id:x.id,label:clean(x.label,100),valuesText:clean(x.valuesText,8100)};
 });
 const ids=new Set(form.groups.map(g=>g.id));if(ids.size!==form.groups.length)bad();
 form.variants=data.variants.map(x=>{
  if(!record(x)||Object.keys(x).some(k=>!['options','price','oldPrice','stock','images'].includes(k))||!record(x.options)||Object.keys(x.options).some(k=>!ids.has(k)))bad();
  return {options:Object.fromEntries(Object.entries(x.options).map(([k,v])=>[k,clean(v,80)])),price:clean(x.price,64),oldPrice:clean(x.oldPrice,64),stock:clean(x.stock,64),images:photos(x.images)};
 });
 if(Buffer.byteLength(JSON.stringify(form))>650000)bad();return form;
}
async function allowedPaths(c,sellerId,form){
 const referenced=[...new Set([...form.images,...form.variants.flatMap(v=>v.images)])];
 const hashes=referenced.map(x=>x.match(path)[1]);
 if(hashes.length>5)bad();
 if(!hashes.length)return new Set();
 const {rows}=await c.query('SELECT hash FROM shop.local_media WHERE seller_store_id=$1 AND NOT archived AND hash=ANY($2::text[])',[sellerId,hashes]);
 return new Set(rows.map(({hash})=>'media/'+hash+'.png'));
}
async function snapshot(c,sellerId,ownerId,lock=false){
 await c.query("SELECT set_config('eshop.seller_editor_actor',$1,true)",[ownerId]);
 if(lock)await c.query("SELECT pg_advisory_xact_lock(hashtextextended('seller-editor:'||($1::uuid)::text,0))",[sellerId]);
 return (await c.query('SELECT revision,updated_at AS "updatedAt",payload AS form FROM shop.seller_editor_drafts WHERE seller_id=$1 AND owner_id=$2',[sellerId,ownerId])).rows[0]||null;
}
export async function readSellerEditorDraft(c,sellerId,ownerId){
 const draft=await snapshot(c,sellerId,ownerId);if(!draft)return null;
 const form=draft.form, allowed=await allowedPaths(c,sellerId,form);
 form.images=form.images.filter(x=>allowed.has(x));form.variants.forEach(v=>{v.images=v.images.filter(x=>allowed.has(x));});return draft;
}
export async function changeSellerEditorDraft(c,sellerId,ownerId,action,data){
 const current=await snapshot(c,sellerId,ownerId,true);
 if((current?.revision??null)!==data.revision)throw fail(409,'seller_editor_draft_conflict');
 if(action==='discard'){
  await c.query('DELETE FROM shop.seller_editor_drafts WHERE seller_id=$1 AND owner_id=$2',[sellerId,ownerId]);return null;
 }
 const form=checkSellerEditorForm(data.form),allowed=await allowedPaths(c,sellerId,form);
 if([...form.images,...form.variants.flatMap(v=>v.images)].some(x=>!allowed.has(x)))throw fail(400,'seller_image_unavailable');
 return (await c.query(`INSERT INTO shop.seller_editor_drafts(seller_id,owner_id,revision,payload) VALUES($1,$2,$3,$4)
  ON CONFLICT(seller_id,owner_id) DO UPDATE SET revision=EXCLUDED.revision,payload=EXCLUDED.payload,updated_at=statement_timestamp()
  RETURNING revision,updated_at AS "updatedAt",payload AS form`,[sellerId,ownerId,randomUUID(),JSON.stringify(form)])).rows[0];
}
