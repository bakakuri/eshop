import {createCloudPool} from '../backend/cloud/pool.mjs';
import {createLocalServer} from '../backend/src/local-server.mjs';
import {withVercelMediaRequest} from '../backend/cloud/supabase-edge-media.mjs';
let handler;
export default async function handle(req,res){
 try{
  if(!handler){
   const hosts=[process.env.VERCEL_URL,process.env.VERCEL_BRANCH_URL,process.env.VERCEL_ENV==='production'?process.env.VERCEL_PROJECT_PRODUCTION_URL:null,process.env.ESHOP_HOST].filter(Boolean);
   if(!hosts.length||!process.env.DATABASE_URL)throw Error('Cloud configuration required');
   const publicCloud=process.env.VERCEL_ENV==='production';
   const ownerPool=publicCloud&&process.env.ESHOP_OWNER_ADMIN_DATABASE_URL?createCloudPool(process.env.ESHOP_OWNER_ADMIN_DATABASE_URL):null;
   handler=createLocalServer(createCloudPool(process.env.DATABASE_URL),{cloud:true,hosts,publicCloud,ownerPool,stripeOrdersOnly:publicCloud,trialConfiguration:publicCloud&&process.env.VERCEL_PROJECT_PRODUCTION_URL==='eshop-five-puce.vercel.app'?{readOnly:true}:null}).listeners('request')[0];
  }
  const u=new URL(req.url,'https://'+req.headers.host);
  const route=req.query?.__route??u.searchParams.get('__route');
  if(typeof route!=='string'||route.length>512||route.includes('..')||route.includes('\\')){res.writeHead(400);return res.end('Invalid route');}
  u.searchParams.delete('__route');
  if(route==='__catalog')u.pathname='/data.json';
  else if(/^__media\/[a-f0-9]{64}\.png$/.test(route))u.pathname='/assets/img/media/'+route.slice(8);
  else if(/^[a-zA-Z0-9_/-]+$/.test(route)&&route!=='handler')u.pathname='/api/'+route;
  else {res.writeHead(404);return res.end('Not found');}
  req.url=u.pathname+u.search;
  return await withVercelMediaRequest(req,()=>handler(req,res));
 }catch(e){if(!res.headersSent)res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error:'cloud_unavailable'}));}
}
