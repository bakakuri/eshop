const keyRx=/^[a-z0-9][a-z0-9_-]{0,159}$/;
const keySql="'^[a-z0-9][a-z0-9_-]{0,159}$'";
const liveCategories=`WITH RECURSIVE visible AS (
 SELECT id,parent_id,root_id,title,image,position FROM shop.categories
  WHERE parent_id IS NULL AND enabled AND id ~ ${keySql}
 UNION
 SELECT c.id,c.parent_id,c.root_id,c.title,c.image,c.position FROM shop.categories c
  JOIN visible v ON v.id=c.parent_id WHERE c.enabled AND c.id ~ ${keySql}
)`;
const catalog=`
 FROM shop.catalog_products p JOIN shop.product_details d ON d.product_id=p.id
 JOIN visible v ON v.id=d.category_id
 JOIN shop.product_inventory i ON i.product_id=p.id
 LEFT JOIN shop.seller_stores s ON s.id=d.seller_id
 WHERE p.status='active' AND p.id ~ ${keySql} AND NOT d.is_demo
  AND (d.seller_id IS NULL OR s.status='approved') AND p.payload->'demo' IS DISTINCT FROM 'true'::jsonb
  AND p.payload->'catalogRetired' IS DISTINCT FROM 'true'::jsonb
  AND NOT(p.payload ? 'testBatch')
  AND lower(btrim(p.title)) !~ '^\\[(სატესტო|test|demo)\\]'
`;
const urls=`${liveCategories}, locations AS (
 SELECT '/categories'::text AS path UNION ALL
 SELECT '/categories/'||id FROM visible UNION ALL
 SELECT '/products/'||p.id ${catalog}
)`;
export const sitemapPageSize=10000;
const rows=async(pool,query,args=[])=> (await pool.query(query,args)).rows;
export const seoCatalog={
 async history(pool,kind,id){return (await rows(pool,'SELECT shop.public_seo_history($1,$2) AS id',[kind,id]))[0]?.id??null;},
 async product(pool,id){
  const [product]=await rows(pool,`${liveCategories}
   SELECT p.id,p.title,p.brand,p.currency,p.price,p.payload->>'description' AS description,
    p.payload->>'image' AS image,v.id AS category_id,v.title AS category_title,
    (i.on_hand>i.reserved) AS stock,
    CASE WHEN jsonb_typeof(p.payload->'optionGroups')='array'
     THEN jsonb_array_length(p.payload->'optionGroups')>0 ELSE false END AS varied
   ${catalog} AND p.id=$1`,[id]);
  return product||null;
 },
 async category(pool,id){
  const [data]=await rows(pool,`${liveCategories}, descendants AS (
   SELECT id FROM visible WHERE id=$1 UNION SELECT v.id FROM visible v JOIN descendants ds ON ds.id=v.parent_id
  ), matches AS (
   SELECT p.id,p.title ${catalog} AND v.id IN (SELECT id FROM descendants) ORDER BY p.id LIMIT 50
  ), children AS (
   SELECT c.id,c.title FROM visible c WHERE c.parent_id=$1 ORDER BY c.position,c.id
  )
  SELECT c.id,c.root_id,c.title,c.image,parent.id AS parent_id,parent.title AS parent_title,
   (SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM children x) AS children,
   (SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM matches x) AS products
  FROM visible c LEFT JOIN visible parent ON parent.id=c.parent_id WHERE c.id=$1`,[id]);
  return data||null;
 },
 directory:pool=>rows(pool,`${liveCategories} SELECT id,title FROM visible WHERE parent_id IS NULL ORDER BY position,id`),
 async sitemap(pool,page=null){
  // Read the first page with one sentinel instead of counting and then doing the same query twice.
  const limit=page===null?sitemapPageSize+1:sitemapPageSize, offset=(page===null?0:page-1)*sitemapPageSize;
  const data=await rows(pool,`${urls} SELECT path FROM locations ORDER BY path LIMIT $1 OFFSET $2`,[limit,offset]);
  if(page===null&&data.length>sitemapPageSize){
   const [total]=await rows(pool,`${urls} SELECT count(*)::text AS total FROM locations`);
   return {pages:Math.ceil(Number(total.total)/sitemapPageSize)};
  }
  return {paths:data.map(r=>r.path)};
 }
};

