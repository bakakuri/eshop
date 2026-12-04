// Canonical public values replace seller-entered or seeded rating fields.
export async function catalogReviewRatings(pool,products){
 const result=new Map();
 try{
  for(let offset=0;offset<products.length;offset+=150){
   const {rows}=await pool.query('SELECT * FROM shop.storefront_catalog_ratings($1::text[])',[products.slice(offset,offset+150).map(p=>p.id)]);
   for(const r of rows){
    const rating=Number(r.rating),count=r.review_count;
    if(Number.isInteger(count)&&count>0&&rating>=1&&rating<=5)result.set(r.product_id,{rating,reviews:count});
   }
  }
 }catch(e){if(e.code!=='42883')throw e;}
 return products.map(p=>({...p,...(result.get(p.id)||{rating:null,reviews:0})}));
}
