import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const LOOPBACK_HOSTS=new Set(['localhost','127.0.0.1','[::1]']);
const SSL_MODES=new Set(['disable','require','verify-ca','verify-full']);
const HELP=`Usage: node scripts/check-commerce-readiness.mjs [--db-url URL] [--allow-remote-read-only] [--help]
Set ESHOP_READINESS_DATABASE_URL (preferred) or DATABASE_URL if --db-url is not passed.
Use only credentials authorized to read full marketplace aggregates. Production and remote URLs are blocked by default.
This read-only check never mutates catalog, reservations, orders, feedback, or payments.`;

export function parseArgs(args,env=process.env){
 const flags=new Set();let url;
 for(let i=0;i<args.length;i++){
  const arg=args[i];
  if(!['--help','--db-url','--allow-remote-read-only'].includes(arg)||flags.has(arg))throw Error('invalid_arguments');
  flags.add(arg);
  if(arg==='--db-url'){
   url=args[++i];if(!url||url.startsWith('--'))throw Error('missing_database_url');
  }
 }
 if(flags.has('--help'))return {help:true};
 const value=url??env.ESHOP_READINESS_DATABASE_URL??env.DATABASE_URL;
 if(!value)throw Error('missing_database_url');
 let db;try{db=new URL(value);}catch{throw Error('invalid_database_url');}
 if(!['postgres:','postgresql:'].includes(db.protocol)||!db.hostname||!db.username||db.pathname.length<2||db.hash||
   [...db.searchParams.keys()].some(key=>key!=='sslmode')||db.searchParams.getAll('sslmode').length>1||
   (db.searchParams.has('sslmode')&&!SSL_MODES.has(db.searchParams.get('sslmode'))))throw Error('invalid_database_url');
 const production=[env.NODE_ENV,env.VERCEL_ENV,env.ESHOP_DEPLOYMENT_ENV].some(v=>v?.toLowerCase()==='production');
 const remote=!LOOPBACK_HOSTS.has(db.hostname.toLowerCase());
 if((remote||production)&&!flags.has('--allow-remote-read-only'))throw Error('explicit_remote_read_only_required');
 if(remote&&db.searchParams.get('sslmode')!=='verify-full')throw Error('remote_tls_required');
 return {databaseUrl:db.toString(),scope:remote||production?'remote_or_production_read_only':'loopback_read_only'};
}

const TABLES=[
 'categories','catalog_products','product_details','product_inventory','variants','variant_inventory',
 'seller_stores','local_users','store_city_delivery_rates','storefront_reviews','purchase_chat_threads','purchase_chat_messages'
];
const ACCESS=`SELECT has_table_privilege(relation,'SELECT') AND NOT row_security_active(relation) AS visible
 FROM unnest($1::text[]) names(name) CROSS JOIN LATERAL
 (SELECT to_regclass('shop.'||name) AS relation) AS scoped`;

