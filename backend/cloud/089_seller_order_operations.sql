CREATE TABLE shop.seller_order_staff (
 store_id uuid REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 user_id uuid REFERENCES shop.local_users(id) ON DELETE CASCADE,
 PRIMARY KEY(store_id,user_id)
);
CREATE TABLE shop.seller_reply_templates (
 store_id uuid REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 id uuid NOT NULL,
 label text NOT NULL CHECK(length(btrim(label)) BETWEEN 1 AND 80),
 body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 1500),
 PRIMARY KEY(store_id,id)
);
CREATE TABLE shop.seller_business_hours (
 store_id uuid PRIMARY KEY REFERENCES shop.seller_stores(id) ON DELETE CASCADE,
 zone text NOT NULL CHECK(length(zone) BETWEEN 1 AND 100),
 days jsonb NOT NULL CHECK(jsonb_typeof(days)='array' AND jsonb_array_length(days)=7)
);
ALTER TABLE shop.seller_order_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.seller_reply_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.seller_business_hours ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.seller_order_staff,shop.seller_reply_templates,shop.seller_business_hours FROM PUBLIC,eshop_public_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON shop.seller_order_staff,shop.seller_reply_templates,shop.seller_business_hours TO eshop_owner_runtime;
CREATE POLICY seller_order_staff_runtime ON shop.seller_order_staff TO eshop_owner_runtime USING(true);
CREATE POLICY seller_reply_templates_runtime ON shop.seller_reply_templates TO eshop_owner_runtime USING(true);
CREATE POLICY seller_business_hours_runtime ON shop.seller_business_hours TO eshop_owner_runtime USING(true);

CREATE INDEX seller_order_manifest_activity ON shop.purchase_chat_threads(store_id,updated_at DESC,id)
 WHERE milestone IN ('paid','preparing','shipped','delivered');

-- Only an operational manifest. No buyer identity/contact, messages, financials or arbitrary snapshot fields.
CREATE FUNCTION shop.seller_order_manifest(actor uuid) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object(
 'stores',coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'name',s.name))
  FROM shop.seller_stores s WHERE s.status='approved' AND EXISTS (SELECT 1 FROM shop.local_users u WHERE u.id=s.owner_id AND NOT u.blocked)
  AND (s.owner_id=actor OR EXISTS(SELECT 1 FROM shop.seller_order_staff x WHERE x.store_id=s.id AND x.user_id=actor))
  AND EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=actor AND NOT u.blocked)),'[]'::jsonb),
 'orders',coalesce((SELECT jsonb_agg(q.summary ORDER BY q.at DESC) FROM (
 SELECT t.updated_at AS at,jsonb_build_object('id',t.id,'storeId',s.id,'storeName',s.name,'status',t.milestone,'updatedAt',t.updated_at,
  'items',(SELECT jsonb_agg(jsonb_build_object('sku',left(coalesce(i->>'sku',i->>'code',i->>'id'),160),'title',left(coalesce(i->>'title',i->>'name'),160),
   'quantity',coalesce(i->'quantity',to_jsonb(t.quantity)),
   'options',(SELECT jsonb_agg(jsonb_build_object('label',left(x->>'label',100),'value',left(x->>'valueId',100)))
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(i->'selected')='array' THEN i->'selected' ELSE '[]'::jsonb END) x)))
   FROM jsonb_array_elements(CASE WHEN jsonb_typeof(t.snapshot->'items')='array' THEN t.snapshot->'items' ELSE jsonb_build_array(t.snapshot) END) i)) AS summary
 FROM shop.purchase_chat_threads t JOIN shop.seller_stores s ON s.id=t.store_id
 LEFT JOIN shop.purchase_chat_commerce c ON c.thread_id=t.id
 WHERE s.status='approved' AND t.seller_id=s.owner_id AND t.milestone IN ('paid','preparing','shipped','delivered')
 AND c.cancellation->>'status' IS DISTINCT FROM 'approved'
 AND EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=s.owner_id AND NOT u.blocked)
 AND (s.owner_id=actor OR EXISTS(SELECT 1 FROM shop.seller_order_staff x WHERE x.store_id=s.id AND x.user_id=actor))
 AND EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=actor AND NOT u.blocked)
 ORDER BY t.updated_at DESC,t.id LIMIT 100
 ) q),'[]'::jsonb));
$$;
REVOKE ALL ON FUNCTION shop.seller_order_manifest(uuid) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.seller_order_manifest(uuid) TO eshop_owner_runtime;
