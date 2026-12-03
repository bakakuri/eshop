-- Convert the already-visible homepage guides to managed records.
ALTER TABLE shop.home_banners ALTER COLUMN image_hash DROP NOT NULL;
ALTER TABLE shop.home_banners ADD COLUMN image_asset text;
ALTER TABLE shop.home_banners ADD CONSTRAINT home_banner_image_source_check CHECK (
    (image_hash IS NOT NULL AND image_asset IS NULL) OR
    (image_hash IS NULL AND image_asset IN ('shopping-bags.png','brand-bags.png') AND image_asset IS NOT NULL)
);
ALTER TABLE shop.home_banners DROP CONSTRAINT home_banners_action_type_check;
ALTER TABLE shop.home_banners ADD CONSTRAINT home_banners_action_type_check CHECK (
 action_type IN ('categories','category','product','offers','new','low-stock','external','store-application')
);
INSERT INTO shop.home_banners(id,image_asset,eyebrow,title,description,cta,badge,theme,action_type,action_target,enabled,position)
SELECT id::uuid,asset,eyebrow,title,description,cta,'',theme,action_type,'',true,position
FROM (VALUES
 ('452d1420-72df-4edd-b601-9a6f2e8170a0','shopping-bags.png','ShopEasy','იპოვე შენი კატეგორია','მოდიდან ტექნიკამდე','დაათვალიერე კატეგორიები →','hero-bags','categories',0),
 ('452d1420-72df-4edd-b601-9a6f2e8170a1','brand-bags.png','პარტნიორი მაღაზიები','გააცანი შენი მაღაზია','გამოგზავნე მაღაზიის განაცხადი','მაღაზიის რეგისტრაცია →','hero-tech','store-application',1)
) AS seed(id,asset,eyebrow,title,description,cta,theme,action_type,position)
WHERE NOT EXISTS (SELECT 1 FROM shop.home_banners);
