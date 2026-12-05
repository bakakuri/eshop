import {sellerLiveRevision} from '../cloud/seller-live-revisions.mjs';
import {sellerImportPlan,sellerImportSummary} from '../cloud/seller-import.mjs';
import {copySellerListing,inspectSellerListing,scheduleSellerListing} from '../cloud/seller-listing-tools.mjs';
import {sellerBulkApply} from '../cloud/seller-bulk.mjs';
import {changeSellerEditorDraft,readSellerEditorDraft} from '../cloud/seller-editor-drafts.mjs';
import {brandPhotoChange,setBrandPhoto} from '../cloud/brand-photos.mjs';
import {activeCategoryParent,assertTaxonomyFounder,changeBrandAssignment,deleteEmptyCategory,moveCategory} from '../cloud/taxonomy-management.mjs';
import {adminCategoryBrands,assertBrandCategory,assertProductBrandCategory,linkCategoryBrand,normalizeBrandName,setBrandCategories} from '../cloud/category-brands.mjs';
import {assertSellerPhotoLimit,assertSellerListingMedia,checkSellerCatalogInput,scopedSellerImages,sellerCatalogRead,sellerMediaPreview} from '../cloud/seller-catalog.mjs';
import {bulkShipmentTransition} from './local-logistics.mjs';
import {refundCancelledOrder} from './local-finance.mjs';
import {sellerDashboard,sellerApplications,reviewSeller} from './local-marketplace.mjs';
import {randomUUID} from 'node:crypto';
import {validateImage,mediaList,uploadMedia,archiveMedia} from './local-media.mjs';
import {gallery,normalizeOptions,saveOptions,liveProducts} from './product-options.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const str=(v,max=160)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw fail(400,'invalid_text');return v.trim();};
const slug=v=>{if(typeof v!=='string'||!(/^[a-z0-9][a-z0-9_-]{0,159}$/).test(v))throw fail(400,'invalid_id');return v;};
const integer=v=>{if(!Number.isInteger(v)||v<0||v>1000000)throw fail(400,'invalid_stock');return v;};
const price=v=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>1000000||Math.abs(v*100-Math.round(v*100))>0.00001)throw fail(400,'invalid_price');return v;};
const boolean=v=>{if(typeof v!=='boolean')throw fail(400,'invalid_boolean');return v;};
const uuid=v=>{if(typeof v!=='string'||!(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i).test(v))throw fail(400,'invalid_id');return v;};
const can=(role,section)=>role==='admin'||(section==='overview'&&['catalog_manager','order_manager'].includes(role))||(role==='catalog_manager'&&section==='catalog')||(role==='order_manager'&&section==='orders');
export function localAdmin(pool,{mediaMaxBytes=8388608,hostedSellerMedia=false}={}){
 async function tx(actor,section,fn,sellerMode=false,expectedRole=null,scopedSeller=false,serialize=true){
  const c=await pool.connect();try{
   await c.query('BEGIN');
   // Serialize admin operations and check current privileges inside the transaction.
   if(serialize)await c.query('SELECT pg_advisory_xact_lock(406000)');
   const {rows:[a]}=await c.query('SELECT role,blocked FROM shop.local_users WHERE id=$1 FOR SHARE',[actor]);
   if(!a||a.blocked||(expectedRole!==null&&a.role!==expectedRole))throw fail(403,'forbidden');
   let sellerId=null;
   if(sellerMode){const {rows:[s]}=await c.query("SELECT id FROM shop.seller_stores WHERE owner_id=$1 AND status='approved' FOR SHARE",[actor]);if(!s||section!=='catalog')throw fail(403,scopedSeller?'seller_not_approved':'forbidden');sellerId=s.id;}
   else if(!can(a.role,section))throw fail(403,'forbidden');
   if(hostedSellerMedia&&!sellerMode)await c.query("SELECT set_config('eshop.admin_history_actor',$1,true)",[actor]);
   const r=await fn(c,a.role,sellerId);await c.query('COMMIT');return r;
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 async function catalog(c,role){
  const products=(await c.query("SELECT p.payload,i.on_hand,i.reserved,i.verified,d.category_id,d.brand_id::text,d.seller_id::text FROM shop.catalog_products p JOIN shop.product_inventory i ON i.product_id=p.id JOIN shop.product_details d ON d.product_id=p.id ORDER BY p.id")).rows.map(r=>({...r.payload,stock:r.on_hand,reserved:r.reserved,verified:r.verified,categoryId:r.category_id,brandId:r.brand_id,sellerId:r.seller_id}));
  const categories=(await c.query('SELECT * FROM shop.categories ORDER BY position,id')).rows;
  const brands=await adminCategoryBrands(c);
  return {products:await liveProducts(c,products,{available:false}),categories,brands,media:await mediaList(c,hostedSellerMedia?(role==='admin'?'founder':'staff'):null)};
 }
 async function orderList(c,role){const contact=role==='admin'?'u.email,u.display_name,':"''::text AS email,''::text AS display_name,";return (await c.query("SELECT o.id,o.status,o.created_at,o.total_pence::text,"+contact+"(SELECT count(*)::int FROM shop.local_order_lines l WHERE l.order_id=o.id) AS line_count FROM shop.local_orders o JOIN shop.local_users u ON u.id=o.user_id ORDER BY o.created_at DESC")).rows;}
 async function userList(c){return (await c.query("SELECT id,email,display_name,role,blocked,created_at FROM shop.local_users ORDER BY created_at DESC")).rows;}
 async function dashboard(c,role){
  const result={role};
  if(can(role,'catalog'))Object.assign(result,await catalog(c,role));
  if(can(role,'orders'))result.orders=await orderList(c,role);
  if(role==='admin'){result.users=await userList(c);result.sellers=await sellerApplications(c);result.audit=(await c.query('SELECT action,target,actor_id,created_at FROM shop.admin_audit ORDER BY id DESC LIMIT 100')).rows;}
  return result;
 }
 const service={
  sellerCatalog:actor=>tx(actor,'catalog',async(c,_role,sellerId)=>({...await sellerCatalogRead(c,sellerId),editorDraft:await readSellerEditorDraft(c,sellerId,actor)}),true,null,true,false),
  sellerMedia:(actor,hash)=>tx(actor,'catalog',(c,_role,sellerId)=>sellerMediaPreview(c,sellerId,hash),true,null,true,false),
  sellerCatalogChange:(actor,body)=>{
   const b=checkSellerCatalogInput(body);
   if(b.entity==='revision')return tx(actor,'catalog',async(c,_role,sellerId)=>({liveRevision:await sellerLiveRevision(c,sellerId,actor,b.action,b.data)}),true,null,true,!['read','qr'].includes(b.action));
   if(b.entity==='draft')return tx(actor,'catalog',async(c,_role,sellerId)=>({editorDraft:await changeSellerEditorDraft(c,sellerId,actor,b.action,b.data)}),true,null,true,false);
   if(b.entity==='bulk')return tx(actor,'catalog',async(c,_role,sellerId)=>{
    const preview=b.action==='preview', result=await sellerBulkApply(c,sellerId,actor,b.data,{preview});
    return {...await sellerCatalogRead(c,sellerId),editorDraft:await readSellerEditorDraft(c,sellerId,actor),...(preview?{bulkPreview:result}:{bulkUpdated:result})};
   },true,null,true);
   if(b.entity==='product'&&['quality','duplicate','schedule','unschedule'].includes(b.action))
    return tx(actor,'catalog',async(c,_role,sellerId)=>{
     const {id,publishAt}=b.data;
     const {rows:[row]}=await c.query('SELECT p.payload,d.is_demo FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id WHERE p.id=$1 AND d.seller_id=$2',[id,sellerId]);
     if(!row||row.is_demo)throw fail(404,'not_found');
     let meta={};
     if(b.action==='quality')meta.quality=await inspectSellerListing(c,sellerId,id,row.payload);
     else if(b.action==='duplicate')meta.duplicateId=await copySellerListing(c,sellerId,id,row.payload);
     else if(b.action==='schedule'){
      if((await inspectSellerListing(c,sellerId,id,row.payload)).issues.length)throw fail(409,'seller_quality_failed');
      await scheduleSellerListing(c,actor,sellerId,id,publishAt);
     }else await c.query('DELETE FROM shop.seller_scheduled_publications WHERE product_id=$1 AND seller_id=$2',[id,sellerId]);
     if(b.action!=='quality')await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actor,'seller.product.'+b.action,meta.duplicateId??id]);
     return {...await sellerCatalogRead(c,sellerId),editorDraft:await readSellerEditorDraft(c,sellerId,actor),...meta};
    },true,null,true);

   return service.change(actor,b,true,null,true);
  },
  get:(actor,expectedRole=null)=>tx(actor,'overview',async(c,role)=>dashboard(c,role),false,expectedRole),
  async pendingStoreCount(actor){
   // Use one query, not the dashboard's write lock; confirm the founder again on the restricted owner connection.
   const {rows:[result]}=await pool.query("SELECT (SELECT count(*)::int FROM shop.seller_stores WHERE status='pending') AS pending FROM shop.local_users WHERE id=$1 AND role='admin' AND is_founder AND NOT blocked",[actor]);
   if(!result)throw fail(403,'founder_required');
   return result.pending;
  },
  // overview is available to any staff role; tx handles section check below.
  change:(actor,b,sellerMode=false,expectedRole=null,scopedSeller=false)=>{
   if(hostedSellerMedia&&expectedRole!=='admin'&&['category','brand'].includes(b.entity))throw fail(403,'founder_required');
   if(expectedRole==='order_manager'&&(b.entity!=='order'||b.action!=='status'||!['prepared','shipped','delivered'].includes(b.data?.status)))throw fail(403,'forbidden');
   const sections={'seller-import':'catalog',product:'catalog',category:'catalog',brand:'catalog',user:'users',order:'orders',media:'catalog',import:'catalog',seller:'users'};const section=Object.hasOwn(sections,b.entity)?sections[b.entity]:null;
   if(!section)throw fail(400,'invalid_entity');
   if(b.entity==='seller-import'&&(!scopedSeller||!hostedSellerMedia))throw fail(403,'forbidden');
   if(sellerMode&&b.entity!=='product'&&!(scopedSeller&&['media','seller-import'].includes(b.entity)))throw fail(403,'forbidden');
   return tx(actor,section,async(c,role,sellerId)=>{
    async function mutate(b,importId=null){
    const action=b.action,d=b.data||{};if(typeof d!=='object'||Array.isArray(d))throw fail(400,'invalid_data');let target='';
    if(b.entity==='seller'){
     if(action!=='review')throw fail(400,'invalid_action');target=await reviewSeller(c,d);
    }else if(b.entity==='import'){
     if(action!=='save'||!Array.isArray(d.products)||!d.products.length||d.products.length>100||d.products.some(p=>!p||typeof p.id!=='string')||new Set(d.products.map(p=>p.id)).size!==d.products.length)throw fail(400,'invalid_import');
     for(const product of [...d.products].sort((a,b)=>a.id.localeCompare(b.id)))await mutate({entity:'product',action:'save',data:product});
     target=String(d.products.length);
    }else if(b.entity==='media'){
     if(action==='upload')target=await uploadMedia(c,actor,d,mediaMaxBytes,scopedSeller?sellerId:null);
     else if(action==='archive'){
      if(hostedSellerMedia&&!scopedSeller&&role!=='admin'&&!(await c.query('SELECT 1 FROM shop.local_media WHERE hash=$1 AND seller_store_id IS NULL',[d.hash])).rowCount)throw fail(404,'not_found');
      target=await archiveMedia(c,d.hash,d.archived,scopedSeller?sellerId:null);
     }else throw fail(400,'invalid_action');
    }else if(b.entity==='product'){
     const id=slug(importId||d.id||'product-'+randomUUID());
     target=id;
     const {rows:[oldRow]}=await c.query('SELECT p.payload,d.seller_id,d.category_id,d.brand_id::text,d.sku,d.is_demo FROM shop.catalog_products p LEFT JOIN shop.product_details d ON d.product_id=p.id WHERE p.id=$1',[id]);const old=oldRow?.payload;
     if(importId&&old)throw fail(409,'seller_import_exists');
     if(sellerMode&&old&&oldRow.seller_id!==sellerId)throw fail(404,'not_found');
     if(scopedSeller&&!old&&d.id!==undefined)throw fail(404,'not_found');
     const imageValidator=scopedSeller?scopedSellerImages(sellerId,old):validateImage;
     if(scopedSeller&&action==='stock'){
      if(!old)throw fail(404,'not_found');
      if(!['draft','active'].includes(old.status))throw fail(409,'seller_listing_state');
      const stock=integer(d.stock);
      const {rows:[inv]}=await c.query('SELECT reserved FROM shop.product_inventory WHERE product_id=$1 FOR UPDATE',[id]);
      if(!inv)throw fail(404,'not_found');
      if(stock<inv.reserved)throw fail(409,'stock_reserved');
      await c.query('UPDATE shop.product_inventory SET on_hand=$2,updated_at=now() WHERE product_id=$1',[id,stock]);
      await c.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{stock}',to_jsonb($2::integer)) WHERE id=$1",[id,stock]);
     }else if(scopedSeller&&action==='publish'){
      if(!old)throw fail(404,'not_found');
      if(old.status!=='draft'||old.demo===true||oldRow.is_demo===true)throw fail(409,'seller_listing_state');
      await c.query('SELECT product_id FROM shop.product_inventory WHERE product_id=$1 FOR UPDATE',[id]);
      const {issues}=await inspectSellerListing(c,sellerId,id,old);
      for(const code of ['variant_price','variant_stock','variant_photo','variant_photo_invalid']){
      if(issues.includes(code))throw fail(409,'seller_'+code);
     }
     if(issues.includes('photo_missing'))throw fail(400,'invalid_gallery');
      if(issues.includes('stock'))throw fail(409,'stock_reserved');
      if(issues.includes('category')||issues.includes('brand'))throw fail(400,'invalid_category_or_brand');
      if(issues.length)throw fail(409,'seller_quality_failed');
      await c.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{status}',to_jsonb('active'::text)) WHERE id=$1",[id]);
      await c.query('DELETE FROM shop.seller_scheduled_publications WHERE product_id=$1 AND seller_id=$2',[id,sellerId]);
     }else if(action==='archive'){
      if(!old)throw fail(404,'not_found');
      await c.query('SELECT product_id FROM shop.product_inventory WHERE product_id=$1 FOR UPDATE',[id]);
      await c.query("UPDATE shop.catalog_products SET payload=jsonb_set(payload,'{status}','\"archived\"') WHERE id=$1",[id]);
     }else if(action==='save'){
      if(scopedSeller){
       if(old&&!['active','draft'].includes(old.status))throw fail(409,'seller_listing_state');
       if(!old&&(await c.query('SELECT count(*)::int AS n FROM shop.product_details WHERE seller_id=$1',[sellerId])).rows[0].n>=250)throw fail(409,'seller_catalog_quota');
      }
      const title=str(d.title,160),amount=price(d.price),stock=integer(d.stock);
      // Product identity, and therefore the shopping-chat code, never changes for seller listings.
      const sku=hostedSellerMedia&&oldRow?.seller_id?str(oldRow.sku,160):scopedSeller?'ES-'+id.slice('product-'.length).toUpperCase():str(d.sku,160);
      const oldPrice=d.oldPrice===undefined?amount:price(d.oldPrice);
      if(oldPrice<amount)throw fail(400,'invalid_price');
      const category=slug(d.categoryId),brandId=hostedSellerMedia&&d.brandId===null?null:str(d.brandId,30);
      if(brandId!==null&&!/^\d+$/.test(brandId))throw fail(400,'invalid_brand');
      const {rows:[cat]}=await c.query('SELECT * FROM shop.categories WHERE id=$1 AND enabled',[category]);
      const {rows:[brand]}=brandId===null?{rows:[]}:await c.query('SELECT * FROM shop.brands WHERE id=$1 AND enabled',[brandId]);
      if(!cat||(brandId!==null&&!brand))throw fail(400,'invalid_category_or_brand');
      const {rows:path}=await c.query("WITH RECURSIVE a AS (SELECT id,parent_id,title,enabled,0 AS depth FROM shop.categories WHERE id=$1 UNION ALL SELECT x.id,x.parent_id,x.title,x.enabled,a.depth+1 FROM shop.categories x JOIN a ON x.id=a.parent_id) SELECT * FROM a ORDER BY depth DESC",[category]);
      if(path.some(x=>!x.enabled)){
       const canStage=hostedSellerMedia&&!sellerMode&&expectedRole==='admin'&&role==='admin'&&d.stageHiddenRoot===true&&path.length>1&&
        path[0].parent_id===null&&!path[0].enabled&&path.slice(1).every(x=>x.enabled);
       if(!canStage)throw fail(400,'disabled_category');
       if((await c.query('SELECT 1 FROM shop.categories WHERE parent_id=$1 LIMIT 1',[category])).rowCount)throw fail(409,'seller_category_not_terminal');
      }
      if(scopedSeller&&oldRow?.category_id!==category&&(await c.query('SELECT 1 FROM shop.categories WHERE parent_id=$1 LIMIT 1',[category])).rowCount)throw fail(409,'seller_category_not_terminal');
      if(hostedSellerMedia&&brandId!==null&&(!oldRow||oldRow.category_id!==category||oldRow.brand_id!==brandId))await assertProductBrandCategory(c,brandId,path.map(x=>x.id));
      const status=scopedSeller?(old?.status||'draft'):(d.status||'active');if(!['active','draft','archived'].includes(status))throw fail(400,'invalid_status');
      const {rows:[inv]}=await c.query('SELECT reserved FROM shop.product_inventory WHERE product_id=$1 FOR UPDATE',[id]);
      if(inv&&stock<inv.reserved)throw fail(409,'stock_reserved');
      const mediaInput=d.images??(d.image===undefined?old?.images??(old?.image?[old.image]:[]):[d.image,...(old?.images||[]).filter(x=>x!==d.image)]);
      const images=importId&&Array.isArray(mediaInput)&&!mediaInput.length?[]:scopedSeller?await gallery(c,mediaInput,imageValidator):
       d.images!==undefined?await gallery(c,d.images):[old&&d.image===old.image?old.image:await validateImage(c,d.image),...(old?.images||[]).filter(x=>x!==d.image)];
      const img=images[0];
      const normalized=d.optionGroups!==undefined||d.variants!==undefined?await normalizeOptions(c,d.optionGroups??old?.optionGroups??[],d.variants??old?.variants??[],imageValidator):null;
      if(scopedSeller&&!normalized&&old)await normalizeOptions(c,old.optionGroups??[],old.variants??[],imageValidator);
      if(d.weightGrams!==undefined&&d.weightGrams!==null&&(!Number.isSafeInteger(d.weightGrams)||d.weightGrams<1||d.weightGrams>10000000))throw fail(400,'invalid_weight');
      const p={...(old||{id,slug:id,currency:importId?'GEL':'GBP',demo:false,optionGroups:[],variants:[],rating:0,reviews:0,optionMode:'custom'}),id,title,name:title,sku,price:amount,oldPrice,stock,status,brand:brand?.name||'',category:cat.root_id,categoryLabel:path[0].title,taxonomyNodeId:category,subcategoryId:category,taxonomyPathIds:path.map(x=>x.id),taxonomyPath:path.map(x=>x.title),image:img,images,description:typeof d.description==='string'?d.description.slice(0,2000):old?.description||'',...(normalized||{})};
      if(scopedSeller)for(const key of ['sellerReturnsPolicy','sellerWarrantyPolicy'])if(Object.hasOwn(d,key)){
       const value=d[key];if(typeof value!=='string'||value.length>1000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))throw fail(400,'invalid_seller_policy');
       if(value.trim())p[key]=value.trim();else delete p[key];
      }
      if(d.weightGrams===null)delete p.weightGrams;else if(d.weightGrams!==undefined)p.weightGrams=d.weightGrams;
      if(d.specifications!==undefined){
       const specs=d.specifications;
       if(!specs||typeof specs!=='object'||Array.isArray(specs)||Object.keys(specs).length>30)throw fail(400,'invalid_specifications');
       const keyed=Object.entries(specs).map(([k,v])=>[str(k,60),str(v,250)]);
       if(keyed.some(([k,v])=>['__proto__','prototype','constructor'].includes(k.toLowerCase())||/[\u0000-\u001f\u007f]/.test(k+v))||new Set(keyed.map(([k])=>k.toLocaleLowerCase())).size!==keyed.length)throw fail(400,'invalid_specifications');
       p.specifications=Object.fromEntries(keyed);
      }
      let finalStore=sellerMode?(oldRow?.seller_id??sellerId):(oldRow?.seller_id??null);
      const changeSeller=!sellerMode&&d.sellerId!==undefined;
      if(changeSeller){
       const {rows:[founder]}=await c.query("SELECT id FROM shop.local_users WHERE id=$1 AND role='admin' AND is_founder AND NOT blocked",[actor]);
       if(!founder)throw fail(403,'founder_required');
       const selected=d.sellerId===null?null:uuid(d.sellerId);
       if(selected){
        const {rows:[approved]}=await c.query("SELECT id FROM shop.seller_stores WHERE id=$1 AND status='approved' FOR SHARE",[selected]);
        if(!approved)throw fail(400,'approved_store_required');
        finalStore=approved.id;
       }else finalStore=null;
      }
      if(changeSeller&&finalStore!==(oldRow?.seller_id??null)){delete p.sellerReturnsPolicy;delete p.sellerWarrantyPolicy;}
      if(scopedSeller)assertSellerPhotoLimit(p,old);
      if(hostedSellerMedia)await assertSellerListingMedia(c,p,id,finalStore,Boolean(normalized));
      await c.query('INSERT INTO shop.catalog_products(id,payload) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET payload=EXCLUDED.payload',[id,JSON.stringify(p)]);
      await c.query('INSERT INTO shop.product_details(product_id,root_id,category_id,brand_id,sku,is_demo) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(product_id) DO UPDATE SET root_id=EXCLUDED.root_id,category_id=EXCLUDED.category_id,brand_id=EXCLUDED.brand_id,sku=EXCLUDED.sku',[id,cat.root_id,category,brandId,sku,old?.demo===true]);
      await c.query('INSERT INTO shop.product_inventory(product_id,on_hand) VALUES($1,$2) ON CONFLICT(product_id) DO UPDATE SET on_hand=EXCLUDED.on_hand,updated_at=now()',[id,stock]);
      await c.query('DELETE FROM shop.product_images WHERE product_id=$1',[id]);
      for(const [i,path] of images.entries())await c.query('INSERT INTO shop.product_images VALUES($1,$2,$3)',[id,i,path]);
      if(changeSeller||(sellerMode&&!old))await c.query('UPDATE shop.product_details SET seller_id=$2 WHERE product_id=$1',[id,finalStore]);
      if(normalized)await saveOptions(c,id,normalized);
     }else throw fail(400,'invalid_action');
    }else if(b.entity==='category'&&['move','delete'].includes(action)){
     await assertTaxonomyFounder(c,actor);
     if(Object.keys(d).some(k=>!(action==='move'?['id','parentId']:['id']).includes(k)))throw fail(400,'invalid_data');
     const id=slug(d.id);target=id;
     if(action==='move')await moveCategory(c,id,slug(d.parentId));else await deleteEmptyCategory(c,id);
    }else if(b.entity==='category'){
     if(action!=='save')throw fail(400,'invalid_action');
     const id=slug(d.id||(hostedSellerMedia?'category-'+randomUUID():'')),title=str(d.title,100);target=id;
     const {rows:[old]}=await c.query('SELECT * FROM shop.categories WHERE id=$1',[id]);
     const suppliedParent=Object.hasOwn(d,'parentId');
     const requestedParent=suppliedParent&&d.parentId!==null&&d.parentId!==''?slug(d.parentId):null;
     if(old&&suppliedParent&&requestedParent!==old.parent_id)throw fail(409,'category_move_required');
     const enabled=boolean(d.enabled);
     if(hostedSellerMedia&&old?.parent_id===null&&!old.enabled&&enabled)throw fail(409,'category_readiness_required');
     if(!enabled){
      const r=await c.query("WITH RECURSIVE t AS (SELECT id FROM shop.categories WHERE id=$1 UNION ALL SELECT c.id FROM shop.categories c JOIN t ON c.parent_id=t.id) SELECT 1 FROM shop.product_details d JOIN shop.catalog_products p ON p.id=d.product_id WHERE d.category_id IN (SELECT id FROM t) AND p.status='active' LIMIT 1",[id]);
      if(r.rowCount)throw fail(409,'category_in_use');
     }
     if(Object.hasOwn(d,'photoUpload')&&(Object.hasOwn(d,'image')||!d.photoUpload||typeof d.photoUpload!=='object'||Array.isArray(d.photoUpload)))throw fail(400,'invalid_png');
     const image=d.photoUpload?'media/'+await uploadMedia(c,actor,d.photoUpload,mediaMaxBytes)+'.png':
      Object.hasOwn(d,'image')?(old&&d.image===old.image?old.image:d.image?await validateImage(c,d.image):''):old?.image||'';
     if(old){
      await c.query('UPDATE shop.categories SET title=$2,image=$3,enabled=$4 WHERE id=$1',[id,title,image,enabled]);
      // Keep public payload path labels consistent for descendants.
      await c.query("UPDATE shop.catalog_products SET payload=jsonb_set(jsonb_set(payload,'{taxonomyPath}',(SELECT jsonb_agg(CASE WHEN x.value=$1 THEN to_jsonb($2::text) ELSE payload->'taxonomyPath'->(x.ordinality::int-1) END ORDER BY x.ordinality) FROM jsonb_array_elements_text(payload->'taxonomyPathIds') WITH ORDINALITY x(value,ordinality))),'{categoryLabel}',CASE WHEN category=$1 THEN to_jsonb($2::text) ELSE COALESCE(payload->'categoryLabel','\"\"'::jsonb) END) WHERE payload->'taxonomyPathIds' ? $1",[id,title]);
     }else{
      const root=requestedParent?await activeCategoryParent(c,requestedParent):id;
      if(!root)throw fail(400,'invalid_parent');
      await c.query('INSERT INTO shop.categories(id,parent_id,root_id,title,image,position,enabled) VALUES($1,$2,$3,$4,$5,999999,$6)',[id,requestedParent,root,title,image,enabled]);
     }
    }else if(b.entity==='brand'&&['move','unlink'].includes(action)){
     await assertTaxonomyFounder(c,actor);
     if(Object.keys(d).some(k=>!(action==='move'?['id','categoryId','targetCategoryId']:['id','categoryId']).includes(k)))throw fail(400,'invalid_data');
     const id=str(d.id,19);
     if(!/^[1-9]\d{0,18}$/.test(id)||BigInt(id)>9223372036854775807n)throw fail(400,'invalid_id');
     const source=slug(d.categoryId),destination=action==='move'?slug(d.targetCategoryId):null;
     await changeBrandAssignment(c,id,source,destination);
     target=destination?id+':'+source+'→'+destination:id+':'+source;
    }else if(b.entity==='brand'&&action==='photo'){
     if(hostedSellerMedia)await assertTaxonomyFounder(c,actor);else if(role!=='admin')throw fail(403,'founder_required');
     if(Object.keys(d).some(k=>!['id','photoUpload','removePhoto'].includes(k)))throw fail(400,'invalid_data');
     const id=str(d.id,19);if(!/^[1-9]\d{0,18}$/.test(id)||BigInt(id)>9223372036854775807n)throw fail(400,'invalid_id');
     await setBrandPhoto(c,actor,id,brandPhotoChange(d,true),mediaMaxBytes);
     target=id;
    }else if(b.entity==='brand'){
     if(action!=='save')throw fail(400,'invalid_action');
     const photo=brandPhotoChange(d);
     if(photo){
      if(hostedSellerMedia)await assertTaxonomyFounder(c,actor);else if(role!=='admin')throw fail(403,'founder_required');
     }
     const name=str(d.name,100),enabled=boolean(d.enabled);
     const plural=Object.hasOwn(d,'categoryIds');
     if(plural&&(Object.hasOwn(d,'categoryId')||!Array.isArray(d.categoryIds)||d.categoryIds.length>256))throw fail(400,'invalid_data');
     const categories=plural?[...new Set(d.categoryIds.map(slug))]:null;
     const category=Object.hasOwn(d,'categoryId')?slug(d.categoryId):null;
     if(plural)await assertTaxonomyFounder(c,actor);
     if(category){
      const {rows:[founder]}=await c.query("SELECT id FROM shop.local_users WHERE id=$1 AND role='admin' AND is_founder AND NOT blocked",[actor]);
      if(!founder)throw fail(403,'founder_required');
      if(!enabled)throw fail(409,'brand_must_be_enabled');
      await assertBrandCategory(c,category);
     }
     if(d.id){
      target=str(d.id,19);if(!/^[1-9]\d{0,18}$/.test(target)||BigInt(target)>9223372036854775807n)throw fail(400,'invalid_id');
      const {rows:[current]}=await c.query('SELECT name FROM shop.brands WHERE id=$1',[target]);
      if(!current)throw fail(404,'not_found');
      if(normalizeBrandName(current.name)!==normalizeBrandName(name)){
       const {rows}=await c.query('SELECT name FROM shop.brands WHERE id<>$1',[target]);
       if(rows.some(b=>normalizeBrandName(b.name)===normalizeBrandName(name)))throw fail(409,'brand_name_exists');
      }else if(current.name!==name&&(await c.query('SELECT 1 FROM shop.brands WHERE name=$1 AND id<>$2',[name,target])).rowCount)throw fail(409,'brand_name_exists');
      if(!enabled&&(await c.query("SELECT 1 FROM shop.product_details d JOIN shop.catalog_products p ON p.id=d.product_id WHERE d.brand_id=$1 AND p.status='active' LIMIT 1",[target])).rowCount)throw fail(409,'brand_in_use');
      if(!(await c.query('UPDATE shop.brands SET name=$2,enabled=$3 WHERE id=$1',[target,name,enabled])).rowCount)throw fail(404,'not_found');
      await c.query("UPDATE shop.catalog_products p SET payload=jsonb_set(p.payload,'{brand}',to_jsonb($2::text)) FROM shop.product_details d WHERE d.product_id=p.id AND d.brand_id=$1",[target,name]);
     }else if(category){
      // A scoped save may link the same enabled brand to multiple categories without duplicating it or renaming legacy products.
      const {rows}=await c.query('SELECT id::text,name,enabled FROM shop.brands ORDER BY id');
      const matches=rows.filter(b=>normalizeBrandName(b.name)===normalizeBrandName(name));
      const existing=matches.find(b=>b.enabled&&b.name===name)||matches.find(b=>b.enabled);
      if(existing){if(photo)throw fail(409,'brand_name_exists');target=existing.id;}
      else if(matches.length)throw fail(409,'brand_must_be_enabled');
      else target=(await c.query('INSERT INTO shop.brands(name,enabled) VALUES($1,$2) RETURNING id::text',[name,enabled])).rows[0].id;
     }else{
      const {rows}=await c.query('SELECT name FROM shop.brands');
      if(rows.some(b=>normalizeBrandName(b.name)===normalizeBrandName(name)))throw fail(409,'brand_name_exists');
      target=(await c.query('INSERT INTO shop.brands(name,enabled) VALUES($1,$2) RETURNING id::text',[name,enabled])).rows[0].id;
     }
     if(category)await linkCategoryBrand(c,category,target);
     if(plural)await setBrandCategories(c,target,categories);
     if(photo)await setBrandPhoto(c,actor,target,photo,mediaMaxBytes);
    }else if(b.entity==='user'){
     target=uuid(d.id);if(action!=='block')throw fail(400,'invalid_action');
     const blocked=boolean(d.blocked);
     if(target===actor)throw fail(409,'self_change_forbidden');
     if(!(await c.query("UPDATE shop.local_users SET blocked=$2 WHERE id=$1 AND role='customer'",[target,blocked])).rowCount)throw fail(409,'customer_only');
     if(blocked)await c.query('DELETE FROM shop.local_sessions WHERE user_id=$1',[target]);
    }else if(b.entity==='order'){
     target=uuid(d.id);if(action!=='status')throw fail(400,'invalid_action');
     const {rows:[o]}=await c.query('SELECT user_id,status FROM shop.local_orders WHERE id=$1',[target]);
     if(!o)throw fail(404,'not_found');
     await c.query('SELECT id FROM shop.local_users WHERE id=$1 FOR NO KEY UPDATE',[o.user_id]);
     const {rows:[fresh]}=await c.query('SELECT status FROM shop.local_orders WHERE id=$1 FOR UPDATE',[target]);
     const next=d.status;
     const transitions={processing:['prepared','cancelled'],prepared:['shipped','cancelled'],shipped:['delivered'],delivered:[],cancelled:[]};
     if(!transitions[fresh.status]?.includes(next))throw fail(409,'invalid_transition');
     if(await bulkShipmentTransition(c,target,next,actor)){await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actor,'order.status',target]);return;}
     if(next==='shipped'||next==='cancelled'){
      const {rows}=await c.query('SELECT product_id,variant_id,quantity FROM shop.local_order_lines WHERE order_id=$1 ORDER BY product_id,line_key',[target]);
      for(const l of rows){
       const consumed=next==='shipped'?l.quantity:0;
       await c.query('UPDATE shop.product_inventory SET reserved=reserved-$2,on_hand=on_hand-$3,updated_at=now() WHERE product_id=$1',[l.product_id,l.quantity,consumed]);
       if(l.variant_id)await c.query('UPDATE shop.variant_inventory SET reserved=reserved-$2,on_hand=on_hand-$3 WHERE variant_id=$1',[l.variant_id,l.quantity,consumed]);
      }
     }
     await c.query("UPDATE shop.local_orders SET status=$2,cancelled_at=CASE WHEN $2='cancelled' THEN now() ELSE NULL END WHERE id=$1",[target,next]);
     if(next==='cancelled')await refundCancelledOrder(c,target,actor);
     await c.query('INSERT INTO shop.local_order_events(order_id,status) VALUES($1,$2)',[target,next]);
    }
    await c.query('INSERT INTO shop.admin_audit(actor_id,action,target) VALUES($1,$2,$3)',[actor,(scopedSeller?'seller.':'')+b.entity+'.'+action,target]);
    return target;
    }
    if(b.entity==='seller-import'){
     if(!['preview','create'].includes(b.action))throw fail(400,'invalid_action');
     const rows=await sellerImportPlan(c,sellerId,b.data);
     if(b.action==='create')for(const row of rows)if(row.status==='ready'){
      await mutate({entity:'product',action:'save',data:row.product},row.productId);
      row.status='created';
     }
     return sellerImportSummary(rows);
    }
    if(scopedSeller&&b.entity==='product'&&b.action==='save'&&b.data.editorDraftRevision)await changeSellerEditorDraft(c,sellerId,actor,'discard',{revision:b.data.editorDraftRevision});
    const target=await mutate(b);
    if(scopedSeller){
     const result=await sellerCatalogRead(c,sellerId);
     result.editorDraft=await readSellerEditorDraft(c,sellerId,actor);
     if(b.entity==='media'&&b.action==='upload')result.uploadedMedia=result.media.find(x=>x.hash===target);
     if(b.entity==='product')result.productId=target;
     return result;
    }
    return sellerMode?sellerDashboard(c,actor):dashboard(c,role);
   },sellerMode,expectedRole,scopedSeller,b.entity!=='seller-import'||b.action==='create');
  }
 };
 return service;
}
