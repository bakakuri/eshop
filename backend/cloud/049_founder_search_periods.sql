BEGIN;
CREATE OR REPLACE FUNCTION shop.storefront_zero_report(p_days integer) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE current_day date:=(statement_timestamp() AT TIME ZONE 'UTC')::date;
BEGIN
 IF NOT shop.storefront_founder(shop.storefront_search_actor()) OR p_days IS NULL OR p_days NOT IN (7,14,30) THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('days',p_days,'minimum',5,'from',current_day-(p_days-1),'to',current_day,
 'topics',coalesce((
  SELECT jsonb_agg(q ORDER BY q.total DESC,q.topic,q.category,q.discounted) FROM (
   SELECT a.topic,a.category,a.discounts_only AS discounted,sum(a.total)::bigint AS total
   FROM shop.storefront_zero_result_days a WHERE a.day BETWEEN current_day-(p_days-1) AND current_day
   GROUP BY a.topic,a.category,a.discounts_only HAVING sum(a.total)>=5 AND count(*)>=2
   ORDER BY sum(a.total) DESC,a.topic,a.category,a.discounts_only LIMIT 100
  ) q),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION shop.storefront_zero_report(integer) FROM PUBLIC,eshop_public_app;
GRANT EXECUTE ON FUNCTION shop.storefront_zero_report(integer) TO eshop_public_app;
COMMIT;
