import {PNG} from 'pngjs';
import {createHash} from 'node:crypto';
import {access} from 'node:fs/promises';
const fail=(status,message)=>Object.assign(Error(message),{status});
export const mediaPattern=/^media\/([a-f0-9]{64})\.png$/;
export async function validateImage(c,v){
 if(typeof v!=='string'||!(/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.png$/).test(v)||v.length>300)throw fail(400,'invalid_image');
 const m=v.match(mediaPattern);
 if(m){if(!(await c.query('SELECT 1 FROM shop.local_media WHERE hash=$1 AND NOT archived',[m[1]])).rowCount)throw fail(400,'image_missing');}
 else try{await access(new URL('../../assets/img/'+v,import.meta.url));}catch{throw fail(400,'image_missing');}
 return v;
}
export async function mediaList(c){
 return (await c.query("SELECT hash,filename,width,height,octet_length(content) AS bytes,archived,created_at FROM shop.local_media ORDER BY created_at DESC")).rows.map(r=>({...r,path:'media/'+r.hash+'.png'}));
}
export async function uploadMedia(c,actor,d,maxBytes=8388608){
 if(typeof d.filename!=='string'||!d.filename.trim()||d.filename.length>180||typeof d.base64!=='string'||d.base64.length>11184812||!/^[A-Za-z0-9+/]+={0,2}$/.test(d.base64)||d.base64.length%4!==0)throw fail(400,'invalid_png');
 const raw=Buffer.from(d.base64,'base64');
 if(raw.length>maxBytes)throw fail(413,'png_size');
 if(raw.length<33||!raw.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||raw.readUInt32BE(8)!==13||raw.toString('ascii',12,16)!=='IHDR')throw fail(400,'invalid_png');
 const width=raw.readUInt32BE(16),height=raw.readUInt32BE(20);
 if(width<1||height<1||width>2048||height>2048)throw fail(400,'png_dimensions');
 // Reject interlaced PNGs for bounded local decode; preserve alpha in RGBA output.
 if(raw[28]!==0)throw fail(400,'png_interlace_unsupported');
 let content;try{const decoded=PNG.sync.read(raw,{checkCRC:true});content=PNG.sync.write(decoded,{colorType:6,inputColorType:6});}catch{throw fail(400,'invalid_png');}
 if(content.length>maxBytes)throw fail(400,'png_size');
 const hash=createHash('sha256').update(content).digest('hex');
 const old=(await c.query('SELECT hash FROM shop.local_media WHERE hash=$1',[hash])).rowCount;
 if(!old){
  const used=Number((await c.query('SELECT coalesce(sum(octet_length(content)),0) AS bytes FROM shop.local_media')).rows[0].bytes);
  if(used+content.length>536870912)throw fail(409,'media_quota');
 }
 await c.query('INSERT INTO shop.local_media(hash,filename,content,width,height,created_by) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(hash) DO UPDATE SET archived=false',[hash,d.filename.trim(),content,width,height,actor]);
 return hash;
}
export async function archiveMedia(c,hash,archived){
 if(typeof hash!=='string'||!(/^[a-f0-9]{64}$/).test(hash)||typeof archived!=='boolean')throw fail(400,'invalid_media');
 const path='media/'+hash+'.png';
 if(archived){
  const q=await c.query("SELECT 1 FROM shop.catalog_products WHERE position(to_jsonb($1::text)::text in payload::text)>0 UNION ALL SELECT 1 FROM shop.categories WHERE image=$1 LIMIT 1",[path]);
  if(q.rowCount)throw fail(409,'media_in_use');
  const {rows:[schema]}=await c.query("SELECT to_regclass('shop.home_banners') IS NOT NULL AS installed");
  if(schema.installed&&(await c.query('SELECT 1 FROM shop.home_banners WHERE image_hash=$1 LIMIT 1',[hash])).rowCount)throw fail(409,'media_in_use');
 }
 if(!(await c.query('UPDATE shop.local_media SET archived=$2 WHERE hash=$1',[hash,archived])).rowCount)throw fail(404,'media_missing');
 return hash;
}
