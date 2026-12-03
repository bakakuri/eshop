-- Additive index for matching a prior order's item family and quantity.
-- Keep the existing unique key to preserve history and allow rolling deploys.
CREATE INDEX IF NOT EXISTS purchase_chats_reorder_family ON shop.purchase_chat_threads
 (buyer_id, seller_id, founder_id, store_id, product_id, quantity, created_at DESC);
