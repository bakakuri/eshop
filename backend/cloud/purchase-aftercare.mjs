import {actorTxn,inquiryLine,rate} from './purchase-chats.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
const err=(status,message)=>Object.assign(Error(message),{status});
const invalid=()=>err(400,'aftercare_invalid');
const text=x=>typeof x==='string'&&[...x].length<=500&&!/[\x00-\x09\x0b-\x1f\x7f]/.test(x);
export function aftercareDate(x){
 if(x===null||x===undefined||x==='')return null;
 if(typeof x!=='string'||!/^20\d\d-\d\d-\d\d$/.test(x))throw invalid();
 const d=new Date(x+'T00:00:00Z');
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==x)throw invalid();
 return x;
}
const oldLines=(snapshot,qty)=>Array.isArray(snapshot.items)?snapshot.items:[{...snapshot,quantity:qty}];
export async function buildReorderPreview(c,order,resolve=inquiryLine){
 const lines=[];
 for(const item of oldLines(order.snapshot,order.quantity)){
  const agreed=order.confirmed?.find(x=>x.itemId===item.itemId);
  const old=agreed??item;
  const line={title:item.title,productId:item.id,quantity:item.quantity,options:item.selected,
   priorUnitPrice:old.price,priorCurrency:old.currency,currentUnitPrice:null,currentCurrency:null,available:null,status:'unavailable'};
  try{
   const {row,snapshot}=await resolve(c,{productId:item.id,quantity:1,options:item.selected.map(x=>[x.groupId,x.valueId])});
   if(row.store_id===order.store_id&&(snapshot.variantId??null)===(item.variantId??null)){
    Object.assign(line,{currentUnitPrice:snapshot.price,currentCurrency:snapshot.currency,available:snapshot.availableStock,
     status:snapshot.availableStock>=item.quantity?'available':'stock_short'});
   }
  }catch(e){if(![400,404,409].includes(e.status))throw e;}
  lines.push(line);
 }
 // Also check product-wide stock where historical variants share the parent quantity.
 const demand=new Map();for(const line of lines)demand.set(line.productId,(demand.get(line.productId)||0)+line.quantity);
 for(const line of lines){
  if(line.status==='available'&&demand.get(line.productId)>line.quantity){
   const {rows:[row]}=await c.query('SELECT on_hand-reserved AS quantity FROM shop.product_inventory WHERE product_id=$1',[line.productId]);
   if(Number(row?.quantity??0)<demand.get(line.productId))line.status='stock_short';
  }
 }
 return {lines,canReview:lines.every(x=>x.status==='available'),readOnly:true};
}
export async function purchaseAftercare(pool,actor,{id,mode,filter,page},body){
 const complaint=mode==='complaints',preview=mode==='reorder';
 if(!uuid(actor)||(!complaint&&!uuid(id))||(!['thread','complaints','reorder'].includes(mode)))throw invalid();
 if(complaint&&(!['all','overdue','open','reviewing','resolved'].includes(filter)||!Number.isInteger(page)||page<0||page>500))throw invalid();
 if(body&&(preview||Array.isArray(body)||typeof body!=='object'))throw invalid();
 await rate(pool,actor,body?'message':'read');
 return actorTxn(pool,actor,async c=>{
  if(body){
   let sql,values;
   if(complaint){
    if(Object.keys(body).some(k=>!['thread','status','followUpOn'].includes(k))||!uuid(body.thread)||!['open','reviewing'].includes(body.status))throw invalid();
    sql='SELECT shop.purchase_complaint_follow_up($1,$2,$3) AS result';values=[body.thread,body.status,aftercareDate(body.followUpOn)];
   }else{
    if(Object.keys(body).some(k=>!['kind','slot','step','note','date'].includes(k))||!['delivery','return','warranty_terms','warranty_claim'].includes(body.kind)||
     !(uuid(body.slot)||['full','order'].includes(body.slot))||!['offered','submitted','failed','retry_scheduled','sending','received','completed'].includes(body.step)||!text(body.note??''))throw invalid();
    sql='SELECT shop.purchase_aftercare_change($1,$2,$3,$4,$5,$6) AS result';values=[id,body.kind,body.slot,body.step,body.note??'',aftercareDate(body.date)];
   }
   const {rows:[{result}]}=await c.query(sql,values);
   if(result!=='ok')throw err({not_found:404,forbidden:403,invalid:400,invalid_step:409}[result]||409,'aftercare_'+result);
  }
  if(preview){
   const {rows:[row]}=await c.query(`SELECT t.snapshot,t.quantity,t.store_id,p.items AS confirmed FROM shop.purchase_chat_threads t
    LEFT JOIN shop.purchase_chat_proposals p ON p.thread_id=t.id AND p.buyer_confirmed_at IS NOT NULL
    WHERE t.id=$1 AND t.buyer_id=$2 AND t.milestone IN ('paid','preparing','shipped','delivered')`,[id,actor]);
   if(!row)throw err(404,'aftercare_not_found');
   return buildReorderPreview(c,row);
  }
  const {rows:[{data}]}=complaint?await c.query('SELECT shop.purchase_complaint_queue($1,$2) AS data',[filter,page]):
   await c.query('SELECT shop.purchase_aftercare_read($1) AS data',[id]);
  if(!data)throw err(complaint?403:404,complaint?'aftercare_forbidden':'aftercare_not_found');
  return complaint?{items:data.slice(0,20),page,hasMore:data.length>20}:data;
 });
}
