import {publicCatalogProduct} from '../cloud/public-catalog.mjs';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {createPool} from './db.mjs';
import {liveProducts} from './product-options.mjs';
import {createAuth} from './supabase-auth.mjs';
function send(res,status,value) {
  const body=JSON.stringify(value);
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(body),'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});
  res.end(body);
}
async function localStock(pool,products){const {rows}=await pool.query('SELECT product_id,on_hand-reserved AS stock FROM shop.product_inventory WHERE product_id=ANY($1::text[])',[products.map(p=>p.id)]);const stock=new Map(rows.map(r=>[r.product_id,r.stock]));return liveProducts(pool,products.map(p=>({...p,stock:stock.get(p.id)??0})));}
function integer(value,fallback,min,max) {
  if(value===null)return fallback;
  if(!/^\d+$/.test(value))return null;
  const n=Number(value);
  return Number.isSafeInteger(n)&&n>=min&&n<=max?n:null;
}
export function createApi(pool,{origin='',auth=null,local=false,publicCloud=false}={}) {
  return createServer(async(req,res)=>{
    const allowedOrigin=origin&&req.headers.origin===origin;
    if(allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin',origin);
      res.setHeader('Vary','Origin');
    }
    try {
      if(req.method==='OPTIONS') {
        if(!allowedOrigin)return send(res,403,{error:'origin_not_allowed'});
        res.writeHead(204,{'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization'});return res.end();
      }
      if(req.method!=='GET'){res.setHeader('Allow','GET, OPTIONS');return send(res,405,{error:'method_not_allowed'});}
      const url=new URL(req.url,'http://localhost');
      if(url.pathname==='/api/v1/auth/me') {
        if(!auth)return send(res,503,{error:'auth_not_configured'});
        const match=(req.headers.authorization||'').match(/^Bearer (\S+)$/i);
        const user=match?await auth.verify(match[1]):null;
        return user?send(res,200,{user}):send(res,401,{error:'unauthorized'});
      }
      if(url.pathname==='/api/health') {
        await pool.query('SELECT 1');
        return send(res,200,{status:'ok',version:'0.1.0'});
      }
      if(url.pathname==='/api/v1/categories') {
        const {rows}=await pool.query(local?"SELECT c.id AS category,c.title,c.image,count(p.id)::int AS count FROM shop.categories c LEFT JOIN shop.catalog_products p ON p.category=c.id AND p.status='active' AND NOT EXISTS (SELECT 1 FROM shop.product_details d JOIN shop.seller_stores s ON s.id=d.seller_id WHERE d.product_id=p.id AND s.status<>'approved')"+(publicCloud?publicCatalogProduct:'')+" WHERE c.parent_id IS NULL AND c.enabled GROUP BY c.id,c.title,c.image,c.position ORDER BY c.position,c.id":"SELECT category,count(*)::int AS count FROM shop.catalog_products WHERE status='active' GROUP BY category ORDER BY category");
        return send(res,200,{categories:rows});
      }
      if(url.pathname==='/api/v1/products'){
        const limit=integer(url.searchParams.get('limit'),50,1,100);
        const offset=integer(url.searchParams.get('offset'),0,0,10000000);
        const q=(url.searchParams.get('q')||'').trim();
        const category=(url.searchParams.get('category')||'').trim();
        const sort=url.searchParams.get('sort')||'id';
        const sorts={id:'id ASC',price_asc:'price ASC,id ASC',price_desc:'price DESC,id ASC'};
        if(limit===null||offset===null||q.length>160||category.length>160||!Object.hasOwn(sorts,sort))return send(res,400,{error:'invalid_query'});
        const args=[category,q];
        const visible=local?" AND NOT EXISTS (SELECT 1 FROM shop.product_details d JOIN shop.seller_stores s ON s.id=d.seller_id WHERE d.product_id=shop.catalog_products.id AND s.status<>'approved')":"";
        const where="status='active' AND ($1='' OR category=$1) AND ($2='' OR position(lower($2) in lower(title||' '||brand||' '||id))>0)"+visible;
        const count=await pool.query('SELECT count(*)::int AS total FROM shop.catalog_products WHERE '+where,args);
        const result=await pool.query('SELECT payload FROM shop.catalog_products WHERE '+where+' ORDER BY '+sorts[sort]+' LIMIT $3 OFFSET $4',[...args,limit,offset]);
        return send(res,200,{products:local?await localStock(pool,result.rows.map(r=>r.payload)):result.rows.map(r=>r.payload),total:count.rows[0].total,limit,offset});
      }
      const match=url.pathname.match(/^\/api\/v1\/products\/([^/]+)$/);
      if(match){
        let id;try{id=decodeURIComponent(match[1]);}catch{return send(res,400,{error:'invalid_id'});}
        if(!id||id.length>160||id.includes('/'))return send(res,400,{error:'invalid_id'});
        const {rows}=await pool.query("SELECT payload FROM shop.catalog_products WHERE id=$1 AND status='active'"+(local?" AND NOT EXISTS (SELECT 1 FROM shop.product_details d JOIN shop.seller_stores s ON s.id=d.seller_id WHERE d.product_id=shop.catalog_products.id AND s.status<>'approved')":""),[id]);
        return rows.length?send(res,200,{product:local?(await localStock(pool,[rows[0].payload]))[0]:rows[0].payload}):send(res,404,{error:'product_not_found'});
      }
      return send(res,404,{error:'not_found'});
    } catch(e){
      console.error('API request failed:',e.code||e.name);
      if(!res.headersSent)send(res,503,{error:'service_unavailable'});
      else res.end();
    }
  });
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const pool=createPool();
  const auth=process.env.SUPABASE_URL||process.env.SUPABASE_PUBLISHABLE_KEY?createAuth({url:process.env.SUPABASE_URL,key:process.env.SUPABASE_PUBLISHABLE_KEY}):null;
  const server=createApi(pool,{origin:process.env.FRONTEND_ORIGIN||'',auth});
  const port=Number(process.env.PORT||8081);
  if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid PORT');
  server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log('ShopEasy API listening on port '+port));
  const stop=()=>server.close(()=>pool.end().catch(()=>process.exitCode=1));
  process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
