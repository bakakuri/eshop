import {founderCategoryReadiness} from './category-readiness.mjs';
import {founderCatalogOps} from './founder-catalog-ops.mjs';

const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const fail=(status,message)=>Object.assign(Error(message),{status});

export async function founderReleaseReadiness(pool,actor,body=null){
 if(!uuid(actor))throw fail(403,'founder_required');
 if(body!==null){
  if(typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='confirmed,kind,storeId'||
     !uuid(body.storeId)||!['contact','returns'].includes(body.kind)||typeof body.confirmed!=='boolean')
   throw fail(400,'store_launch_invalid');
  const {rows:[row]}=await pool.query('SELECT shop.founder_store_launch_confirm($1,$2,$3,$4) AS result',
   [actor,body.storeId,body.kind,body.confirmed]).catch(error=>{
    if(error.code==='42883')throw fail(503,'store_launch_unavailable');
    throw error;
   });
  if(row?.result?.error==='founder_required')throw fail(403,'founder_required');
  if(row?.result?.error==='store_not_found')throw fail(404,'store_launch_not_found');
  if(row?.result?.ok!==true)throw fail(503,'store_launch_unavailable');
  return {ok:true};
 }
 // The category evaluator checks current founder authorization before any health signals.
 const {categories}=await founderCategoryReadiness(pool,actor);
 const {rows:[db]}=await pool.query(`
 SELECT
   to_regclass('shop.stripe_order_attempts') IS NOT NULL AS stripe_orders,
   to_regprocedure('shop.stripe_save_order_delivery(uuid,jsonb)') IS NOT NULL AS delivery_workflow,
   to_regclass('shop.stripe_order_items') IS NOT NULL AS stripe_items,
   to_regclass('shop.stripe_pickup_agreements') IS NOT NULL AS pickup_agreements,
   to_regclass('shop.stripe_return_evidence') IS NOT NULL AS return_evidence,
   to_regprocedure('shop.founder_commerce_health(uuid)') IS NOT NULL AS commerce_health
 `);
 const hasOrderSchema=db?.stripe_orders===true&&db?.stripe_items===true;
 const [health,catalogReport]=await Promise.all([
  db?.commerce_health?pool.query('SELECT shop.founder_commerce_health($1) AS result',[actor]).then(({rows})=>rows[0]?.result??null):null,
  founderCatalogOps(pool,actor,new URLSearchParams({view:'health',filter:'image'})).catch(()=>null)
 ]);
 if(health?.error==='founder_required')throw fail(403,'founder_required');
 return {
  checkedAt:new Date().toISOString(),
  catalog:{activeRoots:categories.filter(row=>row.enabled).length,availableListings:categories.reduce((n,row)=>n+(row.enabled?row.count:0),0)},
  checkout:{hasOrderSchema,hasDeliverySchema:hasOrderSchema&&db?.delivery_workflow===true,
   hasPickupAgreementSchema:hasOrderSchema&&db?.pickup_agreements===true,hasReturnEvidenceSchema:hasOrderSchema&&db?.return_evidence===true},
  operations:{
   brokenPhotoReferences:Number.isSafeInteger(catalogReport?.stats?.images)?catalogReport.stats.images:null,
   simulationOrderCount:health?.simulationOrderCount??null,
   reconciliations:health?.reconciliation??null,
   launch:health?.launch??null
  },
  // A restore rehearsal does not prove there is a backup of this database.
  recovery:'production_backup_not_verified',
  journeys:{buyer:'requires_release_verification',seller:'requires_release_verification',founder:'requires_release_verification'}
 };
}
