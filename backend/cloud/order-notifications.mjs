const scope="n.state NOT IN ('purchase_new','purchase_paid','purchase_shipped','purchase_delivered','purchase_buyer_message') OR t.id IS NOT NULL";
const effectiveRead=`CASE WHEN n.state='purchase_buyer_message' AND r.last_read_id >= (
  SELECT m.id FROM shop.purchase_chat_messages m
  WHERE m.thread_id=t.id AND m.sender_id=t.buyer_id AND m.milestone IS NULL AND m.commerce_event IS NULL
  ORDER BY m.id DESC LIMIT 1
 ) THEN coalesce(n.read_at,n.created_at) ELSE n.read_at END`;
export async function accountNoticeList(c,actor,{countOnly=false}={}){
 await c.query("SELECT set_config('eshop.purchase_chat_actor',$1,true),set_config('eshop.profile_actor',$1,true),set_config('eshop.public_founder_v1','on',true)",[actor]);
 const where=`FROM shop.communication_notifications n
  LEFT JOIN shop.purchase_chat_threads t ON n.object_id=t.id AND n.state IN
   ('purchase_new','purchase_paid','purchase_shipped','purchase_delivered','purchase_buyer_message')
  LEFT JOIN shop.purchase_chat_reads r ON r.thread_id=t.id AND r.account_id=$1 AND n.state='purchase_buyer_message'
  WHERE n.user_id=$1 AND (${scope})`;
 const {rows:[result]}=await c.query(`SELECT count(*)::int AS unread_count FROM (
    SELECT n.id ${where} AND n.archived_at IS NULL AND n.read_at IS NULL AND (${effectiveRead}) IS NULL LIMIT 100
   ) unread`,[actor]);
 const unreadCount=result.unread_count;
 if(countOnly)return {unreadCount};
 const {rows:notices}=await c.query(`SELECT n.id::text,n.kind,n.created_at,n.archived_at,t.id AS thread_id,
  CASE WHEN t.id IS NOT NULL THEN n.state ELSE NULL END AS purchase_state,${effectiveRead} AS read_at
  ${where} ORDER BY n.created_at DESC,n.id DESC LIMIT 200`,[actor]);
 return {notices,unreadCount};
}
