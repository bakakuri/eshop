CREATE TABLE shop.taxonomy_requests (
 id uuid PRIMARY KEY,
 requester_id uuid NOT NULL REFERENCES shop.local_users(id),
 seller_id uuid NOT NULL REFERENCES shop.seller_stores(id),
 parent_id text REFERENCES shop.categories(id),
 segments text[] NOT NULL CHECK(cardinality(segments) BETWEEN 0 AND 5),
 brand text NOT NULL CHECK(char_length(brand)<=100),
 note text NOT NULL CHECK(char_length(note)<=1000),
 fingerprint text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 category_id text REFERENCES shop.categories(id),
 brand_id bigint REFERENCES shop.brands(id),
 review_note text NOT NULL DEFAULT '' CHECK(char_length(review_note)<=1000),
 reviewed_by uuid REFERENCES shop.local_users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 reviewed_at timestamptz,
 CHECK(cardinality(segments)>0 OR brand<>''),
 CHECK((status='pending' AND reviewed_at IS NULL AND reviewed_by IS NULL) OR (status<>'pending' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL)),
 CHECK(status='approved' OR (category_id IS NULL AND brand_id IS NULL)),
 CHECK(status<>'approved' OR ((cardinality(segments)=0 OR category_id IS NOT NULL) AND (brand='' OR brand_id IS NOT NULL)))
);
CREATE INDEX taxonomy_request_seller_idx ON shop.taxonomy_requests(seller_id,created_at DESC,id);
CREATE INDEX taxonomy_request_queue_idx ON shop.taxonomy_requests(status,created_at DESC,id);
CREATE UNIQUE INDEX taxonomy_request_pending_key ON shop.taxonomy_requests(seller_id,fingerprint) WHERE status='pending';
ALTER TABLE shop.taxonomy_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.taxonomy_requests FROM PUBLIC,eshop_public_app;
GRANT SELECT,INSERT(id,requester_id,seller_id,parent_id,segments,brand,note,fingerprint),UPDATE(status,category_id,brand_id,review_note,reviewed_by,reviewed_at) ON shop.taxonomy_requests TO eshop_owner_runtime;
CREATE POLICY taxonomy_request_seller_read ON shop.taxonomy_requests FOR SELECT TO eshop_owner_runtime USING (requester_id=nullif(current_setting('eshop.taxonomy_actor',true),'')::uuid);
CREATE POLICY taxonomy_request_founder_read ON shop.taxonomy_requests FOR SELECT TO eshop_owner_runtime USING (EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=nullif(current_setting('eshop.taxonomy_actor',true),'')::uuid AND u.role='admin' AND u.is_founder AND NOT u.blocked));
CREATE POLICY taxonomy_request_seller_create ON shop.taxonomy_requests FOR INSERT TO eshop_owner_runtime WITH CHECK (status='pending' AND requester_id=nullif(current_setting('eshop.taxonomy_actor',true),'')::uuid AND EXISTS(SELECT 1 FROM shop.seller_stores s JOIN shop.local_users u ON u.id=s.owner_id WHERE s.id=taxonomy_requests.seller_id AND s.owner_id=taxonomy_requests.requester_id AND s.status='approved' AND NOT u.blocked));
CREATE POLICY taxonomy_request_founder_review ON shop.taxonomy_requests FOR UPDATE TO eshop_owner_runtime USING (EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=nullif(current_setting('eshop.taxonomy_actor',true),'')::uuid AND u.role='admin' AND u.is_founder AND NOT u.blocked)) WITH CHECK (reviewed_by=nullif(current_setting('eshop.taxonomy_actor',true),'')::uuid AND status IN ('approved','rejected') AND EXISTS(SELECT 1 FROM shop.local_users u WHERE u.id=reviewed_by AND u.role='admin' AND u.is_founder AND NOT u.blocked));
