const fail=(status,message)=>Object.assign(Error(message),{status});
const slug=/^[a-z0-9][a-z0-9_-]{0,159}$/;
const time=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
const sequence=/^[acs][0-9]{20}$/;
export async function recordProductOpen(pool,user,body){
 if(typeof body?.productId!=='string'||!slug.test(body.productId)||Object.keys(body).length!==1)throw fail(400,'invalid_product');
 if(!user?.id||user.founder||user.role!=='customer')return;
 try{await pool.query('SELECT shop.record_funnel_product_open($1,$2)',[user.id,body.productId]);}
 catch(e){if(e.code!=='42883')console.error('Product analytics not recorded:',e.code||e.name);}
}
export async function founderGrowthInsights(pool,user,query){
 if(!user?.founder)throw fail(403,'founder_required');
 if(query.get('view')==='funnel'){
  const days=query.get('days')||'14';
  if(!['7','14','30'].includes(days)||query.has('kind')||query.has('before')||query.has('key'))throw fail(400,'invalid_insights_filter');
  const {rows:[r]}=await pool.query('SELECT shop.founder_purchase_funnel($1,$2) AS result',[user.id,Number(days)]);
  if(r.result===null)throw fail(403,'founder_required');
  return r.result;
 }
 if(query.get('view')!=='journal'||query.has('days'))throw fail(400,'invalid_insights_filter');
 const kind=query.get('kind')||'all',before=query.get('before'),key=query.get('key');
 if(!['all','price','category','product_category','banner','access'].includes(kind)||
  (before!==null||key!==null)&&!(time.test(before)&&Number.isFinite(Date.parse(before))&&sequence.test(key)))throw fail(400,'invalid_insights_filter');
 const {rows:[r]}=await pool.query('SELECT shop.founder_change_journal($1,$2,$3,$4) AS result',[user.id,kind,before,key]);
 if(r.result===null)throw fail(403,'founder_required');
 return r.result;
}