// Counts are a point-in-time baseline, not a promise that a quote or checkout succeeds.
// Recheck rights, stock, price and delivery with the checkout transaction before confirming an order.
const METRICS=`
WITH RECURSIVE visible_categories AS (
 SELECT id FROM shop.categories WHERE parent_id IS NULL AND enabled
 UNION
 SELECT child.id FROM shop.categories child JOIN visible_categories parent ON parent.id=child.parent_id WHERE child.enabled
), public_real_listings AS (
 SELECT p.id,p.currency,p.price,d.seller_id, i.verified AND i.on_hand>i.reserved AS confirmed_stock
 FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
 JOIN visible_categories c ON c.id=d.category_id
 JOIN shop.seller_stores s ON s.id=d.seller_id AND s.status='approved'
 JOIN shop.local_users u ON u.id=s.owner_id AND NOT u.blocked
 LEFT JOIN shop.product_inventory i ON i.product_id=p.id
 WHERE p.status='active' AND NOT d.is_demo
 AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb
 AND p.payload->'catalogRetired' IS DISTINCT FROM 'true'::jsonb
 AND p.payload->'catalogStarter' IS DISTINCT FROM 'true'::jsonb
 AND p.payload->>'testBatch' IS NULL
 AND btrim(p.title) !~* '^\\[(სატესტო|test|demo)\\]'
 AND (u.role IN ('customer','catalog_manager','order_manager') OR (u.role='admin' AND u.is_founder))
), orderable AS (
 SELECT p.* FROM public_real_listings p WHERE p.currency='GEL' AND p.price>0 AND p.confirmed_stock
 AND (NOT EXISTS (SELECT 1 FROM shop.variants v WHERE v.product_id=p.id)
  OR EXISTS(SELECT 1 FROM shop.variants v JOIN shop.variant_inventory i ON i.variant_id=v.id AND i.product_id=p.id
   WHERE v.product_id=p.id AND v.enabled AND v.price>0 AND i.verified AND i.on_hand>i.reserved))
), sellers_with_stock AS (SELECT DISTINCT seller_id FROM orderable), cities AS (
 SELECT unnest(ARRAY['თბილისი','ქუთაისი','ბათუმი']) AS city_key
), courier AS (
 SELECT c.city_key,count(s.seller_id) FILTER(WHERE NOT EXISTS(
  SELECT 1 FROM shop.store_city_delivery_rates d WHERE d.store_id=s.seller_id AND d.city_key=lower(c.city_key)
   AND d.country='GE' AND d.method='courier' AND d.currency='GEL' AND d.enabled
   AND d.fee_minor BETWEEN 0 AND 10000000 AND d.min_days BETWEEN 1 AND 30 AND d.max_days BETWEEN d.min_days AND 30
 )) AS missing
 FROM cities c LEFT JOIN sellers_with_stock s ON true GROUP BY c.city_key
), approved_reviews AS (
 SELECT r.product_id,
  EXISTS(SELECT 1 FROM shop.purchase_chat_threads t
   WHERE t.id=r.thread_id AND t.buyer_id=r.buyer_id AND t.seller_id IS DISTINCT FROM r.buyer_id
    AND t.milestone='delivered' AND (t.product_id=r.product_id OR t.snapshot->'items' @> jsonb_build_array(jsonb_build_object('id',r.product_id)))
    AND EXISTS(SELECT 1 FROM shop.purchase_chat_messages m
     WHERE m.thread_id=t.id AND m.milestone='delivered' AND m.sender_id=r.buyer_id)
  ) OR /*LOCAL_EVIDENCE*/false AS delivery_evidence
 FROM shop.storefront_reviews r JOIN public_real_listings p ON p.id=r.product_id
 WHERE r.status='approved'
)
SELECT (SELECT count(*)::int FROM public_real_listings) AS public_real_listing_count,
 (SELECT count(*)::int FROM orderable) AS verified_orderable_listing_count,
 (SELECT count(*)::int FROM sellers_with_stock) AS stores_with_verified_stock,
 (SELECT coalesce(jsonb_object_agg(city_key,missing),'{}'::jsonb) FROM courier) AS stores_missing_checkout_courier_by_city,
 (SELECT count(*)::int FROM approved_reviews WHERE delivery_evidence) AS approved_public_reviews_with_delivery_evidence,
 (SELECT count(*)::int FROM approved_reviews WHERE NOT delivery_evidence) AS approved_public_reviews_without_delivery_evidence`;

export async function inspectReadiness(client){
 let began=false;
 try{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');began=true;
  const mode=await client.query('SHOW transaction_read_only');
  if(mode.rows[0]?.transaction_read_only!=='on')throw Error('read_only_transaction_unavailable');
  await client.query("SET LOCAL statement_timeout='5s'");
  await client.query("SET LOCAL lock_timeout='1s'");
  const access=await client.query(ACCESS,[TABLES]);
  if(access.rows.length!==TABLES.length||access.rows.some(row=>row.visible!==true))throw Error('full_read_scope_required');
  const {rows:[schema]}=await client.query(
   "SELECT to_regprocedure('shop.storefront_local_order_delivery(text,uuid,uuid)') IS NOT NULL AS local_reviews");
  const metrics=schema?.local_reviews?
   METRICS.replace('/*LOCAL_EVIDENCE*/false',"(r.local_order_id IS NOT NULL AND shop.storefront_local_order_delivery(r.product_id,r.buyer_id,r.local_order_id) IS NOT NULL)"):
   METRICS;
  return (await client.query(metrics)).rows[0];
 }finally{
  if(began)await client.query('ROLLBACK');
 }
}

export function countCatalogReferences(value){
 if(value?.purpose!=='manufacturer-reference-only'||!Array.isArray(value.records)||value.records.length>10000||
   value.records.some(row=>typeof row?.id!=='string'||!row.id||row.purchasable!==false||row.price!==null||row.stock!==null)||
   new Set(value.records.map(row=>row.id)).size!==value.records.length)throw Error('invalid_catalog_reference_source');
 return value.records.length;
}

async function main(){
 const opts=parseArgs(process.argv.slice(2));
 if(opts.help){console.log(HELP);return;}
 const references=countCatalogReferences(JSON.parse(await readFile(new URL('../model-catalog-electronics.json',import.meta.url),'utf8')));
 const {Client}=await import('pg');
 const client=new Client({connectionString:opts.databaseUrl,application_name:'easyshop-readiness',connectionTimeoutMillis:5000});
 let result;
 try{await client.connect();result=await inspectReadiness(client);}finally{await client.end();}
 if(!result)throw Error('readiness_no_result');
 console.log(JSON.stringify({scope:opts.scope,catalog_reference_models_in_checkout_source:references,...result,
  backup_restore_rehearsal:'not_checked',live_payment_provider:'not_checked'},null,2));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 main().catch(error=>{
  const allowed=new Set(['invalid_arguments','missing_database_url','invalid_database_url','explicit_remote_read_only_required','remote_tls_required',
   'read_only_transaction_unavailable','full_read_scope_required','invalid_catalog_reference_source','readiness_no_result']);
  console.error('Readiness check failed: '+(allowed.has(error?.message)?error.message:'database_or_source_unavailable'));
  process.exitCode=1;
 });
}
