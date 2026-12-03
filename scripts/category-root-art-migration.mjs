import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
// Retain the current approved artwork on these published roots. The SQL applies
// only while each row still points at this exact original file.
const keys=['electronics','fashion','beauty'];
const values=[];
for(const id of keys){
 const filename=id+'.png';
 const file=await readFile(new URL('../assets/img/categories/v38/'+filename,import.meta.url));
 if(file.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||file.readUInt32BE(8)!==13||file.subarray(12,16).toString('ascii')!=='IHDR'||file[28]!==0)throw Error('Invalid original PNG '+id);
 const hash=createHash('sha256').update(file).digest('hex');
 values.push(`('${id}','categories/v38/${filename}','category-${filename}','${hash}',decode('${file.toString('base64')}','base64'),${file.readUInt32BE(16)},${file.readUInt32BE(20)})`);
}
console.log(`WITH art(id,old_path,filename,hash,content,width,height) AS (VALUES ${values.join(',\n')}),
 founder AS (SELECT id FROM shop.local_users WHERE role='admin' AND is_founder AND NOT blocked ORDER BY id LIMIT 1),
 picked AS (SELECT a.*,f.id AS actor FROM art a JOIN shop.categories c ON c.id=a.id AND c.image=a.old_path
              CROSS JOIN founder f WHERE c.parent_id IS NULL AND c.enabled),
 uploaded AS (
  INSERT INTO shop.local_media(hash,filename,content,width,height,created_by)
  SELECT hash,filename,content,width,height,actor FROM picked
  ON CONFLICT(hash) DO UPDATE SET archived=false WHERE shop.local_media.seller_store_id IS NULL
  RETURNING hash
 )
 UPDATE shop.categories c SET image='media/'||p.hash||'.png'
 FROM picked p JOIN uploaded u ON u.hash=p.hash
 WHERE c.id=p.id AND c.image=p.old_path AND c.parent_id IS NULL AND c.enabled;`);
