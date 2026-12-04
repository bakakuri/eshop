import {mediaObjectColumns,readMediaObject} from './private-media-objects.mjs';
import {randomUUID} from 'node:crypto';
import {isIP} from 'node:net';
import {PNG} from 'pngjs';
import {publicCatalogProduct} from './public-catalog.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const hash=/^[a-f0-9]{64}$/;
const themes=['hero-sale','hero-tech','hero-sport','hero-bags'];
const types=['categories','category','product','offers','new','low-stock','external','store-application'];
const bundledAssets=new Set(['shopping-bags.png','brand-bags.png']);
const publicFields=`b.id,b.eyebrow,b.title AS discount,b.description AS subline,b.cta,b.badge,b.theme,b.action_type AS "actionType",b.action_target AS "actionTarget",coalesce(b.image_asset,'media/'||b.image_hash||'.png') AS image`;
const adminFields=publicFields+',b.image_asset AS "imageAsset",b.enabled,b.starts_at AS "startsAt",b.ends_at AS "endsAt"';
const activeProduct="p.status='active' AND (d.seller_id IS NULL OR seller.status='approved')"+publicCatalogProduct;
const productJoins='shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id LEFT JOIN shop.seller_stores seller ON seller.id=d.seller_id';
const text=(value,max,required=false)=>{
 if(typeof value!=='string')throw fail(400,'invalid_banner_text');
 const str=value.trim();
 if((required&&!str)||[...str].length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(str))throw fail(400,'invalid_banner_text');
 return str;
};
function utc(value){
 if(value==null||value==='')return null;
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))throw fail(400,'invalid_banner_schedule');
 const d=new Date(value);
 if(Number.isNaN(d.getTime())||d.toISOString()!==value)throw fail(400,'invalid_banner_schedule');
 return value;
}
function secureLink(value){
 let u;try{u=new URL(value);}catch{throw fail(400,'invalid_banner_link');}
 if(u.protocol!=='https:'||u.port||u.username||u.password||isIP(u.hostname.replace(/^\[|\]$/g,''))||!/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(u.hostname)||/(?:^|\.)(?:internal|local|localhost|test|invalid)$/i.test(u.hostname)||u.href.length>600)throw fail(400,'invalid_banner_link');
 return u.href;
}
async function owner(c,id,lock=false){
 if(!(await c.query("SELECT id FROM shop.local_users WHERE id=$1 AND is_founder AND role='admin' AND NOT blocked"+(lock?' FOR SHARE':''),[id])).rowCount)throw fail(403,'founder_required');
}
async function adminList(c){
 const {rows:banners}=await c.query('SELECT '+adminFields+' FROM shop.home_banners b ORDER BY b.position,b.id LIMIT 30');
 const {rows:media}=await c.query('SELECT hash,filename,width,height FROM shop.local_media WHERE NOT archived AND seller_store_id IS NULL AND COALESCE(object_size,octet_length(content))<=2900000 ORDER BY created_at DESC LIMIT 200');
 return {banners,media};
}
export function storefrontBanners(pool){
 return async()=>{
  const {rows:banners}=await pool.query("SELECT "+publicFields+" FROM shop.home_banners b LEFT JOIN shop.local_media m ON m.hash=b.image_hash AND NOT m.archived AND m.seller_store_id IS NULL WHERE (b.image_asset IS NOT NULL OR m.hash IS NOT NULL) AND b.enabled AND (b.starts_at IS NULL OR b.starts_at<=statement_timestamp()) AND (b.ends_at IS NULL OR b.ends_at>statement_timestamp()) AND shop.campaign_banner_eligible(b.id) AND (b.action_type<>'category' OR EXISTS (SELECT 1 FROM shop.categories c WHERE c.id=b.action_target AND c.enabled AND c.parent_id IS NULL)) AND (b.action_type<>'product' OR EXISTS (SELECT 1 FROM "+productJoins+" WHERE p.id=b.action_target AND "+activeProduct+")) ORDER BY b.position,b.id LIMIT 12");
  return {banners};
 };
}
export function bannerAdmin(pool){
 return {async get(id){await owner(pool,id);return adminList(pool);},async change(id,body){
  const c=await pool.connect();try{
   await c.query('BEGIN');
   await c.query('SELECT pg_advisory_xact_lock(406000)');
   await owner(c,id,true);
   await c.query("SELECT set_config('eshop.admin_history_actor',$1,true)",[id]);
   const v=body.banner,action=body.action;
   if(action==='save'){
    if(!v||typeof v!=='object'||Array.isArray(v)||v.id&&!uuid.test(v.id)||!themes.includes(v.theme)||!types.includes(v.actionType)||typeof v.enabled!=='boolean')throw fail(400,'invalid_banner');
    const asset=v.imageAsset??null, hasHash=typeof v.imageHash==='string'&&hash.test(v.imageHash);
    if((asset!==null&&(!bundledAssets.has(asset)||v.imageHash!=null&&v.imageHash!==''))||(asset===null&&!hasHash))throw fail(400,'invalid_banner_image');
    const begin=utc(v.startsAt),end=utc(v.endsAt);
    if(begin&&end&&begin>=end)throw fail(400,'invalid_banner_schedule');
    let target=['product','category','external'].includes(v.actionType)?text(v.actionTarget,600,true):'';
    if(v.actionType==='external')target=secureLink(target);
    if(v.actionType==='category'&&!(await c.query('SELECT 1 FROM shop.categories WHERE id=$1 AND enabled AND parent_id IS NULL',[target])).rowCount)throw fail(400,'invalid_banner_destination');
    if(v.actionType==='product'&&!(await c.query('SELECT 1 FROM '+productJoins+' WHERE p.id=$1 AND '+activeProduct,[target])).rowCount)throw fail(400,'invalid_banner_destination');
    if(asset===null){
     const {rows:[img]}=await c.query('SELECT '+mediaObjectColumns+' FROM shop.local_media WHERE hash=$1 AND NOT archived AND seller_store_id IS NULL AND COALESCE(object_size,octet_length(content))<=2900000',[v.imageHash]);
     if(!img)throw fail(400,'invalid_banner_image');
     let decoded;try{decoded=PNG.sync.read(await readMediaObject(img),{checkCRC:true});}catch{throw fail(400,'invalid_banner_image');}
     let transparent=false;for(let i=3;i<decoded.data.length;i+=4)if(decoded.data[i]<255){transparent=true;break;}
     if(!transparent)throw fail(400,'banner_png_transparency_required');
    }
    const fields=[asset===null?v.imageHash:null,text(v.eyebrow,45),text(v.discount,110,true),text(v.subline,180),text(v.cta,32,true),text(v.badge,18),v.theme,v.actionType,target,v.enabled,begin,end,asset];
    if(v.id){
     if(!(await c.query('UPDATE shop.home_banners SET image_hash=$1,eyebrow=$2,title=$3,description=$4,cta=$5,badge=$6,theme=$7,action_type=$8,action_target=$9,enabled=$10,starts_at=$11,ends_at=$12,image_asset=$13 WHERE id=$14',[...fields,v.id])).rowCount)throw fail(404,'banner_not_found');
    }else{
     const {rows:[n]}=await c.query('SELECT count(*)::int AS count,coalesce(max(position)+1,0) AS next FROM shop.home_banners');
     if(n.count>=30)throw fail(409,'banner_limit');
     await c.query('INSERT INTO shop.home_banners(image_hash,eyebrow,title,description,cta,badge,theme,action_type,action_target,enabled,starts_at,ends_at,image_asset,position,id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)',[...fields,n.next,randomUUID()]);
    }
   }else if(['delete','move-up','move-down'].includes(action)){
    if(typeof body.id!=='string'||!uuid.test(body.id))throw fail(400,'invalid_banner');
    const {rows}=await c.query('SELECT id FROM shop.home_banners ORDER BY position,id');
    const i=rows.findIndex(x=>x.id===body.id);if(i<0)throw fail(404,'banner_not_found');
    if(action==='delete')await c.query('DELETE FROM shop.home_banners WHERE id=$1',[body.id]);
    else{
     const j=i+(action==='move-up'?-1:1);
     if(j>=0&&j<rows.length){[rows[i],rows[j]]=[rows[j],rows[i]];await c.query('UPDATE shop.home_banners b SET position=(x.ord-1)::int FROM unnest($1::uuid[]) WITH ORDINALITY x(id,ord) WHERE b.id=x.id',[rows.map(x=>x.id)]);}
    }
   }else throw fail(400,'invalid_banner_action');
   const result=await adminList(c);await c.query('COMMIT');return result;
  }catch(e){try{await c.query('ROLLBACK');}catch{}if(e.code==='P0001'&&e.message==='campaign_schedule_managed')throw fail(409,e.message);throw e;}finally{c.release();}
 }};
}
