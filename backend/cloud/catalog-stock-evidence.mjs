// The previous release can run until the additive timestamp-only migration is installed.
export async function catalogStockEvidence(c,actor,store,ids){
 if(!ids.length)return new Map();
 const {rows:[capability]}=await c.query("SELECT to_regprocedure('shop.catalog_stock_evidence_times(uuid,uuid,text[])') IS NOT NULL AS ready");
 if(!capability.ready)return null;
 const {rows}=await c.query("SELECT product_id,verified_at,variants FROM shop.catalog_stock_evidence_times($1,$2,$3)",[actor,store,ids]);
 return new Map(rows.map(x=>[x.product_id,{at:x.verified_at,variants:new Set(x.variants)}]));
}
