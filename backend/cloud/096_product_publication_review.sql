BEGIN;
CREATE TABLE shop.product_publication_review (
 product_id text PRIMARY KEY, title text NOT NULL, fingerprint text NOT NULL,
 decision text NOT NULL CHECK(decision IN ('pending','approved','rejected')),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX product_review_pending ON shop.product_publication_review(updated_at DESC) WHERE decision='pending';
ALTER TABLE shop.product_publication_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.product_publication_review FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE FUNCTION shop.publication_fingerprint(p jsonb) RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT encode(sha256(convert_to(jsonb_build_array(p->>'title',p->>'description',p->>'category',p->>'image',p->'images',p->'variants',p->'optionGroups',p->>'brand',p->'specifications',p->>'sellerReturnsPolicy',p->>'sellerWarrantyPolicy')::text,'UTF8')),'hex');
$$;
CREATE FUNCTION shop.review_catalog_publication() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE fp text; headline text; scan text;
BEGIN
 IF TG_OP='DELETE' THEN DELETE FROM shop.product_publication_review WHERE product_id=OLD.id; RETURN OLD; END IF;
 IF NEW.payload->>'status'<>'active' THEN RETURN NEW; END IF;
 headline:=coalesce(NEW.payload->>'title','');
 scan:=lower(headline||' '||coalesce(NEW.payload->>'description','')||' '||coalesce((NEW.payload->'specifications')::text,''));
 IF NOT(scan ~ '\m(cocaine|fentanyl|ammunition|handgun|rifle|stolen account|fake passport)\M' OR scan ~ '(კოკაინი|ფენტანილი|საბრძოლო ვაზნები|ყალბი პასპორტი)') THEN RETURN NEW; END IF;
 fp:=shop.publication_fingerprint(NEW.payload);
 IF EXISTS(SELECT 1 FROM shop.product_publication_review WHERE product_id=NEW.id AND fingerprint=fp AND decision='approved') THEN RETURN NEW; END IF;
 INSERT INTO shop.product_publication_review VALUES(NEW.id,left(headline,160),fp,'pending',clock_timestamp())
 ON CONFLICT(product_id) DO UPDATE SET title=EXCLUDED.title,fingerprint=EXCLUDED.fingerprint,decision='pending',updated_at=EXCLUDED.updated_at
 WHERE shop.product_publication_review.fingerprint<>EXCLUDED.fingerprint;
 NEW.payload:=jsonb_set(NEW.payload,'{status}','"draft"'::jsonb);
 RETURN NEW;
END $$;
CREATE TRIGGER review_catalog_publication BEFORE INSERT OR UPDATE OF payload ON shop.catalog_products FOR EACH ROW EXECUTE FUNCTION shop.review_catalog_publication();
CREATE TRIGGER remove_orphan_publication_review AFTER DELETE ON shop.catalog_products FOR EACH ROW EXECUTE FUNCTION shop.review_catalog_publication();
CREATE FUNCTION shop.founder_publication_review(p_actor uuid,p_id text,p_fp text,p_decision text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE x record;
BEGIN
 IF NOT shop.storefront_founder(p_actor) THEN RETURN NULL; END IF;
 IF p_id IS NULL THEN
  RETURN jsonb_build_object('items',(SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) FROM
   (SELECT q.product_id AS id,q.title,q.fingerprint,q.updated_at AS "updatedAt",p.category,left(coalesce(p.payload->>'description',''),2000) AS description FROM shop.product_publication_review q JOIN shop.catalog_products p ON p.id=q.product_id
    WHERE q.decision='pending' AND p.status='draft' AND q.fingerprint=shop.publication_fingerprint(p.payload)
    ORDER BY q.updated_at DESC,q.product_id LIMIT 60) r));
 END IF;
 IF p_decision NOT IN ('approved','rejected') THEN RETURN '{"error":"invalid"}'::jsonb; END IF;
 SELECT payload,status INTO x FROM shop.catalog_products WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR x.status<>'draft' OR shop.publication_fingerprint(x.payload)<>p_fp THEN RETURN '{"error":"stale"}'::jsonb; END IF;
 UPDATE shop.product_publication_review SET decision=p_decision,updated_at=clock_timestamp()
 WHERE product_id=p_id AND fingerprint=p_fp AND decision='pending';
 IF NOT FOUND THEN RETURN '{"error":"stale"}'::jsonb; END IF;
 INSERT INTO shop.admin_audit(actor_id,action,target) VALUES (p_actor,'product.moderation.'||p_decision,p_id);
 -- Approval grants permission for this exact revision, but does not publish on the seller's behalf.
 RETURN jsonb_build_object('decision',p_decision);
END $$;
REVOKE ALL ON FUNCTION shop.publication_fingerprint(jsonb),shop.review_catalog_publication(),shop.founder_publication_review(uuid,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION shop.founder_publication_review(uuid,text,text,text) TO eshop_owner_runtime;
COMMIT;
