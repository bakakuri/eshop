import {brandPhotoProjection} from './brand-photos.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
export const normalizeBrandName=name=>name.normalize('NFC').trim().replace(/\s+/gu,' ').toLowerCase();
export async function assertBrandCategory(db,id,{terminal=true}={}){
 const {rows:[result]}=await db.query(`WITH RECURSIVE ancestors AS (
  SELECT id,parent_id,enabled FROM shop.categories WHERE id=$1
  UNION SELECT c.id,c.parent_id,c.enabled FROM shop.categories c JOIN ancestors a ON c.id=a.parent_id
 ) SELECT EXISTS (SELECT 1 FROM ancestors WHERE parent_id IS NULL) AND NOT EXISTS (SELECT 1 FROM ancestors WHERE NOT enabled) AS visible,
  EXISTS (SELECT 1 FROM shop.categories WHERE parent_id=$1) AS has_children`,[id]);
 if(!result.visible)throw fail(409,'brand_category_unavailable');
 if(terminal&&result.has_children)throw fail(409,'brand_category_not_terminal');
}
export async function linkCategoryBrand(db,category,brand){
 await db.query('INSERT INTO shop.category_brands(category_id,brand_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[category,brand]);
}
const hasMapping=async db=>(await db.query("SELECT to_regclass('shop.category_brands') IS NOT NULL AS ready")).rows[0].ready;
export async function adminCategoryBrands(db){
 const photo=await brandPhotoProjection(db);
 const categories=await hasMapping(db)?'ARRAY(SELECT m.category_id FROM shop.category_brands m WHERE m.brand_id=b.id ORDER BY m.category_id)':'ARRAY[]::text[]';
 return (await db.query(`SELECT b.id::text,b.name,b.enabled,${categories} AS "categoryIds",${photo.column}
  FROM shop.brands b${photo.join} ORDER BY b.name,b.id`)).rows;
}
export async function setBrandCategories(db,brand,categories){
 if(categories.length){
  const {rows:[result]}=await db.query(`WITH RECURSIVE visible AS (
    SELECT id FROM shop.categories WHERE parent_id IS NULL AND enabled
    UNION SELECT c.id FROM shop.categories c JOIN visible p ON c.parent_id=p.id WHERE c.enabled
   ) SELECT count(*)::int AS matches FROM unnest($1::text[]) AS chosen(id)
   WHERE EXISTS(SELECT 1 FROM visible v WHERE v.id=chosen.id)
   OR EXISTS(SELECT 1 FROM shop.category_brands existing WHERE existing.category_id=chosen.id AND existing.brand_id=$2)`,[categories,brand]);
  if(result.matches!==categories.length)throw fail(409,'brand_category_unavailable');
 }
 await db.query('DELETE FROM shop.category_brands WHERE brand_id=$1 AND NOT(category_id=ANY($2::text[]))',[brand,categories]);
 if(categories.length)await db.query(`INSERT INTO shop.category_brands(category_id,brand_id)
 SELECT id,$1 FROM unnest($2::text[]) AS chosen(id) ON CONFLICT DO NOTHING`,[brand,categories]);
}
export async function assertProductBrandCategory(db,brand,path){
 if(!await hasMapping(db))return; // Preserve older local catalogs during rollout.
 const {rows:[{valid}]}=await db.query(`SELECT EXISTS(
  SELECT 1 FROM shop.category_brands WHERE brand_id=$1 AND category_id=ANY($2::text[])
 ) AS valid`,[brand,path]);
 if(!valid)throw fail(409,'brand_category_mismatch');
}
export function storefrontCategoryBrandsQuery(photo){
 return `WITH RECURSIVE visible AS (
  SELECT id,parent_id FROM shop.categories WHERE parent_id IS NULL AND enabled
  UNION SELECT c.id,c.parent_id FROM shop.categories c JOIN visible p ON c.parent_id=p.id WHERE c.enabled
 ), effective(category_id,brand_id) AS (
  SELECT m.category_id,m.brand_id FROM shop.category_brands m JOIN visible v ON v.id=m.category_id
  UNION SELECT v.id,e.brand_id FROM effective e JOIN visible v ON v.parent_id=e.category_id
 ) SELECT e.category_id AS "categoryId",b.id::text,b.name,${photo.column}
 FROM effective e JOIN shop.brands b ON b.id=e.brand_id AND b.enabled${photo.join}
 WHERE NOT EXISTS(SELECT 1 FROM shop.categories child WHERE child.parent_id=e.category_id)
 ORDER BY e.category_id,b.name,b.id`;
}
export async function storefrontCategoryBrands(db){
 if(!await hasMapping(db))return [];
 const photo=await brandPhotoProjection(db);
 return (await db.query(storefrontCategoryBrandsQuery(photo))).rows;
}
