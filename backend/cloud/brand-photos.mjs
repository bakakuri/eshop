import {uploadMedia} from '../src/local-media.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});

export async function brandPhotoSchema(db){
 const {rows:[result]}=await db.query(`SELECT
  EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('shop.brands') AND attname='image_hash' AND NOT attisdropped) AS installed,
  EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('shop.local_media') AND attname='seller_store_id' AND NOT attisdropped) AS scoped_media`);
 return result;
}
export async function brandPhotoProjection(db){
 const schema=await brandPhotoSchema(db);
 return schema.installed?{
  column:"CASE WHEN bm.hash IS NULL THEN NULL ELSE 'media/'||bm.hash||'.png' END AS image",
  join:" LEFT JOIN shop.local_media bm ON bm.hash=b.image_hash AND NOT bm.archived"+(schema.scoped_media?' AND bm.seller_store_id IS NULL':'')
 }:{column:'NULL::text AS image',join:''};
}
export function brandPhotoChange(data,required=false){
 const upload=Object.hasOwn(data,'photoUpload'),remove=Object.hasOwn(data,'removePhoto');
 if(upload&&remove||remove&&data.removePhoto!==true||required&&!upload&&!remove)throw fail(400,'invalid_data');
 if(upload){
  const payload=data.photoUpload;
  if(!payload||typeof payload!=='object'||Array.isArray(payload)||Object.keys(payload).some(k=>!['filename','base64'].includes(k)))throw fail(400,'invalid_png');
  return {upload:payload};
 }
 return remove?{remove:true}:null;
}
export async function setBrandPhoto(c,actor,id,photo,maxBytes){
 const schema=await brandPhotoSchema(c);
 if(!schema.installed)throw fail(503,'brand_photo_unavailable');
 // Verify the stable brand ID before storing bytes. The entire mutation is transactional.
 if(!(await c.query('SELECT 1 FROM shop.brands WHERE id=$1',[id])).rowCount)throw fail(404,'not_found');
 const hash=photo.remove?null:await uploadMedia(c,actor,photo.upload,maxBytes);
 if(hash&&schema.scoped_media&&!(await c.query('SELECT 1 FROM shop.local_media WHERE hash=$1 AND NOT archived AND seller_store_id IS NULL',[hash])).rowCount)throw fail(400,'invalid_image');
 await c.query('UPDATE shop.brands SET image_hash=$2 WHERE id=$1',[id,hash]);
}
