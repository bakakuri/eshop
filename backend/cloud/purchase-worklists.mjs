const actorIdPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const listLimit=20;
const bucketNames=['buyer','needsReply','acceptPayment','send'];
const setActor=`SELECT set_config('eshop.purchase_chat_actor',$1,true),set_config('eshop.profile_actor',$1,true),set_config('eshop.public_founder_v1','on',true)`;

// Read-only and actor-scoped: this must run through the public app role, not the owner pool.
const worklistsSql=`
WITH visible AS MATERIALIZED (
  SELECT t.id,t.buyer_id,t.seller_id,t.founder_id,t.store_id,t.updated_at,t.milestone,
    left(t.snapshot->>'title',160) AS title,
    CASE WHEN c.hold_state='active' AND c.hold_expires_at<=now() THEN 'expired' ELSE c.hold_state END AS hold_state,
    c.hold_expires_at,
    coalesce(c.cancellation->>'status'='approved',false) AS cancelled,
    coalesce(c.cancellation->>'status'='pending',false) AS cancel_pending,
    coalesce(c.return_request->>'status'='pending',false) AS return_pending,
    EXISTS (SELECT 1 FROM shop.purchase_chat_closures x WHERE x.thread_id=t.id) AS closed,
    (r.account_id IS NULL) AS never_read,
    coalesce(r.last_read_id,0) AS last_read_id
  FROM shop.purchase_chat_threads t
  LEFT JOIN shop.purchase_chat_reads r ON r.thread_id=t.id AND r.account_id=$1
  LEFT JOIN shop.purchase_chat_commerce c ON c.thread_id=t.id
  WHERE (t.buyer_id=$1 OR t.seller_id=$1 OR t.founder_id=$1)

), flags AS MATERIALIZED (
  SELECT v.*,
    EXISTS (
      SELECT 1 FROM shop.purchase_chat_messages m
      WHERE m.thread_id=v.id AND m.id>v.last_read_id
        AND m.sender_id<>$1
        AND (m.milestone IS NOT NULL OR m.commerce_event IS NOT NULL)
    ) AS stage_unread,
    (v.buyer_id<>$1 AND v.never_read OR EXISTS (
      SELECT 1 FROM shop.purchase_chat_messages m
      WHERE m.thread_id=v.id AND m.id>v.last_read_id AND m.sender_id<>$1
        AND m.milestone IS NULL AND m.commerce_event IS NULL
    )) AS reply_unread
  FROM visible v WHERE NOT v.closed
), active_seller AS MATERIALIZED (
  SELECT v.* FROM visible v
  WHERE v.seller_id=$1 AND v.buyer_id<>$1 AND NOT v.cancelled AND (v.return_pending OR (NOT v.closed AND v.milestone<>'delivered'))
    AND shop.purchase_chat_can_reply(v.buyer_id,v.seller_id,v.founder_id,v.store_id)
), queue AS (
  SELECT v.id,v.title,v.updated_at,v.milestone,v.hold_state,v.hold_expires_at,
    CASE
      WHEN v.cancel_pending OR v.return_pending OR v.hold_state='expired' THEN 'needsReply'
      WHEN v.milestone='awaiting_payment' AND v.hold_state IS DISTINCT FROM 'expired' THEN 'acceptPayment'
      WHEN v.milestone IN ('paid','preparing') THEN 'send'
      WHEN coalesce(last_human.sender_id<>$1,v.milestone='requested') THEN 'needsReply'
    END AS bucket
  FROM active_seller v
  LEFT JOIN LATERAL (
    SELECT m.sender_id FROM shop.purchase_chat_messages m
    WHERE m.thread_id=v.id AND m.milestone IS NULL AND m.commerce_event IS NULL
    ORDER BY m.id DESC LIMIT 1
  ) last_human ON true
  UNION ALL
  SELECT v.id,v.title,v.updated_at,v.milestone,v.hold_state,v.hold_expires_at,'buyer'
  FROM visible v WHERE v.buyer_id=$1 AND NOT v.closed AND NOT v.cancelled AND v.milestone<>'delivered'
), ranked AS (
  SELECT q.*,row_number() OVER (PARTITION BY q.bucket ORDER BY q.updated_at DESC,q.id) AS position,
    count(*) OVER (PARTITION BY q.bucket)::int AS bucket_total
  FROM queue q WHERE q.bucket IS NOT NULL
)
SELECT
 (SELECT count(*)::int FROM flags f WHERE f.stage_unread) AS stage_updates,
 (SELECT count(*)::int FROM flags f WHERE f.reply_unread AND NOT f.stage_unread) AS replies,
 coalesce((SELECT jsonb_agg(jsonb_build_object(
   'id',r.id,'title',r.title,'stage',r.milestone,'holdState',r.hold_state,
   'expiresAt',r.hold_expires_at,'updatedAt',r.updated_at,'bucket',r.bucket,'total',r.bucket_total
 ) ORDER BY r.bucket,r.position) FROM ranked r WHERE r.position<=$2),'[]'::jsonb) AS items
`;

export async function purchaseWorklists(pool,actor){
 if(typeof actor!=='string'||!actorIdPattern.test(actor))throw Object.assign(Error('authentication_required'),{status:401});
 const db=await pool.connect();
 try{
  await db.query('BEGIN READ ONLY');
  await db.query(setActor,[actor]);
  const {rows:[row]}=await db.query(worklistsSql,[actor,listLimit]);
  const out={
   buyer:{active:[],total:0},
   seller:{needsReply:[],acceptPayment:[],send:[],totals:{needsReply:0,acceptPayment:0,send:0}},
   unread:{stageUpdates:row.stage_updates,replies:row.replies,total:row.stage_updates+row.replies}
  };
  for(const entry of row.items){
   const {bucket,total,...item}=entry;
   if(!bucketNames.includes(bucket))continue;
   if(bucket==='buyer'){out.buyer.active.push(item);out.buyer.total=total;}
   else{out.seller[bucket].push(item);out.seller.totals[bucket]=total;}
  }
  await db.query('COMMIT');
  return out;
 }catch(error){try{await db.query('ROLLBACK');}catch{}throw error;}
 finally{db.release();}
}
