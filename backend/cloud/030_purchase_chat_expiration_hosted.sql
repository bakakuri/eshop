-- Hosted Supabase only; run after 028 and 029, not in unextended local PostgreSQL.
-- The job does not send anything externally, process payments, or change legacy orders.
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
SELECT cron.schedule('shopeasy-expire-unpaid-holds','*/2 * * * *','SELECT shop.expire_purchase_chat_holds(60)');
