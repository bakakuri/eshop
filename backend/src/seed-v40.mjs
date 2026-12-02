import {createPool} from './db.mjs';
import {readTaxonomy} from './taxonomy.mjs';
const taxonomy=await readTaxonomy();
const pool=createPool();
try{
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  for(const [i,n] of [...taxonomy.roots,...taxonomy.nodes].entries()){
   await c.query('INSERT INTO shop.categories(id,parent_id,root_id,title,image,position) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO NOTHING',[n.id,n.parentId||null,n.rootId||n.id,n.title,n.image||'',i]);
  }
  const {rows}=await c.query('SELECT payload FROM shop.catalog_products ORDER BY id');
  for(const {payload:p} of rows){
   if((await c.query('SELECT 1 FROM shop.product_details WHERE product_id=$1',[p.id])).rowCount)continue;
   if(taxonomy.known.get(p.taxonomyNodeId)!==p.category)throw Error('Unresolved category for '+p.id+': '+p.taxonomyNodeId);
   await c.query('INSERT INTO shop.brands(name) VALUES($1) ON CONFLICT(name) DO NOTHING',[p.brand]);
   await c.query('INSERT INTO shop.product_details(product_id,root_id,category_id,brand_id,sku,is_demo) SELECT $1,$2,$3,id,$5,$6 FROM shop.brands WHERE name=$4 ON CONFLICT(product_id) DO NOTHING',[p.id,p.category,p.taxonomyNodeId,p.brand,p.sku,p.demo!==false]);
   await c.query('INSERT INTO shop.product_inventory(product_id,on_hand,verified) VALUES($1,$2,$3) ON CONFLICT(product_id) DO NOTHING',[p.id,p.stock,false]);
   for(const [i,path] of (p.images?.length?p.images:[p.image]).entries())await c.query('INSERT INTO shop.product_images VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[p.id,i,path]);
   for(const [i,g] of (p.optionGroups||[]).entries()){
    await c.query('INSERT INTO shop.option_groups VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[p.id,g.id,g.label,i]);
    for(const [j,v] of g.values.entries()){
     const stock=g.unavailableValues?.includes(v)?0:(g.stockByValue||g.stock||p.variantStock?.[g.id]||{})[v]??null;
     await c.query('INSERT INTO shop.option_values VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING',[p.id,g.id,v,j,g.priceDeltaByValue?.[v]??null,stock,g.imagesByValue?.[v]??null]);
    }
   }
   for(const v of p.variants||[]){
    await c.query('INSERT INTO shop.variants(product_id,options,price,old_price,image_paths) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[p.id,JSON.stringify(v.options),v.price??null,v.oldPrice??null,v.images??null]);
    if(Number.isInteger(v.stock))await c.query('INSERT INTO shop.variant_inventory(variant_id,product_id,on_hand) SELECT id,product_id,$3 FROM shop.variants WHERE product_id=$1 AND options=$2::jsonb ON CONFLICT DO NOTHING',[p.id,JSON.stringify(v.options),v.stock]);
   }
  }
  await c.query('COMMIT');
  console.log(JSON.stringify({roots:taxonomy.roots.length,nodes:taxonomy.nodes.length,products:rows.length}));
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}finally{await pool.end();}
