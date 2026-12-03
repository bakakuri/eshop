const fail=(status,message)=>Object.assign(Error(message),{status});
export const normalizeBrandName=name=>name.normalize('NFC').trim().replace(/\s+/gu,' ').toLowerCase();
export async function assertBrandCategory(db,id){
 const {rows:[result]}=await db.query(`WITH RECURSIVE ancestors AS (
  SELECT id,parent_id,enabled FROM shop.categories WHERE id=$1
  UNION SELECT c.id,c.parent_id,c.enabled FROM shop.categories c JOIN ancestors a ON c.id=a.parent_id
 ) SELECT EXISTS (SELECT 1 FROM ancestors WHERE parent_id IS NULL) AND NOT EXISTS (SELECT 1 FROM ancestors WHERE NOT enabled) AS visible,
  EXISTS (SELECT 1 FROM shop.categories WHERE parent_id=$1) AS has_children`,[id]);
 if(!result.visible)throw fail(409,'brand_category_unavailable');
 if(result.has_children)throw fail(409,'brand_category_not_terminal');
}
export async function linkCategoryBrand(db,category,brand){
 await db.query('INSERT INTO shop.category_brands(category_id,brand_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[category,brand]);
}
const hasMapping=async db=>(await db.query("SELECT to_regclass('shop.category_brands') IS NOT NULL AS ready")).rows[0].ready;
export async function adminCategoryBrands(db){
 if(!await hasMapping(db))return (await db.query("SELECT id::text,name,enabled,ARRAY[]::text[] AS \"categoryIds\" FROM shop.brands ORDER BY name,id")).rows;
 return (await db.query(`SELECT b.id::text,b.name,b.enabled,ARRAY(SELECT m.category_id FROM shop.category_brands m WHERE m.brand_id=b.id ORDER BY m.category_id) AS "categoryIds"
  FROM shop.brands b ORDER BY b.name,b.id`)).rows;
}
export async function storefrontCategoryBrands(db){
 if(!await hasMapping(db))return [];
 const {rows}=await db.query(`WITH RECURSIVE visible AS (
  SELECT id,parent_id FROM shop.categories WHERE parent_id IS NULL AND enabled
  UNION SELECT c.id,c.parent_id FROM shop.categories c JOIN visible p ON c.parent_id=p.id WHERE c.enabled
 ) SELECT m.category_id AS "categoryId",b.id::text,b.name
 FROM shop.category_brands m JOIN visible v ON v.id=m.category_id JOIN shop.brands b ON b.id=m.brand_id AND b.enabled
 WHERE NOT EXISTS(SELECT 1 FROM shop.categories child WHERE child.parent_id=m.category_id)
 ORDER BY m.category_id,b.name,b.id`);
 return rows;
}