const siteName='ShopEasy';
export const defaultCanonicalHost='eshop-five-puce.vercel.app';
const hostRx=/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const htmlEscape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const xmlEscape=x=>htmlEscape(x).replaceAll('&#39;','&apos;');
const text=(x,max=1500)=>[...String(x??'').replace(/<[^<>]*>/gu,' ').replace(/[\p{Cc}\p{Cs}]/gu,' ').replace(/\s+/gu,' ').trim()].slice(0,max).join('');
const productPath=id=>'/products/'+id;
const categoryPath=id=>'/categories/'+id;
const traitPath=p=>'/#/detail?id='+encodeURIComponent(p.id);
const browsePath=c=>'/#/browse-category?'+new URLSearchParams({cat:c.root_id,...(c.id===c.root_id?{}:{node:c.id})});
const catLink=c=>'<a href="'+htmlEscape(categoryPath(c.id))+'">'+htmlEscape(text(c.title,150))+'</a>';
const prodLink=p=>'<a href="'+htmlEscape(productPath(p.id))+'">'+htmlEscape(text(p.title,150))+'</a>';
const imageUrl=x=>typeof x==='string'&&x.length<=250&&/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.png$/.test(x)?'/assets/img/'+x:null;
const indexLinks=(items,make)=>'<ul>'+items.map(x=>'<li>'+make(x)+'</li>').join('')+'</ul>';
const CSS=':root{color:#241334;background:#f4eefb;font-family:system-ui,sans-serif;line-height:1.55}*{box-sizing:border-box}body{margin:0}header,main{max-width:48rem;margin:auto;padding:1rem clamp(1rem,5vw,2rem)}header{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}a{color:#552485;overflow-wrap:anywhere}a:focus-visible{outline:3px solid #6b3bab;outline-offset:3px}.mark{font-size:1.3rem;font-weight:800;text-decoration:none}.card{background:white;border:1px solid #e6daf2;border-radius:20px;padding:clamp(1.05rem,5vw,2rem);overflow-wrap:anywhere}h1{font-size:clamp(1.6rem,6vw,2.4rem);line-height:1.24;margin:.55em 0}h2{font-size:1.15rem}p,ol,ul,dl{margin:.75rem 0}nav ol{display:flex;flex-wrap:wrap;gap:.45rem 1rem;padding:0;list-style:none}nav li+li:before{content:"›";margin-right:.5rem}img{display:block;width:min(17rem,100%);height:auto;object-fit:contain;max-height:17rem;margin:auto}.cta{display:inline-flex;align-items:center;min-height:44px;background:#572689;color:white;padding:.65rem .9rem;border-radius:.75rem;font-weight:700;text-decoration:none;margin-top:1rem}.catalog-links a{display:inline-block;padding:.35rem 0}.notice{color:#53445f}';
function documentPage({title,desc,canonical,body}){
 const noindex=canonical?'':'<meta name="robots" content="noindex, nofollow">';
 return '<!doctype html><html lang="ka"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<title>'+htmlEscape(title)+' | '+siteName+'</title><meta name="description" content="'+htmlEscape(text(desc,170))+'">'+
  (canonical?'<link rel="canonical" href="'+htmlEscape(canonical)+'">':'')+noindex+
  '<style>'+CSS+'</style></head><body><header><a class="mark" href="/" rel="nofollow">'+siteName+'</a><a href="/categories">კატეგორიები</a></header>'+
  '<main><article class="card">'+body+'</article></main></body></html>';
}
function productPage(p,base){
 const title=text(p.title,150)||'პროდუქტი', desc=text(p.description)||'';
 const image=imageUrl(p.image);
 const price=Number(p.price);
 const formatted=Number.isFinite(price)&&price>=0&&/^[A-Z]{3}$/.test(p.currency)?new Intl.NumberFormat('ka-GE',{style:'currency',currency:p.currency}).format(price):null;
 return documentPage({title,desc:desc||title+' · '+text(p.category_title,100)+' · პროდუქტის ინფორმაცია და ხელმისაწვდომობა ShopEasy-ზე.',
  canonical:base+productPath(p.id),body:'<nav aria-label="გვერდის ბილიკი"><ol><li><a href="/categories">კატეგორიები</a></li><li>'+
  catLink({id:p.category_id,title:p.category_title})+'</li></ol></nav><h1>'+htmlEscape(title)+'</h1>'+
  (image?'<img src="'+htmlEscape(image)+'" alt="'+htmlEscape(title)+'" fetchpriority="high">':'')+
  (p.brand?'<p>ბრენდი: <strong>'+htmlEscape(text(p.brand,100))+'</strong></p>':'')+
  (formatted?'<p>'+(p.varied?'საწყისი ფასი: ':'ფასი: ')+'<strong>'+htmlEscape(formatted)+'</strong></p>':'')+
  '<p class="notice">'+(p.varied?'ვარიანტები და მათი ხელმისაწვდომობა ნახე პროდუქტის გვერდზე.':p.stock?'მარაგშია':'ამჟამად მარაგში არ არის')+'</p>'+
  (desc?'<h2>აღწერა</h2><p>'+htmlEscape(desc)+'</p>':'')+
  '<a class="cta" href="'+htmlEscape(traitPath(p))+'" rel="nofollow">პროდუქტის გახსნა მაღაზიაში</a>'});
}
function categoryPage(c,base){
 const title=text(c.title,150)||'კატეგორია';
 const desc=title+(c.parent_title?' · '+text(c.parent_title,90):'')+' — კატეგორიები და პროდუქტები ShopEasy-ს კატალოგში.';
 return documentPage({title,desc,canonical:base+categoryPath(c.id),
  body:'<nav aria-label="გვერდის ბილიკი"><ol><li><a href="/categories">კატეგორიები</a></li>'+
   (c.parent_id?'<li>'+catLink({id:c.parent_id,title:c.parent_title})+'</li>':'')+'</ol></nav>'+
   '<h1>'+htmlEscape(title)+'</h1><p>'+htmlEscape(desc)+'</p>'+
   '<div class="catalog-links">'+(c.children.length?'<h2>ქვეკატეგორიები</h2>'+indexLinks(c.children,catLink):'')+
   (c.products.length?'<h2>პროდუქტები</h2>'+indexLinks(c.products,prodLink):'<p class="notice">ამ კატეგორიაში პროდუქტი ჯერ არ არის.</p>')+
   '</div><a class="cta" href="'+htmlEscape(browsePath(c))+'" rel="nofollow">კატეგორიის გახსნა მაღაზიაში</a>'});
}
function directoryPage(categories,base){
 return documentPage({title:'კატეგორიები',desc:'იხილე ShopEasy-ს საჯარო კატალოგის კატეგორიები და გადადი შესაბამის პროდუქტებზე.',canonical:base+'/categories',
  body:'<h1>კატეგორიები</h1><div class="catalog-links">'+indexLinks(categories,catLink)+'</div><a class="cta" href="/#/categories" rel="nofollow">კატეგორიების ნახვა მაღაზიაში</a>'});
}
const xmlHeader='<?xml version="1.0" encoding="UTF-8"?>';
const xmlNamespace='xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
function sitemapXml(data,base){
 if(data.pages)return xmlHeader+'<sitemapindex '+xmlNamespace+'>'+Array.from({length:data.pages},(_,i)=>
  '<sitemap><loc>'+xmlEscape(base+'/sitemaps/'+(i+1)+'.xml')+'</loc></sitemap>').join('')+'</sitemapindex>';
 return xmlHeader+'<urlset '+xmlNamespace+'>'+data.paths.map(path=>'<url><loc>'+xmlEscape(base+path)+'</loc></url>').join('')+'</urlset>';
}
function route(url,query){
 const path=url.pathname;
 const matches=path.match(/^\/(products|categories)\/([^/]+)(\/?)$/);
 if(matches&&keyRx.test(matches[2]))return {kind:matches[1]==='products'?'product':'category',key:matches[2],redirect:matches[3]?path.slice(0,-1):null};
 if(path==='/categories'||path==='/categories/')return {kind:'directory',redirect:path.endsWith('/')?'/categories':null};
 if(path==='/robots.txt')return {kind:'robots'};
 if(path==='/sitemap.xml')return {kind:'sitemap'};
 const child=path.match(/^\/sitemaps\/([1-9]\d{0,5})\.xml$/);
 if(child)return {kind:'sitemap-child',page:Number(child[1])};
 // Vercel may forward query fields in either representation. Identical duplicates
 // from its internal rewrite are permitted, but conflicts never select a document.
 if(path!=='/api/seo-pages'&&path!=='/api/seo-pages.mjs')return null;
 function one(name){
  const values=url.searchParams.getAll(name), raw=query?.[name];
  if(typeof raw==='string')values.push(raw);
  else if(Array.isArray(raw)&&raw.every(v=>typeof v==='string'))values.push(...raw);
  else if(raw!==undefined)return null;
  const unique=[...new Set(values)];return unique.length===1?unique[0]:null;
 }
 const kind=one('__seo');
 if(kind==='product'||kind==='category'){const key=one('__key');return keyRx.test(key||'')?{kind,key}:null;}
 if(kind==='sitemap-child'){const n=one('__page');return /^[1-9]\d{0,5}$/.test(n||'')?{kind,page:Number(n)}:null;}
 return ['robots','sitemap','directory'].includes(kind)?{kind}:null;
}
const indexHeaders={'X-EasyShop-Offline-Public':'1','Cache-Control':'public, max-age=0, s-maxage=60','Content-Type':'text/html; charset=utf-8'};
const noindexHeaders={'Cache-Control':'no-store','Content-Type':'text/html; charset=utf-8','X-Robots-Tag':'noindex, nofollow'};
const sitemapHeaders={'Cache-Control':'public, max-age=0, s-maxage=300','Content-Type':'application/xml; charset=utf-8','X-Robots-Tag':'noindex, nofollow'};
const other404=()=>documentPage({title:'გვერდი ვერ მოიძებნა',desc:'ეს გვერდი აღარ არის ხელმისაწვდომი.',body:'<h1>გვერდი ვერ მოიძებნა</h1><p>ეს გვერდი მიუწვდომელია.</p><a class="cta" href="/#/categories" rel="nofollow">კატეგორიების ნახვა მაღაზიაში</a>'});
export function createSeoHandler({getPool,env=process.env,repository=seoCatalog}){
 return async function seoRequest(req,res){
  const canonicalHost=(env.ESHOP_CANONICAL_HOST||defaultCanonicalHost).toLowerCase();
  const validHost=hostRx.test(canonicalHost);
  const production=validHost&&env.VERCEL_ENV==='production'&&(req.headers.host||'').toLowerCase()===canonicalHost;
  const base='https://'+canonicalHost;
  const send=(status,headers,body='')=>{res.writeHead(status,{'X-Content-Type-Options':'nosniff',...headers});res.end(req.method==='HEAD'?'':body);};
  if(req.method!=='GET'&&req.method!=='HEAD')return send(405,{...noindexHeaders,Allow:'GET, HEAD'});
  let current;
  try {current=route(new URL(req.url,'http://local.invalid'),req.query);} catch {return send(404,noindexHeaders,other404());}
  if(!current)return send(404,noindexHeaders,other404());
  if(current.kind==='robots'){
   const body=production?
    'User-agent: *\nDisallow: /\nAllow: /categories$\nAllow: /categories/\nAllow: /products/\nAllow: /assets/img/\nAllow: /sitemap.xml$\nAllow: /sitemaps/\nSitemap: '+base+'/sitemap.xml\n':
    'User-agent: *\nDisallow: /\n';
   return send(200,{...noindexHeaders,'Content-Type':'text/plain; charset=utf-8'},body);
  }
  if(!production){
   if(current.kind==='sitemap')return send(200,{...sitemapHeaders,'Cache-Control':'no-store'},sitemapXml({paths:[]},''));
   return send(404,noindexHeaders,other404());
  }
  if(current.redirect)return send(308,{...noindexHeaders,Location:current.redirect});
  try {
   const pool=getPool();
   if(current.kind==='sitemap'||current.kind==='sitemap-child'){
    const data=await repository.sitemap(pool,current.page||null);
    if(current.page&&!data.paths.length)return send(404,noindexHeaders,other404());
    return send(200,sitemapHeaders,sitemapXml(data,base));
   }
   if(current.kind==='directory')return send(200,indexHeaders,directoryPage(await repository.directory(pool),base));
   const data=await repository[current.kind](pool,current.key);
   if(!data){
    const target=await repository.history?.(pool,current.kind,current.key);
    if(target&&keyRx.test(target)){
     if(current.kind==='category'&&target!==current.key)return send(308,{...noindexHeaders,Location:categoryPath(target)});
     if(current.kind==='product'){
      const related=await repository.category(pool,target);
      if(related)return send(410,noindexHeaders,documentPage({title:'პროდუქტი აღარ იყიდება',desc:'იხილე მსგავსი პროდუქტები.',body:'<h1>პროდუქტი აღარ იყიდება</h1><p>იხილე მსგავსი პროდუქტები კატეგორიაში:</p>'+catLink(related)+'<ul>'+related.products.slice(0,8).map(p=>'<li><a href="/products/'+htmlEscape(p.id)+'">'+htmlEscape(p.title)+'</a></li>').join('')+'</ul>'}));
     }
    }
    return send(404,noindexHeaders,other404());
   }
   return send(200,indexHeaders,current.kind==='product'?productPage(data,base):categoryPage(data,base));
  }catch{
   const body=documentPage({title:'გვერდი დროებით მიუწვდომელია',desc:'სცადე მოგვიანებით.',body:'<h1>გვერდი დროებით მიუწვდომელია</h1><p>სცადე მოგვიანებით.</p>'});
   return send(503,{...noindexHeaders,'Retry-After':'60'},body);
  }
 };
}
