import {assertBrandCategory,linkCategoryBrand} from './category-brands.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});

export async function assertTaxonomyFounder(c,actor){
 const {rows:[founder]}=await c.query("SELECT id FROM shop.local_users WHERE id=$1 AND role='admin' AND is_founder AND NOT blocked",[actor]);
 if(!founder)throw fail(403,'founder_required');
}
export async function activeCategoryParent(c,id){
 const {rows:[result]}=await c.query(`WITH RECURSIVE a AS (
  SELECT id,parent_id,enabled FROM shop.categories WHERE id=$1
  UNION SELECT c.id,c.parent_id,c.enabled FROM shop.categories c JOIN a ON c.id=a.parent_id
 ) SELECT (SELECT id FROM a WHERE parent_id IS NULL) AS root_id,
  NOT EXISTS(SELECT 1 FROM a WHERE NOT enabled) AS enabled`,[id]);
 return result.root_id&&result.enabled?result.root_id:null;
}
export async function moveCategory(c,id,parent){
 const {rows:[source]}=await c.query('SELECT parent_id,root_id FROM shop.categories WHERE id=$1 FOR UPDATE',[id]);
 if(!source)throw fail(404,'category_not_found');
 if(source.parent_id===null)throw fail(409,'category_root_move_forbidden');
 const {rows:[{cycle}]}=await c.query(`WITH RECURSIVE subtree(id) AS (
  SELECT id FROM shop.categories WHERE id=$1
  UNION SELECT x.id FROM shop.categories x JOIN subtree s ON x.parent_id=s.id
 ) SELECT EXISTS(SELECT 1 FROM subtree WHERE id=$2) AS cycle`,[id,parent]);
 if(cycle)throw fail(409,'category_move_cycle');
 const root=await activeCategoryParent(c,parent);
 if(!root)throw fail(409,'category_parent_unavailable');
 if(source.parent_id===parent)return;
 await c.query(`SET CONSTRAINTS shop.categories_parent_id_root_id_fkey,shop.product_details_category_id_root_id_fkey DEFERRED`);
 await c.query(`WITH RECURSIVE subtree(id) AS (
  SELECT id FROM shop.categories WHERE id=$1
  UNION SELECT x.id FROM shop.categories x JOIN subtree s ON x.parent_id=s.id
 ) UPDATE shop.categories c SET root_id=$3,parent_id=CASE WHEN c.id=$1 THEN $2 ELSE c.parent_id END
 FROM subtree s WHERE c.id=s.id`,[id,parent,root]);
 // Build root-to-parent and parent-to-leaf paths from the new actual category tree.
 await c.query(`WITH RECURSIVE lineage AS (
  SELECT c.id,c.parent_id,ARRAY[c.id] ids,ARRAY[c.title] titles FROM shop.categories c WHERE c.id=$1
  UNION ALL SELECT p.id,p.parent_id,p.id||a.ids,p.title||a.titles FROM shop.categories p JOIN lineage a ON p.id=a.parent_id
 ), subtree AS (
  SELECT $1::text id,l.ids,l.titles FROM lineage l WHERE l.parent_id IS NULL
  UNION ALL SELECT c.id,s.ids||c.id,s.titles||c.title FROM shop.categories c JOIN subtree s ON c.parent_id=s.id
 ), corrected AS (
  UPDATE shop.product_details d SET root_id=$2 FROM subtree s WHERE d.category_id=s.id RETURNING d.product_id,d.category_id
 )
 UPDATE shop.catalog_products p SET payload=p.payload||jsonb_build_object(
  'category',$2::text,'categoryLabel',s.titles[1],'taxonomyPathIds',s.ids,'taxonomyPath',s.titles,
  'taxonomyNodeId',d.category_id,'subcategoryId',d.category_id)
 FROM corrected d JOIN subtree s ON s.id=d.category_id WHERE p.id=d.product_id`,[id,root]);
 await c.query(`SET CONSTRAINTS shop.categories_parent_id_root_id_fkey,shop.product_details_category_id_root_id_fkey IMMEDIATE`);
}
export async function deleteEmptyCategory(c,id){
 if(!(await c.query('SELECT 1 FROM shop.categories WHERE id=$1 FOR UPDATE',[id])).rowCount)throw fail(404,'category_not_found');
 if((await c.query('SELECT 1 FROM shop.categories WHERE parent_id=$1 LIMIT 1',[id])).rowCount)throw fail(409,'category_not_empty');
 // Restrictive foreign keys protect products (including archived/drafts), brand assignments, seller requests, and popularity.
 try{await c.query('DELETE FROM shop.categories WHERE id=$1',[id]);}
 catch(e){if(['23503','23001'].includes(e.code))throw fail(409,'category_in_use');throw e;}
}
export async function changeBrandAssignment(c,brand,source,destination){
 if(!(await c.query('SELECT 1 FROM shop.category_brands WHERE category_id=$1 AND brand_id=$2',[source,brand])).rowCount)throw fail(404,'brand_assignment_not_found');
 if(destination){
  await assertBrandCategory(c,destination);
  if(!(await c.query('SELECT 1 FROM shop.brands WHERE id=$1 AND enabled',[brand])).rowCount)throw fail(409,'brand_must_be_enabled');
  if(destination===source)return;
  await linkCategoryBrand(c,destination,brand);
 }
 await c.query('DELETE FROM shop.category_brands WHERE category_id=$1 AND brand_id=$2',[source,brand]);
}
