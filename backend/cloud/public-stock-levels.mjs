const key=options=>JSON.stringify(Object.entries(options||{}).sort(([a],[b])=>a<b?-1:a>b?1:0));
export async function addPublicStockLevels(pool,products){
 if(!products.length)return products;
 const data=[];
 try{
  for(let offset=0;offset<products.length;offset+=150){
   const {rows}=await pool.query('SELECT * FROM shop.public_stock_levels($1::text[])',[products.slice(offset,offset+150).map(p=>p.id)]);
   data.push(...rows);
  }
 }catch(error){if(error.code!=='42883')throw error;}
 return applyPublicStockLevels(products,data);
}

export function applyPublicStockLevels(products,rows){
 const byProduct=new Map();
 for(const row of rows){
  if(!Number.isInteger(row.stock_level)||row.stock_level<0||row.stock_level>4)continue;
  if(!byProduct.has(row.product_id))byProduct.set(row.product_id,{variants:new Map()});
  const made=byProduct.get(row.product_id);
  if(row.variant_options===null)made.base=row.stock_level;
  else made.variants.set(key(row.variant_options),row.stock_level);
 }
 return products.map(p=>{
  const found=byProduct.get(p.id);
  return {...p,stockLevel:found?.base??null,variants:p.variants?.map(v=>({...v,stockLevel:found?.variants.get(key(v.options))??null}))??[]};
 });
}
