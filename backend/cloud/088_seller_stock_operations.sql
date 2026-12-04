CREATE TABLE shop.seller_stock_settings (
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id),
 product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 threshold integer NOT NULL DEFAULT 5 CHECK(threshold BETWEEN 0 AND 1000000),
 barcode text CHECK (barcode ~ '^[A-Za-z0-9._-]{3,80}$'),
 PRIMARY KEY(store_id,product_id), UNIQUE(store_id,barcode)
);
CREATE TABLE shop.seller_restock_queue (
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id),
 product_id text NOT NULL REFERENCES shop.catalog_products(id) ON DELETE CASCADE,
 target integer NOT NULL CHECK(target BETWEEN 1 AND 1000000),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(store_id,product_id)
);
CREATE TABLE shop.seller_stock_movements (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 store_id uuid NOT NULL REFERENCES shop.seller_stores(id),
 product_id text NOT NULL,
 variant_id bigint,
 from_stock integer, to_stock integer, from_reserved integer, to_reserved integer,
 created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX seller_stock_movements_store ON shop.seller_stock_movements(store_id,id DESC);
ALTER TABLE shop.seller_stock_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.seller_restock_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop.seller_stock_movements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON shop.seller_stock_settings,shop.seller_restock_queue,shop.seller_stock_movements FROM PUBLIC,eshop_public_app;
GRANT SELECT,INSERT,UPDATE ON shop.seller_stock_settings TO eshop_owner_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON shop.seller_restock_queue TO eshop_owner_runtime;
GRANT SELECT ON shop.seller_stock_movements TO eshop_owner_runtime;
CREATE POLICY seller_stock_settings_runtime ON shop.seller_stock_settings TO eshop_owner_runtime USING (true);
CREATE POLICY seller_restock_queue_runtime ON shop.seller_restock_queue TO eshop_owner_runtime USING (true);
CREATE POLICY seller_stock_movements_runtime ON shop.seller_stock_movements FOR SELECT TO eshop_owner_runtime USING (true);
CREATE FUNCTION shop.seller_record_stock_movement() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE seller uuid; product text; variant bigint; before_stock integer; before_reserved integer; after_stock integer; after_reserved integer;
BEGIN
 IF TG_OP='UPDATE' AND NEW.on_hand=OLD.on_hand AND NEW.reserved=OLD.reserved THEN RETURN NEW; END IF;
 IF TG_OP<>'INSERT' THEN product:=OLD.product_id; before_stock:=OLD.on_hand; before_reserved:=OLD.reserved; END IF;
 IF TG_OP<>'DELETE' THEN product:=NEW.product_id; after_stock:=NEW.on_hand; after_reserved:=NEW.reserved; END IF;
 IF TG_TABLE_NAME='variant_inventory' THEN
  IF TG_OP='DELETE' THEN variant:=OLD.variant_id; ELSE variant:=NEW.variant_id; END IF;
 END IF;
 SELECT d.seller_id INTO seller FROM shop.product_details d WHERE d.product_id=product AND NOT d.is_demo;
 IF seller IS NOT NULL THEN
  INSERT INTO shop.seller_stock_movements(store_id,product_id,variant_id,from_stock,to_stock,from_reserved,to_reserved)
  VALUES(seller,product,variant,before_stock,after_stock,before_reserved,after_reserved);
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION shop.seller_record_stock_movement() FROM PUBLIC,eshop_public_app,eshop_owner_runtime;
CREATE TRIGGER seller_product_stock_history AFTER INSERT OR UPDATE OR DELETE ON shop.product_inventory
 FOR EACH ROW EXECUTE FUNCTION shop.seller_record_stock_movement();
CREATE TRIGGER seller_variant_stock_history AFTER INSERT OR UPDATE OR DELETE ON shop.variant_inventory
 FOR EACH ROW EXECUTE FUNCTION shop.seller_record_stock_movement();
