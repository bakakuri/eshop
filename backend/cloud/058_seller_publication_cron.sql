-- Hosted Supabase only; integration tests call the worker directly.
SELECT cron.schedule('easyshop-seller-publication','* * * * *','SELECT shop.publish_due_seller_listings(25)');
