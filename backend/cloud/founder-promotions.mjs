const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const slug=/^[a-z0-9][a-z0-9-]{2,63}$/;
const productId=/^[a-z0-9][a-z0-9_-]{0,159}$/;
const currencies=['GEL','GBP','EUR','USD'];
const text=(value,n,need=true)=>{
 if(typeof value!=='string')throw fail(400,'promotion_invalid_text');
 const str=value.trim();
 if((need&&!str)||[...str].length>n||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(str))throw fail(400,'promotion_invalid_text');
 return str;
};
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>keys.includes(k));
function date(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))throw fail(400,'promotion_invalid_dates');
 const d=new Date(value);if(!Number.isFinite(+d)||d.toISOString()!==value)throw fail(400,'promotion_invalid_dates');return d;
}
export function normalizeCampaign(x){
 if(!exact(x,['action','banner','title','kind','target','currency','startsAt','endsAt'])||!uuid.test(x.banner??'')||
    !(x.kind==='product'&&productId.test(x.target??'')&&currencies.includes(x.currency)||
      x.kind==='seller'&&uuid.test(x.target??'')&&(x.currency==null||x.currency==='')))throw fail(400,'promotion_invalid_campaign');
 const start=date(x.startsAt),end=date(x.endsAt);
 if(end<=start||end-start>180*86400000||end<=new Date())throw fail(400,'promotion_invalid_dates');
 return {banner:x.banner,title:text(x.title,100),kind:x.kind,target:x.target,currency:x.kind==='product'?x.currency:null,start,end};
}
export function normalizeCollection(x){
 if(!exact(x,['action','slug','title','description','enabled','products','currency','maxMinor'])||!slug.test(x.slug??'')||
   typeof x.enabled!=='boolean'||!Array.isArray(x.products)||x.products.length>32||
   (x.enabled&&!x.products.length)||x.products.some(p=>typeof p!=='string'||!productId.test(p))||
   new Set(x.products).size!==x.products.length)throw fail(400,'promotion_invalid_collection');
 const max=x.maxMinor??null,currency=x.currency||null;
 if(max===null&&currency!==null||max!==null&&(!Number.isInteger(max)||max<0||max>100000000||!currencies.includes(currency)))throw fail(400,'promotion_invalid_price_filter');
 return {slug:x.slug,title:text(x.title,100),description:text(x.description??'',500,false),enabled:x.enabled,products:x.products,currency,max};
}
async function dashboard(c){
 const run=sql=>c.query(sql).then(x=>x.rows);
 const banners=await run("SELECT id,title,enabled,action_type AS kind FROM shop.home_banners ORDER BY position,id LIMIT 30");
 const offers=await run("SELECT id,title,enabled FROM shop.seller_offers ORDER BY position,id LIMIT 30");
 const products=await run(`SELECT p.id,coalesce(p.payload->>'title',p.payload->>'name') AS title,p.payload->>'currency' AS currency,
  p.payload->>'price' AS price FROM shop.catalog_products p WHERE shop.market_real_public_listing(p.id)
  ORDER BY title,p.id LIMIT 400`);
 const campaigns=await run(`SELECT c.banner_id AS banner,c.title,c.seller_offer_id AS offer,c.product_id AS product,c.currency,
  c.starts_at AS "startsAt",c.ends_at AS "endsAt",CASE WHEN c.starts_at>statement_timestamp() THEN 'scheduled'
  WHEN c.ends_at<=statement_timestamp() THEN 'ended' ELSE 'running' END AS status FROM shop.founder_campaigns c ORDER BY c.starts_at,c.banner_id`);
 const collections=await run(`SELECT c.slug,c.title,c.description,c.currency,c.max_minor AS "maxMinor",c.enabled,
  coalesce((SELECT array_agg(product_id ORDER BY position) FROM shop.founder_collection_items WHERE collection=c.slug),ARRAY[]::text[]) AS products
  FROM shop.founder_collections c ORDER BY updated_at DESC,slug LIMIT 50`);
 return {banners,offers,campaigns,collections,products};
}
async function setCampaign(c,value){
 const x=normalizeCampaign(value);
 const {rows:[banner]}=await c.query("SELECT action_type FROM shop.home_banners WHERE id=$1 FOR UPDATE",[x.banner]);
 if(!banner)throw fail(404,'promotion_banner_not_found');
 if(x.kind==='product'){
  if(!(await c.query("SELECT 1 FROM shop.catalog_products WHERE id=$1 AND payload->>'currency'=$2 AND shop.market_real_public_listing(id)",[x.target,x.currency])).rowCount)
   throw fail(409,'promotion_product_unavailable');
 }else{
  if(!(await c.query('SELECT 1 FROM shop.seller_offers WHERE id=$1 FOR UPDATE',[x.target])).rowCount)throw fail(404,'promotion_offer_not_found');
  if((await c.query('SELECT 1 FROM shop.founder_campaigns WHERE seller_offer_id=$1 AND banner_id<>$2',[x.target,x.banner])).rowCount)
   throw fail(409,'promotion_offer_already_linked');
 }
 const {rows:[old]}=await c.query('DELETE FROM shop.founder_campaigns WHERE banner_id=$1 RETURNING seller_offer_id',[x.banner]);
 // A replacement must not leave the old linked sale broadcasting independently.
 if(old?.seller_offer_id&&(x.kind!=='seller'||old.seller_offer_id!==x.target)){
  await c.query('UPDATE shop.seller_offers SET enabled=false WHERE id=$1',[old.seller_offer_id]);
 }
 await c.query('UPDATE shop.home_banners SET starts_at=$1,ends_at=$2,enabled=true,action_type=$3,action_target=$4 WHERE id=$5',
  [x.start,x.end,x.kind==='product'?'product':'store-application',x.kind==='product'?x.target:'',x.banner]);
 if(x.kind==='seller')await c.query('UPDATE shop.seller_offers SET starts_at=$1,ends_at=$2,enabled=true WHERE id=$3',[x.start,x.end,x.target]);
 await c.query('INSERT INTO shop.founder_campaigns(banner_id,seller_offer_id,product_id,currency,title,starts_at,ends_at) VALUES($1,$2,$3,$4,$5,$6,$7)',
  [x.banner,x.kind==='seller'?x.target:null,x.kind==='product'?x.target:null,x.currency,x.title,x.start,x.end]);
 return ['campaign.schedule',x.banner];
}
async function archiveCampaign(c,value){
 if(!exact(value,['action','banner'])||!uuid.test(value.banner??''))throw fail(400,'promotion_invalid_campaign');
 const {rows:[campaign]}=await c.query("DELETE FROM shop.founder_campaigns WHERE banner_id=$1 RETURNING seller_offer_id",[value.banner]);
 if(!campaign)throw fail(404,'promotion_campaign_not_found');
 await c.query('UPDATE shop.home_banners SET enabled=false WHERE id=$1',[value.banner]);
 if(campaign.seller_offer_id)await c.query('UPDATE shop.seller_offers SET enabled=false WHERE id=$1',[campaign.seller_offer_id]);
 return ['campaign.pause',value.banner];
}
async function setCollection(c,value){
 const x=normalizeCollection(value);
 const {rows:[prior]}=await c.query('SELECT slug FROM shop.founder_collections WHERE slug=$1 FOR UPDATE',[x.slug]);
 if(!prior&&(await c.query('SELECT count(*)::int AS count FROM shop.founder_collections')).rows[0].count>=50)throw fail(409,'promotion_collection_limit');
 if(x.products.length){
  const valid=await c.query(`SELECT id FROM shop.catalog_products WHERE id=ANY($1::text[]) AND shop.market_real_public_listing(id)
   AND ($2::text IS NULL OR (payload->>'currency'=$2 AND CASE WHEN jsonb_typeof(payload->'price')='number' THEN
   (payload->>'price')::numeric*100<=$3::integer ELSE false END))`,[x.products,x.currency,x.max]);
  if(valid.rowCount!==x.products.length)throw fail(409,'promotion_collection_products_unavailable');
 }
 await c.query(`INSERT INTO shop.founder_collections(slug,title,description,enabled,currency,max_minor)
  VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(slug) DO UPDATE SET title=excluded.title,description=excluded.description,
  enabled=excluded.enabled,currency=excluded.currency,max_minor=excluded.max_minor,updated_at=statement_timestamp()`,
  [x.slug,x.title,x.description,x.enabled,x.currency,x.max]);
 await c.query('DELETE FROM shop.founder_collection_items WHERE collection=$1',[x.slug]);
 await c.query(`INSERT INTO shop.founder_collection_items(collection,product_id,position)
  SELECT $1,it.id,it.ord FROM unnest($2::text[]) WITH ORDINALITY AS it(id,ord)`,[x.slug,x.products]);
 return ['collection.save',x.slug];
}
export async function founderPromotions(pool,actor,body=null){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  if(body)await c.query('SELECT pg_advisory_xact_lock(406000)');
  if(!(await c.query("SELECT 1 FROM shop.local_users WHERE id=$1 AND is_founder AND role='admin' AND NOT blocked"+(body?' FOR SHARE':''),[actor])).rowCount)throw fail(403,'founder_required');
  if(body){
   const handler={'campaign-save':setCampaign,'campaign-pause':archiveCampaign,'collection-save':setCollection}[body.action];
   if(!handler||!Object.hasOwn({'campaign-save':1,'campaign-pause':1,'collection-save':1},body.action))throw fail(400,'promotion_invalid_action');
   const [action,target]=await handler(c,body);
   await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actor,action,target]);
  }
  const state=await dashboard(c);
  await c.query('COMMIT');return state;
 }catch(e){try{await c.query('ROLLBACK');}catch{}throw e;}finally{c.release();}
}
export async function storefrontCollection(pool,q){
 const key=q.get('slug');
 if(!key||!slug.test(key))throw fail(400,'promotion_invalid_slug');
 const result=(await pool.query('SELECT shop.public_founder_collection($1) AS collection',[key])).rows[0]?.collection;
 if(!result)throw fail(404,'promotion_collection_not_found');
 return {collection:result};
}
