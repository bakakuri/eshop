import {catalogReviewRatings} from './catalog-review-ratings.mjs';
import {addPublicStockLevels,applyPublicStockLevels} from './public-stock-levels.mjs';
import {catalogPickup} from './wishlist-collections.mjs';
import {applyGrowthTitles} from './marketplace-growth.mjs';

const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const query=`SELECT
  coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM shop.storefront_catalog_ratings($1::text[]) r),'[]'::jsonb) AS ratings,
  coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM shop.public_stock_levels($1::text[]) s),'[]'::jsonb) AS stock,
  coalesce((SELECT jsonb_agg(to_jsonb(g)) FROM shop.growth_public_titles($1::text[]) g),'[]'::jsonb) AS titles,
  CASE WHEN cardinality($2::uuid[])>0 THEN shop.catalog_pickup_stores($2::uuid[]) END AS pickup`;

export async function decoratePublicCatalog(pool,products){
 if(!products.length)return products;
 if(products.length<=50){
  try{
   const stores=[...new Set(products.map(p=>p.sellerId).filter(uuid))];
   const {rows:[data]}=await pool.query(query,[products.map(p=>p.id),stores]);
   const ratingByProduct=new Map();
   for(const r of data.ratings){
    const rating=Number(r.rating),count=r.review_count;
    if(Number.isInteger(count)&&count>0&&rating>=1&&rating<=5)ratingByProduct.set(r.product_id,{rating,reviews:count});
   }
   const english=new Map(data.titles.map(t=>[t.id,t.title])),pickup=new Set(data.pickup||[]);
   return applyPublicStockLevels(products,data.stock).map(p=>({...p,
    ...(ratingByProduct.get(p.id)||{rating:null,reviews:0}),
    ...(english.has(p.id)?{titleEn:english.get(p.id)}:{}),
    ...(pickup.has(p.sellerId)?{pickupAvailable:true}:{})}));
  }catch(error){if(error.code!=='42883')throw error;}
 }
 // Older rollout schemas, or larger non-paged exports, retain the established path.
 const stock=await addPublicStockLevels(pool,await catalogReviewRatings(pool,products));
 const pickup=await catalogPickup(pool,stock).catch(error=>{if(error.code==='42883')return stock;throw error;});
 return applyGrowthTitles(pool,pickup);
}
