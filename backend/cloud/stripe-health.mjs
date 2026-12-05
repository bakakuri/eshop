// Operator-only aggregate snapshot. Never expose this through a public API.
export async function readStripeHealth(db,mode){
 if(!['sandbox','live'].includes(mode))throw new Error('Stripe monitoring mode must be explicit');
 const {rows:[counts]}=await db.query(`
  WITH attempts AS (SELECT * FROM shop.stripe_order_attempts WHERE provider_mode=$1)
  SELECT
   (SELECT count(*)::int FROM attempts WHERE status='reserved' AND expires_at<now()-interval '10 minutes') AS "overdueHolds",
   (SELECT count(*)::int FROM attempts WHERE reconcile_failures>=3 OR dispute_failures>=3) AS "repeatedPaymentChecks",
   (SELECT count(*)::int FROM shop.stripe_refund_jobs r JOIN shop.stripe_order_items i ON i.order_id=r.order_id
     JOIN attempts a USING(checkout_id) WHERE r.status IN ('queued','pending','requires_action')
       AND (r.created_at<now()-interval '30 minutes' OR r.reconcile_failures>=3)) AS "refundsToCheck",
   (SELECT count(*)::int FROM shop.stripe_card_disputes d JOIN attempts a USING(checkout_id)
      WHERE d.status IN ('needs_response','warning_needs_response')) AS "disputesToReview",
   (SELECT count(*)::int FROM shop.stripe_checkout_reconciliation r JOIN attempts a USING(checkout_id)
      WHERE r.created_at>now()-interval '24 hours') AS "recentExceptions"
 `,[mode]);
 return counts;
}
