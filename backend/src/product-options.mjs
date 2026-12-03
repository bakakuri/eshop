import {validateImage} from './local-media.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const text=(x,max)=>typeof x==='string'&&x.trim()&&x.length<=max;
const safeKey=x=>text(x,80)&&!['__proto__','constructor','prototype'].includes(x);
const money=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x*100-Math.round(x*100))<0.00001&&Math.abs(x)<=1000000;
const stock=x=>Number.isInteger(x)&&x>=0&&x<=1000000;
export async function gallery(c,items,validate=validateImage){
 if(!Array.isArray(items)||items.length<1||items.length>20||new Set(items).size!==items.length)throw fail(400,'invalid_gallery');
 return Promise.all(items.map(x=>validate(c,x)));
}
export async function normalizeOptions(c,groups,variants,validate=validateImage){
 if(!Array.isArray(groups)||groups.length>20||!Array.isArray(variants)||variants.length>500)throw fail(400,'invalid_options');
 const ids=new Set();
 const gs=[];
 for(const g of groups){
  if(!plain(g)||!safeKey(g.id)||!(/^[a-zA-Z0-9_-]+$/).test(g.id)||ids.has(g.id)||!text(g.label,100)||!Array.isArray(g.values)||!g.values.length||g.values.length>100||g.values.some(v=>!safeKey(v))||new Set(g.values).size!==g.values.length)throw fail(400,'invalid_option_group');
  ids.add(g.id);
  const out={id:g.id,label:g.label,values:g.values};
  for(const field of ['priceDeltaByValue','stockByValue','imagesByValue']){
   if(g[field]===undefined)continue;
   if(!plain(g[field]))throw fail(400,'invalid_option_value');
   const entries=[];
   for(const [k,v] of Object.entries(g[field])){
    if(!g.values.includes(k))throw fail(400,'invalid_option_value');
    if(field==='imagesByValue')entries.push([k,await gallery(c,v,validate)]);
    else {if(!(field==='stockByValue'?stock(v):money(v)))throw fail(400,'invalid_option_value');entries.push([k,v]);}
   }
   out[field]=Object.fromEntries(entries);
  }
  if(g.unavailableValues!==undefined){if(!Array.isArray(g.unavailableValues)||g.unavailableValues.some(v=>!g.values.includes(v)))throw fail(400,'invalid_option_value');out.unavailableValues=[...new Set(g.unavailableValues)];}
  gs.push(out);
 }
 const keys=new Set(),vs=[];
 for(const v of variants){
  if(!plain(v)||!plain(v.options)||!gs.length||Object.keys(v.options).length!==gs.length||gs.some(g=>!g.values.includes(v.options[g.id]))||!money(v.price)||v.price<0||!stock(v.stock))throw fail(400,'invalid_variant');
  const options=Object.fromEntries(gs.map(g=>[g.id,v.options[g.id]])),key=JSON.stringify(options);
  if(keys.has(key))throw fail(400,'duplicate_variant');keys.add(key);
  const oldPrice=v.oldPrice??v.price;if(!money(oldPrice)||oldPrice<v.price)throw fail(400,'invalid_price');
  vs.push({options,price:v.price,oldPrice,stock:v.stock,...(v.images?.length?{images:await gallery(c,v.images,validate)}:{})});
 }
 return {optionGroups:gs,variants:vs};
}
export async function saveOptions(c,id,normalized){
 // Active orders may depend on the exact group structure and reservations.
 const {rows:[inventory]}=await c.query('SELECT reserved FROM shop.product_inventory WHERE product_id=$1 FOR UPDATE',[id]);
 if(inventory?.reserved>0)throw fail(409,'options_reserved');
 if((await c.query("SELECT 1 FROM shop.local_order_lines l JOIN shop.local_orders o ON o.id=l.order_id WHERE l.product_id=$1 AND o.status IN ('processing','prepared') LIMIT 1",[id])).rowCount)throw fail(409,'options_reserved');
 await c.query('UPDATE shop.variants SET enabled=false WHERE product_id=$1 AND enabled',[id]);
 await c.query('DELETE FROM shop.option_groups WHERE product_id=$1',[id]);
 for(const [i,g] of normalized.optionGroups.entries()){
  await c.query('INSERT INTO shop.option_groups VALUES($1,$2,$3,$4)',[id,g.id,g.label,i]);
  for(const [j,v] of g.values.entries())await c.query('INSERT INTO shop.option_values VALUES($1,$2,$3,$4,$5,$6,$7)',[id,g.id,v,j,g.priceDeltaByValue?.[v]??null,g.unavailableValues?.includes(v)?0:g.stockByValue?.[v]??null,g.imagesByValue?.[v]??null]);
 }
 for(const v of normalized.variants){
  const {rows:[r]}=await c.query('INSERT INTO shop.variants(product_id,options,price,old_price,image_paths,enabled) VALUES($1,$2,$3,$4,$5,true) ON CONFLICT(product_id,options) DO UPDATE SET price=EXCLUDED.price,old_price=EXCLUDED.old_price,image_paths=EXCLUDED.image_paths,enabled=true RETURNING id',[id,JSON.stringify(v.options),v.price,v.oldPrice,v.images??null]);
  await c.query('INSERT INTO shop.variant_inventory(variant_id,product_id,on_hand) VALUES($1,$2,$3) ON CONFLICT(variant_id) DO UPDATE SET on_hand=EXCLUDED.on_hand',[r.id,id,v.stock]);
 }
}
export async function liveProducts(c,products,{available=true}={}){
 const {rows}=await c.query('SELECT v.product_id,v.options,v.price,v.old_price,v.image_paths,i.on_hand,i.reserved FROM shop.variants v JOIN shop.variant_inventory i ON i.variant_id=v.id WHERE v.product_id=ANY($1::text[]) AND v.enabled ORDER BY v.id',[products.map(p=>p.id)]);
 const byId=new Map();for(const r of rows){if(!byId.has(r.product_id))byId.set(r.product_id,[]);byId.get(r.product_id).push({options:r.options,price:Number(r.price),oldPrice:Number(r.old_price),stock:r.on_hand-(available?r.reserved:0),...(r.image_paths?{images:r.image_paths}:{})});}
 return products.map(p=>({...p,variants:byId.get(p.id)||[]}));
}
export async function liveVariants(c,p,options){return (await liveProducts(c,[p],options))[0];}
