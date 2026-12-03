import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';

const categoryKey=/^[a-z0-9][a-z0-9_-]{0,159}$/;
const missingDbFeature=e=>e?.code==='42883'; // Additive migration not deployed yet.

export async function categoriesWithPopularity(pool,categories){
  let scores;
  try {
    const {rows}=await pool.query('SELECT root_id,popularity FROM shop.catalog_category_popularity()');
    scores=new Map(rows.map(row=>{
      const score=Number(row.popularity);
      return [row.root_id,Number.isSafeInteger(score)&&score>0?score:0];
    }));
  }catch(e){
    if(!missingDbFeature(e))console.error('Catalog ranking unavailable:',e.code||e.name);
  }
  // Match the database's position/id order when no counters exist or scores tie.
  return categories.map(category=>category.parent_id===null?{...category,popularity:scores?.get(category.id)??0}:category);
}

export async function recordCatalogView(pool,headers,body,env=process.env,clock=()=>new Date()){
  if(typeof body?.categoryId!=='string'||!categoryKey.test(body.categoryId)||
     Object.keys(body).length!==1)throw Object.assign(Error('invalid_category'),{status:400});
  const secret=env.ESHOP_PUBLIC_AUTH_RATE_KEY;
  if(typeof secret!=='string'||Buffer.byteLength(secret)<32)return;
  // Vercel supplies this trusted header; accept one address only and never persist it.
  const forwarded=headers['x-vercel-forwarded-for'];
  const address=typeof forwarded==='string'?forwarded.trim():'';
  const family=isIP(address);
  if(!family)return;
  let normalized=address;
  try { if(family===6)normalized=new URL('http://['+address+']/').hostname; }
  catch { return; }
  const utcDay=clock().toISOString().slice(0,10);
  const key=createHmac('sha256',secret).update('catalog-category-view:v1:'+utcDay+':'+normalized).digest('hex');
  try{
    await pool.query('SELECT shop.record_catalog_category_view($1,$2)',[body.categoryId,key]);
  }catch(e){
    if(!missingDbFeature(e))console.error('Catalog visit not recorded:',e.code||e.name);
  }
}
