import {storefrontCategoryBrands,storefrontCategoryBrandsQuery} from './category-brands.mjs';
import {categoriesWithPopularity} from './catalog-popularity.mjs';

const categoryFields='id,parent_id,root_id,title,image,enabled,position';
const categorySql='SELECT '+categoryFields+' FROM shop.categories ORDER BY position,id';
const usesGelSql=`EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='shop.catalog_products'::regclass
 AND tgname='storefront_gel_currency' AND tgenabled IN ('O','A'))`;
const scopedBrands=storefrontCategoryBrandsQuery({
 column:"CASE WHEN bm.hash IS NULL THEN NULL ELSE 'media/'||bm.hash||'.png' END AS image",
 join:' LEFT JOIN shop.local_media bm ON bm.hash=b.image_hash AND NOT bm.archived AND bm.seller_store_id IS NULL'
});
const query=`SELECT
 COALESCE((SELECT json_agg(row_to_json(c) ORDER BY c.position,c.id) FROM (${categorySql}) c),'[]'::json) AS categories,
 COALESCE((SELECT json_agg(row_to_json(b) ORDER BY b."categoryId",b.name,b.id) FROM (${scopedBrands}) b),'[]'::json) AS "categoryBrands",
 COALESCE((SELECT json_agg(json_build_object('root_id',root_id,'popularity',popularity::text)) FROM shop.catalog_category_popularity()),'[]'::json) AS popularity,
 ${usesGelSql} AS "usesGel"`;

export async function readCatalogTaxonomy(pool,{publicCloud=false}={}){
 if(publicCloud){
  try{
   const {rows:[result]}=await pool.query(query);
   const scores=new Map(result.popularity.map(row=>[row.root_id,Number(row.popularity)]));
   const categories=result.categories.map(category=>{
    if(category.parent_id!==null)return category;
    const score=scores.get(category.id);
    return {...category,popularity:Number.isSafeInteger(score)&&score>0?score:0};
   });
   return {categories,categoryBrands:result.categoryBrands,usesGel:result.usesGel};
  }catch(error){
   // Older compatible schemas must retain their existing safe behavior, not
   // shortcut unknown errors or cache visibility/pricing/inventory.
   if(!['42P01','42703','42883'].includes(error?.code))throw error;
  }
 }
 const [categories,categoryBrands,usesGel]=await Promise.all([
  pool.query(categorySql).then(({rows})=>publicCloud?categoriesWithPopularity(pool,rows):rows),
  storefrontCategoryBrands(pool),
  publicCloud?pool.query('SELECT '+usesGelSql+' AS gel').then(({rows})=>rows[0].gel):false
 ]);
 return {categories,categoryBrands,usesGel};
}
