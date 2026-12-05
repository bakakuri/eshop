import {founderCategoryReadiness} from './category-readiness.mjs';

export async function founderReleaseReadiness(pool,actor){
 // The category evaluator performs its own founder check in a read-only transaction.
 const {categories}=await founderCategoryReadiness(pool,actor);
 const {rows:[db]}=await pool.query(`
 SELECT
   to_regclass('shop.stripe_order_attempts') IS NOT NULL AS stripe_orders,
   to_regprocedure('shop.stripe_save_order_delivery(uuid,jsonb)') IS NOT NULL AS delivery_workflow,
   to_regclass('shop.stripe_order_items') IS NOT NULL AS stripe_items,
   to_regclass('shop.stripe_pickup_agreements') IS NOT NULL AS pickup_agreements,
   to_regclass('shop.stripe_return_evidence') IS NOT NULL AS return_evidence
 `);
 const hasOrderSchema=db?.stripe_orders===true&&db?.stripe_items===true;
 return {
  checkedAt:new Date().toISOString(),
  catalog:{activeRoots:categories.filter(row=>row.enabled).length,availableListings:categories.reduce((n,row)=>n+(row.enabled?row.count:0),0)},
  checkout:{hasOrderSchema,hasDeliverySchema:hasOrderSchema&&db?.delivery_workflow===true,
   hasPickupAgreementSchema:hasOrderSchema&&db?.pickup_agreements===true,hasReturnEvidenceSchema:hasOrderSchema&&db?.return_evidence===true},
  // A restore rehearsal does not prove there is a backup of this database.
  recovery:'production_backup_not_verified',
  journeys:{buyer:'requires_release_verification',seller:'requires_release_verification',founder:'requires_release_verification'}
 };
}
