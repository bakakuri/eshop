const fail=(status,message)=>Object.assign(Error(message),{status});
const invalid=()=>{throw fail(400,'seller_bulk_invalid');};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const idPattern=/^[a-z0-9][a-z0-9_-]{0,159}$/;
const amount=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1000000&&Math.abs(Math.round(x*100)-x*100)<0.00001;
const stock=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000;
export function checkSellerBulk(data){
 if(!Array.isArray(data.rows)||!data.rows.length||data.rows.length>25)invalid();
 const ids=new Set();
 for(const row of data.rows){
  if(!object(row)||Object.keys(row).some(k=>!['id','expectedPrice','expectedOldPrice','expectedStock','price','stock'].includes(k))||typeof row.id!=='string'||!idPattern.test(row.id)||ids.has(row.id)||!amount(row.expectedPrice)||!amount(row.expectedOldPrice)||!stock(row.expectedStock)||('price' in row&&!amount(row.price))||('stock' in row&&!stock(row.stock))||!(row.price!==undefined&&row.price!==row.expectedPrice||row.stock!==undefined&&row.stock!==row.expectedStock))invalid();
  ids.add(row.id);
 }
 return data.rows;
}
export async function sellerBulkApply(c,sellerId,actor,data,{preview=false}={}){
 const rows=[...checkSellerBulk(data)].sort((a,b)=>a.id.localeCompare(b.id));
 const review=[];
 for(const row of rows){
  const {rows:[item]}=await c.query(`SELECT p.payload,d.is_demo,i.reserved,i.on_hand,
   EXISTS (SELECT 1 FROM shop.variants v WHERE v.product_id=p.id AND v.enabled) AS variants
   FROM shop.product_details d JOIN shop.catalog_products p ON p.id=d.product_id
   JOIN shop.product_inventory i ON i.product_id=p.id WHERE d.seller_id=$1 AND p.id=$2 ${preview?'':'FOR UPDATE OF p,i'}`,[sellerId,row.id]);
  if(!item)throw fail(404,'not_found');
  const before=item.payload,beforeOld=before.oldPrice??before.price;
  if(item.is_demo||before.demo===true||item.variants||(Array.isArray(before.optionGroups)&&before.optionGroups.length)||!['active','draft'].includes(before.status))throw fail(409,'seller_bulk_not_supported');
  if(before.price!==row.expectedPrice||beforeOld!==row.expectedOldPrice||item.on_hand!==row.expectedStock)throw fail(409,'seller_bulk_changed');
  if(row.stock!==undefined&&row.stock<item.reserved)throw fail(409,'stock_reserved');
  if(preview){review.push({...row,title:before.title,currency:before.currency});continue;}
  const next={};
  if(row.stock!==undefined){
   if(row.stock<item.reserved)throw fail(409,'stock_reserved');
   await c.query('UPDATE shop.product_inventory SET on_hand=$2,updated_at=now() WHERE product_id=$1',[row.id,row.stock]);
   next.stock=row.stock;
  }
  if(row.price!==undefined){next.price=row.price;next.oldPrice=beforeOld>before.price?Math.max(beforeOld,row.price):row.price;}
  await c.query('UPDATE shop.catalog_products SET payload=payload||$2::jsonb WHERE id=$1',[row.id,JSON.stringify(next)]);
  await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actor,'seller.product.bulk',row.id]);
 }
 return preview?review:rows.map(({id})=>id);
}
