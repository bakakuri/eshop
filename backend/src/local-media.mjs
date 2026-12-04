import {PNG} from 'pngjs';
import {createHash} from 'node:crypto';
import {access} from 'node:fs/promises';
import {mediaObjectAdapter,resizeStorefrontPng} from '../cloud/private-media-objects.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
export const sellerMediaLibraryLimit=Object.freeze({files:600,bytes:320*1024*1024});
const platformMediaMaxBytes=512*1024*1024;
const objectMediaMaxBytes=768*1024*1024;
export const mediaPattern=/^media\/([a-f0-9]{64})\.png$/;
export async function validateImage(c,v){
 if(typeof v!=='string'||!(/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.png$/).test(v)||v.length>300)throw fail(400,'invalid_image');
 const m=v.match(mediaPattern);
 if(m){if(!(await c.query('SELECT 1 FROM shop.local_media WHERE hash=$1 AND NOT archived',[m[1]])).rowCount)throw fail(400,'image_missing');}
 else try{await access(new URL('../../assets/img/'+v,import.meta.url));}catch{throw fail(400,'image_missing');}
 return v;
}
export async function mediaList(c,scope=null){
 const {rows}=await c.query('SELECT hash,filename,width,height,COALESCE(object_size,octet_length(content)) AS bytes,archived,created_at'+
  (scope?',seller_store_id':'')+' FROM shop.local_media'+(scope==='staff'?' WHERE seller_store_id IS NULL':'')+' ORDER BY created_at DESC');
 return rows.map(({seller_store_id:store,...r})=>{
  const path='media/'+r.hash+'.png';
  return {...r,path,...(scope?{sellerStoreId:store,previewUrl:store?'/api/v1/admin/seller-media?hash='+r.hash:'/assets/img/'+path}:{})};
 });
}
export async function uploadMedia(c,actor,d,maxBytes=8388608,sellerStoreId=null){
 if(typeof d.filename!=='string'||!d.filename.trim()||d.filename.length>180||typeof d.base64!=='string'||d.base64.length>11184812||!/^[A-Za-z0-9+/]+={0,2}$/.test(d.base64)||d.base64.length%4!==0)throw fail(400,'invalid_png');
 const raw=Buffer.from(d.base64,'base64');
 if(raw.length>maxBytes)throw fail(413,'png_size');
 if(raw.length<33||!raw.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||raw.readUInt32BE(8)!==13||raw.toString('ascii',12,16)!=='IHDR')throw fail(400,'invalid_png');
 const width=raw.readUInt32BE(16),height=raw.readUInt32BE(20);
 if(width<1||height<1||width>2048||height>2048)throw fail(400,'png_dimensions');
 // Reject interlaced PNGs for bounded local decode; preserve alpha in RGBA output.
 if(raw[28]!==0)throw fail(400,'png_interlace_unsupported');
 let content,decoded;
 try{decoded=PNG.sync.read(raw,{checkCRC:true});}catch{throw fail(400,'invalid_png');}
 try{content=PNG.sync.write(decoded,{colorType:6,inputColorType:6});}catch{throw fail(400,'invalid_png');}
 if(content.length>maxBytes)throw fail(400,'png_size');
 const digest=createHash('sha256');
 if(sellerStoreId)digest.update('eshop:seller-media:v1:'+sellerStoreId+':');
 const hash=digest.update(content).digest('hex');
 const {rows:[asset]}=await c.query('SELECT hash'+(sellerStoreId?',seller_store_id':'')+' FROM shop.local_media WHERE hash=$1',[hash]);
 if(sellerStoreId&&asset&&asset.seller_store_id!==sellerStoreId)throw fail(400,'seller_image_unavailable');
 const old=!!asset;
 if(!old){
  if(sellerStoreId){
   const {rows:[usage]}=await c.query('SELECT count(*)::int AS files,coalesce(sum(COALESCE(object_size,octet_length(content))),0) AS bytes FROM shop.local_media WHERE seller_store_id=$1',[sellerStoreId]);
   if(usage.files>=sellerMediaLibraryLimit.files||Number(usage.bytes)+content.length>sellerMediaLibraryLimit.bytes)throw fail(409,'seller_media_quota');
  }
  // The DB safety cap is about Postgres bytes, not objects already in the private bucket.
  const adapter=mediaObjectAdapter();
  let inline=content, objectSize=null, thumbSize=null, provider=null;
  if(adapter?.writing&&(!adapter.canWrite||await adapter.canWrite())){
   const thumb=resizeStorefrontPng(decoded,content.length);
   const storedBytes=Number((await c.query('SELECT coalesce(sum(object_size+COALESCE(object_thumb_size,0)),0) AS bytes FROM shop.local_media')).rows[0].bytes);
   if(storedBytes+content.length+(thumb?.length||0)>objectMediaMaxBytes)throw fail(409,'media_quota');
   await adapter.put(hash,false,content);
   if(thumb){
    // If optional thumbnail upload fails, keep the already verified original findable.
    try{await adapter.put(hash,true,thumb);thumbSize=thumb.length;}catch{/* Original is the fallback. */}
   }
   inline=null;objectSize=content.length;provider=adapter.provider;
  }else{
   const used=Number((await c.query('SELECT coalesce(sum(octet_length(content)),0) AS bytes FROM shop.local_media')).rows[0].bytes);
   if(used+content.length>platformMediaMaxBytes)throw fail(409,'media_quota');
  }
  const shared=[hash,d.filename.trim(),inline,width,height,actor];
  const stored=sellerStoreId?
   await c.query('INSERT INTO shop.local_media(hash,filename,content,width,height,created_by,seller_store_id,object_size,object_thumb_size,object_provider) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(hash) DO UPDATE SET archived=false WHERE shop.local_media.seller_store_id=EXCLUDED.seller_store_id',[...shared,sellerStoreId,objectSize,thumbSize,provider]):
   await c.query('INSERT INTO shop.local_media(hash,filename,content,width,height,created_by,object_size,object_thumb_size,object_provider) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(hash) DO UPDATE SET archived=false',[...shared,objectSize,thumbSize,provider]);
  if(!stored.rowCount)throw fail(400,'seller_image_unavailable');
 }else{
  const stored=await c.query('UPDATE shop.local_media SET archived=false WHERE hash=$1'+(sellerStoreId?' AND seller_store_id=$2':''),sellerStoreId?[hash,sellerStoreId]:[hash]);
  if(!stored.rowCount)throw fail(400,'seller_image_unavailable');
 }
 return hash;
}
export async function archiveMedia(c,hash,archived,sellerStoreId=null){
 if(typeof hash!=='string'||!(/^[a-f0-9]{64}$/).test(hash)||typeof archived!=='boolean')throw fail(400,'invalid_media');
 if(sellerStoreId&&!(await c.query('SELECT 1 FROM shop.local_media WHERE hash=$1 AND seller_store_id=$2',[hash,sellerStoreId])).rowCount)throw fail(404,'not_found');
 const path='media/'+hash+'.png';
 if(archived){
  const q=await c.query("SELECT 1 FROM shop.catalog_products WHERE position(to_jsonb($1::text)::text in payload::text)>0 UNION ALL SELECT 1 FROM shop.categories WHERE image=$1 LIMIT 1",[path]);
  if(q.rowCount)throw fail(409,'media_in_use');
  const {rows:[schema]}=await c.query(`SELECT to_regclass('shop.home_banners') IS NOT NULL AS installed,
   EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('shop.brands') AND attname='image_hash' AND NOT attisdropped) AS brand_photo`);
  if(schema.installed&&(await c.query('SELECT 1 FROM shop.home_banners WHERE image_hash=$1 LIMIT 1',[hash])).rowCount)throw fail(409,'media_in_use');
  if(schema.brand_photo&&(await c.query('SELECT 1 FROM shop.brands WHERE image_hash=$1 LIMIT 1',[hash])).rowCount)throw fail(409,'media_in_use');
 }
 if(!(await c.query('UPDATE shop.local_media SET archived=$2 WHERE hash=$1',[hash,archived])).rowCount)throw fail(404,'media_missing');
 return hash;
}
