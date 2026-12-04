BEGIN;
CREATE TABLE shop.business_logistics_directory (
 id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id),
 kind text NOT NULL CHECK (kind IN ('warehouse','courier')),
 name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
 country text NOT NULL CHECK (country ~ '^[A-Z]{2}$'),
 city text NOT NULL CHECK (char_length(btrim(city)) BETWEEN 1 AND 100),
 detail text NOT NULL DEFAULT '' CHECK (char_length(detail)<=300),
 enabled boolean NOT NULL DEFAULT true,
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 UNIQUE(store_id,kind,id)
);
CREATE UNIQUE INDEX business_logistics_name_idx ON shop.business_logistics_directory(store_id,kind,lower(name));
ALTER TABLE shop.business_logistics_directory ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.business_logistics_directory FROM PUBLIC,eshop_public_app,eshop_owner_runtime;

CREATE FUNCTION shop.founder_business_logistics(p_actor uuid,p_change jsonb DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_id uuid; v_store uuid; v_kind text; v_enabled boolean;
BEGIN
 IF NOT coalesce(shop.storefront_founder(p_actor),false) THEN RETURN NULL; END IF;
 IF p_change IS NOT NULL THEN
  IF jsonb_typeof(p_change) <> 'object' OR NOT (p_change ?& ARRAY['action','storeId','kind','name','country','city','detail','enabled'])
   OR (p_change-ARRAY['action','storeId','kind','name','country','city','detail','enabled','id','version'])<>'{}'::jsonb
   OR coalesce(p_change->>'action','')<>'save' OR jsonb_typeof(p_change->'enabled') IS DISTINCT FROM 'boolean'
   OR coalesce(p_change->>'kind','') NOT IN ('warehouse','courier') THEN
   RAISE EXCEPTION 'Invalid logistics record' USING ERRCODE='22023';
  END IF;
  v_store:=(p_change->>'storeId')::uuid; v_kind:=p_change->>'kind'; v_enabled:=(p_change->>'enabled')::boolean;
  IF v_kind='warehouse' AND coalesce(char_length(btrim(p_change->>'detail')),0)=0 THEN
   RAISE EXCEPTION 'Missing warehouse address' USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM shop.seller_stores WHERE id=v_store AND status='approved') THEN
   RETURN '{"error":"logistics_unavailable_store"}'::jsonb;
  END IF;
  PERFORM pg_advisory_xact_lock(101091);
  IF p_change ? 'id' THEN
   UPDATE shop.business_logistics_directory
     SET name=p_change->>'name',country=p_change->>'country',city=p_change->>'city',detail=p_change->>'detail',
      enabled=v_enabled,updated_at=clock_timestamp()
     WHERE id=(p_change->>'id')::uuid AND store_id=v_store AND kind=v_kind
      AND date_trunc('milliseconds',updated_at)=(p_change->>'version')::timestamptz RETURNING id INTO v_id;
   IF NOT FOUND THEN RETURN '{"error":"logistics_stale"}'::jsonb; END IF;
  ELSE
   IF (SELECT count(*) FROM shop.business_logistics_directory)>=500 THEN RETURN '{"error":"logistics_limit"}'::jsonb; END IF;
   INSERT INTO shop.business_logistics_directory(store_id,kind,name,country,city,detail,enabled)
    VALUES(v_store,v_kind,p_change->>'name',p_change->>'country',p_change->>'city',p_change->>'detail',v_enabled)
    RETURNING id INTO v_id;
  END IF;
  INSERT INTO shop.admin_audit(actor_id,action,target) VALUES (p_actor,'logistics.'||v_kind||'.save',v_id::text);
 END IF;
 RETURN jsonb_build_object(
   'stores',(SELECT coalesce(jsonb_agg(to_jsonb(st) ORDER BY st.name,st.id),'[]'::jsonb)
      FROM (SELECT id,name FROM shop.seller_stores WHERE status='approved' ORDER BY name,id LIMIT 200) st),
   'records',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'storeId',r.store_id,
      'kind',r.kind,'name',r.name,'country',r.country,'city',r.city,'detail',r.detail,'enabled',r.enabled,
      'version',to_char(r.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) ORDER BY r.name,r.id),'[]'::jsonb)
      FROM shop.business_logistics_directory r JOIN shop.seller_stores st ON st.id=r.store_id AND st.status='approved'));
END $$;
REVOKE ALL ON FUNCTION shop.founder_business_logistics(uuid,jsonb) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.founder_business_logistics(uuid,jsonb) TO eshop_owner_runtime;
COMMIT;
